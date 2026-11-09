import { describe, it, expect } from 'vitest';
import { HealthController } from '../../src/health/health.controller.js';

describe('HealthController (course-service)', () => {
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
