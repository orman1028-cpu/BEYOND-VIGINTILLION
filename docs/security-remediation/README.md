# Remediation A — Public Default Privilege Hardening

**Status: draft prepared; not applied to Production.**

## Files

- `remediation-a-public-default-privileges.sql`: proposed forward migration.
- `remediation-a-public-default-privileges.rollback.sql`: explicit restoration of the audited pre-change defaults.
- `remediation-a-public-default-privileges.verify.sql`: transactional behavioural test of the forward migration, four existing RPCs, and rollback.

## Audited baseline

Project: `knqzcuzjfdwyglfdxhxy` (PostgreSQL 17.12).

A fresh catalog query confirmed `pg_default_acl` for creator role `postgres`:

- `public` tables: `anon`, `authenticated`, and `service_role` inherit `TRUNCATE`, `REFERENCES`, `TRIGGER`, and PostgreSQL 17 `MAINTAIN`.
- `public` sequences: no default API-role grants.
- `public` functions: the schema-specific ACL contains `postgres` only, but PostgreSQL's global default grants `EXECUTE` to `PUBLIC` unless that global default is revoked.
- Five application tables exist only in `bv_private`; no application tables or sequences currently exist in `public`.
- All five `bv_private` tables are owned by `postgres`, have RLS enabled, and are not directly accessible by `anon` or `authenticated`.
- Four `bv_*` RPCs are SECURITY DEFINER, use an empty search_path, and have explicit EXECUTE for `authenticated` only. This draft does not alter their object ACLs or definitions.

## Design

The forward migration modifies default ACLs only for **future objects created by role `postgres`**. It does not issue table/function GRANT or REVOKE commands against existing objects.

The global `PUBLIC EXECUTE` revocation is intentionally called out: PostgreSQL does not let a schema-scoped default-privilege REVOKE remove an inherited global default. This statement affects future functions created by `postgres` in every schema, not just `public`. Existing per-schema grants remain in place (for example, Storage's separately configured schema defaults). Any new API-callable function must receive an explicit GRANT in the same reviewed migration.

The migration does not change the `bv_private` default ACLs, the service_role grants on existing private tables/sequences, Storage policies, Auth settings, or the four existing offline-first RPCs.

## Critical repository integration gap

The current `main` branch does **not** contain a `supabase/` directory or the five source migration files represented in the remote migration history:

- `20261230052837_001_offline_first_sync_foundation`
- `20261230052856_002_sync_foreign_key_indexes`
- `20261230052904_003_private_snapshot_storage`
- `20261230052922_004_authenticated_offline_sync_rpc`
- `20261230053009_005_string_safe_sync_cursors`

Therefore, these files are stored under `docs/security-remediation/` as a reviewed draft, **not** under `supabase/migrations/`. Do not run `supabase db push` or apply this migration until the canonical five migration sources are recovered and the repository's migration history is reconciled. This prevents creating a misleading/incomplete migration source of truth.

## Required validation before Production

1. Recover and commit the five original migration source files in the canonical migration directory.
2. Obtain approval for an isolated Supabase development branch. The latest branch quote was **US$0.01344/hour**; no branch was created because that incurs cost and explicit approval is required.
3. Apply the forward migration on that isolated branch.
4. Run `remediation-a-public-default-privileges.verify.sql` on the branch. It tests new table, sequence, and function effective privileges; verifies `authenticated` can still execute the four existing `bv_*` RPCs while `anon` and `service_role` cannot; and performs an in-transaction rollback drill.
5. Inspect `pg_default_acl` and all four RPC ACLs after the migration.
6. Confirm backup/recovery readiness before Production. The organization is on Supabase Free, so do not assume automatic backups or PITR are available.
7. Only after all gates pass, place the reviewed SQL in `supabase/migrations/` and apply through the approved migration workflow.

## Additional live dependency audit

See [LIVE_DEPENDENCY_AUDIT.md](./LIVE_DEPENDENCY_AUDIT.md) for the read-only review of public schema reachability, all four live RPC source hashes and function dependencies, complete `postgres` default ACL scope, the existing workforce SQL blueprint, and the effects of the global function EXECUTE change.

The repository's `docs/supabase_workforce_policy_migration.sql` is only a future SQL specification, not an applied migration. It proposes six `public.txt_*` tables with SELECT-own RLS policies but no explicit GRANT statements; a policy does not itself grant table access. Keep this file unexecuted until its intended RPC/server-side access model, minimum grants, and policies are designed together.

## Migration transaction handling

Supabase Branching runs each migration file inside a single transaction. The forward and rollback migration files therefore omit explicit `BEGIN`/`COMMIT` statements. The verification script deliberately opens one transaction and ends with `ROLLBACK` because its purpose is to test both states without persisting probe objects or default-ACL changes.

## Rollback warning

The rollback deliberately restores the weaker baseline: the four table privileges for API roles and global function EXECUTE for `PUBLIC`. Use it only when necessary, after considering any later changes to defaults. It does not remove grants on existing objects because the forward migration never changed existing object ACLs.
