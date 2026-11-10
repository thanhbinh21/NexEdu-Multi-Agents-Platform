import { describe, expect, it, vi } from 'vitest';
import { OperatorBudgetService, operatorUsageCost, type OperatorBudgetConfig } from '../../src/agent-owner/learning-operator/operator-budget.service.js';

describe('operator integer monetary accounting', () => {
  it('rounds each token price up in micro dollars without floating point', () => {
    expect(operatorUsageCost(1, 1, 1n, 1n)).toBe(2n);
    expect(operatorUsageCost(12000, 2000, 150000n, 600000n)).toBe(3000n);
  });
  it('rejects negative, fractional or unsafe token counts', () => {
    for (const tokens of [-1, 0.5, Number.MAX_SAFE_INTEGER + 1]) expect(() => operatorUsageCost(tokens, 0, 1n, 1n)).toThrow();
    expect(() => operatorUsageCost(0, 0, -1n, 1n)).toThrow();
    expect(operatorUsageCost(131072, 2000, 0n, 0n)).toBe(0n);
  });

  it('records a zero-cost Companion reservation only for an explicitly free-tier budget', async () => {
    const config: OperatorBudgetConfig = {
      enabled: true, freeTierOnly: true, profileVersion: 'free-companion-v1', pricingVersion: 'free-prices-v1',
      maxInputTokens: 12_000, maxOutputTokens: 3_000, inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n,
      maxTaskUsdMicros: 1n, maxActorDailyUsdMicros: 1n, maxGlobalDailyUsdMicros: 1n,
      maxBatchUsdMicros: 1n, reservationTtlMs: 30_000, maxCalls: 1,
    };
    const tx = {
      $executeRaw: vi.fn(),
      learningOperatorUsageAttempt: { findFirst: vi.fn().mockResolvedValue(null) },
      learningOperatorDailyUsage: {
        upsert: vi.fn().mockResolvedValue({ actualUsdMicros: 0n, reservedUsdMicros: 0n }),
        update: vi.fn().mockResolvedValue({}),
      },
    };
    const budget = new OperatorBudgetService({} as never, config);

    const journal = await budget.reserveCompanionAttempt(tx as never, 'fixture-owner', 'companion-v1');

    expect(journal).toMatchObject({ phase: 'DISPATCHING', reservedUsdMicros: '0', pricingVersion: 'free-prices-v1' });
    expect(tx.learningOperatorDailyUsage.upsert).toHaveBeenCalledTimes(2);
    expect(tx.learningOperatorDailyUsage.update).toHaveBeenCalledTimes(2);
    await expect(budget.reserveCompanionAttempt(tx as never, 'fixture-owner', 'companion-v1'))
      .resolves.toMatchObject({ reservedUsdMicros: '0' });

    await expect(new OperatorBudgetService({} as never, { ...config, freeTierOnly: false })
      .reserveCompanionAttempt(tx as never, 'fixture-owner', 'companion-v1')).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });
  });

  it('T01 regression: reserveAttempt rejects when an attempt is PENDING for the task', async () => {
    const config: OperatorBudgetConfig = {
      enabled: true, freeTierOnly: true, profileVersion: 'profile-v1', pricingVersion: 'pricing-v1',
      maxInputTokens: 12_000, maxOutputTokens: 3_000, inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n,
      maxTaskUsdMicros: 100_000n, maxActorDailyUsdMicros: 100_000n, maxGlobalDailyUsdMicros: 100_000n,
      maxBatchUsdMicros: 100_000n, reservationTtlMs: 30_000, maxCalls: 8,
    };
    const task = {
      id: 'task-1', ownerId: 'user-1', leaseToken: 1, workerSlot: 1, executionMode: 'OPERATOR',
      profileVersion: 'profile-v1', decisionCount: 1, actualUsdMicros: 0n, reservedUsdMicros: 0n,
      status: 'RUNNING', leaseUntil: new Date(Date.now() + 60_000), expiresAt: new Date(Date.now() + 60_000),
    };
    const tx = {
      $executeRaw: vi.fn(),
      $queryRaw: vi.fn().mockResolvedValue([]),
      learningOperatorTask: { findUnique: vi.fn().mockResolvedValue(task) },
      learningOperatorUsageAttempt: {
        findUnique: vi.fn().mockResolvedValue(null),
        findFirst: vi.fn().mockResolvedValue({ id: 'att-pending', status: 'PENDING' }),
      },
    };
    const prisma = { $transaction: vi.fn(async (fn: any) => fn(tx)) };
    const budget = new OperatorBudgetService(prisma as never, config);
    const lease = { taskId: 'task-1', ownerId: 'user-1', leaseToken: 1, workerSlot: 1, executionMode: 'OPERATOR' as const };
    const validUuid = 'b4b1a1a2-3333-4000-8000-000000000001';

    await expect(budget.reserveAttempt(lease, validUuid)).rejects.toMatchObject({
      code: 'BUSY',
      statusCode: 409,
    });
  });
});
