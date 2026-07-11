import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { logger } from '@lms/logger';
import { withRetry } from '@lms/db-prisma';
import {
  createConsumer,
  createProducer,
  consumeWithRetry,
  ENROLLMENT_CREATED_RETRY,
  PAYMENT_ORDER_COMPLETED_RETRY,
  TOPICS,
  type EnrollmentCreatedEvent,
  type KafkaEventEnvelope,
  type KafkaTopic,
  type PaymentOrderCompletedEvent,
} from '@lms/kafka-client';
import { PrismaService } from '../prisma/prisma.service.js';
import { getEnrollmentCreatedTemplate, getPaymentSuccessTemplate, sendEmail } from '../lib/mailer.js';
import { getUserData } from '../lib/user.js';

@Injectable()
export class NotificationEventsService implements OnModuleInit, OnApplicationShutdown {
  private readonly demoEmailAttempts = new Map<string, number>();
  private readonly consumers: Array<Awaited<ReturnType<typeof createConsumer>>> = [];
  private producer: Awaited<ReturnType<typeof createProducer>> | null = null;
  private startPromise: Promise<void> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    if (!process.env.KAFKA_BROKER) return;
    this.startWithRetry();
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.all(this.consumers.map((consumer) => consumer.disconnect().catch(() => undefined)));
    await this.producer?.disconnect().catch(() => undefined);
  }

  private startWithRetry(): void {
    void this.startConsumers().catch((err) => {
      logger.error({ err }, '[NOTIFICATION-SERVICE] Consumer start failed - retry in 10s');
      setTimeout(() => {
        this.startWithRetry();
      }, 10_000);
    });
  }

  private async startConsumers(): Promise<void> {
    if (this.startPromise) return this.startPromise;

    this.startPromise = this.createConsumers().catch((err) => {
      this.startPromise = null;
      throw err;
    });

    return this.startPromise;
  }

  private async deliverEmail(params: {
    notificationId: string;
    eventId: string;
    to: string;
    subject: string;
    html: string;
  }): Promise<void> {
    const configuredFailures = Number(process.env.DEMO_NOTIFICATION_FAIL_ATTEMPTS || 0);
    const attempt = (this.demoEmailAttempts.get(params.eventId) || 0) + 1;
    this.demoEmailAttempts.set(params.eventId, attempt);

    try {
      if (attempt <= configuredFailures) {
        logger.warn({ eventId: params.eventId, attempt }, 'Demo transient email failure');
        throw new Error(`Demo transient email failure attempt ${attempt}`);
      }
      await sendEmail(params.to, params.subject, params.html);
      await withRetry(() =>
        this.prisma.notification.update({
          where: { id: params.notificationId },
          data: { status: 'SENT', sentAt: new Date() },
        }),
      );
    } catch (err) {
      await withRetry(() =>
        this.prisma.notification.update({
          where: { id: params.notificationId },
          data: { status: 'FAILED' },
        }),
      );
      throw err;
    }
  }

  private async createConsumers(): Promise<void> {
    const producer = await createProducer();
    this.producer = producer;

    const paymentHandler = async (event: KafkaEventEnvelope<PaymentOrderCompletedEvent>) => {
      const { order_id, user_id, course_id, amount, currency } = event.data;

      const notification = await withRetry(() =>
        this.prisma.notification.upsert({
          where: { eventId: event.event_id },
          create: {
            userId: user_id,
            type: 'PAYMENT_SUCCESS',
            channel: 'EMAIL',
            status: 'PENDING',
            title: 'Thanh toan thanh cong',
            body: `Ban da thanh toan ${amount.toLocaleString('vi-VN')} ${currency} cho don hang ${order_id}. Cam on da mua khoa hoc!`,
            metadata: {
              orderId: order_id,
              courseId: course_id,
              amount,
              currency,
              vnpTxnRef: event.data.vnp_txn_ref,
            },
            eventId: event.event_id,
            traceId: event.trace_id,
          },
          update: {},
        }),
      );

      if (notification.status === 'SENT') return;
      const userData = await getUserData(user_id);
      if (!userData) throw new Error(`User ${user_id} unavailable for payment email`);
      const html = getPaymentSuccessTemplate(userData.name, amount, currency, order_id);
      await this.deliverEmail({
        notificationId: notification.id,
        eventId: event.event_id,
        to: userData.email,
        subject: 'Thanh toan thanh cong don hang tren LMS',
        html,
      });
      logger.info({ orderId: order_id, userId: user_id }, 'Email Payment Success sent.');
    };

    const paymentTopics: KafkaTopic[] = [
      TOPICS.PAYMENT_ORDER_COMPLETED,
      TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S,
      TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S,
      TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_1M,
    ];

    await Promise.all(
      paymentTopics.map(async (topic) => {
        const consumer = await createConsumer(`notification-service.payment.${topic}`);
        this.consumers.push(consumer);
        await consumeWithRetry<PaymentOrderCompletedEvent>(consumer, producer, {
          topic,
          groupId: `notification-service.payment.${topic}`,
          retry: PAYMENT_ORDER_COMPLETED_RETRY,
          handler: paymentHandler,
          onError: (err) => logger.error({ err, topic }, 'Payment notification consumer failed'),
        });
        logger.info({ topic }, 'Subscribed to payment.order.completed flow');
      }),
    );

    const enrollmentHandler = async (event: KafkaEventEnvelope<EnrollmentCreatedEvent>) => {
      const { user_id, course_id, order_id } = event.data;

      const notification = await withRetry(() =>
        this.prisma.notification.upsert({
          where: { eventId: event.event_id },
          create: {
            userId: user_id,
            type: 'ENROLLMENT_CREATED',
            channel: 'EMAIL',
            status: 'PENDING',
            title: 'Ghi danh thanh cong',
            body: 'Chuc mung! Ban da duoc ghi danh vao khoa hoc. Vao trang Hoc cua toi de bat dau.',
            metadata: {
              courseId: course_id,
              orderId: order_id ?? null,
            },
            eventId: event.event_id,
            traceId: event.trace_id,
          },
          update: {},
        }),
      );

      if (notification.status === 'SENT') return;
      const userData = await getUserData(user_id);
      if (!userData) throw new Error(`User ${user_id} unavailable for enrollment email`);
      const html = getEnrollmentCreatedTemplate(userData.name);
      await this.deliverEmail({
        notificationId: notification.id,
        eventId: event.event_id,
        to: userData.email,
        subject: 'Ghi danh thanh cong khoa hoc tren LMS',
        html,
      });
      logger.info({ courseId: course_id, userId: user_id }, 'Email Enrollment Created sent.');
    };

    const enrollmentTopics: KafkaTopic[] = [
      TOPICS.ENROLLMENT_CREATED,
      TOPICS.ENROLLMENT_CREATED_RETRY_5S,
      TOPICS.ENROLLMENT_CREATED_RETRY_1M,
    ];

    await Promise.all(
      enrollmentTopics.map(async (topic) => {
        const consumer = await createConsumer(`notification-service.enrollment.${topic}`);
        this.consumers.push(consumer);
        await consumeWithRetry<EnrollmentCreatedEvent>(consumer, producer, {
          topic,
          groupId: `notification-service.enrollment.${topic}`,
          retry: ENROLLMENT_CREATED_RETRY,
          handler: enrollmentHandler,
          onError: (err) => logger.error({ err, topic }, 'Enrollment notification consumer failed'),
        });
        logger.info({ topic }, 'Subscribed to learning.enrollment.created flow');
      }),
    );
  }
}
