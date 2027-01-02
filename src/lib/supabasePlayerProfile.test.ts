import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPrivateProfileAvatarObjectPath,
  isProfileAvatarByteSignatureValid,
  parseSupabasePlayerProfileRevision,
} from './supabasePlayerProfile';

const OWNER_A = '00000000-0000-4000-8000-000000000001';

test('private profile avatar paths are scoped to the owner and allowed MIME extension', () => {
  assert.equal(
    buildPrivateProfileAvatarObjectPath(OWNER_A, 'avatar-1234', 'image/png'),
    OWNER_A + '/avatar-1234.png'
  );
  assert.equal(
    buildPrivateProfileAvatarObjectPath(OWNER_A, 'avatar-1234', 'image/jpeg'),
    OWNER_A + '/avatar-1234.jpg'
  );
  assert.equal(
    buildPrivateProfileAvatarObjectPath(OWNER_A, 'avatar-1234', 'image/webp'),
    OWNER_A + '/avatar-1234.webp'
  );
});

test('private profile avatar paths reject traversal and unsupported formats', () => {
  assert.throws(
    () => buildPrivateProfileAvatarObjectPath(OWNER_A, '../other-user', 'image/png'),
    /media reference/
  );
  assert.throws(
    () => buildPrivateProfileAvatarObjectPath(OWNER_A, 'avatar-1234', 'image/svg+xml'),
    /media reference/
  );
  assert.throws(
    () => buildPrivateProfileAvatarObjectPath('not-a-user-id', 'avatar-1234', 'image/png'),
    /owner ID/
  );
});


test('private profile avatar bytes must match their declared PNG, JPEG, or WebP MIME', () => {
  assert.equal(
    isProfileAvatarByteSignatureValid(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png'),
    true
  );
  assert.equal(
    isProfileAvatarByteSignatureValid(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), 'image/jpeg'),
    true
  );
  assert.equal(
    isProfileAvatarByteSignatureValid(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]), 'image/webp'),
    true
  );
  assert.equal(
    isProfileAvatarByteSignatureValid(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/jpeg'),
    false
  );
  assert.equal(isProfileAvatarByteSignatureValid(new Uint8Array([1, 2, 3]), 'image/png'), false);
});

test('profile revisions parse decimal strings without accepting unsafe integers', () => {
  assert.equal(parseSupabasePlayerProfileRevision('0'), 0);
  assert.equal(parseSupabasePlayerProfileRevision('42'), 42);
  assert.equal(parseSupabasePlayerProfileRevision(7), 7);
  assert.throws(
    () => parseSupabasePlayerProfileRevision('9007199254740992'),
    /unsafe profile revision/
  );
  assert.throws(
    () => parseSupabasePlayerProfileRevision('-1'),
    /unsafe profile revision/
  );
  assert.throws(
    () => parseSupabasePlayerProfileRevision('1.5'),
    /unsafe profile revision/
  );
});
