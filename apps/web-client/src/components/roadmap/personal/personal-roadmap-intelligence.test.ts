import { describe, expect, it } from 'vitest';
import type { CareerRequirement } from '@lms/types';
import { activeCareerMappingOverrides } from './personal-career-draft';
import { autoClassifyCareerRequirements, buildUserRequirement, careerRecommendationPercent, careerSourceTabForKey, editCareerRequirement, filterRequirementsByDomain, installCareerSourceBeforeUnloadWarning, redactCareerText, setCareerRequirementsIntent, validateCareerSources } from './personal-roadmap-intelligence';

describe('career input safety', () => {
  it('keeps source tabs keyboard navigable and wraps both directions', () => {
    expect(careerSourceTabForKey('CV', 'ArrowLeft')).toBe('GOAL');
    expect(careerSourceTabForKey('GOAL', 'ArrowRight')).toBe('CV');
    expect(careerSourceTabForKey('JD', 'Home')).toBe('CV');
    expect(careerSourceTabForKey('JD', 'End')).toBe('GOAL');
    expect(careerSourceTabForKey('CV', 'Enter')).toBeNull();
  });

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

  it('does not treat unknown CV evidence as prior mastery or confirm a not-required clause', () => {
    const requirements = [
      { id: 'asserted', label: 'SQL', sourceKind: 'CV', sourceText: 'SQL', start: 0, end: 3, priority: 'UNSPECIFIED', negated: false, statementType: 'CLAIM', intent: 'UNDECIDED', confirmed: false, evidenceState: 'ASSERTED', evidenceContext: 'Used SQL in a project.' },
      { id: 'unknown', label: 'Docker', sourceKind: 'CV', sourceText: 'Docker', start: 0, end: 6, priority: 'UNSPECIFIED', negated: false, statementType: 'CLAIM', intent: 'UNDECIDED', confirmed: false, evidenceState: 'UNKNOWN', evidenceContext: 'Docker experience not listed.' },
      { id: 'not-required', label: 'Kubernetes', sourceKind: 'JD', sourceText: 'Kubernetes', start: 0, end: 10, priority: 'UNSPECIFIED', negated: false, statementType: 'REQUIREMENT', intent: 'UNDECIDED', confirmed: false, evidenceState: 'NOT_REQUIRED', evidenceContext: 'Kubernetes is not required.' },
      { id: 'excluded', label: 'Terraform', sourceKind: 'JD', sourceText: 'Terraform', start: 0, end: 9, priority: 'UNSPECIFIED', negated: true, statementType: 'REQUIREMENT', intent: 'UNDECIDED', confirmed: false, evidenceState: 'EXCLUDED', evidenceContext: 'No Terraform.' },
    ] satisfies CareerRequirement[];

    expect(autoClassifyCareerRequirements(requirements)).toMatchObject([
      { id: 'asserted', intent: 'REVIEW', confirmed: true },
      { id: 'unknown', intent: 'LEARN', confirmed: true },
      { id: 'not-required', intent: 'UNDECIDED', confirmed: false },
      { id: 'excluded', intent: 'UNDECIDED', confirmed: false, negated: true },
    ]);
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

  it('filters requirements by domain correctly and returns all when filter is all', () => {
    const requirements = [
      { id: '1', label: 'Docker', sourceKind: 'CV', sourceText: 'Docker', start: 0, end: 6, priority: 'MUST', confirmed: true, negated: false, statementType: 'CLAIM', intent: 'LEARN' },
      { id: '2', label: 'SQL', sourceKind: 'JD', sourceText: 'SQL', start: 0, end: 3, priority: 'MUST', confirmed: true, negated: false, statementType: 'REQUIREMENT', intent: 'LEARN' },
    ] satisfies CareerRequirement[];

    expect(filterRequirementsByDomain(requirements, 'all')).toEqual(requirements);
    const dbFiltered = filterRequirementsByDomain(requirements, 'database');
    expect(dbFiltered.map((r) => r.label)).toEqual(['SQL']);
    const devopsFiltered = filterRequirementsByDomain(requirements, 'devops');
    expect(devopsFiltered.map((r) => r.label)).toEqual(['Docker']);
    const nonExistent = filterRequirementsByDomain(requirements, 'non-existent-domain');
    expect(nonExistent).toEqual([]);
  });
});
