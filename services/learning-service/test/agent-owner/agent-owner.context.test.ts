import { describe, expect, it, vi } from 'vitest';
import type { TaskActor } from '../../src/modules/agent-owner/operator/operator-task.service.js';
import type { ResolvedCompanionContext } from '@lms/types';
import { AgentOwnerService } from '../../src/modules/agent-owner/agent-owner.service.js';
import { AgentOwnerController } from '../../src/modules/agent-owner/agent-owner.controller.js';
import { AgentAiClient } from '../../src/modules/agent-owner/clients/ai-service-client.js';
import { personalFingerprint, PersonalRoadmapError } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap-command.js';

const actorId = 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a23';
const traceId = 'trace-owner-context';
const refs = [{ kind: 'MY_ROADMAP' as const, id: '528253b1-4717-4ff3-b460-bf21c3f58a22' }];
const context: ResolvedCompanionContext = {
  ref: refs[0]!, title: 'My roadmap', scope: 'Roadmap structure only', freshness: { contentHash: 'a'.repeat(64), roadmapRevision: 2 },
  readable: true, providerDisposition: 'LOCAL_ONLY', omittedFields: ['notes'],
  sourceSummary: [{ id: refs[0]!.id, kind: 'ROADMAP', locator: 'owner roadmap structure' }],
};

describe('Owner composed-child cancellation', () => {
  it('reads only the exact actor-owned hashed cancellation receipt without incrementing its epoch', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const requestId = '44444444-4444-4444-8444-444444444444';
    const request = { taskId, requestId, expectedTaskRevision: 2, controlEpoch: 4, action: 'CANCEL' as const };
    const result = { taskId, requestId, expectedTaskRevision: 2, controlEpoch: 5, action: 'CANCEL', status: 'CANCELLED', replayed: false };
    const receipt = { hash: personalFingerprint(request), request, result };
    const fence = { taskId, ownerId: actorId, controlEpoch: 5, controls: { receipts: { [requestId]: receipt } } };
    const assertActive = vi.fn(async () => undefined);
    const service = new AgentOwnerService({ agentOwnerTaskFence: { findUnique: vi.fn(async () => fence) } } as any, {} as any, {} as any, assertActive);
    const actor = { userId: actorId, userRole: 'learner', traceId };
    await expect(service.findCancellationReceipt(actor, taskId, requestId)).resolves.toEqual({ invalidation: request, ownerAck: { ...result, replayed: true } });
    expect(fence.controlEpoch).toBe(5);
    await expect(service.findCancellationReceipt({ ...actor, userId: 'other' }, taskId, requestId)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    receipt.hash = '0'.repeat(64);
    await expect(service.findCancellationReceipt(actor, taskId, requestId)).rejects.toMatchObject({ code: 'INTEGRITY_FAILURE' });
  });

  it.each([[true, 'CANCELLED'], [false, 'CANCELLED'], [true, 'COMMITTED']] as const)('requires a matching server-owned parent binding before issuing Learning cancellation authority (%s, %s)', async (matching, status) => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const parentTurnId = '22222222-2222-4222-8222-222222222222';
    const conversationId = '33333333-3333-4333-8333-333333333333';
    const requestId = '44444444-4444-4444-8444-444444444444';
    const ai = vi.spyOn(AgentAiClient.prototype, 'request').mockResolvedValue({ taskId, revision: 2, status: 'WAITING_CONFIRMATION',
      ownerControlEpoch: 4, operationId: null, proposalRevision: null, operationStatus: null,
      compositionBinding: { parentTurnId: matching ? parentTurnId : requestId, conversationId } });
    const invalidate = vi.fn(async () => ({ taskId, requestId, action: 'CANCEL', status,
      expectedTaskRevision: 2, controlEpoch: status === 'COMMITTED' ? 4 : 5, replayed: false }));
    const res: any = { status: vi.fn(), json: vi.fn() };
    res.status.mockReturnValue(res); res.json.mockReturnValue(res);
    try {
      await new AgentOwnerController({ invalidate, findCancellationReceipt: vi.fn(async () => null) } as any).cancelComposedChild(taskId,
        { headers: { 'x-trace-id': traceId } } as any, res, { actorId, parentTurnId, conversationId, requestId });
      expect(res.status).toHaveBeenCalledWith(matching ? 200 : 403);
      if (matching) expect(invalidate).toHaveBeenCalledWith(expect.objectContaining({ issuer: 'learning-service',
        audience: 'learning-service', actorId, taskId, purpose: 'agent-owner:invalidate' }),
      expect.objectContaining({ taskId, requestId, expectedTaskRevision: 2, controlEpoch: 4, action: 'CANCEL' }));
      else expect(invalidate).not.toHaveBeenCalled();
    } finally { ai.mockRestore(); }
  });
  it.each([false, true])('replays the original Owner invalidation after AI publishes a newer local task revision (receipt race: %s)', async race => {
    const actorId = 'nexedu-canonical-student-free';
    const taskId = '11111111-1111-4111-8111-111111111111';
    const requestId = '44444444-4444-4444-8444-444444444444';
    const parentTurnId = '22222222-2222-4222-8222-222222222222';
    const conversationId = '33333333-3333-4333-8333-333333333333';
    const invalidation = { taskId, requestId, expectedTaskRevision: 2, controlEpoch: 4, action: 'CANCEL' };
    const ownerAck = { taskId, requestId, expectedTaskRevision: 2, controlEpoch: 5, action: 'CANCEL', status: 'CANCELLED', replayed: true };
    const ai = vi.spyOn(AgentAiClient.prototype, 'request').mockResolvedValue({ taskId, revision: 3, status: 'WAITING_CONFIRMATION',
      ownerControlEpoch: 4, operationId: null, proposalRevision: null, operationStatus: null, compositionBinding: { parentTurnId, conversationId } });
    const invalidate = vi.fn(async () => { throw new PersonalRoadmapError('REQUEST_MISMATCH', 409, 'Mismatch'); });
    const findCancellationReceipt = vi.fn().mockResolvedValueOnce(race ? null : { invalidation, ownerAck }).mockResolvedValue({ invalidation, ownerAck });
    const res: any = { status: vi.fn(), json: vi.fn() }; res.status.mockReturnValue(res); res.json.mockReturnValue(res);
    try {
      await new AgentOwnerController({ invalidate, findCancellationReceipt } as any)
        .cancelComposedChild(taskId, { headers: { 'x-trace-id': traceId } } as any, res, { actorId, parentTurnId, conversationId, requestId });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: { invalidation, ownerAck } }));
      expect(invalidate).toHaveBeenCalledTimes(race ? 1 : 0);
    } finally { ai.mockRestore(); }
  });
});

describe('AgentOwnerService.resolveContext', () => {
  it('rechecks the signed actor and resolves context without creating a task fence', async () => {
    const assertActive = vi.fn(async (actor: TaskActor) => {
      expect(actor).toEqual({ userId: actorId, userRole: 'learner', traceId });
    });
    const resolveCompanionContexts = vi.fn(async () => ({ contexts: [context], rejected: [] }));
    const service = new AgentOwnerService({} as never, {} as never, {} as never, assertActive,
      { resolveCompanionContexts } as never);

    await expect(service.resolveContext({ traceId }, { actorId, refs })).resolves.toEqual({ contexts: [context] });
    expect(assertActive).toHaveBeenCalledOnce();
    expect(resolveCompanionContexts).toHaveBeenCalledWith({ userId: actorId, userRole: 'learner', traceId }, refs, expect.any(AbortSignal));
  });

  it('fails closed when any requested context is rejected or not LOCAL_ONLY', async () => {
    const resolveCompanionContexts = vi.fn(async () => ({ contexts: [], rejected: [{ index: 0, reason: 'NOT_FOUND_OR_UNAVAILABLE' as const }] }));
    const service = new AgentOwnerService({} as never, {} as never, {} as never, vi.fn(async () => undefined),
      { resolveCompanionContexts } as never);

    await expect(service.resolveContext({ traceId }, { actorId, refs })).rejects.toMatchObject({ code: 'CONTEXT_UNAVAILABLE' });
  });

  it('queries active user roadmaps truthfully from PersonalRoadmapService', async () => {
    const assertActive = vi.fn(async () => undefined);
    const summaries = { roadmaps: [
      { id: 'roadmap-1', title: 'Full Stack Java', status: 'ACTIVE', revision: 2, itemCount: 5, updatedAt: '2026-10-31T00:00:00Z' },
    ] };
    const owner = { listAgentRoadmapSummaries: vi.fn(async () => summaries) };
    const service = new AgentOwnerService({} as never, owner as never, {} as never, assertActive);

    const result = await service.queryUserRoadmaps({ userId: actorId, userRole: 'learner', traceId });
    expect(result).toEqual(summaries);
    expect(owner.listAgentRoadmapSummaries).toHaveBeenCalledWith(actorId);
  });

  it('forwards the validated owner search query after rechecking the actor', async () => {
    const query = { version: 1, query: 'Docker', itemQuery: 'compose', status: 'ARCHIVED', limit: 10 };
    const owner = { listAgentRoadmapSummaries: vi.fn(async () => ({ version: 1, status: 'NO_MATCH', data: [], complete: true })) };
    const assertActive = vi.fn(async () => undefined);
    const service = new AgentOwnerService({} as never, owner as never, {} as never, assertActive);
    const queryRoadmaps = service.queryUserRoadmaps as unknown as (actor: TaskActor, query: typeof query) => Promise<unknown>;

    await queryRoadmaps.call(service, { userId: actorId, userRole: 'learner', traceId }, query);

    expect(assertActive).toHaveBeenCalledOnce();
    expect(owner.listAgentRoadmapSummaries).toHaveBeenCalledWith(actorId, query);
  });

  it('returns only the owner service public projection for roadmap detail', async () => {
    const assertActive = vi.fn(async () => undefined);
    const publicProjection = { id: 'roadmap-1', title: 'Full Stack Java', status: 'ACTIVE', revision: 2,
      groups: [{ title: 'Backend', order: 0 }], items: [{ itemId: 'item.java', title: 'Java', summary: 'Language basics', groupTitle: 'Backend', order: 0, prerequisites: [] }] };
    const owner = { getAgentRoadmapDetail: vi.fn(async () => publicProjection), get: vi.fn() };
    const service = new AgentOwnerService({} as never, owner as never, {} as never, assertActive);

    const result = await service.getRoadmapDetail({ userId: actorId, userRole: 'learner', traceId }, 'roadmap-1');
    expect(result).toEqual(publicProjection);
    expect(owner.getAgentRoadmapDetail).toHaveBeenCalledWith(actorId, 'roadmap-1');
    expect(owner.get).not.toHaveBeenCalled();
  });
});
