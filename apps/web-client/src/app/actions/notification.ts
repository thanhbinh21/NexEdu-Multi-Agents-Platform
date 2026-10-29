'use server';

import { callApi } from '@/lib/server/api-client';

const NOTIFICATION_PREFIX =
  process.env.NEXT_PUBLIC_NOTIFICATION_PREFIX || '/notification';

// ─── Types ────────────────────────────────────────────────────────────────────

export type NotificationType =
  | 'PAYMENT_SUCCESS'
  | 'ENROLLMENT_CREATED'
  | 'COURSE_COMPLETED'
  | 'CERTIFICATE_ISSUED'
  | 'QA_QUESTION_CREATED'
  | 'QA_ANSWER_CREATED'
  | 'LESSON_COMPLETED'
  | 'CREATOR_PATH_SUBMITTED'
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
  return callApi<NotificationListResult>(path, { method: 'GET' }, true, undefined, expectedUserId);
}

/** Danh dau 1 notification la da doc. */
export async function markNotificationReadAction(id: string, expectedUserId?: string) {
  return callApi<{ updated: number }>(
    `${NOTIFICATION_PREFIX}/api/${encodeURIComponent(id)}/read`,
    { method: 'POST' },
    true,
    undefined,
    expectedUserId,
  );
}

/** Danh dau tat ca notification la da doc. */
export async function markAllNotificationsReadAction(expectedUserId?: string) {
  return callApi<{ updated: number }>(
    `${NOTIFICATION_PREFIX}/api/read-all`,
    { method: 'POST' },
    true,
    undefined,
    expectedUserId,
  );
}
