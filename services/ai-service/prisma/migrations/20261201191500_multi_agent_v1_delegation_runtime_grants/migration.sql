DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexedu_ai_runtime') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.research_delegations TO nexedu_ai_runtime;
  END IF;
END $$;
