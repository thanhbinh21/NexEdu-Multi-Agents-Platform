import { describe, expect, it } from 'vitest';
import { correlationForOutboxEvent } from '../../src/infrastructure/messaging/event-lineage.js';

describe('correlationForOutboxEvent', () => {
  it('uses the order business key for enrollment events even when Kafka partitions by user', () => {
    expect(correlationForOutboxEvent('learning.enrollment.created', {
      order_id: 'order-1', user_id: 'user-1',
    }, 'user-1')).toBe('order-1');
  });

  it('uses the enrollment business key for completion and certificate events', () => {
    expect(correlationForOutboxEvent('learning.completion.decided.v1', { enrollment_id: 'enrollment-1' }, 'enrollment-1')).toBe('enrollment-1');
    expect(correlationForOutboxEvent('learning.certificate.issued.v1', { enrollment_id: 'enrollment-1' }, 'enrollment-1')).toBe('enrollment-1');
  });

  it('preserves the existing event key for unsupported or malformed payloads', () => {
    expect(correlationForOutboxEvent('learning.qa.question.created.v1', { recipient_user_id: 'user-1' }, 'user-1')).toBe('user-1');
    expect(correlationForOutboxEvent('learning.enrollment.created', {}, 'user-1')).toBe('user-1');
  });
});
