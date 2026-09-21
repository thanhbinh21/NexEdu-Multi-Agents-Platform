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

  it('eliminates 100% "A" bias with natural answer distribution and realistic choices', () => {
    const allObjectives = PHASE22_CANONICAL_PACKS.flatMap((pack) => pack.units.map((unit) => unit.objective));
    expect(allObjectives).toHaveLength(12);

    const keyCounts = allObjectives.reduce<Record<string, number>>((acc, obj) => {
      acc[obj.correctKey] = (acc[obj.correctKey] || 0) + 1;
      return acc;
    }, {});

    // Must not be 100% 'A'
    expect(keyCounts['A']).toBeLessThan(allObjectives.length);
    // Natural balanced distribution across 12 items: 4 A, 4 B, 4 C
    expect(keyCounts['A']).toBe(4);
    expect(keyCounts['B']).toBe(4);
    expect(keyCounts['C']).toBe(4);

    for (const obj of allObjectives) {
      expect(obj.choices.length).toBeGreaterThanOrEqual(3);
      const choiceKeys = obj.choices.map((c) => c.key);
      expect(choiceKeys).toContain(obj.correctKey);
      expect(obj.rationale.length).toBeGreaterThan(15);
      // All distractors must have meaningful length and not be empty placeholders
      for (const choice of obj.choices) {
        expect(choice.text.length).toBeGreaterThan(10);
      }
    }
  });

  it('ensures unit keys are clean identifiers and never contain raw URLs or unnormalized paths', () => {
    for (const pack of PHASE22_CANONICAL_PACKS) {
      for (const unit of pack.units) {
        expect(unit.key).toMatch(/^[A-Z0-9_]+$/);
        expect(unit.key).not.toContain('http');
        expect(unit.key).not.toContain('/');
      }
    }
  });

  it('validates comprehensive editorial criteria across all 12 units for independent review acceptance', () => {
    for (const pack of PHASE22_CANONICAL_PACKS) {
      expect(pack.title.length).toBeGreaterThan(15);
      expect(pack.description.length).toBeGreaterThan(25);

      for (const unit of pack.units) {
        // Core pedagogical scaffolding
        expect(unit.title.length).toBeGreaterThan(10);
        expect(unit.summary.length).toBeGreaterThan(30);
        expect(unit.mentalModel.length).toBeGreaterThan(30);

        for (const ex of unit.examples) {
          expect(ex.length).toBeGreaterThan(20);
        }
        for (const cex of unit.counterexamples) {
          expect(cex.length).toBeGreaterThan(20);
        }
        for (const misc of unit.misconceptions) {
          expect(misc.length).toBeGreaterThan(20);
        }
        for (const trade of unit.tradeoffs) {
          expect(trade.length).toBeGreaterThan(20);
        }
        for (const cue of unit.verificationCues) {
          expect(cue.length).toBeGreaterThan(20);
        }

        // Practical task editorial quality
        expect(unit.practical.title.length).toBeGreaterThan(10);
        expect(unit.practical.brief.length).toBeGreaterThan(50);
        expect(unit.practical.rubricLabel.length).toBeGreaterThan(10);
        expect(unit.practical.rubricDescription.length).toBeGreaterThan(30);
        expect(unit.practical.skillKey.length).toBeGreaterThan(5);

        // Delayed retrieval editorial quality
        expect(unit.retrieval.prompt.length).toBeGreaterThan(25);
        expect(unit.retrieval.expectedAnswer.length).toBeGreaterThan(15);
        expect(unit.retrieval.skillKey).toBe(unit.practical.skillKey);

        // Objective check editorial quality
        expect(unit.objective.prompt.length).toBeGreaterThan(30);
        expect(unit.objective.rationale.length).toBeGreaterThan(20);
      }
    }
  });
});
