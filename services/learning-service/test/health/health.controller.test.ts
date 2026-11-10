import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { HealthController } from '../../src/infrastructure/observability/health.controller.js';

describe('HealthController', () => {
  it('returns the shared ApiResponse shape and propagates trace id', () => {
    const controller = new HealthController({} as never);
    const req = { headers: { 'x-trace-id': 'trace-health-1' } } as unknown as Request;

    expect(controller.health(req)).toEqual({
      success: true,
      code: 200,
      message: 'OK',
      data: { service: 'learning-service' },
      trace_id: 'trace-health-1',
    });
  });

  it('reports database readiness separately from liveness', async () => {
    const controller = new HealthController({ $queryRaw: vi.fn().mockResolvedValue([{ ok: 1 }]) } as never);
    const response = { status: vi.fn().mockReturnThis() } as unknown as Response;
    const result = await controller.ready(reqWithTrace(), response);

    expect(response.status).toHaveBeenCalledWith(200);
    expect(result).toMatchObject({ success: true, data: { service: 'learning-service', ready: true } });
  });

  it('returns a non-ready response when the database check fails', async () => {
    const controller = new HealthController({ $queryRaw: vi.fn().mockRejectedValue(new Error('db unavailable')) } as never);
    const response = { status: vi.fn().mockReturnThis() } as unknown as Response;
    const result = await controller.ready(reqWithTrace(), response);

    expect(response.status).toHaveBeenCalledWith(503);
    expect(result).toMatchObject({ success: false, code: 503, data: { service: 'learning-service', ready: false } });
  });
});

function reqWithTrace(): Request {
  return { headers: { 'x-trace-id': 'trace-ready-1' } } as unknown as Request;
}
