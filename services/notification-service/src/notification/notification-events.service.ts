import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { logger } from '@lms/logger';
import { withRetry } from '@lms/db-prisma';
import {
  createConsumer,
  createProducer,
  consumeTopicRoutes,
  ENROLLMENT_CREATED_RETRY,
  PAYMENT_ORDER_COMPLETED_RETRY,
  TOPICS,
  KafkaEventEnvelopeSchema,
  PaymentOrderCompletedSchema,
  EnrollmentCreatedSchema,
  CompletionDecidedSchema,
  CertificateIssuedSchema,
  QaQuestionCreatedSchema,
  QaAnswerCreatedSchema,
  type EnrollmentCreatedEvent,
  type KafkaEventEnvelope,
  type KafkaTopic,
  type PaymentOrderCompletedEvent,
  type TopicConsumerRoute,
} from '@lms/kafka-client';
import { PrismaService } from '../prisma/prisma.service.js';
import { EmailDeliveryError, getEnrollmentCreatedTemplate, getPaymentSuccessTemplate, sendEmail } from '../lib/mailer.js';
import { getUserData } from '../lib/user.js';

function notificationErrorCode(error: unknown): string {
  if (error instanceof EmailDeliveryError) return error.code;
  if (error instanceof Error && error.message === 'NOTIFICATION_RECIPIENT_UNAVAILABLE') return error.message;
  return 'NOTIFICATION_EVENT_FAILED';
}

function isRetryableEmailFailure(code: unknown): boolean {
  return code === 'EMAIL_DELIVERY_UNAVAILABLE' || code === 'EMAIL_DELIVERY_RETRYABLE';
}

export class NotificationReplayError extends Error {
  constructor(readonly code: 'UNSUPPORTED_TOPIC' | 'INVALID_EVENT_ENVELOPE' | 'INVALID_EVENT_PAYLOAD') {
    super(code);
    this.name = 'NotificationReplayError';
  }
}

@Injectable()
export class NotificationEventsService implements OnModuleInit, OnApplicationShutdown {
  private readonly demoEmailAttempts = new Map<string, number>();
  private readonly consumers: Array<Awaited<ReturnType<typeof createConsumer>>> = [];
  private producer: Awaited<ReturnType<typeof createProducer>> | null = null;
  private startPromise: Promise<void> | null = null;
  private readonly replayHandlers = new Map<KafkaTopic, TopicConsumerRoute<any>>();

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    if (process.env.NOTIFICATION_EMBEDDED_WORKERS === 'false') {
      logger.info('[NOTIFICATION-SERVICE] Embedded workers disabled for this process');
      return;
    }
    if (!process.env.KAFKA_BROKER) return;
    this.startWithRetry();
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.all(this.consumers.map((consumer) => consumer.disconnect().catch(() => undefined)));
    await this.producer?.disconnect().catch(() => undefined);
  }

  private startWithRetry(): void {
    void this.startConsumers().catch(() => {
      logger.error({ errorCode: 'CONSUMER_START_FAILED' }, '[NOTIFICATION-SERVICE] Consumer start failed - retry in 10s');
      setTimeout(() => {
        this.startWithRetry();
      }, 10_000);
    });
  }

  private async startConsumers(): Promise<void> {
    if (this.startPromise) return this.startPromise;

    this.startPromise = this.createConsumers().catch(async (err) => {
      await Promise.all(this.consumers.map((consumer) => consumer.disconnect().catch(() => undefined)));
      this.consumers.length = 0;
      await this.producer?.disconnect().catch(() => undefined);
      this.producer = null;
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
    const claimed = await withRetry(() => this.prisma.notification.updateMany({
      where: {
        id: params.notificationId,
        OR: [
          { status: 'PENDING' },
          { status: 'FAILED', lastError: { in: ['EMAIL_DELIVERY_UNAVAILABLE', 'EMAIL_DELIVERY_RETRYABLE'] } },
        ],
      },
      data: { status: 'FAILED', lastError: 'EMAIL_DELIVERY_UNCERTAIN', attemptCount: { increment: 1 } },
    }));
    if (claimed.count !== 1) return;

    const configuredFailures = Number(process.env.DEMO_NOTIFICATION_FAIL_ATTEMPTS || 0);
    const attempt = (this.demoEmailAttempts.get(params.eventId) || 0) + 1;
    this.demoEmailAttempts.set(params.eventId, attempt);

    try {
      if (attempt <= configuredFailures) {
        logger.warn({ attempt }, 'Demo transient email failure');
        throw new EmailDeliveryError();
      }
      await sendEmail(params.to, params.subject, params.html);
      const sent = await withRetry(() => this.prisma.notification.updateMany({
        where: { id: params.notificationId, status: 'FAILED', lastError: 'EMAIL_DELIVERY_UNCERTAIN' },
        data: { status: 'SENT', sentAt: new Date(), lastError: null },
      }));
      if (!sent.count) throw new EmailDeliveryError();
    } catch (error) {
      // Retry known pre-delivery failures; keep unconfirmed SMTP outcomes terminal to prevent duplicate sends.
      const code = error instanceof EmailDeliveryError ? error.code : 'EMAIL_DELIVERY_UNCERTAIN';
      if (code !== 'EMAIL_DELIVERY_UNCERTAIN') {
        await withRetry(() => this.prisma.notification.updateMany({
          where: { id: params.notificationId, status: 'FAILED', lastError: 'EMAIL_DELIVERY_UNCERTAIN' },
          data: { lastError: code },
        }));
      }
      throw new EmailDeliveryError(code);
    }
  }

  async retryNotification(notificationId: string): Promise<{ id: string; status: string }> {
    const notification = await this.prisma.notification.findUnique({ where: { id: notificationId } });
    if (!notification) throw new Error('NOTIFICATION_NOT_FOUND');
    if (notification.status !== 'FAILED') throw new Error('NOTIFICATION_NOT_RETRYABLE');
    if (notification.channel !== 'EMAIL') throw new Error('NOTIFICATION_CHANNEL_NOT_RETRYABLE');
    if (notification.type !== 'PAYMENT_SUCCESS' && notification.type !== 'ENROLLMENT_CREATED') {
      throw new Error('NOTIFICATION_RETRY_UNSUPPORTED');
    }
    if (!isRetryableEmailFailure(notification.lastError)) {
      throw new Error(notification.lastError === 'EMAIL_DELIVERY_UNCERTAIN' ? 'NOTIFICATION_DELIVERY_UNCERTAIN' : 'NOTIFICATION_NOT_RETRYABLE');
    }

    const userData = await getUserData(notification.userId);
    if (!userData) throw new Error('NOTIFICATION_RECIPIENT_UNAVAILABLE');
    const metadata = (notification.metadata && typeof notification.metadata === 'object' && !Array.isArray(notification.metadata))
      ? notification.metadata as Record<string, unknown>
      : {};
    let html: string;
    let subject: string;
    if (notification.type === 'PAYMENT_SUCCESS') {
      html = getPaymentSuccessTemplate(userData.name, Number(metadata.amount || 0), String(metadata.currency || 'VND'), String(metadata.orderId || ''));
      subject = 'Thanh toan thanh cong don hang tren LMS';
    } else {
      html = getEnrollmentCreatedTemplate(userData.name);
      subject = 'Ghi danh thanh cong khoa hoc tren LMS';
    }

    const retryClaim = await withRetry(() => this.prisma.notification.updateMany({
      where: { id: notification.id, status: 'FAILED', lastError: notification.lastError },
      data: { status: 'PENDING', lastError: null },
    }));
    if (retryClaim.count !== 1) throw new Error('NOTIFICATION_NOT_RETRYABLE');
    await this.deliverEmail({ notificationId: notification.id, eventId: notification.eventId || notification.id, to: userData.email, subject, html });
    const updated = await this.prisma.notification.findUnique({ where: { id: notification.id }, select: { id: true, status: true } });
    return updated || { id: notification.id, status: 'SENT' };
  }

  async replayDeadLetter(topic: string, payload: unknown): Promise<void> {
    if (this.replayHandlers.size === 0) await this.createConsumers(false);
    const route = this.replayHandlers.get(topic as KafkaTopic);
    if (!route) throw new NotificationReplayError('UNSUPPORTED_TOPIC');
    const parsedEnvelope = KafkaEventEnvelopeSchema.safeParse(payload);
    if (!parsedEnvelope.success || parsedEnvelope.data.event_type !== topic) throw new NotificationReplayError('INVALID_EVENT_ENVELOPE');
    const parsedData = route.schema?.safeParse(parsedEnvelope.data.data);
    if (route.schema && !parsedData?.success) throw new NotificationReplayError('INVALID_EVENT_PAYLOAD');
    const event = {
      ...parsedEnvelope.data,
      data: route.schema ? parsedData!.data : parsedEnvelope.data.data,
    };
    await route.handler(event, undefined as never);
  }

  private async createConsumers(connectToKafka = true): Promise<void> {
    const routes: Array<TopicConsumerRoute<any>> = [];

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

      if (notification.status !== 'PENDING' && !(notification.status === 'FAILED' && isRetryableEmailFailure(notification.lastError))) return;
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
      logger.info({ channel: 'EMAIL' }, 'Payment notification email sent.');
    };

    const paymentTopics: KafkaTopic[] = [
      TOPICS.PAYMENT_ORDER_COMPLETED,
      TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S,
      TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S,
      TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_1M,
    ];

    routes.push(...paymentTopics.map((topic) => ({
      topic,
      consumerId: 'notification-service.events.v1',
      schema: PaymentOrderCompletedSchema,
      retry: PAYMENT_ORDER_COMPLETED_RETRY,
      handler: paymentHandler,
      onError: (err: unknown) => logger.error({ errorCode: notificationErrorCode(err), topic }, 'Payment notification consumer failed'),
    })));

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

      if (notification.status !== 'PENDING' && !(notification.status === 'FAILED' && isRetryableEmailFailure(notification.lastError))) return;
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
      logger.info({ channel: 'EMAIL' }, 'Enrollment notification email sent.');
    };

    const enrollmentTopics: KafkaTopic[] = [
      TOPICS.ENROLLMENT_CREATED,
      TOPICS.ENROLLMENT_CREATED_RETRY_5S,
      TOPICS.ENROLLMENT_CREATED_RETRY_1M,
    ];

    routes.push(...enrollmentTopics.map((topic) => ({
      topic,
      consumerId: 'notification-service.events.v1',
      schema: EnrollmentCreatedSchema,
      retry: ENROLLMENT_CREATED_RETRY,
      handler: enrollmentHandler,
      onError: (err: unknown) => logger.error({ errorCode: notificationErrorCode(err), topic }, 'Enrollment notification consumer failed'),
    })));

    routes.push({
      topic: TOPICS.COMPLETION_DECIDED,
      consumerId: 'notification-service.events.v1',
      schema: CompletionDecidedSchema,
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
      onError: (err: unknown) => logger.error({ errorCode: notificationErrorCode(err), topic: TOPICS.COMPLETION_DECIDED }, 'Completion notification consumer failed'),
    });

    routes.push({
      topic: TOPICS.CERTIFICATE_ISSUED,
      consumerId: 'notification-service.events.v1',
      schema: CertificateIssuedSchema,
      handler: async (event) => {
        const certificate = event.data;
        const isCreatorPathCertificate = certificate.certificate_type === 'CREATOR_PATH';
        await withRetry(() => this.prisma.notification.upsert({
          where: { eventId: event.event_id },
          create: {
            userId: certificate.user_id,
            type: 'CERTIFICATE_ISSUED',
            channel: 'IN_APP',
            status: 'SENT',
            title: isCreatorPathCertificate ? 'Chứng chỉ lộ trình đã sẵn sàng' : 'Chứng chỉ đã sẵn sàng',
            body: isCreatorPathCertificate
              ? `Chúc mừng! Bạn đã hoàn thành lộ trình “${certificate.creator_path_title}”. Chứng chỉ ${certificate.certificate_number} đã được cấp.`
              : `Chứng chỉ ${certificate.certificate_number} đã được cấp.`,
            metadata: isCreatorPathCertificate
              ? {
                certificateType: 'CREATOR_PATH',
                creatorPathId: certificate.creator_path_id,
                creatorPathRevision: certificate.creator_path_revision,
                creatorPathTitle: certificate.creator_path_title,
                certificateNumber: certificate.certificate_number,
                route: `/certificates/${encodeURIComponent(certificate.certificate_number)}`,
              }
              : {
                certificateType: 'COURSE',
                courseId: certificate.course_id,
                courseVersionId: certificate.course_version_id,
                certificateNumber: certificate.certificate_number,
                route: `/certificates/${encodeURIComponent(certificate.certificate_number)}`,
              },
            eventId: event.event_id,
            traceId: event.trace_id,
            sentAt: new Date(),
          },
          update: {},
        }));
      },
      onError: (err: unknown) => logger.error({ errorCode: notificationErrorCode(err), topic: TOPICS.CERTIFICATE_ISSUED }, 'Certificate notification consumer failed'),
    });

    routes.push({
      topic: TOPICS.QA_QUESTION_CREATED,
      consumerId: 'notification-service.events.v1',
      schema: QaQuestionCreatedSchema,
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
              route: `/instructor/qa?courseId=${encodeURIComponent(event.data.course_id)}&questionId=${encodeURIComponent(event.data.question_id)}`,
            },
            eventId: event.event_id,
            traceId: event.trace_id,
            sentAt: new Date(),
          },
          update: {},
        }));
      },
      onError: (err: unknown) => logger.error({ errorCode: notificationErrorCode(err), topic: TOPICS.QA_QUESTION_CREATED }, 'Q&A question notification consumer failed'),
    });

    routes.push({
      topic: TOPICS.QA_ANSWER_CREATED,
      consumerId: 'notification-service.events.v1',
      schema: QaAnswerCreatedSchema,
      handler: async (event) => {
        await withRetry(() => this.prisma.notification.upsert({
          where: { eventId: event.event_id },
          create: {
            userId: event.data.recipient_user_id,
            type: 'QA_ANSWER_CREATED',
            channel: 'IN_APP',
            status: 'SENT',
            title: 'Câu hỏi của bạn đã có trả lời',
            body: 'Mở thread Q&A để xem câu trả lời mới từ giảng viên.',
            metadata: {
              answerId: event.data.answer_id,
              questionId: event.data.question_id,
              courseId: event.data.course_id,
              courseVersionId: event.data.course_version_id ?? null,
              lessonId: event.data.lesson_id ?? null,
              route: `/qa/${encodeURIComponent(event.data.question_id)}`,
            },
            eventId: event.event_id,
            traceId: event.trace_id,
            sentAt: new Date(),
          },
          update: {},
        }));
      },
      onError: (err: unknown) => logger.error({ errorCode: notificationErrorCode(err), topic: TOPICS.QA_ANSWER_CREATED }, 'Q&A answer notification consumer failed'),
    });

    this.replayHandlers.clear();
    for (const route of routes) this.replayHandlers.set(route.topic, route);
    if (!connectToKafka) return;

    const producer = await createProducer();
    this.producer = producer;
    const consumer = await createConsumer('notification-service.events.v1');
    this.consumers.push(consumer);
    await consumeTopicRoutes(consumer, producer, {
      routes,
      partitionsConsumedConcurrently: routes.length,
    });
    logger.info({ routeCount: routes.length }, 'Notification event consumer running');
  }
}
