'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import type {
  CreatorLearningPathOwnerDto,
  CreatorLearningPathPublicDto,
  CreatorLearningPathReferencesDto,
  CreatorPathThumbnailImage,
  CreatorPathThumbnailInput,
} from '@lms/types';
import { callApi } from '@/lib/server/api-client';

const OWNER = '/course/api/creator/learning-paths';
const PUBLIC = '/course/api/creator-learning-paths';
const ADMIN = '/course/api/admin/creator-learning-paths';

export async function listCreatorLearningPathsAction() {
  return callApi<CreatorLearningPathOwnerDto[]>(OWNER, { method: 'GET', cache: 'no-store' }, true);
}

export async function getCreatorLearningPathAction(pathId: string) {
  return callApi<CreatorLearningPathOwnerDto>(`${OWNER}/${encodeURIComponent(pathId)}`, { method: 'GET', cache: 'no-store' }, true);
}

export async function generateCreatorPathThumbnailAction(pathId: string, input: CreatorPathThumbnailInput) {
  return callApi<CreatorPathThumbnailImage>(`${OWNER}/${encodeURIComponent(pathId)}/thumbnail-suggestion`, {
    method: 'POST', body: JSON.stringify(input), cache: 'no-store', signal: AbortSignal.timeout(35_000),
  }, true);
}

export async function getCreatorLearningPathReferencesAction() {
  return callApi<CreatorLearningPathReferencesDto>(`${OWNER}/references`, { method: 'GET', cache: 'no-store' }, true);
}

export async function createCreatorLearningPathAction(input: { commandId: string; expectedRevision: 0; document: CreatorLearningPathOwnerDto['document'] }) {
  const result = await callApi<CreatorLearningPathOwnerDto & { replayed?: boolean }>(OWNER, {
    method: 'POST', body: JSON.stringify(input), cache: 'no-store',
  }, true);
  if (result.success) revalidatePath('/creator/studio/learning-paths');
  return result;
}

export async function saveCreatorLearningPathAction(pathId: string, input: { commandId: string; expectedRevision: number; document: CreatorLearningPathOwnerDto['document'] }) {
  const result = await callApi<CreatorLearningPathOwnerDto & { replayed?: boolean }>(`${OWNER}/${encodeURIComponent(pathId)}/draft-save`, {
    method: 'POST', body: JSON.stringify(input), cache: 'no-store',
  }, true);
  if (result.success) revalidatePath(`/creator/studio/learning-paths/${encodeURIComponent(pathId)}`);
  return result;
}

export async function submitCreatorLearningPathAction(pathId: string, input: { commandId: string; expectedRevision: number }) {
  const result = await callApi<Record<string, unknown>>(`${OWNER}/${encodeURIComponent(pathId)}/submit`, {
    method: 'POST', body: JSON.stringify(input), cache: 'no-store',
  }, true);
  if (result.success) revalidatePath(`/creator/studio/learning-paths/${encodeURIComponent(pathId)}`);
  return result;
}

export async function publishCreatorLearningPathAction(pathId: string, input: { commandId: string; expectedRevision: number; submissionId: string; expectedFingerprint: string }) {
  const result = await callApi<Record<string, unknown>>(`${OWNER}/${encodeURIComponent(pathId)}/publish`, {
    method: 'POST', body: JSON.stringify(input), cache: 'no-store',
  }, true);
  if (result.success) {
    revalidatePath(`/creator/studio/learning-paths/${encodeURIComponent(pathId)}`);
    revalidatePath('/creator-paths');
    revalidateTag('creator-learning-paths', 'max');
  }
  return result;
}

export async function archiveCreatorLearningPathAction(pathId: string, input: { commandId: string; expectedRevision: number; reason: string }) {
  const result = await callApi<Record<string, unknown>>(`${OWNER}/${encodeURIComponent(pathId)}/archive`, {
    method: 'POST', body: JSON.stringify(input), cache: 'no-store',
  }, true);
  if (result.success) {
    revalidatePath(`/creator/studio/learning-paths/${encodeURIComponent(pathId)}`);
    revalidatePath('/creator-paths');
    revalidateTag('creator-learning-paths', 'max');
  }
  return result;
}

export async function deleteCreatorLearningPathAction(pathId: string, input: { commandId: string; expectedRevision: number }) {
  const result = await callApi<Record<string, unknown>>(`${OWNER}/${encodeURIComponent(pathId)}`, {
    method: 'DELETE', body: JSON.stringify(input), cache: 'no-store',
  }, true);
  if (result.success) {
    revalidatePath('/creator/studio/learning-paths');
    revalidatePath(`/creator/studio/learning-paths/${encodeURIComponent(pathId)}`);
    revalidatePath('/creator-paths');
    revalidateTag('creator-learning-paths', 'max');
  }
  return result;
}

export async function listAdminCreatorLearningPathSubmissionsAction() {
  return callApi<Array<Record<string, unknown>>>(ADMIN, { method: 'GET', cache: 'no-store' }, true);
}

export async function reviewAdminCreatorLearningPathAction(pathId: string, input: {
  commandId: string; submissionId: string; expectedRevision: number; expectedFingerprint: string;
  decision: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT'; reason: string;
}) {
  const result = await callApi<Record<string, unknown>>(`${ADMIN}/${encodeURIComponent(pathId)}/review`, {
    method: 'POST', body: JSON.stringify(input), cache: 'no-store',
  }, true);
  if (result.success) revalidatePath('/admin/creator-learning-paths');
  return result;
}

export async function listPublicCreatorLearningPathsAction(query: { q?: string; limit?: number; creatorId?: string } = {}) {
  const params = new URLSearchParams();
  if (query.q?.trim()) params.set('q', query.q.trim().slice(0, 160));
  if (query.limit) params.set('limit', String(query.limit));
  if (query.creatorId) params.set('creatorId', query.creatorId);
  return callApi<CreatorLearningPathPublicDto[]>(`${PUBLIC}${params.size ? `?${params.toString()}` : ''}`, { method: 'GET', cache: 'no-store' });
}

export async function getPublicCreatorLearningPathAction(slug: string) {
  return callApi<CreatorLearningPathPublicDto>(`${PUBLIC}/${encodeURIComponent(slug)}`, { method: 'GET', cache: 'no-store' });
}
