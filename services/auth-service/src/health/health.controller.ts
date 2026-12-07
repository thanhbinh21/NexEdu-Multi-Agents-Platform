import { Controller, Get, Req, Res, HttpStatus } from '@nestjs/common';
import type { Request } from 'express';
import type { Response } from 'express';
import type { ApiResponse } from '@lms/types';
import { recordServiceReadiness } from '@lms/nestjs-common';
import { PrismaService } from '../prisma/prisma.service';
import { isAuthRateLimiterReady } from '../auth/auth-rate-limit';

@Controller()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(['health', 'livez'])
  health(@Req() req: Request) {
    return {
      success: true,
      code: 200,
      message: 'Auth Service is healthy',
      data: {
        service: 'auth-service',
        status: 'ok',
        timestamp: new Date().toISOString(),
      },
      trace_id: (req.headers['x-trace-id'] as string) || 'health-check',
    };
  }

  @Get('readyz')
  async ready(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<ApiResponse<{ service: string; ready: boolean }>> {
    const traceId = (req.headers['x-trace-id'] as string) || 'health-check';
    try {
      const [, limiterReady] = await Promise.all([this.prisma.$queryRaw`SELECT 1`, isAuthRateLimiterReady()]);
      if (!limiterReady) throw new Error('Auth rate limiter is not ready');
      res.status(HttpStatus.OK);
      recordServiceReadiness(true);
      return {
        success: true,
        code: HttpStatus.OK,
        message: 'Ready',
        data: { service: 'auth-service', ready: true },
        trace_id: traceId,
      };
    } catch {
      recordServiceReadiness(false);
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
      return {
        success: false,
        code: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Auth database or rate limiter is not ready',
        data: { service: 'auth-service', ready: false },
        trace_id: traceId,
      };
    }
  }
}
