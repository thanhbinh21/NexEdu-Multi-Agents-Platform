import { describe, expect, it, vi } from 'vitest';
import { EvidenceIngestionService } from './evidence-ingestion.service.js';

describe('EvidenceIngestionService', () => {
  const envelope = {
    event_id: 'evt-1',
    event_type: 'payment.order.completed',
    timestamp: '2026-08-20T10:00:00.000Z',
    trace_id: 'trace-1',
    data: { order_id: 'order-1', amount: 200000 },
  };

  it('uses source service and event ID as the idempotency boundary', async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    const create = vi.fn().mockResolvedValue({ id: 'evidence-1' });
    const service = new EvidenceIngestionService({ evidenceItem: { findUnique, create } } as never);

    await expect(service.ingest(envelope, 'payment-service')).resolves.toEqual({ id: 'evidence-1', created: true });
    expect(findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { sourceService_eventId: { sourceService: 'payment-service', eventId: 'evt-1' } },
    }));
  });

  it('returns the prior item without writing when the event was already ingested', async () => {
    const create = vi.fn();
    const service = new EvidenceIngestionService({
      evidenceItem: { findUnique: vi.fn().mockResolvedValue({ id: 'evidence-existing' }), create },
    } as never);

    await expect(service.ingest(envelope, 'payment-service')).resolves.toEqual({ id: 'evidence-existing', created: false });
    expect(create).not.toHaveBeenCalled();
  });

  it('rejects untrusted source service names before persistence', async () => {
    const service = new EvidenceIngestionService({ evidenceItem: { findUnique: vi.fn(), create: vi.fn() } } as never);
    await expect(service.ingest(envelope, 'browser-client')).rejects.toThrow('not allowed');
  });
});
