import { describe, expect, it, vi } from 'vitest';
const { getPublicRoadmapCatalogMock } = vi.hoisted(() => ({ getPublicRoadmapCatalogMock: vi.fn() }));
vi.mock('../../src/learning-companion/course-roadmap.source.js', () => ({ getPublicRoadmapCatalog: getPublicRoadmapCatalogMock }));
import { UnifiedWorkspaceService, formatCatalogDisplaySources } from '../../src/learning-companion/unified-workspace.service.js';
import { getPublicRoadmapCatalog } from '../../src/learning-companion/course-roadmap.source.js';
import { mapDisplayLimitations } from '../../src/learning-research/knowledge-analyst.js';
import { operatorError } from '../../src/learning-operator/operator-task.service.js';

describe('Unified workspace read boundaries', () => {
  it('shows the official legacy source attribution and license with the analysis citation', () => {
    const href = 'https://raw.githubusercontent.com/redis/redis-doc/master/docs/data-types/hashes.md';
    const projection = formatCatalogDisplaySources([{ refId: 'redis-ref', sourceOwner: 'EXTERNAL',
      publisherKey: 'redis-docs', entityId: 'redis-docs', normalizedUrl: href, contentFingerprint: 'a'.repeat(64) }]);
    expect(projection.sources[0]?.label).toContain('Legacy');
    expect(projection.sources[0]?.label).toContain('CC BY-SA 4.0');
    expect(projection.sources[0]?.sectionLabel).toBe('https://github.com/redis/redis-doc/blob/master/LICENSE');
    expect(projection.sources[0]?.href).toBe(href);
  });
  it('uses generic display labels for unresolved catalog refs and marks the projection unavailable', () => {
    const entityId = 'private-entity-id-0001';
    const projection = formatCatalogDisplaySources([{
      schemaVersion: 1, refId: 'private-ref-id-0001', sourceOwner: 'CATALOG', entityId,
      sectionLocator: 'private.locator.name', contentFingerprint: 'a'.repeat(64),
    }], undefined);

    expect(projection.unavailable).toBe(true);
    expect(projection.sources[0]).toMatchObject({
      label: 'Nguồn học NexEdu', sectionLabel: 'Nguồn chưa xác minh', kind: 'OTHER',
    });
    expect(JSON.stringify(projection)).not.toContain(entityId);
    expect(JSON.stringify(projection)).not.toContain('private.locator.name');
  });

  it('links a catalog item only through a current public roadmap placement', () => {
    const projection = formatCatalogDisplaySources([{
      schemaVersion: 1, refId: 'item-ref-1', sourceOwner: 'CATALOG', entityId: 'item-http',
      sectionLocator: 'item.scope', contentFingerprint: 'a'.repeat(64),
    }], {
      items: [{ id: 'item-http', title: 'HTTP Basics' }],
      roadmaps: [{
        id: 'roadmap-backend', slug: 'backend', kind: 'SKILL_BASED', title: 'Backend', status: 'SUPPORTED',
        placements: [{ itemId: 'item-http' }],
      }],
    } as any);

    expect(projection.unavailable).toBe(false);
    expect(projection.sources[0]).toMatchObject({
      label: 'HTTP Basics',
      sectionLabel: 'Phạm vi',
      href: '/roadmaps/backend/items/item-http',
      kind: 'CATALOG_ITEM',
    });
  });

  it('does not create an item link from an unlisted or retired roadmap', () => {
    const projection = formatCatalogDisplaySources([{
      schemaVersion: 1, refId: 'item-ref-2', sourceOwner: 'CATALOG', entityId: 'item-http',
      sectionLocator: 'item.scope', contentFingerprint: 'a'.repeat(64),
    }], {
      items: [{ id: 'item-http', title: 'HTTP Basics' }],
      roadmaps: [{
        id: 'roadmap-old', slug: 'old-backend', kind: 'SKILL_BASED', title: 'Old Backend', status: 'RETIRED',
        placements: [{ itemId: 'item-http' }],
      }],
    } as any);

    expect(projection.sources[0]).not.toHaveProperty('href');
  });

  it('withholds an artifact as transient unavailable when catalog lookup fails', async () => {
    const conversationId = '00000000-0000-4000-8000-000000000011';
    const artifactId = '00000000-0000-4000-8000-000000000012';
    const entityId = 'private-entity-id-0002';
    const row = {
      id: artifactId, conversationId, ownerId: 'learner-1', parentRunId: 'run', revision: 1,
      kind: 'STUDY_SUMMARY', status: 'AVAILABLE', createdAt: new Date(), payloadExpiresAt: new Date(Date.now() + 60_000),
      payload: { title: 'WITHHELD', summary: 'WITHHELD', body: 'WITHHELD', limitations: [] },
      sourceRefs: [{ schemaVersion: 1, refId: 'private-ref-id-0002', sourceOwner: 'CATALOG', entityId,
        sectionLocator: 'private.locator.name', contentFingerprint: 'a'.repeat(64) }], resultHash: 'b'.repeat(64),
    };
    const runtime = {
      prisma: {
        aiUnifiedArtifact: { findFirst: vi.fn(async () => row) },
        aiUnifiedRun: { findUnique: vi.fn(async () => ({ ownerId: 'learner-1', conversationId, contextPacket: {} })) },
      },
      options: { assertActive: vi.fn(async () => {}) },
      assertConversation: vi.fn(async () => ({})),
      assertPacketCurrent: vi.fn(async () => ({})),
    };
    vi.mocked(getPublicRoadmapCatalog).mockRejectedValueOnce(new Error('private catalog connection detail'));
    const service = new UnifiedWorkspaceService(runtime as any);

    const view = await service.artifact({ userId: 'learner-1', userRole: 'learner', traceId: '' }, conversationId, artifactId);

    expect(view.status).toBe('UNAVAILABLE');
    expect(JSON.stringify(view)).not.toContain('WITHHELD');
    expect(JSON.stringify(view)).not.toContain(entityId);
    expect(JSON.stringify(view)).not.toContain('private.locator.name');
  });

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
    expect(page.items.map(row => row.kind)).toEqual(['STUDY_SESSION', 'CONVERSATION']);
    expect(prisma.aiStudySession.findMany.mock.calls[0][0].where.ownerId).toBe('learner-1');
    expect(find.mock.calls[0][0].where.ownerId).toBe('learner-1');
    const legacyPage = await service.history({ userId: 'learner-1', userRole: 'learner', traceId: '' }, { limit: 10, kind: 'LEGACY_RESEARCH' });
    expect(legacyPage.items.map(row => row.kind)).toEqual(['LEGACY_RESEARCH']);
    expect(legacyPage.items[0].id).toBe(r);
    expect(legacyPage.items[0].openTarget).toEqual({ kind: 'LEGACY_RESEARCH_ARCHIVE', taskId: r });
    await expect(service.history({ userId: 'learner-2', userRole: 'learner', traceId: '' }, { cursor: page.nextCursor ?? 'bad' })).rejects.toThrow();
  });
  it('projects opt-in conversation activity from durable turns, pending Coach turns, and child tasks', async () => {
    const activeConversationId = '00000000-0000-4000-8000-000000000011';
    const idleConversationId = '00000000-0000-4000-8000-000000000012';
    const uncertainConversationId = '00000000-0000-4000-8000-000000000014';
    const coachTurnId = '00000000-0000-4000-8000-000000000013';
    const now = new Date();
    const future = new Date(now.getTime() + 60_000);
    const conversations = vi.fn(async () => [
      { id: activeConversationId, revision: 1, status: 'ACTIVE', acceptedAt: now, updatedAt: now, turns: [] },
      { id: idleConversationId, revision: 1, status: 'ACTIVE', acceptedAt: new Date(now.getTime() - 1000), updatedAt: now, turns: [] },
      { id: uncertainConversationId, revision: 1, status: 'ACTIVE', acceptedAt: new Date(now.getTime() - 2000), updatedAt: now, turns: [] },
    ]);
    const turns = vi.fn(async () => [
      { id: 'turn-main', conversationId: activeConversationId, status: 'RUNNING', leaseUntil: future, payloadExpiresAt: future },
      { id: coachTurnId, conversationId: activeConversationId, status: 'QUEUED', leaseUntil: null, payloadExpiresAt: future },
    ]);
    const sessions = vi.fn(async () => [
      { id: 'session-coach', conversationId: activeConversationId, status: 'ACTIVE', pendingTurnId: coachTurnId },
      { id: 'session-stale', conversationId: uncertainConversationId, status: 'ACTIVE', pendingTurnId: 'missing-turn' },
    ]);
    const children = vi.fn(async () => [
      { id: 'child-analyst', conversationId: activeConversationId, status: 'RUNNING', leaseUntil: future, deadlineAt: future },
    ]);
    const prisma = {
      learningCompanionConversation: { findMany: conversations },
      learningCompanionTurn: { findMany: turns },
      researchTask: { findMany: vi.fn(async () => []) },
      learningOperatorTask: { findMany: vi.fn(async () => []) },
      aiStudySession: { findMany: sessions },
      aiUnifiedArtifact: { findMany: vi.fn(async () => []) },
      aiChildTask: { findMany: children },
    };
    const service = new UnifiedWorkspaceService({ prisma, options: { assertActive: vi.fn(async () => {}) } } as any);

    const page = await service.history(
      { userId: 'learner-1', userRole: 'learner', traceId: '' },
      { kind: 'CONVERSATION', includeActivity: true },
    );

    expect(page.items.find((item) => item.id === activeConversationId)?.activity).toMatchObject({
      schemaVersion: 1, state: 'RUNNING', activeCount: 3,
    });
    expect(page.items.find((item) => item.id === idleConversationId)?.activity).toMatchObject({
      schemaVersion: 1, state: 'IDLE', activeCount: 0,
    });
    expect(page.items.find((item) => item.id === uncertainConversationId)?.activity).toMatchObject({
      schemaVersion: 1, state: 'UNKNOWN', activeCount: 1,
    });
    expect(turns.mock.calls[0]?.[0].where).toMatchObject({ ownerId: 'learner-1', conversationId: { in: [activeConversationId, idleConversationId, uncertainConversationId] } });
    expect(sessions.mock.calls[0]?.[0].where).toMatchObject({ ownerId: 'learner-1', status: 'ACTIVE', pendingTurnId: { not: null } });
    expect(children.mock.calls[0]?.[0].where).toMatchObject({ ownerId: 'learner-1', conversationId: { in: [activeConversationId, idleConversationId, uncertainConversationId] } });
  });
  it('uses last activity for both conversation page ordering and its cursor boundary', async () => {
    const now = new Date();
    const ids = ['00000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000020'];
    const findMany = vi.fn(async () => ids.map((id, i) => ({ id, revision: 1, status: 'ACTIVE',
      acceptedAt: new Date(0), updatedAt: new Date(now.getTime() - i * 1000), turns: [] })));
    const runtime = { options: { assertActive: async () => {} }, prisma: { learningCompanionConversation: { findMany } } };
    const service = new UnifiedWorkspaceService(runtime as any);
    const actor = { userId: 'learner-1', userRole: 'learner', traceId: '' };
    const page = await service.history(actor, { kind: 'CONVERSATION', limit: 1 });
    expect(findMany.mock.calls[0][0].orderBy).toEqual([{ updatedAt: 'desc' }, { id: 'desc' }]);
    await service.history(actor, { kind: 'CONVERSATION', limit: 1, cursor: page.nextCursor! });
    expect(findMany.mock.calls[2][0].where.OR).toEqual([
      { updatedAt: { lt: now } }, { updatedAt: now, id: { lte: ids[0] } },
    ]);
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

  it('WP2: enforces initial GOAL, atomic CAS, legacy STYLE tombstone, 409 V1 STYLE conflict, and idempotency on AI Profile V2', async () => {
    const actor = { userId: 'learner-1', userRole: 'learner', traceId: '' };
    const now = new Date();
    const future = new Date(now.getTime() + 86_400_000);
    const prefs: Array<Record<string, any>> = [{
      id: '00000000-0000-4000-8000-000000000301',
      ownerId: actor.userId,
      kind: 'STYLE',
      value: 'BRIEF',
      revision: 2,
      confirmedAt: now,
      expiresAt: future,
      tombstonedAt: null,
    }];
    const cmds: Array<Record<string, any>> = [];
    const tx = {
      $queryRaw: vi.fn(),
      $executeRaw: vi.fn(),
      aiLearnerPreference: {
        findMany: vi.fn(async ({ where }: any) => prefs.filter(p => p.ownerId === where.ownerId)),
        findFirst: vi.fn(async ({ where }: any) => prefs.find(p => p.ownerId === where.ownerId && (
          where.kind?.in ? where.kind.in.includes(p.kind) : p.kind === where.kind
        )) ?? null),
        create: vi.fn(async ({ data }: any) => {
          const row = { revision: 1, ...data };
          prefs.push(row);
          return row;
        }),
        update: vi.fn(async ({ where, data }: any) => {
          const row = prefs.find(p => p.id === where.id)!;
          Object.assign(row, data, { revision: data.revision?.increment ? row.revision + 1 : row.revision });
          return row;
        }),
      },
      aiLearnerPreferenceCommand: {
        findUnique: vi.fn(async ({ where }: any) => cmds.find(c => c.ownerId === where.ownerId_requestId.ownerId && c.requestId === where.ownerId_requestId.requestId) ?? null),
        findFirst: vi.fn(async ({ where }: any) => cmds.find(c => c.ownerId === where.ownerId && where.requestId.in.includes(c.requestId)) ?? null),
        create: vi.fn(async ({ data }: any) => { cmds.push(data); return data; }),
      },
    };
    const runtime = {
      prisma: { $transaction: async (fn: any) => fn(tx), aiLearnerPreference: tx.aiLearnerPreference },
      consentProfile: async () => ({}),
      options: { assertActive: async () => {} },
    };
    const service = new UnifiedWorkspaceService(runtime as any);

    // V2 GET maps legacy STYLE=BRIEF -> RESPONSE_DETAIL with legacyDependency
    const initial = await service.preferences(actor, 2) as any;
    expect(initial.setupComplete).toBe(false);
    expect(initial.fields.find((f: any) => f.key === 'RESPONSE_DETAIL')).toMatchObject({
      value: 'BRIEF',
      origin: 'LEGACY_STYLE',
      legacyDependency: { id: '00000000-0000-4000-8000-000000000301', revision: 2 },
    });

    // Initial setup SET without GOAL is rejected
    await expect(service.saveProfileV2(actor, {
      schemaVersion: 2,
      requestId: '00000000-0000-4000-8000-000000000302',
      confirmed: true,
      updates: [{ key: 'BACKGROUND', expectedRevision: 0, operation: 'SET', value: 'Know JS' }],
    })).rejects.toMatchObject({ code: 'INVALID_INPUT' });

    // Saving RESPONSE_DETAIL without expectedLegacyStyleRevision fails CAS (409)
    await expect(service.saveProfileV2(actor, {
      schemaVersion: 2,
      requestId: '00000000-0000-4000-8000-000000000303',
      confirmed: true,
      updates: [
        { key: 'GOAL', expectedRevision: 0, operation: 'SET', value: 'Backend Engineer' },
        { key: 'RESPONSE_DETAIL', expectedRevision: 0, operation: 'SET', value: 'DETAILED' },
      ],
    })).rejects.toMatchObject({ code: 'STALE_TASK' });

    // Valid batch save sets GOAL + RESPONSE_DETAIL, tombstones legacy STYLE
    const reqId = '00000000-0000-4000-8000-000000000304';
    const saved = await service.saveProfileV2(actor, {
      schemaVersion: 2,
      requestId: reqId,
      confirmed: true,
      updates: [
        { key: 'GOAL', expectedRevision: 0, operation: 'SET', value: 'Backend Engineer' },
        { key: 'RESPONSE_DETAIL', expectedRevision: 0, operation: 'SET', value: 'DETAILED', expectedLegacyStyleRevision: 2 },
      ],
    }) as any;
    expect(saved.setupComplete).toBe(true);
    expect(prefs.find(p => p.kind === 'STYLE')?.tombstonedAt).not.toBeNull();

    // Exact replay succeeds; disjoint keyset with same requestId fails REQUEST_MISMATCH
    const replayed = await service.saveProfileV2(actor, {
      schemaVersion: 2,
      requestId: reqId,
      confirmed: true,
      updates: [
        { key: 'GOAL', expectedRevision: 0, operation: 'SET', value: 'Backend Engineer' },
        { key: 'RESPONSE_DETAIL', expectedRevision: 0, operation: 'SET', value: 'DETAILED', expectedLegacyStyleRevision: 2 },
      ],
    }) as any;
    expect(replayed.setupComplete).toBe(true);
    await expect(service.saveProfileV2(actor, {
      schemaVersion: 2,
      requestId: reqId,
      confirmed: true,
      updates: [{ key: 'BACKGROUND', expectedRevision: 0, operation: 'SET', value: 'Other' }],
    })).rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });

    // Future V1 STYLE write returns 409 CONFLICT
    await expect(service.confirmPreference(actor, {
      schemaVersion: 1,
      requestId: '00000000-0000-4000-8000-000000000305',
      expectedRevision: 0,
      confirmed: true,
      preference: { kind: 'STYLE', value: 'BRIEF' },
    })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('WP5: derives greeting-free titles, dedupes Coach tasks, separates A03 UNAVAILABLE vs REVOKED, and maps internal limitations', async () => {
    const convId = '00000000-0000-4000-8000-000000000501';
    const sessionId = '00000000-0000-4000-8000-000000000502';
    const coachChildId = '00000000-0000-4000-8000-000000000503';
    const analystChildId = '00000000-0000-4000-8000-000000000504';
    const workflowId = '00000000-0000-4000-8000-000000000505';
    const artifactId = '00000000-0000-4000-8000-000000000506';
    const now = new Date();
    const prisma = {
      learningCompanionConversation: {
        findMany: vi.fn(async () => [{
          id: convId,
          revision: 2,
          status: 'ACTIVE',
          acceptedAt: now,
          updatedAt: now,
          payloadExpiresAt: new Date(now.getTime() + 60_000),
          workingState: null,
          turns: [{ input: { text: 'Xin chào' } }, { input: { text: 'Giải thích PostgreSQL B-Tree Index' } }],
        }]),
      },
      researchTask: { findMany: vi.fn(async () => []) },
      learningOperatorTask: {
        findMany: vi.fn(async () => [{
          id: workflowId,
          taskRevision: 1,
          status: 'WAITING_CONFIRMATION',
          acceptedAt: now,
          updatedAt: now,
          payloadExpiresAt: new Date(now.getTime() + 60_000),
          tombstonedAt: null,
          payload: { goal: 'Lộ trình Backend NodeJS', origin: { conversationId: convId } },
        }]),
      },
      aiStudySession: {
        findMany: vi.fn(async () => [{
          id: sessionId,
          conversationId: convId,
          revision: 2,
          status: 'ACTIVE',
          goal: 'Ôn SQL JOIN',
          createdAt: now,
          updatedAt: new Date(now.getTime() + 2000),
          payloadExpiresAt: new Date(now.getTime() + 60_000),
          tombstonedAt: null,
        }]),
      },
      aiUnifiedArtifact: {
        findMany: vi.fn(async () => []),
        findFirst: vi.fn(async () => ({
          id: artifactId,
          conversationId: convId,
          ownerId: 'learner-1',
          parentRunId: '00000000-0000-4000-8000-000000000507',
          revision: 1,
          kind: 'KNOWLEDGE_ANALYSIS',
          status: 'AVAILABLE',
          createdAt: now,
          payloadExpiresAt: new Date(now.getTime() + 60_000),
          payload: { title: 'WITHHELD', summary: 'WITHHELD', body: 'WITHHELD', limitations: ['BUDGET'] },
          sourceRefs: [],
          resultHash: 'a'.repeat(64),
        })),
      },
      aiUnifiedRun: {
        findUnique: vi.fn(async () => ({ ownerId: 'learner-1', conversationId: convId, contextPacket: {} })),
      },
      aiChildTask: {
        findMany: vi.fn(async () => [
          {
            id: coachChildId,
            conversationId: convId,
            revision: 1,
            status: 'COMPLETED',
            kind: 'STUDY_COACH',
            createdAt: now,
            updatedAt: now,
            payloadExpiresAt: new Date(now.getTime() + 60_000),
            tombstonedAt: null,
          },
          {
            id: analystChildId,
            conversationId: convId,
            revision: 2,
            status: 'RUNNING',
            kind: 'KNOWLEDGE_ANALYST',
            createdAt: now,
            updatedAt: new Date(now.getTime() + 1000),
            payloadExpiresAt: new Date(now.getTime() + 60_000),
            tombstonedAt: null,
            artifacts: [],
          },
        ]),
      },
    };
    const runtime = {
      prisma,
      options: { assertActive: vi.fn(async () => {}) },
      assertConversation: vi.fn(async () => ({})),
      assertPacketCurrent: vi.fn(async () => { throw operatorError('UNAVAILABLE', 503); }),
    };
    const service = new UnifiedWorkspaceService(runtime as any);
    const historyPage = await service.history({ userId: 'learner-1', userRole: 'learner', traceId: '' }, { limit: 10 });
    const convHistory = historyPage.items.find(i => i.kind === 'CONVERSATION');
    expect(convHistory?.title).toBe('Giải thích PostgreSQL B-Tree Index');
    expect(historyPage.items.map(i => i.id)).toContain(sessionId);
    expect(historyPage.items.map(i => i.id)).toContain(analystChildId);
    expect(historyPage.items.map(i => i.id)).not.toContain(coachChildId);

    const tasksPage = await service.tasks({ userId: 'learner-1', userRole: 'learner', traceId: '' }, { limit: 10 });
    expect(tasksPage.items.map(t => t.id)).toContain(sessionId);
    expect(tasksPage.items.map(t => t.id)).toContain(analystChildId);
    expect(tasksPage.items.map(t => t.id)).toContain(workflowId);
    expect(tasksPage.items.map(t => t.id)).not.toContain(coachChildId);

    const transientArtifact = await service.artifact({ userId: 'learner-1', userRole: 'learner', traceId: '' }, convId, artifactId);
    expect(transientArtifact.status).toBe('UNAVAILABLE');
    expect(JSON.stringify(transientArtifact)).not.toContain('WITHHELD');

    const mappedLimitations = mapDisplayLimitations(['BUDGET', 'STALE', 'RIGHTS_REQUIRED', 'INTERNAL_CUSTOM_CODE', 'Nguồn học đã cập nhật.']);
    expect(mappedLimitations.map(l => l.kind)).toEqual([
      'CONTENT_LIMIT',
      'SOURCE_CHANGED',
      'PERMISSION_REQUIRED',
      'OTHER',
      'OTHER',
    ]);
    expect(mappedLimitations[3]?.text).not.toContain('INTERNAL_CUSTOM_CODE');
  });

  it('projects persisted criterionVerification safely when AVAILABLE and withholds it when REVOKED or historical', async () => {
    const convId = '00000000-0000-4000-8000-000000000601';
    const artifactId = '00000000-0000-4000-8000-000000000602';
    const runId = '00000000-0000-4000-8000-000000000603';
    const now = new Date();
    const criterionVerification = {
      methodVersion: 'criterion-evidence-v2' as const,
      packetHash: 'a'.repeat(64),
      assessmentHash: 'b'.repeat(64),
      asOf: now.toISOString(),
      options: [{ id: 'pg-16', productId: 'postgresql', release: '16' }, { id: 'pg-17', productId: 'postgresql', release: '17' }],
      criteria: [{ id: 'c1', text: 'JSON_TABLE support' }],
      evidence: [{
        id: 'ev-17', url: 'https://www.postgresql.org/docs/17/release-17.html', publisherKey: 'postgresql-docs',
        productId: 'postgresql', release: '17', metadataBasis: 'PINNED_URL' as const,
      }],
      cells: [
        {
          optionId: 'pg-16', criterionId: 'c1', rawVerdict: 'INSUFFICIENT' as const, effectiveVerdict: 'INSUFFICIENT' as const,
          anchors: [], reasonSummaries: ['Chưa có trích đoạn xác thực cho phương án này.'],
        },
        {
          optionId: 'pg-17', criterionId: 'c1', rawVerdict: 'SUPPORTED' as const, effectiveVerdict: 'SUPPORTED' as const,
          anchors: [{
            evidenceId: 'ev-17', quote: 'PostgreSQL 17 adds JSON_TABLE.', relation: 'SUPPORTS' as const,
            valid: true, resolvedSpan: { start: 0, end: 31 },
            checks: [{ guard: 'P_id' as const, status: 'PASS' as const }],
          }],
          reasonSummaries: [],
        },
      ],
      decision: {
        type: 'RECOMMEND' as const,
        optionId: 'pg-17',
        reason: 'KEEP' as const,
        summary: 'Đề xuất pg-17 sau khi kiểm chứng cấu trúc.',
      },
      structuralNotice: 'Kiểm chứng cấu trúc xác minh trích dẫn, quyền xuất nguồn và phạm vi phiên bản.',
    };
    let artifactStatus: 'AVAILABLE' | 'REVOKED' = 'AVAILABLE';
    const runtime = {
      prisma: {
        aiUnifiedArtifact: {
          findFirst: vi.fn(async () => ({
            id: artifactId, conversationId: convId, ownerId: 'learner-1', parentRunId: runId, revision: 1,
            kind: 'KNOWLEDGE_ANALYSIS', status: artifactStatus, createdAt: now,
            payloadExpiresAt: new Date(now.getTime() + 60_000),
            payload: { title: 'PG 16 vs 17', summary: 'Summary', body: 'Body', limitations: [], criterionVerification },
            sourceRefs: [], resultHash: 'c'.repeat(64),
          })),
        },
        aiUnifiedRun: { findUnique: vi.fn(async () => ({ ownerId: 'learner-1', conversationId: convId, contextPacket: {} })) },
      },
      options: { assertActive: vi.fn(async () => {}) },
      assertConversation: vi.fn(async () => ({})),
      assertPacketCurrent: vi.fn(async () => ({})),
    };
    const service = new UnifiedWorkspaceService(
      runtime as any,
      { assertArtifactCurrent: vi.fn(async () => {}) } as any,
    );
    const availableView = await service.artifact({ userId: 'learner-1', userRole: 'learner', traceId: '' }, convId, artifactId);
    expect(availableView.status).toBe('AVAILABLE');
    expect(availableView.criterionVerification?.decision).toMatchObject({ type: 'RECOMMEND', optionId: 'pg-17' });

    artifactStatus = 'REVOKED';
    const revokedView = await service.artifact({ userId: 'learner-1', userRole: 'learner', traceId: '' }, convId, artifactId);
    expect(revokedView.status).toBe('REVOKED');
    expect(revokedView.criterionVerification).toBeUndefined();
  });

  it('B3: projects recommendation and optionLabels when AVAILABLE and hides them when REVOKED/UNAVAILABLE', async () => {
    const convId = '00000000-0000-4000-8000-000000000701';
    const artifactId = '00000000-0000-4000-8000-000000000702';
    const runId = '00000000-0000-4000-8000-000000000703';
    const now = new Date();
    const recommendation = {
      optionIds: ['opt-1'],
      summary: 'Khuyến nghị chọn PostgreSQL 18.',
      conditions: [{ text: 'Kiểm tra giới hạn kiểu dữ liệu', optionId: 'opt-1', criterionId: 'c2' }],
      sourceRefIds: [],
    };
    const optionLabels = { 'opt-1': 'PostgreSQL 18', 'opt-2': 'PostgreSQL 17' };
    let artifactStatus: 'AVAILABLE' | 'REVOKED' = 'AVAILABLE';
    const runtime = {
      prisma: {
        aiUnifiedArtifact: {
          findFirst: vi.fn(async () => ({
            id: artifactId, conversationId: convId, ownerId: 'learner-1', parentRunId: runId, revision: 1,
            kind: 'KNOWLEDGE_ANALYSIS', status: artifactStatus, createdAt: now,
            payloadExpiresAt: new Date(now.getTime() + 60_000),
            payload: { title: 'PG 17 vs 18', summary: recommendation.summary, body: 'Body', limitations: [], recommendation, optionLabels },
            sourceRefs: [], resultHash: 'c'.repeat(64),
          })),
        },
        aiUnifiedRun: { findUnique: vi.fn(async () => ({ ownerId: 'learner-1', conversationId: convId, contextPacket: {} })) },
      },
      options: { assertActive: vi.fn(async () => {}) },
      assertConversation: vi.fn(async () => ({})),
      assertPacketCurrent: vi.fn(async () => ({})),
    };
    const service = new UnifiedWorkspaceService(runtime as any, { assertArtifactCurrent: vi.fn(async () => {}) } as any);
    const available = await service.artifact({ userId: 'learner-1', userRole: 'learner', traceId: '' }, convId, artifactId);
    expect(available.recommendation).toEqual(recommendation);
    expect(available.optionLabels).toEqual(optionLabels);

    artifactStatus = 'REVOKED';
    const revoked = await service.artifact({ userId: 'learner-1', userRole: 'learner', traceId: '' }, convId, artifactId);
    expect(revoked.recommendation).toBeUndefined();
    expect(revoked.optionLabels).toBeUndefined();
  });

  it('B4: groups display sources by document identity and fingerprint without merging distinct versions or titles', () => {
    const fpA = 'a'.repeat(64);
    const fpB = 'b'.repeat(64);
    const dataset = {
      roadmaps: [{
        id: 'rm-1', slug: 'backend', title: 'Backend', description: '', kind: 'ROLE_BASED' as const, status: 'SUPPORTED' as const,
        scope: { audience: 'dev', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] },
        groups: [], placements: [{ id: 'p1', itemId: 'outbox-pattern', groupId: undefined, order: 1 }], relations: [],
      }],
      items: [{
        id: 'outbox-pattern', title: 'Transactional Outbox Pattern', summary: 'Summary', aliases: [], tags: [],
        content: { sourceIds: ['s1'], scope: '', inScope: [], outOfScope: [], outcomes: [], coreIdeas: [], examples: [] },
      }],
    };
    const { sources, unavailable } = formatCatalogDisplaySources([
      { schemaVersion: 1, refId: '11111111-1111-4111-8111-111111111101', sourceOwner: 'CATALOG', entityId: 'outbox-pattern', sectionLocator: 'coreIdea:1', contentFingerprint: fpA },
      { schemaVersion: 1, refId: '11111111-1111-4111-8111-111111111102', sourceOwner: 'CATALOG', entityId: 'outbox-pattern', sectionLocator: 'example:0', contentFingerprint: fpA },
      { schemaVersion: 1, refId: '11111111-1111-4111-8111-111111111103', sourceOwner: 'CATALOG', entityId: 'outbox-pattern', sectionLocator: 'item.summary', contentFingerprint: fpB },
      { schemaVersion: 2, refId: '11111111-1111-4111-8111-111111111104', sourceOwner: 'EXTERNAL', entityId: 'postgresql-docs', sectionLocator: 'ext.1', contentFingerprint: fpA, publisherKey: 'postgresql-docs', rightsRef: 'PG', normalizedUrl: 'https://www.postgresql.org/docs/17/ddl-generated-columns.html', fetchedAt: '2026-12-09T00:00:00.000Z', expiresAt: '2026-12-10T00:00:00.000Z' },
      { schemaVersion: 2, refId: '11111111-1111-4111-8111-111111111105', sourceOwner: 'EXTERNAL', entityId: 'postgresql-docs', sectionLocator: 'ext.2', contentFingerprint: fpA, publisherKey: 'postgresql-docs', rightsRef: 'PG', normalizedUrl: 'https://www.postgresql.org/docs/18/ddl-generated-columns.html', fetchedAt: '2026-12-09T00:00:00.000Z', expiresAt: '2026-12-10T00:00:00.000Z' },
    ], dataset as any);
    expect(unavailable).toBe(false);
    // Same item + same fingerprint merged into 1; different fingerprint kept separate; PG17 & PG18 kept separate.
    expect(sources).toHaveLength(4);
    expect(sources[0]?.aliasRefIds).toEqual([
      '11111111-1111-4111-8111-111111111101',
      '11111111-1111-4111-8111-111111111102',
    ]);
    expect(sources[0]?.sectionLabel).toContain('Ý tưởng cốt lõi');
    expect(sources[0]?.sectionLabel).toContain('Ví dụ');
  });
});
