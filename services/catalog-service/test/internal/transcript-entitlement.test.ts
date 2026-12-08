import { describe, expect, it, vi } from 'vitest';
import { canDeliverLearnerTranscript } from '../../src/modules/transcription/domain/transcript-entitlement.js';
import { TranscriptQueryService } from '../../src/modules/transcription/application/transcript-query.service.js';

function store(version: unknown, enrollment: unknown) {
  return {
    lessonVersion: { findUnique: vi.fn().mockResolvedValue(version) },
    enrollmentSignal: { findFirst: vi.fn().mockResolvedValue(enrollment) },
  };
}

describe('learner transcript entitlement', () => {
  it('delivers a translation only from the requested version, preserving the legacy original-caption overlay', async () => {
    const source = { sourceType: 'AUTO_STT', status: 'READY', reviewStatus: 'APPROVED', fullText: 'Xin chào.',
      segments: [{ start: 1, end: 2, text: 'Xin chào.' }], language: 'vi', sourceLanguage: 'en',
      contentKind: 'TRANSLATED_TRANSCRIPT', mediaAssetId: 'video', updatedAt: new Date() };
    const db = {
      lesson: { findUnique: vi.fn().mockResolvedValue({ chapter: { course: { id: 'course-1', instructorId: 'creator' } } }) },
      lessonVersion: { findUnique: vi.fn().mockResolvedValue({ stableLessonKey: 'lesson:lesson-1', mediaAssetId: 'video',
        sectionVersion: { courseVersionId: 'version-1', courseVersion: { courseId: 'course-1' } } }) },
      enrollmentSignal: { findFirst: vi.fn().mockResolvedValue({ id: 'signal' }) },
      lessonTranscript: { findMany: vi.fn().mockResolvedValue([
        { ...source, id: 'draft-translation', lessonVersionId: null },
        { ...source, id: 'other-version-translation', lessonVersionId: 'another-version' },
      ]) },
    };
    const service = new TranscriptQueryService(db as never);
    const read = () => service.getApprovedLessonTranscripts('lesson-1', 'learner', 'learner', 'requested-version', 'trace');
    expect(await read()).toMatchObject({ statusCode: 200, data: [] });
    db.lessonTranscript.findMany.mockResolvedValueOnce([{ ...source, id: 'published-translation', lessonVersionId: 'requested-version' }]);
    expect(await read()).toMatchObject({ statusCode: 200, data: [{ id: 'published-translation', contentKind: 'TRANSLATED_TRANSCRIPT', language: 'vi' }] });
    db.lessonTranscript.findMany.mockResolvedValueOnce([{ ...source, id: 'original-overlay', contentKind: 'VERBATIM_TRANSCRIPT', lessonVersionId: null }]);
    expect(await read()).toMatchObject({ statusCode: 200, data: [{ id: 'original-overlay' }] });
  });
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
