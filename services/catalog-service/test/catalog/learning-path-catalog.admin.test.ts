import { GUARDS_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { describe, expect, it, vi } from 'vitest';
import { AuthGuard, RoleGuard, ROLES_METADATA_KEY } from '@lms/nestjs-common';
import { ActiveAccountGuard } from '../../src/auth/active-account.guard.js';
import { LearningPathCatalogController } from '../../src/modules/legacy-compat/learning-path-catalog/learning-path-catalog.controller.js';
import { LearningPathCatalogService } from '../../src/modules/legacy-compat/learning-path-catalog/learning-path-catalog.service.js';

const updatedAt = new Date('2026-10-07T12:00:00.000Z');

function storedVersion(overrides: Record<string, unknown> = {}) {
  return {
    id: 'catalog-version-4',
    pathId: 'catalog-path-id',
    version: 4,
    status: 'DRAFT',
    updatedAt,
    publishedAt: null,
    ownerId: 'author-admin',
    title: 'Java backend path',
    titleVi: 'Lộ trình Java backend',
    description: 'A source-backed Java backend learning path.',
    aliases: ['Java server'],
    audience: ['Developers learning Java backend'],
    prerequisites: ['Basic programming'],
    outcomes: ['Explain a Java service boundary'],
    technologyKeys: ['java'],
    composition: {
      selection: { mode: 'INTERVIEW', roleKey: 'java-backend' },
      sections: [{
        key: 'java-core',
        title: 'Java core',
        summary: 'Core concepts needed before building a service.',
        order: 0,
        prerequisites: [],
        modules: [{
          key: 'java-types',
          title: 'Java types',
          summary: 'Understand types before defining service boundaries.',
          order: 0,
          estimatedMinutes: 30,
          prerequisites: [],
          references: [{ packVersionId: 'foundation-version-6', unitKey: 'JAVA_TYPES' }],
          learnMore: [{ title: 'Java Language Basics', uri: 'https://docs.oracle.com/javase/tutorial/java/nutsandbolts/', owner: 'Oracle', version: 'Java Tutorials', accessedAt: '2026-10-07T00:00:00.000Z' }],
          optionalCourses: [],
        }],
      }],
    },
    reviewStatus: 'PENDING',
    reviewedBy: null,
    reviewNote: null,
    reviewContentHash: null,
    contentHash: null,
    lifecycleNotice: null,
    path: { key: 'java-backend' },
    ...overrides,
  };
}

describe('Learning Path catalog Admin reads', () => {
  it('lists drafts and historical revisions with their owner lifecycle state', async () => {
    const prisma = {
      platformLearningPath: {
        findMany: vi.fn(async () => [{
          key: 'java-backend',
          versions: [
            { id: 'catalog-version-4', version: 4, status: 'DRAFT', title: 'Java backend path', updatedAt, publishedAt: null, reviewStatus: 'PENDING', reviewedBy: null, reviewNote: null },
            { id: 'catalog-version-3', version: 3, status: 'WITHDRAWN', title: 'Java backend path', updatedAt, publishedAt: updatedAt, reviewStatus: 'APPROVED', reviewedBy: 'reviewer-admin', reviewNote: 'Outdated source reference' },
          ],
        }]),
      },
    };
    const service = new LearningPathCatalogService(prisma as never);

    const result = await service.listAdmin();

    expect(result).toEqual([{
      key: 'java-backend',
      versions: [
        { id: 'catalog-version-4', version: 4, status: 'DRAFT', title: 'Java backend path', updatedAt: updatedAt.toISOString(), publishedAt: null, reviewStatus: 'PENDING', reviewedBy: null, reviewNote: null },
        { id: 'catalog-version-3', version: 3, status: 'WITHDRAWN', title: 'Java backend path', updatedAt: updatedAt.toISOString(), publishedAt: updatedAt.toISOString(), reviewStatus: 'APPROVED', reviewedBy: 'reviewer-admin', reviewNote: 'Outdated source reference' },
      ],
    }]);
  });

  it('loads only the requested catalog version and preserves its editable content and revision marker', async () => {
    const version = storedVersion();
    const findFirst = vi.fn(async ({ where }: { where: { id: string; path: { key: string } } }) =>
      where.id === 'catalog-version-4' && where.path.key === 'java-backend' ? version : null);
    const service = new LearningPathCatalogService({ platformLearningPathVersion: { findFirst } } as never);

    const result = await service.getAdminVersion('java-backend', 'catalog-version-4');
    const wrongVersion = await service.getAdminVersion('java-backend', 'catalog-version-3');

    expect(findFirst).toHaveBeenNthCalledWith(1, {
      where: { id: 'catalog-version-4', path: { key: 'java-backend' } },
      include: { path: true },
    });
    expect(result).toMatchObject({
      id: 'catalog-version-4',
      key: 'java-backend',
      version: 4,
      status: 'DRAFT',
      updatedAt: updatedAt.toISOString(),
      ownerId: 'author-admin',
      reviewStatus: 'PENDING',
      lifecycleNotice: null,
      selection: { mode: 'INTERVIEW', roleKey: 'java-backend' },
      sections: [{ modules: [{ references: [{ packVersionId: 'foundation-version-6', unitKey: 'JAVA_TYPES' }] }] }],
    });
    expect(wrongVersion).toBeNull();
  });

  it('returns the withdrawal reason on an Admin read of a withdrawn revision', async () => {
    const version = storedVersion({ status: 'WITHDRAWN', lifecycleNotice: 'The linked source changed materially.' });
    const service = new LearningPathCatalogService({
      platformLearningPathVersion: { findFirst: vi.fn().mockResolvedValue(version) },
    } as never);

    await expect(service.getAdminVersion('java-backend', 'catalog-version-4')).resolves.toMatchObject({
      status: 'WITHDRAWN',
      lifecycleNotice: 'The linked source changed materially.',
    });
  });
});

describe('Learning Path catalog Admin route boundary', () => {
  it('protects list and exact-version reads with active-account Admin authorization', () => {
    const methods = ['listAdmin', 'getAdminVersion'] as const;
    const routeInfo = methods.map((method) => {
      const handler = LearningPathCatalogController.prototype[method];
      return {
        method,
        guards: Reflect.getMetadata(GUARDS_METADATA, handler),
        roles: Reflect.getMetadata(ROLES_METADATA_KEY, handler),
        path: Reflect.getMetadata(PATH_METADATA, handler),
      };
    });

    expect(routeInfo).toEqual([
      { method: 'listAdmin', guards: [AuthGuard, ActiveAccountGuard, RoleGuard], roles: ['ADMIN'], path: 'api/admin/learning-path-catalog' },
      { method: 'getAdminVersion', guards: [AuthGuard, ActiveAccountGuard, RoleGuard], roles: ['ADMIN'], path: 'api/admin/learning-path-catalog/:key/versions/:versionId' },
    ]);
  });

  it('retires both catalog creation routes without invoking the legacy write service', async () => {
    const catalog = {
      createDraft: vi.fn(),
      createNextDraft: vi.fn(),
    };
    const controller = new LearningPathCatalogController(catalog as never);
    const response: any = { statusCode: 0, body: null, status(code: number) { this.statusCode = code; return this; }, json(body: unknown) { this.body = body; return body; } };

    await controller.create({ body: { key: 'old-path' }, headers: { 'x-trace-id': 'trace-retired-path' } } as never, response);
    expect(response.statusCode).toBe(410);
    expect(response.body).toMatchObject({ success: false, code: 410, trace_id: 'trace-retired-path' });
    expect(response.body.message).toContain('/admin/roadmaps');
    expect(catalog.createDraft).not.toHaveBeenCalled();

    const nextResponse: any = { statusCode: 0, body: null, status(code: number) { this.statusCode = code; return this; }, json(body: unknown) { this.body = body; return body; } };
    await controller.createNext({ params: { key: 'old-path' }, headers: { 'x-trace-id': 'trace-retired-next' } } as never, nextResponse);
    expect(nextResponse.statusCode).toBe(410);
    expect(nextResponse.body).toMatchObject({ success: false, code: 410, trace_id: 'trace-retired-next' });
    expect(catalog.createNextDraft).not.toHaveBeenCalled();
  });
});
