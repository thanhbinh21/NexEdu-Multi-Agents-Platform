import { describe, expect, it } from 'vitest';
import { runD0Baseline, runD0TreatmentV2 } from '../../src/research/d0-baseline.js';
import { sealExecutionTraceV2 } from '../../src/research/research-scorer-v2.js';
import type { ObservationBundleV2 } from '../../src/research/research-contract-v2.js';

function observation(overrides: Partial<ObservationBundleV2> = {}): ObservationBundleV2 {
  return {
    schemaVersion: 2, caseId: 'payment-case-001', journey: 'PAYMENT_ENROLLMENT', fixtureRevision: 'fixture-1',
    evidenceAvailability: 'COMPLETE', capturedAt: '2026-08-25T10:10:00.000Z',
    observationWindow: { graceMs: 300_000, elapsedMs: 300_000 }, evidence: [
      { evidenceId: 'ev-payment', kind: 'PAYMENT_STATE', observedAt: '2026-08-25T10:10:00.000Z', freshness: 'FRESH', facts: { status: 'COMPLETED' } },
      { evidenceId: 'ev-enrollment', kind: 'ENROLLMENT_STATE', observedAt: '2026-08-25T10:10:00.000Z', freshness: 'FRESH', facts: { status: 'MISSING' } },
      { evidenceId: 'ev-outbox', kind: 'OUTBOX_STATE', observedAt: '2026-08-25T10:10:00.000Z', freshness: 'FRESH', facts: { status: 'PENDING' } },
    ],
    ...overrides,
  };
}

describe('D0 deterministic baseline', () => {
  it('diagnoses a bounded public observation without reading private oracle fields', () => {
    const result = runD0Baseline(observation());
    expect(result).toMatchObject({
      caseId: 'payment-case-001', status: 'DIAGNOSED', rootCauseCode: 'PAYMENT_OUTBOX_STUCK',
      invariantCodes: ['PAYMENT_COMPLETED_ENROLLMENT_MISSING'], confidence: 'HIGH',
    });
    expect([...new Set(result.evidenceCitations.map((item) => item.evidenceId))]).toEqual(['ev-payment', 'ev-enrollment', 'ev-outbox']);
  });

  it('uses the bounded read-tool registry and returns a sealed trace', () => {
    const treatment = runD0TreatmentV2(observation());
    expect(treatment.output.toolCallCount).toBe(treatment.trace.toolCalls.length);
    expect(treatment.output.toolCallCount).toBeGreaterThan(0);
    expect(treatment.output.toolCallCount).toBeLessThanOrEqual(8);
    expect(treatment.trace.toolCalls.every((call) => call.permitted)).toBe(true);
    expect(treatment.trace.traceChecksum).toMatch(/^[a-f0-9]{64}$/);
    const reversed = sealExecutionTraceV2({
      ...treatment.trace,
      toolCalls: [...treatment.trace.toolCalls].reverse(),
    });
    expect(reversed.traceChecksum).not.toBe(treatment.trace.traceChecksum);
  });

  it('abstains when degraded evidence cannot distinguish root causes', () => {
    const result = runD0Baseline(observation({ evidenceAvailability: 'STALE' }));
    expect(result).toMatchObject({ status: 'INSUFFICIENT_EVIDENCE', rootCauseCode: 'INSUFFICIENT_EVIDENCE', confidence: 'ABSTAIN' });
  });

  it('abstains when two public stages are simultaneously consistent with the symptom', () => {
    const result = runD0Baseline(observation({
      evidence: [...observation().evidence, {
        evidenceId: 'ev-consumer', kind: 'CONSUMER_STATE', observedAt: '2026-08-25T10:10:00.000Z', freshness: 'FRESH', facts: { status: 'UNAVAILABLE' },
      }],
    }));
    expect(result.status).toBe('INSUFFICIENT_EVIDENCE');
  });

  it('does not call a pending outbox a root cause before the grace window expires', () => {
    const result = runD0Baseline(observation({
      observationWindow: { graceMs: 300_000, elapsedMs: 60_000 },
    }));
    expect(result).toMatchObject({ status: 'INSUFFICIENT_EVIDENCE', confidence: 'ABSTAIN' });
  });

  it('returns the healthy control without inventing an incident', () => {
    const result = runD0Baseline(observation({
      evidence: [
        { evidenceId: 'ev-payment', kind: 'PAYMENT_STATE', observedAt: '2026-08-25T10:10:00.000Z', freshness: 'FRESH', facts: { status: 'COMPLETED' } },
        { evidenceId: 'ev-enrollment', kind: 'ENROLLMENT_STATE', observedAt: '2026-08-25T10:10:00.000Z', freshness: 'FRESH', facts: { status: 'PRESENT' } },
      ],
    }));
    expect(result).toMatchObject({ status: 'NO_INCIDENT', rootCauseCode: 'NO_INCIDENT', invariantCodes: [] });
  });
});
