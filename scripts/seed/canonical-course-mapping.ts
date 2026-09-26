import type { CatalogCourse } from './catalog.js';

export function buildCanonicalOutcomeMappings(input: {
  course: Pick<CatalogCourse, 'outcomes' | 'outcomeLessonKeys' | 'sections'>;
  stableLessonKey: (catalogLessonKey: string) => string;
  assessmentVersionId: string;
}) {
  if (!input.assessmentVersionId.trim()) {
    throw new Error('Canonical outcome mappings require a pinned course-completion assessment version.');
  }

  const lessonKeys = new Set(input.course.sections.flatMap((section) => section.lessons.map((lesson) => lesson.key)));
  const mappedOutcomes = Object.keys(input.course.outcomeLessonKeys);
  if (mappedOutcomes.length !== input.course.outcomes.length
    || input.course.outcomes.some((outcome) => !Object.hasOwn(input.course.outcomeLessonKeys, outcome))
    || new Set(mappedOutcomes).size !== mappedOutcomes.length) {
    throw new Error(`Canonical outcome lesson mappings do not cover course outcomes for ${input.course.outcomes.join(', ')}.`);
  }

  return input.course.outcomes.map((outcome) => {
    const catalogLessonKeys = input.course.outcomeLessonKeys[outcome];
    if (!catalogLessonKeys?.length || new Set(catalogLessonKeys).size !== catalogLessonKeys.length
      || catalogLessonKeys.some((key) => !lessonKeys.has(key))) {
      throw new Error(`Canonical outcome mapping has missing, duplicate, or unknown lesson keys for "${outcome}".`);
    }
    return {
      outcome,
      lessonKeys: catalogLessonKeys.map(input.stableLessonKey),
      assessmentVersionIds: [input.assessmentVersionId],
    };
  });
}

export function selectCourseCompletionAssessmentVersion(versions: Array<{ id: string; purpose: string }>) {
  const completionVersions = versions.filter((version) => version.purpose === 'COURSE_COMPLETION');
  if (completionVersions.length !== 1 || !completionVersions[0].id.trim()) {
    throw new Error(`Canonical course requires exactly one COURSE_COMPLETION assessment version; found ${completionVersions.length}.`);
  }
  return completionVersions[0];
}
