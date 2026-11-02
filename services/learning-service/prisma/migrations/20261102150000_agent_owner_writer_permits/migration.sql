ALTER TABLE "agent_owner_task_fences"
  ADD COLUMN "writer_generation" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "writer_lease_token" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "writer_permit_id" TEXT,
  ADD COLUMN "writer_permit_expires_at" TIMESTAMP(3);

CREATE TABLE "agent_owner_writer_permit_requests" (
  "id" TEXT NOT NULL,
  "owner_id" TEXT NOT NULL,
  "task_id" TEXT NOT NULL,
  "request_id" TEXT NOT NULL,
  "request_hash" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "writer_generation" INTEGER NOT NULL,
  "lease_token" INTEGER NOT NULL,
  "permit_id" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "agent_owner_writer_permit_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "agent_owner_writer_permit_requests_task_id_fkey"
    FOREIGN KEY ("task_id") REFERENCES "agent_owner_task_fences"("task_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "agent_owner_writer_permit_requests_owner_id_request_id_key"
  ON "agent_owner_writer_permit_requests"("owner_id", "request_id");
CREATE INDEX "agent_owner_writer_permit_requests_task_id_created_at_idx"
  ON "agent_owner_writer_permit_requests"("task_id", "created_at");
