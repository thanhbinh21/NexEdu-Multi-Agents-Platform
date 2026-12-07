import { Controller, Get, Req, Res, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ApiResponse } from '@lms/types';
import { recordServiceReadiness } from '@lms/nestjs-common';
import { PrismaService } from '../../prisma/prisma.service.js';

@Controller()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(['health', 'healthz', 'livez', 'ai/health', 'ai/livez'])
  health(@Req() req: Request): ApiResponse<{ service: string }> {
    return {
      success: true,
      code: 200,
      message: 'OK',
      data: { service: 'learning-service' },
      trace_id: (req.headers['x-trace-id'] as string) || '',
    };
  }

  @Get(['readyz', 'ai/readyz'])
  async ready(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<ApiResponse<{ service: string; ready: boolean }>> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      recordServiceReadiness(true);
      res.status(HttpStatus.OK);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Ready',
        data: { service: 'learning-service', ready: true },
        trace_id: traceId,
      };
    } catch {
      recordServiceReadiness(false);
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
      return {
        success: false,
        code: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Learning database is not ready',
        data: { service: 'learning-service', ready: false },
        trace_id: traceId,
      };
    }
  }
}
