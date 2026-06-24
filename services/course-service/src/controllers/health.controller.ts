import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from '../common/http.js';
import type { ApiResponse } from '@lms/types';

@Controller()
export class HealthController {
  @Get(['health', 'livez', 'readyz'])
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
}
