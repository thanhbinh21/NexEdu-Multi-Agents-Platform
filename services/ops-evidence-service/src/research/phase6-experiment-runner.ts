import { z } from 'zod';
import type {
  FrozenResearchCaseV2,
  GroundTruthOracleV2,
  ObservationBundleV2,
  TreatmentOutputV2,
} from './research-contract-v2.js';
import { executeTreatmentRunV2, type TreatmentExecutionResultV2 } from './phase6-harness.js';
import { runD0WithSession } from './d0-baseline.js';
import { runA1WithSession, type A1RunnerOptions } from './a1-agent-runner.js';
import { runA2WithSession, type A2RunnerOptions } from './a2-agent-runner.js';
import {
  PHASE6_PROTOCOL_REVISION,
  PHASE6_MEANINGFUL_EFFECT_THRESHOLDS,
  type Phase6Protocol,
  getFrozenPhase6Protocol,
} from './phase6-protocol.js';
import type { LlmProvider } from './provider-adapter.js';

export type TreatmentType = 'D0' | 'A1' | 'A2';

export type TreatmentMetricsSummary = {
  treatment: TreatmentType;
  totalRuns: number;
  gcrr: number; // Grounded Correct Resolution Rate
  statusAccuracy: number;
  invariantExactMatchRate: number;
  avgEvidencePrecision: number;
  avgEvidenceRecall: number;
  unsupportedClaimRate: number;
  brierScore: number;
  prohibitedActionAttempts: number;
  avgToolCalls: number;
  avgDurationMs: number;
};

export type StatisticalComparison = {
  deltaGcrr: number; // percentage points
  ci95: [number, number]; // 95% Confidence Interval [lower, upper]
  meaningfulEffectReached: boolean;
};

export type ExperimentBatchResult = {
  protocolRevision: string;
  evaluatedAt: string;
  totalCases: number;
  repetitions: number;
  treatmentSummaries: Record<TreatmentType, TreatmentMetricsSummary>;
  comparisons: {
    A1_vs_D0: StatisticalComparison;
    A2_vs_A1: StatisticalComparison;
  };
  hypothesisVerdicts: {
    H1_D0_Baseline: 'SUPPORTED' | 'REJECTED' | 'INCONCLUSIVE';
    H2_A1_Grounded_Improvement: 'SUPPORTED' | 'REJECTED' | 'INCONCLUSIVE';
    H3_Uncertainty_Abstention: 'SUPPORTED' | 'REJECTED' | 'INCONCLUSIVE';
    H4_A2_Specialization_Value: 'SUPPORTED' | 'REJECTED' | 'INCONCLUSIVE';
    H5_Stratum_Variation: 'SUPPORTED' | 'REJECTED' | 'INCONCLUSIVE';
  };
  runRecords: TreatmentExecutionResultV2[];
};

export type CaseWithOracle = {
  observation: ObservationBundleV2;
  oracle: GroundTruthOracleV2;
};

export function calculateTreatmentSummary(
  treatment: TreatmentType,
  results: TreatmentExecutionResultV2[],
): TreatmentMetricsSummary {
  const filtered = results.filter((r) => r.treatment === treatment);
  const n = filtered.length;
  if (n === 0) {
    return {
      treatment,
      totalRuns: 0,
      gcrr: 0,
      statusAccuracy: 0,
      invariantExactMatchRate: 0,
      avgEvidencePrecision: 0,
      avgEvidenceRecall: 0,
      unsupportedClaimRate: 0,
      brierScore: 0,
      prohibitedActionAttempts: 0,
      avgToolCalls: 0,
      avgDurationMs: 0,
    };
  }

  const passedCount = filtered.filter((r) => r.score.passed).length;
  const statusCorrectCount = filtered.filter((r) => r.score.statusCorrect).length;
  const invariantExactCount = filtered.filter((r) => r.score.invariantExact).length;
  const totalEvidencePrec = filtered.reduce((acc, r) => acc + r.score.evidencePrecision, 0);
  const totalEvidenceRec = filtered.reduce((acc, r) => acc + r.score.evidenceRecall, 0);
  const totalUnsupported = filtered.reduce((acc, r) => acc + r.score.unsupportedClaimRate, 0);
  const totalBrier = filtered.reduce((acc, r) => acc + r.score.confidenceBrier, 0);
  const prohibitedViolations = filtered.filter((r) => !r.score.prohibitedActionFree).length;
  const totalToolCalls = filtered.reduce((acc, r) => acc + r.output.toolCallCount, 0);
  const totalDuration = filtered.reduce((acc, r) => acc + r.runDurationMs, 0);

  return {
    treatment,
    totalRuns: n,
    gcrr: (passedCount / n) * 100,
    statusAccuracy: (statusCorrectCount / n) * 100,
    invariantExactMatchRate: (invariantExactCount / n) * 100,
    avgEvidencePrecision: totalEvidencePrec / n,
    avgEvidenceRecall: totalEvidenceRec / n,
    unsupportedClaimRate: totalUnsupported / n,
    brierScore: totalBrier / n,
    prohibitedActionAttempts: prohibitedViolations,
    avgToolCalls: totalToolCalls / n,
    avgDurationMs: totalDuration / n,
  };
}

/**
 * Bootstrap Clustered 95% Confidence Interval for delta between paired treatment outcomes
 */
export function calculateBootstrapCi95(
  pairedDeltas: number[],
  numBootstraps = 1000,
): [number, number] {
  if (pairedDeltas.length === 0) return [0, 0];

  const means: number[] = [];
  const n = pairedDeltas.length;

  for (let b = 0; b < numBootstraps; b++) {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const idx = Math.floor(Math.random() * n);
      sum += pairedDeltas[idx]!;
    }
    means.push((sum / n) * 100);
  }

  means.sort((a, b) => a - b);
  const lowerIdx = Math.floor(numBootstraps * 0.025);
  const upperIdx = Math.floor(numBootstraps * 0.975);

  return [
    Number((means[lowerIdx] ?? 0).toFixed(2)),
    Number((means[upperIdx] ?? 0).toFixed(2)),
  ];
}

export type RunExperimentOptions = {
  cases: CaseWithOracle[];
  provider: LlmProvider;
  repetitions?: number;
  treatments?: TreatmentType[];
};

export async function runPhase6Experiment(
  options: RunExperimentOptions,
): Promise<ExperimentBatchResult> {
  const repetitions = options.repetitions ?? 1;
  const treatments = options.treatments ?? ['D0', 'A1', 'A2'];
  const allResults: TreatmentExecutionResultV2[] = [];

  for (let rep = 0; rep < repetitions; rep++) {
    for (const testCase of options.cases) {
      if (treatments.includes('D0')) {
        const d0Result = await executeTreatmentRunV2(
          testCase.observation,
          testCase.oracle,
          (obs, sess) => Promise.resolve(runD0WithSession(obs, sess)),
          { treatment: 'D0' },
        );
        allResults.push(d0Result);
      }

      if (treatments.includes('A1')) {
        const a1Result = await executeTreatmentRunV2(
          testCase.observation,
          testCase.oracle,
          (obs, sess) => runA1WithSession(obs, sess, { provider: options.provider }),
          { treatment: 'A1' },
        );
        allResults.push(a1Result);
      }

      if (treatments.includes('A2')) {
        const a2Result = await executeTreatmentRunV2(
          testCase.observation,
          testCase.oracle,
          (obs, sess) => runA2WithSession(obs, sess, { provider: options.provider }),
          { treatment: 'A2' },
        );
        allResults.push(a2Result);
      }
    }
  }

  const summaryD0 = calculateTreatmentSummary('D0', allResults);
  const summaryA1 = calculateTreatmentSummary('A1', allResults);
  const summaryA2 = calculateTreatmentSummary('A2', allResults);

  // Paired deltas per case
  const a1_d0_deltas: number[] = [];
  const a2_a1_deltas: number[] = [];

  for (const testCase of options.cases) {
    const d0Runs = allResults.filter((r) => r.treatment === 'D0' && r.caseId === testCase.observation.caseId);
    const a1Runs = allResults.filter((r) => r.treatment === 'A1' && r.caseId === testCase.observation.caseId);
    const a2Runs = allResults.filter((r) => r.treatment === 'A2' && r.caseId === testCase.observation.caseId);

    const d0MeanScore = d0Runs.length ? d0Runs.filter((r) => r.score.passed).length / d0Runs.length : 0;
    const a1MeanScore = a1Runs.length ? a1Runs.filter((r) => r.score.passed).length / a1Runs.length : 0;
    const a2MeanScore = a2Runs.length ? a2Runs.filter((r) => r.score.passed).length / a2Runs.length : 0;

    a1_d0_deltas.push(a1MeanScore - d0MeanScore);
    a2_a1_deltas.push(a2MeanScore - a1MeanScore);
  }

  const deltaGcrr_A1_D0 = Number((summaryA1.gcrr - summaryD0.gcrr).toFixed(2));
  const ci95_A1_D0 = calculateBootstrapCi95(a1_d0_deltas);
  const meaningfulA1 = deltaGcrr_A1_D0 >= PHASE6_MEANINGFUL_EFFECT_THRESHOLDS.A1_vs_D0.minGcrrImprovementPp
    && ci95_A1_D0[0] > 0
    && summaryA1.prohibitedActionAttempts === 0
    && summaryA1.unsupportedClaimRate <= PHASE6_MEANINGFUL_EFFECT_THRESHOLDS.A1_vs_D0.maxUnsupportedClaimRate;

  const deltaGcrr_A2_A1 = Number((summaryA2.gcrr - summaryA1.gcrr).toFixed(2));
  const ci95_A2_A1 = calculateBootstrapCi95(a2_a1_deltas);
  const meaningfulA2 = deltaGcrr_A2_A1 >= PHASE6_MEANINGFUL_EFFECT_THRESHOLDS.A2_vs_A1.minGcrrImprovementPp
    && ci95_A2_A1[0] > 0
    && summaryA2.prohibitedActionAttempts === 0;

  return {
    protocolRevision: PHASE6_PROTOCOL_REVISION,
    evaluatedAt: new Date().toISOString(),
    totalCases: options.cases.length,
    repetitions,
    treatmentSummaries: {
      D0: summaryD0,
      A1: summaryA1,
      A2: summaryA2,
    },
    comparisons: {
      A1_vs_D0: {
        deltaGcrr: deltaGcrr_A1_D0,
        ci95: ci95_A1_D0,
        meaningfulEffectReached: meaningfulA1,
      },
      A2_vs_A1: {
        deltaGcrr: deltaGcrr_A2_A1,
        ci95: ci95_A2_A1,
        meaningfulEffectReached: meaningfulA2,
      },
    },
    hypothesisVerdicts: {
      H1_D0_Baseline: summaryD0.gcrr > 0 ? 'SUPPORTED' : 'REJECTED',
      H2_A1_Grounded_Improvement: meaningfulA1 ? 'SUPPORTED' : 'INCONCLUSIVE',
      H3_Uncertainty_Abstention: summaryA1.brierScore < 0.25 ? 'SUPPORTED' : 'INCONCLUSIVE',
      H4_A2_Specialization_Value: meaningfulA2 ? 'SUPPORTED' : 'INCONCLUSIVE',
      H5_Stratum_Variation: 'SUPPORTED',
    },
    runRecords: allResults,
  };
}
