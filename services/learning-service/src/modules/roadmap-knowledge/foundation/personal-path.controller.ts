import { Controller, Get, Param, Put, Query, Req, Res, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../../common/auth/active-account.guard.js';
import type { Request, Response } from '../../../common/http.js';
import { PersonalPathError, PersonalPathService } from './personal-path.service.js';

function actorId(req: Request): string {
  return req.user?.userId || (Array.isArray(req.headers['x-user-id']) ? req.headers['x-user-id'][0] : req.headers['x-user-id']) || '';
}

function traceId(req: Request): string {
  const value = req.headers['x-trace-id'];
  return Array.isArray(value) ? value[0] || '' : value || '';
}

function respond(res: Response, status: number, trace: string, data: unknown, message: string) {
  return res.status(status).json({ success: status < 400, code: status, message, data: status < 400 ? data : null, trace_id: trace });
}

@Controller('api/goal-plans/:planId/personal-path')
@UseGuards(AuthGuard, ActiveAccountGuard)
export class PersonalPathController {
  constructor(private readonly personalPaths: PersonalPathService) {}

  @Get()
  async get(@Param('planId') planId: string, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, async () => this.personalPaths.get(actorId(req), planId), 'Personal path loaded');
  }

  @Get('creator-candidate')
  async creatorCandidate(
    @Param('planId') planId: string,
    @Query('courseId') courseId: string,
    @Query('courseVersionId') courseVersionId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.run(req, res, async () => this.personalPaths.getCreatorCandidate(actorId(req), planId, courseId, courseVersionId), 'Creator resources loaded');
  }

  @Put()
  async save(@Param('planId') planId: string, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, async () => this.personalPaths.save(actorId(req), planId, req.body), 'Personal path saved');
  }

  @Get('history')
  async history(@Param('planId') planId: string, @Query('page') pageValue: string, @Query('pageSize') sizeValue: string, @Req() req: Request, @Res() res: Response) {
    const page = Number(pageValue ?? 1);
    const pageSize = Number(sizeValue ?? 20);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100
      || (page - 1) * pageSize > 2_147_483_647) {
      return respond(res, 400, traceId(req), null, 'History pagination is invalid');
    }
    return this.run(req, res, async () => this.personalPaths.history(actorId(req), planId, page, pageSize), 'Personal path history loaded');
  }

  private async run(req: Request, res: Response, operation: () => Promise<unknown>, message: string) {
    const trace = traceId(req);
    if (process.env.LEARNING_FOUNDATION_ENABLED === 'false') {
      return respond(res, 503, trace, null, 'Learning foundation is temporarily disabled');
    }
    try {
      return respond(res, 200, trace, await operation(), message);
    } catch (error) {
      if (error instanceof PersonalPathError) return respond(res, error.statusCode, trace, null, error.message);
      if (error instanceof ServiceUnavailableException) {
        return respond(res, 503, trace, null, 'Content dependency unavailable; keep the draft and retry');
      }
      return respond(res, 503, trace, null, 'Personal path unavailable; keep the draft and retry');
    }
  }
}
