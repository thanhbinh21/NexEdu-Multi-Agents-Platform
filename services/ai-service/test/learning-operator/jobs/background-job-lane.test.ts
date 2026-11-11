import { describe, expect, it } from 'vitest';
import { allowsBackgroundClaim } from '../../../src/learning-operator/jobs/background-job-lane.js';

describe('background transport lane', () => {
  it('keeps database claims and Kafka claims mutually exclusive and fails closed on unknown lanes', () => {
    expect(allowsBackgroundClaim('DATABASE', false)).toBe(true);
    expect(allowsBackgroundClaim('KAFKA', false)).toBe(false);
    expect(allowsBackgroundClaim('DATABASE', true)).toBe(false);
    expect(allowsBackgroundClaim('KAFKA', true)).toBe(true);
    expect(allowsBackgroundClaim(null, false)).toBe(false);
  });
});
