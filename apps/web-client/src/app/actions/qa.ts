'use server';

import { callApi, type ApiResponse } from '@/lib/server/api-client';
import type {
  CreatorQaInboxDto,
  CreatorQaInboxQuestionDto,
  CreatorQaQuestionNoteDto,
  CreatorQaReplyTemplateDto,
  QaBusinessState,
  QaHistoryItemDto,
  QaPermissions,
  QaQuestionListDto,
} from '@lms/types';
import type { LearnDataDto, LearnLessonDto } from './learning';

export type QaAnswer = {
  id: string;
  content: string;
  isOfficialAnswer: boolean;
  isQuestionAuthor?: boolean;
  /** Kept for callers that still display the legacy author field. */
  isCreator?: boolean;
  isInstructor?: boolean;
  userRole: string;
  userName?: string;
  createdAt: string;
  videoTimestampSeconds?: number | null;
};

export type QaQuestion = Omit<CreatorQaInboxQuestionDto, 'answers'> & {
  userId?: string;
  courseSlug?: string | null;
  userRole?: string;
  answers?: QaAnswer[];
  answersPagination?: { page: number; limit: number; total: number; totalPages: number };
};

export type QaListStatus = 'all' | 'open' | 'answered' | 'pending' | 'follow_up' | 'resolved' | 'closed';

export type QaQuestionList = Omit<QaQuestionListDto, 'items' | 'status'> & {
  items: QaQuestion[];
  status: QaListStatus;
};

export type CreatorQaLessonPreviewDto = {
  questionId: string;
  questionLessonId: string;
  videoTimestampSeconds: number | null;
  creatorPathId: string | null;
  creatorPathRevision: number | null;
  course: Pick<LearnDataDto['course'],
    'id' | 'title' | 'slug' | 'thumbnail' | 'totalLessons' | 'totalDuration' | 'level'
    | 'instructorId' | 'creatorResourceKind' | 'courseVersionId' | 'courseVersionNumber'
    | 'effectiveQaEnabled' | 'creatorContent'>;
  chapter: Pick<import('./learning').LearnChapterDto, 'id' | 'title' | 'order'>;
  lesson: Omit<LearnLessonDto, 'progress'> & { progress: null };
};

export type QaQuestionStateChangeDto = {
  questionId: string;
  state: QaBusinessState;
  updatedAt: string;
  permissions: QaPermissions;
};

export type QaActivity = {
  id: string;
  action: string;
  actorId?: string | null;
  actorName?: string | null;
  createdAt: string;
  fromState?: QaBusinessState | null;
  toState?: QaBusinessState | null;
};

export type QaQuestionHistory = {
  questionId: string;
  items: QaActivity[];
};

export type QaPrivateNote = CreatorQaQuestionNoteDto & { createdAt?: string | null };

export type QaReplyTemplate = CreatorQaReplyTemplateDto;

export type QaReplyTemplateInput = Pick<QaReplyTemplate, 'title' | 'content'>;

export type CreatorInboxStatus = 'all' | 'unanswered' | 'pending' | 'follow_up' | 'answered' | 'resolved' | 'closed' | 'moderation';
export type CreatorInboxSort = 'newest' | 'oldest' | 'activity' | 'needs_reply' | 'unread' | 'last_reply';
export type CreatorModerationFilter = 'all' | 'locked' | 'hidden' | 'deleted';

type QaActionResponse<T> = ApiResponse<T>;

const QA_ERROR_MESSAGES: Record<number, string> = {
  400: 'Thông tin chưa hợp lệ. Hãy kiểm tra lại và thử lần nữa.',
  401: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  403: 'Bạn không có quyền thực hiện thao tác này hoặc hội thoại đang ở chế độ chỉ xem.',
  404: 'Không tìm thấy câu hỏi hoặc bạn không còn quyền xem câu hỏi này.',
  409: 'Trạng thái câu hỏi vừa thay đổi. Hãy tải lại hội thoại rồi thử lại.',
  422: 'Nội dung chưa đáp ứng yêu cầu. Hãy kiểm tra lại rồi thử lần nữa.',
  429: 'Bạn thao tác quá nhanh. Vui lòng chờ một chút rồi thử lại.',
};

function safeQaResponse<T>(response: QaActionResponse<T>, fallback: string): QaActionResponse<T> {
  if (response.success) return response;
  const message = response.code >= 500
    ? 'Dịch vụ hỏi đáp đang tạm thời không khả dụng. Vui lòng thử lại sau.'
    : QA_ERROR_MESSAGES[response.code] ?? fallback;
  return { ...response, message };
}

async function callQa<T>(
  path: string,
  init: RequestInit,
  fallback: string,
  expectedUserId?: string,
): Promise<ApiResponse<T>> {
  return safeQaResponse(await callApi<T>(path, init, true, undefined, expectedUserId), fallback);
}

function appendDefined(params: URLSearchParams, values: Record<string, string | number | boolean | undefined | null>) {
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
}

export async function listQuestionsAction(
  courseId: string,
  lessonId?: string,
  unanswered?: boolean,
  options?: {
    query?: string;
    courseVersionId?: string;
    creatorPathId?: string;
    creatorPathRevision?: number;
    status?: QaListStatus;
    page?: number;
    limit?: number;
    expectedUserId?: string;
  },
): Promise<ApiResponse<QaQuestionList>> {
  const params = new URLSearchParams();
  appendDefined(params, {
    lessonId,
    unanswered: unanswered || undefined,
    q: options?.query?.trim() || undefined,
    courseVersionId: options?.courseVersionId,
    creatorPathId: options?.creatorPathId,
    creatorPathRevision: options?.creatorPathRevision,
    status: options?.status ?? 'all',
    page: options?.page ?? 1,
    limit: options?.limit ?? 20,
  });
  const query = params.size ? `?${params.toString()}` : '';
  return callQa(
    `/learning/api/courses/${encodeURIComponent(courseId)}/qa${query}`,
    { method: 'GET' },
    'Không thể tải câu hỏi. Vui lòng thử lại.',
    options?.expectedUserId,
  );
}

export async function getCreatorQaInboxAction(filters: {
  bucket?: 'needs_reply' | 'replied';
  learner?: string;
  courseId?: string;
  courseVersionId?: string;
  creatorPathId?: string;
  lessonId?: string;
  status?: CreatorInboxStatus;
  date?: string;
  from?: string;
  to?: string;
  q?: string;
  sort?: CreatorInboxSort;
  unread?: boolean;
  moderation?: CreatorModerationFilter;
  page?: number;
  limit?: number;
  questionId?: string;
} = {}): Promise<ApiResponse<CreatorQaInboxDto>> {
  const params = new URLSearchParams();
  appendDefined(params, {
    bucket: filters.bucket,
    learner: filters.learner?.trim() || undefined,
    courseId: filters.courseId,
    courseVersionId: filters.courseVersionId,
    creatorPathId: filters.creatorPathId,
    lessonId: filters.lessonId,
    status: filters.status,
    date: filters.date,
    from: filters.from,
    to: filters.to,
    q: filters.q?.trim() || undefined,
    sort: filters.sort,
    unread: filters.unread,
    moderation: filters.moderation,
    page: filters.page,
    limit: filters.limit,
    questionId: filters.questionId,
  });
  const query = params.size > 0 ? `?${params.toString()}` : '';
  return callQa(
    `/learning/api/creator/qa-inbox${query}`,
    { method: 'GET' },
    'Không thể tải hộp thư hỏi đáp. Vui lòng thử lại.',
  );
}

export async function getCreatorQaLessonPreviewAction(questionId: string): Promise<ApiResponse<CreatorQaLessonPreviewDto>> {
  return callQa(
    `/learning/api/creator/qa/${encodeURIComponent(questionId)}/lesson-preview`,
    { method: 'GET' },
    'Không thể tải bài học đang được hỏi. Vui lòng thử lại.',
  );
}

export async function listMyQuestionsAction(
  status: QaListStatus = 'all',
  page = 1,
  limit = 10,
  expectedUserId?: string,
  filters?: {
    query?: string;
    courseId?: string;
    courseVersionId?: string;
    creatorPathId?: string;
    creatorPathRevision?: number;
    lessonId?: string;
  },
): Promise<ApiResponse<QaQuestionList>> {
  const params = new URLSearchParams();
  appendDefined(params, {
    status,
    page,
    limit,
    q: filters?.query?.trim() || undefined,
    courseId: filters?.courseId,
    courseVersionId: filters?.courseVersionId,
    creatorPathId: filters?.creatorPathId,
    creatorPathRevision: filters?.creatorPathRevision,
    lessonId: filters?.lessonId,
  });
  return callQa(
    `/learning/api/qa/my?${params.toString()}`,
    { method: 'GET' },
    'Không thể tải câu hỏi của bạn. Vui lòng thử lại.',
    expectedUserId,
  );
}

export async function getQuestionAction(
  questionId: string,
  expectedUserId?: string,
  options?: { page?: number; limit?: number },
): Promise<ApiResponse<QaQuestion>> {
  const params = new URLSearchParams();
  appendDefined(params, { page: options?.page, limit: options?.limit });
  const query = params.size ? `?${params.toString()}` : '';
  return callQa(
    `/learning/api/qa/${encodeURIComponent(questionId)}${query}`,
    { method: 'GET' },
    'Không thể tải hội thoại. Vui lòng thử lại.',
    expectedUserId,
  );
}

export async function createQuestionAction(
  courseId: string,
  input: {
    title: string;
    content: string;
    lessonId?: string;
    courseVersionId?: string;
    creatorPathId?: string;
    creatorPathRevision?: number;
    videoTimestampSeconds?: number;
    idempotencyKey: string;
  },
  expectedUserId?: string,
): Promise<ApiResponse<QaQuestion>> {
  return callQa(
    `/learning/api/courses/${encodeURIComponent(courseId)}/qa`,
    { method: 'POST', body: JSON.stringify(input) },
    'Không thể gửi câu hỏi. Bản nháp vẫn được giữ.',
    expectedUserId,
  );
}

export async function answerQuestionAction(
  courseId: string,
  questionId: string,
  content: string,
  idempotencyKey: string,
  expectedUserId?: string,
): Promise<ApiResponse<QaAnswer>> {
  return callQa(
    `/learning/api/courses/${encodeURIComponent(courseId)}/qa/${encodeURIComponent(questionId)}/answers`,
    { method: 'POST', body: JSON.stringify({ content, idempotencyKey }) },
    'Không thể gửi phản hồi. Bản nháp vẫn được giữ.',
    expectedUserId,
  );
}

export async function changeQaQuestionStateAction(
  questionId: string,
  state: QaBusinessState,
): Promise<ApiResponse<QaQuestionStateChangeDto>> {
  return callQa(
    `/learning/api/qa/${encodeURIComponent(questionId)}/state`,
    { method: 'PATCH', body: JSON.stringify({ state }) },
    'Không thể cập nhật trạng thái câu hỏi. Vui lòng tải lại hội thoại.',
  );
}

export async function markQaQuestionReadAction(questionId: string, lastActivityAt?: string): Promise<ApiResponse<{ questionId: string; readAt: string }>> {
  return callQa(
    `/learning/api/creator/questions/${encodeURIComponent(questionId)}/read`,
    { method: 'POST', ...(lastActivityAt ? { body: JSON.stringify({ lastActivityAt }) } : {}) },
    'Không thể cập nhật trạng thái đã đọc.',
  );
}

export async function getQaQuestionHistoryAction(questionId: string): Promise<ApiResponse<QaQuestionHistory>> {
  const response = await callQa<{ questionId: string; items: Array<QaHistoryItemDto & { actorName?: string | null }> }>(
    `/learning/api/creator/questions/${encodeURIComponent(questionId)}/history`,
    { method: 'GET' },
    'Không thể tải lịch sử hội thoại. Vui lòng thử lại.',
  );
  if (!response.success || !response.data) return { ...response, data: null };
  return {
    ...response,
    data: {
      questionId: response.data.questionId,
      items: response.data.items.map((item) => ({
        id: item.id,
        action: item.eventType,
        actorId: item.actorId,
        actorName: item.actorName,
        fromState: item.fromState,
        toState: item.toState,
        createdAt: item.createdAt,
      })),
    },
  };
}

export async function getQaQuestionNoteAction(questionId: string): Promise<ApiResponse<QaPrivateNote>> {
  return callQa(
    `/learning/api/creator/questions/${encodeURIComponent(questionId)}/note`,
    { method: 'GET' },
    'Không thể tải ghi chú riêng. Vui lòng thử lại.',
  );
}

export async function saveQaQuestionNoteAction(questionId: string, note: string): Promise<ApiResponse<QaPrivateNote>> {
  return callQa(
    `/learning/api/creator/questions/${encodeURIComponent(questionId)}/note`,
    { method: 'PUT', body: JSON.stringify({ note }) },
    'Không thể lưu ghi chú riêng. Bản nháp vẫn được giữ.',
  );
}

export async function listQaReplyTemplatesAction(): Promise<ApiResponse<{ items: QaReplyTemplate[] }>> {
  return callQa(
    '/learning/api/creator/qa-templates',
    { method: 'GET' },
    'Không thể tải mẫu trả lời. Vui lòng thử lại.',
  );
}

export async function createQaReplyTemplateAction(input: QaReplyTemplateInput): Promise<ApiResponse<QaReplyTemplate>> {
  return callQa(
    '/learning/api/creator/qa-templates',
    { method: 'POST', body: JSON.stringify(input) },
    'Không thể tạo mẫu trả lời. Vui lòng thử lại.',
  );
}

export async function updateQaReplyTemplateAction(templateId: string, input: QaReplyTemplateInput): Promise<ApiResponse<QaReplyTemplate>> {
  return callQa(
    `/learning/api/creator/qa-templates/${encodeURIComponent(templateId)}`,
    { method: 'PUT', body: JSON.stringify(input) },
    'Không thể cập nhật mẫu trả lời. Vui lòng thử lại.',
  );
}

export async function deleteQaReplyTemplateAction(templateId: string): Promise<ApiResponse<{ id: string; deleted: boolean }>> {
  return callQa(
    `/learning/api/creator/qa-templates/${encodeURIComponent(templateId)}`,
    { method: 'DELETE' },
    'Không thể xóa mẫu trả lời. Vui lòng thử lại.',
  );
}
