'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { callApi, type ApiResponse } from '@/lib/server/api-client';
import type {
  CreatorLearningPathAdminDetailDto,
  CreatorLearningPathAdminListDto,
  CreatorLearningPathAdminListItemDto,
  CreatorPathFeedbackThreadDto,
} from '@lms/types';

const ADMIN_PATHS = '/course/api/admin/creator-learning-paths';
const ADMIN_FEEDBACK_THREADS = '/course/api/admin/creator-path-feedback-threads';
const SAFE_INPUT_ERROR = 'Thông tin gửi lên chưa hợp lệ. Hãy kiểm tra lại rồi thử tiếp.';
const ID_PATTERN = /^[A-Za-z0-9._:-]{1,160}$/u;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const CREATOR_PATH_STATUSES = ['DRAFT', 'SUBMITTED', 'CHANGES_REQUESTED', 'REJECTED', 'APPROVED', 'PUBLISHED', 'ARCHIVED'] as const;

export interface AdminCreatorPathListQuery {
  page: number;
  limit: number;
  search?: string;
  status?: CreatorLearningPathAdminListItemDto['status'];
  moderationStatus?: 'VISIBLE' | 'HIDDEN';
  feedbackStatus?: 'WAITING_CREATOR' | 'WAITING_ADMIN' | 'RESOLVED';
  publishedFrom?: string;
  publishedTo?: string;
}

function invalidInput<T>(): ApiResponse<T> {
  return { success: false, code: 400, message: SAFE_INPUT_ERROR, data: null, trace_id: '' };
}

function validPathId(pathId: string): boolean {
  return ID_PATTERN.test(pathId);
}

function validDate(value: string | undefined): boolean {
  if (value === undefined) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function safeFailureMessage(code: number, fallback: string): string {
  if (code === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại rồi thử tiếp.';
  if (code === 403) return 'Tài khoản hiện chưa có quyền thực hiện thao tác này.';
  if (code === 404) return 'Lộ trình hoặc trao đổi không còn khả dụng. Hãy tải lại trang.';
  if (code === 409) return 'Lộ trình vừa thay đổi. Hãy tải lại trạng thái mới trước khi thử lại.';
  if (code === 400 || code === 413 || code === 415 || code === 422) return 'Thông tin gửi lên chưa hợp lệ. Hãy kiểm tra lại rồi thử tiếp.';
  if (code === 429) return 'Bạn thao tác quá nhanh. Hãy chờ một chút rồi thử lại.';
  if (code >= 500) return 'Dịch vụ đang tạm thời không khả dụng. Hãy thử lại sau.';
  return fallback;
}

function sanitizeResponse<T>(response: ApiResponse<T>, fallback: string): ApiResponse<T> {
  if (response.success) return response;
  return {
    success: false,
    code: response.code,
    message: safeFailureMessage(response.code, fallback),
    data: null,
    trace_id: response.trace_id,
  };
}

function revalidateCreatorPathViews(pathId?: string): void {
  revalidateTag('creator-learning-paths', 'max');
  revalidatePath('/creator-paths');
  revalidatePath('/admin/courses');
  if (pathId) revalidatePath(`/admin/courses/creator-paths/${encodeURIComponent(pathId)}`);
}

export async function listAdminCreatorPaths(
  query: AdminCreatorPathListQuery,
): Promise<ApiResponse<CreatorLearningPathAdminListDto>> {
  if (
    !Number.isInteger(query.page) || query.page < 1 || query.page > 100_000
    || !Number.isInteger(query.limit) || query.limit < 1 || query.limit > 50
    || (query.search !== undefined && query.search.trim().length > 160)
    || (query.status !== undefined && !CREATOR_PATH_STATUSES.some((status) => status === query.status))
    || (query.moderationStatus !== undefined && !['VISIBLE', 'HIDDEN'].includes(query.moderationStatus))
    || (query.feedbackStatus !== undefined && !['WAITING_CREATOR', 'WAITING_ADMIN', 'RESOLVED'].includes(query.feedbackStatus))
    || !validDate(query.publishedFrom)
    || !validDate(query.publishedTo)
    || (query.publishedFrom && query.publishedTo && query.publishedFrom > query.publishedTo)
  ) return invalidInput<CreatorLearningPathAdminListDto>();

  const params = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
  const search = query.search?.trim();
  if (search) params.set('search', search);
  if (query.status) params.set('status', query.status);
  if (query.moderationStatus) params.set('moderationStatus', query.moderationStatus);
  if (query.feedbackStatus) params.set('feedbackStatus', query.feedbackStatus);
  if (query.publishedFrom) params.set('publishedFrom', query.publishedFrom);
  if (query.publishedTo) params.set('publishedTo', query.publishedTo);

  return sanitizeResponse(
    await callApi<CreatorLearningPathAdminListDto>(`${ADMIN_PATHS}?${params.toString()}`, { method: 'GET' }, true),
    'Không tải được danh sách lộ trình. Hãy thử tải lại.',
  );
}

export async function getAdminCreatorPath(pathId: string): Promise<ApiResponse<CreatorLearningPathAdminDetailDto>> {
  if (!validPathId(pathId)) return invalidInput<CreatorLearningPathAdminDetailDto>();
  return sanitizeResponse(
    await callApi<CreatorLearningPathAdminDetailDto>(`${ADMIN_PATHS}/${encodeURIComponent(pathId)}`, { method: 'GET' }, true),
    'Không tải được thông tin lộ trình. Hãy thử tải lại.',
  );
}

export async function moderateAdminCreatorPath(
  pathId: string,
  input: {
    commandId: string;
    expectedModerationVersion: number;
    action: 'HIDE' | 'UNHIDE';
    reason: string;
  },
): Promise<ApiResponse<unknown>> {
  const reason = input.reason.trim();
  if (
    !validPathId(pathId)
    || !UUID_PATTERN.test(input.commandId)
    || !Number.isSafeInteger(input.expectedModerationVersion) || input.expectedModerationVersion < 0
    || !['HIDE', 'UNHIDE'].includes(input.action)
    || reason.length < 5 || reason.length > 1000
  ) return invalidInput<unknown>();

  const result = await callApi<unknown>(`${ADMIN_PATHS}/${encodeURIComponent(pathId)}/moderation`, {
    method: 'PATCH',
    body: JSON.stringify({ ...input, reason }),
  }, true);
  if (result.success) revalidateCreatorPathViews(pathId);
  return sanitizeResponse(result, 'Chưa thể cập nhật trạng thái hiển thị. Hãy tải lại rồi thử tiếp.');
}

export async function createAdminCreatorPathFeedbackThread(
  pathId: string,
  input: { commandId: string; expectedPublicRevision: number; subject: string; message: string },
): Promise<ApiResponse<CreatorPathFeedbackThreadDto>> {
  const subject = input.subject.trim();
  const message = input.message.trim();
  if (
    !validPathId(pathId)
    || !UUID_PATTERN.test(input.commandId)
    || !Number.isSafeInteger(input.expectedPublicRevision) || input.expectedPublicRevision < 0
    || subject.length < 3 || subject.length > 120
    || message.length < 1 || message.length > 4000
  ) return invalidInput<CreatorPathFeedbackThreadDto>();

  const result = await callApi<CreatorPathFeedbackThreadDto>(`${ADMIN_PATHS}/${encodeURIComponent(pathId)}/feedback-threads`, {
    method: 'POST',
    body: JSON.stringify({ ...input, subject, message }),
  }, true);
  if (result.success) revalidateCreatorPathViews(pathId);
  return sanitizeResponse(result, 'Chưa gửi được góp ý. Nội dung đã được giữ lại để bạn thử lại.');
}

export async function replyAdminCreatorPathFeedbackThread(
  threadId: string,
  input: { commandId: string; message: string },
): Promise<ApiResponse<CreatorPathFeedbackThreadDto>> {
  const message = input.message.trim();
  if (!validPathId(threadId) || !UUID_PATTERN.test(input.commandId) || message.length < 1 || message.length > 4000) {
    return invalidInput<CreatorPathFeedbackThreadDto>();
  }

  const result = await callApi<CreatorPathFeedbackThreadDto>(`${ADMIN_FEEDBACK_THREADS}/${encodeURIComponent(threadId)}/messages`, {
    method: 'POST',
    body: JSON.stringify({ ...input, message }),
  }, true);
  if (result.success && result.data) revalidateCreatorPathViews(result.data.pathId);
  return sanitizeResponse(result, 'Chưa gửi được phản hồi. Nội dung đã được giữ lại để bạn thử lại.');
}

export async function resolveAdminCreatorPathFeedbackThread(
  threadId: string,
  input: { commandId: string },
): Promise<ApiResponse<CreatorPathFeedbackThreadDto>> {
  if (!validPathId(threadId) || !UUID_PATTERN.test(input.commandId)) return invalidInput<CreatorPathFeedbackThreadDto>();

  const result = await callApi<CreatorPathFeedbackThreadDto>(`${ADMIN_FEEDBACK_THREADS}/${encodeURIComponent(threadId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ ...input, status: 'RESOLVED' }),
  }, true);
  if (result.success && result.data) revalidateCreatorPathViews(result.data.pathId);
  return sanitizeResponse(result, 'Chưa đánh dấu được trao đổi đã xử lý. Hãy tải lại rồi thử tiếp.');
}
