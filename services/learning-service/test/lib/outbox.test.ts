import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/prisma.js', () => ({ default: {} }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@lms/kafka-client', async (importOriginal) => ({
  ...await importOriginal<typeof import('@lms/kafka-client')>(),
  createProducer: vi.fn(),
  publishEvent: vi.fn(),
}));

const { enqueueEnrollmentCreatedOutbox, enqueueCertificateIssuedOutbox } = await import('../../src/lib/outbox.js');

describe('enrollment outbox lineage', () => {
  const findUnique = vi.fn();
  const upsert = vi.fn();
  const event = {
    user_id: 'user-1', course_id: '22222222-2222-4222-8222-222222222222', course_version_id: '33333333-3333-4333-8333-333333333333',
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
      where: { dedupeKey: `learning.enrollment.created:${event.order_id}:${event.course_id}` },
    }));
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        topic: 'learning.enrollment.created',
        traceId: 'trace-1',
        causationId: 'payment-event-1',
      }),
    }));
  });

  it('retains a legacy order-only key only for the same Content', async () => {
    findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: 'legacy-outbox', payload: { order_id: event.order_id, course_id: event.course_id },
    });
    const result = await enqueueEnrollmentCreatedOutbox({ outboxEvent: { findUnique, upsert } } as never, event);
    expect(result).toEqual({ id: 'legacy-outbox', created: false });
    expect(upsert).not.toHaveBeenCalled();
  });

  it('does not let a legacy order-only key suppress another Content from a Path order', async () => {
    findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: 'legacy-outbox', payload: { order_id: event.order_id, course_id: 'another-content' },
    });
    upsert.mockResolvedValue({ id: 'outbox-content-2' });
    const result = await enqueueEnrollmentCreatedOutbox({ outboxEvent: { findUnique, upsert } } as never, {
      ...event,
      course_id: '77777777-7777-4777-8777-777777777777',
    });
    expect(result).toEqual({ id: 'outbox-content-2', created: true });
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        dedupeKey: `learning.enrollment.created:${event.order_id}:77777777-7777-4777-8777-777777777777`,
      }),
    }));
  });

  it('rejects malformed enrollment event before writing outbox state', async () => {
    await expect(enqueueEnrollmentCreatedOutbox({ outboxEvent: { findUnique, upsert } } as never, {
      ...event,
      course_id: 'not-a-uuid',
    })).rejects.toThrow('Invalid learning.enrollment.created payload');
    expect(findUnique).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it('persists completion decision causation for certificate events', async () => {
    findUnique.mockResolvedValue(null);
    upsert.mockResolvedValue({ id: 'outbox-cert-1' });
    const tx = { outboxEvent: { findUnique, upsert } };
    await enqueueCertificateIssuedOutbox(tx as never, {
      certificate_number: 'CERT-1', user_id: 'user-1', course_id: '22222222-2222-4222-8222-222222222222', course_version_id: '33333333-3333-4333-8333-333333333333',
      enrollment_id: '44444444-4444-4444-8444-444444444444', completion_decision_id: '55555555-5555-4555-8555-555555555555', issued_at: '2026-08-20T10:00:00.000Z',
    }, 'trace-1');
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ causationId: '55555555-5555-4555-8555-555555555555' }),
    }));
  });
});
