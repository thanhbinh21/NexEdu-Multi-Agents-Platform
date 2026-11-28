import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CourseVersionService } from '../../src/modules/course/application/course-version.service.js';
import * as learningClient from '../../src/infrastructure/clients/learning-client.js';
import * as mediaClient from '../../src/infrastructure/clients/media-client.js';

vi.mock('../../src/infrastructure/clients/learning-client.js', () => ({
  fetchInternalAssessmentVersion: vi.fn(),
}));
vi.mock('../../src/infrastructure/clients/media-client.js', () => ({
  fetchInternalMediaReadiness: vi.fn(),
}));

const MEDIA_ASSET_ID = '11111111-1111-4111-8111-111111111111';

const promise = {
  outcomes: ['Nắm vững kiến thức cốt lõi'],
  targetLearners: ['Lập trình viên backend'],
  prerequisites: [],
  workload: '8 giờ',
  language: 'vi',
  completionSummary: 'Hoàn thành toàn bộ nội dung bắt buộc',
};
const outcomeMappings = [{ outcome: promise.outcomes[0], lessonKeys: ['lesson:lesson-2'], assessmentVersionIds: ['assessment-v1'], assessmentEvidence: [{ assessmentVersionId: 'assessment-v1', itemKeys: ['Q1'] }] }];
const publishInput = { promise, outcomeMappings, requiredAssessmentKeys: ['assessment-v1'] };

function courseFixture(title = 'NestJS thực chiến') {
  return {
    id: 'course-1', title, description: 'Khóa học mẫu', instructorId: 'instructor-1',
    thumbnail: 'https://cdn.example.com/thumb.jpg', price: 100000, level: 'BEGINNER',
    draftRevision: 7,
    chapters: [{
      id: 'chapter-1', title: 'Nhập môn', order: 1,
      lessons: [
        {
          id: 'lesson-1', title: 'Video đầu tiên', order: 1, sourceType: 'UPLOAD',
          videoUrl: 'media/course-1/lesson-1.mp4' as string | null, mediaAssetId: MEDIA_ASSET_ID, content: null,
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
  let beforeTransaction: (() => void) | undefined;
  const versions: any[] = [];
  let course = courseFixture();
  const tx = {
    $queryRaw: vi.fn(async () => [{ id: 'course-1', draft_revision: course.draftRevision }]),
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
    beforeTransaction: (hook: () => void) => { beforeTransaction = hook; },
    $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => { beforeTransaction?.(); beforeTransaction = undefined; return callback(tx); }),
    tx,
  };
}

describe('CourseVersionService.publish', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: CourseVersionService;

  beforeEach(() => {
    prisma = createPrismaMock();
    service = new CourseVersionService(prisma as never);
    vi.mocked(learningClient.fetchInternalAssessmentVersion).mockResolvedValue({
      id: 'assessment-v1', assessmentId: 'assessment-parent', courseId: 'course-1', status: 'PUBLISHED',
      purpose: 'COURSE_COMPLETION', passScore: 80, attemptLimit: 3, timeLimitSec: 1800, versionNumber: 1,
      itemKeys: ['Q1'],
    });
    vi.mocked(mediaClient.fetchInternalMediaReadiness).mockResolvedValue(new Map([[MEDIA_ASSET_ID, {
      id: MEDIA_ASSET_ID, type: 'VIDEO', status: 'PROCESSED', courseId: 'course-1', lessonId: 'lesson-1', uploaderId: 'instructor-1', accessClass: 'COURSE_CONTENT',
    }]]));
  });

  it('rejects native publish without outcome coverage and leaves the serving version intact', async () => {
    const first = await service.publish('course-1', publishInput);
    await expect(service.publish('course-1', { promise })).rejects.toThrow('outcome');
    expect(first.status).toBe('PUBLISHED');
    expect(prisma.versions).toHaveLength(1);
  });

  it.each([
    [{ ...outcomeMappings[0], lessonKeys: ['lesson:foreign'] }],
    [{ ...outcomeMappings[0], assessmentVersionIds: ['assessment-other'] }],
    [{ ...outcomeMappings[0], assessmentEvidence: undefined }],
    [{ ...outcomeMappings[0], assessmentEvidence: [{ assessmentVersionId: 'assessment-v1', itemKeys: ['Q1', 'Q1'] }] }],
    [{ ...outcomeMappings[0], outcome: 'Unrelated outcome' }],
    [outcomeMappings[0], outcomeMappings[0]],
  ])('rejects dangling or ambiguous outcome mappings %j', async (...mappings) => {
    await expect(service.publish('course-1', { ...publishInput, outcomeMappings: mappings })).rejects.toThrow('outcome');
    expect(prisma.versions).toHaveLength(0);
  });

  it('rejects an outcome mapping to an assessment item that does not exist', async () => {
    vi.mocked(learningClient.fetchInternalAssessmentVersion).mockResolvedValueOnce({
      id: 'assessment-v1', assessmentId: 'assessment-parent', courseId: 'course-1', status: 'PUBLISHED',
      purpose: 'COURSE_COMPLETION', passScore: 80, attemptLimit: 3, timeLimitSec: 1800, versionNumber: 1, itemKeys: ['Q2'],
    });
    await expect(service.publish('course-1', publishInput)).rejects.toThrow('references missing assessment items: Q1');
    expect(prisma.versions).toHaveLength(0);
  });

  it('snapshots coverage and changes fingerprint when the outcome content mapping changes', async () => {
    const first = await service.publish('course-1', publishInput);
    const second = await service.publish('course-1', { ...publishInput, outcomeMappings: [{ ...outcomeMappings[0], lessonKeys: ['lesson:lesson-1'] }] });
    expect(first.completionPolicy.outcomeMappings).toEqual(outcomeMappings);
    expect(second.id).not.toBe(first.id);
  });

  it('publishes an immutable version snapshot with typed lessons and policy', async () => {
    const version = await service.publish('course-1', publishInput);

    expect(version.status).toBe('PUBLISHED');
    expect(version.versionNumber).toBe(1);
    expect(version.sections[0].lessons.map((lesson: any) => lesson.type)).toEqual(['VIDEO', 'ARTICLE']);
    expect(version.completionPolicy).toMatchObject({ schemaVersion: 1, requiredLessonKeys: ['lesson:lesson-1', 'lesson:lesson-2'] });
  });

  it('publishes a private uploaded video from its media ID without persisting a provider URL', async () => {
    const course = courseFixture();
    course.chapters[0].lessons[0].videoUrl = null;
    prisma.course.set(course);

    const version = await service.publish('course-1', publishInput);
    const video = version.sections[0].lessons[0];

    expect(video).toMatchObject({
      type: 'VIDEO',
      videoSource: 'UPLOAD',
      mediaAssetId: MEDIA_ASSET_ID,
      videoUrl: null,
      completionRule: { type: 'WATCH_THRESHOLD', thresholdPercent: 80 },
    });
    expect(mediaClient.fetchInternalMediaReadiness).toHaveBeenCalledWith([MEDIA_ASSET_ID], undefined);
  });

  it('rejects an empty uploaded media reference instead of publishing it as an article', async () => {
    vi.mocked(mediaClient.fetchInternalMediaReadiness).mockClear();
    const course = courseFixture();
    course.chapters[0].lessons[0].videoUrl = null;
    course.chapters[0].lessons[0].mediaAssetId = '';
    prisma.course.set(course);

    await expect(service.publish('course-1', publishInput)).rejects.toThrow('valid media asset reference');
    expect(mediaClient.fetchInternalMediaReadiness).not.toHaveBeenCalled();
    expect(prisma.versions).toHaveLength(0);
    expect(prisma.tx.course.update).not.toHaveBeenCalled();
  });

  it('keeps video duration separate from guided and optional practice estimates', async () => {
    const version = await service.publish('course-1', {
      ...publishInput,
      promise: { ...promise, guidedLearningMinutes: 75, optionalPracticeMinutes: 20 },
    });

    expect(version.workloadBreakdown).toEqual({
      mediaDurationSeconds: 100,
      mediaDurationSource: 'LESSON_VERSION_VIDEO_DURATION_SUM',
      guidedLearningMinutes: 75,
      guidedLearningSource: 'CREATOR_ESTIMATE',
      optionalPracticeMinutes: 20,
      optionalPracticeSource: 'CREATOR_ESTIMATE',
    });
  });

  it('preserves unknown workload estimates as unknown', async () => {
    const version = await service.publish('course-1', publishInput);

    expect(version.workloadBreakdown).toMatchObject({
      mediaDurationSeconds: 100,
      guidedLearningMinutes: null,
      guidedLearningSource: 'UNKNOWN',
      optionalPracticeMinutes: null,
      optionalPracticeSource: 'UNKNOWN',
    });
  });

  it('blocks publish when a required uploaded media asset is not ready', async () => {
    vi.mocked(mediaClient.fetchInternalMediaReadiness).mockResolvedValueOnce(new Map());
    const course = courseFixture();
    course.chapters[0].lessons[0].videoUrl = null;
    prisma.course.set(course);

    await expect(service.publish('course-1', publishInput)).rejects.toThrow('is not ready for this course');
    expect(mediaClient.fetchInternalMediaReadiness).toHaveBeenCalledWith([MEDIA_ASSET_ID], undefined);

    expect(prisma.versions).toHaveLength(0);
    expect(prisma.tx.course.update).not.toHaveBeenCalled();
  });

  it.each([
    ['image asset', { type: 'IMAGE' }],
    ['document asset', { type: 'DOCUMENT' }],
    ['other asset', { type: 'OTHER' }],
    ['missing media type', { type: undefined }],
    ['pending asset', { status: 'PENDING' }],
    ['different course', { courseId: 'course-2' }],
    ['different lesson', { lessonId: 'lesson-2' }],
    ['different uploader', { uploaderId: 'instructor-2' }],
    ['private draft access', { accessClass: 'PRIVATE_DRAFT' }],
    ['public catalog access', { accessClass: 'PUBLIC_CATALOG' }],
  ])('blocks a private video publish when its readiness is not exact (%s)', async (_caseName, overrides) => {
    const course = courseFixture();
    course.chapters[0].lessons[0].videoUrl = null;
    prisma.course.set(course);
    vi.mocked(mediaClient.fetchInternalMediaReadiness).mockResolvedValueOnce(new Map([[MEDIA_ASSET_ID, {
      id: MEDIA_ASSET_ID,
      type: 'VIDEO',
      status: 'PROCESSED',
      courseId: 'course-1',
      lessonId: 'lesson-1',
      uploaderId: 'instructor-1',
      ...overrides,
    } as any]]));

    await expect(service.publish('course-1', publishInput)).rejects.toThrow('is not ready for this course');
    expect(prisma.versions).toHaveLength(0);
    expect(prisma.tx.course.update).not.toHaveBeenCalled();
  });

  it('returns the same version when the same snapshot is published again', async () => {
    const first = await service.publish('course-1', publishInput);
    const second = await service.publish('course-1', publishInput);

    expect(second.id).toBe(first.id);
    expect(prisma.tx.courseVersion.create).toHaveBeenCalledTimes(1);
    expect(prisma.tx.course.update).toHaveBeenCalledTimes(2);
  });

  it('reactivates a retired fingerprint and resynchronizes the serving aggregate', async () => {
    const first = await service.publish('course-1', publishInput);
    first.status = 'RETIRED';

    const reactivated = await service.publish('course-1', publishInput);

    expect(reactivated.id).toBe(first.id);
    expect(reactivated.status).toBe('PUBLISHED');
    expect(prisma.tx.course.update).toHaveBeenCalledTimes(2);
    expect(prisma.tx.courseVersion.create).toHaveBeenCalledTimes(1);
  });

  it.each([null, '', '   \n\t', '\u00a0', '<p><br></p>', '<div>&nbsp;</div>', '<script>not learner content</script>'])('rejects empty article content %j without retiring the published version', async (content) => {
    const first = await service.publish('course-1', publishInput);
    const course = courseFixture();
    course.chapters[0].lessons[1].content = content;
    prisma.course.set(course);

    await expect(service.publish('course-1', publishInput)).rejects.toThrow('requires text content before publish');
    expect(prisma.versions).toHaveLength(1);
    expect(first.status).toBe('PUBLISHED');
  });

  it('allows a one-article course without a duration quota', async () => {
    const course = courseFixture();
    course.price = 0;
    course.chapters[0].lessons = [course.chapters[0].lessons[1]];
    prisma.course.set(course);

    const version = await service.publish('course-1', publishInput);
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

  it('preflights and publishes native video without inventing a transcript', async () => {
    const course = courseFixture();
    course.chapters[0].lessons[0].transcripts = [];
    prisma.course.set(course);

    await expect(service.preflight('course-1', publishInput)).resolves.toMatchObject({ ready: true });
    const version = await service.publish('course-1', publishInput);
    expect(version.status).toBe('PUBLISHED');
    expect(version.definitionQuality).toBe('NATIVE_V2');
    expect(version.sections[0].lessons[0].type).toBe('VIDEO');
    expect(prisma.tx.lessonTranscript.upsert).not.toHaveBeenCalled();
  });

  it('retires the previous active version when source content changes', async () => {
    const first = await service.publish('course-1', publishInput);
    prisma.course.set(courseFixture('NestJS nâng cao'));

    const second = await service.publish('course-1', publishInput);

    expect(second.id).not.toBe(first.id);
    expect(prisma.versions.find((version) => version.id === first.id)?.status).toBe('RETIRED');
    expect(prisma.versions.filter((version) => version.status === 'PUBLISHED')).toHaveLength(1);
  });

  it('rejects publishing when required assessment version does not exist', async () => {
    vi.mocked(learningClient.fetchInternalAssessmentVersion).mockResolvedValueOnce(null);

    await expect(
      service.publish('course-1', {
        ...publishInput,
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
      purpose: 'COURSE_COMPLETION', passScore: 80,
      attemptLimit: 3,
      timeLimitSec: 1800,
      versionNumber: 1,
      itemKeys: ['Q1'],
    });

    await expect(
      service.publish('course-1', {
        ...publishInput,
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
      purpose: 'COURSE_COMPLETION', passScore: 80,
      attemptLimit: 3,
      timeLimitSec: 1800,
      versionNumber: 1,
    });

    await expect(
      service.publish('course-1', {
        ...publishInput,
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
      purpose: 'COURSE_COMPLETION', passScore: 80,
      attemptLimit: 3,
      timeLimitSec: 1800,
      versionNumber: 1,
      itemKeys: ['Q1'],
    });

    const version = await service.publish('course-1', {
      ...publishInput,
      requiredAssessmentKeys: ['assessment-v1'],
    });

    expect(version.status).toBe('PUBLISHED');
    expect(version.completionPolicy.requiredAssessmentKeys).toContain('assessment-v1');
  });
  it('binds readiness to its snapshot revision and rejects an older thumbnail revision', async () => {
    const readiness = await service.preflight('course-1', publishInput);
    expect(readiness).toMatchObject({ draftRevision: 7 });
    const updated = courseFixture();
    updated.thumbnail = 'https://cdn.example.com/new-thumb.jpg';
    updated.draftRevision++;
    prisma.course.set(updated);
    await expect(service.publish('course-1', {
      ...publishInput, thumbnail: courseFixture().thumbnail,
      expectedSourceFingerprint: readiness.sourceFingerprint, expectedDraftRevision: 7,
    })).rejects.toThrow('draft changed');
    expect(prisma.versions).toHaveLength(0);
  });

  it('rejects a lesson edit committed after snapshot preparation without retiring or publishing versions', async () => {
    const editedCourse = courseFixture();
    editedCourse.draftRevision++;
    editedCourse.chapters[0].lessons[1].content = 'New author content';
    prisma.beforeTransaction(() => prisma.course.set(editedCourse));

    await expect(service.publish('course-1', publishInput)).rejects.toThrow('draft changed');

    expect(prisma.versions).toHaveLength(0);
    expect(prisma.tx.courseVersion.updateMany).not.toHaveBeenCalled();
    expect(prisma.tx.courseVersion.create).not.toHaveBeenCalled();
    expect(prisma.tx.course.update).not.toHaveBeenCalled();

    const retry = await service.publish('course-1', publishInput);
    expect(retry.sections[0].lessons[1].content).toBe('New author content');
    expect(await service.publish('course-1', publishInput)).toMatchObject({ id: retry.id, sourceFingerprint: retry.sourceFingerprint });
    expect(prisma.tx.courseVersion.create).toHaveBeenCalledTimes(1);
  });

});
