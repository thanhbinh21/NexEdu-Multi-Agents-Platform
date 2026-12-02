import { ServiceUnavailableException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fetchMediaReadinessMock, checkEligibilityMock, loggerWarnMock } = vi.hoisted(() => ({
  fetchMediaReadinessMock: vi.fn(),
  checkEligibilityMock: vi.fn(),
  loggerWarnMock: vi.fn(),
}));

vi.mock('../../../infrastructure/clients/media-client.js', () => ({
  fetchInternalMediaReadiness: fetchMediaReadinessMock,
}));
vi.mock('../../../infrastructure/clients/auth-client.js', () => ({
  fetchInternalUsersBatch: vi.fn(),
  fetchPublicCreators: vi.fn(),
  checkCreatorMutationEligibility: checkEligibilityMock,
  resolveCreatorAvatar: vi.fn(),
}));
vi.mock('@lms/logger', () => ({ logger: { warn: loggerWarnMock } }));

import { CreatorLearningPathService } from './creator-learning-path.service.js';

const actor = { id: 'creator-1', role: 'CREATOR', traceId: 'owner-list-trace' };
const thumbnailUrl = 'https://media.example.test/creator-path/cover.png';

function ownerPath(id: string, title: string) {
  return {
    id,
    slug: `${id}-slug`,
    creatorId: actor.id,
    status: 'DRAFT',
    draftDocument: { schemaVersion: 2, title, thumbnailMediaId: `media-${id}` },
    draftRevision: 7,
    publicSnapshot: null,
    publicRevision: null,
    publicFingerprint: null,
    publishedAt: null,
    archivedAt: null,
    qaEnabled: null,
    qaConfigurationRevision: 0,
    updatedAt: new Date('2026-12-02T00:00:00.000Z'),
    submissions: [],
  };
}

function createService(records: ReturnType<typeof ownerPath>[]) {
  const findMany = vi.fn().mockResolvedValue(records);
  const findFirst = vi.fn().mockResolvedValue(records[0] ?? null);
  const update = vi.fn();
  const service = new CreatorLearningPathService({
    creatorLearningPath: { findMany, findFirst, update },
  } as never, {} as never);
  return { service, findMany, findFirst, update };
}

function readyThumbnail(id: string) {
  return {
    id: `media-${id}`,
    type: 'IMAGE',
    status: 'PROCESSED',
    courseId: null,
    lessonId: null,
    creatorPathId: id,
    uploaderId: actor.id,
    accessClass: 'PUBLIC_CATALOG',
    url: thumbnailUrl,
  };
}

describe('Creator Path owner thumbnail reads', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkEligibilityMock.mockResolvedValue({ allowed: true });
  });

  it('keeps owner rows visible when optional thumbnail readiness is unavailable', async () => {
    const records = [ownerPath('path-1', 'Lộ trình JavaScript'), ownerPath('path-2', 'Lộ trình React')];
    const { service, update } = createService(records);
    fetchMediaReadinessMock.mockRejectedValueOnce(new ServiceUnavailableException('Media readiness cannot be verified'));

    const result = await service.listOwner(actor);

    expect(result.map(({ id, document, draftRevision, thumbnailUrl: url }) => ({ id, title: document.title, draftRevision, thumbnailUrl: url }))).toEqual([
      { id: 'path-1', title: 'Lộ trình JavaScript', draftRevision: 7, thumbnailUrl: null },
      { id: 'path-2', title: 'Lộ trình React', draftRevision: 7, thumbnailUrl: null },
    ]);
    expect(update).not.toHaveBeenCalled();
    expect(loggerWarnMock).toHaveBeenCalledWith(
      { errorCode: 'CREATOR_PATH_OWNER_THUMBNAIL_READINESS_UNAVAILABLE', traceId: actor.traceId, pathCount: 2, mediaCount: 2 },
      'Optional Creator Path thumbnails unavailable',
    );
  });

  it('keeps a single owner draft readable during a thumbnail outage', async () => {
    const record = ownerPath('path-1', 'Bản nháp Creator');
    const { service, update } = createService([record]);
    fetchMediaReadinessMock.mockRejectedValueOnce(new ServiceUnavailableException('Media readiness cannot be verified'));

    const result = await service.getOwner(actor, record.id);

    expect({ id: result.id, title: result.document.title, revision: result.draftRevision, thumbnailUrl: result.thumbnailUrl }).toEqual({
      id: 'path-1', title: 'Bản nháp Creator', revision: 7, thumbnailUrl: null,
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('continues to return a ready public image thumbnail', async () => {
    const record = ownerPath('path-1', 'Lộ trình có ảnh');
    const { service } = createService([record]);
    fetchMediaReadinessMock.mockResolvedValueOnce(new Map([[`media-${record.id}`, readyThumbnail(record.id)]]));

    const result = await service.getOwner(actor, record.id);

    expect(result.thumbnailUrl).toBe(thumbnailUrl);
  });
});
