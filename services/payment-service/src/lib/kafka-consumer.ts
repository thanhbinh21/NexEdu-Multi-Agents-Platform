import {
  createConsumer,
  createProducer,
  consumeTopicRoutes,
  KafkaEventEnvelopeSchema,
  PAYMENT_ORDER_COMPLETED_RETRY,
  CREATOR_PATH_ORDER_COMPLETED_RETRY,
  CreatorPathOrderCompletedSchema,
  PaymentOrderCompletedSchema,
  type CreatorPathOrderCompletedEvent,
  TOPICS,
  type KafkaTopic,
  type PaymentOrderCompletedEvent,
  type Consumer,
  type Producer,
  validateKafkaEvent,
} from '@lms/kafka-client';
import { logger } from '@lms/logger';
import { createInstructorEarning } from './earnings-service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

const HANDLER_GROUP = 'payment-service.earnings-writer';

let consumer: Consumer | null = null;
let producer: Producer | null = null;
let startPromise: Promise<void> | null = null;
let stopPromise: Promise<void> | null = null;
let stopping = false;
const activeHandlers = new Set<Promise<unknown>>();

function runConsumerHandler<T>(handler: () => Promise<T>): Promise<T> {
  const active = Promise.resolve().then(handler).finally(() => activeHandlers.delete(active));
  activeHandlers.add(active);
  return active;
}

async function drainConsumerHandlers(): Promise<void> {
  while (activeHandlers.size) await Promise.allSettled([...activeHandlers]);
}

export async function handlePaymentOrderCompletedEvent(prisma: PrismaService, event: { data: PaymentOrderCompletedEvent; trace_id: string }): Promise<void> {
  const validated = validateKafkaEvent(
    PaymentOrderCompletedSchema,
    event.data,
    'payment.order.completed',
    logger,
  );
  if (!validated) throw new Error('Invalid payment.order.completed payload');

  await createInstructorEarning(
    prisma,
    validated.order_id,
    validated.instructor_id,
    validated.course_id,
    validated.amount,
    null,
    event.trace_id,
  );

  logger.info(
    {
      orderId: validated.order_id,
      instructorId: validated.instructor_id,
      traceId: event.trace_id,
    },
    'Instructor earning ensured from payment event',
  );
}

export async function handleCreatorPathOrderCompletedEvent(prisma: PrismaService, event: { data: CreatorPathOrderCompletedEvent; trace_id: string }): Promise<void> {
  const validated = CreatorPathOrderCompletedSchema.safeParse(event.data);
  if (!validated.success) throw new Error('Invalid payment.creator-path.order.completed.v1 payload');
  await createInstructorEarning(
    prisma,
    validated.data.order_id,
    validated.data.creator_id,
    null,
    validated.data.amount,
    validated.data.creator_path_id,
    event.trace_id,
  );
  logger.info({ orderId: validated.data.order_id, creatorId: validated.data.creator_id, creatorPathId: validated.data.creator_path_id, traceId: event.trace_id }, 'Creator Path earning ensured from payment event');
}

export async function replayPaymentOrderCompletedEvent(prisma: PrismaService, payload: unknown): Promise<void> {
  const parsed = KafkaEventEnvelopeSchema.safeParse(payload);
  if (!parsed.success || parsed.data.event_type !== TOPICS.PAYMENT_ORDER_COMPLETED) {
    throw new Error('Invalid payment.order.completed event envelope');
  }
  const data = PaymentOrderCompletedSchema.safeParse(parsed.data.data);
  if (!data.success) throw new Error('Invalid payment.order.completed payload');
  await handlePaymentOrderCompletedEvent(prisma, { data: data.data, trace_id: parsed.data.trace_id });
}

export async function replayCreatorPathOrderCompletedEvent(prisma: PrismaService, payload: unknown): Promise<void> {
  const parsed = KafkaEventEnvelopeSchema.safeParse(payload);
  if (!parsed.success || parsed.data.event_type !== TOPICS.CREATOR_PATH_ORDER_COMPLETED) {
    throw new Error('Invalid payment.creator-path.order.completed.v1 event envelope');
  }
  const data = CreatorPathOrderCompletedSchema.safeParse(parsed.data.data);
  if (!data.success) throw new Error('Invalid Creator Path completion payload');
  await handleCreatorPathOrderCompletedEvent(prisma, { data: data.data, trace_id: parsed.data.trace_id });
}

export function startKafkaConsumers(prisma: PrismaService): Promise<void> {
  if (stopping) return Promise.reject(new Error('PAYMENT_KAFKA_CONSUMERS_STOPPING'));
  if (startPromise) return startPromise;
  if (consumer || producer) return Promise.reject(new Error('PAYMENT_KAFKA_CLEANUP_PENDING'));
  startPromise = (async () => {
    let nextProducer: Producer | null = null;
    let nextConsumer: Consumer | null = null;
    try {
      nextProducer = await createProducer();
      producer = nextProducer;
      if (stopping) return;
      nextConsumer = await createConsumer(HANDLER_GROUP);
      consumer = nextConsumer;
      if (stopping) return;
      const topics: KafkaTopic[] = [
        TOPICS.PAYMENT_ORDER_COMPLETED,
        TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S,
        TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S,
        TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S_2,
        TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_1M,
        TOPICS.CREATOR_PATH_ORDER_COMPLETED,
        TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_5S,
        TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S,
        TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S_2,
        TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_1M,
      ];

      await consumeTopicRoutes(nextConsumer, nextProducer, {
        routes: topics.map((topic) => ({
          topic,
          consumerId: HANDLER_GROUP,
          schema: topic.startsWith('payment.creator-path.order.completed') ? CreatorPathOrderCompletedSchema : PaymentOrderCompletedSchema,
          retry: topic.startsWith('payment.creator-path.order.completed') ? CREATOR_PATH_ORDER_COMPLETED_RETRY : PAYMENT_ORDER_COMPLETED_RETRY,
          handler: topic.startsWith('payment.creator-path.order.completed')
            ? (event: { data: CreatorPathOrderCompletedEvent; trace_id: string }) => runConsumerHandler(() => handleCreatorPathOrderCompletedEvent(prisma, event))
            : (event: { data: PaymentOrderCompletedEvent; trace_id: string }) => runConsumerHandler(() => handlePaymentOrderCompletedEvent(prisma, event)),
          onError: () => logger.error({ errorCode: 'KAFKA_CONSUMER_FAILED', topic }, 'Payment earnings consumer failed'),
        })),
        partitionsConsumedConcurrently: topics.length,
      });
      logger.info({ topics }, 'Payment earnings consumer running');
    } catch (err) {
      let cleanupFailed = false;
      let consumerQuiesced = !nextConsumer;
      try {
        if (nextConsumer) {
          await nextConsumer.disconnect();
          if (consumer === nextConsumer) consumer = null;
          consumerQuiesced = true;
        }
      } catch {
        if (nextConsumer) consumer = nextConsumer;
        cleanupFailed = true;
      }
      await drainConsumerHandlers();
      if (consumerQuiesced) {
        try {
          await nextProducer?.disconnect();
          if (producer === nextProducer) producer = null;
        } catch {
          if (nextProducer) producer = nextProducer;
          cleanupFailed = true;
        }
      }
      startPromise = null;
      if (cleanupFailed) throw new Error('PAYMENT_KAFKA_START_CLEANUP_FAILED', { cause: err });
      throw err;
    }
  })();
  return startPromise;
}

export function stopKafkaConsumers(): Promise<void> {
  if (stopPromise) return stopPromise;
  stopping = true;
  const starting = startPromise;
  const stopped = (async () => {
    let startFailed = false;
    try {
      await starting;
    } catch {
      startFailed = true;
    }
    let consumerFailed = false;
    let consumerQuiesced = !consumer;
    if (consumer) {
      const activeConsumer = consumer;
      try {
        await activeConsumer.disconnect();
        if (consumer === activeConsumer) consumer = null;
        consumerQuiesced = true;
      } catch {
        consumerFailed = true;
      }
    }
    await drainConsumerHandlers();
    let producerFailed = false;
    if (producer && consumerQuiesced) {
      const activeProducer = producer;
      try {
        await activeProducer.disconnect();
        if (producer === activeProducer) producer = null;
      } catch {
        producerFailed = true;
      }
    }
    startPromise = null;
    if (startFailed || consumerFailed || activeHandlers.size || producerFailed) {
      throw new Error('PAYMENT_KAFKA_CONSUMERS_SHUTDOWN_FAILED');
    }
  })();
  stopPromise = stopped.catch((error) => {
    stopPromise = null;
    throw new Error('PAYMENT_KAFKA_CONSUMERS_SHUTDOWN_FAILED', { cause: error });
  });
  return stopPromise;
}
