import { Injectable } from '@nestjs/common';
import { withRetry } from '@lms/db-prisma';
import { logger } from '@lms/logger';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  getAuthSecurityAlertTemplate,
  type AuthEmailFailureReason,
  type AuthSecurityAlertEventType,
} from './smtp.adapter.js';
import { EmailDeliveryService } from './email-delivery.service.js';

const AUTH_SECURITY_ALERT_TYPES = new Set<AuthSecurityAlertEventType>([
  'PASSWORD_CHANGED',
  'PASSWORD_SET',
  'PASSWORD_RESET',
  'GOOGLE_LINKED',
  'REFRESH_REUSE',
]);
const MAX_AUTH_SECURITY_EMAIL_ATTEMPTS = 3;
const AUTH_SECURITY_EVENT_CONFLICT = 'AUTH_SECURITY_NOTIFICATION_EVENT_CONFLICT';
const AUTH_SECURITY_RECEIPT_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const AUTH_SECURITY_FUTURE_SKEW_MS = 5 * 60 * 1000;

const AUTH_SECURITY_NOTIFICATION_COPY: Record<AuthSecurityAlertEventType, { title: string; body: string }> = {
  PASSWORD_CHANGED: {
    title: 'Mật khẩu đã được thay đổi',
    body: 'Mật khẩu NexEdu của bạn vừa được thay đổi. Nếu không phải bạn, hãy đặt lại mật khẩu.',
  },
  PASSWORD_SET: {
    title: 'Mật khẩu đã được thiết lập',
    body: 'Mật khẩu cho tài khoản NexEdu của bạn vừa được thiết lập. Nếu không phải bạn, hãy bảo vệ tài khoản.',
  },
  PASSWORD_RESET: {
    title: 'Mật khẩu đã được đặt lại',
    body: 'Mật khẩu NexEdu của bạn vừa được đặt lại. Nếu không phải bạn, hãy đặt lại mật khẩu lần nữa.',
  },
  GOOGLE_LINKED: {
    title: 'Đã liên kết tài khoản Google',
    body: 'Một tài khoản Google vừa được liên kết với tài khoản NexEdu của bạn. Nếu không phải bạn, hãy bảo vệ tài khoản.',
  },
  REFRESH_REUSE: {
    title: 'Cảnh báo bảo mật phiên',
    body: 'NexEdu phát hiện mã phiên đăng nhập được sử dụng lại và đã thu hồi phiên liên quan. Nếu không phải bạn, hãy bảo vệ tài khoản.',
  },
};

type AuthSecurityEmailDelivery = 'SENT' | 'SIMULATED' | 'UNKNOWN' | 'FAILED' | 'RETRY';
export type AuthSecurityNotificationResult =
  | { kind: 'forbidden' }
  | { kind: 'invalid'; message: 'Invalid security notification payload' | 'Invalid security notification source time' }
  | { kind: 'expired' }
  | { kind: 'conflict' }
  | { kind: 'retry' }
  | { kind: 'unavailable' }
  | { kind: 'created'; notificationId: string; emailDelivery: Exclude<AuthSecurityEmailDelivery, 'RETRY'> };

type AuthSecurityNotificationInput = {
  userId: string;
  eventType: AuthSecurityAlertEventType;
  email: string;
  occurredAt: Date;
  eventId: string;
  traceId: string;
  title: string;
  body: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(body: Record<string, unknown>, allowed: string[]): boolean {
  return Object.keys(body).every((key) => allowed.includes(key));
}

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 320 && !/[\r\n\0]/.test(email) && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)
    ? email
    : null;
}

function parseOccurredAt(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const occurredAt = new Date(value);
  return Number.isFinite(occurredAt.getTime()) && occurredAt.toISOString() === value ? occurredAt : null;
}

function matchesReceipt(
  receipt: unknown,
  binding: { userId: string; eventType: AuthSecurityAlertEventType; channel: 'IN_APP' | 'EMAIL'; email?: string },
): boolean {
  if (!isRecord(receipt) || !isRecord(receipt.metadata)) return false;
  return receipt.userId === binding.userId
    && receipt.type === 'SYSTEM'
    && receipt.channel === binding.channel
    && receipt.sourceService === 'auth-service'
    && receipt.sourceResourceType === 'USER'
    && receipt.sourceResourceId === binding.userId
    && receipt.metadata.securityEventType === binding.eventType
    && (binding.channel !== 'EMAIL' || receipt.metadata.recipientEmailSnapshot === binding.email);
}

function authEmailFailureReason(error: unknown): AuthEmailFailureReason {
  if (!(error instanceof Error)) return 'AUTH_EMAIL_DELIVERY_UNCERTAIN';
  if (error.message === 'AUTH_EMAIL_REJECTED') return 'AUTH_EMAIL_REJECTED';
  if (error.message === 'AUTH_EMAIL_DELIVERY_UNCERTAIN') return 'AUTH_EMAIL_DELIVERY_UNCERTAIN';
  if (
    error.message === 'AUTH_EMAIL_UNAVAILABLE'
    || error.message === 'AUTH_EMAIL_SMTP_CONFIG_INVALID'
    || error.message === 'AUTH_EMAIL_MODE_INVALID'
    || error.message === 'AUTH_EMAIL_MOCK_FORBIDDEN'
  ) return 'AUTH_EMAIL_UNAVAILABLE';
  return 'AUTH_EMAIL_DELIVERY_UNCERTAIN';
}

@Injectable()
export class AuthSecurityEmailService {
  constructor(private readonly prisma: PrismaService, private readonly emailDelivery: EmailDeliveryService) {}

  async createNotification(body: unknown, internalCaller: string, traceId: string): Promise<AuthSecurityNotificationResult> {
    if (internalCaller !== 'auth-service') return { kind: 'forbidden' };
    if (!isRecord(body)) return { kind: 'invalid', message: 'Invalid security notification payload' };

    const eventType = body.securityEventType;
    const userId = body.userId;
    const email = normalizeEmail(body.recipientEmailSnapshot);
    const occurredAt = parseOccurredAt(body.occurredAt);
    const metadata = body.metadata;
    const eventId = body.eventId;
    if (
      !hasOnlyKeys(body, [
        'userId', 'type', 'metadata', 'eventId', 'sourceService', 'sourceResourceType', 'sourceResourceId',
        'securityEventType', 'recipientEmailSnapshot', 'occurredAt',
      ])
      || typeof userId !== 'string'
      || !userId
      || body.type !== 'SYSTEM'
      || typeof eventType !== 'string'
      || !AUTH_SECURITY_ALERT_TYPES.has(eventType as AuthSecurityAlertEventType)
      || !isRecord(metadata)
      || !hasOnlyKeys(metadata, ['securityEventType'])
      || metadata.securityEventType !== eventType
      || typeof eventId !== 'string'
      || !/^[A-Za-z0-9._:/-]{1,250}$/.test(eventId)
      || !email
      || !occurredAt
      || body.sourceService !== 'auth-service'
      || body.sourceResourceType !== 'USER'
      || body.sourceResourceId !== userId
    ) return { kind: 'invalid', message: 'Invalid security notification payload' };

    const sourceTime = occurredAt.getTime();
    const now = Date.now();
    if (sourceTime > now + AUTH_SECURITY_FUTURE_SKEW_MS) {
      return { kind: 'invalid', message: 'Invalid security notification source time' };
    }
    if (sourceTime < now - AUTH_SECURITY_RECEIPT_RETENTION_MS) return { kind: 'expired' };

    const typedEvent = eventType as AuthSecurityAlertEventType;
    const copy = AUTH_SECURITY_NOTIFICATION_COPY[typedEvent];
    try {
      const emailEventId = `${eventId}:email`;
      const [existingInApp, existingEmail] = await withRetry(() => Promise.all([
        this.prisma.notification.findUnique({ where: { eventId } }),
        this.prisma.notification.findUnique({ where: { eventId: emailEventId } }),
      ]));
      if (existingInApp && !matchesReceipt(existingInApp, { userId, eventType: typedEvent, channel: 'IN_APP' })) return { kind: 'conflict' };
      if (existingEmail && !matchesReceipt(existingEmail, { userId, eventType: typedEvent, channel: 'EMAIL', email })) return { kind: 'conflict' };

      const notification = await withRetry(() => this.prisma.notification.upsert({
        where: { eventId },
        create: {
          userId,
          type: 'SYSTEM',
          channel: 'IN_APP',
          status: 'SENT',
          title: copy.title,
          body: copy.body,
          metadata: { securityEventType: typedEvent },
          eventId,
          traceId,
          sourceService: 'auth-service',
          sourceResourceType: 'USER',
          sourceResourceId: userId,
          createdAt: occurredAt,
          sentAt: new Date(),
        },
        update: {},
      }));
      if (!matchesReceipt(notification, { userId, eventType: typedEvent, channel: 'IN_APP' })) return { kind: 'conflict' };
      const inAppMetadata = isRecord(notification.metadata) ? notification.metadata : {};
      if (notification.title !== copy.title || notification.body !== copy.body || Object.keys(inAppMetadata).length !== 1) {
        await withRetry(() => this.prisma.notification.update({
          where: { id: notification.id },
          data: { title: copy.title, body: copy.body, metadata: { securityEventType: typedEvent } },
        }));
      }

      const emailDelivery = await this.deliverEmail({ eventId, eventType: typedEvent, userId, email, occurredAt, ...copy, traceId });
      if (emailDelivery === 'RETRY') return { kind: 'retry' };
      return { kind: 'created', notificationId: notification.id, emailDelivery };
    } catch (error) {
      if (error instanceof Error && error.message === AUTH_SECURITY_EVENT_CONFLICT) return { kind: 'conflict' };
      logger.error({ traceId }, 'Auth security notification persistence failed');
      return { kind: 'unavailable' };
    }
  }

  private async deliverEmail(params: AuthSecurityNotificationInput): Promise<AuthSecurityEmailDelivery> {
    const emailEventId = `${params.eventId}:email`;
    const receipt = await withRetry(() => this.prisma.notification.upsert({
      where: { eventId: emailEventId },
      create: {
        userId: params.userId,
        type: 'SYSTEM',
        channel: 'EMAIL',
        status: 'PENDING',
        title: params.title,
        body: params.body,
        metadata: { securityEventType: params.eventType, recipientEmailSnapshot: params.email },
        eventId: emailEventId,
        createdAt: params.occurredAt,
        traceId: params.traceId,
        sourceService: 'auth-service',
        sourceResourceType: 'USER',
        sourceResourceId: params.userId,
      },
      update: {},
    }));

    if (!matchesReceipt(receipt, { userId: params.userId, eventType: params.eventType, channel: 'EMAIL', email: params.email })) {
      throw new Error(AUTH_SECURITY_EVENT_CONFLICT);
    }
    if (receipt.status === 'SENT') return 'SENT';
    if (receipt.status === 'MOCKED') return 'SIMULATED';
    if (receipt.status === 'FAILED' && receipt.lastError !== 'AUTH_EMAIL_UNAVAILABLE') {
      return receipt.lastError === 'AUTH_EMAIL_DELIVERY_UNCERTAIN' ? 'UNKNOWN' : 'FAILED';
    }
    if (receipt.attemptCount >= MAX_AUTH_SECURITY_EMAIL_ATTEMPTS) return 'FAILED';

    const claimed = await withRetry(() => this.prisma.notification.updateMany({
      where: { id: receipt.id, status: receipt.status, attemptCount: receipt.attemptCount, updatedAt: receipt.updatedAt },
      data: { status: 'FAILED', attemptCount: { increment: 1 }, lastError: 'AUTH_EMAIL_DELIVERY_UNCERTAIN' },
    }));
    if (claimed.count !== 1) return 'UNKNOWN';

    const attemptCount = receipt.attemptCount + 1;
    try {
      const template = getAuthSecurityAlertTemplate(params.eventType);
      const delivery = await this.emailDelivery.sendAuthEmail({ to: params.email, ...template, idempotencyKey: emailEventId });
      await withRetry(() => this.prisma.notification.update({
        where: { id: receipt.id },
        data: delivery.simulated
          ? { status: 'MOCKED', lastError: null }
          : { status: 'SENT', sentAt: new Date(), lastError: null },
      }));
      return delivery.simulated ? 'SIMULATED' : 'SENT';
    } catch (error) {
      const reason = authEmailFailureReason(error);
      await withRetry(() => this.prisma.notification.update({
        where: { id: receipt.id },
        data: { status: 'FAILED', lastError: reason },
      }));
      if (reason === 'AUTH_EMAIL_UNAVAILABLE' && attemptCount < MAX_AUTH_SECURITY_EMAIL_ATTEMPTS) return 'RETRY';
      return reason === 'AUTH_EMAIL_DELIVERY_UNCERTAIN' ? 'UNKNOWN' : 'FAILED';
    }
  }
}
