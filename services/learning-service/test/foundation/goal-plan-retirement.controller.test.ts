import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FoundationController } from '../../src/modules/roadmap-knowledge/foundation/foundation.controller.js';

describe('legacy GoalPlan authoring route', () => {
  it('retires new selections without touching the historical GoalPlan owner', async () => {
    const prisma = { goalPlan: { create: vi.fn() } } as never;
    const controller = new FoundationController(prisma);
    const response = {
      statusCode: 0,
      body: null as unknown,
      status(code: number) { this.statusCode = code; return this; },
      json(body: unknown) { this.body = body; return this; },
    };

    await controller.createGoalPlan({ headers: { 'x-trace-id': 'trace-retired' }, body: { goalId: 'FOUNDATION' } } as never, response as never);

    expect(response.statusCode).toBe(410);
    expect(response.body).toEqual({ success: false, code: 410, message: 'LEGACY_AUTHORING_RETIRED', data: null, trace_id: 'trace-retired' });
    expect((prisma as any).goalPlan.create).not.toHaveBeenCalled();
  });
});
