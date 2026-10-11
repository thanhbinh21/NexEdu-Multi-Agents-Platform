-- Published Learning Path content is immutable. Only its active status may move
-- to a terminal historical state, and drafts must pass editorial review first.
CREATE OR REPLACE FUNCTION "protect_published_learning_path_version"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" <> 'DRAFT' THEN
      RAISE EXCEPTION 'Published Learning Path versions are immutable';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD."status" = 'DRAFT' AND NEW."status" <> 'DRAFT' THEN
    IF NEW."status" <> 'PUBLISHED' THEN
      RAISE EXCEPTION 'Learning Path drafts must be published before lifecycle retirement';
    END IF;
    IF NEW."review_status" <> 'APPROVED' OR NEW."reviewed_by" IS NULL OR NEW."reviewed_at" IS NULL
      OR NEW."review_note" IS NULL OR NEW."review_content_hash" IS NULL OR NEW."content_hash" IS NULL
      OR NEW."published_at" IS NULL THEN
      RAISE EXCEPTION 'Learning Path publication requires an approved review';
    END IF;
    IF NEW."reviewed_by" = NEW."owner_id" THEN
      RAISE EXCEPTION 'Learning Path authors cannot review their own draft';
    END IF;
  END IF;

  IF OLD."status" <> 'DRAFT' AND (
    NEW."path_id" IS DISTINCT FROM OLD."path_id" OR
    NEW."version" IS DISTINCT FROM OLD."version" OR
    NEW."owner_id" IS DISTINCT FROM OLD."owner_id" OR
    NEW."title" IS DISTINCT FROM OLD."title" OR
    NEW."title_vi" IS DISTINCT FROM OLD."title_vi" OR
    NEW."description" IS DISTINCT FROM OLD."description" OR
    NEW."aliases" IS DISTINCT FROM OLD."aliases" OR
    NEW."audience" IS DISTINCT FROM OLD."audience" OR
    NEW."prerequisites" IS DISTINCT FROM OLD."prerequisites" OR
    NEW."outcomes" IS DISTINCT FROM OLD."outcomes" OR
    NEW."technology_keys" IS DISTINCT FROM OLD."technology_keys" OR
    NEW."coverage" IS DISTINCT FROM OLD."coverage" OR
    NEW."composition" IS DISTINCT FROM OLD."composition" OR
    NEW."content_hash" IS DISTINCT FROM OLD."content_hash" OR
    NEW."review_status" IS DISTINCT FROM OLD."review_status" OR
    NEW."reviewed_by" IS DISTINCT FROM OLD."reviewed_by" OR
    NEW."reviewed_at" IS DISTINCT FROM OLD."reviewed_at" OR
    NEW."review_note" IS DISTINCT FROM OLD."review_note" OR
    NEW."review_content_hash" IS DISTINCT FROM OLD."review_content_hash" OR
    NEW."published_at" IS DISTINCT FROM OLD."published_at" OR
    (NEW."lifecycle_notice" IS DISTINCT FROM OLD."lifecycle_notice" AND NOT (OLD."status" = 'PUBLISHED' AND NEW."status" = 'WITHDRAWN')) OR
    (NEW."replacement_version_id" IS DISTINCT FROM OLD."replacement_version_id" AND NOT (OLD."status" = 'PUBLISHED' AND NEW."status" IN ('RETIRED', 'WITHDRAWN'))) OR
    (NEW."status" IS DISTINCT FROM OLD."status" AND NOT (OLD."status" = 'PUBLISHED' AND NEW."status" IN ('RETIRED', 'WITHDRAWN')))
  ) THEN
    RAISE EXCEPTION 'Published Learning Path versions are immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
