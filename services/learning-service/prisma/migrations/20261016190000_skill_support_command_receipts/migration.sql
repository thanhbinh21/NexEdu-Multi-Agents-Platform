CREATE TABLE "skill_support_request_commands" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "command_id" TEXT NOT NULL,
    "payload_hash" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "skill_support_request_commands_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "skill_support_request_commands_request_id_fkey"
        FOREIGN KEY ("request_id") REFERENCES "skill_support_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "skill_support_request_commands_owner_id_command_id_key"
    ON "skill_support_request_commands"("owner_id", "command_id");
CREATE INDEX "skill_support_request_commands_request_id_idx"
    ON "skill_support_request_commands"("request_id");
