import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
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

describe('Creator path owner metadata internal route', () => {
  const pathId = '11111111-1111-4111-8111-111111111111';
  const creatorId = 'creator-owner';

  function createRequest(actorRole = 'CREATOR'): Request {
    return {
      headers: { 'x-actor-id': creatorId, 'x-actor-role': actorRole, 'x-trace-id': 'owner-metadata-trace' },
      params: { pathId }, query: {}, method: 'GET', url: `/internal/creator-learning-paths/${pathId}/owner-metadata`,
    } as unknown as Request;
  }

  function createResponse() {
    const response = { status: vi.fn(), json: vi.fn() };
    response.status.mockReturnValue(response);
    return response;
  }

  it('passes the forwarded Creator identity to the owner-scoped lookup', async () => {
    const getOwnerPathMetadata = vi.fn().mockResolvedValue({ pathId, creatorId });
    const controller = new CreatorLearningPathController({ getOwnerPathMetadata } as unknown as CreatorLearningPathService, {} as never);
    const response = createResponse();

    await controller.getOwnerPathMetadata(pathId, createRequest(), response as unknown as Response);

    expect(getOwnerPathMetadata).toHaveBeenCalledWith(pathId, creatorId);
    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, code: 200, data: { pathId, creatorId } }));
  });

  it('rejects invalid path IDs and non-Creator actors before lookup', async () => {
    const getOwnerPathMetadata = vi.fn();
    const controller = new CreatorLearningPathController({ getOwnerPathMetadata } as unknown as CreatorLearningPathService, {} as never);
    const response = createResponse();

    await expect(controller.getOwnerPathMetadata('not-a-uuid', createRequest(), response as unknown as Response))
      .rejects.toBeInstanceOf(BadRequestException);
    await expect(controller.getOwnerPathMetadata(pathId, createRequest('STUDENT'), response as unknown as Response))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(getOwnerPathMetadata).not.toHaveBeenCalled();
  });
});
