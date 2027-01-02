import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPrivateProfileAvatarObjectPath,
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
