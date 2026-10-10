/** Exact-version Creator resources linked to canonical Knowledge Graph nodes. */
export type KnowledgeResourceSource =
  | { kind: 'COURSE'; courseVersionId: string }
  | { kind: 'SECTION'; courseVersionId: string; sectionVersionId: string }
  | { kind: 'LESSON'; courseVersionId: string; lessonVersionId: string }
  | { kind: 'RESOURCE'; courseVersionId: string; resourceKey: string };

/** Canonical write semantics for a proposed resource-to-knowledge relation. */
export type KnowledgeResourceCoverage = 'FULL' | 'PARTIAL' | 'CONTEXT';
/** `COMPREHENSIVE` remains readable for historical rows written before `FULL`. */
export type KnowledgeResourceCoverageValue = KnowledgeResourceCoverage | 'COMPREHENSIVE';
export type KnowledgeResourceTargetKind = 'MODULE' | 'UNIT';
export type KnowledgeResourceMappingStatus = 'PROPOSED' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';

export interface KnowledgeResourceMappingInput {
  source: KnowledgeResourceSource;
  targetNodeId: string;
  targetKind: KnowledgeResourceTargetKind;
  coverage: KnowledgeResourceCoverage;
  context: string;
  expectedRevision?: number;
}

export type CreateKnowledgeResourceMappingInput = Omit<KnowledgeResourceMappingInput, 'expectedRevision'>;
export type ReplaceKnowledgeResourceMappingInput = KnowledgeResourceMappingInput & { expectedRevision: number };

export interface KnowledgeResourceMappingDto extends Omit<KnowledgeResourceMappingInput, 'coverage'> {
  coverage: KnowledgeResourceCoverageValue;
  id: string;
  creatorId: string;
  courseId: string;
  courseVersionId: string;
  revision: number;
  status: KnowledgeResourceMappingStatus;
  reviewReason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeCreatorResourceOption {
  source: KnowledgeResourceSource;
  title: string;
  summary: string | null;
  kind: 'COURSE' | 'SECTION' | 'VIDEO' | 'ARTICLE' | 'FILE' | 'CODE' | 'LINK';
  access: 'FREE' | 'ENROLLMENT_REQUIRED';
}

export interface ReviewKnowledgeResourceMappingInput {
  expectedRevision: number;
  decision: 'APPROVE' | 'REJECT';
  reason?: string;
}

/** Public mapping never includes a URI, body, or entitlement decision. */
export interface PublicKnowledgeResourceMapping {
  id: string;
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  source: KnowledgeResourceSource;
  title: string;
  summary: string | null;
  kind: KnowledgeCreatorResourceOption['kind'];
  coverage: KnowledgeResourceCoverageValue;
  context: string;
  access: KnowledgeCreatorResourceOption['access'];
}
