import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';

@Controller()
export class HealthController {
  @Get(['health', 'livez', 'readyz'])
  health(@Req() req: Request) {
    return {
      success: true,
      code: 200,
      message: 'OK',
      data: { service: 'ai-service' },
      trace_id: (req.headers['x-trace-id'] as string) || '',
    };
  }
}
