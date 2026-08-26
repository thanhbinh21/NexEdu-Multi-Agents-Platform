import { describe, expect, it } from 'vitest';
import { isEvidenceKafkaConsumerEnabled, projectionRefreshForEnvelope } from '../../src/evidence/evidence-kafka.consumer.js';

describe('isEvidenceKafkaConsumerEnabled', () => {
  it('defaults to safe-off even when a broker is configured', () => {
    expect(isEvidenceKafkaConsumerEnabled({ KAFKA_BROKER: 'localhost:9092' })).toBe(false);
  });

  it('requires both the explicit enable flag and a broker', () => {
    expect(isEvidenceKafkaConsumerEnabled({ ENABLE_EVIDENCE_KAFKA_CONSUMER: 'true', KAFKA_BROKER: 'localhost:9092' })).toBe(true);
    expect(isEvidenceKafkaConsumerEnabled({ ENABLE_EVIDENCE_KAFKA_CONSUMER: 'true' })).toBe(false);
  });
});

describe('projectionRefreshForEnvelope', () => {
  it('selects the journey-specific key instead of transport correlation', () => {
    expect(projectionRefreshForEnvelope({ event_type: 'payment.order.completed', data: { order_id: 'order-1' } })).toEqual({ journey: 'PAYMENT_ENROLLMENT', key: 'order-1' });
    expect(projectionRefreshForEnvelope({ event_type: 'learning.certificate.issued.v1', data: { enrollment_id: 'enrollment-1' } })).toEqual({ journey: 'COMPLETION_CERTIFICATE', key: 'enrollment-1' });
  });

  it('does not refresh a projection when its stable journey key is absent', () => {
    expect(projectionRefreshForEnvelope({ event_type: 'learning.completion.decided.v1', data: {} })).toBeNull();
  });
});
