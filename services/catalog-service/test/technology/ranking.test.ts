import { describe, expect, it } from 'vitest';
import {
  calculateRankScore,
  computeFreshnessScore,
  computeTrustScore,
  computeVelocityScore,
} from '../../src/modules/technology/pipeline/ranking.js';

describe('Technology Ranking Engine', () => {
  const fixedNow = new Date('2026-09-24T12:00:00.000Z');

  it('awards higher freshness score to newer items', () => {
    const twoHoursAgo = new Date('2026-09-24T10:00:00.000Z');
    const threeDaysAgo = new Date('2026-09-21T12:00:00.000Z');
    const tenDaysAgo = new Date('2026-09-14T12:00:00.000Z');

    const scoreRecent = computeFreshnessScore(twoHoursAgo, fixedNow);
    const scoreMedium = computeFreshnessScore(threeDaysAgo, fixedNow);
    const scoreOld = computeFreshnessScore(tenDaysAgo, fixedNow);

    expect(scoreRecent).toBeGreaterThan(scoreMedium);
    expect(scoreMedium).toBeGreaterThan(scoreOld);
  });

  it('assigns trust scores according to hierarchy', () => {
    expect(computeTrustScore('PRIMARY')).toBe(30);
    expect(computeTrustScore('SECONDARY')).toBe(15);
    expect(computeTrustScore('COMMUNITY')).toBe(5);
  });

  it('prioritizes stars velocity over total stars for repositories', () => {
    // High velocity repo: 2,000 total stars, +800 today
    const highVelocityScore = computeVelocityScore(
      {
        itemType: 'REPOSITORY',
        publishedAt: new Date('2026-09-20T12:00:00.000Z'),
        starsDelta24h: 800,
        stars: 2000,
      },
      fixedNow,
    );

    // Stagnant repo: 100,000 total stars, +5 today
    const stagnantScore = computeVelocityScore(
      {
        itemType: 'REPOSITORY',
        publishedAt: new Date('2026-09-20T12:00:00.000Z'),
        starsDelta24h: 5,
        stars: 100000,
      },
      fixedNow,
    );

    expect(highVelocityScore).toBeGreaterThan(stagnantScore);
  });

  it('does not manufacture a seven-day signal by multiplying the last-day value', () => {
    expect(computeVelocityScore({
      itemType: 'REPOSITORY',
      publishedAt: new Date('2026-09-23T12:00:00.000Z'),
      starsDelta24h: 10,
    }, fixedNow)).toBe(8);
  });

  it('calculates deterministic composite rankScore', () => {
    const score1 = calculateRankScore(
      {
        itemType: 'MODEL_RELEASE',
        publishedAt: new Date('2026-09-24T06:00:00.000Z'),
        trustLevel: 'PRIMARY',
      },
      fixedNow,
    );

    const score2 = calculateRankScore(
      {
        itemType: 'MODEL_RELEASE',
        publishedAt: new Date('2026-09-24T06:00:00.000Z'),
        trustLevel: 'PRIMARY',
      },
      fixedNow,
    );

    expect(score1).toBe(score2);
    expect(score1).toBeGreaterThan(50);
  });
});
