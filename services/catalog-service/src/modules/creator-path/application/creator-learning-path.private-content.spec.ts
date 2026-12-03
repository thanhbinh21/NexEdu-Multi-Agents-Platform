import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  eligible: vi.fn(), preflight: vi.fn(), publish: vi.fn(),
}));
vi.mock('../../../infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: mocks.eligible, fetchInternalUsersBatch: vi.fn(), fetchPublicCreators: vi.fn(), resolveCreatorAvatar: vi.fn(),
}));
vi.mock('../../course/application/course-version.service.js', () => ({
  CourseVersionService: class { preflight = mocks.preflight; publish = mocks.publish; },
}));
import { CreatorLearningPathService } from './creator-learning-path.service.js';

const actor = { id: 'creator-a', role: 'CREATOR', traceId: 'trace-private-content' };
const id = '11111111-1111-4111-8111-111111111111';
const document = { stages: [{ entries: [{ kind: 'CONTENT', contentId: id }] }] };
const body = {
  title: 'HTTP: xử lý gửi lại yêu cầu', description: 'Đối chiếu request key và payload trước khi xử lý đặt chỗ bị gửi lại.', priceVnd: 0,
  lesson: { stableLessonKey: `lesson:${id}`, title: 'Kiểm tra yêu cầu bị gửi lại', format: 'ARTICLE', source: { kind: 'TEXT', body: 'Cùng khóa và cùng payload phải trả kết quả trước; payload khác phải báo xung đột.' } },
  practice: [], attachments: [],
};

describe('Creator Path uses only its owner’s private library', () => {
  beforeEach(() => {
    mocks.eligible.mockResolvedValue({ allowed: true });
    mocks.preflight.mockReset().mockResolvedValue({ ready: true, draftRevision: 3, sourceFingerprint: 'a'.repeat(64) });
    mocks.publish.mockReset().mockResolvedValue({ id: 'snapshot-version' });
  });

  it('lists an owned private draft without requiring independent publication', async () => {
    const row = { id, title: body.title, slug: 'private-article', price: 0, instructorId: actor.id, status: 'DRAFT', versions: [] };
    const findMany = vi.fn(async ({ where }: any) => where.creatorResourceKind === 'CONTENT'
      && where.instructorId === actor.id && (where.status === row.status || where.status?.in?.includes(row.status)) ? [row] : []);
    const service = new CreatorLearningPathService({ course: { findMany } } as never, { listPublicItemReferences: vi.fn().mockResolvedValue([]) } as never);
    const result = await service.listReferences(actor);
    expect(result.contents).toEqual([{ id, title: body.title, slug: row.slug, price: 0, courseVersionId: null }]);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ instructorId: actor.id, creatorDeletedAt: null }) }));
  });

  it('prepares an owned Content snapshot through canonical version readiness and publishing', async () => {
    const findMany = vi.fn().mockResolvedValue([{ id, instructorId: actor.id, status: 'DRAFT', draftRevision: 3, authoringDraft: { creatorContentDocument: body }, chapters: [{ lessons: [{ duration: 600 }] }] }]);
    const service = new CreatorLearningPathService({ course: { findMany } } as never, {} as never);
    await (service as any).preparePrivateContentSnapshots(actor, document);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ instructorId: actor.id, creatorDeletedAt: null }) }));
    expect(mocks.preflight).toHaveBeenCalledWith(id, expect.objectContaining({ completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [] }));
    expect(mocks.publish).toHaveBeenCalledWith(id, expect.objectContaining({ expectedDraftRevision: 3, expectedSourceFingerprint: 'a'.repeat(64) }));
  });

  it('preserves an existing serving Content snapshot and its original promise', async () => {
    const service = new CreatorLearningPathService({ course: { findMany: vi.fn().mockResolvedValue([{ id, instructorId: actor.id, status: 'PUBLISHED' }]) } } as never, {} as never);
    await (service as any).preparePrivateContentSnapshots(actor, document);
    expect(mocks.preflight).not.toHaveBeenCalled();
    expect(mocks.publish).not.toHaveBeenCalled();
  });

  it('accepts an owned private draft with no published version when composing a Path', async () => {
    const findMany = vi.fn().mockResolvedValue([{ id }]);
    const service = new CreatorLearningPathService({ course: { findMany } } as never, {} as never);
    await (service as any).validateReferences(actor.id, document);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ instructorId: actor.id, status: { in: ['DRAFT', 'PUBLISHED'] }, creatorDeletedAt: null, discoveryStatus: 'VISIBLE' }) }));
  });

  it('rejects foreign or deleted Content before producing any version', async () => {
    const service = new CreatorLearningPathService({ course: { findMany: vi.fn().mockResolvedValue([]) } } as never, {} as never);
    await expect((service as any).preparePrivateContentSnapshots(actor, document)).rejects.toMatchObject({ status: 400 });
    expect(mocks.preflight).not.toHaveBeenCalled();
    expect(mocks.publish).not.toHaveBeenCalled();
  });
});
