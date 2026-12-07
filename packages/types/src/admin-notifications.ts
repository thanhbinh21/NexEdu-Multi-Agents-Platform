import { z } from 'zod';

export const notificationAudienceSchema = z.enum(['ALL_USERS', 'LEARNERS', 'CREATORS']);
export type NotificationAudience = z.infer<typeof notificationAudienceSchema>;

export const notificationBroadcastChannelSchema = z.enum(['IN_APP', 'EMAIL', 'BOTH']);
export type NotificationBroadcastChannel = z.infer<typeof notificationBroadcastChannelSchema>;

export const createNotificationBroadcastSchema = z.object({
  commandId: z.string().uuid(),
  audience: notificationAudienceSchema,
  channel: notificationBroadcastChannelSchema.default('IN_APP'),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(5000),
  expectedSnapshotHash: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
}).strict();
export type CreateNotificationBroadcast = z.input<typeof createNotificationBroadcastSchema>;

export const createDirectAdminNotificationSchema = z.object({
  commandId: z.string().uuid(),
  recipientUserId: z.string().min(1).max(128),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(5000),
  channel: notificationBroadcastChannelSchema.optional(),
  sendEmail: z.boolean().default(false),
  reason: z.string().trim().min(3).max(500).optional(),
}).strict();
export type CreateDirectAdminNotification = z.input<typeof createDirectAdminNotificationSchema>;

export type NotificationBroadcastStatus = 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'PARTIAL_FAILURE';

export interface NotificationBroadcastDto {
  id: string;
  audience: NotificationAudience;
  channel: NotificationBroadcastChannel;
  title: string;
  body: string;
  status: NotificationBroadcastStatus;
  recipientCount: number;
  persistedCount: number;
  deliveredCount: number;
  emailSinkCount: number;
  emailSentCount: number;
  readCount: number;
  pendingCount: number;
  processingCount: number;
  failedCount: number;
  createdBy: string;
  createdByName?: string | null;
  traceId: string | null;
  createdAt: string;
  completedAt: string | null;
}
