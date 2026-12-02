import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';

const { fetchWithTimeoutMock, internalHeadersMock, loggerWarnMock } = vi.hoisted(() => ({
  fetchWithTimeoutMock: vi.fn(),
  internalHeadersMock: vi.fn(),
  loggerWarnMock: vi.fn(),
}));

vi.mock('./http.js', () => ({ fetchWithTimeout: fetchWithTimeoutMock }));
vi.mock('@lms/nestjs-common', () => ({ internalHeaders: internalHeadersMock }));
vi.mock('@lms/logger', () => ({ logger: { warn: loggerWarnMock } }));

import { getCreatorPathOwnerMetadata } from './course-client.js';

const pathId = '11111111-1111-4111-8111-111111111111';
const creatorId = 'creator-owner';

describe('Creator Path owner metadata client', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    internalHeadersMock.mockReturnValue({ 'x-internal-call': 'learning-service' });
  });

  it('forwards Creator identity and rejects a mismatched response path', async () => {
    fetchWithTimeoutMock.mockResolvedValueOnce({
      status: 200,
      ok: true,
      json: async () => ({ success: true, code: 200, data: { pathId: '22222222-2222-4222-8222-222222222222', creatorId } }),
    });

    await expect(getCreatorPathOwnerMetadata(pathId, creatorId, 'CREATOR', { throwOnUnavailable: true }))
      .rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(fetchWithTimeoutMock).toHaveBeenCalledWith(
      expect.stringContaining(`/internal/creator-learning-paths/${pathId}/owner-metadata`),
      expect.objectContaining({
        headers: expect.objectContaining({ 'x-actor-id': creatorId, 'x-actor-role': 'CREATOR' }),
      }),
    );
  });

  it('fails closed when the not-found envelope status does not match', async () => {
    fetchWithTimeoutMock.mockResolvedValueOnce({
      status: 404,
      ok: false,
      json: async () => ({ success: false, code: 403, data: null }),
    });

    await expect(getCreatorPathOwnerMetadata(pathId, creatorId, 'CREATOR', { throwOnUnavailable: true }))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
