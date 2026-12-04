import { Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard, canonicalRole, CreatorGuard } from '@lms/nestjs-common';
import {
  creatorPracticeSubmissionInputSchema,
  creatorPracticeSubmissionQueueQuerySchema,
  creatorPracticeSubmissionReviewInputSchema,
  type ApiResponse,
} from '@lms/types';
import { z } from 'zod';
import { ActiveAccountGuard } from '../../../common/auth/active-account.guard.js';
import type { Request, Response } from '../../../common/http.js';
import { CreatorPracticeSubmissionService, CreatorPracticeSubmissionServiceError } from './creator-practice-submission.service.js';

const historyQuerySchema = z.object({
  courseVersionId: z.string().trim().min(1).max(160),
  lessonVersionId: z.string().trim().min(1).max(160),
});
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;
const SAFE_ROUTE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/;
const PRACTICE_KEY_PATTERN = /^[a-z0-9][a-z0-9._:-]{1,159}$/;

function headerValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] || '' : value || '';
}

function actorId(req: Request): string {
  return req.user?.userId?.trim() || headerValue(req.headers['x-user-id']).trim();
}

function actorRole(req: Request): string {
  return canonicalRole(req.user?.userRole || headerValue(req.headers['x-user-role']));
}

function traceId(req: Request): string {
  return headerValue(req.headers['x-trace-id']);
}

function hasSafePracticeRoute(req: Request): boolean {
  return SAFE_ROUTE_ID_PATTERN.test(req.params.courseId || '')
    && !['.', '..'].includes(req.params.courseId || '')
    && PRACTICE_KEY_PATTERN.test(req.params.practiceKey || '');
}

function hasSafeSubmissionId(id: string | undefined): boolean {
  return SAFE_ROUTE_ID_PATTERN.test(id || '') && !['.', '..'].includes(id || '');
}

function respond<T>(res: Response, trace: string, status: number, message: string, data: T): Response {
  const body: ApiResponse<T> = { success: status < 400, code: status, message, data, trace_id: trace };
  return res.status(status).json(body);
}

function respondError(res: Response, trace: string, error: unknown): Response {
  if (error instanceof CreatorPracticeSubmissionServiceError) {
    return respond(res, trace, error.statusCode, error.message, null);
  }
  return respond(res, trace, 500, 'Chưa xử lý được bài thực hành. Hãy thử lại sau.', null);
}

@Controller()
export class CreatorPracticeSubmissionController {
  constructor(private readonly submissions: CreatorPracticeSubmissionService) {}

  @Get('api/learn/:courseId/practices/:practiceKey/submissions')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async listMine(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    if (!hasSafePracticeRoute(req)) return respond(res, trace, 400, 'Định danh bài thực hành chưa hợp lệ.', null);
    const parsed = historyQuerySchema.safeParse(req.query);
    if (!parsed.success) return respond(res, trace, 400, 'Yêu cầu phiên bản bài thực hành chưa hợp lệ.', null);
    try {
      const data = await this.submissions.listMine({
        actorId: actorId(req),
        courseId: req.params.courseId,
        practiceKey: req.params.practiceKey,
        courseVersionId: parsed.data.courseVersionId,
        lessonVersionId: parsed.data.lessonVersionId,
      });
      return respond(res, trace, 200, 'Đã tải lịch sử bài thực hành.', data);
    } catch (error) {
      return respondError(res, trace, error);
    }
  }

  @Post('api/learn/:courseId/practices/:practiceKey/submissions')
  @UseGuards(AuthGuard, ActiveAccountGuard)
  async submit(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    if (!hasSafePracticeRoute(req)) return respond(res, trace, 400, 'Định danh bài thực hành chưa hợp lệ.', null);
    const parsed = creatorPracticeSubmissionInputSchema.safeParse(req.body);
    if (!parsed.success) return respond(res, trace, 400, 'Câu trả lời cần có nội dung hoặc đường dẫn hợp lệ.', null);
    const idempotencyKey = headerValue(req.headers['x-idempotency-key']);
    if (!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) return respond(res, trace, 400, 'Yêu cầu gửi bài không hợp lệ. Hãy thử lại.', null);
    try {
      const result = await this.submissions.submit({
        actorId: actorId(req),
        courseId: req.params.courseId,
        practiceKey: req.params.practiceKey,
        idempotencyKey,
        input: parsed.data,
        traceId: trace,
      });
      return respond(res, trace, result.replayed ? 200 : 201, result.replayed ? 'Bài thực hành đã được ghi nhận trước đó.' : 'Đã gửi bài thực hành để Creator kiểm tra.', result.submission);
    } catch (error) {
      return respondError(res, trace, error);
    }
  }

  @Get('api/instructor/creator-practice-submissions')
  @UseGuards(AuthGuard, ActiveAccountGuard, CreatorGuard)
  async listQueue(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    if (actorRole(req) !== 'creator') return respond(res, trace, 403, 'Chỉ Creator sở hữu Content mới xem được hàng chờ kiểm tra.', null);
    const parsed = creatorPracticeSubmissionQueueQuerySchema.safeParse(req.query);
    if (!parsed.success) return respond(res, trace, 400, 'Bộ lọc hàng chờ kiểm tra chưa hợp lệ.', null);
    try {
      const data = await this.submissions.listCreatorQueue({ actorId: actorId(req), traceId: trace, ...parsed.data });
      return respond(res, trace, 200, 'Đã tải hàng chờ bài thực hành.', data);
    } catch (error) {
      return respondError(res, trace, error);
    }
  }

  @Get('api/instructor/creator-practice-submissions/:submissionId/history')
  @UseGuards(AuthGuard, ActiveAccountGuard, CreatorGuard)
  async listCreatorHistory(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    if (actorRole(req) !== 'creator') return respond(res, trace, 403, 'Chỉ Creator sở hữu Content mới xem được lịch sử bài nộp.', null);
    if (!hasSafeSubmissionId(req.params.submissionId)) return respond(res, trace, 400, 'Định danh bài nộp chưa hợp lệ.', null);
    try {
      const data = await this.submissions.listCreatorHistory({ actorId: actorId(req), submissionId: req.params.submissionId, traceId: trace });
      return respond(res, trace, 200, 'Đã tải lịch sử bài nộp.', data);
    } catch (error) {
      return respondError(res, trace, error);
    }
  }

  @Post('api/creator-practice-submissions/:submissionId/review')
  @UseGuards(AuthGuard, ActiveAccountGuard, CreatorGuard)
  async review(@Req() req: Request, @Res() res: Response): Promise<Response> {
    const trace = traceId(req);
    if (actorRole(req) !== 'creator') return respond(res, trace, 403, 'Chỉ Creator sở hữu Content mới đánh giá được bài nộp.', null);
    if (!hasSafeSubmissionId(req.params.submissionId)) return respond(res, trace, 400, 'Định danh bài nộp chưa hợp lệ.', null);
    const parsed = creatorPracticeSubmissionReviewInputSchema.safeParse(req.body);
    if (!parsed.success) return respond(res, trace, 400, 'Khi yêu cầu làm lại, Creator cần ghi rõ góp ý.', null);
    try {
      const data = await this.submissions.review({ actorId: actorId(req), submissionId: req.params.submissionId, traceId: trace, input: parsed.data });
      return respond(res, trace, 200, 'Đã lưu kết quả đánh giá.', data);
    } catch (error) {
      return respondError(res, trace, error);
    }
  }
}
