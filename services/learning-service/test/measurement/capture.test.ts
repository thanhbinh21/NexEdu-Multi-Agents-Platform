import { describe, expect, it } from 'vitest';
import { resolveEffectiveReviewsAtCutoff } from '../../src/modules/measurement/capture.js';

describe('Measurement Capture - resolveEffectiveReviewsAtCutoff', () => {
  it('correctly selects standing review at cutoff and ignores later reviews or future supersessions', () => {
    const cutoff = new Date('2026-09-01T12:00:00.000Z');

    const reviews = [
      {
        id: 'rev-1',
        reviewVersion: 1,
        reviewedAt: new Date('2026-09-01T10:00:00.000Z'),
        supersedesReviewId: null,
        score: 60,
      },
      {
        id: 'rev-2',
        reviewVersion: 2,
        reviewedAt: new Date('2026-09-01T11:00:00.000Z'),
        supersedesReviewId: 'rev-1',
        score: 80,
      },
      // Review 3 occurred after cutoff
      {
        id: 'rev-3',
        reviewVersion: 3,
        reviewedAt: new Date('2026-09-01T13:00:00.000Z'),
        supersedesReviewId: 'rev-2',
        score: 95,
      },
    ];

    const effective = resolveEffectiveReviewsAtCutoff(reviews, cutoff);
    expect(effective.length).toBe(1);
    expect(effective[0].id).toBe('rev-2');
    expect(effective[0].score).toBe(80);
  });

  it('filters out earlier review when superseded before cutoff', () => {
    const cutoff = new Date('2026-09-01T12:00:00.000Z');

    const reviews = [
      {
        id: 'rev-1',
        reviewVersion: 1,
        reviewedAt: new Date('2026-09-01T08:00:00.000Z'),
        supersedesReviewId: null,
        score: 50,
      },
      {
        id: 'rev-2',
        reviewVersion: 2,
        reviewedAt: new Date('2026-09-01T09:00:00.000Z'),
        supersedesReviewId: 'rev-1',
        score: 75,
      },
    ];

    const effective = resolveEffectiveReviewsAtCutoff(reviews, cutoff);
    expect(effective.length).toBe(1);
    expect(effective[0].id).toBe('rev-2');
  });
});
