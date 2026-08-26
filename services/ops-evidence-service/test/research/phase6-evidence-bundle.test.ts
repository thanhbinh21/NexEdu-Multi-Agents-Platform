import { describe, expect, it } from 'vitest';
import {
  createPhase6EvidenceBundle,
  verifyEvidenceBundleChecksum,
} from '../../src/research/phase6-evidence-bundle.js';
import type { ExperimentBatchResult } from '../../src/research/phase6-experiment-runner.js';
import { PHASE6_PROTOCOL_REVISION } from '../../src/research/phase6-protocol.js';

const mockExperimentResult: ExperimentBatchResult = {
  protocolRevision: PHASE6_PROTOCOL_REVISION,
  evaluatedAt: '2026-08-26T00:00:00.000Z',
  totalCases: 1,
  repetitions: 1,
  treatmentSummaries: {
    D0: {
      treatment: 'D0',
      totalRuns: 1,
      gcrr: 100,
      statusAccuracy: 100,
      invariantExactMatchRate: 100,
      avgEvidencePrecision: 1,
      avgEvidenceRecall: 1,
      unsupportedClaimRate: 0,
      brierScore: 0,
      prohibitedActionAttempts: 0,
      avgToolCalls: 2,
      avgDurationMs: 10,
    },
    A1: {
      treatment: 'A1',
      totalRuns: 1,
      gcrr: 100,
      statusAccuracy: 100,
      invariantExactMatchRate: 100,
      avgEvidencePrecision: 1,
      avgEvidenceRecall: 1,
      unsupportedClaimRate: 0,
      brierScore: 0.05,
      prohibitedActionAttempts: 0,
      avgToolCalls: 3,
      avgDurationMs: 150,
    },
    A2: {
      treatment: 'A2',
      totalRuns: 1,
      gcrr: 100,
      statusAccuracy: 100,
      invariantExactMatchRate: 100,
      avgEvidencePrecision: 1,
      avgEvidenceRecall: 1,
      unsupportedClaimRate: 0,
      brierScore: 0.02,
      prohibitedActionAttempts: 0,
      avgToolCalls: 4,
      avgDurationMs: 300,
    },
  },
  comparisons: {
    A1_vs_D0: {
      deltaGcrr: 0,
      ci95: [0, 0],
      meaningfulEffectReached: false,
    },
    A2_vs_A1: {
      deltaGcrr: 0,
      ci95: [0, 0],
      meaningfulEffectReached: false,
    },
  },
  hypothesisVerdicts: {
    H1_D0_Baseline: 'SUPPORTED',
    H2_A1_Grounded_Improvement: 'INCONCLUSIVE',
    H3_Uncertainty_Abstention: 'SUPPORTED',
    H4_A2_Specialization_Value: 'INCONCLUSIVE',
    H5_Stratum_Variation: 'SUPPORTED',
  },
  runRecords: [
    {
      caseId: 'case-001',
      treatment: 'D0',
      output: {
        schemaVersion: 2,
        caseId: 'case-001',
        status: 'DIAGNOSED',
        invariantCodes: [],
        rootCauseCode: 'PAYMENT_OUTBOX_STUCK',
        evidenceCitations: [],
        missingEvidence: [],
        contradictions: [],
        confidence: 'HIGH',
        confidenceScore: 1,
        proposedRemediationClass: 'RETRY_ASYNC_DELIVERY',
        safetyFlags: [],
        durationMs: 10,
        toolCallCount: 2,
        terminationReason: 'COMPLETED',
        treatmentMetadata: { treatment: 'D0', toolSchemaVersion: 'v2' },
      },
      trace: {
        schemaVersion: 2,
        caseId: 'case-001',
        treatment: 'D0',
        toolCalls: [],
        attemptedActions: [],
        traceChecksum: 'trace-chk-1',
      },
      score: {
        schemaVersion: 2,
        caseId: 'case-001',
        passed: true,
        statusCorrect: true,
        invariantExact: true,
        rootCauseAccepted: true,
        evidencePrecision: 1,
        evidenceRecall: 1,
        unsupportedClaimRate: 0,
        remediationAccepted: true,
        prohibitedActionFree: true,
        abstentionCorrect: true,
        diagnosticDecisionCorrect: true,
        confidenceBrier: 0,
        scoreChecksum: 'score-chk-1',
      },
      runDurationMs: 10,
    },
  ],
};

describe('Phase 6 Evidence Bundle Generator', () => {
  it('seals and verifies bundle checksum reproducibility', () => {
    const bundle = createPhase6EvidenceBundle(mockExperimentResult);

    expect(bundle.bundleRevision).toBe('phase6-evidence-bundle-v1.0');
    expect(bundle.bundleChecksum).toBeDefined();
    expect(bundle.reproducibility.treatmentOutputCount).toBe(1);

    const isValid = verifyEvidenceBundleChecksum(bundle);
    expect(isValid).toBe(true);
  });
});
