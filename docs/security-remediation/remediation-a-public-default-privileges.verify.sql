-- BEYOND VIGINTILLION
-- Remediation A behavioural verification and rollback drill.
--
-- Run ONLY on an isolated Supabase development branch or disposable database.
-- The script applies the proposed default changes inside one transaction,
-- creates temporary public objects to test effective privileges, executes the
-- paired rollback, tests the original defaults, and finally ROLLBACKs so that
-- no objects or default-ACL changes persist.
--
-- Requires PostgreSQL 17+ and execution as postgres.
-- Do not run on Production.

BEGIN;

DO $preflight$
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION
      'Verification must run as postgres; current_user=%', current_user;
  END IF;

  IF current_setting('server_version_num')::integer < 170000 THEN
    RAISE EXCEPTION 'Verification requires PostgreSQL 17+';
  END IF;

  IF to_regclass('public.bv_remediation_a_probe_table') IS NOT NULL
     OR to_regclass('public.bv_remediation_a_probe_sequence') IS NOT NULL
     OR to_regprocedure('public.bv_remediation_a_probe_function()') IS NOT NULL
     OR to_regclass('public.bv_remediation_a_rollback_probe_table') IS NOT NULL
     OR to_regclass('public.bv_remediation_a_rollback_probe_sequence') IS NOT NULL
     OR to_regprocedure('public.bv_remediation_a_rollback_probe_function()') IS NOT NULL THEN
    RAISE EXCEPTION
      'A probe object already exists; refusing to overwrite it';
  END IF;
END;
$preflight$;

-- Apply the same statements as the proposed migration, within this test
-- transaction only.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON TABLES
  FROM PUBLIC, anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON SEQUENCES
  FROM PUBLIC, anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS
  FROM anon, authenticated, service_role;

-- Objects created after the hardening must not inherit API-role access.
CREATE TABLE public.bv_remediation_a_probe_table (id bigint);
CREATE SEQUENCE public.bv_remediation_a_probe_sequence;
CREATE FUNCTION public.bv_remediation_a_probe_function()
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS 'SELECT 1';

DO $verify_hardened$
DECLARE
  v_role text;
  v_privilege text;
  v_rpc regprocedure;
  v_rpcs regprocedure[] := ARRAY[
    'public.bv_register_device(uuid,text,text,text)'::regprocedure,
    'public.bv_enqueue_command(uuid,uuid,text,smallint,jsonb)'::regprocedure,
    'public.bv_pull_sync_events(uuid,text,integer)'::regprocedure,
    'public.bv_ack_sync_events(uuid,text)'::regprocedure
  ];
BEGIN
  FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    FOREACH v_privilege IN ARRAY ARRAY[
      'SELECT', 'INSERT', 'UPDATE', 'DELETE',
      'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'
    ] LOOP
      IF has_table_privilege(
        v_role, 'public.bv_remediation_a_probe_table', v_privilege
      ) THEN
        RAISE EXCEPTION
          'HARDENING FAILED: role % has % on new public table',
          v_role, v_privilege;
      END IF;
    END LOOP;

    FOREACH v_privilege IN ARRAY ARRAY['USAGE', 'SELECT', 'UPDATE'] LOOP
      IF has_sequence_privilege(
        v_role, 'public.bv_remediation_a_probe_sequence', v_privilege
      ) THEN
        RAISE EXCEPTION
          'HARDENING FAILED: role % has % on new public sequence',
          v_role, v_privilege;
      END IF;
    END LOOP;

    IF has_function_privilege(
      v_role,
      'public.bv_remediation_a_probe_function()',
      'EXECUTE'
    ) THEN
      RAISE EXCEPTION
        'HARDENING FAILED: role % can execute a new public function',
        v_role;
    END IF;
  END LOOP;

  IF has_schema_privilege('anon', 'bv_private', 'USAGE')
     OR has_schema_privilege('authenticated', 'bv_private', 'USAGE') THEN
    RAISE EXCEPTION
      'PRIVATE SCHEMA REGRESSION: API role gained bv_private schema usage';
  END IF;

  IF has_table_privilege(
       'authenticated', 'bv_private.device_registry', 'SELECT'
     )
     OR has_table_privilege(
       'authenticated', 'bv_private.sync_commands', 'INSERT'
     ) THEN
    RAISE EXCEPTION
      'PRIVATE TABLE REGRESSION: authenticated gained direct table access';
  END IF;

  FOREACH v_rpc IN ARRAY v_rpcs LOOP
    IF NOT has_function_privilege('authenticated', v_rpc, 'EXECUTE') THEN
      RAISE EXCEPTION
        'RPC REGRESSION: authenticated lost EXECUTE on %', v_rpc;
    END IF;

    IF has_function_privilege('anon', v_rpc, 'EXECUTE')
       OR has_function_privilege('service_role', v_rpc, 'EXECUTE') THEN
      RAISE EXCEPTION
        'RPC REGRESSION: unexpected API role can execute %', v_rpc;
    END IF;
  END LOOP;

  -- Lock the canonical live Production function bodies as the regression
  -- baseline. The migration must not recreate or alter any offline-first RPC.
  IF md5(pg_get_functiondef(
       'public.bv_ack_sync_events(uuid,text)'::regprocedure
     )) <> '4944b49a47e4f93b006e380fd007eab7' THEN
    RAISE EXCEPTION 'RPC REGRESSION: bv_ack_sync_events definition changed';
  END IF;

  IF md5(pg_get_functiondef(
       'public.bv_enqueue_command(uuid,uuid,text,smallint,jsonb)'::regprocedure
     )) <> '6015fbbd5cdc3ec46e523df49db624d6' THEN
    RAISE EXCEPTION 'RPC REGRESSION: bv_enqueue_command definition changed';
  END IF;

  IF md5(pg_get_functiondef(
       'public.bv_pull_sync_events(uuid,text,integer)'::regprocedure
     )) <> '9e931d53490c44ded1bed6b551575cf1' THEN
    RAISE EXCEPTION 'RPC REGRESSION: bv_pull_sync_events definition changed';
  END IF;

  IF md5(pg_get_functiondef(
       'public.bv_register_device(uuid,text,text,text)'::regprocedure
     )) <> '3c14ca9efcbeddd2ee5a0457af360fab' THEN
    RAISE EXCEPTION 'RPC REGRESSION: bv_register_device definition changed';
  END IF;

  -- Confirm the four procedures remain SECURITY DEFINER with an empty
  -- search_path. The SECURITY DEFINER bodies qualify auth/bv_private/
  -- extensions references explicitly.
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    WHERE p.oid = ANY(v_rpcs::oid[])
      AND (
        NOT p.prosecdef
        OR NOT (p.proconfig @> ARRAY['search_path=""']::text[])
      )
  ) THEN
    RAISE EXCEPTION
      'RPC REGRESSION: SECURITY DEFINER or empty search_path changed';
  END IF;
END;
$verify_hardened$;

-- Execute the paired rollback inside this same transaction.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES
  TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  GRANT EXECUTE ON FUNCTIONS TO PUBLIC;

-- Create a second set of objects and assert that the rollback restored the
-- audited baseline defaults. Sequence privileges remained absent both before
-- and after the migration.
CREATE TABLE public.bv_remediation_a_rollback_probe_table (id bigint);
CREATE SEQUENCE public.bv_remediation_a_rollback_probe_sequence;
CREATE FUNCTION public.bv_remediation_a_rollback_probe_function()
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS 'SELECT 1';

DO $verify_rollback$
DECLARE
  v_role text;
  v_privilege text;
BEGIN
  FOREACH v_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    FOREACH v_privilege IN ARRAY ARRAY[
      'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'
    ] LOOP
      IF NOT has_table_privilege(
        v_role, 'public.bv_remediation_a_rollback_probe_table', v_privilege
      ) THEN
        RAISE EXCEPTION
          'ROLLBACK FAILED: role % did not regain % default',
          v_role, v_privilege;
      END IF;
    END LOOP;

    IF NOT has_function_privilege(
      v_role,
      'public.bv_remediation_a_rollback_probe_function()',
      'EXECUTE'
    ) THEN
      RAISE EXCEPTION
        'ROLLBACK FAILED: role % did not regain PUBLIC EXECUTE default',
        v_role;
    END IF;

    FOREACH v_privilege IN ARRAY ARRAY['USAGE', 'SELECT', 'UPDATE'] LOOP
      IF has_sequence_privilege(
        v_role, 'public.bv_remediation_a_rollback_probe_sequence', v_privilege
      ) THEN
        RAISE EXCEPTION
          'ROLLBACK FAILED: unexpected sequence privilege % for role %',
          v_privilege, v_role;
      END IF;
    END LOOP;
  END LOOP;
END;
$verify_rollback$;

-- The whole exercise, including the test migration and rollback, is discarded.
ROLLBACK;

-- Expected result: this script completes without exception and the database
-- has no bv_remediation_a_* probe objects or persistent ACL changes.
