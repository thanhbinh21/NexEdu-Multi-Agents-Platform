import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from '../../src/common/http.js';
import { KnowledgeLearningController } from '../../src/modules/roadmap-knowledge/knowledge/knowledge-learning.controller.js';

describe('KnowledgeLearningController legacy authoring', () => {
  it('retires new path creation while returning the standard API envelope', async () => {
    const service = { createPath: vi.fn() };
    const controller = new KnowledgeLearningController(service as never);
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
    } as unknown as Response;

    await controller.createPath(
      { headers: { 'x-trace-id': 'trace-1', 'x-user-id': 'learner-1' }, body: {} } as Request,
      response,
    );

    expect(response.status).toHaveBeenCalledWith(410);
    expect(response.json).toHaveBeenCalledWith({
      success: false,
      code: 410,
      message: 'LEGACY_AUTHORING_RETIRED',
      data: null,
      trace_id: 'trace-1',
    });
    expect(service.createPath).not.toHaveBeenCalled();
  });
});
