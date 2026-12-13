import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { isAiQualificationRuntime } from '../process-role.js';
import { AiGovernanceError, AiGovernanceService } from '../capabilities/ai-governance.service.js';
import { WHISPER_MODEL, MAX_TRANSCRIPTION_AUDIO_BYTES,
  transcribeCloudflareCaptions, transcribeOpenAiCompatibleAudio, type Segment } from './transcription-provider.js';

export type AiTranscriptionProfile = {
  enabled: boolean;
  configured: boolean;
  mode: 'disabled' | 'cloudflare' | 'openai-compatible';
  provider: 'disabled' | 'cloudflare' | 'groq';
  model: string | null;
  qualified: boolean;
  unqualifiedTest: boolean;
  message: string;
};

export class AiTranscriptionError extends Error {
  constructor(readonly code: string, readonly statusCode: number) { super(code); this.name = 'AiTranscriptionError'; }
}

const GROQ_TRANSCRIPTION_MODEL = 'whisper-large-v3';
const RESULT_RETENTION_MS = 15 * 60_000;
const REQUEST_CALLER = 'course-service';

function profile(env: NodeJS.ProcessEnv = process.env): AiTranscriptionProfile {
  const development = ['development', 'test'].includes(env.NODE_ENV || '');
  const selectedMode = env.AI_TRANSCRIPTION_MODE;
  const requested = (selectedMode === 'cloudflare' || selectedMode === 'openai-compatible')
    && env.AI_TRANSCRIPTION_ENABLED === 'true';
  const hasKey = selectedMode === 'cloudflare'
    ? env.AI_TRANSCRIPTION_CLOUDFLARE_FREE_TIER_CONFIRMED === 'true'
      && /^[a-f0-9]{32}$/iu.test(env.CLOUDFLARE_ACCOUNT_ID?.trim() ?? '')
      && /^\S+$/u.test(env.CLOUDFLARE_WORKERS_AI_API_TOKEN?.trim() ?? '')
    : Boolean(env.AI_TRANSCRIPTION_API_KEY?.trim());
  const cloudflareModel = env.AI_TRANSCRIPTION_CLOUDFLARE_MODEL?.trim() ?? WHISPER_MODEL;
  const qualified = env.AI_TRANSCRIPTION_QUALIFIED === 'true'
    && (selectedMode !== 'cloudflare' || cloudflareModel === (env.AI_TRANSCRIPTION_QUALIFIED_MODEL ?? WHISPER_MODEL));
  const unqualifiedTest = development && requested && !qualified && env.AI_TRANSCRIPTION_UNQUALIFIED_TEST_ENABLED === 'true';
  const configured = requested && hasKey && (selectedMode !== 'cloudflare' || cloudflareModel === WHISPER_MODEL);
  const productionCloudflare = env.NODE_ENV === 'production' && selectedMode === 'cloudflare';
  const enabled = (development || productionCloudflare) && configured && (qualified || unqualifiedTest);
  const selectedProvider = selectedMode === 'cloudflare' ? 'cloudflare' : 'groq';
  return {
    enabled,
    configured,
    mode: enabled ? selectedMode as 'cloudflare' | 'openai-compatible' : 'disabled',
    provider: enabled ? selectedProvider : 'disabled',
    model: enabled ? selectedProvider === 'cloudflare' ? cloudflareModel : GROQ_TRANSCRIPTION_MODEL : null,
    qualified: enabled && qualified,
    unqualifiedTest: enabled && unqualifiedTest,
    message: !enabled
      ? 'Chưa thể tạo transcript tự động. Bạn vẫn có thể nhập transcript thủ công.'
      : unqualifiedTest
        ? 'Hãy nghe lại và rà soát transcript do AI tạo trước khi sử dụng.'
        : selectedProvider === 'cloudflare'
          ? 'Âm thanh sẽ được gửi tới Cloudflare để tạo bản nháp transcript; Creator cần rà soát trước khi sử dụng.'
          : 'Âm thanh sẽ được gửi tới Groq để tạo bản nháp transcript; Creator cần rà soát trước khi sử dụng.',
  };
}

@Injectable()
export class AiTranscriptionService implements OnModuleInit, OnModuleDestroy {
  private cleanupTimer?: ReturnType<typeof setInterval>;

  constructor(private readonly prisma: PrismaService, private readonly governance?: AiGovernanceService) {}

  onModuleInit() {
    if (isAiQualificationRuntime()) return;
    this.cleanupTimer = setInterval(() => {
      void this.expireStoredResults().catch(() => undefined);
    }, 30_000);
    this.cleanupTimer.unref();
    void this.expireStoredResults().catch(() => undefined);
  }

  onModuleDestroy() { if (this.cleanupTimer) clearInterval(this.cleanupTimer); }

  getProfile(): AiTranscriptionProfile { return profile(); }

  async transcribe(input: ({ audio: Buffer } | { audioBase64: string }) & { requestId: string; duration: number; language: 'vi' | 'en' | 'auto'; targetLanguage?: 'vi' | 'en'; expectedModel: string }): Promise<{
    provider: 'cloudflare' | 'groq'; model: string; fullText: string; segments: Segment[]; sourceLanguage?: 'vi' | 'en';
  }> {
    if (isAiQualificationRuntime()) throw new AiTranscriptionError('UNAVAILABLE', 503);
    const current = profile();
    const key = current.provider === 'cloudflare' ? process.env.CLOUDFLARE_WORKERS_AI_API_TOKEN?.trim()
      : process.env.AI_TRANSCRIPTION_API_KEY?.trim();
    if (!current.enabled || !current.model || !key) throw new AiTranscriptionError('UNAVAILABLE', 503);
    const model = current.model;
    if (input.targetLanguage && current.provider !== 'cloudflare') throw new AiTranscriptionError('TARGET_LANGUAGE_UNSUPPORTED', 400);
    if (!/^[0-9a-f-]{36}$/iu.test(input.requestId) || input.expectedModel !== model
      || !Number.isFinite(input.duration) || input.duration <= 0 || input.duration > 1800
      || ('audioBase64' in input && (input.audioBase64.length > Math.ceil(MAX_TRANSCRIPTION_AUDIO_BYTES / 3) * 4
        || input.audioBase64.length % 4 !== 0))) {
      throw new AiTranscriptionError('INVALID_INPUT', 400);
    }
    const audio = 'audio' in input ? input.audio : Buffer.from(input.audioBase64, 'base64');
    // Canonical round-trip rejects invalid characters/padding without a recursive regex on large audio.
    if (!audio.length || audio.length > MAX_TRANSCRIPTION_AUDIO_BYTES || ('audioBase64' in input && audio.toString('base64') !== input.audioBase64)) {
      throw new AiTranscriptionError('INVALID_INPUT', 400);
    }
    const audioHash = createHash('sha256').update(audio).digest('hex');
    const inputHash = createHash('sha256').update(JSON.stringify({ audioHash, duration: input.duration,
      language: input.language, expectedModel: input.expectedModel, ...(input.targetLanguage ? { targetLanguage: input.targetLanguage } : {}) })).digest('hex');
    const existing = await this.prisma.aiTranscriptionRequest.findUnique({ where: {
      callerService_requestId: { callerService: REQUEST_CALLER, requestId: input.requestId },
    } });
    if (existing) return this.readPrior(existing, inputHash);
    let admitted: { id: string };
    try {
      admitted = await this.prisma.$transaction(async tx => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(708281119)`;
        // Creator transcription has its own profile; learner feature switches apply only when mapped.
        if (this.governance && !await this.governance.isFeatureEnabled('transcription', tx as never)) {
          throw new AiGovernanceError('AI_FEATURE_DISABLED', 503);
        }
        return tx.aiTranscriptionRequest.create({ data: {
          callerService: REQUEST_CALLER, requestId: input.requestId, inputHash, model, status: 'DISPATCHING',
        }, select: { id: true } });
      });
    } catch (error) {
      if (error instanceof AiGovernanceError) throw new AiTranscriptionError('UNAVAILABLE', 503);
      if (!error || typeof error !== 'object' || !('code' in error) || error.code !== 'P2002') throw error;
      const prior = await this.prisma.aiTranscriptionRequest.findUnique({ where: {
        callerService_requestId: { callerService: REQUEST_CALLER, requestId: input.requestId },
      } });
      if (!prior) throw new AiTranscriptionError('UNAVAILABLE', 503);
      return this.readPrior(prior, inputHash);
    }

    try {
      const response = current.provider === 'cloudflare'
        ? { provider: 'cloudflare' as const, model, ...await transcribeCloudflareCaptions({ audio, key,
          accountId: process.env.CLOUDFLARE_ACCOUNT_ID!.trim(), duration: input.duration,
          language: input.language, targetLanguage: input.targetLanguage, signal: AbortSignal.timeout(600_000) }) }
        : await transcribeOpenAiCompatibleAudio({ audio, key, duration: input.duration,
          language: input.language, signal: AbortSignal.timeout(600_000) }).then(segments => ({ provider: 'groq' as const,
          model, fullText: segments.map(segment => segment.text).join(' '), segments }));
      await this.prisma.aiTranscriptionRequest.update({ where: { id: admitted.id }, data: {
        status: 'COMPLETED', result: response as Prisma.InputJsonValue, resultExpiresAt: new Date(Date.now() + RESULT_RETENTION_MS),
      } });
      return response;
    } catch (error) {
      await this.prisma.aiTranscriptionRequest.updateMany({ where: { id: admitted.id, status: 'DISPATCHING' }, data: { status: 'UNKNOWN' } }).catch(() => undefined);
      throw error;
    }
  }

  private readPrior(prior: any, inputHash: string): { provider: 'cloudflare' | 'groq'; model: string; fullText: string; segments: Segment[]; sourceLanguage?: 'vi' | 'en' } {
    if (prior.inputHash !== inputHash) throw new AiTranscriptionError('IDEMPOTENCY_CONFLICT', 409);
    if (prior.status === 'COMPLETED' && prior.result && prior.resultExpiresAt && prior.resultExpiresAt > new Date()) {
      return prior.result as { provider: 'cloudflare' | 'groq'; model: string; fullText: string; segments: Segment[]; sourceLanguage?: 'vi' | 'en' };
    }
    throw new AiTranscriptionError(prior.status === 'COMPLETED' ? 'RESULT_EXPIRED' : 'DISPATCH_OUTCOME_UNKNOWN', 409);
  }

  private async expireStoredResults() {
    await this.prisma.aiTranscriptionRequest.updateMany({ where: { resultExpiresAt: { lte: new Date() }, result: { not: Prisma.DbNull } },
      data: { result: Prisma.DbNull } });
  }
}
