'use server';

import { revalidatePath } from 'next/cache';
import { callApi, type ApiResponse } from '@/lib/server/api-client';

export type CreatorMetadataTarget =
  | { field: 'courseTitle' }
  | { field: 'courseDescription' }
  | { field: 'sectionTitle'; sectionId: string };

export interface CreatorMetadataBrief {
  topic: string;
  audience: string;
  outcomes: string;
  language: 'vi' | 'en';
  instructions: string;
}

export interface CreatorMetadataProposalDto {
  id: string;
  courseId: string;
  baseDraftRevision: number;
  sourceHash: string;
  context: string;
  brief?: CreatorMetadataBrief;
  targets: CreatorMetadataTarget[];
  baseValues: Record<string, string>;
  patch: {
    courseTitle?: string;
    courseDescription?: string;
    sectionTitles?: Array<{ sectionId: string; title: string }>;
  };
  appliedPatch?: CreatorMetadataProposalDto['patch'] | null;
  mode: 'mock' | 'ai' | 'gemini'; // Gemini is retained only for historical proposal records.
  model: string;
  promptVersion: string;
  schemaVersion: string;
  usage: { providerCalls: number | null; inputTokens?: number | null; outputTokens?: number | null; cost: number | null; mocked: boolean; errorCode?: string };
  status: 'GENERATING' | 'FAILED' | 'PROPOSED' | 'APPLIED' | 'REJECTED';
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
  return callApi<{ enabled: boolean; mode: 'disabled' | 'mock' | 'ai'; mockOnly: boolean; message: string; termsVersion?: string; profileVersion?: string; disclosure?: string }>(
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
  brief?: CreatorMetadataBrief;
  providerConsent?: { accepted: true; termsVersion: string; profileVersion: string };
}) {
  return callApi<{ proposalId: string; courseId: string; status: CreatorMetadataProposalDto['status']; draftRevision: number; replayed: boolean }>(
    `${metadataAssistancePath(courseId)}/proposals`, { method: 'POST', body: JSON.stringify(input), signal: AbortSignal.timeout(40_000) }, true,
  );
}

export async function applyCreatorMetadataProposalAction(courseId: string, proposalId: string, input: {
  commandId: string;
  expectedRevision: number;
  targets: CreatorMetadataTarget[];
  overrides?: CreatorMetadataProposalDto['patch'];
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
