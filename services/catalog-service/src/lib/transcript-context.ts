import crypto from 'node:crypto';
import type { Prisma } from '../generated/prisma/index.js';

export const TRANSCRIPT_PRIORITY = ['MANUAL', 'SUBTITLE_UPLOAD', 'AUTO_STT'] as const;

export type TranscriptSourceType = (typeof TRANSCRIPT_PRIORITY)[number] | string;
export type TranscriptContentKind = 'VERBATIM_TRANSCRIPT' | 'TRANSLATED_TRANSCRIPT' | 'AI_CONTEXT';
export const CAPTION_CONTENT_KINDS = ['VERBATIM_TRANSCRIPT', 'TRANSLATED_TRANSCRIPT'];

export type LessonForAiContext = {
  id: string;
  title: string;
  content: string | null;
  videoUrl: string | null;
  sourceType: 'UPLOAD' | 'YOUTUBE' | string;
  duration?: number | null;
  chapterTitle?: string | null;
  courseTitle?: string | null;
  courseDescription?: string | null;
  courseLevel?: string | null;
  courseCategory?: string | null;
};

export type TranscriptCandidate = {
  id: string;
  sourceType: string;
  contentKind?: string | null;
  status: string;
  reviewStatus?: string | null;
  fullText: string | null;
  segments?: Prisma.JsonValue | null;
  language?: string | null;
  contentHash?: string | null;
  updatedAt?: Date;
};

export function computeContentHash(content: string): string {
  return crypto.createHash('sha256').update(content).digest('hex');
}

export function computeVideoHash(lesson: Pick<LessonForAiContext, 'videoUrl' | 'sourceType'>): string | null {
  if (!lesson.videoUrl?.trim()) return null;
  return crypto
    .createHash('sha256')
    .update(`${lesson.sourceType || 'UPLOAD'}:${lesson.videoUrl.trim()}`)
    .digest('hex');
}

export function buildAutoSttTranscriptId(lessonId: string, videoHash: string): string {
  return `auto-stt-${lessonId}-${videoHash.slice(0, 16)}`;
}

export function buildAutoSttJobId(lessonId: string, videoHash: string): string {
  return `auto-stt-job-${lessonId}-${videoHash.slice(0, 16)}`;
}

export function getTranscriptPriority(sourceType: string): number {
  const index = TRANSCRIPT_PRIORITY.indexOf(sourceType as (typeof TRANSCRIPT_PRIORITY)[number]);
  return index === -1 ? TRANSCRIPT_PRIORITY.length : index;
}

/** Legacy AUTO_CONTEXT rows remain readable for migration, but are never transcripts. */
export function getContentKindForSource(sourceType: string): TranscriptContentKind {
  return sourceType === 'AUTO_CONTEXT' ? 'AI_CONTEXT' : 'VERBATIM_TRANSCRIPT';
}

/** Returns a transcript candidate for author/support workflows, never a legacy AI context row. */
export function pickBestTranscript<T extends TranscriptCandidate>(transcripts: T[]): T | undefined {
  const sorted = transcripts.filter(
    (item) =>
      item.sourceType !== 'AUTO_CONTEXT' &&
      (item.contentKind ?? getContentKindForSource(item.sourceType)) === 'VERBATIM_TRANSCRIPT',
  ).sort((a, b) => {
    const priority = getTranscriptPriority(a.sourceType) - getTranscriptPriority(b.sourceType);
    if (priority !== 0) return priority;
    return (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0);
  });

  return (
    sorted.find((item) => item.status === 'READY' && Boolean(item.fullText?.trim()))
    ?? sorted.find((item) => item.status === 'PROCESSING' || item.status === 'PENDING')
    ?? undefined
  );
}

/** Selects approved original wording for callers that must exclude translations. */
export function pickBestVerbatimTranscript<T extends TranscriptCandidate>(transcripts: T[]): T | undefined {
  const verbatimOnly = transcripts.filter(
    (item) =>
      item.sourceType !== 'AUTO_CONTEXT' &&
      (item.contentKind ?? getContentKindForSource(item.sourceType)) === 'VERBATIM_TRANSCRIPT' &&
      item.status === 'READY' &&
      item.reviewStatus === 'APPROVED' &&
      Boolean(item.fullText?.trim()),
  );

  return verbatimOnly.sort((a, b) => {
    const priority = getTranscriptPriority(a.sourceType) - getTranscriptPriority(b.sourceType);
    if (priority !== 0) return priority;
    return (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0);
  })[0];
}

/** Approved translations are captions, but never evidence of the original spoken wording. */
export function pickBestCaptionTranscript<T extends TranscriptCandidate>(transcripts: T[]): T | undefined {
  const captions = transcripts.filter(item => item.sourceType !== 'AUTO_CONTEXT'
    && CAPTION_CONTENT_KINDS.includes(item.contentKind ?? getContentKindForSource(item.sourceType))
    && item.status === 'READY' && item.reviewStatus === 'APPROVED' && Boolean(item.fullText?.trim()));
  return captions.sort((a, b) => getTranscriptPriority(a.sourceType) - getTranscriptPriority(b.sourceType)
    || (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0))[0];
}
