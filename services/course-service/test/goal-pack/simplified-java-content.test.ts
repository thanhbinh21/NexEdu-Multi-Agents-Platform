import { describe, expect, it } from 'vitest';
import { simplifiedJavaBackendUnits, simplifiedJavaBackendPack } from '../../src/scripts/data/java-backend-simplified.js';
import { javaBackendUnits } from '../../src/scripts/data/java-backend-foundation.js';
import { gradeFoundationPracticeAnswer } from '@lms/types';

describe('New concise Java publication input', () => {
  it('reuses original module identity and preserves the historical content input', () => {
    expect(simplifiedJavaBackendPack.requirements).toEqual([]);
    expect(simplifiedJavaBackendPack.targetClaims).toEqual([]);
    expect(simplifiedJavaBackendUnits.map(unit => unit.key)).toEqual(javaBackendUnits.map(unit => unit.key));
    for (const old of javaBackendUnits) expect(old.practiceItems.some(item => item.key.endsWith(':BOUNDARY_CHECK'))).toBe(false);
  });
  it.each(simplifiedJavaBackendUnits.map(unit => [unit.key, unit] as const))('%s has a bounded original study guide and deterministic quizzes', (_key, unit) => {
    expect(unit.studyGuide.coreIdeas.length).toBeGreaterThanOrEqual(4);
    expect(unit.studyGuide.coreIdeas.length).toBeLessThanOrEqual(7);
    expect(unit.practiceItems.length).toBeGreaterThanOrEqual(5);
    expect(unit.practiceItems.length).toBeLessThanOrEqual(10);
    expect(new Set(unit.practiceItems.map(item => item.key)).size).toBe(unit.practiceItems.length);
    for (const item of unit.practiceItems) {
      expect(item.explanation.length).toBeGreaterThan(20);
      expect(gradeFoundationPracticeAnswer(item, item.expectedAnswer).isCorrect).toBe(true);
    }
    expect(unit.sourceReferences.every(source => source.version && source.locator && source.owner && source.accessedAt)).toBe(true);
    expect(unit.studyGuide.deepStudyPrompts.every(prompt => prompt.includes(unit.title))).toBe(true);
  });
});
