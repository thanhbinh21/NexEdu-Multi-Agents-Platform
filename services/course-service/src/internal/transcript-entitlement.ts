type LessonVersionRecord = {
  stableLessonKey: string;
  sectionVersion: { courseVersionId: string; courseVersion: { courseId: string } };
};

type EntitlementStore = {
  lessonVersion: {
    findUnique(args: {
      where: { id: string };
      select: { stableLessonKey: true; sectionVersion: { select: { courseVersionId: true; courseVersion: { select: { courseId: true } } } } };
    }): Promise<LessonVersionRecord | null>;
  };
  enrollmentSignal: {
    findFirst(args: {
      where: { userId: string; courseId: string; courseVersionId: string };
      select: { id: true };
    }): Promise<{ id: string } | null>;
  };
};

export type LearnerTranscriptEntitlementInput = {
  userId: string;
  courseId: string;
  lessonId: string;
  lessonVersionId: string;
};

/**
 * Resolves immutable version ownership before checking learner access.
 * A lessonVersionId is never treated as a courseVersionId or inferred from a
 * mutable legacy lesson row.
 */
export async function canDeliverLearnerTranscript(
  store: EntitlementStore,
  input: LearnerTranscriptEntitlementInput,
): Promise<boolean> {
  const lessonVersion = await store.lessonVersion.findUnique({
    where: { id: input.lessonVersionId },
    select: { stableLessonKey: true, sectionVersion: { select: { courseVersionId: true, courseVersion: { select: { courseId: true } } } } },
  });

  if (!lessonVersion
    || lessonVersion.stableLessonKey !== `lesson:${input.lessonId}`
    || lessonVersion.sectionVersion.courseVersion.courseId !== input.courseId) return false;

  const enrollment = await store.enrollmentSignal.findFirst({
    where: {
      userId: input.userId,
      courseId: input.courseId,
      courseVersionId: lessonVersion.sectionVersion.courseVersionId,
    },
    select: { id: true },
  });

  return Boolean(enrollment);
}
