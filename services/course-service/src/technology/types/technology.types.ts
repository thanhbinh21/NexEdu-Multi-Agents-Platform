export type TechnologyItemType =
  | 'REPOSITORY'
  | 'MODEL_RELEASE'
  | 'LIBRARY_RELEASE'
  | 'ARTICLE'
  | 'PAPER'
  | 'TOOL';

export type TechnologySourceKind =
  | 'GITHUB_TRENDING'
  | 'GITHUB_RELEASE'
  | 'AI_OFFICIAL'
  | 'ARXIV'
  | 'RSS';

export type TrustLevel = 'PRIMARY' | 'SECONDARY' | 'COMMUNITY';

export interface CanonicalItemCandidate {
  externalKey: string;
  itemType: TechnologyItemType;
  title: string;
  summary: string;
  sourceTitle?: string;
  displayTitle?: string;
  sourceSummary?: string;
  displaySummary?: string;
  canonicalUrl: string;
  publishedAt: Date;
  vendor?: string;
  repository?: string;
  stars?: number;
  starsDelta24h?: number;
  starsDelta7d?: number;
  forks?: number;
  primaryLanguage?: string;
  whatItDoes?: string;
  whyTrending?: string;
  keyFeatures?: string[];
  useCases?: string[];
  releaseType?: 'STABLE' | 'CANARY' | 'SECURITY' | 'PATCH' | 'MAJOR' | 'MINOR';
  releaseChannel?: 'STABLE' | 'LTS' | 'CANARY' | 'BETA' | 'RC' | 'SECURITY';
  significance?: 'LOW' | 'MEDIUM' | 'HIGH';
  affectedAreas?: string[];
  releaseGroupKey?: string;
  aggregatedVersions?: string[];
  notableChanges?: string[];
  primaryFinding?: string;
  readmeHash?: string;
  tags: string[];
  provenance: {
    sourceKey: string;
    sourceUrl: string;
    fetchedAt: string;
  };
}

export interface FetchResult {
  body: string;
  etag?: string;
  lastModified?: string;
  notModified?: boolean;
}

export interface FetchContext {
  fetchAllowed: (endpoint: string, config?: unknown) => Promise<FetchResult>;
  persistValidators?: (source: TechnologySourceRecord, result: FetchResult) => Promise<void>;
  now: Date;
}

export interface TechnologySourceRecord {
  id: string;
  key: string;
  name: string;
  kind: string;
  endpoint: string;
  baseUrl?: string | null;
  enabled: boolean;
  trustLevel?: string;
  refreshIntervalMinutes?: number;
  config: unknown;
  lastFetchedAt?: Date | null;
  lastSuccessAt?: Date | null;
  lastError?: string | null;
  lastErrorCode?: string | null;
  consecutiveFailures?: number;
}

export interface TechnologySourceAdapter {
  supports(kind: string): boolean;
  fetch(source: TechnologySourceRecord, context: FetchContext): Promise<CanonicalItemCandidate[]>;
}
