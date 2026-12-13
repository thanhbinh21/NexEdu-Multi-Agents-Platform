import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestAiTranscription } from '../../src/infrastructure/clients/ai-transcription-client.js';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('Catalog AI transcription worker transport', () => {
  it('sends exactly 100 MiB as FLAC and rejects one extra byte before dispatch', async () => {
    const dispatch = vi.fn().mockResolvedValue(Response.json({ success: false }, { status: 503 }));
    vi.stubGlobal('fetch', dispatch);
    const chunk = new Blob([new Uint8Array(1024 * 1024)]);
    const audio = new Blob(Array(100).fill(chunk));
    const job = { requestId: 'limit', duration: 1800, language: 'vi' as const, expectedModel: '@cf/openai/whisper-large-v3-turbo' };
    await expect(requestAiTranscription({ ...job, audio })).rejects.toThrow();
    expect(dispatch).toHaveBeenCalledOnce();
    expect(dispatch.mock.calls[0][1].body).toBe(audio);
    expect(dispatch.mock.calls[0][1].headers.get('content-type')).toBe('audio/flac');
    await expect(requestAiTranscription({ ...job, audio: new Blob([audio, 'x']) })).rejects.toThrow();
    expect(dispatch).toHaveBeenCalledOnce();
  });

  it('preserves a quota refusal without retrying the transcription', async () => {
    const dispatch = vi.fn().mockResolvedValue(Response.json({
      success: false, code: 503, data: { reason: 'PROVIDER_HTTP_429' },
    }, { status: 503 }));
    vi.stubGlobal('fetch', dispatch);
    await expect(requestAiTranscription({ requestId: 'quota', audio: new Blob(['audio']), duration: 3,
      language: 'vi', expectedModel: '@cf/openai/whisper-large-v3-turbo' })).rejects.toMatchObject({ code: 'PROVIDER_HTTP_429' });
    expect(dispatch).toHaveBeenCalledOnce();
  });

  it('sends the explicit target independently of ASR hints and preserves source language', async () => {
    const result = { provider: 'cloudflare', model: '@cf/openai/whisper-large-v3-turbo', sourceLanguage: 'en',
      fullText: 'Xin chào.', segments: [{ start: 1, end: 2, text: 'Xin chào.' }] };
    const dispatch = vi.fn().mockResolvedValue(Response.json({ success: true, code: 200, data: result }));
    vi.stubGlobal('fetch', dispatch);
    await expect(requestAiTranscription({ requestId: 'targeted', audio: new Blob(['audio']), duration: 3,
      language: 'auto', targetLanguage: 'vi', expectedModel: result.model })).resolves.toEqual(result);
    expect(JSON.parse(dispatch.mock.calls[0][1].headers.get('x-transcription-metadata'))).toMatchObject({ language: 'auto', targetLanguage: 'vi' });
    expect(dispatch).toHaveBeenCalledOnce();
  });
  it('refuses targeted output with missing source language instead of mislabeling it as verbatim', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ success: true, code: 200, data: {
      provider: 'cloudflare', model: '@cf/openai/whisper-large-v3-turbo', fullText: 'Xin chào.', segments: [{ start: 1, end: 2, text: 'Xin chào.' }],
    } })));
    await expect(requestAiTranscription({ requestId: 'targeted', audio: new Blob(['audio']), duration: 3,
      language: 'auto', targetLanguage: 'vi', expectedModel: '@cf/openai/whisper-large-v3-turbo' })).rejects.toMatchObject({ code: 'AI_TRANSCRIPTION_INVALID' });
  });
  it('accepts Cloudflare captions without changing their provider provenance', async () => {
    const result = { provider: 'cloudflare', model: '@cf/openai/whisper-large-v3-turbo', fullText: 'Hello.', segments: [{ start: 0, end: 1, text: 'Hello.' }] };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ success: true, code: 200, data: result })));
    await expect(requestAiTranscription({ requestId: 'job-cloudflare', audio: new Blob(['audio']), duration: 3,
      language: 'en', expectedModel: result.model })).resolves.toEqual(result);
  });
  it('accepts the configured compatible provider response and preserves timed segments', async () => {
    const dispatch = vi.fn().mockResolvedValue(Response.json({ success: true, code: 200, data: {
      provider: 'groq', model: 'whisper-large-v3', fullText: 'Hello.', segments: [{ start: 0, end: 1, text: 'Hello.' }],
    } }));
    vi.stubGlobal('fetch', dispatch);
    await expect(requestAiTranscription({ requestId: 'job-compatible', audio: new Blob(['audio']), duration: 3,
      language: 'en', expectedModel: 'whisper-large-v3' })).resolves.toEqual({ provider: 'groq', model: 'whisper-large-v3',
      fullText: 'Hello.', segments: [{ start: 0, end: 1, text: 'Hello.' }] });
    expect(dispatch).toHaveBeenCalledOnce();
  });

  it.each([
    [],
    [{ start: 2, end: 1, text: 'Hello.' }],
    [{ start: 0, end: 4, text: 'Hello.' }],
    [{ start: 0, end: 2, text: 'Hello.' }, { start: 1, end: 3, text: 'Next.' }],
  ].map(segments => [segments]))('rejects incomplete caption responses before the worker can persist them: %#', async (segments) => {
    const dispatch = vi.fn().mockResolvedValue(Response.json({ success: true, code: 200,
      data: { provider: 'cloudflare', model: '@cf/openai/whisper-large-v3-turbo', fullText: 'Hello.', segments } }));
    vi.stubGlobal('fetch', dispatch);
    await expect(requestAiTranscription({ requestId: 'job-invalid-timing', audio: new Blob(['audio']), duration: 3,
      language: 'en', expectedModel: '@cf/openai/whisper-large-v3-turbo' }))
      .rejects.toMatchObject({ code: 'NO_SPEECH_OR_TIMESTAMPS' });
    expect(dispatch).toHaveBeenCalledOnce();
  });

  it('forwards a safe timing failure without retrying the provider request', async () => {
    const dispatch = vi.fn().mockResolvedValue(Response.json({ success: false, code: 503,
      data: { reason: 'INVALID_PROVIDER_TIMESTAMPS' } }, { status: 503 }));
    vi.stubGlobal('fetch', dispatch);
    await expect(requestAiTranscription({ requestId: 'job-invalid-timing', audio: new Blob(['audio']), duration: 3,
      language: 'en', expectedModel: '@cf/openai/whisper-large-v3-turbo' }))
      .rejects.toMatchObject({ code: 'NO_SPEECH_OR_TIMESTAMPS' });
    expect(dispatch).toHaveBeenCalledOnce();
  });

  it('preserves its worker budget and audio payload bound, then cancels without replaying generation', async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    let cancelled = false;
    const dispatch = vi.fn().mockResolvedValue(new Response(new ReadableStream({ cancel() { cancelled = true; } })));
    vi.stubGlobal('fetch', dispatch);
    let settled = false;
    const pending = requestAiTranscription({ requestId: 'job-original', audio: new Blob([new Uint8Array(1024 * 1024)]), duration: 5,
      language: 'en', expectedModel: 'model', signal: controller.signal, deadlineAt: Date.now() + 600_000 }).catch((error: unknown) => { settled = true; return error; });
    await vi.advanceTimersByTimeAsync(310_000);
    const stillRunning = !settled;
    controller.abort();
    const error = await pending;
    expect(stillRunning).toBe(true);
    expect(error).toMatchObject({ code: 'AI_TRANSCRIPTION_UNAVAILABLE' });
    expect(cancelled).toBe(true);
    expect(dispatch.mock.calls[0][1].dispatcher?.dispatch).toBeTypeOf('function');
    expect(dispatch).toHaveBeenCalledOnce();
    expect(JSON.parse(dispatch.mock.calls[0][1].headers.get('x-transcription-metadata')).requestId).toBe('job-original');
  });
});
