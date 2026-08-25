import { describe, expect, it } from 'vitest';
import { runD0Baseline } from './d0-baseline.js';
import type { ObservationBundleV2 } from './research-contract-v2.js';

function observation(overrides: Partial<ObservationBundleV2> = {}): ObservationBundleV2 {
  return {
    schemaVersion: 2, caseId: 'payment-case-001', journey: 'PAYMENT_ENROLLMENT', fixtureRevision: 'fixture-1',
    evidenceAvailability: 'COMPLETE', capturedAt: '2026-08-25T10:10:00.000Z', evidence: [
      { evidenceId: 'ev-payment', kind: 'PAYMENT_STATE', observedAt: '2026-08-25T10:10:00.000Z', freshness: 'FRESH', facts: { status: 'COMPLETED' } },
      { evidenceId: 'ev-enrollment', kind: 'ENROLLMENT_STATE', observedAt: '2026-08-25T10:10:00.000Z', freshness: 'FRESH', facts: { status: 'MISSING' } },
      { evidenceId: 'ev-outbox', kind: 'OUTBOX_STATE', observedAt: '2026-08-25T10:10:00.000Z', freshness: 'FRESH', facts: { status: 'STUCK' } },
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
    expect(result.evidenceCitations.map((item) => item.evidenceId)).toEqual(['ev-payment', 'ev-enrollment', 'ev-outbox']);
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
