import { describe, expect, it, vi } from 'vitest';
import { CourseQueryService, publicCreatorResourceKind } from './course-query.service.js';

describe('publicCreatorResourceKind', () => {
  it('accepts only published catalog discriminator values', () => {
    expect(publicCreatorResourceKind('CONTENT')).toBe('CONTENT');
    expect(publicCreatorResourceKind('SKILL')).toBe('SKILL');
    expect(publicCreatorResourceKind('COURSE')).toBe('COURSE');
    expect(publicCreatorResourceKind('DRAFT')).toBeUndefined();
    expect(publicCreatorResourceKind(undefined)).toBeUndefined();
  });
});

describe('getInstructorCourseById', () => {
  it('returns lightweight lesson metadata for each published historical version', async () => {
    const courseId = '11111111-1111-4111-8111-111111111111';
    const oldVersionId = '22222222-2222-4222-8222-222222222222';
    const course = {
      id: courseId,
      price: 0,
      draftPrice: null,
      versions: [{ id: 'active-version', versionNumber: 3, outcomes: [], targetLearners: [], prerequisites: [] }],
    };
    const courseVersionFindMany = vi.fn().mockResolvedValue([{
      id: oldVersionId,
      versionNumber: 2,
      title: 'Phiên bản cũ',
      status: 'RETIRED',
      publishedAt: new Date('2025-06-01T00:00:00.000Z'),
      sections: [
        { lessons: [{ id: 'lesson-v2-1', stableLessonKey: 'intro', title: 'Giới thiệu' }] },
        { lessons: [{ id: 'lesson-v2-2', stableLessonKey: 'practice', title: 'Thực hành' }] },
      ],
    }]);
    const service = new CourseQueryService({
      course: { findUnique: vi.fn().mockResolvedValue(course) },
      courseVersion: { findMany: courseVersionFindMany },
    } as never);

    const result = await service.getInstructorCourseById(courseId, 'creator-1');

    expect(result).toMatchObject({
      publishedVersions: [{
        id: oldVersionId,
        lessons: [
          { id: 'lesson-v2-1', stableLessonKey: 'intro', title: 'Giới thiệu' },
          { id: 'lesson-v2-2', stableLessonKey: 'practice', title: 'Thực hành' },
        ],
      }],
    });
    expect(courseVersionFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { courseId, publishedAt: { not: null } },
      select: expect.objectContaining({
        sections: expect.objectContaining({
          select: { lessons: { orderBy: { order: 'asc' }, select: { id: true, stableLessonKey: true, title: true } } },
        }),
      }),
    }));
  });
});

function contentDocument(format: unknown, sourceKind: unknown) {
  return {
    title: 'Private creator document title',
    description: 'PRIVATE_CREATOR_CONTENT_BODY',
    priceVnd: 0,
    lesson: {
      stableLessonKey: 'lesson:private',
      title: 'Private lesson title',
      format,
      source: sourceKind === 'PDF'
        ? { kind: 'PDF', mediaAssetId: 'private-media-asset-id', filename: 'private.pdf' }
        : sourceKind === 'TEXT'
          ? { kind: 'TEXT', body: 'PRIVATE_CREATOR_CONTENT_BODY' }
          : { kind: 'MEDIA', mediaAssetId: 'private-media-asset-id' },
    },
    attachments: [{ title: 'Private attachment', mediaAssetId: 'private-attachment-id' }],
    practice: [{ solution: 'PRIVATE_CREATOR_CONTENT_SOLUTION' }],
  };
}

function instructorListCourse(authoringDraft: unknown, publishedDocument: unknown, id = 'content-1') {
  return {
    id,
    title: 'Creator Content',
    slug: `creator-${id}`,
    description: 'Safe list description',
    creatorResourceKind: 'CONTENT',
    status: 'DRAFT',
    price: 0,
    thumbnail: null,
    enrollmentCount: 0,
    totalLessons: 1,
    totalDuration: 600,
    level: 'BEGINNER',
    draftRevision: 2,
    updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    authoringDraft,
    _count: { chapters: 1 },
    reviewSubmissions: [],
    versions: [{
      id: 'version-1',
      versionNumber: 4,
      outcomes: [],
      targetLearners: [],
      prerequisites: [],
      workload: 1,
      workloadBreakdown: {},
      language: 'vi',
      completionSummary: null,
      accessibilitySummary: null,
      completionPolicy: {},
      creatorContentDocument: publishedDocument,
      sections: [],
    }],
  };
}

describe('listInstructorCourses Content metadata', () => {
  it('returns draft Content format and PDF flags without exposing private authoring JSON', async () => {
    const courseFindMany = vi.fn().mockResolvedValue([
      instructorListCourse({
        creatorContentFormat: 'ARTICLE',
        creatorContentDocument: contentDocument('ARTICLE', 'PDF'),
      }, contentDocument('VIDEO', 'MEDIA')),
      instructorListCourse({
        creatorContentFormat: 'VIDEO',
        creatorContentDocument: { lesson: { format: 'INVALID', source: { kind: 'PDF' } } },
      }, contentDocument('ARTICLE', 'PDF'), 'content-video'),
    ]);
    const service = new CourseQueryService({ course: { findMany: courseFindMany } } as never);

    const [article, video] = await service.listInstructorCourses('creator-1');

    expect(article).toMatchObject({
      description: 'Safe list description',
      contentFormat: 'ARTICLE',
      contentHasPdf: true,
    });
    expect(video).toMatchObject({ contentFormat: 'VIDEO', contentHasPdf: false });
    expect(article).not.toHaveProperty('authoringDraft');
    expect(article).not.toHaveProperty('creatorContentDocument');
    const serialized = JSON.stringify([article, video]);
    expect(serialized).not.toContain('PRIVATE_CREATOR_CONTENT_BODY');
    expect(serialized).not.toContain('PRIVATE_CREATOR_CONTENT_SOLUTION');
    expect(serialized).not.toContain('private-media-asset-id');
    expect(serialized).not.toContain('private-attachment-id');
    expect(courseFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { instructorId: 'creator-1', creatorDeletedAt: null },
      select: expect.objectContaining({
        description: true,
        authoringDraft: true,
        versions: expect.objectContaining({
          select: expect.objectContaining({ creatorContentDocument: true }),
        }),
      }),
    }));
  });

  it('falls back to the latest published document only when draft format metadata is unknown', async () => {
    const courseFindMany = vi.fn().mockResolvedValue([instructorListCourse({
      creatorContentFormat: 'AUDIO',
      creatorContentDocument: { lesson: { format: 'AUDIO' } },
    }, contentDocument('ARTICLE', 'PDF'))]);
    const service = new CourseQueryService({ course: { findMany: courseFindMany } } as never);

    const [result] = await service.listInstructorCourses('creator-1');

    expect(result).toMatchObject({ contentFormat: 'ARTICLE', contentHasPdf: true });
  });

  it('omits type metadata when draft and published format data are both unknown', async () => {
    const courseFindMany = vi.fn().mockResolvedValue([instructorListCourse({
      creatorContentFormat: 'AUDIO',
      creatorContentDocument: { lesson: { format: 'INVALID', source: { kind: 'PDF' } } },
    }, contentDocument('AUDIO', 'PDF'))]);
    const service = new CourseQueryService({ course: { findMany: courseFindMany } } as never);

    const [result] = await service.listInstructorCourses('creator-1');

    expect(result).not.toHaveProperty('contentFormat');
    expect(result).toHaveProperty('contentHasPdf', false);
  });
});
