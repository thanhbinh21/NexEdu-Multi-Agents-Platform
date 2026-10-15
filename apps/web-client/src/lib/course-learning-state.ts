export function courseHasStarted(course: {
  lastAccessedAt?: string | null;
  lastLessonId?: string | null;
  completedLessons?: number | null;
  progressPercent?: number | null;
}): boolean {
  return Boolean(course.lastLessonId || (course.completedLessons ?? 0) > 0 || (course.progressPercent ?? 0) > 0);
}
