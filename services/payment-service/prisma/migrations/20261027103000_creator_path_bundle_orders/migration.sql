CREATE TYPE "OrderProductType" AS ENUM ('COURSE', 'CREATOR_PATH');

ALTER TABLE "orders"
  ALTER COLUMN "course_id" DROP NOT NULL,
  ADD COLUMN "product_type" "OrderProductType" NOT NULL DEFAULT 'COURSE',
  ADD COLUMN "creator_path_id" TEXT,
  ADD COLUMN "product_title" TEXT,
  ADD COLUMN "purchase_manifest" JSONB;

CREATE INDEX "orders_creator_path_id_idx" ON "orders"("creator_path_id");
CREATE INDEX "orders_product_type_user_id_status_idx" ON "orders"("product_type", "user_id", "status");

CREATE TABLE "order_lines" (
  "id" TEXT NOT NULL,
  "order_id" TEXT NOT NULL,
  "line_id" TEXT NOT NULL,
  "content_id" TEXT NOT NULL,
  "course_version_id" TEXT NOT NULL,
  "content_title" TEXT NOT NULL,
  "content_slug" TEXT,
  "unit_price" DECIMAL(12,2) NOT NULL,
  "charged_amount" DECIMAL(12,2) NOT NULL,
  "access_at_quote" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "order_lines_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "order_lines_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "order_lines_order_id_line_id_key" ON "order_lines"("order_id", "line_id");
CREATE INDEX "order_lines_content_id_order_id_idx" ON "order_lines"("content_id", "order_id");

CREATE TABLE "creator_path_purchase_quotes" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "path_id" TEXT NOT NULL,
  "path_revision" INTEGER NOT NULL,
  "path_fingerprint" TEXT NOT NULL,
  "manifest" JSONB NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'VND',
  "expires_at" TIMESTAMP(3) NOT NULL,
  "order_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "creator_path_purchase_quotes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "creator_path_purchase_quotes_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "creator_path_purchase_quotes_user_id_path_id_expires_at_idx" ON "creator_path_purchase_quotes"("user_id", "path_id", "expires_at");
CREATE INDEX "creator_path_purchase_quotes_order_id_idx" ON "creator_path_purchase_quotes"("order_id");

ALTER TABLE "instructor_earnings"
  ALTER COLUMN "course_id" DROP NOT NULL,
  ADD COLUMN "creator_path_id" TEXT;

CREATE INDEX "instructor_earnings_creator_path_id_idx" ON "instructor_earnings"("creator_path_id");
