import { describe, expect, it, vi } from 'vitest';
import { JourneyProjectionService } from '../../src/journey/journey-projection.service.js';

describe('JourneyProjectionService', () => {
  it('upserts the deterministic projection by its own journey and business key', async () => {
    const upsert = vi.fn().mockResolvedValue({ id: 'projection-1', quality: 'FRESH', checksum: 'checksum-1' });
    const service = new JourneyProjectionService({ journeyProjection: { upsert } } as never);
    const projection = {
      orderId: 'order-1',
      payment: { kind: 'PAYMENT_COMPLETED' as const, eventId: 'payment-event-1', orderId: 'order-1', courseVersionId: 'version-1', occurredAt: '2026-08-20T10:00:00.000Z' },
      enrollment: { kind: 'ENROLLMENT_CREATED' as const, eventId: 'enrollment-event-1', orderId: 'order-1', enrollmentId: 'enrollment-1', courseVersionId: 'version-1', occurredAt: '2026-08-20T10:00:30.000Z' },
      latestOccurredAt: '2026-08-20T10:00:30.000Z', freshUntil: '2026-08-20T10:05:30.000Z', quality: 'FRESH' as const, checksum: 'checksum-1',
    };

    await expect(service.upsertPaymentEnrollment(projection, 'correlation-1')).resolves.toEqual({ id: 'projection-1', quality: 'FRESH', checksum: 'checksum-1' });
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { journeyType_businessKey: { journeyType: 'PAYMENT_ENROLLMENT', businessKey: 'order-1' } },
      create: expect.objectContaining({ correlationId: 'correlation-1', checksum: 'checksum-1', quality: 'FRESH' }),
      update: expect.objectContaining({ correlationId: 'correlation-1', checksum: 'checksum-1', quality: 'FRESH' }),
    }));
  });
});
