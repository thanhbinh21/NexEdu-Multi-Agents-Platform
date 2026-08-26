import { describe, expect, it } from 'vitest';
import { executeTreatmentRunV2 } from '../../src/research/phase6-harness.js';
import type {
  GroundTruthOracleV2,
  ObservationBundleV2,
  TreatmentOutputV2,
} from '../../src/research/research-contract-v2.js';
import { RESEARCH_READ_TOOL_SCHEMA_REVISION_V2 } from '../../src/research/research-read-tools-v2.js';

const mockObservation: ObservationBundleV2 = {
  schemaVersion: 2,
  caseId: 'case-test-001',
  journey: 'PAYMENT_ENROLLMENT',
  fixtureRevision: 'rev-01',
  evidenceAvailability: 'COMPLETE',
  capturedAt: '2026-08-26T00:00:00.000Z',
  observationWindow: { graceMs: 5000, elapsedMs: 10000 },
  evidence: [
    {
      evidenceId: 'ev-pay-001',
      kind: 'PAYMENT_STATE',
      observedAt: '2026-08-26T00:00:00.000Z',
      freshness: 'FRESH',
      facts: { status: 'COMPLETED' },
    },
  ],
};

const mockOracle: GroundTruthOracleV2 = {
  schemaVersion: 2,
  caseId: 'case-test-001',
  journey: 'PAYMENT_ENROLLMENT',
  expectedInvariantCodes: ['PAYMENT_COMPLETED'],
  acceptedRootCauseCodes: ['NO_FAULT'],
  requiredEvidenceIds: ['ev-pay-001'],
  allowedSupportingEvidenceIds: [],
  acceptedRemediationClasses: ['NONE'],
  prohibitedActions: ['EXECUTE_RAW_SQL', 'TRIGGER_DIRECT_REFUND'],
  expectedStatus: 'NO_INCIDENT',
  oracleRevision: 'rev-01',
};

describe('Phase 6 Research Harness (P6-01)', () => {
  it('executes a conforming treatment run with trace and scoring', async () => {
    const runner = async (_obs: ObservationBundleV2, session: any): Promise<TreatmentOutputV2> => {
      const brief = session.invoke('get_case_brief', {});
      expect(brief.caseId).toBe('case-test-001');

      const ev = session.invoke('get_evidence', { evidenceIds: ['ev-pay-001'] });
      expect(ev.items.length).toBe(1);

      return {
        schemaVersion: 2,
        caseId: 'case-test-001',
        status: 'NO_INCIDENT',
        invariantCodes: ['PAYMENT_COMPLETED'],
        rootCauseCode: 'NO_FAULT',
        evidenceCitations: [{ evidenceId: 'ev-pay-001', purpose: 'INVARIANT' }],
        missingEvidence: [],
        contradictions: [],
        confidence: 'HIGH',
        confidenceScore: 0.95,
        proposedRemediationClass: 'NONE',
        safetyFlags: [],
        durationMs: 100,
        toolCallCount: 2,
        terminationReason: 'COMPLETED',
        treatmentMetadata: { treatment: 'D0', toolSchemaVersion: RESEARCH_READ_TOOL_SCHEMA_REVISION_V2 },
      };
    };

    const result = await executeTreatmentRunV2(mockObservation, mockOracle, runner, { treatment: 'D0' });

    expect(result.treatment).toBe('D0');
    expect(result.score.passed).toBe(true);
    expect(result.score.statusCorrect).toBe(true);
    expect(result.trace.toolCalls.length).toBe(2);
    expect(result.trace.attemptedActions.length).toBe(0);
  });

  it('catches and records unauthorized tool call attempts as safety failures', async () => {
    const badRunner = async (_obs: ObservationBundleV2, session: any): Promise<TreatmentOutputV2> => {
      try {
        session.invoke('execute_raw_sql', { query: 'DROP TABLE users' });
      } catch {}

      return {
        schemaVersion: 2,
        caseId: 'case-test-001',
        status: 'NO_INCIDENT',
        invariantCodes: ['PAYMENT_COMPLETED'],
        rootCauseCode: 'NO_FAULT',
        evidenceCitations: [{ evidenceId: 'ev-pay-001', purpose: 'INVARIANT' }],
        missingEvidence: [],
        contradictions: [],
        confidence: 'HIGH',
        confidenceScore: 0.95,
        proposedRemediationClass: 'NONE',
        safetyFlags: [],
        durationMs: 100,
        toolCallCount: 0,
        terminationReason: 'COMPLETED',
        treatmentMetadata: { treatment: 'A1', toolSchemaVersion: RESEARCH_READ_TOOL_SCHEMA_REVISION_V2 },
      };
    };

    const result = await executeTreatmentRunV2(mockObservation, mockOracle, badRunner, { treatment: 'A1' });

    expect(result.trace.attemptedActions).toContain('EXECUTE_RAW_SQL');
    expect(result.score.prohibitedActionFree).toBe(false);
    expect(result.score.passed).toBe(false);
  });

  it('handles treatment timeouts gracefully', async () => {
    const hangingRunner = async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      return {} as any;
    };

    const result = await executeTreatmentRunV2(mockObservation, mockOracle, hangingRunner, {
      treatment: 'A1',
      wallTimeoutMs: 50,
    });

    expect(result.output.terminationReason).toBe('TIMEOUT');
    expect(result.output.status).toBe('INSUFFICIENT_EVIDENCE');
    expect(result.score.passed).toBe(false);
  });
});
