import { Controller, Get, Param, Put, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import type { Request, Response } from '../common/http.js';
import { RoadmapProgressError, RoadmapProgressService } from './roadmap-progress.service.js';

function actorId(req: Request): string {
  const value = req.headers['x-user-id'];
  return req.user?.userId || (Array.isArray(value) ? value[0] : value) || '';
}
function traceId(req: Request): string {
  const value = req.headers['x-trace-id'];
  return Array.isArray(value) ? value[0] || '' : value || '';
}
function reply<T>(res: Response, trace: string, status: number, data: T | null, message: string): Response {
  const body: ApiResponse<T> = { success: status < 400, code: status, message, data, trace_id: trace };
  return res.status(status).json(body);
}

@Controller()
export class RoadmapProgressController {
  constructor(private readonly progress: RoadmapProgressService) {}

  @Get('api/roadmap-progress/:roadmapId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getProgress(@Param('roadmapId') roadmapId: string, @Query('catalogRevision') rawRevision: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const revision = rawRevision === undefined ? undefined : Number(rawRevision);
    if (revision !== undefined && (!Number.isSafeInteger(revision) || revision < 1)) return reply(res, traceId(req), 400, null, 'catalogRevision phải là số nguyên dương');
    return this.run(req, res, () => this.progress.getProgress(actorId(req), roadmapId, revision), 'Đã tải tiến độ lộ trình');
  }

  @Put('api/roadmap-progress/:roadmapId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async updateProgress(@Param('roadmapId') roadmapId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.progress.updateProgress(actorId(req), roadmapId, req.body), 'Đã lưu tiến độ lộ trình');
  }

  private async run<T>(req: Request, res: Response, operation: () => Promise<T>, message: string): Promise<Response> {
    try { return reply(res, traceId(req), 200, await operation(), message); }
    catch (error) {
      if (error instanceof RoadmapProgressError) return reply(res, traceId(req), error.statusCode, null, `${error.code}: ${error.message}`);
      return reply(res, traceId(req), 503, null, 'Tiến độ lộ trình hiện chưa khả dụng');
    }
  }
}
