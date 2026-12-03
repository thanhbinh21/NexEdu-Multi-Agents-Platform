import { describe, expect, it } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  RESEARCH_GRAPH_V2_BOUNDS,
  RESEARCH_QUALITY_BOUNDS_V1,
  RESEARCH_QUALITY_BOUNDS_V2,
  RESEARCH_QUALITY_BOUNDS_V3,
  RESEARCH_QUALITY_BOUNDS_V4,
  RESEARCH_QUALITY_BOUNDS_V5,
  RESEARCH_QUALITY_BOUNDS_V7,
  researchExecutionJournalV2Schema,
  researchResultV1Schema,
} from '@lms/types';
import {
  getResearchFinalizationSuffixReserve,
  assertResearchQualityJournalSize,
  compactResearchQualityJournalForPersistence,
  ResearchExecutionBoundsError,
  ResearchQualityJournalSizeError,
  resolveResearchExecutionBounds,
} from '../../src/learning-research/research-execution-bounds.js';

function makeJournal(quality: boolean | typeof RESEARCH_QUALITY_BOUNDS_V1 | typeof RESEARCH_QUALITY_BOUNDS_V2
  | typeof RESEARCH_QUALITY_BOUNDS_V3 | typeof RESEARCH_QUALITY_BOUNDS_V4 = false) {
  const qualityBounds = quality === true ? RESEARCH_QUALITY_BOUNDS_V1 : quality || undefined;
  const finalizationV4 = qualityBounds?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V4.boundsVersion;
  return researchExecutionJournalV2Schema.parse({
    version: 2,
    engine: 'LANGGRAPH_V2',
    boundsVersion: qualityBounds?.boundsVersion ?? RESEARCH_GRAPH_V2_BOUNDS.boundsVersion,
    ...(qualityBounds ? { qualityVersion: 1, quality: { bounds: qualityBounds,
      ...(finalizationV4 ? { contentVersion: 1, finalizationVersion: 1 } : {}) } } : {}),
    taskWorkflowEpoch: 1,
    cursor: 'PLAN',
    logicalStepOrdinal: 0,
    asOf: '2026-11-30T00:00:00.000Z',
  });
}

function makeLargeReportDocument(suffix = '') {
  const assertions = Array.from({ length: 12 }, (_, index) => ({
    assertionId: `assumption-${index + 1}`,
    text: `Assumption ${index + 1}${suffix}: ${'x'.repeat(3_400)}`,
    goalIds: ['g1'],
    kind: 'ASSUMPTION' as const,
    assumptionId: `assumption-${index + 1}`,
    basis: 'INFERRED' as const,
  }));
  return {
    version: 1 as const,
    language: 'en' as const,
    title: `Quality report${suffix}`,
    summary: 's'.repeat(4_000),
    summaryAssertionIds: ['assumption-1'],
    disposition: 'REPORT' as const,
    sections: [{ sectionId: 'overview', title: 'Overview', goalIds: ['g1'], blocks: [
      { kind: 'PARAGRAPH' as const, text: 'Summary paragraph.', assertionIds: ['assumption-1'] },
    ] }],
    assertions,
    assumptions: assertions.map(({ assumptionId }) => assumptionId),
    materialLimitations: [],
  };
}

it('retains all settled-analysis dependency ids in the legacy synthesis checkpoint', () => {
  const journal = makeJournal(RESEARCH_QUALITY_BOUNDS_V4);
  const dependencies = Array.from({ length: 13 }, (_, index) => `analyze-${index + 1}`);
  journal.steps['report-synth'] = {
    stepId: 'report-synth', phase: 'SYNTH', dependencyIds: dependencies, status: 'CLAIMED',
    logicalRevision: 1, basisHash: 'a'.repeat(64), attemptIds: [],
  };
  expect(compactResearchQualityJournalForPersistence(journal).journal.steps['report-synth']?.dependencyIds).toEqual(dependencies);
  journal.steps['report-synth']!.dependencyIds = Array.from({ length: 25 }, (_, index) => `analyze-${index + 1}`);
  expect(() => compactResearchQualityJournalForPersistence(journal)).toThrow(ResearchExecutionBoundsError);
});

it('binds the demo profile to its hard limits and reserves only the final synthesis', () => {
  const journal = makeJournal(RESEARCH_QUALITY_BOUNDS_V4);
  const demo = { ...journal, boundsVersion: RESEARCH_QUALITY_BOUNDS_V5.boundsVersion,
    quality: { ...journal.quality!, bounds: RESEARCH_QUALITY_BOUNDS_V5, finalizationVersion: 2 } };
  expect(resolveResearchExecutionBounds(demo as typeof journal)).toMatchObject({
    maxGenerateCalls: 4, maxSourceGets: 10, maxIndexGets: 6, maxSources: 8,
  });
  expect(getResearchFinalizationSuffixReserve({}, RESEARCH_QUALITY_BOUNDS_V5)).toMatchObject({
    generateCalls: 1, inputTokens: 12_000, outputTokens: 4_000,
  });
  expect(getResearchFinalizationSuffixReserve({ synthesisCompleted: true }, RESEARCH_QUALITY_BOUNDS_V5).generateCalls).toBe(0);
});

function makeOversizedQualityJournal() {
  const journal = makeJournal(true);
  const oldDraft = makeLargeReportDocument();
  const newDraft = makeLargeReportDocument(' newer');
  const oldHash = serviceBodyHash(oldDraft);
  const newHash = serviceBodyHash(newDraft);
  journal.quality!.drafts = [
    { stepId: 'report-synth', hash: oldHash, score: 10, document: oldDraft as any },
    { stepId: 'report-refine-2', hash: newHash, score: 99, document: newDraft as any },
  ];
  journal.quality!.review = { stepId: 'report-review-1', reportHash: oldHash, result: {
    version: 1, action: 'ACCEPT', criteria: [{ goalId: 'g1', criterionId: 'g1:criterion-1', verdict: 'ANSWERED', assertionIds: ['assumption-1'] }],
    unsupportedAssertionIds: [], issues: [], researchGaps: [],
  } };
  journal.quality!.settledResults = [
    { stepId: 'report-synth', result: { document: oldDraft as any }, provider: 'deepseek', model: 'deepseek-model' },
    { stepId: 'report-refine-2', result: { document: newDraft as any }, provider: 'deepseek', model: 'deepseek-model' },
  ];
  journal.quality!.selectedAnchorIds = ['ev-1'];
  journal.actionHistory = ['x'.repeat(900_000)];
  journal.evidenceRefs = [{ evidenceId: 'ev-1', sourceKind: 'NEXEDU_PUBLIC', publisherKey: 'nexedu-public-catalog',
    normalizedUrl: '/roadmaps/application-design', entityId: 'roadmap-1', title: 'Application design roadmap',
    locator: 'section 1', retrievedAt: '2026-11-30T00:00:00Z', contentHash: 'd'.repeat(64),
    rightsRef: 'NEXEDU_PUBLIC_CATALOG', excerpt: 'Authorized source excerpt.' }];
  journal.artifacts['analyze-g1'] = { stepId: 'analyze-g1', phase: 'ANALYZE', basisHash: 'e'.repeat(64),
    questionIds: ['g1'], claims: [], coverage: { g1: 'INSUFFICIENT' }, limitations: [], validatedAt: '2026-11-30T00:00:00Z' };
  journal.metrics.grossInputTokens = 12_345;
  journal.metrics.grossOutputTokens = 6_789;
  journal.steps['preserve-intent'] = { stepId: 'preserve-intent', phase: 'SYNTH', dependencyIds: [], status: 'BLOCKED_UNKNOWN',
    logicalRevision: 1, basisHash: 'c'.repeat(64), attemptIds: [] };
  return { journal, oldHash, newHash };
}

describe('Research V2 execution bounds', () => {
  it('keeps legacy jobs at their original ceilings and resolves the literal quality snapshot', () => {
    expect(resolveResearchExecutionBounds(makeJournal())).toMatchObject({
      boundsVersion: 'research-graph-bounds-v2', hardDeadlineMs: 900_000,
      maxPhysicalCalls: 20, maxInputTokens: 96_000, maxOutputTokens: 28_000,
    });
    expect(resolveResearchExecutionBounds(makeJournal(true))).toMatchObject({
      boundsVersion: 'research-quality-bounds-v1', hardDeadlineMs: 1_200_000,
      maxPhysicalCalls: 32, maxLogicalSteps: 24, maxInputTokens: 512_000, maxOutputTokens: 128_000,
      planOutputTokens: 3_000, synthOutputTokens: 12_000, maxPackedInputTokens: 48_000,
    });
    expect(resolveResearchExecutionBounds(makeJournal(RESEARCH_QUALITY_BOUNDS_V2))).toMatchObject({
      boundsVersion: 'research-quality-bounds-v2', hardDeadlineMs: 1_200_000,
      maxPhysicalCalls: 32, maxLogicalSteps: 24, maxInputTokens: 512_000, maxOutputTokens: 128_000,
      planOutputTokens: 8_000, planTimeoutMs: 180_000, reviewOutputTokens: 6_000, reviewTimeoutMs: 120_000,
      maxPackedInputTokens: 48_000, synthTimeoutMs: 90_000,
    });
    expect(researchExecutionJournalV2Schema.safeParse(makeJournal(RESEARCH_QUALITY_BOUNDS_V2)).success).toBe(true);
    expect(resolveResearchExecutionBounds(makeJournal(RESEARCH_QUALITY_BOUNDS_V3))).toMatchObject({
      boundsVersion: 'research-quality-bounds-v3', hardDeadlineMs: 1_800_000,
      maxPhysicalCalls: 32, maxLogicalSteps: 24, maxInputTokens: 768_000, maxOutputTokens: 128_000,
      maxPackedInputTokens: 72_000, planOutputTokens: 8_000, planTimeoutMs: 180_000,
      reviewOutputTokens: 6_000, reviewTimeoutMs: 120_000, synthTimeoutMs: 180_000,
    });
    expect(researchExecutionJournalV2Schema.safeParse(makeJournal(RESEARCH_QUALITY_BOUNDS_V3)).success).toBe(true);
  });

  it('fails closed for unknown markers, mismatched versions, and changed quality snapshot limits', () => {
    expect(() => resolveResearchExecutionBounds({ ...makeJournal(), qualityVersion: 2 } as any))
      .toThrow(ResearchExecutionBoundsError);
    expect(() => resolveResearchExecutionBounds({ ...makeJournal(true), boundsVersion: 'future-quality-v2' } as any))
      .toThrow(ResearchExecutionBoundsError);
    const changedSnapshot = { ...makeJournal(true), quality: { bounds: { ...RESEARCH_QUALITY_BOUNDS_V1, maxGoals: 7 } } };
    expect(() => resolveResearchExecutionBounds(changedSnapshot as any)).toThrow(ResearchExecutionBoundsError);
    const mismatchedSnapshot = { ...makeJournal(RESEARCH_QUALITY_BOUNDS_V2), boundsVersion: RESEARCH_QUALITY_BOUNDS_V1.boundsVersion };
    expect(() => resolveResearchExecutionBounds(mismatchedSnapshot as any)).toThrow(ResearchExecutionBoundsError);
    const changedV2Snapshot = { ...makeJournal(RESEARCH_QUALITY_BOUNDS_V2), quality: { bounds: { ...RESEARCH_QUALITY_BOUNDS_V2, reviewOutputTokens: 7_000 } } };
    expect(() => resolveResearchExecutionBounds(changedV2Snapshot as any)).toThrow(ResearchExecutionBoundsError);
    const mismatchedV3Snapshot = { ...makeJournal(RESEARCH_QUALITY_BOUNDS_V3), boundsVersion: RESEARCH_QUALITY_BOUNDS_V2.boundsVersion };
    expect(() => resolveResearchExecutionBounds(mismatchedV3Snapshot as any)).toThrow(ResearchExecutionBoundsError);
    const changedV3Snapshot = { ...makeJournal(RESEARCH_QUALITY_BOUNDS_V3), quality: { bounds: { ...RESEARCH_QUALITY_BOUNDS_V3, maxPackedInputTokens: 72_001 } } };
    expect(() => resolveResearchExecutionBounds(changedV3Snapshot as any)).toThrow(ResearchExecutionBoundsError);
  });

  it('reserves synthesis, initial and post-refinement reviews, repairs, and adapter COUNT phases', () => {
    expect(getResearchFinalizationSuffixReserve({}, RESEARCH_QUALITY_BOUNDS_V1)).toEqual({ physicalCalls: 7, generateCalls: 7, countCalls: 0,
      logicalSteps: 7, inputTokens: 336_000, outputTokens: 54_000, callTimeMs: 540_000, checkpointMarginMs: 30_000 });
    expect(getResearchFinalizationSuffixReserve({ requiresCount: true }, RESEARCH_QUALITY_BOUNDS_V1)).toEqual({ physicalCalls: 14, generateCalls: 7,
      countCalls: 7, logicalSteps: 7, inputTokens: 336_000, outputTokens: 54_000, callTimeMs: 540_000,
      checkpointMarginMs: 30_000 });
    expect(getResearchFinalizationSuffixReserve({}, RESEARCH_QUALITY_BOUNDS_V2)).toEqual({ physicalCalls: 7, generateCalls: 7, countCalls: 0,
      logicalSteps: 7, inputTokens: 336_000, outputTokens: 66_000, callTimeMs: 720_000, checkpointMarginMs: 30_000 });
    expect(getResearchFinalizationSuffixReserve({ requiresCount: true }, RESEARCH_QUALITY_BOUNDS_V2)).toEqual({ physicalCalls: 14, generateCalls: 7,
      countCalls: 7, logicalSteps: 7, inputTokens: 336_000, outputTokens: 66_000, callTimeMs: 720_000,
      checkpointMarginMs: 30_000 });
    expect(getResearchFinalizationSuffixReserve()).toEqual({ physicalCalls: 7, generateCalls: 7, countCalls: 0,
      logicalSteps: 7, inputTokens: 504_000, outputTokens: 66_000, callTimeMs: 1_080_000, checkpointMarginMs: 30_000 });
    expect(getResearchFinalizationSuffixReserve({ requiresCount: true })).toEqual({ physicalCalls: 14, generateCalls: 7,
      countCalls: 7, logicalSteps: 7, inputTokens: 504_000, outputTokens: 66_000, callTimeMs: 1_080_000,
      checkpointMarginMs: 30_000 });
  });

  it('reserves only synthesis plus the one conditional technical repair for V4', () => {
    const v4Bounds = { ...RESEARCH_QUALITY_BOUNDS_V3, boundsVersion: 'research-quality-bounds-v4', maxRefinements: 0 };
    const journal = {
      version: 2,
      engine: 'LANGGRAPH_V2',
      boundsVersion: v4Bounds.boundsVersion,
      qualityVersion: 1,
      quality: { bounds: v4Bounds, finalizationVersion: 1, contentVersion: 1 },
      asOf: '2026-12-01T00:00:00.000Z',
    };

    expect(resolveResearchExecutionBounds(journal as any)).toEqual(v4Bounds);
    expect(getResearchFinalizationSuffixReserve({}, v4Bounds as any)).toEqual({
      physicalCalls: 2, generateCalls: 2, countCalls: 0, logicalSteps: 2,
      inputTokens: 144_000, outputTokens: 24_000, callTimeMs: 360_000, checkpointMarginMs: 30_000,
    });
    expect(getResearchFinalizationSuffixReserve({ requiresCount: true }, v4Bounds as any)).toEqual({
      physicalCalls: 4, generateCalls: 2, countCalls: 2, logicalSteps: 2,
      inputTokens: 144_000, outputTokens: 24_000, callTimeMs: 360_000, checkpointMarginMs: 30_000,
    });
    expect(getResearchFinalizationSuffixReserve({ synthesisCompleted: true }, v4Bounds as any)).toMatchObject({
      physicalCalls: 1, generateCalls: 1, callTimeMs: 180_000, checkpointMarginMs: 30_000,
    });
  });

  it('subtracts completed suffix work and rejects counters outside the pinned maximum', () => {
    expect(getResearchFinalizationSuffixReserve({ synthesisCompleted: true, reviewCompleted: true,
      refinementsUsed: 1, postRefinementReviewsUsed: 1, repairsUsed: 1, requiresCount: true }, RESEARCH_QUALITY_BOUNDS_V1)).toEqual({
      physicalCalls: 4, generateCalls: 2, countCalls: 2, logicalSteps: 2, inputTokens: 96_000,
      outputTokens: 14_000, callTimeMs: 150_000,
      checkpointMarginMs: 30_000 });
    expect(() => getResearchFinalizationSuffixReserve({ refinementsUsed: 3 })).toThrow(RangeError);
    expect(() => getResearchFinalizationSuffixReserve({ refinementsUsed: 1, postRefinementReviewsUsed: 2 })).toThrow(RangeError);
  });

  it('bounds serialized quality journals by UTF-8 bytes without truncating data', () => {
    const small = makeJournal(true);
    expect(assertResearchQualityJournalSize(small)).toBeUndefined();
    const oversized = { ...small, padding: 'é'.repeat(RESEARCH_QUALITY_BOUNDS_V1.maxJournalBytes / 2 + 1) };
    expect(() => assertResearchQualityJournalSize(oversized)).toThrow(ResearchQualityJournalSizeError);
    expect(oversized.padding).toHaveLength(RESEARCH_QUALITY_BOUNDS_V1.maxJournalBytes / 2 + 1);
  });

  it('fails closed when a quality journal cannot be serialized', () => {
    const circular: Record<string, unknown> = { ...makeJournal(true) };
    circular.self = circular;
    expect(() => assertResearchQualityJournalSize(circular)).toThrow(ResearchQualityJournalSizeError);
  });

  it('compacts duplicate quality caches and preserves the review-bound draft and accounting', () => {
    const { journal, oldHash } = makeOversizedQualityJournal();
    expect(() => assertResearchQualityJournalSize(journal)).toThrow(ResearchQualityJournalSizeError);
    const original = structuredClone(journal);
    const compacted = compactResearchQualityJournalForPersistence(journal);

    expect(compacted.stopRequired).toBe(true);
    expect(compacted.journal.quality?.executionStopReason).toBe('JOURNAL_SIZE');
    expect(compacted.journal.quality?.settledResults).toEqual([]);
    expect(compacted.journal.quality?.drafts).toHaveLength(1);
    expect(compacted.journal.quality?.drafts[0]?.hash).toBe(oldHash);
    expect(compacted.journal.quality?.review).toEqual(journal.quality?.review);
    expect(compacted.journal.steps).toEqual(journal.steps);
    expect(compacted.journal.metrics).toEqual(journal.metrics);
    expect(compacted.journal.evidenceRefs).toEqual(journal.evidenceRefs);
    expect(compacted.journal.artifacts).toEqual(journal.artifacts);
    expect(compacted.journal.quality?.selectedAnchorIds).toEqual(journal.quality?.selectedAnchorIds);
    expect(compacted.journal.actionHistory).toEqual(journal.actionHistory);
    expect(assertResearchQualityJournalSize(compacted.journal)).toBeUndefined();
    expect(journal).toEqual(original);
  });

  it('keeps the highest-scoring available safe draft when no reviewed draft matches', () => {
    const { journal, newHash } = makeOversizedQualityJournal();
    journal.quality!.review = undefined;
    const compacted = compactResearchQualityJournalForPersistence(journal);
    expect(compacted.stopRequired).toBe(true);
    expect(compacted.journal.quality?.drafts).toHaveLength(1);
    expect(compacted.journal.quality?.drafts[0]?.hash).toBe(newHash);
    expect(compacted.journal.quality?.review).toBeUndefined();
    expect(assertResearchQualityJournalSize(compacted.journal)).toBeUndefined();
  });

  it('compacts V4 without scoring away the exact synthesis, repair or result candidate checkpoints', () => {
    const journal = makeJournal(RESEARCH_QUALITY_BOUNDS_V4);
    const synthText = `## [g1] Main result\n${'Synthesized result. '.repeat(2_100)}`;
    const repairText = `## [g1] Repaired result\n${'Repaired result. '.repeat(2_100)}`;
    const candidate = researchResultV1Schema.parse({ version: 1, status: 'PARTIAL', summary: 'A partial report.',
      reportText: `## [g1] Main result\n${'Synthesized result. '.repeat(2_100)}`, findings: [], sources: [], conflicts: [], limitations: [],
      asOf: '2026-12-01T00:00:00.000Z', reportMeta: { researchMode: 'GENERAL_RESEARCH', generatedAt: '2026-12-01T00:00:00.000Z',
        finalizationVersion: 1, provenanceMode: 'MODEL_ONLY_ADVISORY' } });
    journal.steps['report-synth'] = { stepId: 'report-synth', phase: 'SYNTH', dependencyIds: [], status: 'SETTLED',
      logicalRevision: 1, basisHash: 'a'.repeat(64), attemptIds: [] };
    journal.steps['report-repair'] = { stepId: 'report-repair', phase: 'SYNTH', dependencyIds: ['report-synth'], status: 'SETTLED',
      logicalRevision: 1, basisHash: 'b'.repeat(64), attemptIds: [] };
    journal.quality!.drafts = [
      { stepId: 'report-synth', hash: serviceBodyHash(synthText), score: 0, reportText: synthText },
      { stepId: 'report-repair', hash: serviceBodyHash(repairText), score: 100, reportText: repairText },
    ];
    journal.quality!.settledResults = [
      { stepId: 'report-synth', result: { reportText: synthText }, provider: 'deepseek', model: 'deepseek-model' },
      { stepId: 'report-repair', result: { reportText: repairText }, provider: 'deepseek', model: 'deepseek-model' },
    ];
    journal.quality!.goalCoverage = [{ goalId: 'g1', evidenceState: 'PARTIAL', answerState: 'PARTIAL',
      missingCriteria: ['g1:criterion-1'], evidenceIds: ['ev-1'], searchedQueryIds: [] }];
    journal.resultCandidate = candidate;
    journal.actionHistory = ['x'.repeat(900_000)];

    const compacted = compactResearchQualityJournalForPersistence(journal);

    expect(compacted.stopRequired).toBe(false);
    expect(compacted.journal.quality?.executionStopReason).toBeUndefined();
    expect(compacted.journal.quality?.drafts.map(draft => draft.stepId)).toEqual(['report-synth', 'report-repair']);
    expect(compacted.journal.quality?.settledResults.map(item => item.stepId)).toEqual(['report-synth', 'report-repair']);
    expect(compacted.journal.resultCandidate).toEqual(candidate);
    expect(compacted.journal.quality?.goalCoverage).toEqual(journal.quality?.goalCoverage);
  });

  it('returns an unchanged under-limit journal without requiring an early stop', () => {
    const journal = makeJournal(true);
    const result = compactResearchQualityJournalForPersistence(journal);
    expect(result).toEqual({ journal, stopRequired: false });
    expect(journal.quality?.drafts).toEqual([]);
  });

  it('keeps a durable size-stop marker even when the journal later fits', () => {
    const journal = makeJournal(true);
    journal.quality!.executionStopReason = 'JOURNAL_SIZE';
    const result = compactResearchQualityJournalForPersistence(journal);
    expect(result.stopRequired).toBe(true);
    expect(result.journal.quality?.executionStopReason).toBe('JOURNAL_SIZE');
  });

  it('requires an early stop after overflow compaction even when no draft is available', () => {
    const { journal } = makeOversizedQualityJournal();
    journal.actionHistory = ['x'.repeat(980_000)];
    journal.quality!.review = undefined;
    journal.quality!.drafts = [];
    const result = compactResearchQualityJournalForPersistence(journal);
    expect(result.stopRequired).toBe(true);
    expect(result.journal.quality?.drafts).toEqual([]);
    expect(result.journal.quality?.executionStopReason).toBe('JOURNAL_SIZE');
    expect(assertResearchQualityJournalSize(result.journal)).toBeUndefined();
  });

  it('binds Adaptive V7 bounds and reserves only final report synthesis', () => {
    const base = makeJournal(RESEARCH_QUALITY_BOUNDS_V4);
    const adaptive = {
      ...base,
      boundsVersion: RESEARCH_QUALITY_BOUNDS_V7.boundsVersion,
      quality: {
        ...base.quality!,
        bounds: RESEARCH_QUALITY_BOUNDS_V7,
        finalizationVersion: 3,
        researchLiteBrief: {
          version: 1 as const,
          packetHash: 'a'.repeat(64),
          goal: 'Compare DuckDB and Apache DataFusion',
          language: 'en' as const,
          focusQuestions: [],
          constraints: [],
        },
      },
    };
    expect(resolveResearchExecutionBounds(adaptive as typeof base)).toMatchObject({
      maxGenerateCalls: 3, maxPackedInputTokens: 16_000, synthOutputTokens: 5_000, maxDiscoveryRounds: 2,
    });
    expect(getResearchFinalizationSuffixReserve({}, RESEARCH_QUALITY_BOUNDS_V7)).toMatchObject({
      generateCalls: 1, inputTokens: 16_000, outputTokens: 5_000,
    });
    expect(getResearchFinalizationSuffixReserve({ synthesisCompleted: true }, RESEARCH_QUALITY_BOUNDS_V7).generateCalls).toBe(0);
  });

  it('throws when mandatory journal state still exceeds the limit after safe compaction', () => {
    const { journal } = makeOversizedQualityJournal();
    journal.actionHistory = ['x'.repeat(RESEARCH_QUALITY_BOUNDS_V1.maxJournalBytes + 64)];
    const original = structuredClone(journal);
    expect(() => compactResearchQualityJournalForPersistence(journal)).toThrow(ResearchQualityJournalSizeError);
    expect(journal).toEqual(original);
  });
});
