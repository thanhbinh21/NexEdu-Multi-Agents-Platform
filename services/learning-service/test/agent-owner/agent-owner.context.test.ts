import { describe, expect, it, vi } from 'vitest';
import type { TaskActor } from '../../src/learning-operator/operator-task.service.js';
import type { ResolvedCompanionContext } from '@lms/types';
import { AgentOwnerService } from '../../src/agent-owner/agent-owner.service.js';

const actorId = 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a23';
const traceId = 'trace-owner-context';
const refs = [{ kind: 'MY_ROADMAP' as const, id: '528253b1-4717-4ff3-b460-bf21c3f58a22' }];
const context: ResolvedCompanionContext = {
  ref: refs[0]!, title: 'My roadmap', scope: 'Roadmap structure only', freshness: { contentHash: 'a'.repeat(64), roadmapRevision: 2 },
  readable: true, providerDisposition: 'LOCAL_ONLY', omittedFields: ['notes'],
  sourceSummary: [{ id: refs[0]!.id, kind: 'ROADMAP', locator: 'owner roadmap structure' }],
};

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
