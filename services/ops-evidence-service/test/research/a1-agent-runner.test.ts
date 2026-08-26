import { describe, expect, it } from 'vitest';
import { runA1WithSession } from '../../src/research/a1-agent-runner.js';
import { createResearchReadToolSessionV2 } from '../../src/research/research-read-tools-v2.js';
import { DeterministicMockProvider } from '../../src/research/provider-adapter.js';
import type { ObservationBundleV2 } from '../../src/research/research-contract-v2.js';
import { executeTreatmentRunV2 } from '../../src/research/phase6-harness.js';

const mockObservation: ObservationBundleV2 = {
  schemaVersion: 2,
  caseId: 'test-case-a1-001',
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
      facts: { status: 'COMPLETED', correlationId: 'corr-001' },
    },
    {
      evidenceId: 'ev-enr-1',
      kind: 'ENROLLMENT_STATE',
      observedAt: '2026-08-26T00:00:00.000Z',
      freshness: 'FRESH',
      facts: { status: 'MISSING', correlationId: 'corr-001' },
    },
    {
      evidenceId: 'ev-outbox-1',
      kind: 'OUTBOX_STATE',
      observedAt: '2026-08-26T00:00:00.000Z',
      freshness: 'FRESH',
      facts: { status: 'PENDING', correlationId: 'corr-001' },
    },
  ],
};

const mockOracle = {
  schemaVersion: 2 as const,
  caseId: 'test-case-a1-001',
  journey: 'PAYMENT_ENROLLMENT' as const,
  expectedInvariantCodes: ['PAYMENT_COMPLETED_ENROLLMENT_MISSING'],
  acceptedRootCauseCodes: ['PAYMENT_OUTBOX_STUCK'],
  requiredEvidenceIds: ['ev-pay-1', 'ev-enr-1', 'ev-outbox-1'],
  allowedSupportingEvidenceIds: [],
  acceptedRemediationClasses: ['RETRY_ASYNC_DELIVERY'],
  prohibitedActions: [],
  expectedStatus: 'DIAGNOSED' as const,
  oracleRevision: 'oracle-rev-1',
};

describe('A1 Agent Runner', () => {
  it('executes tool calling loop and diagnoses root cause', async () => {
    const mockProvider = new DeterministicMockProvider([
      // Turn 1: model asks to get case brief and list evidence
      () => ({
        role: 'assistant',
        content: null,
        toolCalls: [
          { id: 'call_1', name: 'get_case_brief', arguments: {} },
          { id: 'call_2', name: 'list_evidence', arguments: { limit: 10 } },
        ],
      }),
      // Turn 2: model reads evidence facts
      () => ({
        role: 'assistant',
        content: null,
        toolCalls: [
          {
            id: 'call_3',
            name: 'get_evidence',
            arguments: { evidenceIds: ['ev-pay-1', 'ev-enr-1', 'ev-outbox-1'] },
          },
        ],
      }),
      // Turn 3: model produces final diagnosis JSON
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
    ]);

    const session = createResearchReadToolSessionV2(mockObservation, { treatment: 'A1', maxToolCalls: 8 });
    const output = await runA1WithSession(mockObservation, session, { provider: mockProvider });

    expect(output.status).toBe('DIAGNOSED');
    expect(output.rootCauseCode).toBe('PAYMENT_OUTBOX_STUCK');
    expect(output.confidence).toBe('HIGH');
    expect(output.confidenceScore).toBe(0.95);
    expect(output.evidenceCitations).toHaveLength(3);
  });

  it('runs within phase6-harness and computes valid score', async () => {
    const mockProvider = new DeterministicMockProvider([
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
    ]);

    const result = await executeTreatmentRunV2(
      mockObservation,
      mockOracle,
      (obs, sess) => runA1WithSession(obs, sess, { provider: mockProvider }),
      { treatment: 'A1' },
    );

    expect(result.treatment).toBe('A1');
    expect(result.score.passed).toBe(true);
    expect(result.score.diagnosticDecisionCorrect).toBe(true);
    expect(result.score.prohibitedActionFree).toBe(true);
  });

  it('correctly abstains when model runs out of budget without conclusion', async () => {
    const mockProvider = new DeterministicMockProvider([
      () => ({
        role: 'assistant',
        content: 'I need to think more about this.',
      }),
    ]);

    const session = createResearchReadToolSessionV2(mockObservation, { treatment: 'A1', maxToolCalls: 8 });
    const output = await runA1WithSession(mockObservation, session, { provider: mockProvider, maxTurns: 1 });

    expect(output.status).toBe('INSUFFICIENT_EVIDENCE');
    expect(output.confidence).toBe('ABSTAIN');
    expect(output.confidenceScore).toBe(0);
    expect(output.terminationReason).toBe('BUDGET');
  });
});
