import { Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ApiResponse } from '@lms/types';
import { withRetry } from '@lms/db-prisma';
import { logger } from '@lms/logger';
import { PrismaService } from '../prisma/prisma.service.js';
import { AdminGuard, AuthGuard, InternalGuard } from '../common/guards/request.guards.js';

const ALLOWED_INTERNAL_TYPES = new Set([
  'PAYMENT_SUCCESS',
  'ENROLLMENT_CREATED',
  'COURSE_COMPLETED',
  'LESSON_COMPLETED',
  'SYSTEM',
]);

@Controller()
export class NotificationController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(['health', 'livez', 'readyz'])
  health(@Res() res: Response): void {
    const response: ApiResponse<{ service: string }> = {
      success: true,
      code: 200,
      message: 'OK',
      data: { service: 'notification-service' },
      trace_id: '',
    };
    res.status(200).json(response);
  }

  @Get('api/my')
  @UseGuards(AuthGuard)
  async listMyNotifications(@Req() req: Request, @Res() res: Response): Promise<void> {
    const userId = res.locals.userId as string;
    const traceId = (req.headers['x-trace-id'] as string) || '';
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
    const userId = res.locals.userId as string;
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const id = req.params.id;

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
    const userId = res.locals.userId as string;
    const traceId = (req.headers['x-trace-id'] as string) || '';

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

  @Post('internal/notifications')
  @UseGuards(InternalGuard)
  async createInternalNotification(@Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    const body = req.body as {
      userId?: string;
      type?: string;
      title?: string;
      body?: string;
      metadata?: unknown;
      eventId?: string;
    };

    const type = body.type || 'SYSTEM';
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
}
