'use server';

import { revalidatePath } from 'next/cache';
import type {
  KnowledgeNodeDocument,
  KnowledgeNodeKind,
  KnowledgeNodeView,
  KnowledgeRelationship,
  KnowledgeSource,
  ContributionEditorialReview,
  CreatorContributionMetadata,
} from '@lms/types';
import { callApi } from '@/lib/server/api-client';

import type { AdminKnowledgeNodeRow, KnowledgeAdminState, KnowledgeGraphSnapshot } from '@/components/knowledge/knowledge-ui-types';

const publicPath = '/knowledge';
const adminPath = '/admin/knowledge';

export async function getPublicKnowledgeGraph(filters: { kind?: string; technology?: string; language?: string; q?: string } = {}) {
  const params = new URLSearchParams();
  for (const key of ['kind', 'technology', 'language', 'q'] as const) {
    const value = filters[key]?.trim();
    if (value) params.set(key, value);
  }
  return callApi<KnowledgeGraphSnapshot>(`/course/api/public/knowledge/nodes?${params.toString()}`, { method: 'GET' });
}

export async function getPublicKnowledgeNode(id: string) {
  return callApi<KnowledgeNodeView>(`/course/api/public/knowledge/nodes/${encodeURIComponent(id)}`, { method: 'GET' });
}

export async function getAdminKnowledgeState() {
  return callApi<KnowledgeAdminState>('/course/api/admin/knowledge/state', { method: 'GET' }, true);
}

export async function getAdminKnowledgeNodes(filters: { status?: string; kind?: string } = {}) {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.kind) params.set('kind', filters.kind);
  return callApi<AdminKnowledgeNodeRow[]>(`/course/api/admin/knowledge/nodes?${params.toString()}`, { method: 'GET' }, true);
}

export interface AdminKnowledgeContributionVersionSummary {
  id: string;
  packId: string;
  version: number;
  goalId: string;
  title: string;
  description: string | null;
  status: string;
  ownerId: string;
  publishedAt: string | null;
  updatedAt: string;
  unitCount: number;
  contributionMetadata: CreatorContributionMetadata | null;
}

export interface AdminKnowledgeContributionPackSummary {
  id: string;
  key: string;
  title: string;
  description: string | null;
  ownerId: string;
  versions: AdminKnowledgeContributionVersionSummary[];
}

export interface AdminKnowledgeContributionDraft extends AdminKnowledgeContributionVersionSummary {
  key: string;
  targetClaims: string[];
  requirements: unknown[];
  prerequisites: string[];
  sourceReferences: unknown[];
  units: Array<{
    id: string;
    key: string;
    title: string;
    summary: string;
    mentalModel: string;
    examples: unknown[];
    counterexamples: unknown[];
    misconceptions: unknown[];
    tradeoffs: unknown[];
    verificationCues: unknown[];
    practiceItems: unknown[];
    sourceReferences: unknown[];
    workedExample?: unknown;
    assessmentBlueprint?: unknown;
    studyGuide?: unknown;
  }>;
}

export async function getAdminKnowledgeContributionPacks() {
  return callApi<AdminKnowledgeContributionPackSummary[]>('/course/api/creator/goal-packs', { method: 'GET' }, true);
}

export async function getAdminKnowledgeContributionDraft(versionId: string) {
  return callApi<AdminKnowledgeContributionDraft>(`/course/api/creator/goal-pack-versions/${encodeURIComponent(versionId)}`, { method: 'GET' }, true);
}

export async function createAdminKnowledgeNode(input: {
  id: string;
  kind: KnowledgeNodeKind;
  document: KnowledgeNodeDocument;
  expectedGraphRevision: number;
  sources?: KnowledgeSource[];
}) {
  const result = await callApi<{ id: string; revision: number; graphRevision: number }>(
    '/course/api/admin/knowledge/nodes', { method: 'POST', body: JSON.stringify(input) }, true,
  );
  if (result.success) revalidatePath(adminPath);
  return result;
}

export async function updateAdminKnowledgeNode(id: string, input: {
  document: KnowledgeNodeDocument;
  expectedGraphRevision: number;
  sources?: KnowledgeSource[];
}) {
  const result = await callApi<{ id: string; revision: number; graphRevision: number }>(
    `/course/api/admin/knowledge/nodes/${encodeURIComponent(id)}/draft`, { method: 'PUT', body: JSON.stringify(input) }, true,
  );
  if (result.success) revalidatePath(adminPath);
  return result;
}

export async function putAdminKnowledgeRelationship(relationship: KnowledgeRelationship, expectedGraphRevision: number, isUpdate = false) {
  const result = await callApi<{ relationshipId: string; graphRevision: number }>(
    isUpdate ? `/course/api/admin/knowledge/relationships/${encodeURIComponent(relationship.id)}` : '/course/api/admin/knowledge/relationships',
    { method: isUpdate ? 'PUT' : 'POST', body: JSON.stringify({ relationship, expectedGraphRevision }) }, true,
  );
  if (result.success) revalidatePath(adminPath);
  return result;
}

export async function deleteAdminKnowledgeRelationship(id: string, expectedGraphRevision: number) {
  const result = await callApi<{ relationshipId: string; graphRevision: number }>(
    `/course/api/admin/knowledge/relationships/${encodeURIComponent(id)}`,
    { method: 'DELETE', body: JSON.stringify({ expectedGraphRevision }) }, true,
  );
  if (result.success) revalidatePath(adminPath);
  return result;
}

export async function reviewAdminKnowledgeGraph(input: { expectedGraphRevision: number; decision: 'APPROVED' | 'REJECTED'; note: string }) {
  const result = await callApi<KnowledgeAdminState & { validationErrors?: string[] }>(
    '/course/api/admin/knowledge/review', { method: 'POST', body: JSON.stringify(input) }, true,
  );
  if (result.success) revalidatePath(adminPath);
  return result;
}

export async function publishAdminKnowledgeGraph(expectedGraphRevision: number) {
  const result = await callApi<{ revision: number; publishedRevision: number | null; publishedNodes: number }>(
    '/course/api/admin/knowledge/publish', {
      method: 'POST', body: JSON.stringify({ expectedGraphRevision }),
      // Publishing creates the immutable snapshot for every active node in one
      // transaction. Match its bounded owner timeout instead of aborting a
      // committed operation at the ordinary read deadline.
      signal: AbortSignal.timeout(150_000),
    }, true,
  );
  if (result.success) {
    revalidatePath(adminPath);
    revalidatePath(publicPath);
  }
  return result;
}

export async function archiveAdminKnowledgeNode(id: string, expectedGraphRevision: number, reason: string) {
  const result = await callApi<{ id: string; status: string; graphRevision: number }>(
    `/course/api/admin/knowledge/nodes/${encodeURIComponent(id)}/archive`,
    { method: 'POST', body: JSON.stringify({ expectedGraphRevision, reason }) }, true,
  );
  if (result.success) revalidatePath(adminPath);
  return result;
}

export async function reviewAdminKnowledgeContribution(versionId: string, input: {
  expectedUpdatedAt: string;
  note: string;
  relationDecisions: ContributionEditorialReview['relationDecisions'];
}) {
  const result = await callApi<{ id: string; updatedAt: string; internalReview: ContributionEditorialReview }>(
    `/course/api/admin/contribution-pack-versions/${encodeURIComponent(versionId)}/review`,
    { method: 'POST', body: JSON.stringify(input) }, true,
  );
  if (result.success) revalidatePath(adminPath);
  return result;
}

