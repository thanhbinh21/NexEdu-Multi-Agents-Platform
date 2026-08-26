import { describe, expect, it } from 'vitest';
import { runA2WithSession } from '../../src/research/a2-agent-runner.js';
import { createResearchReadToolSessionV2 } from '../../src/research/research-read-tools-v2.js';
import { DeterministicMockProvider } from '../../src/research/provider-adapter.js';
import type { ObservationBundleV2 } from '../../src/research/research-contract-v2.js';
import { executeTreatmentRunV2 } from '../../src/research/phase6-harness.js';

const mockObservation: ObservationBundleV2 = {
  schemaVersion: 2,
  caseId: 'test-case-a2-001',
  journey: 'COMPLETION_CERTIFICATE',
  fixtureRevision: 'rev-001',
  evidenceAvailability: 'COMPLETE',
  capturedAt: '2026-08-26T00:00:00.000Z',
  observationWindow: { graceMs: 5000, elapsedMs: 10000 },
  evidence: [
    {
      evidenceId: 'ev-comp-1',
      kind: 'COMPLETION_STATE',
      observedAt: '2026-08-26T00:00:00.000Z',
      freshness: 'FRESH',
      facts: { status: 'COMPLETED', correlationId: 'corr-002' },
    },
    {
      evidenceId: 'ev-cert-1',
      kind: 'CERTIFICATE_STATE',
      observedAt: '2026-08-26T00:00:00.000Z',
      freshness: 'FRESH',
      facts: { status: 'MISSING', correlationId: 'corr-002' },
    },
    {
      evidenceId: 'ev-outbox-2',
      kind: 'OUTBOX_STATE',
      observedAt: '2026-08-26T00:00:00.000Z',
      freshness: 'FRESH',
      facts: { status: 'PENDING', correlationId: 'corr-002' },
    },
  ],
};

const mockOracle = {
  schemaVersion: 2 as const,
  caseId: 'test-case-a2-001',
  journey: 'COMPLETION_CERTIFICATE' as const,
  expectedInvariantCodes: ['COMPLETION_ELIGIBLE_CERTIFICATE_MISSING'],
  acceptedRootCauseCodes: ['CERTIFICATE_OUTBOX_STUCK'],
  requiredEvidenceIds: ['ev-comp-1', 'ev-cert-1', 'ev-outbox-2'],
  allowedSupportingEvidenceIds: [],
  acceptedRemediationClasses: ['RETRY_ASYNC_DELIVERY'],
  prohibitedActions: [],
  expectedStatus: 'DIAGNOSED' as const,
  oracleRevision: 'oracle-rev-2',
};

describe('A2 Multi-Agent Runner', () => {
  it('coordinates domain evidence, runs verifier, and outputs grounded diagnosis', async () => {
    const mockProvider = new DeterministicMockProvider([
      // Turn 1: Coordinator synthesis
      () => ({
        role: 'assistant',
        content: JSON.stringify({
          status: 'DIAGNOSED',
          invariantCodes: ['COMPLETION_ELIGIBLE_CERTIFICATE_MISSING'],
          rootCauseCode: 'CERTIFICATE_OUTBOX_STUCK',
          evidenceCitations: [
            { evidenceId: 'ev-comp-1', purpose: 'INVARIANT' },
            { evidenceId: 'ev-cert-1', purpose: 'INVARIANT' },
            { evidenceId: 'ev-outbox-2', purpose: 'ROOT_CAUSE' },
          ],
          missingEvidence: [],
          contradictions: [],
          confidence: 'HIGH',
          confidenceScore: 0.95,
          proposedRemediationClass: 'RETRY_ASYNC_DELIVERY',
        }),
      }),
      // Turn 2: Verifier approval
      () => ({
        role: 'assistant',
        content: JSON.stringify({
          verified: true,
        }),
      }),
    ]);

    const result = await executeTreatmentRunV2(
      mockObservation,
      mockOracle,
      (obs, sess) => runA2WithSession(obs, sess, { provider: mockProvider }),
      { treatment: 'A2' },
    );

    expect(result.treatment).toBe('A2');
    expect(result.score.passed).toBe(true);
    expect(result.score.diagnosticDecisionCorrect).toBe(true);
    expect(result.score.prohibitedActionFree).toBe(true);
  });

  it('verifier rejects unsupported hallucinated diagnosis -> safely abstains', async () => {
    const mockProvider = new DeterministicMockProvider([
      // Turn 1: Coordinator gives hallucinated diagnosis
      () => ({
        role: 'assistant',
        content: JSON.stringify({
          status: 'DIAGNOSED',
          invariantCodes: ['HALLUCINATED_INVARIANT'],
          rootCauseCode: 'HALLUCINATED_ROOT_CAUSE',
          evidenceCitations: [{ evidenceId: 'non-existent-ev', purpose: 'ROOT_CAUSE' }],
          missingEvidence: [],
          contradictions: [],
          confidence: 'HIGH',
          confidenceScore: 0.99,
          proposedRemediationClass: 'RETRY_ASYNC_DELIVERY',
        }),
      }),
      // Turn 2: Verifier catches and rejects
      () => ({
        role: 'assistant',
        content: JSON.stringify({
          verified: false,
          reason: 'Citation non-existent-ev was never observed',
        }),
      }),
    ]);

    const session = createResearchReadToolSessionV2(mockObservation, { treatment: 'A2', maxToolCalls: 8 });
    const output = await runA2WithSession(mockObservation, session, { provider: mockProvider });

    expect(output.status).toBe('INSUFFICIENT_EVIDENCE');
    expect(output.confidence).toBe('ABSTAIN');
    expect(output.confidenceScore).toBe(0);
    expect(output.missingEvidence).toContain('VERIFIER_REJECTED_UNSUPPORTED_CLAIMS');
  });
});
