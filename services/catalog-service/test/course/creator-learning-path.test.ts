import { beforeEach, describe, expect, it, vi } from 'vitest';
import crypto from 'node:crypto';

const auth = vi.hoisted(() => ({
  checkCreatorMutationEligibility: vi.fn(),
  fetchInternalUsersBatch: vi.fn(),
  fetchPublicCreators: vi.fn(),
}));

vi.mock('../../src/infrastructure/clients/auth-client.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/infrastructure/clients/auth-client.js')>(),
  ...auth,
}));

const versions = vi.hoisted(() => ({ preflight: vi.fn().mockResolvedValue({ sourceFingerprint: 'ready', draftRevision: 0 }), publish: vi.fn() }));
vi.mock('../../src/modules/course/application/course-version.service.js', () => ({
  CourseVersionService: class { preflight = versions.preflight; publish = versions.publish; },
}));

import { CreatorLearningPathService, creatorContentPartialMissingFields } from '../../src/modules/creator-path/application/creator-learning-path.service.js';

const actor = { id: 'creator-current', role: 'CREATOR', traceId: 'trace-1' };
const emptyDocument = {
  title: 'Lộ trình cơ bản', description: '', goal: '', targetAudience: '',
  prerequisites: [], estimatedHours: null, stages: [],
};
const createInput = {
  commandId: '11111111-1111-4111-8111-111111111111', expectedRevision: 0, document: emptyDocument,
};

function setup() {
  const receipts = new Map<string, any>();
  const path = {
    id: 'path-1', slug: 'lo-trinh-co-ban-path-1', creatorId: actor.id, status: 'DRAFT',
    moderationStatus: 'VISIBLE', moderationVersion: 0, moderationReason: null, moderatedBy: null, moderatedAt: null,
    draftDocument: emptyDocument, draftRevision: 0, publicSnapshot: null, publicRevision: null,
    publicFingerprint: null, publishedAt: null, archivedAt: null, updatedAt: new Date('2026-10-21T00:00:00.000Z'),
  };
  const commandFindUnique = vi.fn(async ({ where }: any) => receipts.get(`${where.actorId_commandId.actorId}:${where.actorId_commandId.commandId}`) ?? null);
  const commandCreate = vi.fn(async ({ data }: any) => {
    receipts.set(`${data.actorId}:${data.commandId}`, { ...data });
    return data;
  });
  const tx: any = {
    creatorLearningPathCommand: { findUnique: commandFindUnique, create: commandCreate },
    creatorLearningPath: {
      create: vi.fn(async ({ data }: any) => ({ ...path, ...data, updatedAt: new Date('2026-10-21T00:00:00.000Z') })),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    creatorLearningPathSubmission: { updateMany: vi.fn(), create: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
    creatorLearningPathPublication: { create: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn() },
    creatorLearningPathAudit: { create: vi.fn() },
    $queryRaw: vi.fn().mockResolvedValue([{ id: path.id }]),
  };
  const prisma: any = {
    ...tx,
    creatorLearningPathCommand: { findUnique: commandFindUnique, create: commandCreate },
    creatorLearningPath: {
      ...tx.creatorLearningPath,
      findMany: vi.fn().mockResolvedValue([]),
    },
    course: { findMany: vi.fn().mockResolvedValue([]) },
    instructorProfile: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn().mockResolvedValue(null) },
    courseVersion: { findMany: vi.fn().mockResolvedValue([]) },
    $transaction: vi.fn(async (callback: (value: any) => Promise<unknown>) => callback(tx)),
  };
  const roadmaps = { getPublicItemReference: vi.fn().mockResolvedValue({ title: 'HTML', href: '/roadmaps/web/items/web.html' }) };
  return { service: new CreatorLearningPathService(prisma, roadmaps as any), prisma, tx, path, receipts };
}

describe('Creator learning path owner API service', () => {
  beforeEach(() => {
    auth.checkCreatorMutationEligibility.mockReset().mockResolvedValue({ allowed: true });
    auth.fetchInternalUsersBatch.mockReset().mockResolvedValue({});
    auth.fetchPublicCreators.mockReset().mockResolvedValue({ available: true, creatorIds: [] });
    versions.preflight.mockReset().mockResolvedValue({ sourceFingerprint: 'ready', draftRevision: 0 });
    versions.publish.mockReset().mockResolvedValue({ id: 'published-content-version' });
  });

  it('loads only the current creator’s pending feedback summaries in the owner list', async () => {
    const { service, prisma, path } = setup();
    const summary = { id: 'thread', subject: 'Question', updatedAt: new Date() };
    prisma.creatorLearningPath.findMany.mockResolvedValue([{ ...path, feedbackThreads: [summary] }]);
    expect(await service.listOwner(actor)).toMatchObject([{ pendingFeedback: [summary] }]);
    expect(prisma.creatorLearningPath.findMany).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({ feedbackThreads: {
        where: { creatorId: actor.id, status: 'WAITING_CREATOR' },
        select: { id: true, subject: true, updatedAt: true },
      } }),
    }));
  });

  it('creates using the authenticated Creator identity and replays the same create command without duplication', async () => {
    const { service, prisma } = setup();
    const first = await service.create(actor, createInput);
    const replay = await service.create(actor, createInput);

    expect(first).toMatchObject({ creatorId: actor.id, draftRevision: 0, replayed: false });
    expect(replay).toMatchObject({ id: first.id, creatorId: actor.id, replayed: true });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('fails closed when the current Creator credential is not eligible', async () => {
    const { service, prisma } = setup();
    auth.checkCreatorMutationEligibility.mockResolvedValue({ allowed: false, statusCode: 403, message: 'Credential is revoked' });

    await expect(service.create(actor, createInput)).rejects.toMatchObject({ status: 403 });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.creatorLearningPath.create).not.toHaveBeenCalled();
  });

  it('rejects tombstoned Content when validating a new path composition', async () => {
    const { service, prisma } = setup();
    const draftDocument = {
      stages: [{ entries: [{ kind: 'CONTENT', contentId: 'deleted-content' }] }],
    };

    await expect((service as any).validateReferences(actor.id, draftDocument)).rejects.toMatchObject({ status: 400 });
    expect(prisma.course.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ creatorDeletedAt: null, id: { in: ['deleted-content'] } }),
    }));
  });

  it('reports the required Content fields missing from a partial draft', () => {
    expect(creatorContentPartialMissingFields({ values: {
      title: 'Hi', description: 'short', format: 'ARTICLE', articleSource: 'TEXT', body: '', attachments: [],
    }, practices: [] })).toEqual(['title', 'description', 'mainContent']);
  });

  it('rejects duplicate Content references when validating a Path composition', async () => {
    const { service, prisma } = setup();
    const contentId = '11111111-1111-4111-8111-111111111111';
    prisma.course.findMany.mockResolvedValue([{ id: contentId }]);

    await expect((service as any).validateReferences(actor.id, {
      stages: [{ entries: [
        { kind: 'CONTENT', contentId },
        { kind: 'CONTENT', contentId },
      ] }],
    })).rejects.toMatchObject({ status: 400, message: expect.stringContaining('CONTENT_REFERENCE_DUPLICATE') });
  });

  it('keeps another Creator from reading a private draft', async () => {
    const { service, prisma } = setup();
    prisma.creatorLearningPath.findFirst.mockResolvedValue(null);

    await expect(service.getOwner(actor, 'private-path')).rejects.toMatchObject({ status: 404 });
    expect(prisma.creatorLearningPath.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'private-path', creatorId: actor.id, status: { not: 'DELETED' } } }));
  });

  it('returns 409 for a stale expected revision and does not write', async () => {
    const { service, tx } = setup();
    tx.creatorLearningPath.findFirst.mockResolvedValue({ ...setup().path, draftRevision: 4 });

    await expect(service.save(actor, 'path-1', {
      commandId: '22222222-2222-4222-8222-222222222222', expectedRevision: 3, document: emptyDocument,
    })).rejects.toMatchObject({ status: 409 });
    expect(tx.creatorLearningPath.update).not.toHaveBeenCalled();
  });

  it('saves and reads a multiline Path description without changing its whitespace', async () => {
    const { service, prisma, tx, path } = setup();
    const description = '\t  Bạn sẽ nhận được gì?\r\n- Viết API an toàn\n- Giữ nguyên dữ liệu  \t';
    const document = { ...emptyDocument, description };
    prisma.creatorLearningPath.findFirst.mockResolvedValue(path);
    tx.creatorLearningPath.findFirst.mockResolvedValue(path);
    tx.creatorLearningPath.update.mockImplementation(async ({ data }: any) => ({
      ...path, draftDocument: data.draftDocument, draftRevision: path.draftRevision + 1, status: 'DRAFT',
    }));

    const result = await service.save(actor, path.id, {
      commandId: '33333333-3333-4333-8333-333333333333', expectedRevision: 0, document,
    });

    expect(result.document.description).toBe(description);
    expect(tx.creatorLearningPath.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ draftDocument: expect.objectContaining({ description }) }),
    }));
  });

  it('only accepts currently published Courses owned by the authenticated Creator', async () => {
    const { service, prisma } = setup();
    const document = {
      ...emptyDocument,
      stages: [{ id: 'stage-one', title: 'Nền tảng', entries: [{ id: 'entry-course', kind: 'COURSE', courseId: '11111111-1111-4111-8111-111111111111', context: 'Học khóa này' }] }],
    };
    prisma.course.findMany.mockResolvedValue([]);

    await expect(service.create(actor, { ...createInput, document })).rejects.toMatchObject({ status: 400 });
    expect(prisma.course.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ instructorId: actor.id, status: 'PUBLISHED' }),
    }));
  });

  it('composes a new Path with only the authenticated Creator Content', async () => {
    const { service, prisma } = setup();
    const contentId = '11111111-1111-4111-8111-111111111111';
    const learningOutcomes = ['Thiết kế luồng API an toàn', 'Đánh giá retry và idempotency'];
    prisma.course.findMany.mockResolvedValue([{ id: contentId }]);
    const document = {
      schemaVersion: 2,
      title: 'Lộ trình Content', description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null,
      learningOutcomes,
      stages: [{ id: 'stage-content', title: 'Cơ bản', entries: [{ id: 'entry-content', kind: 'CONTENT', contentId, context: 'Học bài nền tảng.' }] }],
    };

    const result = await service.create(actor, { ...createInput, document });

    expect(result.document).toMatchObject({ schemaVersion: 2, learningOutcomes });
    expect(prisma.course.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: { in: [contentId] }, creatorResourceKind: 'CONTENT', instructorId: actor.id }),
    }));
  });

  it.each([
    { label: 'another Creator', instructorId: 'creator-other', status: 'PUBLISHED', discoveryStatus: 'VISIBLE' },
    { label: 'hidden', instructorId: actor.id, status: 'PUBLISHED', discoveryStatus: 'HIDDEN' },
  ])('rejects $label Content when adding it to a new Path', async (candidate) => {
    const { service, prisma } = setup();
    const contentId = '11111111-1111-4111-8111-111111111111';
    const document = {
      schemaVersion: 2,
      title: 'Lá»™ trÃ¬nh Content', description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null,
      stages: [{ id: 'stage-content', title: 'CÆ¡ báº£n', entries: [{ id: 'entry-content', kind: 'CONTENT', contentId, context: 'Há»c bÃ i ná»n táº£ng.' }] }],
    };
    prisma.course.findMany.mockImplementation(async ({ where }: any) => {
      const matches = where.id.in.includes(contentId)
        && candidate.instructorId === where.instructorId
        && where.status.in.includes(candidate.status)
        && candidate.discoveryStatus === where.discoveryStatus
        && where.creatorResourceKind === 'CONTENT';
      return matches ? [{ id: contentId }] : [];
    });

    await expect(service.create(actor, { ...createInput, document })).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining('CONTENT_REFERENCE_INVALID'),
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.course.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ instructorId: actor.id, status: { in: ['DRAFT', 'PUBLISHED'] }, discoveryStatus: 'VISIBLE', creatorResourceKind: 'CONTENT' }),
    }));
  });

  it('returns a fixed Path offer and the first Content as a compatibility trial for a legacy publication', async () => {
    const { service, prisma, path } = setup();
    const contentId = '11111111-1111-4111-8111-111111111111';
    const courseVersionId = '22222222-2222-4222-8222-222222222222';
    prisma.creatorLearningPath.findFirst.mockResolvedValue({
      ...path, status: 'PUBLISHED', publicRevision: 3, publicFingerprint: 'public-fingerprint',
      publishedAt: new Date('2026-10-20T00:00:00.000Z'),
      publicSnapshot: {
        schemaVersion: 2, title: 'Lộ trình Content', description: '', goal: '', targetAudience: '',
        prerequisites: [], estimatedHours: null,
        stages: [{ id: 'stage-content', title: 'Cơ bản', entries: [{ id: 'entry-content', kind: 'CONTENT', contentId, context: 'Học bài nền tảng.' }] }],
      },
    });
    prisma.course.findMany.mockResolvedValue([{
      id: contentId, title: 'HTTP nền tảng', slug: 'http-nen-tang', price: 49_000,
      status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE', saleStatus: 'OPEN',
      creatorResourceKind: 'CONTENT', instructorId: path.creatorId,
      versions: [{ id: courseVersionId, title: 'HTTP nền tảng v1', creatorContentDocument: {
        title: 'HTTP nền tảng', description: 'Một bài học.', priceVnd: 49_000,
        lesson: { stableLessonKey: 'lesson:http-basics', title: 'HTTP', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Requests and responses.' } },
        practice: [],
      } }],
    }]);

    const manifest = await service.getPurchaseManifest(path.id);

    expect(manifest).toMatchObject({
      pathId: path.id, pathRevision: 3, pathFingerprint: 'public-fingerprint',
      pricingModel: 'PATH_FIXED', priceVnd: 49_000, trialContentId: contentId,
      contents: [{ contentId, courseVersionId, available: true }],
    });
    expect(manifest.contents[0]).not.toHaveProperty('priceVnd');
    expect(prisma.creatorLearningPath.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ moderationStatus: 'VISIBLE' }),
    }));
  });

  it('uses the published Path price and explicit trial selection instead of Content prices', async () => {
    const { service, prisma, path } = setup();
    const contentId = '11111111-1111-4111-8111-111111111111';
    const trialContentId = '33333333-3333-4333-8333-333333333333';
    const courseVersionId = '22222222-2222-4222-8222-222222222222';
    const trialVersionId = '44444444-4444-4444-8444-444444444444';
    prisma.creatorLearningPath.findFirst.mockResolvedValue({
      ...path, status: 'PUBLISHED', publicRevision: 3, publicFingerprint: 'fixed-path-fingerprint',
      publishedAt: new Date('2026-10-20T00:00:00.000Z'),
      publicSnapshot: {
        schemaVersion: 2, pricingModel: 'PATH_FIXED', priceVnd: 125_000, trialContentId,
        title: 'Lộ trình Content', description: '', goal: '', targetAudience: '',
        prerequisites: [], estimatedHours: null,
        stages: [{ id: 'stage-content', title: 'Cơ bản', entries: [
          { id: 'entry-content', kind: 'CONTENT', contentId, context: 'Học bài nền tảng.' },
          { id: 'entry-trial', kind: 'CONTENT', contentId: trialContentId, context: 'Học thử bài này.' },
        ] }],
      },
    });
    prisma.course.findMany.mockResolvedValue([
      { id: contentId, title: 'HTTP nền tảng', slug: 'http-nen-tang', price: 49_000, status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE', saleStatus: 'PAUSED', creatorResourceKind: 'CONTENT', instructorId: path.creatorId,
        versions: [{ id: courseVersionId, title: 'HTTP nền tảng v1', creatorContentDocument: { title: 'HTTP', description: 'Một bài học.', priceVnd: 49_000, lesson: { stableLessonKey: 'lesson:http', title: 'HTTP', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Requests.' } }, practice: [] } }] },
      { id: trialContentId, title: 'TLS nền tảng', slug: 'tls-nen-tang', price: 0, status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE', saleStatus: 'PAUSED', creatorResourceKind: 'CONTENT', instructorId: path.creatorId,
        versions: [{ id: trialVersionId, title: 'TLS nền tảng v1', creatorContentDocument: { title: 'TLS', description: 'Một bài học.', priceVnd: 0, lesson: { stableLessonKey: 'lesson:tls', title: 'TLS', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Certificates.' } }, practice: [] } }] },
    ]);

    const manifest = await service.getPurchaseManifest(path.id);

    expect(manifest).toMatchObject({
      pricingModel: 'PATH_FIXED', priceVnd: 125_000, trialContentId,
      contents: [
        { contentId, courseVersionId, available: true },
        { contentId: trialContentId, courseVersionId: trialVersionId, available: true },
      ],
    });
    expect(manifest.contents.every((entry) => !('priceVnd' in entry))).toBe(true);
  });

  it('self-publishes the current validated draft without an Admin submission and preserves Admin hidden state', async () => {
    const { service, prisma, tx, path } = setup();
    const contentId = '11111111-1111-4111-8111-111111111111';
    const document = {
      schemaVersion: 2 as const, pricingModel: 'PATH_FIXED' as const, priceVnd: 0, learningMode: 'FREE' as const,
      title: 'Lộ trình tự xuất bản', description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null,
      stages: [{ id: 'stage-content', title: 'Nền tảng', entries: [{ id: 'entry-content', kind: 'CONTENT' as const, contentId, context: 'Bắt đầu tại đây.' }] }],
    };
    const canonical = (value: unknown): string => {
      if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
      if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
      return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`;
    };
    const fingerprint = crypto.createHash('sha256').update(canonical(document)).digest('hex');
    const current = {
      ...path, status: 'DRAFT', draftRevision: 4, draftDocument: document,
      moderationStatus: 'HIDDEN', moderationVersion: 2, moderationReason: 'Cần cập nhật nội dung',
    };
    tx.creatorLearningPath.findFirst.mockResolvedValue(current);
    tx.creatorLearningPath.update.mockImplementation(async ({ data }: any) => ({ ...current, ...data }));
    tx.creatorLearningPathPublication.create.mockImplementation(async ({ data }: any) => ({ id: 'publication-4', ...data }));
    prisma.course.findMany.mockResolvedValue([{ id: contentId, instructorId: actor.id, status: 'PUBLISHED' }]);

    const result = await service.publish(actor, path.id, {
      commandId: '44444444-4444-4444-8444-444444444444', expectedRevision: 4, expectedFingerprint: fingerprint,
    });

    expect(result).toMatchObject({ status: 'PUBLISHED', publicRevision: 4, moderationStatus: 'HIDDEN', replayed: false });
    expect(result.document).not.toHaveProperty('learningOutcomes');
    expect(tx.creatorLearningPathPublication.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ pathId: path.id, revision: 4, draftRevision: 4, fingerprint: expect.any(String), snapshot: document }),
    }));
    expect(tx.creatorLearningPathSubmission.findFirst).not.toHaveBeenCalled();
    expect(tx.creatorLearningPathSubmission.update).not.toHaveBeenCalled();
  });

  it('publishes an updated owned Content draft when republishing an existing Path revision', async () => {
    const { service, prisma, tx, path } = setup();
    const contentId = '11111111-1111-4111-8111-111111111111';
    const description = '\t  Bạn sẽ nhận được gì?\r\n- Viết API an toàn\n- Giữ nguyên dữ liệu  \t';
    const learningOutcomes = ['Thiết kế luồng API an toàn', 'Đánh giá retry và idempotency'];
    const document = {
      schemaVersion: 2 as const, pricingModel: 'PATH_FIXED' as const, priceVnd: 50_000, learningMode: 'FREE' as const,
      title: 'Lộ trình đã đăng', description, goal: '', targetAudience: '', prerequisites: [], estimatedHours: null,
      learningOutcomes,
      stages: [{ id: 'stage-content', title: 'Nền tảng', entries: [{ id: 'entry-content', kind: 'CONTENT' as const, contentId, context: 'Bắt đầu tại đây.' }] }],
    };
    const current = { ...path, status: 'PUBLISHED', draftRevision: 4, draftDocument: document };
    const contentDraft = {
      creatorContentDocument: {
        title: 'HTTP nền tảng', description: 'Một bài học về HTTP.', priceVnd: 0,
        lesson: { stableLessonKey: 'lesson:http-basics', title: 'HTTP', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Requests.' } },
        attachments: [{ title: 'Tài liệu bổ sung', filename: 'http-guide.pdf', mediaAssetId: '22222222-2222-4222-8222-222222222222' }],
        practice: [],
      },
    };
    const canonical = (value: unknown): string => {
      if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
      if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
      return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`;
    };
    const fingerprint = crypto.createHash('sha256').update(canonical(document)).digest('hex');
    versions.preflight.mockReset().mockResolvedValue({ sourceFingerprint: 'updated-content-source', draftRevision: 7 });
    versions.publish.mockReset().mockResolvedValue({ id: 'published-content-version' });
    tx.creatorLearningPath.findFirst.mockResolvedValue(current);
    tx.creatorLearningPath.update.mockImplementation(async ({ data }: any) => ({ ...current, ...data }));
    tx.creatorLearningPathPublication.create.mockImplementation(async ({ data }: any) => ({ id: 'publication-4', ...data }));
    prisma.course.findMany
      .mockResolvedValueOnce([{ id: contentId, instructorId: actor.id }])
      .mockResolvedValueOnce([{
        id: contentId, instructorId: actor.id, status: 'PUBLISHED', authoringDraft: contentDraft,
        chapters: [{ lessons: [{ duration: 60 }] }],
      }]);

    const result = await service.publish(actor, path.id, {
      commandId: '55555555-5555-4555-8555-555555555555', expectedRevision: 4, expectedFingerprint: fingerprint,
    });

    expect(result).toMatchObject({ status: 'PUBLISHED', publicRevision: 4, replayed: false });
    expect(result.document.description).toBe(description);
    expect(result.document.learningOutcomes).toEqual(learningOutcomes);
    expect(tx.creatorLearningPathPublication.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ snapshot: expect.objectContaining({ description, learningOutcomes }) }),
    }));
    expect(versions.preflight).toHaveBeenCalledTimes(1);
    expect(versions.preflight).toHaveBeenCalledWith(contentId, expect.objectContaining({ completionMode: 'CONTENT_ONLY' }));
    expect(versions.publish).toHaveBeenCalledWith(contentId, expect.objectContaining({
      expectedSourceFingerprint: 'updated-content-source', expectedDraftRevision: 7,
    }));
  });

  it('blocks republishing a published Path while referenced Content has a partial edit draft', async () => {
    const { service, prisma, tx, path } = setup();
    const contentId = '11111111-1111-4111-8111-111111111111';
    const document = {
      schemaVersion: 2 as const, pricingModel: 'PATH_FIXED' as const, priceVnd: 0, learningMode: 'FREE' as const,
      title: 'Lộ trình đã xuất bản', description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null,
      stages: [{ id: 'stage-content', title: 'Nền tảng', entries: [{ id: 'entry-content', kind: 'CONTENT' as const, contentId, context: 'Bắt đầu.' }] }],
    };
    const current = { ...path, status: 'PUBLISHED', publicRevision: 3, draftRevision: 4, draftDocument: document };
    const canonical = (value: unknown): string => {
      if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
      if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
      return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`;
    };
    const fingerprint = crypto.createHash('sha256').update(canonical(document)).digest('hex');
    tx.creatorLearningPath.findFirst.mockResolvedValue(current);
    prisma.course.findMany
      .mockResolvedValueOnce([{ id: contentId }])
      .mockResolvedValueOnce([{
        id: contentId, title: 'HTTP an toàn', instructorId: actor.id, status: 'PUBLISHED',
        authoringDraft: { creatorContentPartial: { values: { title: 'HTTP', description: 'Bản nháp mới', format: 'ARTICLE', articleSource: 'TEXT', body: '' }, practices: [] } },
        chapters: [],
      }]);

    await expect(service.publish(actor, path.id, {
      commandId: '66666666-6666-4666-8666-666666666666', expectedRevision: 4, expectedFingerprint: fingerprint,
    })).rejects.toMatchObject({ status: 400, message: expect.stringContaining(`CREATOR_CONTENT_PARTIAL:${contentId}:mainContent`) });
    expect(tx.creatorLearningPathPublication.create).not.toHaveBeenCalled();
    expect(versions.publish).not.toHaveBeenCalled();
  });

  it('publishes the stable lesson key needed to resume owned Content from a Path', async () => {
    const { service, prisma, path } = setup();
    const avatar = '/demo/avatars/current.svg';
    auth.fetchInternalUsersBatch.mockResolvedValue({ [path.creatorId]: { name: 'Creator', avatar } });
    auth.fetchPublicCreators.mockResolvedValue({ available: true, creatorIds: [path.creatorId] });
    prisma.instructorProfile.findUnique.mockResolvedValue({ slug: 'creator-public' });
    const contentId = '11111111-1111-4111-8111-111111111111';
    const courseVersionId = '22222222-2222-4222-8222-222222222222';
    const description = '\t  Bạn sẽ nhận được gì?\r\n- Viết API an toàn\n- Giữ nguyên dữ liệu  \t';
    prisma.creatorLearningPath.findFirst.mockResolvedValue({
      ...path, slug: 'creator-path', status: 'PUBLISHED', publicRevision: 3,
      publishedAt: new Date('2026-10-20T00:00:00.000Z'),
      publicSnapshot: {
        schemaVersion: 2, title: 'Lá»™ trÃ¬nh Content', description, goal: '', targetAudience: '',
        prerequisites: [], estimatedHours: null,
        stages: [{ id: 'stage-content', title: 'CÆ¡ báº£n', entries: [{ id: 'entry-content', kind: 'CONTENT', contentId, context: 'Học nền tảng.' }] }],
      },
    });
    prisma.course.findMany.mockResolvedValue([{
      id: contentId, title: 'HTTP ná»n táº£ng', slug: 'http-nen-tang', price: 49_000,
      status: 'PUBLISHED', discoveryStatus: 'VISIBLE', servingStatus: 'AVAILABLE', saleStatus: 'OPEN',
      versions: [{ id: courseVersionId, title: 'HTTP ná»n táº£ng v1', creatorContentDocument: {
        title: 'HTTP ná»n táº£ng', description: 'Một bài học về HTTP.', priceVnd: 49_000,
        lesson: { stableLessonKey: 'lesson:http-basics', title: 'HTTP', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Requests.' } },
        practice: [],
      } }],
    }]);

    const result = await service.getPublic('creator-path', 'trace-1');

    expect(result?.creatorAvatar).toBe(avatar);
    expect(result?.creatorProfileSlug).toBe('creator-public');
    expect(result?.description).toBe(description);
    expect(prisma.instructorProfile.findUnique).toHaveBeenCalledExactlyOnceWith({ where: { instructorId: path.creatorId }, select: { slug: true } });
    expect(result?.stages[0].entries[0]).toMatchObject({
      kind: 'CONTENT', contentId, courseVersionId, lessonKey: 'lesson:http-basics',
    });
    auth.fetchPublicCreators.mockResolvedValue({ available: true, creatorIds: ['different-creator'] });
    expect((await service.getPublic('creator-path', 'trace-1'))?.creatorProfileSlug).toBeNull();
  });

  it('invalidates approval when the Creator changes the draft after review', async () => {
    const { service, prisma, tx, path } = setup();
    const approved = { ...path, status: 'APPROVED', draftRevision: 2 };
    const document = { ...emptyDocument, learningOutcomes: ['Thiết kế luồng API an toàn'] };
    prisma.creatorLearningPath.findFirst.mockResolvedValue(approved);
    tx.creatorLearningPath.findFirst.mockResolvedValue(approved);
    tx.creatorLearningPath.update.mockResolvedValue({ ...approved, status: 'DRAFT', draftRevision: 3 });

    await service.save(actor, 'path-1', {
      commandId: '33333333-3333-4333-8333-333333333333', expectedRevision: 2, document,
    });

    expect(tx.creatorLearningPath.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ draftDocument: expect.objectContaining({ learningOutcomes: document.learningOutcomes }) }),
    }));
    expect(tx.creatorLearningPathSubmission.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { pathId: 'path-1', status: { in: ['SUBMITTED', 'APPROVED'] } },
      data: expect.objectContaining({ status: 'WITHDRAWN' }),
    }));
  });

  it('lists only active published snapshots in the public catalog query', async () => {
    const { service, prisma } = setup();
    prisma.$queryRaw
      .mockResolvedValueOnce([{ total: 1n }])
      .mockResolvedValueOnce([{ id: 'path-1' }]);

    await service.listPublic({ limit: 10 }, 'trace-1');

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
    for (const [query] of prisma.$queryRaw.mock.calls) {
      expect(query.sql).toContain('published_at IS NOT NULL');
      expect(query.sql).toContain('archived_at IS NULL');
      expect(query.sql).toContain("moderation_status = 'VISIBLE'");
    }
    expect(prisma.$queryRaw.mock.calls[1][0].values).toContain(10);
    expect(prisma.$queryRaw.mock.calls[1][0].values).toContain(0);
    expect(prisma.creatorLearningPath.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { in: ['path-1'] } },
    }));
  });

  it('includes learning outcomes in public discovery cards', async () => {
    const { service, prisma, path } = setup();
    const learningOutcomes = ['Thiết kế luồng API an toàn'];
    prisma.$queryRaw
      .mockResolvedValueOnce([{ all: 1n, free: 1n, paid: 0n }])
      .mockResolvedValueOnce([{ id: path.id }]);
    prisma.creatorLearningPath.findMany.mockResolvedValue([{
      ...path, status: 'PUBLISHED', publicRevision: 1, publicFingerprint: 'public-fingerprint',
      publishedAt: new Date('2026-12-12T00:00:00.000Z'),
      publicSnapshot: {
        schemaVersion: 2, pricingModel: 'PATH_FIXED', priceVnd: 0,
        ...emptyDocument, learningOutcomes,
      },
    }]);

    const result = await service.listPublicCardsPaginated({}, 'trace-1');

    expect(result.items[0]).toMatchObject({ learningOutcomes });
  });

  it('resolves public Creator avatars in batches and keeps a removed avatar cleared', async () => {
    const { service, prisma, path } = setup();
    const published = { ...path, publishedAt: new Date(), publicSnapshot: emptyDocument };
    const currentAvatar = '/demo/avatars/current.svg';
    const legacyAvatar = '/demo/avatars/legacy.svg';
    auth.fetchInternalUsersBatch.mockResolvedValue({
      [path.creatorId]: { name: 'Current Creator', avatar: currentAvatar, avatarCustomized: true },
      'legacy-creator': { name: 'Legacy Creator', avatar: null, avatarCustomized: false },
      'cleared-creator': { name: 'Cleared Creator', avatar: null, avatarCustomized: true },
    });
    prisma.creatorLearningPath.findMany.mockResolvedValue([
      published,
      { ...published, id: 'path-2' },
      { ...published, id: 'path-3', creatorId: 'legacy-creator' },
      { ...published, id: 'path-4', creatorId: 'cleared-creator' },
    ]);
    prisma.instructorProfile.findMany.mockResolvedValue([{ instructorId: 'legacy-creator', avatar: legacyAvatar }]);

    const views = await service.listPublic({}, 'trace-1');

    expect(views.map(({ creatorAvatar }) => creatorAvatar)).toEqual([currentAvatar, currentAvatar, legacyAvatar, null]);
    expect(auth.fetchInternalUsersBatch).toHaveBeenCalledExactlyOnceWith([path.creatorId, 'legacy-creator', 'cleared-creator'], 'trace-1');
    expect(prisma.instructorProfile.findMany).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      where: { instructorId: { in: ['legacy-creator'] } },
    }));
  });

  it('filters Creator-scoped public Content paths before applying the result limit', async () => {
    const { service, prisma } = setup();

    await service.listPublic({ creatorId: 'creator-1', limit: 6 }, 'trace-1');

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
    for (const [query] of prisma.$queryRaw.mock.calls) {
      expect(query.sql).toContain('creator_id =');
      expect(query.sql).toContain("public_snapshot->>'schemaVersion' = '2'");
      expect(query.sql).toContain('published_at IS NOT NULL');
      expect(query.values).toContain('creator-1');
    }
    expect(prisma.$queryRaw.mock.calls[1][0].values).toContain(6);
    expect(prisma.creatorLearningPath.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: { in: ['path-1'] } },
    }));
  });
});
