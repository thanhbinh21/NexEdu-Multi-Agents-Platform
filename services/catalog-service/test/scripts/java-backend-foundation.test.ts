import { describe, expect, it } from 'vitest';
import { javaBackendUnits, javaBackendPack } from '../../src/scripts/data/java-backend-foundation.js';
import { javaBackendCore } from '../../src/scripts/data/java-backend-core.js';

describe('Java backend Foundation payload', () => {
  it('appends all authored core ideas to each of the fourteen established Units', () => {
    const unitsByKey = new Map(javaBackendUnits.map((unit) => [unit.key, unit]));
    expect(Object.keys(javaBackendCore)).toHaveLength(14);
    for (const [key, ideas] of Object.entries(javaBackendCore)) {
      const unit = unitsByKey.get(key);
      expect(unit, `missing Unit ${key}`).toBeDefined();
      expect(ideas).toHaveLength(5);
      for (const idea of ideas) expect(unit!.mentalModel).toContain(idea);
    }
  });

  it('keeps all sixteen modules usable with explained practice and reviewed sources', () => {
    expect(javaBackendPack.title).toBe('Nền tảng Java Backend');
    expect(javaBackendPack.description).toContain('Kiến thức cốt lõi miễn phí');
    expect(javaBackendUnits).toHaveLength(16);

    for (const unit of javaBackendUnits) {
      const coreIdeaCount = unit.mentalModel.split('\n').filter((line) => /^\s*(?:\d+\. |• )/.test(line)).length;
      expect(coreIdeaCount, unit.key).toBeGreaterThanOrEqual(4);
      expect(coreIdeaCount, unit.key).toBeLessThanOrEqual(7);
      expect(unit.summary.trim().length, unit.key).toBeGreaterThanOrEqual(20);
      expect(unit.examples.length, unit.key).toBeGreaterThan(0);
      expect(unit.misconceptions.length, unit.key).toBeGreaterThan(0);
      expect(unit.practiceItems.length, unit.key).toBeGreaterThanOrEqual(4);
      expect(unit.practiceItems.length, unit.key).toBeLessThanOrEqual(10);
      expect(new Set(unit.practiceItems.map(({ key }) => key)).size, unit.key).toBe(unit.practiceItems.length);
      for (const item of unit.practiceItems) {
        expect(item.expectedAnswer, `${unit.key}/${item.key}`).toBeTruthy();
        expect(item.explanation.trim().length, `${unit.key}/${item.key}`).toBeGreaterThanOrEqual(20);
      }
      expect(unit.sourceReferences.length, unit.key).toBeGreaterThan(0);
      for (const reference of unit.sourceReferences) {
        expect(reference.owner, `${unit.key}/${reference.uri}`).toBeTruthy();
        expect(reference.reviewedAt, `${unit.key}/${reference.uri}`).toBeTruthy();
        expect(reference.accessedAt, `${unit.key}/${reference.uri}`).toBeTruthy();
        expect(reference.useBasis).toBe('REFERENCE_LINK_ONLY');
      }
    }
  });

  it('keeps practice content out of mastery claims', () => {
    for (const unit of javaBackendUnits) {
      expect(unit.assessmentBlueprint.claims, unit.key).toEqual([]);
      expect(unit.assessmentBlueprint.rubric, unit.key).toEqual([]);
    }
  });

  it('balances the correct option position while keeping choice keys consistent with their order', () => {
    const positionsByChoiceCount = new Map<number, number[]>();
    for (const unit of javaBackendUnits) {
      for (const item of unit.practiceItems) {
        const keys = item.choices.map(({ key }) => key);
        expect(keys).toEqual(keys.map((_, index) => String.fromCharCode(97 + index)));
        expect(item.acceptedAnswers).toEqual([item.expectedAnswer]);
        const positions = positionsByChoiceCount.get(keys.length) ?? Array.from({ length: keys.length }, () => 0);
        positions[keys.indexOf(item.expectedAnswer)] += 1;
        positionsByChoiceCount.set(keys.length, positions);
      }
    }
    for (const [choiceCount, positions] of positionsByChoiceCount) {
      expect(Math.max(...positions) - Math.min(...positions), `${choiceCount}-choice questions`).toBeLessThanOrEqual(1);
      expect(positions[2], `${choiceCount}-choice questions include a correct C position`).toBeGreaterThan(0);
    }
  });
});
