import { Body, Controller, Get, Param, Patch, Post, Put, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import type { ApiResponse, PersonalRoadmapListQuery, SkillSupportRequestFilterStatus, SkillSupportRequestSource } from '@lms/types';
import { ActiveAccountGuard } from '../../../common/auth/active-account.guard.js';
import type { Request, Response } from '../../../common/http.js';
import { PersonalRoadmapError } from './personal-roadmap-command.js';
import { PersonalRoadmapService } from './personal-roadmap.service.js';

function actorId(req: Request): string { const header = req.headers['x-user-id']; return req.user?.userId || (Array.isArray(header) ? header[0] : header) || ''; }
function actorRole(req: Request): string { const header = req.headers['x-user-role']; return req.user?.userRole || (Array.isArray(header) ? header[0] : header) || ''; }
function traceId(req: Request): string { const header = req.headers['x-trace-id']; return Array.isArray(header) ? header[0] || '' : header || ''; }
function reply<T>(res: Response, trace: string, status: number, data: T | null, message: string): Response {
  const body: ApiResponse<T> = { success: status < 400, code: status, message, data, trace_id: trace };
  return res.status(status).json(body);
}

@Controller()
@UseGuards(AuthGuard, ActiveAccountGuard)
export class PersonalRoadmapController {
  constructor(private readonly plans: PersonalRoadmapService) {}

  @Get('api/my-roadmaps')
  async list(@Req() req: Request, @Res() res: Response, @Query('status') status?: string, @Query('page') page?: string, @Query('pageSize') pageSize?: string, @Query('search') search?: string, @Query('origin') origin?: string): Promise<Response> {
    return this.run(req, res, () => this.plans.list(actorId(req), { status: status as 'ACTIVE' | 'ARCHIVED' | undefined,
      page: page === undefined ? undefined : Number(page), pageSize: pageSize === undefined ? undefined : Number(pageSize), search,
      ...(origin === undefined ? {} : { origin: origin as PersonalRoadmapListQuery['origin'] }) }), 200, 'My Roadmaps loaded');
  }

  @Post('api/skill-support-requests')
  async requestSkillSupport(@Req() req: Request, @Res() res: Response, @Body() body: unknown): Promise<Response> {
    return this.run(req, res, () => this.plans.requestSkillSupport(actorId(req), body), 201, 'Skill support request submitted');
  }

  @Get('api/skill-support-requests')
  async skillSupportRequests(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.plans.getSkillSupportRequests(actorId(req)), 200, 'Skill support requests loaded');
  }

  @Get('api/skill-support-requests/lookup')
  async lookupSkillSupportRequest(@Req() req: Request, @Res() res: Response, @Query('skillLabel') skillLabel?: string): Promise<Response> {
    return this.run(req, res, () => this.plans.getSkillSupportRequestByLabel(actorId(req), skillLabel), 200, 'Skill support request loaded');
  }

  @Get('api/admin/skill-support-requests')
  async adminSkillSupportRequests(@Req() req: Request, @Res() res: Response, @Query('status') status?: string,
    @Query('page') page?: string, @Query('pageSize') pageSize?: string, @Query('search') search?: string,
    @Query('source') source?: string, @Query('from') from?: string, @Query('to') to?: string): Promise<Response> {
    return this.run(req, res, () => this.plans.listAdminSkillSupportRequests(actorId(req), actorRole(req), {
      ...(status === undefined ? {} : { status: status as SkillSupportRequestFilterStatus }),
      ...(source === undefined ? {} : { source: source as SkillSupportRequestSource | 'ALL' }),
      ...(from === undefined ? {} : { from }),
      ...(to === undefined ? {} : { to }),
      ...(page === undefined ? {} : { page: Number(page) }),
      ...(pageSize === undefined ? {} : { pageSize: Number(pageSize) }),
      ...(search === undefined ? {} : { search }),
    }), 200, 'Skill support requests loaded');
  }

  @Patch('api/admin/skill-support-requests/:id')
  async triageSkillSupportRequest(@Param('id') id: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown): Promise<Response> {
    return this.run(req, res, () => this.plans.triageSkillSupportRequest(actorId(req), actorRole(req), id, body), 200, 'Skill support request updated');
  }

  @Post('api/my-roadmaps/preview')
  async preview(@Req() req: Request, @Res() res: Response, @Body() body: unknown): Promise<Response> {
    return this.run(req, res, () => this.plans.preview(actorId(req), body as any), 200, 'My Roadmap preview loaded');
  }

  @Get('api/my-roadmaps/proposals/:proposalId')
  async cloneProposal(@Param('proposalId') proposalId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.plans.getCloneProposal(actorId(req), proposalId), 200, 'Clone proposal status loaded');
  }

  @Get('api/my-roadmaps/proposals/by-turn/:turnId')
  async cloneProposalForTurn(@Param('turnId') turnId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.plans.getCloneProposalForTurn(actorId(req), turnId), 200, 'Clone proposal status loaded');
  }

  @Post('api/my-roadmaps/proposals/:proposalId/cancel')
  async cancelCloneProposal(@Param('proposalId') proposalId: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown): Promise<Response> {
    return this.run(req, res, () => this.plans.cancelCloneProposal(actorId(req), proposalId, body), 200, 'Clone proposal status loaded');
  }

  @Post('api/my-roadmaps')
  async create(@Req() req: Request, @Res() res: Response, @Body() body: unknown): Promise<Response> {
    return this.run(req, res, async () => { const ack = await this.plans.create(actorId(req), body); return { status: ack.replayed ? 200 : 201, data: ack }; }, 201, 'My Roadmap created');
  }

  @Get('api/my-roadmaps/:id/progress')
  async getProgress(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.plans.getProgress(actorId(req), id), 200, 'My Roadmap progress loaded');
  }

  @Put('api/my-roadmaps/:id/progress')
  async updateProgress(@Param('id') id: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown): Promise<Response> {
    return this.run(req, res, () => this.plans.updateProgress(actorId(req), id, body), 200, 'My Roadmap progress saved');
  }

  @Get('api/my-roadmaps/:id/items/:placementId')
  async getItem(@Param('id') id: string, @Param('placementId') placementId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.plans.getItem(actorId(req), id, placementId), 200, 'My Roadmap Item loaded');
  }

  @Post('api/my-roadmaps/:id/archive')
  async archive(@Param('id') id: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown): Promise<Response> {
    return this.run(req, res, () => this.plans.archive(actorId(req), id, body), 200, 'My Roadmap archived');
  }

  @Post('api/my-roadmaps/:id/restore')
  async restore(@Param('id') id: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown): Promise<Response> {
    return this.run(req, res, () => this.plans.restore(actorId(req), id, body), 200, 'My Roadmap restored');
  }

  @Put('api/my-roadmaps/:id')
  async save(@Param('id') id: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown): Promise<Response> {
    return this.run(req, res, () => this.plans.save(actorId(req), id, body), 200, 'My Roadmap saved');
  }

  @Get('api/my-roadmaps/:id')
  async get(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.plans.get(actorId(req), id), 200, 'My Roadmap loaded');
  }

  private async run<T>(req: Request, res: Response, operation: () => Promise<T>, status: number, message: string): Promise<Response> {
    try {
      const result = await operation();
      if (result && typeof result === 'object' && 'status' in result && 'data' in result) {
        const created = result as { status: number; data: T };
        return reply(res, traceId(req), created.status, created.data, message);
      }
      return reply(res, traceId(req), status, result, message);
    } catch (error) {
      if (error instanceof PersonalRoadmapError) return reply(res, traceId(req), error.statusCode, error.data ?? null, `${error.code}: ${error.message}`);
      if (error instanceof Error && error.name === 'ServiceUnavailableException') return reply(res, traceId(req), 503, null, error.message);
      return reply(res, traceId(req), 503, null, 'My Roadmap service is unavailable');
    }
  }
}
