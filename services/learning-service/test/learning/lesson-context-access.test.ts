import { describe, expect, it, vi } from 'vitest';
import { resolveLearnerLessonContext } from '../../src/modules/learning/lesson-context-access.js';

const actor = { userId: 'learner-1', userRole: 'student', traceId: 'trace-1' };
const ref = { kind: 'LESSON' as const, courseId: 'course-1', lessonId: 'lesson-1' };
const availableCourse = { id: 'course-1', servingStatus: 'AVAILABLE' };
const pinnedVersion = { id: 'version-1', courseId: 'course-1', sections: [{ lessons: [{
  id: 'lesson-version-1', stableLessonKey: 'lesson:lesson-1', title: 'Pinned lesson', type: 'ARTICLE' as const,
}] }] };
const lesson = {
  courseId: 'course-1', courseVersionId: 'version-1', lessonVersionId: 'lesson-version-1',
  stableLessonKey: 'lesson:lesson-1', title: 'Pinned lesson', kind: 'ARTICLE' as const,
  contentHash: 'a'.repeat(64), fragments: [{ locator: 'article:body', text: 'Exact pinned content', sourceKind: 'ARTICLE' as const, contentHash: 'a'.repeat(64) }],
  providerUse: { eligible: false as const, basisIds: [] as string[] },
};

function setup(enrollment: unknown, course: unknown = availableCourse, context: unknown = lesson) {
  const store = { enrollment: { findUnique: vi.fn().mockResolvedValue(enrollment) } };
  const dependencies = {
    getCourseById: vi.fn().mockResolvedValue(course),
    getCourseVersionById: vi.fn().mockResolvedValue(pinnedVersion),
    getLessonCompanionContext: vi.fn().mockResolvedValue(context),
  };
  return { store, dependencies };
}

describe('resolveLearnerLessonContext', () => {
  it('resolves only the learner’s active pinned version and keeps provider use denied', async () => {
    const { store, dependencies } = setup({
      id: 'enrollment-1', userId: actor.userId, courseId: ref.courseId,
      courseVersionId: 'version-1', revokedAt: null,
    });

    await expect(resolveLearnerLessonContext(store as never, actor, ref, new AbortController().signal, dependencies))
      .resolves.toMatchObject({ ...lesson, enrollmentId: 'enrollment-1' });
    expect(store.enrollment.findUnique).toHaveBeenCalledWith({
      where: { userId_courseId: { userId: actor.userId, courseId: ref.courseId } },
    });
    expect(dependencies.getLessonCompanionContext).toHaveBeenCalledWith('version-1', 'lesson-version-1', expect.any(AbortSignal));
  });

  it.each([
    ['missing enrollment', null],
    ['revoked enrollment', { id: 'enrollment-1', userId: actor.userId, courseId: ref.courseId, courseVersionId: 'version-1', revokedAt: new Date() }],
    ['unpinned enrollment', { id: 'enrollment-1', userId: actor.userId, courseId: ref.courseId, courseVersionId: null, revokedAt: null }],
    ['foreign enrollment', { id: 'enrollment-1', userId: 'other', courseId: ref.courseId, courseVersionId: 'version-1', revokedAt: null }],
  ])('rejects %s without requesting lesson content', async (_case, enrollment) => {
    const { store, dependencies } = setup(enrollment);

    await expect(resolveLearnerLessonContext(store as never, actor, ref, new AbortController().signal, dependencies)).resolves.toBeNull();
    expect(dependencies.getLessonCompanionContext).not.toHaveBeenCalled();
  });

  it('rejects unavailable Course serving without reading the pinned lesson', async () => {
    const { store, dependencies } = setup(
      { id: 'enrollment-1', userId: actor.userId, courseId: ref.courseId, courseVersionId: 'version-1', revokedAt: null },
      { ...availableCourse, servingStatus: 'UNAVAILABLE' },
    );

    await expect(resolveLearnerLessonContext(store as never, actor, ref, new AbortController().signal, dependencies)).resolves.toBeNull();
    expect(dependencies.getLessonCompanionContext).not.toHaveBeenCalled();
  });

  it('never falls back from the active Course version to a different enrollment pin', async () => {
    const { store, dependencies } = setup({
      id: 'enrollment-1', userId: actor.userId, courseId: ref.courseId,
      courseVersionId: 'version-retired', revokedAt: null,
    });
    dependencies.getCourseVersionById.mockResolvedValue({ ...pinnedVersion, id: 'active-version' });

    await expect(resolveLearnerLessonContext(store as never, actor, ref, new AbortController().signal, dependencies)).resolves.toBeNull();
    expect(dependencies.getLessonCompanionContext).not.toHaveBeenCalled();
  });

  it('rejects a Course or Lesson response that does not match the enrollment pin and ref', async () => {
    const pinnedEnrollment = { id: 'enrollment-1', userId: actor.userId, courseId: ref.courseId, courseVersionId: 'version-1', revokedAt: null };
    const wrongCourse = setup(pinnedEnrollment, availableCourse, { ...lesson, courseId: 'other-course' });
    await expect(resolveLearnerLessonContext(wrongCourse.store as never, actor, ref, new AbortController().signal, wrongCourse.dependencies)).resolves.toBeNull();

    const wrongVersion = setup(pinnedEnrollment, availableCourse, { ...lesson, courseVersionId: 'draft-version' });
    await expect(resolveLearnerLessonContext(wrongVersion.store as never, actor, ref, new AbortController().signal, wrongVersion.dependencies)).resolves.toBeNull();

    const wrongLesson = setup(pinnedEnrollment, availableCourse, { ...lesson, stableLessonKey: 'lesson:other-lesson' });
    await expect(resolveLearnerLessonContext(wrongLesson.store as never, actor, ref, new AbortController().signal, wrongLesson.dependencies)).resolves.toBeNull();
  });

  it('rejects owner and admin preview actors', async () => {
    const { store, dependencies } = setup({ id: 'enrollment-1', userId: actor.userId, courseId: ref.courseId, courseVersionId: 'version-1', revokedAt: null });

    await expect(resolveLearnerLessonContext(store as never, { ...actor, userRole: 'creator' }, ref, new AbortController().signal, dependencies)).resolves.toBeNull();
    expect(store.enrollment.findUnique).not.toHaveBeenCalled();
  });
});
