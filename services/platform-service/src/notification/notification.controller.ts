import { Controller, Get, Post, Put, Req, Res, UseGuards, Param, Body } from '@nestjs/common';
import type { Request, Response } from 'express';
import { createDirectAdminNotificationSchema, createNotificationBroadcastSchema, type ApiResponse } from '@lms/types';
import { isDevelopmentLoopbackWebAppUrl, isPublicHttpsWebAppUrl } from '@lms/env-validator';
import { logger } from '@lms/logger';
import { AdminGuard, AuthGuard, InternalGuard, InternalScopes, verifyAdminCapability } from '@lms/nestjs-common';
import {
  getEmailVerificationTemplate,
  getCreatorInvitationTemplate,
  getPasswordResetTemplate,
  type AuthEmailFailureReason,
} from './resend.adapter.js';
import { NotificationEventsService, NotificationReplayError } from './notification-events.service.js';
import { NotificationBroadcastService } from './notification-broadcast.service.js';
import { CreatorLearningReminderError, NotificationService } from './notification.service.js';
import { AuthSecurityEmailService } from './auth-security-email.service.js';
import { EmailDeliveryService } from './email-delivery.service.js';

const EMAIL_VERIFICATION_PURPOSES = new Set(['REGISTER', 'EMAIL_VERIFY']);
const PASSWORD_EMAIL_PURPOSES = new Set(['PASSWORD_RESET', 'PASSWORD_SETUP']);

type AuthEmailDelivery = { simulated: boolean; messageId?: string };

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

function readAuthIdempotencyKey(req: Request): string | null {
  const value = req.headers['idempotency-key'];
  return typeof value === 'string' && /^[A-Za-z0-9._:/-]{1,256}$/.test(value) ? value : null;
}

function hasMatchingOptionalIdempotencyKey(req: Request, commandId: string): boolean {
  const value = req.headers['idempotency-key'];
  return value === undefined || (typeof value === 'string' && value === commandId);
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
  if (!configuredUrl) throw new Error('AUTH_EMAIL_UNAVAILABLE');
  let webUrl: URL;
  try { webUrl = new URL(configuredUrl); } catch { throw new Error('AUTH_EMAIL_UNAVAILABLE'); }
  const nodeEnv = process.env.NODE_ENV || '';
  if (!isPublicHttpsWebAppUrl(configuredUrl) && !isDevelopmentLoopbackWebAppUrl(configuredUrl, nodeEnv)) {
    throw new Error('AUTH_EMAIL_UNAVAILABLE');
  }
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

function authEmailFailureReason(error: unknown): AuthEmailFailureReason {
  if (!(error instanceof Error)) return 'AUTH_EMAIL_DELIVERY_UNCERTAIN';
  if (error.message === 'AUTH_EMAIL_REJECTED') return 'AUTH_EMAIL_REJECTED';
  if (error.message === 'AUTH_EMAIL_DELIVERY_UNCERTAIN') return 'AUTH_EMAIL_DELIVERY_UNCERTAIN';
  if (
    error.message === 'AUTH_EMAIL_UNAVAILABLE'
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
    private readonly notifications: NotificationService,
    private readonly authSecurityEmail: AuthSecurityEmailService,
    private readonly emailDelivery: EmailDeliveryService,
    private readonly events: NotificationEventsService,
    private readonly broadcasts: NotificationBroadcastService,
  ) {}

  private async requireActiveOwner(userId: string, traceId: string, res: Response): Promise<boolean> {
    const failure = await this.notifications.requireActiveOwner(userId, traceId);
    if (!failure) return true;
    res.status(failure.code).json({ success: false, code: failure.code, message: failure.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
    return false;
  }

  private async requireActiveAdmin(userId: string, claimedRole: string, traceId: string, res: Response): Promise<boolean> {
    const failure = await this.notifications.requireActiveAdmin(userId, claimedRole, traceId);
    if (!failure) return true;
    res.status(failure.code).json({ success: false, code: failure.code, message: failure.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
    return false;
  }

  @Post('internal/notification/dlq/replay')
  @UseGuards(InternalGuard)
  @InternalScopes('notification:delivery:recover')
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

  @Post('internal/notification/dlq/verify')
  @UseGuards(InternalGuard)
  @InternalScopes('notification:delivery:recover')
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

  @Get('notification/api/my')
  @UseGuards(AuthGuard)
  async listMyNotifications(@Req() req: Request, @Res() res: Response): Promise<void> {
    const userId = readUserId(req, res);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    if (!(await this.requireActiveOwner(userId, traceId, res))) return;
    const unreadOnly = req.query.unread === '1' || req.query.unread === 'true';
    const limit = Math.min(parseInt((req.query.limit as string) || '20', 10) || 20, 100);
    const cursor = req.query.cursor as string | undefined;

    try {
      const data = await this.notifications.listMine(userId, unreadOnly, limit, cursor);

      const response: ApiResponse<typeof data> = {
        success: true,
        code: 200,
        message: 'OK',
        data,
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

  @Get('notification/api/my/learning-reminder-preference')
  @UseGuards(AuthGuard)
  async getMyLearningReminderPreference(@Req() req: Request, @Res() res: Response): Promise<void> {
    const learnerId = readUserId(req, res);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const failure = await this.notifications.requireActiveLearner(learnerId, traceId);
    if (failure) {
      res.status(failure.code).json({ success: false, code: failure.code, message: failure.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }

    try {
      const data = await this.notifications.getCreatorLearningReminderPreference(learnerId);
      res.status(200).json({ success: true, code: 200, message: 'Đã tải tùy chọn nhắc học.', data, trace_id: traceId } satisfies ApiResponse<typeof data>);
    } catch {
      logger.error({ errorCode: 'LEARNING_REMINDER_PREFERENCE_READ_FAILED', traceId }, 'Learning reminder preference could not be loaded');
      res.status(503).json({ success: false, code: 503, message: 'Chưa tải được tùy chọn nhắc học. Vui lòng thử lại.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
  }

  @Put('notification/api/my/learning-reminder-preference')
  @UseGuards(AuthGuard)
  async updateMyLearningReminderPreference(@Req() req: Request, @Res() res: Response): Promise<void> {
    const learnerId = readUserId(req, res);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const failure = await this.notifications.requireActiveLearner(learnerId, traceId);
    if (failure) {
      res.status(failure.code).json({ success: false, code: failure.code, message: failure.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }

    const body = req.body;
    if (!isRecord(body) || Object.keys(body).length !== 1 || typeof body.enabled !== 'boolean') {
      res.status(400).json({ success: false, code: 400, message: 'Tùy chọn nhắc học chưa hợp lệ.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }

    try {
      const data = await this.notifications.setCreatorLearningReminderPreference(learnerId, body.enabled);
      res.status(200).json({ success: true, code: 200, message: 'Đã lưu tùy chọn nhắc học.', data, trace_id: traceId } satisfies ApiResponse<typeof data>);
    } catch {
      logger.error({ errorCode: 'LEARNING_REMINDER_PREFERENCE_WRITE_FAILED', traceId }, 'Learning reminder preference could not be saved');
      res.status(503).json({ success: false, code: 503, message: 'Chưa lưu được tùy chọn nhắc học. Vui lòng thử lại.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
  }

  @Post('notification/api/:id/read')
  @UseGuards(AuthGuard)
  async markAsRead(@Req() req: Request, @Res() res: Response): Promise<void> {
    const userId = readUserId(req, res);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const id = req.params.id;
    if (!(await this.requireActiveOwner(userId, traceId, res))) return;

    try {
      const updated = await this.notifications.markAsRead(id, userId);

      const response: ApiResponse<{ updated: number }> = {
        success: true,
        code: 200,
        message: 'OK',
        data: { updated },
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

  @Post('notification/api/read-all')
  @UseGuards(AuthGuard)
  async markAllAsRead(@Req() req: Request, @Res() res: Response): Promise<void> {
    const userId = readUserId(req, res);
    const traceId = (req.headers['x-trace-id'] as string) || '';
    if (!(await this.requireActiveOwner(userId, traceId, res))) return;

    try {
      const updated = await this.notifications.markAllAsRead(userId);

      const response: ApiResponse<{ updated: number }> = {
        success: true,
        code: 200,
        message: 'OK',
        data: { updated },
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

  @Get('notification/api/admin/history')
  @UseGuards(AdminGuard)
  async listAdminNotifications(@Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    if (!(await this.requireActiveAdmin(readUserId(req, res), readUserRole(req, res), traceId, res))) return;
    const page = Math.max(parseInt((req.query.page as string) || '1', 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt((req.query.limit as string) || '20', 10) || 20, 1), 100);
    const type = ((req.query.type as string) || '').trim();
    const rawStatus = ((req.query.status as string) || '').trim();
    const status = ['PENDING', 'SENT', 'FAILED', 'MOCKED'].includes(rawStatus) ? rawStatus : '';
    const rawChannel = ((req.query.channel as string) || '').trim();
    const channel = ['IN_APP', 'EMAIL'].includes(rawChannel) ? rawChannel : '';
    const userId = ((req.query.userId as string) || '').trim();
    const search = ((req.query.search as string) || '').trim().slice(0, 120);
    const includeBroadcasts = req.query.includeBroadcasts === 'true' || req.query.includeBroadcasts === '1';

    try {
      const data = await this.notifications.listAdmin(page, limit, { type, status, channel, userId, search, includeBroadcasts });

      const response: ApiResponse<typeof data> = {
        success: true,
        code: 200,
        message: 'OK',
        data,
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

  @Get('notification/api/admin/broadcasts')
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

  @Get('notification/api/admin/broadcasts/:id')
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

  @Post('notification/api/admin/broadcasts')
  @UseGuards(AdminGuard)
  async createAdminBroadcast(@Body() body: unknown, @Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const adminId = readUserId(req, res);
    if (!(await this.requireActiveAdmin(adminId, readUserRole(req, res), traceId, res))) return;
    const capability = await verifyAdminCapability({ caller: 'platform-notification', userId: adminId, capability: 'notify.send', traceId });
    if (!capability.allowed) {
      res.status(capability.code).json({ success: false, code: capability.code, message: capability.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    const parsed = createNotificationBroadcastSchema.safeParse(body);
    if (!parsed.success || !parsed.data.expectedSnapshotHash) {
      res.status(400).json({ success: false, code: 400, message: 'Vui lòng kiểm tra nhóm nhận, xác nhận tập người nhận, tiêu đề và nội dung thông báo.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    try {
      const data = await this.broadcasts.create(parsed.data, adminId, traceId);
      res.status(202).json({ success: true, code: 202, message: 'Đợt phát đã được ghi nhận và đang xử lý.', data, trace_id: traceId } satisfies ApiResponse<typeof data>);
    } catch (error) {
      const drift = error as Error & { recipientCount?: number; snapshotHash?: string };
      const reason = error instanceof Error ? error.message : '';
      if (reason === 'BROADCAST_AUDIENCE_DRIFT') {
        res.status(409).json({
          success: false,
          code: 409,
          message: 'Danh sách người nhận vừa thay đổi sau khi xem trước. Vui lòng xem lại số lượng mới và xác nhận lại.',
          data: { reason: 'AUDIENCE_DRIFT', recipientCount: drift.recipientCount ?? 0, snapshotHash: drift.snapshotHash ?? null },
          trace_id: traceId,
        });
        return;
      }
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

  @Post('notification/api/admin/notifications/direct')
  @UseGuards(AdminGuard)
  async sendDirectAdminNotification(@Body() body: unknown, @Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const adminId = readUserId(req, res);
    if (!(await this.requireActiveAdmin(adminId, readUserRole(req, res), traceId, res))) return;
    const capability = await verifyAdminCapability({ caller: 'platform-notification', userId: adminId, capability: 'notify.send', traceId });
    if (!capability.allowed) {
      res.status(capability.code).json({ success: false, code: capability.code, message: capability.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    const parsed = createDirectAdminNotificationSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({ success: false, code: 400, message: 'Thông tin thông báo gửi trực tiếp chưa hợp lệ.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    const result = await this.notifications.sendDirectAdminNotification(
      parsed.data,
      adminId,
      traceId,
      (to, subject, html, idempotencyKey) => this.emailDelivery.sendAdminNotificationEmail(to, subject, html, idempotencyKey),
    );
    if (!result.ok) {
      res.status(result.code).json({ success: false, code: result.code, message: result.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    const responseMessage = {
      DEV_SINK: 'Đã mô phỏng gửi email. Không có email thật được gửi.',
      SENT: 'Đã gửi email cho người dùng.',
      DELIVERY_FAILED: 'Gửi email chưa thành công.',
      DISABLED_BY_CONFIG: 'Kênh email đang tắt.',
      NOT_REQUESTED: 'Đã gửi thông báo trong ứng dụng cho người dùng.',
      PENDING: 'Email đang chờ xác nhận. Hãy kiểm tra lịch sử trước khi gửi lại.',
      UNCERTAIN: 'Chưa xác định được kết quả gửi email. Hãy kiểm tra lịch sử trước khi gửi lại.',
    }[result.emailOutcome];
    res.status(201).json({
      success: true,
      code: 201,
      message: responseMessage,
      data: { notification: result.notification, emailOutcome: result.emailOutcome },
      trace_id: traceId,
    });
  }

  @Post('notification/api/admin/broadcasts/:id/retry')
  @UseGuards(AdminGuard)
  async retryAdminBroadcast(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const adminId = readUserId(req, res);
    if (!(await this.requireActiveAdmin(adminId, readUserRole(req, res), traceId, res))) return;
    try {
      const data = await this.broadcasts.retry(id);
      res.status(202).json({ success: true, code: 202, message: 'Đã xử lý yêu cầu thử lại cho các thông báo đủ điều kiện.', data, trace_id: traceId } satisfies ApiResponse<typeof data>);
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      const code = reason === 'BROADCAST_NOT_FOUND' ? 404 : reason === 'BROADCAST_NOT_RETRYABLE' ? 409 : 503;
      const errorCode = reason === 'BROADCAST_NOT_FOUND' ? 'ADMIN_BROADCAST_NOT_FOUND'
        : reason === 'BROADCAST_NOT_RETRYABLE' ? 'ADMIN_BROADCAST_NOT_RETRYABLE' : 'ADMIN_BROADCAST_RETRY_FAILED';
      logger.warn({ errorCode, traceId, adminId }, 'Admin broadcast retry failed');
      const message = code === 404 ? 'Không tìm thấy đợt phát thông báo.'
        : code === 409 ? 'Không có thông báo đủ điều kiện thử lại. Hãy đối chiếu lịch sử gửi.'
          : 'Chưa thể thử lại đợt phát lúc này. Vui lòng thử lại.';
      res.status(code).json({ success: false, code, message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
  }

  @Post('notification/api/admin/:id/retry')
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

  private async respondAuthSecurityNotification(body: Record<string, unknown>, internalCaller: string, traceId: string, res: Response): Promise<void> {
    const result = await this.authSecurityEmail.createNotification(body, internalCaller, traceId);
    if (result.kind === 'forbidden') {
      res.status(403).json({ success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    if (result.kind === 'invalid') {
      res.status(400).json({ success: false, code: 400, message: result.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    if (result.kind === 'expired') {
      res.status(410).json({ success: false, code: 410, message: 'Security notification intent has expired', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    if (result.kind === 'conflict') {
      res.status(409).json({ success: false, code: 409, message: 'Security notification event conflicts with an existing receipt', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    if (result.kind === 'retry') {
      res.status(503).json({
        success: false,
        code: 503,
        message: 'Security alert email is temporarily unavailable',
        data: { reason: 'AUTH_EMAIL_UNAVAILABLE' },
        trace_id: traceId,
      } satisfies ApiResponse<{ reason: AuthEmailFailureReason }>);
      return;
    }
    if (result.kind === 'unavailable') {
      res.status(503).json({ success: false, code: 503, message: 'Security notification unavailable', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    res.status(201).json({
      success: true,
      code: 201,
      message: 'Security notification recorded',
      data: { notificationId: result.notificationId, emailDelivery: result.emailDelivery },
      trace_id: traceId,
    } satisfies ApiResponse<{ notificationId: string; emailDelivery: 'SENT' | 'SIMULATED' | 'UNKNOWN' | 'FAILED' }>);
  }
  @Post('internal/notification/notifications')
  @UseGuards(InternalGuard)
  @InternalScopes('notification:write')
  async createInternalNotification(@Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const body = req.body;
    const internalCaller = String((req as Request & { internalCaller?: string }).internalCaller || '').trim();
    if (isRecord(body) && (
      Object.hasOwn(body, 'securityEventType')
      || Object.hasOwn(body, 'recipientEmailSnapshot')
      || (isRecord(body.metadata) && (Object.hasOwn(body.metadata, 'securityEventType') || Object.hasOwn(body.metadata, 'recipientEmailSnapshot')))
    )) {
      await this.respondAuthSecurityNotification(body, internalCaller, traceId, res);
      return;
    }

    try {
      const result = await this.notifications.createInternal(body, internalCaller, traceId);
      if (!result.ok) {
        res.status(result.code).json({
          success: false,
          code: result.code,
          message: result.message,
          data: result.data ?? null,
          trace_id: traceId,
        } satisfies ApiResponse<{ reason: string }>);
        return;
      }
      res.status(201).json({
        success: true,
        code: 201,
        message: 'Notification created',
        data: result.notification,
        trace_id: traceId,
      } satisfies ApiResponse<typeof result.notification>);
    } catch {
      logger.error({ errorCode: 'NOTIFICATION_WRITE_FAILED', traceId }, 'createInternalNotification failed');
      res.status(500).json({
        success: false,
        code: 500,
        message: 'Internal error',
        data: null,
        trace_id: traceId,
      } satisfies ApiResponse<null>);
    }
  }

  @Post('internal/notification/creator-learning-reminders')
  @UseGuards(InternalGuard)
  @InternalScopes('notification:reminder:write')
  async createCreatorLearningReminder(@Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const internalCaller = String((req as Request & { internalCaller?: string }).internalCaller || '').trim();
    const body = req.body;
    if (internalCaller !== 'learning-service') {
      res.status(403).json({ success: false, code: 403, message: 'Yêu cầu chưa được chấp nhận.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    if (!isRecord(body)
      || Object.keys(body).length !== 6
      || !hasOnlyKeys(body, ['commandId', 'creatorId', 'learnerId', 'courseId', 'title', 'body'])
      || typeof body.commandId !== 'string'
      || !hasMatchingOptionalIdempotencyKey(req, body.commandId)) {
      res.status(400).json({ success: false, code: 400, message: 'Thông tin lời nhắc chưa hợp lệ.', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }

    try {
      const result = await this.notifications.createCreatorLearningReminder(body, internalCaller, traceId);
      res.status(200).json({
        success: true,
        code: 200,
        message: 'Đã xử lý yêu cầu nhắc học.',
        data: result,
        trace_id: traceId,
      } satisfies ApiResponse<typeof result>);
    } catch (error) {
      if (error instanceof CreatorLearningReminderError) {
        logger.warn({ errorCode: error.code, traceId }, 'Creator learning reminder command was not accepted');
        res.status(error.statusCode).json({
          success: false,
          code: error.statusCode,
          message: error.message,
          data: { reason: error.code },
          trace_id: traceId,
        } satisfies ApiResponse<{ reason: string }>);
        return;
      }
      logger.error({ errorCode: 'CREATOR_LEARNING_REMINDER_WRITE_FAILED', traceId }, 'Creator learning reminder could not be stored');
      res.status(503).json({
        success: false,
        code: 503,
        message: 'Chưa gửi được lời nhắc học. Vui lòng thử lại.',
        data: null,
        trace_id: traceId,
      } satisfies ApiResponse<null>);
    }
  }
  @Post('internal/notification/auth-security/cleanup')
  @UseGuards(InternalGuard)
  @InternalScopes('notification:security:deliver')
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
      const deletedCount = await this.notifications.cleanupAuthSecurityNotifications();
      res.status(200).json({
        success: true,
        code: 200,
        message: 'Auth security notification retention applied',
        data: { deletedCount },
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

  @Post('internal/notification/email-verification')
  @UseGuards(InternalGuard)
  @InternalScopes('notification:security:deliver')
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
      const delivery = await this.emailDelivery.sendAuthEmail({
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

  @Post('internal/notification/creator-invitation')
  @UseGuards(InternalGuard)
  @InternalScopes('notification:security:deliver')
  async sendCreatorInvitation(@Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const internalCaller = (req as Request & { internalCaller?: string }).internalCaller;
    const body = req.body;
    const idempotencyKey = readAuthIdempotencyKey(req);
    if (internalCaller !== 'auth-service') {
      res.status(403).json({ success: false, code: 403, message: 'Forbidden', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }
    if (!isRecord(body) || !hasOnlyKeys(body, ['email', 'requestId', 'code', 'otp', 'expiresInDays'])
      || !normalizeEmail(body.email) || typeof body.requestId !== 'string'
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.requestId)
      || typeof body.code !== 'string' || !/^[a-f0-9]{64}$/i.test(body.code)
      || typeof body.otp !== 'string' || !/^\d{6}$/.test(body.otp)
      || body.expiresInDays !== 7 || !idempotencyKey
      || !new RegExp(`^creator-invitation/${body.requestId}/[1-9][0-9]*$`).test(idempotencyKey)) {
      res.status(400).json({ success: false, code: 400, message: 'Invalid Creator invitation payload', data: null, trace_id: traceId } satisfies ApiResponse<null>);
      return;
    }

    try {
      const invitationUrl = buildCreatorInvitationUrl(body.requestId);
      const delivery = await this.emailDelivery.sendCreatorInvitationEmail({
        to: normalizeEmail(body.email)!,
        ...getCreatorInvitationTemplate(invitationUrl, body.code, body.otp, 7),
        idempotencyKey,
      });
      respondAuthEmailAccepted(res, traceId, delivery);
    } catch (error) {
      const reason = authEmailFailureReason(error);
      logger.error({ reason, traceId }, 'Creator invitation delivery failed');
      res.status(503).json({ success: false, code: 503, message: 'Authentication email delivery unavailable', data: { reason }, trace_id: traceId } satisfies ApiResponse<{ reason: AuthEmailFailureReason }>);
    }
  }

  @Post('internal/notification/password-reset-email')
  @UseGuards(InternalGuard)
  @InternalScopes('notification:security:deliver')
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
      const delivery = await this.emailDelivery.sendAuthEmail({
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
