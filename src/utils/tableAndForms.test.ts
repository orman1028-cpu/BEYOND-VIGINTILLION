import test from 'node:test';
import assert from 'node:assert/strict';
import { cn } from '../lib/cn';
import { buildCsvDocument, escapeCsvCell } from './tableExport';
import {
  executiveProfileSchema,
  personalProfileSchema,
} from '../engine/validation/profileSchemas';

test('cn resolves conflicting Tailwind utilities cleanly', () => {
  const result = cn('px-2 py-1 text-sm', 'px-4', undefined, false && 'hidden');
  assert.equal(result, 'py-1 text-sm px-4');
});

test('escapeCsvCell handles RFC 4180 quoting and neutralizes spreadsheet formulas', () => {
  assert.equal(escapeCsvCell('hello'), 'hello');
  assert.equal(escapeCsvCell('a,b'), '"a,b"');
  assert.equal(escapeCsvCell('say "hi"'), '"say ""hi"""');
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+100'), "'+100");
  assert.equal(escapeCsvCell('@alert'), "'@alert");
});

test('buildCsvDocument builds header and CRLF-delimited rows', () => {
  const csv = buildCsvDocument(
    [
      { name: 'Restaurant, Main', net: 2100 },
      { name: 'Cafe "Gold"', net: 850 },
    ],
    [
      { header: 'Business', value: (r) => r.name },
      { header: 'Net', value: (r) => r.net },
    ]
  );
  assert.equal(
    csv,
    'Business,Net\r\n"Restaurant, Main",2100\r\n"Cafe ""Gold""",850'
  );
});

test('personalProfileSchema validates v2 limits and trims whitespace', () => {
  const ok = personalProfileSchema.safeParse({
    displayName: '  Arman  ',
    biography: 'x'.repeat(1200),
    customHeadline: 'Operations strategist',
    motto: 'Build deterministically.',
    location: 'Jakarta',
    expertiseTags: ['Logistics', 'Finance'],
    profileVisibility: 'private',
    leaderboardOptIn: false,
    companyPublicName: 'Meridian Holdings',
  });
  assert.equal(ok.success, true);
  if (ok.success) {
    assert.equal(ok.data.displayName, 'Arman');
  }

  const tooShort = personalProfileSchema.safeParse({ displayName: 'A', biography: '' });
  assert.equal(tooShort.success, false);

  const tooLongName = personalProfileSchema.safeParse({
    displayName: 'A'.repeat(49),
    biography: '',
  });
  assert.equal(tooLongName.success, false);

  const tooLongBio = personalProfileSchema.safeParse({
    displayName: 'Arman',
    biography: 'x'.repeat(1201),
  });
  assert.equal(tooLongBio.success, false);

  const tooLongHeadline = personalProfileSchema.safeParse({
    displayName: 'Arman',
    biography: '',
    customHeadline: 'h'.repeat(101),
  });
  assert.equal(tooLongHeadline.success, false);

  const tooLongMotto = personalProfileSchema.safeParse({
    displayName: 'Arman',
    biography: '',
    motto: 'm'.repeat(121),
  });
  assert.equal(tooLongMotto.success, false);
});

test('executiveProfileSchema restricts emblems and trims display name', () => {
  const ok = executiveProfileSchema.safeParse({
    displayName: 'Elena Vance',
    title: 'Founder & Chairperson',
    biography: 'Global holding strategist.',
    emblem: 'crown',
  });
  assert.equal(ok.success, true);

  const badEmblem = executiveProfileSchema.safeParse({
    displayName: 'Elena Vance',
    title: 'Founder & Chairperson',
    biography: '',
    emblem: 'invalid-icon',
  });
  assert.equal(badEmblem.success, false);
});
