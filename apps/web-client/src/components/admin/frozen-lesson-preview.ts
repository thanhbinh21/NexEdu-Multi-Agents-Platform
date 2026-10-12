export interface FrozenTranscript {
  id: string;
  language: string;
  status: string;
  reviewStatus: string;
  fullText?: string | null;
  segments?: unknown;
}

export interface FrozenLessonMedia {
  title?: string;
  type: string;
  videoSource?: string | null;
  mediaAssetId?: string | null;
  videoUrl?: string | null;
  transcripts?: FrozenTranscript[];
}

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

export function protectedMediaUrl(mediaAssetId: string) {
  return `/api/media/${encodeURIComponent(mediaAssetId)}/content`;
}

export function safeExternalVideoUrl(url?: string | null) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

export function approvedTranscriptSegments(segments: unknown): TranscriptSegment[] {
  if (!Array.isArray(segments)) return [];
  return segments.flatMap((segment): TranscriptSegment[] => {
    if (!segment || typeof segment !== 'object') return [];
    const value = segment as Record<string, unknown>;
    if (typeof value.start !== 'number' || typeof value.end !== 'number' || typeof value.text !== 'string') return [];
    return [{ start: value.start, end: value.end, text: value.text }];
  });
}

export function approvedFrozenTranscripts(lesson: FrozenLessonMedia) {
  return (lesson.transcripts ?? []).filter(
    (transcript) => transcript.status === 'READY' && transcript.reviewStatus === 'APPROVED',
  );
}
