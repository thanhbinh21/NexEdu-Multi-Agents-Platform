ALTER TABLE "skill_support_requests"
  DROP CONSTRAINT "skill_support_requests_status_check",
  ADD CONSTRAINT "skill_support_requests_status_check"
    CHECK ("status" IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'));
