import { z } from 'zod';
import { pickBestCaptionTranscript, type TranscriptCandidate } from '../../lib/transcript-context.js';

export const TRANSCRIPTION_VERSION = 'verbatim-caption-v3';
export const MAX_VIDEO_SECONDS = 1800;
export const MAX_AUDIO_BYTES = 100 * 1024 * 1024;
export const MAX_MEDIA_BYTES = 100 * 1024 * 1024;
export type Segment = { start: number; end: number; text: string };
const positiveInt = (value: string | undefined, fallback: number) => value && /^\d+$/.test(value) && Number(value) > 0 ? Number(value) : fallback;

export function readTranscriptionConfig(env: NodeJS.ProcessEnv = process.env) {
  const requestedMode = env.COURSE_TRANSCRIPTION_MODE || 'disabled';
  const production = env.NODE_ENV === 'production';
  const mode = requestedMode === 'openai-compatible' || requestedMode === 'cloudflare' || (!production && requestedMode === 'mock')
    ? requestedMode : 'disabled';
  const development = ['development', 'test'].includes(env.NODE_ENV || '');
  const ready = mode !== 'disabled';
  return {
    enabled: (development || production) && env.COURSE_TRANSCRIPTION_ENABLED === 'true' && ready,
    mode, provider: mode === 'mock' ? 'mock' : mode === 'cloudflare' ? 'cloudflare' : mode === 'openai-compatible' ? 'groq' : 'disabled',
    model: mode === 'mock' ? 'mock:transcription-v1' : 'ai-service:transcription',
    actorSeconds: positiveInt(env.COURSE_TRANSCRIPTION_ACTOR_DAILY_SECONDS, 3600),
    projectSeconds: positiveInt(env.COURSE_TRANSCRIPTION_PROJECT_DAILY_SECONDS, 7200),
    deadlineMs: 600_000,
  };
}

export function segmentsSchema(duration: number) {
  return z.array(z.object({ start: z.number().finite().min(0), end: z.number().finite().positive(), text: z.string().trim().min(1).max(2000) }).strict())
    .min(1).max(10000).superRefine((segments, ctx) => {
      for (let i = 0; i < segments.length; i++) {
        const s = segments[i];
        if (s.end <= s.start || s.end > duration + 0.05 || (i > 0 && s.start < segments[i - 1].end)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: [i], message: 'Mốc thời gian phải tăng dần, không chồng lấn và nằm trong video.' });
        }
      }
    });
}

export function groupWords(words: Segment[]): Segment[] {
  const result: Segment[] = [];
  for (const word of words) {
    const previous = result[result.length - 1];
    if (previous && (word.start < previous.end || (word.start - previous.end < 1 && word.end - previous.start <= 6 && !/[.!?。]$/.test(previous.text)))) {
      previous.end = Math.max(previous.end, word.end);
      previous.text += ` ${word.text}`;
    } else result.push({ ...word });
  }
  return result;
}

type DraftCandidate = TranscriptCandidate & { mediaAssetId?: string | null; videoHash?: string | null };
export function selectDraftTranscripts<T extends DraftCandidate>(lesson: { mediaAssetId?: string | null; transcriptSelections?: unknown }, rows: T[]): T[] {
  const selections = lesson.transcriptSelections && typeof lesson.transcriptSelections === 'object' && !Array.isArray(lesson.transcriptSelections)
    ? lesson.transcriptSelections as Record<string, unknown> : {};
  const languages = new Set([...rows.map(row => row.language || 'vi'), ...Object.keys(selections)]);
  return [...languages].flatMap(language => {
    const candidates = rows.filter(row => (row.language || 'vi') === language
      && (!row.mediaAssetId || row.mediaAssetId === lesson.mediaAssetId));
    if (Object.prototype.hasOwnProperty.call(selections, language)) {
      const chosen = candidates.filter(row => row.id === selections[language]);
      const selected = pickBestCaptionTranscript(chosen);
      return selected ? [selected] : [];
    }
    // New AI results require explicit selection; preserve source priority for legacy artifacts.
    const selected = pickBestCaptionTranscript(candidates.filter(row => row.sourceType !== 'AUTO_STT' || !row.mediaAssetId));
    return selected ? [selected] : [];
  });
}

export const commandSchema = z.object({ commandId: z.string().uuid(), expectedRevision: z.number().int().nonnegative() }).strict();
export const createJobSchema = commandSchema.extend({ language: z.enum(['vi', 'en', 'auto']),
  targetLanguage: z.enum(['vi', 'en']).optional(), providerConsent: z.literal(true) }).strict();
