import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CourseVersionService } from '../../src/course/course-version.service.js';
import * as learningClient from '../../src/lib/learning-client.js';

vi.mock('../../src/lib/learning-client.js', () => ({
  fetchInternalAssessmentVersion: vi.fn(),
}));

const promise = {
  outcomes: ['Nắm vững kiến thức cốt lõi'],
  targetLearners: ['Lập trình viên backend'],
  prerequisites: [],
  workload: '8 giờ',
  language: 'vi',
  completionSummary: 'Hoàn thành toàn bộ nội dung bắt buộc',
};

function courseFixture(title = 'NestJS thực chiến') {
  return {
    id: 'course-1', title, description: 'Khóa học mẫu',
    thumbnail: 'https://cdn.example.com/thumb.jpg', price: 100000, level: 'BEGINNER',
    chapters: [{
      id: 'chapter-1', title: 'Nhập môn', order: 1,
      lessons: [
        {
          id: 'lesson-1', title: 'Video đầu tiên', order: 1, sourceType: 'UPLOAD',
          videoUrl: 'media/course-1/lesson-1.mp4', mediaAssetId: 'media-1', content: null,
          duration: 100, isFree: false,
          transcripts: [{
            id: 'transcript-1', sourceType: 'MANUAL', contentKind: 'VERBATIM_TRANSCRIPT',
            provider: 'manual', language: 'vi', status: 'READY', reviewStatus: 'APPROVED',
            reviewedBy: 'instructor-1', reviewedAt: new Date('2026-08-20T00:00:00Z'),
            fullText: 'Nội dung transcript đã duyệt.', segments: null, durationSec: 100,
            fileSizeMb: null, confidence: 1, contentHash: 'content-hash', videoHash: 'video-hash',
            jobId: null, generatedAt: new Date('2026-08-20T00:00:00Z'),
          }],
        },
        { id: 'lesson-2', title: 'Bài đọc', order: 2, sourceType: 'UPLOAD', videoUrl: null, content: 'Nội dung bài đọc', duration: 0, isFree: true },
      ],
    }],
  };
}

function createPrismaMock() {
  const versions: any[] = [];
  let course = courseFixture();
  const tx = {
    courseVersion: {
      findFirst: vi.fn(async ({ where }: any) => versions.find((version) =>
        version.courseId === where.courseId &&
        (!where.sourceFingerprint || version.sourceFingerprint === where.sourceFingerprint),
      ) ?? null),
      aggregate: vi.fn(async () => ({ _max: { versionNumber: versions.at(-1)?.versionNumber ?? null } })),
      updateMany: vi.fn(async ({ where, data }: any) => {
        for (const version of versions) {
          if (version.courseId === where.courseId && version.status === where.status) Object.assign(version, data);
        }
        return { count: versions.length };
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const version = versions.find((item) => item.id === where.id);
        Object.assign(version, data);
        return version;
      }),
      create: vi.fn(async ({ data }: any) => {
        const created = {
          id: `version-${versions.length + 1}`, ...data,
          sections: data.sections.create.map((section: any, sectionIndex: number) => ({
            id: `section-version-${sectionIndex + 1}`, ...section,
            lessons: section.lessons.create.map((lesson: any, lessonIndex: number) => ({ id: `lesson-version-${lessonIndex + 1}`, ...lesson })),
          })),
        };
        versions.push(created);
        return created;
      }),
    },
    course: { update: vi.fn(async () => course) },
    chapter: { updateMany: vi.fn(async () => ({ count: 1 })) },
    lesson: { updateMany: vi.fn(async () => ({ count: 2 })) },
    lessonTranscript: { upsert: vi.fn(async ({ create }: any) => create) },
  };

  return {
    versions,
    course: {
      findUnique: vi.fn(async () => course),
      set: (next: ReturnType<typeof courseFixture>) => { course = next; },
    },
    $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    tx,
  };
}

describe('CourseVersionService.publish', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: CourseVersionService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new CourseVersionService(prisma as never);
  });

  it('publishes an immutable version snapshot with typed lessons and policy', async () => {
    const version = await service.publish('course-1', { promise });

    expect(version.status).toBe('PUBLISHED');
    expect(version.versionNumber).toBe(1);
    expect(version.sections[0].lessons.map((lesson: any) => lesson.type)).toEqual(['VIDEO', 'ARTICLE']);
    expect(version.completionPolicy).toMatchObject({ schemaVersion: 1, requiredLessonKeys: ['lesson:lesson-1', 'lesson:lesson-2'] });
  });

  it('returns the same version when the same snapshot is published again', async () => {
    const first = await service.publish('course-1', { promise });
    const second = await service.publish('course-1', { promise });

    expect(second.id).toBe(first.id);
    expect(prisma.tx.courseVersion.create).toHaveBeenCalledTimes(1);
  });

  it.each([null, '', '   \n\t', '\u00a0'])('rejects empty article content %j without retiring the published version', async (content) => {
    const first = await service.publish('course-1', { promise });
    const course = courseFixture();
    course.chapters[0].lessons[1].content = content;
    prisma.course.set(course);

    await expect(service.publish('course-1', { promise })).rejects.toThrow('requires text content before publish');
    expect(prisma.versions).toHaveLength(1);
    expect(first.status).toBe('PUBLISHED');
  });

  it('allows a one-article course without a duration quota', async () => {
    const course = courseFixture();
    course.price = 0;
    course.chapters[0].lessons = [course.chapters[0].lessons[1]];
    prisma.course.set(course);

    const version = await service.publish('course-1', { promise });
    expect(version.sections[0].lessons).toHaveLength(1);
    expect(version.sections[0].lessons[0].duration).toBe(0);
    expect(version.status).toBe('PUBLISHED');
  });

  it('allows an explicitly marked legacy partial snapshot without inventing a transcript', async () => {
    const course = courseFixture();
    course.chapters[0].lessons[0].transcripts = [];
    prisma.course.set(course);

    const version = await service.publish('course-1', {
      promise,
      definitionQuality: 'LEGACY_PARTIAL',
    });

    expect(version.definitionQuality).toBe('LEGACY_PARTIAL');
    expect(version.sections[0].lessons[0].type).toBe('VIDEO');
    expect(prisma.tx.lessonTranscript.upsert).not.toHaveBeenCalled();
  });

  it('keeps the approved-transcript requirement for native snapshots', async () => {
    const course = courseFixture();
    course.chapters[0].lessons[0].transcripts = [];
    prisma.course.set(course);

    await expect(service.publish('course-1', { promise })).rejects.toThrow(
      'requires an approved verbatim transcript before publish',
    );
  });

  it('retires the previous active version when source content changes', async () => {
    const first = await service.publish('course-1', { promise });
    prisma.course.set(courseFixture('NestJS nâng cao'));

    const second = await service.publish('course-1', { promise });

    expect(second.id).not.toBe(first.id);
    expect(prisma.versions.find((version) => version.id === first.id)?.status).toBe('RETIRED');
    expect(prisma.versions.filter((version) => version.status === 'PUBLISHED')).toHaveLength(1);
  });

  it('rejects publishing when required assessment version does not exist', async () => {
    vi.mocked(learningClient.fetchInternalAssessmentVersion).mockResolvedValueOnce(null);

    await expect(
      service.publish('course-1', {
        promise,
        requiredAssessmentKeys: ['assessment-nonexistent'],
      }),
    ).rejects.toThrow('Required assessment version assessment-nonexistent does not exist in learning-service');
  });

  it('rejects publishing when required assessment belongs to another course', async () => {
    vi.mocked(learningClient.fetchInternalAssessmentVersion).mockResolvedValueOnce({
      id: 'assessment-v1',
      assessmentId: 'assessment-parent',
      courseId: 'course-other',
      status: 'PUBLISHED',
      passScore: 80,
      attemptLimit: 3,
      timeLimitSec: 1800,
      versionNumber: 1,
    });

    await expect(
      service.publish('course-1', {
        promise,
        requiredAssessmentKeys: ['assessment-v1'],
      }),
    ).rejects.toThrow('belongs to course course-other, not course-1');
  });

  it('rejects publishing when required assessment is still in DRAFT', async () => {
    vi.mocked(learningClient.fetchInternalAssessmentVersion).mockResolvedValueOnce({
      id: 'assessment-v1',
      assessmentId: 'assessment-parent',
      courseId: 'course-1',
      status: 'DRAFT',
      passScore: 80,
      attemptLimit: 3,
      timeLimitSec: 1800,
      versionNumber: 1,
    });

    await expect(
      service.publish('course-1', {
        promise,
        requiredAssessmentKeys: ['assessment-v1'],
      }),
    ).rejects.toThrow('must be PUBLISHED before course publish');
  });

  it('allows publishing when required assessment is valid and PUBLISHED', async () => {
    vi.mocked(learningClient.fetchInternalAssessmentVersion).mockResolvedValueOnce({
      id: 'assessment-v1',
      assessmentId: 'assessment-parent',
      courseId: 'course-1',
      status: 'PUBLISHED',
      passScore: 80,
      attemptLimit: 3,
      timeLimitSec: 1800,
      versionNumber: 1,
    });

    const version = await service.publish('course-1', {
      promise,
      requiredAssessmentKeys: ['assessment-v1'],
    });

    expect(version.status).toBe('PUBLISHED');
    expect(version.completionPolicy.requiredAssessmentKeys).toContain('assessment-v1');
  });
});
