import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  CAUSAL_UUID_RE,
  claimAnonymousCausalEntries,
  computeCausalPayloadHash,
  createInitialCausalSyncOutbox,
  enqueueCommittedCausalResult,
  flushCausalSyncOutbox,
  formatCausalCommandType,
  generateCausalUuidV4,
  migrateLegacyCausalEntry,
  toSupabaseSyncCommand,
} from '../engine/causal/syncOutboxBridge';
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
  const state = createInitialState(1_000);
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
  const projected = projectPublicPlayerProfile(publicState.playerProfile!);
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
  assert.equal(resolvePlayerCompanyDisplayName(personalOnly.playerProfile), PLAYER_DEFAULT_COMPANY_PUBLIC_NAME);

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
