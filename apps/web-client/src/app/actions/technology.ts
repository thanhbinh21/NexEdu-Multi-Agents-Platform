'use server';

import { callApi } from '@/lib/server/api-client';

export interface TechnologyOpportunityDto {
  id: string;
  slug: string;
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  publishedAt: string;
  technologyKeys: string[];
  goalKeys: string[];
  conceptKeys: string[];
  learningUnitIds: string[];
  impactSummary: string | null;
  affectedAudience: string | null;
  learningNeed: string | null;
  useCases?: string[];
  limitations?: string[];
  actionLabel?: string | null;
  actionUrl?: string | null;
  editorialLabel?: string | null;
  status?: string;
  ownerId?: string;
  createdAt?: string;
  updatedAt?: string;
  contentType?: 'EDITORIAL' | 'INGESTED' | string;
  sourceKind?: string;
  itemType?: 'REPOSITORY' | 'MODEL_RELEASE' | 'LIBRARY_RELEASE' | 'ARTICLE' | 'PAPER' | 'TOOL' | string;
  vendor?: string | null;
  repository?: string | null;
  stars?: number;
  starsDelta24h?: number;
  starsDelta7d?: number;
  forks?: number;
  primaryLanguage?: string | null;
  whatItDoes?: string | null;
  whyTrending?: string | null;
  keyFeatures?: string[];
  sourceTitle?: string | null;
  displayTitle?: string | null;
  sourceSummary?: string | null;
  displaySummary?: string | null;
  releaseType?: string | null;
  releaseChannel?: 'STABLE' | 'LTS' | 'CANARY' | 'BETA' | 'RC' | 'SECURITY' | string | null;
  significance?: 'LOW' | 'MEDIUM' | 'HIGH' | string;
  affectedAreas?: string[];
  aggregatedVersions?: string[];
  notableChanges?: string[];
  primaryFinding?: string | null;
  rankScore?: number;
  canonicalUrl?: string | null;
  provenance?: Record<string, unknown>;
  lastFetchedAt?: string | null;
  lastSeenAt?: string | null;
}

export interface TechnologyFeedSourceStatus {
  state: 'healthy' | 'partial' | 'stale' | 'unavailable';
  enabledSources: number;
  failedSources: number;
  lastSuccessAt: string | null;
}

export interface TechnologyFeedDto {
  items: TechnologyOpportunityDto[];
  total: number;
  page: 1;
  limit: number;
  windowDays: number;
  generatedAt: string;
  stale: boolean;
  sourceStatus: TechnologyFeedSourceStatus;
}

export interface TechnologyAuthoringOption {
  versionId: string;
  goalKey: string;
  packKey: string;
  packTitle: string;
  version: number;
  units: Array<{ id: string; key: string; title: string; conceptKey: string }>;
}

export interface TechnologySourceDto {
  id: string;
  key: string;
  name: string;
  kind: string;
  endpoint: string;
  enabled: boolean;
  lastFetchedAt?: string | null;
  lastSuccessAt?: string | null;
  lastError?: string | null;
}

export async function listTechnologyOpportunitiesAction(params?: {
  tab?: 'trending' | 'notable' | 'latest';
  type?: string;
  goalKey?: string;
  conceptKey?: string;
  technologyKey?: string;
  topic?: string;
  window?: '24h' | '72h' | '7d';
  page?: number;
  limit?: number;
}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params || {})) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  return callApi<TechnologyFeedDto>(
    `/course/api/technology-opportunities?${query.toString()}`,
    { method: 'GET' },
  );
}

export async function getTechnologyOpportunityAction(slug: string) {
  return callApi<TechnologyOpportunityDto>(
    `/course/api/technology-opportunities/${encodeURIComponent(slug)}`,
    { method: 'GET' },
  );
}

export async function createTechnologyOpportunityAction(payload: Omit<TechnologyOpportunityDto, 'id' | 'status'> & { status?: never }) {
  return callApi<TechnologyOpportunityDto>('/course/api/technology-opportunities', {
    method: 'POST',
    body: JSON.stringify(payload),
  }, true);
}

export async function updateTechnologyOpportunityAction(id: string, payload: Omit<TechnologyOpportunityDto, 'id' | 'status'> & { status?: never }) {
  return callApi<TechnologyOpportunityDto>(`/course/api/technology-opportunities/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  }, true);
}

export async function listMyTechnologyOpportunitiesAction() {
  return callApi<TechnologyOpportunityDto[]>('/course/api/technology-opportunities/mine', { method: 'GET' }, true);
}

export async function listTechnologyAuthoringOptionsAction() {
  return callApi<TechnologyAuthoringOption[]>('/course/api/technology-opportunities/authoring-options', { method: 'GET' }, true);
}

export async function publishTechnologyOpportunityAction(id: string) {
  return callApi<TechnologyOpportunityDto>(`/course/api/technology-opportunities/${encodeURIComponent(id)}/publish`, {
    method: 'POST',
  }, true);
}

export async function listTechnologySourcesAction() {
  return callApi<TechnologySourceDto[]>('/course/api/technology-opportunities/sources', { method: 'GET' }, true);
}

export async function updateTechnologySourceAction(key: string, enabled: boolean) {
  return callApi<TechnologySourceDto>(`/course/api/technology-opportunities/sources/${encodeURIComponent(key)}`, { method: 'PATCH', body: JSON.stringify({ enabled }) }, true);
}

export async function refreshTechnologySourcesAction() {
  return callApi<{ sources: number; items: number; failedSources: string[]; skipped: boolean }>('/course/api/technology-opportunities/sources/refresh', { method: 'POST' }, true);
}
