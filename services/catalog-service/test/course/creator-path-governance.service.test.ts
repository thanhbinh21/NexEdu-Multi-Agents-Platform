import { beforeEach, describe, expect, it, vi } from 'vitest';

const authMocks = vi.hoisted(() => ({
  checkCreatorMutationEligibility: vi.fn(),
  fetchInternalUsersBatch: vi.fn(),
}));
const notificationMocks = vi.hoisted(() => ({ enqueueCourseNotificationIntent: vi.fn() }));

vi.mock('../../src/infrastructure/clients/auth-client.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/infrastructure/clients/auth-client.js')>(),
  ...authMocks,
}));
vi.mock('../../src/infrastructure/messaging/notification-outbox/notification-outbox.js', () => notificationMocks);

import { CreatorPathGovernanceService } from '../../src/modules/creator-path/application/creator-path-governance.service.js';

const admin = { id: 'admin-1', role: 'ADMIN', traceId: 'trace-admin' };
const creator = { id: 'creator-1', role: 'CREATOR', traceId: 'trace-creator' };
const document = {
  schemaVersion: 2, learningMode: 'FREE', title: 'Lộ trình riêng', description: '', goal: '', targetAudience: '',
  prerequisites: [], estimatedHours: null,
  stages: [{ id: 'stage-1', title: 'Nền tảng', entries: [{ id: 'entry-1', kind: 'CONTENT', contentId: 'content-1', context: 'Học nội dung.' }] }],
};

function setup() {
  const path = {
    id: 'path-1', slug: 'lo-trinh-rieng', creatorId: creator.id, status: 'ARCHIVED',
    moderationStatus: 'VISIBLE', moderationVersion: 0, moderationReason: null, moderatedBy: null, moderatedAt: null,
    draftDocument: document, draftRevision: 5, publicSnapshot: document, publicRevision: 5,
    publicFingerprint: 'a'.repeat(64), publishedAt: new Date('2026-11-01T00:00:00.000Z'),
    archivedAt: new Date('2026-11-05T00:00:00.000Z'), updatedAt: new Date('2026-11-05T00:00:00.000Z'),
  };
  const publication = {
    id: 'publication-5', pathId: path.id, revision: 5, draftRevision: 5, fingerprint: path.publicFingerprint,
    snapshot: document, publishedBy: creator.id, publishedAt: path.publishedAt,
  };
  const thread = {
    id: 'thread-1', pathId: path.id, publicationId: publication.id, creatorId: creator.id, publicRevision: 5,
    publicFingerprint: path.publicFingerprint, subject: 'Vui lòng cập nhật', status: 'WAITING_CREATOR',
    createdBy: admin.id, createdAt: new Date('2026-11-17T00:00:00.000Z'), updatedAt: new Date('2026-11-17T00:00:00.000Z'),
  };
  const message = {
    id: 'message-1', threadId: thread.id, authorId: admin.id, authorRole: 'ADMIN', message: 'Vui lòng bổ sung nguồn.',
    reportUpdated: false, updatedPublicRevision: null, createdAt: thread.createdAt,
  };
  const tx: any = {
    creatorLearningPathCommand: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn() },
    creatorLearningPath: {
      findUnique: vi.fn().mockResolvedValue(path),
      findFirst: vi.fn().mockResolvedValue(path),
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      update: vi.fn(async ({ data }: any) => ({
        ...path, ...data, moderationVersion: path.moderationVersion + (data.moderationVersion?.increment ?? 0),
      })),
    },
    creatorLearningPathPublication: { findUnique: vi.fn().mockResolvedValue(publication), findFirst: vi.fn().mockResolvedValue(publication), findMany: vi.fn().mockResolvedValue([]) },
    creatorLearningPathModerationAction: { create: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
    creatorPathFeedbackThread: {
      create: vi.fn().mockResolvedValue(thread), findFirst: vi.fn().mockResolvedValue({ ...thread, path, publication, messages: [message] }),
      findUnique: vi.fn().mockResolvedValue({ ...thread, path, publication, messages: [message] }),
      findMany: vi.fn().mockResolvedValue([]), count: vi.fn().mockResolvedValue(0),
      update: vi.fn(async ({ data }: any) => ({ ...thread, ...data })),
    },
    creatorPathFeedbackMessage: { create: vi.fn().mockResolvedValue(message), findMany: vi.fn().mockResolvedValue([message]) },
    course: { findMany: vi.fn().mockResolvedValue([{ id: 'content-1', price: 0, instructorId: creator.id, creatorResourceKind: 'CONTENT', status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE', saleStatus: 'OPEN' }]) },
    $queryRaw: vi.fn().mockResolvedValue([{ id: path.id }]),
  };
  const prisma: any = { ...tx, $transaction: vi.fn(async (operation: (client: any) => Promise<unknown>) => operation(tx)) };
  const service = new CreatorPathGovernanceService(prisma);
  return { service, prisma, tx, path, publication, thread, message };
}

describe('Creator Path governance commands', () => {
  beforeEach(() => {
    authMocks.checkCreatorMutationEligibility.mockReset().mockResolvedValue({ allowed: true });
    authMocks.fetchInternalUsersBatch.mockReset().mockResolvedValue({ [creator.id]: { name: 'Creator One', avatar: null } });
    notificationMocks.enqueueCourseNotificationIntent.mockReset().mockResolvedValue(undefined);
  });

  it('hides a published path without changing Creator archive or lifecycle state', async () => {
    const { service, tx, path } = setup();
    await service.moderatePath(admin, path.id, {
      commandId: '11111111-1111-4111-8111-111111111111', expectedModerationVersion: 0, action: 'HIDE', reason: 'Cần cập nhật thông tin.',
    });

    expect(tx.creatorLearningPath.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: path.id },
      data: expect.objectContaining({ moderationStatus: 'HIDDEN', moderationVersion: { increment: 1 } }),
    }));
    const update = tx.creatorLearningPath.update.mock.calls[0][0];
    expect(update.data).not.toHaveProperty('status');
    expect(update.data).not.toHaveProperty('archivedAt');
    expect(tx.creatorLearningPathModerationAction.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ action: 'HIDE', fromStatus: 'VISIBLE', toStatus: 'HIDDEN', moderationVersion: 1 }),
    }));
  });

  it('pins an Admin feedback thread to an immutable publication and omits report text from notifications', async () => {
    const { service, tx, path, publication } = setup();
    const result = await service.createFeedbackThread(admin, path.id, {
      commandId: '22222222-2222-4222-8222-222222222222', expectedPublicRevision: publication.revision,
      subject: 'Vui lòng cập nhật', message: 'Vui lòng bổ sung nguồn cho phần này.',
    });

    expect(result).toMatchObject({ id: 'thread-1', status: 'WAITING_CREATOR', publicRevision: 5, publicFingerprint: path.publicFingerprint });
    expect(tx.creatorPathFeedbackThread.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ pathId: path.id, publicationId: publication.id, publicRevision: publication.revision, creatorId: creator.id }),
    }));
    expect(notificationMocks.enqueueCourseNotificationIntent).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      recipientUserId: creator.id, recipientRole: 'CREATOR', type: 'MODERATION_DECISION',
      body: expect.not.stringContaining('bổ sung nguồn'), metadata: expect.objectContaining({ threadId: 'thread-1' }),
    }));
  });

  it('returns no private thread to a different Creator', async () => {
    const { service, tx, path } = setup();
    tx.creatorPathFeedbackThread.findFirst.mockResolvedValue(null);
    const otherCreator = { id: 'creator-2', role: 'CREATOR', traceId: 'trace-other' };

    await expect(service.replyToFeedbackThread(otherCreator, path.id, 'thread-1', {
      commandId: '33333333-3333-4333-8333-333333333333', message: 'Đã cập nhật.', reportUpdated: true, updatedPublicRevision: 6,
    })).rejects.toMatchObject({ status: 404 });
    expect(tx.creatorPathFeedbackMessage.create).not.toHaveBeenCalled();
  });

  it('accepts revision zero when feedback targets the initial immutable publication', async () => {
    const { service, tx, path, publication } = setup();
    tx.creatorLearningPathPublication.findUnique.mockResolvedValue({ ...publication, revision: 0, draftRevision: 0 });

    await service.createFeedbackThread(admin, path.id, {
      commandId: '44444444-4444-4444-8444-444444444444', expectedPublicRevision: 0,
      subject: 'Góp ý bản đầu', message: 'Vui lòng bổ sung nguồn.',
    });

    expect(tx.creatorLearningPathPublication.findUnique).toHaveBeenCalledWith({
      where: { pathId_revision: { pathId: path.id, revision: 0 } },
    });
    expect(tx.creatorPathFeedbackThread.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ publicationId: publication.id, publicRevision: 0 }),
    }));
  });

  it('links Creator replies to the current Admin detail feedback tab without exposing private reply text', async () => {
    const { service, tx, path, thread } = setup();
    await service.replyToFeedbackThread(creator, path.id, thread.id, {
      commandId: '55555555-5555-4555-8555-555555555555', message: 'Nội dung phản hồi riêng tư.',
    });

    expect(tx.creatorPathFeedbackThread.update).toHaveBeenCalledWith({
      where: { id: thread.id }, data: { status: 'WAITING_ADMIN' },
    });
    expect(notificationMocks.enqueueCourseNotificationIntent).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      type: 'SUPPORT_CASE_UPDATED', body: expect.not.stringContaining('phản hồi riêng tư'),
      metadata: {
        route: `/admin/courses/creator-paths/${path.id}?tab=feedback&threadId=${thread.id}`,
        pathId: path.id, threadId: thread.id,
      },
    }));
  });
});
