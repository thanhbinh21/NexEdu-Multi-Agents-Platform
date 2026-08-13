import { describe, expect, it } from 'vitest';
import type { Request } from 'express';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  it('returns the shared ApiResponse shape and propagates trace id', () => {
    const controller = new HealthController();
    const req = { headers: { 'x-trace-id': 'trace-health-community' } } as unknown as Request;

    expect(controller.health(req)).toEqual({
      success: true,
      code: 200,
      message: 'OK',
      data: { service: 'community-service' },
      trace_id: 'trace-health-community',
    });
  });
});
