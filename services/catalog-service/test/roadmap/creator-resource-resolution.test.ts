import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CreatorResourceResolver,
  CreatorResourceResolverError,
  sanitizeArticlePreview,
} from '../../src/modules/editorial-mapping/application/creator-resource-resolver.js';
import { CreatorResourceController } from '../../src/modules/editorial-mapping/api/creator-resource.controller.js';
import { checkCreatorMutationEligibility } from '../../src/infrastructure/clients/auth-client.js';

vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(),
  fetchPublicCreators: vi.fn(async () => ({ available: true, creatorIds: [] })),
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

describe('Creator Resource Resolution & Public Projections (WP05)', () => {
  let prisma: any;
  let resolver: CreatorResourceResolver;
  let roadmapService: any;
  let controller: CreatorResourceController;

  const sampleVersion = {
    id: '11111111-1111-4111-8111-111111111111',
    courseId: 'course-1',
    title: 'React Fundamentals',
    versionNumber: 1,
    status: 'PUBLISHED',
    price: 200000,
    publishedAt: new Date('2026-01-01T00:00:00Z'),
    course: {
      id: 'course-1',
      slug: 'react-fundamentals',
      title: 'React Fundamentals',
      level: 'BEGINNER',
      language: 'vi',
      instructorId: 'creator-1',
      status: 'PUBLISHED',
      discoveryStatus: 'VISIBLE',
      saleStatus: 'OPEN',
      servingStatus: 'AVAILABLE',
    },
    sections: [
      {
        id: '22222222-2222-4222-8222-222222222222',
        title: 'Hooks Section',
        order: 1,
        lessons: [
          {
            id: '33333333-3333-4333-8333-333333333333',
            title: 'useState Deep Dive',
            type: 'VIDEO',
            isFree: true,
            content: null,
            order: 1,
          },
          {
            id: '44444444-4444-4444-8444-444444444444',
            title: 'Advanced useEffect Guide',
            type: 'ARTICLE',
            isFree: false,
            content: '# Advanced useEffect\nThis is paid content.<script>alert("hack")</script>',
            order: 2,
          },
        ],
      },
    ],
    creatorContent: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(checkCreatorMutationEligibility).mockResolvedValue({ allowed: true, statusCode: 200 } as any);

    prisma = {
      courseVersion: {
        findUnique: vi.fn(async () => structuredClone(sampleVersion)),
        findFirst: vi.fn(async () => ({ id: sampleVersion.id })),
      },
      instructorProfile: {
        findUnique: vi.fn(async () => ({ displayName: 'Nguyen Van Creator' })),
      },
      lessonTranscript: {
        findMany: vi.fn(async () => []),
      },
    };

    resolver = new CreatorResourceResolver(prisma);

    roadmapService = {
      getInternalSnapshot: vi.fn(async () => ({
        dataset: {
          resources: [
            {
              id: 'creator-resource.free-lesson',
              sourceId: 'creator-source.free-lesson',
              access: 'PREMIUM',
              premiumSelector: {
                kind: 'LESSON',
                courseVersionId: '11111111-1111-4111-8111-111111111111',
                lessonVersionId: '33333333-3333-4333-8333-333333333333',
              },
            },
            {
              id: 'creator-resource.paid-lesson',
              sourceId: 'creator-source.paid-lesson',
              access: 'PREMIUM',
              premiumSelector: {
                kind: 'LESSON',
                courseVersionId: '11111111-1111-4111-8111-111111111111',
                lessonVersionId: '44444444-4444-4444-8444-444444444444',
              },
            },
            {
              id: 'creator-resource.orphan',
              sourceId: 'creator-source.orphan',
              access: 'PREMIUM',
              premiumSelector: {
                kind: 'LESSON',
                courseVersionId: '11111111-1111-4111-8111-111111111111',
                lessonVersionId: '33333333-3333-4333-8333-333333333333',
              },
            },
          ],
          sources: [
            {
              id: 'creator-source.free-lesson',
              useBasis: 'Author rights granted to NexEdu',
            },
            {
              id: 'creator-source.paid-lesson',
              useBasis: 'Author rights granted to NexEdu',
            },
          ],
          itemResourceMappings: [
            {
              itemId: 'item-react-hooks',
              resourceId: 'creator-resource.free-lesson',
              status: 'REVIEWED',
            },
            {
              itemId: 'item-react-hooks',
              resourceId: 'creator-resource.paid-lesson',
              status: 'REVIEWED',
            },
            // Note: creator-resource.orphan has NO itemResourceMappings
          ],
        },
      })),
    };

    controller = new CreatorResourceController(roadmapService, resolver);
  });

  describe('sanitizeArticlePreview', () => {
    it('strips scripts and harmful HTML from article previews', () => {
      const dirty = '<p>Hello world</p><script>alert("xss")</script><iframe src="evil.com"></iframe>';
      const clean = sanitizeArticlePreview(dirty);
      expect(clean).not.toContain('<script');
      expect(clean).not.toContain('<iframe');
      expect(clean).toContain('Hello world');
    });

    it('bounds content length to 5000 characters', () => {
      const huge = 'a'.repeat(6000);
      const clean = sanitizeArticlePreview(huge);
      expect(clean.length).toBe(5000);
    });
  });

  describe('CreatorResourceResolver.resolveCreatorResource', () => {
    it('resolves free preview lesson with DISCOVERY mode', async () => {
      const result = await resolver.resolveCreatorResource(
        {
          kind: 'LESSON',
          courseVersionId: '11111111-1111-4111-8111-111111111111',
          lessonVersionId: '33333333-3333-4333-8333-333333333333',
        },
        { mode: 'DISCOVERY' },
      );

      expect(result.publicView).toMatchObject({
        title: 'useState Deep Dive',
        creatorName: 'Nguyen Van Creator',
        accessTier: 'FREE',
        availability: 'AVAILABLE',
        previewAvailable: true,
        priceVnd: 200000,
      });
      expect(result.preview.available).toBe(true);
      expect(result.preview.lessons).toHaveLength(1);
      expect(result.preview.lessons[0].mediaDeliveryPath).toBe(
        '/media/api/public/preview/course-versions/11111111-1111-4111-8111-111111111111/lessons/33333333-3333-4333-8333-333333333333',
      );
    });

    it('attaches approved verbatim captions to preview lesson when available', async () => {
      prisma.lessonTranscript.findMany.mockResolvedValueOnce([
        { language: 'vi' },
        { language: 'en' },
      ]);

      const result = await resolver.resolveCreatorResource(
        {
          kind: 'LESSON',
          courseVersionId: '11111111-1111-4111-8111-111111111111',
          lessonVersionId: '33333333-3333-4333-8333-333333333333',
        },
        { mode: 'DISCOVERY' },
      );

      expect(result.preview.lessons[0].captions).toEqual([
        {
          language: 'vi',
          label: 'VI',
          src: '/media/api/public/preview/course-versions/11111111-1111-4111-8111-111111111111/lessons/33333333-3333-4333-8333-333333333333/captions/vi',
        },
        {
          language: 'en',
          label: 'EN',
          src: '/media/api/public/preview/course-versions/11111111-1111-4111-8111-111111111111/lessons/33333333-3333-4333-8333-333333333333/captions/en',
        },
      ]);
    });

    it('routes a free media-backed resource preview through its exact CourseVersion', async () => {
      prisma.courseVersion.findUnique.mockResolvedValueOnce({
        ...structuredClone(sampleVersion),
        price: 0,
        creatorContent: {
          schemaVersion: 1,
          format: 'SINGLE_VIDEO',
          primaryLessonKey: 'lesson:primary',
          tips: [],
          resources: [{
            key: 'handout-pdf', title: 'Handout', kind: 'FILE',
            mediaAssetId: '55555555-5555-4555-8555-555555555555',
          }],
          sources: [],
          support: { mode: 'NONE' },
        },
      });

      const result = await resolver.resolveCreatorResource({
        kind: 'RESOURCE',
        courseVersionId: sampleVersion.id,
        resourceKey: 'handout-pdf',
      }, { mode: 'DISCOVERY' });

      expect(result.preview.resources).toEqual([{
        resourceKey: 'handout-pdf',
        title: 'Handout',
        kind: 'FILE',
        deliveryPath: `/media/api/public/preview/course-versions/${sampleVersion.id}/resources/handout-pdf`,
      }]);
    });

    it('keeps free external resource links outside Media byte delivery', async () => {
      prisma.courseVersion.findUnique.mockResolvedValueOnce({
        ...structuredClone(sampleVersion),
        price: 0,
        creatorContent: {
          schemaVersion: 1,
          format: 'SINGLE_VIDEO',
          primaryLessonKey: 'lesson:primary',
          tips: [],
          resources: [{ key: 'reference', title: 'Reference', kind: 'LINK', uri: 'https://example.com/guide' }],
          sources: [],
          support: { mode: 'NONE' },
        },
      });

      const result = await resolver.resolveCreatorResource({
        kind: 'RESOURCE',
        courseVersionId: sampleVersion.id,
        resourceKey: 'reference',
      }, { mode: 'DISCOVERY' });

      expect(result.preview.resources[0].deliveryPath).toBe('https://example.com/guide');
    });

    it('resolves paid lesson with previewAvailable false and no content leaked in preview', async () => {
      const result = await resolver.resolveCreatorResource(
        {
          kind: 'LESSON',
          courseVersionId: '11111111-1111-4111-8111-111111111111',
          lessonVersionId: '44444444-4444-4444-8444-444444444444',
        },
        { mode: 'DISCOVERY' },
      );

      expect(result.publicView).toMatchObject({
        title: 'Advanced useEffect Guide',
        accessTier: 'PREMIUM',
        availability: 'AVAILABLE',
        previewAvailable: false,
      });
      expect(result.preview.available).toBe(false);
      expect(result.preview.lessons).toHaveLength(0);
    });

    it('sets availability to UNVERIFIED if creator eligibility check times out (503)', async () => {
      vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({
        allowed: false,
        statusCode: 503,
        message: 'Auth service timeout',
      } as any);

      const result = await resolver.resolveCreatorResource(
        {
          kind: 'LESSON',
          courseVersionId: '11111111-1111-4111-8111-111111111111',
          lessonVersionId: '33333333-3333-4333-8333-333333333333',
        },
        { mode: 'DISCOVERY' },
      );

      expect(result.publicView.availability).toBe('UNVERIFIED');
    });

    it('sets availability to SALE_STOPPED when course saleStatus is STOPPED', async () => {
      prisma.courseVersion.findUnique.mockResolvedValueOnce({
        ...sampleVersion,
        course: {
          ...sampleVersion.course,
          saleStatus: 'STOPPED',
        },
      });

      const result = await resolver.resolveCreatorResource(
        {
          kind: 'LESSON',
          courseVersionId: '11111111-1111-4111-8111-111111111111',
          lessonVersionId: '44444444-4444-4444-8444-444444444444',
        },
        { mode: 'DISCOVERY' },
      );

      expect(result.publicView.availability).toBe('SALE_STOPPED');
    });

    it('supports RETAINED mode for RETIRED versions with serving AVAILABLE', async () => {
      prisma.courseVersion.findUnique.mockResolvedValueOnce({
        ...sampleVersion,
        status: 'RETIRED',
      });

      const result = await resolver.resolveCreatorResource(
        {
          kind: 'LESSON',
          courseVersionId: '11111111-1111-4111-8111-111111111111',
          lessonVersionId: '33333333-3333-4333-8333-333333333333',
        },
        { mode: 'RETAINED' },
      );

      expect(result.publicView.availability).toBe('AVAILABLE');
      expect(result.retainedDeliverable).toBe(true);
    });

    it('marks retainedDeliverable false when course servingStatus is UNAVAILABLE', async () => {
      prisma.courseVersion.findUnique.mockResolvedValueOnce({
        ...sampleVersion,
        course: {
          ...sampleVersion.course,
          servingStatus: 'UNAVAILABLE',
        },
      });

      const result = await resolver.resolveCreatorResource(
        {
          kind: 'LESSON',
          courseVersionId: '11111111-1111-4111-8111-111111111111',
          lessonVersionId: '33333333-3333-4333-8333-333333333333',
        },
        { mode: 'RETAINED' },
      );

      expect(result.publicView.availability).toBe('SERVING_UNAVAILABLE');
      expect(result.retainedDeliverable).toBe(false);
    });
  });

  describe('CreatorResourceController endpoints', () => {
    it('returns 404 for unknown resourceId not in published catalog', async () => {
      const { response, state } = responseRecorder();
      await controller.getPublicResource('creator-resource.non-existent', { headers: {} } as any, response);

      expect(state.status).toBe(404);
      expect(state.body.message).toContain('Creator resource not found');
    });

    it('returns 404 for orphan resource without active reviewed placement in catalog', async () => {
      const { response, state } = responseRecorder();
      await controller.getPublicResource('creator-resource.orphan', { headers: {} } as any, response);

      expect(state.status).toBe(404);
      expect(state.body.message).toContain('no active reviewed placements');
    });

    it('returns 200 with PublicView for valid published resource', async () => {
      const { response, state } = responseRecorder();
      await controller.getPublicResource('creator-resource.free-lesson', { headers: {} } as any, response);

      expect(state.status).toBe(200);
      expect(state.body.data.title).toBe('useState Deep Dive');
      expect(state.body.data.creatorName).toBe('Nguyen Van Creator');
      expect(state.body.data.rightsSummary).toBe('Author rights granted to NexEdu');
    });

    it('returns 503 if creator eligibility is UNVERIFIED', async () => {
      vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({
        allowed: false,
        statusCode: 503,
        message: 'Auth timeout',
      } as any);

      const { response, state } = responseRecorder();
      await controller.getPublicResource('creator-resource.free-lesson', { headers: {} } as any, response);

      expect(state.status).toBe(503);
      expect(state.body.message).toContain('temporarily unavailable');
    });

    it('returns preview descriptor with GET .../preview', async () => {
      const { response, state } = responseRecorder();
      await controller.getPublicResourcePreview('creator-resource.free-lesson', { headers: {} } as any, response);

      expect(state.status).toBe(200);
      expect(state.body.data.available).toBe(true);
      expect(state.body.data.lessons[0].title).toBe('useState Deep Dive');
    });
  });

  describe('CreatorResourceResolver.buildGenericManifest', () => {
    it('builds generic manifest for PUBLISHED version', async () => {
      const manifest = await resolver.buildGenericManifest('11111111-1111-4111-8111-111111111111');

      expect(manifest).toMatchObject({
        courseId: 'course-1',
        courseVersionId: '11111111-1111-4111-8111-111111111111',
        publicationStatus: 'PUBLISHED',
        slug: 'react-fundamentals',
        priceVnd: 200000,
        saleStatus: 'OPEN',
        servingStatus: 'AVAILABLE',
        discoveryStatus: 'VISIBLE',
        newSelectable: true,
        retainedDeliverable: true,
      });
      expect(manifest.sections).toHaveLength(1);
      expect(manifest.lessons).toHaveLength(2);
      expect(manifest.lessons[0].isFree).toBe(true);
      expect(manifest.lessons[1].isFree).toBe(false);
    });

    it('rejects with 404 if version is DRAFT', async () => {
      prisma.courseVersion.findUnique.mockResolvedValueOnce({
        ...sampleVersion,
        status: 'DRAFT',
      });

      await expect(resolver.buildGenericManifest('draft-version-id')).rejects.toThrow(CreatorResourceResolverError);
    });
  });
});
