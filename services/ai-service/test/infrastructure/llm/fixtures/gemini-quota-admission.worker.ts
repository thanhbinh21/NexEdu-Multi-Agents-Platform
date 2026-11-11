import { initCache, closeCache } from '@lms/cache';
import { AiCapabilityService } from '../../../../src/capabilities/ai-capability.service.js';
import { PrismaService } from '../../../../src/infrastructure/prisma/prisma.service.js';
import { RedisGeminiQuotaStore, type GeminiQuotaAdmission } from '../../../../src/infrastructure/llm/gemini-quota.store.js';
import type { GeminiModel } from '../../../../src/agent-core/policies/ai-policy.js';

type Input = {
  projectId: string;
  pool: string;
  model: GeminiModel;
  nowMs: number;
  window: { minuteWindow: number; pacificDay: string };
  generation: number;
  attemptId: string;
  requestRowId: string;
  limits: { rpm: number; tpm: number; rpd: number };
  reservedTokens: number;
};

async function main(): Promise<void> {
  let prisma: PrismaService | undefined;
  let connected = false;
  try {
    const input = JSON.parse(process.argv[2] ?? '') as Input;
    if (!process.env.CACHE_REDIS_URL || !process.env.DATABASE_URL_AI
      || !/^[0-9a-f-]{36}$/iu.test(input.attemptId) || !/^[0-9a-f-]{36}$/iu.test(input.requestRowId)) throw new Error('WORKER_INPUT_INVALID');
    await initCache(process.env.CACHE_REDIS_URL);
    prisma = new PrismaService();
    await prisma.$connect();
    connected = true;
    const authority = await prisma.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { generation: true } });
    if (!authority || authority.generation !== input.generation) throw new Error('AUTHORITY_CHANGED');
    const service = new AiCapabilityService(prisma, { getCapabilityProfile: () => ({}) } as never, {} as never, {} as never);
    const admission: GeminiQuotaAdmission = { ...input, recover: () => (service as any).recoverQuota(input.pool, input.window) };
    const result = await new RedisGeminiQuotaStore().reserveCall(admission);
    if (result.reserved) {
      await prisma.aiProviderAttempt.create({ data: { requestRowId: input.requestRowId, attemptNumber: 1,
        attemptId: input.attemptId, phase: 'GENERATE', dispatchState: 'RESERVED', reservationId: input.attemptId,
        quotaPool: input.pool, quotaMinuteWindow: BigInt(input.window.minuteWindow), quotaPacificDay: input.window.pacificDay,
        policyVersion: 'g1-process-test-v1', reservedInputTokens: input.reservedTokens, reservedOutputTokens: 0,
        deadlineAt: new Date(input.nowMs + 60_000), outcome: 'PROCESS_TEST_RESERVED' } });
    }
    process.stdout.write(`${JSON.stringify({ result })}\n`);
  } catch {
    process.stdout.write('PROCESS_WORKER_FAILED\n');
    process.exitCode = 1;
  } finally {
    if (connected) await prisma?.$disconnect().catch(() => undefined);
    await closeCache().catch(() => undefined);
  }
}

void main();
