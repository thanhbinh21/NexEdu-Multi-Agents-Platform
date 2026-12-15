import { Controller, Get, Header, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@lms/nestjs-common';
import type { ApiResponse, CareerAnalysisInput, CareerMatchInput } from '@lms/types';
import { ActiveAccountGuard } from '../../../common/auth/active-account.guard.js';
import type { Request, Response } from '../../../common/http.js';
import { CareerIntelligenceError, CareerIntelligenceService } from './career-intelligence.service.js';
import { JdImportError } from './public-jd-import.js';

function actorId(req: Request): string {
  const value = req.headers['x-user-id'];
  return req.user?.userId || (Array.isArray(value) ? value[0] : value) || '';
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

function careerFailure(res: Response, trace: string, status: number, reason: string) {
  const messages: Record<string, string> = {
    AI_FEATURE_DISABLED: 'Career AI đang tạm bảo trì. Bạn vẫn có thể xem lộ trình đã lưu.',
    CAREER_FEATURE_UNAVAILABLE: 'Chưa thể kết nối Career AI. Vui lòng thử lại sau.',
    JD_URL_IMPORT_DISABLED_PASTE_TEXT: 'Chưa thể nhập JD từ liên kết. Bạn có thể dán nội dung JD để tiếp tục.',
    CAREER_REVIEW_STALE: 'Nội dung chuẩn đã thay đổi. Hãy tải lại bản xem trước và rà soát lựa chọn.',
    CAREER_GENERATION_CONSENT_STALE: 'Thông tin xử lý AI đã thay đổi. Hãy kiểm tra và xác nhận lại trước khi tiếp tục.',
    CAREER_GENERATION_UNKNOWN: 'Kết quả AI chưa được xác định. Hãy giữ yêu cầu hiện tại và kiểm tra lại sau.',
    CAREER_GENERATION_INVALID: 'Gợi ý sắp xếp bằng AI chưa hợp lệ. Lựa chọn của bạn vẫn được giữ để thử lại hoặc xem bản tiêu chuẩn.',
    CAREER_RATE_LIMITED: 'Hệ thống AI đang bận hoặc tạm đạt giới hạn. Bạn có thể thử lại sau ít phút hoặc xem bản tiêu chuẩn.',
    CAREER_NO_CANONICAL_CONTENT: 'Chưa có nội dung chuẩn phù hợp để AI đề xuất. Bạn vẫn có thể dùng bản xem trước hiện tại.',
  };
  return reply(res, trace, status, { reason }, messages[reason] ?? (status < 500 ? 'Thông tin chưa hợp lệ. Hãy rà soát lại yêu cầu.'
    : 'Chưa thể hoàn tất hỗ trợ AI. Lựa chọn của bạn vẫn được giữ để kiểm tra và thử lại.'));
}

@Controller()
@UseGuards(AuthGuard, ActiveAccountGuard)
export class CareerIntelligenceController {
  constructor(private readonly career: CareerIntelligenceService) {}

  @Get('api/roadmap-intelligence/capabilities')
  @Header('Cache-Control', 'no-store')
  async capabilities(@Req() req: Request, @Res() res: Response, @Query('operation') operation?: string): Promise<Response> {
    if (operation && operation !== 'ANALYSIS' && operation !== 'ROADMAP_GENERATION') return careerFailure(res, traceId(req), 422, 'INVALID_OPERATION');
    return this.run(req, res, () => operation ? this.career.capabilities(traceId(req), operation as 'ANALYSIS' | 'ROADMAP_GENERATION')
      : this.career.capabilities(traceId(req)), 'Đã tải khả năng hỗ trợ Career AI.');
  }

  @Post('api/roadmap-intelligence/import-jd-url')
  @Header('Cache-Control', 'no-store')
  async importJdUrl(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const url = object(req.body) ? req.body.url : undefined;
    return this.run(req, res, () => this.career.importJd(actorId(req), url), 'Đã nhập nội dung JD công khai.');
  }

  @Post('api/roadmap-intelligence/analyze')
  @Header('Cache-Control', 'no-store')
  async analyze(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.career.analyzeCareerSources(actorId(req), req.body as CareerAnalysisInput, traceId(req)), 'Đã phân tích nội dung CV/JD.');
  }

  @Post('api/roadmap-intelligence/match')
  @Header('Cache-Control', 'no-store')
  async match(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.career.match(actorId(req), req.body as CareerMatchInput, traceId(req)), 'Đã đối sánh lộ trình.');
  }

  @Post('api/roadmap-intelligence/generate-roadmap')
  @Header('Cache-Control', 'no-store')
  async generateRoadmap(@Req() req: Request, @Res() res: Response): Promise<Response> {
    return this.run(req, res, () => this.career.generateRoadmap(actorId(req), req.body, traceId(req)), 'Đã tạo đề xuất Roadmap. Hãy rà soát trước khi lưu.');
  }

  private async run<T>(req: Request, res: Response, operation: () => T | Promise<T>, message: string): Promise<Response> {
    try { return reply(res, traceId(req), 200, await operation(), message); }
    catch (error) {
      if (error instanceof CareerIntelligenceError) return careerFailure(res, traceId(req), error.statusCode, error.code);
      if (error instanceof JdImportError) return careerFailure(res, traceId(req), 400, 'INVALID_PUBLIC_JD_URL');
      return careerFailure(res, traceId(req), 503, 'CAREER_INTELLIGENCE_UNAVAILABLE');
    }
  }
}
