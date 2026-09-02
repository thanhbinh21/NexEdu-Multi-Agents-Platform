import { describe, expect, it, vi } from 'vitest';
import { ReplayPreviewService } from '../../src/replay/replay-preview.service.js';

describe('ReplayPreviewService', () => {
  it('returns only a bounded local-evidence preview and records an idempotent audit', async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    const findMany = vi.fn().mockResolvedValue([
      { eventId: 'event-1', evidenceType: 'payment.order.completed', correlationId: 'order-1', occurredAt: new Date('2026-08-20T10:00:00.000Z'), payload: { email: 'must-not-leak@example.test' } },
      { eventId: 'event-2', evidenceType: 'payment.order.completed', correlationId: 'order-2', occurredAt: new Date('2026-08-20T10:01:00.000Z'), payload: { email: 'must-not-leak@example.test' } },
    ]);
    const create = vi.fn().mockResolvedValue({ id: 'audit-1' });
    const service = new ReplayPreviewService({ replayPreviewAudit: { findUnique, create }, evidenceItem: { findMany } } as never);

    await expect(service.preview({
      topic: 'payment.order.completed', limit: 1, correlationId: null,
      fromOccurredAt: new Date('2026-08-20T00:00:00.000Z'), toOccurredAt: new Date('2026-08-20T23:59:59.000Z'), reason: 'Investigate a delayed projection', idempotencyKey: 'replay-preview-001',
    }, 'admin-from-gateway', 'trace-replay-1')).resolves.toEqual({
      status: 'READY', executionEnabled: false, topic: 'payment.order.completed', candidateCount: 1, truncated: true,
      candidates: [{ eventId: 'event-1', correlationId: 'order-1', occurredAt: '2026-08-20T10:00:00.000Z' }], blockedReasons: [],
    });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      take: 2,
      select: expect.not.objectContaining({ payload: true }),
    }));
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      actorUserId: 'admin-from-gateway', traceId: 'trace-replay-1', idempotencyKey: 'replay-preview-001',
      topic: 'payment.order.completed', candidateEventIds: ['event-1'], candidateCount: 1, status: 'READY',
    }) }));
  });

  it('returns an existing audit for the same idempotency key without scanning evidence again', async () => {
    const findUnique = vi.fn().mockResolvedValue({
      status: 'BLOCKED', topic: 'learning.completion.decided.v1', candidateCount: 0, truncated: false,
      candidateEventIds: [], candidateCorrelations: [], candidateOccurredAt: [], blockedReasons: ['NO_LOCAL_EVIDENCE'],
    });
    const findMany = vi.fn();
    const service = new ReplayPreviewService({ replayPreviewAudit: { findUnique }, evidenceItem: { findMany } } as never);

    await expect(service.preview({
      topic: 'learning.completion.decided.v1', limit: 10, correlationId: null,
      fromOccurredAt: new Date('2026-08-20T00:00:00.000Z'), toOccurredAt: new Date('2026-08-20T23:59:59.000Z'), reason: 'Recheck completion evidence', idempotencyKey: 'replay-preview-002',
    }, 'admin-from-gateway', null)).resolves.toMatchObject({ status: 'BLOCKED', executionEnabled: false, blockedReasons: ['NO_LOCAL_EVIDENCE'] });
    expect(findMany).not.toHaveBeenCalled();
  });

  it('returns the concurrent audit when the idempotency constraint wins a race', async () => {
    const existingAudit = {
      status: 'READY', topic: 'payment.order.completed', candidateCount: 1, truncated: false,
      candidateEventIds: ['event-1'], candidateCorrelations: ['order-1'], candidateOccurredAt: ['2026-08-20T10:00:00.000Z'], blockedReasons: [],
    };
    const findUnique = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(existingAudit);
    const create = vi.fn().mockRejectedValue({ code: 'P2002' });
    const service = new ReplayPreviewService({
      replayPreviewAudit: { findUnique, create },
      evidenceItem: { findMany: vi.fn().mockResolvedValue([{ eventId: 'event-1', correlationId: 'order-1', occurredAt: new Date('2026-08-20T10:00:00.000Z') }]) },
    } as never);

    await expect(service.preview({
      topic: 'payment.order.completed', limit: 10, correlationId: 'order-1',
      fromOccurredAt: new Date('2026-08-20T00:00:00.000Z'), toOccurredAt: new Date('2026-08-20T23:59:59.000Z'), reason: 'Investigate concurrent request', idempotencyKey: 'replay-preview-003',
    }, 'admin-from-gateway', null)).resolves.toMatchObject({ status: 'READY', candidateCount: 1, executionEnabled: false });
    expect(findUnique).toHaveBeenCalledTimes(2);
  });
});
