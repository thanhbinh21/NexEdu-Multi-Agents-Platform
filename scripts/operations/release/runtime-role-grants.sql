\set ON_ERROR_STOP on
\if :{?owner}
\else
  \echo "Missing required psql variable: owner"
  \quit 2
\endif
\if :{?expected_database}
\else
  \echo "Missing required psql variable: expected_database"
  \quit 2
\endif
\if :{?runtime_role}
\else
  \echo "Missing required psql variable: runtime_role"
  \quit 2
\endif
\if :{?migration_role}
\else
  \echo "Missing required psql variable: migration_role"
  \quit 2
\endif

SET ROLE :"migration_role";
SELECT set_config('nexedu.release_owner', :'owner', false);
SELECT set_config('nexedu.release_expected_database', :'expected_database', false);
SELECT set_config('nexedu.release_runtime_role', :'runtime_role', false);
SELECT set_config('nexedu.release_migration_role', :'migration_role', false);

DO $nexedu_runtime_grants$
DECLARE
  v_owner text := current_setting('nexedu.release_owner');
  v_expected_database text := current_setting('nexedu.release_expected_database');
  v_runtime_name text := current_setting('nexedu.release_runtime_role');
  v_migration_name text := current_setting('nexedu.release_migration_role');
  v_runtime pg_roles%ROWTYPE;
  v_table record;
  v_ai_grant record;
BEGIN
  IF v_owner NOT IN ('ai', 'auth', 'catalog', 'learning', 'payment', 'platform') THEN
    RAISE EXCEPTION 'Refusing runtime grants: unknown owner.';
  END IF;
  IF current_database() <> v_expected_database THEN
    RAISE EXCEPTION 'Refusing runtime grants: connected database does not match expected_database.';
  END IF;
  IF current_user <> v_migration_name OR v_runtime_name = v_migration_name THEN
    RAISE EXCEPTION 'Refusing runtime grants: migration and runtime roles must be distinct and migration_role must be active.';
  END IF;

  SELECT * INTO v_runtime FROM pg_roles WHERE rolname = v_runtime_name;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Refusing runtime grants: runtime role does not exist.';
  END IF;
  IF v_runtime.rolsuper OR v_runtime.rolcreatedb OR v_runtime.rolcreaterole THEN
    RAISE EXCEPTION 'Refusing runtime grants: runtime role has elevated cluster privileges.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_auth_members WHERE member = v_runtime.oid) THEN
    RAISE EXCEPTION 'Refusing runtime grants: runtime role must not inherit or assume another role.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_database WHERE datname = current_database() AND datdba = v_runtime.oid)
    OR EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'public' AND nspowner = v_runtime.oid)
    OR EXISTS (
      SELECT 1
      FROM pg_class AS relation
      JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
      WHERE namespace.nspname = 'public'
        AND relation.relowner = v_runtime.oid
        AND relation.relkind IN ('r', 'p', 'S', 'v', 'm', 'f')
    ) THEN
    RAISE EXCEPTION 'Refusing runtime grants: runtime role must not own the database, schema, or application objects.';
  END IF;
  IF to_regclass('public._prisma_migrations') IS NULL THEN
    RAISE EXCEPTION 'Refusing runtime grants: the Prisma migration ledger must exist before runtime grants are applied.';
  END IF;

  EXECUTE format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), v_runtime_name);
  EXECUTE format('GRANT USAGE ON SCHEMA public TO %I', v_runtime_name);
  EXECUTE format('REVOKE CREATE ON SCHEMA public FROM %I', v_runtime_name);
  EXECUTE format('REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM %I', v_runtime_name);
  EXECUTE format('REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM %I', v_runtime_name);

  IF v_owner = 'ai' THEN
    FOR v_ai_grant IN
      SELECT * FROM (VALUES
        ('ai_historical_usage_attempts', 'SELECT'),
        ('ai_historical_usage_requests', 'SELECT'),
        ('ai_account_consents', 'SELECT, INSERT, UPDATE, DELETE'),
        ('ai_agent_job_outbox', 'SELECT, INSERT, UPDATE, DELETE'),
        ('ai_background_job_replays', 'SELECT, INSERT, UPDATE'),
        ('ai_job_quarantines', 'SELECT, INSERT, UPDATE'),
        ('ai_child_tasks', 'SELECT, INSERT, UPDATE, DELETE'),
        ('ai_learner_memories', 'SELECT, INSERT, UPDATE, DELETE'),
        ('ai_learner_preference_commands', 'SELECT, INSERT, DELETE'),
        ('ai_learner_preferences', 'SELECT, INSERT, UPDATE, DELETE'),
        ('ai_provider_attempts', 'SELECT, INSERT, UPDATE, DELETE'),
        ('ai_provider_daily_usage', 'SELECT, INSERT, UPDATE, DELETE'),
        ('ai_provider_requests', 'SELECT, INSERT, UPDATE, DELETE'),
        ('ai_run_step_reservations', 'SELECT, INSERT, UPDATE, DELETE'),
        ('ai_runtime_authorities', 'SELECT, INSERT, UPDATE, DELETE'),
        ('ai_study_session_commands', 'SELECT, INSERT, DELETE'),
        ('ai_study_sessions', 'SELECT, INSERT, UPDATE, DELETE'),
        ('ai_transcription_requests', 'SELECT, INSERT, UPDATE'),
        ('ai_unified_artifacts', 'SELECT, INSERT, UPDATE, DELETE'),
        ('ai_unified_runs', 'SELECT, INSERT, UPDATE, DELETE'),
        ('ai_workspace_drafts', 'SELECT, INSERT, UPDATE, DELETE'),
        ('learning_companion_conversations', 'SELECT, INSERT, UPDATE, DELETE'),
        ('learning_companion_turns', 'SELECT, INSERT, UPDATE, DELETE'),
        ('learning_operator_operations', 'SELECT, INSERT, UPDATE, DELETE'),
        ('learning_operator_tasks', 'SELECT, INSERT, UPDATE, DELETE'),
        ('learning_operator_usage_attempts', 'SELECT, INSERT, UPDATE, DELETE'),
        ('research_delegations', 'SELECT, INSERT, UPDATE, DELETE'),
        ('research_tasks', 'SELECT, INSERT, UPDATE, DELETE'),
        ('ai_governance_config', 'SELECT, INSERT, UPDATE'),
        ('ai_governance_revisions', 'SELECT, INSERT')
      ) AS ai_allowlist(table_name, privileges)
    LOOP
      IF to_regclass(format('%I.%I', 'public', v_ai_grant.table_name)) IS NULL THEN
        RAISE EXCEPTION 'Refusing AI runtime grants: an allowlisted table is missing.';
      END IF;
      EXECUTE format('GRANT %s ON TABLE %I.%I TO %I', v_ai_grant.privileges, 'public', v_ai_grant.table_name, v_runtime_name);
    END LOOP;

    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I REVOKE ALL ON TABLES FROM %I', v_migration_name, v_runtime_name);
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I REVOKE ALL ON SEQUENCES FROM %I', v_migration_name, v_runtime_name);
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON TABLES FROM %I', v_migration_name, v_runtime_name);
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', v_migration_name, v_runtime_name);
  ELSE
    FOR v_table IN
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename <> '_prisma_migrations'
      ORDER BY tablename
    LOOP
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I.%I TO %I', 'public', v_table.tablename, v_runtime_name);
    END LOOP;
    EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO %I', v_runtime_name);
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I REVOKE ALL ON TABLES FROM %I', v_migration_name, v_runtime_name);
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I REVOKE ALL ON SEQUENCES FROM %I', v_migration_name, v_runtime_name);
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON TABLES FROM %I', v_migration_name, v_runtime_name);
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', v_migration_name, v_runtime_name);
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO %I', v_migration_name, v_runtime_name);
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO %I', v_migration_name, v_runtime_name);
  END IF;

  EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public."_prisma_migrations" FROM %I', v_runtime_name);
  IF has_table_privilege(v_runtime_name, 'public._prisma_migrations', 'SELECT') THEN
    RAISE EXCEPTION 'Refusing runtime grants: runtime role can read the Prisma migration ledger.';
  END IF;
  IF has_schema_privilege(v_runtime_name, 'public', 'CREATE') THEN
    RAISE EXCEPTION 'Refusing runtime grants: runtime role can create objects in public.';
  END IF;
END
$nexedu_runtime_grants$;
