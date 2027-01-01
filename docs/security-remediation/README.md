# Remediation A — Public Default Privilege Hardening

**Status: canonical migration restored and prepared; not applied to Production.**  
**Plan policy: Supabase Free only. No paid project, branch, or add-on has been created.**

## Canonical migration chain

The five original applied SQL migrations were recovered exactly from the live remote table `supabase_migrations.schema_migrations`, column `statements`. All five rows contained one non-null SQL statement string. The repository files were compared byte-for-byte against those remote statement values.

| Version | Migration | Bytes | MD5 of recovered SQL |
|---|---|---:|---|
| `20261230052837` | `001_offline_first_sync_foundation` | 7,862 | `ac8858434cb640d5b77a400287083aa5` |
| `20261230052856` | `002_sync_foreign_key_indexes` | 375 | `242ab13d0adfbcffdaa4db8a3d4a3504` |
| `20261230052904` | `003_private_snapshot_storage` | 1,244 | `59aa1399061cda764491e8b2debccc4a` |
| `20261230052922` | `004_authenticated_offline_sync_rpc` | 7,926 | `f41c485e5c985fe7a8791269e90eea26` |
| `20261230053009` | `005_string_safe_sync_cursors` | 3,841 | `e9ddba35a75ea957b44ecab3ef4f736d` |

The historical rows have no rollback array. No remote migration history was altered during recovery.

The new canonical migration is:

`supabase/migrations/20270102015808_remediation_a_public_default_privileges.sql`

It changes defaults for future objects created by role `postgres`; it does not alter existing objects, the private schema defaults, Storage defaults, or the four current offline-first RPCs.

## Files

- `supabase/migrations/`: six ordered migration files, five recovered from remote history and one new Remediation A migration.
- `supabase/config.toml`: minimal local CLI configuration pinned to PostgreSQL 17; no secrets. Root `.gitignore` excludes local Supabase state directories.
- `docs/security-remediation/LIVE_DEPENDENCY_AUDIT.md`: read-only privilege/dependency findings, four RPC hashes, and analysis of the workforce SQL blueprint.
- `docs/security-remediation/remediation-a-public-default-privileges.rollback.sql`: explicit restoration of the audited pre-change defaults.
- `docs/security-remediation/remediation-a-public-default-privileges.verify.sql`: transaction-scoped behavioural check for new table/sequence/function defaults, four RPC grants and definition hashes, and rollback.

The similarly named SQL path in this documentation folder is only a pointer to the canonical migration; do not maintain a duplicate SQL body.

## Audited baseline

Project: `knqzcuzjfdwyglfdxhxy`, PostgreSQL `17.12.0.012`.

- No application tables or sequences currently exist in `public`.
- Five application tables exist only in `bv_private`, RLS enabled, direct browser access closed by schema privileges and grants.
- The four RPCs are SECURITY DEFINER with an empty `search_path`; only `authenticated` can execute them.
- The current default ACL for future public tables grants `MAINTAIN`, `REFERENCES`, `TRIGGER`, and `TRUNCATE` to `anon`, `authenticated`, and `service_role`.
- The current schema-specific default ACL for public sequences grants none of the API roles.
- PostgreSQL's global default grants `EXECUTE` on new functions to `PUBLIC`; the new migration revokes that global default for future functions created by `postgres`.

See [LIVE_DEPENDENCY_AUDIT.md](./LIVE_DEPENDENCY_AUDIT.md) for detailed dependencies and cross-schema impact.

## Free-plan verification path — no hosted branch charge

No Supabase development branch has been created. Use a local Supabase stack (Docker) to replay the six-file chain and run the transaction-scoped verification script. Keep local commands pointed only at the local stack; never use `--remote` on a reset command.

Recommended local checks once a controlled checkout and Docker runtime are available:

1. `supabase start`
2. `supabase migration list` and inspect the six chronological files.
3. `supabase db reset` against the local stack only, to replay all migrations from empty state.
4. Run the verification SQL against that local database.
5. Confirm the verification's final `ROLLBACK` leaves no probe tables, sequences, functions, or privilege changes.
6. Inspect the local effective grants and all four RPC source hashes.

No local PostgreSQL/Supabase CLI/Docker runtime was available in the current execution environment. Therefore the recovered files have passed remote equality checks and static inspection, but the local replay and SQL runtime test are still pending.

## Free-plan backup and recovery

See [FREE_PLAN_BACKUP_RESTORE_RUNBOOK.md](./FREE_PLAN_BACKUP_RESTORE_RUNBOOK.md) for the manual logical export, migration-history export, separate Auth/Storage/Vault handling, encrypted off-site retention, and the no-cost local recovery path. The runbook is prepared, but no backup artifact or restore drill has yet been produced.

## Production release gates

1. Review the local replay and transaction verification result.
2. Confirm a current manual Free-plan backup and recovery evidence. Do not assume automatic daily backups or PITR are available.
3. Run migration-list comparison against Production and confirm versions `20261230052837` through `20270102015808` are aligned; do not run `migration repair` or `db pull` without a separately reviewed reason.
4. Apply through the approved migration mechanism only after all checks pass.
5. Recheck `pg_default_acl`, the four RPC definition hashes, execute grants, schema USAGE, and RLS after applying.

## Rollback warning

The rollback deliberately restores the weaker baseline: `MAINTAIN`, `REFERENCES`, `TRIGGER`, and `TRUNCATE` defaults for API roles on new public tables, plus global `PUBLIC EXECUTE` for future functions created by `postgres`. Use only as a deliberate rollback after assessing any newer default privilege changes. Existing object ACLs are not modified by this remediation.
