import { describe, expect, it, vi } from 'vitest';
import { CompanionContextResolver } from '../../src/modules/agent-owner/companion/companion-context.js';
import type { TaskActor } from '../../src/modules/agent-owner/operator/operator-task.service.js';

const actor: TaskActor = { userId: 'b4b1a1a2-1111-4000-8000-000000000001', userRole: 'learner', traceId: 'trace-1' };
const signal = new AbortController().signal;

describe('Companion context resolver', () => {
  it('excludes private roadmap placements, notes, and URLs from the local preview projection', async () => {
    const getRoadmap = vi.fn().mockResolvedValue({
      id: 'b4b1a1a2-1111-4000-8000-000000000002', title: 'My Backend Plan', status: 'ACTIVE', revision: 4,
      document: { placements: [
        { id: 'public-place', ref: { kind: 'CANONICAL', itemId: 'new-catalog-item' } },
        { id: 'private-place', ref: { kind: 'PRIVATE', privateItemId: 'private-item' } },
      ], privateItems: [{ id: 'private-item', title: 'secret private title', url: 'https://private.example.test' }] },
      progress: { notes: { 'private-place': 'private learner note' }, statuses: { 'private-place': 'DONE' } },
    });
    const resolver = new CompanionContextResolver({
      roadmaps: { list: vi.fn(), get: getRoadmap },
      catalog: vi.fn(), publicItem: vi.fn(),
    });

    const result = await resolver.resolveCompanionContexts(actor, [{ kind: 'MY_ROADMAP', id: 'b4b1a1a2-1111-4000-8000-000000000002' }], signal);

    expect(result.contexts[0]).toMatchObject({ providerDisposition: 'ELIGIBLE', omittedFields: expect.arrayContaining(['private placements', 'notes', 'URLs', 'progress']) });
    expect(JSON.stringify(result)).not.toContain('secret private title');
    expect(JSON.stringify(result)).not.toContain('private.example.test');
    expect(JSON.stringify(result)).not.toContain('private learner note');
    expect(result.contexts[0]?.freshness.roadmapRevision).toBe(4);
  });

  it('sends only public canonical Items and public relationships in a My Roadmap provider passage', async () => {
    const roadmapId = 'b4b1a1a2-1111-4000-8000-000000000002';
    const privateItemId = 'b4b1a1a2-1111-4000-8000-000000000009';
    const privatePlacementId = `private.${privateItemId}`;
    const publicItems = [
      { id: 'item.sql', title: 'SQL', summary: 'Relational query basics', content: { sourceIds: [] } },
      { id: 'item.docker', title: 'Docker', summary: 'Container fundamentals', content: { sourceIds: [] } },
    ];
    const getRoadmap = vi.fn().mockResolvedValue({
      id: roadmapId, title: 'Backend plan', status: 'ACTIVE', revision: 4,
      document: {
        planNote: 'private plan note',
        groups: [{ id: 'local-group', title: 'Backend basics', order: 0 }],
        placements: [
          { id: 'public.sql', ref: { kind: 'CANONICAL', itemId: 'item.sql' }, groupId: 'local-group', order: 0 },
          { id: privatePlacementId, ref: { kind: 'PRIVATE', privateItemId }, groupId: 'local-group', order: 1 },
          { id: 'public.docker', ref: { kind: 'CANONICAL', itemId: 'item.docker' }, groupId: 'local-group', order: 2 },
        ],
        relations: [
          { id: 'local-edge-public', type: 'PREREQUISITE', fromPlacementId: 'public.sql', toPlacementId: 'public.docker', reason: 'private edge note' },
          { id: 'local-edge-private', type: 'PREREQUISITE', fromPlacementId: privatePlacementId, toPlacementId: 'public.docker', reason: 'private edge note' },
        ],
        branches: [], choiceSets: [],
        privateItems: [{ id: privateItemId, title: 'Private project', description: 'private description', link: { kind: 'EXTERNAL', url: 'https://private.example.test' } }],
      },
    });
    const resolver = new CompanionContextResolver({
      roadmaps: { list: vi.fn(), get: getRoadmap },
      catalog: vi.fn().mockResolvedValue({ dataset: { items: publicItems, roadmaps: [{ id: 'roadmap.public', kind: 'ROLE_BASED', status: 'SUPPORTED', placements: publicItems.map((item, order) => ({ id: `catalog.${order}`, itemId: item.id, groupId: 'public', order })) }] } }),
      publicItem: vi.fn(),
    });
    const ref = { kind: 'MY_ROADMAP' as const, id: roadmapId };
    const context = await resolver.resolveCompanionContexts(actor, [ref], signal);
    const projection = await resolver.buildCompanionContextProjection(actor, [ref], [{
      ref, contentHash: context.contexts[0]!.freshness.contentHash, roadmapRevision: context.contexts[0]!.freshness.roadmapRevision,
    }], signal);
    expect(projection.passages).toHaveLength(1);
    expect(projection.passages[0]?.text).toContain('SQL');
    expect(projection.passages[0]?.text).toContain('Docker');
    expect(projection.passages[0]?.text).toContain('SQL là môn tiên quyết cần học trước Docker');
    for (const privateValue of [roadmapId, privateItemId, privatePlacementId, 'public.sql', 'public.docker', 'local-edge-public', 'local-edge-private', 'private plan note', 'private edge note', 'Private project', 'private description', 'private.example.test']) {
      expect(JSON.stringify(projection.passages)).not.toContain(privateValue);
    }
    expect(projection.passages[0]?.sourceIds).toEqual(['item.sql', 'item.docker']);
    expect(projection.passages[0]?.target.itemId).toBe('item.sql');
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
