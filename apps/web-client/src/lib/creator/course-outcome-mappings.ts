import type { CourseOutcomeMapping } from '@lms/types';

// JSON database round trips may reorder object keys; fingerprints must compare
// the mapping content while preserving the order of its arrays.
export function normalizeCourseOutcomeMappings(mappings: CourseOutcomeMapping[]): CourseOutcomeMapping[] {
  return mappings.map(mapping => ({
    outcome: mapping.outcome,
    lessonKeys: mapping.lessonKeys,
    assessmentVersionIds: mapping.assessmentVersionIds,
    assessmentEvidence: (mapping.assessmentEvidence ?? []).map(evidence => ({
      assessmentVersionId: evidence.assessmentVersionId,
      itemKeys: evidence.itemKeys,
    })),
  }));
}
