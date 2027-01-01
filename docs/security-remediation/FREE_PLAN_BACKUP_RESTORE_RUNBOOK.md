# Supabase Free — Manual Backup & Recovery Runbook

**Project:** \`knqzcuzjfdwyglfdxhxy\`  
**Plan constraint:** remain on Supabase Free. No paid branch, backup add-on, or plan upgrade is part of this procedure.  
**Execution status:** procedure prepared; no backup artifact or restore drill has yet been produced.

## 1. Free-plan constraints

Supabase Free does not include automatic daily backups or point-in-time recovery (PITR). Treat manual exports and verified off-site retention as required operational controls.

The documented CLI backup produces separate logical dumps for:
- Custom Postgres roles.
- Database schema.
- Database table data.

A normal database dump does not include the managed Auth and Storage schemas in full, Vault secrets, migration history, Auth provider settings, Storage object bytes, or Edge Function secrets. These must be preserved separately where applicable.

Official documentation:
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
- https://supabase.com/docs/reference/cli/supabase-db-dump

## 2. Project-specific inventory captured in Phase 1

| Component | Observed state at audit time | Recovery treatment |
|---|---|---|
| Application database | 5 tables in bv_private; all row counts 0 | Preserve schema and export data |
| Public application relations | 0 | No app relation data currently present |
| Snapshot bucket | bv-private-snapshots, private | Recreate from canonical migration 003 |
| Snapshot objects | 0 | No object bytes found at audit time |
| Vault | 0 secrets | No secret export needed at audit time |
| Auth | 1 user, 1 Google identity, 1 session | Managed separately from normal pg_dump |
| Edge Functions | 0 | No deployed function source found |
| Migration history | 5 applied versions | SQL sources recovered into supabase/migrations |

These counts are point-in-time facts, not permanent assumptions. Refresh them before every production release and backup.

## 3. Manual logical database export

Run from a trusted administrator workstation with the Supabase CLI and Docker installed. Keep the backup directory outside the Git checkout. Do not put database credentials, OAuth secrets, or dumps in GitHub, build logs, issues, or chat.

The repository now includes `supabase/config.toml` with the local project identifier, PostgreSQL major version 17, and migrations enabled. It contains no database password, access token, or API secret. The root `.gitignore` excludes Supabase CLI local state under `supabase/.temp/` and `supabase/.branches/`.

First authenticate and link the project. The CLI prompts for the database password; do not put it in a shell command.

    supabase login
    supabase link --project-ref knqzcuzjfdwyglfdxhxy

Create a private timestamped export directory:

    BACKUP_DIR="$HOME/Backups/BeyondVigintillion/$(date -u +%Y%m%dT%H%M%SZ)"
    mkdir -p "$BACKUP_DIR"
    chmod 700 "$BACKUP_DIR"

Run the documented Supabase-filtered logical dumps:

    supabase db dump --remote=knqzcuzjfdwyglfdxhxy -f "$BACKUP_DIR/roles.sql" --role-only
    supabase db dump --remote=knqzcuzjfdwyglfdxhxy -f "$BACKUP_DIR/schema.sql"
    supabase db dump --remote=knqzcuzjfdwyglfdxhxy -f "$BACKUP_DIR/data.sql" --use-copy --data-only -x "storage.buckets_vectors" -x "storage.vector_indexes"

Capture migration history separately because it is not included in the normal database dump:

    supabase db dump --remote=knqzcuzjfdwyglfdxhxy -f "$BACKUP_DIR/migration_history_schema.sql" --schema supabase_migrations
    supabase db dump --remote=knqzcuzjfdwyglfdxhxy -f "$BACKUP_DIR/migration_history_data.sql" --use-copy --data-only --schema supabase_migrations

Create and verify checksums:

    cd "$BACKUP_DIR"
    sha256sum roles.sql schema.sql data.sql migration_history_schema.sql migration_history_data.sql > SHA256SUMS
    sha256sum --check SHA256SUMS
    ls -lh

The CLI uses Docker to run pg_dump with Supabase-specific filtering. Do not substitute a raw pg_dump invocation for the documented CLI command: a raw dump can include Supabase-managed internals that cause restore failures. The CLI command accepts a linked project ref or database URL for the remote target.

Encrypt the artifacts before off-site transfer. Store the decryption key separately. Verify the encrypted copies and checksums before removing plaintext local artifacts. Never commit the dump or checksum bundle to this repository.

## 4. Preserve data and configuration outside the normal dump

### Canonical migrations

The repository now contains five recovered applied migrations plus the Remediation A migration under supabase/migrations. Keep the SQL source files and their history in Git. Before backup, capture:

    supabase migration list --remote=knqzcuzjfdwyglfdxhxy

Save that output beside the backup manifest. Do not use migration repair to compensate for missing SQL files; recover the original source and reconcile versions explicitly.

### Authentication and Google identity

The managed Auth schema and provider configuration are not preserved by the normal database dump. Record the following in an access-controlled operations record, without recording secret values:
- User UUID mapping required by application-owned data.
- Enabled provider names.
- Site URL and exact redirect allowlist.
- OAuth callback URL and the protected location of the provider credentials.
- Recovery/reauthentication procedure for the Google-linked account.

The current project has one Google-linked user. Do not directly restore or overwrite Supabase-managed auth tables with ordinary application SQL. Use supported Auth administration workflows if a replacement project ever needs identity recreation, and verify user-ID mapping before reconnecting player-owned rows.

### Storage

The snapshot bucket currently contains zero objects. Its private bucket configuration and four owner-path policies are defined by canonical migration 003. Reapply that migration in a fresh rebuild; do not make the bucket public.

For future backups, inventory Storage object counts, total bytes, paths, content types, and checksums. Export object bytes separately using supported Storage tooling. The database dump only preserves some database metadata and does not preserve object contents.

### Vault and secret material

Vault currently contains zero secrets. Recheck this before every backup. The CLI's normal database dump excludes Vault secret values. Supabase documents a separate Vault export procedure; that export produces plaintext SQL and must be treated as a highly sensitive secret-bearing artifact, encrypted immediately, stored off-site under restricted access, and never committed.

### Edge Functions and project configuration

No Edge Functions were present during the audit. If functions are added later, keep their source versioned and maintain a separate encrypted inventory of required environment secret names and rotation/redeployment steps. Do not copy secret values into documentation or Git.

## 5. Local restore and recovery drill — no paid branch

The local test path uses Docker and the Supabase CLI; it does not require a hosted Supabase development branch or a paid plan.

1. Verify the backup checksums before use.
2. Start a disposable local Supabase stack with a compatible PostgreSQL major version.
3. Replay the canonical migration chain against the local stack only:

       supabase start
       supabase db reset

   Never add a remote target to the reset command. Never run this command against Production.
4. Execute docs/security-remediation/remediation-a-public-default-privileges.verify.sql against the local database. Its probes and simulated rollback must end with ROLLBACK and leave no probe objects or persistent ACL changes.
5. Separately test restoring the logical roles/schema/data dumps into an empty disposable target using the official Supabase restore instructions. Do not restore a full schema dump on top of a database whose migrations already created the same objects.
6. Verify the application schema, table row counts, foreign keys, indexes, sequences, RLS, bucket privacy, Storage policy matrix, and all four RPC function-definition hashes and execute grants.
7. Recreate Auth provider configuration using supported settings. Validate Google sign-in with a test identity and verify any UUID mapping before restoring user-owned application data.
8. Recreate Storage bucket/policies and restore object bytes only if the refreshed inventory contains objects.
9. Record the backup timestamp, checksums, test environment, restore result, recovery point, and known exclusions.

A successful schema replay is not a complete disaster-recovery drill. The Auth and Storage recovery tracks must also be verified for any future non-empty account data or bucket contents.

## 6. Release gate and cadence

While remaining on Free:
- Produce a full manual export before every Production migration that changes schema or data.
- Produce a recurring full export at least weekly while the game is actively used; increase frequency before valuable player progression accumulates.
- Retain encrypted off-site copies and at least one known-good prior backup according to an owner-approved retention schedule.
- Repeat the local recovery drill after material schema, Auth, Storage, or backup-process changes.

**Production blocker:** do not apply Remediation A to Production until a fresh backup has been created, checksums verified, a disposable restore path exercised, and the migration-list comparison checked.

## 7. Current limitation

No Docker, Supabase CLI, psql, or PostgreSQL server binary is installed in the present execution environment. Consequently, no CLI dump, local migration replay, or runtime restore test was performed during this task. This runbook is an operational procedure, not evidence of a completed backup.
