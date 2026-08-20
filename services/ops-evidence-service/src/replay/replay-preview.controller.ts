import { Body, Controller, HttpException, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { AdminGuard, readHeaderValue } from '@lms/nestjs-common';
import type { ApiResponse } from '@lms/types';
import type { Request } from 'express';
import { z } from 'zod';
import { replayTopics, ReplayPreviewService } from './replay-preview.service.js';

const previewSchema = z.object({
  topic: z.enum(replayTopics),
  correlationId: z.string().trim().min(1).max(128).nullable().optional().default(null),
  fromOccurredAt: z.coerce.date(),
  toOccurredAt: z.coerce.date(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  reason: z.string().trim().min(3).max(500),
  idempotencyKey: z.string().trim().regex(/^[A-Za-z0-9._:-]{8,128}$/),
}).superRefine((input, context) => {
  if (input.fromOccurredAt && input.toOccurredAt && input.fromOccurredAt > input.toOccurredAt) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['toOccurredAt'], message: 'must not precede fromOccurredAt' });
  }
  if (input.toOccurredAt.getTime() - input.fromOccurredAt.getTime() > 24 * 60 * 60 * 1_000) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['toOccurredAt'], message: 'range must not exceed 24 hours' });
  }
});

@Controller('ops/api/replays')
@UseGuards(AdminGuard)
export class ReplayPreviewController {
  constructor(private readonly previews: ReplayPreviewService) {}

  @Post('preview')
  async preview(
    @Req() request: Request & { userId?: string },
    @Body() body: unknown,
  ): Promise<ApiResponse<Awaited<ReturnType<ReplayPreviewService['preview']>>>> {
    const traceId = readHeaderValue(request.headers['x-trace-id']);
    const parsed = previewSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpException(
        { success: false, code: 400, message: 'Invalid replay preview request', data: null, trace_id: traceId } satisfies ApiResponse<null>,
        HttpStatus.BAD_REQUEST,
      );
    }
    if (!request.userId) {
      throw new HttpException(
        { success: false, code: 401, message: 'Unauthorized', data: null, trace_id: traceId } satisfies ApiResponse<null>,
        HttpStatus.UNAUTHORIZED,
      );
    }
    try {
      const data = await this.previews.preview(parsed.data, request.userId, traceId || null);
      return { success: true, code: 200, message: 'Replay preview generated', data, trace_id: traceId };
    } catch {
      throw new HttpException(
        { success: false, code: 500, message: 'Unable to generate replay preview', data: null, trace_id: traceId } satisfies ApiResponse<null>,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
