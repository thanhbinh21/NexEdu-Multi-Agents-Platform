import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';

@Controller()
export class HealthController {
  @Get(['health', 'livez', 'readyz'])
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
}
