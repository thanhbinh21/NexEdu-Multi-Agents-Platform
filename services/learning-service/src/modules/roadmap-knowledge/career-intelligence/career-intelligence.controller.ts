import { Controller, Get, Header, Post, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard, canonicalRole } from '@lms/nestjs-common';
import type { ApiResponse, CareerAnalysisInput, CareerMatchInput } from '@lms/types';
import { ActiveAccountGuard } from '../../../common/auth/active-account.guard.js';
import type { Request, Response } from '../../../common/http.js';
import { CareerIntelligenceError, CareerIntelligenceService } from './career-intelligence.service.js';
import { JdImportError } from './public-jd-import.js';

function actorId(req: Request): string {
  const value = req.headers['x-user-id'];
  return req.user?.userId || (Array.isArray(value) ? value[0] : value) || '';
}

function actorRole(req: Request): string {
  const value = req.headers['x-user-role'];
  return req.user?.userRole || (Array.isArray(value) ? value[0] : value) || '';
}

function traceId(req: Request): string {
  const value = req.headers['x-trace-id'];
  return Array.isArray(value) ? value[0] || '' : value || '';
}

function reply<T>(res: Response, trace: string, status: number, data: T | null, message: string): Response {
  const body: ApiResponse<T> = { success: status < 400, code: status, message, data, trace_id: trace };
  return res.status(status).json(body);
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Controller()
@UseGuards(AuthGuard, ActiveAccountGuard)
export class CareerIntelligenceController {
  constructor(private readonly career: CareerIntelligenceService) {}

  @Get('api/roadmap-intelligence/capabilities')
  @Header('Cache-Control', 'no-store')
  async capabilities(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.career.capabilities(traceId(req)), 'Career capabilities loaded');
  }

  @Post('api/roadmap-intelligence/import-jd-url')
  @Header('Cache-Control', 'no-store')
  async importJdUrl(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const url = object(req.body) ? req.body.url : undefined;
    return this.run(req, res, () => this.career.importJd(actorId(req), url), 'Public JD imported');
  }

  @Post('api/roadmap-intelligence/analyze')
  @Header('Cache-Control', 'no-store')
  async analyze(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.career.analyzeCareerSources(actorId(req), req.body as CareerAnalysisInput, traceId(req)), 'Career sources analyzed');
  }

  @Post('api/roadmap-intelligence/match')
  @Header('Cache-Control', 'no-store')
  async match(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.career.match(actorId(req), req.body as CareerMatchInput), 'Career roadmaps matched');
  }

  private async run<T>(req: Request, res: Response, operation: () => T | Promise<T>, message: string): Promise<Response> {
    const role = canonicalRole(actorRole(req));
    if (role !== 'learner' && role !== 'admin') return reply(res, traceId(req), 403, null, 'CAREER_ROLE_FORBIDDEN');
    try { return reply(res, traceId(req), 200, await operation(), message); }
    catch (error) {
      if (error instanceof CareerIntelligenceError) return reply(res, traceId(req), error.statusCode, null, error.code);
      if (error instanceof JdImportError) return reply(res, traceId(req), 400, null, `INVALID_PUBLIC_JD_URL: ${error.message}`);
      return reply(res, traceId(req), 503, null, 'CAREER_INTELLIGENCE_UNAVAILABLE');
    }
  }
}
