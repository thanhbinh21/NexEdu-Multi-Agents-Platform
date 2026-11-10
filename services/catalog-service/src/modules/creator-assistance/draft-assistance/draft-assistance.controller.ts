import crypto from 'node:crypto';
import { Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { ApiResponse } from '@lms/types';
import { AuthGuard, RoleGuard, Roles } from '@lms/nestjs-common';
import type { Request, Response } from '../../../common/http.js';
import { DraftAssistanceError, DraftAssistanceService } from './draft-assistance.service.js';
import { ActiveAccountGuard } from '../../../auth/active-account.guard.js';
import { checkCreatorMutationEligibility } from '../../../infrastructure/clients/auth-client.js';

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
    requestId: header(req, 'x-request-id'),
  };
}

function ok<T>(res: Response, trace: string, data: T, message = 'OK'): Response {
  const body: ApiResponse<T> = { success: true, code: 200, message, data, trace_id: trace };
  return res.status(200).json(body);
}

function fail(res: Response, trace: string, error: unknown): Response {
  const typed = error instanceof DraftAssistanceError ? error : new DraftAssistanceError(500, 'DRAFT_ASSISTANCE_FAILED', 'Draft assistance request failed');
  const body: ApiResponse<Record<string, unknown> | null> = { success: false, code: typed.status, message: typed.message, data: typed.details || null, trace_id: trace };
  return res.status(typed.status).json(body);
}

@Controller()
@UseGuards(AuthGuard, ActiveAccountGuard)
export class DraftAssistanceController {
  constructor(private readonly service: DraftAssistanceService) {}

  @Get('api/creator/draft-assistance/config')
  @UseGuards(AuthGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  getConfig(@Req() req: Request, @Res() res: Response): Response {
    return ok(res, traceId(req), this.service.getConfig(), 'Draft assistance config loaded');
  }

  @Post('api/creator/goal-pack-versions/:versionId/units/:unitId/draft-assistance')
  @UseGuards(AuthGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async createProposal(@Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      await this.requireDraftPermission(req);
      const data = await this.service.createProposal({ ...(req.body as Record<string, unknown> || {}), packVersionId: req.params.versionId, unitId: req.params.unitId }, actor(req));
      return ok(res, traceId(req), data, 'Draft assistance proposal created');
    } catch (error) {
      return fail(res, traceId(req), error);
    }
  }

  @Get('api/creator/draft-assistance/:proposalId')
  @UseGuards(AuthGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async getProposal(@Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      const data = await this.service.getProposal(req.params.proposalId, actor(req));
      return ok(res, traceId(req), data, 'Draft assistance proposal loaded');
    } catch (error) {
      return fail(res, traceId(req), error);
    }
  }

  @Post('api/creator/draft-assistance/:proposalId/apply')
  @UseGuards(AuthGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async applyProposal(@Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      await this.requireDraftPermission(req);
      const data = await this.service.applyProposal(req.params.proposalId, req.body || {}, actor(req));
      return ok(res, traceId(req), data, 'Draft assistance proposal applied to draft');
    } catch (error) {
      return fail(res, traceId(req), error);
    }
  }

  @Post('api/creator/draft-assistance/:proposalId/reject')
  @UseGuards(AuthGuard, RoleGuard)
  @Roles('CREATOR', 'ADMIN')
  async rejectProposal(@Req() req: Request, @Res() res: Response): Promise<Response> {
    try {
      await this.requireDraftPermission(req);
      const data = await this.service.rejectProposal(req.params.proposalId, actor(req));
      return ok(res, traceId(req), data, 'Draft assistance proposal rejected');
    } catch (error) {
      return fail(res, traceId(req), error);
    }
  }

  @Get('api/creator/goal-pack-versions/:versionId/units/:unitId/ai-source-reviews')
  @UseGuards(RoleGuard)
  @Roles('CREATOR','ADMIN')
  async getSourceReviews(@Req() req:Request,@Res() res:Response):Promise<Response>{
    try{return ok(res,traceId(req),await this.service.getSourceReviews(req.params.versionId,req.params.unitId,actor(req)));}
    catch(error){return fail(res,traceId(req),error);}
  }

  @Post('api/admin/goal-pack-versions/:versionId/units/:unitId/ai-source-review')
  @UseGuards(RoleGuard)
  @Roles('ADMIN')
  async reviewSource(@Req() req:Request,@Res() res:Response):Promise<Response>{
    try{return ok(res,traceId(req),await this.service.reviewSource(req.body,actor(req),req.params.versionId,req.params.unitId));}
    catch(error){return fail(res,traceId(req),error);}
  }

  @Post('api/creator/goal-pack-versions/:versionId/units/:unitId/ai-source-grant')
  @UseGuards(RoleGuard)
  @Roles('CREATOR','ADMIN')
  async grantSource(@Req() req:Request,@Res() res:Response):Promise<Response>{
    try{await this.requireDraftPermission(req);return ok(res,traceId(req),await this.service.grantSource(req.body,actor(req),req.params.versionId,req.params.unitId));}
    catch(error){return fail(res,traceId(req),error);}
  }

  private async requireDraftPermission(req: Request): Promise<void> {
    const user = actor(req);
    const decision = await checkCreatorMutationEligibility(user.userId, user.role, traceId(req));
    if (!decision.allowed) throw new DraftAssistanceError(decision.statusCode, 'DRAFT_PERMISSION_UNAVAILABLE', decision.message);
  }
}
