import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { ApiResponse } from '@lms/types';

@Controller()
export class HealthController {
  @Get(['health', 'livez', 'readyz', 'ai/health', 'ai/livez', 'ai/readyz'])
  health(@Req() req: Request): ApiResponse<{ service: string }> {
    return {
      success: true,
      code: 200,
      message: 'OK',
      data: { service: 'learning-service' },
      trace_id: (req.headers['x-trace-id'] as string) || '',
    };
  }
}
