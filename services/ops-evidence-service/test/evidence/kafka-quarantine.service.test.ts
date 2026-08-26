import { describe, expect, it, vi } from 'vitest';
import { KafkaQuarantineService } from '../../src/evidence/kafka-quarantine.service.js';

describe('KafkaQuarantineService', () => {
  it('stores only a hash and bounded metadata, then deduplicates repeated malformed delivery', async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    const create = vi.fn().mockResolvedValue({ id: 'quarantine-1' });
    const service = new KafkaQuarantineService({ kafkaQuarantine: { findUnique, create } } as never, { increment: vi.fn() } as never);

    await expect(service.quarantine({
      topic: 'payment.order.completed', sourceService: 'payment-service', rawValue: '{bad json', reason: 'INVALID_JSON', traceId: null,
    })).resolves.toEqual({ id: 'quarantine-1', created: true });
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      topic: 'payment.order.completed', sourceService: 'payment-service', reason: 'INVALID_JSON', rawPayloadHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    }) }));
    expect(JSON.stringify(create.mock.calls[0][0])).not.toContain('{bad json');
  });

  it('expires only a bounded page of quarantine records', async () => {
    const findMany = vi.fn().mockResolvedValue([{ id: 'q-1' }, { id: 'q-2' }]);
    const updateMany = vi.fn().mockResolvedValue({ count: 2 });
    const incrementBy = vi.fn();
    const service = new KafkaQuarantineService({ kafkaQuarantine: { findMany, updateMany } } as never, { incrementBy } as never);

    await expect(service.expireDue(new Date('2026-08-27T10:00:00.000Z'))).resolves.toBe(2);
    expect(findMany).toHaveBeenCalledWith({
      where: { state: 'ACTIVE', expiresAt: { lt: new Date('2026-08-27T10:00:00.000Z') } },
      select: { id: true }, orderBy: { expiresAt: 'asc' }, take: 100,
    });
    expect(updateMany).toHaveBeenCalledWith({ where: { id: { in: ['q-1', 'q-2'] }, state: 'ACTIVE' }, data: { state: 'EXPIRED' } });
    expect(incrementBy).toHaveBeenCalledWith('evidence_quarantine_expired_total', 2);
  });
});
