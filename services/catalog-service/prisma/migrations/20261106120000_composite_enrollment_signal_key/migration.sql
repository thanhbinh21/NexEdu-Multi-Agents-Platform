DROP INDEX IF EXISTS "enrollment_signals_order_id_key";

CREATE UNIQUE INDEX "enrollment_signals_order_id_course_id_key"
  ON "enrollment_signals"("order_id", "course_id");
