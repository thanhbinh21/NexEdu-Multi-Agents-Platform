import { describe, expect, it, vi } from 'vitest';
import { HttpException } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { ReplayPreviewController } from '../../src/replay/replay-preview.controller.js';

describe('ReplayPreviewController', () => {
  const validRequest = {
    topic: 'payment.order.completed', fromOccurredAt: '2026-08-20T10:00:00.000Z', toOccurredAt: '2026-08-20T10:30:00.000Z',
    limit: 20, reason: 'Investigate missing enrollment', idempotencyKey: 'preview-controller-001',
  };

  it('keeps the replay preview contract isolated from execute', () => {
    expect(Reflect.getMetadata(PATH_METADATA, ReplayPreviewController)).toBe('ops/api/replays');
  });

  it('passes only a validated bounded request and the gateway actor to the preview service', async () => {
    const preview = vi.fn().mockResolvedValue({ status: 'READY', executionEnabled: false, topic: 'payment.order.completed', candidateCount: 0, truncated: false, candidates: [], blockedReasons: [] });
    const controller = new ReplayPreviewController({ preview } as never);

    await expect(controller.preview({ userId: 'admin-from-gateway', headers: { 'x-trace-id': 'trace-replay-1' } } as never, validRequest)).resolves.toMatchObject({
      success: true, code: 200, trace_id: 'trace-replay-1', data: { executionEnabled: false },
    });
    expect(preview).toHaveBeenCalledWith(expect.objectContaining({
      topic: 'payment.order.completed', limit: 20, fromOccurredAt: new Date('2026-08-20T10:00:00.000Z'), toOccurredAt: new Date('2026-08-20T10:30:00.000Z'),
    }), 'admin-from-gateway', 'trace-replay-1');
  });

  it('rejects an unbounded or non-allowlisted selector before it reaches the service', async () => {
    const preview = vi.fn();
    const controller = new ReplayPreviewController({ preview } as never);

    await controller.preview({ userId: 'admin-from-gateway', headers: { 'x-trace-id': 'trace-replay-invalid' } } as never, {
      ...validRequest, topic: 'arbitrary.topic', toOccurredAt: '2026-08-22T10:00:01.000Z', limit: 101,
    }).then(() => expect.unreachable('expected an HttpException')).catch((error: unknown) => {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getResponse()).toMatchObject({ success: false, code: 400, trace_id: 'trace-replay-invalid' });
    });
    expect(preview).not.toHaveBeenCalled();
  });
});
