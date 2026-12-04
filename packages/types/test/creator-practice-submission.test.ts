import { describe, expect, it } from 'vitest';
import {
  creatorPracticeSubmissionInputSchema,
  creatorPracticeSubmissionReviewInputSchema,
} from '../src/creator-practice-submission.js';

describe('Creator practice submission contract', () => {
  it('accepts a version-bound text answer', () => {
    expect(creatorPracticeSubmissionInputSchema.parse({
      courseVersionId: 'course-version-uuid',
      lessonVersionId: 'lesson-version-uuid',
      textContent: 'My answer',
    })).toMatchObject({ textContent: 'My answer' });
  });

  it('accepts HTTP(S) links but rejects credentials and non-web protocols', () => {
    const base = { courseVersionId: 'v1', lessonVersionId: 'l1' };
    expect(creatorPracticeSubmissionInputSchema.safeParse({ ...base, linkUrl: 'https://example.com/work' }).success).toBe(true);
    expect(creatorPracticeSubmissionInputSchema.safeParse({ ...base, linkUrl: 'https://user:secret@example.com/work' }).success).toBe(false);
    expect(creatorPracticeSubmissionInputSchema.safeParse({ ...base, linkUrl: 'javascript:alert(1)' }).success).toBe(false);
  });

  it('requires at least one non-empty answer and bounds submitted text', () => {
    const base = { courseVersionId: 'v1', lessonVersionId: 'l1' };
    expect(creatorPracticeSubmissionInputSchema.safeParse(base).success).toBe(false);
    expect(creatorPracticeSubmissionInputSchema.safeParse({ ...base, textContent: '   ' }).success).toBe(false);
    expect(creatorPracticeSubmissionInputSchema.safeParse({ ...base, textContent: 'x'.repeat(20_001) }).success).toBe(false);
  });

  it('requires actionable feedback for a needs-revision decision', () => {
    const base = { expectedUpdatedAt: '2026-12-05T12:00:00.000Z' };
    expect(creatorPracticeSubmissionReviewInputSchema.safeParse({ ...base, status: 'NEEDS_REVISION' }).success).toBe(false);
    expect(creatorPracticeSubmissionReviewInputSchema.safeParse({ ...base, status: 'NEEDS_REVISION', reviewNotes: '   ' }).success).toBe(false);
    expect(creatorPracticeSubmissionReviewInputSchema.safeParse({ ...base, status: 'NEEDS_REVISION', reviewNotes: 'Add a test case.' }).success).toBe(true);
    expect(creatorPracticeSubmissionReviewInputSchema.safeParse({ ...base, status: 'PASSED' }).success).toBe(true);
  });
});
