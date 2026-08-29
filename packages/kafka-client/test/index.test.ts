import { describe, expect, it, vi } from 'vitest';
import type { Consumer, EachMessagePayload, Producer } from 'kafkajs';
import {
  TOPICS,
  consumeTopicRoutes,
  ensureKafkaTopics,
  kafka,
  type KafkaEventEnvelope,
  type RetryPolicy,
} from '../src/index';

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
  it('subscribes all routes and dispatches by topic with partition concurrency', async () => {
    const kafka = fakeKafka();
    const first = vi.fn().mockResolvedValue(undefined);
    const second = vi.fn().mockResolvedValue(undefined);

    await consumeTopicRoutes(kafka.consumer as unknown as Consumer, kafka.producer as unknown as Producer, {
      routes: [
        { topic: TOPICS.PAYMENT_ORDER_COMPLETED, handler: first },
        { topic: TOPICS.ENROLLMENT_CREATED, handler: second },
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
        { topic: TOPICS.PAYMENT_ORDER_COMPLETED, handler, retry },
        { topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S, handler, retry },
      ],
    });

    await kafka.dispatch(payload(TOPICS.PAYMENT_ORDER_COMPLETED, JSON.stringify(event)));

    expect(kafka.producer.send).toHaveBeenCalledWith(expect.objectContaining({
      topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S,
      messages: [expect.objectContaining({
        headers: expect.objectContaining({
          'x-retry-count': '1',
          'x-original-topic': TOPICS.PAYMENT_ORDER_COMPLETED,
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
        { topic: TOPICS.PAYMENT_ORDER_COMPLETED, handler, retry },
        { topic: TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S, handler, retry },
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
          'x-failure-reason': 'invalid-json',
        }),
      })],
    }));
    expect(kafka.producer.send).toHaveBeenNthCalledWith(2, expect.objectContaining({
      topic: TOPICS.DEAD_LETTER,
    }));
    expect(kafka.consumer.commitOffsets).toHaveBeenCalledTimes(2);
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
