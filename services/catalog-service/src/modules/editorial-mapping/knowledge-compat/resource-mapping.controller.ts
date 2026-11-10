import { Controller, Get, Param, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard, RoleGuard, Roles } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import { ActiveAccountGuard } from '../../../auth/active-account.guard.js';
import type { Request, Response } from '../../../common/http.js';
import { KnowledgeResourceMappingError, KnowledgeResourceMappingService } from './resource-mapping.service.js';

function actorId(req: Request): string {
  const value = req.headers['x-user-id'];
  return req.user?.userId || (Array.isArray(value) ? value[0] : value) || '';
}
function traceId(req: Request): string {
  const value = req.headers['x-trace-id'];
  return Array.isArray(value) ? value[0] || '' : value || '';
}
function send<T>(res: Response, trace: string, status: number, data: T | null, message: string): Response {
  const body: ApiResponse<T> = { success: status < 400, code: status, message, data, trace_id: trace };
  return res.status(status).json(body);
}

@Controller()
export class KnowledgeResourceMappingController {
  constructor(private readonly mappings: KnowledgeResourceMappingService) {}

  @Get('api/public/knowledge/nodes/:id/resources')
  async listPublic(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    try { return send(res, traceId(req), 200, await this.mappings.listPublic(id), 'OK'); }
    catch (error) { return this.handleError(error, req, res); }
  }

  @Get('api/creator/knowledge/resources')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async listResources(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const courseId = typeof req.query.courseId === 'string' ? req.query.courseId : '';
    const courseVersionId = typeof req.query.courseVersionId === 'string' ? req.query.courseVersionId : '';
    if (!courseId || !courseVersionId) return send(res, traceId(req), 400, null, 'courseId and courseVersionId are required');
    try { return send(res, traceId(req), 200, await this.mappings.listResources(actorId(req), courseId, courseVersionId), 'Creator resources loaded'); }
    catch (error) { return this.handleError(error, req, res); }
  }

  @Get('api/creator/knowledge/mappings')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async listCreator(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const version = req.query.courseVersionId;
    if (version !== undefined && typeof version !== 'string') return send(res, traceId(req), 400, null, 'courseVersionId must be a string');
    try { return send(res, traceId(req), 200, await this.mappings.listCreator(actorId(req), version as string | undefined), 'Creator mappings loaded'); }
    catch (error) { return this.handleError(error, req, res); }
  }

  @Post('api/creator/knowledge/mappings')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async create(@Req() req: Request, @Res() res: Response): Promise<Response> {
    try { return send(res, traceId(req), 201, await this.mappings.create(actorId(req), req.body), 'Knowledge mapping proposed'); }
    catch (error) { return this.handleError(error, req, res); }
  }

  @Put('api/creator/knowledge/mappings/:id')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async replace(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    try { return send(res, traceId(req), 200, await this.mappings.replace(actorId(req), id, req.body), 'Knowledge mapping resubmitted'); }
    catch (error) { return this.handleError(error, req, res); }
  }

  @Post('api/creator/knowledge/mappings/:id/withdraw')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('CREATOR')
  async withdraw(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    try { return send(res, traceId(req), 200, await this.mappings.withdraw(actorId(req), id, this.expectedRevision(req.body)), 'Knowledge mapping withdrawn'); }
    catch (error) { return this.handleError(error, req, res); }
  }

  @Get('api/admin/knowledge/mappings')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async listAdmin(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const status = req.query.status;
    if (status !== undefined && !['PROPOSED', 'APPROVED', 'REJECTED', 'WITHDRAWN'].includes(String(status))) return send(res, traceId(req), 400, null, 'status is invalid');
    try { return send(res, traceId(req), 200, await this.mappings.listAdmin(status as string | undefined), 'Knowledge mappings loaded'); }
    catch (error) { return this.handleError(error, req, res); }
  }

  @Post('api/admin/knowledge/mappings/:id/review')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async review(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      const body = req.body as Record<string, unknown> | null;
      if (!body || !Number.isSafeInteger(body.expectedRevision) || !['APPROVE', 'REJECT'].includes(String(body.decision))
        || (body.reason !== undefined && typeof body.reason !== 'string')) return send(res, traceId(req), 400, null, 'Review input is invalid');
      const result = await this.mappings.review(id, actorId(req), body as any);
      return send(res, traceId(req), 200, result, 'Knowledge mapping review recorded');
    } catch (error) { return this.handleError(error, req, res); }
  }

  @Put('api/admin/knowledge/mappings/:id')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async adminReplace(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    try { return send(res, traceId(req), 200, await this.mappings.adminReplace(id, req.body), 'Knowledge mapping corrected'); }
    catch (error) { return this.handleError(error, req, res); }
  }

  @Post('api/admin/knowledge/mappings/:id/withdraw')
  @UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
  @Roles('ADMIN')
  async adminWithdraw(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    try { return send(res, traceId(req), 200, await this.mappings.adminWithdraw(actorId(req), id, this.expectedRevision(req.body)), 'Knowledge mapping withdrawn'); }
    catch (error) { return this.handleError(error, req, res); }
  }

  private expectedRevision(value: unknown): number {
    const body = typeof value === 'object' && value !== null ? value as Record<string, unknown> : null;
    if (!body || !Number.isSafeInteger(body.expectedRevision)) throw new KnowledgeResourceMappingError('MAPPING_INPUT_INVALID', 400, 'expectedRevision is required');
    return Number(body.expectedRevision);
  }

  private handleError(error: unknown, req: Request, res: Response): Response {
    if (error instanceof KnowledgeResourceMappingError) return send(res, traceId(req), error.statusCode, null, `${error.code}: ${error.message}`);
    return send(res, traceId(req), 503, null, 'Knowledge resource mapping service unavailable');
  }
}
