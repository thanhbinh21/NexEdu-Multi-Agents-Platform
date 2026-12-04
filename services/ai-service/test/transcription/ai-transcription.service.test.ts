import { afterEach, describe, expect, it, vi } from 'vitest';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';

const provider = vi.hoisted(() => ({ transcribeOpenAiCompatibleAudio: vi.fn() }));

vi.mock('../../src/transcription/transcription-provider.js', () => ({
  MAX_TRANSCRIPTION_AUDIO_BYTES: 25 * 1024 * 1024,
  transcribeOpenAiCompatibleAudio: provider.transcribeOpenAiCompatibleAudio,
}));

import { AiTranscriptionError, AiTranscriptionService } from '../../src/transcription/ai-transcription.service.js';
import { AiTranscriptionController } from '../../src/transcription/ai-transcription.controller.js';
import { AiGovernanceService } from '../../src/capabilities/ai-governance.service.js';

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
});

describe('AI transcription request ownership and replay', () => {
  const configure = () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('AI_TRANSCRIPTION_ENABLED', 'true');
    vi.stubEnv('AI_TRANSCRIPTION_MODE', 'openai-compatible');
    vi.stubEnv('AI_TRANSCRIPTION_QUALIFIED', 'true');
    vi.stubEnv('AI_TRANSCRIPTION_API_KEY', 'synthetic-test-key');
  };

  it('uses HTTP 200 for the successful transcription response envelope', () => {
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, AiTranscriptionController.prototype.generate)).toBe(200);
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

  it('denies transcription provider work in qualification mode', async () => {
    configure();
    vi.stubEnv('AI_QUALIFICATION_MODE', 'CHECK');
    const { service, prisma } = createHarness();

    await expect(service.transcribe(input)).rejects.toBeInstanceOf(AiTranscriptionError);
    expect(provider.transcribeOpenAiCompatibleAudio).not.toHaveBeenCalled();
    expect(prisma.aiTranscriptionRequest.create).not.toHaveBeenCalled();
    await expect(service.deleteProviderFile('files/qualification-file')).resolves.toBe(false);
  });

  it('transcribes buffered audio once and returns the retained result on replay', async () => {
    configure();
    const { service, readRow } = createHarness();
    const generated = [{ start: 0, end: 1, text: 'Xin chào' }];
    provider.transcribeOpenAiCompatibleAudio.mockResolvedValue(generated);

    const expected = { provider: 'groq', model: 'whisper-large-v3', fullText: 'Xin chào', segments: generated };
    await expect(service.transcribe(input)).resolves.toEqual(expected);
    await expect(service.transcribe(input)).resolves.toEqual(expected);

    expect(provider.transcribeOpenAiCompatibleAudio).toHaveBeenCalledOnce();
    const [request] = provider.transcribeOpenAiCompatibleAudio.mock.calls[0];
    expect(request.audio).toEqual(Buffer.from(input.audioBase64, 'base64'));
    expect(request).toMatchObject({ key: 'synthetic-test-key', duration: 12, language: 'vi' });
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
