import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { CreateDirectAdminNotification } from '@lms/types';
import { canonicalRole, readRuntimeSystemConfig } from '@lms/nestjs-common';
import { withRetry } from '@lms/db-prisma';
import { PrismaService } from '../prisma/prisma.service.js';
import { getUserData, getUserStatus } from '../lib/user.js';
import { EmailDeliveryError, isAdminEmailDeliveryReceipt, isResendMessageId, type AdminEmailDeliveryReceipt } from './resend.adapter.js';

type DirectOutcome = 'NOT_REQUESTED' | 'DISABLED_BY_CONFIG' | 'DEV_SINK' | 'SENT' | 'DELIVERY_FAILED' | 'PENDING' | 'UNCERTAIN';

export const PAID_PAYOUT_COPY = {
  title: 'Yêu cầu rút tiền đã hoàn tất',
  body: 'Quản trị viên đã xác nhận chi trả cho yêu cầu rút tiền của bạn.',
};

function displayNotification<T extends { type: string; metadata: unknown }>(row: T) {
  return row.type === 'PAYOUT_UPDATED' && isRecord(row.metadata) && row.metadata.status === 'PAID'
    ? { ...row, ...PAID_PAYOUT_COPY }
    : row;
}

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
  'PAYOUT_UPDATED',
  'SUPPORT_CASE_UPDATED',
  'MODERATION_DECISION',
]);

const DURABLE_TYPES = new Set([
  'CREATOR_APPLICATION',
  'CREATOR_CREDENTIAL',
  'CREATOR_PATH_SUBMITTED',
  'EARNING_AVAILABLE',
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
const CREATOR_LEARNING_REMINDER_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
const CREATOR_LEARNING_REMINDER_EVENT_PREFIX = 'creator-learning-reminder:';

type CreatorLearningReminderOutcome = 'SENT' | 'OPTED_OUT' | 'COOLDOWN';
type CreatorLearningReminderInput = {
  commandId: string;
  creatorId: string;
  learnerId: string;
  courseId: string;
  title: string;
  body: string;
};
type CreatorLearningReminderResult = {
  outcome: CreatorLearningReminderOutcome;
  notificationId?: string;
};

export class CreatorLearningReminderError extends Error {
  constructor(readonly statusCode: 400 | 403 | 409 | 503, readonly code: string, message: string) {
    super(message);
    this.name = 'CreatorLearningReminderError';
  }
}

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

function hasExactKeys(value: Record<string, unknown>, expected: string[]): boolean {
  const keys = Object.keys(value);
  return keys.length === expected.length && keys.every((key) => expected.includes(key));
}

function normalizeReminderText(value: unknown, maximumLength: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
  return text.length > 0 && text.length <= maximumLength ? text : null;
}

function normalizeCreatorLearningReminderInput(value: unknown): CreatorLearningReminderInput | null {
  if (!isRecord(value) || !hasExactKeys(value, ['commandId', 'creatorId', 'learnerId', 'courseId', 'title', 'body'])) return null;
  const { commandId, creatorId, learnerId, courseId } = value;
  if (typeof commandId !== 'string' || !/^[A-Za-z0-9._:/-]{1,256}$/.test(commandId)) return null;
  if (typeof creatorId !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(creatorId)) return null;
  if (typeof learnerId !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(learnerId)) return null;
  if (typeof courseId !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(courseId)) return null;
  const title = normalizeReminderText(value.title, 120);
  const body = normalizeReminderText(value.body, 1000);
  if (!title || !body) return null;
  return { commandId, creatorId, learnerId, courseId, title, body };
}

function reminderPayloadHash(input: CreatorLearningReminderInput): string {
  return createHash('sha256')
    .update(JSON.stringify([input.creatorId, input.learnerId, input.courseId, input.title, input.body]))
    .digest('hex');
}

function isUniqueConstraintViolation(error: unknown): boolean {
  return isRecord(error) && error.code === 'P2002';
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

  async requireActiveLearner(userId: string, traceId: string): Promise<NotificationAccessFailure | null> {
    const learner = await getUserStatus(userId, traceId);
    if (!learner.ok) {
      return {
        code: learner.reason === 'unavailable' ? 503 : 403,
        message: learner.reason === 'not-found'
          ? 'Tài khoản không khả dụng. Vui lòng đăng nhập lại.'
          : learner.reason === 'forbidden'
            ? 'Bạn chưa thể sử dụng tùy chọn nhắc học. Vui lòng liên hệ hỗ trợ nếu cần.'
            : 'Chưa xác minh được tài khoản. Vui lòng thử lại sau.',
      };
    }
    if (learner.status !== 'ACTIVE' || canonicalRole(learner.role) !== 'learner') {
      return { code: 403, message: 'Tùy chọn nhắc học chỉ dành cho học viên đang hoạt động.' };
    }
    return null;
  }

  async getCreatorLearningReminderPreference(learnerId: string): Promise<{ enabled: boolean }> {
    const preference = await withRetry(() => this.prisma.creatorLearningReminderPreference.findUnique({
      where: { learnerId },
      select: { enabled: true },
    }));
    return { enabled: preference?.enabled ?? true };
  }

  async setCreatorLearningReminderPreference(learnerId: string, enabled: boolean): Promise<{ enabled: boolean }> {
    const preference = await withRetry(() => this.prisma.creatorLearningReminderPreference.upsert({
      where: { learnerId },
      create: { learnerId, enabled },
      update: { enabled },
      select: { enabled: true },
    }));
    return { enabled: preference.enabled };
  }

  async createCreatorLearningReminder(
    value: unknown,
    internalCaller: string,
    traceId: string,
  ): Promise<CreatorLearningReminderResult> {
    if (internalCaller !== 'learning-service') {
      throw new CreatorLearningReminderError(403, 'REMINDER_CALLER_FORBIDDEN', 'Yêu cầu chưa được chấp nhận.');
    }
    const input = normalizeCreatorLearningReminderInput(value);
    if (!input) {
      throw new CreatorLearningReminderError(400, 'REMINDER_COMMAND_INVALID', 'Thông tin lời nhắc chưa hợp lệ.');
    }
    const payloadHash = reminderPayloadHash(input);
    const existing = await withRetry(() => this.prisma.creatorLearningReminderCommand.findUnique({
      where: { commandId: input.commandId },
      select: { payloadHash: true, outcome: true, notificationId: true },
    }));
    if (existing) return this.replayCreatorLearningReminder(existing, payloadHash);

    await this.requireActiveReminderParticipants(input, traceId);

    try {
      return await withRetry(() => this.prisma.$transaction(async (tx) => {
        const command = await tx.creatorLearningReminderCommand.findUnique({
          where: { commandId: input.commandId },
          select: { payloadHash: true, outcome: true, notificationId: true },
        });
        if (command) return this.replayCreatorLearningReminder(command, payloadHash);

        await tx.creatorLearningReminderPreference.createMany({
          data: [{ learnerId: input.learnerId, enabled: true }],
          skipDuplicates: true,
        });
        const [preference] = await tx.$queryRaw<Array<{ enabled: boolean }>>`
          SELECT "enabled"
          FROM "creator_learning_reminder_preferences"
          WHERE "learner_id" = ${input.learnerId}
          FOR UPDATE
        `;
        if (preference?.enabled === false) {
          await tx.creatorLearningReminderCommand.create({
            data: { commandId: input.commandId, payloadHash, outcome: 'OPTED_OUT' },
          });
          return { outcome: 'OPTED_OUT' };
        }

        await tx.creatorLearningReminderCooldown.createMany({
          data: [{ creatorId: input.creatorId, learnerId: input.learnerId }],
          skipDuplicates: true,
        });
        const sentAt = new Date();
        const cooldownCutoff = new Date(sentAt.getTime() - CREATOR_LEARNING_REMINDER_COOLDOWN_MS);
        const claim = await tx.creatorLearningReminderCooldown.updateMany({
          where: {
            creatorId: input.creatorId,
            learnerId: input.learnerId,
            OR: [{ lastSentAt: null }, { lastSentAt: { lte: cooldownCutoff } }],
          },
          data: { lastSentAt: sentAt },
        });
        if (claim.count === 0) {
          await tx.creatorLearningReminderCommand.create({
            data: { commandId: input.commandId, payloadHash, outcome: 'COOLDOWN' },
          });
          return { outcome: 'COOLDOWN' };
        }

        const notification = await tx.notification.create({
          data: {
            userId: input.learnerId,
            type: 'CREATOR_LEARNING_REMINDER',
            channel: 'IN_APP',
            status: 'SENT',
            title: input.title,
            body: input.body,
            metadata: {
              courseId: input.courseId,
              route: `/learn/${encodeURIComponent(input.courseId)}`,
            } as never,
            eventId: `${CREATOR_LEARNING_REMINDER_EVENT_PREFIX}${input.commandId}`,
            traceId,
            sourceService: 'learning-service',
            sourceResourceType: 'COURSE',
            sourceResourceId: input.courseId,
            sentAt,
          },
        });
        await tx.creatorLearningReminderCommand.create({
          data: {
            commandId: input.commandId,
            payloadHash,
            outcome: 'SENT',
            notificationId: notification.id,
          },
        });
        return { outcome: 'SENT', notificationId: notification.id };
      }));
    } catch (error) {
      if (isUniqueConstraintViolation(error)) {
        const persistedCommand = await withRetry(() => this.prisma.creatorLearningReminderCommand.findUnique({
          where: { commandId: input.commandId },
          select: { payloadHash: true, outcome: true, notificationId: true },
        }));
        if (persistedCommand) return this.replayCreatorLearningReminder(persistedCommand, payloadHash);
      }
      throw error;
    }
  }

  private replayCreatorLearningReminder(
    command: { payloadHash: string; outcome: string; notificationId: string | null },
    expectedPayloadHash: string,
  ): CreatorLearningReminderResult {
    if (command.payloadHash !== expectedPayloadHash) {
      throw new CreatorLearningReminderError(409, 'IDEMPOTENCY_CONFLICT', 'Yêu cầu này đã được dùng cho một nội dung nhắc học khác.');
    }
    if (command.outcome !== 'SENT' && command.outcome !== 'OPTED_OUT' && command.outcome !== 'COOLDOWN') {
      throw new CreatorLearningReminderError(503, 'REMINDER_RESULT_UNAVAILABLE', 'Chưa xác định được kết quả lời nhắc. Vui lòng thử lại sau.');
    }
    return {
      outcome: command.outcome,
      ...(command.notificationId ? { notificationId: command.notificationId } : {}),
    };
  }

  private async requireActiveReminderParticipants(input: CreatorLearningReminderInput, traceId: string): Promise<void> {
    const [creator, learner] = await Promise.all([
      getUserStatus(input.creatorId, traceId),
      getUserStatus(input.learnerId, traceId),
    ]);
    if (!creator.ok || !learner.ok) {
      const unavailable = (!creator.ok && creator.reason === 'unavailable')
        || (!learner.ok && learner.reason === 'unavailable');
      throw new CreatorLearningReminderError(
        unavailable ? 503 : 403,
        unavailable ? 'REMINDER_PARTICIPANT_CHECK_UNAVAILABLE' : 'REMINDER_PARTICIPANT_UNAVAILABLE',
        unavailable ? 'Chưa xác minh được người gửi và người nhận. Vui lòng thử lại sau.' : 'Người gửi hoặc người nhận không khả dụng.',
      );
    }
    if (creator.status !== 'ACTIVE' || canonicalRole(creator.role) !== 'creator'
      || learner.status !== 'ACTIVE' || canonicalRole(learner.role) !== 'learner') {
      throw new CreatorLearningReminderError(403, 'REMINDER_PARTICIPANT_FORBIDDEN', 'Người gửi hoặc người nhận chưa đủ điều kiện nhận lời nhắc.');
    }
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
    // Keep legacy email-only notices visible while excluding delivery receipts paired with an in-app row.
    const feed = { userId, OR: [{ sourceResourceType: null }, { sourceResourceType: { not: 'DUAL_NOTIFICATION' } }] };
    const [notifications, unreadCount] = await withRetry(() =>
      Promise.all([
        this.prisma.notification.findMany({
          where: { ...feed, ...(unreadOnly ? { readAt: null } : {}) },
          orderBy: { createdAt: 'desc' },
          take: limit + 1,
          ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
        }),
        this.prisma.notification.count({ where: { ...feed, readAt: null } }),
      ]),
    );
    const hasMore = notifications.length > limit;
    const items = (hasMore ? notifications.slice(0, limit) : notifications).map((notification) => {
      if (
        notification.channel !== 'EMAIL'
        || notification.type !== 'SYSTEM'
        || notification.sourceService !== 'auth-service'
        || !isRecord(notification.metadata)
      ) return displayNotification(notification);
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

  async listAdmin(
    page: number,
    limit: number,
    filters: { type?: string; status?: string; channel?: string; userId?: string; search?: string; includeBroadcasts?: boolean },
  ) {
    const where: Record<string, unknown> = filters.type
      ? { type: filters.type }
      : filters.includeBroadcasts
        ? {}
        : { type: { not: 'ADMIN_BROADCAST' } };
    if (filters.status) where.status = filters.status;
    if (filters.channel) where.channel = filters.channel;
    if (filters.userId) where.userId = filters.userId;
    if (filters.search) {
      where.OR = [
        { userId: { contains: filters.search, mode: 'insensitive' } },
        { title: { contains: filters.search, mode: 'insensitive' } },
        { id: { contains: filters.search, mode: 'insensitive' } },
      ];
    }
    const [rawItems, total] = await withRetry(() => Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.notification.count({ where }),
    ]));
    const items = rawItems.map((notification) => {
      if (!isRecord(notification.metadata) || !Object.hasOwn(notification.metadata, 'recipientEmailSnapshot')) {
        return displayNotification(notification);
      }
      const metadata = { ...notification.metadata };
      delete metadata.recipientEmailSnapshot;
      return displayNotification({ ...notification, metadata });
    });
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

  async sendDirectAdminNotification(
    input: CreateDirectAdminNotification,
    adminId: string,
    traceId: string,
    sendMailFn: (to: string, subject: string, html: string, idempotencyKey?: string) => Promise<AdminEmailDeliveryReceipt | void>,
  ): Promise<
    | { ok: true; notification: unknown; emailOutcome: DirectOutcome }
    | { ok: false; code: 404 | 409 | 503; message: string }
  > {
    const recipient = await getUserData(input.recipientUserId, traceId);
    if (!recipient) {
      return { ok: false, code: 404, message: 'Không tìm thấy tài khoản người nhận.' };
    }

    const effectiveChannel = input.channel ?? (input.sendEmail ? 'BOTH' : 'IN_APP');
    const wantsInApp = effectiveChannel === 'IN_APP' || effectiveChannel === 'BOTH';
    const wantsEmail = effectiveChannel === 'EMAIL' || effectiveChannel === 'BOTH';

    const inAppEventId = `admin-direct:${input.commandId}`;
    const emailEventId = `admin-direct:${input.commandId}:email`;
    const baseMetadata = { adminId, reason: input.reason ?? null, directMessage: true };
    const intent = await withRetry(() => this.prisma.$transaction(async (tx) => {
      // EMAIL-only and IN_APP-only have disjoint unique keys for the same command.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${inAppEventId}, 0))`;
      const inApp = await tx.notification.findUnique({ where: { eventId: inAppEventId } });
      const email = await tx.notification.findUnique({ where: { eventId: emailEventId } });
      if (inApp || email) return { inApp, email, created: false };

      const data = {
        userId: input.recipientUserId, type: 'SYSTEM' as const,
        title: input.title, body: input.body, metadata: baseMetadata, traceId,
        sourceService: 'notification-service', sourceResourceType: 'ADMIN_DIRECT',
        sourceResourceId: input.recipientUserId,
      };
      return {
        inApp: wantsInApp ? await tx.notification.create({
          data: { ...data, eventId: inAppEventId, channel: 'IN_APP', status: 'SENT', sentAt: new Date() },
        }) : null,
        email: wantsEmail ? await tx.notification.create({
          data: { ...data, eventId: emailEventId, channel: 'EMAIL', status: 'PENDING' },
        }) : null,
        created: true,
      };
    }));

    const { inApp, email: emailRow } = intent;
    if (!intent.created) {
      const matches = (row: typeof inApp, channel: string) => !row || (
        row.channel === channel && row.sourceResourceType === 'ADMIN_DIRECT'
        && row.userId === input.recipientUserId && row.title === input.title && row.body === input.body
        && isRecord(row.metadata) && row.metadata.adminId === adminId && row.metadata.reason === baseMetadata.reason
      );
      if (!matches(inApp, 'IN_APP') || !matches(emailRow, 'EMAIL')
        || Boolean(inApp) !== wantsInApp || Boolean(emailRow) !== wantsEmail) {
        return { ok: false, code: 409, message: 'Mã lệnh đã được dùng cho thông báo khác.' };
      }
      let emailOutcome: DirectOutcome = 'NOT_REQUESTED';
      if (emailRow) {
        if (emailRow.status === 'MOCKED') emailOutcome = 'DEV_SINK';
        else if (emailRow.status === 'SENT') {
          const proof = emailRow.metadata;
          emailOutcome = isRecord(proof) && proof.deliveryMode === 'RESEND'
            && isResendMessageId(proof.messageId) ? 'SENT' : 'UNCERTAIN';
        } else if (emailRow.lastError === 'EMAIL_DELIVERY_UNCERTAIN') emailOutcome = 'UNCERTAIN';
        else if (emailRow.status === 'PENDING') emailOutcome = 'PENDING';
        else if (emailRow.lastError === 'EMAIL_DISABLED_BY_CONFIG') emailOutcome = 'DISABLED_BY_CONFIG';
        else emailOutcome = 'DELIVERY_FAILED';
      }
      return { ok: true, notification: inApp ?? emailRow, emailOutcome };
    }

    let emailNotification: unknown = null;
    let emailOutcome: DirectOutcome = 'NOT_REQUESTED';
    if (emailRow) {
      const emailFlag = await readRuntimeSystemConfig({
        caller: 'platform-notification',
        key: 'email_notifications_enabled',
        fallback: true,
        validate: (v): v is boolean => typeof v === 'boolean',
        traceId,
      });

      if (!emailFlag.value) {
        emailOutcome = 'DISABLED_BY_CONFIG';
        emailNotification = await withRetry(() =>
          this.prisma.notification.update({
            where: { id: emailRow.id, status: 'PENDING' },
            data: {
              status: 'FAILED',
              lastError: 'EMAIL_DISABLED_BY_CONFIG',
              metadata: { ...baseMetadata, deliveryMode: 'DISABLED_BY_CONFIG' },
            },
          }),
        );
      } else if (!recipient.email) {
        emailOutcome = 'DELIVERY_FAILED';
        emailNotification = await withRetry(() =>
          this.prisma.notification.update({
            where: { id: emailRow.id, status: 'PENDING' },
            data: {
              status: 'FAILED',
              lastError: 'EMAIL_RECIPIENT_MISSING',
            },
          }),
        );
      } else {
        const safeTitle = input.title.replace(/[<>&"]/g, '');
        const safeBody = input.body.replace(/[<>&"]/g, '').replace(/\n/g, '<br/>');
        let receipt: AdminEmailDeliveryReceipt | void;
        try {
          receipt = await sendMailFn(recipient.email, `[NexEdu] ${safeTitle}`, `<p>${safeBody}</p>`, emailEventId);
        } catch (error) {
          const lastError = error instanceof EmailDeliveryError ? error.code : 'EMAIL_DELIVERY_UNCERTAIN';
          const failed = await withRetry(() => this.prisma.notification.update({
            where: { id: emailRow.id, status: 'PENDING' }, data: { status: 'FAILED', lastError, attemptCount: 1 },
          }));
          return { ok: true, notification: inApp ?? failed,
            emailOutcome: lastError === 'EMAIL_DELIVERY_UNCERTAIN' ? 'UNCERTAIN' : 'DELIVERY_FAILED' };
        }

        try {
          if (!isAdminEmailDeliveryReceipt(receipt)) throw new EmailDeliveryError();
          const sink = receipt.deliveryMode === 'DEV_SINK';
          emailOutcome = sink ? 'DEV_SINK' : 'SENT';
          emailNotification = await withRetry(() => this.prisma.notification.update({
            where: { id: emailRow.id, status: 'PENDING' },
            data: {
              status: sink ? 'MOCKED' : 'SENT', sentAt: sink ? null : new Date(), attemptCount: 1,
              metadata: {
                ...baseMetadata, deliveryMode: receipt.deliveryMode,
                ...(receipt.deliveryMode === 'DEV_SINK' ? { sinkRecordedAt: receipt.sinkRecordedAt } : { messageId: receipt.messageId }),
              },
            },
          }));
        } catch {
          // A lost database ACK may already have committed the receipt.
          emailOutcome = 'UNCERTAIN';
          emailNotification = await this.prisma.notification.update({
            where: { id: emailRow.id, status: 'PENDING' },
            data: { status: 'FAILED', lastError: 'EMAIL_DELIVERY_UNCERTAIN', attemptCount: 1 },
          });
        }
      }
    }
    return { ok: true, notification: inApp ?? emailNotification, emailOutcome };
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
