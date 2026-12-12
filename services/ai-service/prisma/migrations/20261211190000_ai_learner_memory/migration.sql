CREATE TABLE "ai_learner_memories" (
  "id" TEXT NOT NULL,
  "owner_id" TEXT NOT NULL,
  "conversation_id" TEXT NOT NULL,
  "source_session_id" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "origin" TEXT NOT NULL,
  "topic_key" TEXT NOT NULL,
  "topic" TEXT NOT NULL,
  "observation" TEXT,
  "source_revision" INTEGER NOT NULL,
  "source_hash" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "observed_at" TIMESTAMP(3) NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "tombstoned_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ai_learner_memories_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ai_learner_memories_owner_id_source_session_id_topic_key_key"
    UNIQUE ("owner_id", "source_session_id", "topic_key"),
  CONSTRAINT "ai_learner_memories_source_session_id_owner_id_conversation_id_fkey"
    FOREIGN KEY ("source_session_id", "owner_id", "conversation_id")
    REFERENCES "ai_study_sessions" ("id", "owner_id", "conversation_id")
    ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE INDEX "ai_learner_memories_owner_id_kind_expires_at_idx"
  ON "ai_learner_memories"("owner_id", "kind", "expires_at");
CREATE INDEX "ai_learner_memories_source_session_id_idx"
  ON "ai_learner_memories"("source_session_id");
