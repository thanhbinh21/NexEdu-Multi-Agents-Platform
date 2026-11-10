import crypto from 'node:crypto';
import { BadRequestException, Controller, Get, HttpException, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard, RoleGuard, Roles } from '@lms/nestjs-common';
import { z } from 'zod';
import type { Request, Response } from '../../common/http.js';
import { ActiveAccountGuard } from '../../auth/active-account.guard.js';
import { commandSchema, createJobSchema } from './transcription-contract.js';
import { TranscriptionService, saveTranscriptSchema, reviewTranscriptSchema } from './transcription.service.js';

@Controller('api/creator/courses/:courseId/lessons/:lessonId/transcription')
@UseGuards(AuthGuard, ActiveAccountGuard, RoleGuard)
@Roles('CREATOR')
export class TranscriptionController {
  constructor(private readonly service: TranscriptionService) {}
  private async respond(req: Request, res: Response, work: (actor: { userId: string; userRole: string; traceId: string }) => Promise<unknown>) {
    const traceId = String(req.headers['x-trace-id'] || crypto.randomUUID());
    try {
      const data = await work({ userId: req.user?.userId || '', userRole: req.user?.userRole || '', traceId });
      return res.status(200).json({ success: true, code: 200, message: 'Transcript request processed', data, trace_id: traceId });
    } catch (error) {
      const status = error instanceof z.ZodError ? 400 : error instanceof HttpException ? error.getStatus() : 500;
      const message = error instanceof z.ZodError ? error.issues[0]?.message : error instanceof HttpException ? error.message : 'Transcript tạm thời không khả dụng.';
      return res.status(status).json({ success: false, code: status, message, data: null, trace_id: traceId });
    }
  }
  @Get('capability') capability(@Req() req: Request, @Res() res: Response) {
    return this.respond(req, res, actor => this.service.capability(req.params.courseId, req.params.lessonId, actor));
  }
  @Get('transcripts') list(@Req() req: Request, @Res() res: Response) {
    return this.respond(req, res, actor => this.service.list(req.params.courseId, req.params.lessonId, actor));
  }
  @Post('jobs') create(@Req() req: Request, @Res() res: Response) {
    return this.respond(req, res, actor => this.service.create(req.params.courseId, req.params.lessonId, createJobSchema.parse(req.body), actor));
  }
  @Get('jobs/:jobId') read(@Req() req: Request, @Res() res: Response) {
    return this.respond(req, res, actor => this.service.readJob(req.params.courseId, req.params.lessonId, req.params.jobId, actor));
  }
  @Post('transcripts/:id/:operation') mutate(@Param('operation') operation: string, @Req() req: Request, @Res() res: Response) {
    return this.respond(req, res, actor => {
      if (!['save', 'select', 'review'].includes(operation)) throw new BadRequestException('Unknown transcript command');
      const schema = operation === 'save' ? saveTranscriptSchema : operation === 'review' ? reviewTranscriptSchema : commandSchema;
      return this.service.mutate(req.params.courseId, req.params.lessonId, req.params.id, operation as 'save' | 'select' | 'review', schema.parse(req.body), actor);
    });
  }
}
