import { describe, expect, it, vi } from 'vitest';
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
  const operatorTasks = { policy: { enabled: true, allowedActors: [actor.userId], providerEnabled: false,
    version: 'terms-v1', profileVersion: 'profile-v1', manifestVersion: 'manifest-v1' }, getByRequestId, start };
  const service = new CompanionService({ learningCompanionTurn: { findFirst, findUnique } } as never,
    { enabled: true, mode: 'GEMINI', termsVersion: 'terms-v1', profileVersion: 'profile-v1' } as never,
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
});
