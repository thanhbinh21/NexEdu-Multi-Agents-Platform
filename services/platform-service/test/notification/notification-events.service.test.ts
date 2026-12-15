import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationEventsService } from '../../src/notification/notification-events.service.js';
import { EmailDeliveryService } from '../../src/notification/email-delivery.service.js';
import * as userLib from '../../src/lib/user.js';
import * as mailerLib from '../../src/notification/resend.adapter.js';
import { TOPICS } from '@lms/kafka-client';
import { DrainTracker } from '@lms/nestjs-common';

vi.mock('@lms/db-prisma', () => ({
  withRetry: (operation: () => unknown) => operation(),
}));
vi.mock('../../src/lib/user.js', () => ({ getUserData: vi.fn(), getAdminIds: vi.fn() }));
vi.mock('../../src/notification/resend.adapter.js', async original => ({
  ...await original<typeof import('../../src/notification/resend.adapter.js')>(),
  getEnrollmentCreatedTemplate: vi.fn().mockReturnValue('<p>Enrollment</p>'),
  getPaymentSuccessTemplate: vi.fn().mockReturnValue('<p>Payment</p>'),
  closeMailTransports: vi.fn(),
  sendAuthEmail: vi.fn(),
  sendEmail: vi.fn().mockResolvedValue({ skippedByConfig: false, messageId: 'message-1' }),
  sendAdminNotificationEmail: vi.fn().mockResolvedValue({
    deliveryMode: 'DEV_SINK',
    sinkRecordedAt: '2026-12-05T10:00:00.000Z',
    simulated: true,
  }),
}));

const timestamp = '2026-10-08T12:00:00.000Z';
const courseId = '123e4567-e89b-12d3-a456-426614174000';
const courseVersionId = '123e4567-e89b-12d3-a456-426614174001';

function envelope<T>(eventId: string, eventType: string, data: T) {
  return { event_id: eventId, event_type: eventType, timestamp, trace_id: `trace-${eventId}`, data };
}

describe('NotificationEventsService registered event handlers', () => {
  let service: NotificationEventsService;
  let prisma: {
    notification: {
      upsert: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = {
      notification: {
        upsert: vi.fn().mockResolvedValue({ id: 'notification-1', status: 'PENDING' }),
        update: vi.fn().mockResolvedValue({}),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUnique: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(1),
      },
    };
    service = new NotificationEventsService(prisma as never, new EmailDeliveryService(new DrainTracker()));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('routes author follow-up to the managing Creator with version and Path context', async () => {
    const topic = 'learning.qa.followup.created.v1';
    const event = envelope('123e4567-e89b-42d3-a456-426614174010', topic, {
      activity_id: 'activity-1', activity_type: 'FOLLOW_UP', answer_id: 'answer-1', question_id: 'question-1',
      actor_user_id: 'learner-1', recipient_user_id: 'creator-1', course_id: courseId,
      course_version_id: courseVersionId, creator_path_id: courseId, creator_path_revision: 3,
      lesson_id: 'lesson-1', created_at: timestamp,
    });
    await service.replayDeadLetter(topic, event);
    await service.replayDeadLetter(topic, event);
    expect(prisma.notification.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.notification.upsert).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { eventId: event.event_id }, update: {},
      create: expect.objectContaining({ userId: 'creator-1', type: 'QA_FOLLOW_UP_CREATED', metadata: expect.objectContaining({
        questionId: 'question-1', creatorPathRevision: 3,
        route: expect.stringContaining('/creator/studio/qa?'),
      }) }),
    }));
    const route = prisma.notification.upsert.mock.calls[0][0].create.metadata.route;
    expect(new URL(route, 'http://localhost').searchParams.get('courseVersionId')).toBe(courseVersionId);
    expect(new URL(route, 'http://localhost').searchParams.get('creatorPathId')).toBe(courseId);
  });

  it('does not notify the author when the follow-up recipient is the same actor', async () => {
    const topic = 'learning.qa.followup.created.v1';
    await service.replayDeadLetter(topic, envelope('123e4567-e89b-42d3-a456-426614174011', topic, {
      activity_id: 'activity-2', activity_type: 'REOPENED', question_id: 'question-1',
      actor_user_id: 'learner-1', recipient_user_id: 'learner-1', course_id: courseId, created_at: timestamp,
    }));
    expect(prisma.notification.upsert).not.toHaveBeenCalled();
  });

  it('does not restart event consumers after shutdown starts', async () => {
    vi.useFakeTimers();
    const startConsumers = vi.spyOn(service as any, 'startConsumers').mockRejectedValue(new Error('private Kafka details'));

    (service as any).startWithRetry();
    await Promise.resolve();
    await service.onApplicationShutdown();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(startConsumers).toHaveBeenCalledOnce();
  });

  it('pauses new Kafka fetches immediately and drains handlers before closing their producer', async () => {
    let completeHandler!: () => void;
    const handler = new Promise<void>((resolve) => { completeHandler = resolve; });
    const consumer = { pause: vi.fn(), stop: vi.fn(() => handler), disconnect: vi.fn().mockResolvedValue(undefined) };
    const producer = { disconnect: vi.fn().mockResolvedValue(undefined) };
    await (service as any).createConsumers(false);
    (service as any).consumers.push(consumer);
    (service as any).producer = producer;

    service.stopAcceptingWork();
    expect(consumer.pause).toHaveBeenCalledWith(expect.arrayContaining([{ topic: TOPICS.PAYMENT_ORDER_COMPLETED }]));
    let drained = false;
    const draining = service.drain().then(() => { drained = true; });
    await Promise.resolve();
    expect(drained).toBe(false);
    expect(producer.disconnect).not.toHaveBeenCalled();
    completeHandler();
    await draining;
    expect(drained).toBe(true);
    expect(consumer.disconnect).not.toHaveBeenCalled();
    await service.onApplicationShutdown();
    expect(consumer.disconnect).toHaveBeenCalledOnce();
    expect(producer.disconnect).toHaveBeenCalledOnce();
  });

  it('still drains a consumer whose startup has not initialized its pause support', async () => {
    const consumer = { pause: () => { throw new Error('Consumer group was not initialized'); }, stop: vi.fn().mockResolvedValue(undefined) };
    (service as any).consumers.push(consumer);
    expect(() => service.stopAcceptingWork()).not.toThrow();
    await service.drain();
    expect(consumer.stop).toHaveBeenCalledOnce();
  });

  it('skips event consumer startup when KAFKA_BROKER is not configured', () => {
    vi.stubEnv('KAFKA_BROKER', '');
    const startWithRetry = vi.spyOn(service as unknown as { startWithRetry: () => void }, 'startWithRetry').mockImplementation(() => undefined);

    service.onModuleInit();

    expect(startWithRetry).not.toHaveBeenCalled();
    expect(service.isReady()).toBe(true);
  });

  it('starts event consumers automatically when KAFKA_BROKER is configured', () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://user:pass@localhost:5432/platform_db');
    vi.stubEnv('DIRECT_URL', 'postgresql://user:pass@localhost:5432/platform_db');
    vi.stubEnv('INTERNAL_SERVICE_SECRET', 'test-internal-secret');
    vi.stubEnv('AUTH_EMAIL_MODE', 'mock');
    vi.stubEnv('KAFKA_BROKER', 'localhost:9092');
    const startWithRetry = vi.spyOn(service as unknown as { startWithRetry: () => void }, 'startWithRetry').mockImplementation(() => undefined);

    service.onModuleInit();

    expect(startWithRetry).toHaveBeenCalledOnce();
  });

  it('delivers a payment event to the event recipient and records the handler result', async () => {
    vi.mocked(userLib.getUserData).mockResolvedValue({ name: 'Learner', email: 'learner@example.test' } as never);
    const event = envelope(TOPICS.PAYMENT_ORDER_COMPLETED, TOPICS.PAYMENT_ORDER_COMPLETED, {
      order_id: '123e4567-e89b-12d3-a456-426614174002',
      user_id: 'learner-1',
      course_id: courseId,
      course_version_id: courseVersionId,
      instructor_id: 'creator-1',
      amount: 500_000,
      currency: 'VND',
      payment_method: 'sepay',
      payment_reference: 'dev-payment-reference',
      provider_transaction_id: 'dev-transaction',
      paid_at: timestamp,
    });

    await service.replayDeadLetter(TOPICS.PAYMENT_ORDER_COMPLETED, event);

    expect(prisma.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { eventId: event.event_id },
      create: expect.objectContaining({
        userId: 'learner-1',
        type: 'PAYMENT_SUCCESS',
        status: 'PENDING',
        title: 'Đã nhận thanh toán',
        body: expect.stringContaining('Hệ thống đang hoàn tất quyền học.'),
      }),
      update: {},
    }));
    expect(userLib.getUserData).toHaveBeenCalledWith('learner-1', event.trace_id);
    expect(mailerLib.sendEmail).toHaveBeenCalledWith('learner@example.test', 'Đã ghi nhận thanh toán trên NexEdu', expect.any(String), event.event_id);
    expect(prisma.notification.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'notification-1', status: 'FAILED' }),
      data: expect.objectContaining({ status: 'SENT' }),
    }));
  });

  it('sends one Path payment email for multiple Contents and does not resend a delivered event', async () => {
    vi.mocked(userLib.getUserData).mockResolvedValue({ name: 'Learner', email: 'learner@example.test' } as never);
    const event = envelope('path-payment', TOPICS.CREATOR_PATH_ORDER_COMPLETED, {
      order_id: courseId, user_id: 'learner-1', creator_id: 'creator-1', creator_path_id: courseId,
      path_revision: 1, path_fingerprint: 'published-path', path_title: 'Web development',
      entries: [courseId, courseVersionId].map(contentId => ({
        line_id: contentId, content_id: contentId, course_version_id: courseVersionId,
        content_title: 'Content', content_slug: null, unit_price_vnd: 250_000,
        charged_amount_vnd: 250_000, access_at_quote: 'NEW',
      })),
      amount: 500_000, currency: 'VND', payment_method: 'sepay',
      payment_reference: 'path-reference', provider_transaction_id: 'path-transaction', paid_at: timestamp,
    });

    await service.replayDeadLetter(TOPICS.CREATOR_PATH_ORDER_COMPLETED, event);

    expect(prisma.notification.upsert).toHaveBeenCalledOnce();
    expect(prisma.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ type: 'PAYMENT_SUCCESS', channel: 'EMAIL', status: 'PENDING',
        metadata: expect.objectContaining({ creatorPathId: courseId }) }),
    }));
    expect(mailerLib.sendEmail).toHaveBeenCalledWith('learner@example.test', 'Đã ghi nhận thanh toán trên NexEdu', expect.any(String), event.event_id);
    expect(prisma.notification.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'SENT' }),
    }));
    for (const result of [
      { id: 'notification-1', status: 'SENT' },
      { id: 'notification-1', status: 'FAILED', lastError: 'EMAIL_DELIVERY_UNCERTAIN' },
    ]) {
      prisma.notification.upsert.mockResolvedValueOnce(result);
      await service.replayDeadLetter(TOPICS.CREATOR_PATH_ORDER_COMPLETED, event);
    }
    expect(mailerLib.sendEmail).toHaveBeenCalledOnce();
  });

  it('records a config-disabled transactional email as unsent and does not verify the DLQ event', async () => {
    vi.mocked(userLib.getUserData).mockResolvedValue({ name: 'Learner', email: 'learner@example.test' } as never);
    vi.mocked(mailerLib.sendEmail).mockResolvedValueOnce({ skippedByConfig: true, reason: 'EMAIL_DISABLED_BY_CONFIG' } as never);
    const event = envelope('payment-email-disabled', TOPICS.PAYMENT_ORDER_COMPLETED, {
      order_id: courseId, user_id: 'learner-1', course_id: courseVersionId, course_version_id: courseVersionId,
      instructor_id: 'creator-1', amount: 500_000, currency: 'VND', payment_method: 'sepay',
      payment_reference: 'dev-payment-reference', provider_transaction_id: 'dev-transaction', paid_at: timestamp,
    });

    await service.replayDeadLetter(TOPICS.PAYMENT_ORDER_COMPLETED, event);

    expect(prisma.notification.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'FAILED', lastError: 'EMAIL_DISABLED_BY_CONFIG', sentAt: null }),
    }));
    prisma.notification.findMany.mockResolvedValueOnce([{
      status: 'SENT', channel: 'EMAIL', metadata: { deliveryMode: 'DISABLED_BY_CONFIG' },
    }]);
    await expect(service.verifyDeadLetter(TOPICS.PAYMENT_ORDER_COMPLETED, event.event_id)).resolves.toEqual({
      verified: false, notificationCount: 0,
    });
    expect(mailerLib.sendEmail).toHaveBeenCalledOnce();
  });

  it('does not allocate demo attempt keys or fail when demo failures are disabled', async () => {
    vi.stubEnv('DEMO_NOTIFICATION_FAIL_ATTEMPTS', '0');

    for (let index = 0; index < 3; index += 1) {
      await expect((service as any).deliverEmail({
        notificationId: `notification-${index}`, eventId: `event-${index}`, to: 'learner@example.test',
        subject: 'Subject', html: '<p>Body</p>', metadata: {},
      })).resolves.toBeUndefined();
    }

    expect(mailerLib.sendEmail).toHaveBeenCalledTimes(3);
    expect((service as any).demoEmailAttempts.size).toBe(0);
  });

  it('still simulates only the configured number of failures per event', async () => {
    vi.stubEnv('DEMO_NOTIFICATION_FAIL_ATTEMPTS', '1');
    const send = () => (service as any).deliverEmail({
      notificationId: 'notification-demo', eventId: 'event-demo', to: 'learner@example.test',
      subject: 'Subject', html: '<p>Body</p>',
    });
    await expect(send()).rejects.toThrow('EMAIL_DELIVERY_UNCERTAIN');
    expect(mailerLib.sendEmail).not.toHaveBeenCalled();
    await send();
    expect(mailerLib.sendEmail).toHaveBeenCalledOnce();
  });

  it('rejects manual broadcast retry when the reason is unknown', async () => {
    prisma.notification.findUnique.mockResolvedValue({
      id: 'email', type: 'ADMIN_BROADCAST', channel: 'EMAIL', status: 'FAILED', lastError: null,
    });
    await expect(service.retryNotification('email')).rejects.toThrow('NOTIFICATION_NOT_RETRYABLE');
    expect(userLib.getUserData).not.toHaveBeenCalled();
  });

  it('announces learning access only after the enrollment event', async () => {
    vi.mocked(userLib.getUserData).mockResolvedValue({ name: 'Learner', email: 'learner@example.test' } as never);
    const event = envelope(TOPICS.ENROLLMENT_CREATED, TOPICS.ENROLLMENT_CREATED, {
      user_id: 'learner-1',
      course_id: courseId,
      course_version_id: courseVersionId,
      order_id: 'paid-order-1',
      enrolled_at: timestamp,
    });

    await service.replayDeadLetter(TOPICS.ENROLLMENT_CREATED, event);

    expect(prisma.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        type: 'ENROLLMENT_CREATED',
        title: 'Nội dung đã sẵn sàng để học',
        body: 'Bạn đã được cấp quyền học khóa học. Hãy mở Thư viện để bắt đầu.',
      }),
    }));
    expect(mailerLib.sendEmail).toHaveBeenCalledWith('learner@example.test', 'Nội dung đã sẵn sàng để học | NexEdu', expect.any(String), event.event_id);
  });

  it('does not send per-Content notifications for a purchased Creator Path, including retries', async () => {
    for (const [index, topic] of [TOPICS.ENROLLMENT_CREATED, TOPICS.ENROLLMENT_CREATED_RETRY_30S].entries()) {
      await service.replayDeadLetter(topic, envelope(`path-content-${index}`, topic, {
        user_id: 'learner-1',
        course_id: courseId,
        course_version_id: courseVersionId,
        creator_path_id: courseId,
        order_id: 'paid-path-order',
        enrolled_at: timestamp,
      }));
    }
    expect(prisma.notification.upsert).not.toHaveBeenCalled();
    expect(userLib.getUserData).not.toHaveBeenCalled();
    expect(mailerLib.sendEmail).not.toHaveBeenCalled();
  });

  it('keeps the access email for a full-free Creator Path enrollment', async () => {
    vi.mocked(userLib.getUserData).mockResolvedValue({ name: 'Learner', email: 'learner@example.test' } as never);
    const event = envelope(TOPICS.ENROLLMENT_CREATED, TOPICS.ENROLLMENT_CREATED, {
      user_id: 'learner-1',
      course_id: courseId,
      course_version_id: courseVersionId,
      order_id: 'FREE-path-registration-1',
      enrollment_kind: 'FULL',
      enrolled_at: timestamp,
    });

    await service.replayDeadLetter(TOPICS.ENROLLMENT_CREATED, event);

    expect(prisma.notification.upsert).toHaveBeenCalledOnce();
    expect(mailerLib.sendEmail).toHaveBeenCalledWith('learner@example.test', 'Nội dung đã sẵn sàng để học | NexEdu', expect.any(String), event.event_id);
  });

  it('does not create an unlock notification or email for a Creator Path trial event', async () => {
    const event = envelope(TOPICS.ENROLLMENT_CREATED, TOPICS.ENROLLMENT_CREATED, {
      user_id: 'learner-1',
      course_id: courseId,
      course_version_id: courseVersionId,
      order_id: 'trial-with-explicit-marker',
      enrollment_kind: 'TRIAL',
      enrolled_at: timestamp,
    });

    await service.replayDeadLetter(TOPICS.ENROLLMENT_CREATED, event);

    expect(prisma.notification.upsert).not.toHaveBeenCalled();
    expect(userLib.getUserData).not.toHaveBeenCalled();
    expect(mailerLib.sendEmail).not.toHaveBeenCalled();
  });

  it('suppresses legacy trial events identified by their TRIAL order prefix', async () => {
    const event = envelope(TOPICS.ENROLLMENT_CREATED, TOPICS.ENROLLMENT_CREATED, {
      user_id: 'learner-1',
      course_id: courseId,
      course_version_id: courseVersionId,
      order_id: 'TRIAL-legacy-path:learner-1',
      enrolled_at: timestamp,
    });

    await service.replayDeadLetter(TOPICS.ENROLLMENT_CREATED, event);

    expect(prisma.notification.upsert).not.toHaveBeenCalled();
    expect(userLib.getUserData).not.toHaveBeenCalled();
    expect(mailerLib.sendEmail).not.toHaveBeenCalled();
  });

  it('does not resend a duplicate event whose notification is already sent', async () => {
    prisma.notification.upsert.mockResolvedValue({ id: 'notification-sent', status: 'SENT' });
    const event = envelope(TOPICS.ENROLLMENT_CREATED, TOPICS.ENROLLMENT_CREATED, {
      user_id: 'learner-2',
      course_id: courseId,
      course_version_id: courseVersionId,
      order_id: 'order-dev-1',
      enrolled_at: timestamp,
    });

    await service.replayDeadLetter(TOPICS.ENROLLMENT_CREATED, event);
    await service.replayDeadLetter(TOPICS.ENROLLMENT_CREATED, event);

    expect(prisma.notification.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { eventId: event.event_id },
      update: {},
    }));
    expect(userLib.getUserData).not.toHaveBeenCalled();
    expect(mailerLib.sendEmail).not.toHaveBeenCalled();
  });

  it('does not resolve the current Auth email when retrying an unsupported security receipt', async () => {
    prisma.notification.findUnique.mockResolvedValue({
      id: 'security-email-1',
      userId: 'learner-1',
      type: 'SYSTEM',
      channel: 'EMAIL',
      status: 'FAILED',
      eventId: 'audit-1:email',
      metadata: { securityEventType: 'PASSWORD_CHANGED', recipientEmailSnapshot: 'user@example.test' },
    });

    await expect(service.retryNotification('security-email-1')).rejects.toThrow('NOTIFICATION_RETRY_UNSUPPORTED');

    expect(userLib.getUserData).not.toHaveBeenCalled();
    expect(mailerLib.sendEmail).not.toHaveBeenCalled();
  });

  it('routes a Q&A notice to its declared recipient, not its actor', async () => {
    const event = envelope('qa-question-1', TOPICS.QA_QUESTION_CREATED, {
      question_id: 'question-1',
      actor_user_id: 'learner-actor',
      recipient_user_id: 'creator-recipient',
      course_id: courseId,
      course_version_id: courseVersionId,
      lesson_id: 'lesson-1',
      title: 'Question title',
      created_at: timestamp,
    });

    await service.replayDeadLetter(TOPICS.QA_QUESTION_CREATED, event);

    expect(prisma.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        userId: 'creator-recipient',
        metadata: expect.objectContaining({
          questionId: 'question-1',
          courseId,
          route: `/creator/studio/qa?courseId=${courseId}&questionId=question-1&courseVersionId=${courseVersionId}&lessonId=lesson-1`,
        }),
      }),
      update: {},
    }));
    expect(prisma.notification.upsert.mock.calls[0]?.[0].create.userId).not.toBe('learner-actor');
    expect(mailerLib.sendEmail).not.toHaveBeenCalled();
  });

  it('delivers one summary per participant and retries only the failed recipient', async () => {
    const topic = 'learning.path.enrolled.v1';
    const event = envelope('path-access', topic, {
      user_id: 'learner', creator_id: 'creator', creator_path_id: courseId, path_revision: 1, path_title: 'HTTP <API>', order_id: courseVersionId,
    });
    const rows = new Map<string, any>();
    prisma.notification.upsert.mockImplementation(({ create }) => {
      if (!rows.has(create.eventId)) rows.set(create.eventId, { ...create, id: create.eventId });
      return rows.get(create.eventId);
    });
    prisma.notification.updateMany.mockImplementation(({ where, data }) => {
      Object.assign(rows.get(where.id), data);
      return { count: 1 };
    });
    vi.mocked(userLib.getUserData).mockImplementation(async id => ({ id, name: id, email: id + '@example.test' }));
    vi.mocked(mailerLib.sendEmail).mockRejectedValueOnce(new mailerLib.EmailDeliveryError('EMAIL_DELIVERY_RETRYABLE'));
    await expect(service.replayDeadLetter(topic, event)).rejects.toThrow();
    expect([...rows.values()].filter(row => row.channel === 'IN_APP' && row.status === 'SENT')).toHaveLength(2);
    expect([...rows.values()].filter(row => row.channel === 'EMAIL' && row.status === 'FAILED')).toHaveLength(1);
    await service.replayDeadLetter(topic, event);
    await service.replayDeadLetter(topic, event);
    expect(rows.size).toBe(4);
    expect(mailerLib.sendEmail).toHaveBeenCalledTimes(3);
    for (const id of ['learner', 'creator']) {
      expect(mailerLib.sendEmail).toHaveBeenCalledWith(id + '@example.test', expect.any(String), expect.stringContaining('HTTP &lt;API&gt;'), expect.any(String));
      expect([...rows.values()]).toContainEqual(expect.objectContaining({ userId: id, channel: 'EMAIL', status: 'SENT' }));
    }
    expect(new Set(vi.mocked(mailerLib.sendEmail).mock.calls.map(call => call[3])).size).toBe(2);
  });

  it('notifies the course owner even when learner delivery is unavailable', async () => {
    vi.mocked(userLib.getUserData).mockImplementation(async id => id === 'creator' ? { id, name: id, email: 'owner@example.test' } : null);
    await expect(service.replayDeadLetter(TOPICS.ENROLLMENT_CREATED, envelope('course', TOPICS.ENROLLMENT_CREATED, {
      user_id: 'learner', creator_id: 'creator', course_id: courseId, course_version_id: courseVersionId,
      order_id: 'FREE-1', enrolled_at: timestamp,
    }))).rejects.toThrow();
    expect(prisma.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ userId: 'creator', channel: 'IN_APP', title: expect.stringContaining('học viên mới') }),
    }));
    expect(mailerLib.sendEmail).toHaveBeenCalledWith('owner@example.test', expect.any(String), expect.stringContaining('khóa học'), expect.any(String));
  });

  it('separates gross, fee and net on both channels for available earnings', async () => {
    vi.mocked(userLib.getUserData).mockResolvedValue({ id: 'creator', name: 'Creator', email: 'owner@example.test' });
    const event = envelope('earning', TOPICS.PAYMENT_EARNING_AVAILABLE, { earning_id: courseId, order_id: courseVersionId, creator_id: 'creator',
      gross_amount_vnd: 100000, platform_fee_vnd: 30000, amount_vnd: 70000, available_at: timestamp });
    await service.replayDeadLetter(TOPICS.PAYMENT_EARNING_AVAILABLE, event);
    const body = prisma.notification.upsert.mock.calls.find(([arg]) => arg.create.channel === 'IN_APP')![0].create.body;
    expect(body).toMatch(/Tổng giá trị đơn hàng.*100\.000.*Phí nền tảng.*30\.000.*Thu nhập thực nhận.*70\.000/);
    expect(mailerLib.sendEmail).toHaveBeenCalledWith('owner@example.test', expect.any(String), expect.stringContaining(body), 'earning:email');
    prisma.notification.findMany.mockResolvedValue([prisma.notification.upsert.mock.calls[0][0].create]);
    expect((await service.verifyDeadLetter(TOPICS.PAYMENT_EARNING_AVAILABLE, 'earning')).verified).toBe(false);
  });

  it('keeps an unresolved recipient retryable without emailing a mismatched Auth identity', async () => {
    vi.mocked(userLib.getUserData).mockResolvedValue({ id: 'other', name: 'Other', email: 'other@example.test' });
    const topic = TOPICS.PAYMENT_EARNING_AVAILABLE;
    await expect(service.replayDeadLetter(topic, envelope('unresolved', topic, {
      earning_id: courseId, order_id: courseVersionId, creator_id: 'creator', gross_amount_vnd: 100,
      platform_fee_vnd: 30, amount_vnd: 70, available_at: timestamp,
    }))).rejects.toThrow('NOTIFICATION_RECIPIENT_UNAVAILABLE');
    expect(mailerLib.sendEmail).not.toHaveBeenCalled();
    expect(prisma.notification.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'notification-1', status: 'PENDING' },
      data: { status: 'FAILED', lastError: 'EMAIL_DELIVERY_UNAVAILABLE' },
    }));
  });

  it('writes an available earning notification idempotently without exposing payment provider data', async () => {
    const event = envelope('earning-available-event-1', TOPICS.PAYMENT_EARNING_AVAILABLE, {
      earning_id: '123e4567-e89b-12d3-a456-426614174002',
      order_id: '123e4567-e89b-12d3-a456-426614174003',
      creator_id: 'creator-1',
      amount_vnd: 250_000,
      available_at: timestamp,
    });

    await service.replayDeadLetter(TOPICS.PAYMENT_EARNING_AVAILABLE, event);
    await service.replayDeadLetter(TOPICS.PAYMENT_EARNING_AVAILABLE, event);

    expect(prisma.notification.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { eventId: event.event_id },
      create: expect.objectContaining({
        userId: 'creator-1', type: 'EARNING_AVAILABLE', channel: 'IN_APP', status: 'SENT',
        metadata: expect.objectContaining({ earningId: '123e4567-e89b-12d3-a456-426614174002' }),
      }),
      update: {},
    }));
    expect(JSON.stringify(prisma.notification.upsert.mock.calls)).not.toContain('bankAccount');
    expect(mailerLib.sendEmail).not.toHaveBeenCalled();
    prisma.notification.findMany.mockResolvedValue([prisma.notification.upsert.mock.calls[0][0].create]);
    expect(await service.verifyDeadLetter(event.event_type, event.event_id)).toEqual({ verified: true, notificationCount: 1 });
  });

  it('rejects replay of retired held earning events without creating a notification', async () => {
    const topic = 'payment.earning.held.v1';
    await expect(service.replayDeadLetter(topic, envelope('old-held-event', topic, {
      earning_id: courseId, order_id: courseVersionId, creator_id: 'creator', amount_vnd: 70000, available_at: timestamp,
    }))).rejects.toMatchObject({ code: 'UNSUPPORTED_TOPIC' });
    expect(prisma.notification.upsert).not.toHaveBeenCalled();
  });

  it('fans out payout requests to active admins with recipient-scoped dedupe keys', async () => {
    vi.mocked(userLib.getAdminIds).mockResolvedValue(['admin-1', 'admin-2']);
    const event = envelope('payout-request-event-1', TOPICS.PAYOUT_REQUESTED, {
      payout_id: '123e4567-e89b-12d3-a456-426614174002',
      creator_id: 'creator-1',
      amount_vnd: 400_000,
      requested_at: timestamp,
    });

    await service.replayDeadLetter(TOPICS.PAYOUT_REQUESTED, event);

    expect(userLib.getAdminIds).toHaveBeenCalledWith(event.trace_id);
    expect(prisma.notification.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { eventId: 'payout-request-event-1:admin:admin-1' },
      create: expect.objectContaining({
        userId: 'admin-1', type: 'SYSTEM', channel: 'IN_APP', status: 'SENT',
        metadata: expect.objectContaining({ payoutId: '123e4567-e89b-12d3-a456-426614174002' }),
      }),
    }));
    expect(JSON.stringify(prisma.notification.upsert.mock.calls)).not.toContain('bankAccount');
  });

  it('notifies the Creator after payout status changes without sending admin notes', async () => {
    const event = envelope('payout-status-event-1', TOPICS.PAYOUT_STATUS_CHANGED, {
      payout_id: '123e4567-e89b-12d3-a456-426614174002',
      creator_id: 'creator-1',
      amount_vnd: 400_000,
      status: 'PAID',
      changed_at: timestamp,
    });

    await service.replayDeadLetter(TOPICS.PAYOUT_STATUS_CHANGED, event);

    expect(prisma.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { eventId: event.event_id },
      create: expect.objectContaining({
        userId: 'creator-1', type: 'PAYOUT_UPDATED', status: 'SENT',
        title: 'Yêu cầu rút tiền đã hoàn tất',
        body: 'Quản trị viên đã xác nhận chi trả cho yêu cầu rút tiền của bạn.',
        metadata: expect.objectContaining({ payoutId: event.data.payout_id, status: 'PAID' }),
      }),
    }));
  });

  it('uses the same payout copy and retains simulation metadata', async () => {
    const event = envelope('payout-simulation-event-1', TOPICS.PAYOUT_STATUS_CHANGED, {
      payout_id: '123e4567-e89b-12d3-a456-426614174002',
      creator_id: 'creator-1',
      amount_vnd: 400_000,
      status: 'PAID',
      changed_at: timestamp,
      simulation: true,
    });

    await service.replayDeadLetter(TOPICS.PAYOUT_STATUS_CHANGED, event);

    expect(prisma.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        userId: 'creator-1', type: 'PAYOUT_UPDATED', status: 'SENT',
        title: 'Yêu cầu rút tiền đã hoàn tất',
        body: 'Quản trị viên đã xác nhận chi trả cho yêu cầu rút tiền của bạn.',
        metadata: expect.objectContaining({ payoutId: event.data.payout_id, status: 'PAID', simulation: true }),
      }),
    }));
  });

  it('verifies owner delivery from SENT records and checks payout fanout by event prefix', async () => {
    await expect(service.verifyDeadLetter(TOPICS.PAYOUT_REQUESTED, 'payout-request-event-2')).resolves.toEqual({
      verified: true,
      notificationCount: 1,
    });
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { eventId: { startsWith: 'payout-request-event-2:admin:' }, status: 'SENT' },
    });

    prisma.notification.count.mockResolvedValueOnce(0);
    await expect(service.verifyDeadLetter('payment.earning.held.v1', 'earning-held-event-2')).rejects.toMatchObject({
      code: 'UNSUPPORTED_TOPIC',
    });
    expect(prisma.notification.findMany).not.toHaveBeenCalled();

    prisma.notification.findMany.mockResolvedValueOnce([{
      status: 'SENT', channel: 'EMAIL', metadata: { deliveryMode: 'RESEND' },
    }]);
    await expect(service.verifyDeadLetter(TOPICS.PAYMENT_ORDER_COMPLETED, 'legacy-sent-without-proof')).resolves.toEqual({
      verified: false, notificationCount: 0,
    });
  });

  it('reuses the in-app notification key on path certificate redelivery', async () => {
    const issued = envelope('path-cert', TOPICS.CERTIFICATE_ISSUED, {
      certificate_type: 'CREATOR_PATH', certificate_number: 'PATH-123', user_id: 'learner-4',
      creator_path_id: courseId, creator_path_revision: 2, creator_path_title: 'Python',
      creator_path_enrollment_manifest_id: courseVersionId, completion_evidence_hash: 'proof', issued_at: timestamp,
    });
    for (let i = 0; i < 2; i++) await service.replayDeadLetter(TOPICS.CERTIFICATE_ISSUED, issued);
    expect(prisma.notification.upsert).toHaveBeenCalledTimes(2);
    for (const [write] of prisma.notification.upsert.mock.calls) {
      expect(write).toMatchObject({ where: { eventId: 'path-cert' }, update: {}, create: {
        type: 'CERTIFICATE_ISSUED', channel: 'IN_APP', userId: 'learner-4', body: expect.stringContaining('Python'),
        metadata: { route: '/certificates/PATH-123' },
      } });
    }
    expect(mailerLib.sendEmail).not.toHaveBeenCalled();
  });

  it('records completion and certificate events through their registered in-app handlers', async () => {
    const completion = envelope(TOPICS.COMPLETION_DECIDED, TOPICS.COMPLETION_DECIDED, {
      enrollment_id: '123e4567-e89b-12d3-a456-426614174002',
      user_id: 'learner-4',
      course_id: courseId,
      course_version_id: courseVersionId,
      outcome: 'COMPLETED',
      decision_fingerprint: 'completion-fingerprint',
      evaluated_at: timestamp,
    });
    const certificate = envelope(TOPICS.CERTIFICATE_ISSUED, TOPICS.CERTIFICATE_ISSUED, {
      certificate_number: 'NEX-2026-0001',
      user_id: 'learner-4',
      course_id: courseId,
      course_version_id: courseVersionId,
      enrollment_id: '123e4567-e89b-12d3-a456-426614174002',
      completion_decision_id: '123e4567-e89b-12d3-a456-426614174003',
      issued_at: timestamp,
    });

    await service.replayDeadLetter(TOPICS.COMPLETION_DECIDED, completion);
    await service.replayDeadLetter(TOPICS.CERTIFICATE_ISSUED, certificate);

    expect(prisma.notification.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.notification.upsert).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: { eventId: completion.event_id },
      create: expect.objectContaining({ userId: 'learner-4', type: 'COURSE_COMPLETED', channel: 'IN_APP' }),
      update: {},
    }));
    expect(prisma.notification.upsert).toHaveBeenNthCalledWith(2, expect.objectContaining({
      where: { eventId: certificate.event_id },
      create: expect.objectContaining({
        userId: 'learner-4', type: 'CERTIFICATE_ISSUED', channel: 'IN_APP',
        metadata: expect.objectContaining({ certificateNumber: 'NEX-2026-0001' }),
      }),
      update: {},
    }));
  });

  it('keeps an uncertain email outcome terminal when the same event is replayed', async () => {
    vi.mocked(userLib.getUserData).mockResolvedValue({ name: 'Learner', email: 'learner@example.test' } as never);
    vi.mocked(mailerLib.sendEmail).mockRejectedValueOnce(new mailerLib.EmailDeliveryError());
    let status = 'PENDING';
    prisma.notification.upsert.mockImplementation(async () => ({ id: 'notification-1', status }));
    prisma.notification.updateMany.mockImplementation(async ({ data }: { data: { status: string } }) => {
      if (status !== 'PENDING') return { count: 0 };
      status = data.status;
      return { count: 1 };
    });
    const event = envelope(TOPICS.ENROLLMENT_CREATED, TOPICS.ENROLLMENT_CREATED, {
      user_id: 'learner-3',
      course_id: courseId,
      course_version_id: courseVersionId,
      order_id: 'order-dev-2',
      enrolled_at: timestamp,
    });

    await expect(service.replayDeadLetter(TOPICS.ENROLLMENT_CREATED, event)).rejects.toThrow('EMAIL_DELIVERY_UNCERTAIN');
    await service.replayDeadLetter(TOPICS.ENROLLMENT_CREATED, event);

    expect(prisma.notification.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.notification.upsert).toHaveBeenNthCalledWith(1, expect.objectContaining({ where: { eventId: event.event_id } }));
    expect(prisma.notification.upsert).toHaveBeenNthCalledWith(2, expect.objectContaining({ where: { eventId: event.event_id } }));
    expect(prisma.notification.updateMany).toHaveBeenCalledOnce();
    expect(prisma.notification.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'FAILED', lastError: 'EMAIL_DELIVERY_UNCERTAIN' }),
    }));
    expect(mailerLib.sendEmail).toHaveBeenCalledOnce();
  });

  it('retries a known pre-delivery failure without retrying an uncertain SMTP outcome', async () => {
    vi.mocked(userLib.getUserData).mockResolvedValue({ name: 'Learner', email: 'learner@example.test' } as never);
    vi.mocked(mailerLib.sendEmail).mockRejectedValueOnce(new mailerLib.EmailDeliveryError('EMAIL_DELIVERY_UNAVAILABLE'));
    let status = 'PENDING';
    let lastError: string | null = null;
    prisma.notification.upsert.mockImplementation(async () => ({ id: 'notification-1', status, lastError }));
    prisma.notification.updateMany.mockImplementation(async ({ where, data }: {
      where: { OR?: Array<{ status: string; lastError?: { in: string[] } }>; status?: string; lastError?: string };
      data: { status?: string; lastError?: string | null };
    }) => {
      if (where.OR) {
        const retryable = status === 'FAILED' && ['EMAIL_DELIVERY_UNAVAILABLE', 'EMAIL_DELIVERY_RETRYABLE'].includes(lastError || '');
        if (status !== 'PENDING' && !retryable) return { count: 0 };
        status = 'FAILED';
        lastError = 'EMAIL_DELIVERY_UNCERTAIN';
        return { count: 1 };
      }
      if (status !== where.status || lastError !== where.lastError) return { count: 0 };
      if (data.status) status = data.status;
      if (data.lastError !== undefined) lastError = data.lastError;
      return { count: 1 };
    });
    const event = envelope(TOPICS.ENROLLMENT_CREATED, TOPICS.ENROLLMENT_CREATED, {
      user_id: 'learner-5',
      course_id: courseId,
      course_version_id: courseVersionId,
      order_id: 'order-dev-3',
      enrolled_at: timestamp,
    });

    await expect(service.replayDeadLetter(TOPICS.ENROLLMENT_CREATED, event)).rejects.toThrow('EMAIL_DELIVERY_UNAVAILABLE');
    await service.replayDeadLetter(TOPICS.ENROLLMENT_CREATED, event);

    expect(prisma.notification.upsert).toHaveBeenCalledTimes(2);
    expect(mailerLib.sendEmail).toHaveBeenCalledTimes(2);
    expect(status).toBe('SENT');
    expect(lastError).toBeNull();
  });

  it('retries failed ADMIN_DIRECT and ADMIN_BROADCAST EMAIL notifications through DEV_SINK', async () => {
    vi.mocked(userLib.getUserData).mockResolvedValue({ id: 'learner-1', name: 'Learner', email: 'learner@example.test' } as never);
    let currentStatus = 'FAILED';
    let currentLastError: string | null = 'EMAIL_DELIVERY_UNAVAILABLE';
    prisma.notification.findUnique.mockImplementation(async () => ({
      id: 'direct-email-1',
      userId: 'learner-1',
      type: 'SYSTEM',
      channel: 'EMAIL',
      status: currentStatus,
      title: 'Thông báo trực tiếp',
      body: 'Nội dung',
      eventId: 'admin-direct:cmd-1:email',
      sourceService: 'notification-service',
      sourceResourceType: 'ADMIN_DIRECT',
      lastError: currentLastError,
      metadata: { directMessage: true },
    }));
    prisma.notification.updateMany.mockImplementation(async ({ data }: any) => {
      currentStatus = data.status;
      currentLastError = data.lastError ?? null;
      return { count: 1 };
    });

    const result = await service.retryNotification('direct-email-1');

    expect(mailerLib.sendAdminNotificationEmail).toHaveBeenCalledWith(
      'learner@example.test',
      '[NexEdu] Thông báo trực tiếp',
      expect.stringContaining('Nội dung'),
      'admin-direct:cmd-1:email',
    );
    expect(result).toMatchObject({ id: 'direct-email-1', status: 'MOCKED' });
  });

  it.each(['malformed receipt', 'receipt write failure'])('does not allow an admin email retry after %s', async (failure) => {
    vi.mocked(userLib.getUserData).mockResolvedValue({ name: 'Learner', email: 'learner@example.test' } as never);
    let currentStatus = 'FAILED';
    let currentLastError: string | null = 'EMAIL_DELIVERY_UNAVAILABLE';
    prisma.notification.findUnique.mockImplementation(async () => ({
      id: 'direct-email-uncertain', userId: 'learner-1', type: 'SYSTEM', channel: 'EMAIL', status: currentStatus,
      title: 'Thông báo trực tiếp', body: 'Nội dung', eventId: 'admin-direct:cmd-2:email',
      sourceService: 'notification-service', sourceResourceType: 'ADMIN_DIRECT', lastError: currentLastError,
      metadata: { directMessage: true },
    }));
    prisma.notification.updateMany.mockImplementation(async ({ data }: any) => {
      if (failure === 'receipt write failure' && data.status === 'SENT') throw new Error('database acknowledgement lost');
      currentStatus = data.status;
      currentLastError = data.lastError ?? null;
      return { count: 1 };
    });
    vi.mocked(mailerLib.sendAdminNotificationEmail).mockResolvedValueOnce(
      failure === 'malformed receipt'
        ? { deliveryMode: 'RESEND', messageId: '', simulated: false } as never
        : { deliveryMode: 'RESEND', messageId: 'message-42', simulated: false },
    );

    await expect(service.retryNotification('direct-email-uncertain')).rejects.toMatchObject({ code: 'EMAIL_DELIVERY_UNCERTAIN' });
    expect(currentStatus).toBe('FAILED');
    expect(currentLastError).toBe('EMAIL_DELIVERY_UNCERTAIN');
    await expect(service.retryNotification('direct-email-uncertain')).rejects.toThrow('NOTIFICATION_DELIVERY_UNCERTAIN');
    expect(mailerLib.sendAdminNotificationEmail).toHaveBeenCalledOnce();
  });

  it('does not report transactional email as SENT when its readback is missing', async () => {
    vi.mocked(userLib.getUserData).mockResolvedValue({ name: 'Learner', email: 'learner@example.test' } as never);
    prisma.notification.findUnique
      .mockResolvedValueOnce({
        id: 'payment-email-1', userId: 'learner-1', type: 'PAYMENT_SUCCESS', channel: 'EMAIL', status: 'FAILED',
        lastError: 'EMAIL_DELIVERY_UNAVAILABLE', eventId: 'payment-event-1', metadata: { amount: 500000, currency: 'VND', orderId: 'order-1' },
      } as never)
      .mockResolvedValueOnce(null);

    await expect(service.retryNotification('payment-email-1')).rejects.toMatchObject({
      code: 'EMAIL_DELIVERY_UNCERTAIN',
    });
    expect(mailerLib.sendEmail).toHaveBeenCalledOnce();
  });
});
