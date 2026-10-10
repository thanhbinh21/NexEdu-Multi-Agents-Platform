import type { KnowledgeNodeDocument, KnowledgeNodeKind, KnowledgeNodeView, KnowledgeRelationship, KnowledgeSource } from '@lms/types';

export interface KnowledgeGraphSnapshot {
  nodes: KnowledgeNodeView[];
  relationships: KnowledgeRelationship[];
  graphRevision: number;
}

export interface KnowledgeAdminState {
  revision: number;
  publishedRevision: number | null;
  reviewedRevision: number | null;
  reviewedBy: string | null;
  reviewNote: string | null;
  sources: KnowledgeSource[];
  relationships: KnowledgeRelationship[];
}

export interface AdminKnowledgeNodeRow {
  id: string;
  kind: KnowledgeNodeKind;
  document: KnowledgeNodeDocument;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED' | string;
  revision: number;
  createdBy: string;
  updatedBy: string;
  published: { graphRevision: number; publishedAt: string } | null;
}
