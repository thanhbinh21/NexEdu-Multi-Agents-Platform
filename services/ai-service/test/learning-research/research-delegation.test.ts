import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  buildResearchContext,
  type ObservedResearchContextCandidate,
} from '../../src/learning-research/research-context.js';
import {
  ResearchDelegationService,
  computeDelegationProposalHash,
} from '../../src/learning-research/research-delegation.service.js';
import { AiUseGuard } from '../../src/integrations/auth/ai-use.guard.js';

const OWNER_A = 'user-owner-a';
const OWNER_B = 'user-owner-b';
const CONV_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_CONV_ID = '11111111-1111-4111-8111-111111111112';
const TURN_ID = '22222222-2222-4222-8222-222222222222';
const ORIGIN_REQ_ID = '33333333-3333-4333-8333-333333333333';
const CONSENT_REQ_1 = '44444444-4444-4444-8444-444444444444';
const CONSENT_REQ_2 = '55555555-5555-4555-8555-555555555555';
const HASH_A = 'a'.repeat(64);
const NOW = new Date('2026-12-01T10:00:00.000Z');
const FUTURE_7D = new Date('2026-12-08T10:00:00.000Z');
const FUTURE_30D = new Date('2026-12-31T10:00:00.000Z');

const baseOrigin = {
  ownerId: OWNER_A,
  conversationId: CONV_ID,
  originTurnId: TURN_ID,
  originRequestId: ORIGIN_REQ_ID,
  originRevision: 1,
  decisionOrdinal: 0 as const,
  traceId: 'trace-wp2-1',
};

const baseDecision = {
  kind: 'DELEGATE_RESEARCH' as const,
  capability: 'research.advisor' as const,
  capabilityVersion: 1 as const,
  goal: 'Nghiên cứu kiến trúc backend phù hợp để xây nền tảng học TOEIC và so sánh NestJS với Go.',
  deliverable: 'TECH_RESEARCH_REPORT' as const,
  language: 'vi' as const,
  focusQuestions: ['So sánh NestJS và Go về năng suất phát triển và scalability?'],
  contextRefIds: ['ctx-public_roadmap-roadmap.backend'],
};

const observedPublicCandidate: ObservedResearchContextCandidate = {
  id: 'ctx-public_roadmap-roadmap.backend',
  type: 'PUBLIC_ROADMAP',
  title: 'Backend Developer',
  revisionOrFingerprint: HASH_A,
  fetchedAt: NOW.toISOString(),
  rightsRef: 'nexedu-public-v1',
  exportClass: 'PUBLIC_CATALOG',
  sourceLocator: '/roadmaps/backend',
  excerpt: 'Lộ trình Backend gồm HTTP API, PostgreSQL, Redis, Kafka và observability.',
  actorAuthorized: true,
};

const defaultExportBinding = {
  purpose: 'research-text' as const,
  profileVersion: 'deepseek-v4-flash-v1',
  termsVersion: 'research-terms-v1',
  sourcePolicyVersion: 'publisher-index-v1',
  allowedSourceKinds: ['EXTERNAL', 'NEXEDU_PUBLIC'] as Array<'EXTERNAL' | 'NEXEDU_PUBLIC'>,
};

function createFakePrisma() {
  const delegations = new Map<string, any>();
  const tasks = new Map<string, any>();
  const outbox: any[] = [];
  const conversations = new Map<string, any>([
    [
      CONV_ID,
      {
        id: CONV_ID,
        ownerId: OWNER_A,
        status: 'ACTIVE',
        payloadExpiresAt: FUTURE_7D,
        metadataExpiresAt: FUTURE_30D,
      },
    ],
  ]);
  const turns = new Map<string, any>([
    [
      TURN_ID,
      {
        id: TURN_ID,
        ownerId: OWNER_A,
        conversationId: CONV_ID,
      },
    ],
  ]);
  const authority = {
    id: 'ai',
    generation: 5,
    state: 'ACTIVE',
    capacityPolicy: null,
  };
  let seq = 0;

  const tx: any = {
    $queryRaw: vi.fn(async () => [{ id: 'locked' }]),
    $executeRaw: vi.fn(async () => 1),
    aiRuntimeAuthority: {
      findUnique: vi.fn(async () => authority),
    },
    learningCompanionConversation: {
      findFirst: vi.fn(async ({ where }: any) => {
        const c = conversations.get(where.id);
        if (!c || (where.ownerId && c.ownerId !== where.ownerId) || (where.status && c.status !== where.status)) return null;
        return c;
      }),
      findUnique: vi.fn(async ({ where }: any) => conversations.get(where.id) ?? null),
    },
    learningCompanionTurn: {
      findFirst: vi.fn(async ({ where }: any) => {
        const t = turns.get(where.id);
        if (!t || t.ownerId !== where.ownerId || t.conversationId !== where.conversationId) return null;
        return t;
      }),
    },
    researchDelegation: {
      findUnique: vi.fn(async ({ where }: any) => {
        if (where.id) {
          const row = delegations.get(where.id);
          if (!row) return null;
          const task = [...tasks.values()].find((t) => t.delegationId === row.id) ?? null;
          return { ...row, researchTask: task };
        }
        if (where.originTurnId_decisionOrdinal) {
          const { originTurnId, decisionOrdinal } = where.originTurnId_decisionOrdinal;
          const row = [...delegations.values()].find(
            (d) => d.originTurnId === originTurnId && d.decisionOrdinal === decisionOrdinal,
          );
          if (!row) return null;
          const task = [...tasks.values()].find((t) => t.delegationId === row.id) ?? null;
          return { ...row, researchTask: task };
        }
        if (where.ownerId_consentRequestId) {
          const { ownerId, consentRequestId } = where.ownerId_consentRequestId;
          return [...delegations.values()].find(
            (d) => d.ownerId === ownerId && d.consentRequestId === consentRequestId,
          ) ?? null;
        }
        return null;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        return [...delegations.values()]
          .filter((d) => d.ownerId === where.ownerId && d.conversationId === where.conversationId)
          .map((d) => ({ ...d, researchTask: [...tasks.values()].find((t) => t.delegationId === d.id) ?? null }));
      }),
      create: vi.fn(async ({ data }: any) => {
        seq += 1;
        const id = `90000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;
        const row = { id, ...data, createdAt: NOW, updatedAt: NOW };
        delegations.set(id, row);
        return { ...row, researchTask: null };
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const row = delegations.get(where.id);
        const updated = {
          ...row,
          ...data,
          revision: data.revision?.increment ? row.revision + data.revision.increment : (data.revision ?? row.revision),
          updatedAt: NOW,
        };
        delegations.set(where.id, updated);
        const task = [...tasks.values()].find((t) => t.delegationId === updated.id) ?? null;
        return { ...updated, researchTask: task };
      }),
    },
    researchTask: {
      count: vi.fn(async ({ where }: any) => {
        return [...tasks.values()].filter((t) => {
          if (where.ownerId && t.ownerId !== where.ownerId) return false;
          if (where.status?.in && !where.status.in.includes(t.status)) return false;
          return true;
        }).length;
      }),
      create: vi.fn(async ({ data }: any) => {
        seq += 1;
        const id = `80000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;
        const row = {
          id,
          ...data,
          handoffRevision: data.handoffRevision ?? 0,
          handoff: data.handoff ?? null,
          reason: data.reason ?? null,
          acceptedAt: NOW,
          updatedAt: NOW,
          leaseUntil: null,
        };
        tasks.set(id, row);
        return row;
      }),
    },
    aiAgentJobOutbox: {
      create: vi.fn(async ({ data }: any) => {
        outbox.push(data);
        return data;
      }),
    },
  };

  const prisma: any = {
    ...tx,
    $transaction: vi.fn(async (fn: any) => fn(tx)),
  };

  return { prisma, tx, delegations, tasks, outbox, authority };
}

describe('WP2 ResearchContext & ResearchDelegationService', () => {
  it('does not disclose revoked context metadata in the exported packet', () => {
    const packet = buildResearchContext(baseOrigin, baseDecision, {
      observedCandidates: [{ ...observedPublicCandidate, actorAuthorized: false, title: 'Revoked private project title' }],
      exportBinding: defaultExportBinding,
    });
    expect(packet.selectedContext).toEqual([]);
    expect(JSON.stringify(packet)).not.toContain('Revoked private project title');
    expect(packet.omissions.some((omission) => omission.category === 'EXPORT_DENIED')).toBe(true);
  });

  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXEDU_MULTI_AGENT_V1_ENABLED', 'true');
    vi.stubEnv('NEXEDU_RESEARCH_ENABLED', 'true');
    vi.stubEnv('NEXEDU_RESEARCH_V2_ENABLED', 'true');
    vi.stubEnv('NEXEDU_RESEARCH_GRAPH_ENABLED', 'true');
    vi.stubEnv('NEXEDU_RESEARCH_QUALITY_ENABLED', 'true');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('blocks forged unobserved context refs, omits private/lesson context, and preserves allowed source with fingerprint', () => {
    // Forged ref fails closed
    expect(() =>
      buildResearchContext(baseOrigin, { ...baseDecision, contextRefIds: ['forged-ref-999'] }, {
        observedCandidates: [observedPublicCandidate],
        exportBinding: defaultExportBinding,
      }),
    ).toThrow();

    // Private/lesson candidates are omitted safely while public candidate is kept
    const privateLesson: ObservedResearchContextCandidate = {
      ...observedPublicCandidate,
      id: 'ctx-lesson-private',
      type: 'LESSON',
      exportClass: 'LOCAL_ONLY',
      title: 'Private Premium Lesson',
    };
    const packet = buildResearchContext(
      baseOrigin,
      { ...baseDecision, contextRefIds: ['ctx-public_roadmap-roadmap.backend', 'ctx-lesson-private'] },
      {
        observedCandidates: [observedPublicCandidate, privateLesson],
        exportBinding: defaultExportBinding,
      },
    );
    expect(packet.selectedContext).toHaveLength(1);
    expect(packet.selectedContext[0]!.id).toBe('ctx-public_roadmap-roadmap.backend');
    expect(packet.selectedContext[0]!.revisionOrFingerprint).toBe(HASH_A);
    expect(packet.omissions.some((o) => o.category === 'LESSON_ATTACHMENT')).toBe(true);
    expect(JSON.stringify(packet)).not.toContain('Private Premium Lesson');
  });

  it('propose is idempotent on (originTurnId, decisionOrdinal=0) and preallocates distinct researchRequestId & completionRequestId', async () => {
    const { prisma, tx, delegations, tasks, outbox } = createFakePrisma();
    const researchTasks: any = {
      getCapabilities: vi.fn(async () => ({
        primary: {
          available: true,
          profileVersion: 'deepseek-v4-flash-v1',
          termsVersion: 'research-terms-v1',
          disclosure: 'Dữ liệu chỉ gồm mục tiêu và ngữ cảnh đã chọn.',
        },
      })),
      admitResearch: vi.fn(),
      notifyJobEnqueued: vi.fn(),
    };
    const service = new ResearchDelegationService(prisma, researchTasks, { resolveContext: vi.fn(async () => ({ contexts: [{ ref: { kind: 'PUBLIC_ROADMAP', id: 'roadmap.backend' }, readable: true, providerDisposition: 'ELIGIBLE', freshness: { contentHash: observedPublicCandidate.revisionOrFingerprint }, title: observedPublicCandidate.title, scope: observedPublicCandidate.excerpt }] })) } as any);
    const packet = buildResearchContext(baseOrigin, baseDecision, {
      observedCandidates: [observedPublicCandidate],
      exportBinding: defaultExportBinding,
    });

    const first = await service.propose(tx, baseOrigin, baseDecision, packet, undefined, NOW);
    const duplicate = await service.propose(tx, baseOrigin, baseDecision, packet, undefined, NOW);

    expect(duplicate.id).toBe(first.id);
    expect(duplicate.proposalHash).toBe(first.proposalHash);
    expect(first.state).toBe('PROPOSED');
    expect(delegations.size).toBe(1);
    expect(tasks.size).toBe(0);
    expect(outbox.length).toBe(0);

    const stored = delegations.get(first.id);
    expect(stored.completionRequestId).not.toBe(ORIGIN_REQ_ID);
    expect(stored.researchRequestId).not.toBe(ORIGIN_REQ_ID);
    expect(stored.completionRequestId).not.toBe(stored.researchRequestId);
  });

  it('hides foreign and unknown conversations from delegation listing', async () => {
    const findConversation = vi.fn(async () => null);
    const findMany = vi.fn();
    const prisma = {
      learningCompanionConversation: { findFirst: findConversation },
      researchDelegation: { findMany },
    } as any;
    const service = new ResearchDelegationService(prisma, {} as any);

    await expect(service.list({ userId: OWNER_B, traceId: 't-list-foreign' }, CONV_ID)).rejects.toMatchObject({
      code: 'NOT_FOUND',
      statusCode: 404,
    });
    await expect(service.list({ userId: OWNER_B, traceId: 't-list-unknown' }, OTHER_CONV_ID)).rejects.toMatchObject({
      code: 'NOT_FOUND',
      statusCode: 404,
    });
    expect(findConversation).toHaveBeenNthCalledWith(1, {
      where: { id: CONV_ID, ownerId: OWNER_B },
      select: { id: true },
    });
    expect(findMany).not.toHaveBeenCalled();
  });

  it('uniformly rejects foreign and mismatched-conversation delegation declines', async () => {
    const { prisma, delegations } = createFakePrisma();
    const id = '90000000-0000-4000-8000-000000000099';
    delegations.set(id, { id, ownerId: OWNER_A, conversationId: CONV_ID, state: 'PROPOSED' });
    const service = new ResearchDelegationService(prisma, {} as any);
    const body = { requestId: CONSENT_REQ_1, expectedRevision: 1, proposalHash: HASH_A };

    await expect(service.decline({ userId: OWNER_B, traceId: 't-decline-foreign' }, CONV_ID, id, body, NOW))
      .rejects.toMatchObject({ code: 'NOT_FOUND', statusCode: 404 });
    await expect(service.decline({ userId: OWNER_A, traceId: 't-decline-conv' }, OTHER_CONV_ID, id, body, NOW))
      .rejects.toMatchObject({ code: 'NOT_FOUND', statusCode: 404 });
  });

  it('accept enforces exact scoped consent, creates exactly 1 child task + RUN outbox, handles idempotent replay & 409 mismatch, and blocks cross-actor/stale profile', async () => {
    const { prisma, tx, delegations, tasks, outbox } = createFakePrisma();
    let activeProfileVersion = 'deepseek-v4-flash-v1';
    let researchAvailable = true;
    const researchTasks: any = {
      getCapabilities: vi.fn(async () => ({
        primary: {
          available: researchAvailable,
          profileVersion: activeProfileVersion,
          termsVersion: 'research-terms-v1',
          disclosure: 'Dữ liệu chỉ gồm mục tiêu và ngữ cảnh đã chọn.',
        },
      })),
      admitResearch: vi.fn(async (t: any, validated: any) => {
        const created = await t.researchTask.create({
          data: {
            ownerId: validated.ownerId,
            requestId: validated.requestId,
            requestHash: validated.requestHash,
            parentRequestId: validated.parentRequestId,
            conversationId: validated.conversationId,
            delegationId: validated.delegationId,
            status: 'QUEUED',
            phase: 'QUEUED',
            revision: 1,
            workflowEpoch: 1,
            handoffStatus: 'PENDING',
            input: validated.input,
            result: null,
            usageJournal: null,
            workingExpiresAt: validated.workingExpiresAt,
            deadlineAt: validated.deadlineAt,
          },
        });
        await t.aiAgentJobOutbox.create({ data: { kind: 'RUN_RESEARCH', targetId: created.id } });
        return created;
      }),
      notifyJobEnqueued: vi.fn(),
    };
    const service = new ResearchDelegationService(prisma, researchTasks, { resolveContext: vi.fn(async () => ({ contexts: [{ ref: { kind: 'PUBLIC_ROADMAP', id: 'roadmap.backend' }, readable: true, providerDisposition: 'ELIGIBLE', freshness: { contentHash: observedPublicCandidate.revisionOrFingerprint }, title: observedPublicCandidate.title, scope: observedPublicCandidate.excerpt }] })) } as any);
    const packet = buildResearchContext(baseOrigin, baseDecision, {
      observedCandidates: [observedPublicCandidate],
      exportBinding: defaultExportBinding,
    });
    const proposal = await service.propose(tx, baseOrigin, baseDecision, packet, undefined, NOW);

    const acceptBody = {
      version: 1 as const,
      requestId: CONSENT_REQ_1,
      expectedRevision: 1,
      proposalHash: proposal.proposalHash,
      consent: {
        accepted: true as const,
        purpose: 'research-text' as const,
        profileVersion: 'deepseek-v4-flash-v1',
        termsVersion: 'research-terms-v1',
        packetHash: proposal.packetHash,
      },
    };

    // Cross-actor -> uniform NOT_FOUND (404)
    await expect(
      service.accept({ userId: OWNER_B, traceId: 't-cross' }, CONV_ID, proposal.id, acceptBody, 't-cross', NOW),
    ).rejects.toMatchObject({ code: 'NOT_FOUND', statusCode: 404 });

    // Wrong conversation -> uniform NOT_FOUND (404)
    await expect(
      service.accept({ userId: OWNER_A, traceId: 't-conv' }, OTHER_CONV_ID, proposal.id, acceptBody, 't-conv', NOW),
    ).rejects.toMatchObject({ code: 'NOT_FOUND', statusCode: 404 });

    // Stale profile drift -> CONSENT_STALE (409), 0 tasks created
    activeProfileVersion = 'deepseek-v4-flash-v2';
    await expect(
      service.accept({ userId: OWNER_A, traceId: 't-stale' }, CONV_ID, proposal.id, acceptBody, 't-stale', NOW),
    ).rejects.toMatchObject({ code: 'CONSENT_STALE', statusCode: 409 });
    expect(tasks.size).toBe(0);
    activeProfileVersion = 'deepseek-v4-flash-v1';

    vi.stubEnv('NEXEDU_RESEARCH_QUALITY_ENABLED', 'false');
    await expect(
      service.accept({ userId: OWNER_A, traceId: 't-quality-off' }, CONV_ID, proposal.id, acceptBody, 't-quality-off', NOW),
    ).rejects.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });
    expect(tasks.size).toBe(0);
    expect(outbox).toHaveLength(0);
    vi.stubEnv('NEXEDU_RESEARCH_QUALITY_ENABLED', 'true');

    // Valid accept -> creates exactly 1 ResearchTask + 1 RUN outbox
    const accepted = await service.accept(
      { userId: OWNER_A, traceId: 't-ok' },
      CONV_ID,
      proposal.id,
      acceptBody,
      't-ok',
      NOW,
    );
    expect(accepted.delegation.state).toBe('ACCEPTED');
    expect(accepted.delegation.researchTaskId).toBeTruthy();
    expect(accepted.task.id).toBe(accepted.delegation.researchTaskId);
    expect(accepted.task.status).toBe('QUEUED');
    expect(tasks.size).toBe(1);
    expect(outbox).toHaveLength(1);
    expect(researchTasks.notifyJobEnqueued).toHaveBeenCalledTimes(1);

    // Verify completionRequestId !== originRequestId and mapped to ResearchTask.parentRequestId
    const storedDelegation = delegations.get(proposal.id);
    const createdTask = [...tasks.values()][0];
    expect(createdTask.parentRequestId).toBe(storedDelegation.completionRequestId);
    expect(createdTask.parentRequestId).not.toBe(ORIGIN_REQ_ID);
    expect(createdTask.requestId).toBe(storedDelegation.researchRequestId);

    // Same requestId + same body replay -> idempotent return, still 1 task
    vi.stubEnv('NEXEDU_RESEARCH_QUALITY_ENABLED', 'false');
    researchAvailable = false;
    const replay = await service.accept(
      { userId: OWNER_A, traceId: 't-replay' },
      CONV_ID,
      proposal.id,
      acceptBody,
      't-replay',
      NOW,
    );
    expect(replay.delegation.researchTaskId).toBe(accepted.delegation.researchTaskId);
    expect(replay.task.id).toBe(accepted.task.id);
    expect(tasks.size).toBe(1);
    expect(outbox).toHaveLength(1);

    // Same requestId + different body -> 409 REQUEST_MISMATCH
    await expect(
      service.accept(
        { userId: OWNER_A, traceId: 't-mismatch' },
        CONV_ID,
        proposal.id,
        { ...acceptBody, expectedRevision: 2 },
        't-mismatch',
        NOW,
      ),
    ).rejects.toMatchObject({ code: 'REQUEST_MISMATCH', statusCode: 409 });

    // Decline on already accepted delegation -> 409 CONFLICT (cannot cancel task implicitly)
    await expect(
      service.decline(
        { userId: OWNER_A, traceId: 't-decline' },
        CONV_ID,
        proposal.id,
        { requestId: CONSENT_REQ_2, expectedRevision: 2, proposalHash: proposal.proposalHash },
        NOW,
      ),
    ).rejects.toMatchObject({ code: 'CONFLICT', statusCode: 409 });
  });

  it('AiUseGuard explicitly routes /delegations POST accept to research-text governance while allowing GET and /decline reads', async () => {
    const assertEnabled = vi.fn(async () => undefined);
    vi.spyOn(
      (await import('../../src/integrations/auth/agent-account.client.js')).AgentAccountClient.prototype,
      'getAccount',
    ).mockResolvedValue({ id: OWNER_A, role: 'LEARNER', status: 'ACTIVE' } as any);
    vi.spyOn(
      (await import('../../src/capabilities/ai-governance.service.js')).AiGovernanceService.prototype,
      'assertEnabled',
    ).mockImplementation(assertEnabled);

    const guard = new AiUseGuard({} as any);
    const makeCtx = (method: string, url: string) =>
      ({
        switchToHttp: () => ({
          getRequest: () => ({
            method,
            url,
            headers: { 'x-user-id': OWNER_A, 'x-trace-id': 'trace-guard' },
          }),
        }),
      }) as any;

    await guard.canActivate(makeCtx('POST', `/internal/learning-companion/conversations/${CONV_ID}/delegations/d1/accept`));
    expect(assertEnabled).toHaveBeenLastCalledWith('research-text');

    assertEnabled.mockClear();
    await guard.canActivate(makeCtx('GET', `/internal/learning-companion/conversations/${CONV_ID}/delegations`));
    expect(assertEnabled).not.toHaveBeenCalled();

    await guard.canActivate(makeCtx('POST', `/internal/learning-companion/conversations/${CONV_ID}/delegations/d1/decline`));
    expect(assertEnabled).not.toHaveBeenCalled();
  });

  it('allows any authenticated active actor to accept Research delegation even if legacy NEXEDU_MULTI_AGENT_V1_ACTORS is set', async () => {
    vi.stubEnv('NEXEDU_MULTI_AGENT_V1_ACTORS', 'only-legacy-actor');
    const OTHER_ACTOR = 'arbitrary-creator-user-42';
    const { prisma: otherPrisma } = createFakePrisma();
    const otherConv = {
      id: CONV_ID,
      ownerId: OTHER_ACTOR,
      status: 'ACTIVE',
      payloadExpiresAt: FUTURE_7D,
      metadataExpiresAt: FUTURE_30D,
    };
    otherPrisma.learningCompanionConversation.findFirst = vi.fn(async () => otherConv);
    otherPrisma.learningCompanionConversation.findUnique = vi.fn(async () => otherConv);
    otherPrisma.learningCompanionTurn.findFirst = vi.fn(async () => ({
      id: TURN_ID,
      ownerId: OTHER_ACTOR,
      conversationId: CONV_ID,
    }));
    const otherTaskId = '44444444-4444-4444-8444-444444444444';
    const otherTasks = {
      getCapabilities: vi.fn(async () => ({
        primary: {
          available: true,
          profileVersion: defaultExportBinding.profileVersion,
          termsVersion: defaultExportBinding.termsVersion,
          disclosure: 'Authorized processing',
        },
      })),
      admitResearch: vi.fn(async (t: any, validated: any) => {
        const created = await t.researchTask.create({
          data: {
            id: otherTaskId,
            ownerId: validated.ownerId,
            requestId: validated.requestId,
            requestHash: validated.requestHash,
            parentRequestId: validated.parentRequestId,
            conversationId: validated.conversationId,
            delegationId: validated.delegationId,
            status: 'QUEUED',
            phase: 'QUEUED',
            revision: 1,
            workflowEpoch: 1,
            handoffStatus: 'PENDING',
            input: validated.input,
            result: null,
            usageJournal: null,
            workingExpiresAt: validated.workingExpiresAt,
            deadlineAt: validated.deadlineAt,
          },
        });
        await t.aiAgentJobOutbox.create({ data: { kind: 'RUN_RESEARCH', targetId: created.id } });
        return created;
      }),
      notifyJobEnqueued: vi.fn(),
    } as any;
    const otherService = new ResearchDelegationService(otherPrisma, otherTasks);

    const origin = {
      ownerId: OTHER_ACTOR,
      conversationId: CONV_ID,
      originTurnId: TURN_ID,
      originRequestId: ORIGIN_REQ_ID,
      originRevision: 1,
      decisionOrdinal: 0 as const,
      traceId: 'trace-other-actor',
    };
    const decision = { ...baseDecision, contextRefIds: [] };
    const packet = buildResearchContext(origin, decision, {
      observedCandidates: [],
      exportBinding: defaultExportBinding,
    });
    const proposal = await otherPrisma.$transaction((tx: any) => otherService.propose(tx, origin, decision, packet, undefined, NOW));
    const accepted = await otherService.accept(
      { userId: OTHER_ACTOR, traceId: 'trace-other-accept' },
      CONV_ID,
      proposal.id,
      {
        version: 1,
        requestId: '55555555-5555-4555-8555-555555555555',
        expectedRevision: 1,
        proposalHash: proposal.proposalHash,
        consent: {
          accepted: true,
          purpose: 'research-text',
          profileVersion: defaultExportBinding.profileVersion,
          termsVersion: defaultExportBinding.termsVersion,
          packetHash: proposal.packetHash,
        },
      },
      'trace-other-accept',
      NOW,
    );
    expect(accepted).toMatchObject({
      delegation: { state: 'ACCEPTED' },
      task: { id: otherTaskId },
    });
  });
});


