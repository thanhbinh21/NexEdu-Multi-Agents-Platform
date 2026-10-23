'use server';

import { revalidatePath } from 'next/cache';
import { callApi, type ApiResponse } from '@/lib/api-client';

export type CreatorMetadataTarget =
  | { field: 'courseTitle' }
  | { field: 'courseDescription' }
  | { field: 'sectionTitle'; sectionId: string };

export interface CreatorMetadataProposalDto {
  id: string;
  courseId: string;
  baseDraftRevision: number;
  sourceHash: string;
  context: string;
  targets: CreatorMetadataTarget[];
  baseValues: Record<string, string>;
  patch: {
    courseTitle?: string;
    courseDescription?: string;
    sectionTitles?: Array<{ sectionId: string; title: string }>;
  };
  mode: 'mock';
  model: 'mock:creator-metadata-v1';
  promptVersion: string;
  schemaVersion: string;
  usage: { providerCalls: 0; inputTokens: 0; outputTokens: 0; cost: 0; mocked: true };
  status: 'PROPOSED' | 'APPLIED' | 'REJECTED';
  selectedTargets: CreatorMetadataTarget[] | null;
  appliedDraftRevision: number | null;
  appliedAt: string | null;
  rejectedAt: string | null;
  createdAt: string;
  stale: boolean;
  currentRevision: number;
}

const metadataAssistancePath = (courseId: string) =>
  `/course/api/creator/courses/${encodeURIComponent(courseId)}/metadata-assistance`;

export async function getCreatorMetadataAssistanceCapabilityAction(courseId: string) {
  return callApi<{ enabled: boolean; mode: 'disabled' | 'mock'; mockOnly: true; message: string }>(
    `${metadataAssistancePath(courseId)}/capability`, { method: 'GET' }, true,
  );
}

export async function listCreatorMetadataProposalsAction(courseId: string) {
  return callApi<CreatorMetadataProposalDto[]>(
    `${metadataAssistancePath(courseId)}/proposals`, { method: 'GET' }, true,
  );
}

export async function getCreatorMetadataProposalAction(courseId: string, proposalId: string) {
  return callApi<CreatorMetadataProposalDto>(
    `${metadataAssistancePath(courseId)}/proposals/${encodeURIComponent(proposalId)}`, { method: 'GET' }, true,
  );
}

export async function createCreatorMetadataProposalAction(courseId: string, input: {
  commandId: string;
  expectedRevision: number;
  context: string;
  targets: CreatorMetadataTarget[];
}) {
  return callApi<{ proposalId: string; courseId: string; status: 'PROPOSED'; draftRevision: number; replayed: boolean }>(
    `${metadataAssistancePath(courseId)}/proposals`, { method: 'POST', body: JSON.stringify(input) }, true,
  );
}

export async function applyCreatorMetadataProposalAction(courseId: string, proposalId: string, input: {
  commandId: string;
  expectedRevision: number;
  targets: CreatorMetadataTarget[];
}) {
  const result = await callApi<{
    proposalId: string;
    courseId: string;
    status: 'APPLIED';
    appliedDraftRevision: number;
    selectedTargets: CreatorMetadataTarget[];
    replayed: boolean;
  }>(
    `${metadataAssistancePath(courseId)}/proposals/${encodeURIComponent(proposalId)}/apply`,
    { method: 'POST', body: JSON.stringify(input) }, true,
  );
  if (result.success) revalidatePath(`/creator/studio/courses/${courseId}`);
  return result;
}

export async function rejectCreatorMetadataProposalAction(courseId: string, proposalId: string, commandId: string) {
  return callApi<{ proposalId: string; courseId: string; status: 'REJECTED'; replayed: boolean }>(
    `${metadataAssistancePath(courseId)}/proposals/${encodeURIComponent(proposalId)}/reject`,
    { method: 'POST', body: JSON.stringify({ commandId }) }, true,
  );
}

export type CreatorMetadataActionResponse<T> = ApiResponse<T>;
