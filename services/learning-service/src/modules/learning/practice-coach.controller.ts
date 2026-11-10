import crypto from 'node:crypto';
import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../common/auth/active-account.guard.js';
import type { ApiResponse, PracticeCoachHintResult, PracticeCoachBenchmarkReport, PracticeCoachRequestInput } from '@lms/types';
import { PracticeCoachError, PracticeCoachService } from './practice-coach.service.js';

function traceId(req: Request): string {
  const value = req.headers['x-trace-id'];
  return (Array.isArray(value) ? value[0] : value) || crypto.randomUUID();
}

function userId(req: Request): string {
  return (req as any).user?.userId || (req.headers['x-user-id'] as string) || '';
}

function role(req: Request): string {
  return String((req as any).user?.userRole || req.headers['x-user-role'] || '').toUpperCase();
}

function ok<T>(res: Response, trace: string, data: T, message = 'OK'): Response {
  const body: ApiResponse<T> = { success: true, code: 200, message, data, trace_id: trace };
  return res.status(200).json(body);
}

function fail(res: Response, trace: string, error: unknown): Response {
  const typed = error instanceof PracticeCoachError
    ? error
    : new PracticeCoachError(500, 'PRACTICE_COACH_FAILED', error instanceof Error ? error.message : 'Practice coach request failed');
  const body: ApiResponse<null> = { success: false, code: typed.status, message: typed.message, data: null, trace_id: trace };
  return res.status(typed.status).json(body);
}

@Controller()
export class PracticeCoachController {
  constructor(private readonly service: PracticeCoachService) {}

  @Post('api/practice-coach/hint')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getHint(
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response> {
    const trace = traceId(req);
    try {
      const actorId = userId(req);
      if (!actorId) {
        return fail(res, trace, new PracticeCoachError(401, 'UNAUTHORIZED', 'Authentication required'));
      }
      const data: PracticeCoachHintResult = await this.service.getHint(
        body as unknown as PracticeCoachRequestInput,
        { userId: actorId, role: role(req) },
      );
      return ok(res, trace, data, 'Practice coach hint generated');
    } catch (err) {
      return fail(res, trace, err);
    }
  }

  @Get('api/practice-coach/benchmark')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getBenchmark(
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response> {
    const trace = traceId(req);
    try {
      if (!userId(req)) {
        return fail(res, trace, new PracticeCoachError(401, 'UNAUTHORIZED', 'Authentication required'));
      }
      if (role(req) !== 'ADMIN') {
        return fail(res, trace, new PracticeCoachError(403, 'FORBIDDEN', 'Benchmark access requires ADMIN role'));
      }
      const report: PracticeCoachBenchmarkReport = await this.service.evaluateBenchmark();
      return ok(res, trace, report, 'Practice coach benchmark report generated');
    } catch (err) {
      return fail(res, trace, err);
    }
  }
}
