-- The original uniqueness was a standalone index, not a table constraint.
DROP INDEX IF EXISTS "failed_events_topic_event_id_key";
