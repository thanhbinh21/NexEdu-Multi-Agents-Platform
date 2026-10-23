-- Remove the retired Instructor role after the canonical role migration.
BEGIN;

ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT;

UPDATE "users"
SET "role" = 'CREATOR'
WHERE "role"::text = 'INSTRUCTOR';

ALTER TYPE "UserRole" RENAME TO "UserRole_legacy";
CREATE TYPE "UserRole" AS ENUM ('LEARNER', 'CREATOR', 'STUDENT', 'ADMIN');

ALTER TABLE "users"
  ALTER COLUMN "role" TYPE "UserRole"
    USING ("role"::text::"UserRole"),
  ALTER COLUMN "role" SET DEFAULT 'LEARNER';

DROP TYPE "UserRole_legacy";

COMMIT;
