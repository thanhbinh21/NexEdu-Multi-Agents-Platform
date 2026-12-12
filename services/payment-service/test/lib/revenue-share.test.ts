import { describe, expect, it } from 'vitest';
import { calculateRevenueSplit } from '../../src/lib/revenue-share.js';

describe('calculateRevenueSplit', () => {
  it('uses 70/30 split by default ratio', () => {
    const result = calculateRevenueSplit(1_000_000, 0.7);
    expect(result.netAmount).toBe(700000);
    expect(result.platformFee).toBe(300000);
    expect(result.revenueSharePct).toBe(0.7);
    expect(result.platformFeePct).toBe(0.3);
  });

  it('supports custom ratio from config', () => {
    const result = calculateRevenueSplit(250_000, 0.65);
    expect(result.netAmount).toBe(162500);
    expect(result.platformFee).toBe(87500);
    expect(result.revenueSharePct).toBe(0.65);
    expect(result.platformFeePct).toBe(0.35);
  });

  it.each([
    [1, 0.7],
    [101, 0.3333],
    [10_001, 0.6667],
    [49_000, 0.7],
  ])('keeps rounded Creator net plus platform fee equal to gross for %i at %s', (gross, share) => {
    const result = calculateRevenueSplit(gross, share);

    expect(result.netAmount + result.platformFee).toBe(gross);
    expect(result.platformFeePct + result.revenueSharePct).toBeCloseTo(1, 4);
  });

  it('rounds VND creator share half-up to a whole đồng', () => {
    expect(calculateRevenueSplit(3, 0.5)).toMatchObject({ gross: 3, netAmount: 2, platformFee: 1 });
    expect(calculateRevenueSplit(101, 0.3333)).toMatchObject({ gross: 101, netAmount: 34, platformFee: 67 });
  });

  it.each([
    [45, 0.7, 32, 13],
    [45_000, 0.6667, 30_002, 14_998],
    [12_855, 0.7, 8_999, 3_856],
  ])('rounds the exact four-decimal split for %i at %s', (gross, share, netAmount, platformFee) => {
    expect(calculateRevenueSplit(gross, share)).toMatchObject({ gross, netAmount, platformFee });
  });
});
