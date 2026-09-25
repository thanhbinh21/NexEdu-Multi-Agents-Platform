import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TechnologyRetentionService } from '../../src/technology/technology-retention.service.js';

describe('TechnologyRetentionService', () => {
  let service: TechnologyRetentionService;
  let prisma: any;
  const fixedNow = new Date('2026-09-24T12:00:00.000Z');

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = {
      technologyOpportunity: {
        count: vi.fn(),
        findMany: vi.fn(),
        deleteMany: vi.fn(),
      },
    };
    service = new TechnologyRetentionService(prisma);
  });

  it('reports counts without executing deletions when dryRun is true', async () => {
    prisma.technologyOpportunity.count
      .mockResolvedValueOnce(3) // rejected
      .mockResolvedValueOnce(1) // failure
      .mockResolvedValueOnce(5) // events
      .mockResolvedValueOnce(2); // stale repos

    const result = await service.cleanup({ dryRun: true, now: fixedNow });

    expect(result.dryRun).toBe(true);
    expect(result.deletedRejected).toBe(3);
    expect(result.deletedEvents).toBe(5);
    expect(result.deletedStaleRepos).toBe(2);
    expect(result.totalDeleted).toBe(11);
    expect(prisma.technologyOpportunity.deleteMany).not.toHaveBeenCalled();
  });

  it('deletes expired events and stale repos in bounded batches', async () => {
    // Return items to delete in first batch, empty in second batch
    prisma.technologyOpportunity.findMany
      .mockResolvedValueOnce([{ id: 'rejected-1' }])
      .mockResolvedValueOnce([]) // failures
      .mockResolvedValueOnce([{ id: 'old-event-1' }, { id: 'old-event-2' }])
      .mockResolvedValueOnce([{ id: 'stale-repo-1' }]);

    prisma.technologyOpportunity.deleteMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 2 })
      .mockResolvedValueOnce({ count: 1 });

    const result = await service.cleanup({ dryRun: false, now: fixedNow });

    expect(result.dryRun).toBe(false);
    expect(result.deletedRejected).toBe(1);
    expect(result.deletedEvents).toBe(2);
    expect(result.deletedStaleRepos).toBe(1);
    expect(result.totalDeleted).toBe(4);
    expect(prisma.technologyOpportunity.deleteMany).toHaveBeenCalledTimes(3);
  });

  it('runs idempotently when no records exceed retention', async () => {
    prisma.technologyOpportunity.findMany.mockResolvedValue([]);

    const result = await service.cleanup({ dryRun: false, now: fixedNow });

    expect(result.totalDeleted).toBe(0);
    expect(prisma.technologyOpportunity.deleteMany).not.toHaveBeenCalled();
  });
});
