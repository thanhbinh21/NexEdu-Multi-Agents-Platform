import { logger } from '@lms/logger';
import prisma from './prisma.js';
import {
  buildAutoSttJobId,
  buildAutoSttTranscriptId,
  computeVideoHash,
  type LessonForAiContext,
} from './transcript-context.js';

export type EnqueueTranscriptResult = {
  queued: boolean;
  jobId: string | null;
  transcriptId: string | null;
  reason?: string;
};

function getConfiguredSttProvider(): string {
  return process.env.TRANSCRIPT_STT_PROVIDER || 'disabled';
}

function isAutoSttEnabled(): boolean {
  return process.env.TRANSCRIPT_AUTO_STT_ENABLED === 'true' && getConfiguredSttProvider() !== 'disabled';
}

export async function enqueueAutoSttJob(
  lesson: LessonForAiContext,
  traceId: string,
  options: { force?: boolean } = {},
): Promise<EnqueueTranscriptResult> {
  if (!isAutoSttEnabled()) {
    return { queued: false, jobId: null, transcriptId: null, reason: 'AUTO_STT_DISABLED' };
  }

  const videoHash = computeVideoHash(lesson);
  if (!lesson.videoUrl || !videoHash) {
    return { queued: false, jobId: null, transcriptId: null, reason: 'NO_VIDEO_SOURCE' };
  }

  const jobId = buildAutoSttJobId(lesson.id, videoHash);
  const transcriptId = buildAutoSttTranscriptId(lesson.id, videoHash);
  const provider = getConfiguredSttProvider();

  try {
    const readyTranscript = await prisma.lessonTranscript.findFirst({
      where: {
        lessonId: lesson.id,
        sourceType: 'AUTO_STT',
        videoHash,
        status: 'READY',
        fullText: { not: null },
      },
      select: { id: true },
    });

    if (readyTranscript && !options.force) {
      return { queued: false, jobId, transcriptId, reason: 'AUTO_STT_ALREADY_READY' };
    }

    await prisma.lessonTranscript.updateMany({
      where: {
        lessonId: lesson.id,
        sourceType: 'AUTO_STT',
        NOT: { videoHash },
        status: { in: ['PENDING', 'PROCESSING', 'READY', 'FAILED'] },
      },
      data: { status: 'STALE' },
    });

    await prisma.transcriptJob.updateMany({
      where: {
        lessonId: lesson.id,
        NOT: { videoHash },
        status: { in: ['QUEUED', 'PROCESSING', 'FAILED'] },
      },
      data: { status: 'STALE' },
    });

    const existingJob = await prisma.transcriptJob.findUnique({ where: { id: jobId } });
    if (existingJob?.status === 'COMPLETED' && !options.force) {
      return { queued: false, jobId, transcriptId, reason: 'JOB_ALREADY_COMPLETED' };
    }

    if (existingJob) {
      await prisma.transcriptJob.update({
        where: { id: jobId },
        data: {
          status: 'QUEUED',
          sourceType: lesson.sourceType,
          sourceUrl: lesson.videoUrl,
          videoHash,
          provider,
          attempts: options.force ? 0 : existingJob.attempts,
          lastError: null,
          lockedAt: null,
          completedAt: null,
        },
      });
    } else {
      await prisma.transcriptJob.create({
        data: {
          id: jobId,
          lessonId: lesson.id,
          sourceType: lesson.sourceType,
          sourceUrl: lesson.videoUrl,
          videoHash,
          provider,
          status: 'QUEUED',
        },
      });
    }

    await prisma.lessonTranscript.upsert({
      where: { id: transcriptId },
      create: {
        id: transcriptId,
        lessonId: lesson.id,
        sourceType: 'AUTO_STT',
        contentKind: 'VERBATIM_TRANSCRIPT',
        provider,
        language: 'vi',
        status: 'PENDING',
        durationSec: lesson.duration ?? null,
        videoHash,
        jobId,
      },
      update: {
        sourceType: 'AUTO_STT',
        contentKind: 'VERBATIM_TRANSCRIPT',
        provider,
        language: 'vi',
        status: 'PENDING',
        durationSec: lesson.duration ?? null,
        videoHash,
        jobId,
        errorCode: null,
        errorMessage: null,
      },
    });

    logger.info({ lessonId: lesson.id, jobId, transcriptId, provider, traceId }, 'AUTO_STT job queued');
    return { queued: true, jobId, transcriptId };
  } catch (err) {
    logger.warn({ err, lessonId: lesson.id, traceId }, 'enqueueAutoSttJob failed');
    return { queued: false, jobId, transcriptId, reason: 'QUEUE_WRITE_FAILED' };
  }
}

/**
 * Queue a real speech-to-text artifact only when the explicit STT feature is
 * enabled. AI fallback context is resolved on demand and is not persisted as a
 * LessonTranscript.
 */
export async function queueAutoSttForLesson(
  lesson: LessonForAiContext,
  traceId: string,
): Promise<EnqueueTranscriptResult> {
  if (!isAutoSttEnabled()) {
    return { queued: false, jobId: null, transcriptId: null, reason: 'AUTO_STT_DISABLED' };
  }
  return enqueueAutoSttJob(lesson, traceId);
}
