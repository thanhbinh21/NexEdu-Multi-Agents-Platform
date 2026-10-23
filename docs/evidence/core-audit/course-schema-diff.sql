-- CreateEnum
CREATE TYPE "public"."CommunityGroupType" AS ENUM ('PUBLIC', 'COURSE_PRIVATE');

-- AlterTable
ALTER TABLE "public"."course_versions" ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "public"."section_versions" ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "public"."lesson_versions" ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "public"."lesson_transcripts" ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "public"."transcript_jobs" ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "public"."answer_upvotes" (
    "id" TEXT NOT NULL,
    "answer_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "answer_upvotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."answers" (
    "id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "is_accepted" BOOLEAN NOT NULL DEFAULT false,
    "upvote_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."community_groups" (
    "id" TEXT NOT NULL,
    "course_id" TEXT,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "member_count" INTEGER NOT NULL DEFAULT 0,
    "post_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "type" "public"."CommunityGroupType" NOT NULL DEFAULT 'COURSE_PRIVATE',
    "owner_id" TEXT NOT NULL DEFAULT '',
    "is_archived" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "community_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."community_members" (
    "id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."community_posts" (
    "id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "parent_id" TEXT,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "community_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."enrollments" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "enrolled_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."lesson_progress" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "is_completed" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_watched" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "lesson_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."question_upvotes" (
    "id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_upvotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."questions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "course_id" TEXT,
    "lesson_id" TEXT,
    "is_resolved" BOOLEAN NOT NULL DEFAULT false,
    "view_count" INTEGER NOT NULL DEFAULT 0,
    "upvote_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "answer_upvotes_answer_id_user_id_key" ON "public"."answer_upvotes"("answer_id" ASC, "user_id" ASC);

-- CreateIndex
CREATE INDEX "answer_upvotes_user_id_idx" ON "public"."answer_upvotes"("user_id" ASC);

-- CreateIndex
CREATE INDEX "answers_is_accepted_idx" ON "public"."answers"("is_accepted" ASC);

-- CreateIndex
CREATE INDEX "answers_question_id_idx" ON "public"."answers"("question_id" ASC);

-- CreateIndex
CREATE INDEX "answers_user_id_idx" ON "public"."answers"("user_id" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "community_groups_course_id_unique" ON "public"."community_groups"("course_id" ASC);

-- CreateIndex
CREATE INDEX "community_groups_created_at_idx" ON "public"."community_groups"("created_at" DESC);

-- CreateIndex
CREATE INDEX "community_groups_owner_id_idx" ON "public"."community_groups"("owner_id" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "community_groups_slug_key" ON "public"."community_groups"("slug" ASC);

-- CreateIndex
CREATE INDEX "community_groups_type_idx" ON "public"."community_groups"("type" ASC);

-- CreateIndex
CREATE INDEX "community_members_group_id_idx" ON "public"."community_members"("group_id" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "community_members_group_id_user_id_key" ON "public"."community_members"("group_id" ASC, "user_id" ASC);

-- CreateIndex
CREATE INDEX "community_members_user_id_idx" ON "public"."community_members"("user_id" ASC);

-- CreateIndex
CREATE INDEX "community_posts_author_id_idx" ON "public"."community_posts"("author_id" ASC);

-- CreateIndex
CREATE INDEX "community_posts_group_id_created_at_idx" ON "public"."community_posts"("group_id" ASC, "created_at" DESC);

-- CreateIndex
CREATE INDEX "community_posts_parent_id_idx" ON "public"."community_posts"("parent_id" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_order_id_key" ON "public"."enrollments"("order_id" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_user_id_course_id_key" ON "public"."enrollments"("user_id" ASC, "course_id" ASC);

-- CreateIndex
CREATE INDEX "enrollments_user_id_idx" ON "public"."enrollments"("user_id" ASC);

-- CreateIndex
CREATE INDEX "lesson_progress_user_id_idx" ON "public"."lesson_progress"("user_id" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "lesson_progress_user_id_lesson_id_key" ON "public"."lesson_progress"("user_id" ASC, "lesson_id" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "question_upvotes_question_id_user_id_key" ON "public"."question_upvotes"("question_id" ASC, "user_id" ASC);

-- CreateIndex
CREATE INDEX "question_upvotes_user_id_idx" ON "public"."question_upvotes"("user_id" ASC);

-- CreateIndex
CREATE INDEX "questions_course_id_idx" ON "public"."questions"("course_id" ASC);

-- CreateIndex
CREATE INDEX "questions_created_at_idx" ON "public"."questions"("created_at" DESC);

-- CreateIndex
CREATE INDEX "questions_is_resolved_idx" ON "public"."questions"("is_resolved" ASC);

-- CreateIndex
CREATE INDEX "questions_user_id_idx" ON "public"."questions"("user_id" ASC);

-- AddForeignKey
ALTER TABLE "public"."answer_upvotes" ADD CONSTRAINT "answer_upvotes_answer_id_fkey" FOREIGN KEY ("answer_id") REFERENCES "public"."answers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."answers" ADD CONSTRAINT "answers_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."community_groups" ADD CONSTRAINT "community_groups_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."community_members" ADD CONSTRAINT "community_members_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "public"."community_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."community_posts" ADD CONSTRAINT "community_posts_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "public"."community_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."community_posts" ADD CONSTRAINT "community_posts_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "public"."community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."enrollments" ADD CONSTRAINT "enrollments_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."lesson_progress" ADD CONSTRAINT "lesson_progress_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."question_upvotes" ADD CONSTRAINT "question_upvotes_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."questions" ADD CONSTRAINT "questions_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "public"."technology_opportunities_content_type_is_hidden_published_a_idx" RENAME TO "technology_opportunities_content_type_is_hidden_published_at_id";

-- RenameIndex
ALTER INDEX "public"."skill_associations_framework_version_id_from_skill_id_to_sk_key" RENAME TO "skill_associations_framework_version_id_from_skill_id_to_skill_";

-- RenameIndex
ALTER INDEX "public"."course_skill_version_mappings_skill_definition_id_relation__idx" RENAME TO "course_skill_version_mappings_skill_definition_id_relation_type";

-- RenameIndex
ALTER INDEX "public"."course_skill_version_mappings_course_id_skill_definition_id_key" RENAME TO "course_skill_version_mappings_course_id_skill_definition_id_rel";
