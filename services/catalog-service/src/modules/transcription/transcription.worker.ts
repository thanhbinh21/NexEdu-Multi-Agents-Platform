import crypto from 'node:crypto';
import { openAsBlob } from 'node:fs';
import { mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { internalHeaders } from '@lms/nestjs-common';
import { logger } from '@lms/logger';
import { PrismaService } from '../../infrastructure/database/prisma.service.js';
import { withCourseDraftLock } from '../../modules/curriculum/application/course-authoring-command.js';
import { fetchInternalMediaReadiness } from '../../infrastructure/clients/media-client.js';
import { isCourseEmbeddedWorkersEnabled } from '../../lib/process-mode.js';
import { AiTranscriptionClientError, deleteAiTranscriptionProviderFile, requestAiTranscription } from '../../infrastructure/clients/ai-transcription-client.js';
import { TranscriptionService, type JobRow } from './transcription.service.js';
import { MAX_MEDIA_BYTES, readTranscriptionConfig, TRANSCRIPTION_VERSION, type Segment } from './transcription-contract.js';
import { extractTranscriptionAudio } from './transcription-audio.js';

@Injectable()
export class TranscriptionWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private stopping = false;
  private active?: AbortController;
  constructor(private readonly prisma: PrismaService, private readonly service: TranscriptionService) {}
  onModuleInit() {
    if (isCourseEmbeddedWorkersEnabled() || process.env.COURSE_TRANSCRIPTION_WORKER_MODE === 'standalone') {
      this.timer = setInterval(() => { void this.tick().catch(() => { /* Next poll retries DB access; no raw provider/input logs. */ }); }, 3000);
      this.timer.unref();
    }
  }
  stopAcceptingWork(): void {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    this.active?.abort();
  }
  async drain(): Promise<void> {
    this.stopAcceptingWork();
    while (this.running) {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 100);
      });
    }
  }
  onModuleDestroy(): Promise<void> { return this.drain(); }

  async tick() {
    if (this.running || this.stopping) return;
    this.running = true;
    try {
      await this.cleanup();
      if (this.stopping) return;
      const config = readTranscriptionConfig();
      if (!config.enabled) return;
      const job = await this.claim();
      if (!job) return;
      if (this.stopping) {
        await this.prisma.transcriptJob.updateMany({
          where: { id: job.id, status: 'PROCESSING', leaseToken: job.leaseToken, dispatchedAt: null },
          data: { status: 'QUEUED', phase: 'QUEUED', leaseToken: null, lockedAt: null },
        });
        return;
      }
      await this.process(job);
    } finally { this.running = false; }
  }

  private async cleanup() {
    const rows = await this.prisma.transcriptJob.findMany({ where: { provider: 'groq', cleanupFile: { not: null }, status: { notIn: ['PROCESSING', 'QUEUED'] } }, take: 5 });
    for (const row of rows) if (row.cleanupFile && await deleteAiTranscriptionProviderFile(row.cleanupFile)) {
      await this.prisma.transcriptJob.updateMany({ where: { id: row.id, cleanupFile: row.cleanupFile }, data: { cleanupFile: null } });
    }
  }

  private async claim(): Promise<JobRow | null> {
    return this.prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('creator-transcription-worker'))`;
      const expired = new Date(Date.now() - 60_000);
      await tx.transcriptJob.updateMany({ where: { status: 'PROCESSING', lockedAt: { lt: expired }, dispatchedAt: { not: null } },
        data: { status: 'FAILED', phase: 'FAILED', lastError: 'DISPATCH_OUTCOME_UNKNOWN', leaseToken: null, completedAt: new Date() } });
      await tx.transcriptJob.updateMany({ where: { status: 'PROCESSING', lockedAt: { lt: expired }, dispatchedAt: null },
        data: { status: 'QUEUED', phase: 'QUEUED', leaseToken: null, lockedAt: null } });
      if (await tx.transcriptJob.count({ where: { status: 'PROCESSING' } })) return null;
      const job = await tx.transcriptJob.findFirst({ where: { status: 'QUEUED', actorId: { not: null } }, orderBy: { createdAt: 'asc' } });
      if (!job) return null;
      return tx.transcriptJob.update({ where: { id: job.id }, data: { status: 'PROCESSING', phase: 'READING_MEDIA', leaseToken: crypto.randomUUID(),
        lockedAt: new Date(), attempts: { increment: 1 } } });
    });
  }

  private async phase(job: JobRow, phase: string) {
    const updated = await this.prisma.transcriptJob.updateMany({ where: { id: job.id, status: 'PROCESSING', leaseToken: job.leaseToken }, data: { phase } });
    if (updated.count !== 1) throw new Error('LOST_JOB_LEASE');
  }

  private async current(job: JobRow) {
    const lesson = await this.prisma.lesson.findFirst({ where: { id: job.lessonId, draftRemovedAt: null, chapter: { draftRemovedAt: null, course: { instructorId: job.actorId! } } },
      include: { chapter: { include: { course: true } } } });
    if (!lesson || lesson.sourceType !== 'UPLOAD' || lesson.mediaAssetId !== job.mediaAssetId || lesson.chapter.course.status === 'ARCHIVED') throw new Error('STALE_MEDIA');
    await this.service.authorize({ userId: job.actorId!, userRole: 'CREATOR' });
    return lesson;
  }

  async process(job: JobRow) {
    const startedAt = Date.now();
    const control = new AbortController(); this.active = control;
    const deadline = setTimeout(() => control.abort(), 600_000);
    const heartbeat = setInterval(() => {
      if (!readTranscriptionConfig().enabled || this.stopping) control.abort();
      void this.prisma.transcriptJob.updateMany({ where: { id: job.id, status: 'PROCESSING', leaseToken: job.leaseToken }, data: { lockedAt: new Date() } })
        .then(result => { if (result.count !== 1) control.abort(); }).catch(() => control.abort());
    }, 15_000);
    let directory: string | undefined;
    try {
      const lesson = await this.current(job);
      const assets = await fetchInternalMediaReadiness([job.mediaAssetId!]);
      const asset = assets.get(job.mediaAssetId!);
      if (!asset || !asset.contentSha256 || asset.uploaderId !== job.actorId || asset.courseId !== lesson.chapter.courseId
        || asset.lessonId !== lesson.id || asset.type !== 'VIDEO' || !['UPLOADED', 'PROCESSED'].includes(asset.status)) throw new Error('SOURCE_NOT_READY');
      if (job.videoHash !== asset.contentSha256) throw new Error('STALE_MEDIA');
      directory = await mkdtemp(path.join(tmpdir(), 'nexedu-transcription-'));
      const source = path.join(directory, 'source'); const audio = path.join(directory, 'audio.flac');
      const url = new URL(`/internal/media/media-assets/${encodeURIComponent(job.mediaAssetId!)}/transcription-source`, process.env.PLATFORM_SERVICE_URL || 'http://localhost:3004');
      const response = await fetch(url, { method: 'POST', headers: { ...internalHeaders('course-service'), 'Content-Type': 'application/json' },
        body: JSON.stringify({ actorId: job.actorId, courseId: lesson.chapter.courseId, lessonId: lesson.id }), signal: control.signal });
      if (!response.ok || !response.body) { await response.body?.cancel(); throw new Error('MEDIA_SOURCE_UNAVAILABLE'); }
      const file = await open(source, 'wx'); const hash = crypto.createHash('sha256'); let size = 0;
      try {
        const reader = response.body.getReader();
        while (true) {
          const { done, value: chunk } = await reader.read();
          if (done) break;
          size += chunk.byteLength;
          if (size > MAX_MEDIA_BYTES) { control.abort(); throw new Error('MEDIA_TOO_LARGE'); }
          hash.update(chunk); await file.writeFile(chunk);
        }
      } finally { await file.close(); }
      const digest = hash.digest('hex');
      if (digest !== asset.contentSha256 || size === 0) throw new Error('MEDIA_DIGEST_MISMATCH');
      await this.phase(job, 'EXTRACTING_AUDIO');
      const duration = await extractTranscriptionAudio(source, audio, control.signal);
      await this.current(job);
      const config = readTranscriptionConfig();
      const jobMode = job.provider === 'mock' ? 'mock' : job.provider === 'gemini' ? 'gemini' : 'openai-compatible';
      if (!config.enabled || config.mode !== jobMode) throw new Error('TRANSCRIPTION_DISABLED');
      const seconds = Math.ceil(duration); const quotaDate = new Date().toISOString().slice(0, 10);
      // Reserve quota and commit dispatch intent before any provider side effect.
      await this.prisma.$transaction(async tx => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('creator-transcription-quota'))`;
        if (!readTranscriptionConfig().enabled) throw new Error('TRANSCRIPTION_DISABLED');
        const locked = await withCourseDraftLock(tx, lesson.chapter.courseId, undefined, { userId: job.actorId!, userRole: 'CREATOR' });
        if (locked.course.status === 'ARCHIVED') throw new Error('STALE_MEDIA');
        const current = await tx.lesson.findUnique({ where: { id: lesson.id } });
        if (!current || current.mediaAssetId !== job.mediaAssetId || current.draftRemovedAt) throw new Error('STALE_MEDIA');
        const [actor, project] = await Promise.all([
          tx.transcriptQuotaUsage.aggregate({ where: { actorId: job.actorId!, quotaDate, provider: job.provider! }, _sum: { seconds: true } }),
          tx.transcriptQuotaUsage.aggregate({ where: { quotaDate, provider: job.provider! }, _sum: { seconds: true } }),
        ]);
        if ((actor._sum.seconds || 0) + seconds > config.actorSeconds || (project._sum.seconds || 0) + seconds > config.projectSeconds) throw new Error('DAILY_AUDIO_QUOTA_EXCEEDED');
        const result = await tx.transcriptJob.updateMany({ where: { id: job.id, leaseToken: job.leaseToken, status: 'PROCESSING', dispatchedAt: null },
          data: { videoHash: digest, reservedSeconds: seconds, quotaDate, dispatchedAt: new Date(), phase: 'TRANSCRIBING' } });
        if (result.count !== 1) throw new Error('LOST_JOB_LEASE');
        await tx.transcriptQuotaUsage.create({ data: { jobId: job.id, actorId: job.actorId!, provider: job.provider!, quotaDate, seconds } });
      });
      if (control.signal.aborted || this.stopping || !readTranscriptionConfig().enabled) throw new Error('TRANSCRIPTION_DISABLED');
      let segments: Segment[] = [];
      let fullText: string;
      let sourceLanguage: 'vi' | 'en' | undefined;
      if (config.mode === 'mock') {
        segments = [{ start: 0, end: Math.min(duration, 5), text: 'Development mock transcript. Không phải kết quả nhận diện giọng nói.' }];
        fullText = segments.map(segment => segment.text).join(' ');
      } else {
        if (!job.model) throw new Error('AI_TRANSCRIPTION_MODEL_CHANGED');
        await this.phase(job, 'TRANSCRIBING');
        const audioBytes = await openAsBlob(audio, { type: 'audio/flac' });
        if (control.signal.aborted || this.stopping || !readTranscriptionConfig().enabled) throw new Error('TRANSCRIPTION_DISABLED');
        const result = await requestAiTranscription({ requestId: job.id, audio: audioBytes, duration,
          language: job.language as 'vi' | 'en' | 'auto', expectedModel: job.model,
          targetLanguage: job.targetLanguage as 'vi' | 'en' | undefined,
          signal: control.signal, deadlineAt: startedAt + 600_000 });
        if (result.model !== job.model) throw new Error('AI_TRANSCRIPTION_MODEL_CHANGED');
        fullText = result.fullText;
        segments = result.segments;
        sourceLanguage = result.sourceLanguage;
      }
      await this.current(job);
      const finalAssets = await fetchInternalMediaReadiness([job.mediaAssetId!]);
      if (finalAssets.get(job.mediaAssetId!)?.contentSha256 !== digest) throw new Error('STALE_MEDIA');
      if (control.signal.aborted || !readTranscriptionConfig().enabled) throw new Error('TRANSCRIPTION_DISABLED');
      await this.prisma.$transaction(async tx => {
        // Serialize with edits/publish without changing draft revision for a pending candidate.
        await tx.$queryRaw`SELECT id FROM courses WHERE id = ${lesson.chapter.courseId} FOR UPDATE`;
        const current = await tx.lesson.findUnique({ where: { id: lesson.id }, include: { chapter: { include: { course: true } } } });
        if (!current || current.draftRemovedAt || current.chapter.draftRemovedAt || current.mediaAssetId !== job.mediaAssetId
          || current.chapter.course.instructorId !== job.actorId || current.chapter.course.status === 'ARCHIVED') throw new Error('STALE_MEDIA');
        const updated = await tx.transcriptJob.updateMany({ where: { id: job.id, leaseToken: job.leaseToken, status: 'PROCESSING' }, data: {
          status: 'COMPLETED', phase: 'COMPLETED', transcriptId: `stt-${job.id}`, completedAt: new Date(), leaseToken: null,
        } });
        if (updated.count !== 1) throw new Error('LOST_JOB_LEASE');
        await tx.lessonTranscript.create({ data: { id: `stt-${job.id}`, lessonId: lesson.id, sourceType: 'AUTO_STT', provider: job.provider, model: job.model,
          language: job.targetLanguage ?? (job.language === 'auto' ? 'und' : job.language), sourceLanguage,
          contentKind: job.targetLanguage && sourceLanguage && sourceLanguage !== job.targetLanguage
            ? 'TRANSLATED_TRANSCRIPT' : 'VERBATIM_TRANSCRIPT', status: 'READY', reviewStatus: 'PENDING',
          mediaAssetId: job.mediaAssetId, videoHash: digest, jobId: job.id, durationSec: seconds, durationExactSec: duration, fullText, segments,
          contentHash: crypto.createHash('sha256').update(JSON.stringify({ fullText, segments, version: TRANSCRIPTION_VERSION })).digest('hex'), generatedAt: new Date() } });
      });
      logger.info({ jobId: job.id, provider: job.provider, model: job.model, durationSec: seconds, latencyMs: Date.now() - startedAt }, 'Creator transcription completed; review pending');
    } catch (error) {
      const known = ['STALE_MEDIA', 'SOURCE_NOT_READY', 'MEDIA_SOURCE_UNAVAILABLE', 'MEDIA_TOO_LARGE', 'MEDIA_DIGEST_MISMATCH', 'INVALID_MEDIA_DURATION',
        'VIDEO_TOO_LONG', 'NO_AUDIO_TRACK', 'AUDIO_TOO_LARGE', 'TRANSCRIPTION_DISABLED', 'DAILY_AUDIO_QUOTA_EXCEEDED', 'LOST_JOB_LEASE', 'AI_TRANSCRIPTION_MODEL_CHANGED'];
      const code = error instanceof AiTranscriptionClientError ? error.code
        : error instanceof Error && known.includes(error.message) ? error.message
        : control.signal.aborted ? 'JOB_ABORTED_OUTCOME_UNKNOWN' : 'TRANSCRIPTION_FAILED';
      await this.prisma.transcriptJob.updateMany({ where: { id: job.id, status: 'PROCESSING', leaseToken: job.leaseToken },
        data: { status: code === 'STALE_MEDIA' ? 'STALE' : 'FAILED', phase: code === 'STALE_MEDIA' ? 'STALE' : 'FAILED', lastError: code, completedAt: new Date(), leaseToken: null } });
      logger.warn({ jobId: job.id, provider: job.provider, model: job.model, errorCode: code,
        latencyMs: Date.now() - startedAt }, 'Creator transcription did not complete');
    } finally {
      clearTimeout(deadline); clearInterval(heartbeat); this.active = undefined;
      if (directory) await rm(directory, { recursive: true, force: true });
    }
  }
}
