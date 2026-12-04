import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { isAiQualificationRuntime } from '../process-role.js';
import { AiGovernanceError, AiGovernanceService } from '../capabilities/ai-governance.service.js';
import { MAX_TRANSCRIPTION_AUDIO_BYTES, transcribeOpenAiCompatibleAudio, type Segment } from './transcription-provider.js';

export type AiTranscriptionProfile = {
  enabled: boolean;
  configured: boolean;
  mode: 'disabled' | 'openai-compatible';
  provider: 'disabled' | 'groq';
  model: string | null;
  qualified: boolean;
  unqualifiedTest: boolean;
  message: string;
};

export class AiTranscriptionError extends Error {
  constructor(readonly code: string, readonly statusCode: number) { super(code); this.name = 'AiTranscriptionError'; }
}

const TRANSCRIPTION_MODEL = 'whisper-large-v3';
const RESULT_RETENTION_MS = 15 * 60_000;
const REQUEST_CALLER = 'course-service';

function profile(env: NodeJS.ProcessEnv = process.env): AiTranscriptionProfile {
  const development = ['development', 'test'].includes(env.NODE_ENV || '');
  const requested = env.AI_TRANSCRIPTION_MODE === 'openai-compatible' && env.AI_TRANSCRIPTION_ENABLED === 'true';
  const hasKey = Boolean(env.AI_TRANSCRIPTION_API_KEY?.trim());
  const qualified = env.AI_TRANSCRIPTION_QUALIFIED === 'true';
  const unqualifiedTest = development && requested && !qualified && env.AI_TRANSCRIPTION_UNQUALIFIED_TEST_ENABLED === 'true';
  const configured = requested && hasKey;
  const enabled = development && configured && (qualified || unqualifiedTest);
  return {
    enabled,
    configured,
    mode: enabled ? 'openai-compatible' : 'disabled',
    provider: enabled ? 'groq' : 'disabled',
    model: enabled ? TRANSCRIPTION_MODEL : null,
    qualified: enabled && qualified,
    unqualifiedTest: enabled && unqualifiedTest,
    message: !enabled
      ? 'Chưa thể tạo transcript tự động. Bạn vẫn có thể nhập transcript thủ công.'
      : unqualifiedTest
        ? 'Hãy nghe lại và rà soát transcript do AI tạo trước khi sử dụng.'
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

  async deleteProviderFile(_name: string): Promise<boolean> { return false; }

  async transcribe(input: { requestId: string; audioBase64: string; duration: number; language: 'vi' | 'en' | 'auto'; expectedModel: string }): Promise<{
    provider: 'groq'; model: string; fullText: string; segments: Segment[];
  }> {
    if (isAiQualificationRuntime()) throw new AiTranscriptionError('UNAVAILABLE', 503);
    const current = profile();
    const key = process.env.AI_TRANSCRIPTION_API_KEY?.trim();
    if (!current.enabled || !current.model || !key) throw new AiTranscriptionError('UNAVAILABLE', 503);
    const model = current.model;
    if (!/^[0-9a-f-]{36}$/iu.test(input.requestId) || input.expectedModel !== model
      || !Number.isFinite(input.duration) || input.duration <= 0 || input.duration > 1800
      || input.audioBase64.length > Math.ceil(MAX_TRANSCRIPTION_AUDIO_BYTES * 4 / 3) + 4
      || input.audioBase64.length % 4 !== 0) {
      throw new AiTranscriptionError('INVALID_INPUT', 400);
    }
    const audio = Buffer.from(input.audioBase64, 'base64');
    // Canonical round-trip rejects invalid characters/padding without a recursive regex on large audio.
    if (!audio.length || audio.length > MAX_TRANSCRIPTION_AUDIO_BYTES || audio.toString('base64') !== input.audioBase64) {
      throw new AiTranscriptionError('INVALID_INPUT', 400);
    }
    const audioHash = createHash('sha256').update(audio).digest('hex');
    const inputHash = createHash('sha256').update(JSON.stringify({ audioHash, duration: input.duration,
      language: input.language, expectedModel: input.expectedModel })).digest('hex');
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
      const segments = await transcribeOpenAiCompatibleAudio({ audio, key, duration: input.duration,
        language: input.language, signal: AbortSignal.timeout(600_000) });
      const response = { provider: 'groq' as const, model: current.model, fullText: segments.map(segment => segment.text).join(' '), segments };
      await this.prisma.aiTranscriptionRequest.update({ where: { id: admitted.id }, data: {
        status: 'COMPLETED', result: response as Prisma.InputJsonValue, resultExpiresAt: new Date(Date.now() + RESULT_RETENTION_MS),
      } });
      return response;
    } catch (error) {
      await this.prisma.aiTranscriptionRequest.updateMany({ where: { id: admitted.id, status: 'DISPATCHING' }, data: { status: 'UNKNOWN' } }).catch(() => undefined);
      throw error;
    }
  }

  private readPrior(prior: any, inputHash: string): { provider: 'groq'; model: string; fullText: string; segments: Segment[] } {
    if (prior.inputHash !== inputHash) throw new AiTranscriptionError('IDEMPOTENCY_CONFLICT', 409);
    if (prior.status === 'COMPLETED' && prior.result && prior.resultExpiresAt && prior.resultExpiresAt > new Date()) {
      return prior.result as { provider: 'groq'; model: string; fullText: string; segments: Segment[] };
    }
    throw new AiTranscriptionError(prior.status === 'COMPLETED' ? 'RESULT_EXPIRED' : 'DISPATCH_OUTCOME_UNKNOWN', 409);
  }

  private async expireStoredResults() {
    await this.prisma.aiTranscriptionRequest.updateMany({ where: { resultExpiresAt: { lte: new Date() }, result: { not: Prisma.DbNull } },
      data: { result: Prisma.DbNull } });
  }
}
