ALTER TABLE "instructor_requests"
ADD COLUMN "request_type" TEXT NOT NULL DEFAULT 'APPLICATION';

ALTER TABLE "instructor_requests"
ADD CONSTRAINT "instructor_requests_request_type_check"
CHECK ("request_type" IN ('APPLICATION', 'EVIDENCE_UPDATE'));
