import { describe, expect, it, vi } from 'vitest';
import { UnifiedWorkspaceService } from '../../src/learning-companion/unified-workspace.service.js';

describe('Unified workspace read boundaries', () => {
  it.each(['forgotten', 'expired'])('allows an explicit new preference after the old value was %s without duplicating its unique slot', async (state) => {
    const row = { id: '00000000-0000-4000-8000-000000000003', ownerId: 'learner-1', kind: 'AVAILABILITY', revision: 3,
      tombstonedAt: state === 'forgotten' ? new Date() : null, expiresAt: new Date(0), value: null };
    const update = vi.fn(async ({ data }) => { Object.assign(row, data, { revision: row.revision + 1 }); return row; });
    const create = vi.fn(async () => { throw Error('unique owner/kind already exists'); });
    const tx = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), aiLearnerPreferenceCommand: { findUnique: vi.fn(async () => null), create: vi.fn() },
      aiLearnerPreference: { findFirst: vi.fn(async ({ where }) => where.tombstonedAt === null && row.tombstonedAt ? null : row), update, create } };
    const runtime = { prisma: { $transaction: async (fn: any) => fn(tx) }, consentProfile: async () => ({}), options: { assertActive: async () => {} } };
    const service = new UnifiedWorkspaceService(runtime as any);
    vi.spyOn(service, 'preferences').mockResolvedValue({ schemaVersion: 1, items: [] });
    await service.confirmPreference({ userId: 'learner-1', userRole: 'learner', traceId: '' }, {
      schemaVersion: 1, requestId: '00000000-0000-4000-8000-000000000004', expectedRevision: 0,
      confirmed: true, preference: { kind: 'AVAILABILITY', value: 25 },
    });
    expect(create).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledOnce();
    expect(row.value).toBe(25);
    expect(row.tombstonedAt).toBeNull();
    expect(row.revision).toBe(4);
    await expect(service.confirmPreference({ userId: 'learner-1', userRole: 'learner', traceId: '' }, {
      schemaVersion: 1, requestId: '00000000-0000-4000-8000-000000000005', expectedRevision: 0,
      confirmed: true, preference: { kind: 'AVAILABILITY', value: 30 },
    })).rejects.toMatchObject({ code: 'STALE_TASK' });
    expect(row.value).toBe(25);
  });

  it('withholds an Analyst artifact when its child result binding is no longer valid', async () => {
    const conversationId = '00000000-0000-4000-8000-000000000001';
    const id = '00000000-0000-4000-8000-000000000002';
    const row = { id, conversationId, ownerId: 'learner-1', parentRunId: 'run', revision: 1, kind: 'KNOWLEDGE_ANALYSIS',
      status: 'AVAILABLE', createdAt: new Date(), payloadExpiresAt: new Date(Date.now() + 60_000),
      payload: { title: 'WITHHELD', summary: 'WITHHELD', body: 'WITHHELD', limitations: [] }, sourceRefs: [], resultHash: 'a'.repeat(64) };
    const runtime = { prisma: { aiUnifiedArtifact: { findFirst: async () => row },
      aiUnifiedRun: { findUnique: async () => ({ ownerId: 'learner-1', conversationId, contextPacket: {} }) } },
      options: { assertActive: async () => {} }, assertConversation: async () => ({}), assertPacketCurrent: async () => ({}) };
    const children = { assertArtifactCurrent: async () => { throw Error('binding changed'); } };
    const service = new UnifiedWorkspaceService(runtime as any, children as any);
    const view = await service.artifact({ userId: 'learner-1', userRole: 'learner', traceId: '' }, conversationId, id);
    expect(view.status).toBe('REVOKED');
    expect(JSON.stringify(view)).not.toContain('WITHHELD');
  });
  it('scopes paginated history to the actor and preserves original legacy IDs', async () => {
    const c = '00000000-0000-4000-8000-000000000001';
    const r = '00000000-0000-4000-8000-000000000002';
    const find = vi.fn(async () => [{ id: c, revision: 1, status: 'ACTIVE', acceptedAt: new Date() }]);
    const prisma = { learningCompanionConversation: { findMany: find }, researchTask: { findMany: vi.fn(async () => [{ id: r, revision: 2, status: 'COMPLETED', acceptedAt: new Date(0) }]) },
      learningOperatorTask: { findMany: vi.fn(async () => []) },
      aiStudySession: { findMany: vi.fn(async () => [{ id: '00000000-0000-4000-8000-000000000003', conversationId: c,
        revision: 2, status: 'COMPLETED', createdAt: new Date(Date.now() + 1000) }]) },
      aiUnifiedArtifact: { findMany: vi.fn(async () => []) }, aiChildTask: { findMany: vi.fn(async () => []) } };
    const runtime = { prisma, options: { assertActive: vi.fn(async () => {}) } };
    const service = new UnifiedWorkspaceService(runtime as any);
    const page = await service.history({ userId: 'learner-1', userRole: 'learner', traceId: '' }, { limit: 10 });
    expect(page.items.map(row => row.kind)).toEqual(['STUDY_SESSION', 'CONVERSATION', 'LEGACY_RESEARCH']);
    expect(page.items[2].id).toBe(r);
    expect(prisma.aiStudySession.findMany.mock.calls[0][0].where.ownerId).toBe('learner-1');
    expect(find.mock.calls[0][0].where.ownerId).toBe('learner-1');
    await expect(service.history({ userId: 'learner-2', userRole: 'learner', traceId: '' }, { cursor: page.nextCursor ?? 'bad' })).rejects.toThrow();
  });
  it('withholds artifact payload after rights revalidation fails', async () => {
    const c = '00000000-0000-4000-8000-000000000001';
    const a = '00000000-0000-4000-8000-000000000002';
    const row = { id: a, conversationId: c, ownerId: 'learner-1', parentRunId: 'run', revision: 1, kind: 'KNOWLEDGE_ANALYSIS',
      status: 'AVAILABLE', createdAt: new Date(), payloadExpiresAt: new Date(Date.now() + 60_000),
      payload: { title: 'PRIVATE_TITLE', summary: 'PRIVATE_SUMMARY', body: 'PRIVATE_BODY', limitations: [] }, sourceRefs: [], resultHash: 'a'.repeat(64) };
    const runtime = { prisma: { aiUnifiedArtifact: { findFirst: vi.fn(async () => row) }, aiUnifiedRun: { findUnique: vi.fn(async () => ({ contextPacket: {} })) } },
      options: { assertActive: vi.fn(async () => {}) }, assertConversation: vi.fn(async () => ({})), assertPacketCurrent: vi.fn(async () => { throw Error('revoked'); }) };
    const service = new UnifiedWorkspaceService(runtime as any);
    const view = await service.artifact({ userId: 'learner-1', userRole: 'learner', traceId: '' }, c, a);
    expect(view.status).toBe('REVOKED');
    expect(JSON.stringify(view)).not.toContain('PRIVATE_');
  });
});
