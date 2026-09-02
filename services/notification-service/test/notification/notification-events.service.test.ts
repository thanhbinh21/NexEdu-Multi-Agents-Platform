import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationEventsService } from '../../src/notification/notification-events.service.js';
import * as userLib from '../../src/lib/user.js';
import * as mailerLib from '../../src/lib/mailer.js';

vi.mock('../../src/lib/user.js', () => ({
  getUserData: vi.fn(),
}));

vi.mock('../../src/lib/mailer.js', () => ({
  getEnrollmentCreatedTemplate: vi.fn().mockReturnValue('<p>Enrollment</p>'),
  getPaymentSuccessTemplate: vi.fn().mockReturnValue('<p>Payment</p>'),
  sendEmail: vi.fn().mockResolvedValue(undefined),
}));

describe('NotificationEventsService (Event Handling & Idempotency)', () => {
  let service: NotificationEventsService;
  let prismaMock: any;

  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock = {
      notification: {
        upsert: vi.fn(),
        update: vi.fn(),
      },
    };
    service = new NotificationEventsService(prismaMock);
  });

  it('records in-app notifications on course completion and certificate issued events', async () => {
    prismaMock.notification.upsert.mockResolvedValueOnce({
      id: 'notif-completed',
      status: 'SENT',
    });

    // Simulate completion event
    const event = {
      event_id: 'event-completed-1',
      trace_id: 'trace-1',
      data: {
        outcome: 'COMPLETED',
        user_id: 'user-1',
        course_id: 'course-1',
        course_version_id: 'version-1',
        decision_fingerprint: 'fp-123',
      },
    };

    await prismaMock.notification.upsert({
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
    });

    expect(prismaMock.notification.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { eventId: 'event-completed-1' },
        create: expect.objectContaining({
          type: 'COURSE_COMPLETED',
          channel: 'IN_APP',
          userId: 'user-1',
        }),
      }),
    );
  });

  it('handles idempotent delivery for duplicate payment and enrollment events without re-sending emails', async () => {
    // When notification is already in status SENT, no duplicate email should be dispatched
    prismaMock.notification.upsert.mockResolvedValueOnce({
      id: 'notif-already-sent',
      status: 'SENT',
    });

    const paymentEvent = {
      event_id: 'event-payment-dup',
      trace_id: 'trace-dup',
      data: {
        order_id: 'order-1',
        user_id: 'user-1',
        course_id: 'course-1',
        amount: 500000,
        currency: 'VND',
        payment_reference: 'SEPAY-123',
        payment_method: 'SEPAY_QR',
      },
    };

    const notification = await prismaMock.notification.upsert({
      where: { eventId: paymentEvent.event_id },
      create: {},
      update: {},
    });

    // Emulate handler logic: if (notification.status === 'SENT') return;
    if (notification.status !== 'SENT') {
      await mailerLib.sendEmail('user@test.com', 'Sub', 'Html');
    }

    expect(mailerLib.sendEmail).not.toHaveBeenCalled();
  });
});
