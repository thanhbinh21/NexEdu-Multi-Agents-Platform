import { describe, expect, it } from 'vitest';
import type { CareerRequirement } from '@lms/types';
import {
  careerRoadmapDefaultTitle,
  careerSourceTabForKey,
  installCareerSourceBeforeUnloadWarning,
  redactCareerText,
  setCareerRequirementsIncluded,
  validateCareerSources,
} from './personal-roadmap-intelligence';

describe('career input safety and review', () => {
  it('keeps source tabs keyboard navigable and wraps both directions', () => {
    expect(careerSourceTabForKey('CV', 'ArrowLeft')).toBe('GOAL');
    expect(careerSourceTabForKey('GOAL', 'ArrowRight')).toBe('CV');
    expect(careerSourceTabForKey('JD', 'Home')).toBe('CV');
    expect(careerSourceTabForKey('JD', 'End')).toBe('GOAL');
    expect(careerSourceTabForKey('CV', 'Enter')).toBeNull();
  });

  it('warns before leaving with source text or a manually selected skill in memory', () => {
    const withSource = new EventTarget();
    const cleanupSource = installCareerSourceBeforeUnloadWarning('actor-1', [{ kind: 'CV', text: 'Synthetic reviewed text' }], { current: false }, withSource);
    const sourceWarning = new Event('beforeunload', { cancelable: true });
    withSource.dispatchEvent(sourceWarning);
    expect(sourceWarning.defaultPrevented).toBe(true);
    cleanupSource();

    const withManualSelection = new EventTarget();
    const cleanupSelection = installCareerSourceBeforeUnloadWarning('actor-1', [], { current: false }, withManualSelection, true);
    const selectionWarning = new Event('beforeunload', { cancelable: true });
    withManualSelection.dispatchEvent(selectionWarning);
    expect(selectionWarning.defaultPrevented).toBe(true);
    cleanupSelection();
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

  it('redacts contact details before showing a source context snippet', () => {
    expect(redactCareerText('Email me at linh@example.com or call +84 912 345 678')).toBe('Email me at [email] or call [phone]');
  });

  it('rejects oversized source text without silently truncating it', () => {
    expect(validateCareerSources([{ kind: 'CV', text: 'x'.repeat(30_001) }])).toMatch(/30\.000/);
  });

  it('names the roadmap from the sources that were actually provided', () => {
    expect(careerRoadmapDefaultTitle([{ kind: 'CV', text: 'experience' }, { kind: 'GOAL', text: 'learn SQL' }]))
      .toBe('Lộ trình từ CV, mục tiêu');
    expect(careerRoadmapDefaultTitle([{ kind: 'JD', text: 'role' }, { kind: 'GOAL', text: 'learn SQL' }]))
      .toBe('Lộ trình từ JD, mục tiêu');
    expect(careerRoadmapDefaultTitle([{ kind: 'GOAL', text: 'learn SQL' }])).toBe('Lộ trình theo mục tiêu');
  });

  it('offers only include or skip and keeps negated skills excluded in bulk selection', () => {
    const requirements = [
      { id: 'sql', label: 'SQL', sourceKind: 'GOAL', sourceText: 'SQL', start: 0, end: 3, priority: 'UNSPECIFIED', confirmed: false, negated: false, statementType: 'GOAL', intent: 'UNDECIDED' },
      { id: 'not-kubernetes', label: 'Kubernetes', sourceKind: 'JD', sourceText: 'Kubernetes', start: 0, end: 10, priority: 'NICE', confirmed: false, negated: true, statementType: 'REQUIREMENT', intent: 'UNDECIDED' },
    ] satisfies CareerRequirement[];

    expect(setCareerRequirementsIncluded(requirements, true)).toMatchObject([
      { id: 'sql', confirmed: true, negated: false, intent: 'LEARN' },
      { id: 'not-kubernetes', confirmed: false, negated: true, intent: 'UNDECIDED' },
    ]);
    expect(setCareerRequirementsIncluded(requirements, false)).toMatchObject([
      { id: 'sql', confirmed: false, intent: 'UNDECIDED' },
      { id: 'not-kubernetes', confirmed: false, intent: 'UNDECIDED' },
    ]);
  });
});
