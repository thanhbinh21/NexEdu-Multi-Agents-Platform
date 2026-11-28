import { describe, expect, it } from 'vitest';
import { summarizeCreatorCourses, summarizePendingQuestions } from './creator-studio-metrics';

describe('Creator Studio metrics', () => {
  it('keeps a real zero separate from missing enrollment facts', () => {
    expect(summarizeCreatorCourses([{ status: 'PUBLISHED', enrollmentCount: 0 }]).enrollments)
      .toEqual({ value: 0, state: 'available' });
    expect(summarizeCreatorCourses([{ status: 'PUBLISHED' }, { status: 'DRAFT', enrollmentCount: 2 }]).enrollments)
      .toEqual({ value: 2, state: 'partial' });
  });

  it('reports incomplete and unavailable Q&A counts without turning failure into zero', () => {
    expect(summarizePendingQuestions([{ count: 0 }, { error: true }]))
      .toEqual({ value: 0, state: 'partial' });
    expect(summarizePendingQuestions([{ error: true }, { error: true }]))
      .toEqual({ value: null, state: 'unavailable' });
    expect(summarizePendingQuestions([])).toEqual({ value: 0, state: 'available' });
  });
});
