import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationEventsService } from '../../src/notification/notification-events.service.js';
import * as userLib from '../../src/lib/user.js';
import * as mailerLib from '../../src/lib/mailer.js';
import { TOPICS } from '@lms/kafka-client';

vi.mock('@lms/db-prisma', () => ({
  withRetry: (operation: () => unknown) => operation(),
}));
vi.mock('../../src/lib/user.js', () => ({ getUserData: vi.fn() }));
vi.mock('../../src/lib/mailer.js', () => ({
  EmailDeliveryError: class EmailDeliveryError extends Error {
    readonly code: string;
    constructor(code = 'EMAIL_DELIVERY_UNCERTAIN') { super(code); this.code = code; }
  },
  getEnrollmentCreatedTemplate: vi.fn().mockReturnValue('<p>Enrollment</p>'),
  getPaymentSuccessTemplate: vi.fn().mockReturnValue('<p>Payment</p>'),
  sendEmail: vi.fn().mockResolvedValue(undefined),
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
      },
    };
    service = new NotificationEventsService(prisma as never);
  });

  afterEach(() => vi.unstubAllEnvs());

  it('skips embedded event consumers only when explicitly disabled', () => {
    vi.stubEnv('KAFKA_BROKER', 'localhost:9092');
    vi.stubEnv('NOTIFICATION_EMBEDDED_WORKERS', 'false');
    const startWithRetry = vi.spyOn(service as unknown as { startWithRetry: () => void }, 'startWithRetry').mockImplementation(() => undefined);

    service.onModuleInit();

    expect(startWithRetry).not.toHaveBeenCalled();
  });

  it('starts embedded event consumers by default when Kafka is configured', () => {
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
      create: expect.objectContaining({ userId: 'learner-1', type: 'PAYMENT_SUCCESS', status: 'PENDING' }),
      update: {},
    }));
    expect(userLib.getUserData).toHaveBeenCalledWith('learner-1');
    expect(mailerLib.sendEmail).toHaveBeenCalledWith('learner@example.test', expect.any(String), expect.any(String));
    expect(prisma.notification.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'notification-1', status: 'FAILED' }),
      data: expect.objectContaining({ status: 'SENT' }),
    }));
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
          route: `/instructor/qa?courseId=${courseId}&questionId=question-1`,
        }),
      }),
      update: {},
    }));
    expect(prisma.notification.upsert.mock.calls[0]?.[0].create.userId).not.toBe('learner-actor');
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
});
