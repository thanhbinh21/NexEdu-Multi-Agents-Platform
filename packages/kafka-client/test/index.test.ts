import { describe, expect, it, vi } from 'vitest';
import type { Consumer, EachMessagePayload, Producer } from 'kafkajs';
import {
  TOPICS,
  CreatorPathOrderCompletedSchema,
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
  it('keeps membership alive throughout a retry delay longer than the session timeout', async () => {
    vi.useFakeTimers();
    try {
      const kafka = fakeKafka();
      const message = payload(TOPICS.PAYMENT_ORDER_COMPLETED, JSON.stringify(event));
      const heartbeats: number[] = [];
      message.heartbeat = vi.fn(async () => { heartbeats.push(Date.now()); });
      await consumeTopicRoutes(kafka.consumer as unknown as Consumer, kafka.producer as unknown as Producer, {
        routes: [{ topic: TOPICS.PAYMENT_ORDER_COMPLETED, consumerId: 'test.handler',
          handler: vi.fn().mockRejectedValue(new Error('temporary failure')),
          retry: { ...retry, retryChain: [{ topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_1M, delayMs: 60_000 }] },
        }],
      });
      const start = Date.now();
      const pending = kafka.dispatch(message);
      await vi.advanceTimersByTimeAsync(59_999);
      expect(kafka.producer.send).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      await pending;
      const boundaries = [start, ...heartbeats, Date.now()];
      expect(Math.max(...boundaries.slice(1).map((time, index) => time - boundaries[index]!))).toBeLessThan(30_000);
      expect(kafka.producer.send).toHaveBeenCalledOnce();
      expect(kafka.consumer.commitOffsets).toHaveBeenCalledOnce();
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
          'x-failure-reason': 'invalid-json',
        }),
      })],
    }));
    expect(kafka.producer.send).toHaveBeenNthCalledWith(2, expect.objectContaining({
      topic: TOPICS.DEAD_LETTER,
    }));
    expect(kafka.consumer.commitOffsets).toHaveBeenCalledTimes(2);
  });

  it('routes schema-invalid payloads to retry before invoking the handler', async () => {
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
      topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S,
      messages: [expect.objectContaining({
        headers: expect.objectContaining({
          'x-consumer-id': 'test.handler',
          'x-event-id': event.event_id,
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
