import { z } from 'zod';

export const notificationAudienceSchema = z.enum(['ALL_USERS', 'LEARNERS', 'CREATORS']);
export type NotificationAudience = z.infer<typeof notificationAudienceSchema>;

export const createNotificationBroadcastSchema = z.object({
  commandId: z.string().uuid(),
  audience: notificationAudienceSchema,
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(5000),
}).strict();
export type CreateNotificationBroadcast = z.infer<typeof createNotificationBroadcastSchema>;

export type NotificationBroadcastStatus = 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'PARTIAL_FAILURE';

export interface NotificationBroadcastDto {
  id: string;
  audience: NotificationAudience;
  title: string;
  body: string;
  status: NotificationBroadcastStatus;
  recipientCount: number;
  deliveredCount: number;
  pendingCount: number;
  processingCount: number;
  failedCount: number;
  createdBy: string;
  createdByName?: string | null;
  traceId: string | null;
  createdAt: string;
  completedAt: string | null;
}

