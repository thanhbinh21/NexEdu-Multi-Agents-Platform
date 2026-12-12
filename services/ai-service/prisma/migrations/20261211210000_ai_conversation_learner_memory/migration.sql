ALTER TABLE "learning_companion_turns"
  ADD CONSTRAINT "learning_companion_turns_id_ownerId_conversationId_key"
    UNIQUE ("id", "ownerId", "conversationId");

ALTER TABLE "ai_learner_memories"
  ALTER COLUMN "source_session_id" DROP NOT NULL,
  ADD COLUMN "source_turn_id" TEXT,
  ADD COLUMN "memory_key" TEXT,
  ADD COLUMN "supersedes_memory_key" TEXT,
  ADD CONSTRAINT "ai_learner_memories_source_turn_id_owner_id_conversation_id_fkey"
    FOREIGN KEY ("source_turn_id", "owner_id", "conversation_id")
    REFERENCES "learning_companion_turns" ("id", "ownerId", "conversationId")
    ON DELETE CASCADE ON UPDATE RESTRICT,
  ADD CONSTRAINT "ai_learner_memories_source_exactly_one_check"
    CHECK (("source_session_id" IS NOT NULL) <> ("source_turn_id" IS NOT NULL));

CREATE UNIQUE INDEX "ai_learner_memories_owner_id_memory_key_key"
  ON "ai_learner_memories"("owner_id", "memory_key");
CREATE UNIQUE INDEX "ai_learner_memories_owner_id_source_turn_id_topic_key_key"
  ON "ai_learner_memories"("owner_id", "source_turn_id", "topic_key");
CREATE INDEX "ai_learner_memories_source_turn_id_idx"
  ON "ai_learner_memories"("source_turn_id");
CREATE INDEX "ai_learner_memories_supersedes_memory_key_idx"
  ON "ai_learner_memories"("supersedes_memory_key");
