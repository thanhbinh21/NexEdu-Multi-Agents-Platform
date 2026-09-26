import type { CatalogCourse } from './catalog.js';

export function buildCanonicalOutcomeMappings(input: {
  course: Pick<CatalogCourse, 'outcomes' | 'outcomeLessonKeys' | 'integrationCheck' | 'sections'>;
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

  return input.course.outcomes.map((outcome, outcomeIndex) => {
    const catalogLessonKeys = input.course.outcomeLessonKeys[outcome];
    if (!catalogLessonKeys?.length || new Set(catalogLessonKeys).size !== catalogLessonKeys.length
      || catalogLessonKeys.some((key) => !lessonKeys.has(key))) {
      throw new Error(`Canonical outcome mapping has missing, duplicate, or unknown lesson keys for "${outcome}".`);
    }
    return {
      outcome,
      lessonKeys: catalogLessonKeys.map(input.stableLessonKey),
      assessmentVersionIds: [input.assessmentVersionId],
      assessmentEvidence: [{ assessmentVersionId: input.assessmentVersionId, itemKeys: [
        `Q${outcomeIndex + 1}`,
        ...(input.course.integrationCheck ? [`Q${input.course.outcomes.length + 1}`] : []),
     ] }],
    };
  });
}

export function buildCanonicalCompletionAssessmentItems(course: Pick<CatalogCourse, 'slug' | 'outcomes' | 'outcomeLessonKeys' | 'completionChecks' | 'sections'>) {
  const lessonByKey = new Map(course.sections.flatMap((section) => section.lessons).map((lesson) => [lesson.key, lesson]));
  const checkOutcomes = Object.keys(course.completionChecks);
  if (checkOutcomes.length !== course.outcomes.length
    || course.outcomes.some((outcome) => !Object.hasOwn(course.completionChecks, outcome))) {
    throw new Error(`Canonical course ${course.slug} requires one authored completion check per outcome.`);
  }
  const outcomeItems = course.outcomes.map((outcome, index) => {
    const lessonKeys = course.outcomeLessonKeys[outcome] ?? [];
    const lesson = lessonKeys.map((key) => lessonByKey.get(key)).find(Boolean);
    const check = course.completionChecks[outcome];
    if (!lesson || !check.criterion.trim() || !check.prompt.trim()
      || check.choices.length < 3 || !check.choices.some((choice) => choice.key === check.correctKey)
      || !check.rationale.trim()) {
      throw new Error(`Canonical course ${course.slug} has incomplete assessment evidence for outcome "${outcome}".`);
    }
    return {
      itemKey: `Q${index + 1}`,
      outcome,
      lessonKeys,
      criterion: check.criterion,
      prompt: check.prompt,
      choices: check.choices,
      correctKey: check.correctKey,
      rationale: check.rationale,
    };
  });
  if (!course.integrationCheck) return outcomeItems;
  const check = course.integrationCheck;
  if (!check.criterion.trim() || !check.prompt.trim() || check.choices.length < 3
    || !check.choices.some((choice) => choice.key === check.correctKey) || !check.rationale.trim()) {
    throw new Error(`Canonical course ${course.slug} has incomplete integrated assessment evidence.`);
  }
  return [...outcomeItems, {
    itemKey: `Q${course.outcomes.length + 1}`,
    outcome: course.outcomes.join(' + '),
    lessonKeys: [...new Set(course.outcomes.flatMap((outcome) => course.outcomeLessonKeys[outcome] ?? []))],
    criterion: check.criterion,
    prompt: check.prompt,
    choices: check.choices,
    correctKey: check.correctKey,
    rationale: check.rationale,
  }];
}

export function selectCourseCompletionAssessmentVersion(versions: Array<{ id: string; purpose: string }>) {
  const completionVersions = versions.filter((version) => version.purpose === 'COURSE_COMPLETION');
  if (completionVersions.length !== 1 || !completionVersions[0].id.trim()) {
    throw new Error(`Canonical course requires exactly one COURSE_COMPLETION assessment version; found ${completionVersions.length}.`);
  }
  return completionVersions[0];
}
