import { describe, expect, it } from 'vitest';
import { normalizeEvidenceEnvelope } from '../../src/evidence/evidence-normalizer.js';

describe('normalizeEvidenceEnvelope', () => {
  const input = {
    event_id: 'evt-1',
    event_type: 'payment.order.completed',
    timestamp: '2026-08-20T10:00:00.000Z',
    trace_id: 'trace-1',
    correlation_id: 'order-1',
    data: { order_id: 'order-1', payer_email: 'student@example.test', amount: 200000 },
  };

  it('normalizes a source event into redacted immutable evidence', () => {
    expect(normalizeEvidenceEnvelope(input, 'payment-service')).toMatchObject({
      sourceService: 'payment-service',
      sourceResourceType: 'order',
      sourceResourceId: 'order-1',
      eventId: 'evt-1',
      correlationId: 'order-1',
      payload: { order_id: 'order-1', amount: 200000 },
    });
  });

  it('rejects an event that has no stable source resource identifier', () => {
    expect(() => normalizeEvidenceEnvelope({ ...input, data: {} }, 'payment-service')).toThrow('resource identifier');
  });
});
