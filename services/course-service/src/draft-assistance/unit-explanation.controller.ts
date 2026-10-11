import crypto from 'node:crypto';
import { Body, Controller, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { ApiResponse } from '@lms/types';
import { AuthGuard, RoleGuard, Roles } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import type { Request, Response } from '../common/http.js';
import { UnitExplanationError, UnitExplanationService } from './unit-explanation.service.js';

function traceId(req: Request): string {
  const value = req.headers['x-trace-id'];
  return (Array.isArray(value) ? value[0] : value) || crypto.randomUUID();
}

function header(req: Request, name: string): string {
  const value = req.headers[name];
  return (Array.isArray(value) ? value[0] : value) || '';
}

function actor(req: Request) {
  return {
    userId: req.user?.userId || header(req, 'x-user-id'),
    role: String(req.user?.userRole || header(req, 'x-user-role')).toUpperCase(),
  };
}

function success<T>(res: Response, trace: string, data: T): Response {
  const body: ApiResponse<T> = {
    success: true,
    code: 200,
    message: 'Unit assistance loaded',
    data,
    trace_id: trace,
  };
  return res.status(200).json(body);
}

function failure(res: Response, trace: string, error: unknown): Response {
  const typed = error instanceof UnitExplanationError
    ? error
    : new UnitExplanationError(500, 'UNIT_ASSISTANCE_FAILED', 'Unit assistance request failed');
  const body: ApiResponse<null> = {
    success: false,
    code: typed.status,
    message: typed.message,
    data: null,
    trace_id: trace,
  };
  return res.status(typed.status).json(body);
}

@Controller()
@UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
@Roles('LEARNER', 'STUDENT')
export class UnitExplanationController {
  constructor(private readonly service: UnitExplanationService) {}

  @Post('api/learning-units/:unitId/assistance')
  async assist(
    @Param('unitId') unitId: string,
    @Body() body: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response> {
    try {
      const result = await this.service.assist(unitId, body, actor(req));
      return success(res, traceId(req), result);
    } catch (error) {
      return failure(res, traceId(req), error);
    }
  }
}
