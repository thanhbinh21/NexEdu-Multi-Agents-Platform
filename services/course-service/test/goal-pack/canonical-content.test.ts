import { describe, expect, it } from 'vitest';
import { CANONICAL_GOAL_PACKS } from '../../../../scripts/seed/canonical-content.js';

describe('canonical editorial content', () => {
  it('defines the roadmap packs and standalone NexEdu-owned Foundation pack', () => {
    expect(CANONICAL_GOAL_PACKS).toHaveLength(5);
    expect(CANONICAL_GOAL_PACKS.map((pack) => pack.key)).toEqual([
      'GOAL_BACKEND_RETRY_REASONING',
      'GOAL_AUTH_SESSION_BOUNDARIES',
      'GOAL_SQL_QUERY_REASONING',
      'GOAL_FRONTEND_ASYNC_RECOVERY',
      'GOAL_PUBLIC_WEB_API_FOUNDATION',
    ]);

    for (const pack of CANONICAL_GOAL_PACKS) {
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
        if (!pack.foundationOwned) expect(unit.claimKey).toContain(pack.key.toLowerCase());
        expect(unit.practical.rubricKey).toMatch(/^[A-Z0-9_]+_RUBRIC$/);
        if (unit.objective) expect(unit.objective.itemKey).toMatch(/^[A-Z0-9_]+_CHECK$/);
        expect(unit.retrieval.definitionKey).toMatch(/^[A-Z0-9_]+_DELAYED$/);
      }

      const unitKeys = new Set(pack.units.map((unit) => unit.key));
      expect(pack.units.flatMap((unit) => unit.prerequisiteKeys).every((key) => unitKeys.has(key))).toBe(true);
    }
  });

  it('keeps any authored objective checks deterministic with meaningful rationale', () => {
    const allObjectives = CANONICAL_GOAL_PACKS.flatMap((pack) => pack.units.flatMap((unit) => unit.objective ? [unit.objective] : []));
    expect(allObjectives.length).toBeGreaterThan(0);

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
    for (const pack of CANONICAL_GOAL_PACKS) {
      for (const unit of pack.units) {
        expect(unit.key).toMatch(/^[A-Z0-9_]+$/);
        expect(unit.key).not.toContain('http');
        expect(unit.key).not.toContain('/');
      }
    }
  });

  it('checks required free Foundation examples and practice without claiming editorial approval', () => {
    const foundation = CANONICAL_GOAL_PACKS.find((pack) => pack.key === 'GOAL_PUBLIC_WEB_API_FOUNDATION');
    expect(foundation?.foundationOwned).toBe(true);
    expect(foundation?.publisherOwnerCourseSlug).toBeUndefined();
    expect(foundation?.prerequisites?.join(' ')).toContain('JavaScript, JSON và Promise được giới thiệu như bridge miễn phí');
    expect(foundation?.units.map((unit) => unit.key)).toEqual([
      'WEB_HTTP_BOUNDARY',
      'WEB_API_UI_STATES',
      'WEB_API_REQUEST_RACE',
      'WEB_REQUEST_RECOVERY',
    ]);

    for (const unit of foundation?.units ?? []) {
      expect(unit.workedExample?.input.length).toBeGreaterThan(30);
      expect(unit.workedExample?.expectedOutput.length).toBeGreaterThan(30);
      expect(unit.workedExample?.explanation.length).toBeGreaterThan(40);
      expect(unit.practiceItems?.length).toBeGreaterThan(0);
      for (const item of unit.practiceItems ?? []) {
        expect(item.expectedAnswer.length).toBeGreaterThan(0);
        expect(item.successFeedback.length).toBeGreaterThan(10);
        expect(item.explanation.length).toBeGreaterThan(40);
        if (item.type === 'MULTIPLE_CHOICE') expect(item.choices?.map((choice) => choice.key)).toContain(item.expectedAnswer);
      }
      for (const reference of [unit.source, ...(unit.additionalSources ?? []), foundation!.source]) {
        expect(reference.useBasis).toBe('REFERENCE_LINK_ONLY');
        expect(reference.attribution).toContain('NexEdu tự biên soạn');
      }
    }

    for (const pack of CANONICAL_GOAL_PACKS) {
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
        if (unit.objective) {
          expect(unit.objective.prompt.length).toBeGreaterThan(30);
          expect(unit.objective.rationale.length).toBeGreaterThan(20);
        }
      }
    }
  });
});
