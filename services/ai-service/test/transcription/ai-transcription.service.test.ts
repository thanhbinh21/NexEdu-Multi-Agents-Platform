import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpException } from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';

const provider = vi.hoisted(() => ({ transcribeOpenAiCompatibleAudio: vi.fn(), transcribeCloudflareCaptions: vi.fn() }));
const loggerMock = vi.hoisted(() => ({ warn: vi.fn() }));

vi.mock('../../src/transcription/transcription-provider.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/transcription/transcription-provider.js')>(),
  transcribeCloudflareCaptions: provider.transcribeCloudflareCaptions,
  transcribeOpenAiCompatibleAudio: provider.transcribeOpenAiCompatibleAudio,
}));
vi.mock('@lms/logger', () => ({ logger: loggerMock }));

import { AiTranscriptionError, AiTranscriptionService } from '../../src/transcription/ai-transcription.service.js';
import { AiTranscriptionController } from '../../src/transcription/ai-transcription.controller.js';
import { AiGovernanceService } from '../../src/capabilities/ai-governance.service.js';
import { TranscriptionProviderError } from '../../src/transcription/transcription-provider.js';

const input = {
  requestId: '11111111-1111-4111-8111-111111111111',
  audioBase64: Buffer.from('small audio fixture').toString('base64'),
  duration: 12,
  language: 'vi' as const,
  expectedModel: 'whisper-large-v3',
};

function createHarness(governance?: AiGovernanceService) {
  let row: Record<string, any> | undefined;
  const prisma: any = {
    aiTranscriptionRequest: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        if (row) throw { code: 'P2002' };
        row = { id: 'request-row-1', ...data, result: null, resultExpiresAt: null, cleanupFile: null };
        return { id: row.id };
      }),
      findUnique: vi.fn(async () => row ? { ...row } : null),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        row = { ...row, ...data };
        return { ...row };
      }),
      updateMany: vi.fn(async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        if (!row || (where.id && where.id !== row.id) || (where.cleanupFile && where.cleanupFile !== row.cleanupFile)) return { count: 0 };
        row = { ...row, ...data };
        return { count: 1 };
      }),
      findMany: vi.fn(async () => []),
    },
  };
  prisma.$transaction = vi.fn(async (work: (tx: any) => unknown) => work({ ...prisma,
    $executeRaw: vi.fn(async () => 1) }));
  return { service: new AiTranscriptionService(prisma as never, governance), prisma, readRow: () => row };
}

afterEach(() => {
  vi.unstubAllEnvs();
  provider.transcribeOpenAiCompatibleAudio.mockReset();
  provider.transcribeCloudflareCaptions.mockReset();
  loggerMock.warn.mockReset();
});

async function generateWithProviderFailure(code: string) {
  const error = new TranscriptionProviderError(code);
  error.message = 'private provider response';
  error.stack = 'private provider response';
  const controller = new AiTranscriptionController({ transcribe: vi.fn().mockRejectedValue(error) } as never);
  const thrown = await controller.generate({ headers: {}, body: input }).then(() => undefined, caught => caught);
  expect(thrown).toBeInstanceOf(HttpException);
  const response = (thrown as HttpException).getResponse();
  expect(response).toMatchObject({ success: false, code: 503,
    message: 'Chưa thể tạo transcript lúc này. Vui lòng thử lại sau.',
    data: { reason: ['INVALID_PROVIDER_TIMESTAMPS', 'PROVIDER_HTTP_429'].includes(code) ? code : 'UNAVAILABLE' } });
  expect(JSON.stringify(response)).not.toContain('private provider response');
  expect(JSON.stringify(loggerMock.warn.mock.calls)).not.toContain('private provider response');
  return loggerMock.warn.mock.calls.at(-1)?.[0];
}

describe('AI transcription request ownership and replay', () => {
  const configure = () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('AI_TRANSCRIPTION_ENABLED', 'true');
    vi.stubEnv('AI_TRANSCRIPTION_MODE', 'openai-compatible');
    vi.stubEnv('AI_TRANSCRIPTION_QUALIFIED', 'true');
    vi.stubEnv('AI_TRANSCRIPTION_API_KEY', 'synthetic-test-key');
  };

  const configureCloudflare = () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('AI_TRANSCRIPTION_ENABLED', 'true');
    vi.stubEnv('AI_TRANSCRIPTION_MODE', 'cloudflare');
    vi.stubEnv('AI_TRANSCRIPTION_CLOUDFLARE_MODEL', '@cf/openai/whisper-large-v3-turbo');
    vi.stubEnv('AI_TRANSCRIPTION_QUALIFIED_MODEL', '@cf/openai/whisper-large-v3-turbo');
    vi.stubEnv('AI_TRANSCRIPTION_QUALIFIED', 'true');
    vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', 'a'.repeat(32));
    vi.stubEnv('CLOUDFLARE_WORKERS_AI_API_TOKEN', 'synthetic-test-key');
    vi.stubEnv('AI_TRANSCRIPTION_CLOUDFLARE_FREE_TIER_CONFIRMED', 'true');
  };

  it('uses HTTP 200 for the successful transcription response envelope', () => {
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, AiTranscriptionController.prototype.generate)).toBe(200);
  });

  it.each(['PROVIDER_BLOCKED', 'PROVIDER_EMPTY_OUTPUT', 'PROVIDER_OUTPUT_INCOMPLETE', 'INVALID_PROVIDER_TRANSCRIPT',
    'NO_SPEECH_DETECTED', 'INVALID_PROVIDER_TIMESTAMPS', 'AUDIO_TOO_LARGE', 'INVALID_UPLOAD_TARGET',
    'INVALID_UPLOADED_FILE', 'NO_SPEECH_OR_TIMESTAMPS'])('logs the allowlisted provider diagnostic %s', async (code) => {
    await generateWithProviderFailure(code);
    expect(loggerMock.warn).toHaveBeenCalledWith(expect.objectContaining({ errorCode: code }), expect.any(String));
  });

  it.each([100, 429, 599])('logs validated provider HTTP status %i', async (status) => {
    await generateWithProviderFailure(`PROVIDER_HTTP_${status}`);
    expect(loggerMock.warn).toHaveBeenCalledWith(expect.objectContaining({ errorCode: `PROVIDER_HTTP_${status}` }), expect.any(String));
  });

  it.each(['PROVIDER_HTTP_099', 'PROVIDER_HTTP_600', 'PROVIDER_HTTP_999', 'private provider response'])
    ('keeps malformed provider diagnostics generic: %s', async (code) => {
      await generateWithProviderFailure(code);
      expect(loggerMock.warn).toHaveBeenCalledWith(expect.objectContaining({ errorCode: 'AI_TRANSCRIPTION_INTERNAL_ERROR' }), expect.any(String));
    });

  it('uses its transcription profile when the injected governance manages only learner features', async () => {
    configure();
    const governance = new AiGovernanceService({} as never);
    const { service, readRow } = createHarness(governance);
    provider.transcribeOpenAiCompatibleAudio.mockResolvedValue([{ start: 0, end: 1, text: 'Xin chào' }]);

    await expect(service.transcribe(input)).resolves.toMatchObject({ fullText: 'Xin chào' });
    expect(provider.transcribeOpenAiCompatibleAudio).toHaveBeenCalledOnce();
    expect(readRow()).toMatchObject({ status: 'COMPLETED' });
  });

  const flacRequest = (size: number, chunks: Buffer[]) => ({
    headers: { 'content-type': 'audio/flac', 'content-length': String(size),
      'x-transcription-metadata': JSON.stringify({ requestId: input.requestId, language: 'vi',
        duration: 1800, expectedModel: '@cf/openai/whisper-large-v3-turbo' }) },
    body: undefined,
    async *[Symbol.asyncIterator]() { yield* chunks; },
  });

  it('accepts 100 MiB of streamed FLAC at the 30 minute boundary', async () => {
    configureCloudflare();
    const { service } = createHarness();
    provider.transcribeCloudflareCaptions.mockResolvedValue({ fullText: 'A', segments: [{ start: 1799, end: 1800, text: 'A' }] });
    const chunk = Buffer.alloc(1024 * 1024, 1);
    await new AiTranscriptionController(service).generate(flacRequest(100 * chunk.length, Array(100).fill(chunk)));
    expect(provider.transcribeCloudflareCaptions).toHaveBeenCalledOnce();
    expect(provider.transcribeCloudflareCaptions.mock.calls[0][0].audio.length).toBe(104857600);
  });

  it.each(['{', '{}', 'null', '{"audioBase64":"QQ=="}'])('rejects invalid FLAC metadata %s before dispatch', async header => {
    configureCloudflare();
    const request = flacRequest(2, [Buffer.alloc(2)]);
    request.headers['x-transcription-metadata'] = header;
    await expect(new AiTranscriptionController(createHarness().service).generate(request)).rejects.toMatchObject({ status: 400 });
    expect(provider.transcribeCloudflareCaptions).not.toHaveBeenCalled();
  });

  it.each([0, 104857601, 1, 3])('rejects oversized, empty or mismatched FLAC length %i', async size => {
    configureCloudflare();
    const { service } = createHarness();
    await expect(new AiTranscriptionController(service).generate(flacRequest(size, [Buffer.alloc(2)])))
      .rejects.toMatchObject({ status: 400 });
    expect(provider.transcribeCloudflareCaptions).not.toHaveBeenCalled();
  });

  it('accepts multi-megabyte audio within the supported limit without overflowing validation', async () => {
    configure();
    const { service } = createHarness();
    provider.transcribeOpenAiCompatibleAudio.mockResolvedValue([{ start: 0, end: 1, text: 'Xin chào' }]);

    await expect(service.transcribe({ ...input, audioBase64: Buffer.alloc(4 * 1024 * 1024).toString('base64') }))
      .resolves.toMatchObject({ fullText: 'Xin chào' });
    expect(provider.transcribeOpenAiCompatibleAudio).toHaveBeenCalledOnce();
  });

  it.each(['Zg=', 'Zg===', 'Z g==', 'Zh==', '!!!!', ''])('rejects noncanonical audio without dispatch: %j', async (audioBase64) => {
    configure();
    const { service, prisma } = createHarness();
    await expect(service.transcribe({ ...input, audioBase64 })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    expect(provider.transcribeOpenAiCompatibleAudio).not.toHaveBeenCalled();
    expect(prisma.aiTranscriptionRequest.create).not.toHaveBeenCalled();
  });

  it('advertises Groq only when the compatible transcription route is configured', () => {
    configure();
    const { service } = createHarness();
    expect(service.getProfile()).toMatchObject({ enabled: true, configured: true, mode: 'openai-compatible',
      provider: 'groq', model: 'whisper-large-v3', qualified: true });
  });

  it('advertises Cloudflare from its dedicated transcription profile without general Cloudflare routing flags', () => {
    configureCloudflare();
    const { service } = createHarness();

    expect(service.getProfile()).toMatchObject({ enabled: true, configured: true, mode: 'cloudflare',
      provider: 'cloudflare', model: '@cf/openai/whisper-large-v3-turbo', qualified: true });
  });

  it('requires qualified Cloudflare in production even when the development override is set', () => {
    configureCloudflare();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('AI_TRANSCRIPTION_CLOUDFLARE_MODEL', 'cloudflare-3.1-flash-image');
    vi.stubEnv('AI_TRANSCRIPTION_UNQUALIFIED_TEST_ENABLED', 'true');
    const { service } = createHarness();
    expect(service.getProfile().enabled).toBe(false);
    vi.stubEnv('AI_TRANSCRIPTION_CLOUDFLARE_MODEL', '@cf/openai/whisper-large-v3-turbo');
    vi.stubEnv('AI_TRANSCRIPTION_CLOUDFLARE_FREE_TIER_CONFIRMED', 'false');
    expect(service.getProfile().enabled).toBe(false);
    vi.stubEnv('AI_TRANSCRIPTION_CLOUDFLARE_FREE_TIER_CONFIRMED', 'true');
    expect(service.getProfile()).toMatchObject({ enabled: true, provider: 'cloudflare', model: '@cf/openai/whisper-large-v3-turbo', qualified: true });
    vi.stubEnv('AI_TRANSCRIPTION_QUALIFIED', 'false');
    expect(service.getProfile().enabled).toBe(false);
  });

  it.each(['CLOUDFLARE_WORKERS_AI_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'])('requires %s without fallback', key => {
    configureCloudflare();
    vi.stubEnv(key, '');
    expect(createHarness().service.getProfile().enabled).toBe(false);
  });

  it('forwards the target language to Cloudflare and preserves its detected source language', async () => {
    configureCloudflare();
    const { service, readRow } = createHarness();
    const request = { ...input, expectedModel: '@cf/openai/whisper-large-v3-turbo', language: 'auto' as const, targetLanguage: 'vi' as const };
    const generated = { fullText: 'Xin chào.', segments: [{ start: 0.25, end: 1.8, text: 'Xin chào.' }], sourceLanguage: 'en' as const };
    provider.transcribeCloudflareCaptions.mockResolvedValue(generated);

    await expect(service.transcribe(request)).resolves.toEqual({ provider: 'cloudflare', model: '@cf/openai/whisper-large-v3-turbo', ...generated });

    expect(provider.transcribeCloudflareCaptions).toHaveBeenCalledOnce();
    expect(provider.transcribeCloudflareCaptions.mock.calls[0][0]).toMatchObject({ language: 'auto', targetLanguage: 'vi' });
    expect(readRow()).toMatchObject({ status: 'COMPLETED', result: { provider: 'cloudflare', sourceLanguage: 'en' } });
  });

  it('rejects a reused request ID when its target language changes without redispatching', async () => {
    configureCloudflare();
    const { service, prisma } = createHarness();
    provider.transcribeCloudflareCaptions.mockResolvedValue({ fullText: 'Xin chào.',
      segments: [{ start: 0.25, end: 1.8, text: 'Xin chào.' }], sourceLanguage: 'en' });
    const request = { ...input, expectedModel: '@cf/openai/whisper-large-v3-turbo', language: 'auto' as const, targetLanguage: 'vi' as const };

    await service.transcribe(request);
    await expect(service.transcribe({ ...request, targetLanguage: 'en' }))
      .rejects.toMatchObject<Partial<AiTranscriptionError>>({ code: 'IDEMPOTENCY_CONFLICT', statusCode: 409 });

    expect(provider.transcribeCloudflareCaptions).toHaveBeenCalledOnce();
    expect(prisma.aiTranscriptionRequest.create).toHaveBeenCalledOnce();
  });

  it('fails closed when a Groq request asks for a target language before admission or dispatch', async () => {
    configure();
    const { service, prisma } = createHarness();

    await expect(service.transcribe({ ...input, targetLanguage: 'en' }))
      .rejects.toMatchObject<Partial<AiTranscriptionError>>({ code: 'TARGET_LANGUAGE_UNSUPPORTED', statusCode: 400 });

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.aiTranscriptionRequest.create).not.toHaveBeenCalled();
    expect(provider.transcribeOpenAiCompatibleAudio).not.toHaveBeenCalled();
    expect(provider.transcribeCloudflareCaptions).not.toHaveBeenCalled();
  });

  it('denies transcription provider work in qualification mode', async () => {
    configure();
    vi.stubEnv('AI_QUALIFICATION_MODE', 'CHECK');
    const { service, prisma } = createHarness();

    await expect(service.transcribe(input)).rejects.toBeInstanceOf(AiTranscriptionError);
    expect(provider.transcribeOpenAiCompatibleAudio).not.toHaveBeenCalled();
    expect(prisma.aiTranscriptionRequest.create).not.toHaveBeenCalled();
    expect(provider.transcribeCloudflareCaptions).not.toHaveBeenCalled();
  });

  it('transcribes buffered audio once and returns the retained result on replay', async () => {
    configure();
    const { service, prisma, readRow } = createHarness();
    const generated = [{ start: 0, end: 1, text: 'Xin chào' }];
    provider.transcribeOpenAiCompatibleAudio.mockResolvedValue(generated);

    const expected = { provider: 'groq', model: 'whisper-large-v3', fullText: 'Xin chào', segments: generated };
    await expect(service.transcribe(input)).resolves.toEqual(expected);
    await expect(service.transcribe(input)).resolves.toEqual(expected);

    expect(provider.transcribeOpenAiCompatibleAudio).toHaveBeenCalledOnce();
    const [request] = provider.transcribeOpenAiCompatibleAudio.mock.calls[0];
    expect(request.audio).toEqual(Buffer.from(input.audioBase64, 'base64'));
    expect(request).toMatchObject({ key: 'synthetic-test-key', duration: 12, language: 'vi' });
    expect(prisma.aiTranscriptionRequest.create.mock.calls[0][0].data.inputHash)
      .toBe('634889f134221ea30c9dc1ae5250e262126752ff1359b472ae09b65971ab4cbf');
    expect(readRow()).toMatchObject({ status: 'COMPLETED', cleanupFile: null });
    expect(readRow()?.resultExpiresAt).toBeInstanceOf(Date);
  });

  it('rejects a replay with different input and does not dispatch it', async () => {
    configure();
    const { service } = createHarness();
    provider.transcribeOpenAiCompatibleAudio.mockResolvedValue([{ start: 0, end: 1, text: 'Xin chào' }]);
    await service.transcribe(input);

    await expect(service.transcribe({ ...input, audioBase64: Buffer.from('different audio').toString('base64') }))
      .rejects.toMatchObject<Partial<AiTranscriptionError>>({ code: 'IDEMPOTENCY_CONFLICT', statusCode: 409 });
    expect(provider.transcribeOpenAiCompatibleAudio).toHaveBeenCalledOnce();
  });

  it('does not redispatch a request with an unknown provider outcome', async () => {
    configure();
    const { service, prisma } = createHarness();
    provider.transcribeOpenAiCompatibleAudio.mockRejectedValue(new Error('provider failure'));
    await expect(service.transcribe(input)).rejects.toThrow();
    expect(prisma.aiTranscriptionRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'UNKNOWN' } }));
    await expect(service.transcribe(input)).rejects.toMatchObject<Partial<AiTranscriptionError>>({ code: 'DISPATCH_OUTCOME_UNKNOWN', statusCode: 409 });
    expect(provider.transcribeOpenAiCompatibleAudio).toHaveBeenCalledOnce();
  });
});
