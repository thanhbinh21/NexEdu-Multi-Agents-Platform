-- Children inherit the parent's bounded 600-second deadline.
-- Preserve retention, cancellation, result pairing and delivery fences.
ALTER TABLE "ai_child_tasks" DROP CONSTRAINT "ai_child_tasks_bounds_check";
ALTER TABLE "ai_child_tasks" ADD CONSTRAINT "ai_child_tasks_bounds_check" CHECK (
    "deadline_at" <= LEAST("delivery_until", "created_at" + INTERVAL '600 seconds')
    AND "delivery_until" <= "metadata_expires_at"
    AND "payload_expires_at" <= LEAST("metadata_expires_at", "created_at" + INTERVAL '365 days')
    AND "metadata_expires_at" <= "created_at" + INTERVAL '365 days'
    AND ("cancel_request_id" IS NULL) = ("cancel_request_hash" IS NULL)
    AND ("result_revision" IS NULL) = ("result_hash" IS NULL)
);
