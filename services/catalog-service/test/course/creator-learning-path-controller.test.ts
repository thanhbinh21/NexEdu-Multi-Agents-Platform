import { describe, expect, it, vi } from 'vitest';
import { parseCreatorLearningPathDocument, validateCreatorLearningPathForSubmission } from '@lms/types';
import { CreatorLearningPathController } from '../../src/modules/creator-path/api/creator-learning-path.controller.js';
import type { CreatorLearningPathService } from '../../src/modules/creator-path/application/creator-learning-path.service.js';
import type { Request, Response } from '../../src/common/http.js';

const document = {
  title: 'Lộ trình kiểm thử', description: '', goal: '', targetAudience: '',
  prerequisites: [], estimatedHours: null, stages: [],
};

describe('Creator path validation responses', () => {
  it.each([
    ['INVALID_TEXT', () => parseCreatorLearningPathDocument({ ...document, title: 'ab' })],
    ['INVALID_ESTIMATE', () => parseCreatorLearningPathDocument({ ...document, estimatedHours: -1 })],
    ['PATH_CONTENT_REQUIRED', () => validateCreatorLearningPathForSubmission(document)],
  ])('returns a 400 envelope for %s instead of a service outage', async (code, validate) => {
    const service = { create: vi.fn(async () => validate()) };
    const controller = new CreatorLearningPathController(service as unknown as CreatorLearningPathService);
    const req = {
      headers: { 'x-user-id': 'creator', 'x-user-role': 'CREATOR', 'x-trace-id': 'validation-trace' },
      body: { commandId: '11111111-1111-4111-8111-111111111111', expectedRevision: 0, document },
    } as unknown as Request;
    const response = { status: vi.fn(), json: vi.fn() };
    response.status.mockReturnValue(response);

    await controller.create(req, response as unknown as Response);

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith({
      success: false, code: 400, data: null, trace_id: 'validation-trace',
      message: expect.stringContaining(code),
    });
  });

  it('keeps unexpected failures sanitized as service unavailable', async () => {
    const service = { create: vi.fn().mockRejectedValue(new Error('private database detail')) };
    const controller = new CreatorLearningPathController(service as unknown as CreatorLearningPathService);
    const req = { headers: {}, body: { commandId: 'command', expectedRevision: 0, document } } as unknown as Request;
    const response = { status: vi.fn(), json: vi.fn() };
    response.status.mockReturnValue(response);

    await controller.create(req, response as unknown as Response);

    expect(response.status).toHaveBeenCalledWith(503);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({
      success: false, code: 503, data: null, message: 'Creator path service is temporarily unavailable',
    }));
  });
});
