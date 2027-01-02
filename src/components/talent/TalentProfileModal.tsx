import { useMemo, useState } from 'react';
import { Briefcase, Bookmark, GraduationCap, ShieldCheck, X } from 'lucide-react';
import { NpcPortrait } from '../npc/NpcPortrait';
import { getNpcProfileById } from '../../engine/npc/population';
import {
  CANONICAL_TIER_MAP,
  CAPABILITY_KEYS,
  SPECIALIZATION_LABELS,
  TALENT_CAPABILITY_LABELS,
  getEffectiveCapabilities,
  getOverallCapabilityScore,
  getOverallReputationScore,
} from '../../engine/talent/talentCatalog';
import {
  computeOfferAcceptanceProbability,
  getActiveContractByTalentId,
  getBenefitsAnnualCostUsd,
  getTerminationCostUsd,
  getTrainingCostUsd,
} from '../../engine/talent/talentEngine';
import { getTraitById, summarizeTraitModifiers } from '../../engine/talent/traitLibrary';
import type {
  BenefitsTier,
  CapabilityKey,
  TalentAcquisitionState,
  TalentMasterProfile,
  WorkConditionsTier,
} from '../../engine/talent/talentTypes';
import type { NpcSocialState } from '../../engine/npc/socialTypes';
import type { GameSettings } from '../../engine/types';
import { fromNumber } from '../../engine/bigNum';
import { formatMoney } from '../../utils/format';

interface Props {
  talent: TalentMasterProfile;
  talentState: TalentAcquisitionState;
  npcSocial: NpcSocialState;
  availableCashUsd: number;
  ownedBusinesses: ReadonlyArray<{ id: string; name: string }>;
  companyReputationScore: number;
  settings?: Pick<GameSettings, 'numberFormat' | 'compactNumbers' | 'currencyDisplay'>;
  onClose: () => void;
  onToggleShortlist: (talentId: string) => void;
  onSubmitOffer: (input: {
    talentId: string;
    businessId: string;
    roleId: string;
    roleLabel: string;
    offeredAnnualSalaryUsd: number;
    contractMonths: 12 | 24 | 36 | 48;
    benefitsTier: BenefitsTier;
    workConditions: WorkConditionsTier;
    performanceBonusPct: number;
  }) => void;
  onConfirmHire: (offerId: string) => void;
  onTrain: (talentId: string, capabilityKey: CapabilityKey) => void;
  onTerminate: (contractId: string, reason: string) => void;
}

const DEFAULT_CURRENCY_SETTINGS: Pick<GameSettings, 'numberFormat' | 'compactNumbers' | 'currencyDisplay'> = {
  numberFormat: 'standard',
  compactNumbers: false,
  currencyDisplay: 'USD',
};

const REPUTATION_LABELS: ReadonlyArray<{ key: keyof TalentMasterProfile['reputation']; label: string }> = [
  { key: 'industryReputation', label: 'Industry Reputation' },
  { key: 'professionalRecognition', label: 'Professional Recognition' },
  { key: 'trustworthiness', label: 'Trustworthiness' },
  { key: 'publicReputation', label: 'Public Reputation' },
  { key: 'businessNetworkInfluence', label: 'Network Influence' },
  { key: 'leadershipReputation', label: 'Leadership Reputation' },
  { key: 'employerReputation', label: 'Employer Reputation' },
  { key: 'historicalTrackRecord', label: 'Historical Track Record' },
];

export function TalentProfileModal({
  talent,
  talentState,
  npcSocial,
  availableCashUsd,
  ownedBusinesses,
  companyReputationScore,
  settings = DEFAULT_CURRENCY_SETTINGS,
  onClose,
  onToggleShortlist,
  onSubmitOffer,
  onConfirmHire,
  onTrain,
  onTerminate,
}: Props) {
  const fmtMoney = (n: number) => formatMoney(fromNumber(Math.round(n)), settings, 0);
  const tier = CANONICAL_TIER_MAP.get(talent.tierId)!;
  const activeContract = getActiveContractByTalentId(talentState, talent.talentId);
  const pendingAcceptedOffer = talentState.offers.find(
    (o) => o.talentId === talent.talentId && o.status === 'accepted'
  );
  const isShortlisted = talentState.shortlistedTalentIds.includes(talent.talentId);
  const relationshipStage = npcSocial.relationships[talent.npcId]?.stage ?? 'STRANGER';

  const effectiveCaps = useMemo(
    () => getEffectiveCapabilities(talent, talentState.capabilityBonuses[talent.talentId]),
    [talent, talentState.capabilityBonuses]
  );
  const overallCap = getOverallCapabilityScore(effectiveCaps);
  const overallRep = getOverallReputationScore(talent.reputation);

  const allTraitIds = [...talent.personalityTraitIds, ...talent.professionalTraitIds];
  const traits = allTraitIds.map((id) => getTraitById(id)).filter((t): t is NonNullable<typeof t> => Boolean(t));
  const mods = summarizeTraitModifiers(allTraitIds);

  const [businessId, setBusinessId] = useState(ownedBusinesses[0]?.id ?? 'corporate_hq');
  const [roleLabel, setRoleLabel] = useState(talent.recommendedRoleLabel);
  const [salaryUsd, setSalaryUsd] = useState(String(talent.expectedAnnualSalaryUsd));
  const [contractMonths, setContractMonths] = useState<12 | 24 | 36 | 48>(24);
  const [benefitsTier, setBenefitsTier] = useState<BenefitsTier>('competitive');
  const [workConditions, setWorkConditions] = useState<WorkConditionsTier>('hybrid');
  const [bonusPct, setBonusPct] = useState(10);
  const [trainCap, setTrainCap] = useState<CapabilityKey>(talent.coreCapabilities[0]);
  const [terminationReason, setTerminationReason] = useState('Role realignment');

  const parsedSalary = Math.max(10_000, Math.round(Number(salaryUsd.replace(/[^0-9]/g, '')) || talent.expectedAnnualSalaryUsd));
  const benefitsCostAnnual = getBenefitsAnnualCostUsd(parsedSalary, benefitsTier);
  const acceptanceOdds = computeOfferAcceptanceProbability({
    talent,
    offeredAnnualSalaryUsd: parsedSalary,
    contractMonths,
    benefitsTier,
    workConditions,
    performanceBonusPct: bonusPct,
    companyReputationScore,
    relationshipStage,
  });

  const trainingCostUsd = getTrainingCostUsd(talent);
  const canAffordSigning = Math.floor(availableCashUsd) >= talent.recruitmentFeeUsd;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`${talent.fullName} Talent Dossier`}
    >
      <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[#D4AF37]/30 bg-[#09090B] text-[var(--text-primary)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 bg-[#101114] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="h-16 w-16 shrink-0 overflow-hidden bg-[#18181B] sm:h-20 sm:w-20">
              {(() => {
                const npc = getNpcProfileById(talent.npcId);
                return npc ? <NpcPortrait profile={npc} className="h-full w-full" eager /> : null;
              })()}
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#D4AF37]">
                {talent.talentId} · {talent.npcId} · Tier {tier.numeral} {tier.name}
              </div>
              <h2 className="truncate text-lg font-semibold text-white">{talent.fullName}</h2>
              <p className="truncate text-xs text-[#A1A1AA]">
                {talent.occupation} · {SPECIALIZATION_LABELS[talent.specialization]} · {talent.region}
              </p>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] font-mono text-[var(--text-secondary)]">
                <span>Fee: <strong className="text-[#E8C875]">{fmtMoney(talent.recruitmentFeeUsd)}</strong></span>
                <span>Expected: {fmtMoney(talent.expectedAnnualSalaryUsd)}/yr</span>
                <span>NPC: {relationshipStage.replace('_', ' ')}</span>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleShortlist(talent.talentId)}
              className="flex h-8 items-center gap-1 rounded-md border border-white/15 px-2.5 text-[11px] text-[var(--text-primary)] hover:border-[#D4AF37]/50 cursor-pointer"
              aria-label={isShortlisted ? 'Remove from shortlist' : 'Add to shortlist'}
            >
              <Bookmark className={isShortlisted ? 'h-3.5 w-3.5 text-[#D4AF37] fill-[#D4AF37]' : 'h-3.5 w-3.5'} />
              <span className="hidden sm:inline">{isShortlisted ? 'Saved' : 'Shortlist'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-white/15 text-[#A1A1AA] hover:text-white cursor-pointer"
              aria-label="Close talent profile"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Summary metrics */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-md border border-white/10 bg-[#101114] p-2.5">
              <div className="text-[10px] uppercase tracking-[0.1em] text-[#71717A]">Overall Capability</div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-white">{overallCap}/100</div>
            </div>
            <div className="rounded-md border border-white/10 bg-[#101114] p-2.5">
              <div className="text-[10px] uppercase tracking-[0.1em] text-[#71717A]">Reputation Index</div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-[#E8C875]">{overallRep}/100</div>
            </div>
            <div className="rounded-md border border-white/10 bg-[#101114] p-2.5">
              <div className="text-[10px] uppercase tracking-[0.1em] text-[#71717A]">Growth Ceiling</div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-white">{talent.developmentPotential.ceilingScore}</div>
              <div className="text-[10px] text-[#A1A1AA]">{talent.developmentPotential.growthVelocity}</div>
            </div>
            <div className="rounded-md border border-white/10 bg-[#101114] p-2.5">
              <div className="text-[10px] uppercase tracking-[0.1em] text-[#71717A]">Experience</div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-white">{talent.experienceYears} yrs</div>
              <div className="text-[10px] text-[#A1A1AA] truncate">{talent.industry}</div>
            </div>
          </div>

          {/* Bio & Background */}
          <section className="rounded-md border border-white/10 bg-[#101114] p-3.5 space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D4AF37]">Identity & Career Ambition</h3>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{talent.biography}</p>
            <div className="grid gap-2 pt-1 text-[11px] sm:grid-cols-2">
              <div><span className="text-[#71717A]">Specialty:</span> <span className="text-white">{talent.professionalSpecialty}</span></div>
              <div><span className="text-[#71717A]">Current Org:</span> <span className="text-white">{talent.currentOrganization}</span></div>
              <div className="sm:col-span-2"><span className="text-[#71717A]">Ambition:</span> <span className="text-[#E8C875]">{talent.careerAmbition}</span></div>
              <div className="sm:col-span-2"><span className="text-[#71717A]">Specialist Skills:</span> <span className="text-[var(--text-primary)]">{talent.specialistSkills.join(' · ')}</span></div>
              <div className="sm:col-span-2"><span className="text-[#71717A]">Prior Organizations:</span> <span className="text-[#A1A1AA]">{talent.previousEmployers.join(', ')}</span></div>
            </div>
          </section>

          {/* 16 Capabilities */}
          <section className="rounded-md border border-white/10 bg-[#101114] p-3.5">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D4AF37]">Professional Capabilities (0–100)</h3>
              <span className="text-[10px] text-[#71717A]">Gold indicates core specialty</span>
            </div>
            <div className="grid gap-x-5 gap-y-2 sm:grid-cols-2">
              {CAPABILITY_KEYS.map((key) => {
                const value = effectiveCaps[key];
                const isCore = talent.coreCapabilities.includes(key);
                const bonus = talentState.capabilityBonuses[talent.talentId]?.[key] ?? 0;
                return (
                  <div key={key} className="space-y-0.5">
                    <div className="flex justify-between text-[11px]">
                      <span className={isCore ? 'font-medium text-[#E8C875]' : 'text-[var(--text-secondary)]'}>
                        {TALENT_CAPABILITY_LABELS[key]}
                      </span>
                      <span className="font-mono text-[var(--text-primary)]">
                        {value}{bonus > 0 ? <span className="text-[#D4AF37]"> (+{bonus})</span> : ''}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-sm bg-white/10">
                      <div
                        className={isCore ? 'h-full bg-[#D4AF37]' : 'h-full bg-[#71717A]'}
                        style={{ width: `${value}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Trait Intelligence */}
          <section className="rounded-md border border-white/10 bg-[#101114] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D4AF37]">Trait Intelligence</h3>
              <div className="font-mono text-[10px] text-[#A1A1AA]">
                Prod {mods.productivityPct >= 0 ? '+' : ''}{mods.productivityPct}% · Exec {mods.executionPct >= 0 ? '+' : ''}{mods.executionPct}% · Ret {mods.retentionPct >= 0 ? '+' : ''}{mods.retentionPct}% · Risk {mods.riskVariancePct >= 0 ? '+' : ''}{mods.riskVariancePct}%
              </div>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {traits.map((trait) => (
                <div key={trait.id} className="rounded-md border border-white/10 bg-[#09090B] p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">{trait.name}</span>
                    <span className="text-[9.5px] uppercase tracking-[0.1em] text-[#D4AF37]">
                      {trait.category} · {trait.rarity}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#A1A1AA]">{trait.description}</p>
                  <p className="text-[10.5px] text-[var(--text-secondary)]">+ {trait.positiveEffects[0]}</p>
                  <p className="text-[10.5px] text-[#71717A]">− {trait.tradeoffs[0]}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 8 Reputation Dimensions */}
          <section className="rounded-md border border-white/10 bg-[#101114] p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D4AF37]">Reputation & Recognition</h3>
              <span className="text-[10px] text-[#71717A]">Independent from raw capability</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {REPUTATION_LABELS.map((item) => (
                <div key={item.key} className="rounded-md border border-white/10 bg-[#09090B] p-2">
                  <div className="text-[10px] text-[#A1A1AA]">{item.label}</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-white">{talent.reputation[item.key]}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Active Employment OR Recruitment Offer & Negotiation */}
          {activeContract ? (
            <section className="rounded-md border border-[#D4AF37]/35 bg-[#101114] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E8C875]">
                  <ShieldCheck className="h-3.5 w-3.5" /> Active Employment Contract
                </h3>
                <span className="font-mono text-[10px] text-[#A1A1AA]">{activeContract.contractId}</span>
              </div>
              <div className="grid gap-2 text-xs sm:grid-cols-3">
                <div><span className="text-[#71717A]">Role:</span> <span className="text-white">{activeContract.roleLabel}</span></div>
                <div><span className="text-[#71717A]">Salary:</span> <span className="font-mono text-white">{fmtMoney(activeContract.annualSalaryUsd)}/yr</span></div>
                <div><span className="text-[#71717A]">Benefits:</span> <span className="font-mono text-white">{fmtMoney(activeContract.benefitsCostAnnualUsd)}/yr</span></div>
                <div><span className="text-[#71717A]">Fee Paid:</span> <span className="font-mono text-[#E8C875]">{fmtMoney(activeContract.recruitmentFeePaidUsd)}</span></div>
                <div><span className="text-[#71717A]">Training Invested:</span> <span className="font-mono text-white">{fmtMoney(activeContract.trainingInvestedUsd)} ({activeContract.trainingSessions})</span></div>
                <div><span className="text-[#71717A]">Term:</span> <span className="text-white">{activeContract.contractMonths} months</span></div>
              </div>

              <div className="grid gap-3 border-t border-white/10 pt-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <label className="block text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA]">
                    Train Capability (+up to 3 pts · {fmtMoney(trainingCostUsd)})
                    <select
                      value={trainCap}
                      onChange={(e) => setTrainCap(e.target.value as CapabilityKey)}
                      className="mt-1 w-full rounded-md border border-white/15 bg-[#09090B] px-2.5 py-1.5 text-xs text-white"
                    >
                      {CAPABILITY_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {TALENT_CAPABILITY_LABELS[k]} ({effectiveCaps[k]})
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    disabled={Math.floor(availableCashUsd) < trainingCostUsd}
                    onClick={() => onTrain(talent.talentId, trainCap)}
                    className="flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-[#D4AF37]/50 bg-[#D4AF37]/10 text-xs font-semibold text-[#E8C875] hover:bg-[#D4AF37]/20 disabled:opacity-40 cursor-pointer"
                  >
                    <GraduationCap className="h-3.5 w-3.5" /> Fund Training ({fmtMoney(trainingCostUsd)})
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="block text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA]">
                    End Contract (Severance: {fmtMoney(getTerminationCostUsd(activeContract))})
                    <input
                      type="text"
                      value={terminationReason}
                      onChange={(e) => setTerminationReason(e.target.value)}
                      className="mt-1 w-full rounded-md border border-white/15 bg-[#09090B] px-2.5 py-1.5 text-xs text-white"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => onTerminate(activeContract.contractId, terminationReason)}
                    className="h-9 w-full rounded-md border border-white/20 bg-white/5 text-xs font-medium text-[var(--text-primary)] hover:bg-white/10 cursor-pointer"
                  >
                    Terminate Contract (NPC Relationship Kept)
                  </button>
                </div>
              </div>
            </section>
          ) : pendingAcceptedOffer ? (
            <section className="rounded-md border border-[#D4AF37]/45 bg-[#D4AF37]/[0.06] p-3.5 space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E8C875]">Offer Accepted — Ready to Sign</h3>
              <p className="text-xs text-[var(--text-primary)]">{pendingAcceptedOffer.decisionReason}</p>
              <div className="flex flex-wrap justify-between gap-2 text-xs font-mono text-[var(--text-secondary)]">
                <span>One-time Recruitment Fee: <strong className="text-[#E8C875]">{fmtMoney(pendingAcceptedOffer.recruitmentFeeUsd)}</strong></span>
                <span>Annual Salary: {fmtMoney(pendingAcceptedOffer.offeredAnnualSalaryUsd)}/yr</span>
              </div>
              <button
                type="button"
                disabled={!canAffordSigning}
                onClick={() => onConfirmHire(pendingAcceptedOffer.offerId)}
                className="h-9 w-full rounded-md border border-[#D4AF37] bg-[#D4AF37]/20 text-xs font-semibold text-[var(--accent-champagne)] hover:bg-[#D4AF37]/30 disabled:opacity-40 cursor-pointer"
              >
                {canAffordSigning
                  ? `Confirm Hire & Pay ${fmtMoney(pendingAcceptedOffer.recruitmentFeeUsd)} Recruitment Fee`
                  : `Insufficient Corporate Cash (${fmtMoney(pendingAcceptedOffer.recruitmentFeeUsd)} required)`}
              </button>
            </section>
          ) : (
            <section className="rounded-md border border-white/15 bg-[#101114] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D4AF37]">
                  <Briefcase className="h-3.5 w-3.5" /> Recruitment Offer & Negotiation
                </h3>
                <span className="font-mono text-xs text-[#E8C875]">Acceptance Odds: {acceptanceOdds}%</span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                <label className="block text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA]">
                  Entity / Business
                  <select
                    value={businessId}
                    onChange={(e) => setBusinessId(e.target.value)}
                    className="mt-1 w-full rounded-md border border-white/15 bg-[#09090B] px-2.5 py-1.5 text-xs text-white"
                  >
                    {ownedBusinesses.length === 0 ? (
                      <option value="corporate_hq">Corporate HQ</option>
                    ) : (
                      ownedBusinesses.map((b) => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))
                    )}
                  </select>
                </label>
                <label className="block text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA]">
                  Assigned Role
                  <input
                    type="text"
                    value={roleLabel}
                    onChange={(e) => setRoleLabel(e.target.value)}
                    className="mt-1 w-full rounded-md border border-white/15 bg-[#09090B] px-2.5 py-1.5 text-xs text-white"
                  />
                </label>
                <label className="block text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA]">
                  Annual Salary (Whole USD)
                  <input
                    type="text"
                    inputMode="numeric"
                    value={salaryUsd}
                    onChange={(e) => setSalaryUsd(e.target.value)}
                    className="mt-1 w-full rounded-md border border-white/15 bg-[#09090B] px-2.5 py-1.5 font-mono text-xs text-white"
                  />
                </label>
                <label className="block text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA]">
                  Contract Duration
                  <select
                    value={contractMonths}
                    onChange={(e) => setContractMonths(Number(e.target.value) as 12 | 24 | 36 | 48)}
                    className="mt-1 w-full rounded-md border border-white/15 bg-[#09090B] px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value={12}>12 months</option>
                    <option value={24}>24 months</option>
                    <option value={36}>36 months</option>
                    <option value={48}>48 months</option>
                  </select>
                </label>
                <label className="block text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA]">
                  Benefits Package
                  <select
                    value={benefitsTier}
                    onChange={(e) => setBenefitsTier(e.target.value as BenefitsTier)}
                    className="mt-1 w-full rounded-md border border-white/15 bg-[#09090B] px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="standard">Standard (8%)</option>
                    <option value="competitive">Competitive (14%)</option>
                    <option value="executive">Executive (22%)</option>
                  </select>
                </label>
                <label className="block text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA]">
                  Work Conditions
                  <select
                    value={workConditions}
                    onChange={(e) => setWorkConditions(e.target.value as WorkConditionsTier)}
                    className="mt-1 w-full rounded-md border border-white/15 bg-[#09090B] px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="onsite">On-site</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="flexible">Flexible / Remote</option>
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#A1A1AA]">
                <label className="flex items-center gap-2">
                  Perf. Bonus: {bonusPct}%
                  <input
                    type="range"
                    min={0}
                    max={30}
                    step={5}
                    value={bonusPct}
                    onChange={(e) => setBonusPct(Number(e.target.value))}
                    className="accent-[#D4AF37]"
                  />
                </label>
                <span>Benefits Cost: {fmtMoney(benefitsCostAnnual)}/yr · Signing Fee: {fmtMoney(talent.recruitmentFeeUsd)}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  onSubmitOffer({
                    talentId: talent.talentId,
                    businessId,
                    roleId: roleLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'specialist',
                    roleLabel: roleLabel.trim() || talent.occupation,
                    offeredAnnualSalaryUsd: parsedSalary,
                    contractMonths,
                    benefitsTier,
                    workConditions,
                    performanceBonusPct: bonusPct,
                  })
                }
                className="h-9 w-full rounded-md border border-[#D4AF37]/60 bg-[#D4AF37]/15 text-xs font-semibold text-[var(--accent-champagne)] hover:bg-[#D4AF37]/25 cursor-pointer"
              >
                Submit Employment Offer ({acceptanceOdds}% Estimated Acceptance)
              </button>
              <p className="text-[10px] text-[#71717A]">
                One-time Recruitment Fee ({fmtMoney(talent.recruitmentFeeUsd)}) is settled strictly from corporate cash only after offer acceptance. Recurring salary and benefits remain separate.
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
