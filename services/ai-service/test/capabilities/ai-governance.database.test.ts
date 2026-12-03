import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AiGovernanceService } from '../../src/capabilities/ai-governance.service.js';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service.js';
import { resolveDevelopmentTarget, verifyDevelopmentTarget } from '../../../../scripts/lib/development-targets.mjs';
import { randomUUID } from 'node:crypto';
import { readAiUsageSummary, usageRange } from '../../src/admin/ai-usage-summary.js';

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('AI governance real Development PostgreSQL', () => {
  const prisma = new PrismaService();
  beforeAll(async () => { await verifyDevelopmentTarget(resolveDevelopmentTarget('ai')); await prisma.$connect(); });
  afterAll(async () => { await prisma.$disconnect(); });

  it('atomically stores config and audit, enforces the new value, replays receipts, and rolls back the test transaction', async () => {
    const before = await prisma.aiGovernanceConfig.findUnique({ where: { id: 'ai' } });
    const beforeAudits = await prisma.aiGovernanceRevision.count();
    const rollback = new Error('TEST_ROLLBACK');
    await expect(prisma.$transaction(async tx => {
      const service = new AiGovernanceService({ aiGovernanceConfig: tx.aiGovernanceConfig,
        $transaction: (fn: (db: unknown) => unknown) => fn(tx) } as never);
      const current = await service.read();
      const mutation = { expectedRevision: current.revision, idempotencyKey: 'governance-transaction-test',
        reason: 'Transaction-only integration check', features: { 'learning-assistant': { enabled: false } } };
      const receipt = await service.update('governance-test', mutation, async () => {});
      expect(receipt.revision).toBe(current.revision + 1);
      expect(await tx.aiGovernanceRevision.findUnique({ where: { id: receipt.receiptId } })).toMatchObject({ actorId: 'governance-test', revision: receipt.revision });
      await expect(service.assertEnabled('companion-text')).rejects.toThrow('AI_FEATURE_DISABLED');
      expect((await service.update('governance-test', mutation, async () => { throw new Error('Must not consume again'); })).replayed).toBe(true);
      throw rollback;
    }, { timeout: 20_000 })).rejects.toBe(rollback);
    expect(await prisma.aiGovernanceConfig.findUnique({ where: { id: 'ai' } })).toEqual(before);
    expect(await prisma.aiGovernanceRevision.count()).toBe(beforeAudits);
  });

  it('aggregates the complete journal in PostgreSQL with unknown coverage, lineage and ICT day', async () => {
    const rollback = new Error('TEST_ROLLBACK');
    const capability = `usage-test-${randomUUID()}`;
    await expect(prisma.$transaction(async tx => {
      const rootId = randomUUID();
      const createdAt = new Date('2080-01-01T18:00:00Z');
      const create = (requestId: string, provider: string, status: string, routingSnapshot = {}) => tx.aiProviderRequest.create({ data: {
        callerService: 'governance-integration-test', requestId, inputHash: 'a'.repeat(64), capability, purpose: capability,
        profileVersion: 'test', policyVersion: 'test', provider, model: provider, status, routingSnapshot, createdAt, deadlineAt: new Date('2080-01-02T00:00:00Z'),
      } });
      const root = await create(rootId, 'groq', 'FAILED');
      const child = await create(randomUUID(), 'vibi', 'SETTLED', { fallbackRootRequestId: rootId, logicalModelId: 'deepseek-v4-flash' } as any);
      await tx.aiProviderAttempt.createMany({ data: [root, child].flatMap((r, index) => [{ requestRowId: r.id, attemptNumber: 1,
        attemptId: randomUUID(), phase: 'GENERATE' as const, dispatchState: 'SETTLED' as const, policyVersion: 'test',
        deadlineAt: r.deadlineAt, observedInputTokens: index ? 10 : 5, observedOutputTokens: 3 },
        { requestRowId: r.id, attemptNumber: 2, attemptId: randomUUID(), phase: 'COUNT_TOKENS' as const,
          dispatchState: 'SETTLED' as const, policyVersion: 'test', deadlineAt: r.deadlineAt, observedInputTokens: 100, observedOutputTokens: 0 }]) });
      await tx.aiProviderAttempt.create({ data: { requestRowId: child.id, attemptNumber: 3, attemptId: randomUUID(), phase: 'GENERATE',
        dispatchState: 'UNKNOWN', policyVersion: 'test', deadlineAt: child.deadlineAt } });
      const summary = await readAiUsageSummary(tx as never, usageRange('2080-01-01', '2080-01-02'), { capability });
      expect(summary).toMatchObject({ providerRequests: 2, logicalRequests: 1, knownInputTokens: 15, inputTokens: null,
        physicalGenerateAttempts: 3, countTokenAttempts: 2, usageUnknownAttempts: 1, succeeded: 1, successRate: 1 });
      expect(summary.groups).toHaveLength(2);
      expect(summary.groups.every((g: any) => g.day === '2080-01-02')).toBe(true);
      const filtered = await readAiUsageSummary(tx as never, usageRange('2080-01-01', '2080-01-02'), { capability, model: 'deepseek-v4-flash' });
      expect(filtered.providerRequests).toBe(1);
      throw rollback;
    }, { timeout: 20_000 })).rejects.toBe(rollback);
  });

  it('includes transcription evidence without inventing token usage and separates generation operations', async () => {
    const rollback = new Error('TEST_ROLLBACK');
    await expect(prisma.$transaction(async tx => {
      await tx.aiTranscriptionRequest.create({ data: { callerService: 'governance-integration-test', requestId: randomUUID(), inputHash: 'b'.repeat(64),
        model: 'fixture-transcription', status: 'COMPLETED', createdAt: new Date('2081-01-01T00:00:00Z') } });
      const summary = await readAiUsageSummary(tx as never, usageRange('2081-01-01', '2081-01-02'), { capability: 'transcription' });
      expect(summary).toMatchObject({ providerRequests: 1, succeeded: 1, inputTokens: null, outputTokens: null, unmeteredRequests: 1 });
      await tx.aiProviderRequest.create({ data: { callerService: 'governance-integration-test', requestId: randomUUID(), inputHash: 'b'.repeat(64),
        capability: 'career-intelligence', purpose: 'career-intelligence', profileVersion: 'test', policyVersion: 'test',
        provider: 'deepseek', model: 'fixture-portable', status: 'FAILED', routingSnapshot: { operation: 'ROADMAP_GENERATION' },
        createdAt: new Date('2081-01-01T00:00:00Z'), deadlineAt: new Date('2081-01-02T00:00:00Z') } });
      const generated = await readAiUsageSummary(tx as never, usageRange('2081-01-01', '2081-01-02'), { capability: 'career-roadmap-generation' });
      expect(generated.providerRequests).toBe(1);
      expect(generated.groups[0]).toMatchObject({ capability: 'career-roadmap-generation' });
      throw rollback;
    }, { timeout: 20_000 })).rejects.toBe(rollback);
  });
});
