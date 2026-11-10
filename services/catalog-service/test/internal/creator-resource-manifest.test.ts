import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InternalController } from '../../src/internal/internal.controller.js';
import { InternalCourseQueryService } from '../../src/modules/internal/application/internal-course-query.service.js';
import { InternalModule } from '../../src/internal/internal.module.js';
import { MODULE_METADATA } from '@nestjs/common/constants';

const auth = vi.hoisted(() => ({ checkCreatorMutationEligibility: vi.fn() }));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => auth);
const log = vi.hoisted(() => ({ warn: vi.fn(), error: vi.fn() }));
vi.mock('@lms/logger', () => ({ logger: log }));

function responseMock() {
  const response: any = { status: vi.fn(), json: vi.fn() };
  response.status.mockReturnValue(response);
  return response;
}

function versionFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: 'version-2',
    courseId: 'course-1',
    versionNumber: 2,
    status: 'PUBLISHED',
    title: 'Bounded retries',
    price: 1200,
    creatorContent: {
      schemaVersion: 1,
      format: 'SINGLE_VIDEO',
      primaryLessonKey: 'lesson:primary',
      tips: ['private paid tip'],
      resources: [{
        key: 'resource-1', title: 'Practice file', kind: 'FILE', description: 'Download from https://private.example/file',
        mediaAssetId: '11111111-1111-4111-8111-111111111111',
      }, { key: 'resource-2', title: 'Reference', kind: 'LINK', uri: 'https://private.example/reference?source=creator' }],
      sources: [],
      support: { mode: 'NONE' },
    },
    course: {
      id: 'course-1', slug: 'bounded-retries', title: 'Bounded retries', instructorId: 'creator-1', status: 'PUBLISHED',
      saleStatus: 'OPEN', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE',
    },
    ...overrides,
  };
}

function internalController(prisma: unknown) {
  return new InternalController(prisma as never, new InternalCourseQueryService(prisma as never, {} as never), undefined as never, undefined as never, undefined as never, undefined as never);
}

describe('Course Creator resource manifest projection', () => {
  beforeEach(() => vi.clearAllMocks());

  it('registers the Course query owner in InternalModule', () => {
    expect(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, InternalModule)).toContain(InternalCourseQueryService);
    expect(Reflect.getMetadata('design:paramtypes', InternalController)[1]).toBe(InternalCourseQueryService);
  });

  it('returns exact current metadata without tips, URLs, or media asset identifiers', async () => {
    auth.checkCreatorMutationEligibility.mockResolvedValue({ allowed: true });
    const prisma = { courseVersion: { findFirst: vi.fn().mockResolvedValue(versionFixture()) } };
    const res = responseMock();

    await internalController(prisma).getCreatorResourceManifest({
      headers: { 'x-trace-id': 'trace-manifest' }, params: { id: 'course-1', versionId: 'version-2' },
    } as any, res);

    const payload = res.json.mock.calls[0][0];
    expect(payload).toMatchObject({
      success: true,
      data: {
        courseId: 'course-1', slug: 'bounded-retries', title: 'Bounded retries',
        courseVersionId: 'version-2', versionNumber: 2, publicationStatus: 'PUBLISHED',
        saleStatus: 'OPEN', price: 1200, access: 'ENROLLMENT_REQUIRED', newSelectable: true,
        retainedDeliverable: true,
        resources: [
          { resourceKey: 'resource-1', kind: 'FILE', title: 'Practice file', summary: 'Download from' },
          { resourceKey: 'resource-2', kind: 'LINK', title: 'Reference', summary: null },
        ],
      },
    });
    expect(JSON.stringify(payload)).not.toContain('private paid tip');
    expect(JSON.stringify(payload)).not.toContain('private.example');
    expect(JSON.stringify(payload)).not.toContain('11111111-1111-4111-8111-111111111111');
    expect(auth.checkCreatorMutationEligibility).toHaveBeenCalledWith('creator-1', 'CREATOR', 'trace-manifest');
  });

  it('keeps a retired version deliverable for pinned learners without current Creator eligibility', async () => {
    const version = versionFixture({ status: 'RETIRED', course: {
      id: 'course-1', slug: 'bounded-retries', title: 'Bounded retries', instructorId: 'creator-1', status: 'ARCHIVED',
      saleStatus: 'STOPPED', discoveryStatus: 'REMOVED', servingStatus: 'AVAILABLE',
    } });
    const prisma = { courseVersion: { findFirst: vi.fn().mockResolvedValue(version) } };
    const res = responseMock();

    await internalController(prisma).getCreatorResourceManifest({
      headers: {}, params: { id: 'course-1', versionId: 'version-2' },
    } as any, res);

    expect(res.json.mock.calls[0][0]).toMatchObject({
      success: true,
      data: { publicationStatus: 'RETIRED', saleStatus: 'STOPPED', newSelectable: false, retainedDeliverable: true },
    });
    expect(auth.checkCreatorMutationEligibility).not.toHaveBeenCalled();
  });

  it('fails closed on an unknown Course sale status', async () => {
    const prisma = { courseVersion: { findFirst: vi.fn().mockResolvedValue(versionFixture({
      course: { ...versionFixture().course, saleStatus: 'PAUSED' },
    })) } };
    const res = responseMock();

    await internalController(prisma).getCreatorResourceManifest({
      headers: {}, params: { id: 'course-1', versionId: 'version-2' },
    } as any, res);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json.mock.calls[0][0]).toMatchObject({ success: false, code: 503, data: null });
  });

  it('reports legacy versions without a Creator bundle as unsupported', async () => {
    const prisma = { courseVersion: { findFirst: vi.fn().mockResolvedValue(versionFixture({ creatorContent: null })) } };
    const res = responseMock();

    await internalController(prisma).getCreatorResourceManifest({
      headers: {}, params: { id: 'course-1', versionId: 'version-2' },
    } as any, res);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json.mock.calls[0][0]).toMatchObject({ success: false, code: 409, data: null });
    expect(JSON.stringify(res.json.mock.calls[0][0])).not.toContain('private paid tip');
  });

  it('fails closed on an unrecognized serving status', async () => {
    const prisma = { courseVersion: { findFirst: vi.fn().mockResolvedValue(versionFixture({
      course: { ...versionFixture().course, servingStatus: 'QUARANTINED' },
    })) } };
    const res = responseMock();

    await internalController(prisma).getCreatorResourceManifest({
      headers: {}, params: { id: 'course-1', versionId: 'version-2' },
    } as any, res);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json.mock.calls[0][0]).toMatchObject({ success: false, code: 503, data: null });
  });

  it('fails closed when the version price is missing', async () => {
    const prisma = { courseVersion: { findFirst: vi.fn().mockResolvedValue(versionFixture({ price: null })) } };
    const res = responseMock();

    await internalController(prisma).getCreatorResourceManifest({
      headers: {}, params: { id: 'course-1', versionId: 'version-2' },
    } as any, res);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json.mock.calls[0][0]).toMatchObject({ success: false, code: 503, data: null });
  });
});
