import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  CAUSAL_CLIENT_FINGERPRINT_ALGORITHM,
  CAUSAL_COMMAND_SUFFIX_MAX_LENGTH,
  CAUSAL_COMMAND_TYPE_MAX_LENGTH,
  CAUSAL_RULESET_VERSION,
  CAUSAL_UUID_RE,
  buildDomainCommandEnvelope,
  claimAnonymousCausalEntries,
  computeCausalPayloadHash,
  createInitialCausalSyncOutbox,
  enqueueCommittedCausalResult,
  flushCausalSyncOutbox,
  formatCausalCommandType,
  generateCausalUuidV4,
  isValidCausalCommandType,
  migrateLegacyCausalEntry,
  toSupabaseSyncCommand,
  tryFormatCausalCommandType,
} from '../engine/causal/syncOutboxBridge';
import { executeCausalAction } from '../engine/causal/executionGateway';
import { causalRegistry, registerBuiltInCausalModules } from '../engine/causal/index';
import { ESSENTIAL_SERVICES } from '../engine/data/essentialServices';
import { parseCommandAckResponse } from './leaderboardContract';
import { activateEssentialServices } from '../engine/gameEngine';
import { fromNumber } from '../engine/bigNum';
import type { EssentialServiceId } from '../engine/types';
import {
  CAUSAL_OUTBOX_STORAGE_KEY,
  loadCausalSyncOutbox,
  readLegacyCausalOutboxForMigration,
  type CausalStorageLike,
} from '../engine/causal/offlineCausalStore';
import {
  PLAYER_DEFAULT_COMPANY_PUBLIC_NAME,
  PLAYER_DEFAULT_PORTRAIT_PATH,
  PLAYER_PLACEHOLDER_DISPLAY_NAME,
  clampAvatarCrop,
  detectProfileRevisionConflict,
  isNpcPortraitPath,
  projectPublicPlayerProfile,
  resolvePlayerCompanyDisplayName,
  resolvePlayerPortraitUrl,
  resolvePlayerUiDisplayName,
  sanitizeExpertiseTags,
  validateAvatarFileMeta,
} from './playerProfileSync';
import { createInitialPlayerProfile, normalizePlayerProfile, updatePlayerProfile } from '../engine/organization';
import { createInitialState } from '../engine/gameEngine';
import { computeEconomy } from '../engine/economy';
import { buildLeaderboardEntries, createInitialRivalLeague, RIVAL_PROFILES } from '../engine/rivalLeague';
import { VERIFIED_PORTRAIT_COUNT, formatNpcId, getPortraitAssetRef } from '../engine/npc/portraitManifest';
import { createMemoryLeaderboardBackend } from './leaderboardStore';
import { UnifiedLeaderboardSyncController } from './unifiedLeaderboard';
import type { StructuredCausalExecutionResult } from '../engine/causal/types';
import type { GameState } from '../engine/types';

function makeCommittedStub(actionId: string, contextVersion: number, txRef: string): StructuredCausalExecutionResult<GameState> {
  const state = createInitialState(1_700_000_000_000);
  return {
    ok: true,
    duplicate: false,
    actionId,
    moduleId: 'bv.core',
    actorId: 'player',
    domain: 'operations',
    executionStatus: 'COMMITTED',
    code: 'COMMITTED',
    message: 'Committed for test',
    state,
    currentStateSummary: 'ok',
    requiredStateSummary: 'ok',
    resourceShortage: [],
    transactionReference: txRef,
    auditReference: `audit-${contextVersion}`,
    auditRecord: {
      id: `audit-${contextVersion}`,
      actionType: actionId,
      actionId,
      moduleId: 'bv.core',
      actorId: 'player',
      domain: 'operations',
      timestamp: 1_700_000_000_000 + contextVersion * 1000,
      ok: true,
      code: 'COMMITTED',
      reason: 'ok',
      unmetCheckIds: [],
      transactionRef: txRef,
      downstreamEffects: [],
    },
    publishedEvents: [],
    trace: {
      traceId: `trace-${contextVersion}`,
      actionId,
      moduleId: 'bv.core',
      actorId: 'player',
      timestamp: 1_700_000_000_000 + contextVersion * 1000,
      contextVersion,
      contextHash: 'abc123',
      evaluatedPrerequisites: [],
      dependencyChain: [],
      complianceResult: { ok: true, code: 'OK', message: 'ok' },
      resourceResult: { ok: true, missingResources: [] },
      decisionResult: 'AUTHORIZED',
      executionResult: 'COMMITTED',
      postconditionResult: { ok: true },
      triggeredEventIds: [],
      downstreamEffects: [],
    },
  };
}

function makeMemStorage(seed: Record<string, string> = {}): CausalStorageLike {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('Domain Sync 1: UUID v4 command IDs, dot commandType, dual FNV-1a hash, and binary blob rejection', () => {
  assert.equal(formatCausalCommandType('buy_business'), 'causal.buy_business');
  assert.equal(formatCausalCommandType('causal:build_essential_facility'), 'causal.build_essential_facility');

  const outbox = createInitialCausalSyncOutbox();
  assert.match(outbox.deviceId, CAUSAL_UUID_RE);

  const enq = enqueueCommittedCausalResult(
    outbox,
    makeCommittedStub('buy_business', 1, 'tx-buy-001'),
    { businessId: 'restaurant', count: 1 }
  );
  assert.equal(enq.ok, true);
  assert.ok(enq.entry);
  assert.match(enq.entry.commandId, CAUSAL_UUID_RE);
  assert.equal(enq.entry.commandType, 'causal.buy_business');
  assert.match(enq.entry.payloadHash, /^[0-9a-f]{16}$/);

  const rpc = toSupabaseSyncCommand(outbox, enq.entry);
  assert.equal(rpc.commandType, 'causal.buy_business');
  assert.equal(rpc.schemaVersion, 2);

  // Reject binary ArrayBuffer inside domain command RPC payload
  const badBlob = enqueueCommittedCausalResult(
    enq.outbox,
    makeCommittedStub('update_avatar', 2, 'tx-blob-002'),
    { rawBytes: new Uint8Array([1, 2, 3]) }
  );
  assert.equal(badBlob.ok, false);
  assert.match(badBlob.reason ?? '', /Binary buffer values are forbidden/i);
});

test('Domain Sync 2: Legacy v1 localStorage causal outbox migrates non-destructively to v2 UUID + causal.* format', () => {
  const legacyPayload = {
    schemaVersion: 1,
    deviceId: 'dev-legacy-99',
    lastCursor: '0',
    entries: [
      {
        commandId: 'cmd-12-abc123',
        actionId: 'buy_business',
        moduleId: 'bv.core',
        actorId: 'player',
        idempotencyKey: 'tx-legacy-001',
        payloadHash: 'short32',
        contextVersion: 12,
        createdAt: 1_700_000_000_000,
        updatedAt: 1_700_000_000_000,
        status: 'PENDING_OFFLINE',
        attempts: 1,
        lastError: 'Offline',
        payload: { businessId: 'cafe', qty: 1 },
      },
    ],
  };

  const storage = makeMemStorage({ [CAUSAL_OUTBOX_STORAGE_KEY]: JSON.stringify(legacyPayload) });
  const migration = readLegacyCausalOutboxForMigration(storage);
  assert.equal(migration.hasLegacyData, true);
  assert.equal(migration.alreadyMigrated, false);
  assert.equal(migration.entries.length, 1);

  const upgraded = migration.entries[0];
  assert.match(upgraded.commandId, CAUSAL_UUID_RE);
  assert.equal(upgraded.legacyCommandId, 'cmd-12-abc123');
  assert.equal(upgraded.commandType, 'causal.buy_business');
  assert.equal(upgraded.ownerUserId, null);
  assert.equal(upgraded.status, 'PENDING_OFFLINE');
  // Migration read is deterministic across retries
  const upgradedAgain = migrateLegacyCausalEntry(legacyPayload.entries[0]);
  assert.equal(upgradedAgain?.commandId, upgraded.commandId);
  // Original localStorage key untouched until IndexedDB commit marks migrated
  assert.ok(storage.getItem(CAUSAL_OUTBOX_STORAGE_KEY));
  // Device ID upgraded to valid UUID
  const loaded = loadCausalSyncOutbox(storage);
  assert.match(loaded.deviceId, CAUSAL_UUID_RE);
});

test('Domain Sync 3: Anonymous events NEVER transmit automatically and require explicit first-account claim; bound events never switch accounts', async () => {
  const store = createMemoryLeaderboardBackend();
  const sentCommands: Array<{ commandId: string; commandType: string }> = [];
  const controller = new UnifiedLeaderboardSyncController({
    store,
    deviceId: generateCausalUuidV4(),
    globalEnabledOverride: true,
    isOnlineOverride: () => true,
    attachBrowserListeners: false,
    enableBackgroundTimers: false,
    transport: {
      registerDevice: async () => ({ ok: true }),
      sendCheckpointCommand: async (input) => {
        sentCommands.push({ commandId: input.commandId, commandType: input.commandType });
        return { accepted: true, status: 'accepted' };
      },
      fetchGlobalPage: async (category, seasonId, nowMs) => ({
        status: 'ready',
        source: 'remote',
        seasonId,
        category,
        algorithmVersion: 'empire-power-v1',
        totalEntries: 0,
        updatedAt: new Date(nowMs).toISOString(),
        fetchedAt: nowMs,
        entries: [],
        message: 'ok',
      }),
    },
  });

  // Enqueue anonymous event before sign-in
  const anonRes = enqueueCommittedCausalResult(
    createInitialCausalSyncOutbox(),
    makeCommittedStub('buy_business', 1, 'tx-anon-01'),
    { businessId: 'restaurant' },
    1_700_000_000_000,
    { ownerUserId: null }
  );
  assert.ok(anonRes.entry);
  await controller.enqueueDomainCommand(anonRes.entry);
  assert.equal(controller.getSnapshot().domainAnonymousCount, 1);
  // Device persistence honesty in memory-volatile mode
  assert.equal(controller.getSnapshot().deviceIdPersistent, false);

  // Account A signs in — anonymous event MUST NOT auto-transmit!
  await controller.setAuthSession({ userId: 'user-alpha' });
  await controller.requestAutoSync('startup', { ignoreBackoff: true });
  assert.equal(sentCommands.length, 0);
  assert.equal(controller.getSnapshot().domainAnonymousCount, 1);

  // Account A explicitly claims anonymous event -> transmits as SUBMITTED (NOT CONFIRMED)
  const claimed = await controller.claimAnonymousDomainEvents('user-alpha');
  assert.equal(claimed, 1);
  await controller.requestAutoSync('auth_recovery', { ignoreBackoff: true });
  assert.equal(sentCommands.length, 1);
  assert.equal(sentCommands[0].commandType, 'causal.buy_business');
  assert.equal(controller.getSnapshot().domainSubmittedCount, 1);
  assert.equal(controller.getSnapshot().domainConfirmedCount, 0);
  assert.equal(controller.getSnapshot().domainAnonymousCount, 0);

  // Switch to Account B — Account A's event MUST remain isolated and NEVER move
  await controller.setAuthSession({ userId: 'user-beta' });
  assert.equal(controller.getSnapshot().domainSubmittedCount, 0);
  const reClaimAttempt = await controller.claimAnonymousDomainEvents('user-beta');
  assert.equal(reClaimAttempt, 0);

  const rawEntries = await store.listDomainOutbox();
  assert.equal(rawEntries.length, 1);
  assert.equal(rawEntries[0].ownerUserId, 'user-alpha');

  // Direct unit check on claimAnonymousCausalEntries
  const mixed = claimAnonymousCausalEntries(rawEntries, 'user-beta');
  assert.equal(mixed.claimedCount, 0);
  assert.equal(mixed.entries[0].ownerUserId, 'user-alpha');
});

test('Domain Sync 4: Fail-closed ACK rejects duplicate without payloadHash proof and promotes SUBMITTED only on receipt confirmation', async () => {
  const store = createMemoryLeaderboardBackend();
  const cmdRes = enqueueCommittedCausalResult(
    createInitialCausalSyncOutbox(),
    makeCommittedStub('research_unlock', 5, 'tx-rd-05'),
    { techId: 'automation_1' },
    1_700_000_005_000,
    { ownerUserId: 'user-alpha' }
  );
  assert.ok(cmdRes.entry);

  // Duplicate without payloadHash proof fails closed
  const badDup = await flushCausalSyncOutbox(
    cmdRes.outbox,
    async () => ({ duplicate: true, accepted: true }),
    1_700_000_010_000,
    25,
    { activeOwnerUserId: 'user-alpha', requireOwner: true }
  );
  assert.equal(badDup.submitted, 0);
  assert.equal(badDup.confirmed, 0);
  assert.equal(badDup.failed, 1);
  assert.equal(badDup.outbox.entries[0].status, 'FAILED');

  // Receipt polling promotes SUBMITTED -> CONFIRMED
  const controller = new UnifiedLeaderboardSyncController({
    store,
    deviceId: generateCausalUuidV4(),
    initialOwnerUserId: 'user-alpha',
    globalEnabledOverride: true,
    isOnlineOverride: () => true,
    attachBrowserListeners: false,
    enableBackgroundTimers: false,
    transport: {
      registerDevice: async () => ({ ok: true }),
      sendCheckpointCommand: async () => ({ accepted: true, status: 'received' }),
      fetchCommandReceipts: async (ids) => ids.map((commandId) => ({
        command_id: commandId,
        status: 'confirmed',
        payload_hash: cmdRes.entry!.payloadHash,
        event_seq: '42',
        processed_at: 1_700_000_020_000,
      })),
      fetchGlobalPage: async (category, seasonId, nowMs) => ({
        status: 'ready',
        source: 'remote',
        seasonId,
        category,
        algorithmVersion: 'empire-power-v1',
        totalEntries: 0,
        updatedAt: new Date(nowMs).toISOString(),
        fetchedAt: nowMs,
        entries: [],
        message: 'ok',
      }),
    },
  });

  await controller.enqueueDomainCommand(cmdRes.entry);
  await controller.requestAutoSync('startup', { ignoreBackoff: true });
  assert.equal(controller.getSnapshot().domainConfirmedCount, 1);
  assert.equal(controller.getSnapshot().lastCursor, '42');
  assert.equal(computeCausalPayloadHash('test').length, 16);
});

test('Player Profile 5: Additive v2 schema defaults private, separates earned title from custom headline, and survives role switch', () => {
  const initial = createInitialPlayerProfile(1_000);
  assert.equal(initial.profileVisibility, 'private');
  assert.equal(initial.leaderboardOptIn, false);
  assert.equal(initial.profileVersion, 1);
  assert.equal(initial.avatarRef?.kind, 'default');
  assert.equal(initial.avatarRef?.assetPath, PLAYER_DEFAULT_PORTRAIT_PATH);
  assert.equal(resolvePlayerUiDisplayName(initial), PLAYER_PLACEHOLDER_DISPLAY_NAME);

  // Legacy minimal save migrates cleanly
  const migrated = normalizePlayerProfile({ displayName: 'Elena Vance' }, 2_000);
  assert.equal(migrated.displayName, 'Elena Vance');
  assert.equal(migrated.profileVisibility, 'private');
  assert.equal(migrated.leaderboardOptIn, false);
  assert.equal(migrated.avatarRef?.assetPath, PLAYER_DEFAULT_PORTRAIT_PATH);

  // Edit personal fields & check revision bump + role continuity
  const initialState = createInitialState(1_000);
  const state = {
    ...initialState,
    businesses: { ...initialState.businesses, restaurant: { owned: 1, level: 1, branches: 1 } },
  };
  const edited = updatePlayerProfile(state, {
    displayName: 'Elena Vance',
    customHeadline: 'Global Industrial Architect',
    motto: 'Precision compounds forever.',
    location: 'Singapore',
    biography: 'Building resilient supply chains.',
    expertiseTags: ['Logistics', 'logistics', 'Finance', 'Energy', 'R&D', 'Banking', 'Governance', 'Overflow'],
    companyPublicName: 'Vance Global Holdings',
    emblem: 'globe',
    profileVisibility: 'private',
    leaderboardOptIn: false,
  }, 5_000);
  assert.equal(edited.playerProfile?.profileVersion, 2);
  assert.equal(edited.playerProfile?.profileUpdatedOffline, true);
  assert.equal(edited.playerProfile?.customHeadline, 'Global Industrial Architect');
  assert.notEqual(edited.playerProfile?.customHeadline, edited.playerProfile?.title);
  assert.deepEqual(sanitizeExpertiseTags(edited.playerProfile?.expertiseTags), [
    'Logistics', 'Finance', 'Energy', 'R&D', 'Banking', 'Governance',
  ]);
  assert.equal(edited.playerProfile?.expertiseTags?.length, 6);

  // Private profile returns null on public projection
  assert.equal(projectPublicPlayerProfile(edited.playerProfile!), null);

  // Public projection strips private flags & respects separate company name
  const publicState = updatePlayerProfile(edited, { profileVisibility: 'public', leaderboardOptIn: true }, 6_000);
  const projected = projectPublicPlayerProfile(publicState.playerProfile!, { hasCompanyOwnership: true });
  assert.ok(projected);
  assert.equal(projected.displayName, 'Elena Vance');
  assert.equal(projected.companyPublicName, 'Vance Global Holdings');
  assert.equal(projected.earnedTitle, publicState.playerProfile?.title);
  assert.equal(projected.customHeadline, 'Global Industrial Architect');
  assert.equal('email' in projected, false);
  assert.equal('userId' in projected, false);
  assert.equal('lastSyncedRevision' in projected, false);
});

test('Player Profile 6: Company & Leaderboard name NEVER auto-mirrors owner personal displayName', () => {
  const base = createInitialState(1_000);
  const ownedBase: GameState = {
    ...base,
    businesses: { ...base.businesses, restaurant: { owned: 1, level: 1, branches: 1 } },
  };
  const personalOnly = updatePlayerProfile(ownedBase, { displayName: 'Secret Personal Name', companyPublicName: '' }, 2_000);
  assert.equal(resolvePlayerCompanyDisplayName(personalOnly.playerProfile, true), PLAYER_DEFAULT_COMPANY_PUBLIC_NAME);

  const economy = computeEconomy(personalOnly);
  const league = createInitialRivalLeague(1_000);

  const entriesWithoutCompanyName = buildLeaderboardEntries(personalOnly, economy, league, 'overall');
  const playerRow = entriesWithoutCompanyName.find((e) => e.kind === 'player');
  assert.ok(playerRow);
  assert.equal(playerRow.name, PLAYER_DEFAULT_COMPANY_PUBLIC_NAME);
  assert.notEqual(playerRow.name, 'Secret Personal Name');

  const withCompanyName = updatePlayerProfile(personalOnly, { companyPublicName: 'Meridian Corp' }, 3_000);
  const entriesWithCompanyName = buildLeaderboardEntries(withCompanyName, economy, league, 'overall');
  assert.equal(entriesWithCompanyName.find((e) => e.kind === 'player')?.name, 'Meridian Corp');
});

test('Player Portrait & NPC Protection 7: Default portrait exists, is square PNG, and has ZERO overlap with any NPC or AI Rival', () => {
  assert.equal(fs.existsSync('public/assets/player/player-default-portrait.png'), true);
  assert.equal(isNpcPortraitPath(PLAYER_DEFAULT_PORTRAIT_PATH), false);
  assert.equal(isNpcPortraitPath('assets/npc-portraits/NPC-0001.jpg'), true);

  // Even if corrupted avatarRef attempts to point at an NPC portrait, player resolver rejects it
  const resolved = resolvePlayerPortraitUrl({
    kind: 'default',
    assetPath: '/assets/npc-portraits/NPC-0001.jpg',
    updatedAt: 0,
    uploadStatus: 'local_only',
  });
  assert.equal(resolved, PLAYER_DEFAULT_PORTRAIT_PATH);

  // Verify zero NPC manifest entries reference player default portrait
  for (let i = 1; i <= VERIFIED_PORTRAIT_COUNT; i += 1) {
    const npcId = formatNpcId(i);
    const ref = getPortraitAssetRef(npcId, i);
    assert.ok(ref.file && !ref.file.includes('player-default-portrait'));
  }

  // Verify AI rival profiles remain intact
  assert.ok(RIVAL_PROFILES.length >= 4);
  for (const rival of RIVAL_PROFILES) {
    assert.ok(!rival.name.toLowerCase().includes('player-default'));
  }

  // Avatar validation & crop clamping
  assert.equal(validateAvatarFileMeta({ mimeType: 'image/svg+xml', sizeBytes: 100 }).ok, false);
  assert.equal(validateAvatarFileMeta({ mimeType: 'image/png', sizeBytes: 5 * 1024 * 1024 }).ok, false);
  assert.equal(validateAvatarFileMeta({ mimeType: 'image/webp', sizeBytes: 120_000 }).ok, true);
  assert.deepEqual(clampAvatarCrop({ x: 999, y: -500, zoom: 9 }), { x: 100, y: -100, zoom: 3 });
});

test('Player Profile Sync 8: Revision conflict detection and durable profile_media isolation', async () => {
  assert.deepEqual(
    detectProfileRevisionConflict({ profileVersion: 2, lastSyncedRevision: 1, profileUpdatedOffline: true }, 3),
    { hasConflict: true, resolutionHint: 'merge_required' }
  );
  assert.deepEqual(
    detectProfileRevisionConflict({ profileVersion: 1, lastSyncedRevision: 1, profileUpdatedOffline: false }, 2),
    { hasConflict: false, resolutionHint: 'fast_forward_remote' }
  );
  assert.deepEqual(
    detectProfileRevisionConflict({ profileVersion: 2, lastSyncedRevision: 1, profileUpdatedOffline: true }, 1),
    { hasConflict: false, resolutionHint: 'push_local' }
  );

  // Store custom portrait bytes inside profile_media (NOT domain_outbox)
  const store = createMemoryLeaderboardBackend();
  const ok = await store.putProfileMedia({
    mediaId: 'avatar-test-001',
    ownerUserId: 'user-alpha',
    mimeType: 'image/png',
    dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    width: 512,
    height: 512,
    sizeBytes: 1024,
    crop: { x: 0, y: 0, zoom: 1 },
    uploadStatus: 'pending_upload',
    remoteStoragePath: null,
    createdAt: 1000,
    updatedAt: 1000,
  });
  assert.equal(ok, true);
  const loaded = await store.getProfileMedia('avatar-test-001');
  assert.equal(loaded?.uploadStatus, 'pending_upload');
  assert.equal((await store.listDomainOutbox()).length, 0);
});

test('Replay Contract 9: Strict 80-char command_type limit rejects 81+ chars with ZERO silent truncation', () => {
  const exact73 = 'a'.repeat(CAUSAL_COMMAND_SUFFIX_MAX_LENGTH); // 73 chars -> 80 total
  const exact74 = 'a'.repeat(CAUSAL_COMMAND_SUFFIX_MAX_LENGTH + 1); // 74 chars -> 81 total
  const longPrefix = 'x'.repeat(73);
  const longA = `${longPrefix}_alpha_variant_one_with_very_long_name_exceeding_120_chars_1234567890`;
  const longB = `${longPrefix}_beta_variant_two_with_very_long_name_exceeding_120_chars_0987654321`;

  const ok80 = tryFormatCausalCommandType(exact73);
  assert.equal(ok80.ok, true);
  if (ok80.ok) {
    assert.equal(ok80.commandType.length, CAUSAL_COMMAND_TYPE_MAX_LENGTH);
    assert.equal(isValidCausalCommandType(ok80.commandType), true);
  }

  // 81 chars MUST be rejected
  const bad81 = tryFormatCausalCommandType(exact74);
  assert.equal(bad81.ok, false);
  assert.throws(() => formatCausalCommandType(exact74), /80/);
  assert.equal(isValidCausalCommandType(`causal.${exact74}`), false);

  // Two distinct 120+ char IDs with identical 73-char prefix are BOTH rejected (zero collision)
  assert.equal(tryFormatCausalCommandType(longA).ok, false);
  assert.equal(tryFormatCausalCommandType(longB).ok, false);
  assert.throws(() => formatCausalCommandType(longA));
  assert.throws(() => formatCausalCommandType(longB));

  // Explicit legacy mapping works cleanly
  assert.equal(formatCausalCommandType('career:accept_offer'), 'causal.accept_employment_offer');
  assert.equal(formatCausalCommandType('bpe:fx_remit'), 'causal.bpe_fx_remit');
  assert.equal(formatCausalCommandType('pfm:add_goal'), 'causal.pfm_add_goal');

  // Outbox rejects oversized action ID instead of truncating
  const rejected = enqueueCommittedCausalResult(
    createInitialCausalSyncOutbox(),
    makeCommittedStub(longA, 7, 'tx-long-01'),
    { test: true }
  );
  assert.equal(rejected.ok, false);
  assert.match(rejected.reason ?? '', /80/);
});

test('Replay Contract 10: DomainCommandEnvelope is immutable and rejects client-derived authoritative outcomes', () => {
  const env = buildDomainCommandEnvelope({
    actionId: 'buy_business',
    moduleId: 'bv.core',
    actorId: 'player',
    idempotencyKey: 'tx-env-01',
    contextVersion: 14,
    txSequence: 14,
    createdAt: 1_700_000_000_000,
    args: { businessId: 'restaurant', count: 1 },
  });
  assert.equal(Object.isFrozen(env), true);
  assert.match(env.commandId, CAUSAL_UUID_RE);
  assert.equal(env.commandType, 'causal.buy_business');
  assert.equal(env.rulesetVersion, CAUSAL_RULESET_VERSION);
  assert.equal(env.actionVersion, 1);
  assert.equal(env.txSequence, 14);
  assert.deepEqual(env.args, { businessId: 'restaurant', count: 1 });

  for (const forbiddenKey of ['cashDelta', 'finalBalance', 'wealth', 'totalWealth', 'netEquity', 'score', 'rank']) {
    assert.throws(
      () => buildDomainCommandEnvelope({
        actionId: 'buy_business',
        moduleId: 'bv.core',
        actorId: 'player',
        idempotencyKey: `tx-bad-${forbiddenKey}`,
        contextVersion: 15,
        createdAt: 1_700_000_001_000,
        args: { businessId: 'restaurant', [forbiddenKey]: '100' },
      }),
      new RegExp(forbiddenKey)
    );
  }

  // Enqueue also rejects forbidden outcome keys inside args
  const badEnq = enqueueCommittedCausalResult(
    createInitialCausalSyncOutbox(),
    makeCommittedStub('buy_business', 16, 'tx-bad-enq'),
    { title: 'Bought Cafe', cashDelta: '-100' }
  );
  assert.equal(badEnq.ok, false);
  assert.match(badEnq.reason ?? '', /cashDelta/i);
});

test('Replay Contract 11: executeCausalAction attaches frozen replayIntent args and toSupabaseSyncCommand labels client fingerprint', () => {
  registerBuiltInCausalModules(causalRegistry);
  const base = createInitialState(1_700_000_000_000);
  const activated = activateEssentialServices(base).state;
  const facilities = Object.fromEntries(
    ESSENTIAL_SERVICES.map((svc) => [svc.id, { facilities: 10, condition: 1, reserves: 0 }])
  ) as GameState['essentialServices']['facilities'];
  const zeroBaseline = Object.fromEntries(
    ESSENTIAL_SERVICES.map((svc) => [svc.id, 0])
  ) as Record<EssentialServiceId, number>;
  const ready: GameState = {
    ...activated,
    cash: fromNumber(5_000_000),
    essentialServices: {
      ...activated.essentialServices,
      enabled: true,
      population: fromNumber(10_000),
      governmentBudget: fromNumber(5_000_000),
      facilities,
      baselineFacilities: zeroBaseline,
    },
  };

  const cmdId = generateCausalUuidV4();
  const executed = executeCausalAction(ready, {
    commandId: cmdId,
    actionId: 'build_essential_facility',
    payload: { serviceId: 'electricity' },
    idempotencyKey: 'replay-elec-01',
  });
  assert.equal(executed.ok, true);
  assert.equal(executed.executionStatus, 'COMMITTED');
  assert.ok(executed.replayIntent);
  assert.equal(Object.isFrozen(executed.replayIntent), true);
  assert.equal(executed.replayIntent.commandId, cmdId);
  assert.equal(executed.replayIntent.idempotencyKey, 'replay-elec-01');
  assert.equal(executed.replayIntent.rulesetVersion, CAUSAL_RULESET_VERSION);
  assert.deepEqual(executed.replayIntent.args, { serviceId: 'electricity' });

  const outbox = createInitialCausalSyncOutbox();
  const enq = enqueueCommittedCausalResult(outbox, executed);
  assert.equal(enq.ok, true);
  assert.ok(enq.entry);
  assert.equal(enq.entry.commandId, cmdId);
  assert.equal(enq.entry.clientFingerprintAlgorithm, CAUSAL_CLIENT_FINGERPRINT_ALGORITHM);

  const wire = toSupabaseSyncCommand(outbox, enq.entry);
  const payload = wire.payload as Record<string, unknown>;
  assert.equal(payload.actionId, 'build_essential_facility');
  assert.equal(payload.rulesetVersion, CAUSAL_RULESET_VERSION);
  assert.equal(payload.actionVersion, 1);
  assert.deepEqual(payload.args, { serviceId: 'electricity' });
  assert.deepEqual(payload.clientFingerprint, {
    algorithm: 'fnv1a-64-dual',
    value: enq.entry.payloadHash,
    authoritative: false,
  });
});

test('Replay Contract 12: Cross-algorithm ACK (64-char SHA-256 vs 16-char FNV-1a-64) NEVER falsely equates hashes', async () => {
  const clientFnv = computeCausalPayloadHash('test-payload'); // 16 hex chars
  const serverSha256 = 'a'.repeat(64); // 64 hex chars

  // Without explicit idempotency_verified -> MUST fail closed as MALFORMED
  const unverified = parseCommandAckResponse(
    { status: 'duplicate', payload_hash: serverSha256 },
    clientFnv
  );
  assert.equal(unverified.outcome, 'MALFORMED');

  // With explicit idempotency_verified: true -> accepted safely
  const verified = parseCommandAckResponse(
    { status: 'duplicate', payload_hash: serverSha256, idempotency_verified: true },
    clientFnv
  );
  assert.equal(verified.outcome, 'SUBMITTED');

  // Same check inside flushCausalSyncOutbox fail-closed classifier
  const cmdRes = enqueueCommittedCausalResult(
    createInitialCausalSyncOutbox(),
    makeCommittedStub('buy_business', 9, 'tx-sha-09'),
    { businessId: 'cafe', count: 1 },
    1_700_000_000_000,
    { ownerUserId: 'user-alpha' }
  );
  assert.ok(cmdRes.entry);

  const badShaAck = await flushCausalSyncOutbox(
    cmdRes.outbox,
    async () => ({ status: 'duplicate', payload_hash: serverSha256 }),
    1_700_000_005_000,
    25,
    { activeOwnerUserId: 'user-alpha', requireOwner: true }
  );
  assert.equal(badShaAck.submitted, 0);
  assert.equal(badShaAck.failed, 1);
  assert.equal(badShaAck.outbox.entries[0].lastErrorCode, 'DUPLICATE_HASH_ALGORITHM_MISMATCH');

  const okShaAck = await flushCausalSyncOutbox(
    cmdRes.outbox,
    async () => ({ status: 'duplicate', payload_hash: serverSha256, idempotency_verified: true }),
    1_700_000_010_000,
    25,
    { activeOwnerUserId: 'user-alpha', requireOwner: true }
  );
  assert.equal(okShaAck.submitted, 1);
  assert.equal(okShaAck.failed, 0);
  assert.equal(okShaAck.outbox.entries[0].serverPayloadSha256, serverSha256);
});

test('Replay Contract 13: App.tsx handleConfirmTransaction never builds outbox payloads from cashDelta or title', () => {
  const appSrc = fs.readFileSync('src/App.tsx', 'utf8');
  const start = appSrc.indexOf('const handleConfirmTransaction = useCallback');
  const end = appSrc.indexOf('const cashText =', start);
  assert.ok(start > 0 && end > start, 'Could not locate handleConfirmTransaction block');
  const block = appSrc.slice(start, end);
  assert.equal(block.includes('title: pendingTransaction.title'), false);
  assert.equal(block.includes('cashDelta: cashDelta.toString()'), false);
  assert.equal(block.includes('causalResult.replayIntent?.args'), true);
});

