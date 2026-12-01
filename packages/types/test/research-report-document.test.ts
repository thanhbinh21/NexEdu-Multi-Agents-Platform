import { describe, expect, it } from 'vitest';
import {
  hydrateResearchReportEvidence,
  projectResearchReportEvidenceIds,
  validateResearchReportDocument,
  type ResearchReportDocumentV1,
} from '../src/research-report-document.js';
import type { ResearchBriefV1, ResearchEvidenceV1 } from '../src/learning-research.js';

const brief: ResearchBriefV1 = {
  version: 1,
  objective: 'Choose a runtime and hosting approach.',
  audience: 'A small product team',
  language: 'en',
  scope: 'Runtime and hosting',
  exclusions: [],
  assumptions: [],
  deliverables: [{ deliverableId: 'report', title: 'Recommendation' }],
  goals: [{
    goalId: 'goal-platform',
    question: 'What runtime and hosting approach should the team choose?',
    priority: 'CORE',
    answerCriteria: ['Runtime version is identified', 'Hosting tradeoff is explained'],
    evidenceNeeds: [],
    deliverableIds: ['report'],
  }],
  queryPlan: [{
    queryId: 'query-runtime',
    goalIds: ['goal-platform'],
    query: 'Node.js supported runtime versions',
    publisherFamilies: ['nodejs-docs'],
    purpose: 'capability',
  }],
};

function evidence(evidenceId = 'source-node'): ResearchEvidenceV1 {
  return {
    evidenceId,
    sourceKind: 'EXTERNAL',
    publisherKey: 'nodejs-docs',
    title: 'Node.js releases',
    locator: 'Release schedule',
    retrievedAt: '2026-11-30T00:00:00.000Z',
    publishedAtOrVersion: 'Node.js 22 LTS',
    contentHash: 'a'.repeat(64),
    rightsRef: 'rights-node',
    excerpt: 'Node.js 22 is an LTS release supported through April 2027.',
    stale: false,
  };
}

function report(): ResearchReportDocumentV1 {
  return {
    version: 1,
    language: 'en',
    title: 'Runtime and hosting recommendation',
    summary: 'Node.js 22 is supported through April 2027; managed hosting is a recommendation based on model knowledge.',
    summaryAssertionIds: ['fact-runtime', 'rec-hosting'],
    disposition: 'REPORT',
    sections: [{
      sectionId: 'decision',
      title: 'Decision',
      goalIds: ['goal-platform'],
      blocks: [
        { kind: 'PARAGRAPH', text: 'Node.js 22 is supported through April 2027.', assertionIds: ['fact-runtime'] },
        { kind: 'LIST', items: [{ text: 'Consider managed hosting for the first release.', assertionIds: ['rec-hosting'] }] },
        {
          kind: 'TABLE',
          headers: [
            { text: 'Option', assertionIds: [] },
            { text: 'Tradeoff', assertionIds: [] },
          ],
          rows: [[
            { text: 'Managed hosting', assertionIds: ['rec-hosting'] },
            { text: 'Less operational work, less infrastructure control.', assertionIds: ['rec-hosting'] },
          ]],
        },
      ],
    }],
    goalCoverage: [{
      goalId: 'goal-platform',
      criteria: [
        { criterionId: 'goal-platform:criterion-1', state: 'ANSWERED', assertionIds: ['fact-runtime'] },
        { criterionId: 'goal-platform:criterion-2', state: 'ANSWERED', assertionIds: ['rec-hosting'] },
      ],
    }],
    assertions: [
      {
        kind: 'VERIFIED_FACT',
        assertionId: 'fact-runtime',
        text: 'Node.js 22 is an LTS release supported through April 2027.',
        goalIds: ['goal-platform'],
        evidenceAnchors: [{
          evidenceId: 'source-node',
          locator: 'Release schedule',
          quote: 'Node.js 22 is an LTS release supported through April 2027.',
        }],
        scopeOrVersion: 'Node.js 22 LTS',
      },
      {
        kind: 'INFORMED_RECOMMENDATION',
        assertionId: 'rec-hosting',
        text: 'Consider managed hosting for the first release.',
        goalIds: ['goal-platform'],
        rationale: 'This reduces operational work while the team validates demand.',
        basisType: 'MODEL_KNOWLEDGE',
        basisAssertionIds: [],
        assumptionIds: ['assumption-small-team'],
        tradeoffs: ['Lower operational effort', 'Less control over infrastructure'],
      },
      {
        kind: 'ASSUMPTION',
        assertionId: 'assumption-small-team-assertion',
        assumptionId: 'assumption-small-team',
        text: 'The team has limited operations capacity.',
        goalIds: ['goal-platform'],
        basis: 'INFERRED',
      },
    ],
    assumptions: ['assumption-small-team'],
    materialLimitations: [],
  };
}

describe('research report document validation', () => {
  it('accepts an anchored fact alongside an explicitly model-knowledge recommendation', () => {
    const result = validateResearchReportDocument(report(), [evidence()], brief);

    expect(result.hardErrors).toEqual([]);
    expect(result.qualityIssues).toEqual([]);
    expect(result.document?.disposition).toBe('REPORT');
  });

  it('does not credit another goal assertion or expose a document with hard errors', () => {
    const draft = report();
    const expanded = { ...brief, goals: [...brief.goals, { ...brief.goals[0]!, goalId: 'other-goal' }] };
    draft.assertions[0]!.goalIds = ['other-goal'];
    const checked = validateResearchReportDocument(draft, [evidence()], expanded);
    expect(checked.hardErrors.length).toBeGreaterThan(0);
    expect(checked.document).toBeUndefined();
    const invalidAnchor = report();
    const fact = invalidAnchor.assertions[0]!;
    if (fact.kind === 'VERIFIED_FACT') fact.evidenceAnchors[0]!.quote = 'Invented quote.';
    expect(validateResearchReportDocument(invalidAnchor, [evidence()], brief).document).toBeUndefined();
  });

  it('never attributes a newly invented assumption to the user', () => {
    const candidate = report();
    candidate.assertions.push({ kind: 'ASSUMPTION', assertionId: 'invented-user', assumptionId: 'new-constraint',
      text: 'The user has a large operating budget.', goalIds: ['goal-platform'], basis: 'USER' });
    candidate.assumptions.push('new-constraint');
    const checked = validateResearchReportDocument(candidate, [evidence()], brief);
    expect(checked.hardErrors.map(issue => issue.code)).toContain('BRIEF_ASSUMPTION_MISMATCH');
    expect(checked.document).toBeUndefined();
  });

  it('allows a labeled recommendation to synthesize evidence from another goal in the same brief', () => {
    const candidate = report();
    const expanded: ResearchBriefV1 = { ...brief, goals: [...brief.goals, { ...brief.goals[0]!, goalId: 'supporting-goal', priority: 'SUPPORTING' }] };
    const fact = candidate.assertions.find(assertion => assertion.kind === 'VERIFIED_FACT')!;
    fact.goalIds = ['supporting-goal'];
    candidate.sections[0]!.goalIds.push('supporting-goal');
    const recommendation = candidate.assertions.find(assertion => assertion.kind === 'INFORMED_RECOMMENDATION')!;
    if (recommendation.kind !== 'INFORMED_RECOMMENDATION') throw new Error('Missing test recommendation');
    recommendation.basisType = 'EVIDENCE';
    recommendation.basisAssertionIds = [fact.assertionId];
    candidate.goalCoverage![0]!.criteria.forEach(criterion => { criterion.assertionIds = [recommendation.assertionId]; });
    const checked = validateResearchReportDocument(candidate, [evidence()], expanded);
    expect(checked.hardErrors).toEqual([]);
    expect(checked.document).toBeDefined();
  });

  it('uses accepted language and only hydrates sources reachable from report content', () => {
    const candidate = report();
    const fact = candidate.assertions.find(assertion => assertion.kind === 'VERIFIED_FACT')!;
    if (fact.kind !== 'VERIFIED_FACT') throw new Error('Missing test fact');
    candidate.assertions.unshift({ ...fact, assertionId: 'orphan-fact', evidenceAnchors: [{ ...fact.evidenceAnchors[0]!, evidenceId: 'unused-source' }] });
    candidate.goalCoverage![0]!.criteria[0]!.assertionIds = ['orphan-fact'];
    expect(projectResearchReportEvidenceIds(candidate)).toEqual(['source-node']);
    expect(validateResearchReportDocument(candidate, [evidence(), evidence('unused-source')], brief).hardErrors).toEqual([]);
    candidate.language = 'vi';
    const checked = validateResearchReportDocument(candidate, [evidence(), evidence('unused-source')], brief);
    expect(checked.hardErrors.map(issue => issue.code)).toContain('REPORT_LANGUAGE_MISMATCH');
    expect(checked.document).toBeUndefined();
  });

  it('rejects invented evidence IDs, locators, quotes, and source versions', () => {
    const candidate = report();
    const fact = candidate.assertions[0];
    if (fact.kind !== 'VERIFIED_FACT') throw new Error('Fixture must start with a verified fact');
    fact.evidenceAnchors[0] = { evidenceId: 'source-node', locator: 'Wrong section', quote: 'A fabricated quote.' };
    fact.scopeOrVersion = 'Node.js 20';
    candidate.assertions.push({
      ...fact,
      assertionId: 'fact-missing-source',
      evidenceAnchors: [{ evidenceId: 'source-missing', locator: 'Release schedule', quote: 'A fabricated quote.' }],
    });

    const result = validateResearchReportDocument(candidate, [evidence()], brief);

    expect(result.hardErrors.map(error => error.code)).toEqual(expect.arrayContaining([
      'UNKNOWN_EVIDENCE_ID',
      'EVIDENCE_LOCATOR_MISMATCH',
      'QUOTE_NOT_IN_AUTHORIZED_EXCERPT',
      'SOURCE_VERSION_MISMATCH',
    ]));
  });

  it('keeps a missing CORE criterion as a quality gap instead of a hard error', () => {
    const candidate = report();
    candidate.goalCoverage![0].criteria[1] = {
      criterionId: 'goal-platform:criterion-2',
      state: 'MISSING',
      assertionIds: [],
    };

    const result = validateResearchReportDocument(candidate, [evidence()], brief);

    expect(result.hardErrors).toEqual([]);
    expect(result.qualityIssues).toContainEqual(expect.objectContaining({
      goalId: 'goal-platform',
      criterionId: 'goal-platform:criterion-2',
      code: 'CORE_CRITERION_MISSING',
      severity: 'GAP',
    }));
  });

  it('rejects assertion dependency cycles', () => {
    const candidate = report();
    const recommendation = candidate.assertions.find(assertion => assertion.kind === 'INFORMED_RECOMMENDATION');
    if (recommendation?.kind !== 'INFORMED_RECOMMENDATION') throw new Error('Fixture needs a recommendation');
    recommendation.basisAssertionIds = ['rec-hosting'];
    recommendation.basisType = 'EVIDENCE';

    const result = validateResearchReportDocument(candidate, [evidence()], brief);

    expect(result.hardErrors.map(error => error.code)).toContain('ASSERTION_BASIS_CYCLE');
  });

  it('projects all distinct cited evidence IDs without silently truncating at 12', () => {
    const candidate = report();
    const additionalEvidence = Array.from({ length: 13 }, (_, index) => evidence(`source-${index + 1}`));
    candidate.assertions = [
      ...candidate.assertions.filter(assertion => assertion.kind !== 'VERIFIED_FACT'),
      ...additionalEvidence.map((source, index) => ({
        kind: 'VERIFIED_FACT' as const,
        assertionId: `fact-${index + 1}`,
        text: `Supported runtime fact ${index + 1}.`,
        goalIds: ['goal-platform'],
        evidenceAnchors: [{ evidenceId: source.evidenceId, locator: source.locator, quote: 'Node.js 22 is an LTS release supported through April 2027.' }],
        scopeOrVersion: 'Node.js 22 LTS',
      })),
    ];

    candidate.summaryAssertionIds = additionalEvidence.map((_, index) => `fact-${index + 1}`);
    expect(projectResearchReportEvidenceIds(candidate)).toEqual(additionalEvidence.map(source => source.evidenceId));
    const hydrated = hydrateResearchReportEvidence(candidate, additionalEvidence);
    expect(hydrated.missingEvidenceIds).toEqual([]);
    expect(hydrated.sources).toHaveLength(13);
    expect(hydrated.sources[0]).toMatchObject({ evidenceId: 'source-1', rightsRef: 'rights-node' });
  });

  it('rejects more than 24 distinct sources while retaining every projected ID', () => {
    const candidate = report();
    const additionalEvidence = Array.from({ length: 25 }, (_, index) => evidence(`source-${index + 1}`));
    const recommendationAndAssumption = candidate.assertions.filter(assertion => assertion.kind !== 'VERIFIED_FACT');
    candidate.assertions = [
      ...recommendationAndAssumption,
      ...additionalEvidence.map((source, index) => ({
        kind: 'VERIFIED_FACT' as const,
        assertionId: `fact-${index + 1}`,
        text: `Supported runtime fact ${index + 1}.`,
        goalIds: ['goal-platform'],
        evidenceAnchors: [{ evidenceId: source.evidenceId, locator: source.locator, quote: 'Node.js 22 is an LTS release supported through April 2027.' }],
        scopeOrVersion: 'Node.js 22 LTS',
      })),
    ];
    candidate.summaryAssertionIds = additionalEvidence.map((_, index) => `fact-${index + 1}`);
    candidate.sections[0].blocks[0] = { kind: 'PARAGRAPH', text: 'Supported runtime fact 1.', assertionIds: ['fact-1'] };
    candidate.goalCoverage![0].criteria[0].assertionIds = ['fact-1'];

    const result = validateResearchReportDocument(candidate, additionalEvidence, brief);

    expect(projectResearchReportEvidenceIds(candidate)).toHaveLength(25);
    expect(result.document).toBeUndefined();
    expect(result.hardErrors.map(error => error.code)).toContain('TOO_MANY_REPORT_SOURCES');
  });

  it('rejects raw HTML, Markdown links, and model-generated URLs in report text', () => {
    const candidate = report();
    candidate.summary = 'Read [this](https://example.test) <script>alert(1)</script>';

    const result = validateResearchReportDocument(candidate, [evidence()], brief);

    expect(result.hardErrors.map(error => error.code)).toContain('NON_PLAIN_TEXT');
  });
});
