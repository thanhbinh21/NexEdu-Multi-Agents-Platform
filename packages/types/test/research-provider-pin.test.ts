import { expect, it } from 'vitest';
import {
  RESEARCH_GRAPH_V2_BOUNDS,
  RESEARCH_QUALITY_BOUNDS_V1,
  RESEARCH_QUALITY_BOUNDS_V3,
  RESEARCH_QUALITY_BOUNDS_V6,
  researchBackupClaimSchema,
  researchBriefV1Schema,
  researchExecutionJournalV2Schema,
  researchObservationV1Schema,
  researchPlanV2Schema,
  researchPlanV2QualityWriterSchema,
  researchToolActionV1Schema,
  researchStepIntentV2Schema,
  researchResultV1Schema,
  startResearchInputV1Schema,
} from '../src/learning-research.js';

function makeQualityBrief() {
  const goals = Array.from({ length: 8 }, (_, index) => ({
    goalId: `goal-${index + 1}`,
    question: `Research goal ${index + 1}`,
    priority: index < 4 ? 'CORE' : 'SUPPORTING',
    answerCriteria: [`Explain the decision for goal ${index + 1}`],
    evidenceNeeds: [`Official documentation for goal ${index + 1}`],
    deliverableIds: [`deliverable-${index + 1}`],
  }));
  return {
    version: 1,
    objective: 'Prepare an app implementation research brief',
    audience: 'A small engineering team',
    language: 'en',
    scope: 'A practical implementation plan',
    exclusions: [],
    assumptions: [{ id: 'assumption-1', text: 'The product is a web app', basis: 'INFERRED' }],
    deliverables: goals.map((goal) => ({ deliverableId: goal.deliverableIds[0], title: `Output for ${goal.goalId}` })),
    goals,
    queryPlan: Array.from({ length: 12 }, (_, index) => ({
      queryId: `query-${index + 1}`,
      goalIds: [`goal-${(index % 8) + 1}`],
      query: `technical query ${index + 1}`,
      publisherFamilies: ['postgresql-docs'],
      purpose: 'implementation',
    })),
  };
}

it('accepts a natural research request and preserves mixed report requirements without a mode', () => {
  const input = startResearchInputV1Schema.parse({ requestId: '11111111-1111-4111-8111-111111111111',
    goal: 'Compare storage, design the application and recommend learning skills', additionalContext: 'Two developers, six weeks',
    consent: { accepted: true, profileVersion: 'research-v1', termsVersion: 'research-v1' } });
  expect(input.researchMode).toBeUndefined();
  expect(input.additionalContext).toBe('Two developers, six weeks');
  const plan = researchPlanV2Schema.parse({ version: 2, researchMode: 'GENERAL_RESEARCH',
    outputProfile: { includeArchitectureBlueprint: true, includeComparisonMatrix: true, includeSkillLinks: true },
    subQuestions: [{ questionId: 'q1', question: 'Which database?', desiredEvidenceKind: 'COMPARISON' }],
    queries: ['storage comparison'], publisherFamilies: ['postgresql-docs'] });
  expect(plan.outputProfile).toEqual({ includeArchitectureBlueprint: true, includeComparisonMatrix: true, includeSkillLinks: true });
  expect(startResearchInputV1Schema.safeParse({ ...input, additionalContext: 'x'.repeat(2001) }).success).toBe(false);
  for (const field of ['qualityVersion', 'boundsVersion', 'quality']) {
    expect(startResearchInputV1Schema.safeParse({ ...input, [field]: 1 }).success).toBe(false);
  }
});

it('persists a portable DeepSeek research intent while rejecting unknown providers', () => {
  const intent = { requestId: '11111111-1111-4111-8111-111111111111', stepId: 'plan-1', phase: 'PLAN', logicalRevision: 1,
    attemptOrdinal: 1, basisHash: 'a'.repeat(64), taskWorkflowEpoch: 1, resourceRevision: 1,
    asOf: '2026-11-28T00:00:00Z', effectiveDeadlineAt: '2026-11-28T00:01:00Z', inputHash: 'b'.repeat(64),
    sourcePolicyVersion: 'research-v2', providerPin: 'deepseek' };
  expect(researchStepIntentV2Schema.parse(intent).providerPin).toBe('deepseek');
  expect(researchStepIntentV2Schema.parse({ ...intent, qualityVersion: 1 }).qualityVersion).toBe(1);
  expect(researchStepIntentV2Schema.safeParse({ ...intent, qualityVersion: 2 }).success).toBe(false);
  expect(researchStepIntentV2Schema.safeParse({ ...intent, providerPin: 'unknown-gateway' }).success).toBe(false);
});

it('preserves portable DeepSeek backup provenance and historical claims', () => {
  const claim = { version: 1, fromInferenceEpoch: 1, toInferenceEpoch: 2,
    sourceRequestId: '11111111-1111-4111-8111-111111111111', backupRootRequestId: '22222222-2222-4222-8222-222222222222',
    provider: 'deepseek', reasonCode: 'PROVIDER_UNAVAILABLE', state: 'CLAIMED', claimedAt: '2026-11-28T00:00:00Z' };
  for (const provider of ['deepseek', 'groq', 'openrouter']) {
    expect(researchBackupClaimSchema.parse({ ...claim, provider }).provider).toBe(provider);
  }
  expect(researchBackupClaimSchema.safeParse({ ...claim, provider: 'unknown-gateway' }).success).toBe(false);
});

it('validates an eight-goal brief and keeps each goal mapped through the query and question readers', () => {
  const brief = makeQualityBrief();
  expect(researchBriefV1Schema.safeParse(brief).success).toBe(true);
  expect(researchBriefV1Schema.safeParse({ ...brief, queryPlan: [{ ...brief.queryPlan[0], goalIds: ['missing-goal'] }] }).success).toBe(false);
  expect(researchBriefV1Schema.safeParse({ ...brief, goals: [{ ...brief.goals[0], deliverableIds: ['missing-deliverable'] }, ...brief.goals.slice(1)] }).success).toBe(false);

  const rawPlan = {
    version: 2,
    researchMode: 'GENERAL_RESEARCH',
    outputProfile: { includeArchitectureBlueprint: true, includeComparisonMatrix: true, includeSkillLinks: false },
    subQuestions: brief.goals.map((goal) => ({ questionId: goal.goalId, question: goal.question, desiredEvidenceKind: 'MANUAL' })),
    queries: brief.queryPlan.map(({ query }) => query),
    publisherFamilies: ['postgresql-docs'],
    initialActions: [],
    clarificationNeeded: false,
    brief,
  };
  expect(researchPlanV2Schema.safeParse(rawPlan).success).toBe(true);
  const parsedPlan = researchPlanV2QualityWriterSchema.safeParse(rawPlan);
  expect(parsedPlan.success).toBe(true);
  if (parsedPlan.success) {
    expect(parsedPlan.data.brief.goals).toHaveLength(8);
    expect(parsedPlan.data.queries).toHaveLength(12);
    expect(parsedPlan.data.subQuestions.map(({ questionId }) => questionId)).toEqual(
      parsedPlan.data.brief.goals.map(({ goalId }) => goalId),
    );
  }
  expect(researchPlanV2QualityWriterSchema.safeParse({ ...rawPlan, subQuestions: rawPlan.subQuestions.slice(1) }).success).toBe(false);
  expect(researchPlanV2QualityWriterSchema.safeParse({ ...rawPlan, outputProfile: undefined }).success).toBe(false);
  expect(researchPlanV2QualityWriterSchema.safeParse({ ...rawPlan,
    queries: [...rawPlan.queries.slice(1), rawPlan.queries[0]],
  }).success).toBe(false);
  expect(researchPlanV2QualityWriterSchema.safeParse({ ...rawPlan,
    queries: [...rawPlan.queries, 'unmapped extra query'],
  }).success).toBe(false);
  expect(researchPlanV2QualityWriterSchema.safeParse({ ...rawPlan, clarificationNeeded: true,
    clarificationPrompt: 'What should this research focus on?', brief: undefined,
  }).success).toBe(true);
  expect(researchPlanV2QualityWriterSchema.safeParse({ ...rawPlan, clarificationNeeded: true,
    clarificationPrompt: 'What should this research focus on?', brief: undefined, outputProfile: undefined,
  }).success).toBe(false);

  expect(researchObservationV1Schema.parse({
    evidenceIds: [], supportedQuestionIds: rawPlan.subQuestions.map(({ questionId }) => questionId),
    missingQuestionIds: [], conflicts: [], catalogStatus: 'NOT_REQUESTED', availableCandidateIds: [],
    remainingCalls: 0, remainingIndexGets: 0, remainingSourceGets: 0,
  }).supportedQuestionIds).toHaveLength(8);
  expect(researchToolActionV1Schema.safeParse({ kind: 'READ_CATALOG', query: 'web architecture',
    questionIds: ['q1', 'q2', 'q3', 'q4', 'q5'] }).success).toBe(false);
  expect(RESEARCH_QUALITY_BOUNDS_V1.boundsVersion).toBe('research-quality-bounds-v1');
  expect(RESEARCH_GRAPH_V2_BOUNDS.boundsVersion).toBe('research-graph-bounds-v2');
  expect(researchExecutionJournalV2Schema.safeParse({ version: 2, engine: 'LANGGRAPH_V2',
    boundsVersion: RESEARCH_QUALITY_BOUNDS_V1.boundsVersion, qualityVersion: 1,
    quality: { bounds: RESEARCH_QUALITY_BOUNDS_V1, brief }, plan: rawPlan,
    asOf: '2026-11-30T00:00:00Z', steps: { synth: { stepId: 'synth', phase: 'SYNTH', status: 'PENDING',
      basisHash: 'a'.repeat(64), questionIds: brief.goals.map(g => g.goalId) } },
  }).success).toBe(true);
});

it('reads legacy V2 journals and validates an opt-in quality snapshot without accepting unknown versions', () => {
  const legacy = {
    version: 2,
    engine: 'LANGGRAPH_V2',
    boundsVersion: RESEARCH_GRAPH_V2_BOUNDS.boundsVersion,
    asOf: '2026-11-30T00:00:00Z',
  };
  expect(researchExecutionJournalV2Schema.parse(legacy).qualityVersion).toBeUndefined();

  const quality = {
    ...legacy,
    boundsVersion: RESEARCH_QUALITY_BOUNDS_V1.boundsVersion,
    qualityVersion: 1,
    quality: { bounds: RESEARCH_QUALITY_BOUNDS_V1 },
  };
  expect(researchExecutionJournalV2Schema.parse(quality)).toMatchObject({ qualityVersion: 1, quality: { bounds: RESEARCH_QUALITY_BOUNDS_V1 } });
  expect(researchExecutionJournalV2Schema.safeParse({ ...quality, qualityVersion: 2 }).success).toBe(false);
  expect(researchExecutionJournalV2Schema.safeParse({ ...quality, quality: { ...quality.quality,
    goalCoverage: [], drafts: [], settledResults: [], refinementsUsed: 0, repairsUsed: 0, searchedQueryIds: [],
  } }).success).toBe(true);
  expect(researchExecutionJournalV2Schema.safeParse({ ...quality, boundsVersion: 'unknown-quality-bounds' }).success).toBe(false);
  expect(researchExecutionJournalV2Schema.safeParse({ ...quality, quality: { bounds: { ...RESEARCH_QUALITY_BOUNDS_V1, maxGoals: 7 } } }).success).toBe(false);
});

it('pairs the V4 bounds, finalization marker, and text content version while leaving V3 historical', () => {
  const v4Bounds = { ...RESEARCH_QUALITY_BOUNDS_V3, boundsVersion: 'research-quality-bounds-v4', maxRefinements: 0 };
  const journal = {
    version: 2,
    engine: 'LANGGRAPH_V2',
    boundsVersion: v4Bounds.boundsVersion,
    qualityVersion: 1,
    quality: { bounds: v4Bounds, finalizationVersion: 1, contentVersion: 1 },
    asOf: '2026-12-01T00:00:00Z',
  };

  expect(researchExecutionJournalV2Schema.safeParse(journal).success).toBe(true);
  expect(researchExecutionJournalV2Schema.safeParse({ ...journal,
    quality: { ...journal.quality, finalizationVersion: undefined },
  }).success).toBe(false);
  expect(researchExecutionJournalV2Schema.safeParse({ ...journal,
    quality: { ...journal.quality, contentVersion: undefined },
  }).success).toBe(false);
  expect(researchExecutionJournalV2Schema.safeParse({ ...journal,
    quality: { ...journal.quality, refinementsUsed: 1 },
  }).success).toBe(false);
  expect(researchExecutionJournalV2Schema.safeParse({ ...journal,
    quality: { ...journal.quality, review: { stepId: 'report-review', reportHash: 'c'.repeat(64), result: {
      version: 1, action: 'ACCEPT', criteria: [], unsupportedAssertionIds: [], issues: [], researchGaps: [],
    } } },
  }).success).toBe(false);
  expect(researchExecutionJournalV2Schema.safeParse({ ...journal,
    boundsVersion: RESEARCH_QUALITY_BOUNDS_V3.boundsVersion,
    quality: { ...journal.quality, bounds: RESEARCH_QUALITY_BOUNDS_V3 },
  }).success).toBe(false);
  expect(researchExecutionJournalV2Schema.safeParse({
    ...journal,
    boundsVersion: RESEARCH_QUALITY_BOUNDS_V3.boundsVersion,
    quality: { bounds: RESEARCH_QUALITY_BOUNDS_V3, contentVersion: 1 },
  }).success).toBe(true);

  const intent = { requestId: '11111111-1111-4111-8111-111111111111', stepId: 'report-synth', phase: 'SYNTH',
    logicalRevision: 1, attemptOrdinal: 1, basisHash: 'a'.repeat(64), taskWorkflowEpoch: 1, resourceRevision: 1,
    asOf: '2026-12-01T00:00:00Z', effectiveDeadlineAt: '2026-12-01T00:01:00Z', inputHash: 'b'.repeat(64),
    sourcePolicyVersion: 'research-v2', qualityVersion: 1, contentVersion: 1, finalizationVersion: 1 };
  expect(researchStepIntentV2Schema.safeParse(intent).success).toBe(true);
  expect(researchStepIntentV2Schema.safeParse({ ...intent, finalizationVersion: 4 }).success).toBe(false);
  expect(researchStepIntentV2Schema.safeParse({ ...intent, contentVersion: undefined }).success).toBe(false);

  const result = { version: 1, status: 'PARTIAL', summary: 'Evidence-limited report.', reportText: '# Report',
    findings: [], sources: [], conflicts: [], limitations: [], asOf: '2026-12-01T00:00:00Z',
    reportMeta: { researchMode: 'GENERAL_RESEARCH', generatedAt: '2026-12-01T00:00:00Z', finalizationVersion: 1 } };
  expect(researchResultV1Schema.safeParse(result).success).toBe(true);
  expect(researchResultV1Schema.safeParse({ ...result,
    reportMeta: { ...result.reportMeta, finalizationVersion: 4 },
  }).success).toBe(false);
});

it('uses a new immutable marker for tightened V6 bounds while decoding the already-persisted V6 snapshot', () => {
  expect(RESEARCH_QUALITY_BOUNDS_V6.boundsVersion).toBe('research-quality-bounds-v6-lite-r1');
  const acceptedBrief = { version: 1, packetHash: 'a'.repeat(64), goal: 'Research Node.js context propagation',
    language: 'en', focusQuestions: ['When should context be propagated?'], constraints: [] };
  const legacyV6 = { ...RESEARCH_QUALITY_BOUNDS_V6, boundsVersion: 'research-quality-bounds-v6-lite',
    hardDeadlineMs: 300_000, maxOutputTokens: 3_000, maxIndexGets: 8, synthOutputTokens: 1_800, synthTimeoutMs: 90_000 };
  const journal = { version: 2, engine: 'LANGGRAPH_V2', boundsVersion: legacyV6.boundsVersion, qualityVersion: 1,
    quality: { bounds: legacyV6, contentVersion: 1, finalizationVersion: 3, researchLiteBrief: acceptedBrief },
    taskWorkflowEpoch: 1, cursor: 'PLAN', logicalStepOrdinal: 0, asOf: '2026-12-02T00:00:00.000Z' };

  expect(researchExecutionJournalV2Schema.safeParse(journal).success).toBe(true);
  expect(researchExecutionJournalV2Schema.safeParse({ ...journal, quality: { ...journal.quality,
    bounds: { ...legacyV6, maxIndexGets: 6 },
  } }).success).toBe(false);
});
