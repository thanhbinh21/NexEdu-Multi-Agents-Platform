import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { learningPathCatalogInputSchema } from '../../src/modules/legacy-compat/learning-path-catalog/learning-path-catalog.validation.js';
import { LearningPathCatalogService } from '../../src/modules/legacy-compat/learning-path-catalog/learning-path-catalog.service.js';

describe('Learning Path catalog publication', () => {
  it('resolves a deterministic owner snapshot by exact version ID and strips withdrawn module references', async () => {
    const published = {
      id: 'path-version-1', version: 1, status: 'PUBLISHED', contentHash: 'published-hash', lifecycleNotice: null,
      title: 'Java Backend', composition: { selection: { mode: 'INTERVIEW', roleKey: 'java-backend' }, sections: [
        { key: 'b', title: 'Second', summary: 'Second module summary', order: 1, prerequisites: [], modules: [{ key: 'unit-b', title: 'Unit B', summary: 'Unit B summary', order: 1, estimatedMinutes: 30, prerequisites: [], learnMore: [], optionalCourses: [], references: [{ packVersionId: 'pack-v2', unitId: 'unit-2', unitKey: 'B' }] }] },
        { key: 'a', title: 'First', summary: 'First module summary', order: 0, prerequisites: [], modules: [{ key: 'unit-a', title: 'Unit A', summary: 'Unit A summary', order: 0, estimatedMinutes: 30, prerequisites: [], learnMore: [], optionalCourses: [], references: [{ packVersionId: 'pack-v1', unitId: 'unit-1', unitKey: 'A' }] }] },
      ] },
      path: { key: 'java-backend' }, replacementVersion: null, publishedAt: new Date('2026-10-07T00:00:00.000Z'),
    };
    const prisma = {
      platformLearningPathVersion: { findUnique: vi.fn(async () => published) },
      goalLearningPackVersion: { findMany: vi.fn(async () => [
        { id: 'pack-v1', version: 1, status: 'PUBLISHED', withdrawalReason: null, replacementVersion: null, pack: { key: 'PACK_A' }, units: [{ id: 'unit-1', key: 'A' }] },
        { id: 'pack-v2', version: 1, status: 'PUBLISHED', withdrawalReason: null, replacementVersion: null, pack: { key: 'PACK_B' }, units: [{ id: 'unit-2', key: 'B' }] },
      ]) },
    };
    const service = new LearningPathCatalogService(prisma as never);

    const snapshot = await service.getSelectionSnapshot('path-version-1');

    expect(snapshot).toMatchObject({
      schemaVersion: 1, catalogVersionId: 'path-version-1', catalogKey: 'java-backend', catalogVersion: 1,
      mode: 'INTERVIEW', roleKey: 'java-backend', compositionHash: 'published-hash', status: 'PUBLISHED',
      modules: [{ key: 'unit-a' }, { key: 'unit-b' }],
    });
    prisma.platformLearningPathVersion.findUnique.mockResolvedValue({ ...published, status: 'WITHDRAWN', lifecycleNotice: 'Correction requested.' });
    const withdrawn = await service.getSelectionSnapshot('path-version-1');
    expect(withdrawn).toMatchObject({ status: 'WITHDRAWN', notice: 'Correction requested.', modules: [] });
  });

  it('rejects withdrawing a version with itself as its replacement without writing', async () => {
    const updatedAt = new Date('2026-10-07T00:00:00.000Z');
    const current = { id: 'path-version-1', pathId: 'path-id', version: 1, status: 'PUBLISHED', updatedAt };
    const tx = { platformLearningPathVersion: {
      findFirst: vi.fn(async () => current), updateMany: vi.fn(),
    } };
    const service = new LearningPathCatalogService({ $transaction: async (work: (client: typeof tx) => unknown) => work(tx) } as never);
    await expect(service.withdrawVersion('java-backend', current.id, updatedAt.toISOString(), 'Development lifecycle regression', 1))
      .rejects.toMatchObject({ code: 'INVALID' });
    expect(tx.platformLearningPathVersion.updateMany).not.toHaveBeenCalled();
  });

  it('returns a recoverable publication conflict for a concurrent Serializable transaction', async () => {
    const service = new LearningPathCatalogService({ $transaction: vi.fn(async () => { throw { code: 'P2034' }; }) } as never);
    await expect(service.publishDraft('java-backend', 'path-version-1', '2026-10-07T00:00:00.000Z'))
      .rejects.toMatchObject({ code: 'PUBLISH_CONFLICT' });
  });

  it('preserves the draft author as immutable owner when a different admin publishes', async () => {
    const updatedAt = new Date('2026-10-07T00:00:00.000Z');
    const input = learningPathCatalogInputSchema.parse({
      key: 'java-backend',
      title: 'Java Backend',
      titleVi: null,
      description: 'A concise Java backend learning path.',
      audience: ['Developers learning Java backend fundamentals'],
      outcomes: ['Build a small Java API'],
      sections: [{
        key: 'java-core',
        title: 'Java Core',
        summary: 'Learn the core language concepts needed before building an API.',
        order: 0,
        prerequisites: [],
        modules: [{
          key: 'java-basics',
          title: 'Java basics',
          summary: 'Understand Java types, control flow, and object boundaries.',
          order: 0,
          estimatedMinutes: 45,
          prerequisites: [],
          references: [],
          learnMore: [],
          optionalCourses: [],
        }],
      }],
    });
    const draft = {
      id: 'path-version-1',
      pathId: 'path-id',
      ownerId: 'author-account',
      version: 1,
      updatedAt,
      status: 'DRAFT',
      title: input.title,
      titleVi: input.titleVi ?? null,
      description: input.description,
      aliases: input.aliases,
      audience: input.audience,
      prerequisites: input.prerequisites,
      outcomes: input.outcomes,
      technologyKeys: input.technologyKeys,
      composition: { sections: input.sections },
      reviewStatus: 'APPROVED',
      reviewContentHash: createHash('sha256').update(JSON.stringify(input)).digest('hex'),
      publishedAt: null,
      lifecycleNotice: null,
      replacementVersion: null,
      path: { key: input.key },
    };
    const current = structuredClone(draft);
    const updateMany = vi.fn(async ({ where, data }: { where: { id?: string; status?: string }; data: Record<string, unknown> }) => {
      if (where.id === draft.id && where.status === 'DRAFT') {
        Object.assign(current, data);
        return { count: 1 };
      }
      return { count: 0 };
    });
    const tx = {
      platformLearningPathVersion: {
        findFirst: vi.fn(async () => draft),
        updateMany,
        findUniqueOrThrow: vi.fn(async () => structuredClone(current)),
      },
      goalLearningPackVersion: { findMany: vi.fn(async () => []) },
      courseVersion: { findMany: vi.fn(async () => []) },
    };
    const prisma = { $transaction: vi.fn(async (work: (client: typeof tx) => unknown) => work(tx)) };
    const service = new LearningPathCatalogService(prisma as never);

    const result = await service.publishDraft(input.key, draft.id, updatedAt.toISOString());

    expect(result.status).toBe('PUBLISHED');
    expect(current.ownerId).toBe('author-account');
    expect(updateMany.mock.calls[0]?.[0].data).not.toHaveProperty('ownerId');
  });
});
