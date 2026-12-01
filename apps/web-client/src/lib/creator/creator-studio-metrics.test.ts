import { describe, expect, it } from 'vitest';
import { summarizeCreatorCourses } from './creator-studio-metrics';

describe('Creator Studio metrics', () => {
  it('keeps a real zero separate from missing enrollment facts', () => {
    expect(summarizeCreatorCourses([{ status: 'PUBLISHED', enrollmentCount: 0 }]).enrollments)
      .toEqual({ value: 0, state: 'available' });
    expect(summarizeCreatorCourses([{ status: 'PUBLISHED' }, { status: 'DRAFT', enrollmentCount: 2 }]).enrollments)
      .toEqual({ value: 2, state: 'partial' });
  });
});
