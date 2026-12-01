import { describe, expect, it } from 'vitest';
import { getEncoding } from 'js-tiktoken';
import {
  researchBriefV1Schema,
  researchEvidenceV1Schema,
  researchHandoffV1Schema,
  researchReportDocumentV1Schema,
  researchResultV1Schema,
  researchStepArtifactV2Schema,
} from '@lms/types';
import { assessResearchGoalCoverage, isNarrowDirectQuoteEligible, selectResearchContextForGoals } from '../../src/learning-research/research-quality.js';

type GoalInput = { goalId: string; question: string; criteria: string[]; priority?: 'CORE' | 'SUPPORTING' };

const publisherSources: Record<string, { rightsRef: string; baseUrl: string }> = {
  'postgresql-docs': { rightsRef: 'POSTGRESQL_DOC_LICENSE', baseUrl: 'https://www.postgresql.org/docs/18' },
  'nodejs-docs': { rightsRef: 'NODEJS_MIT_DOC_LICENSE', baseUrl: 'https://nodejs.org/api' },
  'react-docs': { rightsRef: 'REACT_CC_BY_4_0', baseUrl: 'https://react.dev/learn' },
  'w3c-standards': { rightsRef: 'W3C_DOC_LICENSE_2023', baseUrl: 'https://www.w3.org/TR/WCAG22' },
  'owasp-cheatsheets': { rightsRef: 'OWASP_CC_BY_SA_4_0', baseUrl: 'https://cheatsheetseries.owasp.org/cheatsheets' },
  'ietf-rfc': { rightsRef: 'IETF_TRUST_LEGAL_PROVISIONS', baseUrl: 'https://www.rfc-editor.org/rfc' },
  'python-docs': { rightsRef: 'PYTHON_PSF_V2', baseUrl: 'https://docs.python.org/3' },
  'mdn-docs': { rightsRef: 'MDN_CC_BY_SA_2_5', baseUrl: 'https://developer.mozilla.org/en-US/docs' },
};

function makeBrief(goalInputs: GoalInput[] = [{
  goalId: 'backend-design',
  question: 'Design a secure backend for a booking application',
  criteria: ['Describe the service architecture', 'Choose data storage', 'Explain authentication and authorization'],
}]) {
  const goals = goalInputs.map((goal) => ({
    goalId: goal.goalId,
    question: goal.question,
    priority: goal.priority ?? 'CORE',
    answerCriteria: goal.criteria,
    evidenceNeeds: [],
    deliverableIds: [`deliverable-${goal.goalId}`],
  }));
  return researchBriefV1Schema.parse({
    version: 1,
    objective: 'Prepare a practical backend design',
    audience: 'A small engineering team',
    language: 'en',
    scope: 'Architecture and implementation guidance',
    exclusions: [],
    assumptions: [],
    deliverables: goals.map((goal) => ({ deliverableId: goal.deliverableIds[0], title: goal.question })),
    goals,
    queryPlan: goals.map((goal, index) => ({
      queryId: `query-${index + 1}`,
      goalIds: [goal.goalId],
      query: goal.question,
      publisherFamilies: ['postgresql-docs'],
      purpose: 'implementation',
    })),
  });
}

function makeEvidence(
  evidenceId: string,
  title: string,
  excerpt: string,
  publisherKey = 'postgresql-docs',
  hashChar = 'a',
) {
  const source = publisherSources[publisherKey]!;
  return researchEvidenceV1Schema.parse({
    evidenceId,
    sourceKind: 'EXTERNAL',
    publisherKey,
    normalizedUrl: `${source.baseUrl}/${evidenceId}.html`,
    title,
    locator: 'Section 1',
    retrievedAt: '2026-11-30T00:00:00.000Z',
    contentHash: hashChar.repeat(64),
    rightsRef: source.rightsRef,
    excerpt,
    stale: false,
  });
}

function makeArtifact(args: {
  stepId?: string;
  questionIds: string[];
  searchedQueryIds?: string[];
  claims?: unknown[];
  goalAssessments?: unknown[];
}) {
  return researchStepArtifactV2Schema.parse({
    stepId: args.stepId ?? 'analyze-1',
    phase: 'ANALYZE',
    basisHash: 'b'.repeat(64),
    questionIds: args.questionIds,
    ...(args.searchedQueryIds ? { searchedQueryIds: args.searchedQueryIds } : {}),
    claims: args.claims ?? [],
    coverage: Object.fromEntries(args.questionIds.map((id) => [id, 'PARTIAL'])),
    limitations: [],
    validatedAt: '2026-11-30T00:00:00.000Z',
    ...(args.goalAssessments ? { goalAssessments: args.goalAssessments } : {}),
  });
}

function supportedClaim(questionId: string, evidenceId: string, statement: string, claimId = 'claim-1') {
  return {
    claimId,
    questionId,
    statement,
    status: 'SUPPORTED',
    evidenceIds: [evidenceId],
    locators: ['Section 1'],
    scopeOrVersion: 'current',
  };
}

function reverseObjectKeys<T>(value: T): T {
  if (Array.isArray(value)) return value.map(reverseObjectKeys) as T;
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).reverse().map(([key, item]) => [key, reverseObjectKeys(item)])) as T;
}

describe('research quality coverage and context', () => {
  it('retains authorized excerpt whitespace and its trailing condition for provider provenance checks', () => {
    const brief = makeBrief();
    const text = `Backend architecture\n\n${'Service implementation detail. '.repeat(100)}\nAuthentication is required unless the route is explicitly public.`;
    const evidence = [makeEvidence('ev-architecture', 'Backend architecture and authentication', text)];
    const artifacts = [makeArtifact({ questionIds: ['backend-design'], claims: [supportedClaim('backend-design', 'ev-architecture', 'Authentication is required unless the route is explicitly public.')] })];
    const packet = selectResearchContextForGoals({ brief, artifacts, evidence, coverage: assessResearchGoalCoverage(brief, artifacts, evidence), maxInputTokens: 32_000 });
    const anchor = packet.goalPackets[0]!.anchors[0]!;
    expect(anchor.excerpt).toBe(text);
    expect(evidence[0]!.excerpt!.includes(anchor.excerpt)).toBe(true);
  });
  it('reads new criterion assessments while keeping legacy artifacts valid', () => {
    const legacy = makeArtifact({ questionIds: ['backend-design'] });
    const extended = makeArtifact({
      questionIds: ['backend-design'],
      searchedQueryIds: ['query-1'],
      goalAssessments: [{
        goalId: 'backend-design',
        criteria: [{ criterionId: 'backend-design:criterion-1', state: 'ANSWERED', evidenceIds: ['ev-architecture'], claimIds: ['claim-1'] }],
        anchors: [{ evidenceId: 'ev-architecture', locator: 'architecture section', scopeOrVersion: 'v1' }],
        contradictions: [],
      }],
      claims: [supportedClaim('backend-design', 'ev-architecture', 'The service uses a modular API.')],
    });

    expect(legacy.stepId).toBe('analyze-1');
    expect(extended.goalAssessments?.[0]?.criteria[0]?.criterionId).toBe('backend-design:criterion-1');
    expect(extended.searchedQueryIds).toEqual(['query-1']);
  });

  it('does not let one supported fact cover every criterion in a broad goal', () => {
    const brief = makeBrief();
    const evidence = [makeEvidence('ev-architecture', 'Backend service architecture', 'A modular API separates booking, payment, and identity services.')];
    const artifact = makeArtifact({
      questionIds: ['backend-design'],
      searchedQueryIds: ['query-1'],
      claims: [supportedClaim('backend-design', 'ev-architecture', 'A modular API separates domain services.')],
      goalAssessments: [{
        goalId: 'backend-design',
        criteria: [
          { criterionId: 'backend-design:criterion-1', state: 'ANSWERED', evidenceIds: ['ev-architecture'], claimIds: ['claim-1'] },
          { criterionId: 'backend-design:criterion-2', state: 'MISSING', evidenceIds: [], claimIds: [] },
          { criterionId: 'backend-design:criterion-3', state: 'MISSING', evidenceIds: [], claimIds: [] },
        ],
        anchors: [{ evidenceId: 'ev-architecture', locator: 'architecture section', scopeOrVersion: 'v1' }],
        contradictions: [],
      }],
    });

    expect(assessResearchGoalCoverage(brief, [artifact], evidence)).toEqual([{
      goalId: 'backend-design',
      evidenceState: 'PARTIAL',
      answerState: 'MISSING',
      missingCriteria: ['backend-design:criterion-2', 'backend-design:criterion-3'],
      evidenceIds: ['ev-architecture'],
      searchedQueryIds: ['query-1'],
    }]);
  });

  it('keeps report answer coverage independent from evidence coverage and query lineage', () => {
    const brief = makeBrief();
    const report = researchReportDocumentV1Schema.parse({
      version: 1,
      language: 'en',
      title: 'Backend design direction',
      summary: 'A practical direction is available.',
      summaryAssertionIds: ['rec-backend'],
      disposition: 'REPORT',
      sections: [{ sectionId: 'backend', title: 'Recommendation', goalIds: ['backend-design'], blocks: [{
        kind: 'PARAGRAPH', text: 'Use a modular API for the first implementation.', assertionIds: ['rec-backend'],
      }] }],
      goalCoverage: [{
        goalId: 'backend-design',
        criteria: [
          { criterionId: 'backend-design:criterion-1', state: 'ANSWERED', assertionIds: ['rec-backend'] },
          { criterionId: 'backend-design:criterion-2', state: 'MISSING', assertionIds: [] },
          { criterionId: 'backend-design:criterion-3', state: 'MISSING', assertionIds: [] },
        ],
      }],
      assertions: [{
        assertionId: 'rec-backend', kind: 'INFORMED_RECOMMENDATION', text: 'Use a modular API for the first implementation.',
        goalIds: ['backend-design'], rationale: 'It keeps the initial service boundaries manageable.', basisType: 'MODEL_KNOWLEDGE',
        basisAssertionIds: [], assumptionIds: [], tradeoffs: ['Cross-service calls need monitoring.'],
      }],
      assumptions: [],
      materialLimitations: [],
    });

    const [coverage] = assessResearchGoalCoverage(brief, [], [], report);
    const withoutSearch = assessResearchGoalCoverage(brief, [], [])[0];

    expect(coverage).toMatchObject({ evidenceState: 'UNRESEARCHED', answerState: 'PARTIAL', searchedQueryIds: [], missingCriteria: [
      'backend-design:criterion-1', 'backend-design:criterion-2', 'backend-design:criterion-3',
    ] });
    expect(withoutSearch?.searchedQueryIds).toEqual([]);
    expect(withoutSearch?.answerState).toBe('MISSING');

    const sources = Array.from({ length: 24 }, (_, index) => ({
      evidenceId: `ev-result-${index + 1}`, publisherKey: 'postgresql-docs', title: `Source ${index + 1}`,
      retrievedAt: '2026-11-30T00:00:00.000Z', rightsRef: 'POSTGRESQL_DOC_LICENSE',
    }));
    const result = researchResultV1Schema.parse({
      version: 1, status: 'COMPLETE', summary: 'A complete result.', findings: [], sources, asOf: '2026-11-30T00:00:00.000Z',
      reportDocument: report,
    });
    const handoff = researchHandoffV1Schema.parse({
      version: 1, parentRequestId: '00000000-0000-4000-8000-000000000001', childTaskId: '00000000-0000-4000-8000-000000000002',
      sourceRevision: 1, workflowEpoch: 1, inputHash: 'a'.repeat(64), resultHash: 'b'.repeat(64),
      acceptedEvidenceIds: sources.map((source) => source.evidenceId), usedFindingIds: [], disposition: 'ANSWER', replySummary: 'Report ready.',
    });
    expect(result.reportDocument?.goalCoverage?.[0]?.criteria[0]?.criterionId).toBe('backend-design:criterion-1');
    expect(result.sources).toHaveLength(24);
    expect(handoff.acceptedEvidenceIds).toHaveLength(24);
  });

  it('does not mark a goal sufficient from many unrelated sources', () => {
    const brief = makeBrief();
    const evidence = Array.from({ length: 12 }, (_, index) => makeEvidence(
      `ev-unrelated-${index + 1}`,
      `Gardening note ${index + 1}`,
      'Tomato seedlings need water and sunlight in spring.',
      'postgresql-docs',
      index.toString(16),
    ));
    const artifact = makeArtifact({ questionIds: ['backend-design'], searchedQueryIds: ['query-1'] });

    const [coverage] = assessResearchGoalCoverage(brief, [artifact], evidence);

    expect(coverage?.evidenceState).toBe('PARTIAL');
    expect(coverage?.answerState).toBe('MISSING');
    expect(coverage?.missingCriteria).toEqual([
      'backend-design:criterion-1', 'backend-design:criterion-2', 'backend-design:criterion-3',
    ]);
  });

  it('marks conflicting anchors and keeps both sides in the selected packet', () => {
    const brief = makeBrief([{ goalId: 'database-choice', question: 'Choose a database and state when it fits', criteria: ['Compare deployment and consistency tradeoffs'] }]);
    const evidence = [
      makeEvidence('ev-version-a', 'Database release 1', 'Release 1 uses synchronous replication for strong consistency.', 'postgresql-docs', 'c'),
      makeEvidence('ev-version-b', 'Database release 2', 'Release 2 uses asynchronous replication for higher availability.', 'react-docs', 'd'),
    ];
    const artifact = makeArtifact({
      questionIds: ['database-choice'],
      searchedQueryIds: ['query-1'],
      claims: [{
        ...supportedClaim('database-choice', 'ev-version-a', 'Release 1 uses synchronous replication.', 'claim-a'),
        status: 'CONFLICTING',
        evidenceIds: ['ev-version-a', 'ev-version-b'],
        contradictions: ['The replication modes differ by release.'],
      }],
      goalAssessments: [{
        goalId: 'database-choice',
        criteria: [{ criterionId: 'database-choice:criterion-1', state: 'ANSWERED', evidenceIds: ['ev-version-a', 'ev-version-b'], claimIds: ['claim-a'] }],
        anchors: [
          { evidenceId: 'ev-version-a', locator: 'replication', scopeOrVersion: 'release 1' },
          { evidenceId: 'ev-version-b', locator: 'replication', scopeOrVersion: 'release 2' },
        ],
        contradictions: [{ evidenceIds: ['ev-version-a', 'ev-version-b'], summary: 'Replication behavior changed by release.' }],
      }],
    });

    const [coverage] = assessResearchGoalCoverage(brief, [artifact], evidence);
    const packet = selectResearchContextForGoals({ brief, coverage: [coverage!], artifacts: [artifact], evidence, maxInputTokens: 4_000 });

    expect(coverage?.evidenceState).toBe('CONFLICTING');
    expect(packet.goalPackets[0]?.anchors.map((anchor) => anchor.evidenceId).sort()).toEqual(['ev-version-a', 'ev-version-b']);
  });

  it('balances context across all eight goals instead of filling from the first goal', () => {
    const goals = Array.from({ length: 8 }, (_, index) => ({
      goalId: `goal-${index + 1}`,
      question: `Find implementation evidence for subsystem ${index + 1}`,
      criteria: [`Explain subsystem ${index + 1}`],
      priority: index < 4 ? 'CORE' as const : 'SUPPORTING' as const,
    }));
    const brief = makeBrief(goals);
    const evidence = goals.map((goal, index) => makeEvidence(
      `ev-goal-${index + 1}`,
      `Subsystem ${index + 1} implementation`,
      `Subsystem ${index + 1} uses a documented implementation boundary.`,
      Object.keys(publisherSources)[index]!,
      (index + 1).toString(16),
    ));
    const artifact = makeArtifact({
      questionIds: goals.map((goal) => goal.goalId),
      searchedQueryIds: goals.map((_goal, index) => `query-${index + 1}`),
      claims: goals.map((goal, index) => supportedClaim(goal.goalId, evidence[index]!.evidenceId, `Subsystem ${index + 1} uses a documented boundary.`, `claim-${index + 1}`)),
      goalAssessments: goals.map((goal, index) => ({
        goalId: goal.goalId,
        criteria: [{ criterionId: `${goal.goalId}:criterion-1`, state: 'ANSWERED', evidenceIds: [evidence[index]!.evidenceId], claimIds: [`claim-${index + 1}`] }],
        anchors: [{ evidenceId: evidence[index]!.evidenceId, locator: 'implementation boundary', scopeOrVersion: 'current' }],
        contradictions: [],
      })),
    });
    const coverage = assessResearchGoalCoverage(brief, [artifact], evidence);

    const packet = selectResearchContextForGoals({ brief, coverage, artifacts: [artifact], evidence, maxInputTokens: 12_000 });

    expect(packet.goalPackets.map((goal) => goal.goalId)).toEqual(goals.map((goal) => goal.goalId));
    expect(packet.goalPackets.map((goal) => goal.anchors.length)).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
  });

  it('produces the same canonical packet and token estimate across artifact order and object-key order', () => {
    const brief = makeBrief();
    const evidence = [
      makeEvidence('ev-service', 'Backend service boundaries', 'The booking service owns reservation lifecycle and access checks.'),
      makeEvidence('ev-storage', 'Database storage design', 'The system persists bookings in a relational database with transactions.'),
    ];
    const firstArtifact = makeArtifact({ stepId: 'analyze-1', questionIds: ['backend-design'], claims: [
      supportedClaim('backend-design', 'ev-service', 'The booking service owns reservation lifecycle.', 'claim-service'),
    ] });
    const secondArtifact = makeArtifact({ stepId: 'analyze-2', questionIds: ['backend-design'], claims: [
      supportedClaim('backend-design', 'ev-storage', 'The system stores bookings in a relational database.', 'claim-storage'),
    ] });
    const artifacts = [secondArtifact, firstArtifact];
    const coverage = assessResearchGoalCoverage(brief, artifacts, evidence);
    const packet = selectResearchContextForGoals({ brief, coverage, artifacts, evidence, maxInputTokens: 32_000 });

    const permutedArtifacts = [firstArtifact, secondArtifact];
    const permutedCoverage = assessResearchGoalCoverage(brief, permutedArtifacts, evidence);
    const permutedPacket = selectResearchContextForGoals({ brief, coverage: permutedCoverage, artifacts: permutedArtifacts,
      evidence, maxInputTokens: 32_000 });
    const reorderedBrief = reverseObjectKeys(brief);
    const reorderedArtifacts = reverseObjectKeys(permutedArtifacts);
    const reorderedEvidence = reverseObjectKeys(evidence);
    const reorderedCoverageFromInput = assessResearchGoalCoverage(reorderedBrief, reorderedArtifacts, reorderedEvidence);
    const reorderedCoverage = reverseObjectKeys(reorderedCoverageFromInput);
    const reorderedPacket = selectResearchContextForGoals({ brief: reorderedBrief, coverage: reorderedCoverage,
      artifacts: reorderedArtifacts, evidence: reorderedEvidence, maxInputTokens: 32_000 });

    expect(permutedCoverage).toEqual(coverage);
    expect(reorderedCoverageFromInput).toEqual(coverage);
    expect(JSON.stringify(reorderedCoverageFromInput)).toBe(JSON.stringify(coverage));
    expect(permutedPacket).toEqual(packet);
    expect(reorderedPacket).toEqual(packet);
    expect(JSON.stringify(permutedPacket)).toBe(JSON.stringify(packet));
    expect(JSON.stringify(reorderedPacket)).toBe(JSON.stringify(packet));
    expect(reorderedPacket.estimatedInputTokens).toBe(packet.estimatedInputTokens);

    const tokenizer = getEncoding('o200k_base');
    const packedCanonicalJson = JSON.stringify({ brief: packet.brief, goalPackets: packet.goalPackets, omissions: packet.omissions });
    expect(tokenizer.encode(packedCanonicalJson).length).toBe(packet.estimatedInputTokens);
    expect(packet.estimatedInputTokens).toBeLessThanOrEqual(32_000);
  });

  it('records every anchor omitted by the input-token budget', () => {
    const brief = makeBrief([{ goalId: 'backend-design', question: 'Explain backend service architecture and deployment', criteria: ['Compare the available service deployment approaches'] }]);
    const evidence = Array.from({ length: 4 }, (_, index) => makeEvidence(
      `ev-large-${index + 1}`,
      `Backend deployment option ${index + 1}`,
      `Backend service architecture deployment reliability ${index + 1}. `.repeat(50),
      'postgresql-docs',
      (index + 1).toString(16),
    ));
    const artifact = makeArtifact({
      questionIds: ['backend-design'],
      searchedQueryIds: ['query-1'],
      claims: evidence.map((item, index) => supportedClaim('backend-design', item.evidenceId, `Backend deployment option ${index + 1} is documented.`, `claim-${index + 1}`)),
      goalAssessments: [{
        goalId: 'backend-design',
        criteria: [{ criterionId: 'backend-design:criterion-1', state: 'ANSWERED', evidenceIds: evidence.map((item) => item.evidenceId), claimIds: evidence.map((_item, index) => `claim-${index + 1}`) }],
        anchors: evidence.map((item) => ({ evidenceId: item.evidenceId, locator: 'deployment', scopeOrVersion: 'current' })),
        contradictions: [],
      }],
    });
    const coverage = assessResearchGoalCoverage(brief, [artifact], evidence);

    const packet = selectResearchContextForGoals({ brief, coverage, artifacts: [artifact], evidence, maxInputTokens: 1_600 });
    const selectedIds = packet.goalPackets.flatMap((goal) => goal.anchors.map((anchor) => anchor.evidenceId));
    const omittedIds = packet.omissions.flatMap((omission) => omission.evidenceIds);

    expect(packet.estimatedInputTokens).toBeLessThanOrEqual(1_600);
    expect(selectedIds.length).toBeGreaterThan(0);
    expect(new Set([...selectedIds, ...omittedIds]).size).toBe(4);
    expect([...selectedIds, ...omittedIds].sort()).toEqual(evidence.map((item) => item.evidenceId).sort());
    expect(omittedIds.length).toBeGreaterThan(0);
  });

  it.each([
    { language: 'en' as const, title: 'Research answer', sectionTitle: 'Answer',
      question: 'What port does the HTTP server use by default?', criterion: 'State the default HTTP server port',
      sourceText: 'The HTTP server listens on port 3000 unless a different port is configured.' },
    { language: 'vi' as const, title: 'Câu trả lời nghiên cứu', sectionTitle: 'Trả lời',
      question: 'Máy chủ HTTP mặc định sử dụng cổng nào?', criterion: 'Nêu cổng mặc định của máy chủ HTTP',
      sourceText: 'Máy chủ HTTP lắng nghe trên cổng 3000, trừ khi một cổng khác được cấu hình.' },
  ])('skips semantic review only for a single complete verbatim $language fact with authorized, sufficient coverage', (scenario) => {
    const { language, sourceText } = scenario;
    const brief = researchBriefV1Schema.parse({
      ...makeBrief([{ goalId: 'port-answer', question: scenario.question, criteria: [scenario.criterion] }]), language,
    });
    const evidence = [makeEvidence('ev-port', 'HTTP server configuration', sourceText)];
    const artifact = makeArtifact({
      questionIds: ['port-answer'], searchedQueryIds: ['query-1'],
      claims: [supportedClaim('port-answer', 'ev-port', sourceText, 'claim-port')],
      goalAssessments: [{ goalId: 'port-answer', criteria: [{ criterionId: 'port-answer:criterion-1', state: 'ANSWERED', evidenceIds: ['ev-port'], claimIds: ['claim-port'] }],
        anchors: [{ evidenceId: 'ev-port', locator: 'Section 1', scopeOrVersion: 'current' }], contradictions: [] }],
    });
    const document = researchReportDocumentV1Schema.parse({
      version: 1, language, title: scenario.title, summary: sourceText, summaryAssertionIds: ['fact-port'],
      disposition: 'QUICK_SUMMARY', sections: [{ sectionId: 'answer', title: scenario.sectionTitle, goalIds: ['port-answer'],
        blocks: [{ kind: 'PARAGRAPH', text: sourceText, assertionIds: ['fact-port'] }] }],
      goalCoverage: [{ goalId: 'port-answer', criteria: [{ criterionId: 'port-answer:criterion-1', state: 'ANSWERED', assertionIds: ['fact-port'] }] }],
      assertions: [{ assertionId: 'fact-port', kind: 'VERIFIED_FACT', text: sourceText, goalIds: ['port-answer'], scopeOrVersion: 'current',
        evidenceAnchors: [{ evidenceId: 'ev-port', locator: 'Section 1', quote: sourceText }] }],
      assumptions: [], materialLimitations: [],
    });

    expect(isNarrowDirectQuoteEligible({ brief, document, artifacts: [artifact], evidence })).toBe(true);
  });

  type NarrowQuoteChange = {
    criteria?: string[];
    visibleText?: string;
    sourceText?: string;
    assertionKind?: 'INFORMED_RECOMMENDATION';
    assumption?: boolean;
    anchorEvidenceId?: string;
    conflicting?: boolean;
    unassessedCompetingSource?: boolean;
    invalidRights?: boolean;
    goalCount?: number;
    deliverableCount?: number;
    title?: string;
    sectionTitle?: string;
  };
  it.each<[string, NarrowQuoteChange]>([
    ['multiple goals', { goalCount: 2 }],
    ['a broad goal', { criteria: ['State the default HTTP server port', 'Describe port overrides'] }],
    ['multiple deliverables', { deliverableCount: 2 }],
    ['a translated answer', { visibleText: 'The server uses port 3000 unless configured otherwise.' }],
    ['an inferred answer', { assertionKind: 'INFORMED_RECOMMENDATION' }],
    ['an assumed answer', { assumption: true }],
    ['a quote that omits its condition', { sourceText: 'The HTTP server listens on port 3000 unless a different port is configured.', visibleText: 'The HTTP server listens on port 3000.' }],
    ['an answer without its required source anchor', { anchorEvidenceId: 'ev-missing' }],
    ['an answer with conflicting evidence', { conflicting: true }],
    ['an answer with an unassessed competing source', { unassessedCompetingSource: true }],
    ['an answer with missing export rights', { invalidRights: true }],
    ['a claim-like title', { title: 'The server always uses port 3000' }],
    ['a claim-like section heading', { sectionTitle: 'The server always uses port 3000' }],
  ])('requires semantic review for %s', (_name, change) => {
    const sourceText = 'The HTTP server listens on port 3000 unless a different port is configured.';
    let brief = makeBrief([{ goalId: 'port-answer', question: 'What port does the HTTP server use by default?', criteria: change.criteria ?? ['State the default HTTP server port'] }]);
    if (change.goalCount === 2) brief = makeBrief([
      { goalId: 'port-answer', question: 'What port does the HTTP server use by default?', criteria: ['State the default HTTP server port'] },
      { goalId: 'override-policy', question: 'Can the server port be changed?', criteria: ['State how to change the server port'], priority: 'SUPPORTING' },
    ]);
    if (change.deliverableCount === 2) brief = researchBriefV1Schema.parse({
      ...brief,
      deliverables: [...brief.deliverables, { deliverableId: 'deliverable-extra', title: 'A separate port policy note' }],
      goals: brief.goals.map((goal, index) => index === 0
        ? { ...goal, deliverableIds: [...goal.deliverableIds, 'deliverable-extra'] } : goal),
    });
    const visibleText = change.visibleText ?? sourceText;
    const source = makeEvidence('ev-port', 'HTTP server configuration', change.sourceText ?? sourceText);
    const evidence = [change.invalidRights ? researchEvidenceV1Schema.parse({ ...source, rightsRef: 'UNAUTHORIZED' }) : source,
      ...(change.conflicting || change.unassessedCompetingSource
        ? [makeEvidence('ev-other', 'Alternate HTTP server configuration', 'The HTTP server uses port 8080.', 'nodejs-docs', 'b')] : [])];
    const artifact = makeArtifact({
      questionIds: ['port-answer'], searchedQueryIds: ['query-1'],
      claims: [change.conflicting
        ? { ...supportedClaim('port-answer', 'ev-port', sourceText, 'claim-port'), status: 'CONFLICTING', evidenceIds: ['ev-port', 'ev-other'] }
        : supportedClaim('port-answer', 'ev-port', sourceText, 'claim-port')],
      goalAssessments: [{ goalId: 'port-answer', criteria: [{ criterionId: 'port-answer:criterion-1', state: 'ANSWERED', evidenceIds: change.conflicting ? ['ev-port', 'ev-other'] : ['ev-port'], claimIds: ['claim-port'] }],
        anchors: [{ evidenceId: 'ev-port', locator: 'Section 1', scopeOrVersion: 'current' },
          ...(change.conflicting ? [{ evidenceId: 'ev-other', locator: 'Section 1', scopeOrVersion: 'current' }] : [])],
        contradictions: change.conflicting ? [{ evidenceIds: ['ev-port', 'ev-other'], summary: 'Sources disagree.' }] : [] }],
    });
    const document = researchReportDocumentV1Schema.parse({
      version: 1, language: 'en', title: change.title ?? 'Research answer', summary: visibleText,
      summaryAssertionIds: [change.assumption ? 'assumption-port' : 'fact-port'],
      disposition: 'QUICK_SUMMARY', sections: [{ sectionId: 'answer', title: change.sectionTitle ?? 'Answer', goalIds: ['port-answer'],
        blocks: [{ kind: 'PARAGRAPH', text: visibleText, assertionIds: [change.assumption ? 'assumption-port' : 'fact-port'] }] }],
      goalCoverage: [{ goalId: 'port-answer', criteria: [{ criterionId: 'port-answer:criterion-1', state: 'ANSWERED',
        assertionIds: [change.assumption ? 'assumption-port' : 'fact-port'] }] }],
      assertions: [{ assertionId: change.assumption ? 'assumption-port' : 'fact-port',
        kind: change.assumption ? 'ASSUMPTION' : change.assertionKind ?? 'VERIFIED_FACT', text: visibleText,
        goalIds: ['port-answer'], ...(change.assumption ? { assumptionId: 'assumption-port', basis: 'INFERRED' }
          : change.assertionKind ? {} : { scopeOrVersion: 'current' }),
        ...(change.assertionKind === 'INFORMED_RECOMMENDATION'
          ? { rationale: 'A compact answer is useful.', basisType: 'MODEL_KNOWLEDGE', basisAssertionIds: [], assumptionIds: [], tradeoffs: ['No alternative is included.'] }
          : change.assumption ? {}
            : { evidenceAnchors: [{ evidenceId: change.anchorEvidenceId ?? 'ev-port', locator: 'Section 1', quote: change.visibleText ? sourceText : visibleText }] }),
      }],
      assumptions: change.assumption ? ['assumption-port'] : [], materialLimitations: [],
    });

    expect(isNarrowDirectQuoteEligible({ brief, document, artifacts: [artifact], evidence })).toBe(false);
  });
});
