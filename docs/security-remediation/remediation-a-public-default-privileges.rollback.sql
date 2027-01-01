-- BEYOND VIGINTILLION
-- Remediation A rollback: restore the audited pre-change defaults.
--
-- CAUTION:
--   This deliberately restores the weaker pre-change defaults:
--     * MAINTAIN, REFERENCES, TRIGGER, TRUNCATE on new public tables for
--       anon, authenticated and service_role.
--     * Global EXECUTE on future postgres-created functions for PUBLIC.
--   Run only as an intentional rollback, after reviewing changes made since
--   Remediation A. This does not modify grants on existing objects.
--
-- Execute as a single reviewed rollback operation as postgres.

DO $preflight$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION
      'Remediation A rollback must run as postgres; current_user=%', current_user;
  END IF;

  IF current_setting('server_version_num')::integer < 170000 THEN
    RAISE EXCEPTION
      'Remediation A rollback expects PostgreSQL 17+';
  END IF;
END;
$preflight$;

-- Restore the exact table privileges observed before Remediation A.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES
  TO anon, authenticated, service_role;

-- Restore PostgreSQL's original global default EXECUTE privilege.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  GRANT EXECUTE ON FUNCTIONS TO PUBLIC;

-- No sequence privileges and no schema-scoped function grants existed for
-- these API roles in the audited baseline, so the rollback does not add them.
