import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/prisma.js', () => ({ default: {} }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@lms/kafka-client', () => ({
  TOPICS: { ENROLLMENT_CREATED: 'learning.enrollment.created', CERTIFICATE_ISSUED: 'learning.certificate.issued.v1' },
  createProducer: vi.fn(),
  publishEvent: vi.fn(),
}));

const { enqueueEnrollmentCreatedOutbox, enqueueCertificateIssuedOutbox } = await import('../../src/lib/outbox.js');

describe('enrollment outbox lineage', () => {
  const findUnique = vi.fn();
  const upsert = vi.fn();
  const event = {
    user_id: 'user-1', course_id: 'course-1', course_version_id: 'version-1',
    order_id: 'order-1', enrolled_at: '2026-08-20T10:00:00.000Z',
  };

  beforeEach(() => vi.clearAllMocks());

  it('persists payment event causation in the same enrollment outbox write', async () => {
    findUnique.mockResolvedValue(null);
    upsert.mockResolvedValue({ id: 'outbox-1' });
    const tx = { outboxEvent: { findUnique, upsert } };

    await expect(enqueueEnrollmentCreatedOutbox(tx as never, event, 'trace-1', 'payment-event-1'))
      .resolves.toEqual({ id: 'outbox-1', created: true });

    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        topic: 'learning.enrollment.created',
        traceId: 'trace-1',
        causationId: 'payment-event-1',
      }),
    }));
  });

  it('persists completion decision causation for certificate events', async () => {
    findUnique.mockResolvedValue(null);
    upsert.mockResolvedValue({ id: 'outbox-cert-1' });
    const tx = { outboxEvent: { findUnique, upsert } };
    await enqueueCertificateIssuedOutbox(tx as never, {
      certificate_number: 'CERT-1', user_id: 'user-1', course_id: 'course-1', course_version_id: 'version-1',
      enrollment_id: 'enrollment-1', completion_decision_id: 'decision-1', issued_at: '2026-08-20T10:00:00.000Z',
    }, 'trace-1');
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ causationId: 'decision-1' }),
    }));
  });
});
