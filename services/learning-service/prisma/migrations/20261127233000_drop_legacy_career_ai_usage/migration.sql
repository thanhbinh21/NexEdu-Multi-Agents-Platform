-- Prune dead Career AI user-level receipt and daily-usage tables from learning-service
-- (provider usage/accounting, shared quota, reservations and UNKNOWN recovery live in ai-service).
DROP TABLE IF EXISTS "career_ai_usage_receipts";
DROP TABLE IF EXISTS "career_ai_daily_usage";
