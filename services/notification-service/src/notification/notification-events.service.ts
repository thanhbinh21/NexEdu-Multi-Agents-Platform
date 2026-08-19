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
  type CompletionDecidedEvent,
  type CertificateIssuedEvent,
  type QaQuestionCreatedEvent,
  type QaAnswerCreatedEvent,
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
              paymentReference: event.data.payment_reference,
              paymentProvider: event.data.payment_method,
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

    const completionConsumer = await createConsumer('notification-service.completion.v1');
    this.consumers.push(completionConsumer);
    await consumeWithRetry<CompletionDecidedEvent>(completionConsumer, producer, {
      topic: TOPICS.COMPLETION_DECIDED,
      groupId: 'notification-service.completion.v1',
      handler: async (event) => {
        if (event.data.outcome !== 'COMPLETED') return;
        await withRetry(() => this.prisma.notification.upsert({
          where: { eventId: event.event_id },
          create: {
            userId: event.data.user_id,
            type: 'COURSE_COMPLETED',
            channel: 'IN_APP',
            status: 'SENT',
            title: 'Bạn đã hoàn thành khóa học',
            body: 'Các yêu cầu của phiên bản khóa học đã được xác nhận. Chứng chỉ sẽ xuất hiện sau khi được cấp.',
            metadata: {
              courseId: event.data.course_id,
              courseVersionId: event.data.course_version_id,
              decisionFingerprint: event.data.decision_fingerprint,
              route: '/dashboard/certificates',
            },
            eventId: event.event_id,
            traceId: event.trace_id,
            sentAt: new Date(),
          },
          update: {},
        }));
      },
      onError: (err) => logger.error({ err }, 'Completion notification consumer failed'),
    });

    const certificateConsumer = await createConsumer('notification-service.certificate.v1');
    this.consumers.push(certificateConsumer);
    await consumeWithRetry<CertificateIssuedEvent>(certificateConsumer, producer, {
      topic: TOPICS.CERTIFICATE_ISSUED,
      groupId: 'notification-service.certificate.v1',
      handler: async (event) => {
        await withRetry(() => this.prisma.notification.upsert({
          where: { eventId: event.event_id },
          create: {
            userId: event.data.user_id,
            type: 'CERTIFICATE_ISSUED',
            channel: 'IN_APP',
            status: 'SENT',
            title: 'Chứng chỉ đã sẵn sàng',
            body: `Chứng chỉ ${event.data.certificate_number} đã được cấp.`,
            metadata: {
              courseId: event.data.course_id,
              courseVersionId: event.data.course_version_id,
              certificateNumber: event.data.certificate_number,
              route: `/certificates/${encodeURIComponent(event.data.certificate_number)}`,
            },
            eventId: event.event_id,
            traceId: event.trace_id,
            sentAt: new Date(),
          },
          update: {},
        }));
      },
      onError: (err) => logger.error({ err }, 'Certificate notification consumer failed'),
    });

    const questionConsumer = await createConsumer('notification-service.qa-question.v1');
    this.consumers.push(questionConsumer);
    await consumeWithRetry<QaQuestionCreatedEvent>(questionConsumer, producer, {
      topic: TOPICS.QA_QUESTION_CREATED,
      groupId: 'notification-service.qa-question.v1',
      handler: async (event) => {
        await withRetry(() => this.prisma.notification.upsert({
          where: { eventId: event.event_id },
          create: {
            userId: event.data.recipient_user_id,
            type: 'QA_QUESTION_CREATED',
            channel: 'IN_APP',
            status: 'SENT',
            title: 'Có câu hỏi mới trong khóa học',
            body: event.data.title,
            metadata: {
              questionId: event.data.question_id,
              courseId: event.data.course_id,
              courseVersionId: event.data.course_version_id ?? null,
              lessonId: event.data.lesson_id ?? null,
              route: event.data.lesson_id
                ? `/learn/${encodeURIComponent(event.data.course_id)}/lesson/${encodeURIComponent(event.data.lesson_id)}`
                : `/learn/${encodeURIComponent(event.data.course_id)}`,
            },
            eventId: event.event_id,
            traceId: event.trace_id,
            sentAt: new Date(),
          },
          update: {},
        }));
      },
      onError: (err) => logger.error({ err }, 'Q&A question notification consumer failed'),
    });

    const answerConsumer = await createConsumer('notification-service.qa-answer.v1');
    this.consumers.push(answerConsumer);
    await consumeWithRetry<QaAnswerCreatedEvent>(answerConsumer, producer, {
      topic: TOPICS.QA_ANSWER_CREATED,
      groupId: 'notification-service.qa-answer.v1',
      handler: async (event) => {
        await withRetry(() => this.prisma.notification.upsert({
          where: { eventId: event.event_id },
          create: {
            userId: event.data.recipient_user_id,
            type: 'QA_ANSWER_CREATED',
            channel: 'IN_APP',
            status: 'SENT',
            title: 'Câu hỏi của bạn đã có trả lời',
            body: 'Mở bài học để xem câu trả lời mới từ giảng viên.',
            metadata: {
              answerId: event.data.answer_id,
              questionId: event.data.question_id,
              courseId: event.data.course_id,
              courseVersionId: event.data.course_version_id ?? null,
              lessonId: event.data.lesson_id ?? null,
              route: event.data.lesson_id
                ? `/learn/${encodeURIComponent(event.data.course_id)}/lesson/${encodeURIComponent(event.data.lesson_id)}?questionId=${encodeURIComponent(event.data.question_id)}`
                : `/learn/${encodeURIComponent(event.data.course_id)}?questionId=${encodeURIComponent(event.data.question_id)}`,
            },
            eventId: event.event_id,
            traceId: event.trace_id,
            sentAt: new Date(),
          },
          update: {},
        }));
      },
      onError: (err) => logger.error({ err }, 'Q&A answer notification consumer failed'),
    });
  }
}
