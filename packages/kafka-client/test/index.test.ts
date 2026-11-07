import { describe, expect, it, vi } from 'vitest';
import type { Consumer, EachMessagePayload, Producer } from 'kafkajs';
import {
  TOPICS,
  CreatorPathOrderCompletedSchema,
  PaymentEarningHeldSchema,
  PayoutRequestedSchema,
  PAYOUT_REQUESTED_RETRY,
  consumeTopicRoutes,
  ensureKafkaTopics,
  kafka,
  type KafkaEventEnvelope,
  type RetryPolicy,
} from '../src/index';
import { z } from 'zod';

function payload(topic: string, value: string, headers: Record<string, string> = {}): EachMessagePayload {
  return {
    topic,
    partition: 0,
    message: {
      offset: '4',
      key: Buffer.from('entity-1'),
      value: Buffer.from(value),
      headers,
    },
    heartbeat: vi.fn(),
    pause: vi.fn(),
  } as unknown as EachMessagePayload;
}

function fakeKafka() {
  let eachMessage: ((message: EachMessagePayload) => Promise<void>) | undefined;
  const consumer = {
    subscribe: vi.fn().mockResolvedValue(undefined),
    run: vi.fn(async (options: { eachMessage: (message: EachMessagePayload) => Promise<void> }) => {
      eachMessage = options.eachMessage;
    }),
    commitOffsets: vi.fn().mockResolvedValue(undefined),
    dispatch: (message: EachMessagePayload) => eachMessage!(message),
  };
  const producer = { send: vi.fn().mockResolvedValue(undefined) };
  return { consumer, producer, dispatch: (message: EachMessagePayload) => consumer.dispatch(message) };
}

const retry: RetryPolicy = {
  mainTopic: TOPICS.PAYMENT_ORDER_COMPLETED,
  retryChain: [{ topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S, delayMs: 0 }],
  deadLetterTopic: TOPICS.DEAD_LETTER,
};

const event: KafkaEventEnvelope<{ id: string }> = {
  event_id: 'event-1',
  event_type: TOPICS.PAYMENT_ORDER_COMPLETED,
  timestamp: new Date().toISOString(),
  trace_id: 'trace-1',
  data: { id: 'entity-1' },
};

describe('consumeTopicRoutes', () => {
  it('validates finance notifications and rejects bank data from payout events', () => {
    expect(PaymentEarningHeldSchema.safeParse({
      earning_id: '123e4567-e89b-12d3-a456-426614174001',
      order_id: '123e4567-e89b-12d3-a456-426614174002',
      creator_id: 'creator-1',
      amount_vnd: 50_000,
      available_at: '2026-01-01T00:00:00.000Z',
    }).success).toBe(true);
    expect(PayoutRequestedSchema.safeParse({
      payout_id: '123e4567-e89b-12d3-a456-426614174001',
      creator_id: 'creator-1',
      amount_vnd: 50_000,
      requested_at: '2026-01-01T00:00:00.000Z',
      bank_account: '1234567890',
    }).success).toBe(false);
    expect(PAYOUT_REQUESTED_RETRY.retryChain.map((step) => step.delayMs)).toEqual([30_000, 30_000]);
  });

  it('durably schedules retry without sleeping in the business handler', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
      const kafka = fakeKafka();
      const message = payload(TOPICS.PAYMENT_ORDER_COMPLETED, JSON.stringify(event));
      await consumeTopicRoutes(kafka.consumer as unknown as Consumer, kafka.producer as unknown as Producer, {
        routes: [{ topic: TOPICS.PAYMENT_ORDER_COMPLETED, consumerId: 'test.handler',
          handler: vi.fn().mockRejectedValue(new Error('temporary failure')),
          retry: { ...retry, retryChain: [
            { topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S, delayMs: 30_000 },
            { topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S_2, delayMs: 30_000 },
          ] },
        }],
      });
      const pending = kafka.dispatch(message);
      await pending;
      expect(kafka.producer.send).toHaveBeenCalledOnce();
      expect(kafka.producer.send).toHaveBeenCalledWith(expect.objectContaining({
        topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S,
        messages: [expect.objectContaining({
          headers: expect.objectContaining({
            'x-retry-count': '1',
            'x-due-at': expect.any(String),
            'x-failure-code': 'HANDLER_FAILED',
          }),
        })],
      }));
      expect(kafka.consumer.commitOffsets).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it('runs the initial attempt plus two retries thirty seconds apart, then hands off to DLQ', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
      const kafka = fakeKafka();
      const handler = vi.fn().mockRejectedValue(new Error('provider details must not be copied'));
      const policy = { ...retry, retryChain: [
        { topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S, delayMs: 30_000 },
        { topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S_2, delayMs: 30_000 },
      ] };
      await consumeTopicRoutes(kafka.consumer as unknown as Consumer, kafka.producer as unknown as Producer, {
        routes: [
          { topic: TOPICS.PAYMENT_ORDER_COMPLETED, consumerId: 'test.handler', handler, retry: policy },
          { topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S, consumerId: 'test.handler', handler, retry: policy },
          { topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S_2, consumerId: 'test.handler', handler, retry: policy },
        ],
      });

      await kafka.dispatch(payload(TOPICS.PAYMENT_ORDER_COMPLETED, JSON.stringify(event)));
      const retryOne = kafka.producer.send.mock.calls[0]![0].messages[0]!;
      expect(handler).toHaveBeenCalledTimes(1);
      expect(retryOne.headers?.['x-due-at']).toBeTruthy();
      const dueAtOne = Date.parse(String(retryOne.headers?.['x-due-at']));
      expect(dueAtOne - Date.now()).toBe(30_000);

      const deliveryOne = kafka.dispatch(payload(TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S, JSON.stringify(event), {
        'x-consumer-id': 'test.handler', 'x-retry-count': '1', 'x-due-at': new Date(dueAtOne).toISOString(),
      }));
      await vi.advanceTimersByTimeAsync(29_999);
      expect(handler).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      await deliveryOne;
      expect(handler).toHaveBeenCalledTimes(2);

      const retryTwo = kafka.producer.send.mock.calls[1]![0].messages[0]!;
      expect(kafka.producer.send.mock.calls[1]![0].topic).toBe(TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S_2);
      expect(retryTwo.headers?.['x-retry-count']).toBe('2');
      const dueAtTwo = Date.parse(String(retryTwo.headers?.['x-due-at']));
      const deliveryTwo = kafka.dispatch(payload(TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S_2, JSON.stringify(event), {
        'x-consumer-id': 'test.handler', 'x-retry-count': '2', 'x-due-at': new Date(dueAtTwo).toISOString(),
      }));
      await vi.advanceTimersByTimeAsync(30_000);
      await deliveryTwo;
      expect(handler).toHaveBeenCalledTimes(3);
      expect(kafka.producer.send.mock.calls[2]![0].topic).toBe(TOPICS.DEAD_LETTER);
      expect(JSON.stringify(kafka.producer.send.mock.calls[2]![0])).not.toContain('provider details');
    } finally {
      vi.useRealTimers();
    }
  });

  it('skips retries addressed to another consumer before parsing or dispatching', async () => {
    const kafka = fakeKafka();
    const handler = vi.fn().mockResolvedValue(undefined);
    await consumeTopicRoutes(kafka.consumer as unknown as Consumer, kafka.producer as unknown as Producer, {
      routes: [{ topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S, consumerId: 'test.handler', handler, retry }],
    });
    expect(kafka.consumer.subscribe).toHaveBeenCalledWith({ topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S, fromBeginning: true });
    await kafka.dispatch(payload(TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S, '{invalid', { 'x-consumer-id': 'other.handler' }));
    await kafka.dispatch(payload(TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S, JSON.stringify(event), { 'x-consumer-id': 'other.handler' }));
    expect(handler).not.toHaveBeenCalled();
    expect(kafka.producer.send).not.toHaveBeenCalled();
    expect(kafka.consumer.commitOffsets).toHaveBeenCalledTimes(2);
    await kafka.dispatch(payload(TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S, JSON.stringify(event), { 'x-consumer-id': 'test.handler' }));
    expect(handler).toHaveBeenCalledOnce();
  });

  it('subscribes all routes and dispatches by topic with partition concurrency', async () => {
    const kafka = fakeKafka();
    const first = vi.fn().mockResolvedValue(undefined);
    const second = vi.fn().mockResolvedValue(undefined);

    await consumeTopicRoutes(kafka.consumer as unknown as Consumer, kafka.producer as unknown as Producer, {
      routes: [
        { topic: TOPICS.PAYMENT_ORDER_COMPLETED, consumerId: 'test.first', handler: first },
        { topic: TOPICS.ENROLLMENT_CREATED, consumerId: 'test.second', handler: second },
      ],
      partitionsConsumedConcurrently: 2,
    });

    expect(kafka.consumer.subscribe).toHaveBeenCalledTimes(2);
    expect(kafka.consumer.subscribe).toHaveBeenNthCalledWith(1, {
      topic: TOPICS.PAYMENT_ORDER_COMPLETED,
      fromBeginning: false,
    });
    expect(kafka.consumer.run).toHaveBeenCalledWith(expect.objectContaining({
      autoCommit: false,
      partitionsConsumedConcurrently: 2,
    }));

    await kafka.dispatch(payload(TOPICS.PAYMENT_ORDER_COMPLETED, JSON.stringify(event)));
    expect(first).toHaveBeenCalledOnce();
    expect(second).not.toHaveBeenCalled();
    expect(kafka.consumer.commitOffsets).toHaveBeenCalledOnce();
  });

  it('routes handler failures to retry and commits the original offset', async () => {
    const kafka = fakeKafka();
    const handler = vi.fn().mockRejectedValue(new Error('temporary failure'));

    await consumeTopicRoutes(kafka.consumer as unknown as Consumer, kafka.producer as unknown as Producer, {
      routes: [
        { topic: TOPICS.PAYMENT_ORDER_COMPLETED, consumerId: 'test.handler', handler, retry },
        { topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S, consumerId: 'test.handler', handler, retry },
      ],
    });

    await kafka.dispatch(payload(TOPICS.PAYMENT_ORDER_COMPLETED, JSON.stringify(event)));

    expect(kafka.producer.send).toHaveBeenCalledWith(expect.objectContaining({
      topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S,
      messages: [expect.objectContaining({
        headers: expect.objectContaining({
          'x-retry-count': '1',
          'x-original-topic': TOPICS.PAYMENT_ORDER_COMPLETED,
          'x-consumer-id': 'test.handler',
          'x-event-id': event.event_id,
          'x-trace-id': event.trace_id,
        }),
      })],
    }));
    expect(kafka.consumer.commitOffsets).toHaveBeenCalledWith([{
      topic: TOPICS.PAYMENT_ORDER_COMPLETED,
      partition: 0,
      offset: '5',
    }]);
  });

  it('hands invalid JSON and exhausted retries to DLQ', async () => {
    const kafka = fakeKafka();
    const handler = vi.fn().mockRejectedValue(new Error('permanent failure'));

    await consumeTopicRoutes(kafka.consumer as unknown as Consumer, kafka.producer as unknown as Producer, {
      routes: [
        { topic: TOPICS.PAYMENT_ORDER_COMPLETED, consumerId: 'test.handler', handler, retry },
        { topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S, consumerId: 'test.handler', handler, retry },
      ],
    });

    await kafka.dispatch(payload(TOPICS.PAYMENT_ORDER_COMPLETED, '{not-json}'));
    await kafka.dispatch(payload(
      TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S,
      JSON.stringify(event),
      { 'x-retry-count': '1' },
    ));

    expect(kafka.producer.send).toHaveBeenCalledTimes(2);
    expect(kafka.producer.send).toHaveBeenNthCalledWith(1, expect.objectContaining({
      topic: TOPICS.DEAD_LETTER,
      messages: [expect.objectContaining({
        headers: expect.objectContaining({
          'x-original-topic': TOPICS.PAYMENT_ORDER_COMPLETED,
          'x-consumer-id': 'test.handler',
          'x-event-id': expect.stringMatching(/^[a-f0-9]{64}$/),
          'x-failure-code': 'INVALID_EVENT_JSON',
        }),
      })],
    }));
    expect(kafka.producer.send).toHaveBeenNthCalledWith(2, expect.objectContaining({
      topic: TOPICS.DEAD_LETTER,
    }));
    expect(kafka.consumer.commitOffsets).toHaveBeenCalledTimes(2);
  });

  it('sends schema-invalid payloads directly to DLQ before invoking the handler', async () => {
    const kafka = fakeKafka();
    const handler = vi.fn().mockResolvedValue(undefined);

    await consumeTopicRoutes(kafka.consumer as unknown as Consumer, kafka.producer as unknown as Producer, {
      routes: [{
        topic: TOPICS.PAYMENT_ORDER_COMPLETED,
        consumerId: 'test.handler',
        schema: z.object({ id: z.string().uuid() }),
        handler,
        retry,
      }],
    });

    await kafka.dispatch(payload(TOPICS.PAYMENT_ORDER_COMPLETED, JSON.stringify(event)));

    expect(handler).not.toHaveBeenCalled();
    expect(kafka.producer.send).toHaveBeenCalledWith(expect.objectContaining({
      topic: TOPICS.DEAD_LETTER,
      messages: [expect.objectContaining({
        headers: expect.objectContaining({
          'x-consumer-id': 'test.handler',
          'x-event-id': event.event_id,
          'x-failure-code': 'INVALID_EVENT_PAYLOAD',
        }),
      })],
    }));
  });
});

describe('Creator Path order event contract', () => {
  const validEvent = {
    order_id: '11111111-1111-4111-8111-111111111111',
    user_id: 'learner-1',
    creator_id: 'creator-1',
    creator_path_id: '22222222-2222-4222-8222-222222222222',
    path_revision: 3,
    path_fingerprint: 'published-path-fingerprint',
    path_title: 'Creator Path',
    learning_mode: 'SEQUENTIAL' as const,
    content_order: ['33333333-3333-4333-8333-333333333333'],
    entries: [{
      line_id: 'content-line-1',
      content_id: '33333333-3333-4333-8333-333333333333',
      course_version_id: '44444444-4444-4444-8444-444444444444',
      content_title: 'Content',
      content_slug: 'content',
      unit_price_vnd: 100_000,
      charged_amount_vnd: 100_000,
      access_at_quote: 'NEW' as const,
    }],
    amount: 100_000,
    currency: 'VND',
    payment_method: 'sepay' as const,
    payment_reference: 'NEX-ORDER-1',
    provider_transaction_id: 'provider-1',
    paid_at: new Date().toISOString(),
  };

  it('accepts a bundle only when line ownership and charged totals are consistent', () => {
    expect(CreatorPathOrderCompletedSchema.safeParse(validEvent).success).toBe(true);
    expect(CreatorPathOrderCompletedSchema.safeParse({ ...validEvent, amount: 99_000 }).success).toBe(false);
    expect(CreatorPathOrderCompletedSchema.safeParse({ ...validEvent, content_order: ['unknown-content'] }).success).toBe(false);
    expect(CreatorPathOrderCompletedSchema.safeParse({
      ...validEvent,
      entries: [...validEvent.entries, { ...validEvent.entries[0], line_id: 'duplicate', charged_amount_vnd: 0 }],
    }).success).toBe(false);
  });
});

describe('Kafka topic provisioning', () => {
  it('creates every declared platform topic before consumer subscription', async () => {
    const admin = {
      connect: vi.fn().mockResolvedValue(undefined),
      createTopics: vi.fn().mockResolvedValue(true),
      disconnect: vi.fn().mockResolvedValue(undefined),
    };
    const adminSpy = vi.spyOn(kafka, 'admin').mockReturnValue(admin as never);

    await ensureKafkaTopics();

    expect(admin.createTopics).toHaveBeenCalledWith({
      topics: Object.values(TOPICS).map((topic) => ({
        topic,
        numPartitions: 1,
        replicationFactor: 1,
      })),
      waitForLeaders: true,
    });
    expect(admin.disconnect).toHaveBeenCalledOnce();
    adminSpy.mockRestore();
  });
});
