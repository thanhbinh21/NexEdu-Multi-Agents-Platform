import { Controller, Get, Post, Put, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard, InternalGuard, RoleGuard, Roles } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import type { Request, Response } from '../common/http.js';
import { LearningPathCatalogError, LearningPathCatalogService } from './learning-path-catalog.service.js';

@Controller()
export class LearningPathCatalogController {
  constructor(private readonly catalog: LearningPathCatalogService) {}

  @Get('api/admin/learning-path-catalog')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async listAdmin(@Res() res: Response, @Req() req: Request): Promise<Response> {
    try {
      return ok(res, traceId(req), await this.catalog.listAdmin());
    } catch {
      return fail(res, traceId(req), 503, 'Chưa thể tải danh sách catalog biên tập.');
    }
  }

  @Get('api/admin/learning-path-catalog/:key/versions/:versionId')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async getAdminVersion(@Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      const version = await this.catalog.getAdminVersion(req.params.key, req.params.versionId);
      return version ? ok(res, traceId(req), version) : fail(res, traceId(req), 404, 'Không tìm thấy đúng phiên bản catalog.');
    } catch {
      return fail(res, traceId(req), 503, 'Chưa thể tải chi tiết phiên bản catalog.');
    }
  }

  @Get('api/public/learning-paths')
  async list(@Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      return ok(res, traceId(req), await this.catalog.list(traceId(req)));
    } catch {
      return fail(res, traceId(req), 503, 'Chưa thể tải danh mục lộ trình học.');
    }
  }

  @Get('api/public/learning-paths/:key')
  async get(@Req() req: Request, @Res() res: Response, @Query('version') rawVersion?: unknown): Promise<Response> {
    const version = parseVersion(rawVersion);
    if (version === 'INVALID') return fail(res, traceId(req), 400, 'Phiên bản lộ trình không hợp lệ.');
    try {
      const path = await this.catalog.get(req.params.key, version, traceId(req));
      return path ? ok(res, traceId(req), path) : fail(res, traceId(req), 404, 'Không tìm thấy phiên bản lộ trình học.');
    } catch {
      return fail(res, traceId(req), 503, 'Chưa thể tải lộ trình học.');
    }
  }

  @Get('internal/learning-path-catalog/versions/:versionId/snapshot')
  @UseGuards(InternalGuard)
  async getSelectionSnapshot(@Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      const snapshot = await this.catalog.getSelectionSnapshot(req.params.versionId);
      return snapshot ? ok(res, traceId(req), snapshot) : fail(res, traceId(req), 404, 'Không tìm thấy phiên bản catalog chính xác.');
    } catch {
      return fail(res, traceId(req), 503, 'Catalog version snapshot unavailable.');
    }
  }

  @Post('api/admin/learning-path-catalog')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async create(@Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      const result = await this.catalog.createDraft(req.body, actorId(req));
      return created(res, traceId(req), result, 'Đã tạo bản nháp lộ trình học.');
    } catch (error) {
      return catalogError(res, traceId(req), error);
    }
  }

  @Post('api/admin/learning-path-catalog/:key/versions')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async createNext(@Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      const result = await this.catalog.createNextDraft(req.params.key, actorId(req));
      return created(res, traceId(req), result, 'Đã tạo phiên bản nháp kế tiếp.');
    } catch (error) {
      return catalogError(res, traceId(req), error);
    }
  }

  @Put('api/admin/learning-path-catalog/:key/versions/:versionId')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async update(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = recordBody(req.body);
    if (!body || typeof body.expectedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(body.expectedUpdatedAt))) {
      return fail(res, traceId(req), 400, 'Cần thời điểm bản nháp đã tải để lưu có kiểm soát.');
    }
    try {
      const { expectedUpdatedAt, ...catalogInput } = body;
      const result = await this.catalog.updateDraft(req.params.key, req.params.versionId, expectedUpdatedAt, catalogInput);
      return ok(res, traceId(req), result, 'Đã lưu bản nháp lộ trình học.');
    } catch (error) {
      return catalogError(res, traceId(req), error);
    }
  }

  @Post('api/admin/learning-path-catalog/:key/versions/:versionId/review')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async review(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = recordBody(req.body);
    if (!body || typeof body.expectedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(body.expectedUpdatedAt))
      || (body.decision !== 'APPROVED' && body.decision !== 'REJECTED') || typeof body.note !== 'string') {
      return fail(res, traceId(req), 400, 'Quyết định đánh giá hoặc thời điểm bản nháp không hợp lệ.');
    }
    try {
      const result = await this.catalog.reviewDraft(req.params.key, req.params.versionId, body.expectedUpdatedAt, actorId(req), body.decision, body.note);
      return ok(res, traceId(req), result, 'Đã ghi nhận kết quả đánh giá bản nháp.');
    } catch (error) {
      return catalogError(res, traceId(req), error);
    }
  }

  @Post('api/admin/learning-path-catalog/:key/versions/:versionId/publish')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async publish(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = recordBody(req.body);
    if (!body || typeof body.expectedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(body.expectedUpdatedAt))) {
      return fail(res, traceId(req), 400, 'Cần thời điểm bản nháp đã tải để phát hành có kiểm soát.');
    }
    try {
      const result = await this.catalog.publishDraft(req.params.key, req.params.versionId, body.expectedUpdatedAt);
      return ok(res, traceId(req), result, 'Đã phát hành phiên bản lộ trình học đã kiểm tra.');
    } catch (error) {
      return catalogError(res, traceId(req), error);
    }
  }

  @Post('api/admin/learning-path-catalog/:key/versions/:versionId/withdraw')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async withdraw(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = recordBody(req.body);
    if (!body || typeof body.expectedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(body.expectedUpdatedAt))
      || typeof body.reason !== 'string' || (body.replacementVersion !== undefined && typeof body.replacementVersion !== 'number')) {
      return fail(res, traceId(req), 400, 'Lý do rút hoặc phiên bản thay thế không hợp lệ.');
    }
    try {
      const result = await this.catalog.withdrawVersion(req.params.key, req.params.versionId, body.expectedUpdatedAt, body.reason, body.replacementVersion as number | undefined);
      return ok(res, traceId(req), result, 'Đã rút phiên bản lộ trình học.');
    } catch (error) {
      return catalogError(res, traceId(req), error);
    }
  }
}

function parseVersion(value: unknown): number | undefined | 'INVALID' {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^\d{1,8}$/.test(value)) return 'INVALID';
  const version = Number(value);
  return Number.isSafeInteger(version) && version > 0 ? version : 'INVALID';
}

function actorId(req: Request): string {
  return req.user?.userId || (typeof req.headers['x-user-id'] === 'string' ? req.headers['x-user-id'] : '');
}

function traceId(req: Request): string {
  const trace = req.headers['x-trace-id'] ?? req.headers['x-request-id'];
  return (Array.isArray(trace) ? trace[0] : trace) || cryptoTraceFallback();
}

function cryptoTraceFallback(): string {
  return `catalog-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function recordBody(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function ok<T>(res: Response, trace: string, data: T, message = 'OK'): Response {
  const body: ApiResponse<T> = { success: true, code: 200, message, data, trace_id: trace };
  return res.status(200).json(body);
}

function created<T>(res: Response, trace: string, data: T, message: string): Response {
  const body: ApiResponse<T> = { success: true, code: 201, message, data, trace_id: trace };
  return res.status(201).json(body);
}

function fail(res: Response, trace: string, code: number, message: string): Response {
  const body: ApiResponse<null> = { success: false, code, message, data: null, trace_id: trace };
  return res.status(code).json(body);
}

function catalogError(res: Response, trace: string, error: unknown): Response {
  if (error instanceof LearningPathCatalogError) {
    const status = error.code === 'NOT_FOUND' ? 404 : error.code === 'CONFLICT' || error.code === 'PUBLISH_CONFLICT' ? 409 : 400;
    return fail(res, trace, status, error.message);
  }
  return fail(res, trace, 500, 'Không thể lưu thay đổi danh mục lộ trình học.');
}
