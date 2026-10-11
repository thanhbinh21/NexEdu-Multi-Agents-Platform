import { Controller, Delete, Get, Patch, Post, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import type { Request, Response } from '../common/http.js';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import { CommunityService, type CommunityActor } from './community.service.js';

function traceId(req: Request): string {
  return String(req.headers['x-trace-id'] || '');
}

function actor(req: Request): CommunityActor {
  return {
    userId: req.user?.userId || String(req.headers['x-user-id'] || ''),
    role: String(req.user?.userRole || req.headers['x-user-role'] || 'LEARNER').toUpperCase(),
  };
}

function body(req: Request): Record<string, unknown> {
  return (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
}

function ok(res: Response, trace: string, data: unknown, code = 200, message = 'OK') {
  return res.status(code).json({ success: true, code, message, data, trace_id: trace });
}

function fail(res: Response, trace: string, code: number, message: string) {
  return res.status(code).json({ success: false, code, message, data: null, trace_id: trace });
}

function errorResponse(res: Response, trace: string, error?: string) {
  switch (error) {
    case 'VALIDATION': return fail(res, trace, 400, 'Dữ liệu Community chưa hợp lệ');
    case 'CONTEXT_NOT_FOUND': return fail(res, trace, 404, 'Không tìm thấy context của bài viết');
    case 'FORBIDDEN': return fail(res, trace, 403, 'Bạn không có quyền thực hiện thao tác này');
    case 'LOCKED': return fail(res, trace, 409, 'Thread đã bị khóa và không nhận phản hồi mới');
    case 'NOT_FOUND': return fail(res, trace, 404, 'Không tìm thấy nội dung Community');
    default: return fail(res, trace, 500, 'Không thể xử lý Community lúc này');
  }
}

@Controller()
export class CommunityController {
  constructor(private readonly community: CommunityService) {}

  @Get('api/community')
  async list(@Req() req: Request, @Res() res: Response) {
    const trace = traceId(req);
    try {
      const result = await this.community.list(req.query);
      if (!result) return fail(res, trace, 400, 'Bộ lọc Community chưa hợp lệ');
      return ok(res, trace, result, 200, 'Community threads fetched');
    } catch (error) {
      return errorResponse(res, trace, error instanceof Error ? error.message : undefined);
    }
  }

  @Get('api/community/topics')
  async topics(@Req() req: Request, @Res() res: Response) {
    const trace = traceId(req);
    try {
      return ok(res, trace, await this.community.topics(), 200, 'Community topics fetched');
    } catch (error) {
      return errorResponse(res, trace, error instanceof Error ? error.message : undefined);
    }
  }

  @Get('api/community/threads/:threadId')
  async get(@Req() req: Request, @Res() res: Response) {
    const trace = traceId(req);
    try {
      const item = await this.community.get(req.params.threadId);
      return item ? ok(res, trace, item, 200, 'Community thread fetched') : fail(res, trace, 404, 'Không tìm thấy thread Community');
    } catch (error) {
      return errorResponse(res, trace, error instanceof Error ? error.message : undefined);
    }
  }

  @Get('api/community/users/:userId')
  async publicUser(@Req() req: Request, @Res() res: Response) {
    const trace = traceId(req);
    try {
      const result = await this.community.publicUser(req.params.userId);
      return result ? ok(res, trace, result, 200, 'Public user profile fetched') : fail(res, trace, 404, 'Không tìm thấy hồ sơ công khai');
    } catch (error) {
      return errorResponse(res, trace, error instanceof Error ? error.message : undefined);
    }
  }

  @Post('api/community/threads')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async create(@Req() req: Request, @Res() res: Response) {
    const trace = traceId(req);
    try {
      const result = await this.community.create(body(req), actor(req));
      return result.error ? errorResponse(res, trace, result.error) : ok(res, trace, result.item, 201, 'Community thread created');
    } catch (error) {
      return errorResponse(res, trace, error instanceof Error ? error.message : undefined);
    }
  }

  @Patch('api/community/threads/:threadId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async update(@Req() req: Request, @Res() res: Response) {
    const trace = traceId(req);
    try {
      const result = await this.community.update(req.params.threadId, body(req), actor(req));
      return result.error ? errorResponse(res, trace, result.error) : ok(res, trace, result.item, 200, 'Community thread updated');
    } catch (error) {
      return errorResponse(res, trace, error instanceof Error ? error.message : undefined);
    }
  }

  @Delete('api/community/threads/:threadId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async remove(@Req() req: Request, @Res() res: Response) {
    const trace = traceId(req);
    try {
      const result = await this.community.remove(req.params.threadId, actor(req));
      return result.error ? errorResponse(res, trace, result.error) : ok(res, trace, result, 200, 'Community thread removed');
    } catch (error) {
      return errorResponse(res, trace, error instanceof Error ? error.message : undefined);
    }
  }

  @Post('api/community/threads/:threadId/replies')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async reply(@Req() req: Request, @Res() res: Response) {
    const trace = traceId(req);
    try {
      const result = await this.community.reply(req.params.threadId, body(req), actor(req));
      return result.error ? errorResponse(res, trace, result.error) : ok(res, trace, result.item, 201, 'Community reply created');
    } catch (error) {
      return errorResponse(res, trace, error instanceof Error ? error.message : undefined);
    }
  }

  @Patch('api/community/threads/:threadId/replies/:replyId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async updateReply(@Req() req: Request, @Res() res: Response) {
    const trace = traceId(req);
    try {
      const result = await this.community.updateReply(req.params.threadId, req.params.replyId, body(req), actor(req));
      return result.error ? errorResponse(res, trace, result.error) : ok(res, trace, result.item, 200, 'Community reply updated');
    } catch (error) {
      return errorResponse(res, trace, error instanceof Error ? error.message : undefined);
    }
  }

  @Delete('api/community/threads/:threadId/replies/:replyId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async removeReply(@Req() req: Request, @Res() res: Response) {
    const trace = traceId(req);
    try {
      const result = await this.community.removeReply(req.params.threadId, req.params.replyId, actor(req));
      return result.error ? errorResponse(res, trace, result.error) : ok(res, trace, result, 200, 'Community reply removed');
    } catch (error) {
      return errorResponse(res, trace, error instanceof Error ? error.message : undefined);
    }
  }

  @Post('api/community/threads/:threadId/reports')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async report(@Req() req: Request, @Res() res: Response) {
    const trace = traceId(req);
    try {
      const input = body(req);
      const result = await this.community.report(req.params.threadId, typeof input.replyId === 'string' ? input.replyId : undefined, input.reason, actor(req));
      return result.error ? errorResponse(res, trace, result.error) : ok(res, trace, result.item, 201, 'Community report created');
    } catch (error) {
      return errorResponse(res, trace, error instanceof Error ? error.message : undefined);
    }
  }

  @Get('api/admin/community/reports')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async reports(@Req() req: Request, @Res() res: Response) {
    const trace = traceId(req);
    const currentActor = actor(req);
    if (currentActor.role !== 'ADMIN') return fail(res, trace, 403, 'Admin only');
    try {
      const result = await this.community.listReports(req.query.status);
      return result.error ? errorResponse(res, trace, result.error) : ok(res, trace, result, 200, 'Community reports fetched');
    } catch (error) {
      return errorResponse(res, trace, error instanceof Error ? error.message : undefined);
    }
  }

  @Patch('api/admin/community/reports/:reportId')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async resolveReport(@Req() req: Request, @Res() res: Response) {
    const trace = traceId(req);
    const currentActor = actor(req);
    if (currentActor.role !== 'ADMIN') return fail(res, trace, 403, 'Admin only');
    try {
      const input = body(req);
      const result = await this.community.resolveReport(req.params.reportId, input.status, input.reason, currentActor, input.commandId);
      return result.error ? errorResponse(res, trace, result.error) : ok(res, trace, result.item, 200, 'Community report resolved');
    } catch (error) {
      return errorResponse(res, trace, error instanceof Error ? error.message : undefined);
    }
  }

  @Post('api/admin/community/threads/:threadId/moderate')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async moderate(@Req() req: Request, @Res() res: Response) {
    const trace = traceId(req);
    const currentActor = actor(req);
    if (currentActor.role !== 'ADMIN') return fail(res, trace, 403, 'Admin only');
    try {
      const input = body(req);
      const result = await this.community.moderate(req.params.threadId, input.action, input.reason, currentActor, input.commandId);
      return result.error ? errorResponse(res, trace, result.error) : ok(res, trace, result.item, 200, 'Community moderation applied');
    } catch (error) {
      return errorResponse(res, trace, error instanceof Error ? error.message : undefined);
    }
  }
}
