import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { buildPublishedSnapshot, CourseVersionService, type PublishCourseVersionInput } from '../../src/modules/course/application/course-version.service.js';

const mocks = vi.hoisted(() => ({ fetchInternalAssessmentVersion: vi.fn() }));
vi.mock('../../src/infrastructure/clients/learning-client.js', () => ({ fetchInternalAssessmentVersion: mocks.fetchInternalAssessmentVersion }));
vi.mock('../../src/infrastructure/clients/media-client.js', () => ({ fetchInternalMediaReadiness: vi.fn().mockResolvedValue(new Map()) }));

const baseCourse = {
  id: 'course-1', title: 'Retry foundations', description: 'A useful short course', thumbnail: 'https://example.test/cover.png',
  price: 300, draftPrice: 450, level: 'BEGINNER' as const, draftRevision: 1,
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

describe('Course offer price versioning', () => {
  beforeEach(() => mocks.fetchInternalAssessmentVersion.mockResolvedValue({
    courseId: 'course-1', status: 'PUBLISHED', purpose: 'COURSE_COMPLETION', itemKeys: ['Q1'],
  }));

  it('uses the pending offer in the immutable snapshot and its fingerprint', () => {
    const pending = buildPublishedSnapshot(baseCourse, input);
    const unchanged = buildPublishedSnapshot({ ...baseCourse, draftPrice: null }, input);

    expect(pending.price).toBe(450);
    expect(unchanged.price).toBe(300);
    expect(pending.sourceFingerprint).not.toBe(unchanged.sourceFingerprint);
  });

  it('commits the pending price with the published version and clears only the pending value', async () => {
    const version = { id: 'version-2', versionNumber: 2, status: 'PUBLISHED', price: 450, sections: [{ lessons: [] }] };
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: 'course-1', draft_revision: baseCourse.draftRevision }]),
      courseVersion: {
        findFirst: vi.fn().mockResolvedValue(null),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        aggregate: vi.fn().mockResolvedValue({ _max: { versionNumber: 1 } }),
        create: vi.fn().mockResolvedValue(version),
      },
      course: { update: vi.fn() },
      chapter: { updateMany: vi.fn() },
      lesson: { updateMany: vi.fn() },
    };
    const prisma = {
      course: { findUnique: vi.fn().mockResolvedValue(baseCourse) },
      $transaction: vi.fn(async (callback: (value: typeof tx) => unknown) => callback(tx)),
    };
    const service = new CourseVersionService(prisma as any);

    const published = await service.publish('course-1', input);

    expect(published).toBe(version);
    expect(tx.$queryRaw).toHaveBeenCalledOnce();
    expect(tx.courseVersion.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ price: 450, versionNumber: 2 }),
    }));
    expect(tx.course.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'course-1' }, data: expect.objectContaining({ price: 450, draftPrice: null, status: 'PUBLISHED' }),
    }));
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'Serializable' });
  });

  it('rejects a draft changed after preflight before opening the publish transaction', async () => {
    const prisma = {
      course: { findUnique: vi.fn().mockResolvedValue(baseCourse) },
      $transaction: vi.fn(),
    };
    const service = new CourseVersionService(prisma as any);

    await expect(service.publish('course-1', {
      ...input,
      expectedSourceFingerprint: '0'.repeat(64),
    })).rejects.toBeInstanceOf(ConflictException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
