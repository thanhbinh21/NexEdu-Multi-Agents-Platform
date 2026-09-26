import { describe, expect, it } from 'vitest';
import { selectCourseCompletionAssessmentVersion } from '../../scripts/seed/canonical-course-mapping.js';

describe('selectCourseCompletionAssessmentVersion', () => {
  it('selects only the completion producer when seed also includes a knowledge check', () => {
    expect(selectCourseCompletionAssessmentVersion([
      { id: 'knowledge-check-v1', purpose: 'KNOWLEDGE_CHECK' },
      { id: 'course-completion-v1', purpose: 'COURSE_COMPLETION' },
    ])).toEqual({ id: 'course-completion-v1', purpose: 'COURSE_COMPLETION' });
  });

  it('fails closed when the completion producer is missing or ambiguous', () => {
    expect(() => selectCourseCompletionAssessmentVersion([{ id: 'knowledge-check-v1', purpose: 'KNOWLEDGE_CHECK' }]))
      .toThrow('found 0');
    expect(() => selectCourseCompletionAssessmentVersion([
      { id: 'completion-v1', purpose: 'COURSE_COMPLETION' },
      { id: 'completion-v2', purpose: 'COURSE_COMPLETION' },
    ])).toThrow('found 2');
  });
});
