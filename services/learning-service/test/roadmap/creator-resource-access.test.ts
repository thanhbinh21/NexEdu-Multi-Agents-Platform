import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import {
  CreatorResourceAccessService,
} from '../../src/modules/roadmap-knowledge/roadmap/creator-resource-access.service.js';
import {
  CreatorResourceAccessController,
} from '../../src/modules/roadmap-knowledge/roadmap/creator-resource-access.controller.js';
import { getCourseVersionResourceManifest } from '../../src/infrastructure/clients/course-client.js';
import type { CourseVersionResourceManifest } from '@lms/types';

vi.mock('../../src/infrastructure/clients/course-client.js', () => ({
  getCourseVersionResourceManifest: vi.fn(),
}));

function responseRecorder() {
  const state: { status?: number; body?: any } = {};
  const response: any = {
    locals: {},
    status(code: number) {
      state.status = code;
      return response;
    },
    json(payload: any) {
      state.body = payload;
      return response;
    },
  };
  return { response, state };
}

describe('CreatorResourceAccessService (WP06)', () => {
  let prisma: any;
  let service: CreatorResourceAccessService;
  let controller: CreatorResourceAccessController;

  const sampleManifest: CourseVersionResourceManifest = {
    courseId: 'course-1',
    courseVersionId: '11111111-1111-4111-8111-111111111111',
    versionNumber: 1,
    publicationStatus: 'PUBLISHED',
    publishedAt: '2026-01-01T00:00:00Z',
    slug: 'react-fundamentals',
    priceVnd: 200000,
    saleStatus: 'OPEN',
    servingStatus: 'AVAILABLE',
    discoveryStatus: 'VISIBLE',
    newSelectable: true,
    retainedDeliverable: true,
    selectionReason: null,
    sections: [
      {
        sectionVersionId: '22222222-2222-4222-8222-222222222222',
        lessonVersionIds: [
          '33333333-3333-4333-8333-333333333333',
          '44444444-4444-4444-8444-444444444444',
        ],
      },
    ],
    lessons: [
      {
        lessonVersionId: '33333333-3333-4333-8333-333333333333',
        sectionVersionId: '22222222-2222-4222-8222-222222222222',
        type: 'VIDEO',
        isFree: true,
      },
      {
        lessonVersionId: '44444444-4444-4444-8444-444444444444',
        sectionVersionId: '22222222-2222-4222-8222-222222222222',
        type: 'ARTICLE',
        isFree: false,
      },
    ],
    resources: [
      {
        resourceKey: 'cheatsheet-pdf',
        kind: 'FILE',
        title: 'React Cheatsheet',
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCourseVersionResourceManifest).mockResolvedValue(structuredClone(sampleManifest));

    prisma = {
      enrollment: {
        findMany: vi.fn(async () => []),
      },
    };

    service = new CreatorResourceAccessService(prisma);
    controller = new CreatorResourceAccessController(service);
  });

  describe('Input validation & deduplication', () => {
    it('throws BadRequestException for empty requests', async () => {
      await expect(service.resolveResourceAccess({}, { requests: [] })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws BadRequestException for requests exceeding 50', async () => {
      const huge = Array.from({ length: 51 }, () => ({
        courseId: 'course-1',
        selector: {
          kind: 'LESSON',
          courseVersionId: sampleManifest.courseVersionId,
          lessonVersionId: '33333333-3333-4333-8333-333333333333',
        },
      }));
      await expect(service.resolveResourceAccess({}, { requests: huge })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws BadRequestException for invalid selector format', async () => {
      const invalid = [
        {
          courseId: 'course-1',
          selector: { kind: 'INVALID_KIND', courseVersionId: sampleManifest.courseVersionId },
        },
      ];
      await expect(service.resolveResourceAccess({}, { requests: invalid })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('deduplicates identical requests in batch', async () => {
      const requests = [
        {
          courseId: 'course-1',
          selector: {
            kind: 'LESSON',
            courseVersionId: sampleManifest.courseVersionId,
            lessonVersionId: '33333333-3333-4333-8333-333333333333',
          },
        },
        {
          courseId: 'course-1',
          selector: {
            kind: 'LESSON',
            courseVersionId: sampleManifest.courseVersionId,
            lessonVersionId: '33333333-3333-4333-8333-333333333333',
          },
        },
      ];
      const results = await service.resolveResourceAccess({}, { requests });
      expect(results).toHaveLength(1);
    });
  });

  describe('Access resolution matrix (§7.1)', () => {
    it('Guest + Free lesson -> READ_FREE', async () => {
      const results = await service.resolveResourceAccess(
        {},
        [
          {
            courseId: 'course-1',
            selector: {
              kind: 'LESSON',
              courseVersionId: sampleManifest.courseVersionId,
              lessonVersionId: '33333333-3333-4333-8333-333333333333',
            },
          },
        ],
      );

      expect(results).toHaveLength(1);
      expect(results[0]).toMatchObject({
        courseId: 'course-1',
        access: 'FREE',
        availability: 'AVAILABLE',
        action: 'READ_FREE',
        href: `/courses/react-fundamentals/resources/${sampleManifest.courseVersionId}?lessonId=33333333-3333-4333-8333-333333333333`,
      });
    });

    it('does not create a public delivery URL for a withdrawn free CourseVersion', async () => {
      vi.mocked(getCourseVersionResourceManifest).mockResolvedValueOnce({
        ...structuredClone(sampleManifest),
        publicationStatus: 'WITHDRAWN',
      });

      const results = await service.resolveResourceAccess({}, [{
        courseId: 'course-1',
        selector: {
          kind: 'LESSON',
          courseVersionId: sampleManifest.courseVersionId,
          lessonVersionId: '33333333-3333-4333-8333-333333333333',
        },
      }]);

      expect(results[0]).toMatchObject({
        access: 'FREE',
        availability: 'WITHDRAWN',
        reasonCode: 'WITHDRAWN',
        action: 'NONE',
        href: null,
      });
    });

    it('Guest + Paid lesson -> LOGIN', async () => {
      const results = await service.resolveResourceAccess(
        {},
        [
          {
            courseId: 'course-1',
            selector: {
              kind: 'LESSON',
              courseVersionId: sampleManifest.courseVersionId,
              lessonVersionId: '44444444-4444-4444-8444-444444444444',
            },
          },
        ],
      );

      expect(results[0]).toMatchObject({
        courseId: 'course-1',
        access: 'GUEST',
        availability: 'AVAILABLE',
        action: 'LOGIN',
        href: '/login?redirect=%2Fcourses%2Freact-fundamentals',
      });
    });

    it('Logged in + No enrollment + Paid lesson -> PURCHASE', async () => {
      const results = await service.resolveResourceAccess(
        { userId: 'user-1' },
        [
          {
            courseId: 'course-1',
            selector: {
              kind: 'LESSON',
              courseVersionId: sampleManifest.courseVersionId,
              lessonVersionId: '44444444-4444-4444-8444-444444444444',
            },
          },
        ],
      );

      expect(results[0]).toMatchObject({
        courseId: 'course-1',
        access: 'NOT_ENROLLED',
        availability: 'AVAILABLE',
        action: 'PURCHASE',
        href: '/courses/react-fundamentals?checkout=1&versionId=11111111-1111-4111-8111-111111111111',
      });
    });

    it('Logged in + No enrollment + Paid lesson + Sale STOPPED -> SALE_STOPPED & action NONE', async () => {
      vi.mocked(getCourseVersionResourceManifest).mockResolvedValueOnce({
        ...sampleManifest,
        saleStatus: 'STOPPED',
      });

      const results = await service.resolveResourceAccess(
        { userId: 'user-1' },
        [
          {
            courseId: 'course-1',
            selector: {
              kind: 'LESSON',
              courseVersionId: sampleManifest.courseVersionId,
              lessonVersionId: '44444444-4444-4444-8444-444444444444',
            },
          },
        ],
      );

      expect(results[0]).toMatchObject({
        access: 'NOT_ENROLLED',
        availability: 'SALE_STOPPED',
        action: 'NONE',
        reasonCode: 'SALE_STOPPED',
      });
    });

    it('Logged in + Active enrollment (exact pinned version) -> OPEN even if sale is STOPPED', async () => {
      vi.mocked(getCourseVersionResourceManifest).mockResolvedValueOnce({
        ...sampleManifest,
        saleStatus: 'STOPPED',
        retainedDeliverable: true,
      });

      prisma.enrollment.findMany.mockResolvedValueOnce([
        {
          id: 'enr-1',
          courseId: 'course-1',
          courseVersionId: sampleManifest.courseVersionId,
          revokedAt: null,
        },
      ]);

      const results = await service.resolveResourceAccess(
        { userId: 'user-1' },
        [
          {
            courseId: 'course-1',
            selector: {
              kind: 'LESSON',
              courseVersionId: sampleManifest.courseVersionId,
              lessonVersionId: '44444444-4444-4444-8444-444444444444',
            },
          },
        ],
      );

      expect(results[0]).toMatchObject({
        access: 'ACTIVE',
        availability: 'AVAILABLE',
        action: 'OPEN',
        href: '/learn/course-1/lesson/44444444-4444-4444-8444-444444444444',
      });
    });

    it('Logged in + Serving UNAVAILABLE -> SERVING_UNAVAILABLE & action NONE', async () => {
      vi.mocked(getCourseVersionResourceManifest).mockResolvedValueOnce({
        ...sampleManifest,
        servingStatus: 'UNAVAILABLE',
      });

      prisma.enrollment.findMany.mockResolvedValueOnce([
        {
          id: 'enr-1',
          courseId: 'course-1',
          courseVersionId: sampleManifest.courseVersionId,
          revokedAt: null,
        },
      ]);

      const results = await service.resolveResourceAccess(
        { userId: 'user-1' },
        [
          {
            courseId: 'course-1',
            selector: {
              kind: 'LESSON',
              courseVersionId: sampleManifest.courseVersionId,
              lessonVersionId: '44444444-4444-4444-8444-444444444444',
            },
          },
        ],
      );

      expect(results[0]).toMatchObject({
        access: 'ACTIVE',
        availability: 'SERVING_UNAVAILABLE',
        action: 'NONE',
        reasonCode: 'SERVING_UNAVAILABLE',
      });
    });

    it('keeps a free current lesson on its exact version when the learner owns an older pin', async () => {
      const ownedVersionId = '99999999-9999-4999-8999-999999999999';
      prisma.enrollment.findMany.mockResolvedValueOnce([
        { id: 'enr-1', courseId: 'course-1', courseVersionId: ownedVersionId, revokedAt: null },
      ]);
      vi.mocked(getCourseVersionResourceManifest).mockImplementation(async (versionId) => ({
        ...sampleManifest,
        courseVersionId: versionId,
        versionNumber: versionId === ownedVersionId ? 1 : 2,
      }));

      const results = await service.resolveResourceAccess(
        { userId: 'user-1' },
        [{
          courseId: 'course-1',
          selector: {
            kind: 'LESSON',
            courseVersionId: sampleManifest.courseVersionId,
            lessonVersionId: '33333333-3333-4333-8333-333333333333',
          },
        }],
      );

      expect(results[0]).toMatchObject({
        access: 'FREE',
        enrolledVersionId: ownedVersionId,
        action: 'READ_FREE',
        href: '/courses/react-fundamentals/resources/11111111-1111-4111-8111-111111111111?lessonId=33333333-3333-4333-8333-333333333333',
      });
    });

    it('Logged in + Old version purchaser (VERSION_MISMATCH) -> OPEN_PINNED_VERSION when deliverable', async () => {
      const oldVersionId = '99999999-9999-4999-8999-999999999999';
      prisma.enrollment.findMany.mockResolvedValueOnce([
        {
          id: 'enr-1',
          courseId: 'course-1',
          courseVersionId: oldVersionId,
          revokedAt: null,
        },
      ]);

      // Mock manifest for current version
      vi.mocked(getCourseVersionResourceManifest).mockImplementation(async (vId) => {
        if (vId === sampleManifest.courseVersionId) {
          return sampleManifest;
        }
        if (vId === oldVersionId) {
          return {
            ...sampleManifest,
            courseVersionId: oldVersionId,
            versionNumber: 1,
            retainedDeliverable: true,
            servingStatus: 'AVAILABLE',
          };
        }
        return null;
      });

      const results = await service.resolveResourceAccess(
        { userId: 'user-1' },
        [
          {
            courseId: 'course-1',
            selector: {
              kind: 'LESSON',
              courseVersionId: sampleManifest.courseVersionId,
              lessonVersionId: '44444444-4444-4444-8444-444444444444',
            },
          },
        ],
      );

      expect(results[0]).toMatchObject({
        access: 'VERSION_MISMATCH',
        enrolledVersionId: oldVersionId,
        action: 'OPEN_PINNED_VERSION',
        reasonCode: 'PINNED_VERSION_DELIVERABLE',
        href: `/learn/course-1?versionId=${oldVersionId}`,
      });
    });

    it('Logged in + Revoked enrollment -> CONTACT_SUPPORT', async () => {
      prisma.enrollment.findMany.mockResolvedValueOnce([
        {
          id: 'enr-1',
          courseId: 'course-1',
          courseVersionId: sampleManifest.courseVersionId,
          revokedAt: new Date(),
        },
      ]);

      const results = await service.resolveResourceAccess(
        { userId: 'user-1' },
        [
          {
            courseId: 'course-1',
            selector: {
              kind: 'LESSON',
              courseVersionId: sampleManifest.courseVersionId,
              lessonVersionId: '44444444-4444-4444-8444-444444444444',
            },
          },
        ],
      );

      expect(results[0]).toMatchObject({
        access: 'REVOKED',
        action: 'CONTACT_SUPPORT',
        reasonCode: 'ENROLLMENT_REVOKED',
        href: '/support',
      });
    });

    it('Course manifest outage -> UNVERIFIED & RETRY', async () => {
      vi.mocked(getCourseVersionResourceManifest).mockRejectedValueOnce(
        new Error('Manifest service timeout'),
      );

      const results = await service.resolveResourceAccess(
        { userId: 'user-1' },
        [
          {
            courseId: 'course-1',
            selector: {
              kind: 'LESSON',
              courseVersionId: sampleManifest.courseVersionId,
              lessonVersionId: '44444444-4444-4444-8444-444444444444',
            },
          },
        ],
      );

      expect(results[0]).toMatchObject({
        access: 'UNVERIFIED',
        availability: 'UNVERIFIED',
        action: 'RETRY',
        reasonCode: 'COURSE_MANIFEST_UNAVAILABLE',
      });
    });

    it('Selector not found in manifest -> UNVERIFIED & NONE', async () => {
      const results = await service.resolveResourceAccess(
        {},
        [
          {
            courseId: 'course-1',
            selector: {
              kind: 'LESSON',
              courseVersionId: sampleManifest.courseVersionId,
              lessonVersionId: '00000000-0000-4000-8000-000000000000',
            },
          },
        ],
      );

      expect(results[0]).toMatchObject({
        access: 'UNVERIFIED',
        availability: 'HISTORICAL_UNAVAILABLE',
        action: 'NONE',
        reasonCode: 'SELECTOR_NOT_FOUND',
      });
    });
  });

  describe('CreatorResourceAccessController', () => {
    it('returns 200 with resolved views array', async () => {
      const { response, state } = responseRecorder();
      const req: any = {
        headers: { 'x-trace-id': 'trace-resolve', 'x-user-id': 'user-1' },
        body: {
          requests: [
            {
              courseId: 'course-1',
              selector: {
                kind: 'LESSON',
                courseVersionId: sampleManifest.courseVersionId,
                lessonVersionId: '33333333-3333-4333-8333-333333333333',
              },
            },
          ],
        },
      };

      await controller.resolveAccess(req, response, req.body);
      expect(state.status).toBe(200);
      expect(state.body.success).toBe(true);
      expect(state.body.data).toHaveLength(1);
      expect(state.body.data[0].action).toBe('READ_FREE');
    });

    it('returns 400 for bad request envelope', async () => {
      const { response, state } = responseRecorder();
      const req: any = {
        headers: { 'x-trace-id': 'trace-bad' },
        body: { requests: 'not-an-array' },
      };

      await controller.resolveAccess(req, response, req.body);
      expect(state.status).toBe(400);
      expect(state.body.success).toBe(false);
      expect(state.body.message).toContain('Requests must be an array');
    });
  });
});
