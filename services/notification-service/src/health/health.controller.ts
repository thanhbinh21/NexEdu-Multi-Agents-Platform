import { Controller, Get, Req, Res, HttpStatus } from '@nestjs/common';
import type { Request } from 'express';
import type { Response } from 'express';
import type { ApiResponse } from '@lms/types';
import { PrismaService } from '../prisma/prisma.service.js';
import { DrainTracker } from '@lms/nestjs-common';

@Controller()
export class HealthController {
  constructor(private readonly prisma: PrismaService, private readonly drain: DrainTracker) {}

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
      res.status(HttpStatus.OK).json({
        success: true,
        code: HttpStatus.OK,
        message: 'Ready',
        data: { service: 'notification-service', ready: true },
        trace_id: traceId,
      } satisfies ApiResponse<{ service: string; ready: boolean }>);
    } catch {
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
