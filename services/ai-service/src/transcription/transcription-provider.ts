import { z } from 'zod';

export const MAX_TRANSCRIPTION_AUDIO_BYTES = 25 * 1024 * 1024;
export type Segment = { start: number; end: number; text: string };

export class TranscriptionProviderError extends Error {
  constructor(public readonly code: string) { super(code); this.name = 'TranscriptionProviderError'; }
}

function segmentsSchema(duration: number) {
  return z.array(z.object({ start: z.number().finite().min(0), end: z.number().finite().positive(), text: z.string().trim().min(1).max(2000) }).strict())
    .min(1).max(10_000).superRefine((segments, context) => {
      for (let index = 0; index < segments.length; index += 1) {
        const segment = segments[index];
        if (segment.end <= segment.start || segment.end > duration + 0.05
          || (index > 0 && segment.start < segments[index - 1].end)) {
          context.addIssue({ code: z.ZodIssueCode.custom, path: [index], message: 'Transcript timing is invalid' });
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

/** OpenAI-compatible audio transcription helper (Groq Whisper by default). */
export async function transcribeOpenAiCompatibleAudio(input: {
  audio: Buffer;
  key: string;
  duration: number;
  signal: AbortSignal;
  language?: 'vi' | 'en' | 'auto';
  endpoint?: string;
  model?: string;
}) {
  if (input.audio.length === 0 || input.audio.length > MAX_TRANSCRIPTION_AUDIO_BYTES) throw new TranscriptionProviderError('AUDIO_TOO_LARGE');
  const form = new FormData();
  form.set('file', new Blob([new Uint8Array(input.audio)], { type: 'audio/flac' }), 'audio.flac');
  form.set('model', input.model ?? 'whisper-large-v3');
  form.set('response_format', 'verbose_json');
  form.append('timestamp_granularities[]', 'word');
  if (input.language && input.language !== 'auto') form.set('language', input.language);
  const response = await fetch(input.endpoint ?? 'https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST', headers: { Authorization: `Bearer ${input.key}` }, body: form, signal: input.signal,
  });
  if (!response.ok) { await response.body?.cancel(); throw new TranscriptionProviderError(`PROVIDER_HTTP_${response.status}`); }
  const data = await response.json() as { words?: { start: number; end: number; word: string }[] };
  if (!data.words?.length) throw new TranscriptionProviderError('NO_SPEECH_OR_TIMESTAMPS');
  const checked = segmentsSchema(input.duration).safeParse(data.words.map((word) => ({ start: word.start, end: word.end, text: word.word })));
  if (!checked.success) throw new TranscriptionProviderError('INVALID_PROVIDER_TIMESTAMPS');
  return groupWords(checked.data);
}
