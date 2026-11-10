import { HttpException, Injectable } from '@nestjs/common';
import { logger } from '@lms/logger';
import { Prisma } from '../../../generated/prisma/index.js';
import { PrismaService } from '../../../infrastructure/database/prisma.service.js';
import { computeContentHash } from '../../../lib/transcript-context.js';
import { writeLegacyTranscript } from '../legacy-transcript-write.js';
import { parseSubtitleContent } from '../subtitle-content.js';
import { z } from 'zod';

export type TranscriptCommandOutcome = { statusCode: number; message: string; data: unknown | null };

const legacyCommandSchema = z.object({ commandId: z.string().uuid().optional(), expectedRevision: z.number().int().nonnegative().optional() }).passthrough();
const manualTranscriptSchema = z.object({
  fullText: z.string().trim().min(1).max(500_000),
  segments: z.array(z.object({ start: z.number().finite().min(0), end: z.number().finite().positive(), text: z.string().trim().min(1).max(2000) }).strict().refine((s) => s.end > s.start)).max(10_000).optional(),
  language: z.string().regex(/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/).max(35).optional(),
}).passthrough();
const subtitleTranscriptSchema = z.object({
  subtitleText: z.string().max(1_000_000).optional(), fullText: z.string().max(1_000_000).optional(),
  language: z.string().regex(/^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/).max(35).optional(), fileName: z.string().max(255).optional(),
}).passthrough();

@Injectable()
export class TranscriptCommandService {
  constructor(private readonly prisma: PrismaService) {}

  private async canEditLesson(lessonId: string, userId: string, userRole: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      select: { id: true, chapter: { select: { course: { select: { instructorId: true } } } } },
    });
    if (!lesson) return { statusCode: 404, message: 'Lesson not found' } as const;
    if (lesson.chapter.course.instructorId !== userId && userRole.toLowerCase() !== 'admin') return { statusCode: 403, message: 'Forbidden' } as const;
    return { statusCode: 200, message: 'OK' } as const;
  }

  async createManual(lessonId: string, userId: string, userRole: string, traceId: string, body: unknown): Promise<TranscriptCommandOutcome> {
    try {
      const { fullText, segments, language } = manualTranscriptSchema.parse(body);
      const access = await this.canEditLesson(lessonId, userId, userRole);
      if (access.statusCode !== 200) return { ...access, data: null };
      const command = legacyCommandSchema.parse(body);
      const transcript = await writeLegacyTranscript(this.prisma, { userId, userRole, traceId }, lessonId,
        { ...command, operation: 'LEGACY_TRANSCRIPT_MANUAL', payload: body as Record<string, unknown> }, (tx) => tx.lessonTranscript.upsert({
          where: { id: `manual-${lessonId}` },
          create: {
            id: `manual-${lessonId}`, lessonId, sourceType: 'MANUAL', contentKind: 'VERBATIM_TRANSCRIPT', provider: 'manual',
            language: language || 'vi', status: 'READY', reviewStatus: 'PENDING', reviewedBy: null, reviewedAt: null,
            fullText, contentHash: computeContentHash(fullText), segments: segments === undefined ? Prisma.JsonNull : segments as Prisma.InputJsonValue,
            generatedAt: new Date(),
          },
          update: {
            sourceType: 'MANUAL', contentKind: 'VERBATIM_TRANSCRIPT', provider: 'manual', language: language || 'vi',
            status: 'READY', reviewStatus: 'PENDING', reviewedBy: null, reviewedAt: null, fullText,
            contentHash: computeContentHash(fullText), segments: segments === undefined ? Prisma.JsonNull : segments as Prisma.InputJsonValue,
            generatedAt: new Date(),
          },
        }));
      logger.info({ lessonId, userId, traceId }, 'Manual transcript created');
      return { statusCode: 201, message: 'Manual transcript saved', data: transcript };
    } catch (error) {
      if (error instanceof HttpException || error instanceof z.ZodError) {
        const statusCode = error instanceof HttpException ? error.getStatus() : 400;
        return { statusCode, message: error instanceof z.ZodError ? 'Invalid transcript input' : error.message, data: null };
      }
      logger.error({ errorCode: 'MANUAL_TRANSCRIPT_WRITE_FAILED', lessonId, traceId }, 'createManualTranscript failed');
      return { statusCode: 500, message: 'Internal Server Error', data: null };
    }
  }

  async createSubtitle(lessonId: string, userId: string, userRole: string, traceId: string, body: unknown): Promise<TranscriptCommandOutcome> {
    try {
      const { subtitleText, fullText, language, fileName } = subtitleTranscriptSchema.parse(body);
      const rawSubtitle = (subtitleText ?? fullText ?? '').trim();
      if (!rawSubtitle) return { statusCode: 400, message: 'Subtitle content cannot be empty', data: null };
      const access = await this.canEditLesson(lessonId, userId, userRole);
      if (access.statusCode !== 200) return { ...access, data: null };
      const parsed = parseSubtitleContent(rawSubtitle);
      if (!parsed.fullText) return { statusCode: 400, message: 'Subtitle has no readable text', data: null };
      const command = legacyCommandSchema.parse(body);
      const transcript = await writeLegacyTranscript(this.prisma, { userId, userRole, traceId }, lessonId,
        { ...command, operation: 'LEGACY_TRANSCRIPT_SUBTITLE', payload: body as Record<string, unknown> }, (tx) => tx.lessonTranscript.upsert({
          where: { id: `subtitle-${lessonId}` },
          create: {
            id: `subtitle-${lessonId}`, lessonId, sourceType: 'SUBTITLE_UPLOAD', contentKind: 'VERBATIM_TRANSCRIPT',
            provider: fileName ? `subtitle-upload:${fileName}` : 'subtitle-upload', language: language || 'vi', status: 'READY',
            reviewStatus: 'PENDING', reviewedBy: null, reviewedAt: null, fullText: parsed.fullText,
            segments: parsed.segments as Prisma.InputJsonValue, contentHash: computeContentHash(parsed.fullText), generatedAt: new Date(),
          },
          update: {
            sourceType: 'SUBTITLE_UPLOAD', contentKind: 'VERBATIM_TRANSCRIPT',
            provider: fileName ? `subtitle-upload:${fileName}` : 'subtitle-upload', language: language || 'vi', status: 'READY',
            reviewStatus: 'PENDING', reviewedBy: null, reviewedAt: null, fullText: parsed.fullText,
            segments: parsed.segments as Prisma.InputJsonValue, contentHash: computeContentHash(parsed.fullText),
            errorCode: null, errorMessage: null, generatedAt: new Date(),
          },
        }));
      logger.info({ lessonId, userId, traceId }, 'Subtitle transcript created');
      return { statusCode: 201, message: 'Subtitle transcript saved', data: transcript };
    } catch (error) {
      if (error instanceof HttpException || error instanceof z.ZodError) {
        const statusCode = error instanceof HttpException ? error.getStatus() : 400;
        return { statusCode, message: error instanceof z.ZodError ? 'Invalid transcript input' : error.message, data: null };
      }
      logger.error({ errorCode: 'SUBTITLE_TRANSCRIPT_WRITE_FAILED', lessonId, traceId }, 'createSubtitleTranscript failed');
      return { statusCode: 500, message: 'Internal Server Error', data: null };
    }
  }

  async review(lessonId: string, reviewerId: string, userRole: string, traceId: string, input: unknown): Promise<TranscriptCommandOutcome> {
    const { transcriptId, decision } = input as { transcriptId?: string; decision?: string };
    if (!transcriptId || !['APPROVED', 'REJECTED'].includes(decision || '')) return { statusCode: 400, message: 'transcriptId and APPROVED|REJECTED decision are required', data: null };
    const access = await this.canEditLesson(lessonId, reviewerId, userRole);
    if (access.statusCode !== 200) return { ...access, data: null };
    const transcript = await this.prisma.lessonTranscript.findFirst({ where: { id: transcriptId, lessonId, lessonVersionId: null } });
    if (!transcript || transcript.contentKind !== 'VERBATIM_TRANSCRIPT' || transcript.status !== 'READY') {
      return { statusCode: 409, message: 'Only ready verbatim transcripts can be reviewed', data: null };
    }
    const command = legacyCommandSchema.parse(input);
    const updated = await writeLegacyTranscript(this.prisma, { userId: reviewerId, userRole, traceId }, lessonId,
      { ...command, operation: 'LEGACY_TRANSCRIPT_REVIEW', payload: input as Record<string, unknown> }, (tx) => tx.lessonTranscript.update({
        where: { id: transcript.id }, data: { reviewStatus: decision!, reviewedBy: reviewerId, reviewedAt: new Date() },
      }));
    return { statusCode: 200, message: `Transcript ${decision?.toLowerCase()}`, data: updated };
  }
}
