import { Controller, Get, Post, Put, Param, Query, Req, Res, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import { ActiveAccountGuard } from '../auth/active-account.guard.js';
import type { Request, Response } from '../common/http.js';
import { KnowledgeLearningError, KnowledgeLearningService } from './knowledge-learning.service.js';

function actorId(req: Request): string {
  const value = req.headers['x-user-id'];
  return req.user?.userId || (Array.isArray(value) ? value[0] : value) || '';
}

function traceId(req: Request): string {
  const value = req.headers['x-trace-id'];
  return Array.isArray(value) ? value[0] || '' : value || '';
}

function respond<T>(res: Response, status: number, trace: string, data: T | null, message: string): Response {
  const body: ApiResponse<T> = { success: status < 400, code: status, message, data, trace_id: trace };
  return res.status(status).json(body);
}

@Controller()
export class KnowledgeLearningController {
  constructor(private readonly knowledgeLearning: KnowledgeLearningService) {}

  @Post('api/knowledge-learning-paths/expand')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async expand(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.knowledgeLearning.expand(req.body), 'Knowledge path expanded');
  }

  @Get('api/knowledge-learning-paths')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async listPaths(@Query('status') status: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.knowledgeLearning.listPaths(actorId(req), status), 'Knowledge paths loaded');
  }

  @Post('api/knowledge-learning-paths')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async createPath(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.knowledgeLearning.createPath(actorId(req), req.body), 'Knowledge path created', 201);
  }

  @Get('api/knowledge-learning-paths/:id')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async getPath(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.knowledgeLearning.getPath(actorId(req), id), 'Knowledge path loaded');
  }

  @Put('api/knowledge-learning-paths/:id')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async updatePath(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.knowledgeLearning.updatePath(actorId(req), id, req.body), 'Knowledge path saved');
  }

  @Post('api/knowledge-learning-paths/:id/archive')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async archivePath(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const body = req.body;
    const revision = typeof body === 'object' && body !== null && !Array.isArray(body)
      ? (body as Record<string, unknown>).expectedRevision : undefined;
    return this.run(req, res, () => this.knowledgeLearning.archivePath(actorId(req), id, Number(revision)), 'Knowledge path archived');
  }

  @Get('api/knowledge-learning-paths/:id/review-questions')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async pathQuestions(@Param('id') id: string, @Query('unitNodeId') unitNodeId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.knowledgeLearning.getPathQuestions(actorId(req), id, unitNodeId), 'Pinned review questions loaded');
  }

  @Post('api/knowledge-learning-paths/:id/reviews')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async pathReview(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.knowledgeLearning.recordPathReview(actorId(req), id, req.body), 'Knowledge review recorded', 201);
  }

  @Get('api/knowledge-learning-paths/:id/reviews')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async pathReviewHistory(@Param('id') id: string, @Query('unitNodeId') unitNodeId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.knowledgeLearning.listPathReviews(actorId(req), id, unitNodeId), 'Knowledge review history loaded');
  }

  @Get('api/knowledge-units/:unitNodeId/review-questions')
  async unitQuestions(@Param('unitNodeId') unitNodeId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.knowledgeLearning.getUnitQuestions(unitNodeId), 'Review questions loaded');
  }

  @Post('api/knowledge-units/:unitNodeId/reviews')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async unitReview(@Param('unitNodeId') unitNodeId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.knowledgeLearning.recordUnitReview(actorId(req), unitNodeId, req.body), 'Knowledge review recorded', 201);
  }

  @Get('api/knowledge-units/:unitNodeId/reviews')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async unitReviewHistory(@Param('unitNodeId') unitNodeId: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.knowledgeLearning.listUnitReviews(actorId(req), unitNodeId), 'Knowledge review history loaded');
  }

  private async run<T>(req: Request, res: Response, operation: () => Promise<T>, message: string, status = 200): Promise<Response> {
    try { return respond(res, status, traceId(req), await operation(), message); }
    catch (error) {
      if (error instanceof KnowledgeLearningError) return respond(res, error.statusCode, traceId(req), null, error.message);
      if (error instanceof ServiceUnavailableException) return respond(res, 503, traceId(req), null, 'Knowledge foundation is temporarily unavailable; keep your changes and retry');
      return respond(res, 503, traceId(req), null, 'Knowledge learning service is temporarily unavailable; keep your changes and retry');
    }
  }
}
