import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseCloudflareTranscript, transcribeCloudflareCaptions, transcribeOpenAiCompatibleAudio,
  TranscriptionProviderError } from '../../src/transcription/transcription-provider.js';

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

describe('Cloudflare transcription provider', () => {
  const input = { audio: Buffer.from('fixture'), duration: 3, key: 'test', accountId: 'a'.repeat(32),
    language: 'auto' as const, signal: AbortSignal.timeout(30000) };
  it.each([['en','vi'],['vi','en'],['vi','vi']] as const)('preserves timestamps from %s to %s', async (source, targetLanguage) => {
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ success: true, result: {
      transcription_info: { language: source }, segments: [{ start: 0, end: 2, text: 'A', words: [] }] } }))
      .mockResolvedValueOnce(Response.json({ success: true, result: { translated_text: 'B' } }));
    vi.stubGlobal('fetch', fetch);
    const result = await transcribeCloudflareCaptions({ ...input, targetLanguage });
    expect(result.sourceLanguage).toBe(source);
    expect(result.segments).toEqual([{ start: 0, end: 2, text: source === targetLanguage ? 'A' : 'B' }]);
    expect(fetch).toHaveBeenCalledTimes(source === targetLanguage ? 1 : 2);
    expect(fetch.mock.calls[0][0]).toContain('/ai/run/@cf/openai/whisper-large-v3-turbo');
    if (source !== targetLanguage) expect(fetch.mock.calls[1][0]).toContain('/ai/run/@cf/meta/m2m100-1.2b');
  });

  it('streams canonical audio across chunk boundaries with the exact byte length', async () => {
    const audio = Buffer.alloc(192 * 1024 + 1, 255);
    const fetch = vi.fn().mockResolvedValue(Response.json({ success: true, result: { segments: [{ start: 0, end: 2, text: 'A' }] } }));
    vi.stubGlobal('fetch', fetch);
    await transcribeCloudflareCaptions({ ...input, audio, language: 'vi' });
    const init = fetch.mock.calls[0][1];
    const body = await new Response(init.body).text();
    expect(init.headers['Content-Length']).toBe(String(Buffer.byteLength(body)));
    expect(JSON.parse(body)).toEqual({ audio: audio.toString('base64'), language: 'vi' });
  });

  it('fails without replay or partial output when translation is unavailable', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ success: true, result: {
      transcription_info: { language: 'en' }, segments: [{ start: 0, end: 2, text: 'A' }] } }))
      .mockResolvedValueOnce(new Response(null, { status: 429 }));
    vi.stubGlobal('fetch', fetch);
    await expect(transcribeCloudflareCaptions({ ...input, targetLanguage: 'vi' })).rejects.toThrow('PROVIDER_HTTP_429');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([429,503])('does not retry HTTP %i', async status => {
    const fetch = vi.fn().mockResolvedValue(new Response(null,{ status }));
    vi.stubGlobal('fetch', fetch);
    await expect(transcribeCloudflareCaptions(input)).rejects.toThrow('PROVIDER_HTTP_' + status);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('rejects missing source language for targeted output', () => {
    expect(() => parseCloudflareTranscript({ segments: [{start:0,end:1,text:'Hello'}] }, 3, 'en')).toThrow('INVALID_PROVIDER_TRANSCRIPT');
  });

  it('rejects invalid timestamps instead of reporting a successful text-only transcript', () => {
    const value = { segments: [
      { start: 5, end: 6, text: ' Xin chào. ' }, { start: 1, end: 2, text: ' Tiếp tục.' },
    ] };

    expect(() => parseCloudflareTranscript(value, 3)).toThrow('INVALID_PROVIDER_TIMESTAMPS');
  });

  it('groups overlapping phrases using their original outer boundaries and preserves every word', () => {
    const segments = [
      { start: 0.25, end: 1.8, text: ' Xin chào.' },
      { start: 1.7, end: 2.5, text: ' Tiếp tục.' },
      { start: 2.4, end: 3, text: ' Học nhé.' },
      { start: 4, end: 5, text: 'Đoạn sau.' },
    ];
    const value = { segments };
    expect(parseCloudflareTranscript(value, 5)).toEqual({
      fullText: 'Xin chào. Tiếp tục. Học nhé. Đoạn sau.',
      segments: [{ start: 0.25, end: 3, text: 'Xin chào. Tiếp tục. Học nhé.' }, segments[3]],
    });
  });

  it.each([
    [{ start: 0, end: 1, text: 'A' }, { text: 'B' }],
    [{ start: 0, end: 1, text: 'A' }, { start: 2, end: 1, text: 'B' }],
    [{ start: 2, end: 3, text: 'A' }, { start: 0, end: 1, text: 'B' }],
    [{ start: 0, end: 1, text: 'A' }, { start: 2, end: 11, text: 'B' }],
    [{ start: 0, end: 5, text: 'A' }, { start: 4, end: 8, text: 'B' }],
    [{ start: 0, end: 1, text: 'A'.repeat(1500) }, { start: 0.9, end: 2, text: 'B'.repeat(1500) }],
  ].map(segments => [segments]))('does not invent timing, drop words or collapse an unbounded overlap: %#', (segments) => {
    const value = { segments };
    expect(() => parseCloudflareTranscript(value, 10)).toThrow('INVALID_PROVIDER_TIMESTAMPS');
  });

  it('keeps valid caption timestamps and text unchanged', () => {
    const value = { segments: [
      { start: 0.25, end: 1.8, text: ' Xin chào. ' },
    ] };

    expect(parseCloudflareTranscript(value, 3)).toEqual({
      fullText: 'Xin chào.', segments: [{ start: 0.25, end: 1.8, text: 'Xin chào.' }],
    });
  });

  it.each([
    { start: 5, end: 6, text: '' },
    { start: 5, end: 6, text: '   ' },
    { start: 5, end: 6, text: 42 },
    { start: 5, end: 6 },
    { start: 5, end: 6, text: 'x'.repeat(2001) },
    { start: 5, end: 6, text: null },
  ])('rejects malformed transcript text instead of returning a text-only result: %j', (segment) => {
    const value = { segments: [segment] };

    expect(() => parseCloudflareTranscript(value, 3)).toThrow('INVALID_PROVIDER_TRANSCRIPT');
  });

});
