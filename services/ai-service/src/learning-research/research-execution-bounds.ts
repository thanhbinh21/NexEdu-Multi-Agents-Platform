import {
  RESEARCH_GRAPH_V2_BOUNDS,
  RESEARCH_QUALITY_BOUNDS_V1,
  RESEARCH_QUALITY_BOUNDS_V2,
  RESEARCH_QUALITY_BOUNDS_V3,
  RESEARCH_QUALITY_BOUNDS_V4,
  RESEARCH_QUALITY_BOUNDS_V5,
  RESEARCH_QUALITY_BOUNDS_V6,
  RESEARCH_QUALITY_BOUNDS_V6_LEGACY,
  RESEARCH_QUALITY_BOUNDS_V7,
  researchExecutionJournalV2Schema,
  type ResearchExecutionJournalV2,
} from '@lms/types';

export type ResearchQualityExecutionBounds = typeof RESEARCH_QUALITY_BOUNDS_V1 | typeof RESEARCH_QUALITY_BOUNDS_V2
  | typeof RESEARCH_QUALITY_BOUNDS_V3 | typeof RESEARCH_QUALITY_BOUNDS_V4 | typeof RESEARCH_QUALITY_BOUNDS_V5
  | typeof RESEARCH_QUALITY_BOUNDS_V6_LEGACY | typeof RESEARCH_QUALITY_BOUNDS_V6 | typeof RESEARCH_QUALITY_BOUNDS_V7;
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
  if (!parsed.success) throw new ResearchExecutionBoundsError();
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
  const finalizationV4 = quality.finalizationVersion !== undefined;
  const reviewedDrafts = !finalizationV4 && quality.review
    ? quality.drafts.filter((draft) => draft.hash === quality.review!.reportHash)
    : [];
  const draftCandidates = reviewedDrafts.length > 0 ? reviewedDrafts : quality.drafts;
  const bestDraft = draftCandidates.reduce((best, draft) => !best || draft.score >= best.score ? draft : best, undefined as typeof quality.drafts[number] | undefined);
  const v4Drafts = quality.drafts.filter((draft) => draft.stepId === 'report-synth' || draft.stepId === 'report-repair')
    .sort((left, right) => left.stepId === right.stepId ? 0 : left.stepId === 'report-synth' ? -1 : 1);
  const v4SettledResults = quality.settledResults.filter((item) => item.stepId === 'report-synth' || item.stepId === 'report-repair')
    .sort((left, right) => left.stepId === right.stepId ? 0 : left.stepId === 'report-synth' ? -1 : 1);
  const { omissions: _omissions, ...rebuildableQuality } = quality;
  // Once finalization has checkpointed, trimming display history must not change its outcome.
  const finalizedV4 = finalizationV4 && Boolean(value.resultCandidate);
  const compacted: ResearchExecutionJournalV2 = {
    ...value,
    // Action display history is rebuildable; request fences and tried fingerprints remain authoritative.
    ...(finalizationV4 ? { actionHistory: [] } : {}),
    quality: {
      ...rebuildableQuality,
      settledResults: finalizationV4 ? v4SettledResults : [],
      drafts: finalizationV4 ? v4Drafts : bestDraft ? [bestDraft] : [],
      goalCoverage: finalizationV4 && value.resultCandidate ? quality.goalCoverage : [],
      ...(!finalizedV4 ? { executionStopReason: 'JOURNAL_SIZE' as const } : {}),
    },
  };
  const validated = researchExecutionJournalV2Schema.safeParse(compacted);
  if (!validated.success) throw new ResearchExecutionBoundsError();
  resolveResearchExecutionBounds(validated.data);
  assertResearchQualityJournalSize(compacted);
  return { journal: compacted, stopRequired: compacted.quality?.executionStopReason === 'JOURNAL_SIZE' };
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
      : snapshot?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V3.boundsVersion ? RESEARCH_QUALITY_BOUNDS_V3
        : snapshot?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V4.boundsVersion ? RESEARCH_QUALITY_BOUNDS_V4
          : snapshot?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V5.boundsVersion ? RESEARCH_QUALITY_BOUNDS_V5
            : snapshot?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V6_LEGACY.boundsVersion ? RESEARCH_QUALITY_BOUNDS_V6_LEGACY
              : snapshot?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V6.boundsVersion ? RESEARCH_QUALITY_BOUNDS_V6
                : snapshot?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V7.boundsVersion ? RESEARCH_QUALITY_BOUNDS_V7 : undefined;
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
  const deterministicFinalization = bounds.boundsVersion === RESEARCH_QUALITY_BOUNDS_V4.boundsVersion
    || bounds.boundsVersion === RESEARCH_QUALITY_BOUNDS_V5.boundsVersion
    || bounds.boundsVersion === RESEARCH_QUALITY_BOUNDS_V6_LEGACY.boundsVersion
    || bounds.boundsVersion === RESEARCH_QUALITY_BOUNDS_V6.boundsVersion
    || bounds.boundsVersion === RESEARCH_QUALITY_BOUNDS_V7.boundsVersion;
  if (!synthesisCompleted) steps.push({ input: bounds.maxPackedInputTokens, output: bounds.synthOutputTokens,
    time: bounds.synthTimeoutMs });
  if (!deterministicFinalization && !reviewCompleted) steps.push({ input: bounds.maxPackedInputTokens, output: bounds.reviewOutputTokens,
    time: bounds.reviewTimeoutMs });
  for (let index = postRefinementReviewsUsed; !deterministicFinalization && index < bounds.maxRefinements; index += 1) {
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
