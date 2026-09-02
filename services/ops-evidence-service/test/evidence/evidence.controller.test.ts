import { describe, expect, it, vi } from 'vitest';
import { EvidenceController } from '../../src/evidence/evidence.controller.js';

describe('EvidenceController', () => {
  it('uses only the trusted internal caller header as evidence source', async () => {
    const ingest = vi.fn().mockResolvedValue({ id: 'evidence-1', created: true });
    const controller = new EvidenceController({ ingest } as never);
    const request = {
      headers: { 'x-trace-id': 'trace-1', 'x-internal-call': 'payment-service' },
      body: {
        sourceService: 'browser-client',
        event_id: 'evt-1', event_type: 'payment.order.completed', timestamp: '2026-08-20T10:00:00.000Z',
        data: { order_id: 'order-1' },
      },
    } as never;

    await expect(controller.ingest(request, request.body)).resolves.toMatchObject({ success: true, data: { id: 'evidence-1' }, trace_id: 'trace-1' });
    expect(ingest).toHaveBeenCalledWith(expect.objectContaining({ event_id: 'evt-1' }), 'payment-service');
  });
});
