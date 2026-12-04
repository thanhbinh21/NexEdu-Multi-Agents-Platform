import { describe, expect, it, vi } from 'vitest';
import { CompanionContextResolver } from '../../src/modules/agent-owner/companion/companion-context.js';
import type { TaskActor } from '../../src/modules/agent-owner/operator/operator-boundary.js';

const actor: TaskActor = { userId: 'b4b1a1a2-1111-4000-8000-000000000001', userRole: 'learner', traceId: 'trace-1' };
const signal = new AbortController().signal;

describe('Companion context resolver', () => {
  it.each(['INSTRUCTOR', 'CREATOR', 'ADMIN'])('resolves an owned context for an eligible %s account without changing owner scoping', async userRole => {
    const roadmapId = 'b4b1a1a2-1111-4000-8000-000000000002';
    const getRoadmap = vi.fn(async (ownerId: string) => ownerId === actor.userId ? {
      id: roadmapId, title: 'My Backend Plan', status: 'ACTIVE', revision: 4,
      document: { placements: [{ ref: { kind: 'CANONICAL', itemId: 'item.sql' } }] },
    } : null);
    const resolver = new CompanionContextResolver({ roadmaps: { get: getRoadmap }, catalog: vi.fn(), publicItem: vi.fn() });

    const result = await resolver.resolveCompanionContexts({ ...actor, userRole }, [{ kind: 'MY_ROADMAP', id: roadmapId }], signal);

    expect(result.contexts).toMatchObject([{ title: 'My Backend Plan', readable: true }]);
    expect(result.rejected).toEqual([]);
    expect(getRoadmap).toHaveBeenCalledWith(actor.userId, roadmapId);
  });

  it('excludes private roadmap placements, notes, and URLs from the local preview projection', async () => {
    const getRoadmap = vi.fn().mockResolvedValue({
      id: 'b4b1a1a2-1111-4000-8000-000000000002', title: 'My Backend Plan', status: 'ACTIVE', revision: 4,
      document: { groups: [], choiceSets: [], branches: [], relations: [], placements: [
        { id: 'public-place', ref: { kind: 'CANONICAL', itemId: 'new-catalog-item' } },
        { id: 'private-place', ref: { kind: 'PRIVATE', privateItemId: 'private-item' } },
      ], privateItems: [{ id: 'private-item', title: 'secret private title', url: 'https://private.example.test' }] },
      progress: { progressRevision: 9, cursorPlacementId: 'public-place',
        notes: { 'private-place': 'private learner note' }, statuses: { 'private-place': 'COMPLETED', 'public-place': 'LEARNING' } },
    });
    const resolver = new CompanionContextResolver({
      roadmaps: { list: vi.fn(), get: getRoadmap },
      catalog: vi.fn(), publicItem: vi.fn(),
    });

    const result = await resolver.resolveCompanionContexts(actor, [{ kind: 'MY_ROADMAP', id: 'b4b1a1a2-1111-4000-8000-000000000002' }], signal);

    expect(result.contexts[0]).toMatchObject({ providerDisposition: 'LOCAL_ONLY', omittedFields: expect.arrayContaining(['private placements', 'notes', 'URLs', 'progress']) });
    expect(JSON.stringify(result)).not.toContain('secret private title');
    expect(JSON.stringify(result)).not.toContain('private.example.test');
    expect(JSON.stringify(result)).not.toContain('private learner note');
    expect(result.contexts[0]?.freshness.roadmapRevision).toBe(4);
    expect(result.contexts[0]).toHaveProperty('learnerFacts', {
      schemaVersion: 1, approvalRef: 'po-unified-personalization-development-20261204',
      progressRevision: 9, total: 1, completed: 0, inProgress: 1,
      cursorItemId: 'new-catalog-item', nextItemIds: ['new-catalog-item'],
    });
  });

  it('blocks My Roadmap provider projection until its private export route is eligible', async () => {
    const roadmapId = 'b4b1a1a2-1111-4000-8000-000000000002';
    const getRoadmap = vi.fn().mockResolvedValue({
      id: roadmapId, title: 'Backend plan', status: 'ACTIVE', revision: 4,
      document: { placements: [{ ref: { kind: 'CANONICAL', itemId: 'item.sql' } }] },
    });
    const catalog = vi.fn();
    const resolver = new CompanionContextResolver({
      roadmaps: { list: vi.fn(), get: getRoadmap },
      catalog,
      publicItem: vi.fn(),
    });
    const ref = { kind: 'MY_ROADMAP' as const, id: roadmapId };
    const context = await resolver.resolveCompanionContexts(actor, [ref], signal);
    const expected = [{
      ref, contentHash: context.contexts[0]!.freshness.contentHash, roadmapRevision: context.contexts[0]!.freshness.roadmapRevision,
    }];

    await expect(resolver.buildCompanionContextProjection(actor, [ref], expected, signal))
      .rejects.toMatchObject({ code: 'PROVIDER_POLICY_REQUIRED', status: 403 });
    expect(catalog).not.toHaveBeenCalled();
    expect(getRoadmap).toHaveBeenCalledWith(actor.userId, roadmapId);
  });

  it('follows current published catalog IDs and marks the public lane local-only', async () => {
    const catalog = vi.fn().mockResolvedValue({ dataset: {
      items: [{ id: 'new-course-owned-id', title: 'Current Java Basics', summary: 'Current published summary', content: { sourceIds: ['source-1'] } }],
      roadmaps: [{ id: 'roadmap-1', slug: 'java', kind: 'ROLE_BASED', title: 'Java', status: 'SUPPORTED', placements: [{ itemId: 'new-course-owned-id' }] }],
    } });
    const publicItem = vi.fn().mockResolvedValue({ item: { id: 'new-course-owned-id', title: 'Current Java Basics', summary: 'Current published summary', content: { sourceIds: ['source-1'] } }, sources: [], resources: [], resourceMappings: [] });
    const resolver = new CompanionContextResolver({ roadmaps: { list: vi.fn(), get: vi.fn() }, catalog, publicItem });

    const result = await resolver.resolveCompanionContexts(actor, [{ kind: 'ITEM', id: 'new-course-owned-id' }], signal);

    expect(result).toMatchObject({ contexts: [{ title: 'Current Java Basics', providerDisposition: 'ELIGIBLE' }], rejected: [] });
    expect(catalog).toHaveBeenCalledTimes(1);
    expect(publicItem).toHaveBeenCalledWith('new-course-owned-id', signal);
  });

  it('resolves an owned knowledge-item deep link only when that item belongs to the actor roadmap', async () => {
    const roadmapId = 'b4b1a1a2-1111-4000-8000-000000000002';
    const item = { id: 'new-course-owned-id', title: 'Current Java Basics', summary: 'Current published summary', content: { sourceIds: ['source-1'] } };
    const getRoadmap = vi.fn().mockResolvedValue({ id: roadmapId, title: 'Private roadmap title', status: 'ACTIVE', revision: 4,
      document: { placements: [{ ref: { kind: 'CANONICAL', itemId: item.id } }] } });
    const resolver = new CompanionContextResolver({
      roadmaps: { list: vi.fn(), get: getRoadmap },
      catalog: vi.fn().mockResolvedValue({ dataset: { items: [item], roadmaps: [] } }),
      publicItem: vi.fn().mockResolvedValue({ item, sources: [], resources: [], resourceMappings: [] }),
    });

    const result = await resolver.resolveCompanionContexts(actor, [{ kind: 'ITEM', id: item.id, roadmapId }], signal);

    expect(result).toMatchObject({ contexts: [{ title: item.title, providerDisposition: 'LOCAL_ONLY', omittedFields: ['private placements', 'external URLs'] }], rejected: [] });
    expect(JSON.stringify(result)).not.toContain('Private roadmap title');
    expect(getRoadmap).toHaveBeenCalledWith(actor.userId, roadmapId);
  });

  it('keeps owned membership local when its item is also published', async () => {
    const roadmapId = 'b4b1a1a2-1111-4000-8000-000000000002';
    const item = { id: 'new-course-owned-id', title: 'Current Java Basics', summary: 'Current published summary', content: { sourceIds: ['source-1'] } };
    const getRoadmap = vi.fn().mockResolvedValue({ id: roadmapId, title: 'Private roadmap title', status: 'ACTIVE', revision: 4,
      document: { placements: [{ ref: { kind: 'CANONICAL', itemId: item.id } }] } });
    const catalog = vi.fn().mockResolvedValue({ dataset: { items: [item], roadmaps: [
      { id: 'public-roadmap', kind: 'ROLE_BASED', status: 'SUPPORTED', placements: [{ itemId: item.id }] },
    ] } });
    const publicItem = vi.fn().mockResolvedValue({ item, sources: [], resources: [], resourceMappings: [] });
    const resolver = new CompanionContextResolver({ roadmaps: { list: vi.fn(), get: getRoadmap }, catalog, publicItem });
    const ref = { kind: 'ITEM' as const, id: item.id, roadmapId };

    const result = await resolver.resolveCompanionContexts(actor, [ref], signal);
    expect(result.contexts[0]).toMatchObject({ ref, providerDisposition: 'LOCAL_ONLY' });
    await expect(resolver.buildCompanionContextProjection(actor, [ref], [{ ref,
      contentHash: result.contexts[0]!.freshness.contentHash }], signal)).rejects.toMatchObject({ code: 'PROVIDER_POLICY_REQUIRED' });
    expect(JSON.stringify(result)).not.toContain('Private roadmap title');
    expect(getRoadmap).toHaveBeenCalledWith(actor.userId, roadmapId);
  });

  it('rejects an owned knowledge-item deep link when the roadmap is not owned by the actor', async () => {
    const roadmapId = 'b4b1a1a2-1111-4000-8000-000000000002';
    const getRoadmap = vi.fn().mockResolvedValue(null);
    const publicItem = vi.fn();
    const resolver = new CompanionContextResolver({ roadmaps: { list: vi.fn(), get: getRoadmap }, catalog: vi.fn(), publicItem });

    await expect(resolver.resolveCompanionContexts(actor, [{ kind: 'ITEM', id: 'new-course-owned-id', roadmapId }], signal))
      .resolves.toMatchObject({ contexts: [], rejected: [{ index: 0, reason: 'NOT_FOUND_OR_UNAVAILABLE' }] });
    expect(getRoadmap).toHaveBeenCalledWith(actor.userId, roadmapId);
    expect(publicItem).not.toHaveBeenCalled();
  });

  it('resolves only current public Role roadmaps as bounded local-only context', async () => {
    const catalog = vi.fn().mockResolvedValue({ dataset: { items: [], roadmaps: [
      { id: 'backend-role', slug: 'backend-engineer', kind: 'ROLE_BASED', title: 'Backend Engineer', description: 'Build backend services', status: 'SUPPORTED', placements: [] },
      { id: 'sql-skill', slug: 'sql-basics', kind: 'SKILL_BASED', title: 'SQL Basics', description: 'Relational queries', status: 'SUPPORTED', placements: [] },
      { id: 'old-role', slug: 'old-role', kind: 'ROLE_BASED', title: 'Old Role', description: 'Retired', status: 'RETIRED', placements: [] },
    ] } });
    const publicItem = vi.fn();
    const resolver = new CompanionContextResolver({ roadmaps: { list: vi.fn(), get: vi.fn() }, catalog, publicItem });

    const result = await resolver.resolveCompanionContexts(actor, [
      { kind: 'PUBLIC_ROADMAP', id: 'backend-role' },
      { kind: 'PUBLIC_ROADMAP', id: 'sql-skill' },
      { kind: 'PUBLIC_ROADMAP', id: 'old-role' },
    ], signal);

    expect(result.contexts).toEqual([expect.objectContaining({
      ref: { kind: 'PUBLIC_ROADMAP', id: 'backend-role' }, title: 'Backend Engineer',
      providerDisposition: 'ELIGIBLE', sourceSummary: [{ id: 'backend-role', kind: 'ROADMAP', locator: 'published Role roadmap metadata' }],
    })]);
    expect(result.rejected).toEqual([{ index: 1, reason: 'NOT_FOUND_OR_UNAVAILABLE' }, { index: 2, reason: 'NOT_FOUND_OR_UNAVAILABLE' }]);
    expect(publicItem).not.toHaveBeenCalled();
  });

  it('rejects changed snapshots and keeps the source policy off after a fresh resolve', async () => {
    const item = { id: 'new-course-owned-id', title: 'Current Java Basics', summary: 'Current published summary', content: { sourceIds: ['source-1'] } };
    const resolver = new CompanionContextResolver({
      roadmaps: { list: vi.fn(), get: vi.fn() },
      catalog: vi.fn().mockResolvedValue({ dataset: { items: [item], roadmaps: [{ id: 'roadmap-1', kind: 'ROLE_BASED', status: 'SUPPORTED', placements: [{ itemId: item.id }] }] } }),
      publicItem: vi.fn().mockResolvedValue({ item, sources: [], resources: [], resourceMappings: [] }),
    });
    const ref = { kind: 'ITEM', id: item.id } as const;
    const current = await resolver.resolveCompanionContexts(actor, [ref], signal);
    const expected = [{ ref, contentHash: current.contexts[0]!.freshness.contentHash }];

    await expect(resolver.buildCompanionContextProjection(actor, [ref], [{ ...expected[0]!, contentHash: '0'.repeat(64) }], signal))
      .rejects.toMatchObject({ code: 'CONTEXT_STALE', status: 409 });
    const projection = await resolver.buildCompanionContextProjection(actor, [ref], expected, signal);
    expect(projection.passages.length).toBeGreaterThan(0);
    expect(projection.lineage).toHaveLength(1);
  });

  it('uses the exact lesson resolver but excludes lesson text from the local context DTO', async () => {
    const resolveLesson = vi.fn().mockResolvedValue({
      enrollmentId: 'b4b1a1a2-1111-4000-8000-000000000003', courseId: 'b4b1a1a2-1111-4000-8000-000000000004',
      courseVersionId: 'b4b1a1a2-1111-4000-8000-000000000005', lessonVersionId: 'b4b1a1a2-1111-4000-8000-000000000006',
      stableLessonKey: 'intro', title: 'Introduction', kind: 'ARTICLE', contentHash: 'a'.repeat(64),
      fragments: [{ locator: 'article', text: 'private lesson body', sourceKind: 'ARTICLE', contentHash: 'b'.repeat(64) }],
      providerUse: { eligible: false, basisIds: [] },
    });
    const ref = { kind: 'LESSON', courseId: 'b4b1a1a2-1111-4000-8000-000000000004', lessonId: 'intro' } as const;
    const resolver = new CompanionContextResolver({ roadmaps: { list: vi.fn(), get: vi.fn() }, catalog: vi.fn(), publicItem: vi.fn(), resolveLesson });

    const result = await resolver.resolveCompanionContexts(actor, [ref], signal);

    expect(resolveLesson).toHaveBeenCalledWith(actor, ref, signal);
    expect(result.contexts[0]).toMatchObject({ title: 'Introduction', providerDisposition: 'LOCAL_ONLY' });
    expect(JSON.stringify(result)).not.toContain('private lesson body');
  });
});
