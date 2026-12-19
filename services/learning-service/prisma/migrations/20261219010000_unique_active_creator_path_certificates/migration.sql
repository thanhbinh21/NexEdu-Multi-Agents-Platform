BEGIN;

LOCK TABLE "public"."certificates" IN SHARE ROW EXCLUSIVE MODE;

DO $dedupe_creator_path_certificates$
DECLARE
    v_invalid_null_path_count BIGINT;
    v_duplicate_candidates BIGINT;
    v_revoked_count BIGINT;
BEGIN
    SELECT COUNT(*) INTO v_invalid_null_path_count
    FROM "public"."certificates"
    WHERE "certificate_type" = 'CREATOR_PATH'
      AND "status" = 'ISSUED'
      AND "creator_path_id" IS NULL;

    IF v_invalid_null_path_count > 0 THEN
        RAISE EXCEPTION 'Refusing Creator Path certificate deduplication: % issued rows have no creator_path_id.', v_invalid_null_path_count;
    END IF;

    WITH ranked AS MATERIALIZED (
        SELECT
            "id",
            FIRST_VALUE("id") OVER (
                PARTITION BY "user_id", "creator_path_id"
                ORDER BY "issued_at" ASC, "created_at" ASC, "id" ASC
            ) AS "retained_certificate_id",
            ROW_NUMBER() OVER (
                PARTITION BY "user_id", "creator_path_id"
                ORDER BY "issued_at" ASC, "created_at" ASC, "id" ASC
            ) AS "issue_order"
        FROM "public"."certificates"
        WHERE "certificate_type" = 'CREATOR_PATH'
          AND "status" = 'ISSUED'
          AND "creator_path_id" IS NOT NULL
    ), duplicate_count AS (
        SELECT COUNT(*) AS count FROM ranked WHERE "issue_order" > 1
    ), revoked AS (
        UPDATE "public"."certificates" AS certificate
        SET "status" = 'REVOKED',
            "revoked_at" = CURRENT_TIMESTAMP,
            "revoke_reason" = 'Duplicate Creator Path certificate; earliest issue retained',
            "updated_at" = CURRENT_TIMESTAMP
        FROM ranked
        WHERE certificate."id" = ranked."id"
          AND ranked."issue_order" > 1
        RETURNING certificate."id"
    )
    SELECT duplicate_count.count, (SELECT COUNT(*) FROM revoked)
    INTO v_duplicate_candidates, v_revoked_count
    FROM duplicate_count;

    RAISE NOTICE 'Creator Path certificate reconciliation: invalid_issued_null_path=%, duplicate_candidates=%, revoked=%',
        v_invalid_null_path_count, v_duplicate_candidates, v_revoked_count;
END
$dedupe_creator_path_certificates$;

CREATE UNIQUE INDEX IF NOT EXISTS "certificates_creator_path_issued_user_path_key"
    ON "public"."certificates" ("user_id", "creator_path_id")
    WHERE "certificate_type" = 'CREATOR_PATH'
      AND "status" = 'ISSUED'
      AND "creator_path_id" IS NOT NULL;

COMMIT;
