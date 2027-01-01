import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BPE_NPC_REGISTRY,
  ENGLISH_FIRST_NAMES,
  ENGLISH_LAST_NAMES,
  getBpeInstitutionOfficers,
  getBpeStationOfficer,
} from './registry';
import { BPE_INSTITUTIONS } from '../finance/bpeCatalog';
import { DEFAULT_EXECUTIVE_CONTACTS } from '../executiveInbox';
import { createInitialWalletPaymentsState } from '../finance/walletPayments';

const LEGACY_NON_ENGLISH_NAMES = [
  'Haris Santoso',
  'Nadia Putri',
  'Raka Wijaya',
  'Sinta Kusuma',
  'Dion Pratama',
  'Farah Al-Mansoor',
  'Sambelia Cafe',
  'Arief',
  'Bima',
  'Sari',
  'Hendra',
  'Yoga',
  'Fajar',
  'Laras',
  'Pratama',
  'Wijaya',
  'Saputra',
  'Kusuma',
  'Hidayat',
  'Santoso',
  'Nugroho',
  'Lestari',
  'Gunawan',
];

test('NPC registry has unique IDs and zero overlap with Executive Inbox contacts', () => {
  const ids = new Set<string>();
  for (const npc of BPE_NPC_REGISTRY) {
    assert.ok(!ids.has(npc.id), `Duplicate NPC ID: ${npc.id}`);
    ids.add(npc.id);
    assert.ok(npc.name.trim().length > 0);
    assert.ok(npc.role.trim().length > 0);
    assert.ok(npc.initials.length >= 2);
  }

  const execNames = new Set(DEFAULT_EXECUTIVE_CONTACTS.map((c) => c.name));
  for (const npc of BPE_NPC_REGISTRY) {
    assert.ok(!execNames.has(npc.name), `Role collision with Executive Inbox contact: ${npc.name}`);
  }
});

test('All BPE institutions and stations map cleanly to English registry officers', () => {
  for (const inst of BPE_INSTITUTIONS) {
    const officers = getBpeInstitutionOfficers(inst.id);
    assert.equal(inst.officer.id, officers.primary.id);
    assert.equal(inst.officer.name, officers.primary.name);
    if (officers.secondary) {
      assert.equal(inst.secondaryNpc?.id, officers.secondary.id);
      assert.equal(inst.secondaryNpc?.name, officers.secondary.name);
    }
  }

  for (const station of ['hub', 'atm', 'interbank', 'pfm'] as const) {
    const officer = getBpeStationOfficer(station);
    assert.ok(officer.name.length > 0);
    assert.ok(officer.role.length > 0);
  }
});

test('No legacy Indonesian or mixed names remain in BPE registry or English candidate pool', () => {
  const haystack = [
    ...BPE_NPC_REGISTRY.map((n) => n.name),
    ...ENGLISH_FIRST_NAMES,
    ...ENGLISH_LAST_NAMES,
  ];

  for (const banned of LEGACY_NON_ENGLISH_NAMES) {
    assert.ok(!haystack.includes(banned), `Found legacy non-English name in registry/pool: ${banned}`);
  }
});

test('Wallet seed keeps immutable IDs and settlement codes while exposing cohesive English display names', () => {
  const wallet = createInitialWalletPaymentsState(1_700_000_000_000);
  const bistro = wallet.merchants.find((m) => m.id === 'sambelia-cafe');
  assert.ok(bistro, 'Legacy merchant ID sambelia-cafe must remain preserved for save compatibility');
  assert.equal(bistro.displayName, 'Harbour Bistro');
  assert.equal(bistro.settlementAccountCode, 'MERCHANT.SETTLEMENT.SAMBELIA-CAFE');

  const alice = wallet.contacts.find((c) => c.id === 'contact-alba');
  const ryan = wallet.contacts.find((c) => c.id === 'contact-rio');
  assert.equal(alice?.displayName, 'Alice Carter');
  assert.equal(ryan?.displayName, 'Ryan Brooks');
});
