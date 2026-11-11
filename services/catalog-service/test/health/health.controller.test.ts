import { describe, it, expect, vi } from 'vitest';
import { DrainTracker } from '@lms/nestjs-common';
import { HealthController } from '../../src/health/health.controller.js';

describe('HealthController (course-service)', () => {
  it('reports drain as unavailable without querying the owner database', async () => {
    const tracker = new DrainTracker(); await tracker.beginDrain();
    const prisma = { $queryRaw: vi.fn().mockResolvedValue([]) };
    const status = vi.fn();
    const result = await new HealthController(prisma as any, tracker).ready({ headers: {} } as any, { status } as any);
    expect(status).toHaveBeenCalledWith(503);
    expect(result).toMatchObject({ success: false, code: 503, data: { ready: false } });
    expect(result.message).not.toMatch(/database|ready|prisma/i);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });
  it('should return standard ApiResponse envelope for health check', () => {
    const controller = new HealthController();
    const req = {
      headers: {
        'x-trace-id': 'course-trace-456',
      },
    } as any;

    const response = controller.health(req);

    expect(response).toBeDefined();
    expect(response.success).toBe(true);
    expect(response.code).toBe(200);
    expect(response.message).toBe('OK');
    expect(response.data).toEqual({ service: 'course-service' });
    expect(response.trace_id).toBe('course-trace-456');
  });
});
