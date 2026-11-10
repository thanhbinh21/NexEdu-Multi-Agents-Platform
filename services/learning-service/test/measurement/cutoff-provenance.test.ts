import { describe, expect, it } from 'vitest';
import { resolveEffectiveReviewsAtCutoff } from '../../src/modules/measurement/capture.js';

describe('18-A3: Cutoff Lineage & Provenance Integrity (M17-04)', () => {
  it('does not allow post-cutoff review to alter standing score or observedAt timestamp', () => {
    const cutoff = new Date('2026-09-09T12:00:00.000Z');

    const submission = {
      id: 'sub-1',
      userId: 'user-1',
      submittedAt: new Date('2026-09-08T10:00:00.000Z'),
      score: 95, // Database was updated by post-cutoff review to 95
      reviewedAt: new Date('2026-09-10T09:00:00.000Z'), // Post-cutoff mutation!
      reviews: [
        {
          id: 'rev-1',
          reviewVersion: 1,
          reviewedAt: new Date('2026-09-09T08:00:00.000Z'), // Before cutoff
          supersedesReviewId: null,
          score: 70,
          reviewerId: 'reviewer-A',
        },
        {
          id: 'rev-2',
          reviewVersion: 2,
          reviewedAt: new Date('2026-09-10T09:00:00.000Z'), // After cutoff
          supersedesReviewId: 'rev-1',
          score: 95,
          reviewerId: 'reviewer-B',
        },
      ],
    };

    const effective = resolveEffectiveReviewsAtCutoff(submission.reviews, cutoff);
    expect(effective.length).toBe(1);
    expect(effective[0].id).toBe('rev-1');
    expect(effective[0].score).toBe(70);
    // At cutoff, effective review timestamp was 2026-09-09T08:00:00.000Z, NOT the post-cutoff reviewedAt
    expect(effective[0].reviewedAt.toISOString()).toBe('2026-09-09T08:00:00.000Z');
  });

  it('unreviewed submission at cutoff does not fallback to current mutated score or future review', () => {
    const cutoff = new Date('2026-09-09T12:00:00.000Z');

    const unreviewedSubmission = {
      id: 'sub-unreviewed',
      userId: 'user-1',
      submittedAt: new Date('2026-09-09T10:00:00.000Z'),
      score: 85, // Current score in DB from review on Sept 10
      reviewedAt: new Date('2026-09-10T10:00:00.000Z'),
      reviews: [
        {
          id: 'rev-late',
          reviewVersion: 1,
          reviewedAt: new Date('2026-09-10T10:00:00.000Z'), // After cutoff!
          supersedesReviewId: null,
          score: 85,
        },
      ],
    };

    const effective = resolveEffectiveReviewsAtCutoff(unreviewedSubmission.reviews, cutoff);
    expect(effective.length).toBe(0); // No review standing at cutoff!
  });
});
