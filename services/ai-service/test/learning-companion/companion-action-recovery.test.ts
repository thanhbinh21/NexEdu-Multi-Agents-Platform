import { describe, expect, it, vi } from 'vitest';
import { COMPANION_SHARED_CONSENT_SCOPE } from '@lms/types';
import { deriveAgentTaskId, serviceBodyHash } from '@lms/nestjs-common';
import { CompanionService } from '../../src/learning-companion/companion.service.js';

const actor = { userId: 'learner-1', userRole: 'learner', traceId: 'trace-1' };
const conversationId = 'f395a798-da34-4623-801c-6eca4166183c';
const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
const requestId = 'c7218d4a-4e48-4b44-bad7-1a54a63308f7';
const consent = { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true as const };

function setup(replayHashOverride?: string, phase: 'PREPARED' | 'BOUND' | 'LEGACY' = 'PREPARED') {
  const expectedRevision = 4;
  const goal = 'Learn SQL and PostgreSQL';
  const replayRequest = { requestId, expectedRevision, goal, operatorConsent: consent };
  const requestHash = serviceBodyHash({ actorId: actor.userId, conversationId, request: replayRequest });
  const conversation = { ownerId: actor.userId, status: 'ACTIVE', termsVersion: 'terms-v1', profileVersion: 'profile-v1',
    payloadExpiresAt: new Date(Date.now() + 60_000) };
  const taskId = deriveAgentTaskId(actor.userId, requestId);
  const turn = { id: turnId, ownerId: actor.userId, conversationId, requestId, requestHash,
    conversationRevision: 9, status: 'COMPLETED',
    payloadExpiresAt: new Date(Date.now() + 60_000), conversation, input: { kind: 'ACTION_HANDOFF', actionBinding: {
      ...(phase === 'LEGACY' ? {} : { phase }), ...(phase === 'BOUND' ? { taskId } : {}), goal, requestHash, replayHash: replayHashOverride
        ?? serviceBodyHash({ actorId: actor.userId, conversationId, request: replayRequest }),
      taskRequestHash: 'b'.repeat(64), operatorRequestId: requestId, expectedRevision, operatorConsent: consent,
    } } };
  const findFirst = vi.fn(async () => turn);
  const findUnique = vi.fn(async () => turn);
  const getByRequestId = vi.fn();
  const start = vi.fn(async () => ({ id: taskId }));
  const operatorTasks = { policy: { enabled: true, evaluationProfile: { allowedActors: [actor.userId] }, providerEnabled: false,
    version: 'terms-v1', profileVersion: 'profile-v1', manifestVersion: 'manifest-v1' }, getByRequestId, start };
  const service = new CompanionService({ learningCompanionTurn: { findFirst, findUnique } } as never,
    { enabled: true, mode: 'PROVIDER', termsVersion: 'terms-v1', profileVersion: 'profile-v1' } as never,
    {} as never, {} as never, async () => {}, operatorTasks as never);
  return { service, findFirst, findUnique, getByRequestId, start, expectedRevision };
}

describe('Companion roadmap action recovery', () => {
  it('returns the exact prior PREPARED admission without starting a replacement task', async () => {
    const test = setup();

    await expect(test.service.recoverRoadmapAction(actor, conversationId, {
      recovery: true, requestId, expectedRevision: test.expectedRevision, operatorConsent: consent,
    })).resolves.toEqual({ actorId: actor.userId, conversationId, turnId, requestId,
      taskId: deriveAgentTaskId(actor.userId, requestId), taskRequestHash: 'b'.repeat(64), consent });

    expect(test.findFirst).toHaveBeenCalledOnce();
    expect(test.getByRequestId).not.toHaveBeenCalled();
    expect(test.start).not.toHaveBeenCalled();
  });

  it('replays an exact legacy ACTION_HANDOFF with no phase without starting a replacement task', async () => {
    const test = setup(undefined, 'LEGACY');

    await expect(test.service.prepareRoadmapAction(actor, conversationId, {
      requestId, expectedRevision: test.expectedRevision, goal: 'Learn SQL and PostgreSQL', operatorConsent: consent,
    })).resolves.toEqual({ actorId: actor.userId, conversationId, turnId, requestId,
      taskId: deriveAgentTaskId(actor.userId, requestId), taskRequestHash: 'b'.repeat(64), consent });

    await expect(test.service.prepareRoadmapAction(actor, conversationId, {
      requestId, expectedRevision: test.expectedRevision, goal: 'Learn Java', operatorConsent: consent,
    })).rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });
    expect(test.findUnique).toHaveBeenCalledTimes(2);
    expect(test.findFirst).not.toHaveBeenCalled();
    expect(test.getByRequestId).not.toHaveBeenCalled();
    expect(test.start).not.toHaveBeenCalled();
  });

  it('rejects a changed recovery binding without looking up or starting a task', async () => {
    const test = setup('c'.repeat(64));

    await expect(test.service.recoverRoadmapAction(actor, conversationId, {
      recovery: true, requestId, expectedRevision: test.expectedRevision, operatorConsent: consent,
    })).rejects.toMatchObject({ code: 'RECOVERY_UNAVAILABLE' });

    expect(test.getByRequestId).not.toHaveBeenCalled();
    expect(test.start).not.toHaveBeenCalled();
  });

  it('binds only an exact Owner admission to the existing BOUND task', async () => {
    const test = setup(undefined, 'BOUND');
    const taskId = deriveAgentTaskId(actor.userId, requestId);
    const admission = { taskId, requestId, status: 'QUEUED' as const, controlEpoch: 1,
      expiresAt: new Date(Date.now() + 60_000).toISOString(), replayed: true };

    await expect(test.service.bindAdmittedRoadmapAction(actor, conversationId, requestId, admission))
      .resolves.toEqual({ conversationId, turnId, taskId, revision: 9 });
    expect(test.start).toHaveBeenCalledOnce();

    await expect(test.service.bindAdmittedRoadmapAction(actor, conversationId, requestId,
      { ...admission, taskId: '9de4193e-a9b1-4d08-9fd0-cf3bf5607a93' }))
      .rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });
    expect(test.start).toHaveBeenCalledOnce();
  });

  it('creates a fresh GOAL_TO_SKILLS handoff with selected skills and exact APPEND target, preserving lookup-only recovery across PREPARED and BOUND phases', async () => {
    const freshRequestId = 'd1d2d3d4-1111-4111-8111-111111111111';
    const selectedSkills = ['skill.sql', 'skill.postgres'];
    const append = { planId: 'f1f2f3f4-1111-4111-8111-111111111111', expectedRevision: 7, skillRoadmapId: 'skill.docker' };
    const backupConsent = { termsVersion: 'bk-v1', profileVersion: 'bk-p1@11111111111111111111111111111111', accepted: true as const };
    const operatorConsent = { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true as const };
    const createdTurnId = 'e1e2e3e4-2222-4222-8222-222222222222';
    const expectedTaskId = deriveAgentTaskId(actor.userId, freshRequestId);

    const conversationRow: any = {
      id: conversationId,
      ownerId: actor.userId,
      status: 'ACTIVE',
      revision: 3,
      nextSequence: 4,
      consentScope: COMPANION_SHARED_CONSENT_SCOPE,
      operatorConsentTermsVersion: 'terms-v1',
      operatorConsentProfileVersion: 'profile-v1',
      termsVersion: 'terms-v1',
      profileVersion: 'profile-v1',
      payloadExpiresAt: new Date(Date.now() + 60_000),
      metadataExpiresAt: new Date(Date.now() + 120_000),
    };
    let storedTurn: any = null;
    let storedTask: any = null;

    const tx = {
      $executeRaw: vi.fn(async () => 1),
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
        const sql = strings.join(' ');
        if (sql.includes('ai_runtime_authorities')) return [{ generation: 1, state: 'ACTIVE' }];
        if (sql.includes('learning_companion_conversations')) return [{ id: conversationId }];
        if (sql.includes('learning_companion_turns')) return storedTurn ? [{ id: storedTurn.id }] : [];
        return [];
      }),
      learningCompanionConversation: {
        findUnique: vi.fn(async () => conversationRow),
        update: vi.fn(async ({ data }: any) => {
          if (data.revision?.increment) conversationRow.revision += data.revision.increment;
          if (data.nextSequence?.increment) conversationRow.nextSequence += data.nextSequence.increment;
          return conversationRow;
        }),
      },
      learningCompanionTurn: {
        findFirst: vi.fn(async () => null),
        findUnique: vi.fn(async () => storedTurn),
        create: vi.fn(async ({ data }: any) => {
          storedTurn = {
            ...data,
            id: createdTurnId,
            conversation: conversationRow,
          };
          return storedTurn;
        }),
        update: vi.fn(async ({ data }: any) => {
          storedTurn = { ...storedTurn, ...data };
          return storedTurn;
        }),
      },
      learningOperatorTask: {
        findFirst: vi.fn(async () => storedTask),
      },
    };
    const prisma: any = {
      learningCompanionTurn: {
        findUnique: vi.fn(async () => storedTurn),
        findFirst: vi.fn(async () => (storedTurn ? { ...storedTurn, conversation: conversationRow } : null)),
      },
      learningOperatorTask: {
        findUnique: vi.fn(async () => storedTask),
      },
      $transaction: vi.fn(async (fn: any) => fn(tx)),
    };
    const operatorTasks: any = {
      policy: {
        enabled: true,
        allowApply: false,
        allowedActors: [actor.userId],
        providerEnabled: true,
        version: 'terms-v1',
        profileVersion: 'profile-v1',
        manifestVersion: 'manifest-v1',
        provider: { termsVersion: 'terms-v1' },
      },
      getBackupConsentProfile: vi.fn(async () => ({ profileVersion: 'bk-p1@11111111111111111111111111111111', termsVersion: 'bk-v1', disclosure: 'Backup' })),
      assertAdmissionInTransaction: vi.fn(async () => {}),
      start: vi.fn(async (_actor: any, input: any) => {
        storedTask = {
          id: expectedTaskId,
          ownerId: actor.userId,
          requestId: input.requestId,
          requestHash: serviceBodyHash(input),
          kind: 'GOAL_TO_SKILLS',
          payload: { ...input },
          profileVersion: 'profile-v1',
          consentVersion: 'terms-v1',
          policyVersion: 'terms-v1',
          manifestVersion: 'manifest-v1',
        };
        return storedTask;
      }),
      getByRequestId: vi.fn(async () => {
        if (!storedTask) throw new Error('NOT_FOUND');
        return storedTask;
      }),
    };
    const provider: any = {
      assertAvailableForNewWork: vi.fn(async () => {}),
      getCompanionReadiness: vi.fn(async () => ({ availabilityState: 'INFERENCE_READY', availabilityReason: 'READY' })),
      getBackupConsentProfile: vi.fn(async () => ({ profileVersion: 'bk-p1@11111111111111111111111111111111', termsVersion: 'bk-v1', disclosure: 'Backup' })),
    };

    const service = new CompanionService(
      prisma,
      {
        enabled: true,
        mode: 'PROVIDER',
        reason: 'READY',
        policyVersion: 'policy-v1',
        profileVersion: 'profile-v1',
        termsVersion: 'terms-v1',
        allowedActors: [actor.userId],
        maxSlots: 1,
        maxLiveJobs: 2,
        turnsPerActorDay: null,
        turnsPerProfileDay: null,
        payloadRetentionMs: 60_000,
        metadataRetentionMs: 120_000,
        leaseMs: 30_000,
        turnTimeoutMs: 30_000,
        retrievalTimeoutMs: 3_000,
      } as any,
      provider,
      {} as any,
      async () => {},
      operatorTasks,
    );

    const request = {
      requestId: freshRequestId,
      expectedRevision: 3,
      goal: 'Học SQL phân tích dữ liệu',
      selectedSkillRoadmapIds: selectedSkills,
      append,
      operatorConsent,
      backupConsent,
    };

    const prepared = await service.prepareRoadmapAction(actor, conversationId, request);
    expect(prepared).toMatchObject({
      actorId: actor.userId,
      conversationId,
      turnId: createdTurnId,
      requestId: freshRequestId,
      taskId: expectedTaskId,
      selectedSkillRoadmapIds: selectedSkills,
      append,
    });
    expect(conversationRow.revision).toBe(4);
    expect(operatorTasks.assertAdmissionInTransaction).toHaveBeenCalledOnce();

    // Lost-ACK retry with exact original payload succeeds even though conversation.revision incremented from 3 to 4!
    await expect(service.prepareRoadmapAction(actor, conversationId, request)).resolves.toEqual(prepared);

    // Lookup-only recovery while PREPARED works without 409 REQUEST_MISMATCH
    await expect(service.recoverRoadmapAction(actor, conversationId, { recovery: true, requestId: freshRequestId })).resolves.toEqual(prepared);

    // Explicit wrong expectedRevision during recovery still fails with REQUEST_MISMATCH
    await expect(service.recoverRoadmapAction(actor, conversationId, {
      recovery: true,
      requestId: freshRequestId,
      expectedRevision: 99,
      operatorConsent,
    })).rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });

    // Bind admitted action forwards selectedSkillRoadmapIds & backupConsent into operatorTasks.start
    const admission = {
      taskId: expectedTaskId,
      requestId: freshRequestId,
      status: 'QUEUED' as const,
      controlEpoch: 1,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      replayed: false,
    };
    const bound = await service.bindAdmittedRoadmapAction(actor, conversationId, freshRequestId, admission);
    expect(bound).toEqual({ conversationId, turnId: createdTurnId, taskId: expectedTaskId, revision: 4 });
    expect(operatorTasks.start).toHaveBeenCalledWith(
      actor,
      expect.objectContaining({
        requestId: freshRequestId,
        selectedSkillRoadmapIds: selectedSkills,
        append,
        backupConsent,
      }),
      expect.objectContaining({ conversationId, turnId: createdTurnId }),
      admission,
      prepared.taskRequestHash,
    );

    // Lookup-only recovery AFTER BOUND returns CompanionRoadmapActionAccepted instead of 409 REQUEST_MISMATCH
    await expect(service.recoverRoadmapAction(actor, conversationId, { recovery: true, requestId: freshRequestId }))
      .resolves.toEqual({ conversationId, turnId: createdTurnId, taskId: expectedTaskId, revision: 4 });

    // Live readiness probe downgrades capabilities when pool unavailable
    provider.getCompanionReadiness.mockResolvedValueOnce({ availabilityState: 'DEGRADED_CAPACITY', availabilityReason: 'POOL_UNAVAILABLE' });
    const degradedCaps = await service.capabilities(actor);
    expect(degradedCaps).toMatchObject({
      enabled: false,
      availabilityState: 'DEGRADED_CAPACITY',
      availabilityReason: 'POOL_UNAVAILABLE',
    });
  });
});

const unifiedTurnId = '9c7a20e1-52e4-4fb5-81ec-b0fb2f2c77ef';
const unifiedRunId = 'b0c487e7-1ad7-4e88-8c02-b926e38c8adc';

function setupUnifiedCreate(overrides: {
  conversation?: Record<string, unknown>;
  turn?: Record<string, unknown>;
  run?: Record<string, unknown>;
  profile?: Record<string, unknown>;
  goal?: string;
  request?: Record<string, unknown>;
} = {}) {
  const goal = 'Learn Postgres safely';
  const requestBody = {
    requestId: '9f43a722-21b5-4604-b679-9df7756e6279',
    expectedRevision: 3,
    goal: overrides.goal ?? goal,
    unifiedTurnId,
    operatorConsent: { termsVersion: 'operator-terms-v1', profileVersion: 'operator-profile-v1', accepted: true as const },
    ...overrides.request,
  };
  const profile = { profileVersion: 'unified-profile-v1', termsVersion: 'unified-terms-v1', ...overrides.profile };
  const conversation = {
    id: conversationId, ownerId: actor.userId, engineVersion: 'UNIFIED_V1', status: 'ACTIVE', revision: 3, nextSequence: 4,
    consentScope: 'CHAT_ONLY', termsVersion: profile.termsVersion, profileVersion: profile.profileVersion,
    payloadExpiresAt: new Date(Date.now() + 60_000), metadataExpiresAt: new Date(Date.now() + 120_000),
    ...overrides.conversation,
  };
  const sourceTurn = {
    id: unifiedTurnId, ownerId: actor.userId, conversationId, status: 'COMPLETED',
    payloadExpiresAt: new Date(Date.now() + 60_000),
    input: { unified: { runId: unifiedRunId, purpose: 'MAIN' } },
    result: { answer: { groundingStatus: 'GENERAL', blocks: [{ text: 'Review access control', evidence: 'GENERAL', citationRefs: [] }],
      actionDecision: { kind: 'PREPARE_CREATE', goal } } },
    ...overrides.turn,
  };
  const run = { id: unifiedRunId, turnId: unifiedTurnId, ownerId: actor.userId, conversationId, purpose: 'MAIN', status: 'COMPLETED',
    profileVersion: profile.profileVersion, termsVersion: profile.termsVersion, payloadExpiresAt: new Date(Date.now() + 60_000), ...overrides.run };
  let createdAction: any;
  const tx = {
    $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
      const sql = strings.join(' ');
      if (sql.includes('ai_runtime_authorities')) return [{ generation: 1, state: 'ACTIVE' }];
      if (sql.includes('learning_companion_conversations')) return [{ id: conversationId }];
      return [];
    }),
    $executeRaw: vi.fn(async () => 1),
    learningCompanionConversation: {
      findUnique: vi.fn(async () => conversation),
      update: vi.fn(async ({ data }: any) => {
        if (data.revision?.increment) conversation.revision += data.revision.increment;
        if (data.nextSequence?.increment) conversation.nextSequence += data.nextSequence.increment;
        return conversation;
      }),
    },
    learningCompanionTurn: {
      findFirst: vi.fn(async ({ where }: any) => where.id === unifiedTurnId ? sourceTurn : null),
      findUnique: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => {
        createdAction = { ...data, id: '4dff325b-7066-4595-97c3-97fb6c490810' };
        return createdAction;
      }),
    },
    aiUnifiedRun: { findUnique: vi.fn(async () => run) },
  };
  const prisma: any = {
    learningCompanionTurn: {
      findUnique: vi.fn(async () => null),
      findFirst: vi.fn(async ({ where }: any) => where.id === unifiedTurnId ? sourceTurn : null),
    },
    aiUnifiedRun: { findUnique: vi.fn(async () => run) },
    $transaction: vi.fn(async (fn: any) => fn(tx)),
  };
  const operatorTasks: any = {
    policy: { enabled: true, evaluationProfile: { allowedActors: [actor.userId] }, providerEnabled: false,
      version: 'operator-terms-v1', profileVersion: 'operator-profile-v1' },
    refreshRuntimePolicy: vi.fn(async () => {}),
    assertAdmissionInTransaction: vi.fn(async () => ({ writerGeneration: 1 })),
  };
  const unified: any = { consentProfile: vi.fn(async () => profile) };
  const service = new CompanionService(prisma,
    { enabled: true, mode: 'PROVIDER', termsVersion: 'legacy-terms-v1', profileVersion: 'legacy-profile-v1' } as never,
    {} as never, {} as never, async () => {}, operatorTasks, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined, unified);
  return { service, request: requestBody, conversation, sourceTurn, run, profile, tx, prisma, operatorTasks, get createdAction() { return createdAction; } };
}

describe('Unified PREPARE_CREATE operator handoff', () => {
  it('admits and recovers only an exact completed Unified APPEND decision', async () => {
    const append = { planId: 'f1f2f3f4-1111-4111-8111-111111111111', expectedRevision: 7, skillRoadmapId: 'skill.postgresql' };
    const test = setupUnifiedCreate({ request: { append }, turn: { result: { answer: {
      groundingStatus: 'GENERAL', blocks: [{ text: 'Add PostgreSQL', evidence: 'GENERAL', citationRefs: [] }],
      actionDecision: { kind: 'PREPARE_APPEND', roadmapId: append.planId, expectedRevision: append.expectedRevision, skillRoadmapId: append.skillRoadmapId },
    } } } });
    await expect(test.service.prepareRoadmapAction(actor, conversationId, test.request as any)).resolves.toMatchObject({ requestId: test.request.requestId });
    expect(test.createdAction.input.actionBinding.append).toEqual(append);
    const handoff = { ...test.createdAction, conversation: test.conversation };
    test.prisma.learningCompanionTurn.findFirst.mockImplementation(async ({ where }: any) => where.id === unifiedTurnId ? test.sourceTurn : handoff);
    await expect(test.service.recoverRoadmapAction(actor, conversationId, { recovery: true, requestId: test.request.requestId,
      expectedRevision: test.request.expectedRevision, operatorConsent: test.request.operatorConsent })).resolves.toMatchObject({ requestId: test.request.requestId });
  });

  it.each(['planId', 'expectedRevision', 'skillRoadmapId'])('rejects changed Unified APPEND %s', async field => {
    const append = { planId: 'f1f2f3f4-1111-4111-8111-111111111111', expectedRevision: 7, skillRoadmapId: 'skill.postgresql' };
    const changed = { ...append, [field]: field === 'expectedRevision' ? 8 : field === 'planId' ? conversationId : 'skill.react' };
    const test = setupUnifiedCreate({ request: { append: changed }, turn: { result: { answer: {
      groundingStatus: 'GENERAL', blocks: [{ text: 'Add PostgreSQL', evidence: 'GENERAL', citationRefs: [] }],
      actionDecision: { kind: 'PREPARE_APPEND', roadmapId: append.planId, expectedRevision: append.expectedRevision, skillRoadmapId: append.skillRoadmapId },
    } } } });
    await expect(test.service.prepareRoadmapAction(actor, conversationId, test.request as any)).rejects.toMatchObject({ code: 'STALE_TASK' });
    expect(test.tx.learningCompanionTurn.create).not.toHaveBeenCalled();
  });
  it('admits only the exact completed Unified create turn using the dialog operator consent', async () => {
    const test = setupUnifiedCreate();

    await expect(test.service.prepareRoadmapAction(actor, conversationId, test.request as any))
      .resolves.toMatchObject({ actorId: actor.userId, conversationId, requestId: test.request.requestId });

    expect(test.conversation.consentScope).toBe('CHAT_ONLY');
    expect(test.createdAction.input.actionBinding.unifiedTurnId).toBe(unifiedTurnId);
    expect(test.createdAction.input.actionBinding.operatorConsent).toEqual(test.request.operatorConsent);
    expect(test.operatorTasks.assertAdmissionInTransaction).toHaveBeenCalledOnce();
  });

  it('recovers the exact PREPARED Unified handoff against the current Unified profile', async () => {
    const test = setupUnifiedCreate();
    const prepared = await test.service.prepareRoadmapAction(actor, conversationId, test.request as any);
    const handoff = { ...test.createdAction, conversation: test.conversation };
    test.prisma.learningCompanionTurn.findFirst.mockImplementation(async ({ where }: any) => where.id === unifiedTurnId ? test.sourceTurn : handoff);

    await expect(test.service.recoverRoadmapAction(actor, conversationId, {
      recovery: true, requestId: test.request.requestId,
      expectedRevision: test.request.expectedRevision, operatorConsent: test.request.operatorConsent,
    })).resolves.toMatchObject({ actorId: actor.userId, conversationId, requestId: test.request.requestId });
    expect(prepared).toMatchObject({ actorId: actor.userId, conversationId, requestId: test.request.requestId });
  });

  it('rejects Unified handoff recovery after the conversation route profile changes', async () => {
    const test = setupUnifiedCreate();
    await test.service.prepareRoadmapAction(actor, conversationId, test.request as any);
    const handoff = { ...test.createdAction, conversation: test.conversation };
    test.prisma.learningCompanionTurn.findFirst.mockImplementation(async ({ where }: any) => where.id === unifiedTurnId ? test.sourceTurn : handoff);
    (test.service as any).config.profileVersion = test.profile.profileVersion;
    (test.service as any).config.termsVersion = test.profile.termsVersion;
    test.profile.profileVersion = 'new-unified-profile';

    await expect(test.service.recoverRoadmapAction(actor, conversationId, {
      recovery: true, requestId: test.request.requestId,
      expectedRevision: test.request.expectedRevision, operatorConsent: test.request.operatorConsent,
    })).rejects.toMatchObject({ code: 'CONSENT_STALE' });
  });

  it.each([
    ['turn belongs to another actor', { turn: { ownerId: 'learner-2' } }, 'STALE_TASK'],
    ['turn belongs to another conversation', { turn: { conversationId: 'different-conversation' } }, 'STALE_TASK'],
    ['turn is not complete', { turn: { status: 'RUNNING' } }, 'STALE_TASK'],
    ['run belongs to another actor', { run: { ownerId: 'learner-2' } }, 'STALE_TASK'],
    ['run belongs to another conversation', { run: { conversationId: 'different-conversation' } }, 'STALE_TASK'],
    ['run is not complete', { run: { status: 'RUNNING' } }, 'STALE_TASK'],
    ['run is expired', { run: { payloadExpiresAt: new Date(Date.now() - 60_000) } }, 'STALE_TASK'],
    ['turn input names a different run', { turn: { input: { unified: { runId: 'different-run', purpose: 'MAIN' } } } }, 'STALE_TASK'],
    ['decision goal differs from request', { goal: 'Learn Java' }, 'STALE_TASK'],
    ['conversation profile is stale', { conversation: { profileVersion: 'old-profile' } }, 'CONSENT_STALE'],
    ['run profile is stale', { run: { profileVersion: 'old-profile' } }, 'CONSENT_STALE'],
  ])('rejects when the %s', async (_name, overrides, code) => {
    const test = setupUnifiedCreate(overrides as any);

    await expect(test.service.prepareRoadmapAction(actor, conversationId, test.request as any))
      .rejects.toMatchObject({ code });

    expect(test.tx.learningCompanionTurn.create).not.toHaveBeenCalled();
  });

  it('keeps CHAT_ONLY conversations blocked when the source turn binding is omitted', async () => {
    const test = setupUnifiedCreate();
    const { unifiedTurnId: _ignored, ...legacyRequest } = test.request;

    await expect(test.service.prepareRoadmapAction(actor, conversationId, legacyRequest as any))
      .rejects.toMatchObject({ code: 'CONSENT_STALE' });

    expect(test.tx.learningCompanionTurn.create).not.toHaveBeenCalled();
  });

  it('does not accept extra roadmap IDs or backup consent on a turn-bound create', async () => {
    for (const extra of [
      { selectedSkillRoadmapIds: ['skill.react'] },
      { backupConsent: { termsVersion: 'backup-v1', profileVersion: 'backup-profile-v1', accepted: true } },
    ]) {
      const test = setupUnifiedCreate({ request: extra });
      await expect(test.service.prepareRoadmapAction(actor, conversationId, test.request as any))
        .rejects.toMatchObject({ code: 'OUTSIDE_SCOPE' });
      expect(test.tx.learningCompanionTurn.create).not.toHaveBeenCalled();
    }
  });
});

describe('Unified PREPARE_ITEM_EDIT operator handoff', () => {
  const editPlanId = '1682db3a-7e53-4b86-b55c-11706c35e9b6';
  const groupId = 'bc7924e0-2983-46e6-b7d7-ae8aeefb6d26';

  function setupUnifiedItemEdit(overrides: { planIdInTurn?: string; turnStatus?: string; actionBindingOverrides?: Record<string, unknown> } = {}) {
    const summary = 'Them Docker vao lo trinh Backend';
    const requestBody = {
      action: 'PREPARE_ITEM_EDIT' as const,
      requestId: '7b43a722-21b5-4604-b679-9df7756e6271',
      expectedRevision: 3,
      unifiedTurnId,
      operation: 'ITEM_ADD' as const,
      recipe: {
        schemaVersion: 2 as const,
        planId: editPlanId,
        expectedRevision: 2,
        mode: 'ITEM_ADD' as const,
        itemId: 'docker',
        sourceRoadmapId: 'roadmap.backend',
        sourcePlacementId: 'placement.docker',
        groupId,
        importance: 'RECOMMENDED' as const,
      },
      operatorConsent: { termsVersion: 'operator-terms-v1', profileVersion: 'operator-profile-v1', accepted: true as const },
    };
    const base = setupUnifiedCreate({
      turn: {
        status: overrides.turnStatus ?? 'COMPLETED',
        result: {
          answer: {
            groundingStatus: 'GENERAL',
            blocks: [{ text: 'De xuat them Docker vao nhom nen tang.', evidence: 'GENERAL', citationRefs: [] }],
            actionDecision: {
              kind: 'PREPARE_ITEM_EDIT',
              operation: 'ITEM_ADD',
              summary,
              target: { kind: 'MY_ROADMAP', planId: overrides.planIdInTurn ?? editPlanId, expectedRevision: 2 },
            },
          },
        },
      },
    });
    const startedTasks: any[] = [];
    const bindUpdatedTurns: any[] = [];
    (base.operatorTasks as any).start = vi.fn(async (_actor: any, input: any) => {
      startedTasks.push(input);
      return { id: '5a555555-5555-4555-8555-555555555555' };
    });
    (base.tx as any).learningOperatorTask = {
      findFirst: vi.fn(async () => ({
        id: '5a555555-5555-4555-8555-555555555555',
        ownerId: actor.userId,
        requestId: requestBody.requestId,
        kind: 'EDIT_OWNED_ROADMAP',
        payload: { operations: ['ITEM_ADD'], recipe: requestBody.recipe },
      })),
    };
    (base.tx as any).learningCompanionTurn.updateMany = vi.fn(async (args: any) => {
      bindUpdatedTurns.push(args);
      return { count: 1 };
    });
    (base.tx as any).learningCompanionTurn.update = vi.fn(async (args: any) => {
      bindUpdatedTurns.push(args);
      return args.data;
    });
    return {
      service: base.service,
      conversation: base.conversation,
      sourceTurn: base.sourceTurn,
      tx: base.tx,
      prisma: base.prisma,
      get createdAction() { return base.createdAction; },
      request: requestBody,
      startedTasks,
      bindUpdatedTurns,
      operatorTasks: base.operatorTasks,
    };
  }

  it('refreshes the current operator consent profile before preparing a structural edit', async () => {
    const test = setupUnifiedItemEdit();
    test.operatorTasks.policy = {
      ...test.operatorTasks.policy,
      profileVersion: 'stale-profile',
      provider: { ...test.operatorTasks.policy.provider, termsVersion: 'stale-terms' },
    };
    test.operatorTasks.refreshRuntimePolicy = vi.fn(async () => {
      test.operatorTasks.policy = {
        ...test.operatorTasks.policy,
        profileVersion: test.request.operatorConsent.profileVersion,
        provider: { ...test.operatorTasks.policy.provider, termsVersion: test.request.operatorConsent.termsVersion },
      };
    });

    await expect(test.service.prepareRoadmapAction(actor, conversationId, test.request as any))
      .resolves.toMatchObject({ requestId: test.request.requestId, kind: 'EDIT_OWNED_ROADMAP' });

    expect(test.operatorTasks.refreshRuntimePolicy).toHaveBeenCalledOnce();
    expect(test.operatorTasks.refreshRuntimePolicy).toHaveBeenCalledWith(actor);
  });

  it('prepares and binds EDIT_OWNED_ROADMAP handoff for exact matching target planId', async () => {
    const test = setupUnifiedItemEdit();
    const prepared = await test.service.prepareRoadmapAction(actor, conversationId, test.request as any);

    expect(prepared).toMatchObject({
      actorId: actor.userId,
      conversationId,
      requestId: test.request.requestId,
      kind: 'EDIT_OWNED_ROADMAP',
      operations: ['ITEM_ADD'],
    });
    expect(test.createdAction.input.actionBinding).toMatchObject({
      kind: 'EDIT_OWNED_ROADMAP',
      operations: ['ITEM_ADD'],
      recipe: test.request.recipe,
    });

    test.prisma.learningCompanionTurn.findUnique = vi.fn(async () => test.createdAction);
    await expect(test.service.prepareRoadmapAction(actor, conversationId, test.request as any)).resolves.toEqual(prepared);
    expect(test.tx.learningCompanionTurn.create).toHaveBeenCalledOnce();

    const handoff = { ...test.createdAction, conversation: test.conversation };
    test.prisma.learningCompanionTurn.findFirst = vi.fn(async ({ where }: any) => (where.id === unifiedTurnId ? test.sourceTurn : handoff));
    test.tx.learningCompanionTurn.findUnique = vi.fn(async () => handoff);

    const bound = await test.service.bindAdmittedRoadmapAction(actor, conversationId, test.request.requestId, {
      taskId: prepared.taskId,
      requestId: test.request.requestId,
      status: 'QUEUED',
      controlEpoch: 1,
      replayed: false,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    expect(bound).toMatchObject({ conversationId, taskId: '5a555555-5555-4555-8555-555555555555' });
    expect(test.startedTasks[0]).toMatchObject({
      kind: 'EDIT_OWNED_ROADMAP',
      operations: ['ITEM_ADD'],
      recipe: test.request.recipe,
    });
    expect(test.bindUpdatedTurns[0].data.input.actionBinding.phase).toBe('BOUND');
  });

  it('rejects PREPARE_ITEM_EDIT when target planId differs or source turn is stale', async () => {
    const mismatch = setupUnifiedItemEdit({ planIdInTurn: '2682db3a-7e53-4b86-b55c-11706c35e9b6' });
    await expect(mismatch.service.prepareRoadmapAction(actor, conversationId, mismatch.request as any))
      .rejects.toMatchObject({ code: 'STALE_TASK' });

    const incomplete = setupUnifiedItemEdit({ turnStatus: 'RUNNING' });
    await expect(incomplete.service.prepareRoadmapAction(actor, conversationId, incomplete.request as any))
      .rejects.toMatchObject({ code: 'STALE_TASK' });
    expect(mismatch.tx.learningCompanionTurn.create).not.toHaveBeenCalled();
    expect(incomplete.tx.learningCompanionTurn.create).not.toHaveBeenCalled();
  });
});

describe('Unified payload scrub on delete and expiry', () => {
  it('tombstones unified runs, sessions, child tasks, artifacts and clears reservation snapshots without deleting accounting', async () => {
    const stepUpdates: any[] = [];
    const runUpdates: any[] = [];
    const sessionUpdates: any[] = [];
    const childUpdates: any[] = [];
    const artifactUpdates: any[] = [];
    const tx = {
      aiUnifiedRun: {
        findMany: vi.fn(async () => [{ id: 'run-1', status: 'RUNNING' }]),
        updateMany: vi.fn(async (args) => { runUpdates.push(args); return { count: 1 }; }),
      },
      aiRunStepReservation: {
        updateMany: vi.fn(async (args) => { stepUpdates.push(args); return { count: 1 }; }),
      },
      aiStudySession: {
        updateMany: vi.fn(async (args) => { sessionUpdates.push(args); return { count: 1 }; }),
      },
      aiChildTask: {
        updateMany: vi.fn(async (args) => { childUpdates.push(args); return { count: 1 }; }),
      },
      aiUnifiedArtifact: {
        updateMany: vi.fn(async (args) => { artifactUpdates.push(args); return { count: 1 }; }),
      },
    };
    const service = new CompanionService({} as never, { enabled: true } as never, {} as never, {} as never, async () => {}, {} as never);
    await (service as any).scrubUnifiedConversationPayloads(tx, conversationId, actor.userId, new Date('2026-12-04T12:00:00Z'), true);
    expect(stepUpdates[0].data.inputSnapshot).toBeDefined();
    expect(runUpdates.some(u => u.data.status === 'CANCELLED' && u.data.contextPacket !== undefined)).toBe(true);
    expect(sessionUpdates[0].data).toMatchObject({ status: 'CANCELLED', goal: null, feedback: null, hint: null, explanation: null, summary: null });
    expect(childUpdates.some(u => u.data.status === 'CANCELLED' && u.data.result !== undefined)).toBe(true);
    expect(artifactUpdates[0].data).toMatchObject({ status: 'DELETED' });
  });
});

it('keeps the action card without echoing the generated goal as learner input', async () => {
  for (const phase of ['PREPARED', 'BOUND'] as const) {
    const { service, findFirst } = setup(undefined, phase);
    const turn = await findFirst();
    const input = { ...turn.input, goal: turn.input.actionBinding.goal };
    const view = (actionBinding: object) => service['readTurnView']({ ...turn, revision: 1, sequence: 2,
      acceptedAt: new Date(), updatedAt: new Date(), input: { ...input, actionBinding } } as never, 'ACTIVE');
    const linked = await view({ ...input.actionBinding, unifiedTurnId: conversationId });
    expect(linked.inputText).toBeUndefined();
    expect(linked.actionRef ?? linked.actionRecovery).toBeDefined();
    expect((await view(input.actionBinding)).inputText).toBe(input.goal);
  }
});
