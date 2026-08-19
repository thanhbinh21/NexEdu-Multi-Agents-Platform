import {
  computeContentHash,
  type LessonForAiContext,
  type TranscriptCandidate,
} from './transcript-context.js';

export type LessonAiContextResolution = 'VERBATIM_TRANSCRIPT' | 'CONTEXT_FALLBACK' | 'NONE';
export type LessonAiContextSourceKind = 'TRANSCRIPT' | 'CAPTION' | 'ASR_TRANSCRIPT' | 'INSTRUCTOR_CONTENT' | 'COURSE_METADATA';
export type LessonAiContextQualityState = 'HUMAN_REVIEWED' | 'UNREVIEWED_ASR' | 'HUMAN_AUTHORED' | 'DERIVED_METADATA';

export type LessonAiContextSource = {
  kind: LessonAiContextSourceKind;
  provenance: 'INSTRUCTOR_MANUAL' | 'SUBTITLE_UPLOAD' | 'ASR' | 'INSTRUCTOR_CONTENT' | 'COURSE_METADATA';
  qualityState: LessonAiContextQualityState;
  artifactId?: string;
  contentHash?: string;
  language?: string | null;
};

export type LessonAiContextTranscript = {
  id: string;
  status: string;
  provenance: 'INSTRUCTOR_MANUAL' | 'SUBTITLE_UPLOAD' | 'ASR';
  qualityState: 'HUMAN_REVIEWED' | 'UNREVIEWED_ASR';
  contentHash?: string;
  language?: string | null;
  segments?: TranscriptCandidate['segments'];
  updatedAt?: Date;
};

export type LessonAiContextInput = LessonForAiContext & {
  courseId: string;
  transcripts: readonly TranscriptCandidate[];
};

function isReadyVerbatimTranscript(candidate: TranscriptCandidate): boolean {
  return candidate.contentKind === 'VERBATIM_TRANSCRIPT'
    && candidate.status === 'READY'
    && Boolean(candidate.fullText?.trim());
}

function getVerbatimPriority(sourceType: string): number {
  if (sourceType === 'MANUAL') return 0;
  if (sourceType === 'SUBTITLE_UPLOAD') return 1;
  if (sourceType === 'AUTO_STT') return 2;
  return 3;
}

function pickBestAiVerbatimTranscript<T extends TranscriptCandidate>(transcripts: readonly T[]): T | undefined {
  return transcripts
    .filter(isReadyVerbatimTranscript)
    .sort((a, b) => {
      const priority = getVerbatimPriority(a.sourceType) - getVerbatimPriority(b.sourceType);
      if (priority !== 0) return priority;
      return (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0);
    })[0];
}

function transcriptProvenance(sourceType: string): 'INSTRUCTOR_MANUAL' | 'SUBTITLE_UPLOAD' | 'ASR' {
  if (sourceType === 'MANUAL') return 'INSTRUCTOR_MANUAL';
  if (sourceType === 'SUBTITLE_UPLOAD') return 'SUBTITLE_UPLOAD';
  return 'ASR';
}

function transcriptKind(sourceType: string): 'TRANSCRIPT' | 'CAPTION' | 'ASR_TRANSCRIPT' {
  if (sourceType === 'SUBTITLE_UPLOAD') return 'CAPTION';
  if (sourceType === 'AUTO_STT') return 'ASR_TRANSCRIPT';
  return 'TRANSCRIPT';
}

function transcriptQuality(candidate: TranscriptCandidate): 'HUMAN_REVIEWED' | 'UNREVIEWED_ASR' {
  return candidate.reviewStatus === 'APPROVED' ? 'HUMAN_REVIEWED' : 'UNREVIEWED_ASR';
}

function formatMetadata(input: LessonAiContextInput): string[] {
  return [
    `Khoa hoc: ${input.courseTitle || 'Chua co tieu de khoa hoc'}.`,
    input.courseDescription?.trim() ? `Mo ta khoa hoc:\n${input.courseDescription.trim()}` : '',
    input.chapterTitle?.trim() ? `Chuong: ${input.chapterTitle.trim()}.` : '',
    `Bai hoc: ${input.title}.`,
  ].filter(Boolean);
}

/**
 * Creates AI-only fallback material from instructor-authored metadata. It is
 * intentionally not a transcript and never claims to represent spoken media.
 */
export function buildLessonAiContextFallback(input: LessonAiContextInput): string {
  const parts = [
    'Lesson AI Context — Context Fallback (Khong phai transcript loi noi trong video).',
    'Chi su dung cac thong tin co trong cac nguon ben duoi. Neu nguon khong du de tra loi hoac tao cau hoi, hay bao ro thieu context.',
    ...formatMetadata(input),
  ];

  if (input.content?.trim()) {
    parts.push(`Noi dung do giang vien cung cap:\n${input.content.trim()}`);
  } else {
    parts.push('Giang vien chua cung cap noi dung chi tiet cho bai hoc nay.');
  }

  return parts.join('\n\n');
}

export function buildLessonAiContext(input: LessonAiContextInput) {
  const transcript = pickBestAiVerbatimTranscript(input.transcripts);
  const autoSttEnabled = process.env.TRANSCRIPT_AUTO_STT_ENABLED === 'true';
  const processing = autoSttEnabled && input.transcripts.some(
    (candidate) => candidate.sourceType === 'AUTO_STT' && ['PENDING', 'PROCESSING'].includes(candidate.status),
  );
  const failedAutoStt = autoSttEnabled && input.transcripts.some(
    (candidate) => candidate.sourceType === 'AUTO_STT' && candidate.status === 'FAILED',
  );
  const sources: LessonAiContextSource[] = [
    {
      kind: 'COURSE_METADATA',
      provenance: 'COURSE_METADATA',
      qualityState: 'DERIVED_METADATA',
      contentHash: computeContentHash(formatMetadata(input).join('\n')),
    },
  ];

  if (input.content?.trim()) {
    sources.push({
      kind: 'INSTRUCTOR_CONTENT',
      provenance: 'INSTRUCTOR_CONTENT',
      qualityState: 'HUMAN_AUTHORED',
      contentHash: computeContentHash(input.content.trim()),
    });
  }

  if (!transcript) {
    const textContent = buildLessonAiContextFallback(input).trim();
    return {
      lessonId: input.id,
      courseId: input.courseId,
      courseTitle: input.courseTitle,
      lessonTitle: input.title,
      available: textContent.length > 0,
      contentLength: textContent.length,
      resolution: 'CONTEXT_FALLBACK' as const,
      fallbackUsed: true,
      processing,
      failedAutoStt,
      reason: textContent.length > 0 ? undefined : 'NO_GROUNDED_CONTEXT' as const,
      textContent,
      sources,
      verbatimTranscript: null,
      language: null,
      segments: null,
      updatedAt: null,
    };
  }

  const provenance = transcriptProvenance(transcript.sourceType);
  const qualityState = transcriptQuality(transcript);
  const textParts = [
    'Lesson AI Context — grounded source package.',
    'Nguon transcript verbatim:\n' + transcript.fullText!.trim(),
    input.content?.trim() ? `Noi dung do giang vien cung cap:\n${input.content.trim()}` : '',
    ...formatMetadata(input),
  ].filter(Boolean);

  sources.unshift({
    kind: transcriptKind(transcript.sourceType),
    provenance,
    qualityState,
    artifactId: transcript.id,
    contentHash: transcript.contentHash ?? undefined,
    language: transcript.language,
  });

  return {
    lessonId: input.id,
    courseId: input.courseId,
    courseTitle: input.courseTitle,
    lessonTitle: input.title,
    available: true,
    contentLength: textParts.join('\n\n').length,
    resolution: 'VERBATIM_TRANSCRIPT' as const,
    fallbackUsed: false,
    processing,
    failedAutoStt,
    reason: undefined,
    textContent: textParts.join('\n\n'),
    sources,
    verbatimTranscript: {
      id: transcript.id,
      status: transcript.status,
      provenance,
      qualityState,
      contentHash: transcript.contentHash ?? undefined,
      language: transcript.language,
      segments: transcript.segments,
      updatedAt: transcript.updatedAt,
    },
    language: transcript.language ?? null,
    segments: transcript.segments ?? null,
    updatedAt: transcript.updatedAt ?? null,
  };
}
