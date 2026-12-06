import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getPublicRoadmapCatalog, readRuntimeSystemConfig, getUsersBatch, getUserDisplayName } = vi.hoisted(() => ({
  getPublicRoadmapCatalog: vi.fn(),
  readRuntimeSystemConfig: vi.fn(),
  getUsersBatch: vi.fn(),
  getUserDisplayName: vi.fn(),
}));

vi.mock('../clients/course-roadmap-client.js', () => ({
  getPublicRoadmapCatalog,
  getPublicRoadmapItem: vi.fn(),
}));

vi.mock('@lms/nestjs-common', async () => {
  const actual = await vi.importActual<typeof import('@lms/nestjs-common')>('@lms/nestjs-common');
  return {
    ...actual,
    readRuntimeSystemConfig,
  };
});

vi.mock('../../../infrastructure/clients/auth-client.js', () => ({
  getUsersBatch,
  getUserDisplayName,
}));

import { PersonalRoadmapService } from './personal-roadmap.service.js';

describe('WP04 SkillSupportRequest service contract', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    readRuntimeSystemConfig.mockResolvedValue({ value: true });
    getUsersBatch.mockResolvedValue({});
    getUserDisplayName.mockResolvedValue(null);
    getPublicRoadmapCatalog.mockResolvedValue({
      dataset: {
        id: 'ds-1',
        roadmaps: [
          {
            id: 'backend',
            status: 'SUPPORTED',
            placements: [{ id: 'p-1', itemId: 'item.docker' }],
          },
        ],
        items: [
          { id: 'item.docker', title: 'Docker' },
          { id: 'item.unplaced-retired', title: 'Retired Unplaced' },
        ],
      },
    });
  });

  it('persists optional source and context while keeping { commandId, skillLabel } backward compatible', async () => {
    const commandId = randomUUID();
    const createdRow = {
      id: randomUUID(),
      ownerId: 'learner-uuid-1234',
      commandId,
      payloadHash: 'hash',
      normalizedLabel: 'rust',
      label: 'Rust',
      status: 'OPEN',
      source: 'MY_ROADMAP',
      contextJson: { planId: randomUUID(), roadmapTitle: 'Systems Path' },
      requesterName: 'Nguyen Van A',
      resolvedCanonicalItemIds: null,
      adminNote: null,
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
      updatedAt: new Date('2026-12-01T00:00:00.000Z'),
    };
    getUserDisplayName.mockResolvedValueOnce('Nguyen Van A');

    const tx = {
      $executeRaw: vi.fn().mockResolvedValue(0),
      skillSupportRequestCommand: {
        findUnique: vi.fn().mockResolvedValue(null),
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn().mockResolvedValue({}),
      },
      skillSupportRequest: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue(createdRow),
      },
    };
    const prisma = {
      skillSupportRequestCommand: { findUnique: vi.fn().mockResolvedValue(null) },
      $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    };

    const service = new PersonalRoadmapService(prisma as never);
    const result = await service.requestSkillSupport('learner-uuid-1234', {
      commandId,
      skillLabel: 'Rust',
      source: 'MY_ROADMAP',
      context: { planId: createdRow.contextJson.planId, roadmapTitle: 'Systems Path' },
    });

    expect(tx.skillSupportRequest.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        source: 'MY_ROADMAP',
        contextJson: { planId: createdRow.contextJson.planId, roadmapTitle: 'Systems Path' },
      }),
    });
    expect(result).toMatchObject({
      label: 'Rust',
      status: 'OPEN',
      source: 'MY_ROADMAP',
      context: { planId: createdRow.contextJson.planId, roadmapTitle: 'Systems Path' },
    });
  });

  it('defaults pageSize to 20, rejects pageSize > 50, filters by source/from/to, and computes summary across non-status filters', async () => {
    const rows = [
      {
        id: 'req-1',
        ownerId: '11111111-2222-4333-8444-555555555555',
        label: 'Kubernetes',
        status: 'OPEN',
        source: 'CV_JD',
        contextJson: { roadmapTitle: 'DevOps' },
        requesterName: null,
        resolvedCanonicalItemIds: null,
        adminNote: null,
        createdAt: new Date('2026-12-01T10:00:00.000Z'),
        updatedAt: new Date('2026-12-01T10:00:00.000Z'),
      },
    ];
    getUsersBatch.mockResolvedValueOnce({
      '11111111-2222-4333-8444-555555555555': { name: 'Tran Thi B', email: 'b@example.com', username: 'tranb', role: 'STUDENT' },
    });
    const prisma = {
      skillSupportRequest: {
        count: vi.fn().mockResolvedValue(1),
        findMany: vi.fn().mockResolvedValue(rows),
        groupBy: vi.fn().mockResolvedValue([
          { status: 'OPEN', _count: { _all: 4 } },
          { status: 'IN_PROGRESS', _count: { _all: 2 } },
          { status: 'RESOLVED', _count: { _all: 3 } },
          { status: 'CLOSED', _count: { _all: 1 } },
        ]),
      },
    };
    const service = new PersonalRoadmapService(prisma as never);

    await expect(service.listAdminSkillSupportRequests('admin-1', 'ADMIN', { pageSize: 51 })).rejects.toMatchObject({ statusCode: 400 });

    const page = await service.listAdminSkillSupportRequests('admin-1', 'ADMIN', {
      status: 'OPEN',
      source: 'CV_JD',
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-05T00:00:00.000Z',
    });

    expect(page.pageSize).toBe(20);
    expect(page.summary).toEqual({
      total: 10,
      open: 4,
      inProgress: 2,
      resolved: 3,
      closed: 1,
      linked: 3,
      rejected: 1,
    });
    expect(page.entries[0]).toMatchObject({
      id: 'req-1',
      source: 'CV_JD',
      context: { roadmapTitle: 'DevOps' },
      requesterDisplay: 'Tran Thi B (#11111111)',
    });
  });

  it('rejects unplaced canonical items in triage and supports commandId idempotency', async () => {
    const id = randomUUID();
    const updatedAt = new Date('2026-12-01T00:00:00.000Z');
    const row = {
      id,
      ownerId: 'learner-1',
      label: 'Docker',
      status: 'OPEN',
      source: 'AI',
      contextJson: null,
      requesterName: 'Learner A',
      resolvedCanonicalItemIds: null,
      adminNote: null,
      createdAt: updatedAt,
      updatedAt,
    };
    const prisma = {
      skillSupportRequest: {
        findFirst: vi.fn().mockResolvedValue(row),
      },
      supportActionAudit: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
    };
    const service = new PersonalRoadmapService(prisma as never);

    await expect(
      service.triageSkillSupportRequest('admin-1', 'ADMIN', id, {
        status: 'RESOLVED',
        expectedUpdatedAt: updatedAt.toISOString(),
        resolvedCanonicalItemIds: ['item.unplaced-retired'],
      }),
    ).rejects.toMatchObject({ code: 'ITEM_UNAVAILABLE', statusCode: 409 });

    const commandId = randomUUID();
    const cachedResult = {
      id,
      ownerId: 'learner-1',
      requesterDisplay: 'Learner A (#learner-)',
      label: 'Docker',
      status: 'RESOLVED',
      createdAt: updatedAt.toISOString(),
      updatedAt: new Date('2026-12-02T00:00:00.000Z').toISOString(),
      resolvedCanonicalItemIds: ['item.docker'],
    };
    prisma.supportActionAudit.findUnique.mockResolvedValueOnce({
      request: { payloadHash: expect.any(String) },
      result: cachedResult,
    });
    // Use real hash replay check via a transaction save first:
    const nextRow = { ...row, status: 'RESOLVED', resolvedCanonicalItemIds: ['item.docker'], updatedAt: new Date(updatedAt.getTime() + 1000) };
    const tx = {
      skillSupportRequest: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findFirst: vi.fn().mockResolvedValue(nextRow),
      },
      supportActionAudit: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({}),
      },
    };
    const prismaReplay = {
      skillSupportRequest: { findFirst: vi.fn().mockResolvedValue(row) },
      supportActionAudit: { findUnique: vi.fn().mockResolvedValue(null) },
      $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    };
    const replayService = new PersonalRoadmapService(prismaReplay as never);
    const firstSave = await replayService.triageSkillSupportRequest('admin-1', 'ADMIN', id, {
      commandId,
      status: 'RESOLVED',
      expectedUpdatedAt: updatedAt.toISOString(),
      resolvedCanonicalItemIds: ['item.docker'],
      note: 'Linked Docker',
    });
    expect(firstSave.status).toBe('RESOLVED');
    expect(tx.supportActionAudit.create).toHaveBeenCalledTimes(1);

    const savedAuditPayload = tx.supportActionAudit.create.mock.calls[0][0].data;
    prismaReplay.supportActionAudit.findUnique.mockResolvedValueOnce({
      request: savedAuditPayload.request,
      result: savedAuditPayload.result,
    });
    const replayed = await replayService.triageSkillSupportRequest('admin-1', 'ADMIN', id, {
      commandId,
      status: 'RESOLVED',
      expectedUpdatedAt: updatedAt.toISOString(),
      resolvedCanonicalItemIds: ['item.docker'],
      note: 'Linked Docker',
    });
    expect(replayed).toEqual(firstSave);
    expect(prismaReplay.$transaction).toHaveBeenCalledTimes(1);
  });
});
