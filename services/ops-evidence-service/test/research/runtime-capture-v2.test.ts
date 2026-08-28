import { describe, expect, it } from 'vitest';
import { captureObservationBundleV22, toPublicEvidenceV22 } from '../../src/research/runtime-capture-v2.js';

const hash = 'a'.repeat(64);
const row = {
  evidenceId: 'runtime-001', evidenceType: 'payment.order.completed', sourceService: 'payment-service',
  sourceEventId: 'evt-001', sourceSchemaVersion: 1, occurredAt: '2026-08-28T10:00:00.000Z',
  observedAt: '2026-08-28T10:00:01.000Z', correlationId: 'order-001', causationId: null,
  freshness: 'FRESH' as const, payloadChecksum: hash, facts: { status: 'COMPLETED' },
};

describe('runtime capture v2.2', () => {
  it('serializes bounded facts with typed provenance and checksums', () => {
    const evidence = toPublicEvidenceV22(row);
    expect(evidence).toMatchObject({ kind: 'PAYMENT_STATE', provenance: {
      sourceService: 'payment-service', sourceEventType: 'payment.order.completed', sourceEventId: 'evt-001',
      correlationId: 'order-001', payloadChecksum: hash,
    } });
    expect(evidence.provenance?.factChecksum).toMatch(/^[a-f0-9]{64}$/);
  });

  it('builds a validated observation and rejects unsupported event types', () => {
    expect(captureObservationBundleV22({
      caseId: 'runtime-case-001', journey: 'PAYMENT_ENROLLMENT', fixtureRevision: 'runtime-v2.2',
      capturedAt: row.observedAt, graceMs: 300000, elapsedMs: 300000, rows: [row],
    })).toMatchObject({ evidenceAvailability: 'COMPLETE', evidence: [{ provenance: { sourceEventId: 'evt-001' } }] });
    expect(() => toPublicEvidenceV22({ ...row, evidenceType: 'unknown.event' })).toThrow(/unsupported/i);
  });
});

