import { describe, expect, it } from 'vitest';
import { getEncoding } from 'js-tiktoken';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  researchBriefV1Schema,
  researchEvidenceV1Schema,
  researchHandoffV1Schema,
  researchReportDocumentV1Schema,
  researchResultV1Schema,
  researchLiteAcceptedBriefV1Schema,
  researchStepArtifactV2Schema,
  startResearchInputV1Schema,
} from '@lms/types';
import { assessResearchGoalCoverage, finalizeResearchTextReport, isNarrowDirectQuoteEligible, mapMarkdownProse,
  finalizeCriterionEvidenceV2Report, finalizeResearchLiteReport, finalizeResearchStructuredReport, projectStructuredResearchReportForLearner, sanitizeResearchProseLinks,
  selectResearchContextForGoals, splitQualityTextSections, textWithoutMarkdownCode, buildStandaloneResearchLiteBrief,
  isResearchCriterionEvidenceV2ConfigValid } from '../../src/learning-research/research-quality.js';
import { APPROVED_PUBLISHER_SCOPE_V2, PUBLISHER_INDEX_POLICY_VERSION_V2 } from '../../src/learning-research/publisher-manifest.js';
import { buildResearchLitePlan } from '../../src/learning-research/research-runner.service.js';
import { createInitialLangGraphQualityJournalV2 } from '../../src/learning-research/research-task.service.js';
import { classifyResearchPublicationIntegrity } from '../../src/learning-research/research-finalization-integrity.js';
import { buildCriterionEvidenceV2VerifierPacket } from '../../src/learning-research/research-quality.js';
import { hashCriterionEvidencePacket } from '../../src/learning-research/criterion-evidence-verifier.js';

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

function makeTextFinalizationInput() {
  const brief = makeBrief([{ goalId: 'backend-design', question: 'Choose a secure backend architecture', criteria: [
    'Explain authorization boundaries', 'Describe a second implementation tradeoff',
  ] }]);
  const evidence = [makeEvidence('ev-auth', 'Backend authorization boundaries', 'Authorization checks belong at each resource-owning service.')];
  const artifacts = [makeArtifact({
    questionIds: ['backend-design'],
    searchedQueryIds: ['query-1'],
    claims: [supportedClaim('backend-design', 'ev-auth', 'Authorization checks belong at each resource-owning service.')],
    goalAssessments: [{ goalId: 'backend-design', criteria: [
      { criterionId: 'backend-design:criterion-1', state: 'ANSWERED', evidenceIds: ['ev-auth'], claimIds: ['claim-1'] },
      { criterionId: 'backend-design:criterion-2', state: 'MISSING', evidenceIds: [], claimIds: [] },
    ], anchors: [{ evidenceId: 'ev-auth', locator: 'Section 1', scopeOrVersion: 'current' }], contradictions: [] }],
  })];
  const goalContext = selectResearchContextForGoals({ brief, artifacts, evidence,
    coverage: assessResearchGoalCoverage(brief, artifacts, evidence), maxInputTokens: 32_000 });
  const reportText = '# Research report\n\n## [backend-design] Authorization\nCheck each owning service. [ev-auth]';
  return { brief, reportText, goalContext, evidence, artifacts, draftHash: serviceBodyHash(reportText), asOf: '2026-12-01T00:00:00.000Z',
    researchMode: 'GENERAL_RESEARCH' as const };
}

function reverseObjectKeys<T>(value: T): T {
  if (Array.isArray(value)) return value.map(reverseObjectKeys) as T;
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).reverse().map(([key, item]) => [key, reverseObjectKeys(item)])) as T;
}

describe('research quality Lite finalization', () => {
  it('keeps V6 Lite as the default and rejects public criterionEvidenceV2 while binding internal config cleanly', () => {
    const base = { requestId: 'b1f13db7-bc70-4897-9a1e-000000000001', goal: 'Compare two databases', seeds: [], language: 'en' as const,
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true as const } };
    const defaultBrief = buildStandaloneResearchLiteBrief(startResearchInputV1Schema.parse(base));
    expect(defaultBrief.criterionEvidenceV2).toBeUndefined();
    expect(startResearchInputV1Schema.safeParse({ ...base, criterionEvidenceV2: {
      options: [{ id: 'postgres', productId: 'postgresql' }, { id: 'mysql', productId: 'mysql' }],
      criteria: [{ id: 'transactions', text: 'The option supports transactions.' }],
      evidenceMetadata: [{ url: 'https://www.postgresql.org/docs/18/transactions.html', productId: 'postgresql', metadataBasis: 'PINNED_URL' }],
    } }).success).toBe(false);
    const optedInBrief = buildStandaloneResearchLiteBrief(startResearchInputV1Schema.parse(base), {
      options: [{ id: 'postgres', productId: 'postgresql' }, { id: 'mysql', productId: 'mysql' }],
      criteria: [{ id: 'transactions', text: 'The option supports transactions.' }],
      evidenceMetadata: [{ url: 'https://www.postgresql.org/docs/18/transactions.html', productId: 'postgresql', metadataBasis: 'PINNED_URL' }],
    });
    expect(optedInBrief.criterionEvidenceV2?.methodVersion).toBe('criterion-evidence-v2');
    expect(optedInBrief.criterionEvidenceV2?.sourcePolicyVersion).toBe(PUBLISHER_INDEX_POLICY_VERSION_V2);
    expect(isResearchCriterionEvidenceV2ConfigValid(optedInBrief.criterionEvidenceV2!)).toBe(true);
  });

  it('finalizes Lite facts from verbatim quotes and labels recommendations as inference', () => {
    const evidence = [makeEvidence('ev-postgres', 'PostgreSQL docs', 'PostgreSQL supports transactions and foreign keys.')];
    const brief = { version: 1, packetHash: 'a'.repeat(64), goal: 'Choose a database', language: 'en' as const,
      focusQuestions: ['What guarantees are available?'], constraints: [] };
    const response = { facts: [{ claim: 'PostgreSQL supports transactions.', quote: 'PostgreSQL supports transactions', evidence: 1 }],
      advice: [{ choice: 'Pilot PostgreSQL for the booking workload.', tradeoff: 'This adds operational responsibility.',
        when: 'When relational integrity matters.', nextStep: 'Test representative booking transactions.', evidence: [1] }] };

    const finalized = finalizeResearchLiteReport({ brief, evidence, response, allowedPublisherKeys: ['postgresql-docs'],
      asOf: '2026-12-02T00:00:00.000Z', researchMode: 'TECH_DECISION' });

    expect(finalized.valid).toBe(true);
    if (!finalized.valid) return;
    expect(finalized.facts).toHaveLength(1);
    expect(finalized.advice).toHaveLength(1);
    expect(finalized.result.reportText).toContain('Advisor inference');
    expect(finalized.result.reportText!.indexOf('Advisor inference'))
      .toBeLessThan(finalized.result.reportText!.indexOf('Quoted facts'));
    expect(finalized.result.reportText).toContain('Sources informing advice: [1]');
    expect(finalized.result.reportText).toContain('[1]');
    expect(finalized.result.reportText).not.toContain('ev-postgres');
    expect(finalized.result.reportMeta?.finalizationVersion).toBe(3);
    expect(finalized.result.findings).toMatchObject([{ claim: 'PostgreSQL supports transactions.', evidenceIds: ['ev-postgres'],
      provenance: 'VERIFIED_SOURCE' }]);
    expect(finalized.result.sources.map(source => source.evidenceId)).toEqual(['ev-postgres']);

    const withUnapproved = finalizeResearchLiteReport({
      brief, evidence, response, allowedPublisherKeys: ['postgresql-docs'],
      asOf: '2026-12-02T00:00:00.000Z', researchMode: 'TECH_DECISION',
      unapprovedCandidateDomains: ['tanstack.com', 'redis.io'],
    });
    expect(withUnapproved.valid).toBe(true);
    if (withUnapproved.valid) {
      expect(withUnapproved.result.limitations.join(' ')).toContain('tanstack.com, redis.io');
    }
  });

  it('finalizes an opted-in criterion-evidence-v2 matrix with the frozen brief and shared verifier', () => {
    const evidence = [makeEvidence('ev-postgres', 'PostgreSQL docs', 'PostgreSQL supports transactions and foreign keys.')];
    const v2 = {
      methodVersion: 'criterion-evidence-v2' as const,
      options: [{ id: 'postgres', productId: 'postgresql' }, { id: 'mysql', productId: 'mysql' }],
      criteria: [{ id: 'transactions', text: 'The database supports transactions.' }],
      evidenceMetadata: [{ url: evidence[0]!.normalizedUrl!, productId: 'postgresql', metadataBasis: 'PINNED_URL' as const }],
    };
    const brief = { version: 1 as const, packetHash: 'a'.repeat(64), goal: 'Choose a database', language: 'en' as const,
      focusQuestions: ['Which database supports transactions?'], constraints: [],
      criterionEvidenceV2: { ...v2, inputHash: serviceBodyHash(v2) } };
    const packet = buildCriterionEvidenceV2VerifierPacket({ config: brief.criterionEvidenceV2, evidence,
      allowedPublisherKeys: ['postgresql-docs'], asOf: '2026-12-02T00:00:00.000Z' })!;
    const response = { packetId: hashCriterionEvidencePacket(packet), draftTopOptionId: 'mysql', cells: [
      { optionId: 'postgres', criterionId: 'transactions', rawVerdict: 'SUPPORTED', anchors: [
        { evidenceId: 'ev-postgres', quote: 'PostgreSQL supports transactions', relation: 'SUPPORTS', locator: { start: 0, end: 32 } },
      ] },
      { optionId: 'mysql', criterionId: 'transactions', rawVerdict: 'INSUFFICIENT', anchors: [] },
    ] };

    const finalized = finalizeCriterionEvidenceV2Report({ brief, evidence, response,
      allowedPublisherKeys: ['postgresql-docs'], asOf: '2026-12-02T00:00:00.000Z', researchMode: 'TECH_DECISION' });

    expect(finalized.valid).toBe(true);
    if (!finalized.valid) return;
    expect(finalized.verification.methodVersion).toBe('criterion-evidence-v2');
    expect(finalized.verification.decision).toEqual({ type: 'RECOMMEND', optionId: 'postgres', reason: 'RESELECT' });
    expect(finalized.result.reportMeta).toMatchObject({ finalizationVersion: 3, methodVersion: 'criterion-evidence-v2' });
    expect(finalized.result.reportText).toContain('postgresql');
    expect(finalized.result.reportText).toContain('[1]');
    expect(finalized.result.reportText).toContain('after reselecting from the draft choice');
    expect(finalized.result.reportText!.indexOf('Structural verification notice'))
      .toBeLessThan(finalized.result.reportText!.indexOf('## Recommendation'));
    const noDraft = finalizeCriterionEvidenceV2Report({ brief, evidence, response: { ...response, draftTopOptionId: undefined },
      allowedPublisherKeys: ['postgresql-docs'], asOf: '2026-12-02T00:00:00.000Z', researchMode: 'TECH_DECISION' });
    expect(noDraft.valid).toBe(true);
    if (noDraft.valid) {
      expect(noDraft.verification.decision).toEqual(finalized.verification.decision);
      expect(noDraft.result.reportText).not.toContain('draft choice');
    }
    const viBrief = { ...brief, language: 'vi' as const };
    const viFinalized = finalizeCriterionEvidenceV2Report({ brief: viBrief, evidence, response,
      allowedPublisherKeys: ['postgresql-docs'], asOf: '2026-12-02T00:00:00.000Z', researchMode: 'TECH_DECISION' });
    expect(viFinalized.valid).toBe(true);
    if (viFinalized.valid) {
      expect(viFinalized.result.reportText).toContain('Lưu ý kiểm tra cấu trúc (SSRC — chưa xác minh ngữ nghĩa)');
      expect(viFinalized.result.reportText!.indexOf('Lưu ý kiểm tra cấu trúc'))
        .toBeLessThan(viFinalized.result.reportText!.indexOf('## Kết luận kiểm tra cấu trúc'));
    }
  });

  it('defers without synthesis when no retrieved excerpt matches the frozen metadata and export policy', () => {
    const config = {
      methodVersion: 'criterion-evidence-v2' as const,
      options: [{ id: 'postgres', productId: 'postgresql' }, { id: 'mysql', productId: 'mysql' }],
      criteria: [{ id: 'transactions', text: 'The database supports transactions.' }],
      evidenceMetadata: [{ url: 'https://www.postgresql.org/docs/18/transactions.html', productId: 'postgresql', metadataBasis: 'PINNED_URL' as const }],
    };
    const brief = researchLiteAcceptedBriefV1Schema.parse({ version: 1, packetHash: 'a'.repeat(64),
      goal: 'Choose a database', language: 'en', focusQuestions: ['Which option supports transactions?'], constraints: [],
      criterionEvidenceV2: { ...config, inputHash: serviceBodyHash(config) } });

    const finalized = finalizeCriterionEvidenceV2Report({ brief, evidence: [], allowedPublisherKeys: APPROVED_PUBLISHER_SCOPE_V2,
      asOf: '2026-12-02T00:00:00.000Z', researchMode: 'TECH_DECISION' });

    expect(finalized.valid).toBe(true);
    if (!finalized.valid) return;
    expect(finalized.verification.decision).toEqual({ type: 'DEFER', reason: 'INSUFFICIENT', blockingCells: [
      { optionId: 'postgres', criterionId: 'transactions' }, { optionId: 'mysql', criterionId: 'transactions' },
    ] });
    expect(finalized.verification.cells).toHaveLength(2);
    expect(finalized.verification.cells.every(cell => cell.effectiveVerdict === 'INSUFFICIENT' && cell.anchors.length === 0)).toBe(true);
    expect(finalized.result.sources).toEqual([]);
    expect(finalized.result.reportMeta).not.toHaveProperty('provenanceMode');
    expect(finalized.result.limitations).toContain('No retrieved excerpt matched the frozen metadata and export policy; the verifier deferred without synthesis.');
  });

  it('fails closed when the criterion assessment is not bound to the persisted options and criteria', () => {
    const evidence = [makeEvidence('ev-postgres', 'PostgreSQL docs', 'PostgreSQL supports transactions and foreign keys.')];
    const v2 = {
      methodVersion: 'criterion-evidence-v2' as const,
      options: [{ id: 'postgres', productId: 'postgresql' }, { id: 'mysql', productId: 'mysql' }],
      criteria: [{ id: 'transactions', text: 'The database supports transactions.' }],
      evidenceMetadata: [{ url: evidence[0]!.normalizedUrl!, productId: 'postgresql', metadataBasis: 'PINNED_URL' as const }],
    };
    const brief = { version: 1 as const, packetHash: 'a'.repeat(64), goal: 'Choose a database', language: 'en' as const,
      focusQuestions: ['Which database supports transactions?'], constraints: [],
      criterionEvidenceV2: { ...v2, inputHash: serviceBodyHash(v2) } };

    const finalized = finalizeCriterionEvidenceV2Report({ brief, evidence, response: { packetId: 'b'.repeat(64), cells: [] },
      allowedPublisherKeys: ['postgresql-docs'], asOf: '2026-12-02T00:00:00.000Z', researchMode: 'TECH_DECISION' });

    expect(finalized).toEqual({ valid: false, code: 'RESEARCH_OUTPUT_INVALID' });
  });

  it('persists and rechecks the opted-in method, packet hash, decision, and verifier trace', () => {
    const asOf = '2026-12-02T00:00:00.000Z';
    const evidence = [makeEvidence('ev-postgres', 'PostgreSQL docs', 'PostgreSQL supports transactions.')];
    const config = {
      methodVersion: 'criterion-evidence-v2' as const,
      options: [{ id: 'postgres', productId: 'postgresql' }, { id: 'mysql', productId: 'mysql' }],
      criteria: [{ id: 'transactions', text: 'The database supports transactions.' }],
      evidenceMetadata: [{ url: evidence[0]!.normalizedUrl!, productId: 'postgresql', metadataBasis: 'PINNED_URL' as const }],
    };
    const acceptedBrief = researchLiteAcceptedBriefV1Schema.parse({ version: 1, packetHash: 'a'.repeat(64),
      goal: 'Choose a database', language: 'en', focusQuestions: ['Which option supports transactions?'], constraints: [],
      criterionEvidenceV2: { ...config, inputHash: serviceBodyHash(config) } });
    const packet = buildCriterionEvidenceV2VerifierPacket({ config: acceptedBrief.criterionEvidenceV2!, evidence,
      allowedPublisherKeys: APPROVED_PUBLISHER_SCOPE_V2, asOf })!;
    const response = { packetId: hashCriterionEvidencePacket(packet), draftTopOptionId: 'mysql', cells: [
      { optionId: 'postgres', criterionId: 'transactions', rawVerdict: 'SUPPORTED' as const,
        anchors: [{ evidenceId: 'ev-postgres', quote: 'PostgreSQL supports transactions', relation: 'SUPPORTS' as const,
          locator: { start: 0, end: 32 } }] },
      { optionId: 'mysql', criterionId: 'transactions', rawVerdict: 'INSUFFICIENT' as const, anchors: [] },
    ] };
    const plan = buildResearchLitePlan(acceptedBrief, APPROVED_PUBLISHER_SCOPE_V2);
    const finalized = finalizeCriterionEvidenceV2Report({ brief: { ...acceptedBrief, ...(plan.brief?.targets ? { targets: plan.brief.targets } : {}) },
      evidence, response, allowedPublisherKeys: APPROVED_PUBLISHER_SCOPE_V2, asOf, researchMode: plan.researchMode,
      expectedPacketHash: response.packetId });
    expect(finalized.valid).toBe(true);
    if (!finalized.valid) return;

    const journal = createInitialLangGraphQualityJournalV2(1, asOf, 'deepseek', undefined, false, acceptedBrief);
    journal.plan = plan;
    journal.evidenceRefs = evidence;
    journal.resultCandidate = finalized.result;
    journal.quality!.sourceTargets = { 'ev-postgres': [plan.brief!.targets![0]!.targetId] };
    journal.quality!.selectedAnchorIds = evidence.map(item => item.evidenceId);
    journal.quality!.criterionEvidenceV2PacketHash = response.packetId;
    journal.quality!.criterionEvidenceV2Verification = finalized.verification;
    journal.quality!.settledResults = [{ stepId: 'report-synth', result: { criterionEvidenceV2: response },
      provider: 'deepseek', model: 'deepseek-v4-flash' }];
    const reportText = finalized.result.reportText!;
    journal.quality!.drafts = [{ stepId: 'report-synth', hash: serviceBodyHash(reportText), score: 0, reportText }];
    const input = { taskStatus: 'PARTIAL', taskReason: 'SYNTHESIS_VALIDATION_PARTIAL', result: finalized.result,
      resultHash: serviceBodyHash(finalized.result), journal };

    expect(journal.quality?.finalizationVersion).toBe(3);
    expect(journal.quality?.methodVersion).toBe('criterion-evidence-v2');
    expect(finalized.result.reportMeta?.criterionEvidenceV2Verification?.packetHash).toBe(response.packetId);
    expect(classifyResearchPublicationIntegrity(input)).toBe('VALID');

    journal.quality!.criterionEvidenceV2PacketHash = 'b'.repeat(64);
    expect(classifyResearchPublicationIntegrity(input)).toBe('INVALID');
  });

  it('drops malformed, ungrounded, and out-of-range Lite items while preserving valid evidence', () => {
    const evidence = [makeEvidence('ev-postgres', 'PostgreSQL docs', 'PostgreSQL supports transactions.')];
    const brief = { version: 1, packetHash: 'a'.repeat(64), goal: 'Choose a database', language: 'en' as const,
      focusQuestions: [], constraints: [] };
    const response = { facts: [
      { claim: 'PostgreSQL supports transactions.', quote: 'PostgreSQL supports transactions', evidence: 1 },
      { claim: 'SQLite is always faster.', quote: 'PostgreSQL supports transactions', evidence: 1 },
      { claim: 'Unknown claim.', quote: 'No matching quote.', evidence: 1 },
      { claim: 'Out of range.', quote: 'PostgreSQL supports transactions', evidence: 2 },
      { claim: 'PostgreSQL supports transactions [999].', quote: 'PostgreSQL supports transactions', evidence: 1 },
    ], advice: [
      { choice: 'Pilot PostgreSQL.', tradeoff: 'Operational effort.', when: 'For relational workflows.',
        nextStep: 'Run a workload test.', evidence: [2] },
      { choice: 'Open https://example.invalid.', tradeoff: 'Unsafe link.', when: 'Always.', nextStep: 'Click it.', evidence: [1] },
    ] };

    const finalized = finalizeResearchLiteReport({ brief, evidence, response, allowedPublisherKeys: ['postgresql-docs'],
      asOf: '2026-12-02T00:00:00.000Z', researchMode: 'TECH_DECISION' });

    expect(finalized.valid).toBe(true);
    if (!finalized.valid) return;
    expect(finalized.facts.map(fact => fact.claim)).toEqual(['PostgreSQL supports transactions.']);
    expect(finalized.advice).toHaveLength(0);
    expect(finalized.result.status).toBe('PARTIAL');
    expect(finalized.result.reportText).toContain('PostgreSQL supports transactions.');
    expect(finalized.result.reportText).not.toContain('[999]');
    expect(finalized.result.reportText).not.toContain('example.invalid');
  });

  it('rejects numeric performance claims in advice while allowing pilot measurement conditions', () => {
    const evidence = [makeEvidence('ev-postgres', 'PostgreSQL docs', 'PostgreSQL supports transactions.')];
    const brief = { version: 1, packetHash: 'a'.repeat(64), goal: 'Choose a database', language: 'en' as const,
      focusQuestions: [], constraints: [] };
    const response = { facts: [{ claim: 'PostgreSQL supports transactions.', quote: 'PostgreSQL supports transactions', evidence: 1 }],
      advice: [
        { choice: 'PostgreSQL is 80% faster for this workload.', tradeoff: 'The operational model remains different.',
          when: 'When transaction guarantees matter.', nextStep: 'Run the pilot.', evidence: [1] },
        { choice: 'Pilot the workload with 100 clients.', tradeoff: 'The result will be specific to the workload.',
          when: 'When representative traffic is available.', nextStep: 'Measure p95 latency under 100 clients and below 200 ms.', evidence: [1] },
        { choice: 'PostgreSQL handles 1 million requests/sec.', tradeoff: 'Capacity depends on deployment details.',
          when: 'When throughput is a priority.', nextStep: 'Validate under representative load.', evidence: [1] },
        { choice: 'The hosted service costs $0.05/request.', tradeoff: 'Billing varies by usage.',
          when: 'When estimating operating costs.', nextStep: 'Measure actual usage.', evidence: [1] },
      ] };

    const finalized = finalizeResearchLiteReport({ brief, evidence, response, allowedPublisherKeys: ['postgresql-docs'],
      asOf: '2026-12-02T00:00:00.000Z', researchMode: 'TECH_DECISION' });

    expect(finalized.valid).toBe(true);
    if (!finalized.valid) return;
    expect(finalized.advice).toHaveLength(1);
    expect(finalized.advice[0]?.choice).toBe('Pilot the workload with 100 clients.');
    expect(finalized.result.reportText).not.toContain('80% faster');
    expect(finalized.result.reportText).toContain('Measure p95 latency under 100 clients and below 200 ms.');
  });

  it('screens Vietnamese numeric performance claims and allows a measurement condition', () => {
    const evidence = [makeEvidence('ev-postgres', 'PostgreSQL docs', 'PostgreSQL supports transactions.')];
    const brief = { version: 1, packetHash: 'a'.repeat(64), goal: 'Chọn cơ sở dữ liệu', language: 'vi' as const,
      focusQuestions: [], constraints: [] };
    const response = { facts: [{ claim: 'PostgreSQL hỗ trợ transactions.', quote: 'PostgreSQL supports transactions', evidence: 1 }],
      advice: [
        { choice: 'PostgreSQL nhanh hơn 80% cho workload này.', tradeoff: 'Mô hình vận hành vẫn khác nhau.',
          when: 'Khi cần bảo đảm giao dịch.', nextStep: 'Chạy thử nghiệm.', evidence: [1] },
        { choice: 'PostgreSQL xử lý 1 triệu yêu cầu/giây.', tradeoff: 'Năng lực phụ thuộc cách triển khai.',
          when: 'Khi cần thông lượng cao.', nextStep: 'Kiểm tra với tải đại diện.', evidence: [1] },
        { choice: 'Thử nghiệm workload với 100 client.', tradeoff: 'Kết quả phụ thuộc workload.',
          when: 'Khi có tải đại diện.', nextStep: 'Đo p95 dưới 200 ms với 100 client.', evidence: [1] },
      ] };

    const finalized = finalizeResearchLiteReport({ brief, evidence, response, allowedPublisherKeys: ['postgresql-docs'],
      asOf: '2026-12-02T00:00:00.000Z', researchMode: 'TECH_DECISION' });

    expect(finalized.valid).toBe(true);
    if (!finalized.valid) return;
    expect(finalized.advice).toHaveLength(1);
    expect(finalized.advice[0]?.choice).toBe('Thử nghiệm workload với 100 client.');
    expect(finalized.result.reportText).not.toContain('nhanh hơn 80%');
    expect(finalized.result.reportText).not.toContain('1 triệu yêu cầu/giây');
    expect(finalized.result.reportText).toContain('Đo p95 dưới 200 ms với 100 client.');
  });

  it('returns an honest no-source result when there is no synthesis response', () => {
    const brief = { version: 1, packetHash: 'a'.repeat(64), goal: 'Choose a database', language: 'en' as const,
      focusQuestions: [], constraints: [] };

    const finalized = finalizeResearchLiteReport({ brief, evidence: [], response: undefined,
      allowedPublisherKeys: ['postgresql-docs'], asOf: '2026-12-02T00:00:00.000Z', researchMode: 'TECH_DECISION' });

    expect(finalized.valid).toBe(true);
    if (!finalized.valid) return;
    expect(finalized.result.status).toBe('INSUFFICIENT_EVIDENCE');
    expect(finalized.result.reportText).toBe('No validated findings or evidence-linked advice were available.');
    expect(finalized.result.sources).toEqual([]);
    expect(finalized.result.findings).toEqual([]);
    expect(finalized.result.reportMeta?.provenanceMode).toBeUndefined();
  });

  it('does not accept a missing synthesis response when evidence was gathered', () => {
    const evidence = [makeEvidence('ev-postgres', 'PostgreSQL docs', 'PostgreSQL supports transactions.')];
    const brief = { version: 1, packetHash: 'a'.repeat(64), goal: 'Choose a database', language: 'en' as const,
      focusQuestions: [], constraints: [] };

    const finalized = finalizeResearchLiteReport({ brief, evidence, response: undefined,
      allowedPublisherKeys: ['postgresql-docs'], asOf: '2026-12-02T00:00:00.000Z', researchMode: 'TECH_DECISION' });

    expect(finalized).toEqual({ valid: false, code: 'RESEARCH_OUTPUT_INVALID' });
  });

  it('drops source-free model advice and remains insufficient without evidence', () => {
    const brief = { version: 1, packetHash: 'a'.repeat(64), goal: 'Choose a database', language: 'en' as const,
      focusQuestions: [], constraints: [] };
    const response = { facts: [], advice: [{ choice: 'Use PostgreSQL.', tradeoff: 'It is more reliable.',
      when: 'For important data.', nextStep: 'Adopt it.', evidence: [1] }] };

    const finalized = finalizeResearchLiteReport({ brief, evidence: [], response,
      allowedPublisherKeys: ['postgresql-docs'], asOf: '2026-12-02T00:00:00.000Z', researchMode: 'TECH_DECISION' });

    expect(finalized.valid).toBe(true);
    if (!finalized.valid) return;
    expect(finalized.result.status).toBe('INSUFFICIENT_EVIDENCE');
    expect(finalized.result.reportText).not.toContain('Use PostgreSQL');
    expect(finalized.result.reportText).not.toContain('[1]');
    expect(finalized.result.sources).toEqual([]);
  });

  it('withholds comparative advice when cited sources do not cover both compared options', () => {
    const evidence = [makeEvidence('ev-postgres', 'PostgreSQL docs', 'PostgreSQL supports transactions.')];
    const brief = { version: 1, packetHash: 'a'.repeat(64), goal: 'Compare PostgreSQL and MySQL', language: 'en' as const,
      targets: [{ targetId: 'postgres', name: 'PostgreSQL' }, { targetId: 'mysql', name: 'MySQL' }],
      focusQuestions: [], constraints: [] };
    const response = { facts: [{ claim: 'PostgreSQL supports transactions.', quote: 'PostgreSQL supports transactions', evidence: 1 }],
      advice: [{ choice: 'Choose PostgreSQL.', tradeoff: 'This is one option only.', when: 'When relational integrity matters.',
        nextStep: 'Test it.', evidence: [1] }] };

    const finalized = finalizeResearchLiteReport({ brief, evidence, response, allowedPublisherKeys: ['postgresql-docs'],
      sourceTargets: { 'ev-postgres': ['postgres'] }, asOf: '2026-12-02T00:00:00.000Z', researchMode: 'TECH_DECISION' });

    expect(finalized.valid).toBe(true);
    if (!finalized.valid) return;
    expect(finalized.advice).toHaveLength(0);
    expect(finalized.result.reportText).not.toContain('Choose PostgreSQL.');
    expect(finalized.result.limitations.join(' ')).toContain('Comparative advice was withheld');
  });

  it('localizes Vietnamese advice labels and keeps model citations numbered', () => {
    const evidence = [makeEvidence('ev-postgres', 'PostgreSQL docs', 'PostgreSQL supports transactions.')];
    const brief = { version: 1, packetHash: 'a'.repeat(64), goal: 'Chọn cơ sở dữ liệu', language: 'vi' as const,
      focusQuestions: [], constraints: [] };
    const response = { facts: [{ claim: 'PostgreSQL hỗ trợ transactions.', quote: 'PostgreSQL supports transactions', evidence: 1 }],
      advice: [{ choice: 'Thử nghiệm PostgreSQL.', tradeoff: 'Tăng trách nhiệm vận hành.', when: 'Khi cần toàn vẹn dữ liệu.',
        nextStep: 'Kiểm tra giao dịch đại diện.', evidence: [1] }] };

    const finalized = finalizeResearchLiteReport({ brief, evidence, response, allowedPublisherKeys: ['postgresql-docs'],
      asOf: '2026-12-02T00:00:00.000Z', researchMode: 'TECH_DECISION' });

    expect(finalized.valid).toBe(true);
    if (!finalized.valid) return;
    expect(finalized.result.reportText).toContain('nhận định suy luận');
    expect(finalized.result.reportText).toContain('Đánh đổi:');
    expect(finalized.result.reportText).toContain('Khi:');
    expect(finalized.result.reportText).toContain('Bước tiếp theo:');
    expect(finalized.result.reportText).toContain('Tài liệu làm cơ sở tư vấn: [1]');
  });

  it('rebuilds V6 publication integrity from accepted inputs and rejects a changed settled result', () => {
    const asOf = '2026-12-02T00:00:00.000Z';
    const acceptedBrief = researchLiteAcceptedBriefV1Schema.parse({ version: 1, packetHash: 'a'.repeat(64),
      goal: 'Choose PostgreSQL for transaction support', language: 'en', focusQuestions: ['What transaction guarantees are documented?'],
      constraints: [] });
    const evidence = [makeEvidence('ev-postgres', 'PostgreSQL docs', 'PostgreSQL supports transactions.')];
    const plan = buildResearchLitePlan(acceptedBrief, APPROVED_PUBLISHER_SCOPE_V2);
    const targetId = plan.brief?.targets?.[0]?.targetId;
    expect(targetId).toBeTruthy();
    const sourceTargets = { 'ev-postgres': [targetId!] };
    const response = { facts: [{ claim: 'PostgreSQL supports transactions.', quote: 'PostgreSQL supports transactions', evidence: 1 }], advice: [] };
    const finalized = finalizeResearchLiteReport({ brief: { ...acceptedBrief, targets: plan.brief!.targets }, evidence, response,
      allowedPublisherKeys: APPROVED_PUBLISHER_SCOPE_V2, asOf, researchMode: plan.researchMode, sourceTargets });
    expect(finalized.valid).toBe(true);
    if (!finalized.valid) return;

    const journal = createInitialLangGraphQualityJournalV2(1, asOf, 'deepseek', undefined, false, acceptedBrief);
    journal.plan = plan;
    journal.evidenceRefs = evidence;
    journal.resultCandidate = finalized.result;
    journal.quality!.sourceTargets = sourceTargets;
    journal.quality!.selectedAnchorIds = evidence.map(item => item.evidenceId);
    journal.quality!.settledResults = [{ stepId: 'report-synth', result: { researchLite: response }, provider: 'deepseek', model: 'deepseek-v4.1-flash' }];
    const reportText = finalized.result.reportText!;
    journal.quality!.drafts = [{ stepId: 'report-synth', hash: serviceBodyHash(reportText), score: 0, reportText }];
    const input = { taskStatus: 'PARTIAL', taskReason: 'SYNTHESIS_VALIDATION_PARTIAL', result: finalized.result,
      resultHash: serviceBodyHash(finalized.result), journal };

    expect(classifyResearchPublicationIntegrity(input)).toBe('VALID');
    expect(projectStructuredResearchReportForLearner(finalized.result)).toBe(finalized.result);

    journal.quality!.settledResults[0]!.result = { researchLite: { ...response,
      facts: [{ claim: 'PostgreSQL supports transactions [999].', quote: 'PostgreSQL supports transactions', evidence: 1 }] } };
    expect(classifyResearchPublicationIntegrity(input)).toBe('INVALID');
  });

  it('rebuilds an empty-evidence V6 result without inventing a settled synthesis step', () => {
    const asOf = '2026-12-02T00:00:00.000Z';
    const acceptedBrief = researchLiteAcceptedBriefV1Schema.parse({ version: 1, packetHash: 'a'.repeat(64),
      goal: 'Choose a database', language: 'en', focusQuestions: [], constraints: [] });
    const plan = buildResearchLitePlan(acceptedBrief, APPROVED_PUBLISHER_SCOPE_V2);
    const finalized = finalizeResearchLiteReport({ brief: { ...acceptedBrief, ...(plan.brief?.targets ? { targets: plan.brief.targets } : {}) },
      evidence: [], response: undefined, allowedPublisherKeys: APPROVED_PUBLISHER_SCOPE_V2, asOf, researchMode: plan.researchMode,
      sourceTargets: {} });
    expect(finalized.valid).toBe(true);
    if (!finalized.valid) return;

    const journal = createInitialLangGraphQualityJournalV2(1, asOf, 'deepseek', undefined, false, acceptedBrief);
    journal.plan = plan;
    journal.resultCandidate = finalized.result;
    journal.quality!.sourceTargets = {};
    journal.quality!.settledResults = [];
    journal.quality!.selectedAnchorIds = [];
    const reportText = finalized.result.reportText!;
    journal.quality!.drafts = [{ stepId: 'report-synth', hash: serviceBodyHash(reportText), score: 0, reportText }];

    expect(finalized.result.status).toBe('INSUFFICIENT_EVIDENCE');
    expect(finalized.result.reportMeta?.provenanceMode).toBeUndefined();
    expect(journal.quality!.settledResults).toEqual([]);
    expect(classifyResearchPublicationIntegrity({ taskStatus: 'PARTIAL', taskReason: 'INSUFFICIENT_EVIDENCE',
      result: finalized.result, resultHash: serviceBodyHash(finalized.result), journal })).toBe('VALID');
  });
});

describe('research quality coverage and context', () => {
  it('presents a structured report with verified coverage limits and keeps the canonical report intact', () => {
    const input = makeTextFinalizationInput();
    input.brief.language = 'vi';
    const unsafeAppendix = '## Limitations\n\n- Không có evidenceRefs nào gắn target-2.';
    const reportText = `## [backend-design] So sánh phương án\n\nPhân quyền tại dịch vụ sở hữu. [1]\n\n${unsafeAppendix}`;
    const result = {
      version: 1 as const, status: 'PARTIAL' as const, asOf: input.asOf, findings: [], sources: [], conflicts: [],
      reportText, summary: 'evidenceRefs target-2', limitations: ['Không có evidenceRefs nào gắn target-2.'],
      reportMeta: { finalizationVersion: 2 as const, generatedAt: input.asOf, researchMode: input.researchMode },
    };
    const canonicalHash = serviceBodyHash(result);
    const coverage = assessResearchGoalCoverage(input.brief, input.artifacts, input.evidence);
    const projected = projectStructuredResearchReportForLearner(result, input.brief, coverage);
    expect(projected.reportText).toBe('## So sánh phương án\n\nPhân quyền tại dịch vụ sở hữu. [1]');
    expect(projected.limitations).toEqual(['Chưa xác minh đủ căn cứ cho tiêu chí “Describe a second implementation tradeoff”.']);
    expect(projected.summary).toBe('Phân quyền tại dịch vụ sở hữu. [1]');
    expect(result.reportText).toContain(unsafeAppendix);
    expect(projected.reportMeta?.finalizationVersion).toBe(2);
    expect(serviceBodyHash(result)).toBe(canonicalHash);
  });

  it('renders structured analyses deterministically and attaches citations from validated claims', () => {
    const input = makeTextFinalizationInput();
    input.brief.targets = [{ targetId: 'node', name: 'Node.js' }];
    input.brief.queryPlan[0]!.targetId = 'node';
    input.goalContext.brief = input.brief;
    input.artifacts[0]!.claims[0]!.targetId = 'node';
    const result = finalizeResearchStructuredReport({
      ...input,
      sourceTargets: { 'ev-auth': ['node'] },
      reportSections: [{ goalId: 'backend-design', claimIds: ['claim-1'], analyses: [
        { criterionId: 'backend-design:criterion-1', claimIds: ['claim-1'], text: 'Authorization belongs in the owning service.' },
      ], recommendation: { claimIds: ['claim-1'], when: 'For protected resources', choice: 'Check at the owner',
        tradeoff: 'Adds a check at each boundary', nextStep: 'Add an ownership test.' } }],
    });

    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.result.status).toBe('PARTIAL');
    expect(result.result.reportMeta).toMatchObject({ finalizationVersion: 2, provenanceMode: 'PARTIAL_EVIDENCE' });
    expect(result.reportSections).toHaveLength(1);
    expect(result.result.reportText).toContain('Authorization belongs in the owning service. [1]');
    expect(result.result.reportText).toContain('Add an ownership test.');
    expect(result.result.sources.map(source => source.evidenceId)).toEqual(['ev-auth']);
  });

  it('drops a comparison analysis that cites claims from only one of its bound targets', () => {
    const input = makeTextFinalizationInput();
    input.brief.goals[0]!.answerCriteria = ['Compare Node.js and Spring Boot authorization'];
    input.brief.targets = [{ targetId: 'node', name: 'Node.js' }, { targetId: 'spring', name: 'Spring Boot' }];
    input.brief.queryPlan[0]!.targetId = 'node';
    input.brief.queryPlan.push({ queryId: 'query-spring', goalIds: ['backend-design'], query: 'Spring Boot authorization',
      publisherFamilies: ['postgresql-docs'], purpose: 'implementation', targetId: 'spring' });
    input.artifacts[0]!.claims[0]!.targetId = 'node';
    input.artifacts[0]!.goalAssessments![0]!.criteria = [{ criterionId: 'backend-design:criterion-1', state: 'ANSWERED',
      evidenceIds: ['ev-auth'], claimIds: ['claim-1'] }];
    input.goalContext.brief = input.brief;
    input.goalContext.goalPackets[0]!.criteria = [{ criterionId: 'backend-design:criterion-1',
      criterion: 'Compare Node.js and Spring Boot authorization', evidenceState: 'SUPPORTED' }];
    const result = finalizeResearchStructuredReport({
      ...input,
      sourceTargets: { 'ev-auth': ['node'] },
      reportSections: [{ goalId: 'backend-design', claimIds: ['claim-1'], analyses: [
        { criterionId: 'backend-design:criterion-1', claimIds: ['claim-1'], text: 'Node.js and Spring Boot have the same authorization model.' },
      ] }],
    });

    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.reportSections).toEqual([]);
    expect(result.result.reportText).not.toContain('have the same authorization model');
    expect(result.result.limitations).toContain('Validated evidence from every target was not available for a comparison.');
    expect(result.result.findings).toHaveLength(1);
    expect(result.result.status).toBe('PARTIAL');
  });

  it('rejects a text draft whose persisted hash does not match before deriving a report', () => {
    const input = makeTextFinalizationInput();
    const result = finalizeResearchTextReport({ ...input, draftHash: 'not-the-report-hash' });

    expect(result).toEqual({ valid: false, code: 'RESEARCH_OUTPUT_INVALID' });
  });

  it('publishes a supported subset as PARTIAL and numbers only cited evidence in stable evidence order', () => {
    const input = makeTextFinalizationInput();
    const result = finalizeResearchTextReport(input);

    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.result.status).toBe('PARTIAL');
    expect(result.result.reportMeta).toMatchObject({ finalizationVersion: 1, provenanceMode: 'PARTIAL_EVIDENCE' });
    expect(result.result.sources.map(source => source.evidenceId)).toEqual(['ev-auth']);
    expect(result.result.reportText).toContain('Check each owning service. [1]');
    expect(result.goalCoverage).toMatchObject([{ answerState: 'PARTIAL', missingCriteria: ['backend-design:criterion-2'] }]);
  });

  it('does not count citations inside code and makes unauthorized prose links inert', () => {
    const input = makeTextFinalizationInput();
    input.reportText = '# Research report\n\n## [backend-design] Authorization\n'
      + 'A code example uses `[ev-auth]` and `https://unsafe.example/path`. '
      + '[Unsafe link](https://unsafe.example/path) is not evidence.';
    input.draftHash = serviceBodyHash(input.reportText);
    const result = finalizeResearchTextReport(input);

    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.result.sources).toEqual([]);
    expect(result.result.reportMeta?.provenanceMode).toBe('MODEL_ONLY_ADVISORY');
    expect(result.result.reportText).toContain('Unsafe link (https:/unsafe.example/path)');
    expect(result.result.reportText).toContain('`https://unsafe.example/path`');
    expect(result.result.reportText).toContain('`[ev-auth]`');
  });

  it('keeps list-like code lines inside an open fenced block', () => {
    const text = ['```markdown', '- ```', '## [backend-design] Fake heading', '[ev-fake]', '```', '',
      '## [backend-design] Real section', 'Useful guidance [ev-auth].'].join('\n');
    const sections = splitQualityTextSections(text, new Set(['backend-design']));
    const prose = textWithoutMarkdownCode(text);
    const mapped = mapMarkdownProse(text, value => value.replaceAll('[ev-auth]', '[1]'));

    expect(sections?.sections.get('backend-design')).toContain('Real section');
    expect(sections?.sections.get('backend-design')).not.toContain('Fake heading');
    expect(prose).toContain('Useful guidance [ev-auth]');
    expect(prose).not.toContain('[ev-fake]');
    expect(mapped).toContain('[ev-fake]');
    expect(mapped).toContain('Useful guidance [1]');
  });

  it.each([
    '##\n[backend-design] Authorization\nUseful guidance.',
    '## backend-design\nAuthorization\nUseful guidance.',
  ])('rejects goal headings split across lines', text => {
    expect(splitQualityTextSections(text, new Set(['backend-design']))).toBeUndefined();
  });

  it('excludes four-space and tab-indented code blocks from citation parsing and numbering', () => {
    const text = ['## [backend-design] Authorization', 'Useful guidance [ev-auth].', '',
      '    ## [backend-design] Fake indented heading', '    [ev-fake-space]', '', '\t[ev-fake-tab]', '',
      '    > [ev-fake-indented-quote]', '',
      'Additional useful guidance.'].join('\n');
    const prose = textWithoutMarkdownCode(text);
    const mapped = mapMarkdownProse(text, value => value.replaceAll('[ev-auth]', '[1]').replaceAll('[ev-fake', '[renumbered-fake'));

    const sections = splitQualityTextSections(text, new Set(['backend-design']));
    expect(sections?.sections.size).toBe(1);
    expect(textWithoutMarkdownCode(sections?.sections.get('backend-design') ?? '')).not.toContain('Fake indented heading');
    expect(prose).toContain('[ev-auth]');
    expect(prose).not.toContain('[ev-fake-space]');
    expect(prose).not.toContain('[ev-fake-tab]');
    expect(prose).not.toContain('[ev-fake-indented-quote]');
    expect(mapped).toContain('[ev-fake-space]');
    expect(mapped).toContain('[ev-fake-tab]');
    expect(mapped).toContain('[ev-fake-indented-quote]');
    expect(mapped).toContain('Useful guidance [1]');
  });

  it.each([
    ['empty ATX heading', '`\n##\n[ev-fake-atx]`'],
    ['setext heading', '`\nSection heading\n---\n[ev-fake-setext]`'],
    ['thematic break', '`\n***\n[ev-fake-break]`'],
    ['spaced thematic break', '`\n- - -\n[ev-fake-spaced-break]`'],
    ['blockquote boundary', '`\n> [ev-fake-quote]`'],
    ['marker-only blockquote line', '> Open `\n>\n> [ev-fake-quote] close `'],
    ['list boundary', '`\n- [ev-fake-list]`'],
  ])('does not pair inline code across a %s', (_boundary, text) => {
    expect(textWithoutMarkdownCode(text)).toContain('[ev-fake');
  });

  it.each([
    ['lazy blockquote continuation', '> Start `\nlazy [ev-contained-quote]`'],
    ['lazy list continuation', '- Start `\nlazy [ev-contained-list]`'],
  ])('keeps inline code within a %s', (_case, text) => {
    expect(textWithoutMarkdownCode(text)).not.toContain('[ev-contained');
  });

  it('sanitizes links beside escaped backticks instead of treating them as code', () => {
    const text = '\\`[Unsafe](https://unsafe.example/path)\\`';

    expect(sanitizeResearchProseLinks(text, new Set())).toContain('https:/unsafe.example/path');
  });

  it('does not hide citations or links across a marker-only blockquote line', () => {
    const text = '> Open `\n>\n> [Unsafe](https://unsafe.example/path) [ev-auth] close `';

    expect(textWithoutMarkdownCode(text)).toContain('[ev-auth]');
    expect(sanitizeResearchProseLinks(text, new Set())).toContain('https:/unsafe.example/path');
  });

  it('preserves a valid near-limit body when deterministic limitations do not fit', () => {
    const input = makeTextFinalizationInput();
    input.reportText = `# Research report\n\n## [backend-design] Authorization\n${'Useful engineering guidance. '.repeat(1_650)}[ev-auth]`;
    input.draftHash = serviceBodyHash(input.reportText);
    expect(input.reportText.length).toBeLessThanOrEqual(48_000);
    const result = finalizeResearchTextReport(input);

    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.result.reportText.length).toBeLessThanOrEqual(48_000);
    expect(result.result.reportText).toContain('Useful engineering guidance.');
    expect(result.result.limitations.length).toBeGreaterThan(0);
  });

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
