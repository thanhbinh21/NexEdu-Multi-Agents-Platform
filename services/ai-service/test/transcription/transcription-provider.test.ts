import { afterEach, describe, expect, it, vi } from 'vitest';
import { transcribeOpenAiCompatibleAudio, TranscriptionProviderError } from '../../src/transcription/transcription-provider.js';

afterEach(() => vi.unstubAllGlobals());

describe('OpenAI-compatible transcription provider', () => {
  it('sends buffered audio to the configured compatible endpoint and preserves word timing', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ words: [
      { start: 0.1, end: 0.4, word: 'Xin' }, { start: 0.5, end: 0.9, word: 'chào.' },
    ] }));
    vi.stubGlobal('fetch', fetch);

    await expect(transcribeOpenAiCompatibleAudio({ audio: Buffer.from('fixture'), key: 'test-key', duration: 3,
      language: 'vi', signal: AbortSignal.timeout(5000) }))
      .resolves.toEqual([{ start: 0.1, end: 0.9, text: 'Xin chào.' }]);

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('https://api.groq.com/openai/v1/audio/transcriptions');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer test-key');
    const body = init?.body as FormData;
    expect((body.get('file') as File).name).toBe('audio.flac');
    expect(body.get('model')).toBe('whisper-large-v3');
    expect(body.get('response_format')).toBe('verbose_json');
    expect(body.get('language')).toBe('vi');
    expect(body.getAll('timestamp_granularities[]')).toEqual(['word']);
  });

  it('rejects invalid timings without repairing provider boundaries', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({ words: [
      { start: 0.8, end: 0.4, word: 'invalid' },
    ] })));
    await expect(transcribeOpenAiCompatibleAudio({ audio: Buffer.from('fixture'), key: 'test-key', duration: 3,
      signal: AbortSignal.timeout(5000) })).rejects.toBeInstanceOf(TranscriptionProviderError);
  });
});
