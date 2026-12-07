import { Controller, Get, Req, Res, HttpStatus } from '@nestjs/common';
import type { Request } from 'express';
import type { Response } from 'express';
import type { ApiResponse } from '@lms/types';
import { validatePlatformNotificationEnv } from '@lms/env-validator';
import { PrismaService } from '../prisma/prisma.service.js';
import { DrainTracker, recordServiceReadiness } from '@lms/nestjs-common';
import { NotificationEventsService } from '../notification/notification-events.service.js';
import { NotificationBroadcastService } from '../notification/notification-broadcast.service.js';

@Controller('notification')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly drain: DrainTracker,
    private readonly events: NotificationEventsService,
    private readonly broadcasts: NotificationBroadcastService,
  ) {}

  @Get(['health', 'livez'])
  health(@Req() req: Request, @Res() res: Response): void {
    const response: ApiResponse<{ service: string }> = {
      success: true,
      code: 200,
      message: 'OK',
      data: { service: 'notification-service' },
      trace_id: (req.headers['x-trace-id'] as string) || '',
    };
    res.status(200).json(response);
  }

  @Get('readyz')
  async ready(@Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    try {
      if (this.drain.isDraining()) throw new Error('SERVICE_DRAINING');
      await this.prisma.$queryRaw`SELECT 1`;
      validatePlatformNotificationEnv();
      if (!this.events.isReady() || !this.broadcasts.isReady()) throw new Error('NOTIFICATION_WORKER_NOT_READY');
      recordServiceReadiness(true, 'notification');
      res.status(HttpStatus.OK).json({
        success: true,
        code: HttpStatus.OK,
        message: 'Ready',
        data: { service: 'notification-service', ready: true },
        trace_id: traceId,
      } satisfies ApiResponse<{ service: string; ready: boolean }>);
    } catch {
      recordServiceReadiness(false, 'notification');
      res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        success: false,
        code: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Hiện chưa thể tiếp nhận yêu cầu. Vui lòng thử lại sau.',
        data: { service: 'notification-service', ready: false },
        trace_id: traceId,
      } satisfies ApiResponse<{ service: string; ready: boolean }>);
    }
  }
}

@Controller()
export class PlatformHealthController {
  constructor(private readonly prisma: PrismaService, private readonly drain: DrainTracker) {}

  @Get('livez')
  live(): ApiResponse<{ service: string; status: string }> {
    return {
      success: true, code: 200, message: 'OK', data: { service: 'platform-service', status: 'ok' }, trace_id: 'health-check',
    };
  }

  @Get('readyz')
  async ready(@Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    try {
      if (this.drain.isDraining()) throw new Error('SERVICE_DRAINING');
      await this.prisma.$queryRaw`SELECT 1`;
      recordServiceReadiness(true, 'readiness');
      res.status(HttpStatus.OK).json({
        success: true, code: HttpStatus.OK, message: 'Ready',
        data: { service: 'platform-service', ready: true }, trace_id: traceId,
      } satisfies ApiResponse<{ service: string; ready: boolean }>);
    } catch {
      recordServiceReadiness(false, 'readiness');
      res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        success: false, code: HttpStatus.SERVICE_UNAVAILABLE, message: 'Service is not ready',
        data: { service: 'platform-service', ready: false }, trace_id: traceId,
      } satisfies ApiResponse<{ service: string; ready: boolean }>);
    }
  }
}
