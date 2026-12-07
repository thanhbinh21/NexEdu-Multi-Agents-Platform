import { Controller, Get, Req, Res, HttpStatus } from '@nestjs/common';
import type { Request } from '../common/http.js';
import type { Response } from 'express';
import type { ApiResponse } from '@lms/types';
import { PrismaService } from '../infrastructure/database/prisma.service.js';
import { DrainTracker, recordServiceReadiness } from '@lms/nestjs-common';

@Controller()
export class HealthController {
  constructor(private readonly prisma: PrismaService, private readonly drain: DrainTracker) {}

  @Get(['health', 'livez'])
  health(@Req() req: Request): ApiResponse<{ service: string }> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    return {
      success: true,
      code: 200,
      message: 'OK',
      data: { service: 'course-service' },
      trace_id: traceId,
    };
  }

  @Get('readyz')
  async ready(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<ApiResponse<{ service: string; ready: boolean }>> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    try {
      if (this.drain.isDraining()) throw new Error('SERVICE_DRAINING');
      await this.prisma.$queryRaw`SELECT 1`;
      recordServiceReadiness(true);
      res.status(HttpStatus.OK);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Ready',
        data: { service: 'course-service', ready: true },
        trace_id: traceId,
      };
    } catch {
      recordServiceReadiness(false);
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
      return {
        success: false,
        code: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Hiện chưa thể tiếp nhận yêu cầu. Vui lòng thử lại sau.',
        data: { service: 'course-service', ready: false },
        trace_id: traceId,
      };
    }
  }
}
