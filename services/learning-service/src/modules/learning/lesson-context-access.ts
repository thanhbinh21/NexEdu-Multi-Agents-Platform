import type { LessonCompanionContext, CourseBasicInfo, CourseVersionInfo } from '../../infrastructure/clients/course-client.js';
import { getCourseById, getCourseVersionById, getLessonCompanionContext } from '../../infrastructure/clients/course-client.js';
import type { TaskActor } from '../agent-owner/operator/operator-task.service.js';

export type LessonContextRef = { kind: 'LESSON'; courseId: string; lessonId: string };

export type LearnerLessonContext = LessonCompanionContext & { enrollmentId: string };

type EnrollmentGrant = {
  id: string;
  userId: string;
  courseId: string;
  courseVersionId: string | null;
  revokedAt: Date | null;
};

type LessonAccessStore = {
  enrollment: {
    findUnique(args: { where: { userId_courseId: { userId: string; courseId: string } } }): Promise<EnrollmentGrant | null>;
  };
};

type LessonAccessDependencies = {
  getCourseById(courseId: string, options: { throwOnUnavailable: true }): Promise<CourseBasicInfo | null>;
  getCourseVersionById(versionId: string, options: { throwOnUnavailable: true; signal: AbortSignal }): Promise<CourseVersionInfo | null>;
  getLessonCompanionContext(courseVersionId: string, lessonVersionId: string, signal: AbortSignal): Promise<LessonCompanionContext | null>;
};

const defaultDependencies: LessonAccessDependencies = {
  getCourseById,
  getCourseVersionById,
  getLessonCompanionContext,
};

function matchesLessonSelector(lesson: CourseVersionInfo['sections'][number]['lessons'][number], selector: string): boolean {
  return lesson.id === selector
    || lesson.stableLessonKey === selector
    || lesson.stableLessonKey === `lesson:${selector}`;
}

/** Rechecks learner access against Learning's enrollment and the immutable Course pin on every call. */
export async function resolveLearnerLessonContext(
  store: LessonAccessStore,
  actor: Pick<TaskActor, 'userId' | 'userRole'>,
  ref: LessonContextRef,
  signal: AbortSignal,
  dependencies: LessonAccessDependencies = defaultDependencies,
): Promise<LearnerLessonContext | null> {
  if (!['learner', 'student'].includes(actor.userRole.toLowerCase())) return null;

  const enrollment = await store.enrollment.findUnique({
    where: { userId_courseId: { userId: actor.userId, courseId: ref.courseId } },
  });
  if (!enrollment
    || enrollment.userId !== actor.userId
    || enrollment.courseId !== ref.courseId
    || enrollment.revokedAt
    || !enrollment.courseVersionId) return null;

  const course = await dependencies.getCourseById(ref.courseId, { throwOnUnavailable: true });
  if (!course || course.id !== ref.courseId || course.servingStatus !== 'AVAILABLE') return null;

  const version = await dependencies.getCourseVersionById(enrollment.courseVersionId, { throwOnUnavailable: true, signal });
  if (!version || version.id !== enrollment.courseVersionId || version.courseId !== ref.courseId) return null;
  const lesson = version.sections.flatMap((section) => section.lessons).find((candidate) => matchesLessonSelector(candidate, ref.lessonId));
  if (!lesson) return null;

  const context = await dependencies.getLessonCompanionContext(version.id, lesson.id, signal);
  if (!context
    || context.courseId !== ref.courseId
    || context.courseVersionId !== version.id
    || context.lessonVersionId !== lesson.id
    || context.stableLessonKey !== lesson.stableLessonKey
    || context.kind !== lesson.type
    || context.providerUse.eligible !== false
    || context.providerUse.basisIds.length !== 0) return null;

  return { ...context, enrollmentId: enrollment.id };
}
