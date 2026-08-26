import { describe, expect, it, vi } from 'vitest';
import { HttpException } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { AnomalyController } from '../../src/anomaly/anomaly.controller.js';

describe('AnomalyController', () => {
  it('keeps the Phase 4 read API contract path', () => {
    expect(Reflect.getMetadata(PATH_METADATA, AnomalyController)).toBe('ops/api/anomalies');
  });

  it('returns a traceable, bounded admin queue response', async () => {
    const list = vi.fn().mockResolvedValue({
      anomalies: [],
      pagination: { page: 1, limit: 100, total: 0, totalPages: 0 },
    });
    const controller = new AnomalyController({ list } as never);

    await expect(controller.list({ headers: { 'x-trace-id': 'trace-queue-1' } } as never, {
      state: 'OPEN', page: '1', limit: '100',
    })).resolves.toEqual({
      success: true,
      code: 200,
      message: 'Anomalies fetched',
      data: { anomalies: [], pagination: { page: 1, limit: 100, total: 0, totalPages: 0 } },
      trace_id: 'trace-queue-1',
    });
    expect(list).toHaveBeenCalledWith({ state: 'OPEN', page: 1, limit: 100 });
  });

  it('keeps an unexpected queue failure inside the ApiResponse contract', async () => {
    const controller = new AnomalyController({ list: vi.fn().mockRejectedValue(new Error('database unavailable')) } as never);

    await controller.list({ headers: { 'x-trace-id': 'trace-queue-error' } } as never, {})
      .then(() => expect.unreachable('expected an HttpException'))
      .catch((error: unknown) => {
        expect(error).toBeInstanceOf(HttpException);
        expect((error as HttpException).getResponse()).toEqual({
          success: false,
          code: 500,
          message: 'Unable to fetch anomalies',
          data: null,
          trace_id: 'trace-queue-error',
        });
      });
  });

  it('takes the assignment actor only from the AdminGuard-populated gateway context', async () => {
    const assign = vi.fn().mockResolvedValue({ id: 'anomaly-1', assignedToUserId: 'operator-1' });
    const controller = new AnomalyController({ assign } as never);
    const request = { userId: 'admin-from-gateway', headers: { 'x-trace-id': 'trace-assignment-1' } };

    await expect(controller.assign(request as never, 'anomaly-1', { assigneeUserId: 'operator-1', actorId: 'body-must-not-be-used' } as never)).resolves.toEqual({
      success: true, code: 200, message: 'Anomaly assignment updated', data: { id: 'anomaly-1', assignedToUserId: 'operator-1' }, trace_id: 'trace-assignment-1',
    });
    expect(assign).toHaveBeenCalledWith('anomaly-1', 'operator-1', 'admin-from-gateway');
  });

  it('returns a traceable read-only operator timeline', async () => {
    const timeline = vi.fn().mockResolvedValue({ anomalyId: 'anomaly-1', businessKey: 'order-1', evidence: [] });
    const controller = new AnomalyController({ timeline } as never);

    await expect(controller.timeline({ headers: { 'x-trace-id': 'trace-timeline-1' } } as never, 'anomaly-1')).resolves.toEqual({
      success: true, code: 200, message: 'Anomaly timeline', data: { anomalyId: 'anomaly-1', businessKey: 'order-1', evidence: [] }, trace_id: 'trace-timeline-1',
    });
  });

  it('returns an admin repair preview without exposing an execute action', async () => {
    const previewRepair = vi.fn().mockResolvedValue({
      anomalyId: 'anomaly-1', businessKey: 'enrollment-1', expectedFingerprint: 'fingerprint-1',
      status: 'READY', operation: 'LEARNING_RECONCILE_COMPLETION', executionEnabled: false, blockedReasons: [],
    });
    const controller = new AnomalyController({ previewRepair } as never);

    await expect(controller.previewRepair({ userId: 'admin-from-gateway', headers: { 'x-trace-id': 'trace-preview-1' } } as never, 'anomaly-1')).resolves.toEqual({
      success: true, code: 200, message: 'Repair preview generated',
      data: {
        anomalyId: 'anomaly-1', businessKey: 'enrollment-1', expectedFingerprint: 'fingerprint-1',
        status: 'READY', operation: 'LEARNING_RECONCILE_COMPLETION', executionEnabled: false, blockedReasons: [],
      }, trace_id: 'trace-preview-1',
    });
  });

  it('rejects an unbounded preview selector before calling the service', async () => {
    const previewRepair = vi.fn();
    const controller = new AnomalyController({ previewRepair } as never);

    await controller.previewRepair({ userId: 'admin-from-gateway', headers: { 'x-trace-id': 'trace-preview-invalid' } } as never, ' '.repeat(129))
      .then(() => expect.unreachable('expected an HttpException'))
      .catch((error: unknown) => {
        expect(error).toBeInstanceOf(HttpException);
        expect((error as HttpException).getResponse()).toMatchObject({ success: false, code: 400, trace_id: 'trace-preview-invalid' });
      });
    expect(previewRepair).not.toHaveBeenCalled();
  });
});
