import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TechnologyInternalController } from '../../src/modules/technology/technology-internal.controller.js';

function mockResponse() {
  const res: any = { statusCode: 0, body: null };
  res.status = vi.fn((code: number) => {
    res.statusCode = code;
    return res;
  });
  res.json = vi.fn((data: unknown) => {
    res.body = data;
    return data;
  });
  return res;
}

describe('TechnologyInternalController', () => {
  let controller: TechnologyInternalController;
  let ingestion: any;
  let retention: any;

  beforeEach(() => {
    vi.clearAllMocks();
    ingestion = {
      refresh: vi.fn().mockResolvedValue({ sources: 3, items: 10, failedSources: [], skipped: false }),
    };
    retention = {
      cleanup: vi.fn().mockResolvedValue({ totalDeleted: 5, dryRun: false }),
    };
    controller = new TechnologyInternalController(ingestion, retention);
  });

  it('triggers ingestion refresh and returns ApiResponse', async () => {
    const res = mockResponse();
    await controller.refresh({ sourceKey: 'github-nextjs' }, { headers: {} } as any, res);

    expect(res.statusCode).toBe(200);
    expect(ingestion.refresh).toHaveBeenCalledWith('github-nextjs');
    expect(res.body).toMatchObject({
      success: true,
      code: 200,
      data: { sources: 3, items: 10 },
    });
  });

  it('triggers retention cleanup with dryRun support and returns ApiResponse', async () => {
    const res = mockResponse();
    await controller.cleanup({ dryRun: true }, { headers: {} } as any, res);

    expect(res.statusCode).toBe(200);
    expect(retention.cleanup).toHaveBeenCalledWith({ dryRun: true });
    expect(res.body).toMatchObject({
      success: true,
      code: 200,
      data: { totalDeleted: 5, dryRun: false },
    });
  });
});
