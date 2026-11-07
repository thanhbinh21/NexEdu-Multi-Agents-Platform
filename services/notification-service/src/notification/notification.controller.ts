import { Controller, Get, Post, Req, Res, UseGuards, Param, Body } from '@nestjs/common';
import type { Request, Response } from 'express';
import { createNotificationBroadcastSchema, type ApiResponse } from '@lms/types';
import { withRetry } from '@lms/db-prisma';
import { logger } from '@lms/logger';
import { AdminGuard, AuthGuard, canonicalRole, InternalGuard, InternalScopes } from '@lms/nestjs-common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  getAuthSecurityAlertTemplate,
  getEmailVerificationTemplate,
  getCreatorInvitationTemplate,
  getPasswordResetTemplate,
  sendAuthEmail,
  type AuthSecurityAlertEventType,
  type AuthEmailFailureReason,
} from '../lib/mailer.js';
import { NotificationEventsService, NotificationReplayError } from './notification-events.service.js';
import { NotificationBroadcastService } from './notification-broadcast.service.js';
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
const EMAIL_VERIFICATION_PURPOSES = new Set(['REGISTER', 'EMAIL_VERIFY']);
const PASSWORD_EMAIL_PURPOSES = new Set(['PASSWORD_RESET', 'PASSWORD_SETUP']);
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

type AuthEmailDelivery = { simulated: boolean; messageId?: string };
type AuthSecurityEmailDelivery = 'SENT' | 'SIMULATED' | 'UNKNOWN' | 'FAILED' | 'RETRY';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(body: Record<string, unknown>, allowed: string[]): boolean {
  return Object.keys(body).every((key) => allowed.includes(key));
}

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) ? email : null;
}

function normalizeAuthSecurityEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 320 && !/[\r\n\0]/.test(email) && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)
    ? email
    : null;
}

function parseAuthSecurityOccurredAt(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const occurredAt = new Date(value);
  return Number.isFinite(occurredAt.getTime()) && occurredAt.toISOString() === value ? occurredAt : null;
}

function matchesAuthSecurityReceipt(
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

function readAuthIdempotencyKey(req: Request): string | null {
  const value = req.headers['idempotency-key'];
  return typeof value === 'string' && /^[A-Za-z0-9._:/-]{1,256}$/.test(value) ? value : null;
}

function buildPasswordResetUrl(token: string): string {
  const configuredUrl = process.env.WEB_APP_URL;
  if (!configuredUrl) throw new Error('WEB_APP_URL_INVALID');
  let webUrl: URL;
  try {
    webUrl = new URL(configuredUrl);
  } catch {
    throw new Error('WEB_APP_URL_INVALID');
  }
  if (!['http:', 'https:'].includes(webUrl.protocol) || webUrl.username || webUrl.password) {
    throw new Error('WEB_APP_URL_INVALID');
  }
  const resetUrl = new URL('/reset-password', webUrl.origin);
  resetUrl.searchParams.set('token', token);
  return resetUrl.toString();
}

function buildCreatorInvitationUrl(requestId: string): string {
  const configuredUrl = process.env.WEB_APP_URL;
  if (!configuredUrl) throw new Error('WEB_APP_URL_INVALID');
  let webUrl: URL;
  try { webUrl = new URL(configuredUrl); } catch { throw new Error('WEB_APP_URL_INVALID'); }
  if (!['http:', 'https:'].includes(webUrl.protocol) || webUrl.username || webUrl.password) throw new Error('WEB_APP_URL_INVALID');
  const invitationUrl = new URL('/register/creator', webUrl.origin);
  invitationUrl.searchParams.set('requestId', requestId);
  return invitationUrl.toString();
}

function respondAuthEmailAccepted(res: Response, traceId: string, delivery: AuthEmailDelivery): void {
  const response: ApiResponse<AuthEmailDelivery> = {
    success: true,
    code: 202,
    message: delivery.simulated ? 'Email simulated; no delivery occurred' : 'Email accepted for delivery',
    data: delivery,
    trace_id: traceId,
  };
  logger.info({ messageId: delivery.messageId, simulated: delivery.simulated, traceId }, 'Authentication email delivery result');
  res.status(202).json(response);
}

function respondSecurityNotificationConflict(res: Response, traceId: string): void {
  res.status(409).json({
    success: false,
    code: 409,
    message: 'Security notification event conflicts with an existing receipt',
    data: null,
    trace_id: traceId,
  } satisfies ApiResponse<null>);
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
    || error.message === 'WEB_APP_URL_INVALID'
  ) return 'AUTH_EMAIL_UNAVAILABLE';
  return 'AUTH_EMAIL_DELIVERY_UNCERTAIN';
}

function readUserId(req: Request, res: Response): string {
  return (
    (res.locals?.userId as string | undefined)
    || (req as Request & { userId?: string }).userId
    || ''
  );
}

function readUserRole(req: Request, res: Response): string {
  return (
    (res.locals?.userRole as string | undefined)
    || (req as Request & { userRole?: string; user?: { userRole?: string } }).userRole
    || (req as Request & { user?: { userRole?: string } }).user?.userRole
    || (req.headers['x-user-role'] as string | undefined)
    || ''
  );
}

@Controller()
export class NotificationController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: NotificationEventsService,
    private readonly broadcasts: NotificationBroadcastService,
  ) {}

  private async requireActiveOwner(userId: string, traceId: string, res: Response): Promise<boolean> {
    const owner = await getUserStatus(userId, traceId);
    if (!owner.ok) {
      const code = owner.reason === 'unavailable' ? 503 : 403;
      res.status(code).json({
        success: false,
        code,
        message: owner.reason === 'not-found'
          ? 'Notification account is unavailable'
          : owner.reason === 'forbidden'
            ? 'Account is not authorized for private notifications'
            : 'Account authorization is unavailable',
        data: null,
        trace_id: traceId,
      } satisfies ApiResponse<null>);
      return false;
    }
    if (owner.status !== 'ACTIVE') {
      res.status(403).json({
        success: false,
        code: 403,
        message: 'Account restricted; private notifications are unavailable',
        data: null,
        trace_id: traceId,
      } satisfies ApiResponse<null>);
      return false;
    }
    return true;
  }

  private async requireActiveAdmin(userId: string, claimedRole: string, traceId: string, res: Response): Promise<boolean> {
    const admin = userId ? await getUserStatus(userId, traceId) : { ok: false as const, reason: 'not-found' as const };
    if (!admin.ok) {
      const code = admin.reason === 'unavailable' ? 503 : 403;
      res.status(code).json({
        success: false,
        code,
        message: admin.reason === 'not-found'
          ? 'Admin account is unavailable'
          : admin.reason === 'forbidden'
            ? 'Admin account is not authorized'
            : 'Account authorization is unavailable',
        data: null,
        trace_id: traceId,
      } satisfies ApiResponse<null>);
      return false;
    }
    if (admin.status !== 'ACTIVE' || canonicalRole(admin.role) !== 'admin' || canonicalRole(claimedRole) !== 'admin') {
      res.status(403).json({
        success: false,
        code: 403,
        message: 'Admin account role or status changed; Notification access is restricted',
        data: null,
        trace_id: traceId,
      } satisfies ApiResponse<null>);
      return false;
    }
    return true;
  }

  @Post('internal/dlq/replay')
  @UseGuards(InternalGuard)
  @InternalScopes('dlq:replay')
  async replayDlqEvent(@Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const replay = req.body as { consumerId?: unknown; topic?: unknown; event?: unknown };
    if (replay?.consumerId !== 'notification-service.events.v1' || typeof replay.topic !== 'string') {
      res.status(400).json({ success: false, code: 400, message: 'Unsupported Notification Service DLQ owner or topic', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    try {
      await this.events.replayDeadLetter(replay.topic, replay.event);
      res.status(200).json({ success: true, code: 200, message: 'Notification event replayed', data: { replayed: true }, trace_id: traceId } satisfies ApiResponse<{ replayed: true }>);
    } catch (error) {
      const invalid = error instanceof NotificationReplayError;
      const code = invalid ? 400 : 500;
      logger.error({ errorCode: invalid ? (error as NotificationReplayError).code : 'NOTIFICATION_REPLAY_FAILED', traceId, topic: replay.topic }, 'Internal Notification Service DLQ replay failed');
      res.status(code).json({ success: false, code, message: invalid ? 'Sự kiện cần phát lại chưa hợp lệ.' : 'Chưa thể phát lại sự kiện lúc này.',
        data: { reason: invalid ? (error as NotificationReplayError).code : 'REPLAY_FAILED' }, trace_id: traceId });
    }
  }

  @Post('internal/dlq/verify')
  @UseGuards(InternalGuard)
  @InternalScopes('dlq:replay')
  async verifyDlqEvent(@Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const body = req.body as { consumerId?: unknown; topic?: unknown; eventId?: unknown };
    if (body?.consumerId !== 'notification-service.events.v1'
      || typeof body.topic !== 'string' || typeof body.eventId !== 'string') {
      res.status(400).json({ success: false, code: 400, message: 'Thông tin sự kiện cần kiểm tra chưa hợp lệ.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    try {
      const result = await this.events.verifyDeadLetter(body.topic, body.eventId);
      res.status(200).json({ success: true, code: 200, message: 'Đã kiểm tra kết quả xử lý thông báo.', data: result, trace_id: traceId } satisfies ApiResponse<typeof result>);
    } catch (error) {
      const invalid = error instanceof NotificationReplayError;
      const code = invalid ? 400 : 503;
      logger.warn({ errorCode: invalid ? error.code : 'NOTIFICATION_REPLAY_VERIFICATION_FAILED', traceId }, 'Internal Notification Service DLQ verification failed');
      res.status(code).json({
        success: false,
        code,
        message: invalid ? 'Sự kiện chưa được đăng ký xử lý.' : 'Chưa kiểm tra được kết quả xử lý. Hãy thử lại sau.',
        data: null,
        trace_id: traceId,
      } satisfies ApiResponse<null>);
    }
  }

  @Get('api/my')
  @UseGuards(AuthGuard)
  async listMyNotifications(@Req() req: Request, @Res() res: Response): Promise<void> {
    const userId = readUserId(req, res);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    if (!(await this.requireActiveOwner(userId, traceId, res))) return;
    const unreadOnly = req.query.unread === '1' || req.query.unread === 'true';
    const limit = Math.min(parseInt((req.query.limit as string) || '20', 10) || 20, 100);
    const cursor = req.query.cursor as string | undefined;

    try {
      const [notifications, unreadCount] = await withRetry(() =>
        Promise.all([
          this.prisma.notification.findMany({
            where: {
              userId,
              ...(unreadOnly ? { readAt: null } : {}),
            },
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
      const nextCursor = hasMore ? items[items.length - 1].id : null;

      const response: ApiResponse<{
        items: typeof items;
        unreadCount: number;
        nextCursor: string | null;
      }> = {
        success: true,
        code: 200,
        message: 'OK',
        data: { items, unreadCount, nextCursor },
        trace_id: traceId,
      };
      res.status(200).json(response);
    } catch {
      logger.error({ errorCode: 'NOTIFICATION_LIST_FAILED', traceId }, 'listMyNotifications failed');
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Internal error',
        data: null,
        trace_id: traceId,
      };
      res.status(500).json(response);
    }
  }

  @Post('api/:id/read')
  @UseGuards(AuthGuard)
  async markAsRead(@Req() req: Request, @Res() res: Response): Promise<void> {
    const userId = readUserId(req, res);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const id = req.params.id;
    if (!(await this.requireActiveOwner(userId, traceId, res))) return;

    try {
      const updated = await withRetry(() =>
        this.prisma.notification.updateMany({
          where: { id, userId, readAt: null },
          data: { readAt: new Date() },
        }),
      );

      const response: ApiResponse<{ updated: number }> = {
        success: true,
        code: 200,
        message: 'OK',
        data: { updated: updated.count },
        trace_id: traceId,
      };
      res.status(200).json(response);
    } catch {
      logger.error({ errorCode: 'NOTIFICATION_READ_FAILED', traceId }, 'markAsRead failed');
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Internal error',
        data: null,
        trace_id: traceId,
      };
      res.status(500).json(response);
    }
  }

  @Post('api/read-all')
  @UseGuards(AuthGuard)
  async markAllAsRead(@Req() req: Request, @Res() res: Response): Promise<void> {
    const userId = readUserId(req, res);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    if (!(await this.requireActiveOwner(userId, traceId, res))) return;

    try {
      const updated = await withRetry(() =>
        this.prisma.notification.updateMany({
          where: { userId, readAt: null },
          data: { readAt: new Date() },
        }),
      );

      const response: ApiResponse<{ updated: number }> = {
        success: true,
        code: 200,
        message: 'OK',
        data: { updated: updated.count },
        trace_id: traceId,
      };
      res.status(200).json(response);
    } catch {
      logger.error({ errorCode: 'NOTIFICATION_READ_ALL_FAILED', traceId }, 'markAllAsRead failed');
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Internal error',
        data: null,
        trace_id: traceId,
      };
      res.status(500).json(response);
    }
  }

  @Get('api/admin/history')
  @UseGuards(AdminGuard)
  async listAdminNotifications(@Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    if (!(await this.requireActiveAdmin(readUserId(req, res), readUserRole(req, res), traceId, res))) return;
    const page = Math.max(parseInt((req.query.page as string) || '1', 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt((req.query.limit as string) || '20', 10) || 20, 1), 100);
    const type = (req.query.type as string) || '';
    const status = (req.query.status as string) || '';
    const channel = (req.query.channel as string) || '';
    const userId = (req.query.userId as string) || '';

    try {
      const where: Record<string, unknown> = type ? { type } : { type: { not: 'ADMIN_BROADCAST' } };
      if (status) where.status = status;
      if (channel) where.channel = channel;
      if (userId) where.userId = userId;

      const [items, total] = await withRetry(() =>
        Promise.all([
          this.prisma.notification.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip: (page - 1) * limit,
            take: limit,
          }),
          this.prisma.notification.count({ where }),
        ]),
      );

      const response: ApiResponse<{
        items: typeof items;
        pagination: {
          page: number;
          limit: number;
          total: number;
          totalPages: number;
        };
      }> = {
        success: true,
        code: 200,
        message: 'OK',
        data: {
          items,
          pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
          },
        },
        trace_id: traceId,
      };
      res.status(200).json(response);
    } catch {
      logger.error({ errorCode: 'ADMIN_NOTIFICATION_LIST_FAILED', traceId }, 'listAdminNotifications failed');
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Internal error',
        data: null,
        trace_id: traceId,
      };
      res.status(500).json(response);
    }
  }

  @Get('api/admin/broadcasts')
  @UseGuards(AdminGuard)
  async listAdminBroadcasts(@Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const adminId = readUserId(req, res);
    if (!(await this.requireActiveAdmin(adminId, readUserRole(req, res), traceId, res))) return;
    const page = Math.max(parseInt((req.query.page as string) || '1', 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt((req.query.limit as string) || '20', 10) || 20, 1), 100);
    try {
      const data = await this.broadcasts.list(page, limit);
      res.status(200).json({ success: true, code: 200, message: 'Đã tải lịch sử phát thông báo.', data, trace_id: traceId } satisfies ApiResponse<typeof data>);
    } catch {
      logger.error({ errorCode: 'ADMIN_BROADCAST_LIST_FAILED', traceId, adminId }, 'Admin broadcast history lookup failed');
      res.status(503).json({ success: false, code: 503, message: 'Chưa thể tải lịch sử phát thông báo. Vui lòng thử lại.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
  }

  @Get('api/admin/broadcasts/:id')
  @UseGuards(AdminGuard)
  async getAdminBroadcast(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const adminId = readUserId(req, res);
    if (!(await this.requireActiveAdmin(adminId, readUserRole(req, res), traceId, res))) return;
    try {
      const data = await this.broadcasts.get(id);
      res.status(200).json({ success: true, code: 200, message: 'Đã tải thông tin đợt phát.', data, trace_id: traceId } satisfies ApiResponse<typeof data>);
    } catch (error) {
      const code = error instanceof Error && error.message === 'BROADCAST_NOT_FOUND' ? 404 : 503;
      const errorCode = code === 404 ? 'ADMIN_BROADCAST_NOT_FOUND' : 'ADMIN_BROADCAST_DETAIL_FAILED';
      logger.warn({ errorCode, traceId, adminId }, 'Admin broadcast detail lookup failed');
      res.status(code).json({ success: false, code, message: code === 404 ? 'Không tìm thấy đợt phát thông báo.' : 'Chưa thể tải đợt phát thông báo. Vui lòng thử lại.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
  }

  @Post('api/admin/broadcasts')
  @UseGuards(AdminGuard)
  async createAdminBroadcast(@Body() body: unknown, @Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const adminId = readUserId(req, res);
    if (!(await this.requireActiveAdmin(adminId, readUserRole(req, res), traceId, res))) return;
    const parsed = createNotificationBroadcastSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({ success: false, code: 400, message: 'Vui lòng kiểm tra nhóm nhận, tiêu đề và nội dung thông báo.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    try {
      const data = await this.broadcasts.create(parsed.data, adminId, traceId);
      res.status(202).json({ success: true, code: 202, message: 'Đợt phát đã được ghi nhận và đang xử lý.', data, trace_id: traceId } satisfies ApiResponse<typeof data>);
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      const code = reason === 'BROADCAST_COMMAND_CONFLICT' ? 409
        : reason === 'BROADCAST_AUDIENCE_EMPTY' ? 422
          : reason === 'AUTH_AUDIENCE_UNAVAILABLE' ? 503
            : 503;
      const errorCode = reason === 'BROADCAST_COMMAND_CONFLICT' ? 'ADMIN_BROADCAST_COMMAND_CONFLICT'
        : reason === 'BROADCAST_AUDIENCE_EMPTY' ? 'ADMIN_BROADCAST_AUDIENCE_EMPTY'
          : reason === 'AUTH_AUDIENCE_UNAVAILABLE' ? 'ADMIN_BROADCAST_AUDIENCE_UNAVAILABLE'
            : 'ADMIN_BROADCAST_CREATE_FAILED';
      logger.error({ errorCode, traceId, adminId }, 'Admin broadcast creation failed');
      const message = code === 409 ? 'Mã lệnh này đã được dùng cho nội dung khác.'
        : code === 422 ? 'Nhóm đã chọn hiện chưa có người dùng phù hợp.'
          : 'Chưa thể phát thông báo lúc này. Vui lòng thử lại.';
      res.status(code).json({ success: false, code, message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
  }

  @Post('api/admin/broadcasts/:id/retry')
  @UseGuards(AdminGuard)
  async retryAdminBroadcast(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const adminId = readUserId(req, res);
    if (!(await this.requireActiveAdmin(adminId, readUserRole(req, res), traceId, res))) return;
    try {
      const data = await this.broadcasts.retry(id);
      res.status(202).json({ success: true, code: 202, message: 'Đã đưa các thông báo lỗi vào hàng đợi thử lại.', data, trace_id: traceId } satisfies ApiResponse<typeof data>);
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      const code = reason === 'BROADCAST_NOT_FOUND' ? 404 : reason === 'BROADCAST_NOT_RETRYABLE' ? 409 : 503;
      const errorCode = reason === 'BROADCAST_NOT_FOUND' ? 'ADMIN_BROADCAST_NOT_FOUND'
        : reason === 'BROADCAST_NOT_RETRYABLE' ? 'ADMIN_BROADCAST_NOT_RETRYABLE' : 'ADMIN_BROADCAST_RETRY_FAILED';
      logger.warn({ errorCode, traceId, adminId }, 'Admin broadcast retry failed');
      const message = code === 404 ? 'Không tìm thấy đợt phát thông báo.'
        : code === 409 ? 'Đợt phát không còn thông báo lỗi để thử lại.'
          : 'Chưa thể thử lại đợt phát lúc này. Vui lòng thử lại.';
      res.status(code).json({ success: false, code, message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
  }

  @Post('api/admin/:id/retry')
  @UseGuards(AdminGuard)
  async retryNotification(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    if (!(await this.requireActiveAdmin(readUserId(req, res), readUserRole(req, res), traceId, res))) return;
    try {
      const notification = await this.events.retryNotification(id);
      res.status(200).json({ success: true, code: 200, message: 'Notification delivery retried', data: notification, trace_id: traceId } satisfies ApiResponse<typeof notification>);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'NOTIFICATION_RETRY_FAILED';
      const code = message === 'NOTIFICATION_NOT_FOUND' ? 404 : 409;
      res.status(code).json({ success: false, code, message: 'Notification delivery was not retryable', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
  }

  private async deliverAuthSecurityEmail(params: {
    eventId: string;
    eventType: AuthSecurityAlertEventType;
    userId: string;
    email: string;
    occurredAt: Date;
    title: string;
    body: string;
    traceId: string;
  }): Promise<AuthSecurityEmailDelivery> {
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
        metadata: {
          securityEventType: params.eventType,
          recipientEmailSnapshot: params.email,
        },
        eventId: emailEventId,
        createdAt: params.occurredAt,
        traceId: params.traceId,
        sourceService: 'auth-service',
        sourceResourceType: 'USER',
        sourceResourceId: params.userId,
      },
      update: {},
    }));

    if (!matchesAuthSecurityReceipt(receipt, {
      userId: params.userId,
      eventType: params.eventType,
      channel: 'EMAIL',
      email: params.email,
    })) throw new Error(AUTH_SECURITY_EVENT_CONFLICT);

    if (receipt.status === 'SENT') return 'SENT';
    if (receipt.status === 'MOCKED') return 'SIMULATED';
    if (receipt.status === 'FAILED' && receipt.lastError !== 'AUTH_EMAIL_UNAVAILABLE') {
      return receipt.lastError === 'AUTH_EMAIL_DELIVERY_UNCERTAIN' ? 'UNKNOWN' : 'FAILED';
    }
    if (receipt.attemptCount >= MAX_AUTH_SECURITY_EMAIL_ATTEMPTS) return 'FAILED';

    // Persist UNKNOWN before SMTP so a crash cannot blindly resend an accepted message.
    const claimed = await withRetry(() => this.prisma.notification.updateMany({
      where: {
        id: receipt.id,
        status: receipt.status,
        attemptCount: receipt.attemptCount,
        updatedAt: receipt.updatedAt,
      },
      data: {
        status: 'FAILED',
        attemptCount: { increment: 1 },
        lastError: 'AUTH_EMAIL_DELIVERY_UNCERTAIN',
      },
    }));
    if (claimed.count !== 1) return 'UNKNOWN';

    const attemptCount = receipt.attemptCount + 1;
    try {
      const template = getAuthSecurityAlertTemplate(params.eventType);
      const delivery = await sendAuthEmail({
        to: params.email,
        ...template,
        idempotencyKey: emailEventId,
      });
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

  private async createAuthSecurityNotification(
    body: Record<string, unknown>,
    internalCaller: string,
    traceId: string,
    res: Response,
  ): Promise<void> {
    if (internalCaller !== 'auth-service') {
      res.status(403).json({ success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }

    const eventType = body.securityEventType;
    const userId = body.userId;
    const email = normalizeAuthSecurityEmail(body.recipientEmailSnapshot);
    const occurredAt = parseAuthSecurityOccurredAt(body.occurredAt);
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
    ) {
      res.status(400).json({ success: false, code: 400, message: 'Invalid security notification payload', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }

    const sourceTime = occurredAt.getTime();
    const now = Date.now();
    if (sourceTime > now + AUTH_SECURITY_FUTURE_SKEW_MS) {
      res.status(400).json({ success: false, code: 400, message: 'Invalid security notification source time', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    if (sourceTime < now - AUTH_SECURITY_RECEIPT_RETENTION_MS) {
      res.status(410).json({ success: false, code: 410, message: 'Security notification intent has expired', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }

    const typedEvent = eventType as AuthSecurityAlertEventType;
    const copy = AUTH_SECURITY_NOTIFICATION_COPY[typedEvent];
    try {
      const emailEventId = `${eventId}:email`;
      const [existingInApp, existingEmail] = await withRetry(() => Promise.all([
        this.prisma.notification.findUnique({ where: { eventId } }),
        this.prisma.notification.findUnique({ where: { eventId: emailEventId } }),
      ]));
      if (existingInApp && !matchesAuthSecurityReceipt(existingInApp, { userId, eventType: typedEvent, channel: 'IN_APP' })) {
        respondSecurityNotificationConflict(res, traceId);
        return;
      }
      if (existingEmail && !matchesAuthSecurityReceipt(existingEmail, { userId, eventType: typedEvent, channel: 'EMAIL', email })) {
        respondSecurityNotificationConflict(res, traceId);
        return;
      }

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
      if (!matchesAuthSecurityReceipt(notification, { userId, eventType: typedEvent, channel: 'IN_APP' })) {
        respondSecurityNotificationConflict(res, traceId);
        return;
      }
      const inAppMetadata = isRecord(notification.metadata) ? notification.metadata : {};
      if (
        notification.title !== copy.title
        || notification.body !== copy.body
        || Object.keys(inAppMetadata).length !== 1
      ) {
        await withRetry(() => this.prisma.notification.update({
          where: { id: notification.id },
          data: { title: copy.title, body: copy.body, metadata: { securityEventType: typedEvent } },
        }));
      }
      const emailDelivery = await this.deliverAuthSecurityEmail({
        eventId,
        eventType: typedEvent,
        userId,
        email,
        occurredAt,
        title: copy.title,
        body: copy.body,
        traceId,
      });

      if (emailDelivery === 'RETRY') {
        res.status(503).json({
          success: false,
          code: 503,
          message: 'Security alert email is temporarily unavailable',
          data: { reason: 'AUTH_EMAIL_UNAVAILABLE' },
          trace_id: traceId,
        } satisfies ApiResponse<{ reason: AuthEmailFailureReason }>);
        return;
      }

      res.status(201).json({
        success: true,
        code: 201,
        message: 'Security notification recorded',
        data: { notificationId: notification.id, emailDelivery },
        trace_id: traceId,
      } satisfies ApiResponse<{ notificationId: string; emailDelivery: Exclude<AuthSecurityEmailDelivery, 'RETRY'> }>);
    } catch (error) {
      if (error instanceof Error && error.message === AUTH_SECURITY_EVENT_CONFLICT) {
        respondSecurityNotificationConflict(res, traceId);
        return;
      }
      logger.error({ traceId }, 'Auth security notification persistence failed');
      res.status(503).json({ success: false, code: 503, message: 'Security notification unavailable', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
  }

  @Post('internal/notifications')
  @UseGuards(InternalGuard)
  @InternalScopes('notification:write')
  async createInternalNotification(@Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const body = req.body as {
      userId?: string;
      type?: string;
      title?: string;
      body?: string;
      metadata?: unknown;
      eventId?: string;
      recipientRole?: string;
      sourceService?: string;
      sourceResourceType?: string;
      sourceResourceId?: string;
    };

    const type = body.type || 'SYSTEM';
    const template = INTERNAL_NOTIFICATION_TEMPLATES[type];
    const title = template?.title ?? body.title;
    const content = template?.body ?? body.body;
    const internalCaller = String((req as Request & { internalCaller?: string }).internalCaller || '').trim();
    if (isRecord(body) && (
      Object.hasOwn(body, 'securityEventType')
      || Object.hasOwn(body, 'recipientEmailSnapshot')
      || (isRecord(body.metadata) && (Object.hasOwn(body.metadata, 'securityEventType') || Object.hasOwn(body.metadata, 'recipientEmailSnapshot')))
    )) {
      await this.createAuthSecurityNotification(body as Record<string, unknown>, internalCaller, traceId, res);
      return;
    }
    if (!body.userId || !title || !content || !ALLOWED_INTERNAL_TYPES.has(type)) {
      const response: ApiResponse<null> = {
        success: false,
        code: 400,
        message: 'Invalid notification payload',
        data: null,
        trace_id: traceId,
      };
      res.status(400).json(response);
      return;
    }

    if (DURABLE_TYPES.has(type)) {
      if (!body.eventId || !body.sourceService || !body.sourceResourceType || !body.sourceResourceId || !DURABLE_SOURCE_SERVICES.has(body.sourceService)) {
        res.status(400).json({ success: false, code: 400, message: 'Durable notification source and event identity are required', data: null, trace_id: traceId } satisfies ApiResponse<null>);
        return;
      }
      if (body.sourceService !== internalCaller) {
        res.status(403).json({ success: false, code: 403, message: 'Notification source service does not match internal caller', data: null, trace_id: traceId } satisfies ApiResponse<null>);
        return;
      }
      const recipient = await getUserData(body.userId);
      if (!recipient) {
        res.status(403).json({ success: false, code: 403, message: 'Notification recipient could not be verified', data: { reason: 'RECIPIENT_UNVERIFIED' }, trace_id: traceId });
        return;
      }
      if (body.recipientRole && canonicalRole(recipient.role) !== canonicalRole(body.recipientRole)) {
        res.status(403).json({ success: false, code: 403, message: 'Notification recipient role is not allowed', data: { reason: 'RECIPIENT_ROLE_NOT_ALLOWED' }, trace_id: traceId });
        return;
      }
    }

    try {
      const notification = await withRetry(() => {
        if (body.eventId) {
          return this.prisma.notification.upsert({
            where: { eventId: body.eventId },
            create: {
              userId: body.userId!,
              type: type as never,
              channel: 'IN_APP',
              status: 'SENT',
              title: title!,
              body: content!,
              metadata: (body.metadata || {}) as never,
              eventId: body.eventId,
              traceId,
              sourceService: body.sourceService,
              sourceResourceType: body.sourceResourceType,
              sourceResourceId: body.sourceResourceId,
              sentAt: new Date(),
            },
            update: {},
          });
        }

        return this.prisma.notification.create({
          data: {
            userId: body.userId!,
            type: type as never,
            channel: 'IN_APP',
            status: 'SENT',
            title: title!,
            body: content!,
            metadata: (body.metadata || {}) as never,
            traceId,
            sourceService: body.sourceService,
            sourceResourceType: body.sourceResourceType,
            sourceResourceId: body.sourceResourceId,
            sentAt: new Date(),
          },
        });
      });

      const response: ApiResponse<typeof notification> = {
        success: true,
        code: 201,
        message: 'Notification created',
        data: notification,
        trace_id: traceId,
      };
      res.status(201).json(response);
    } catch (err) {
      logger.error({ errorCode: 'NOTIFICATION_WRITE_FAILED', traceId }, 'createInternalNotification failed');
      const response: ApiResponse<null> = {
        success: false,
        code: 500,
        message: 'Internal error',
        data: null,
        trace_id: traceId,
      };
      res.status(500).json(response);
    }
  }

  @Post('internal/auth-security/cleanup')
  @UseGuards(InternalGuard)
  @InternalScopes('notification:write')
  async cleanupAuthSecurityNotifications(@Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const internalCaller = String((req as Request & { internalCaller?: string }).internalCaller || '').trim();
    if (internalCaller !== 'auth-service') {
      res.status(403).json({ success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    if (!isRecord(req.body) || Object.keys(req.body).length !== 0) {
      res.status(400).json({ success: false, code: 400, message: 'Invalid security notification cleanup payload', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }

    try {
      const cutoff = new Date(Date.now() - AUTH_SECURITY_RECEIPT_RETENTION_MS);
      const result = await withRetry(() => this.prisma.notification.deleteMany({
        where: {
          type: 'SYSTEM',
          channel: { in: ['IN_APP', 'EMAIL'] },
          sourceService: 'auth-service',
          sourceResourceType: 'USER',
          createdAt: { lt: cutoff },
          OR: Array.from(AUTH_SECURITY_ALERT_TYPES, (eventType) => ({
            metadata: { path: ['securityEventType'], equals: eventType },
          })),
        },
      }));
      res.status(200).json({
        success: true,
        code: 200,
        message: 'Auth security notification retention applied',
        data: { deletedCount: result.count },
        trace_id: traceId,
      } satisfies ApiResponse<{ deletedCount: number }>);
    } catch {
      logger.error({ traceId }, 'Auth security notification cleanup failed');
      res.status(503).json({
        success: false,
        code: 503,
        message: 'Auth security notification cleanup unavailable',
        data: null,
        trace_id: traceId,
      } satisfies ApiResponse<null>);
    }
  }

  @Post('internal/email-verification')
  @UseGuards(InternalGuard)
  @InternalScopes('notification:write')
  async sendEmailVerification(@Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const internalCaller = (req as Request & { internalCaller?: string }).internalCaller;
    const body = req.body;
    const idempotencyKey = readAuthIdempotencyKey(req);
    if (internalCaller !== 'auth-service') {
      res.status(403).json({ success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    if (
      !isRecord(body)
      || !hasOnlyKeys(body, ['email', 'code', 'expiresInMinutes', 'purpose'])
      || !normalizeEmail(body.email)
      || typeof body.code !== 'string'
      || !/^\d{6}$/.test(body.code)
      || typeof body.expiresInMinutes !== 'number'
      || !Number.isInteger(body.expiresInMinutes)
      || body.expiresInMinutes < 1
      || body.expiresInMinutes > 10
      || typeof body.purpose !== 'string'
      || !EMAIL_VERIFICATION_PURPOSES.has(body.purpose)
      || !idempotencyKey
    ) {
      res.status(400).json({ success: false, code: 400, message: 'Invalid email verification payload', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }

    try {
      const content = getEmailVerificationTemplate(
        body.code,
        body.expiresInMinutes,
        body.purpose as 'REGISTER' | 'EMAIL_VERIFY',
      );
      const delivery = await sendAuthEmail({
        to: normalizeEmail(body.email)!,
        ...content,
        idempotencyKey,
      });
      respondAuthEmailAccepted(res, traceId, delivery);
    } catch (error) {
      const reason = authEmailFailureReason(error);
      logger.error({ reason, traceId }, 'Email verification delivery failed');
      res.status(503).json({
        success: false,
        code: 503,
        message: 'Authentication email delivery unavailable',
        data: { reason },
        trace_id: traceId,
      } satisfies ApiResponse<{ reason: AuthEmailFailureReason }>);
    }
  }

  @Post('internal/creator-invitation')
  @UseGuards(InternalGuard)
  @InternalScopes('notification:write')
  async sendCreatorInvitation(@Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const internalCaller = (req as Request & { internalCaller?: string }).internalCaller;
    const body = req.body;
    const idempotencyKey = readAuthIdempotencyKey(req);
    if (internalCaller !== 'auth-service') {
      res.status(403).json({ success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    if (!isRecord(body) || !hasOnlyKeys(body, ['email', 'requestId', 'code', 'expiresInDays'])
      || !normalizeEmail(body.email) || typeof body.requestId !== 'string'
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId)
      || typeof body.code !== 'string' || !/^[a-f0-9]{64}$/i.test(body.code)
      || body.expiresInDays !== 7 || !idempotencyKey
      || !new RegExp(`^creator-invitation/${body.requestId}/[1-9][0-9]*$`).test(idempotencyKey)) {
      res.status(400).json({ success: false, code: 400, message: 'Invalid Creator invitation payload', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }

    try {
      const invitationUrl = buildCreatorInvitationUrl(body.requestId);
      const delivery = await sendAuthEmail({
        to: normalizeEmail(body.email)!,
        ...getCreatorInvitationTemplate(invitationUrl, body.code, 7),
        idempotencyKey,
      });
      respondAuthEmailAccepted(res, traceId, delivery);
    } catch (error) {
      const reason = authEmailFailureReason(error);
      logger.error({ reason, traceId }, 'Creator invitation delivery failed');
      res.status(503).json({ success: false, code: 503, message: 'Authentication email delivery unavailable', data: { reason }, trace_id: traceId } satisfies ApiResponse<{ reason: AuthEmailFailureReason }>);
    }
  }

  @Post('internal/password-reset-email')
  @UseGuards(InternalGuard)
  @InternalScopes('notification:write')
  async sendPasswordResetEmail(@Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const internalCaller = (req as Request & { internalCaller?: string }).internalCaller;
    const body = req.body;
    const idempotencyKey = readAuthIdempotencyKey(req);
    if (internalCaller !== 'auth-service') {
      res.status(403).json({ success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    const purpose = isRecord(body) && body.purpose === undefined ? 'PASSWORD_RESET' : isRecord(body) ? body.purpose : undefined;
    if (
      !isRecord(body)
      || !hasOnlyKeys(body, ['email', 'token', 'expiresInMinutes', 'purpose'])
      || !normalizeEmail(body.email)
      || typeof body.token !== 'string'
      || !/^[a-f0-9]{64}$/.test(body.token)
      || typeof body.expiresInMinutes !== 'number'
      || !Number.isInteger(body.expiresInMinutes)
      || body.expiresInMinutes < 1
      || body.expiresInMinutes > 60
      || typeof purpose !== 'string'
      || !PASSWORD_EMAIL_PURPOSES.has(purpose)
      || !idempotencyKey
    ) {
      res.status(400).json({ success: false, code: 400, message: 'Invalid password email payload', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }

    try {
      const resetUrl = buildPasswordResetUrl(body.token);
      const content = getPasswordResetTemplate(
        resetUrl,
        body.expiresInMinutes,
        purpose as 'PASSWORD_RESET' | 'PASSWORD_SETUP',
      );
      const delivery = await sendAuthEmail({
        to: normalizeEmail(body.email)!,
        ...content,
        idempotencyKey,
      });
      respondAuthEmailAccepted(res, traceId, delivery);
    } catch (error) {
      const reason = authEmailFailureReason(error);
      logger.error({ reason, traceId }, 'Password email delivery failed');
      res.status(503).json({
        success: false,
        code: 503,
        message: 'Authentication email delivery unavailable',
        data: { reason },
        trace_id: traceId,
      } satisfies ApiResponse<{ reason: AuthEmailFailureReason }>);
    }
  }
}
