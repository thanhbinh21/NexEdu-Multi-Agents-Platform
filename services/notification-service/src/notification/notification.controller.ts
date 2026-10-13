import { Controller, Get, Post, Req, Res, UseGuards, Param } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ApiResponse } from '@lms/types';
import { withRetry } from '@lms/db-prisma';
import { logger } from '@lms/logger';
import { AdminGuard, AuthGuard, canonicalRole, InternalGuard, InternalScopes } from '@lms/nestjs-common';
import { PrismaService } from '../prisma/prisma.service.js';
import { getPasswordResetTemplate, sendEmail } from '../lib/mailer.js';
import { NotificationEventsService } from './notification-events.service.js';
import { getUserData, getUserStatus } from '../lib/user.js';

const ALLOWED_INTERNAL_TYPES = new Set([
  'PAYMENT_SUCCESS',
  'ENROLLMENT_CREATED',
  'COURSE_COMPLETED',
  'LESSON_COMPLETED',
  'SYSTEM',
  'CREATOR_APPLICATION',
  'CREATOR_CREDENTIAL',
  'EARNING_AVAILABLE',
  'PAYOUT_UPDATED',
  'SUPPORT_CASE_UPDATED',
  'MODERATION_DECISION',
]);

const DURABLE_TYPES = new Set([
  'CREATOR_APPLICATION',
  'CREATOR_CREDENTIAL',
  'EARNING_AVAILABLE',
  'PAYOUT_UPDATED',
  'SUPPORT_CASE_UPDATED',
  'MODERATION_DECISION',
]);
const DURABLE_SOURCE_SERVICES = new Set(['auth-service', 'payment-service', 'course-service', 'learning-service']);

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
  constructor(private readonly prisma: PrismaService, private readonly events: NotificationEventsService) {}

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
      logger.error({ error, traceId, topic: replay.topic }, 'Internal Notification Service DLQ replay failed');
      const invalid = error instanceof Error && (error.message.startsWith('Invalid ') || error.message.startsWith('No notification handler'));
      const code = invalid ? 400 : 500;
      res.status(code).json({ success: false, code, message: invalid ? error.message : 'Notification Service DLQ replay failed', data: null, trace_id: traceId } satisfies ApiResponse<null>);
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
      const items = hasMore ? notifications.slice(0, limit) : notifications;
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
    } catch (err) {
      logger.error({ err, userId, traceId }, 'listMyNotifications failed');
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
    } catch (err) {
      logger.error({ err, userId, traceId, id }, 'markAsRead failed');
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
    } catch (err) {
      logger.error({ err, userId, traceId }, 'markAllAsRead failed');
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
      const where: Record<string, unknown> = {};
      if (type) where.type = type;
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
    } catch (err) {
      logger.error({ err, traceId }, 'listAdminNotifications failed');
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
    const internalCaller = String((req as Request & { internalCaller?: string }).internalCaller || '').trim();
    if (!body.userId || !body.title || !body.body || !ALLOWED_INTERNAL_TYPES.has(type)) {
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
        res.status(403).json({ success: false, code: 403, message: 'Notification recipient could not be verified', data: null, trace_id: traceId } satisfies ApiResponse<null>);
        return;
      }
      if (body.recipientRole && canonicalRole(recipient.role) !== canonicalRole(body.recipientRole)) {
        res.status(403).json({ success: false, code: 403, message: 'Notification recipient role is not allowed', data: null, trace_id: traceId } satisfies ApiResponse<null>);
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
              title: body.title!,
              body: body.body!,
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
            title: body.title!,
            body: body.body!,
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
      logger.error({ err, traceId }, 'createInternalNotification failed');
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

  @Post('internal/password-reset-email')
  @UseGuards(InternalGuard)
  @InternalScopes('notification:write')
  async sendPasswordResetEmail(@Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const body = req.body as { email?: string; token?: string; expiresInMinutes?: number };
    const email = body.email?.trim().toLowerCase() || '';
    const expiresInMinutes = body.expiresInMinutes;

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || !/^[a-f0-9]{64}$/.test(body.token || '')
      || !Number.isInteger(expiresInMinutes)
      || (expiresInMinutes || 0) < 1
      || (expiresInMinutes || 0) > 60
    ) {
      const response: ApiResponse<null> = {
        success: false,
        code: 400,
        message: 'Invalid password reset email payload',
        data: null,
        trace_id: traceId,
      };
      res.status(400).json(response);
      return;
    }

    try {
      const webAppUrl = (process.env.WEB_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
      const resetUrl = `${webAppUrl}/reset-password?token=${encodeURIComponent(body.token!)}`;
      await sendEmail(
        email,
        'Đặt lại mật khẩu LMS',
        getPasswordResetTemplate(resetUrl, expiresInMinutes!),
      );

      const response: ApiResponse<null> = {
        success: true,
        code: 202,
        message: 'Password reset email accepted',
        data: null,
        trace_id: traceId,
      };
      res.status(202).json(response);
    } catch (err) {
      logger.error({ err, traceId }, 'sendPasswordResetEmail failed');
      const response: ApiResponse<null> = {
        success: false,
        code: 503,
        message: 'Password reset email delivery unavailable',
        data: null,
        trace_id: traceId,
      };
      res.status(503).json(response);
    }
  }
}
