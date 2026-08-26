import { describe, expect, it, vi } from 'vitest';
import { AnomalyService } from '../../src/anomaly/anomaly.service.js';

describe('AnomalyService', () => {
  const detected = { code: 'PAYMENT_COMPLETED_ENROLLMENT_MISSING', detectorVersion: 'p4-payment-enrollment-v1', businessKey: 'order-1', fingerprint: 'fp-1', snapshot: { orderId: 'order-1' } };

  it('reopens a resolved fingerprint and appends its occurrence', async () => {
    const update = vi.fn().mockResolvedValue({ id: 'anomaly-1', state: 'OPEN' });
    const service = new AnomalyService({ anomaly: { findUnique: vi.fn().mockResolvedValue({ id: 'anomaly-1', state: 'RESOLVED' }), update }, anomalyOccurrence: { create: vi.fn() } } as never);

    await expect(service.record(detected)).resolves.toMatchObject({ id: 'anomaly-1', state: 'OPEN' });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ state: 'OPEN', resolvedAt: null }) }));
  });

  it('resolves an open anomaly without accepting an actor from caller input', async () => {
    const update = vi.fn().mockResolvedValue({ id: 'anomaly-1', state: 'RESOLVED' });
    const service = new AnomalyService({ anomaly: { update } } as never);

    await expect(service.resolve('anomaly-1')).resolves.toEqual({ id: 'anomaly-1', state: 'RESOLVED' });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ state: 'RESOLVED' }) }));
  });

  it('assigns an anomaly atomically and appends the gateway actor to its audit history', async () => {
    const update = vi.fn().mockResolvedValue({ id: 'anomaly-1', assignedToUserId: 'operator-1' });
    const create = vi.fn().mockResolvedValue({ id: 'assignment-1' });
    const transaction = { anomaly: { update }, anomalyAssignment: { create } };
    const service = new AnomalyService({ $transaction: (callback: (client: typeof transaction) => unknown) => callback(transaction) } as never);

    await expect(service.assign('anomaly-1', 'operator-1', 'admin-from-gateway')).resolves.toEqual({ id: 'anomaly-1', assignedToUserId: 'operator-1' });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ assignedToUserId: 'operator-1' }) }));
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ anomalyId: 'anomaly-1', assigneeUserId: 'operator-1', assignedByUserId: 'admin-from-gateway' }) }));
  });

  it('lists a bounded, redacted page of anomalies', async () => {
    const findMany = vi.fn().mockResolvedValue([
      {
        id: 'anomaly-1', code: 'PAYMENT_COMPLETED_ENROLLMENT_MISSING', detectorVersion: 'p4-payment-enrollment-v1',
        businessKey: 'order-1', state: 'OPEN', firstSeenAt: new Date('2026-08-20T09:00:00.000Z'),
        lastSeenAt: new Date('2026-08-20T10:00:00.000Z'), resolvedAt: null, snapshot: { email: 'must-not-leak@example.test' },
      },
    ]);
    const count = vi.fn().mockResolvedValue(101);
    const service = new AnomalyService({ anomaly: { findMany, count } } as never);

    await expect(service.list({ state: 'OPEN', page: 1, limit: 500 })).resolves.toEqual({
      anomalies: [{
        id: 'anomaly-1', code: 'PAYMENT_COMPLETED_ENROLLMENT_MISSING', detectorVersion: 'p4-payment-enrollment-v1',
        businessKey: 'order-1', state: 'OPEN', firstSeenAt: '2026-08-20T09:00:00.000Z',
        lastSeenAt: '2026-08-20T10:00:00.000Z', resolvedAt: null,
        evidenceQuality: 'UNKNOWN', evidenceObservedAt: null, evidenceFreshUntil: null, evidenceProvenance: [],
        assignedToUserId: null, assignedAt: null,
      }],
      pagination: { page: 1, limit: 100, total: 101, totalPages: 2 },
    });
    expect(findMany).toHaveBeenCalledWith({
      where: { state: 'OPEN' }, skip: 0, take: 100, orderBy: { lastSeenAt: 'desc' },
      select: {
        id: true, code: true, detectorVersion: true, businessKey: true, state: true,
        firstSeenAt: true, lastSeenAt: true, resolvedAt: true,
        evidenceQuality: true, evidenceObservedAt: true, evidenceFreshUntil: true, evidenceProvenance: true,
        assignedToUserId: true, assignedAt: true,
      },
    });
    expect(count).toHaveBeenCalledWith({ where: { state: 'OPEN' } });
  });

  it('shows stale freshness and allowlisted evidence provenance without raw snapshot', async () => {
    const findMany = vi.fn().mockResolvedValue([{
      id: 'anomaly-1', code: 'PAYMENT_COMPLETED_ENROLLMENT_MISSING', detectorVersion: 'p4-payment-enrollment-v1', businessKey: 'order-1', state: 'OPEN',
      firstSeenAt: new Date('2026-08-20T09:00:00.000Z'), lastSeenAt: new Date('2026-08-20T10:00:00.000Z'), resolvedAt: null,
      evidenceQuality: 'FRESH', evidenceFreshUntil: new Date('2026-08-20T10:05:00.000Z'), evidenceObservedAt: new Date('2026-08-20T10:00:00.000Z'),
      evidenceProvenance: [{ sourceService: 'payment-service', eventId: 'evt-payment-1' }], snapshot: { email: 'must-not-leak@example.test' },
    }]);
    const service = new AnomalyService({ anomaly: { findMany, count: vi.fn().mockResolvedValue(1) } } as never);

    await expect(service.list({ page: 1, limit: 20 }, new Date('2026-08-20T10:06:00.000Z'))).resolves.toMatchObject({
      anomalies: [{ evidenceQuality: 'STALE', evidenceFreshUntil: '2026-08-20T10:05:00.000Z', evidenceObservedAt: '2026-08-20T10:00:00.000Z', evidenceProvenance: [{ sourceService: 'payment-service', eventId: 'evt-payment-1' }] }],
    });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ select: expect.objectContaining({ evidenceQuality: true, evidenceFreshUntil: true, evidenceObservedAt: true, evidenceProvenance: true }) }));
  });

  it('builds an operator timeline only from sanitized local evidence', async () => {
    const findUnique = vi.fn().mockResolvedValue({ id: 'anomaly-1', businessKey: 'order-1' });
    const findMany = vi.fn().mockResolvedValue([{
      id: 'evidence-1', sourceService: 'payment-service', evidenceType: 'payment.order.completed', eventId: 'evt-payment-1',
      occurredAt: new Date('2026-08-20T10:00:00.000Z'), observedAt: new Date('2026-08-20T10:00:01.000Z'), quality: 'FRESH', freshUntil: null,
      payload: { email: 'must-not-leak@example.test' },
    }]);
    const service = new AnomalyService({ anomaly: { findUnique }, evidenceItem: { findMany } } as never);

    await expect(service.timeline('anomaly-1')).resolves.toEqual({
      anomalyId: 'anomaly-1', businessKey: 'order-1', evidence: [{
        id: 'evidence-1', sourceService: 'payment-service', evidenceType: 'payment.order.completed', eventId: 'evt-payment-1',
        occurredAt: '2026-08-20T10:00:00.000Z', observedAt: '2026-08-20T10:00:01.000Z', quality: 'FRESH', freshUntil: null,
      }],
    });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { correlationId: 'order-1' }, orderBy: { occurredAt: 'asc' },
      select: expect.not.objectContaining({ payload: true }),
    }));
  });

  it('builds a bounded repair preview without exposing snapshot or enabling execution', async () => {
    const findUnique = vi.fn().mockResolvedValue({
      id: 'anomaly-1', code: 'COMPLETION_ELIGIBLE_CERTIFICATE_MISSING', fingerprint: 'fingerprint-1', businessKey: 'enrollment-1',
      state: 'OPEN', evidenceQuality: 'FRESH', evidenceFreshUntil: new Date('2026-08-20T10:05:00.000Z'),
      snapshot: { email: 'must-not-leak@example.test' },
    });
    const create = vi.fn().mockResolvedValue({ id: 'preview-audit-1' });
    const service = new AnomalyService({ anomaly: { findUnique }, repairPreviewAudit: { create } } as never);

    await expect(service.previewRepair('anomaly-1', 'admin-from-gateway', 'trace-preview-1', new Date('2026-08-20T10:01:00.000Z'))).resolves.toEqual({
      anomalyId: 'anomaly-1', businessKey: 'enrollment-1', expectedFingerprint: 'fingerprint-1',
      status: 'READY', operation: 'LEARNING_RECONCILE_COMPLETION', executionEnabled: false, blockedReasons: [],
    });
    expect(findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'anomaly-1' }, select: expect.not.objectContaining({ snapshot: true }),
    }));
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ anomalyId: 'anomaly-1', actorUserId: 'admin-from-gateway', traceId: 'trace-preview-1', status: 'READY', operation: 'LEARNING_RECONCILE_COMPLETION', expectedFingerprint: 'fingerprint-1' }) }));
  });

  it('blocks replay/repair when evidence is stale or the anomaly is not allowlisted', async () => {
    const create = vi.fn().mockResolvedValue({ id: 'preview-audit-2' });
    const service = new AnomalyService({ anomaly: { findUnique: vi.fn().mockResolvedValue({
      id: 'anomaly-1', code: 'ENROLLMENT_EVENT_DUPLICATE', fingerprint: 'fingerprint-1', businessKey: 'order-1',
      state: 'RESOLVED', evidenceQuality: 'FRESH', evidenceFreshUntil: new Date('2026-08-20T10:00:00.000Z'),
    }) }, repairPreviewAudit: { create } } as never);

    await expect(service.previewRepair('anomaly-1', 'admin-from-gateway', 'trace-preview-2', new Date('2026-08-20T10:01:00.000Z'))).resolves.toEqual({
      anomalyId: 'anomaly-1', businessKey: 'order-1', expectedFingerprint: 'fingerprint-1',
      status: 'BLOCKED', operation: null, executionEnabled: false,
      blockedReasons: ['ANOMALY_NOT_OPEN', 'EVIDENCE_NOT_FRESH', 'OPERATION_NOT_ALLOWLISTED'],
    });
  });
});
