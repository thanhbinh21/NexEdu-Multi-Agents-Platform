import { BadRequestException, Controller, Delete, Get, Header, HttpException, NotFoundException, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard, InternalGuard, InternalScopes, RoleGuard, Roles } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import { CreatorLearningPathContractError, creatorPathThumbnailInputSchema } from '@lms/types';
import { z } from 'zod';
import { ActiveAccountGuard } from '../../../auth/active-account.guard.js';
import type { Request, Response } from '../../../common/http.js';
import { CreatorLearningPathService } from '../application/creator-learning-path.service.js';

function actor(req: Request) {
  const header = req.headers['x-user-id'];
  const roleHeader = req.headers['x-user-role'];
  const traceHeader = req.headers['x-trace-id'];
  return {
    id: req.user?.userId || (Array.isArray(header) ? header[0] : header) || '',
    role: req.user?.userRole || (Array.isArray(roleHeader) ? roleHeader[0] : roleHeader) || '',
    traceId: Array.isArray(traceHeader) ? traceHeader[0] || '' : traceHeader || '',
  };
}

function send<T>(res: Response, trace: string, status: number, data: T | null, message: string): Response {
  const body: ApiResponse<T> = { success: status < 400, code: status, message, data, trace_id: trace };
  return res.status(status).json(body);
}

function bodyObject(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('Request body must be an object');
  return value as Record<string, unknown>;
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) throw new BadRequestException(`${field} is required`);
  return value;
}

function commandInput(value: unknown) {
  const body = bodyObject(value);
  if (!Number.isSafeInteger(body.expectedRevision) || Number(body.expectedRevision) < 0) throw new BadRequestException('expectedRevision must be a non-negative integer');
  return { body, commandId: requiredText(body.commandId, 'commandId'), expectedRevision: Number(body.expectedRevision) };
}

@Controller()
export class CreatorLearningPathController {
  constructor(private readonly paths: CreatorLearningPathService) {}

  @Post('api/creator/learning-paths')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async create(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const { body, commandId, expectedRevision } = commandInput(req.body);
    if (!Object.prototype.hasOwnProperty.call(body, 'document')) throw new BadRequestException('document is required');
    return this.run(req, res, () => this.paths.create(actor(req), { commandId, expectedRevision, document: body.document }), 'Đã tạo bản nháp lộ trình Creator', 201);
  }

  @Get('api/creator/learning-paths')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async listOwner(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.paths.listOwner(actor(req)), 'Đã tải lộ trình Creator');
  }

  @Get('api/creator/learning-paths/references')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async listReferences(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.paths.listReferences(actor(req)), 'Đã tải Course và Item có thể tham chiếu');
  }

  @Get('api/creator/learning-paths/:pathId')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async getOwner(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.paths.getOwner(actor(req), pathId), 'Đã tải bản nháp lộ trình Creator');
  }

  @Post('api/creator/learning-paths/:pathId/thumbnail-suggestion')
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async generateThumbnail(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const parsed = creatorPathThumbnailInputSchema.safeParse(req.body);
    if (!parsed.success) throw new BadRequestException('Kiểm tra tên lộ trình và thử tạo ảnh lại.');
    return this.run(req, res, () => this.paths.generateThumbnail(actor(req), pathId, parsed.data), 'Đã tạo ảnh bìa');
  }

  @Post('api/creator/learning-paths/:pathId/draft-save')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async save(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const { body, commandId, expectedRevision } = commandInput(req.body);
    if (!Object.prototype.hasOwnProperty.call(body, 'document')) throw new BadRequestException('document is required');
    return this.run(req, res, () => this.paths.save(actor(req), pathId, { commandId, expectedRevision, document: body.document }), 'Đã lưu bản nháp lộ trình Creator');
  }

  @Post('api/creator/learning-paths/:pathId/submit')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async submit(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const { commandId, expectedRevision } = commandInput(req.body);
    return this.run(req, res, () => this.paths.submit(actor(req), pathId, { commandId, expectedRevision }), 'Đã gửi lộ trình để Admin xét duyệt');
  }

  @Post('api/creator/learning-paths/:pathId/publish')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async publish(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const { body, commandId, expectedRevision } = commandInput(req.body);
    const input = {
      commandId, expectedRevision,
      submissionId: requiredText(body.submissionId, 'submissionId'),
      expectedFingerprint: requiredText(body.expectedFingerprint, 'expectedFingerprint'),
    };
    return this.run(req, res, () => this.paths.publish(actor(req), pathId, input), 'Đã xuất bản lộ trình Creator');
  }

  @Delete('api/creator/learning-paths/:pathId')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async delete(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const { commandId, expectedRevision } = commandInput(req.body);
    return this.run(req, res, () => this.paths.delete(actor(req), pathId, { commandId, expectedRevision }), 'Creator path draft deleted');
  }

  @Post('api/creator/learning-paths/:pathId/archive')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async archive(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const { body, commandId, expectedRevision } = commandInput(req.body);
    return this.run(req, res, () => this.paths.archive(actor(req), pathId, { commandId, expectedRevision, reason: requiredText(body.reason, 'reason') }), 'Đã ẩn lộ trình Creator khỏi danh mục');
  }

  @Get('api/admin/creator-learning-paths')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async listReviewQueue(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.paths.listReviewQueue(), 'Đã tải hàng đợi duyệt lộ trình Creator');
  }

  @Get('api/admin/creator-learning-paths/submissions/:submissionId')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async getReviewSubmission(@Param('submissionId') submissionId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.paths.getReviewSubmission(submissionId), 'Đã tải bản gửi xét duyệt');
  }

  @Post('api/admin/creator-learning-paths/:pathId/review')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async review(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const { body, commandId, expectedRevision } = commandInput(req.body);
    if (!['APPROVE', 'REQUEST_CHANGES', 'REJECT'].includes(String(body.decision))) throw new BadRequestException('decision is invalid');
    const input = {
      commandId, expectedRevision,
      submissionId: requiredText(body.submissionId, 'submissionId'),
      expectedFingerprint: requiredText(body.expectedFingerprint, 'expectedFingerprint'),
      decision: body.decision as 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT',
      reason: requiredText(body.reason, 'reason'),
    };
    return this.run(req, res, () => this.paths.review(actor(req), pathId, input), 'Đã lưu kết quả xét duyệt');
  }

  @Get('api/creator-learning-paths')
  async listPublic(@Req() req: Request, @Res() res: Response, @Query('q') q?: string, @Query('limit') limit?: string, @Query('creatorId') creatorId?: string): Promise<Response> {
    const parsedLimit = limit === undefined ? undefined : Number(limit);
    if (parsedLimit !== undefined && !Number.isSafeInteger(parsedLimit)) throw new BadRequestException('limit must be an integer');
    if (creatorId !== undefined && !z.string().min(1).max(100).regex(/^[A-Za-z0-9_-]+$/).safeParse(creatorId).success) {
      throw new BadRequestException('creatorId is invalid');
    }
    return this.run(req, res, () => this.paths.listPublic({ q, limit: parsedLimit, creatorId }, actor(req).traceId), 'Đã tải lộ trình Creator công khai');
  }

  @Get('api/creator-learning-paths/:slug')
  async getPublic(@Param('slug') slug: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, async () => {
      const result = await this.paths.getPublic(slug, actor(req).traceId);
      if (!result) throw new NotFoundException('Creator path not found');
      return result;
    }, 'Đã tải lộ trình Creator');
  }

  @Get('internal/creator-learning-paths/:pathId/purchase-manifest')
  @UseGuards(InternalGuard)
  @InternalScopes('course:creator-path:manifest:read')
  async getPurchaseManifest(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.paths.getPurchaseManifest(pathId), 'Creator Path purchase manifest loaded');
  }

  @Get('internal/creator-learning-paths/:pathId/thumbnail-upload-authorization')
  @UseGuards(InternalGuard)
  async getThumbnailUploadAuthorization(
    @Param('pathId') pathId: string, @Query('creatorId') creatorId: string, @Req() req: Request, @Res() res: Response,
  ): Promise<Response> {
    if (typeof creatorId !== 'string' || creatorId.trim().length === 0 || creatorId.length > 255) {
      throw new BadRequestException('Creator Path owner is required.');
    }
    return this.run(req, res, () => this.paths.getThumbnailUploadAuthorization(pathId, creatorId), 'Creator Path upload authorization loaded');
  }

  private async run<T>(req: Request, res: Response, operation: () => Promise<T>, message: string, successStatus = 200): Promise<Response> {
    try { return send(res, actor(req).traceId, successStatus, await operation(), message); }
    catch (error) {
      if (error instanceof CreatorLearningPathContractError) {
        return send(res, actor(req).traceId, 400, null, error.message);
      }
      if (error instanceof HttpException) {
        const status = error.getStatus();
        const response = error.getResponse();
        const detail = typeof response === 'string' ? response : (response as { message?: string }).message;
        return send(res, actor(req).traceId, status, null, Array.isArray(detail) ? detail.join('; ') : detail || 'Request failed');
      }
      return send(res, actor(req).traceId, 503, null, 'Creator path service is temporarily unavailable');
    }
  }
}
