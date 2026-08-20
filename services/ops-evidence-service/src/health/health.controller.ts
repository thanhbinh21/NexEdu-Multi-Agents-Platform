import { Controller, Get, Req } from '@nestjs/common';
import type { ApiResponse } from '@lms/types';
import type { Request } from 'express';

@Controller()
export class HealthController {
  @Get(['health', 'livez', 'readyz'])
  health(@Req() request: Request): ApiResponse<{ service: string }> {
    return {
      success: true,
      code: 200,
      message: 'OK',
      data: { service: 'ops-evidence-service' },
      trace_id: typeof request.headers['x-trace-id'] === 'string' ? request.headers['x-trace-id'] : '',
    };
  }
}
