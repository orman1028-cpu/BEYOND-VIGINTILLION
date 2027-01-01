# Remediation A — Live Dependency & Privilege Audit

**Audit mode:** read-only catalog queries and repository source inspection.  
**Project:** Supabase `knqzcuzjfdwyglfdxhxy`, PostgreSQL `17.12.0.012`.  
**Audited against:** Production database state, without applying DDL.

## 1. Schema-level reachability

Current effective schema privileges:

| Role | `public` USAGE | `public` CREATE | `bv_private` USAGE |
|---|---:|---:|---:|
| `anon` | yes | no | no |
| `authenticated` | yes | no | no |
| `service_role` | yes | no | yes |
| `postgres` | yes | yes | yes |

This supports the existing design: browser roles can reach exposed `public` entry points but cannot directly resolve the private schema. The privilege-hardening migration does not alter schema USAGE or CREATE grants.

There are currently **no relations of any kind in schema `public`** (no tables, views, materialized views, or sequences). The five game synchronization tables remain in `bv_private`.

## 2. Four offline-first RPCs — exact live baseline

All four functions were read from `pg_get_functiondef`. Production definition hashes captured for regression checking:

| RPC | SECURITY DEFINER | search_path | anon | authenticated | service_role | Definition MD5 |
|---|---:|---|---:|---:|---:|---|
| `bv_ack_sync_events(uuid,text)` | yes | empty | denied | execute | denied | `4944b49a47e4f93b006e380fd007eab7` |
| `bv_enqueue_command(uuid,uuid,text,smallint,jsonb)` | yes | empty | denied | execute | denied | `6015fbbd5cdc3ec46e523df49db624d6` |
| `bv_pull_sync_events(uuid,text,integer)` | yes | empty | denied | execute | denied | `9e931d53490c44ded1bed6b551575cf1` |
| `bv_register_device(uuid,text,text,text)` | yes | empty | denied | execute | denied | `3c14ca9efcbeddd2ee5a0457af360fab` |

The updated verification SQL now checks both effective EXECUTE grants and the exact function-definition hashes, SECURITY DEFINER flag, and empty `search_path`. This is a regression guard to ensure the migration cannot silently recreate or change the existing offline-first endpoints.

### Function-body dependencies manually confirmed

The dependency catalog for PL/pgSQL does not register every relation/function referenced inside the routine's source body. The following is therefore based on direct source inspection rather than only `pg_depend`.

- All four functions read `auth.uid()` and check `bv_private.device_registry` for the authenticated user's active device.
- `bv_register_device` writes `bv_private.device_registry` and `bv_private.sync_cursors`.
- `bv_enqueue_command` writes/reads `bv_private.sync_commands`; it uses `extensions.digest` (pgcrypto) for the SHA-256 payload hash and `encode`/UTF-8 conversion helpers.
- `bv_pull_sync_events` reads `bv_private.sync_events`.
- `bv_ack_sync_events` reads `bv_private.sync_events` and monotonically updates `bv_private.sync_cursors`.
- Built-in operations such as `jsonb_build_object`, `octet_length`, `greatest`, `coalesce`, and `now` are PostgreSQL built-ins.

The four functions qualify `bv_private` table references and the digest call, and use an empty search path. The `auth.uid()` schema is explicitly named. The proposed migration does not alter these functions or their ACLs.

One non-internal trigger appeared in the broader trigger inventory: `realtime.subscription.tr_check_filters` calls `realtime.subscription_check_filters`. It is a Supabase-managed Realtime object and is outside the scope of this application migration. No application-owned trigger was found on the audited application schemas.

## 3. Default ACLs — full creator-role scope

The complete `pg_default_acl` rows for creator `postgres` were inspected:

| Schema | Object kind | API-role defaults observed |
|---|---|---|
| `public` | tables | `anon`, `authenticated`, `service_role`: `MAINTAIN`, `REFERENCES`, `TRIGGER`, `TRUNCATE` |
| `public` | sequences | none |
| `public` | functions | none in schema-specific ACL; PostgreSQL global default `PUBLIC EXECUTE` still applies |
| `storage` | tables | managed schema ACL explicitly grants broad privileges |
| `storage` | sequences | managed schema ACL explicitly grants sequence privileges |
| `storage` | functions | managed schema ACL explicitly grants `EXECUTE` |
| `bv_private` | tables | `service_role` DML |
| `bv_private` | sequences | `service_role` sequence privileges |

The migration touches only `postgres` defaults for `public`, plus the **global** `postgres` default for future function EXECUTE to `PUBLIC`. It does not edit the `storage` or `bv_private` ACL entries, does not change `supabase_admin` defaults, and does not alter object-level grants.

Important PostgreSQL behavior: schema-level default privileges are additive to global defaults. The global `PUBLIC EXECUTE` revoke therefore must be global to remove the built-in grant. Existing schema-specific grants in managed `storage` remain in effect; do not interpret this migration as disabling Storage's own access model.

## 4. Repository SQL specifications

The main branch contains no `supabase/` directory and no SQL source files for the five already-applied foundation migrations. The repository does contain:

- `docs/BEYOND_VIGINTILLION/04_SUPABASE_BACKEND_DAN_DATABASE.md`: documents the five migration versions, schemas, table shape, RPC behavior, private bucket, and OAuth setup.
- `docs/SUPABASE_FRONTEND_CONFIGURATION.md`: confirms the same five applied migrations, private tables, four public RPCs, and no direct client access to `bv_private`.
- `docs/supabase_workforce_policy_migration.sql`: a future/additive SQL specification, not evidence of an applied migration.

The workforce SQL file proposes six `public.txt_*` tables and SELECT-own RLS policies, but has no explicit GRANT statements and no application RPC/Edge Function definitions. It was not found in the live database: there are no `public` relations. Its RLS policies alone do not grant SQL table privileges. If this blueprint is implemented later, the migration must add only the explicit minimum grants needed for the chosen API path and matching policies. Do not solve that by restoring blanket default grants.

No other repository file contained the five remote migration SQL bodies. The documentation describes their behavior, but it is not a recoverable byte-for-byte source migration history.

## 5. Security consequence and function authoring policy

After Remediation A, every newly created `public` table or sequence owned by `postgres` starts with no implicit API-role privileges. New functions owned by `postgres` no longer inherit global `PUBLIC EXECUTE`.

Any new API function must include explicit, reviewed grants, e.g. revoke execution from `PUBLIC` and grant it only to the intended role. Any function that needs to access user data must still enforce row ownership and use a deliberate SECURITY DEFINER design only when necessary. All SECURITY DEFINER functions must keep an empty search path and schema-qualify referenced objects.

The global function default change covers every schema for future functions created by role `postgres`; this is deliberate and must be stated in code review. It does not retroactively change existing function ACLs. New functions created by another owner role are outside the scope of this migration.

## 6. Remaining limitations

- No Supabase Free development branch was created. Branch creation has a nonzero hourly quote; this project remains on Free.
- No production DDL has been executed.
- No PostgreSQL server/parser or isolated test database was available in the current working environment, so the verification script has not been run against a PostgreSQL engine.
- The five original remote migration files remain unrecovered. Do not create a new CLI migration chain or apply this draft to Production until the baseline is reconciled.
- The verification script's regression hashes are from the live database as of this audit; if a separately approved change legitimately updates an RPC, update the baseline only after reviewing that function's new definition and security properties.

## 7. Next no-cost actions

1. Continue static review of the draft and SQL blueprint dependencies.
2. Recover the five migration source files from the original authoring/workspace or trusted backup if available.
3. Keep Supabase Free; do not create a paid branch or enable paid backup/PITR features.
4. Before any Production application, obtain a verified manual off-site backup/restore plan appropriate to the Free tier and ensure the repository can reproduce the current schema.
