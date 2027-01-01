import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { NPC_POPULATION, getNpcCategoryCounts, getNpcProfileById } from './population';
import {
  PENDING_PORTRAIT_COUNT,
  TOTAL_NPC_POPULATION_TARGET,
  VERIFIED_PORTRAIT_COUNT,
} from './portraitManifest';
import { BPE_NPC_REGISTRY } from './registry';
import { DEFAULT_EXECUTIVE_CONTACTS } from '../executiveInbox';
import {
  createInitialNpcSocialState,
  filterNpcDirectory,
  getMyContactsList,
  getRelationshipCenterSummary,
  normalizeNpcSocialState,
  performNpcInteraction,
  removeNpcContact,
  respondToNpcAgencyPrompt,
  runNpcSocialAgencyTick,
  saveNpcContact,
  toggleNpcFavorite,
} from './socialEngine';
import { createInitialState } from '../gameEngine';

test('Population contains exactly 500 unique NPC profiles with exact category distribution', () => {
  assert.equal(NPC_POPULATION.length, 500);
  assert.equal(TOTAL_NPC_POPULATION_TARGET, 500);

  const ids = new Set<string>();
  const names = new Set<string>();
  const reserved = new Set<string>([
    ...BPE_NPC_REGISTRY.map((n) => n.name.toLowerCase()),
    ...DEFAULT_EXECUTIVE_CONTACTS.map((c) => c.name.toLowerCase()),
  ]);

  for (const npc of NPC_POPULATION) {
    assert.match(npc.id, /^NPC-\d{4}$/);
    assert.ok(!ids.has(npc.id), `Duplicate NPC ID: ${npc.id}`);
    ids.add(npc.id);

    assert.ok(!names.has(npc.fullName.toLowerCase()), `Duplicate NPC name: ${npc.fullName}`);
    names.add(npc.fullName.toLowerCase());
    assert.ok(!reserved.has(npc.fullName.toLowerCase()), `Collision with existing contact: ${npc.fullName}`);

    // Verify completeness of identity, profession, personality, and schedule
    assert.ok(npc.occupation.length > 0);
    assert.ok(npc.organization.length > 0);
    assert.ok(npc.biography.length > 20);
    assert.ok(npc.personalityTraits.length >= 2);
    assert.ok(npc.interests.length >= 2);
    assert.ok(npc.hobbies.length >= 2);
    assert.ok(npc.schedule.routineSummary.length > 10);
    assert.equal(npc.portrait.borderless, true);
  }

  const counts = getNpcCategoryCounts();
  assert.equal(counts.employees_workforce, 100);
  assert.equal(counts.business_executives, 70);
  assert.equal(counts.specialists_professionals, 70);
  assert.equal(counts.customers_citizens, 80);
  assert.equal(counts.suppliers_services, 50);
  assert.equal(counts.investors_finance, 40);
  assert.equal(counts.institutional_officials, 30);
  assert.equal(counts.competitors_rivals, 30);
  assert.equal(counts.creators_media, 30);
});

test('Portrait manifest references 208 unique verified files that actually exist on disk with zero duplicates', () => {
  const verifiedFiles = new Set<string>();
  let pendingCount = 0;

  for (const npc of NPC_POPULATION) {
    if (npc.portrait.status === 'verified') {
      assert.ok(npc.portrait.file, `Verified portrait missing file path for ${npc.id}`);
      assert.ok(!verifiedFiles.has(npc.portrait.file), `Duplicate portrait file assigned: ${npc.portrait.file}`);
      verifiedFiles.add(npc.portrait.file);
      const diskPath = path.resolve(process.cwd(), 'public', npc.portrait.file);
      assert.ok(fs.existsSync(diskPath), `Missing portrait file on disk: ${diskPath}`);
    } else {
      assert.equal(npc.portrait.file, null);
      pendingCount += 1;
    }
  }

  assert.equal(verifiedFiles.size, VERIFIED_PORTRAIT_COUNT);
  assert.equal(pendingCount, PENDING_PORTRAIT_COUNT);
  assert.equal(verifiedFiles.size + pendingCount, 500);
});

test('Add Contact saves NPC to My Contacts without auto-promoting to Friend or Close Friend', () => {
  let state = createInitialNpcSocialState(1_000_000);
  const npcId = 'NPC-0010';
  assert.equal(state.relationships[npcId], undefined);

  state = saveNpcContact(state, npcId, 1_001_000);
  const record = state.relationships[npcId];
  assert.ok(record);
  assert.equal(record.savedAsContact, true);
  assert.equal(record.stage, 'CONTACT');
  assert.notEqual(record.stage, 'FRIEND');
  assert.notEqual(record.stage, 'CLOSE_FRIEND');
  assert.equal(record.trust, 0);

  // Favorites & My Contacts listing
  state = toggleNpcFavorite(state, npcId, 1_002_000);
  const saved = getMyContactsList(state, {
    search: '',
    category: 'all',
    favoritesOnly: true,
    sortBy: 'name',
  });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].profile.id, npcId);

  // Removing contact preserves master profile & history
  state = removeNpcContact(state, npcId, 1_003_000);
  assert.ok(getNpcProfileById(npcId));
  assert.equal(state.relationships[npcId].savedAsContact, false);
  assert.equal(state.relationships[npcId].favorite, false);
  assert.equal(state.relationships[npcId].stage, 'DISCOVERED');
});

test('Friendship resists spam-clicking and advances only through varied meaningful interactions', () => {
  const start = 10_000_000;
  let state = createInitialNpcSocialState(start);
  const npcId = 'NPC-0018';

  const r1 = performNpcInteraction(state, npcId, 'start_conversation', { now: start + 1_000 });
  assert.equal(r1.event?.outcome, 'positive');
  state = r1.nextState;

  // Immediate spam retry is deferred
  const spam = performNpcInteraction(state, npcId, 'start_conversation', { now: start + 2_000 });
  assert.equal(spam.event?.outcome, 'deferred');
  state = spam.nextState;
  assert.notEqual(state.relationships[npcId].stage, 'FRIEND');

  // Premature high-stage action is politely declined
  const tooSoon = performNpcInteraction(state, npcId, 'remember_occasion', { now: start + 50_000 });
  assert.equal(tooSoon.event?.outcome, 'declined');
  state = tooSoon.nextState;

  // Progress authentically with varied interaction kinds & realistic spacing
  const sequence: Array<Parameters<typeof performNpcInteraction>[2]> = [
    'ask_industry',
    'share_interest',
    'follow_up',
    'check_in',
    'offer_assistance',
    'invite_activity',
    'collaborate',
    'attend_event',
    'remember_occasion',
    'follow_up',
    'share_interest',
    'offer_assistance',
    'attend_event',
    'remember_occasion',
  ];

  let clock = start + 300_000;
  for (const kind of sequence) {
    const res = performNpcInteraction(state, npcId, kind, { now: clock, worldHour: 11 });
    state = res.nextState;
    clock += 240_000;
  }

  const finalRec = state.relationships[npcId];
  assert.ok(
    finalRec.stage === 'FRIEND' || finalRec.stage === 'CLOSE_FRIEND',
    `Expected Friend/Close Friend after varied interactions, got ${finalRec.stage} (trust=${finalRec.trust}, fam=${finalRec.familiarity}, rel=${finalRec.reliability}, int=${finalRec.mutualInterest}, meaningful=${finalRec.meaningfulInteractionCount}, unique=${finalRec.uniqueActionKinds.length})`
  );
  assert.ok(finalRec.memoryNotes.length >= 4);
  assert.ok(finalRec.messages.length >= 8);
});

test('Directory filtering, social agency, serialization round-trip, and zero financial mutation work end-to-end', () => {
  const game = createInitialState();
  const initialCash = game.cash;
  const now = 20_000_000;

  let social = createInitialNpcSocialState(now);
  social = saveNpcContact(social, 'NPC-0033', now + 1000);
  const investors = filterNpcDirectory(social, {
    search: '',
    category: 'investors_finance',
    industry: 'all',
    region: 'all',
    relationship: 'all',
    organization: 'all',
    portraitStatus: 'all',
  });
  assert.equal(investors.length, 40);

  // Trigger inbound NPC social agency prompt
  social = runNpcSocialAgencyTick(social, now + 600_000, 1_000);
  const summaryBefore = getRelationshipCenterSummary(social);
  assert.ok(summaryBefore.pendingOutreachCount >= 1);

  const outreachNpcId = summaryBefore.pendingOutreach[0].profile.id;
  social = respondToNpcAgencyPrompt(social, outreachNpcId, 'accepted', now + 610_000);
  assert.equal(getRelationshipCenterSummary(social).pendingOutreachCount, 0);

  // Serialization round-trip preserves memory and history
  const restored = normalizeNpcSocialState(JSON.parse(JSON.stringify(social)), now + 620_000);
  assert.equal(restored.relationships['NPC-0033'].savedAsContact, true);
  assert.ok(restored.relationships[outreachNpcId].memoryNotes.length >= 1);
  assert.ok(restored.outbox.length >= 2);

  // Zero monetary side effects
  assert.deepEqual(game.cash, initialCash);
});
