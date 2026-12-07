import { describe, expect, it, vi } from 'vitest';
import {
  activateAiBackgroundTransport,
  bootstrapLocalAiBackgroundTransport,
  pauseAiBackgroundTransport,
  restoreAiBackgroundTransport,
} from '../../../src/learning-operator/jobs/background-transport-activation.js';

function fixture(options: { blocked?: boolean; unresolvedOperation?: boolean; legacyAttempt?: boolean; legacyCheckpoint?: boolean; staleGeneration?: boolean } = {}) {
  const updateMany = vi.fn(async () => ({ count: 1 }));
  const executeRaw = vi.fn(async () => undefined);
  const queryRaw = vi.fn(async () => [{ state: 'ACTIVE', generation: 3, lane: 'DATABASE' }]);
  const tx = {
    $executeRaw: executeRaw,
    $queryRaw: queryRaw,
    learningOperatorTask: {
      findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) =>
        where.backgroundRevision === 0 ? options.legacyAttempt || options.legacyCheckpoint ? { id: 'fixture' } : null
          : where.backgroundRevision ? options.staleGeneration ? { id: 'fixture' } : null
            : options.blocked ? { id: 'fixture' } : null),
      findMany: vi.fn(async () => []),
    },
    learningCompanionTurn: {
      findFirst: vi.fn(async () => null),
      findMany: vi.fn(async () => []),
    },
    learningOperatorUsageAttempt: { findFirst: vi.fn(async () => null) },
    learningOperatorOperation: { findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) =>
      options.unresolvedOperation && where.status === 'COMMITTED' ? { id: 'fixture' } : null) },
    aiRuntimeAuthority: { updateMany },
  };
  const prisma = { $transaction: vi.fn(async (work: (client: typeof tx) => Promise<unknown>) => work(tx)) };
  return { prisma, tx };
}

describe('AI background transport activation', () => {
  it('does not switch the lane while a legacy worker slot remains occupied', async () => {
    const f = fixture({ blocked: true });
    await expect(activateAiBackgroundTransport(f.prisma as never, { expectedGeneration: 3, apply: true }))
      .resolves.toMatchObject({ ready: false });
    expect(f.tx.aiRuntimeAuthority.updateMany).not.toHaveBeenCalled();
  });

  it('switches only the expected active database generation with a compare-and-set', async () => {
    const f = fixture();
    await expect(activateAiBackgroundTransport(f.prisma as never, { expectedGeneration: 3, apply: true }))
      .resolves.toMatchObject({ ready: true, activated: true });
    expect(f.tx.aiRuntimeAuthority.updateMany).toHaveBeenCalledWith({ where: {
      id: 'ai', state: 'ACTIVE', generation: 3, backgroundTransportLane: 'DATABASE',
    }, data: { backgroundTransportLane: 'KAFKA' } });
  });

  it('does not take the admission lock for a read-only dry-run', async () => {
    const f = fixture();
    await activateAiBackgroundTransport(f.prisma as never, { expectedGeneration: 3, apply: false });
    expect(f.tx.$executeRaw).not.toHaveBeenCalled();
  });

  it('blocks unresolved committed operations but permits completed readbacks', async () => {
    const f = fixture({ unresolvedOperation: true });
    await expect(activateAiBackgroundTransport(f.prisma as never, { expectedGeneration: 3, apply: true }))
      .resolves.toMatchObject({ ready: false, reason: 'DRAIN_REQUIRED' });
    expect(f.tx.learningOperatorOperation.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
      status: 'COMMITTED', OR: expect.arrayContaining([{ readback: { path: ['kind'], equals: 'UNKNOWN' } }]),
    }) }));
    expect(f.tx.aiRuntimeAuthority.updateMany).not.toHaveBeenCalled();
  });

  it('blocks active v2 targets from another generation before cutover', async () => {
    const f = fixture({ staleGeneration: true });
    await expect(activateAiBackgroundTransport(f.prisma as never, { expectedGeneration: 3, apply: true }))
      .resolves.toMatchObject({ ready: false, reason: 'DRAIN_REQUIRED' });
    expect(f.tx.learningOperatorTask.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
      backgroundRevision: { gt: 0 }, status: { in: ['QUEUED', 'RUNNING', 'APPLY_QUEUED', 'VERIFYING'] },
    }) }));
    expect(f.tx.aiRuntimeAuthority.updateMany).not.toHaveBeenCalled();
  });

  it('blocks legacy queued tasks with prior attempts that exact-id backfill cannot migrate', async () => {
    const f = fixture({ legacyAttempt: true });
    await expect(activateAiBackgroundTransport(f.prisma as never, { expectedGeneration: 3, apply: true }))
      .resolves.toMatchObject({ ready: false, reason: 'DRAIN_REQUIRED' });
    expect(f.tx.aiRuntimeAuthority.updateMany).not.toHaveBeenCalled();
  });

  it('blocks legacy checkpoints carrying unresolved provider or owner work', async () => {
    const f = fixture({ legacyCheckpoint: true });
    await expect(activateAiBackgroundTransport(f.prisma as never, { expectedGeneration: 3, apply: true }))
      .resolves.toMatchObject({ ready: false, reason: 'DRAIN_REQUIRED' });
    expect(f.tx.learningOperatorTask.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
      backgroundRevision: 0, OR: expect.arrayContaining([{ checkpoint: { path: ['pendingAiRequestId'], not: expect.anything() } }]),
    }) }));
    expect(f.tx.aiRuntimeAuthority.updateMany).not.toHaveBeenCalled();
  });
});

describe('AI background transport safe pause', () => {
  function activeKafkaFixture(generation = 4) {
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const executeRaw = vi.fn(async () => undefined);
    const queryRaw = vi.fn(async () => [{ state: 'ACTIVE', generation, lane: 'KAFKA' }]);
    const tx = { $executeRaw: executeRaw, $queryRaw: queryRaw, aiRuntimeAuthority: { updateMany } };
    const prisma = { $transaction: vi.fn(async (work: (client: typeof tx) => Promise<unknown>) => work(tx)) };
    return { prisma, tx };
  }

  it('fences the expected active Kafka generation under the admission lock', async () => {
    const f = activeKafkaFixture();
    await expect(pauseAiBackgroundTransport(f.prisma as never, { expectedGeneration: 4, apply: true }))
      .resolves.toMatchObject({ ready: true, paused: true, generation: 4 });
    expect(f.tx.$executeRaw).toHaveBeenCalledOnce();
    expect(f.tx.$queryRaw).toHaveBeenCalledOnce();
    expect(f.tx.aiRuntimeAuthority.updateMany).toHaveBeenCalledWith({ where: {
      id: 'ai', state: 'ACTIVE', generation: 4, backgroundTransportLane: 'KAFKA',
    }, data: { state: 'FROZEN' } });
  });

  it('does not mutate when the active generation differs', async () => {
    const f = activeKafkaFixture(5);
    await expect(pauseAiBackgroundTransport(f.prisma as never, { expectedGeneration: 4, apply: true }))
      .resolves.toMatchObject({ ready: false, paused: false });
    expect(f.tx.aiRuntimeAuthority.updateMany).not.toHaveBeenCalled();
  });

  it('keeps dry-run read-only', async () => {
    const f = activeKafkaFixture();
    await expect(pauseAiBackgroundTransport(f.prisma as never, { expectedGeneration: 4, apply: false }))
      .resolves.toMatchObject({ ready: true, paused: false });
    expect(f.tx.$executeRaw).not.toHaveBeenCalled();
    expect(f.tx.aiRuntimeAuthority.updateMany).not.toHaveBeenCalled();
  });
});

describe('AI background transport J9 fenced restore (KAFKA -> DATABASE)', () => {
  function frozenKafkaFixture(options: {
    state?: string;
    generation?: number;
    lane?: string;
    activeTask?: boolean;
    activeTurn?: boolean;
    activeOutbox?: boolean;
    activeRequest?: boolean;
    activeAttempt?: boolean;
    unresolvedOperation?: boolean;
    casCount?: number;
  } = {}) {
    const updateMany = vi.fn(async () => ({ count: options.casCount ?? 1 }));
    const executeRaw = vi.fn(async () => undefined);
    const queryRaw = vi.fn(async () => [{
      state: options.state ?? 'FROZEN',
      generation: options.generation ?? 5,
      lane: options.lane ?? 'KAFKA',
    }]);
    const tx = {
      $executeRaw: executeRaw,
      $queryRaw: queryRaw,
      learningOperatorTask: {
        findFirst: vi.fn(async () => options.activeTask ? { id: 'task-1' } : null),
      },
      learningCompanionTurn: {
        findFirst: vi.fn(async () => options.activeTurn ? { id: 'turn-1' } : null),
      },
      aiAgentJobOutbox: {
        findFirst: vi.fn(async () => options.activeOutbox ? { id: 'job-1' } : null),
      },
      aiProviderRequest: {
        findFirst: vi.fn(async () => options.activeRequest ? { id: 'req-1' } : null),
      },
      aiProviderAttempt: {
        findFirst: vi.fn(async () => options.activeAttempt ? { id: 'attempt-1' } : null),
      },
      learningOperatorOperation: {
        findFirst: vi.fn(async () => options.unresolvedOperation ? { id: 'op-1' } : null),
      },
      aiRuntimeAuthority: { updateMany },
    };
    const prisma = { $transaction: vi.fn(async (work: (client: typeof tx) => Promise<unknown>) => work(tx)) };
    return { prisma, tx };
  }

  it('rejects invalid generation and refuses restore unless authority is FROZEN on KAFKA at expectedGeneration', async () => {
    const f0 = frozenKafkaFixture();
    await expect(restoreAiBackgroundTransport(f0.prisma as never, { expectedGeneration: 0, apply: true }))
      .rejects.toThrow('INVALID_ACTIVATION_GENERATION');
    const fMax = frozenKafkaFixture({ generation: Number.MAX_SAFE_INTEGER });
    await expect(restoreAiBackgroundTransport(fMax.prisma as never, { expectedGeneration: Number.MAX_SAFE_INTEGER, apply: true }))
      .resolves.toMatchObject({ ready: false, restored: false, reason: 'AUTHORITY_NOT_READY' });
    for (const bad of [{ state: 'ACTIVE' }, { lane: 'DATABASE' }, { generation: 6 }]) {
      const f = frozenKafkaFixture(bad);
      await expect(restoreAiBackgroundTransport(f.prisma as never, { expectedGeneration: 5, apply: true }))
        .resolves.toMatchObject({ ready: false, restored: false, reason: 'AUTHORITY_NOT_READY' });
      expect(f.tx.aiRuntimeAuthority.updateMany).not.toHaveBeenCalled();
    }
  });

  it('blocks restore with DRAIN_REQUIRED when active tasks/turns, non-terminal outbox, in-flight provider requests/attempts or unresolved operations remain', async () => {
    for (const blocker of [
      { activeTask: true },
      { activeTurn: true },
      { activeOutbox: true },
      { activeRequest: true },
      { activeAttempt: true },
      { unresolvedOperation: true },
    ]) {
      const f = frozenKafkaFixture(blocker);
      await expect(restoreAiBackgroundTransport(f.prisma as never, { expectedGeneration: 5, apply: true }))
        .resolves.toMatchObject({ ready: false, restored: false, reason: 'DRAIN_REQUIRED' });
      expect(f.tx.aiRuntimeAuthority.updateMany).not.toHaveBeenCalled();
    }
  });

  it('keeps dry-run read-only without taking the admission lock', async () => {
    const f = frozenKafkaFixture();
    await expect(restoreAiBackgroundTransport(f.prisma as never, { expectedGeneration: 5, apply: false }))
      .resolves.toMatchObject({ ready: true, restored: false, previousGeneration: 5, generation: 6 });
    expect(f.tx.$executeRaw).not.toHaveBeenCalled();
    expect(f.tx.aiRuntimeAuthority.updateMany).not.toHaveBeenCalled();
  });

  it.each(['WAITING_INPUT', 'WAITING_CONFIRMATION'])('will not strand %s work across the generation change', async status => {
    const f = frozenKafkaFixture();
    f.tx.learningOperatorTask.findFirst.mockImplementation(async (query?: { where: { OR: Array<{ status?: { in: string[] } }> } }) =>
      query?.where.OR.some(condition => condition.status?.in.includes(status)) ? { id: 'waiting-task' } : null);
    await expect(restoreAiBackgroundTransport(f.prisma as never, { expectedGeneration: 5, apply: true }))
      .resolves.toMatchObject({ ready: false, reason: 'DRAIN_REQUIRED', blockers: ['OPERATOR_WORK_ACTIVE'] });
    expect(f.tx.aiRuntimeAuthority.updateMany).not.toHaveBeenCalled();
  });

  it('bumps generation monotonically and restores DATABASE lane atomically under lock, failing on CAS conflict', async () => {
    const f = frozenKafkaFixture();
    await expect(restoreAiBackgroundTransport(f.prisma as never, { expectedGeneration: 5, apply: true }))
      .resolves.toMatchObject({ ready: true, restored: true, previousGeneration: 5, generation: 6 });
    expect(f.tx.$executeRaw).toHaveBeenCalledOnce();
    expect(f.tx.$queryRaw).toHaveBeenCalledOnce();
    expect(f.tx.aiRuntimeAuthority.updateMany).toHaveBeenCalledWith({
      where: { id: 'ai', state: 'FROZEN', generation: 5, backgroundTransportLane: 'KAFKA' },
      data: { state: 'ACTIVE', generation: 6, backgroundTransportLane: 'DATABASE' },
    });

    const conflict = frozenKafkaFixture({ casCount: 0 });
    await expect(restoreAiBackgroundTransport(conflict.prisma as never, { expectedGeneration: 5, apply: true }))
      .rejects.toThrow('BACKGROUND_RESTORE_CAS_CONFLICT');
  });
});

describe('AI background transport guarded clean-local bootstrap', () => {
  function cleanLocalFixture(options: {
    state?: string;
    generation?: number;
    lane?: string;
    nonEmptyModel?: string;
    casCount?: number;
  } = {}) {
    const updateMany = vi.fn(async () => ({ count: options.casCount ?? 1 }));
    const executeRaw = vi.fn(async () => undefined);
    const queryRaw = vi.fn(async () => [{
      state: options.state ?? 'FROZEN',
      generation: options.generation ?? 1,
      lane: options.lane ?? 'DATABASE',
    }]);
    const check = (name: string) => ({
      findFirst: vi.fn(async () => options.nonEmptyModel === name ? { id: 'existing-row' } : null),
    });
    const tx = {
      $executeRaw: executeRaw,
      $queryRaw: queryRaw,
      aiProviderRequest: check('aiProviderRequest'),
      aiProviderAttempt: check('aiProviderAttempt'),
      aiProviderDailyUsage: check('aiProviderDailyUsage'),
      aiTranscriptionRequest: check('aiTranscriptionRequest'),
      aiAgentJobOutbox: check('aiAgentJobOutbox'),
      learningOperatorTask: check('learningOperatorTask'),
      learningOperatorUsageAttempt: check('learningOperatorUsageAttempt'),
      learningCompanionConversation: check('learningCompanionConversation'),
      learningCompanionTurn: check('learningCompanionTurn'),
      learningOperatorOperation: check('learningOperatorOperation'),
      aiStudySession: check('aiStudySession'),
      aiUnifiedRun: check('aiUnifiedRun'),
      aiChildTask: check('aiChildTask'),
      researchTask: check('researchTask'),
      aiRuntimeAuthority: { updateMany },
    };
    const prisma = { $transaction: vi.fn(async (work: (client: typeof tx) => Promise<unknown>) => work(tx)) };
    return { prisma, tx };
  }

  it('refuses remote non-local database URLs before inspecting authority', async () => {
    const f = cleanLocalFixture();
    await expect(bootstrapLocalAiBackgroundTransport(f.prisma as never, {
      expectedGeneration: 1, apply: true, databaseUrl: 'postgresql://user:pass@ep-cool-pooler.us-east-2.aws.neon.tech/nexedu_ai',
    })).rejects.toThrow('LOCAL_TARGET_REQUIRED');
    expect(f.prisma.$transaction).not.toHaveBeenCalled();
  });

  it('refuses unless authority is FROZEN on DATABASE at expectedGeneration', async () => {
    for (const bad of [{ state: 'ACTIVE' }, { lane: 'KAFKA' }, { generation: 2 }]) {
      const f = cleanLocalFixture(bad);
      await expect(bootstrapLocalAiBackgroundTransport(f.prisma as never, {
        expectedGeneration: 1, apply: true, databaseUrl: 'postgresql://user:pass@127.0.0.1:5433/nexedu_ai',
      })).resolves.toMatchObject({ ready: false, initialized: false, reason: 'AUTHORITY_NOT_READY' });
      expect(f.tx.aiRuntimeAuthority.updateMany).not.toHaveBeenCalled();
    }
  });

  it.each([
    'aiProviderRequest', 'aiProviderAttempt', 'aiProviderDailyUsage', 'aiAgentJobOutbox',
    'learningOperatorTask', 'learningCompanionConversation', 'aiStudySession', 'aiUnifiedRun', 'researchTask',
  ])('blocks bootstrap with LOCAL_STATE_NOT_EMPTY when %s has existing rows', async (nonEmptyModel) => {
    const f = cleanLocalFixture({ nonEmptyModel });
    await expect(bootstrapLocalAiBackgroundTransport(f.prisma as never, {
      expectedGeneration: 1, apply: true, databaseUrl: 'postgresql://user:pass@127.0.0.1:5433/nexedu_ai',
    })).resolves.toMatchObject({ ready: false, initialized: false, reason: 'LOCAL_STATE_NOT_EMPTY' });
    expect(f.tx.aiRuntimeAuthority.updateMany).not.toHaveBeenCalled();
  });

  it('keeps dry-run read-only without taking admission lock', async () => {
    const f = cleanLocalFixture();
    await expect(bootstrapLocalAiBackgroundTransport(f.prisma as never, {
      expectedGeneration: 1, apply: false, databaseUrl: 'postgresql://user:pass@127.0.0.1:5433/nexedu_ai',
    })).resolves.toMatchObject({ ready: true, initialized: false, generation: 1, lane: 'KAFKA' });
    expect(f.tx.$executeRaw).not.toHaveBeenCalled();
    expect(f.tx.aiRuntimeAuthority.updateMany).not.toHaveBeenCalled();
  });

  it('transitions clean local FROZEN/DATABASE generation to ACTIVE/KAFKA with CAS', async () => {
    const f = cleanLocalFixture();
    await expect(bootstrapLocalAiBackgroundTransport(f.prisma as never, {
      expectedGeneration: 1, apply: true, databaseUrl: 'postgresql://user:pass@127.0.0.1:5433/nexedu_ai',
    })).resolves.toMatchObject({ ready: true, initialized: true, generation: 1, lane: 'KAFKA' });
    expect(f.tx.$executeRaw).toHaveBeenCalledOnce();
    expect(f.tx.aiRuntimeAuthority.updateMany).toHaveBeenCalledWith({
      where: { id: 'ai', state: 'FROZEN', generation: 1, backgroundTransportLane: 'DATABASE' },
      data: { state: 'ACTIVE', backgroundTransportLane: 'KAFKA' },
    });

    const conflict = cleanLocalFixture({ casCount: 0 });
    await expect(bootstrapLocalAiBackgroundTransport(conflict.prisma as never, {
      expectedGeneration: 1, apply: true, databaseUrl: 'postgresql://user:pass@127.0.0.1:5433/nexedu_ai',
    })).rejects.toThrow('BACKGROUND_BOOTSTRAP_CAS_CONFLICT');
  });

  it('rejects non-postgres protocols, non-public schemas, and NODE_ENV=production', async () => {
    const f = cleanLocalFixture();
    await expect(bootstrapLocalAiBackgroundTransport(f.prisma as never, {
      expectedGeneration: 1, apply: false, databaseUrl: 'http://localhost:5433/nexedu_ai',
    })).rejects.toThrow('LOCAL_TARGET_REQUIRED');
    await expect(bootstrapLocalAiBackgroundTransport(f.prisma as never, {
      expectedGeneration: 1, apply: false, databaseUrl: 'postgresql://user:pass@127.0.0.1:5433/nexedu_ai?schema=shadow',
    })).rejects.toThrow('LOCAL_TARGET_REQUIRED');

    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await expect(bootstrapLocalAiBackgroundTransport(f.prisma as never, {
        expectedGeneration: 1, apply: false, databaseUrl: 'postgresql://user:pass@127.0.0.1:5433/nexedu_ai',
      })).rejects.toThrow('LOCAL_TARGET_REQUIRED');
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });
});
