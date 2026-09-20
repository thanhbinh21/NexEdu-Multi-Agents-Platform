import { describe, expect, it, vi } from 'vitest';
import { GoalPackController } from '../../src/goal-pack/goal-pack.controller.js';

function response() {
  const result: any = { statusCode: 0, body: null };
  result.status = (code: number) => { result.statusCode = code; return result; };
  result.json = (body: unknown) => { result.body = body; return body; };
  return result;
}

function request(overrides: Record<string, unknown> = {}) {
  return {
    params: {},
    headers: { 'x-user-id': 'creator-a', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-draft' },
    query: {},
    method: 'POST',
    url: '/api/creator/goal-packs',
    ...overrides,
  } as any;
}

const emptyDraft = {
  key: 'FOUNDATION_PACK',
  title: 'Foundation pack',
  description: 'A draft pack',
  goalId: 'FOUNDATION',
  targetClaims: [],
  requirements: [],
  prerequisites: [],
  sourceReferences: [],
  units: [],
};

describe('Creator goal pack draft lifecycle', () => {
  it('is idempotent for repeated create requests and does not create a second version', async () => {
    const now = new Date('2026-09-20T10:00:00.000Z');
    const version = {
      id: 'version-1', packId: 'pack-1', version: 1, goalId: 'FOUNDATION', title: 'Foundation pack', description: 'A draft pack',
      status: 'DRAFT', ownerId: 'creator-a', publishedAt: null, updatedAt: now, _count: { units: 0 },
    };
    const pack = { id: 'pack-1', key: 'FOUNDATION_PACK', title: 'Foundation pack', description: 'A draft pack', ownerId: 'creator-a', versions: [] as any[] };
    const prisma: any = {
      goalLearningPack: {
        findUnique: vi.fn(async () => ({ ...pack, versions: pack.versions })),
        create: vi.fn(async () => pack),
        update: vi.fn(async () => pack),
      },
      goalLearningPackVersion: {
        create: vi.fn(async () => version),
      },
      $transaction: async (callback: (tx: any) => Promise<unknown>) => {
        const result = await callback(prisma);
        if (pack.versions.length === 0) pack.versions.push(version);
        return result;
      },
    };
    const controller = new GoalPackController(prisma);

    const first = response();
    await controller.createCreatorDraft(request({ body: emptyDraft }), first);
    const second = response();
    await controller.createCreatorDraft(request({ body: emptyDraft }), second);

    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(200);
    expect(second.body.data.id).toBe('version-1');
    expect(prisma.goalLearningPackVersion.create).toHaveBeenCalledTimes(1);
  });

  it('rejects a stale optimistic save with conflict and leaves units untouched', async () => {
    const updatedAt = new Date('2026-09-20T10:00:00.000Z');
    const prisma: any = {
      goalLearningPackVersion: {
        findUnique: vi.fn(async () => ({ id: 'version-1', packId: 'pack-1', version: 1, status: 'DRAFT', ownerId: 'creator-a', updatedAt, pack: { id: 'pack-1', key: 'FOUNDATION_PACK', ownerId: 'creator-a' } })),
        updateMany: vi.fn(async () => ({ count: 0 })),
      },
      $transaction: async (callback: (tx: any) => Promise<unknown>) => callback(prisma),
    };
    const controller = new GoalPackController(prisma);
    const res = response();

    await controller.updateCreatorDraft(request({
      method: 'PUT',
      url: '/api/creator/goal-pack-versions/version-1',
      params: { versionId: 'version-1' },
      body: { ...emptyDraft, expectedUpdatedAt: updatedAt.toISOString() },
    }), res);

    expect(res.statusCode).toBe(409);
    expect(res.body.message).toContain('tab khác');
  });

  it('blocks cross-owner reads and edits of a draft', async () => {
    const version = { id: 'version-1', packId: 'pack-1', version: 1, goalId: 'FOUNDATION', title: 'Foundation pack', description: null, status: 'DRAFT', ownerId: 'creator-a', publishedAt: null, updatedAt: new Date(), pack: { key: 'FOUNDATION_PACK', ownerId: 'creator-a' }, units: [] };
    const prisma: any = {
      goalLearningPackVersion: { findUnique: vi.fn(async () => version) },
    };
    const controller = new GoalPackController(prisma);
    const res = response();

    await controller.getCreatorDraft(request({ params: { versionId: 'version-1' }, headers: { 'x-user-id': 'creator-b', 'x-user-role': 'CREATOR', 'x-trace-id': 'trace-owner' } }), res);

    expect(res.statusCode).toBe(403);
    expect(res.body.message).toContain('pack của mình');
  });

  it('keeps a published version immutable', async () => {
    const prisma: any = {
      goalLearningPackVersion: {
        findUnique: vi.fn(async () => ({ id: 'version-1', packId: 'pack-1', version: 1, status: 'PUBLISHED', ownerId: 'creator-a', updatedAt: new Date(), pack: { id: 'pack-1', key: 'FOUNDATION_PACK', ownerId: 'creator-a' } })),
      },
      $transaction: async (callback: (tx: any) => Promise<unknown>) => callback(prisma),
    };
    const controller = new GoalPackController(prisma);
    const res = response();

    await controller.updateCreatorDraft(request({ method: 'PUT', params: { versionId: 'version-1' }, body: { ...emptyDraft, expectedUpdatedAt: new Date().toISOString() } }), res);

    expect(res.statusCode).toBe(409);
    expect(res.body.message).toContain('immutable');
  });
});
