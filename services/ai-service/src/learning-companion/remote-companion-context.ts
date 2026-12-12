import { agentOwnedRoadmapReadArgsV1Schema, agentRoadmapDetailArgsV1Schema, companionContextResolutionSchema, type AgentOwnedRoadmapReadArgsV1, type AgentRoadmapDetailArgsV1, type CompanionContextRef, type CompanionContextResolution } from '@lms/types';
import type { RemoteOwnerClient } from '../integrations/learning/remote-owner.client.js';
import type { TaskActor } from '../learning-operator/operator-task.service.js';

export class RemoteCompanionContextResolver {
  constructor(readonly owner: RemoteOwnerClient) {}

  async resolveCompanionContexts(actor: TaskActor, refs: CompanionContextRef[], signal: AbortSignal,
    options?: { includeLearningEvidence?: boolean }): Promise<CompanionContextResolution> {
    const response = await this.owner.resolveContext({ actorId: actor.userId, refs,
      ...(options?.includeLearningEvidence ? { includeLearningEvidence: true } : {}) }, { traceId: actor.traceId }, signal);
    return companionContextResolutionSchema.parse({ contexts: response.contexts, rejected: [] });
  }

  async queryUserRoadmaps(actor: TaskActor, signal?: AbortSignal, query?: AgentOwnedRoadmapReadArgsV1) {
    const readQuery = query ? { version: 1 as const, ...agentOwnedRoadmapReadArgsV1Schema.parse(query) } : undefined;
    return this.owner.queryUserRoadmaps(actor.userId, { traceId: actor.traceId }, signal, readQuery);
  }

  async getUserRoadmapDetail(actor: TaskActor, roadmapId: string, signal?: AbortSignal, query?: AgentRoadmapDetailArgsV1) {
    const readQuery = query ? { version: 1 as const, ...agentRoadmapDetailArgsV1Schema.parse(query) } : undefined;
    return this.owner.getUserRoadmapDetail(actor.userId, roadmapId, { traceId: actor.traceId }, signal, readQuery);
  }
}
