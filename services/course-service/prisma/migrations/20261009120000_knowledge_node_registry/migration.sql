CREATE TABLE "knowledge_graph_state" (
    "id" TEXT NOT NULL DEFAULT 'canonical',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "published_revision" INTEGER,
    "reviewed_revision" INTEGER,
    "reviewed_by" TEXT,
    "review_note" TEXT,
    "edited_by" JSONB NOT NULL DEFAULT '[]',
    "sources" JSONB NOT NULL DEFAULT '[]',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "knowledge_graph_state_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "knowledge_graph_state_revision_check" CHECK ("revision" >= 0 AND ("published_revision" IS NULL OR "published_revision" <= "revision") AND ("reviewed_revision" IS NULL OR "reviewed_revision" <= "revision"))
);

CREATE TABLE "knowledge_nodes" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "document" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT NOT NULL,
    "lifecycle_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "knowledge_nodes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "knowledge_nodes_kind_check" CHECK ("kind" IN ('ROLE', 'SKILL', 'MODULE', 'UNIT')),
    CONSTRAINT "knowledge_nodes_status_check" CHECK ("status" IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
    CONSTRAINT "knowledge_nodes_id_check" CHECK ("id" ~ '^[a-z0-9][a-z0-9._-]{2,119}$'),
    CONSTRAINT "knowledge_nodes_revision_check" CHECK ("revision" > 0)
);

CREATE TABLE "knowledge_relationships" (
    "id" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "optional" BOOLEAN NOT NULL DEFAULT false,
    "alternative_group" TEXT,
    "prerequisite_group" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "context" TEXT NOT NULL,
    "technologies" JSONB NOT NULL DEFAULT '[]',
    "created_by" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "knowledge_relationships_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "knowledge_relationships_type_check" CHECK ("type" IN ('Contains', 'Requires')),
    CONSTRAINT "knowledge_relationships_not_self_check" CHECK ("source_id" <> "target_id"),
    CONSTRAINT "knowledge_relationships_order_check" CHECK ("order" >= 0),
    CONSTRAINT "knowledge_relationships_semantics_check" CHECK (("type" = 'Requires' AND NOT "optional" AND "alternative_group" IS NULL) OR ("type" = 'Contains' AND "prerequisite_group" IS NULL)),
    CONSTRAINT "knowledge_relationships_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "knowledge_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "knowledge_relationships_target_id_fkey" FOREIGN KEY ("target_id") REFERENCES "knowledge_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "knowledge_node_publications" (
    "id" TEXT NOT NULL,
    "node_id" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "graph_revision" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "content_hash" TEXT NOT NULL,
    "published_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "knowledge_node_publications_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "knowledge_node_publications_revision_check" CHECK ("revision" > 0 AND "graph_revision" > 0),
    CONSTRAINT "knowledge_node_publications_hash_check" CHECK (length("content_hash") = 64),
    CONSTRAINT "knowledge_node_publications_node_id_fkey" FOREIGN KEY ("node_id") REFERENCES "knowledge_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "knowledge_relationships_source_id_target_id_type_key" ON "knowledge_relationships"("source_id", "target_id", "type");
CREATE INDEX "knowledge_nodes_kind_status_idx" ON "knowledge_nodes"("kind", "status");
CREATE INDEX "knowledge_nodes_status_updated_at_idx" ON "knowledge_nodes"("status", "updated_at");
CREATE INDEX "knowledge_relationships_source_id_type_order_idx" ON "knowledge_relationships"("source_id", "type", "order");
CREATE INDEX "knowledge_relationships_target_id_type_idx" ON "knowledge_relationships"("target_id", "type");
CREATE UNIQUE INDEX "knowledge_node_publications_node_id_graph_revision_key" ON "knowledge_node_publications"("node_id", "graph_revision");
CREATE INDEX "knowledge_node_publications_graph_revision_node_id_idx" ON "knowledge_node_publications"("graph_revision", "node_id");
CREATE INDEX "knowledge_node_publications_node_id_published_at_idx" ON "knowledge_node_publications"("node_id", "published_at" DESC);

INSERT INTO "knowledge_graph_state" ("id", "revision", "updated_at")
VALUES ('canonical', 0, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
