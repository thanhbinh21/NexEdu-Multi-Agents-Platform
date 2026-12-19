import crypto from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { Prisma } from '../../generated/prisma/index.js';
import { checkCreatorMutationEligibility } from '../../infrastructure/clients/auth-client.js';
import { fetchInternalMediaReadiness } from '../../infrastructure/clients/media-client.js';
import { withCourseDraftLock } from '../../modules/curriculum/application/course-authoring-command.js';
import { findExistingCreatorCommandReceipt, runCreatorWorkflowCommand } from '../../modules/creator-path/application/creator-workflow-command.js';
import { getAiTranscriptionProfile, type AiTranscriptionProfile } from '../../infrastructure/clients/ai-transcription-client.js';
import { commandSchema, createJobSchema, MAX_VIDEO_SECONDS, readTranscriptionConfig, segmentsSchema, TRANSCRIPTION_VERSION } from './transcription-contract.js';
import { probeTranscriptionTools } from './transcription-audio.js';
import { CAPTION_CONTENT_KINDS } from '../../lib/transcript-context.js';

export interface TranscriptActor { userId: string; userRole: string; traceId?: string }
export type JobRow = Prisma.TranscriptJobGetPayload<Record<string, never>>;
export const jobDto = (row: JobRow) => ({ id: row.id, status: row.status, phase: row.phase, errorCode: row.lastError, transcriptId: row.transcriptId, createdAt: row.createdAt.toISOString() });
export const saveTranscriptSchema = commandSchema.extend({ segments: z.array(z.object({ start: z.number(), end: z.number(), text: z.string() }).strict()).min(1).max(10000) }).strict();
export const reviewTranscriptSchema = commandSchema.extend({ decision: z.enum(['APPROVED', 'REJECTED']) }).strict();

function providerReady(config: ReturnType<typeof readTranscriptionConfig>, profile: AiTranscriptionProfile | null) {
  return config.mode === 'mock' || Boolean(profile?.enabled && profile.model
    && profile.mode === config.mode && profile.provider === config.provider);
}

@Injectable()
export class TranscriptionService {
  constructor(private readonly prisma: PrismaService) {}

  async authorize(actor: TranscriptActor) {
    if (actor.userRole.toUpperCase() !== 'CREATOR') throw new ForbiddenException('Cần tài khoản Creator.');
    const decision = await checkCreatorMutationEligibility(actor.userId, 'CREATOR', actor.traceId);
    if (!decision.allowed) {
      if (decision.statusCode === 503) throw new ServiceUnavailableException('Chưa xác minh được quyền Creator.');
      throw new ForbiddenException('Creator hoặc credential không hoạt động.');
    }
    const e = decision.eligibility;
    if (e?.role !== 'CREATOR' || e.accountStatus !== 'ACTIVE' || !e.eligible || e.credentialStatus !== 'ACTIVE' || e.credential?.status !== 'ACTIVE') {
      throw new ForbiddenException('Cần Creator và credential ACTIVE.');
    }
  }

  async owned(courseId: string, lessonId: string, actor: TranscriptActor) {
    await this.authorize(actor);
    const lesson = await this.prisma.lesson.findFirst({ where: {
      id: lessonId, draftRemovedAt: null, chapter: { courseId, draftRemovedAt: null, course: { instructorId: actor.userId } },
    }, include: { chapter: { include: { course: true } } } });
    if (!lesson) throw new NotFoundException('Không tìm thấy lesson của Creator.');
    return lesson;
  }

  async capability(courseId: string, lessonId: string, actor: TranscriptActor) {
    const lesson = await this.owned(courseId, lessonId, actor);
    const config = readTranscriptionConfig();
    const tools = config.enabled ? await probeTranscriptionTools() : false;
    const aiProfile = config.enabled && (config.mode === 'openai-compatible' || config.mode === 'cloudflare') ? await getAiTranscriptionProfile(actor.traceId) : null;
    const source = lesson.sourceType === 'UPLOAD' && Boolean(lesson.mediaAssetId);
    const enabled = config.enabled && tools && source && providerReady(config, aiProfile);
    return { enabled, mode: config.enabled ? config.mode : 'disabled', provider: aiProfile?.provider ?? config.provider, model: aiProfile?.model ?? config.model,
      unqualifiedTest: enabled && Boolean(aiProfile?.unqualifiedTest),
      maxDurationSec: MAX_VIDEO_SECONDS, actorDailySeconds: config.actorSeconds, projectDailySeconds: config.projectSeconds,
      message: !source ? 'AI transcript chỉ hỗ trợ video upload đã lưu.' : !config.enabled ? 'AI transcript đang tắt hoặc chưa đạt qualification. Bạn vẫn có thể nhập transcript thủ công.'
        : !tools ? 'Chưa có công cụ xử lý audio.' : config.mode === 'mock' ? 'Development mock: không gọi AI provider.'
          : (!enabled || !aiProfile) ? 'Chưa thể tạo transcript tự động. Bạn vẫn có thể nhập transcript thủ công.'
            : aiProfile.message };
  }

  async list(courseId: string, lessonId: string, actor: TranscriptActor) {
    const lesson = await this.owned(courseId, lessonId, actor);
    const [rows, job] = await Promise.all([
      this.prisma.lessonTranscript.findMany({ where: { lessonId, lessonVersionId: null, contentKind: { in: CAPTION_CONTENT_KINDS } }, orderBy: { createdAt: 'desc' } }),
      this.prisma.transcriptJob.findFirst({ where: { lessonId, actorId: actor.userId }, orderBy: { createdAt: 'desc' } }),
    ]);
    const selections = (lesson.transcriptSelections || {}) as Record<string, string>;
    return { revision: lesson.chapter.course.draftRevision, transcripts: rows.map(row => ({
      id: row.id, language: row.language, sourceLanguage: row.sourceLanguage, contentKind: row.contentKind, sourceType: row.sourceType, provider: row.provider, model: row.model,
      status: row.status, reviewStatus: row.reviewStatus, fullText: row.fullText, segments: Array.isArray(row.segments) ? row.segments : [],
      durationSec: row.durationExactSec ?? row.durationSec, parentTranscriptId: row.parentTranscriptId, mediaAssetId: row.mediaAssetId,
      selected: selections[row.language] === row.id, stale: row.status === 'STALE' || Boolean(row.mediaAssetId && row.mediaAssetId !== lesson.mediaAssetId),
      createdAt: row.createdAt.toISOString(),
    })), job: job ? jobDto(job) : null };
  }

  async readJob(courseId: string, lessonId: string, id: string, actor: TranscriptActor) {
    await this.owned(courseId, lessonId, actor);
    const row = await this.prisma.transcriptJob.findFirst({ where: { id, lessonId, actorId: actor.userId } });
    if (!row) throw new NotFoundException('Không tìm thấy job.');
    return jobDto(row);
  }

  private async reusableCaption(tx: Prisma.TransactionClient, actorId: string, digest: string,
    provider: string, model: string, targetLanguage?: 'vi' | 'en') {
    const candidates = await tx.lessonTranscript.findMany({ where: {
      videoHash: digest, sourceType: 'AUTO_STT',
      contentKind: targetLanguage ? { in: CAPTION_CONTENT_KINDS } : 'VERBATIM_TRANSCRIPT', status: 'READY',
      ...(targetLanguage ? { language: targetLanguage } : {}),
      reviewStatus: 'APPROVED', mediaAssetId: { not: null }, provider, model,
      lesson: { draftRemovedAt: null, chapter: { draftRemovedAt: null,
        course: { instructorId: actorId, status: { not: 'ARCHIVED' } } } },
    }, orderBy: { createdAt: 'desc' }, take: 10 });
    for (const source of candidates) {
      // Historical language was only an ASR hint; never treat it as detected provenance.
      if (targetLanguage && (!['vi', 'en'].includes(source.sourceLanguage || '')
        || (source.contentKind === 'VERBATIM_TRANSCRIPT' && source.sourceLanguage !== targetLanguage)
        || (source.contentKind === 'TRANSLATED_TRANSCRIPT' && source.sourceLanguage === targetLanguage))) continue;
      if (source.contentKind === 'TRANSLATED_TRANSCRIPT' && !['vi', 'en'].includes(source.sourceLanguage || '')) continue;
      if (source.lessonVersionId) {
        // Only an authentic published snapshot may outlive the mutable draft's media binding.
        const snapshot = await tx.lessonVersion.findFirst({ where: {
          id: source.lessonVersionId, stableLessonKey: `lesson:${source.lessonId}`, mediaAssetId: source.mediaAssetId,
          sectionVersion: { courseVersion: { status: 'PUBLISHED', publishedAt: { not: null },
            course: { instructorId: actorId, status: { not: 'ARCHIVED' },
              chapters: { some: { lessons: { some: { id: source.lessonId } } } } } } },
        }, select: { id: true } });
        if (!snapshot) continue;
      }
      const duration = source.durationExactSec;
      if (!duration || !Number.isFinite(duration) || duration <= 0 || duration > MAX_VIDEO_SECONDS) continue;
      const checked = segmentsSchema(duration).safeParse(source.segments);
      if (!checked.success || checked.data.map(segment => segment.text).join(' ') !== source.fullText?.trim()) continue;
      return { source, segments: checked.data, duration };
    }
    return null;
  }

  async create(courseId: string, lessonId: string, input: z.infer<typeof createJobSchema>, actor: TranscriptActor) {
    const lesson = await this.owned(courseId, lessonId, actor);
    // Replay remains readable while disabled, but no new dispatch is allowed.
    const receipt = await findExistingCreatorCommandReceipt<{ jobId: string; revision: number }>(this.prisma, actor.userId, input.commandId, {
      operation: 'TRANSCRIPTION_CREATE', subjectType: 'LESSON_TRANSCRIPTION', subjectId: lessonId,
      payload: { courseId, lessonId, ...input },
    });
    if (receipt) return { ...receipt.result, replayed: true };
    const initialConfig = readTranscriptionConfig();
    const aiProfile = (initialConfig.mode === 'openai-compatible' || initialConfig.mode === 'cloudflare') ? await getAiTranscriptionProfile(actor.traceId) : null;
    if (!initialConfig.enabled || !providerReady(initialConfig, aiProfile)) {
      throw new ServiceUnavailableException('AI transcript chưa khả dụng.');
    }
    if (input.targetLanguage && initialConfig.mode !== 'mock' && aiProfile?.provider !== 'cloudflare') {
      throw new BadRequestException('Chức năng dịch transcript chưa khả dụng với cấu hình hiện tại.');
    }
    if (lesson.sourceType !== 'UPLOAD' || !lesson.mediaAssetId) throw new BadRequestException('Cần video upload đã lưu.');
    const source = (await fetchInternalMediaReadiness([lesson.mediaAssetId], actor.traceId)).get(lesson.mediaAssetId);
    const digest = source?.contentSha256;
    if (!digest) throw new ServiceUnavailableException('Chưa xác minh được nội dung video.');
    if (source.uploaderId !== actor.userId) throw new ForbiddenException('Video không thuộc Creator.');
    if (source.courseId !== courseId || source.lessonId !== lessonId || source.type !== 'VIDEO' || !['UPLOADED', 'PROCESSED'].includes(source.status)) {
      throw new BadRequestException('AI chỉ nhận video upload đã sẵn sàng và gắn trực tiếp với lesson này.');
    }
    return runCreatorWorkflowCommand(this.prisma, { actorId: actor.userId, commandId: input.commandId,
      operation: 'TRANSCRIPTION_CREATE', subjectType: 'LESSON_TRANSCRIPTION', subjectId: lessonId, courseId,
      payload: { courseId, lessonId, ...input }, traceId: actor.traceId }, async tx => {
      const config = readTranscriptionConfig();
      if (!config.enabled || !await probeTranscriptionTools()) throw new ServiceUnavailableException('AI transcript chưa khả dụng.');
      if (!providerReady(config, aiProfile)) throw new ServiceUnavailableException('AI transcript chưa khả dụng.');
      const locked = await withCourseDraftLock(tx, courseId, input.expectedRevision, actor);
      if (locked.course.status === 'ARCHIVED') throw new ConflictException('Course đã archive.');
      const current = await tx.lesson.findFirst({ where: { id: lessonId, draftRemovedAt: null, chapter: { courseId, draftRemovedAt: null } } });
      if (!current || current.sourceType !== 'UPLOAD' || !current.mediaAssetId) throw new BadRequestException('Cần video upload đã lưu.');
      if (current.mediaAssetId !== lesson.mediaAssetId) throw new ConflictException('STALE_MEDIA');
      const active = await tx.transcriptJob.findFirst({ where: { lessonId, status: { in: ['QUEUED', 'PROCESSING'] } } });
      if (active) throw new ConflictException('Lesson đang có job. Hãy chờ kết quả.');
      // Legacy language remains an ASR hint; targeted commands require the exact output language.
      // An approved result for this owner's identical media needs no new provider dispatch.
      const reusable = config.mode === 'mock' ? null : await this.reusableCaption(tx, actor.userId, digest,
        aiProfile!.provider, aiProfile!.model!, input.targetLanguage);
      const jobId = crypto.randomUUID();
      const transcriptId = `stt-${jobId}`;
      // No network call under draft lock. Media ownership/readiness is verified by worker before dispatch.
      const job = await tx.transcriptJob.create({ data: { id: jobId, lessonId, actorId: actor.userId, mediaAssetId: current.mediaAssetId,
        sourceType: 'UPLOAD', language: input.language, targetLanguage: input.targetLanguage, provider: config.mode === 'mock' ? 'mock' : aiProfile!.provider,
        model: config.mode === 'mock' ? config.model : aiProfile!.model!, phase: 'QUEUED',
        sourceUrl: null, videoHash: digest, status: reusable ? 'COMPLETED' : 'QUEUED',
        ...(reusable ? { phase: 'COMPLETED', transcriptId, completedAt: new Date() } : {}) } });
      if (reusable) {
        const { source: prior, segments, duration } = reusable;
        const fullText = segments.map(segment => segment.text).join(' ');
        await tx.lessonTranscript.create({ data: {
          id: transcriptId, lessonId, sourceType: 'AUTO_STT', contentKind: prior.contentKind,
          sourceLanguage: prior.sourceLanguage,
          status: 'READY', reviewStatus: 'PENDING', language: prior.language, provider: prior.provider, model: prior.model,
          parentTranscriptId: prior.id, mediaAssetId: current.mediaAssetId, videoHash: digest, jobId: job.id,
          durationSec: Math.ceil(duration), durationExactSec: duration, fullText, segments, generatedAt: prior.generatedAt,
          contentHash: crypto.createHash('sha256').update(JSON.stringify({ fullText, segments, version: TRANSCRIPTION_VERSION })).digest('hex'),
        } });
      }
      return { result: { jobId: job.id, revision: lesson.chapter.course.draftRevision }, fromState: {}, toState: { jobId: job.id } };
    });
  }

  async mutate(courseId: string, lessonId: string, id: string, operation: 'save' | 'select' | 'review',
    input: z.infer<typeof commandSchema> & { segments?: unknown; decision?: 'APPROVED' | 'REJECTED' }, actor: TranscriptActor) {
    const lesson = await this.owned(courseId, lessonId, actor);
    const receipt = await findExistingCreatorCommandReceipt<{ transcriptId: string; revision: number }>(this.prisma, actor.userId, input.commandId, {
      operation: `TRANSCRIPT_${operation.toUpperCase()}`, subjectType: 'LESSON_TRANSCRIPT', subjectId: id,
      payload: { courseId, lessonId, transcriptId: id, ...input },
    });
    if (receipt) return { ...receipt.result, replayed: true };
    // Resolve provider-independent source identity before entering the database transaction.
    const assets = lesson.mediaAssetId ? await fetchInternalMediaReadiness([lesson.mediaAssetId], actor.traceId) : null;
    const digest = assets?.get(lesson.mediaAssetId!)?.contentSha256;
    return runCreatorWorkflowCommand(this.prisma, { actorId: actor.userId, commandId: input.commandId, operation: `TRANSCRIPT_${operation.toUpperCase()}`,
      subjectType: 'LESSON_TRANSCRIPT', subjectId: id, courseId, payload: { courseId, lessonId, transcriptId: id, ...input }, traceId: actor.traceId }, async tx => {
      const locked = await withCourseDraftLock(tx, courseId, input.expectedRevision, actor);
      if (locked.course.status === 'ARCHIVED') throw new ConflictException('Course đã archive.');
      const current = await tx.lesson.findFirst({ where: { id: lessonId, draftRemovedAt: null, chapter: { courseId, draftRemovedAt: null } } });
      const row = await tx.lessonTranscript.findFirst({ where: { id, lessonId, lessonVersionId: null, contentKind: { in: CAPTION_CONTENT_KINDS }, status: 'READY' } });
      if (!current || !row) throw new NotFoundException('Không có bản transcript có thể sửa.');
      if (current.mediaAssetId !== lesson.mediaAssetId || (row.mediaAssetId && row.mediaAssetId !== current.mediaAssetId)
        || (row.mediaAssetId && row.videoHash && (!digest || digest !== row.videoHash))) throw new ConflictException('STALE_MEDIA: Video đã thay đổi hoặc chưa xác minh được nguồn.');
      let transcriptId = row.id;
      if (operation === 'save') {
        const parsed = segmentsSchema(row.durationExactSec ?? (row.durationSec || current.duration || MAX_VIDEO_SECONDS)).safeParse(input.segments);
        if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message || 'Invalid segments');
        const fullText = parsed.data.map(s => s.text).join(' ');
        transcriptId = crypto.randomUUID();
        await tx.lessonTranscript.create({ data: { lessonId, id: transcriptId, sourceType: row.sourceType, contentKind: row.contentKind, sourceLanguage: row.sourceLanguage,
          language: row.language, provider: row.provider, model: row.model, mediaAssetId: row.mediaAssetId, parentTranscriptId: row.id,
          status: 'READY', reviewStatus: 'PENDING', fullText, segments: parsed.data, durationSec: row.durationSec, durationExactSec: row.durationExactSec,
          videoHash: row.videoHash, contentHash: crypto.createHash('sha256').update(JSON.stringify(parsed.data)).digest('hex'), jobId: row.jobId } });
        const selections = { ...((current.transcriptSelections || {}) as Record<string, string>) };
        if (selections[row.language] === row.id) {
          selections[row.language] = transcriptId;
          await tx.lesson.update({ where: { id: lessonId }, data: { transcriptSelections: selections } });
        }
      } else if (operation === 'select') {
        const selections = { ...((current.transcriptSelections || {}) as Record<string, string>), [row.language]: row.id };
        await tx.lesson.update({ where: { id: lessonId }, data: { transcriptSelections: selections } });
      } else {
        if (input.decision === 'APPROVED') {
          const selections = { ...((current.transcriptSelections || {}) as Record<string, string>), [row.language]: row.id };
          await tx.lesson.update({ where: { id: lessonId }, data: { transcriptSelections: selections } });
        }
        await tx.lessonTranscript.update({ where: { id: row.id }, data: { reviewStatus: input.decision, reviewedBy: actor.userId, reviewedAt: new Date() } });
      }
      await tx.course.update({ where: { id: courseId }, data: { draftRevision: locked.nextRevision, draftEditorIds: locked.editorIds } });
      return { result: { transcriptId, revision: locked.nextRevision }, fromState: { transcriptId: row.id }, toState: { transcriptId } };
    });
  }
}
