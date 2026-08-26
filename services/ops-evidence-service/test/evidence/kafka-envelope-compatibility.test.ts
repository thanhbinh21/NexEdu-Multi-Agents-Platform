import { describe, expect, it } from 'vitest';
import { isEvidenceEnvelopeIngestible, parseEvidenceKafkaEnvelope } from '../../src/evidence/kafka-envelope-compatibility.js';

describe('parseEvidenceKafkaEnvelope', () => {
  it('accepts a legacy envelope while requiring correlation metadata on schema v1', () => {
    expect(parseEvidenceKafkaEnvelope(JSON.stringify({
      event_id: 'legacy-event-1', event_type: 'payment.order.completed', timestamp: '2026-08-20T10:00:00.000Z', trace_id: 'trace-1', data: { order_id: 'order-1' },
    }), 'payment.order.completed')).toMatchObject({ ok: true });

    expect(parseEvidenceKafkaEnvelope(JSON.stringify({
      event_id: 'v1-event-1', event_type: 'payment.order.completed', schema_version: 1, timestamp: '2026-08-20T10:00:00.000Z', trace_id: 'trace-1', data: { order_id: 'order-1' },
    }), 'payment.order.completed')).toEqual({ ok: false, reason: 'MISSING_CORRELATION_ID' });
  });

  it('rejects invalid JSON and a topic/event-type mismatch without returning raw data', () => {
    expect(parseEvidenceKafkaEnvelope('{bad json', 'payment.order.completed')).toEqual({ ok: false, reason: 'INVALID_JSON' });
    expect(parseEvidenceKafkaEnvelope(JSON.stringify({
      event_id: 'event-1', event_type: 'learning.enrollment.created', timestamp: '2026-08-20T10:00:00.000Z', trace_id: 'trace-1', data: { order_id: 'order-1' },
    }), 'payment.order.completed')).toEqual({ ok: false, reason: 'EVENT_TYPE_TOPIC_MISMATCH' });
  });

  it('quarantines a future schema until an explicit compatibility decision exists', () => {
    expect(parseEvidenceKafkaEnvelope(JSON.stringify({
      event_id: 'v2-event-1', event_type: 'payment.order.completed', schema_version: 2, timestamp: '2026-08-20T10:00:00.000Z', trace_id: 'trace-1', correlation_id: 'order-1', data: { order_id: 'order-1' },
    }), 'payment.order.completed')).toEqual({ ok: false, reason: 'UNSUPPORTED_SCHEMA_VERSION' });
  });

  it('rejects a structurally valid event that cannot become normalized evidence', () => {
    expect(isEvidenceEnvelopeIngestible({
      event_id: 'event-1', event_type: 'payment.order.completed', timestamp: '2026-08-20T10:00:00.000Z', trace_id: 'trace-1', data: {},
    }, 'payment-service')).toEqual({ ok: false, reason: 'INVALID_EVIDENCE_PAYLOAD' });
  });
});
