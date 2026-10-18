import { describe, expect, it } from 'vitest';
import type { CareerRequirement } from '@lms/types';
import { activeCareerMappingOverrides } from './personal-career-draft';
import { buildUserRequirement, careerRecommendationPercent, editCareerRequirement, installCareerSourceBeforeUnloadWarning, redactCareerText, setCareerRequirementsIntent, validateCareerSources } from './personal-roadmap-intelligence';

describe('career input safety', () => {
  it('warns before unload while reviewed source text is in memory and removes the warning on cleanup', () => {
    const target = new EventTarget();
    const cleanup = installCareerSourceBeforeUnloadWarning('actor-1', [{ kind: 'CV', text: 'Synthetic reviewed text' }], { current: false }, target);
    const warning = new Event('beforeunload', { cancelable: true });

    target.dispatchEvent(warning);
    expect(warning.defaultPrevented).toBe(true);

    cleanup();
    const afterCleanup = new Event('beforeunload', { cancelable: true });
    target.dispatchEvent(afterCleanup);
    expect(afterCleanup.defaultPrevented).toBe(false);
  });

  it('does not warn for blank sources, missing actors, or intended create navigation', () => {
    for (const [actorId, sources, allowNavigation] of [
      ['actor-1', [{ kind: 'CV' as const, text: '  ' }], false],
      [null, [{ kind: 'CV' as const, text: 'Synthetic reviewed text' }], false],
      ['actor-1', [{ kind: 'CV' as const, text: 'Synthetic reviewed text' }], true],
    ] as const) {
      const target = new EventTarget();
      installCareerSourceBeforeUnloadWarning(actorId, [...sources], { current: allowNavigation }, target);
      const warning = new Event('beforeunload', { cancelable: true });

      target.dispatchEvent(warning);
      expect(warning.defaultPrevented).toBe(false);
    }
  });

  it('redacts common contact details before an external AI request', () => {
    expect(redactCareerText('Email me at linh@example.com or call +84 912 345 678')).toBe('Email me at [email] or call [phone]');
  });

  it('rejects oversized source text without silently truncating it', () => {
    expect(validateCareerSources([{ kind: 'CV', text: 'x'.repeat(30_001) }])).toBe('Nội dung vượt quá 30.000 ký tự Unicode. Hãy rút gọn trước khi tiếp tục.');
  });

  it('creates an explicitly confirmed learner goal with no source span claim', () => {
    expect(buildUserRequirement('  SQL nâng cao  ', 'REVIEW')).toMatchObject({
      label: 'SQL nâng cao', sourceKind: 'GOAL', sourceText: 'SQL nâng cao', start: 0, end: 0,
      statementType: 'GOAL', intent: 'REVIEW', confirmed: true, origin: 'USER_ADDED',
    });
  });

  it('sets all eligible skills to an explicitly chosen intent while keeping negated skills excluded', () => {
    const requirements = [
      { id: 'sql', label: 'SQL', sourceKind: 'GOAL', sourceText: 'SQL', start: 0, end: 3, priority: 'UNSPECIFIED', confirmed: false, negated: false, statementType: 'GOAL', intent: 'UNDECIDED' },
      { id: 'kubernetes', label: 'Kubernetes', sourceKind: 'JD', sourceText: 'Kubernetes', start: 0, end: 10, priority: 'MUST', confirmed: true, negated: true, statementType: 'REQUIREMENT', intent: 'UNDECIDED' },
    ] satisfies CareerRequirement[];

    expect(setCareerRequirementsIntent(requirements, 'REVIEW')).toMatchObject([
      { id: 'sql', confirmed: true, negated: false, intent: 'REVIEW' },
      { id: 'kubernetes', confirmed: true, negated: true, intent: 'UNDECIDED' },
    ]);
    expect(requirements[0]).toMatchObject({ confirmed: false, intent: 'UNDECIDED' });
  });
});

describe('learner-confirmed career mappings', () => {
  it('clears extracted interpretation when the learner replaces a skill label', () => {
    const original = { ...buildUserRequirement('Go', 'LEARN'), ambiguityReason: 'Go is ambiguous', scope: 'advanced', alternativeGroup: 'or-1' };
    const edited = editCareerRequirement(original, { label: 'SQL' });
    expect(edited).toMatchObject({ label: 'SQL', sourceText: 'SQL', start: 0, end: 0, intent: 'LEARN' });
    expect(edited.ambiguityReason).toBeUndefined();
    expect(edited.scope).toBeUndefined();
    expect(edited.alternativeGroup).toBeUndefined();
    expect(editCareerRequirement(original, { priority: 'MUST' })).toMatchObject({ ambiguityReason: original.ambiguityReason, scope: 'advanced', alternativeGroup: 'or-1' });
  });
  it('keeps weak and zero recommendation scores truthful', () => {
    expect(careerRecommendationPercent({ matchedWeight: 0.5, totalWeight: 199 })).toBe(0);
    expect(careerRecommendationPercent({ matchedWeight: 0, totalWeight: 0 })).toBe(0);
    expect(careerRecommendationPercent({ matchedWeight: 1, totalWeight: 2 })).toBe(50);
  });
  it('sends only explicit mappings for confirmed, non-negated requirements', () => {
    const overrides = [
      { requirementId: 'confirmed', status: 'PARTIAL' as const, itemIds: ['item.sql'] },
      { requirementId: 'undecided', status: 'EXACT' as const, itemIds: ['item.js'] },
      { requirementId: 'negated', status: 'UNSUPPORTED' as const, itemIds: [] },
    ];

    expect(activeCareerMappingOverrides([
      { id: 'confirmed', confirmed: true, negated: false, intent: 'LEARN' },
      { id: 'undecided', confirmed: false, negated: false, intent: 'UNDECIDED' },
      { id: 'negated', confirmed: true, negated: true, intent: 'REVIEW' },
    ] as never, overrides)).toEqual([overrides[0]]);
  });
});
