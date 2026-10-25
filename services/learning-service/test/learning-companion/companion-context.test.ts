import { describe, expect, it, vi } from 'vitest';
import { CompanionContextResolver } from '../../src/learning-companion/companion-context.js';
import type { TaskActor } from '../../src/learning-operator/operator-task.service.js';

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

    expect(result.contexts[0]).toMatchObject({ providerDisposition: 'LOCAL_ONLY', omittedFields: expect.arrayContaining(['private placements', 'notes', 'URLs', 'progress']) });
    expect(JSON.stringify(result)).not.toContain('secret private title');
    expect(JSON.stringify(result)).not.toContain('private.example.test');
    expect(JSON.stringify(result)).not.toContain('private learner note');
    expect(result.contexts[0]?.freshness.roadmapRevision).toBe(4);
  });

  it('follows current published catalog IDs and marks the public lane local-only', async () => {
    const catalog = vi.fn().mockResolvedValue({ dataset: {
      items: [{ id: 'new-course-owned-id', title: 'Current Java Basics', summary: 'Current published summary', content: { sourceIds: ['source-1'] } }],
      roadmaps: [{ id: 'roadmap-1', slug: 'java', kind: 'ROLE_BASED', title: 'Java', status: 'SUPPORTED', placements: [{ itemId: 'new-course-owned-id' }] }],
    } });
    const publicItem = vi.fn().mockResolvedValue({ item: { id: 'new-course-owned-id', title: 'Current Java Basics', summary: 'Current published summary', content: { sourceIds: ['source-1'] } }, sources: [], resources: [], resourceMappings: [] });
    const resolver = new CompanionContextResolver({ roadmaps: { list: vi.fn(), get: vi.fn() }, catalog, publicItem });

    const result = await resolver.resolveCompanionContexts(actor, [{ kind: 'ITEM', id: 'new-course-owned-id' }], signal);

    expect(result).toMatchObject({ contexts: [{ title: 'Current Java Basics', providerDisposition: 'LOCAL_ONLY' }], rejected: [] });
    expect(catalog).toHaveBeenCalledTimes(1);
    expect(publicItem).toHaveBeenCalledWith('new-course-owned-id', signal);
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
    await expect(resolver.buildCompanionContextProjection(actor, [ref], expected, signal))
      .rejects.toMatchObject({ code: 'PROVIDER_POLICY_REQUIRED', status: 403 });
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
