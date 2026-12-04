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

  it('creates a fresh GOAL_TO_SKILLS handoff with selectedSkillRoadmapIds and preserves lookup-only recovery across PREPARED and BOUND phases', async () => {
    const freshRequestId = 'd1d2d3d4-1111-4111-8111-111111111111';
    const selectedSkills = ['skill.sql', 'skill.postgres'];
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
