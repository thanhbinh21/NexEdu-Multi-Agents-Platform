BEGIN READ ONLY;

SELECT current_database() AS database_name, current_schema() AS schema_name;

SELECT COUNT(*) AS issued_creator_path_certificates_missing_path_id
FROM "public"."certificates"
WHERE "certificate_type" = 'CREATOR_PATH'
  AND "status" = 'ISSUED'
  AND "creator_path_id" IS NULL;

WITH ranked AS (
    SELECT
        "id",
        "user_id",
        "creator_path_id",
        "certificate_number",
        "issued_at",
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
)
SELECT COUNT(*) AS duplicate_issued_creator_path_certificates
FROM ranked
WHERE "issue_order" > 1;

WITH ranked AS (
    SELECT
        "id" AS "duplicate_certificate_id",
        "user_id",
        "creator_path_id",
        "certificate_number" AS "duplicate_certificate_number",
        "issued_at" AS "duplicate_issued_at",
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
)
SELECT "duplicate_certificate_id", "user_id", "creator_path_id", "duplicate_certificate_number",
       "duplicate_issued_at", "retained_certificate_id"
FROM ranked
WHERE "issue_order" > 1
ORDER BY "user_id", "creator_path_id", "duplicate_issued_at", "duplicate_certificate_id";

ROLLBACK;
