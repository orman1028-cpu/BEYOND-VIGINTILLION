import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, acceptTxtEmployment, clockInTxtShift } from './gameEngine';
import {
  acceptFreelanceOpportunity,
  acceptFreelanceCatalogueProject,
  advanceFreelanceContract,
  cancelFreelanceContract,
  getFreelanceMarketplaceAnalytics,
  getFreelanceProjectQuote,
  pauseFreelanceContract,
  resumeFreelanceContract,
  refreshFreelanceOpportunityBoard,
  submitFreelanceContract,
  isGoldFreelanceProject,
  getFreelancePriceMultiplier,
  getFreelancePlatformFeeRate,
  getFreelanceActiveContractLimit,
} from './freelanceMarketplace';
import { deserializeAndMigrateState, SAVE_SCHEMA_VERSION, serializeState } from './saveManager';
import { BUSINESSES } from './data/industries';
import { toNumberClamped, ZERO } from './bigNum';
import { FREELANCE_MARKET_POLICY, FREELANCE_OPPORTUNITY_TEMPLATES } from './data/freelance';
import { openBankAccount, getBankAccountBalance, reconcileBanking } from './finance/banking';

function advanceDay(state: ReturnType<typeof createInitialState>) {
  return {
    ...state,
    worldTime: {
      ...state.worldTime,
      elapsedSeconds: state.worldTime.elapsedSeconds + 86_400,
    },
  };
}

function completeContract(state: ReturnType<typeof createInitialState>, contractId: string) {
  let current = state;
  if (!current.banking?.accounts.some((account) => account.status === 'ACTIVE')) {
    const opened = openBankAccount(current.personalFinance, current.banking!, {
      idempotencyKey: 'freelance-test-first-bank',
      institutionId: 'bca',
      productId: 'bca.basic-savings',
      postedAt: current.createdAt + 1_000,
      consentAccepted: true,
    });
    assert.equal(opened.ok, true, opened.message);
    current = { ...current, personalFinance: opened.personalFinance, banking: opened.banking };
  }
  const contract = current.freelanceMarket!.contracts.find((item) => item.id === contractId)!;
  for (let i = contract.workUnitsCompleted; i < contract.workUnitsRequired; i += 1) {
    const step = advanceFreelanceContract(current, contractId);
    assert.equal(step.ok, true);
    current = step.state;
  }
  return current;
}

test('new game starts with a curated freelance board without requiring company ownership', () => {
  const state = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const analytics = getFreelanceMarketplaceAnalytics(state);
  assert.equal(analytics.market.opportunities.length, FREELANCE_MARKET_POLICY.opportunitiesPerBoard);
  assert.equal(analytics.activeContracts.length, 0);
  assert.equal(analytics.market.reputation, 0);
  assert.equal(analytics.primaryShiftActive, false);
  assert.equal(analytics.availableSlots, 2);
});

test('project pricing rises with completed work and reputation while remaining bounded', () => {
  assert.equal(getFreelancePriceMultiplier(0, 0), 1);
  assert.ok(getFreelancePriceMultiplier(1, 0) > getFreelancePriceMultiplier(0, 0));
  assert.ok(getFreelancePriceMultiplier(10, 0) > getFreelancePriceMultiplier(1, 0));
  assert.ok(getFreelancePriceMultiplier(10, 50) > getFreelancePriceMultiplier(10, 0));
  assert.ok(getFreelancePriceMultiplier(1_000_000, 100) <= 1.4);
});

test('platform fee progressively rewards repeat delivery and active slots grow with reputation', () => {
  assert.equal(getFreelancePlatformFeeRate(0), 0.05);
  assert.equal(getFreelancePlatformFeeRate(4), 0.05);
  assert.equal(getFreelancePlatformFeeRate(5), 0.045);
  assert.equal(getFreelancePlatformFeeRate(15), 0.04);
  assert.equal(getFreelancePlatformFeeRate(35), 0.035);
  assert.equal(getFreelancePlatformFeeRate(75), 0.03);
  assert.equal(getFreelanceActiveContractLimit(0), 2);
  assert.equal(getFreelanceActiveContractLimit(25), 4);
  assert.equal(getFreelanceActiveContractLimit(60), 6);
  assert.equal(getFreelanceActiveContractLimit(85), 8);
});

test('freelance activity is blocked while the primary TXT shift is active', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 5, 8, 0));
  const employed = acceptTxtEmployment(initial);
  assert.equal(employed.ok, true);
  const opened = openBankAccount(employed.state.personalFinance, employed.state.banking!, {
    idempotencyKey: 'freelance-clock-in-first-bank',
    institutionId: 'bca',
    productId: 'bca.basic-savings',
    postedAt: employed.state.createdAt + 1_000,
    consentAccepted: true,
  });
  assert.equal(opened.ok, true, opened.message);
  const banked = { ...employed.state, personalFinance: opened.personalFinance, banking: opened.banking };
  const clockedIn = clockInTxtShift(banked);
  assert.equal(clockedIn.ok, true);
  const offer = clockedIn.state.freelanceMarket!.opportunities[0];
  const result = acceptFreelanceOpportunity(clockedIn.state, offer.id);
  assert.equal(result.ok, false);
  assert.equal(result.state.freelanceMarket!.contracts.length, 0);
});

test('accepting projects reserves distinct slots, prevents duplicates, and enforces the current capacity', () => {
  const state = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const [first, second] = state.freelanceMarket!.opportunities;
  const accepted = acceptFreelanceOpportunity(state, first.id);
  assert.equal(accepted.ok, true);
  assert.equal(accepted.state.freelanceMarket!.contracts.filter((item) => item.status === 'active').length, 1);
  assert.equal(acceptFreelanceOpportunity(accepted.state, first.id).ok, false);

  const secondAccepted = acceptFreelanceOpportunity(accepted.state, second.id);
  assert.equal(secondAccepted.ok, true);
  assert.equal(secondAccepted.state.freelanceMarket!.contracts.filter((item) => item.status === 'active').length, 2);
  const thirdOffer = secondAccepted.state.freelanceMarket!.opportunities[0];
  assert.equal(acceptFreelanceOpportunity(secondAccepted.state, thirdOffer.id).ok, false);
});

test('work stages persist and submission is rejected until all stages are complete', () => {
  const state = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const offer = state.freelanceMarket!.opportunities.find((item) => item.workUnitsRequired > 1)!;
  const accepted = acceptFreelanceOpportunity(state, offer.id);
  const contractId = accepted.state.freelanceMarket!.contracts[0].id;
  assert.equal(submitFreelanceContract(accepted.state, contractId).ok, false);
  const progressed = advanceFreelanceContract(accepted.state, contractId);
  assert.equal(progressed.ok, true);
  assert.equal(progressed.state.freelanceMarket!.contracts[0].workUnitsCompleted, 1);
  assert.equal(advanceFreelanceContract(progressed.state, contractId).state.freelanceMarket!.contracts[0].workUnitsCompleted, 2);
});

test('project settlement credits net payment to personal savings and keeps business accounting untouched', () => {
  const state = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const offer = state.freelanceMarket!.opportunities[0];
  const accepted = acceptFreelanceOpportunity(state, offer.id);
  const contractId = accepted.state.freelanceMarket!.contracts[0].id;
  const completed = completeContract(accepted.state, contractId);
  const result = submitFreelanceContract(completed, contractId);
  assert.equal(result.ok, true);
  const entry = result.state.freelanceMarket!.ledger[0];
  assert.ok(entry.grossAmount.m > 0);
  assert.ok(entry.platformFee.m > 0);
  assert.ok(entry.netAmount.m > 0);
  assert.equal(entry.platformFeeRate, accepted.state.freelanceMarket!.contracts[0].platformFeeRate);
  assert.ok(Math.abs(
    toNumberClamped(entry.platformFee) -
    toNumberClamped(entry.grossAmount) * (entry.platformFeeRate ?? FREELANCE_MARKET_POLICY.platformFeeRate)
  ) < 1e-8);
  assert.equal(result.state.cash.m, state.cash.m);
  assert.equal(result.state.lifetimeEarned.m, state.lifetimeEarned.m);
  assert.equal(result.state.lifetimeNetProfit.m, state.lifetimeNetProfit.m);
  assert.equal(result.state.career!.lifetimeCareerEarnings.m, state.career!.lifetimeCareerEarnings.m);
  assert.ok(result.state.career!.personalSavings.m > state.career!.personalSavings.m);
  assert.equal(result.state.freelanceMarket!.totalProjectsCompleted, 1);
  assert.equal(submitFreelanceContract(result.state, contractId).ok, false);
});

test('freelance contracts remain open across board refresh and refresh is limited to once per simulation day', () => {
  const state = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const offer = state.freelanceMarket!.opportunities[0];
  const accepted = acceptFreelanceOpportunity(state, offer.id);
  const nextDay = advanceDay(accepted.state);
  const refreshed = refreshFreelanceOpportunityBoard(nextDay);
  assert.equal(refreshed.ok, true);
  assert.equal(refreshed.state.freelanceMarket!.contracts[0].status, 'active');
  assert.equal(refreshed.state.freelanceMarket!.opportunities.length, FREELANCE_MARKET_POLICY.opportunitiesPerBoard);
  assert.equal(refreshFreelanceOpportunityBoard(refreshed.state).ok, false);
});

test('career migration and serialization preserve marketplace contracts, skill XP, ledger, and wallet', () => {
  const state = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const offer = state.freelanceMarket!.opportunities[0];
  const accepted = acceptFreelanceOpportunity(state, offer.id);
  const serialized = serializeState(accepted.state);
  assert.equal(serialized.schemaVersion, SAVE_SCHEMA_VERSION);
  const restored = deserializeAndMigrateState(serialized);
  assert.ok(restored);
  assert.equal(restored!.freelanceMarket!.contracts[0].id, accepted.state.freelanceMarket!.contracts[0].id);
  assert.equal(restored!.freelanceMarket!.contracts[0].workUnitsCompleted, 0);
  assert.equal(restored!.freelanceMarket!.opportunities.length, FREELANCE_MARKET_POLICY.opportunitiesPerBoard);
  assert.equal(restored!.career!.personalSavings.m, accepted.state.career!.personalSavings.m);
});


test('client budgets and specializations back every available opportunity', () => {
  const state = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const market = state.freelanceMarket!;
  assert.equal(market.clients.length, 10);
  assert.equal(market.rivals.length, 6);
  assert.equal(market.opportunities.length, FREELANCE_MARKET_POLICY.opportunitiesPerBoard);
  for (const offer of market.opportunities) {
    const client = market.clients.find((entry) => entry.id === offer.clientId);
    assert.ok(client);
    if (offer.fundingSource === 'market-reserve') {
      assert.ok(toNumberClamped(market.marketLiquidityReserve) >= toNumberClamped(offer.grossReward) * FREELANCE_MARKET_POLICY.escrowReserveRate);
    } else {
      assert.ok(client!.availableBudget.m > 0);
    }
    assert.ok(offer.demandIndex >= 0.55 && offer.demandIndex <= 1.6);
    assert.ok(offer.competitionIndex >= 0 && offer.competitionIndex <= 100);
  }
});

test('accepting a project reserves client funds in escrow without touching player or company cash', () => {
  const state = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const offer = state.freelanceMarket!.opportunities.find((item) => item.fundingSource !== 'market-reserve')!;
  const clientBefore = state.freelanceMarket!.clients.find((item) => item.id === offer.clientId)!;
  const accepted = acceptFreelanceOpportunity(state, offer.id);
  assert.equal(accepted.ok, true);
  const contract = accepted.state.freelanceMarket!.contracts[0];
  const clientAfter = accepted.state.freelanceMarket!.clients.find((item) => item.id === offer.clientId)!;
  assert.equal(contract.escrowStatus, 'funded');
  assert.ok(toNumberClamped(clientAfter.availableBudget) < toNumberClamped(clientBefore.availableBudget));
  assert.equal(toNumberClamped(clientAfter.reservedEscrow), toNumberClamped(contract.escrowAmount));
  assert.equal(toNumberClamped(accepted.state.freelanceMarket!.escrowBalance), toNumberClamped(contract.escrowAmount));
  assert.equal(accepted.state.cash.m, state.cash.m);
  assert.equal(accepted.state.career!.personalSavings.m, state.career!.personalSavings.m);
});

test('cancelling an active project refunds the full escrow to the client exactly once', () => {
  const state = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const offer = state.freelanceMarket!.opportunities.find((item) => item.fundingSource !== 'market-reserve')!;
  const accepted = acceptFreelanceOpportunity(state, offer.id);
  const contractId = accepted.state.freelanceMarket!.contracts[0].id;
  const beforeClient = state.freelanceMarket!.clients.find((item) => item.id === offer.clientId)!;
  const cancelled = cancelFreelanceContract(accepted.state, contractId);
  assert.equal(cancelled.ok, true);
  const clientAfter = cancelled.state.freelanceMarket!.clients.find((item) => item.id === offer.clientId)!;
  assert.equal(cancelled.state.freelanceMarket!.contracts[0].status, 'cancelled');
  assert.equal(cancelled.state.freelanceMarket!.contracts[0].escrowStatus, 'refunded');
  assert.ok(Math.abs(toNumberClamped(clientAfter.availableBudget) - toNumberClamped(beforeClient.availableBudget)) < 1e-8);
  assert.equal(toNumberClamped(clientAfter.reservedEscrow), 0);
  assert.equal(toNumberClamped(cancelled.state.freelanceMarket!.escrowBalance), 0);
  assert.equal(cancelFreelanceContract(cancelled.state, contractId).ok, false);
});

test('client approval releases escrow, records a review, increases repeat trust, and creates a portfolio entry', () => {
  const state = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const offer = state.freelanceMarket!.opportunities[0];
  const accepted = acceptFreelanceOpportunity(state, offer.id);
  const contractId = accepted.state.freelanceMarket!.contracts[0].id;
  const completed = completeContract(accepted.state, contractId);
  const result = submitFreelanceContract(completed, contractId);
  assert.equal(result.ok, true);
  const market = result.state.freelanceMarket!;
  const contract = market.contracts.find((item) => item.id === contractId)!;
  const client = market.clients.find((item) => item.id === offer.clientId)!;
  assert.equal(contract.escrowStatus, 'released');
  assert.equal(contract.status, 'paid');
  assert.equal(toNumberClamped(market.escrowBalance), 0);
  assert.equal(client.reservedEscrow.m, 0);
  assert.equal(client.completedProjects, 1);
  assert.equal(client.repeatBusinessCount, 1);
  assert.ok(client.trustScore > 50);
  assert.equal(market.ledger[0].reviewRating >= 3, true);
  assert.equal(market.portfolio[0].contractId, contractId);
  assert.equal(market.portfolio[0].reviewRating, market.ledger[0].reviewRating);
  assert.equal(submitFreelanceContract(result.state, contractId).ok, false);
});

test('sector demand responds to sector growth and AI freelancers advance their own skill and reputation', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const dayTwo = advanceDay(initial);
  const baseline = refreshFreelanceOpportunityBoard(dayTwo);
  assert.equal(baseline.ok, true);
  const baseDemand = baseline.state.freelanceMarket!.sectorDemand.tech;

  const techBusiness = BUSINESSES.find((business) => business.sectorId === 'tech');
  assert.ok(techBusiness);
  const businessState = initial.businesses[techBusiness!.id];
  const expanded = {
    ...initial,
    businesses: {
      ...initial.businesses,
      [techBusiness!.id]: { ...businessState, owned: 500, level: 20, branches: 20 },
    },
  };
  const boosted = refreshFreelanceOpportunityBoard(advanceDay(expanded));
  assert.equal(boosted.ok, true);
  assert.ok(boosted.state.freelanceMarket!.sectorDemand.tech > baseDemand);
  assert.ok(boosted.state.freelanceMarket!.rivals.some((rival) =>
    rival.lastActiveDay === 2 && rival.completedProjects > (initial.freelanceMarket!.rivals.find((item) => item.id === rival.id)?.completedProjects ?? 0)
  ));
});

test('client trust creates repeat-client eligibility without forcing a new contract', () => {
  const state = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const offer = state.freelanceMarket!.opportunities[0];
  const accepted = acceptFreelanceOpportunity(state, offer.id);
  const contractId = accepted.state.freelanceMarket!.contracts[0].id;
  const completed = completeContract(accepted.state, contractId);
  const settled = submitFreelanceContract(completed, contractId);
  assert.equal(settled.ok, true);
  const client = settled.state.freelanceMarket!.clients.find((item) => item.id === offer.clientId)!;
  assert.equal(client.repeatBusinessCount, 1);
  assert.equal(client.lastReviewRating, settled.state.freelanceMarket!.portfolio[0].reviewRating);
  assert.equal(settled.state.freelanceMarket!.portfolio.length, 1);
});


test('catalog contains thousands of uniquely priced projects and a funded Gold offer appears on the daily board', () => {
  const ids = new Set(FREELANCE_OPPORTUNITY_TEMPLATES.map((project) => project.id));
  assert.equal(FREELANCE_OPPORTUNITY_TEMPLATES.length, 2410);
  assert.equal(ids.size, FREELANCE_OPPORTUNITY_TEMPLATES.length);

  const priceShares = FREELANCE_OPPORTUNITY_TEMPLATES.map((project) => project.rewardShare);
  const minimumShare = Math.min(...priceShares);
  const maximumShare = Math.max(...priceShares);
  assert.ok(minimumShare > 0);
  assert.ok(maximumShare / minimumShare > 30);
  assert.ok(priceShares.some((share) => share >= FREELANCE_MARKET_POLICY.goldProjectMinimumRewardShare));

  const state = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const board = state.freelanceMarket!.opportunities;
  assert.equal(board.length, FREELANCE_MARKET_POLICY.opportunitiesPerBoard);
  assert.ok(board.some((offer) => isGoldFreelanceProject(offer.grossReward)));
  const clientFunded = board.filter((offer) => offer.fundingSource !== 'market-reserve');
  assert.equal(new Set(clientFunded.map((offer) => offer.clientId)).size, clientFunded.length);
  assert.ok(board.filter((offer) => offer.fundingSource === 'market-reserve').length <= 1);
  for (const offer of board) {
    assert.ok(offer.grossReward.m > 0);
  }
});


test('rolling opportunity board replaces accepted projects immediately without waiting for a new day', () => {
  const state = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const initialBoard = state.freelanceMarket!.opportunities;
  assert.equal(initialBoard.length, FREELANCE_MARKET_POLICY.opportunitiesPerBoard);
  const acceptedOffer = initialBoard[0];
  const accepted = acceptFreelanceOpportunity(state, acceptedOffer.id);
  assert.equal(accepted.ok, true);

  const nextBoard = accepted.state.freelanceMarket!.opportunities;
  assert.equal(nextBoard.length, FREELANCE_MARKET_POLICY.opportunitiesPerBoard);
  assert.ok(!nextBoard.some((offer) => offer.templateId === acceptedOffer.templateId));
  const clientFundedNext = nextBoard.filter((offer) => offer.fundingSource !== 'market-reserve');
  assert.equal(new Set(clientFundedNext.map((offer) => offer.clientId)).size, clientFundedNext.length);
  assert.ok(nextBoard.some((offer) => !initialBoard.some((oldOffer) => oldOffer.id === offer.id)));

  const contractId = accepted.state.freelanceMarket!.contracts[0].id;
  const completed = completeContract(accepted.state, contractId);
  const paid = submitFreelanceContract(completed, contractId);
  assert.equal(paid.ok, true);
  assert.equal(paid.state.freelanceMarket!.opportunities.length, FREELANCE_MARKET_POLICY.opportunitiesPerBoard);
  assert.equal(paid.state.freelanceMarket!.boardDay, 1);
  assert.equal(paid.state.freelanceMarket!.totalProjectsCompleted, 1);
  assert.ok(paid.state.freelanceMarket!.opportunities.every((offer) => offer.pricingVersion === 2));
  assert.ok(paid.state.freelanceMarket!.opportunities.every((offer) => (offer.progressionMultiplier ?? 1) > 1));
});

test('recently completed and cancelled templates are excluded from the rolling board and catalogue for seven days', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const offer = initial.freelanceMarket!.opportunities.find((item) => item.fundingSource !== 'market-reserve')!;
  const accepted = acceptFreelanceOpportunity(initial, offer.id);
  const contractId = accepted.state.freelanceMarket!.contracts[0].id;
  const completed = completeContract(accepted.state, contractId);
  const settled = submitFreelanceContract(completed, contractId);
  assert.equal(settled.ok, true);
  const market = settled.state.freelanceMarket!;
  assert.ok(!market.opportunities.some((item) => item.templateId === offer.templateId));
  const quote = getFreelanceProjectQuote(market, offer.templateId);
  assert.equal(quote?.funded, false);
  assert.match(quote?.reason ?? '', /cooldown/i);

  const cancelledOffer = market.opportunities.find((item) => item.fundingSource !== 'market-reserve')!;
  const cancelledAccept = acceptFreelanceOpportunity(settled.state, cancelledOffer.id);
  assert.equal(cancelledAccept.ok, true);
  const cancelledId = cancelledAccept.state.freelanceMarket!.contracts.find((item) => item.status === 'active')!.id;
  const cancelled = cancelFreelanceContract(cancelledAccept.state, cancelledId);
  assert.equal(cancelled.ok, true);
  const afterCancel = getFreelanceMarketplaceAnalytics(cancelled.state).market;
  assert.ok(!afterCancel.opportunities.some((item) => item.templateId === cancelledOffer.templateId));
  assert.equal(getFreelanceProjectQuote(afterCancel, cancelledOffer.templateId)?.funded, false);
});

test('legacy active contracts retain their accepted gross quote and baseline commission', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const offer = initial.freelanceMarket!.opportunities[0];
  const accepted = acceptFreelanceOpportunity(initial, offer.id);
  const contract = accepted.state.freelanceMarket!.contracts[0];
  const { pricingVersion: _version, platformFeeRate: _fee, progressionMultiplier: _multiplier, ...legacyContract } = contract;
  const legacyState = {
    ...accepted.state,
    freelanceMarket: {
      ...accepted.state.freelanceMarket!,
      contracts: [legacyContract],
      totalProjectsCompleted: 50,
      reputation: 85,
    },
  };
  const analytics = getFreelanceMarketplaceAnalytics(legacyState);
  assert.equal(analytics.activeContracts.length, 1);
  assert.equal(analytics.activeContracts[0].platformFeeRate, FREELANCE_MARKET_POLICY.platformFeeRate);
  assert.equal(analytics.activeContracts[0].grossReward.m, contract.grossReward.m);
});

test('legacy same-day offers are repriced using current career progression and fee policy', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const legacyOffers = initial.freelanceMarket!.opportunities.map((offer) => {
    const { pricingVersion: _version, platformFeeRate: _fee, progressionMultiplier: _multiplier, ...legacy } = offer;
    return legacy;
  });
  const legacyState = {
    ...initial,
    freelanceMarket: {
      ...initial.freelanceMarket!,
      opportunities: legacyOffers,
      totalProjectsCompleted: 12,
      reputation: 20,
    },
  };
  const analytics = getFreelanceMarketplaceAnalytics(legacyState);
  assert.equal(analytics.market.opportunities.length, FREELANCE_MARKET_POLICY.opportunitiesPerBoard);
  assert.ok(analytics.market.opportunities.every((offer) => offer.pricingVersion === 2));
  assert.ok(analytics.market.opportunities.every((offer) => (offer.progressionMultiplier ?? 1) > 1));
  assert.equal(analytics.pricing.platformFeeRate, 0.045);
});

test('legacy empty same-day board is automatically repopulated from remaining funded work', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const emptyBoardSave = {
    ...initial,
    freelanceMarket: {
      ...initial.freelanceMarket!,
      opportunities: [],
    },
  };
  const analytics = getFreelanceMarketplaceAnalytics(emptyBoardSave);
  assert.equal(analytics.market.opportunities.length, FREELANCE_MARKET_POLICY.opportunitiesPerBoard);
  assert.equal(new Set(analytics.market.opportunities.map((offer) => offer.templateId)).size, FREELANCE_MARKET_POLICY.opportunitiesPerBoard);
  assert.ok(analytics.market.opportunities.every((offer) => offer.pricingVersion === 2));
});


test('market reserve keeps a sponsored micro-project available after every client wallet is exhausted', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const exhausted = {
    ...initial,
    freelanceMarket: {
      ...initial.freelanceMarket!,
      clients: initial.freelanceMarket!.clients.map((client) => ({
        ...client,
        availableBudget: ZERO,
      })),
      opportunities: [],
      marketInventoryVersion: 1,
    },
  };
  const analytics = getFreelanceMarketplaceAnalytics(exhausted);
  const sponsored = analytics.market.opportunities.filter((offer) => offer.fundingSource === 'market-reserve');
  assert.ok(sponsored.length >= 1);
  assert.ok(sponsored.every((offer) => offer.difficulty === 'quick'));
  assert.ok(sponsored.every((offer) => offer.grossReward.m > 0));
  assert.ok(analytics.market.opportunities.every((offer) => offer.fundingSource === 'market-reserve'));
});

test('sponsored escrow is debited from and refunded to the market reserve, never a client wallet', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const sponsoredOffer = initial.freelanceMarket!.opportunities.find((offer) => offer.fundingSource === 'market-reserve');
  assert.ok(sponsoredOffer);
  const clientBefore = initial.freelanceMarket!.clients.find((client) => client.id === sponsoredOffer!.clientId)!;
  const reserveBefore = toNumberClamped(initial.freelanceMarket!.marketLiquidityReserve);
  const accepted = acceptFreelanceOpportunity(initial, sponsoredOffer!.id);
  assert.equal(accepted.ok, true);
  const contract = accepted.state.freelanceMarket!.contracts[0];
  assert.equal(contract.fundingSource, 'market-reserve');
  assert.equal(
    accepted.state.freelanceMarket!.clients.find((client) => client.id === contract.clientId)!.availableBudget.m,
    clientBefore.availableBudget.m
  );
  assert.ok(toNumberClamped(accepted.state.freelanceMarket!.marketLiquidityReserve) < reserveBefore);
  assert.ok(toNumberClamped(accepted.state.freelanceMarket!.escrowBalance) >= toNumberClamped(contract.escrowAmount));
  const cancelled = cancelFreelanceContract(accepted.state, contract.id);
  assert.equal(cancelled.ok, true);
  assert.ok(Math.abs(
    toNumberClamped(cancelled.state.freelanceMarket!.marketLiquidityReserve) - reserveBefore
  ) < 1e-8);
  assert.equal(
    cancelled.state.freelanceMarket!.clients.find((client) => client.id === contract.clientId)!.availableBudget.m,
    clientBefore.availableBudget.m
  );
});

test('full catalogue quotes and accepts a funded project outside the live opportunity board', () => {
  const state = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const market = state.freelanceMarket!;
  const candidate = FREELANCE_OPPORTUNITY_TEMPLATES.find((template) =>
    !market.opportunities.some((offer) => offer.templateId === template.id) &&
    Boolean(getFreelanceProjectQuote(market, template.id)?.funded)
  );
  assert.ok(candidate);
  const quote = getFreelanceProjectQuote(market, candidate!.id);
  assert.ok(quote?.funded);
  const accepted = acceptFreelanceCatalogueProject(state, candidate!.id);
  assert.equal(accepted.ok, true);
  assert.equal(accepted.state.freelanceMarket!.contracts[0].templateId, candidate!.id);
  assert.ok(accepted.state.freelanceMarket!.contracts[0].escrowAmount.m > 0);
});

test('pausing and resuming releases and re-secures escrow while preserving work progress', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const offer = initial.freelanceMarket!.opportunities.find((item) => item.fundingSource !== 'market-reserve')!;
  const accepted = acceptFreelanceOpportunity(initial, offer.id);
  assert.equal(accepted.ok, true);
  const contractId = accepted.state.freelanceMarket!.contracts[0].id;
  const progressed = advanceFreelanceContract(accepted.state, contractId);
  const progress = progressed.state.freelanceMarket!.contracts[0].workUnitsCompleted;
  const clientId = progressed.state.freelanceMarket!.contracts[0].clientId;
  const clientBeforePause = progressed.state.freelanceMarket!.clients.find((item) => item.id === clientId)!;
  const paused = pauseFreelanceContract(progressed.state, contractId);
  assert.equal(paused.ok, true);
  const pausedContract = paused.state.freelanceMarket!.contracts[0];
  assert.equal(pausedContract.status, 'paused');
  assert.equal(pausedContract.escrowStatus, 'refunded');
  assert.equal(pausedContract.workUnitsCompleted, progress);
  const pausedClient = paused.state.freelanceMarket!.clients.find((item) => item.id === clientId)!;
  assert.ok(Math.abs(
    toNumberClamped(pausedClient.availableBudget) -
    toNumberClamped(clientBeforePause.availableBudget) -
    toNumberClamped(pausedContract.escrowAmount)
  ) < 1e-8);
  assert.equal(toNumberClamped(pausedClient.reservedEscrow), 0);

  const resumed = resumeFreelanceContract(paused.state, contractId);
  assert.equal(resumed.ok, true);
  const resumedContract = resumed.state.freelanceMarket!.contracts[0];
  assert.equal(resumedContract.status, 'active');
  assert.equal(resumedContract.escrowStatus, 'funded');
  assert.equal(resumedContract.workUnitsCompleted, progress);
  assert.equal(toNumberClamped(resumed.state.freelanceMarket!.clients.find((item) => item.id === clientId)!.reservedEscrow), toNumberClamped(resumedContract.escrowAmount));
});

test('idle contracts auto-pause after four simulation days without losing progress or retaining escrow', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const offer = initial.freelanceMarket!.opportunities.find((item) => item.fundingSource !== 'market-reserve')!;
  const accepted = acceptFreelanceOpportunity(initial, offer.id);
  const contractId = accepted.state.freelanceMarket!.contracts[0].id;
  const progressed = advanceFreelanceContract(accepted.state, contractId);
  const progress = progressed.state.freelanceMarket!.contracts[0].workUnitsCompleted;
  const fourDaysLater = {
    ...progressed.state,
    worldTime: {
      ...progressed.state.worldTime,
      elapsedSeconds: progressed.state.worldTime.elapsedSeconds + 4 * 86_400,
    },
  };
  const refreshed = refreshFreelanceOpportunityBoard(fourDaysLater);
  assert.equal(refreshed.ok, true);
  const paused = refreshed.state.freelanceMarket!.contracts.find((item) => item.id === contractId)!;
  assert.equal(paused.status, 'paused');
  assert.equal(paused.workUnitsCompleted, progress);
  assert.equal(paused.escrowStatus, 'refunded');
  assert.equal(toNumberClamped(refreshed.state.freelanceMarket!.escrowBalance), 0);
  assert.equal(getFreelanceMarketplaceAnalytics(refreshed.state).activeContracts.length, 0);
});

test('client and market budget caps include amounts currently locked in escrow', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const clientOffer = initial.freelanceMarket!.opportunities.find((offer) => offer.fundingSource !== 'market-reserve')!;
  const clientAccepted = acceptFreelanceOpportunity(initial, clientOffer.id);
  assert.equal(clientAccepted.ok, true);
  const clientId = clientAccepted.state.freelanceMarket!.contracts[0].clientId;
  const clientBeforeRefresh = clientAccepted.state.freelanceMarket!.clients.find((client) => client.id === clientId)!;
  const clientInitial = initial.freelanceMarket!.clients.find((client) => client.id === clientId)!;
  const nextDayClient = {
    ...clientAccepted.state,
    worldTime: {
      ...clientAccepted.state.worldTime,
      elapsedSeconds: clientAccepted.state.worldTime.elapsedSeconds + 86_400,
    },
  };
  const clientRefreshed = refreshFreelanceOpportunityBoard(nextDayClient);
  assert.equal(clientRefreshed.ok, true);
  const clientAfter = clientRefreshed.state.freelanceMarket!.clients.find((client) => client.id === clientId)!;
  const clientCap = toNumberClamped(clientInitial.availableBudget) * FREELANCE_MARKET_POLICY.clientBudgetCapMultiplier;
  assert.ok(toNumberClamped(clientAfter.availableBudget) + toNumberClamped(clientAfter.reservedEscrow) <= clientCap + 1e-8);
  assert.ok(toNumberClamped(clientAfter.reservedEscrow) >= toNumberClamped(clientBeforeRefresh.reservedEscrow));

  const initialReserve = initial.freelanceMarket!.opportunities.find((offer) => offer.fundingSource === 'market-reserve');
  assert.ok(initialReserve);
  const reserveAccepted = acceptFreelanceOpportunity(initial, initialReserve!.id);
  assert.equal(reserveAccepted.ok, true);
  const reserveContract = reserveAccepted.state.freelanceMarket!.contracts[0];
  const nextDayReserve = {
    ...reserveAccepted.state,
    worldTime: {
      ...reserveAccepted.state.worldTime,
      elapsedSeconds: reserveAccepted.state.worldTime.elapsedSeconds + 86_400,
    },
  };
  const reserveRefreshed = refreshFreelanceOpportunityBoard(nextDayReserve);
  assert.equal(reserveRefreshed.ok, true);
  const lockedMarketReserve = reserveRefreshed.state.freelanceMarket!.contracts
    .filter((contract) => contract.status === 'active' && contract.escrowStatus === 'funded' && contract.fundingSource === 'market-reserve')
    .reduce((total, contract) => total + toNumberClamped(contract.escrowAmount), 0);
  const reserveCap = toNumberClamped(initial.freelanceMarket!.marketLiquidityReserve) *
    (FREELANCE_MARKET_POLICY.marketReserveCapShare / FREELANCE_MARKET_POLICY.marketReserveInitialShare);
  assert.ok(
    toNumberClamped(reserveRefreshed.state.freelanceMarket!.marketLiquidityReserve) + lockedMarketReserve <= reserveCap + 1e-8
  );
  assert.ok(lockedMarketReserve >= toNumberClamped(reserveContract.escrowAmount));
});

test('client budgets and market reserve refill on new simulation days but remain bounded', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const initialClient = initial.freelanceMarket!.clients[0];
  const cap = toNumberClamped(initialClient.availableBudget) * FREELANCE_MARKET_POLICY.clientBudgetCapMultiplier;
  const later = {
    ...initial,
    worldTime: {
      ...initial.worldTime,
      elapsedSeconds: initial.worldTime.elapsedSeconds + 30 * 86_400,
    },
  };
  const refreshed = refreshFreelanceOpportunityBoard(later);
  assert.equal(refreshed.ok, true);
  const budget = toNumberClamped(refreshed.state.freelanceMarket!.clients[0].availableBudget);
  assert.ok(budget <= cap + 1e-8);
  const reserveCap = toNumberClamped(initial.freelanceMarket!.marketLiquidityReserve) *
    (FREELANCE_MARKET_POLICY.marketReserveCapShare / FREELANCE_MARKET_POLICY.marketReserveInitialShare);
  assert.ok(toNumberClamped(refreshed.state.freelanceMarket!.marketLiquidityReserve) <= reserveCap + 1e-8);
});


test('freelance settlement routes net payout to the selected bank account', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 1, 8, 0));
  const opened = openBankAccount(initial.personalFinance, initial.banking!, {
    idempotencyKey: 'freelance-route-open-bank',
    institutionId: 'bca',
    productId: 'bca.basic-savings',
    postedAt: Date.UTC(2026, 0, 1, 8, 1),
    consentAccepted: true,
  });
  assert.equal(opened.ok, true, opened.message);
  const banked = { ...initial, banking: opened.banking, personalFinance: opened.personalFinance };
  const offer = banked.freelanceMarket!.opportunities[0];
  const accepted = acceptFreelanceOpportunity(banked, offer.id);
  assert.equal(accepted.ok, true);
  const contractId = accepted.state.freelanceMarket!.contracts[0].id;
  const completed = completeContract(accepted.state, contractId);
  const settled = submitFreelanceContract(completed, contractId);
  assert.equal(settled.ok, true, settled.message);
  const payout = settled.state.freelanceMarket!.ledger[0];
  const transaction = settled.state.personalFinance.transactions.find((item) =>
    item.transactionId === payout.financialTransactionId
  );
  assert.ok(transaction);
  assert.equal(transaction!.accountCode, opened.account!.ledgerAccountCode);
  assert.equal(reconcileBanking(settled.state.banking!, settled.state.personalFinance).ok, true);
  assert.equal(getBankAccountBalance(settled.state.personalFinance, opened.account!).m > 0, true);
});
