ALTER TABLE "instructor_requests"
  ALTER COLUMN "course_title" DROP NOT NULL,
  ALTER COLUMN "course_category" DROP NOT NULL,
  ALTER COLUMN "course_description" DROP NOT NULL;
