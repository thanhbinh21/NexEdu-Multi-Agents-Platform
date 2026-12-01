import { describe, expect, it } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  RESEARCH_GRAPH_V2_BOUNDS,
  RESEARCH_QUALITY_BOUNDS_V1,
  RESEARCH_QUALITY_BOUNDS_V2,
  RESEARCH_QUALITY_BOUNDS_V3,
  researchExecutionJournalV2Schema,
} from '@lms/types';
import {
  getResearchFinalizationSuffixReserve,
  assertResearchQualityJournalSize,
  compactResearchQualityJournalForPersistence,
  ResearchExecutionBoundsError,
  ResearchQualityJournalSizeError,
  resolveResearchExecutionBounds,
} from '../../src/learning-research/research-execution-bounds.js';

function makeJournal(quality: boolean | typeof RESEARCH_QUALITY_BOUNDS_V1 | typeof RESEARCH_QUALITY_BOUNDS_V2 | typeof RESEARCH_QUALITY_BOUNDS_V3 = false) {
  const qualityBounds = quality === true ? RESEARCH_QUALITY_BOUNDS_V1 : quality || undefined;
  return researchExecutionJournalV2Schema.parse({
    version: 2,
    engine: 'LANGGRAPH_V2',
    boundsVersion: qualityBounds?.boundsVersion ?? RESEARCH_GRAPH_V2_BOUNDS.boundsVersion,
    ...(qualityBounds ? { qualityVersion: 1, quality: { bounds: qualityBounds } } : {}),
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

  it('throws when mandatory journal state still exceeds the limit after safe compaction', () => {
    const { journal } = makeOversizedQualityJournal();
    journal.actionHistory = ['x'.repeat(RESEARCH_QUALITY_BOUNDS_V1.maxJournalBytes + 64)];
    const original = structuredClone(journal);
    expect(() => compactResearchQualityJournalForPersistence(journal)).toThrow(ResearchQualityJournalSizeError);
    expect(journal).toEqual(original);
  });
});
