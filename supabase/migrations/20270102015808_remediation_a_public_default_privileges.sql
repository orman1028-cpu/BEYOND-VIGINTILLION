-- BEYOND VIGINTILLION
-- Remediation A: public-schema default privilege hardening
-- DRAFT ONLY: do not apply to Production until the missing canonical migration
-- history is recovered into supabase/migrations and this draft passes on an
-- isolated Supabase development branch.
--
-- Audited baseline (PostgreSQL 17.12):
--   postgres/public TABLES default ACL grants anon, authenticated and
--   service_role: MAINTAIN, REFERENCES, TRIGGER, TRUNCATE.
--   postgres/public SEQUENCES default ACL: no API-role grants.
--   postgres/public FUNCTIONS schema ACL: postgres only. PostgreSQL's global
--   default still grants EXECUTE to PUBLIC unless that global default is revoked.
--   No application tables currently exist in public.
--
-- Scope:
--   * Future tables/sequences/functions created by role postgres only.
--   * Existing objects are not changed.
--   * Existing bv_* RPC grants are not changed.
--   * Storage's explicit per-schema defaults are not changed.
--   * The global PUBLIC function-execute revoke is required because PostgreSQL
--     cannot revoke a global default grant using an IN SCHEMA clause. It affects
--     future functions created by postgres in every schema; any such function
--     that needs API execution must receive an explicit GRANT in its migration.
--
-- Supabase Branching executes each migration file inside one transaction.
-- No explicit BEGIN/COMMIT is included here to avoid nesting a migration
-- transaction.

DO $preflight$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION
      'Remediation A must run as postgres; current_user=%', current_user;
  END IF;

  IF current_setting('server_version_num')::integer < 170000 THEN
    RAISE EXCEPTION
      'Remediation A requires PostgreSQL 17+ for MAINTAIN privilege support';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    RAISE EXCEPTION
      'Expected Supabase API roles are missing; refusing to change defaults';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'public') THEN
    RAISE EXCEPTION 'Schema public is missing; refusing to change defaults';
  END IF;
END;
$preflight$;

-- New public tables receive no implicit privileges for API roles.
-- This removes the audited MAINTAIN / REFERENCES / TRIGGER / TRUNCATE grants
-- and also guards against future CRUD grants being added to this default ACL.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON TABLES
  FROM PUBLIC, anon, authenticated, service_role;

-- New public sequences are private by default. API access must be granted
-- explicitly only where a reviewed application design requires it.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON SEQUENCES
  FROM PUBLIC, anon, authenticated, service_role;

-- PostgreSQL grants EXECUTE on new functions to PUBLIC globally by default.
-- This cannot be revoked by an IN SCHEMA clause; it must be a global default
-- privilege change for the postgres object-creator role.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- Also remove any explicit schema-scoped function defaults for Supabase API
-- roles. Existing functions are unaffected; specifically, the four bv_* RPCs
-- retain their current explicit authenticated-only grants.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS
  FROM anon, authenticated, service_role;
