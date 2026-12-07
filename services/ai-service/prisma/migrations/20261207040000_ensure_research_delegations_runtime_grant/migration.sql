-- Ensure nexedu_ai_runtime has required table grants on research_delegations
-- so conversation soft-delete cascade never fails with 42501 permission denied.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexedu_ai_runtime') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.research_delegations TO nexedu_ai_runtime;
  END IF;
END $$;
