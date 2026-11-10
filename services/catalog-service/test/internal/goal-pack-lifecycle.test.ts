import { describe, expect, it, vi } from 'vitest';
import { InternalController } from '../../src/internal/internal.controller.js';

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = vi.fn((code: number) => { result.statusCode = code; return result; });
  result.json = vi.fn((body: unknown) => { result.body = body; return body; });
  return result;
}

function request() {
  return { headers: { 'x-trace-id': 'trace-pack-lifecycle' }, params: { id: 'pack-v1' } } as any;
}

describe('Goal pack lifecycle metadata', () => {
  it('preserves a recorded same-pack replacement even when that version is withdrawn', async () => {
    const version = {
      id: 'pack-v1', packId: 'pack-1', title: 'Web/API Foundation', version: 1, status: 'WITHDRAWN',
      withdrawalReason: 'Correction required', changeSummary: null, replacementVersionId: 'pack-v2', pack: { key: 'PUBLIC_WEB_API' },
    };
    const prisma = {
      goalLearningPackVersion: {
        findUnique: vi.fn().mockResolvedValue(version),
        findFirst: vi.fn().mockResolvedValue({ id: 'pack-v2', title: 'Web/API Foundation', version: 2, status: 'WITHDRAWN' }),
      },
    };
    const controller = new InternalController(prisma as never, undefined as never, undefined as never, undefined as never, undefined as never, undefined as never);
    const res = response();

    await controller.getGoalPackVersionLifecycle(request(), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toMatchObject({
      status: 'WITHDRAWN', contentAvailable: false, reason: 'Correction required',
      replacement: { id: 'pack-v2', version: 2, status: 'WITHDRAWN', contentAvailable: false },
    });
    expect(prisma.goalLearningPackVersion.findFirst).toHaveBeenCalledWith({
      where: { id: 'pack-v2', packId: 'pack-1' },
      select: { id: true, title: true, version: true, status: true },
    });
  });

  it('does not infer a replacement when none was explicitly recorded', async () => {
    const version = {
      id: 'pack-v1', packId: 'pack-1', title: 'Web/API Foundation', version: 1, status: 'WITHDRAWN',
      withdrawalReason: null, changeSummary: null, replacementVersionId: null, pack: { key: 'PUBLIC_WEB_API' },
    };
    const prisma = {
      goalLearningPackVersion: {
        findUnique: vi.fn().mockResolvedValue(version),
        findFirst: vi.fn().mockResolvedValue({ id: 'pack-v3', title: 'Web/API Foundation', version: 3, status: 'PUBLISHED' }),
      },
    };
    const controller = new InternalController(prisma as never, undefined as never, undefined as never, undefined as never, undefined as never, undefined as never);
    const res = response();

    await controller.getGoalPackVersionLifecycle(request(), res);

    expect(res.body.data.replacement).toBeNull();
    expect(prisma.goalLearningPackVersion.findFirst).not.toHaveBeenCalled();
  });

  it('does not silently substitute a latest version when a recorded replacement is unavailable', async () => {
    const prisma = {
      goalLearningPackVersion: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'pack-v1', packId: 'pack-1', title: 'Web/API Foundation', version: 1, status: 'WITHDRAWN',
          withdrawalReason: null, changeSummary: null, replacementVersionId: 'pack-v2', pack: { key: 'PUBLIC_WEB_API' },
        }),
        findFirst: vi.fn().mockResolvedValue(null),
      },
    };
    const controller = new InternalController(prisma as never, undefined as never, undefined as never, undefined as never, undefined as never, undefined as never);
    const res = response();

    await controller.getGoalPackVersionLifecycle(request(), res);

    expect(res.body.data.replacement).toBeNull();
    expect(prisma.goalLearningPackVersion.findFirst).toHaveBeenCalledOnce();
    expect(prisma.goalLearningPackVersion.findFirst).toHaveBeenCalledWith({
      where: { id: 'pack-v2', packId: 'pack-1' },
      select: { id: true, title: true, version: true, status: true },
    });
  });
});
