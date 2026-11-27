import crypto from 'node:crypto';
import { Controller, Get, Post, Patch, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from '../common/http.js';
import type { ApiResponse } from '@lms/types';
import { logger } from '@lms/logger';
import { PrismaService } from '../infrastructure/database/prisma.service.js';
import { handlePrismaError } from '../lib/prisma-errors.js';
import { AuthGuard, RoleGuard, Roles, verifyAdminCapability } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';

@Controller('api/admin/failed-events')
@Roles('admin')
@UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
export class DlqController {
  constructor(private readonly prisma: PrismaService) {}

  /** GET /api/admin/failed-events */
  @Get()
  async listFailedEvents(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
      const skip = (page - 1) * limit;

      const status = req.query.status as string | undefined;
      const topic = req.query.topic as string | undefined;

      const where: Record<string, unknown> = {};
      if (status && ['PENDING', 'RETRIED', 'RESOLVED', 'IGNORED'].includes(status)) {
        where.status = status;
      }
      if (topic) where.topic = topic;

      const [events, total] = await Promise.all([
        this.prisma.failedEvent.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.failedEvent.count({ where }),
      ]);

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Failed events fetched',
        data: {
          events,
          pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'listFailedEvents');
    }
  }

  /** GET /api/admin/failed-events/stats */
  @Get('stats')
  async getFailedEventStats(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const [byStatus, byTopic] = await Promise.all([
        this.prisma.failedEvent.groupBy({ by: ['status'], _count: { id: true } }),
        this.prisma.failedEvent.groupBy({ by: ['topic'], _count: { id: true } }),
      ]);

      const statusMap: Record<string, number> = {};
      for (const group of byStatus) {
        statusMap[group.status] = group._count.id;
      }

      const topicMap: Record<string, number> = {};
      for (const group of byTopic) {
        topicMap[group.topic] = group._count.id;
      }

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Failed event stats fetched',
        data: { byStatus: statusMap, byTopic: topicMap },
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getFailedEventStats');
    }
  }

  /** GET /api/admin/failed-events/:id */
  @Get(':id')
  async getFailedEvent(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const { id } = req.params;

      const event = await this.prisma.failedEvent.findUnique({ where: { id } });
      if (!event) {
        const notFound: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Failed event not found',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: 'Failed event fetched',
        data: event,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'getFailedEvent');
    }
  }

  /** POST /api/admin/failed-events/:id/retry */
  @Post(':id/retry')
  async retryFailedEvent(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    try {
      const { id } = req.params;

      const event = await this.prisma.failedEvent.findUnique({ where: { id } });
      if (!event) {
        const notFound: ApiResponse<null> = {
          success: false,
          code: 404,
          message: 'Failed event not found',
          data: null,
          trace_id: traceId,
        };
        return res.status(404).json(notFound);
      }

      const response: ApiResponse<null> = {
        success: false,
        code: 409,
        message: 'Manual replay must run through Learning Service DLQ owner and the original consumer handler',
        data: null,
        trace_id: traceId,
      };
      return res.status(409).json(response);
    } catch (err) {
      logger.error({ err, eventId: req.params.id }, 'Failed to retry event');
      return handlePrismaError(err, res, traceId, 'retryFailedEvent');
    }
  }

  /** PATCH /api/admin/failed-events/:id/resolve */
  @Patch(':id/resolve')
  async resolveFailedEvent(@Req() req: Request, @Res() res: Response) {
    const traceId = (req.headers['x-trace-id'] as string) || crypto.randomUUID();
    const actorId = (req.headers['x-user-id'] as string) || (res.locals?.userId as string) || '';
    const cap = await verifyAdminCapability({ caller: 'catalog-service', userId: actorId, capability: 'ops.recovery', traceId });
    if (!cap.allowed) {
      return res.status(cap.code).json({ success: false, code: cap.code, message: cap.message, data: null, trace_id: traceId } satisfies ApiResponse<null>);
    }
    try {
      const { id } = req.params;
      const { status } = req.body as { status?: string };

      if (!status || !['RESOLVED', 'IGNORED'].includes(status)) {
        const bad: ApiResponse<null> = {
          success: false,
          code: 400,
          message: 'Invalid status. Must be RESOLVED or IGNORED',
          data: null,
          trace_id: traceId,
        };
        return res.status(400).json(bad);
      }

      const updated = await this.prisma.failedEvent.update({
        where: { id },
        data: { status: status as 'RESOLVED' | 'IGNORED' },
      });

      logger.info({ eventId: id, status }, 'Admin resolved failed event');

      const response: ApiResponse<unknown> = {
        success: true,
        code: 200,
        message: `Failed event marked as ${status}`,
        data: updated,
        trace_id: traceId,
      };
      return res.status(200).json(response);
    } catch (err) {
      return handlePrismaError(err, res, traceId, 'resolveFailedEvent');
    }
  }
}
