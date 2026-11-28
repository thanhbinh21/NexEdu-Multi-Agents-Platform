type CreatorCourseMetricInput = { status?: string | null; enrollmentCount?: number | null };

export function summarizeCreatorCourses(courses: readonly CreatorCourseMetricInput[]) {
  const knownEnrollments = courses.reduce((sum, course) => sum + (course.enrollmentCount ?? 0), 0);
  const hasUnknownEnrollments = courses.some((course) => course.enrollmentCount == null);
  return {
    total: courses.length,
    published: courses.filter((course) => course.status === 'PUBLISHED').length,
    draft: courses.filter((course) => !course.status || course.status === 'DRAFT').length,
    enrollments: {
      value: knownEnrollments,
      state: hasUnknownEnrollments ? 'partial' as const : 'available' as const,
    },
  };
}

export function summarizePendingQuestions(results: readonly ({ count: number } | { error: true })[]) {
  const successful = results.filter((result): result is { count: number } => 'count' in result);
  if (results.length > 0 && successful.length === 0) return { value: null, state: 'unavailable' as const };
  return {
    value: successful.reduce((sum, result) => sum + result.count, 0),
    state: successful.length < results.length ? 'partial' as const : 'available' as const,
  };
}
