'use server';

import { callApi, type ApiResponse } from '@/lib/server/api-client';

const NOTIFICATION_PREFIX =
  process.env.NOTIFICATION_PREFIX || process.env.NEXT_PUBLIC_NOTIFICATION_PREFIX || '/notification';

// ─── Types ────────────────────────────────────────────────────────────────────

export type NotificationType =
  | 'PAYMENT_SUCCESS'
  | 'ENROLLMENT_CREATED'
  | 'COURSE_COMPLETED'
  | 'CERTIFICATE_ISSUED'
  | 'QA_QUESTION_CREATED'
  | 'QA_ANSWER_CREATED'
  | 'QA_FOLLOW_UP_CREATED'
  | 'LESSON_COMPLETED'
  | 'CREATOR_PATH_SUBMITTED'
  | 'EARNING_AVAILABLE'
  | 'EARNING_HELD'
  | 'PAYOUT_UPDATED'
  | 'ADMIN_BROADCAST'
  | 'SYSTEM';

export type NotificationChannel = 'IN_APP' | 'EMAIL';
export type DeliveryStatus = 'PENDING' | 'SENT' | 'FAILED' | 'MOCKED';

export interface NotificationDto {
  id: string;
  userId: string;
  type: NotificationType;
  channel: NotificationChannel;
  status: DeliveryStatus;
  title: string;
  body: string;
  metadata: Record<string, unknown>;
  eventId: string | null;
  traceId: string | null;
  readAt: string | null;
  sentAt: string | null;
  createdAt: string;
}

export interface NotificationListResult {
  items: NotificationDto[];
  unreadCount: number;
  nextCursor: string | null;
}

export interface LearningReminderPreferenceDto {
  enabled: boolean;
}

function safeNotificationResponse<T>(response: ApiResponse<T>): ApiResponse<T> {
  if (response.success) return response;
  const message = response.code === 401
    ? 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại rồi thử tiếp.'
    : response.code === 403
      ? 'Bạn không có quyền xem thông báo này.'
      : response.code === 404
        ? 'Không tìm thấy thông báo. Hãy tải lại danh sách.'
        : 'Chưa thể hoàn tất thao tác thông báo. Hãy thử tải lại sau.';
  return { ...response, message, data: null };
}

// ─── Actions ──────────────────────────────────────────────────────────────────

/** Lay danh sach notifications cua user hien tai. */
export async function getMyNotificationsAction(options?: {
  unreadOnly?: boolean;
  limit?: number;
  cursor?: string | null;
}, expectedUserId?: string) {
  const params = new URLSearchParams();
  if (options?.unreadOnly) params.set('unread', '1');
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.cursor) params.set('cursor', options.cursor);
  const qs = params.toString();
  const path = `${NOTIFICATION_PREFIX}/api/my${qs ? `?${qs}` : ''}`;
  return safeNotificationResponse(await callApi<NotificationListResult>(path, { method: 'GET' }, true, undefined, expectedUserId));
}

export async function getMyLearningReminderPreferenceAction(expectedUserId?: string) {
  return safeNotificationResponse(await callApi<LearningReminderPreferenceDto>(
    `${NOTIFICATION_PREFIX}/api/my/learning-reminder-preference`,
    { method: 'GET' },
    true,
    undefined,
    expectedUserId,
  ));
}

export async function updateMyLearningReminderPreferenceAction(enabled: boolean, expectedUserId?: string) {
  return safeNotificationResponse(await callApi<LearningReminderPreferenceDto>(
    `${NOTIFICATION_PREFIX}/api/my/learning-reminder-preference`,
    { method: 'PUT', body: JSON.stringify({ enabled }) },
    true,
    undefined,
    expectedUserId,
  ));
}

/** Danh dau 1 notification la da doc. */
export async function markNotificationReadAction(id: string, expectedUserId?: string) {
  return safeNotificationResponse(await callApi<{ updated: number }>(
    `${NOTIFICATION_PREFIX}/api/${encodeURIComponent(id)}/read`,
    { method: 'POST' },
    true,
    undefined,
    expectedUserId,
  ));
}

/** Danh dau tat ca notification la da doc. */
export async function markAllNotificationsReadAction(expectedUserId?: string) {
  return safeNotificationResponse(await callApi<{ updated: number }>(
    `${NOTIFICATION_PREFIX}/api/read-all`,
    { method: 'POST' },
    true,
    undefined,
    expectedUserId,
  ));
}
