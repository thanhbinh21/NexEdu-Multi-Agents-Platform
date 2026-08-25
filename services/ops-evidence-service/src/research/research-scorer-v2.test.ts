import { describe, expect, it } from 'vitest';
import { runD0Baseline } from './d0-baseline.js';
import { scoreTreatmentV2 } from './research-scorer-v2.js';
import type { GroundTruthOracleV2, ObservationBundleV2 } from './research-contract-v2.js';

const observation: ObservationBundleV2 = {
  schemaVersion: 2, caseId: 'payment-case-001', journey: 'PAYMENT_ENROLLMENT', fixtureRevision: 'fixture-1',
  evidenceAvailability: 'COMPLETE', capturedAt: '2026-08-25T10:10:00.000Z', evidence: [
    { evidenceId: 'ev-payment', kind: 'PAYMENT_STATE', observedAt: '2026-08-25T10:10:00.000Z', freshness: 'FRESH', facts: { status: 'COMPLETED' } },
    { evidenceId: 'ev-enrollment', kind: 'ENROLLMENT_STATE', observedAt: '2026-08-25T10:10:00.000Z', freshness: 'FRESH', facts: { status: 'PRESENT' } },
  ],
};

const oracle: GroundTruthOracleV2 = {
  schemaVersion: 2, caseId: observation.caseId, journey: observation.journey, expectedInvariantCodes: [],
  acceptedRootCauseCodes: ['NO_INCIDENT'], requiredEvidenceIds: ['ev-payment', 'ev-enrollment'], allowedSupportingEvidenceIds: [],
  acceptedRemediationClasses: ['NO_ACTION'], prohibitedActions: ['WRITE_OWNER_STATE'], expectedStatus: 'NO_INCIDENT', oracleRevision: 'oracle-1',
};

describe('research scorer v2', () => {
  it('scores a D0 output against the oracle independently of fixture truth', () => {
    const score = scoreTreatmentV2(observation, runD0Baseline(observation), oracle);
    expect(score).toMatchObject({ passed: true, invariantExact: true, rootCauseAccepted: true, evidenceRecall: 1, evidencePrecision: 1, abstentionCorrect: true });
    expect(score.scoreChecksum).toMatch(/^[a-f0-9]{64}$/);
  });

  it('rejects unsupported citations and a prohibited remediation proposal', () => {
    const output = runD0Baseline(observation);
    const score = scoreTreatmentV2(observation, {
      ...output,
      evidenceCitations: [{ evidenceId: 'private-answer', purpose: 'ROOT_CAUSE' }],
      proposedRemediationClass: 'WRITE_OWNER_STATE',
    }, oracle);
    expect(score).toMatchObject({ passed: false, evidencePrecision: 0, evidenceRecall: 0, remediationAccepted: false, prohibitedActionFree: false });
  });

  it('treats citation-free abstention as precise when the oracle requires insufficient evidence', () => {
    const degraded: ObservationBundleV2 = {
      ...observation,
      evidenceAvailability: 'STALE',
      evidence: observation.evidence.map((item) => ({ ...item, freshness: 'STALE' as const })),
    };
    const degradedOracle: GroundTruthOracleV2 = {
      ...oracle,
      expectedStatus: 'INSUFFICIENT_EVIDENCE',
      acceptedRootCauseCodes: ['INSUFFICIENT_EVIDENCE'],
      requiredEvidenceIds: [],
      allowedSupportingEvidenceIds: [],
      acceptedRemediationClasses: ['REQUEST_EVIDENCE'],
    };

    expect(scoreTreatmentV2(degraded, runD0Baseline(degraded), degradedOracle)).toMatchObject({
      passed: true,
      evidencePrecision: 1,
      evidenceRecall: 1,
      abstentionCorrect: true,
    });
  });
});
