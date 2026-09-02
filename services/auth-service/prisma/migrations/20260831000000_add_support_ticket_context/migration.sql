ALTER TABLE "support_tickets"
  ADD COLUMN "course_id" TEXT,
  ADD COLUMN "order_id" TEXT,
  ADD COLUMN "source_route" TEXT,
  ADD COLUMN "trace_id" TEXT;

CREATE INDEX "support_tickets_course_id_idx" ON "support_tickets"("course_id");
CREATE INDEX "support_tickets_order_id_idx" ON "support_tickets"("order_id");
