import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseGeminiGenerateTranscript, transcribeGeminiCaptions, transcribeOpenAiCompatibleAudio,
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

describe('Gemini transcription provider', () => {
  it.each([
    ['en', 'vi', 'Xin chào.'], ['vi', 'en', 'Hello.'],
    ['en', 'en', 'Hello.'], ['vi', 'vi', 'Xin chào.'],
  ] as const)('returns timed output for %s audio targeting %s', async (sourceLanguage, targetLanguage, text) => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { headers: { 'x-goog-upload-url': 'https://generativelanguage.googleapis.com/upload-test' } }))
      .mockResolvedValueOnce(Response.json({ file: { name: 'files/test_audio', uri: 'https://generativelanguage.googleapis.com/v1beta/files/test_audio' } }))
      .mockResolvedValueOnce(Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({
        sourceLanguage, segments: [{ start: 0.25, end: 1.8, text }],
      }) }] } }] }))
      .mockResolvedValueOnce(new Response(null));
    vi.stubGlobal('fetch', fetch);
    await expect(transcribeGeminiCaptions({ audio: Buffer.from('fixture'), duration: 3, language: 'auto',
      targetLanguage, key: 'test-key', signal: AbortSignal.timeout(5000) }))
      .resolves.toEqual({ fullText: text, segments: [{ start: 0.25, end: 1.8, text }], sourceLanguage });
    const body = JSON.parse(fetch.mock.calls[2][1]?.body as string);
    expect(body.systemInstruction.parts[0].text).toContain(`Output language: ${targetLanguage}`);
    expect(body.systemInstruction.parts[0].text).toContain('same as the output language, transcribe verbatim');
    expect(body.systemInstruction.parts[0].text).not.toContain('Do not summarize, translate');
    expect(body.generationConfig.responseSchema.required).toContain('sourceLanguage');
    const outputName = targetLanguage === 'vi' ? 'Vietnamese' : 'English';
    expect(body.systemInstruction.parts[0].text).toContain(`Every segment.text must be in ${outputName}`);
    expect(body.contents[0].parts[1].text).toContain(`in ${outputName}`);
    expect(body.generationConfig.responseSchema.properties.segments.items.properties.text.description).toContain(outputName);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('rejects targeted output without source-language provenance', () => {
    const value = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({
      segments: [{ start: 0, end: 1, text: 'Hello.' }],
    }) }] } }] };
    expect(() => parseGeminiGenerateTranscript(value, 3, 'en')).toThrow('INVALID_PROVIDER_TRANSCRIPT');
  });

  it.each([
    ['blocked', 'STOP', true, 'PROVIDER_BLOCKED'],
    ['incomplete', 'MAX_TOKENS', false, 'PROVIDER_OUTPUT_INCOMPLETE'],
  ])('rejects %s responses instead of falling back to text', (_name, finishReason, blocked, code) => {
    const transcript = JSON.stringify({ segments: [{ start: 5, end: 6, text: 'Valid transcript.' }] });
    const value = { ...(blocked ? { promptFeedback: { blockReason: 'SAFETY' } } : {}),
      candidates: [{ finishReason, content: { parts: [{ text: transcript }] } }] };

    expect(() => parseGeminiGenerateTranscript(value, 3)).toThrow(code);
  });

  it('rejects invalid timestamps instead of reporting a successful text-only transcript', () => {
    const value = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ segments: [
      { start: 5, end: 6, text: ' Xin chào. ' }, { start: 1, end: 2, text: ' Tiếp tục.' },
    ] }) }] } }] };

    expect(() => parseGeminiGenerateTranscript(value, 3)).toThrow('INVALID_PROVIDER_TIMESTAMPS');
  });

  it('groups overlapping phrases using their original outer boundaries and preserves every word', () => {
    const segments = [
      { start: 0.25, end: 1.8, text: ' Xin chào.' },
      { start: 1.7, end: 2.5, text: ' Tiếp tục.' },
      { start: 2.4, end: 3, text: ' Học nhé.' },
      { start: 4, end: 5, text: 'Đoạn sau.' },
    ];
    const value = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ segments }) }] } }] };
    expect(parseGeminiGenerateTranscript(value, 5)).toEqual({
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
    const value = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ segments }) }] } }] };
    expect(() => parseGeminiGenerateTranscript(value, 10)).toThrow('INVALID_PROVIDER_TIMESTAMPS');
  });

  it('keeps valid caption timestamps and text unchanged', () => {
    const value = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ segments: [
      { start: 0.25, end: 1.8, text: ' Xin chào. ' },
    ] }) }] } }] };

    expect(parseGeminiGenerateTranscript(value, 3)).toEqual({
      fullText: 'Xin chào.', segments: [{ start: 0.25, end: 1.8, text: 'Xin chào.' }],
    });
  });

  it.each([
    { start: 5, end: 6, text: '' },
    { start: 5, end: 6, text: '   ' },
    { start: 5, end: 6, text: 42 },
    { start: 5, end: 6 },
    { start: 5, end: 6, text: 'x'.repeat(2001) },
    { start: 5, end: 6, text: 'Valid text', speaker: 'unknown shape' },
  ])('rejects malformed transcript text instead of returning a text-only result: %j', (segment) => {
    const value = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({ segments: [segment] }) }] } }] };

    expect(() => parseGeminiGenerateTranscript(value, 3)).toThrow('INVALID_PROVIDER_TRANSCRIPT');
  });

  it('uploads audio, requests structured caption timestamps and attempts provider-file cleanup', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { headers: { 'x-goog-upload-url': 'https://generativelanguage.googleapis.com/upload-test' } }))
      .mockResolvedValueOnce(Response.json({ file: { name: 'files/test_audio', uri: 'https://generativelanguage.googleapis.com/v1beta/files/test_audio' } }))
      .mockResolvedValueOnce(Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"segments":[{"start":0.25,"end":1.8,"text":"Xin chào."}]}' }] } }] }))
      .mockResolvedValueOnce(new Response(null));
    vi.stubGlobal('fetch', fetch);
    const onFileUploaded = vi.fn(async () => {});
    const onFileCleanup = vi.fn(async () => {});

    await expect(transcribeGeminiCaptions({ audio: Buffer.from('fixture'), duration: 3, language: 'vi', key: 'test-key',
      signal: AbortSignal.timeout(5000), onFileUploaded, onFileCleanup }))
      .resolves.toEqual({ fullText: 'Xin chào.', segments: [{ start: 0.25, end: 1.8, text: 'Xin chào.' }] });

    const upload = fetch.mock.calls[1][1];
    expect(new Headers(upload?.headers).get('content-length')).toBe('7');
    expect(await new Response(upload?.body).text()).toBe('fixture');
    expect(fetch.mock.calls[2][0]).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
    const body = JSON.parse(fetch.mock.calls[2][1]?.body as string);
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.responseSchema.properties.segments.items.required).toEqual(['start', 'end', 'text']);
    expect(onFileUploaded).toHaveBeenCalledWith('files/test_audio');
    expect(onFileCleanup).toHaveBeenCalledWith('files/test_audio', true);
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});
