import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ checkCreatorMutationEligibility: vi.fn() }));
const authoring = vi.hoisted(() => ({ withCourseDraftLock: vi.fn(), computeEffectiveCourseMetadata: vi.fn() }));
const generator = vi.hoisted(() => ({ generateMetadata: vi.fn() }));
const aiClient = vi.hoisted(() => ({ getCapabilityProfile: vi.fn(), getCapabilityRequest: vi.fn() }));

vi.mock('../../src/infrastructure/clients/auth-client.js', () => auth);
vi.mock('../../src/infrastructure/clients/ai-client.js', () => ({ aiProviderClient: aiClient }));
vi.mock('../../src/modules/curriculum/application/course-authoring-command.js', () => authoring);
vi.mock('../../src/modules/creator-assistance/course-metadata/creator-metadata-generation.js', async (original) => ({ ...await original<typeof import('../../src/modules/creator-assistance/course-metadata/creator-metadata-generation.js')>(), ...generator }));

import { CreatorMetadataAssistanceService } from '../../src/modules/creator-assistance/course-metadata/creator-metadata-assistance.service.js';
import {
  buildDeterministicMockPatch,
  metadataSourceHash,
  type CreatorMetadataTarget,
} from '../../src/modules/creator-assistance/course-metadata/creator-metadata-assistance.contract.js';

const actor = { userId: 'creator-a', userRole: 'CREATOR', traceId: 'trace-test' };
const courseId = 'course-a';
const commandId = '11111111-1111-4111-8111-111111111111';
const applyCommandId = '22222222-2222-4222-8222-222222222222';
const context = 'Khóa học giúp người mới xây dựng API an toàn qua các ví dụ thực hành.';
const targets: CreatorMetadataTarget[] = [{ field: 'courseTitle' }, { field: 'courseDescription' }];

function setup() {
  const receipts = new Map<string, any>();
  const proposals = new Map<string, any>();
  const chapterRows = new Map<string, { id: string; title: string }>();
  const course = {
    id: courseId,
    instructorId: actor.userId,
    status: 'DRAFT',
    title: 'API cơ bản',
    description: 'Khóa học hiện tại dành cho người mới bắt đầu.',
    thumbnail: null,
    level: 'BEGINNER',
    categoryId: null,
    price: '0',
    draftPrice: null,
    authoringDraft: null,
  };
  let lockedDraft = {
    course,
    currentRevision: 4,
    nextRevision: 5,
    editorIds: [actor.userId],
  };
  const receiptKey = (id: string, key: string) => `${id}:${key}`;
  const tx: any = {
    creatorWorkflowCommand: {
      findUnique: vi.fn(async ({ where }: any) => receipts.get(receiptKey(where.actorId_commandId.actorId, where.actorId_commandId.commandId)) ?? null),
      create: vi.fn(async ({ data }: any) => {
        receipts.set(receiptKey(data.actorId, data.commandId), { ...data });
        return data;
      }),
    },
    courseMetadataProposal: {
      create: vi.fn(async ({ data }: any) => {
        const row = {
          selectedTargets: null,
          appliedDraftRevision: null,
          appliedAt: null,
          rejectedAt: null,
          createdAt: new Date(),
          updatedAt: new Date('2026-10-23T00:00:00.000Z'),
          ...data,
        };
        proposals.set(row.id, row);
        return row;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        const row = proposals.get(where.id);
        return row && row.courseId === where.courseId && row.actorId === where.actorId ? row : null;
      }),
      findMany: vi.fn(async ({ where }: any) => [...proposals.values()].filter((row) => row.courseId === where.courseId && row.actorId === where.actorId)),
      count: vi.fn().mockResolvedValue(0),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const row = proposals.get(where.id);
        if (!row || row.status !== where.status) return { count: 0 };
        proposals.set(row.id, { ...row, ...data });
        return { count: 1 };
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const row = proposals.get(where.id);
        const updated = { ...row, ...data };
        proposals.set(where.id, updated);
        return updated;
      }),
    },
    course: {
      findFirst: vi.fn(async ({ where }: any) => where.id === courseId && where.instructorId === actor.userId ? { id: courseId, draftRevision: lockedDraft.currentRevision } : null),
      update: vi.fn(async ({ data }: any) => ({ ...course, ...data })),
    },
    chapter: {
      findMany: vi.fn(async ({ where }: any) => [...chapterRows.values()].filter((row) => where.id.in.includes(row.id))),
      update: vi.fn(async ({ where, data }: any) => {
        const row = chapterRows.get(where.id)!;
        const updated = { ...row, ...data };
        chapterRows.set(where.id, updated);
        return updated;
      }),
    },
    courseVersion: { count: vi.fn().mockResolvedValue(0) },
    $queryRaw: vi.fn().mockResolvedValue([{ id: courseId }]),
    $executeRaw: vi.fn().mockResolvedValue(1),
  };
  const prisma: any = {
    ...tx,
    $transaction: vi.fn(async (callback: (value: any) => Promise<unknown>) => callback(tx)),
  };
  auth.checkCreatorMutationEligibility.mockResolvedValue({
    allowed: true,
    eligibility: {
      eligible: true,
      role: 'CREATOR',
      accountStatus: 'ACTIVE',
      credentialStatus: 'ACTIVE',
      credential: { status: 'ACTIVE' },
    },
  });
  authoring.withCourseDraftLock.mockImplementation(async () => lockedDraft);
  authoring.computeEffectiveCourseMetadata.mockImplementation((metadata: any) => ({ title: metadata.title, description: metadata.description }));

  return {
    service: new CreatorMetadataAssistanceService(prisma),
    prisma,
    tx,
    course,
    proposals,
    receipts,
    chapterRows,
    setLockedDraft: (next: typeof lockedDraft) => { lockedDraft = next; },
  };
}

describe('Creator Course metadata assistance service', () => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('COURSE_METADATA_ASSISTANCE_ENABLED', 'true');
    vi.stubEnv('COURSE_METADATA_ASSISTANCE_MODE', 'mock');
    auth.checkCreatorMutationEligibility.mockReset();
    authoring.withCourseDraftLock.mockReset();
    authoring.computeEffectiveCourseMetadata.mockReset();
    generator.generateMetadata.mockReset();
    aiClient.getCapabilityProfile.mockReset().mockImplementation(async (capability: string) => ({
      capability, configured: true, enabled: true, provider: 'openai-compatible', model: 'openai/gpt-oss-120b',
      routeVersion: 'approved-route-v1', profileVersion: 'metadata-profile-v1', termsVersion: 'metadata-terms-v1',
      disclosure: 'Reviewed metadata is sent to the approved provider.', maxOutputTokens: 2_000,
    }));
    aiClient.getCapabilityRequest.mockReset().mockResolvedValue({ requestId: commandId, status: 'RUNNING', expiresAt: '2026-10-30T18:00:00.000Z' });
  });

  it('requires the exact Creator role, active account and active Creator credential', async () => {
    const { service, prisma } = setup();
    await expect(service.capability(courseId, { ...actor, userRole: 'INSTRUCTOR' })).rejects.toMatchObject({ status: 403 });
    expect(auth.checkCreatorMutationEligibility).not.toHaveBeenCalled();

    auth.checkCreatorMutationEligibility.mockResolvedValueOnce({
      allowed: true,
      eligibility: { eligible: false, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'PENDING', credential: { status: 'PENDING' } },
    });
    await expect(service.capability(courseId, actor)).rejects.toMatchObject({ status: 403 });
    expect(prisma.course.findFirst).not.toHaveBeenCalled();
  });

  it('exposes the authorized provider profile through the generic AI capability mode', async () => {
    const { service } = setup();
    vi.stubEnv('COURSE_METADATA_ASSISTANCE_MODE', 'ai');

    await expect(service.capability(courseId, actor)).resolves.toMatchObject({
      enabled: true,
      mode: 'ai',
      mockOnly: false,
      termsVersion: 'metadata-terms-v1',
      profileVersion: 'metadata-profile-v1',
      disclosure: 'Reviewed metadata is sent to the approved provider.',
    });
    expect(aiClient.getCapabilityProfile).toHaveBeenCalledWith('creator-metadata-titles', actor.traceId);
  });

  it('commits one provider reservation before dispatch and never redispatches concurrent or completed retries', async () => {
    const { service, proposals, tx } = setup();
    vi.stubEnv('COURSE_METADATA_ASSISTANCE_MODE', 'ai');
    let complete!: (value: unknown) => void;
    generator.generateMetadata.mockImplementation(() => new Promise((resolve) => { complete = resolve; }));
    const input = { commandId, expectedRevision: 4, context, targets, providerConsent: { accepted: true as const, termsVersion: 'metadata-terms-v1', profileVersion: 'metadata-profile-v1' }, brief: { topic: 'API fundamentals', audience: 'New developers', outcomes: 'Build safe HTTP retries', language: 'en' as const, instructions: '' } };
    const first = service.create(courseId, input, actor);
    await vi.waitFor(() => expect(generator.generateMetadata).toHaveBeenCalledTimes(1));
    const proposal = [...proposals.values()][0];
    expect(generator.generateMetadata).toHaveBeenCalledWith(expect.objectContaining({ requestId: proposal.id }));
    expect(proposal.mode).toBe('ai');
    expect(tx.creatorWorkflowCommand.create).toHaveBeenCalledTimes(1);
    expect(proposal.status).toBe('GENERATING');
    expect(await service.create(courseId, input, actor)).toMatchObject({ replayed: true, status: 'GENERATING' });
    expect(aiClient.getCapabilityRequest).toHaveBeenCalledWith('creator-metadata', proposal.id, actor.traceId);
    proposal.mode = 'gemini'; // Historical stored mode remains readable; it never starts a new generation.
    await expect(service.create(courseId, input, actor)).resolves.toMatchObject({ replayed: true, status: 'GENERATING' });
    await expect(service.read(courseId, proposal.id, actor)).resolves.toMatchObject({ mode: 'gemini', status: 'GENERATING' });
    expect(generator.generateMetadata).toHaveBeenCalledTimes(1);
    complete({ patch: { courseTitle: 'Safe HTTP retries', courseDescription: 'Build resilient HTTP clients through bounded retry examples.' }, model: 'openai/gpt-oss-120b', usage: { providerCalls: 1, mocked: false, cost: null } });
    expect(await first).toMatchObject({ status: 'PROPOSED' });
    expect(await service.create(courseId, input, actor)).toMatchObject({ replayed: true, status: 'PROPOSED' });
    expect(generator.generateMetadata).toHaveBeenCalledTimes(1);
    expect(tx.course.update).not.toHaveBeenCalled();
  });

  it('rejects consent versions that no longer match the published profile', async () => {
    const { service, tx } = setup();
    vi.stubEnv('COURSE_METADATA_ASSISTANCE_MODE', 'ai');
    const input = {
      commandId, expectedRevision: 4, context, targets,
      providerConsent: { accepted: true as const, termsVersion: 'old-terms', profileVersion: 'metadata-profile-v1' },
      brief: { topic: 'API fundamentals', audience: 'New developers', outcomes: 'Build safe HTTP retries', language: 'en' as const, instructions: '' },
    };
    await expect(service.create(courseId, input, actor)).rejects.toMatchObject({ status: 400 });
    expect(tx.courseMetadataProposal.create).not.toHaveBeenCalled();
    expect(generator.generateMetadata).not.toHaveBeenCalled();
  });

  it('preserves a failed generation without using mock output or retrying its provider command', async () => {
    const { service, tx } = setup();
    vi.stubEnv('COURSE_METADATA_ASSISTANCE_MODE', 'ai');
    generator.generateMetadata.mockRejectedValue(new Error('provider failure'));
    const input = { commandId, expectedRevision: 4, context, targets, providerConsent: { accepted: true as const, termsVersion: 'metadata-terms-v1', profileVersion: 'metadata-profile-v1' }, brief: { topic: 'API fundamentals', audience: 'New developers', outcomes: 'Build safe HTTP retries', language: 'en' as const, instructions: '' } };
    expect(await service.create(courseId, input, actor)).toMatchObject({ status: 'FAILED' });
    expect(await service.create(courseId, input, actor)).toMatchObject({ status: 'FAILED', replayed: true });
    expect(generator.generateMetadata).toHaveBeenCalledTimes(1);
    expect(tx.course.update).not.toHaveBeenCalled();
  });

  it('does not impose the retired simulated daily generation limit on a verified capability profile', async () => {
    const { service, tx } = setup();
    vi.stubEnv('COURSE_METADATA_ASSISTANCE_MODE', 'ai');
    await service.create(courseId, {
      commandId, expectedRevision: 4, context, targets, providerConsent: { accepted: true, termsVersion: 'metadata-terms-v1', profileVersion: 'metadata-profile-v1' },
      brief: { topic: 'API fundamentals', audience: 'New developers', outcomes: 'Build safe HTTP retries', language: 'en', instructions: '' },
    }, actor);
    expect(tx.courseMetadataProposal.count).not.toHaveBeenCalled();
    expect(tx.courseMetadataProposal.create).toHaveBeenCalledTimes(1);
  });

  it('does not create a proposal when the feature flag is off', async () => {
    const { service, prisma, tx } = setup();
    vi.stubEnv('COURSE_METADATA_ASSISTANCE_ENABLED', 'false');
    vi.stubEnv('COURSE_METADATA_ASSISTANCE_MODE', 'disabled');

    await expect(service.create(courseId, { commandId, expectedRevision: 4, context, targets: [{ field: 'courseTitle' }] }, actor))
      .rejects.toMatchObject({ status: 503 });
    expect(prisma.courseMetadataProposal.create).not.toHaveBeenCalled();
    expect(tx.creatorWorkflowCommand.create).not.toHaveBeenCalled();
  });

  it('stores an owner-bound deterministic mock proposal with no context in its command receipt', async () => {
    const { service, tx, proposals, receipts, course } = setup();
    const result = await service.create(courseId, { commandId, expectedRevision: 4, context, targets }, actor);
    const proposal = proposals.get(result.proposalId);
    const receipt = receipts.get(`${actor.userId}:${commandId}`);

    expect(result).toMatchObject({ courseId, status: 'PROPOSED', draftRevision: 4, replayed: false });
    expect(proposal).toMatchObject({ actorId: actor.userId, courseId, baseDraftRevision: 4, mode: 'mock', model: 'mock:creator-metadata-v1' });
    expect(proposal.sourceHash).toBe(metadataSourceHash({
      actorId: actor.userId,
      courseId,
      revision: 4,
      targets,
      baseValues: { courseTitle: course.title, courseDescription: course.description },
      context,
    }));
    expect(proposal.patch).toEqual(buildDeterministicMockPatch({
      targets,
      context,
      baseValues: { courseTitle: course.title, courseDescription: course.description },
    }));
    expect(proposal.usage).toEqual({ providerCalls: 0, inputTokens: 0, outputTokens: 0, cost: 0, mocked: true });
    expect(receipt.result).not.toHaveProperty('context');
    expect(receipt.requestHash).not.toContain(context);
    expect(tx.creatorWorkflowCommand.create).toHaveBeenCalledTimes(1);
  });

  it('applies only selected fields in one Course transaction and replays an exact retry once', async () => {
    const { service, tx, course, proposals } = setup();
    const created = await service.create(courseId, { commandId, expectedRevision: 4, context, targets }, actor);
    const selection: CreatorMetadataTarget[] = [{ field: 'courseTitle' }];
    const input = { commandId: applyCommandId, expectedRevision: 4, targets: selection };

    const applied = await service.apply(courseId, created.proposalId, input, actor);
    const replay = await service.apply(courseId, created.proposalId, input, actor);

    expect(applied).toMatchObject({ status: 'APPLIED', appliedDraftRevision: 5, selectedTargets: selection, replayed: false });
    expect(replay).toEqual({ ...applied, replayed: true });
    expect(tx.course.update).toHaveBeenCalledTimes(1);
    expect(tx.course.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ title: proposals.get(created.proposalId).patch.courseTitle, draftRevision: 5 }) }));
    expect(tx.course.update.mock.calls[0][0].data).not.toHaveProperty('description');
    expect(tx.courseMetadataProposal.update).toHaveBeenCalledTimes(1);
    expect(tx.creatorWorkflowCommand.create).toHaveBeenCalledTimes(2);
  });

  it('rejects same-key selection changes and stale revisions without another draft write', async () => {
    const { service, tx, course, setLockedDraft } = setup();
    const created = await service.create(courseId, { commandId, expectedRevision: 4, context, targets }, actor);
    const firstSelection: CreatorMetadataTarget[] = [{ field: 'courseTitle' }];
    await service.apply(courseId, created.proposalId, { commandId: applyCommandId, expectedRevision: 4, targets: firstSelection }, actor);

    await expect(service.apply(courseId, created.proposalId, {
      commandId: applyCommandId, expectedRevision: 4, targets: [{ field: 'courseDescription' }],
    }, actor)).rejects.toThrow('COMMAND_REUSED');
    expect(tx.course.update).toHaveBeenCalledTimes(1);

    const staleProposalCommandId = '33333333-3333-4333-8333-333333333333';
    const staleProposal = await service.create(courseId, {
      commandId: staleProposalCommandId, expectedRevision: 4, context, targets: [{ field: 'courseTitle' }],
    }, actor);
    const revisedCourse = { ...course, title: 'API hiện đại', draftRevision: 5 };
    setLockedDraft({ course: revisedCourse, currentRevision: 5, nextRevision: 6, editorIds: [actor.userId] });
    await expect(service.apply(courseId, staleProposal.proposalId, {
      commandId: '44444444-4444-4444-8444-444444444444', expectedRevision: 5, targets: [{ field: 'courseTitle' }],
    }, actor)).rejects.toMatchObject({ status: 409 });
    expect(tx.course.update).toHaveBeenCalledTimes(1);
  });

  it('does not trust a stored patch that adds fields outside the allowlist', async () => {
    const { service, tx, proposals } = setup();
    const created = await service.create(courseId, { commandId, expectedRevision: 4, context, targets: [{ field: 'courseTitle' }] }, actor);
    const proposal = proposals.get(created.proposalId);
    proposal.patch = { courseTitle: 'Tiêu đề mô phỏng hợp lệ', price: 1 };

    await expect(service.apply(courseId, created.proposalId, {
      commandId: applyCommandId, expectedRevision: 4, targets: [{ field: 'courseTitle' }],
    }, actor)).rejects.toMatchObject({ status: 409 });
    expect(tx.course.update).not.toHaveBeenCalled();
    expect(tx.courseMetadataProposal.update).not.toHaveBeenCalled();
  });

  it('rejects an Apply selection when every chosen value already matches the saved draft', async () => {
    const { service, tx, course } = setup();
    course.title = context.split(/\s+/u).slice(0, 9).join(' ');
    const created = await service.create(courseId, { commandId, expectedRevision: 4, context, targets: [{ field: 'courseTitle' }] }, actor);

    await expect(service.apply(courseId, created.proposalId, {
      commandId: applyCommandId, expectedRevision: 4, targets: [{ field: 'courseTitle' }],
    }, actor)).rejects.toMatchObject({ status: 409 });
    expect(tx.course.update).not.toHaveBeenCalled();
    expect(tx.courseMetadataProposal.update).not.toHaveBeenCalled();
  });

  it('applies an existing section title without changing its identity or order', async () => {
    const { service, tx, chapterRows } = setup();
    const sectionId = '85918a65-7807-4db6-990a-7da74dc3631b';
    chapterRows.set(sectionId, { id: sectionId, title: 'API căn bản' });
    const sectionTarget: CreatorMetadataTarget = { field: 'sectionTitle', sectionId };
    const created = await service.create(courseId, { commandId, expectedRevision: 4, context, targets: [sectionTarget] }, actor);
    await service.apply(courseId, created.proposalId, {
      commandId: applyCommandId, expectedRevision: 4, targets: [sectionTarget],
    }, actor);

    expect(tx.chapter.update).toHaveBeenCalledWith({ where: { id: sectionId }, data: { title: expect.any(String) } });
    expect(tx.chapter.update.mock.calls[0][0].data).not.toHaveProperty('order');
    expect(tx.course.update).toHaveBeenCalledTimes(1);
  });

  it('applies Creator edits only to selected targets and binds them to command replay', async () => {
    const { service, tx, proposals } = setup();
    const created = await service.create(courseId, { commandId, expectedRevision: 4, context, targets }, actor);
    const original = proposals.get(created.proposalId).patch;
    const input = { commandId: applyCommandId, expectedRevision: 4, targets: [{ field: 'courseTitle' as const }], overrides: { courseTitle: 'API an toàn qua dự án thực hành' } };
    await service.apply(courseId, created.proposalId, input, actor);
    expect(tx.course.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ title: input.overrides.courseTitle }) }));
    expect(tx.course.update.mock.calls[0][0].data).not.toHaveProperty('description');
    expect(proposals.get(created.proposalId).patch).toEqual(original);
    expect(await service.apply(courseId, created.proposalId, input, actor)).toMatchObject({ replayed: true });
    await expect(service.apply(courseId, created.proposalId, { ...input, overrides: { courseTitle: 'Another edited title' } }, actor)).rejects.toMatchObject({ status: 409 });
    expect(tx.course.update).toHaveBeenCalledTimes(1);
  });

  it('rejects edits to fields outside the Apply selection before any draft mutation', async () => {
    const { service, tx } = setup();
    const created = await service.create(courseId, { commandId, expectedRevision: 4, context, targets }, actor);
    await expect(service.apply(courseId, created.proposalId, {
      commandId: applyCommandId, expectedRevision: 4, targets: [{ field: 'courseTitle' }], overrides: { courseTitle: 'Edited title', courseDescription: 'This description was not selected.' },
    }, actor)).rejects.toMatchObject({ status: 409 });
    expect(tx.course.update).not.toHaveBeenCalled();
  });
});
