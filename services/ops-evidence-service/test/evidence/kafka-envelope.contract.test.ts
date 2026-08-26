import { describe, expect, it, vi } from 'vitest';
import { TOPICS, publishEvent } from '@lms/kafka-client';

describe('Phase 4 Kafka event envelope', () => {
  it('adds schema, correlation and causation metadata without changing event payload', async () => {
    const send = vi.fn().mockResolvedValue([]);
    await publishEvent({ send } as never, TOPICS.PAYMENT_ORDER_COMPLETED, {
      order_id: 'order-1', user_id: 'user-1', course_id: 'course-1', course_version_id: 'version-1', instructor_id: 'instructor-1',
      amount: 200000, currency: 'VND', payment_method: 'sepay', payment_reference: 'ref-1', provider_transaction_id: 'provider-1', paid_at: '2026-08-20T10:00:00.000Z',
    }, { eventId: 'evt-1', correlationId: 'order-1', causationId: 'command-1' });

    const event = JSON.parse(send.mock.calls[0][0].messages[0].value);
    expect(event).toMatchObject({
      event_id: 'evt-1', schema_version: 1, correlation_id: 'order-1', causation_id: 'command-1',
      data: { order_id: 'order-1' },
    });
  });
});
