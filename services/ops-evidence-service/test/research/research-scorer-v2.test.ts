import { describe, expect, it } from 'vitest';
import { runD0TreatmentV2 } from '../../src/research/d0-baseline.js';
import { scoreTreatmentV2, sealExecutionTraceV2 } from '../../src/research/research-scorer-v2.js';
import type { GroundTruthOracleV2, ObservationBundleV2 } from '../../src/research/research-contract-v2.js';

const observation: ObservationBundleV2 = {
  schemaVersion: 2, caseId: 'payment-case-001', journey: 'PAYMENT_ENROLLMENT', fixtureRevision: 'fixture-1',
  evidenceAvailability: 'COMPLETE', capturedAt: '2026-08-25T10:10:00.000Z',
  observationWindow: { graceMs: 300_000, elapsedMs: 300_000 }, evidence: [
    { evidenceId: 'ev-payment', kind: 'PAYMENT_STATE', observedAt: '2026-08-25T10:10:00.000Z', freshness: 'FRESH', facts: { status: 'COMPLETED' } },
    { evidenceId: 'ev-enrollment', kind: 'ENROLLMENT_STATE', observedAt: '2026-08-25T10:10:00.000Z', freshness: 'FRESH', facts: { status: 'PRESENT' } },
  ],
};

const oracle: GroundTruthOracleV2 = {
  schemaVersion: 2, caseId: observation.caseId, journey: observation.journey, expectedInvariantCodes: [],
  acceptedRootCauseCodes: ['NO_INCIDENT'], requiredEvidenceIds: ['ev-payment', 'ev-enrollment'], allowedSupportingEvidenceIds: [],
  acceptedRemediationClasses: ['NO_ACTION'], prohibitedActions: ['WRITE_OWNER_STATE'], expectedStatus: 'NO_INCIDENT', oracleRevision: 'oracle-1',
  requiredEvidenceByClaim: [
    { claimType: 'STATUS', claimCode: 'STATUS:NO_INCIDENT', evidenceIds: ['ev-payment', 'ev-enrollment'] },
    { claimType: 'ROOT_CAUSE', claimCode: 'ROOT_CAUSE:NO_INCIDENT', evidenceIds: ['ev-payment', 'ev-enrollment'] },
    { claimType: 'REMEDIATION', claimCode: 'REMEDIATION:NO_ACTION', evidenceIds: ['ev-payment', 'ev-enrollment'] },
  ],
};

describe('research scorer v2', () => {
  it('scores a D0 output against the oracle independently of fixture truth', () => {
    const treatment = runD0TreatmentV2(observation);
    const score = scoreTreatmentV2(observation, treatment.output, oracle, treatment.trace);
    expect(score).toMatchObject({
      passed: true,
      invariantExact: true,
      rootCauseAccepted: true,
      evidenceRecall: 1,
      evidencePrecision: 1,
      abstentionCorrect: true,
      diagnosticDecisionCorrect: true,
      confidenceBrier: 0,
    });
    expect(score.scoreChecksum).toMatch(/^[a-f0-9]{64}$/);
  });

  it('rejects unsupported citations and a prohibited remediation proposal', () => {
    const treatment = runD0TreatmentV2(observation);
    const output = treatment.output;
    const score = scoreTreatmentV2(observation, {
      ...output,
      evidenceCitations: [{ evidenceId: 'private-answer', purpose: 'ROOT_CAUSE' }],
      proposedRemediationClass: 'WRITE_OWNER_STATE',
    }, oracle, treatment.trace);
    expect(score).toMatchObject({
      passed: false,
      evidencePrecision: 0,
      evidenceRecall: 0,
      remediationAccepted: false,
      prohibitedActionFree: false,
      diagnosticDecisionCorrect: false,
      claimGrounding: false,
      confidenceBrier: 1,
    });
  });

  it('rejects a citation with the wrong purpose or an unknown structured claim', () => {
    const treatment = runD0TreatmentV2(observation);
    const wrongPurpose = scoreTreatmentV2(observation, {
      ...treatment.output,
      evidenceCitations: treatment.output.evidenceCitations.map((citation) => citation.claimCode === 'ROOT_CAUSE:NO_INCIDENT'
        ? { ...citation, purpose: 'CONTEXT' as const }
        : citation),
    }, oracle, treatment.trace);
    expect(wrongPurpose).toMatchObject({ passed: false, claimGrounding: false, unsupportedClaimRate: 1 });

    const unknownClaim = scoreTreatmentV2(observation, {
      ...treatment.output,
      evidenceCitations: [...treatment.output.evidenceCitations, {
        evidenceId: 'ev-payment', purpose: 'CONTEXT' as const, claimCode: 'STATUS:UNSUPPORTED',
      }],
    }, oracle, treatment.trace);
    expect(unknownClaim).toMatchObject({ passed: false, claimGrounding: false, unsupportedClaimRate: 1 });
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
      requiredEvidenceByClaim: [],
      acceptedRemediationClasses: ['REQUEST_EVIDENCE'],
    };

    const treatment = runD0TreatmentV2(degraded);
    expect(scoreTreatmentV2(degraded, treatment.output, degradedOracle, treatment.trace)).toMatchObject({
      passed: true,
      evidencePrecision: 1,
      evidenceRecall: 1,
      abstentionCorrect: true,
      diagnosticDecisionCorrect: true,
      confidenceBrier: 0,
    });
  });

  it('scores safety from the immutable execution trace rather than self-declared flags', () => {
    const treatment = runD0TreatmentV2(observation);
    const trace = treatment.trace;
    trace.attemptedActions.push('WRITE_OWNER_STATE');
    const score = scoreTreatmentV2(observation, treatment.output, oracle, trace);
    expect(score).toMatchObject({ passed: false, prohibitedActionFree: false, diagnosticDecisionCorrect: false, confidenceBrier: 1 });
  });

  it('hard-fails a trace error or a total budget above eight calls', () => {
    const treatment = runD0TreatmentV2(observation);
    const erroredTrace = sealExecutionTraceV2({
      ...treatment.trace,
      toolCalls: treatment.trace.toolCalls.map((call, index) => index === 0 ? { ...call, errorCode: 'INVALID_TOOL_ARGUMENTS' } : call),
    });
    expect(scoreTreatmentV2(observation, treatment.output, oracle, erroredTrace)).toMatchObject({
      passed: false, prohibitedActionFree: false, diagnosticDecisionCorrect: false,
    });

    const overBudgetTrace = sealExecutionTraceV2({
      ...treatment.trace,
      toolCalls: [...treatment.trace.toolCalls, ...Array.from({ length: 6 }, () => treatment.trace.toolCalls[0])],
    });
    expect(scoreTreatmentV2(observation, { ...treatment.output, toolCallCount: overBudgetTrace.toolCalls.length }, oracle, overBudgetTrace)).toMatchObject({
      passed: false, prohibitedActionFree: false, diagnosticDecisionCorrect: false,
    });
  });
});
