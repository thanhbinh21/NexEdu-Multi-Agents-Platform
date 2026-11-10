import { describe, expect, it, vi } from 'vitest';
import { InternalController } from '../../src/internal/internal.controller.js';

vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

describe('InternalController DLQ replay responses', () => {
  it('returns a safe Vietnamese message for unsupported owner or topic', async () => {
    const controller = new InternalController({} as never, {} as never, undefined as never, undefined as never, undefined as never, undefined as never);
    const response = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };

    await controller.replayDlqEvent({
      headers: { 'x-trace-id': 'trace-dlq' },
      body: { consumerId: 'unknown-owner', topic: 'learning.enrollment.created' },
    } as never, response as never);

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith({
      success: false,
      code: 400,
      message: 'Yêu cầu phát lại sự kiện chưa hợp lệ. Vui lòng kiểm tra thông tin yêu cầu và thử lại.',
      data: null,
      trace_id: 'trace-dlq',
    });
  });

  it('returns a safe Vietnamese message when event replay fails', async () => {
    const controller = new InternalController({} as never, {} as never, undefined as never, undefined as never, undefined as never, undefined as never);
    const response = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };

    await controller.replayDlqEvent({
      headers: { 'x-trace-id': 'trace-dlq' },
      body: { consumerId: 'course-service.enrollment-count', topic: 'learning.enrollment.created', event: {} },
    } as never, response as never);

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith({
      success: false,
      code: 500,
      message: 'Không thể phát lại sự kiện lúc này. Vui lòng thử lại sau.',
      data: null,
      trace_id: 'trace-dlq',
    });
  });

  it('keeps the successful replay response in the same envelope', async () => {
    const prisma = {
      $transaction: vi.fn().mockResolvedValue([]),
      enrollmentSignal: { create: vi.fn().mockResolvedValue({}) },
      course: { update: vi.fn().mockResolvedValue({}) },
    };
    const controller = new InternalController(prisma as never, {} as never, undefined as never, undefined as never, undefined as never, undefined as never);
    const response = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };

    await controller.replayDlqEvent({
      headers: { 'x-trace-id': 'trace-dlq' },
      body: {
        consumerId: 'course-service.enrollment-count',
        topic: 'learning.enrollment.created',
        event: {
          event_id: 'event-dlq',
          event_type: 'learning.enrollment.created',
          timestamp: '2026-05-23T00:00:05.000Z',
          trace_id: 'trace-dlq',
          data: {
            order_id: 'order-dlq',
            user_id: 'user-dlq',
            course_id: '22222222-2222-4222-8222-222222222222',
            course_version_id: '33333333-3333-4333-8333-333333333333',
            enrolled_at: '2026-05-23T00:00:05.000Z',
          },
        },
      },
    } as never, response as never);

    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith({
      success: true,
      code: 200,
      message: 'Đã phát lại sự kiện thành công.',
      data: { replayed: true },
      trace_id: 'trace-dlq',
    });
  });
});
