import { z } from 'zod';

export const notificationAudienceSchema = z.enum(['ALL_USERS', 'LEARNERS', 'CREATORS']);
export type NotificationAudience = z.infer<typeof notificationAudienceSchema>;

export const createNotificationBroadcastSchema = z.object({
  commandId: z.string().uuid(),
  audience: notificationAudienceSchema,
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(5000),
  expectedSnapshotHash: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
}).strict();
export type CreateNotificationBroadcast = z.infer<typeof createNotificationBroadcastSchema>;

export const createDirectAdminNotificationSchema = z.object({
  commandId: z.string().uuid(),
  recipientUserId: z.string().min(1).max(128),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(5000),
  sendEmail: z.boolean().default(false),
  reason: z.string().trim().min(3).max(500).optional(),
}).strict();
export type CreateDirectAdminNotification = z.infer<typeof createDirectAdminNotificationSchema>;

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
