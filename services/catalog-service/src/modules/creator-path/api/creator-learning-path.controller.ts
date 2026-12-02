import { BadRequestException, Controller, Delete, ForbiddenException, Get, Header, HttpException, NotFoundException, Param, Patch, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard, InternalGuard, InternalScopes, RoleGuard, Roles } from '@lms/nestjs-common';
import type {
  ApiResponse,
  CreatorLearningPathQaConfigurationInput,
  CreatorLearningPathPublicCardPageDto,
  CreatorLearningPathPublicDto,
  CreatorLearningPathAdminModerationInput,
  CreatorPathFeedbackReplyInput,
  CreatorPathFeedbackResolveInput,
  CreatorPathFeedbackThreadCreateInput,
  CreatorPathFeedbackStatus,
} from '@lms/types';
import { CreatorLearningPathContractError, creatorPathThumbnailInputSchema } from '@lms/types';
import { z } from 'zod';
import { ActiveAccountGuard } from '../../../auth/active-account.guard.js';
import type { Request, Response } from '../../../common/http.js';
import { CreatorLearningPathService } from '../application/creator-learning-path.service.js';
import { CreatorPathGovernanceService } from '../application/creator-path-governance.service.js';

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

function queryText(req: Request, key: string): string | undefined {
  const value = req.query[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new BadRequestException('Bộ lọc không hợp lệ.');
  return value;
}

function queryInteger(req: Request, key: string): number | undefined {
  const value = queryText(req, key);
  if (value === undefined || value.trim() === '') return undefined;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new BadRequestException('Bộ lọc trang không hợp lệ.');
  return parsed;
}

function headerText(req: Request, key: string): string {
  const value = req.headers[key];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

function queryDate(req: Request, key: string, exclusiveEnd = false): Date | undefined {
  const value = queryText(req, key);
  if (value === undefined || value === '') return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) throw new BadRequestException('Ngày lọc không hợp lệ.');
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new BadRequestException('Ngày lọc không hợp lệ.');
  if (exclusiveEnd) date.setUTCDate(date.getUTCDate() + 1);
  return date;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function feedbackStatus(value: string | undefined): CreatorPathFeedbackStatus | undefined {
  if (value === undefined || value === '') return undefined;
  if (['WAITING_CREATOR', 'WAITING_ADMIN', 'RESOLVED'].includes(value)) return value as CreatorPathFeedbackStatus;
  throw new BadRequestException('Bộ lọc trạng thái góp ý không hợp lệ.');
}

@Controller()
export class CreatorLearningPathController {
  constructor(private readonly paths: CreatorLearningPathService, private readonly governance: CreatorPathGovernanceService) {}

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

  @Patch('api/creator/learning-paths/:pathId/qa-configuration')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async updateQaConfiguration(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = bodyObject(req.body);
    if (!Number.isSafeInteger(body.expectedQaConfigurationRevision)
      || Number(body.expectedQaConfigurationRevision) < 0
      || Number(body.expectedQaConfigurationRevision) > 2_147_483_647) {
      throw new BadRequestException('Phiên bản cài đặt hỏi đáp không hợp lệ.');
    }
    if (body.enabled !== null && typeof body.enabled !== 'boolean') {
      throw new BadRequestException('Cài đặt hỏi đáp không hợp lệ.');
    }
    const input: CreatorLearningPathQaConfigurationInput = {
      commandId: requiredText(body.commandId, 'commandId'),
      expectedQaConfigurationRevision: Number(body.expectedQaConfigurationRevision),
      enabled: body.enabled as boolean | null,
    };
    return this.run(req, res, () => this.paths.updateQaConfiguration(actor(req), pathId, input), 'Đã cập nhật cài đặt hỏi đáp cho lộ trình');
  }

  @Get('api/creator/learning-paths/:pathId/feedback-threads')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async listCreatorFeedbackThreads(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.governance.listCreatorFeedbackThreads(actor(req), pathId), 'Đã tải góp ý riêng cho lộ trình');
  }

  @Post('api/creator/learning-paths/:pathId/feedback-threads/:threadId/messages')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async replyToFeedbackThread(
    @Param('pathId') pathId: string, @Param('threadId') threadId: string, @Req() req: Request, @Res() res: Response,
  ): Promise<Response> {
    const body = bodyObject(req.body);
    if (body.reportUpdated !== undefined && typeof body.reportUpdated !== 'boolean') throw new BadRequestException('Trạng thái cập nhật báo cáo không hợp lệ.');
    if (body.updatedPublicRevision !== undefined && (!Number.isSafeInteger(body.updatedPublicRevision) || Number(body.updatedPublicRevision) < 0)) {
      throw new BadRequestException('Phiên bản cập nhật không hợp lệ.');
    }
    const input: CreatorPathFeedbackReplyInput = {
      commandId: requiredText(body.commandId, 'commandId'),
      message: requiredText(body.message, 'message'),
      ...(body.reportUpdated !== undefined ? { reportUpdated: body.reportUpdated as boolean } : {}),
      ...(body.updatedPublicRevision !== undefined ? { updatedPublicRevision: Number(body.updatedPublicRevision) } : {}),
    };
    return this.run(req, res, () => this.governance.replyToFeedbackThread(actor(req), pathId, threadId, input), 'Đã gửi phản hồi riêng');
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
    void pathId;
    return send(res, actor(req).traceId, 410, null, 'Lộ trình Creator hiện được xuất bản trực tiếp sau khi hoàn tất kiểm tra.');
  }

  @Post('api/creator/learning-paths/:pathId/publish')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async publish(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const { body, commandId, expectedRevision } = commandInput(req.body);
    const input = {
      commandId, expectedRevision,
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
    const status = queryText(req, 'status');
    const allowedStatuses = ['DRAFT', 'SUBMITTED', 'CHANGES_REQUESTED', 'REJECTED', 'APPROVED', 'PUBLISHED', 'ARCHIVED'];
    if (status && !allowedStatuses.includes(status)) throw new BadRequestException('Bộ lọc trạng thái lộ trình không hợp lệ.');
    const moderationStatusValue = queryText(req, 'moderationStatus');
    if (moderationStatusValue && !['VISIBLE', 'HIDDEN'].includes(moderationStatusValue)) throw new BadRequestException('Bộ lọc kiểm duyệt không hợp lệ.');
    const publishedFrom = queryDate(req, 'publishedFrom');
    const publishedToExclusive = queryDate(req, 'publishedTo', true);
    if (publishedFrom && publishedToExclusive && publishedFrom >= publishedToExclusive) throw new BadRequestException('Khoảng ngày xuất bản không hợp lệ.');
    return this.run(req, res, () => this.governance.listAdminPaths(actor(req), {
      page: queryInteger(req, 'page'), limit: queryInteger(req, 'limit'), status,
      moderationStatus: moderationStatusValue as 'VISIBLE' | 'HIDDEN' | undefined,
      feedbackStatus: feedbackStatus(queryText(req, 'feedbackStatus')),
      search: queryText(req, 'search'), publishedFrom, publishedToExclusive,
    }, actor(req).traceId), 'Đã tải danh sách lộ trình Creator');
  }

  @Get('api/admin/creator-learning-paths/:pathId')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async getAdminPathDetail(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.governance.getAdminPathDetail(actor(req), pathId, actor(req).traceId), 'Đã tải thông tin lộ trình Creator');
  }

  @Patch('api/admin/creator-learning-paths/:pathId/moderation')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async moderatePath(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = bodyObject(req.body);
    if (!Number.isSafeInteger(body.expectedModerationVersion) || Number(body.expectedModerationVersion) < 0) {
      throw new BadRequestException('Phiên bản kiểm duyệt không hợp lệ.');
    }
    if (body.action !== 'HIDE' && body.action !== 'UNHIDE') throw new BadRequestException('Thao tác kiểm duyệt không hợp lệ.');
    const input: CreatorLearningPathAdminModerationInput = {
      commandId: requiredText(body.commandId, 'commandId'),
      expectedModerationVersion: Number(body.expectedModerationVersion),
      action: body.action,
      reason: requiredText(body.reason, 'reason'),
    };
    return this.run(req, res, () => this.governance.moderatePath(actor(req), pathId, input), 'Đã cập nhật trạng thái kiểm duyệt lộ trình');
  }

  @Get('api/admin/creator-learning-paths/:pathId/moderation-history')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async getModerationHistory(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.governance.getModerationHistory(actor(req), pathId), 'Đã tải lịch sử kiểm duyệt lộ trình');
  }

  @Get('api/admin/creator-learning-paths/submissions/:submissionId')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async getReviewSubmission(@Param('submissionId') submissionId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.paths.getReviewSubmission(submissionId), 'Đã tải bản gửi xét duyệt');
  }

  @Post('api/admin/creator-learning-paths/:pathId/feedback-threads')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async createAdminFeedbackThread(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = bodyObject(req.body);
    if (!Number.isSafeInteger(body.expectedPublicRevision) || Number(body.expectedPublicRevision) < 0) {
      throw new BadRequestException('Phiên bản công khai không hợp lệ.');
    }
    const input: CreatorPathFeedbackThreadCreateInput = {
      commandId: requiredText(body.commandId, 'commandId'),
      expectedPublicRevision: Number(body.expectedPublicRevision),
      subject: requiredText(body.subject, 'subject'),
      message: requiredText(body.message, 'message'),
    };
    return this.run(req, res, () => this.governance.createFeedbackThread(actor(req), pathId, input), 'Đã gửi góp ý riêng cho Creator', 201);
  }

  @Get('api/admin/creator-path-feedback-threads')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async listAdminFeedbackThreads(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.governance.listAdminFeedbackThreads(actor(req), {
      page: queryInteger(req, 'page'), limit: queryInteger(req, 'limit'),
      status: feedbackStatus(queryText(req, 'status')), search: queryText(req, 'search'),
    }), 'Đã tải danh sách trao đổi riêng');
  }

  @Get('api/admin/creator-path-feedback-threads/:threadId')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async getAdminFeedbackThread(@Param('threadId') threadId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.governance.getAdminFeedbackThread(actor(req), threadId), 'Đã tải trao đổi riêng');
  }

  @Post('api/admin/creator-path-feedback-threads/:threadId/messages')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async replyToAdminFeedbackThread(@Param('threadId') threadId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = bodyObject(req.body);
    const input: CreatorPathFeedbackReplyInput = {
      commandId: requiredText(body.commandId, 'commandId'), message: requiredText(body.message, 'message'),
    };
    return this.run(req, res, () => this.governance.replyToAdminFeedbackThread(actor(req), threadId, input), 'Đã gửi phản hồi trong trao đổi riêng');
  }

  @Patch('api/admin/creator-path-feedback-threads/:threadId/status')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async resolveAdminFeedbackThread(@Param('threadId') threadId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = bodyObject(req.body);
    if (body.status !== 'RESOLVED') throw new BadRequestException('Trạng thái trao đổi không hợp lệ.');
    const input: CreatorPathFeedbackResolveInput = { commandId: requiredText(body.commandId, 'commandId'), status: 'RESOLVED' };
    return this.run(req, res, () => this.governance.resolveFeedbackThread(actor(req), threadId, input), 'Đã hoàn tất trao đổi riêng');
  }

  @Post('api/admin/creator-learning-paths/:pathId/review')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async review(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    void pathId;
    return send(res, actor(req).traceId, 410, null, 'Lộ trình Creator đã chuyển sang tự xuất bản; yêu cầu xét duyệt cũ chỉ được lưu để tra cứu.');
  }

  @Get('api/creator-learning-paths/paginated')
  async listPublicPaginated(
    @Req() req: Request,
    @Res() res: Response,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('creatorId') creatorId?: string,
    @Query('view') view?: string,
    @Query('price') price?: string,
    @Query('sortBy') sortBy?: string,
  ): Promise<Response> {
    const parsedLimit = limit === undefined ? undefined : Number(limit);
    const parsedPage = page === undefined ? undefined : Number(page);
    if (q !== undefined && !z.string().trim().max(160).safeParse(q).success) throw new BadRequestException('q must be at most 160 characters');
    if (parsedLimit !== undefined && !Number.isSafeInteger(parsedLimit)) throw new BadRequestException('limit must be an integer');
    if (parsedPage !== undefined && (!Number.isSafeInteger(parsedPage) || parsedPage < 1)) throw new BadRequestException('page must be a positive integer');
    if (creatorId !== undefined && !z.string().min(1).max(100).regex(/^[A-Za-z0-9_-]+$/).safeParse(creatorId).success) {
      throw new BadRequestException('creatorId is invalid');
    }
    if (view === 'cards' && price !== undefined && !['all', 'free', 'paid'].includes(price)) throw new BadRequestException('price is invalid');
    if (view === 'cards' && sortBy !== undefined && !['newest', 'title', 'price_asc', 'price_desc'].includes(sortBy)) throw new BadRequestException('sortBy is invalid');
    return this.run<CreatorLearningPathPublicCardPageDto | { items: CreatorLearningPathPublicDto[]; total: number; page: number; limit: number; hasMore: boolean }>(req, res, () => view === 'cards'
      ? this.paths.listPublicCardsPaginated({ q, page: parsedPage, limit: parsedLimit, creatorId, price: price as 'all' | 'free' | 'paid' | undefined, sortBy: sortBy as 'newest' | 'title' | 'price_asc' | 'price_desc' | undefined }, actor(req).traceId)
      : this.paths.listPublicPaginated({ q, page: parsedPage, limit: parsedLimit, creatorId }, actor(req).traceId), 'Đã tải danh sách lộ trình Creator');
  }

  @Get('api/creator-learning-paths')
  async listPublic(@Req() req: Request, @Res() res: Response, @Query('q') q?: string, @Query('limit') limit?: string, @Query('creatorId') creatorId?: string): Promise<Response> {
    const parsedLimit = limit === undefined ? undefined : Number(limit);
    if (q !== undefined && !z.string().trim().max(160).safeParse(q).success) throw new BadRequestException('q must be at most 160 characters');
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

  @Get('internal/creator-learning-paths/:pathId/qa-context')
  @UseGuards(InternalGuard)
  @InternalScopes('course:read')
  async getQaContext(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const courseId = queryText(req, 'courseId');
    const courseVersionId = queryText(req, 'courseVersionId');
    const revision = queryInteger(req, 'revision');
    const actorId = headerText(req, 'x-actor-id');
    const actorRole = headerText(req, 'x-actor-role').toUpperCase();
    if (!UUID_PATTERN.test(pathId) || !courseId || !UUID_PATTERN.test(courseId)
      || !courseVersionId || !UUID_PATTERN.test(courseVersionId)
      || revision === undefined || revision < 0 || revision > 2_147_483_647
      || actorId.length === 0 || actorId.length > 255
      || !['CREATOR', 'LEARNER', 'STUDENT', 'ADMIN'].includes(actorRole)) {
      throw new BadRequestException('Q&A context request is invalid.');
    }
    return this.run(req, res, () => this.paths.getQaContext({
      pathId,
      revision,
      courseId,
      courseVersionId,
      actorId,
      actorRole,
    }), 'Creator Path Q&A context resolved');
  }

  @Get('internal/creator-learning-paths/:pathId/purchase-manifest')
  @UseGuards(InternalGuard)
  @InternalScopes('course:creator-path:manifest:read')
  async getPurchaseManifest(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.paths.getPurchaseManifest(pathId), 'Creator Path purchase manifest loaded');
  }

  @Get('internal/creator-learning-paths/:pathId/owner-metadata')
  @UseGuards(InternalGuard)
  @InternalScopes('course:read')
  async getOwnerPathMetadata(@Param('pathId') pathId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const actorId = headerText(req, 'x-actor-id');
    const actorRole = headerText(req, 'x-actor-role').toUpperCase();
    if (!UUID_PATTERN.test(pathId) || actorId.length === 0 || actorId.length > 255) {
      throw new BadRequestException('Creator Path owner context is invalid.');
    }
    if (actorRole !== 'CREATOR') throw new ForbiddenException('Creator role is required.');
    return this.run(req, res, () => this.paths.getOwnerPathMetadata(pathId, actorId), 'Creator Path owner metadata loaded');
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
