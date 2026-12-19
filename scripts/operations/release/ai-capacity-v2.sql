-- Run on the AI database only after checking zero Redis permits for gen 1, revisions 2 and 3.
-- A revision changes the permit namespace. Never switch with outstanding work.
DO $capacity$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('learning-operator:admission:v1'));
  PERFORM 1 FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE;
  IF EXISTS (SELECT FROM ai_child_tasks WHERE status IN ('QUEUED','RUNNING') OR lease_until > now())
    OR EXISTS (
      SELECT FROM ai_unified_runs u WHERE u.status = 'RUNNING'
        OR (u.status = 'QUEUED' AND NOT EXISTS (
          -- An expired root can outlive its failed turn without any executable work.
          SELECT FROM learning_companion_turns t
          WHERE t.id = u.turn_id AND t.status = 'FAILED' AND t."leaseUntil" IS NULL
            AND u.deadline_at < now() AND u.reserved_generates = 0 AND u.used_generates = 0
        ))
    )
    OR EXISTS (SELECT FROM research_tasks WHERE status IN ('QUEUED','PLANNING','COLLECTING','VERIFYING','SYNTHESIZING') OR lease_until > now())
    OR EXISTS (SELECT FROM learning_companion_turns WHERE status IN ('QUEUED','RUNNING') OR "leaseUntil" > now())
    OR EXISTS (SELECT FROM learning_operator_tasks WHERE status IN ('QUEUED','RUNNING','APPLY_QUEUED','VERIFYING') OR "leaseUntil" > now())
    OR EXISTS (SELECT FROM ai_provider_attempts WHERE dispatch_state IN ('RESERVED','DISPATCHING'))
  THEN
    RAISE EXCEPTION 'AI work outstanding, retry after drain';
  END IF;

  UPDATE ai_runtime_authorities
  SET capacity_revision = 3, updated_at = now(),
      capacity_policy = capacity_policy || '{"revision":3,"researchSlots":20,"maxOutstandingResearch":100}'::jsonb
  WHERE id = 'ai' AND state = 'ACTIVE' AND generation = 1 AND epoch = 1
    AND background_transport_lane = 'KAFKA' AND capacity_revision = 2
    AND capacity_policy = '{"revision":2,"researchSlots":5,"interactiveReservedSlots":2,
      "maxOutstandingResearch":20,"maxOutstandingResearchPerActor":8,
      "researchExecutionsPerActor":5,"leaseMs":30000}'::jsonb;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unexpected AI authority or capacity policy, verify before applying';
  END IF;
END
$capacity$;
