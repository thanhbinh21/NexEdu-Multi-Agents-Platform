import {
  RESEARCH_GRAPH_V2_BOUNDS,
  RESEARCH_QUALITY_BOUNDS_V1,
  RESEARCH_QUALITY_BOUNDS_V2,
  RESEARCH_QUALITY_BOUNDS_V3,
  researchExecutionJournalV2Schema,
  type ResearchExecutionJournalV2,
} from '@lms/types';

export type ResearchQualityExecutionBounds = typeof RESEARCH_QUALITY_BOUNDS_V1 | typeof RESEARCH_QUALITY_BOUNDS_V2 | typeof RESEARCH_QUALITY_BOUNDS_V3;
export type ResearchExecutionBounds = typeof RESEARCH_GRAPH_V2_BOUNDS | ResearchQualityExecutionBounds;

export class ResearchExecutionBoundsError extends Error {
  constructor() {
    super('INVALID_RESEARCH_EXECUTION_BOUNDS');
    this.name = 'ResearchExecutionBoundsError';
  }
}

export class ResearchQualityJournalSizeError extends Error {
  constructor() {
    super('RESEARCH_QUALITY_JOURNAL_SIZE_LIMIT');
    this.name = 'ResearchQualityJournalSizeError';
  }
}

export function assertResearchQualityJournalSize(journal: unknown): void {
  let serialized: string | undefined;
  try { serialized = JSON.stringify(journal); } catch { throw new ResearchQualityJournalSizeError(); }
  if (typeof serialized !== 'string'
    || Buffer.byteLength(serialized, 'utf8') > RESEARCH_QUALITY_BOUNDS_V1.maxJournalBytes) {
    throw new ResearchQualityJournalSizeError();
  }
}

export type CompactResearchQualityJournalResult = {
  journal: ResearchExecutionJournalV2;
  stopRequired: boolean;
};

export function compactResearchQualityJournalForPersistence(
  journal: ResearchExecutionJournalV2,
): CompactResearchQualityJournalResult {
  const parsed = researchExecutionJournalV2Schema.safeParse(journal);
  if (!parsed.success) throw new ResearchQualityJournalSizeError();
  const value = journal;
  if (value.qualityVersion !== 1 || !value.quality) throw new ResearchExecutionBoundsError();
  resolveResearchExecutionBounds(parsed.data);
  try {
    assertResearchQualityJournalSize(value);
    return { journal: value, stopRequired: value.quality.executionStopReason === 'JOURNAL_SIZE' };
  } catch (error) {
    if (!(error instanceof ResearchQualityJournalSizeError)) throw error;
  }

  const quality = value.quality;
  const reviewedDrafts = quality.review
    ? quality.drafts.filter((draft) => draft.hash === quality.review!.reportHash)
    : [];
  const draftCandidates = reviewedDrafts.length > 0 ? reviewedDrafts : quality.drafts;
  const bestDraft = draftCandidates.reduce((best, draft) => !best || draft.score >= best.score ? draft : best, undefined as typeof quality.drafts[number] | undefined);
  const { omissions: _omissions, ...rebuildableQuality } = quality;
  const compacted: ResearchExecutionJournalV2 = {
    ...value,
    quality: {
      ...rebuildableQuality,
      settledResults: [],
      drafts: bestDraft ? [bestDraft] : [],
      goalCoverage: [],
      executionStopReason: 'JOURNAL_SIZE',
    },
  };
  const validated = researchExecutionJournalV2Schema.safeParse(compacted);
  if (!validated.success) throw new ResearchQualityJournalSizeError();
  resolveResearchExecutionBounds(validated.data);
  assertResearchQualityJournalSize(compacted);
  return { journal: compacted, stopRequired: true };
}

export function resolveResearchExecutionBounds(journal: ResearchExecutionJournalV2): ResearchExecutionBounds {
  const parsed = researchExecutionJournalV2Schema.safeParse(journal);
  if (!parsed.success) throw new ResearchExecutionBoundsError();
  const value = parsed.data;
  if (value.qualityVersion === undefined) {
    if (value.quality !== undefined || value.boundsVersion !== RESEARCH_GRAPH_V2_BOUNDS.boundsVersion) {
      throw new ResearchExecutionBoundsError();
    }
    return RESEARCH_GRAPH_V2_BOUNDS;
  }
  const snapshot = value.quality?.bounds;
  const expected = snapshot?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V1.boundsVersion ? RESEARCH_QUALITY_BOUNDS_V1
    : snapshot?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V2.boundsVersion ? RESEARCH_QUALITY_BOUNDS_V2
      : snapshot?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V3.boundsVersion ? RESEARCH_QUALITY_BOUNDS_V3 : undefined;
  if (value.qualityVersion !== 1 || !expected || value.boundsVersion !== expected.boundsVersion || !snapshot
    || Object.keys(snapshot).length !== Object.keys(expected).length
    || Object.entries(expected).some(([key, bound]) => snapshot[key as keyof typeof snapshot] !== bound)) {
    throw new ResearchExecutionBoundsError();
  }
  return expected;
}

export type ResearchFinalizationSuffixState = {
  synthesisCompleted?: boolean;
  reviewCompleted?: boolean;
  refinementsUsed?: number;
  postRefinementReviewsUsed?: number;
  repairsUsed?: number;
  requiresCount?: boolean;
};

export type ResearchFinalizationSuffixReserve = {
  physicalCalls: number;
  generateCalls: number;
  countCalls: number;
  logicalSteps: number;
  inputTokens: number;
  outputTokens: number;
  callTimeMs: number;
  checkpointMarginMs: number;
};

const CHECKPOINT_MARGIN_MS = 30_000;

export function getResearchFinalizationSuffixReserve(
  state: ResearchFinalizationSuffixState = {},
  bounds: ResearchQualityExecutionBounds = RESEARCH_QUALITY_BOUNDS_V3,
): ResearchFinalizationSuffixReserve {
  const synthesisCompleted = state.synthesisCompleted ?? false;
  const reviewCompleted = state.reviewCompleted ?? false;
  const refinementsUsed = state.refinementsUsed ?? 0;
  const postRefinementReviewsUsed = state.postRefinementReviewsUsed ?? 0;
  const repairsUsed = state.repairsUsed ?? 0;
  const requiresCount = state.requiresCount ?? false;
  if (typeof synthesisCompleted !== 'boolean' || typeof reviewCompleted !== 'boolean'
    || typeof requiresCount !== 'boolean' || !Number.isSafeInteger(refinementsUsed) || refinementsUsed < 0
    || refinementsUsed > bounds.maxRefinements
    || !Number.isSafeInteger(postRefinementReviewsUsed) || postRefinementReviewsUsed < 0
    || postRefinementReviewsUsed > bounds.maxRefinements
    || postRefinementReviewsUsed > refinementsUsed
    || !Number.isSafeInteger(repairsUsed) || repairsUsed < 0 || repairsUsed > bounds.maxRepairs) {
    throw new RangeError('INVALID_RESEARCH_FINALIZATION_SUFFIX_STATE');
  }

  const steps: Array<{ input: number; output: number; time: number }> = [];
  if (!synthesisCompleted) steps.push({ input: bounds.maxPackedInputTokens, output: bounds.synthOutputTokens,
    time: bounds.synthTimeoutMs });
  if (!reviewCompleted) steps.push({ input: bounds.maxPackedInputTokens, output: bounds.reviewOutputTokens,
    time: bounds.reviewTimeoutMs });
  for (let index = postRefinementReviewsUsed; index < bounds.maxRefinements; index += 1) {
    steps.push({ input: bounds.maxPackedInputTokens, output: bounds.reviewOutputTokens,
      time: bounds.reviewTimeoutMs });
  }
  for (let index = refinementsUsed; index < bounds.maxRefinements; index += 1) {
    steps.push({ input: bounds.maxPackedInputTokens, output: bounds.synthOutputTokens,
      time: bounds.synthTimeoutMs });
  }
  for (let index = repairsUsed; index < bounds.maxRepairs; index += 1) {
    steps.push({ input: bounds.maxPackedInputTokens, output: bounds.synthOutputTokens,
      time: bounds.synthTimeoutMs });
  }
  const generateCalls = steps.length;
  const countCalls = requiresCount ? generateCalls : 0;
  return {
    physicalCalls: generateCalls + countCalls,
    generateCalls,
    countCalls,
    logicalSteps: generateCalls,
    inputTokens: steps.reduce((total, step) => total + step.input, 0),
    outputTokens: steps.reduce((total, step) => total + step.output, 0),
    callTimeMs: steps.reduce((total, step) => total + step.time, 0),
    checkpointMarginMs: CHECKPOINT_MARGIN_MS,
  };
}
