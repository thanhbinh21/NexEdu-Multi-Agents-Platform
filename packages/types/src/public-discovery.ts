export type PublicDiscoveryKind = 'COURSE' | 'PACK' | 'UNIT' | 'CREATOR';
export type PublicDiscoveryAvailableKind = PublicDiscoveryKind;

/** Additive catalog discovery; v1 clients retain their original kinds and envelope. */
export type PublicDiscoveryV2Kind = PublicDiscoveryKind | 'PATH' | 'TECHNOLOGY';
export interface PublicDiscoveryV2Page {
  sourceVersion: 'course-public-discovery.catalog.v2';
  query: string;
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
  items: Array<Omit<PublicDiscoveryHit, 'kind'> & { kind: PublicDiscoveryV2Kind }>;
  unavailableKinds: PublicDiscoveryV2Kind[];
  capped: boolean;
}

export interface PublicDiscoveryHit {
  kind: PublicDiscoveryAvailableKind;
  id: string;
  /** Exact source version, or null for an unversioned public Creator profile. */
  versionId: string | null;
  title: string;
  href: string;
  snippet: string;
  score: number;
}

export interface PublicDiscoveryKindCoverage {
  scanned: number;
  candidateCount: number | null;
  capped: boolean;
}

export interface PublicDiscoveryCreatorCoverage extends PublicDiscoveryKindCoverage {
  initialCandidateCount?: number | null;
  currentCandidateCount?: number | null;
  initialTruncated?: boolean | null;
  currentTruncated?: boolean | null;
  /** Symmetric difference between IDs returned by both snapshots; capped snapshots expose observed drift only. */
  projectionIdDriftCount?: number | null;
}

export interface PublicDiscoveryUnavailableKind {
  kind: 'CREATOR';
  reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE';
}

export type PublicDiscoveryCreatorCapability =
  | { state: 'NOT_REQUESTED' }
  | { state: 'UNAVAILABLE'; reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE' }
  | { state: 'AVAILABLE_EMPTY' }
  | { state: 'AVAILABLE_WITH_RESULTS' };

export interface PublicDiscoveryPage {
  query: string;
  kindFilter: PublicDiscoveryKind | null;
  page: number;
  limit: number;
  total: number;
  pageCount: number;
  hasMore: boolean;
  sourceVersion: 'course-public-discovery.lexical.v1';
  items: PublicDiscoveryHit[];
  coverage: {
    candidateLimitPerKind: 500;
    byKind: Record<Exclude<PublicDiscoveryKind, 'CREATOR'>, PublicDiscoveryKindCoverage>
      & { CREATOR: PublicDiscoveryCreatorCoverage };
    unavailableKinds: PublicDiscoveryUnavailableKind[];
    capabilities: { CREATOR: PublicDiscoveryCreatorCapability };
  };
}
