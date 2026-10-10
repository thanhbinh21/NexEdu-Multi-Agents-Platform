CREATE TABLE "knowledge_learning_paths" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "create_key" TEXT NOT NULL,
    "create_payload_hash" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "entry_node_id" TEXT,
    "technology" TEXT,
    "include_optional" BOOLEAN NOT NULL DEFAULT false,
    "selected_choices" JSONB NOT NULL DEFAULT '{}',
    "graph_revision" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "unit_refs" JSONB NOT NULL,
    "missing_prerequisites" JSONB NOT NULL DEFAULT '[]',
    "resume_unit_node_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "knowledge_learning_paths_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "knowledge_learning_paths_graph_revision_check" CHECK ("graph_revision" > 0),
    CONSTRAINT "knowledge_learning_paths_revision_check" CHECK ("revision" > 0),
    CONSTRAINT "knowledge_learning_paths_status_check" CHECK ("status" IN ('ACTIVE', 'ARCHIVED')),
    CONSTRAINT "knowledge_learning_paths_title_check" CHECK (length(btrim("title")) BETWEEN 1 AND 200)
);

CREATE UNIQUE INDEX "knowledge_learning_paths_owner_id_create_key_key"
ON "knowledge_learning_paths"("owner_id", "create_key");
CREATE INDEX "knowledge_learning_paths_owner_id_status_updated_at_idx"
ON "knowledge_learning_paths"("owner_id", "status", "updated_at" DESC);

CREATE TABLE "knowledge_review_attempts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "path_id" TEXT,
    "path_revision" INTEGER,
    "graph_revision" INTEGER NOT NULL,
    "unit_node_id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "question_snapshot" JSONB NOT NULL,
    "selected_option" INTEGER,
    "reflection" TEXT,
    "correct" BOOLEAN,
    "idempotency_key" TEXT NOT NULL,
    "payload_hash" TEXT NOT NULL,
    "attempted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "knowledge_review_attempts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "knowledge_review_attempts_path_revision_check" CHECK (("path_id" IS NULL AND "path_revision" IS NULL) OR ("path_id" IS NOT NULL AND "path_revision" IS NOT NULL AND "path_revision" > 0)),
    CONSTRAINT "knowledge_review_attempts_graph_revision_check" CHECK ("graph_revision" > 0),
    CONSTRAINT "knowledge_review_attempts_response_check" CHECK (("selected_option" IS NOT NULL AND "reflection" IS NULL) OR ("selected_option" IS NULL AND "reflection" IS NOT NULL)),
    CONSTRAINT "knowledge_review_attempts_selected_option_check" CHECK ("selected_option" IS NULL OR "selected_option" >= 0),
    CONSTRAINT "knowledge_review_attempts_question_snapshot_check" CHECK (jsonb_typeof("question_snapshot") = 'object' AND "question_snapshot" ? 'questionId' AND "question_snapshot" ? 'unitNodeId' AND "question_snapshot" ? 'prompt'),
    CONSTRAINT "knowledge_review_attempts_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "knowledge_learning_paths"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "knowledge_review_attempts_user_id_idempotency_key_key"
ON "knowledge_review_attempts"("user_id", "idempotency_key");
CREATE INDEX "knowledge_review_attempts_user_id_path_id_attempted_at_idx"
ON "knowledge_review_attempts"("user_id", "path_id", "attempted_at" DESC);
CREATE INDEX "knowledge_review_attempts_user_id_unit_node_id_attempted_at_idx"
ON "knowledge_review_attempts"("user_id", "unit_node_id", "attempted_at" DESC);
