import { describe, expect, it, vi } from 'vitest';
import { AnomalySweepWorker, isAnomalySweepEnabled } from '../../src/anomaly/anomaly-sweep.worker.js';

describe('isAnomalySweepEnabled', () => {
  it('is safe-off unless the dedicated flag and database configuration exist', () => {
    expect(isAnomalySweepEnabled({ DATABASE_URL: 'postgres://local' })).toBe(false);
    expect(isAnomalySweepEnabled({ ENABLE_EVIDENCE_ANOMALY_SWEEP: 'true' })).toBe(false);
    expect(isAnomalySweepEnabled({ ENABLE_EVIDENCE_ANOMALY_SWEEP: 'true', DATABASE_URL: 'postgres://local' })).toBe(true);
  });
});

describe('AnomalySweepWorker', () => {
  it('reconciles a bounded page of local journey projections without any owner database', async () => {
    const findMany = vi.fn().mockResolvedValue([
      { journeyType: 'PAYMENT_ENROLLMENT', businessKey: 'order-1' },
      { journeyType: 'COMPLETION_CERTIFICATE', businessKey: 'enrollment-1' },
    ]);
    const reconcilePaymentEnrollment = vi.fn().mockResolvedValue(undefined);
    const reconcileCompletionCertificate = vi.fn().mockResolvedValue(undefined);
    const worker = new AnomalySweepWorker(
      { journeyProjection: { findMany } } as never,
      { reconcilePaymentEnrollment, reconcileCompletionCertificate } as never,
      { increment: vi.fn(), setGauge: vi.fn() } as never,
    );

    await worker.runOnce(new Date('2026-08-20T10:10:00.000Z'));

    expect(findMany).toHaveBeenCalledWith({
      where: { journeyType: { in: ['PAYMENT_ENROLLMENT', 'COMPLETION_CERTIFICATE'] } },
      select: { journeyType: true, businessKey: true }, orderBy: { latestOccurredAt: 'asc' }, take: 100,
    });
    expect(reconcilePaymentEnrollment).toHaveBeenCalledWith('order-1', new Date('2026-08-20T10:10:00.000Z'), 300_000);
    expect(reconcileCompletionCertificate).toHaveBeenCalledWith('enrollment-1', new Date('2026-08-20T10:10:00.000Z'), 300_000);
  });

  it('records a fixed-cardinality completion metric after a successful sweep', async () => {
    const increment = vi.fn();
    const worker = new AnomalySweepWorker(
      { journeyProjection: { findMany: vi.fn().mockResolvedValue([]) } } as never,
      { reconcilePaymentEnrollment: vi.fn(), reconcileCompletionCertificate: vi.fn() } as never,
      { increment, setGauge: vi.fn() } as never,
    );

    await worker.runOnce();

    expect(increment).toHaveBeenCalledWith('anomaly_sweep_completed_total');
  });

  it('records a fixed-cardinality failure metric and preserves the sweep error', async () => {
    const increment = vi.fn();
    const failure = new Error('projection read failed');
    const worker = new AnomalySweepWorker(
      { journeyProjection: { findMany: vi.fn().mockRejectedValue(failure) } } as never,
      { reconcilePaymentEnrollment: vi.fn(), reconcileCompletionCertificate: vi.fn() } as never,
      { increment, setGauge: vi.fn() } as never,
    );

    await expect(worker.runOnce()).rejects.toThrow('projection read failed');
    expect(increment).toHaveBeenCalledWith('anomaly_sweep_failed_total');
  });

  it('records the last successful sweep as a Unix timestamp gauge', async () => {
    const setGauge = vi.fn();
    const worker = new AnomalySweepWorker(
      { journeyProjection: { findMany: vi.fn().mockResolvedValue([]) } } as never,
      { reconcilePaymentEnrollment: vi.fn(), reconcileCompletionCertificate: vi.fn() } as never,
      { increment: vi.fn(), setGauge } as never,
    );

    await worker.runOnce(new Date('2026-08-20T10:10:00.000Z'));

    expect(setGauge).toHaveBeenCalledWith('anomaly_sweep_last_success_unixtime', 1_787_220_600);
  });
});
