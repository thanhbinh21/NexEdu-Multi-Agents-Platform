import { Controller, Get, Req, Res, HttpStatus } from '@nestjs/common';
import type { Request } from 'express';
import type { Response } from 'express';
import type { ApiResponse } from '@lms/types';
import { recordServiceReadiness } from '@lms/nestjs-common';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get(['health', 'livez'])
  health(@Req() req: Request, @Res() res: Response): void {
    const response: ApiResponse<{ service: string }> = {
      success: true,
      code: 200,
      message: 'OK',
      data: { service: 'payment-service' },
      trace_id: (req.headers['x-trace-id'] as string) || '',
    };
    res.status(200).json(response);
  }

  @Get('readyz')
  async ready(@Req() req: Request, @Res() res: Response): Promise<void> {
    const traceId = (req.headers['x-trace-id'] as string) || '';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      recordServiceReadiness(true);
      res.status(HttpStatus.OK).json({
        success: true,
        code: HttpStatus.OK,
        message: 'Ready',
        data: { service: 'payment-service', ready: true },
        trace_id: traceId,
      } satisfies ApiResponse<{ service: string; ready: boolean }>);
    } catch {
      recordServiceReadiness(false);
      res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        success: false,
        code: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Payment database is not ready',
        data: { service: 'payment-service', ready: false },
        trace_id: traceId,
      } satisfies ApiResponse<{ service: string; ready: boolean }>);
    }
  }
}
