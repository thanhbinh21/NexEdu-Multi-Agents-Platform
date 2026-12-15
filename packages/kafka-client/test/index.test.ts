import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import { context, logs, metrics, propagation, ROOT_CONTEXT, SpanKind, trace } from '@opentelemetry/api';
import type { Consumer, EachMessagePayload, Producer } from 'kafkajs';
import {
  TOPICS,
  CreatorPathOrderCompletedSchema,
  EnrollmentCreatedSchema,
  PaymentEarningAvailableSchema,
  PayoutRequestedSchema,
  PayoutStatusChangedSchema,
  PAYOUT_REQUESTED_RETRY,
  consumeTopicRoutes,
  calculateConsumerOffsetLag,
  calculateConsumerTopicLags,
  ensureKafkaTopics,
  isKafkaTelemetryEnabled,
  kafka,
  publishEvent,
  type KafkaEventEnvelope,
  type RetryPolicy,
} from '../src/index';
import { z } from 'zod';

describe('KafkaJS request queue scheduling', () => {
  it('stops polling an empty queue but wakes pending requests after a throttle', () => {
    const Queue = createRequire(import.meta.url)('kafkajs/src/network/requestQueue');
    const queue = new Queue({ logger: { debug() {} }, requestTimeout: 30_000 });
    vi.useFakeTimers();
    try {
      queue.checkPendingRequests();
      expect(vi.getTimerCount()).toBe(0);
      const sendRequest = vi.fn();
      queue.maybeThrottle(50);
      queue.push({ entry: { correlationId: 1, resolve() {}, reject() {} }, sendRequest, expectResponse: true });
      vi.advanceTimersByTime(49);
      expect(sendRequest).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(sendRequest).toHaveBeenCalledTimes(1);
      queue.maxInFlightRequests = 1;
      queue.push({ entry: { correlationId: 2, resolve() {}, reject() {} }, sendRequest, expectResponse: true });
      vi.advanceTimersByTime(10);
      expect(sendRequest).toHaveBeenCalledTimes(1);
      queue.fulfillRequest({ correlationId: 1, payload: Buffer.alloc(0), size: 0 });
      expect(sendRequest).toHaveBeenCalledTimes(2);
      queue.fulfillRequest({ correlationId: 2, payload: Buffer.alloc(0), size: 0 });
      // A previously armed capacity check may fire once, but must not reschedule.
      vi.advanceTimersByTime(10);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      queue.destroy();
      vi.useRealTimers();
    }
  });
});

// Reuse the logger-owned SDK; these tests replace only broker I/O, never tracing.
const require = createRequire(new URL('../../logger/package.json', import.meta.url));
const { NodeSDK } = require('@opentelemetry/sdk-node');
const { InMemorySpanExporter, SimpleSpanProcessor, AlwaysOnSampler } = require('@opentelemetry/sdk-trace');
const { W3CTraceContextPropagator } = require('@opentelemetry/core');
const telemetryExporter = new InMemorySpanExporter();
const telemetrySdk = new NodeSDK({ autoDetectResources: false, metricReaders: [], logRecordProcessors: [], sampler: new AlwaysOnSampler(),
  spanProcessors: [new SimpleSpanProcessor({ exporter: telemetryExporter })], textMapPropagator: new W3CTraceContextPropagator() });
beforeAll(() => telemetrySdk.start());
afterAll(async () => { await telemetrySdk.shutdown(); context.disable(); trace.disable(); metrics.disable(); propagation.disable(); logs.disable(); });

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
  const listeners = new Map<string, (event: any) => void>();
  const consumer = {
    events: { END_BATCH_PROCESS: 'END_BATCH_PROCESS', GROUP_JOIN: 'GROUP_JOIN', DISCONNECT: 'DISCONNECT', CRASH: 'CRASH', STOP: 'STOP' },
    on: vi.fn((event: string, listener: (event: any) => void) => { listeners.set(event, listener); return () => listeners.delete(event); }),
    subscribe: vi.fn().mockResolvedValue(undefined),
    run: vi.fn(async (options: { eachMessage: (message: EachMessagePayload) => Promise<void> }) => {
      eachMessage = options.eachMessage;
    }),
    commitOffsets: vi.fn().mockResolvedValue(undefined),
    dispatch: (message: EachMessagePayload) => eachMessage!(message),
    emit: (event: string, payload: unknown = {}) => listeners.get(event)?.({ payload }),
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

describe('Kafka telemetry', () => {
  it('keeps Kafka broker diagnostics allowlisted even when the client logs a raw connection failure', () => {
    const output = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      kafka.logger().error('private-broker-url?token=secret', { broker: 'private-broker', error: new Error('private-provider-error'), headers: { authorization: 'private-token' } });
      expect(output).toHaveBeenCalledOnce();
      expect(JSON.parse(output.mock.calls[0][0])).toEqual({ event: 'kafka.client', code: 'KAFKA_CLIENT_ERROR', level: 'error' });
      expect(JSON.stringify(output.mock.calls)).not.toMatch(/private-|secret|authorization/);
    } finally { output.mockRestore(); }
  });

  it('injects a producing span and links each fresh delivery while retaining business correlation through retry and DLQ', async () => {
    telemetryExporter.reset();
    const producer = { send: vi.fn().mockResolvedValue([]) };
    const upstream = propagation.extract(ROOT_CONTEXT, { traceparent: '00-12345678901234567890123456789012-1234567890123456-01', tracestate: 'vendor=value' });
    await context.with(upstream, () => publishEvent(producer as unknown as Producer, TOPICS.PAYMENT_ORDER_COMPLETED, { secret: 'private-body' } as any, {
      eventId: 'event-preserved', traceId: '5cbf5ac7-3f07-4bcc-94bf-64cc147b4f3c', correlationId: 'correlation-preserved', causationId: 'cause-preserved',
    }));
    const produced = producer.send.mock.calls[0][0];
    expect(produced.messages[0].headers).toMatchObject({ traceparent: expect.stringMatching(/^00-12345678901234567890123456789012-/), tracestate: 'vendor=value' });
    const broker = fakeKafka();
    await consumeTopicRoutes(broker.consumer as any, broker.producer as any, { routes: [
      { topic: retry.mainTopic, consumerId: 'test.handler', retry, handler: async () => { throw new Error('private-handler-error'); } },
      { topic: retry.retryChain[0].topic, consumerId: 'test.handler', retry, handler: async () => { throw new Error('private-handler-error'); } },
    ] });
    await broker.dispatch(payload(produced.topic, produced.messages[0].value, produced.messages[0].headers));
    const retried = broker.producer.send.mock.calls[0][0];
    await broker.dispatch(payload(retried.topic, retried.messages[0].value, retried.messages[0].headers));
    const dead = broker.producer.send.mock.calls[1][0];
    for (const record of [retried, dead]) {
      expect(JSON.parse(record.messages[0].value)).toMatchObject({ event_id: 'event-preserved', trace_id: '5cbf5ac7-3f07-4bcc-94bf-64cc147b4f3c', correlation_id: 'correlation-preserved', causation_id: 'cause-preserved' });
      expect(record.messages[0].headers.traceparent).toMatch(/^00-[a-f0-9]{32}-[a-f0-9]{16}-01$/);
    }
    await Promise.resolve();
    const spans = telemetryExporter.getFinishedSpans();
    expect(spans.filter((span: any) => span.kind === SpanKind.PRODUCER)).toHaveLength(3);
    const deliveries = spans.filter((span: any) => span.kind === SpanKind.CONSUMER);
    expect(deliveries).toHaveLength(2);
    expect(deliveries[0].links[0].context.spanId).toBe(spans.find((span: any) => span.kind === SpanKind.PRODUCER).spanContext().spanId);
    expect(deliveries[0].links[0].context.traceState.serialize()).toBe('vendor=value');
    expect(deliveries[0].parentSpanContext).toBeUndefined();
    expect(deliveries[0].spanContext().spanId).not.toBe(deliveries[1].spanContext().spanId);
    expect(deliveries.map((span: any) => span.status.code)).toEqual([2, 2]);
    expect(JSON.stringify(spans.map((span: any) => ({ attributes: span.attributes, events: span.events, status: span.status })))).not.toMatch(/private-body|private-handler-error|secret/);
  });

  it('ends failed producer spans while preserving broker rejection', async () => {
    telemetryExporter.reset();
    const error = new Error('private-broker-error');
    await expect(publishEvent({ send: async () => { throw error; } } as any, TOPICS.PAYMENT_ORDER_COMPLETED, {} as any)).rejects.toBe(error);
    await Promise.resolve();
    expect(telemetryExporter.getFinishedSpans()[0]).toMatchObject({ kind: SpanKind.PRODUCER, status: { code: 2 } });
    expect(JSON.stringify(telemetryExporter.getFinishedSpans()[0].attributes)).not.toContain('private-broker-error');
  });

  it('restores the persisted request context for a deferred outbox producer span', async () => {
    telemetryExporter.reset();
    const producer = { send: vi.fn().mockResolvedValue([]) };
    const traceparent = '00-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-bbbbbbbbbbbbbbbb-01';
    await publishEvent(producer as unknown as Producer, TOPICS.QA_QUESTION_CREATED, { id: 'fixture' } as any, { traceParent: traceparent });
    await Promise.resolve();

    const span = telemetryExporter.getFinishedSpans().find((item: any) => item.kind === SpanKind.PRODUCER)!;
    expect(span.parentSpanContext).toMatchObject({ traceId: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', spanId: 'bbbbbbbbbbbbbbbb' });
    expect(producer.send.mock.calls[0][0].messages[0].headers.traceparent).toMatch(/^00-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa-/);
  });
});

describe('consumeTopicRoutes', () => {
  it('calculates lag from committed offsets and topic high watermarks', () => {
    expect(calculateConsumerOffsetLag([
      { topic: 'topic-a', partitions: [{ partition: 0, offset: '7' }, { partition: 1, offset: '-1' }] },
    ], [
      { topic: 'topic-a', partitions: [{ partition: 0, high: '11' }, { partition: 1, high: '20' }] },
    ])).toBe(4);
    expect(calculateConsumerOffsetLag([
      { topic: 'topic-a', partitions: [{ partition: 0, offset: '-1' }] },
    ], [
      { topic: 'topic-a', partitions: [{ partition: 0, high: '11' }] },
    ])).toBeNull();
    expect(calculateConsumerTopicLags([
      { topic: 'topic-a', partitions: [{ partition: 0, offset: '7' }] },
      { topic: 'topic-b', partitions: [{ partition: 0, offset: '3' }, { partition: 1, offset: '1' }] },
    ], [
      { topic: 'topic-a', partitions: [{ partition: 0, high: '11' }] },
      { topic: 'topic-b', partitions: [{ partition: 0, high: '5' }, { partition: 1, high: '4' }] },
    ])).toEqual([
      { topic: 'topic-a', lag: 4 },
      { topic: 'topic-b', lag: 5 },
    ]);
  });

  it('does not install broker sampling for consumers without a registered consumer group or when telemetry is disabled', async () => {
    const kafkaFake = fakeKafka();
    await consumeTopicRoutes(kafkaFake.consumer as unknown as Consumer, kafkaFake.producer as unknown as Producer, {
      routes: [{ topic: TOPICS.PAYMENT_ORDER_COMPLETED, consumerId: 'test.handler', handler: vi.fn() }],
    });
    expect(kafkaFake.consumer.on).not.toHaveBeenCalled();

    const prevEndpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
    const prevDisabled = process.env.OTEL_SDK_DISABLED;
    try {
      vi.resetModules();
      delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
      process.env.OTEL_SDK_DISABLED = 'true';
      const isolated = await import('../src/index');
      expect(isolated.isKafkaTelemetryEnabled()).toBe(false);
      const fakeRawConsumer = {
        connect: vi.fn().mockResolvedValue(undefined),
        events: kafkaFake.consumer.events,
        on: vi.fn(),
        subscribe: vi.fn().mockResolvedValue(undefined),
        run: vi.fn().mockResolvedValue(undefined),
        commitOffsets: vi.fn().mockResolvedValue(undefined),
      };
      const adminMock = {
        connect: vi.fn().mockResolvedValue(undefined),
        listTopics: vi.fn().mockResolvedValue(Object.values(TOPICS)),
        disconnect: vi.fn().mockResolvedValue(undefined),
      };
      vi.spyOn(isolated.kafka, 'admin').mockReturnValueOnce(adminMock as never);
      vi.spyOn(isolated.kafka, 'consumer').mockReturnValueOnce(fakeRawConsumer as never);
      const created = await isolated.createConsumer('test-group');
      await isolated.consumeTopicRoutes(created, kafkaFake.producer as unknown as Producer, {
        routes: [{ topic: TOPICS.PAYMENT_ORDER_COMPLETED, consumerId: 'test.handler', handler: vi.fn() }],
      });
      expect(fakeRawConsumer.on).not.toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
      vi.resetModules();
      if (prevEndpoint === undefined) delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
      else process.env.OTEL_EXPORTER_OTLP_ENDPOINT = prevEndpoint;
      if (prevDisabled === undefined) delete process.env.OTEL_SDK_DISABLED;
      else process.env.OTEL_SDK_DISABLED = prevDisabled;
    }
  });

  it('validates finance notifications and rejects bank data from payout events', () => {
    expect(PaymentEarningAvailableSchema.safeParse({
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
    const payoutStatusEvent = {
      payout_id: '123e4567-e89b-12d3-a456-426614174001',
      creator_id: 'creator-1',
      amount_vnd: 50_000,
      status: 'PAID',
      changed_at: '2026-01-01T00:00:00.000Z',
    };
    expect(PayoutStatusChangedSchema.safeParse(payoutStatusEvent).success).toBe(true);
    expect(PayoutStatusChangedSchema.safeParse({ ...payoutStatusEvent, simulation: true }).success).toBe(true);
    expect(PayoutStatusChangedSchema.safeParse({ ...payoutStatusEvent, simulation: false }).success).toBe(false);
    expect(PayoutStatusChangedSchema.safeParse({ ...payoutStatusEvent, status: 'PENDING', simulation: true }).success).toBe(false);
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
  it('validates fixed Path aggregate prices without pricing the fulfillment lines', () => {
    const fixed = { ...validEvent, pricing_model: 'PATH_FIXED', path_price_vnd: 125000, amount: 125000,
      entries: validEvent.entries.map(entry => ({ ...entry, unit_price_vnd: 0, charged_amount_vnd: 0 })) };
    expect(CreatorPathOrderCompletedSchema.safeParse(fixed).success).toBe(true);
    expect(CreatorPathOrderCompletedSchema.safeParse({ ...fixed, amount: 1 }).success).toBe(false);
    expect(CreatorPathOrderCompletedSchema.safeParse({ ...fixed, path_price_vnd: undefined }).success).toBe(false);
    expect(CreatorPathOrderCompletedSchema.safeParse({ ...fixed, entries: validEvent.entries }).success).toBe(false);
  });
});

describe('enrollment created event contract', () => {
  const validEvent = {
    user_id: 'learner-1',
    course_id: '11111111-1111-4111-8111-111111111111',
    course_version_id: '22222222-2222-4222-8222-222222222222',
    order_id: 'TRIAL-path:learner-1',
    enrolled_at: '2026-12-06T12:00:00.000Z',
  };

  it('preserves the optional trial discriminator and accepts older events without it', () => {
    expect(EnrollmentCreatedSchema.parse({ ...validEvent, enrollment_kind: 'TRIAL' })).toMatchObject({ enrollment_kind: 'TRIAL' });
    expect(EnrollmentCreatedSchema.safeParse(validEvent).success).toBe(true);
  });
});

describe('Kafka topic provisioning', () => {
  it('creates only missing platform topics before consumer subscription', async () => {
    const [missing, ...existing] = Object.values(TOPICS);
    const admin = {
      connect: vi.fn().mockResolvedValue(undefined),
      listTopics: vi.fn().mockResolvedValue(existing),
      createTopics: vi.fn().mockResolvedValue(true),
      disconnect: vi.fn().mockResolvedValue(undefined),
    };
    const adminSpy = vi.spyOn(kafka, 'admin').mockReturnValue(admin as never);

    await ensureKafkaTopics();

    expect(admin.createTopics).toHaveBeenCalledWith({
      topics: [{
        topic: missing,
        numPartitions: 1,
        replicationFactor: 1,
      }],
      waitForLeaders: true,
    });
    expect(admin.disconnect).toHaveBeenCalledOnce();
    adminSpy.mockRestore();
  });
});

describe('AI background Kafka topic provisioning', () => {
  it.each([false, true])('verifies v2 topics with or without existing topics (%s)', async (alreadyProvisioned) => {
    vi.resetModules();
    const { ensureAiBackgroundTopics, kafka } = await import('../src/index');
    const names = ['ai.background.jobs.v2', 'ai.background.jobs.v2.retry-30s', 'ai.background.jobs.v2.retry-30s-2',
      'ai.background.jobs.v2.dlq', 'ai.background.jobs.v2.quarantine'];
    const admin = {
      connect: vi.fn().mockResolvedValue(undefined),
      listTopics: vi.fn().mockResolvedValue(alreadyProvisioned ? names : []),
      createTopics: vi.fn().mockResolvedValue(true),
      fetchTopicMetadata: vi.fn().mockResolvedValue({ topics: names.map((name) => ({ name, partitions: [0, 1, 2].map((partitionId) => ({
        partitionId, replicas: [1], isr: [1], leader: 1,
      })) })) }),
      describeConfigs: vi.fn().mockResolvedValue({ resources: names.map((resourceName) => ({ resourceName, errorCode: 0,
        configEntries: [{ configName: 'retention.ms', configValue: '604800000' }] })) }),
      disconnect: vi.fn().mockResolvedValue(undefined),
    };
    const adminSpy = vi.spyOn(kafka, 'admin').mockReturnValue(admin as never);

    await ensureAiBackgroundTopics();

    if (alreadyProvisioned) {
      expect(admin.createTopics).not.toHaveBeenCalled();
    } else {
      expect(admin.createTopics).toHaveBeenCalledWith({
        topics: names.map((topic) => ({ topic, numPartitions: 3, replicationFactor: 1,
          configEntries: [{ name: 'retention.ms', value: '604800000' }] })),
        waitForLeaders: true,
      });
    }
    expect(admin.fetchTopicMetadata).toHaveBeenCalledWith({ topics: names });
    expect(admin.describeConfigs).toHaveBeenCalledWith({ resources: names.map((name) => ({
      type: 2, name, configNames: ['retention.ms'],
    })), includeSynonyms: true });
    expect(admin.disconnect).toHaveBeenCalledOnce();
    adminSpy.mockRestore();
  });
});
