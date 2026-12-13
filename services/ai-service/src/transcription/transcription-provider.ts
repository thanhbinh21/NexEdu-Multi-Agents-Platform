import { z } from 'zod';

export const WHISPER_MODEL = '@cf/openai/whisper-large-v3-turbo';
export const MAX_TRANSCRIPTION_AUDIO_BYTES = 100 * 1024 * 1024;
export type Segment = { start: number; end: number; text: string };
const TRANSLATION_MODEL = '@cf/meta/m2m100-1.2b';

export class TranscriptionProviderError extends Error {
  constructor(public readonly code: string) { super(code); this.name = 'TranscriptionProviderError'; }
}

const segmentTextSchema = z.string().trim().min(1).max(2000);
const transcriptTextSegmentsSchema = z.array(z.object({
  start: z.unknown().optional(), end: z.unknown().optional(), text: segmentTextSchema,
})).min(1).max(10_000);

function segmentsSchema(duration: number, { allowOverlap = false } = {}) {
  return z.array(z.object({ start: z.number().finite().min(0), end: z.number().finite().positive(), text: segmentTextSchema }).strict())
    .min(1).max(10_000).superRefine((segments, context) => {
      for (let index = 0; index < segments.length; index += 1) {
        const segment = segments[index];
        if (segment.end <= segment.start || segment.end > duration + 0.05
          || (index > 0 && segment.start < (allowOverlap ? segments[index - 1].start : segments[index - 1].end))) {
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

export function parseCloudflareTranscript(parsed: unknown, duration: number, targetLanguage?: 'vi' | 'en') {
  if (!parsed || typeof parsed !== 'object' || !('segments' in parsed) || !Array.isArray(parsed.segments)) {
    throw new TranscriptionProviderError('INVALID_PROVIDER_TRANSCRIPT');
  }
  if (!parsed.segments.length) throw new TranscriptionProviderError('NO_SPEECH_DETECTED');
  const sourceLanguage = (parsed as { transcription_info?: { language?: unknown } }).transcription_info?.language;
  if (targetLanguage && sourceLanguage !== 'vi' && sourceLanguage !== 'en') {
    throw new TranscriptionProviderError('INVALID_PROVIDER_TRANSCRIPT');
  }
  const text = transcriptTextSegmentsSchema.safeParse(parsed.segments);
  if (!text.success) throw new TranscriptionProviderError('INVALID_PROVIDER_TRANSCRIPT');
  const checked = segmentsSchema(duration, { allowOverlap: true }).safeParse(text.data);
  if (!checked.success) throw new TranscriptionProviderError('INVALID_PROVIDER_TIMESTAMPS');
  const segments: Segment[] = [];
  for (const segment of checked.data) {
    const previous = segments[segments.length - 1];
    if (previous && segment.start < previous.end) {
      // Group intersecting phrases at provider boundaries; never interpolate timing or omit speech.
      const end = Math.max(previous.end, segment.end);
      const mergedText = `${previous.text} ${segment.text}`;
      if (end - previous.start > 6 || mergedText.length > 2000) {
        throw new TranscriptionProviderError('INVALID_PROVIDER_TIMESTAMPS');
      }
      previous.end = end;
      previous.text = mergedText;
    } else segments.push({ ...segment });
  }
  return { fullText: segments.map(segment => segment.text).join(' '), segments,
    ...(targetLanguage ? { sourceLanguage: sourceLanguage as 'vi' | 'en' } : {}) };
}

// Stream base64 in multiples of three bytes to avoid buffering another 134 MiB JSON string.
function whisperBody(audio: Buffer, language: 'vi' | 'en' | 'auto') {
  const prefix = language === 'auto' ? '{"audio":"' : '{"language":"' + language + '","audio":"';
  let offset = 0;
  const body = new ReadableStream<Uint8Array>({
    start(controller) { controller.enqueue(Buffer.from(prefix)); },
    pull(controller) {
      const chunk = audio.subarray(offset, offset + 192 * 1024);
      offset += chunk.length;
      controller.enqueue(Buffer.from(chunk.toString('base64')));
      if (offset === audio.length) { controller.enqueue(Buffer.from('"}')); controller.close(); }
    },
  });
  return { body, size: prefix.length + 4 * Math.ceil(audio.length / 3) + 2 };
}

export async function transcribeCloudflareCaptions(input: {
  accountId: string; key: string; audio: Buffer; duration: number; signal: AbortSignal;
  language: 'vi' | 'en' | 'auto'; targetLanguage?: 'vi' | 'en';
}) {
  if (!input.audio.length || input.audio.length > MAX_TRANSCRIPTION_AUDIO_BYTES) throw new TranscriptionProviderError('AUDIO_TOO_LARGE');
  if (!/^[a-f0-9]{32}$/iu.test(input.accountId) || !input.key || /\s/u.test(input.key)) throw new TranscriptionProviderError('PROVIDER_BLOCKED');
  async function run(model: string, body: string | ReadableStream<Uint8Array>, size?: number) {
    const response = await fetch('https://api.cloudflare.com/client/v4/accounts/' + input.accountId + '/ai/run/' + model, {
      method: 'POST', redirect: 'error', signal: input.signal, body, duplex: 'half',
      headers: { Authorization: 'Bearer ' + input.key, 'Content-Type': 'application/json',
        ...(size ? { 'Content-Length': String(size) } : {}) },
    } as RequestInit);
    if (!response.ok) { await response.body?.cancel(); throw new TranscriptionProviderError('PROVIDER_HTTP_' + response.status); }
    const data = await response.json() as { success?: boolean; result?: { translated_text?: unknown } };
    if (!data?.success || !data.result) throw new TranscriptionProviderError('PROVIDER_EMPTY_OUTPUT');
    return data.result;
  }
  const { body, size } = whisperBody(input.audio, input.targetLanguage ? 'auto' : input.language);
  const result = parseCloudflareTranscript(await run(WHISPER_MODEL, body, size), input.duration, input.targetLanguage);
  if (!input.targetLanguage || input.targetLanguage === result.sourceLanguage) return result;
  // M2M100 merges newlines, so translate each caption without changing its time range.
  for (let i = 0; i < result.segments.length; i += 3) {
    await Promise.all(result.segments.slice(i, i + 3).map(async segment => {
      const translated = await run(TRANSLATION_MODEL, JSON.stringify({ text: segment.text,
        source_lang: result.sourceLanguage, target_lang: input.targetLanguage }));
      const checked = segmentTextSchema.safeParse(translated.translated_text);
      if (!checked.success) throw new TranscriptionProviderError('INVALID_PROVIDER_TRANSCRIPT');
      segment.text = checked.data;
    }));
  }
  return { ...result, fullText: result.segments.map(segment => segment.text).join(' ') };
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
