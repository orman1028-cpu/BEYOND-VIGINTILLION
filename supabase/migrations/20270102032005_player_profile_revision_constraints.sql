-- Tighten player profile row invariants: CHECK constraints accept NULL,
-- so require a non-null SHA-256 digest for every committed profile revision.

alter table bv_private.player_profiles
  drop constraint if exists player_profiles_revision_state;

alter table bv_private.player_profiles
  add constraint player_profiles_revision_state check (
    (server_revision = 0 and profile_version = 0 and profile_snapshot is null
      and last_revision_id is null and last_snapshot_sha256 is null)
    or
    (server_revision > 0 and profile_version >= 1 and profile_snapshot is not null
      and last_revision_id is not null
      and last_snapshot_sha256 is not null
      and last_snapshot_sha256 ~ '^[0-9a-f]{64}$')
  );
