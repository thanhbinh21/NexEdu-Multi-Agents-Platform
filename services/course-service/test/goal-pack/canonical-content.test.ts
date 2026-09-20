import { describe, expect, it } from 'vitest';
import { PHASE22_CANONICAL_PACKS } from '../../../../scripts/phase22-canonical-content.js';

describe('Phase 22 canonical editorial content', () => {
  it('defines the four roadmap packs with source-backed, non-template units', () => {
    expect(PHASE22_CANONICAL_PACKS).toHaveLength(4);
    expect(PHASE22_CANONICAL_PACKS.map((pack) => pack.key)).toEqual([
      'GOAL_BACKEND_RETRY_REASONING',
      'GOAL_AUTH_SESSION_BOUNDARIES',
      'GOAL_SQL_QUERY_REASONING',
      'GOAL_FRONTEND_ASYNC_RECOVERY',
    ]);

    for (const pack of PHASE22_CANONICAL_PACKS) {
      expect(pack.source.locator.length).toBeGreaterThan(10);
      expect(pack.units.length).toBeGreaterThanOrEqual(3);
      expect(new Set(pack.units.map((unit) => unit.key)).size).toBe(pack.units.length);

      for (const unit of pack.units) {
        expect(unit.examples.length).toBeGreaterThanOrEqual(2);
        expect(unit.counterexamples.length).toBeGreaterThanOrEqual(2);
        expect(unit.misconceptions.length).toBeGreaterThanOrEqual(2);
        expect(unit.tradeoffs.length).toBeGreaterThanOrEqual(2);
        expect(unit.verificationCues.length).toBeGreaterThanOrEqual(2);
        expect(unit.source.uri).toMatch(/^https?:\/\//);
        expect(unit.source.locator.length).toBeGreaterThan(10);
        expect(unit.claimKey).toContain(pack.key.toLowerCase());
        expect(unit.practical.rubricKey).toBe(`${unit.key}_RUBRIC`);
        expect(unit.objective.itemKey).toBe(`${unit.key}_CHECK`);
        expect(unit.retrieval.definitionKey).toBe(`${unit.key}_DELAYED`);
      }

      const unitKeys = new Set(pack.units.map((unit) => unit.key));
      expect(pack.units.flatMap((unit) => unit.prerequisiteKeys).every((key) => unitKeys.has(key))).toBe(true);
    }
  });
});
