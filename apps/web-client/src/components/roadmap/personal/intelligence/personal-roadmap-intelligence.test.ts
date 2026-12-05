import { describe, expect, it } from 'vitest';
import type { CareerRequirement, CareerRoleHint, CareerSkillSelection, CareerSourceText } from '@lms/types';
import { setCareerRequirementsIncluded } from '@lms/types';
import { careerRoadmapDefaultTitle } from '../personal-roadmap-title';
import {
  installCareerSourceBeforeUnloadWarning,
  redactCareerText,
  validateCareerSources,
} from './personal-roadmap-intelligence';

function todayLabel() {
  const now = new Date();
  return `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
}

describe('careerRoadmapDefaultTitle', () => {
  const sources = [{ kind: 'JD', text: 'Role: Backend Developer' }, { kind: 'CV', text: 'Frontend Developer' }] satisfies CareerSourceText[];

  it('uses the learner-confirmed role, source suffix, and date without the company', () => {
    expect(careerRoadmapDefaultTitle(sources, {
      confirmedHint: { kind: 'CV', title: 'Frontend Developer', company: 'Private Company' },
      roleHints: [{ kind: 'JD', title: 'Backend Developer' }],
    })).toBe(`Roadmap — Frontend Developer — CV/JD — ${todayLabel()}`);
  });

  it('prefers a JD hint to a CV hint regardless of source order', () => {
    expect(careerRoadmapDefaultTitle([...sources].reverse(), {
      roleHints: [{ kind: 'CV', title: 'Frontend Developer' }, { kind: 'JD', title: 'Backend Developer' }],
    })).toBe(`Roadmap — Backend Developer — CV/JD — ${todayLabel()}`);
  });

  it('uses a valid inferred role after hints and ignores an inferred role with no matching source', () => {
    expect(careerRoadmapDefaultTitle(sources, {
      roleHints: [{ kind: 'JD', title: '🤷' }], inferredRole: { kind: 'CV', title: 'Data Engineer' },
    })).toBe(`Roadmap — Data Engineer — CV/JD — ${todayLabel()}`);
    expect(careerRoadmapDefaultTitle([{ kind: 'CV', text: 'experience' }], {
      inferredRole: { kind: 'JD', title: 'Backend Developer' },
    })).toBe(`Roadmap — CV — ${todayLabel()}`);
  });

  it('uses up to two distinct reviewed skill labels when no role is available', () => {
    expect(careerRoadmapDefaultTitle([{ kind: 'JD', text: 'needs SQL' }], {
      selectedSkills: [
        { id: 'react', label: 'React', priority: 'UNSPECIFIED' },
        { id: 'sql', label: 'SQL', priority: 'UNSPECIFIED' },
        { id: 'docker', label: 'Docker', priority: 'UNSPECIFIED' },
      ],
    })).toBe(`Roadmap — React, SQL — JD — ${todayLabel()}`);
  });

  it('keeps a source/date fallback when role and selected-skill context is invalid', () => {
    expect(careerRoadmapDefaultTitle(sources, {
      confirmedHint: { kind: 'GOAL', title: 'Backend Developer' } as unknown as CareerRoleHint,
      inferredRole: { kind: 'JD', title: '🙂' },
      selectedSkills: [{ id: 'bad', label: '🙂', priority: 'UNSPECIFIED' }],
    })).toBe(`Roadmap — CV/JD — ${todayLabel()}`);
    expect(careerRoadmapDefaultTitle([{ kind: 'GOAL', text: 'learn SQL' }])).toBe(`My Roadmap cá nhân — ${todayLabel()}`);
  });

  it('keeps the date and source suffix within the 200-character title limit without splitting Unicode', () => {
    const title = careerRoadmapDefaultTitle([{ kind: 'CV', text: 'experience' }, { kind: 'JD', text: 'Backend role' }], {
      selectedSkills: [
        { id: 'a', label: '𐐀'.repeat(50), priority: 'UNSPECIFIED' },
        { id: 'b', label: '𐐁'.repeat(50), priority: 'UNSPECIFIED' },
      ],
    });

    expect(title).toHaveLength(199);
    expect(title).toMatch(new RegExp(` — CV/JD — ${todayLabel()}$`));
    expect(title).not.toMatch(/\uD800(?= — CV\/JD — )/u);
  });
});

describe('career input safety and review', () => {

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
    const now = new Date();
    const today = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
    expect(careerRoadmapDefaultTitle([{ kind: 'CV', text: 'experience' }, { kind: 'GOAL', text: 'learn SQL' }]))
      .toBe(`Roadmap — CV — ${today}`);
    expect(careerRoadmapDefaultTitle([{ kind: 'JD', text: 'role' }, { kind: 'GOAL', text: 'learn SQL' }]))
      .toBe(`Roadmap — JD — ${today}`);
    expect(careerRoadmapDefaultTitle([{ kind: 'GOAL', text: 'learn SQL' }])).toBe(`My Roadmap cá nhân — ${today}`);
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
