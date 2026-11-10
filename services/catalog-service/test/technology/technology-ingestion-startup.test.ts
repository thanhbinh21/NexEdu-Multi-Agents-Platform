import { afterEach, describe, expect, it, vi } from 'vitest';
import { TechnologyIngestionService } from '../../src/modules/technology/technology-ingestion.service.js';

describe('TechnologyIngestionService startup', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('does not create default Technology sources unless bootstrap is explicitly enabled', async () => {
    const prisma = { technologySource: { upsert: vi.fn() } };
    const service = new TechnologyIngestionService(prisma as never);

    await service.onModuleInit();

    expect(prisma.technologySource.upsert).not.toHaveBeenCalled();
  });

  it('does not fetch feeds when scheduled refresh is disabled', async () => {
    vi.stubEnv('TECH_RADAR_ENABLED', 'false');
    const prisma = { technologySource: { upsert: vi.fn() } };
    const service = new TechnologyIngestionService(prisma as never);
    const refresh = vi.spyOn(service, 'refresh');

    await service.scheduledRefresh();

    expect(refresh).not.toHaveBeenCalled();
  });

  it('drains an active scheduled refresh before module destruction', async () => {
    vi.stubEnv('TECH_RADAR_ENABLED', 'true');
    let finishRefresh!: () => void;
    const service = new TechnologyIngestionService({ technologySource: { upsert: vi.fn() } } as never);
    const refresh = vi.spyOn(service, 'refresh').mockReturnValue(new Promise((resolve) => {
      finishRefresh = () => resolve({ sources: 1, items: 0, failedSources: [], skipped: false });
    }));
    const scheduled = service.scheduledRefresh();
    let destroyed = false;
    const destroy = service.onModuleDestroy().then(() => { destroyed = true; });

    await Promise.resolve();
    expect(refresh).toHaveBeenCalledOnce();
    expect(destroyed).toBe(false);

    finishRefresh();
    await Promise.all([scheduled, destroy]);
    await service.scheduledRefresh();

    expect(destroyed).toBe(true);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('preserves operator-owned source settings while creating missing defaults', async () => {
    vi.stubEnv('TECH_RADAR_BOOTSTRAP_DEFAULTS', 'true');
    const operatorSource = {
      id: 'source-nodejs',
      key: 'github-nodejs',
      name: 'Operator Node feed',
      kind: 'RSS',
      endpoint: 'https://github.com/operator/nodejs/releases.atom',
      trustLevel: 'SECONDARY',
      config: { operatorTag: 'kept' },
      refreshIntervalMinutes: 17,
      enabled: false,
    };
    const sources = new Map([[operatorSource.key, operatorSource]]);
    const prisma = {
      technologySource: {
        upsert: vi.fn(async ({ where, create, update }: any) => {
          const existing = sources.get(where.key);
          const next = existing ? { ...existing, ...update } : create;
          sources.set(where.key, next);
          return next;
        }),
      },
    };
    const service = new TechnologyIngestionService(prisma as never);

    await service.onModuleInit();

    expect(sources.get(operatorSource.key)).toEqual(operatorSource);
    expect(prisma.technologySource.upsert).toHaveBeenCalledTimes(8);
    for (const call of prisma.technologySource.upsert.mock.calls) {
      expect(call[0].update).toEqual({});
    }
  });
});
