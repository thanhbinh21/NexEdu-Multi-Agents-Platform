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

  it('falls back to first owned Content video thumbnail on listOwner when explicit cover is absent, ignoring cross-owner assets', async () => {
    const withVideo = {
      ...ownerPath('path-video', 'Lộ trình video'),
      draftDocument: {
        schemaVersion: 2,
        title: 'Lộ trình video',
        stages: [{ id: 's1', title: 'S1', entries: [{ id: 'e1', kind: 'CONTENT', contentId: 'content-1', context: 'ctx' }] }],
      },
    };
    const crossOwner = {
      ...ownerPath('path-foreign', 'Lộ trình chéo quyền'),
      draftDocument: {
        schemaVersion: 2,
        title: 'Lộ trình chéo quyền',
        stages: [{ id: 's2', title: 'S2', entries: [{ id: 'e2', kind: 'CONTENT', contentId: 'content-2', context: 'ctx' }] }],
      },
    };
    const muxThumb = 'https://image.mux.com/playback_1/thumbnail.jpg?token=signed';
    const courseFindMany = vi.fn().mockResolvedValue([
      {
        id: 'content-1',
        instructorId: actor.id,
        thumbnail: null,
        authoringDraft: { creatorContentDocument: { lesson: { format: 'VIDEO', source: { kind: 'MEDIA', mediaAssetId: 'video-1' } } } },
        chapters: [],
      },
      {
        id: 'content-2',
        instructorId: 'other-creator',
        thumbnail: null,
        authoringDraft: { creatorContentDocument: { lesson: { format: 'VIDEO', source: { kind: 'MEDIA', mediaAssetId: 'video-2' } } } },
        chapters: [],
      },
    ]);
    const service = new CreatorLearningPathService({
      creatorLearningPath: { findMany: vi.fn().mockResolvedValue([withVideo, crossOwner]), findFirst: vi.fn(), update: vi.fn() },
      course: { findMany: courseFindMany },
    } as never, {} as never);
    fetchMediaReadinessMock.mockResolvedValueOnce(new Map([
      ['video-1', { id: 'video-1', type: 'VIDEO', status: 'PROCESSED', courseId: 'content-1', lessonId: 'l1', uploaderId: actor.id, thumbnailUrl: muxThumb }],
      ['video-2', { id: 'video-2', type: 'VIDEO', status: 'PROCESSED', courseId: 'content-2', lessonId: 'l2', uploaderId: 'other-creator', thumbnailUrl: 'https://image.mux.com/foreign/thumbnail.jpg?token=x' }],
    ]));

    const result = await service.listOwner(actor);

    expect(result.find((row) => row.id === 'path-video')?.thumbnailUrl).toBe(muxThumb);
    expect(result.find((row) => row.id === 'path-foreign')?.thumbnailUrl).toBeNull();
  });

  it('resolves Mux, YouTube, and cover thumbnails on listReferences and degrades gracefully on media 503', async () => {
    const courseFindMany = vi.fn()
      .mockResolvedValueOnce([{ id: 'course-1', title: 'Course 1', slug: 'course-1', price: 0, thumbnail: 'https://cdn.example.test/course.jpg' }])
      .mockResolvedValueOnce([
        {
          id: 'content-mux', title: 'Mux Lesson', slug: 'mux', price: 0, thumbnail: null, versions: [{ id: 'v1' }],
          authoringDraft: { creatorContentDocument: { lesson: { format: 'VIDEO', source: { kind: 'MEDIA', mediaAssetId: 'video-mux' } } } },
          chapters: [],
        },
        {
          id: 'content-yt', title: 'YT Lesson', slug: 'yt', price: 0, thumbnail: null, versions: [],
          authoringDraft: { creatorContentDocument: { lesson: { format: 'VIDEO', source: { kind: 'YOUTUBE', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' } } } },
          chapters: [],
        },
        {
          id: 'content-art', title: 'Article Lesson', slug: 'art', price: 0, thumbnail: 'https://cdn.example.test/art.webp', versions: [],
          authoringDraft: { creatorContentDocument: { lesson: { format: 'ARTICLE' } } },
          chapters: [],
        },
      ]);
    const roadmaps = { listPublicItemReferences: vi.fn().mockResolvedValue([]) };
    const service = new CreatorLearningPathService({
      creatorLearningPath: { findMany: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
      course: { findMany: courseFindMany },
    } as never, roadmaps as never);
    fetchMediaReadinessMock.mockRejectedValueOnce(new ServiceUnavailableException('down'));

    const refs = await service.listReferences(actor);

    expect(refs.courses[0].thumbnailUrl).toBe('https://cdn.example.test/course.jpg');
    expect(refs.contents).toEqual([
      { id: 'content-mux', title: 'Mux Lesson', slug: 'mux', price: 0, courseVersionId: 'v1', thumbnailUrl: null, contentFormat: 'VIDEO' },
      { id: 'content-yt', title: 'YT Lesson', slug: 'yt', price: 0, courseVersionId: null, thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg', contentFormat: 'VIDEO' },
      { id: 'content-art', title: 'Article Lesson', slug: 'art', price: 0, courseVersionId: null, thumbnailUrl: 'https://cdn.example.test/art.webp', contentFormat: 'ARTICLE' },
    ]);
  });
});
