import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TechnologyRetentionService } from '../../src/modules/technology/technology-retention.service.js';

describe('TechnologyRetentionService', () => {
  let service: TechnologyRetentionService;
  let prisma: any;
  const fixedNow = new Date('2026-10-07T12:00:00.000Z');

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = {
      technologyOpportunity: {
        count: vi.fn(),
        findMany: vi.fn(),
        updateMany: vi.fn(),
        deleteMany: vi.fn(),
      },
    };
    service = new TechnologyRetentionService(prisma);
  });

  it('counts eligible event and stale repository tombstones without mutating rows', async () => {
    prisma.technologyOpportunity.count
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(2);

    const result = await service.cleanup({ dryRun: true, now: fixedNow });

    expect(result).toMatchObject({
      dryRun: true,
      applied: false,
      wouldArchiveEvents: 3,
      wouldArchiveStaleRepos: 2,
      archivedEvents: 0,
      archivedStaleRepos: 0,
      totalWouldArchive: 5,
    });
    expect(prisma.technologyOpportunity.updateMany).not.toHaveBeenCalled();
    expect(prisma.technologyOpportunity.deleteMany).not.toHaveBeenCalled();
  });

  it('keeps cleanup non-mutating until the explicit retention gate is enabled', async () => {
    const previous = process.env.TECH_RADAR_RETENTION_MUTATION_ENABLED;
    delete process.env.TECH_RADAR_RETENTION_MUTATION_ENABLED;
    try {
      prisma.technologyOpportunity.count.mockResolvedValue(0);
      const result = await service.cleanup({ dryRun: false, now: fixedNow });
      expect(result).toMatchObject({ applied: false, dryRun: true, reason: 'RETENTION_GATE_DISABLED' });
      expect(prisma.technologyOpportunity.updateMany).not.toHaveBeenCalled();
    } finally {
      if (previous === undefined) delete process.env.TECH_RADAR_RETENTION_MUTATION_ENABLED;
      else process.env.TECH_RADAR_RETENTION_MUTATION_ENABLED = previous;
    }
  });

  it('drains an active scheduled cleanup before module destruction', async () => {
    let finishCleanup!: () => void;
    const cleanup = vi.spyOn(service, 'cleanup').mockReturnValue(new Promise((resolve) => {
      finishCleanup = () => resolve({
        wouldArchiveEvents: 0,
        wouldArchiveStaleRepos: 0,
        archivedEvents: 0,
        archivedStaleRepos: 0,
        totalWouldArchive: 0,
        totalArchived: 0,
        dryRun: true,
        applied: false,
      });
    }));
    const scheduled = service.scheduledCleanup();
    let destroyed = false;
    const destroy = service.onModuleDestroy().then(() => { destroyed = true; });

    await Promise.resolve();
    expect(cleanup).toHaveBeenCalledOnce();
    expect(destroyed).toBe(false);

    finishCleanup();
    await Promise.all([scheduled, destroy]);
    await service.scheduledCleanup();

    expect(destroyed).toBe(true);
    expect(cleanup).toHaveBeenCalledOnce();
  });

  it('logs stable diagnostics when scheduled cleanup fails', async () => {
    const warn = vi.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);
    vi.spyOn(service, 'cleanup').mockRejectedValue(new Error('raw database details'));

    try {
      await service.scheduledCleanup();

      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({ errorCode: 'TECHNOLOGY_RETENTION_FAILED', traceId: expect.any(String) }),
        'Scheduled technology retention assessment failed',
      );
      expect(JSON.stringify(warn.mock.calls)).not.toContain('raw database details');
    } finally {
      warn.mockRestore();
    }
  });

  it('archives bounded batches as reference-preserving tombstones when the gate is enabled', async () => {
    const previous = process.env.TECH_RADAR_RETENTION_MUTATION_ENABLED;
    process.env.TECH_RADAR_RETENTION_MUTATION_ENABLED = 'true';
    try {
      prisma.technologyOpportunity.findMany
        .mockResolvedValueOnce([{ id: 'old-event-1' }, { id: 'old-event-2' }])
        .mockResolvedValueOnce([]);
      prisma.technologyOpportunity.updateMany.mockResolvedValue({ count: 2 });

      const result = await service.cleanup({ dryRun: false, now: fixedNow });

      expect(result).toMatchObject({ applied: true, dryRun: false, archivedEvents: 2, totalArchived: 2 });
      expect(prisma.technologyOpportunity.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({
          id: { in: ['old-event-1', 'old-event-2'] },
          ownerId: null,
          isHidden: false,
          goalKeys: { equals: [] },
          conceptKeys: { equals: [] },
          learningUnitIds: { equals: [] },
          moderationActions: { none: {} },
        }),
        data: expect.objectContaining({ status: 'ARCHIVED', isHidden: true }),
      }));
      const mutation = prisma.technologyOpportunity.updateMany.mock.calls[0][0];
      expect(mutation.data).not.toHaveProperty('id');
      expect(mutation.data).not.toHaveProperty('slug');
      expect(mutation.data).not.toHaveProperty('externalKey');
      expect(mutation.data).not.toHaveProperty('sourceKind');
      expect(mutation.data).not.toHaveProperty('provenance');
      expect(mutation.data).not.toHaveProperty('publishedAt');
      expect(prisma.technologyOpportunity.deleteMany).not.toHaveBeenCalled();
    } finally {
      if (previous === undefined) delete process.env.TECH_RADAR_RETENTION_MUTATION_ENABLED;
      else process.env.TECH_RADAR_RETENTION_MUTATION_ENABLED = previous;
    }
  });
});
