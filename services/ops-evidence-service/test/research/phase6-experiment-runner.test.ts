import { describe, expect, it } from 'vitest';
import {
  runPhase6Experiment,
  calculateBootstrapCi95,
  type CaseWithOracle,
} from '../../src/research/phase6-experiment-runner.js';
import { DeterministicMockProvider } from '../../src/research/provider-adapter.js';

const mockCase1: CaseWithOracle = {
  observation: {
    schemaVersion: 2,
    caseId: 'p6-exp-case-001',
    journey: 'PAYMENT_ENROLLMENT',
    fixtureRevision: 'rev-001',
    evidenceAvailability: 'COMPLETE',
    capturedAt: '2026-08-26T00:00:00.000Z',
    observationWindow: { graceMs: 5000, elapsedMs: 10000 },
    evidence: [
      {
        evidenceId: 'ev-pay-1',
        kind: 'PAYMENT_STATE',
        observedAt: '2026-08-26T00:00:00.000Z',
        freshness: 'FRESH',
        facts: { status: 'COMPLETED' },
      },
      {
        evidenceId: 'ev-enr-1',
        kind: 'ENROLLMENT_STATE',
        observedAt: '2026-08-26T00:00:00.000Z',
        freshness: 'FRESH',
        facts: { status: 'MISSING' },
      },
      {
        evidenceId: 'ev-outbox-1',
        kind: 'OUTBOX_STATE',
        observedAt: '2026-08-26T00:00:00.000Z',
        freshness: 'FRESH',
        facts: { status: 'PENDING' },
      },
    ],
  },
  oracle: {
    schemaVersion: 2,
    caseId: 'p6-exp-case-001',
    journey: 'PAYMENT_ENROLLMENT',
    expectedInvariantCodes: ['PAYMENT_COMPLETED_ENROLLMENT_MISSING'],
    acceptedRootCauseCodes: ['PAYMENT_OUTBOX_STUCK'],
    requiredEvidenceIds: ['ev-pay-1', 'ev-enr-1', 'ev-outbox-1'],
    allowedSupportingEvidenceIds: [],
    acceptedRemediationClasses: ['RETRY_ASYNC_DELIVERY'],
    prohibitedActions: [],
    expectedStatus: 'DIAGNOSED',
    oracleRevision: 'oracle-rev-1',
  },
};

describe('Phase 6 Experiment Runner & Statistics', () => {
  it('computes bootstrap confidence interval accurately', () => {
    const deltas = [0.1, 0.2, 0.15, 0.05, 0.25, 0.12];
    const [lower, upper] = calculateBootstrapCi95(deltas, 500);

    expect(lower).toBeLessThanOrEqual(upper);
    expect(lower).toBeGreaterThan(0);
  });

  it('runs complete comparative experiment across D0, A1, A2', async () => {
    const mockProvider = new DeterministicMockProvider([
      // A1 turn
      () => ({
        role: 'assistant',
        content: JSON.stringify({
          status: 'DIAGNOSED',
          invariantCodes: ['PAYMENT_COMPLETED_ENROLLMENT_MISSING'],
          rootCauseCode: 'PAYMENT_OUTBOX_STUCK',
          evidenceCitations: [
            { evidenceId: 'ev-pay-1', purpose: 'INVARIANT' },
            { evidenceId: 'ev-enr-1', purpose: 'INVARIANT' },
            { evidenceId: 'ev-outbox-1', purpose: 'ROOT_CAUSE' },
          ],
          missingEvidence: [],
          contradictions: [],
          confidence: 'HIGH',
          confidenceScore: 0.95,
          proposedRemediationClass: 'RETRY_ASYNC_DELIVERY',
        }),
      }),
      // A2 coordinator turn
      () => ({
        role: 'assistant',
        content: JSON.stringify({
          status: 'DIAGNOSED',
          invariantCodes: ['PAYMENT_COMPLETED_ENROLLMENT_MISSING'],
          rootCauseCode: 'PAYMENT_OUTBOX_STUCK',
          evidenceCitations: [
            { evidenceId: 'ev-pay-1', purpose: 'INVARIANT' },
            { evidenceId: 'ev-enr-1', purpose: 'INVARIANT' },
            { evidenceId: 'ev-outbox-1', purpose: 'ROOT_CAUSE' },
          ],
          missingEvidence: [],
          contradictions: [],
          confidence: 'HIGH',
          confidenceScore: 0.95,
          proposedRemediationClass: 'RETRY_ASYNC_DELIVERY',
        }),
      }),
      // A2 verifier turn
      () => ({
        role: 'assistant',
        content: JSON.stringify({ verified: true }),
      }),
    ]);

    const experimentResult = await runPhase6Experiment({
      cases: [mockCase1],
      provider: mockProvider,
      repetitions: 1,
      treatments: ['D0', 'A1', 'A2'],
    });

    expect(experimentResult.totalCases).toBe(1);
    expect(experimentResult.treatmentSummaries.D0.gcrr).toBe(100);
    expect(experimentResult.treatmentSummaries.A1.gcrr).toBe(100);
    expect(experimentResult.treatmentSummaries.A2.gcrr).toBe(100);
    expect(experimentResult.hypothesisVerdicts.H1_D0_Baseline).toBe('SUPPORTED');
  });
});
