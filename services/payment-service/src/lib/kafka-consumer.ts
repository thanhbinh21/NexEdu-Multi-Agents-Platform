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

const HANDLER_GROUP = 'payment-service.earnings-writer';

let consumer: Consumer | null = null;
let producer: Producer | null = null;
let startPromise: Promise<void> | null = null;

export async function handlePaymentOrderCompletedEvent(event: { data: PaymentOrderCompletedEvent; trace_id: string }): Promise<void> {
  const validated = validateKafkaEvent(
    PaymentOrderCompletedSchema,
    event.data,
    'payment.order.completed',
    logger,
  );
  if (!validated) throw new Error('Invalid payment.order.completed payload');

  await createInstructorEarning(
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

export async function handleCreatorPathOrderCompletedEvent(event: { data: CreatorPathOrderCompletedEvent; trace_id: string }): Promise<void> {
  const validated = CreatorPathOrderCompletedSchema.safeParse(event.data);
  if (!validated.success) throw new Error('Invalid payment.creator-path.order.completed.v1 payload');
  await createInstructorEarning(
    validated.data.order_id,
    validated.data.creator_id,
    null,
    validated.data.amount,
    validated.data.creator_path_id,
    event.trace_id,
  );
  logger.info({ orderId: validated.data.order_id, creatorId: validated.data.creator_id, creatorPathId: validated.data.creator_path_id, traceId: event.trace_id }, 'Creator Path earning ensured from payment event');
}

export async function replayPaymentOrderCompletedEvent(payload: unknown): Promise<void> {
  const parsed = KafkaEventEnvelopeSchema.safeParse(payload);
  if (!parsed.success || parsed.data.event_type !== TOPICS.PAYMENT_ORDER_COMPLETED) {
    throw new Error('Invalid payment.order.completed event envelope');
  }
  const data = PaymentOrderCompletedSchema.safeParse(parsed.data.data);
  if (!data.success) throw new Error('Invalid payment.order.completed payload');
  await handlePaymentOrderCompletedEvent({ data: data.data, trace_id: parsed.data.trace_id });
}

export async function replayCreatorPathOrderCompletedEvent(payload: unknown): Promise<void> {
  const parsed = KafkaEventEnvelopeSchema.safeParse(payload);
  if (!parsed.success || parsed.data.event_type !== TOPICS.CREATOR_PATH_ORDER_COMPLETED) {
    throw new Error('Invalid payment.creator-path.order.completed.v1 event envelope');
  }
  const data = CreatorPathOrderCompletedSchema.safeParse(parsed.data.data);
  if (!data.success) throw new Error('Invalid Creator Path completion payload');
  await handleCreatorPathOrderCompletedEvent({ data: data.data, trace_id: parsed.data.trace_id });
}

export function startKafkaConsumers(): Promise<void> {
  if (startPromise) return startPromise;
  startPromise = (async () => {
    let nextProducer: Producer | null = null;
    let nextConsumer: Consumer | null = null;
    try {
      nextProducer = await createProducer();
      nextConsumer = await createConsumer(HANDLER_GROUP);
      producer = nextProducer;
      consumer = nextConsumer;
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
            ? (event: { data: CreatorPathOrderCompletedEvent; trace_id: string }) => handleCreatorPathOrderCompletedEvent(event)
            : (event: { data: PaymentOrderCompletedEvent; trace_id: string }) => handlePaymentOrderCompletedEvent(event),
          onError: () => logger.error({ errorCode: 'KAFKA_CONSUMER_FAILED', topic }, 'Payment earnings consumer failed'),
        })),
        partitionsConsumedConcurrently: topics.length,
      });
      logger.info({ topics }, 'Payment earnings consumer running');
    } catch (err) {
      await nextConsumer?.disconnect().catch(() => undefined);
      await nextProducer?.disconnect().catch(() => undefined);
      consumer = null;
      producer = null;
      startPromise = null;
      throw err;
    }
  })();
  return startPromise;
}

export async function stopKafkaConsumers(): Promise<void> {
  const activeConsumer = consumer;
  const activeProducer = producer;
  consumer = null;
  producer = null;
  startPromise = null;
  await activeConsumer?.disconnect().catch(() => undefined);
  await activeProducer?.disconnect().catch(() => undefined);
}
