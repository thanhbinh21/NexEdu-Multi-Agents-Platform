/** Authorship is a version snapshot; it is separate from the actor authorized to edit. */
export type ContributionAuthorKind = 'CREATOR' | 'PLATFORM';
export type ContributionRightsBasis =
  | 'ORIGINAL_CREATOR_CONTENT'
  | 'ORIGINAL_PLATFORM_CONTENT'
  | 'LICENSED_REUSE'
  | 'WRITTEN_PERMISSION'
  | 'UNKNOWN';

export type ContributionFoundationRelationKind =
  | 'ALTERNATIVE_EXPLANATION'
  | 'ADDITIONAL_PRACTICE'
  | 'DEEPER_SCOPE'
  | 'OUTSIDE_SUPPORTED_SCOPE'
  | 'CORRECTION_PROPOSAL';

export interface ContributionKnowledgeTarget {
  nodeId: string;
  nodeKind: 'MODULE' | 'UNIT';
  /** Exact published Knowledge graph snapshot used when the relation was proposed. */
  graphRevision: number;
}

/** A relation never grants supported coverage, mastery, or evidence equivalence. */
export interface ContributionFoundationRelation {
  kind: ContributionFoundationRelationKind;
  /** Legacy immutable Foundation pack/unit relation target. */
  foundationPackVersionId?: string;
  foundationUnitId?: string;
  /** Optional exact canonical target; the existing review decision binds this relation. */
  knowledgeTarget?: ContributionKnowledgeTarget;
  rationale: string;
}

export interface ContributionRights {
  basis: ContributionRightsBasis;
  /** Non-secret grant/source reference; a URI alone does not prove permission to copy. */
  evidenceReference: string;
  hostingGranted: boolean;
  retainPublishedVersions: boolean;
  maintenanceAllowed: boolean;
  terms: string;
}

export interface CreatorContributionMetadata {
  schemaVersion: 1;
  author: { kind: ContributionAuthorKind; id: string; displayName: string };
  scopeSummary: string;
  rights: ContributionRights;
  relations: ContributionFoundationRelation[];
}

/** Clients select the kind; the owner service binds the author ID and display snapshot. */
export interface CreatorContributionDraftMetadata extends Omit<CreatorContributionMetadata, 'author'> {
  author: { kind: ContributionAuthorKind };
}

export interface ContributionEditorialReview {
  authority: 'NEXEDU_EDITORIAL';
  reviewerId: string;
  reviewedAt: string;
  contentHash: string;
  note: string;
  /** Decisions refer to indexes of relations in the exact hashed metadata snapshot. */
  relationDecisions: Array<{
    relationIndex: number;
    status: 'ACCEPTED' | 'PENDING' | 'DISPUTED' | 'REJECTED';
    note: string;
  }>;
}

/** Public revision proof excludes operational actor identity and private review notes. */
export interface PublicContributionEditorialReview {
  authority: 'NEXEDU_EDITORIAL';
  reviewedAt: string;
  contentHash: string;
  relationDecisions: Array<{
    relationIndex: number;
    status: 'ACCEPTED' | 'PENDING' | 'DISPUTED' | 'REJECTED';
  }>;
}

export interface PublicCreatorContributionSummary {
  versionId: string;
  key: string;
  title: string;
  version: number;
  publishedAt: string | null;
  metadata: CreatorContributionMetadata | null;
  review?: PublicContributionEditorialReview | null;
}

/** Typed reporting context is reverified by Auth with the Course owner. */
export interface ContributionSupportContext {
  packVersionId: string;
  unitId: string;
  classification: 'CONTENT_CORRECTION' | 'RIGHTS_DISPUTE' | 'RELATION_DISPUTE' | 'CREATOR_EXIT';
}

export interface ContributionSupportEvidence {
  /** Body-free rights/scope/relation snapshot for exact case review; absent on legacy cases. */
  metadata?: CreatorContributionMetadata | null;
  packVersionId: string;
  packKey: string;
  version: number;
  title: string;
  status: 'DRAFT' | 'PUBLISHED' | 'RETIRED' | 'WITHDRAWN';
  updatedAt: string;
  unitId: string;
  unitKey: string;
  unitTitle: string;
  author: CreatorContributionMetadata['author'] | null;
  contentHash: string | null;
  contentAvailable: boolean;
}
