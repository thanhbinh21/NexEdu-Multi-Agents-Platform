import { beforeEach, describe, expect, it, vi } from 'vitest';

const { ownerMetadataMock, purchaseManifestMock } = vi.hoisted(() => ({
  ownerMetadataMock: vi.fn(),
  purchaseManifestMock: vi.fn(),
}));

vi.mock('../../infrastructure/clients/course-client.js', () => ({
  getCreatorPathOwnerMetadata: ownerMetadataMock,
  getCreatorPathPurchaseManifest: purchaseManifestMock,
  getCourseVersionById: vi.fn(),
}));
vi.mock('../../infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(),
  getUsersBatch: vi.fn(),
}));
vi.mock('../../infrastructure/clients/notification-client.js', () => ({ sendCreatorLearningReminder: vi.fn() }));
vi.mock('@lms/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import { CreatorLearnersController } from './creator-learners.controller.js';
import type { Request } from '../../common/http.js';

const pathId = '11111111-1111-4111-8111-111111111111';
const creatorId = 'creator-owner';

function request(query: Record<string, unknown>): Request {
  return {
    headers: { 'x-user-id': creatorId, 'x-user-role': 'CREATOR', 'x-trace-id': 'owner-learners-test' },
    user: { userId: creatorId, userRole: 'CREATOR' },
    params: {}, query, method: 'GET', url: '/api/creator/learners',
  };
}

function createController() {
  const registrations = vi.fn().mockResolvedValue([]);
  const controller = new CreatorLearnersController({ creatorPathEnrollmentManifest: { findMany: registrations } } as never);
  return { controller, registrations };
}

describe('Creator learner path authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists learners for an owned hidden published path without requiring purchase availability', async () => {
    ownerMetadataMock.mockResolvedValueOnce({ pathId, creatorId });
    const { controller, registrations } = createController();

    const result = await controller.listCreatorLearners(request({ pathId }));

    expect(result).toMatchObject({ success: true, code: 200, data: { learners: [] } });
    expect(ownerMetadataMock).toHaveBeenCalledWith(pathId, creatorId, 'CREATOR', { throwOnUnavailable: true });
    expect(purchaseManifestMock).not.toHaveBeenCalled();
    expect(registrations).toHaveBeenCalledWith(expect.objectContaining({ where: { pathId: { in: [pathId] } } }));
  });

  it('denies learner reads when the owner metadata belongs to another Creator', async () => {
    ownerMetadataMock.mockResolvedValueOnce({ pathId, creatorId: 'different-creator' });
    const { controller, registrations } = createController();

    const result = await controller.listCreatorLearners(request({ pathId }));

    expect(result).toMatchObject({ success: false, code: 404, data: null });
    expect(registrations).not.toHaveBeenCalled();
  });
});
