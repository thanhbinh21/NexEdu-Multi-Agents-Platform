import { Controller, Get, Param, Post, Put, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard, Roles, ServicePurpose, ServiceScopes, ServiceTokenGuard } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import { ActiveAccountGuard } from '../../../auth/active-account.guard.js';
import type { Request, Response } from '../../../common/http.js';
import { RoadmapError, RoadmapService } from '../application/roadmap.service.js';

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
function object(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
@Controller()
export class RoadmapController {
  constructor(private readonly roadmaps: RoadmapService) {}

  @Get('api/public/roadmaps/summaries')
  async listPublicSummaries(
    @Query('kind') kind: string,
    @Query('q') q: string,
    @Query('page') page: string,
    @Query('limit') limit: string,
    @Query('featured') featured: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response> {
    return this.run(
      req,
      res,
      () => this.roadmaps.listPublicSummaries({
        kind: kind || undefined,
        q: q || undefined,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        featured: featured === 'true' ? true : featured === 'false' ? false : undefined,
      }),
      'Đã tải danh sách tóm tắt lộ trình',
    );
  }

  @Get('api/public/roadmaps')
  async listPublic(@Query('kind') kind: string, @Query('q') q: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.roadmaps.listPublic({ kind: kind || undefined, q: q || undefined }), 'Đã tải danh sách lộ trình');
  }

  @Get('api/public/roadmaps/:slug')
  async getPublic(@Param('slug') slug: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, async () => {
      const result = await this.roadmaps.getPublic(slug);
      if (!result) throw new RoadmapError('ROADMAP_NOT_FOUND', 404, 'Không tìm thấy lộ trình');
      return result;
    }, 'Đã tải lộ trình');
  }

  @Get('api/public/roadmap-items/:id')
  async getItemPublic(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, async () => {
      const result = await this.roadmaps.getPublicItem(id);
      if (!result) throw new RoadmapError('ITEM_NOT_FOUND', 404, 'Không tìm thấy nội dung trong lộ trình');
      return result;
    }, 'Đã tải nội dung trong lộ trình');
  }

  @Get('api/admin/roadmaps/state')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async getState(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.roadmaps.getAdminState(), 'Đã tải bản nháp lộ trình');
  }

  @Put('api/admin/roadmaps/draft')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async replaceDraft(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = object(req.body);
    if (!body || !Number.isSafeInteger(body.expectedRevision) || !('dataset' in body)) return reply(res, traceId(req), 400, null, 'Thông tin bản nháp không hợp lệ');
    return this.run(req, res, () => this.roadmaps.replaceDraft(actorId(req), body.dataset, body.expectedRevision as number), 'Đã lưu bản nháp lộ trình');
  }

  @Post('api/admin/roadmaps/review')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async review(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = object(req.body);
    if (!body || !Number.isSafeInteger(body.expectedRevision) || typeof body.note !== 'string') return reply(res, traceId(req), 400, null, 'Thông tin kiểm duyệt không hợp lệ');
    return this.run(req, res, () => this.roadmaps.review(actorId(req), body.expectedRevision as number, body.note as string), 'Đã ghi nhận kết quả kiểm duyệt lộ trình');
  }

  @Post('api/admin/roadmaps/publish')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async publish(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = object(req.body);
    if (!body || !Number.isSafeInteger(body.expectedRevision)) return reply(res, traceId(req), 400, null, 'Thông tin xuất bản không hợp lệ');
    return this.run(req, res, () => this.roadmaps.publish(actorId(req), body.expectedRevision as number), 'Đã xuất bản danh mục lộ trình');
  }

  @Get('internal/roadmaps/snapshot')
  @UseGuards(InternalGuard)
  async internalSnapshot(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.roadmaps.getInternalSnapshot(), 'Đã tải dữ liệu lộ trình');
  }

  @Get('internal/roadmaps/agent-snapshot')
  @UseGuards(ServiceTokenGuard)
  @ServiceScopes('course:agent-public:read')
  @ServicePurpose('course-agent-snapshot')
  async internalAgentSnapshot(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.roadmaps.getAgentPublicSnapshot(), 'Đã tải danh mục công khai cho Agent');
  }

  private async run<T>(req: Request, res: Response, operation: () => Promise<T>, message: string): Promise<Response> {
    try { return reply(res, traceId(req), 200, await operation(), message); }
    catch (error) {
      if (error instanceof RoadmapError) return reply(res, traceId(req), error.statusCode, null, error.message);
      return reply(res, traceId(req), 503, null, 'Danh mục lộ trình hiện chưa khả dụng');
    }
  }
}
