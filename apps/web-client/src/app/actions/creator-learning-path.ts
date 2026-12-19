'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import type {
  CreatorLearningPathOwnerDto,
  CreatorLearningPathPublicDto,
  CreatorLearningPathPublicCardPageDto,
  CreatorLearningPathPublishInput,
  CreatorLearningPathQaConfigurationDto,
  CreatorLearningPathQaConfigurationInput,
  CreatorLearningPathReferencesDto,
  CreatorPathFeedbackReplyInput,
  CreatorPathFeedbackThreadDto,
  CreatorPathThumbnailImage,
  CreatorPathThumbnailInput,
} from '@lms/types';
import { callApi, type ApiResponse } from '@/lib/server/api-client';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';

const OWNER = '/course/api/creator/learning-paths';
const PUBLIC = '/course/api/creator-learning-paths';
const ADMIN = '/course/api/admin/creator-learning-paths';
const PARTIAL_CONTENT_FIELDS = new Set(['title', 'description', 'mainContent', 'attachments', 'practices', 'draft']);

export interface CreatorPathPartialContentIssue {
  contentId: string;
  missingFields: string[];
}

export type CreatorLearningPathPublishResult = ApiResponse<CreatorLearningPathOwnerDto & { replayed: boolean }> & {
  partialContent?: CreatorPathPartialContentIssue;
};

function sanitizeFailure<T>(response: ApiResponse<T>, fallback: string): ApiResponse<T> {
  if (response.success) return response;
  return {
    success: false,
    code: response.code,
    message: safeCreatorActionError(response.code, fallback),
    data: null,
    trace_id: response.trace_id,
  };
}

export async function listCreatorLearningPathsAction() {
  type OwnerRow = CreatorLearningPathOwnerDto & {
    pendingFeedback?: Pick<CreatorPathFeedbackThreadDto, 'id' | 'subject' | 'updatedAt'>[];
  };
  return callApi<OwnerRow[]>(OWNER, { method: 'GET', cache: 'no-store' }, true);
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
  if (result.success) {
    revalidatePath(`/creator/studio/learning-paths/${encodeURIComponent(pathId)}`);
    revalidatePath('/creator/studio/learning-paths');
  }
  return result;
}

export async function updateCreatorLearningPathQaConfigurationAction(
  pathId: string,
  input: CreatorLearningPathQaConfigurationInput,
) {
  const result = await callApi<CreatorLearningPathQaConfigurationDto>(
    `${OWNER}/${encodeURIComponent(pathId)}/qa-configuration`,
    { method: 'PATCH', body: JSON.stringify(input), cache: 'no-store' },
    true,
  );
  if (result.success) revalidatePath(`/creator/studio/learning-paths/${encodeURIComponent(pathId)}`);
  return sanitizeFailure(result, 'Không cập nhật được cài đặt hỏi đáp. Hãy thử lại.');
}

export async function submitCreatorLearningPathAction(pathId: string, input: { commandId: string; expectedRevision: number }) {
  const result = await callApi<Record<string, unknown>>(`${OWNER}/${encodeURIComponent(pathId)}/submit`, {
    method: 'POST', body: JSON.stringify(input), cache: 'no-store',
  }, true);
  if (result.success) revalidatePath(`/creator/studio/learning-paths/${encodeURIComponent(pathId)}`);
  return result;
}

export async function publishCreatorLearningPathAction(pathId: string, input: CreatorLearningPathPublishInput): Promise<CreatorLearningPathPublishResult> {
  const result = await callApi<CreatorLearningPathOwnerDto & { replayed: boolean }>(`${OWNER}/${encodeURIComponent(pathId)}/publish`, {
    method: 'POST', body: JSON.stringify(input), cache: 'no-store',
  }, true);
  if (result.success) {
    revalidatePath('/creator/studio/learning-paths');
    revalidatePath(`/creator/studio/learning-paths/${encodeURIComponent(pathId)}`);
    revalidatePath('/creator-paths');
    revalidateTag('creator-learning-paths', 'max');
  }
  const partialContent = result.message.match(/^CREATOR_CONTENT_PARTIAL:([0-9a-f-]{36}):([a-zA-Z,]+)$/i);
  if (!result.success && partialContent && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(partialContent[1])) {
    const missingFields = [...new Set(partialContent[2].split(',').filter((field) => PARTIAL_CONTENT_FIELDS.has(field)))];
    return {
      ...result,
      message: 'Content đang có bản nháp chưa hoàn tất. Hãy mở nội dung để kiểm tra các mục bắt buộc.',
      data: null,
      partialContent: { contentId: partialContent[1], missingFields: missingFields.length ? missingFields : ['draft'] },
    };
  }
  return sanitizeFailure(result, 'Chưa xuất bản được lộ trình. Hãy kiểm tra lại rồi thử tiếp.');
}

export async function listCreatorLearningPathFeedbackThreadsAction(pathId: string) {
  const result = await callApi<CreatorPathFeedbackThreadDto[]>(`${OWNER}/${encodeURIComponent(pathId)}/feedback-threads`, {
    method: 'GET', cache: 'no-store',
  }, true);
  return sanitizeFailure(result, 'Không tải được phản hồi riêng. Hãy thử tải lại.');
}

export async function replyCreatorLearningPathFeedbackThreadAction(
  pathId: string,
  threadId: string,
  input: CreatorPathFeedbackReplyInput,
) {
  const result = await callApi<CreatorPathFeedbackThreadDto>(
    `${OWNER}/${encodeURIComponent(pathId)}/feedback-threads/${encodeURIComponent(threadId)}/messages`,
    { method: 'POST', body: JSON.stringify(input), cache: 'no-store' },
    true,
  );
  if (result.success) revalidatePath(`/creator/studio/learning-paths/${encodeURIComponent(pathId)}`);
  return sanitizeFailure(result, 'Chưa gửi được phản hồi. Nội dung đang nhập vẫn được giữ lại.');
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

export async function listPublicCreatorLearningPathCardsAction(query: { q?: string; page?: number; limit?: number; creatorId?: string; price?: 'all' | 'free' | 'paid'; sortBy?: 'newest' | 'title' | 'price_asc' | 'price_desc' } = {}) {
  const params = new URLSearchParams({ view: 'cards' });
  if (query.q?.trim()) params.set('q', query.q.trim().slice(0, 160));
  if (query.page) params.set('page', String(query.page));
  if (query.limit) params.set('limit', String(query.limit));
  if (query.creatorId) params.set('creatorId', query.creatorId);
  if (query.price) params.set('price', query.price);
  if (query.sortBy) params.set('sortBy', query.sortBy);
  return callApi<CreatorLearningPathPublicCardPageDto>(`${PUBLIC}/paginated?${params.toString()}`, { method: 'GET', cache: 'no-store' });
}

export async function getPublicCreatorLearningPathAction(slug: string) {
  return callApi<CreatorLearningPathPublicDto>(`${PUBLIC}/${encodeURIComponent(slug)}`, { method: 'GET', cache: 'no-store' });
}
