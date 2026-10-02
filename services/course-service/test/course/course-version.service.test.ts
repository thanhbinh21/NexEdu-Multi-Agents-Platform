import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildPublishedSnapshot, CourseVersionService, type PublishCourseVersionInput } from '../../src/course/course-version.service';

const mocks = vi.hoisted(() => ({
  fetchInternalAssessmentVersion: vi.fn(),
  fetchInternalMediaReadiness: vi.fn(),
}));

vi.mock('../../src/lib/learning-client.js', () => ({ fetchInternalAssessmentVersion: mocks.fetchInternalAssessmentVersion }));
vi.mock('../../src/lib/media-client.js', () => ({ fetchInternalMediaReadiness: mocks.fetchInternalMediaReadiness }));

const course = {
  id: 'course-1', title: 'Retry foundations', description: 'Short course', thumbnail: 'https://example.test/cover.png',
  price: 0, level: 'BEGINNER' as const,
  chapters: [{ id: 'chapter-1', title: 'Core', order: 0, lessons: [{
    id: 'lesson-1', title: 'Retry safely', order: 0, sourceType: 'UPLOAD' as const, videoUrl: null,
    mediaAssetId: null, content: '<p>Explain retry budgets with one concrete example.</p>', duration: 0, isFree: true, transcripts: [],
  }] }],
};

const input: PublishCourseVersionInput = {
  promise: {
    outcomes: ['Explain bounded retries'], targetLearners: ['Web developers'], prerequisites: [],
    workload: 'One short lesson', language: 'vi', completionSummary: 'Read the lesson and pass the check.',
  },
  requiredAssessmentKeys: ['assessment-1'],
  outcomeMappings: [{
    outcome: 'Explain bounded retries', lessonKeys: ['lesson:lesson-1'], assessmentVersionIds: ['assessment-1'],
    assessmentEvidence: [{ assessmentVersionId: 'assessment-1', itemKeys: ['Q1'] }],
  }],
};

function prismaMock() {
  return {
    course: { findUnique: vi.fn().mockResolvedValue(course) },
    $transaction: vi.fn(),
  };
}

describe('Course publish preflight', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchInternalMediaReadiness.mockResolvedValue(new Map());
    mocks.fetchInternalAssessmentVersion.mockResolvedValue({
      courseId: 'course-1', status: 'PUBLISHED', purpose: 'COURSE_COMPLETION', itemKeys: ['Q1'],
    });
  });

  it('uses the same read-only validation contract as publish', async () => {
    const prisma = prismaMock();
    const service = new CourseVersionService(prisma as any);

    const result = await service.preflight('course-1', input);

    expect(result).toMatchObject({ ready: true, lessonCount: 1, assessmentCount: 1 });
    expect(result.sourceFingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('blocks the same missing assessment item in preflight and publish without creating a version', async () => {
    mocks.fetchInternalAssessmentVersion.mockResolvedValue({
      courseId: 'course-1', status: 'PUBLISHED', purpose: 'COURSE_COMPLETION', itemKeys: ['Q1'],
    });
    const prisma = prismaMock();
    const service = new CourseVersionService(prisma as any);
    const invalidInput = {
      ...input,
      outcomeMappings: [{ ...input.outcomeMappings![0], assessmentEvidence: [{ assessmentVersionId: 'assessment-1', itemKeys: ['Q2'] }] }],
    };

    await expect(service.preflight('course-1', invalidInput)).rejects.toThrow('references missing assessment items: Q2');
    await expect(service.publish('course-1', invalidInput)).rejects.toThrow('references missing assessment items: Q2');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('Course serving fingerprint', () => {
  const transcript = {
    id: 'transcript-a', sourceType: 'STT', contentKind: 'VERBATIM_TRANSCRIPT', provider: 'DEEPGRAM', language: 'en',
    status: 'READY', reviewStatus: 'APPROVED', reviewedBy: 'admin-1', reviewedAt: new Date('2026-09-20T00:00:00Z'),
    fullText: 'A retry is bounded by a deadline.', segments: [{ startSec: 0, endSec: 2, text: 'A retry is bounded.' }],
    durationSec: 2, fileSizeMb: 0.1, confidence: 0.95, contentHash: 'caption-a', videoHash: 'video-1',
    jobId: 'job-a', generatedAt: new Date('2026-09-19T00:00:00Z'),
  };

  const videoCourse = {
    ...course,
    chapters: [{ ...course.chapters[0], lessons: [{
      ...course.chapters[0].lessons[0], sourceType: 'YOUTUBE' as const, videoUrl: 'https://youtu.be/retry', duration: 2, transcripts: [transcript],
    }] }],
  };

  it('revises when approved transcript content changes but ignores review-job identity', () => {
    const firstFingerprint = buildPublishedSnapshot(videoCourse as any, input).sourceFingerprint;
    const changedCaption = {
      ...videoCourse,
      chapters: [{ ...videoCourse.chapters[0], lessons: [{
        ...videoCourse.chapters[0].lessons[0], transcripts: [{ ...transcript, fullText: 'A retry is bounded by a shared deadline.' }],
      }] }],
    };
    const reprocessedSameCaption = {
      ...videoCourse,
      chapters: [{ ...videoCourse.chapters[0], lessons: [{
        ...videoCourse.chapters[0].lessons[0], transcripts: [{ ...transcript, id: 'transcript-b', jobId: 'job-b', provider: 'OPENAI', reviewedAt: new Date('2026-09-21T00:00:00Z') }],
      }] }],
    };

    expect(buildPublishedSnapshot(changedCaption as any, input).sourceFingerprint).not.toBe(firstFingerprint);
    expect(buildPublishedSnapshot(reprocessedSameCaption as any, input).sourceFingerprint).toBe(firstFingerprint);
  });

  it('keeps the currently served version on the first identical transcript-aware republish', async () => {
    const snapshot = buildPublishedSnapshot(videoCourse as any, input);
    const servingVersion = {
      id: 'version-1', status: 'PUBLISHED', sourceFingerprint: (snapshot as any).legacySourceFingerprint,
      sections: [{ lessons: [{ id: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1' }] }],
    };
    const tx = {
      courseVersion: {
        findFirst: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(servingVersion),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        aggregate: vi.fn(),
        create: vi.fn().mockResolvedValue({ id: 'unexpected-new-version' }),
      },
      lessonTranscript: { findMany: vi.fn().mockResolvedValue([{
        sourceType: transcript.sourceType,
        contentKind: transcript.contentKind,
        language: transcript.language,
        status: transcript.status,
        reviewStatus: transcript.reviewStatus,
        fullText: transcript.fullText,
        segments: transcript.segments,
        durationSec: transcript.durationSec,
        lessonVersionId: 'lesson-version-1',
      }]) },
      course: { update: vi.fn() },
      chapter: { updateMany: vi.fn() },
      lesson: { updateMany: vi.fn() },
    };
    const prisma = {
      course: { findUnique: vi.fn().mockResolvedValue(videoCourse) },
      $transaction: vi.fn(async (callback: (tx: typeof tx) => unknown) => callback(tx)),
    };
    const service = new CourseVersionService(prisma as any);

    const result = await service.publish('course-1', input);

    expect(result).toMatchObject({ id: 'version-1', status: 'PUBLISHED' });
    expect(tx.courseVersion.create).not.toHaveBeenCalled();
    expect(tx.lessonTranscript.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { lessonVersionId: { in: ['lesson-version-1'] } },
    }));
  });
});
