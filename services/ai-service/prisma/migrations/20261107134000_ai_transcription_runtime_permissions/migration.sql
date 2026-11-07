-- The restricted runtime role tracks requests, retries, and provider file cleanup.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexedu_ai_runtime') THEN
        GRANT SELECT, INSERT, UPDATE ON TABLE public.ai_transcription_requests TO nexedu_ai_runtime;
    END IF;
END;
$$;
