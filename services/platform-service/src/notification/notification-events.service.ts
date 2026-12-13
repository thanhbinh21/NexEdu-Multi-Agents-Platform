import { Injectable, OnApplicationShutdown, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/index.js';
import { logger } from '@lms/logger';
import { validatePlatformNotificationEnv } from '@lms/env-validator';
import { withRetry } from '@lms/db-prisma';
import {
  createConsumer,
  createProducer,
  consumeTopicRoutes,
  CREATOR_PATH_ORDER_COMPLETED_RETRY,
  ENROLLMENT_CREATED_RETRY,
  PATH_ENROLLED_RETRY,
  PathEnrolledSchema,
  type PathEnrolledEvent,
  PAYMENT_ORDER_COMPLETED_RETRY,
  PAYMENT_EARNING_HELD_RETRY,
  PAYMENT_EARNING_AVAILABLE_RETRY,
  PAYOUT_REQUESTED_RETRY,
  PAYOUT_STATUS_CHANGED_RETRY,
  TOPICS,
  KafkaEventEnvelopeSchema,
  PaymentOrderCompletedSchema,
  CreatorPathOrderCompletedSchema,
  PaymentEarningHeldSchema,
  PaymentEarningAvailableSchema,
  PayoutRequestedSchema,
  PayoutStatusChangedSchema,
  EnrollmentCreatedSchema,
  CompletionDecidedSchema,
  CertificateIssuedSchema,
  QaQuestionCreatedSchema,
  QaAnswerCreatedSchema,
  QaFollowUpCreatedSchema,
  type EnrollmentCreatedEvent,
  type KafkaEventEnvelope,
  type KafkaTopic,
  type PaymentOrderCompletedEvent,
  type CreatorPathOrderCompletedEvent,
  type TopicConsumerRoute,
} from '@lms/kafka-client';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  EmailDeliveryError,
  getEnrollmentCreatedTemplate,
  getNotificationTemplate,
  getPaymentSuccessTemplate,
  isAdminEmailDeliveryReceipt,
  SAFE_EMAIL_FAILURES,
  isResendMessageId,
} from './resend.adapter.js';
import { EmailDeliveryService } from './email-delivery.service.js';
import { getAdminIds, getUserData } from '../lib/user.js';

function notificationErrorCode(error: unknown): string {
  if (error instanceof EmailDeliveryError) return error.code;
  if (error instanceof Error && error.message === 'NOTIFICATION_RECIPIENT_UNAVAILABLE') return error.message;
  return 'NOTIFICATION_EVENT_FAILED';
}

function isRetryableEmailFailure(code: unknown): boolean {
  return code === 'EMAIL_DELIVERY_UNAVAILABLE' || code === 'EMAIL_DELIVERY_RETRYABLE';
}

// The shared bulk email gate admits one send. Always attempt both recipients before Kafka retry.
async function deliverToParticipants(learner: () => Promise<void>, creator: () => Promise<void>): Promise<void> {
  try {
    await learner();
  } finally {
    await creator();
  }
}

function formatVnd(amount: number): string {
  return new Intl.NumberFormat('vi-VN').format(amount) + ' ₫';
}

function creatorQaNotificationRoute(data: { question_id: string; course_id: string; course_version_id?: string; creator_path_id?: string; creator_path_revision?: number; lesson_id?: string }): string {
  const query = new URLSearchParams({ courseId: data.course_id, questionId: data.question_id });
  if (data.course_version_id) query.set('courseVersionId', data.course_version_id);
  if (data.creator_path_id) query.set('creatorPathId', data.creator_path_id);
  if (data.creator_path_revision !== undefined) query.set('creatorPathRevision', String(data.creator_path_revision));
  if (data.lesson_id) query.set('lessonId', data.lesson_id);
  return `/creator/studio/qa?${query}`;
}

export class NotificationReplayError extends Error {
  constructor(readonly code: 'UNSUPPORTED_TOPIC' | 'INVALID_EVENT_ENVELOPE' | 'INVALID_EVENT_PAYLOAD') {
    super(code);
    this.name = 'NotificationReplayError';
  }
}

@Injectable()
export class NotificationEventsService implements OnModuleInit, OnModuleDestroy, OnApplicationShutdown {
  private readonly demoEmailAttempts = new Map<string, number>();
  private readonly consumers: Array<Awaited<ReturnType<typeof createConsumer>>> = [];
  private producer: Awaited<ReturnType<typeof createProducer>> | null = null;
  private startPromise: Promise<void> | null = null;
  private retryTimer: NodeJS.Timeout | null = null;
  private stopping = false;
  private drainPromise: Promise<void> | null = null;
  private restartBlocked = false;
  private readonly replayHandlers = new Map<KafkaTopic, TopicConsumerRoute<any>>();
  private eventsEnabled = false;
  private startupReady = false;

  constructor(private readonly prisma: PrismaService, private readonly emailDelivery: EmailDeliveryService) {}

  onModuleInit(): void {
    if (!process.env.KAFKA_BROKER?.trim()) {
      if (process.env.NODE_ENV === 'production') {
        this.eventsEnabled = true;
        logger.error({ code: 'KAFKA_BROKER_MISSING' }, '[PLATFORM-NOTIFICATION] KAFKA_BROKER is required in production');
      } else {
        logger.warn({ code: 'KAFKA_BROKER_MISSING' }, '[PLATFORM-NOTIFICATION] KAFKA_BROKER not configured; skipping event consumer startup');
      }
      return;
    }
    this.eventsEnabled = true;
    try {
      validatePlatformNotificationEnv();
    } catch {
      logger.error({ errorCode: 'NOTIFICATION_EVENTS_CONFIG_INVALID' }, 'Notification event worker configuration is unavailable');
      return;
    }
    this.startWithRetry();
  }

  isReady(): boolean { return !this.eventsEnabled || this.startupReady; }

  stopAcceptingWork(): void {
    if (this.stopping) return;
    this.stopping = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const topics = [...this.replayHandlers.keys()].map((topic) => ({ topic }));
    for (const consumer of this.consumers) {
      try { consumer.pause(topics); }
      catch { /* A consumer still starting cannot pause; drain awaits startup then stops it. */ }
    }
  }

  drain(): Promise<void> {
    this.stopAcceptingWork();
    return this.drainPromise ??= (async () => {
      await this.startPromise?.catch(() => undefined);
      await Promise.all(this.consumers.map((consumer) => consumer.stop()));
    })();
  }

  onModuleDestroy(): Promise<void> { return this.drain(); }

  async onApplicationShutdown(): Promise<void> {
    await this.drain();

    const stopped = await Promise.allSettled(this.consumers.map((consumer) => consumer.disconnect()));
    if (stopped.some((result) => result.status === 'rejected')) {
      throw new Error('NOTIFICATION_CONSUMER_SHUTDOWN_FAILED');
    }
    this.consumers.length = 0;
    if (this.producer) {
      await this.producer.disconnect();
      this.producer = null;
    }
  }

  private startWithRetry(): void {
    if (this.stopping || this.restartBlocked) return;
    void this.startConsumers().catch(() => {
      if (this.stopping || this.restartBlocked) return;
      this.startupReady = false;
      logger.error({ errorCode: 'CONSUMER_START_FAILED' }, '[NOTIFICATION-SERVICE] Consumer start failed - retry in 10s');
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        this.startWithRetry();
      }, 10_000);
      this.retryTimer.unref();
    });
  }

  private async startConsumers(): Promise<void> {
    if (this.stopping || this.restartBlocked) return;
    if (this.startPromise) return this.startPromise;

    this.startPromise = this.createConsumers().then(() => { this.startupReady = true; }).catch(async (err) => {
      this.startupReady = false;
      const consumers = [...this.consumers];
      const stopped = await Promise.allSettled(consumers.map((consumer) => consumer.disconnect()));
      this.consumers.splice(0, this.consumers.length, ...consumers.filter((_, index) => stopped[index]?.status === 'rejected'));
      if (this.consumers.length > 0) this.restartBlocked = true;
      if (!this.restartBlocked && this.producer) {
        try {
          await this.producer.disconnect();
          this.producer = null;
        } catch {
          this.restartBlocked = true;
        }
      }
      this.startPromise = null;
      if (this.restartBlocked) logger.error({ errorCode: 'CONSUMER_CLEANUP_FAILED' }, 'Notification consumer cleanup failed; automatic restart stopped');
      throw err;
    });

    return this.startPromise;
  }

  private async notifyBoth(eventId: string, traceId: string, notice: {
    userId: string;
    type: 'ENROLLMENT_CREATED' | 'EARNING_HELD' | 'EARNING_AVAILABLE';
    title: string;
    body: string;
    metadata: Prisma.InputJsonObject;
  }, emailEnabled = true): Promise<void> {
    await withRetry(() => this.prisma.notification.upsert({
      where: { eventId },
      create: { ...notice, eventId, traceId, channel: 'IN_APP', status: 'SENT', sentAt: new Date() },
      update: {},
    }));
    if (!emailEnabled) return;
    const emailId = eventId + ':email';
    const row = await withRetry(() => this.prisma.notification.upsert({
      where: { eventId: emailId },
      create: { ...notice, eventId: emailId, traceId, channel: 'EMAIL', status: 'PENDING', sourceResourceType: 'DUAL_NOTIFICATION' },
      update: {},
    }));
    if (row.status !== 'PENDING' && !(row.status === 'FAILED' && isRetryableEmailFailure(row.lastError))) return;
    const recipient = await getUserData(notice.userId, traceId);
    if (!recipient?.email || recipient.id !== notice.userId) {
      await withRetry(() => this.prisma.notification.updateMany({
        where: { id: row.id, status: 'PENDING' },
        data: { status: 'FAILED', lastError: 'EMAIL_DELIVERY_UNAVAILABLE' },
      }));
      throw new Error('NOTIFICATION_RECIPIENT_UNAVAILABLE');
    }
    await this.deliverEmail({
      notificationId: row.id, eventId: emailId, to: recipient.email,
      subject: notice.title + ' | NexEdu',
      html: getNotificationTemplate(recipient.name, notice.title, notice.body),
      metadata: notice.metadata,
    });
  }

  private async deliverEmail(params: {
    notificationId: string;
    eventId: string;
    to: string;
    subject: string;
    html: string;
    metadata?: unknown;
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
    const attempt = configuredFailures > 0 ? (this.demoEmailAttempts.get(params.eventId) || 0) + 1 : 0;
    if (configuredFailures > 0) this.demoEmailAttempts.set(params.eventId, attempt);

    try {
      if (configuredFailures > 0 && attempt <= configuredFailures) {
        logger.warn({ attempt }, 'Demo transient email failure');
        throw new EmailDeliveryError();
      }
      const delivery = await this.emailDelivery.sendNotificationEmail(params.to, params.subject, params.html, params.eventId);
      if (delivery.skippedByConfig === true) {
        if (delivery.reason !== 'EMAIL_DISABLED_BY_CONFIG' && delivery.reason !== 'MOCKED') throw new EmailDeliveryError();
      } else if (delivery.skippedByConfig !== false || !isResendMessageId(delivery.messageId)) {
        throw new EmailDeliveryError();
      }
      const isSkipped = delivery.skippedByConfig;
      const deliveryMetadata = params.metadata && typeof params.metadata === 'object' && !Array.isArray(params.metadata)
        ? params.metadata as Prisma.InputJsonObject
        : {};
      const sent = await withRetry(() => this.prisma.notification.updateMany({
        where: { id: params.notificationId, status: 'FAILED', lastError: 'EMAIL_DELIVERY_UNCERTAIN' },
        data: {
          status: isSkipped ? delivery.reason === 'MOCKED' ? 'MOCKED' : 'FAILED' : 'SENT',
          sentAt: isSkipped ? null : new Date(),
          lastError: isSkipped && delivery.reason === 'EMAIL_DISABLED_BY_CONFIG' ? 'EMAIL_DISABLED_BY_CONFIG' : null,
          metadata: {
            ...deliveryMetadata,
            ...(isSkipped
              ? { deliveryMode: delivery.reason === 'MOCKED' ? 'MOCKED' : 'DISABLED_BY_CONFIG' }
              : { deliveryMode: 'RESEND', messageId: delivery.messageId }),
          },
        },
      }));
      if (!sent.count) throw new EmailDeliveryError();
      if (isSkipped) {
        logger.info(
          { channel: 'EMAIL', deliveryMode: delivery.reason === 'MOCKED' ? 'MOCKED' : 'DISABLED_BY_CONFIG' },
          'Notification email was not sent.',
        );
      }
    } catch (error) {
      // Retry known pre-delivery failures; keep unconfirmed provider outcomes terminal to prevent duplicate sends.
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

    const metadata = (notification.metadata && typeof notification.metadata === 'object' && !Array.isArray(notification.metadata))
      ? notification.metadata as Record<string, unknown>
      : {};
    const isSecurityReceipt = notification.sourceService === 'auth-service' || Boolean(metadata.securityEventType);
    const isAdminDirect = notification.type === 'SYSTEM'
      && !isSecurityReceipt
      && (notification.sourceResourceType === 'ADMIN_DIRECT' || metadata.directMessage === true);
    const isAdminBroadcast = notification.type === 'ADMIN_BROADCAST';
    const dual = notification.sourceResourceType === 'DUAL_NOTIFICATION';
    const isTransactional = dual || notification.type === 'PAYMENT_SUCCESS' || notification.type === 'ENROLLMENT_CREATED';

    if (!isTransactional && !isAdminDirect && !isAdminBroadcast) {
      throw new Error('NOTIFICATION_RETRY_UNSUPPORTED');
    }
    if (isTransactional && !isRetryableEmailFailure(notification.lastError)) {
      throw new Error(notification.lastError === 'EMAIL_DELIVERY_UNCERTAIN' ? 'NOTIFICATION_DELIVERY_UNCERTAIN' : 'NOTIFICATION_NOT_RETRYABLE');
    }
    if ((isAdminDirect || isAdminBroadcast) && notification.lastError === 'EMAIL_DELIVERY_UNCERTAIN') {
      throw new Error('NOTIFICATION_DELIVERY_UNCERTAIN');
    }

    if ((isAdminDirect || isAdminBroadcast) && !SAFE_EMAIL_FAILURES.includes(notification.lastError ?? '')) {
      throw new Error('NOTIFICATION_NOT_RETRYABLE');
    }

    const userData = await getUserData(notification.userId, notification.traceId || '');
    if (!userData || !userData.email || (dual && userData.id !== notification.userId)) throw new Error('NOTIFICATION_RECIPIENT_UNAVAILABLE');

    if (isAdminDirect || isAdminBroadcast) {
      const retryClaim = await withRetry(() => this.prisma.notification.updateMany({
        where: { id: notification.id, status: 'FAILED', lastError: notification.lastError },
        data: { status: 'PENDING', lastError: null, attemptCount: { increment: 1 } },
      }));
      if (retryClaim.count !== 1) throw new Error('NOTIFICATION_NOT_RETRYABLE');

      const safeTitle = String(notification.title || 'Thông báo từ NexEdu').replace(/[<>&"]/g, '');
      const safeBody = String(notification.body || '').replace(/[<>&"]/g, '').replace(/\r?\n/g, '<br/>');
      try {
        const receipt = await this.emailDelivery.sendAdminNotificationEmail(
          userData.email,
          `[NexEdu] ${safeTitle}`,
          `<p>${safeBody}</p>`,
          notification.eventId || notification.id,
        );
        if (!isAdminEmailDeliveryReceipt(receipt)) throw new EmailDeliveryError('EMAIL_DELIVERY_UNCERTAIN');
        const isDevSink = receipt.deliveryMode === 'DEV_SINK';
        const nextStatus = isDevSink ? 'MOCKED' : 'SENT';
        const stored = await withRetry(() => this.prisma.notification.updateMany({
          where: { id: notification.id, status: 'PENDING' },
          data: {
            status: nextStatus,
            sentAt: isDevSink ? null : new Date(),
            lastError: null,
            metadata: {
              ...metadata,
              deliveryMode: receipt.deliveryMode,
              ...(isDevSink ? { sinkRecordedAt: receipt.sinkRecordedAt } : { messageId: receipt.messageId }),
            },
          },
        }));
        if (stored.count !== 1) throw new EmailDeliveryError('EMAIL_DELIVERY_UNCERTAIN');
        return { id: notification.id, status: nextStatus };
      } catch (error) {
        const code = error instanceof EmailDeliveryError ? error.code : 'EMAIL_DELIVERY_UNCERTAIN';
        await withRetry(() => this.prisma.notification.updateMany({
          where: { id: notification.id, status: 'PENDING' },
          data: { status: 'FAILED', lastError: code },
        }));
        throw new EmailDeliveryError(code);
      }
    }

    let html: string;
    let subject: string;
    if (dual) {
      html = getNotificationTemplate(userData.name, notification.title, notification.body);
      subject = notification.title + ' | NexEdu';
    } else if (notification.type === 'PAYMENT_SUCCESS') {
      html = getPaymentSuccessTemplate(userData.name, Number(metadata.amount || 0), String(metadata.currency || 'VND'), String(metadata.orderId || ''));
      subject = 'Đã ghi nhận thanh toán trên NexEdu';
    } else {
      html = getEnrollmentCreatedTemplate(userData.name);
      subject = 'Nội dung đã sẵn sàng để học | NexEdu';
    }

    const retryClaim = await withRetry(() => this.prisma.notification.updateMany({
      where: { id: notification.id, status: 'FAILED', lastError: notification.lastError },
      data: { status: 'PENDING', lastError: null },
    }));
    if (retryClaim.count !== 1) throw new Error('NOTIFICATION_NOT_RETRYABLE');
    await this.deliverEmail({
      notificationId: notification.id,
      eventId: notification.eventId || notification.id,
      to: userData.email,
      subject,
      html,
      metadata: notification.metadata,
    });
    const updated = await this.prisma.notification.findUnique({ where: { id: notification.id }, select: { id: true, status: true } });
    if (!updated) throw new EmailDeliveryError('EMAIL_DELIVERY_UNCERTAIN');
    return updated;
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

  async verifyDeadLetter(topic: string, eventId: string): Promise<{ verified: boolean; notificationCount: number }> {
    if (this.replayHandlers.size === 0) await this.createConsumers(false);
    if (!this.replayHandlers.has(topic as KafkaTopic) || !eventId.trim()) {
      throw new NotificationReplayError('UNSUPPORTED_TOPIC');
    }
    const payoutFanout = topic === TOPICS.PAYOUT_REQUESTED;
    const emailTopics: KafkaTopic[] = [
      TOPICS.PAYMENT_ORDER_COMPLETED, TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S,
      TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S, TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S_2,
      TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_1M, TOPICS.CREATOR_PATH_ORDER_COMPLETED,
      TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_5S, TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S,
      TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S_2, TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_1M,
      TOPICS.ENROLLMENT_CREATED, TOPICS.ENROLLMENT_CREATED_RETRY_5S,
      TOPICS.ENROLLMENT_CREATED_RETRY_30S, TOPICS.ENROLLMENT_CREATED_RETRY_30S_2,
      TOPICS.ENROLLMENT_CREATED_RETRY_1M,
    ];
    const path = topic === TOPICS.PATH_ENROLLED || PATH_ENROLLED_RETRY.retryChain.some(step => step.topic === topic);
    const earning = [PAYMENT_EARNING_HELD_RETRY, PAYMENT_EARNING_AVAILABLE_RETRY]
      .some(policy => policy.mainTopic === topic || policy.retryChain.some(step => step.topic === topic));
    const requiresEmailReceipt = emailTopics.includes(topic as KafkaTopic) || path || earning;
    const eventIdWhere = payoutFanout ? { startsWith: `${eventId}:admin:` } : eventId;
    if (requiresEmailReceipt) {
      const creatorKey = eventId + ':creator';
      const notifications = await withRetry(() => this.prisma.notification.findMany({
        where: { eventId: { in: [eventId, eventId + ':email', creatorKey, creatorKey + ':email'] } },
        select: { eventId: true, status: true, channel: true, metadata: true },
      }));
      const confirmed = notifications.filter(row => row.status === 'SENT' && row.channel === 'EMAIL'
        && row.metadata !== null && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
        && row.metadata.deliveryMode === 'RESEND' && isResendMessageId(row.metadata.messageId));
      const complete = (key: string) => notifications.some(row => row.eventId === key && row.channel === 'IN_APP' && row.status === 'SENT')
        && confirmed.some(row => row.eventId === key + ':email');
      const primary = notifications.find(row => row.eventId === eventId)?.metadata;
      if (earning && primary && typeof primary === 'object' && !Array.isArray(primary)
        && typeof primary.earningId === 'string' && primary.emailRequired === undefined) {
        const recorded = notifications.some(row => row.eventId === eventId && row.channel === 'IN_APP' && row.status === 'SENT');
        return { verified: recorded, notificationCount: recorded ? 1 : 0 };
      }
      const needsCreator = path || (primary && typeof primary === 'object' && !Array.isArray(primary) && primary.notifyCreator === true);
      const verified = (path || earning ? complete(eventId) : confirmed.some(row => row.eventId === eventId))
        && (!needsCreator || complete(creatorKey));
      return { verified, notificationCount: confirmed.length };
    }
    const notificationCount = await withRetry(() => this.prisma.notification.count({
      where: { eventId: eventIdWhere, status: 'SENT' },
    }));
    return { verified: notificationCount > 0, notificationCount };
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
            title: 'Đã nhận thanh toán',
            body: `NexEdu đã nhận ${amount.toLocaleString('vi-VN')} ${currency} cho đơn hàng của bạn. Hệ thống đang hoàn tất quyền học.`,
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
      const userData = await getUserData(user_id, event.trace_id);
      if (!userData) throw new Error(`User ${user_id} unavailable for payment email`);
      const html = getPaymentSuccessTemplate(userData.name, amount, currency, order_id);
      await this.deliverEmail({
        notificationId: notification.id,
        eventId: event.event_id,
        to: userData.email,
        subject: 'Đã ghi nhận thanh toán trên NexEdu',
        html,
        metadata: notification.metadata,
      });
    };

    const paymentTopics: KafkaTopic[] = [
      TOPICS.PAYMENT_ORDER_COMPLETED,
      TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_5S,
      TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S,
      TOPICS.PAYMENT_ORDER_COMPLETED_RETRY_30S_2,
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

    const creatorPathPaymentHandler = async (event: KafkaEventEnvelope<CreatorPathOrderCompletedEvent>) => {
      const data = CreatorPathOrderCompletedSchema.parse(event.data);
      const notification = await withRetry(() => this.prisma.notification.upsert({
        where: { eventId: event.event_id },
        create: {
          userId: data.user_id,
          type: 'PAYMENT_SUCCESS',
          channel: 'EMAIL',
          status: 'PENDING',
          title: 'Đã nhận thanh toán',
          body: `Đã nhận ${data.amount.toLocaleString('vi-VN')} ${data.currency} cho đơn hàng lộ trình Creator. Hệ thống đang hoàn tất quyền học.`,
          metadata: { orderId: data.order_id, creatorPathId: data.creator_path_id, amount: data.amount, currency: data.currency },
          eventId: event.event_id,
          traceId: event.trace_id,
        },
        update: {},
      }));
      if (notification.status !== 'PENDING' && !(notification.status === 'FAILED' && isRetryableEmailFailure(notification.lastError))) return;
      const userData = await getUserData(data.user_id, event.trace_id);
      if (!userData?.email) throw new Error('NOTIFICATION_RECIPIENT_UNAVAILABLE');
      await this.deliverEmail({
        notificationId: notification.id,
        eventId: event.event_id,
        to: userData.email,
        subject: 'Đã ghi nhận thanh toán trên NexEdu',
        html: getPaymentSuccessTemplate(userData.name, data.amount, data.currency, data.order_id),
        metadata: notification.metadata,
      });
    };
    const creatorPathPaymentTopics: KafkaTopic[] = [
      TOPICS.CREATOR_PATH_ORDER_COMPLETED,
      TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_5S,
      TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S,
      TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S_2,
      TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_1M,
    ];
    routes.push(...creatorPathPaymentTopics.map((topic) => ({
      topic,
      consumerId: 'notification-service.events.v1',
      schema: CreatorPathOrderCompletedSchema,
      retry: CREATOR_PATH_ORDER_COMPLETED_RETRY,
      handler: creatorPathPaymentHandler,
      onError: (err: unknown) => logger.error({ errorCode: notificationErrorCode(err), topic }, 'Creator Path payment notification consumer failed'),
    })));

    const earningHandler = async (event: KafkaEventEnvelope<unknown>, held: boolean) => {
      const data = PaymentEarningHeldSchema.parse(event.data);
      const availableDate = new Date(data.available_at).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
      const breakdown = data.gross_amount_vnd !== undefined && data.platform_fee_vnd !== undefined
        ? `Tổng giá trị đơn hàng: ${formatVnd(data.gross_amount_vnd)}. Phí nền tảng: ${formatVnd(data.platform_fee_vnd)}. `
        : '';
      const state = held ? `Khoản này đang được giữ và dự kiến khả dụng từ ${availableDate}.`
        : 'Khoản này đã khả dụng để yêu cầu rút tiền.';
      await this.notifyBoth(event.event_id, event.trace_id, {
        userId: data.creator_id,
        type: held ? 'EARNING_HELD' : 'EARNING_AVAILABLE',
        title: held ? 'Thu nhập mới đang được giữ' : 'Thu nhập đã khả dụng',
        body: breakdown + `Thu nhập thực nhận: ${formatVnd(data.amount_vnd)}. ${state}`,
        metadata: {
          earningId: data.earning_id, orderId: data.order_id, availableAt: data.available_at,
          route: '/creator/studio/settings', ...(breakdown ? { emailRequired: true } : {}),
        },
      }, Boolean(breakdown)); // Legacy net-only events retain their original in-app scope.
    };
    routes.push(...[
      TOPICS.PAYMENT_EARNING_HELD,
      TOPICS.PAYMENT_EARNING_HELD_RETRY_30S,
      TOPICS.PAYMENT_EARNING_HELD_RETRY_30S_2,
    ].map((topic) => ({
      topic,
      consumerId: 'notification-service.events.v1',
      schema: PaymentEarningHeldSchema,
      retry: PAYMENT_EARNING_HELD_RETRY,
      handler: (event: KafkaEventEnvelope<unknown>) => earningHandler(event, true),
      onError: (err: unknown) => logger.error({ errorCode: notificationErrorCode(err), topic }, 'Creator earning notification consumer failed'),
    })));

    routes.push(...[
      TOPICS.PAYMENT_EARNING_AVAILABLE,
      TOPICS.PAYMENT_EARNING_AVAILABLE_RETRY_30S,
      TOPICS.PAYMENT_EARNING_AVAILABLE_RETRY_30S_2,
    ].map((topic) => ({
      topic,
      consumerId: 'notification-service.events.v1',
      schema: PaymentEarningAvailableSchema,
      retry: PAYMENT_EARNING_AVAILABLE_RETRY,
      handler: (event: KafkaEventEnvelope<unknown>) => earningHandler(event, false),
      onError: (err: unknown) => logger.error({ errorCode: notificationErrorCode(err), topic }, 'Creator earning availability notification consumer failed'),
    })));

    const payoutRequestedHandler = async (event: KafkaEventEnvelope<unknown>) => {
      const data = PayoutRequestedSchema.parse(event.data);
      const adminIds = await getAdminIds(event.trace_id);
      if (adminIds.length === 0) throw new Error('NOTIFICATION_RECIPIENT_UNAVAILABLE');
      await Promise.all(adminIds.map((adminId) => withRetry(() => this.prisma.notification.upsert({
        where: { eventId: `${event.event_id}:admin:${adminId}` },
        create: {
          userId: adminId,
          type: 'SYSTEM',
          channel: 'IN_APP',
          status: 'SENT',
          title: 'Có yêu cầu rút tiền mới',
          body: `Một Creator đã gửi yêu cầu rút ${formatVnd(data.amount_vnd)}. Hãy kiểm tra tại trang quản lý yêu cầu rút tiền.`,
          metadata: { payoutId: data.payout_id, amount: data.amount_vnd, route: '/admin/payouts' },
          eventId: `${event.event_id}:admin:${adminId}`,
          traceId: event.trace_id,
          sentAt: new Date(),
        },
        update: {},
      }))));
    };
    routes.push(...[
      TOPICS.PAYOUT_REQUESTED,
      TOPICS.PAYOUT_REQUESTED_RETRY_30S,
      TOPICS.PAYOUT_REQUESTED_RETRY_30S_2,
    ].map((topic) => ({
      topic,
      consumerId: 'notification-service.events.v1',
      schema: PayoutRequestedSchema,
      retry: PAYOUT_REQUESTED_RETRY,
      handler: payoutRequestedHandler,
      onError: (err: unknown) => logger.error({ errorCode: notificationErrorCode(err), topic }, 'Admin payout request notification consumer failed'),
    })));

    const payoutStatusHandler = async (event: KafkaEventEnvelope<unknown>) => {
      const data = PayoutStatusChangedSchema.parse(event.data);
      const copy = {
        PENDING: { title: 'Yêu cầu rút tiền đã được tiếp nhận', body: `Yêu cầu rút ${formatVnd(data.amount_vnd)} đang chờ Admin xử lý.` },
        APPROVED: { title: 'Yêu cầu rút tiền đã được duyệt', body: 'Yêu cầu rút tiền đã được duyệt và đang chờ chuyển khoản.' },
        REJECTED: { title: 'Yêu cầu rút tiền chưa được duyệt', body: 'Yêu cầu đã bị từ chối và số tiền được trả lại số dư khả dụng.' },
        PAID: { title: 'Yêu cầu rút tiền đã được thanh toán', body: 'Admin đã xác nhận chuyển khoản cho yêu cầu rút tiền này.' },
      }[data.status];
      await withRetry(() => this.prisma.notification.upsert({
        where: { eventId: event.event_id },
        create: {
          userId: data.creator_id,
          type: 'PAYOUT_UPDATED',
          channel: 'IN_APP',
          status: 'SENT',
          title: copy.title,
          body: copy.body,
          metadata: { payoutId: data.payout_id, status: data.status, amount: data.amount_vnd, changedAt: data.changed_at, route: '/creator/studio/settings' },
          eventId: event.event_id,
          traceId: event.trace_id,
          sentAt: new Date(),
        },
        update: {},
      }));
    };
    routes.push(...[
      TOPICS.PAYOUT_STATUS_CHANGED,
      TOPICS.PAYOUT_STATUS_CHANGED_RETRY_30S,
      TOPICS.PAYOUT_STATUS_CHANGED_RETRY_30S_2,
    ].map((topic) => ({
      topic,
      consumerId: 'notification-service.events.v1',
      schema: PayoutStatusChangedSchema,
      retry: PAYOUT_STATUS_CHANGED_RETRY,
      handler: payoutStatusHandler,
      onError: (err: unknown) => logger.error({ errorCode: notificationErrorCode(err), topic }, 'Creator payout status notification consumer failed'),
    })));

    const notifyCreator = (eventId: string, traceId: string, creatorId: string, product: string) =>
      this.notifyBoth(eventId + ':creator', traceId, {
        userId: creatorId, type: 'ENROLLMENT_CREATED', title: 'Có học viên mới',
        body: `Một học viên mới đã ghi danh vào ${product} của bạn.`,
        metadata: { route: '/creator/studio/learners' },
      });

    routes.push(...[TOPICS.PATH_ENROLLED, TOPICS.PATH_ENROLLED_RETRY_30S, TOPICS.PATH_ENROLLED_RETRY_30S_2].map(topic => ({
      topic, consumerId: 'notification-service.events.v1', schema: PathEnrolledSchema, retry: PATH_ENROLLED_RETRY,
      handler: async (event: KafkaEventEnvelope<PathEnrolledEvent>) => {
        const data = event.data;
        const product = `lộ trình “${data.path_title}”`;
        await deliverToParticipants(
          () => this.notifyBoth(event.event_id, event.trace_id, {
            userId: data.user_id, type: 'ENROLLMENT_CREATED', title: 'Ghi danh lộ trình thành công',
            body: `Bạn đã được cấp quyền học toàn bộ ${product}. Mở Thư viện để bắt đầu.`,
            metadata: { creatorPathId: data.creator_path_id, orderId: data.order_id ?? null, route: '/dashboard/creator-paths' },
          }),
          () => notifyCreator(event.event_id, event.trace_id, data.creator_id, product),
        );
      },
      onError: (err: unknown) => logger.error({ errorCode: notificationErrorCode(err), topic }, 'Path enrollment notification failed'),
    })));

    const enrollmentHandler = async (event: KafkaEventEnvelope<EnrollmentCreatedEvent>) => {
      const { order_id } = event.data;
      if (event.data.enrollment_kind === 'TRIAL' || order_id.startsWith('TRIAL-')) return;
      if (event.data.creator_path_id) return;
      const creatorId = event.data.creator_id;
      if (!creatorId) return notifyCourseLearner(event);
      await deliverToParticipants(
        () => notifyCourseLearner(event),
        () => notifyCreator(event.event_id, event.trace_id, creatorId, 'khóa học'),
      );
    };

    const notifyCourseLearner = async (event: KafkaEventEnvelope<EnrollmentCreatedEvent>) => {
      const { user_id, course_id, order_id } = event.data;

      const notification = await withRetry(() =>
        this.prisma.notification.upsert({
          where: { eventId: event.event_id },
          create: {
            userId: user_id,
            type: 'ENROLLMENT_CREATED',
            channel: 'EMAIL',
            status: 'PENDING',
            title: 'Nội dung đã sẵn sàng để học',
            body: 'Bạn đã được cấp quyền học khóa học. Hãy mở Thư viện để bắt đầu.',
            metadata: {
              courseId: course_id,
              orderId: order_id ?? null,
              notifyCreator: Boolean(event.data.creator_id),
            },
            eventId: event.event_id,
            traceId: event.trace_id,
          },
          update: {},
        }),
      );

      if (notification.status !== 'PENDING' && !(notification.status === 'FAILED' && isRetryableEmailFailure(notification.lastError))) return;
      const userData = await getUserData(user_id, event.trace_id);
      if (!userData) throw new Error(`User ${user_id} unavailable for enrollment email`);
      const html = getEnrollmentCreatedTemplate(userData.name);
      await this.deliverEmail({
        notificationId: notification.id,
        eventId: event.event_id,
        to: userData.email,
        subject: 'Nội dung đã sẵn sàng để học | NexEdu',
        html,
        metadata: notification.metadata,
      });
    };

    const enrollmentTopics: KafkaTopic[] = [
      TOPICS.ENROLLMENT_CREATED,
      TOPICS.ENROLLMENT_CREATED_RETRY_5S,
      TOPICS.ENROLLMENT_CREATED_RETRY_30S,
      TOPICS.ENROLLMENT_CREATED_RETRY_30S_2,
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
              creatorPathId: event.data.creator_path_id ?? null,
              creatorPathRevision: event.data.creator_path_revision ?? null,
              route: creatorQaNotificationRoute(event.data),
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
            body: 'Mở hội thoại để xem phản hồi chính thức từ Creator.',
            metadata: {
              answerId: event.data.answer_id,
              questionId: event.data.question_id,
              courseId: event.data.course_id,
              courseVersionId: event.data.course_version_id ?? null,
              lessonId: event.data.lesson_id ?? null,
              creatorPathId: event.data.creator_path_id ?? null,
              creatorPathRevision: event.data.creator_path_revision ?? null,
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

    routes.push({
      topic: TOPICS.QA_FOLLOW_UP_CREATED,
      consumerId: 'notification-service.events.v1',
      schema: QaFollowUpCreatedSchema,
      handler: async (event) => {
        if (event.data.actor_user_id === event.data.recipient_user_id) return;
        await withRetry(() => this.prisma.notification.upsert({
          where: { eventId: event.event_id },
          create: {
            userId: event.data.recipient_user_id,
            type: 'QA_FOLLOW_UP_CREATED', channel: 'IN_APP', status: 'SENT',
            title: event.data.activity_type === 'REOPENED' ? 'Học viên đã mở lại câu hỏi' : 'Học viên có câu hỏi tiếp nối',
            body: 'Mở hộp thư hỏi đáp để tiếp tục hỗ trợ học viên.',
            metadata: {
              questionId: event.data.question_id, answerId: event.data.answer_id ?? null,
              courseId: event.data.course_id, courseVersionId: event.data.course_version_id ?? null,
              lessonId: event.data.lesson_id ?? null, creatorPathId: event.data.creator_path_id ?? null,
              creatorPathRevision: event.data.creator_path_revision ?? null,
              route: creatorQaNotificationRoute(event.data),
            },
            eventId: event.event_id, traceId: event.trace_id, sentAt: new Date(),
          },
          update: {},
        }));
      },
      onError: (err: unknown) => logger.error({ errorCode: notificationErrorCode(err), topic: TOPICS.QA_FOLLOW_UP_CREATED }, 'Q&A follow-up notification consumer failed'),
    });

    this.replayHandlers.clear();
    for (const route of routes) this.replayHandlers.set(route.topic, route);
    if (!connectToKafka) return;

    const producer = await createProducer();
    this.producer = producer;
    if (this.stopping) return;
    const consumer = await createConsumer('notification-service.events.v1');
    this.consumers.push(consumer);
    if (this.stopping) return;
    await consumeTopicRoutes(consumer, producer, {
      routes,
      partitionsConsumedConcurrently: routes.length,
    });
    logger.info({ routeCount: routes.length }, 'Notification event consumer running');
  }
}
