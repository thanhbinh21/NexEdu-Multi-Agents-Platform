-- Phase 16-A: canonical account vocabulary.
-- Rebuild the enum so legacy rows can be mapped in one transactional migration.
ALTER TYPE "UserRole" RENAME TO "UserRole_legacy";
CREATE TYPE "UserRole" AS ENUM ('LEARNER', 'CREATOR', 'ADMIN', 'STUDENT', 'INSTRUCTOR');

ALTER TABLE "users"
  ALTER COLUMN "role" DROP DEFAULT,
  ALTER COLUMN "role" TYPE "UserRole"
    USING (CASE "role"::text
      WHEN 'STUDENT' THEN 'LEARNER'
      WHEN 'INSTRUCTOR' THEN 'CREATOR'
      ELSE "role"::text
    END::"UserRole"),
  ALTER COLUMN "role" SET DEFAULT 'LEARNER';

DROP TYPE "UserRole_legacy";
