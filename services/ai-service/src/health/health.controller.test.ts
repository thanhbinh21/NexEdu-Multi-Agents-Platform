import { describe, it, expect, vi } from 'vitest';
import { HealthController } from './health.controller';

describe('HealthController (ai-service)', () => {
  it('should return standard ApiResponse envelope for health check', () => {
    const controller = new HealthController();
    const req = {
      headers: {
        'x-trace-id': 'test-trace-id-123',
      },
    } as any;

    const response = controller.health(req);

    expect(response).toBeDefined();
    expect(response.success).toBe(true);
    expect(response.code).toBe(200);
    expect(response.message).toBe('OK');
    expect(response.data).toEqual({ service: 'ai-service' });
    expect(response.trace_id).toBe('test-trace-id-123');
  });
});
