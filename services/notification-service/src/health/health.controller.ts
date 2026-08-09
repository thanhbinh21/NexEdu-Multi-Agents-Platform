import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { ApiResponse } from '@lms/types';

@Controller()
export class HealthController {
  @Get(['health', 'livez', 'readyz'])
  health(@Res() res: Response): void {
    const response: ApiResponse<{ service: string }> = {
      success: true,
      code: 200,
      message: 'OK',
      data: { service: 'notification-service' },
      trace_id: '',
    };
    res.status(200).json(response);
  }
}
