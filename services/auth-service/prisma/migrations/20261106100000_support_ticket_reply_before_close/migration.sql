WITH status_updates AS MATERIALIZED (
  SELECT
    ticket."id",
    ticket."status"::text AS "previous_status",
    CASE
      WHEN ticket."status" = 'RESOLVED' AND EXISTS (
        SELECT 1
        FROM "support_ticket_replies" reply
        WHERE reply."ticket_id" = ticket."id"
          AND reply."author_role" = 'ADMIN'
      ) THEN 'CLOSED'
      ELSE 'IN_PROGRESS'
    END AS "next_status",
    CASE
      WHEN ticket."status" = 'RESOLVED' AND EXISTS (
        SELECT 1
        FROM "support_ticket_replies" reply
        WHERE reply."ticket_id" = ticket."id"
          AND reply."author_role" = 'ADMIN'
      ) THEN COALESCE(ticket."closed_at", ticket."updated_at")
      ELSE NULL
    END AS "next_closed_at"
  FROM "support_tickets" ticket
  WHERE ticket."status" = 'RESOLVED'
     OR (
       ticket."status" = 'CLOSED'
       AND NOT EXISTS (
         SELECT 1
         FROM "support_ticket_replies" reply
         WHERE reply."ticket_id" = ticket."id"
           AND reply."author_role" = 'ADMIN'
       )
     )
), updated_tickets AS (
  UPDATE "support_tickets" ticket
  SET
    "status" = status_updates."next_status"::"SupportTicketStatus",
    "closed_at" = status_updates."next_closed_at",
    "updated_at" = CURRENT_TIMESTAMP,
    "case_version" = ticket."case_version" + 1
  FROM status_updates
  WHERE ticket."id" = status_updates."id"
  RETURNING ticket."id"
)
INSERT INTO "support_case_events" (
  "id",
  "ticket_id",
  "event_type",
  "actor_id",
  "actor_role",
  "reason",
  "metadata",
  "created_at"
)
SELECT
  gen_random_uuid()::text,
  status_updates."id",
  'STATUS_CHANGED',
  'system:support-close-reply-policy',
  'SYSTEM',
  'Ticket status aligned with the Admin reply requirement.',
  jsonb_build_object(
    'previousStatus', status_updates."previous_status",
    'nextStatus', status_updates."next_status",
    'migration', '20261106100000_support_ticket_reply_before_close'
  ),
  CURRENT_TIMESTAMP
FROM status_updates
JOIN updated_tickets USING ("id");

ALTER TABLE "support_tickets" ALTER COLUMN "status" DROP DEFAULT;

CREATE TYPE "SupportTicketStatus_without_resolved" AS ENUM ('OPEN', 'IN_PROGRESS', 'CLOSED');

ALTER TABLE "support_tickets"
  ALTER COLUMN "status" TYPE "SupportTicketStatus_without_resolved"
  USING ("status"::text::"SupportTicketStatus_without_resolved");

DROP TYPE "SupportTicketStatus";

ALTER TYPE "SupportTicketStatus_without_resolved" RENAME TO "SupportTicketStatus";

ALTER TABLE "support_tickets" ALTER COLUMN "status" SET DEFAULT 'OPEN';
