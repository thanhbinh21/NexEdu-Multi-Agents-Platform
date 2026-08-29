import {
  createConsumer,
  createProducer,
  consumeTopicRoutes,
  PAYMENT_ORDER_COMPLETED_RETRY,
  PaymentOrderCompletedSchema,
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
        TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_1M,
      ];

      const handler = async (event: { data: PaymentOrderCompletedEvent; trace_id: string }) => {
        const validated = validateKafkaEvent(
          PaymentOrderCompletedSchema,
          event.data,
          'payment.order.completed',
          logger,
        );
        if (!validated) return;

        await createInstructorEarning(
          validated.order_id,
          validated.instructor_id,
          validated.course_id,
          validated.amount,
        );

        logger.info(
          {
            orderId: validated.order_id,
            instructorId: validated.instructor_id,
            traceId: event.trace_id,
          },
          'Instructor earning ensured from payment event',
        );
      };

      await consumeTopicRoutes(nextConsumer, nextProducer, {
        routes: topics.map((topic) => ({
          topic,
          retry: PAYMENT_ORDER_COMPLETED_RETRY,
          handler: async (event: { data: PaymentOrderCompletedEvent; trace_id: string }) => handler(event),
          onError: (err) => logger.error({ err, topic }, 'Payment earnings consumer failed'),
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
