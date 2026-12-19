import { describe, expect, it, vi } from 'vitest';
import { countOutstandingBackgroundRoots, exceedsBackgroundCapacity } from '../../../src/learning-operator/jobs/background-capacity-admission.js';
import type { ResearchCapacityPolicyV1 } from '@lms/types';

const policy: ResearchCapacityPolicyV1 = {
  revision: 2,
  researchSlots: 20,
  interactiveReservedSlots: 2,
  maxOutstandingResearch: 100,
  maxOutstandingResearchPerActor: 8,
  researchExecutionsPerActor: 5,
  leaseMs: 30_000,
};

describe('background admission counts distinct roots', () => {
  it('adds active Unified Analyst roots to Research roots exactly once', async () => {
    const researchTask = { count: vi.fn().mockResolvedValueOnce(99).mockResolvedValueOnce(7) };
    const aiUnifiedRun = { count: vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(1) };

    await expect(countOutstandingBackgroundRoots({ researchTask, aiUnifiedRun } as never, 'actor-a'))
      .resolves.toEqual({ global: 100, actor: 8 });

    expect(aiUnifiedRun.count).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: expect.objectContaining({ status: 'RUNNING', children: { some: { kind: 'KNOWLEDGE_ANALYST' } } }),
    }));
    expect(aiUnifiedRun.count).toHaveBeenNthCalledWith(2, expect.objectContaining({
      where: expect.objectContaining({ ownerId: 'actor-a' }),
    }));
  });

  it('applies global and per-actor limits to the combined root count', () => {
    expect(exceedsBackgroundCapacity({ global: 99, actor: 7 }, policy)).toBe(false);
    expect(exceedsBackgroundCapacity({ global: 100, actor: 7 }, policy)).toBe(true);
    expect(exceedsBackgroundCapacity({ global: 99, actor: 8 }, policy)).toBe(true);
  });
});
