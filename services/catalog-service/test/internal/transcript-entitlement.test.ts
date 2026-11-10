import { describe, expect, it, vi } from 'vitest';
import { canDeliverLearnerTranscript } from '../../src/modules/transcription/domain/transcript-entitlement.js';

function store(version: unknown, enrollment: unknown) {
  return {
    lessonVersion: { findUnique: vi.fn().mockResolvedValue(version) },
    enrollmentSignal: { findFirst: vi.fn().mockResolvedValue(enrollment) },
  };
}

describe('learner transcript entitlement', () => {
  it('allows a learner only when the requested lesson version belongs to the pinned course version', async () => {
    const db = store(
      { stableLessonKey: 'lesson:lesson-1', sectionVersion: { courseVersionId: 'version-1', courseVersion: { courseId: 'course-1' } } },
      { id: 'signal-1' },
    );

    await expect(canDeliverLearnerTranscript(db, {
      userId: 'learner-1', courseId: 'course-1', lessonId: 'lesson-1', lessonVersionId: 'lesson-version-1',
    })).resolves.toBe(true);
    expect(db.enrollmentSignal.findFirst).toHaveBeenCalledWith({
      where: { userId: 'learner-1', courseId: 'course-1', courseVersionId: 'version-1' },
      select: { id: true },
    });
  });

  it('denies a lesson version from another legacy lesson even when the learner is enrolled', async () => {
    const db = store(
      { stableLessonKey: 'lesson:other-lesson', sectionVersion: { courseVersionId: 'version-1', courseVersion: { courseId: 'course-1' } } },
      { id: 'signal-1' },
    );

    await expect(canDeliverLearnerTranscript(db, {
      userId: 'learner-1', courseId: 'course-1', lessonId: 'lesson-1', lessonVersionId: 'lesson-version-1',
    })).resolves.toBe(false);
    expect(db.enrollmentSignal.findFirst).not.toHaveBeenCalled();
  });

  it('denies a learner whose enrollment is pinned to another course version', async () => {
    const db = store(
      { stableLessonKey: 'lesson:lesson-1', sectionVersion: { courseVersionId: 'version-2', courseVersion: { courseId: 'course-1' } } },
      null,
    );

    await expect(canDeliverLearnerTranscript(db, {
      userId: 'learner-1', courseId: 'course-1', lessonId: 'lesson-1', lessonVersionId: 'lesson-version-1',
    })).resolves.toBe(false);
  });
});
