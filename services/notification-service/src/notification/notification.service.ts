import { Injectable } from '@nestjs/common';
import { canonicalRole } from '@lms/nestjs-common';
import { withRetry } from '@lms/db-prisma';
import { PrismaService } from '../prisma/prisma.service.js';
import { getUserData, getUserStatus } from '../lib/user.js';

const ALLOWED_INTERNAL_TYPES = new Set([
  'PAYMENT_SUCCESS',
  'ENROLLMENT_CREATED',
  'COURSE_COMPLETED',
  'LESSON_COMPLETED',
  'SYSTEM',
  'CREATOR_APPLICATION',
  'CREATOR_CREDENTIAL',
  'CREATOR_PATH_SUBMITTED',
  'EARNING_AVAILABLE',
  'EARNING_HELD',
  'PAYOUT_UPDATED',
  'SUPPORT_CASE_UPDATED',
  'MODERATION_DECISION',
]);

const DURABLE_TYPES = new Set([
  'CREATOR_APPLICATION',
  'CREATOR_CREDENTIAL',
  'CREATOR_PATH_SUBMITTED',
  'EARNING_AVAILABLE',
  'EARNING_HELD',
  'PAYOUT_UPDATED',
  'SUPPORT_CASE_UPDATED',
  'MODERATION_DECISION',
]);
const DURABLE_SOURCE_SERVICES = new Set(['auth-service', 'payment-service', 'course-service', 'learning-service']);
const INTERNAL_NOTIFICATION_TEMPLATES: Record<string, { title: string; body: string }> = {
  CREATOR_PATH_SUBMITTED: {
    title: 'Có lộ trình Creator chờ duyệt',
    body: 'Một lộ trình mới đã được gửi để Admin xem xét.',
  },
};
const AUTH_SECURITY_ALERT_TYPES = [
  'PASSWORD_CHANGED',
  'PASSWORD_SET',
  'PASSWORD_RESET',
  'GOOGLE_LINKED',
  'REFRESH_REUSE',
] as const;
const AUTH_SECURITY_RECEIPT_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

type NotificationAccessFailure = { code: 403 | 503; message: string };
type InternalNotificationInput = {
  userId?: unknown;
  type?: unknown;
  title?: unknown;
  body?: unknown;
  metadata?: unknown;
  eventId?: unknown;
  recipientRole?: unknown;
  sourceService?: unknown;
  sourceResourceType?: unknown;
  sourceResourceId?: unknown;
};
type InternalNotificationResult =
  | { ok: true; notification: unknown }
  | { ok: false; code: 400 | 403; message: string; data?: { reason: string } };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Injectable()
export class NotificationService {
  constructor(private readonly prisma: PrismaService) {}

  async requireActiveOwner(userId: string, traceId: string): Promise<NotificationAccessFailure | null> {
    const owner = await getUserStatus(userId, traceId);
    if (!owner.ok) {
      return {
        code: owner.reason === 'unavailable' ? 503 : 403,
        message: owner.reason === 'not-found'
          ? 'Notification account is unavailable'
          : owner.reason === 'forbidden'
            ? 'Account is not authorized for private notifications'
            : 'Account authorization is unavailable',
      };
    }
    if (owner.status !== 'ACTIVE') {
      return { code: 403, message: 'Account restricted; private notifications are unavailable' };
    }
    return null;
  }

  async requireActiveAdmin(userId: string, claimedRole: string, traceId: string): Promise<NotificationAccessFailure | null> {
    const admin = userId ? await getUserStatus(userId, traceId) : { ok: false as const, reason: 'not-found' as const };
    if (!admin.ok) {
      return {
        code: admin.reason === 'unavailable' ? 503 : 403,
        message: admin.reason === 'not-found'
          ? 'Admin account is unavailable'
          : admin.reason === 'forbidden'
            ? 'Admin account is not authorized'
            : 'Account authorization is unavailable',
      };
    }
    if (admin.status !== 'ACTIVE' || canonicalRole(admin.role) !== 'admin' || canonicalRole(claimedRole) !== 'admin') {
      return { code: 403, message: 'Admin account role or status changed; Notification access is restricted' };
    }
    return null;
  }

  async listMine(userId: string, unreadOnly: boolean, limit: number, cursor?: string) {
    const [notifications, unreadCount] = await withRetry(() =>
      Promise.all([
        this.prisma.notification.findMany({
          where: { userId, ...(unreadOnly ? { readAt: null } : {}) },
          orderBy: { createdAt: 'desc' },
          take: limit + 1,
          ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
        }),
        this.prisma.notification.count({ where: { userId, readAt: null } }),
      ]),
    );
    const hasMore = notifications.length > limit;
    const items = (hasMore ? notifications.slice(0, limit) : notifications).map((notification) => {
      if (
        notification.channel !== 'EMAIL'
        || notification.type !== 'SYSTEM'
        || notification.sourceService !== 'auth-service'
        || !isRecord(notification.metadata)
      ) return notification;
      const metadata = { ...notification.metadata };
      delete metadata.recipientEmailSnapshot;
      return { ...notification, metadata };
    });
    return { items, unreadCount, nextCursor: hasMore ? items[items.length - 1].id : null };
  }

  async markAsRead(id: string, userId: string): Promise<number> {
    const updated = await withRetry(() => this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    }));
    return updated.count;
  }

  async markAllAsRead(userId: string): Promise<number> {
    const updated = await withRetry(() => this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    }));
    return updated.count;
  }

  async listAdmin(page: number, limit: number, filters: { type: string; status: string; channel: string; userId: string }) {
    const where: Record<string, unknown> = filters.type ? { type: filters.type } : { type: { not: 'ADMIN_BROADCAST' } };
    if (filters.status) where.status = filters.status;
    if (filters.channel) where.channel = filters.channel;
    if (filters.userId) where.userId = filters.userId;
    const [items, total] = await withRetry(() => Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.notification.count({ where }),
    ]));
    return { items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async createInternal(input: unknown, internalCaller: string, traceId: string): Promise<InternalNotificationResult> {
    if (!isRecord(input)) return { ok: false, code: 400, message: 'Invalid notification payload' };
    const body = input as InternalNotificationInput;
    const type = (body.type as string | undefined) || 'SYSTEM';
    const template = INTERNAL_NOTIFICATION_TEMPLATES[type];
    const title = template?.title ?? body.title as string | undefined;
    const content = template?.body ?? body.body as string | undefined;
    if (
      typeof body.userId !== 'string'
      || !body.userId
      || !title
      || !content
      || !ALLOWED_INTERNAL_TYPES.has(type)
      || (body.eventId !== undefined && body.eventId !== null && typeof body.eventId !== 'string')
    ) {
      return { ok: false, code: 400, message: 'Invalid notification payload' };
    }

    if (DURABLE_TYPES.has(type)) {
      if (!body.eventId || !body.sourceService || !body.sourceResourceType || !body.sourceResourceId
        || typeof body.sourceService !== 'string' || !DURABLE_SOURCE_SERVICES.has(body.sourceService)) {
        return { ok: false, code: 400, message: 'Durable notification source and event identity are required' };
      }
      if (body.sourceService !== internalCaller) {
        return { ok: false, code: 403, message: 'Notification source service does not match internal caller' };
      }
      const recipient = await getUserData(body.userId);
      if (!recipient) {
        return { ok: false, code: 403, message: 'Notification recipient could not be verified', data: { reason: 'RECIPIENT_UNVERIFIED' } };
      }
      if (body.recipientRole && canonicalRole(recipient.role) !== canonicalRole(body.recipientRole as string)) {
        return { ok: false, code: 403, message: 'Notification recipient role is not allowed', data: { reason: 'RECIPIENT_ROLE_NOT_ALLOWED' } };
      }
    }

    const notification = await withRetry(() => {
      if (typeof body.eventId === 'string' && body.eventId) {
        return this.prisma.notification.upsert({
          where: { eventId: body.eventId },
          create: {
            userId: body.userId as string,
            type: type as never,
            channel: 'IN_APP',
            status: 'SENT',
            title,
            body: content,
            metadata: (body.metadata || {}) as never,
            eventId: body.eventId,
            traceId,
            sourceService: body.sourceService as string | undefined,
            sourceResourceType: body.sourceResourceType as string | undefined,
            sourceResourceId: body.sourceResourceId as string | undefined,
            sentAt: new Date(),
          },
          update: {},
        });
      }
      return this.prisma.notification.create({
        data: {
          userId: body.userId as string,
          type: type as never,
          channel: 'IN_APP',
          status: 'SENT',
          title,
          body: content,
          metadata: (body.metadata || {}) as never,
          traceId,
          sourceService: body.sourceService as string | undefined,
          sourceResourceType: body.sourceResourceType as string | undefined,
          sourceResourceId: body.sourceResourceId as string | undefined,
          sentAt: new Date(),
        },
      });
    });
    return { ok: true, notification };
  }

  async cleanupAuthSecurityNotifications(): Promise<number> {
    const result = await withRetry(() => this.prisma.notification.deleteMany({
      where: {
        type: 'SYSTEM',
        channel: { in: ['IN_APP', 'EMAIL'] },
        sourceService: 'auth-service',
        sourceResourceType: 'USER',
        createdAt: { lt: new Date(Date.now() - AUTH_SECURITY_RECEIPT_RETENTION_MS) },
        OR: AUTH_SECURITY_ALERT_TYPES.map((eventType) => ({
          metadata: { path: ['securityEventType'], equals: eventType },
        })),
      },
    }));
    return result.count;
  }
}
