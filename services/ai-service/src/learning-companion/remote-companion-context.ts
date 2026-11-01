import { companionContextResolutionSchema, type CompanionContextRef, type CompanionContextResolution } from '@lms/types';
import type { RemoteOwnerClient } from '../owner/remote-owner.client.js';
import type { TaskActor } from '../learning-operator/operator-task.service.js';

export class RemoteCompanionContextResolver {
  constructor(readonly owner: RemoteOwnerClient) {}

  async resolveCompanionContexts(actor: TaskActor, refs: CompanionContextRef[], signal: AbortSignal): Promise<CompanionContextResolution> {
    const response = await this.owner.resolveContext({ actorId: actor.userId, refs }, { traceId: actor.traceId }, signal);
    return companionContextResolutionSchema.parse({ contexts: response.contexts, rejected: [] });
  }

  async queryUserRoadmaps(actor: TaskActor, signal?: AbortSignal) {
    return this.owner.queryUserRoadmaps(actor.userId, { traceId: actor.traceId }, signal);
  }

  async getUserRoadmapDetail(actor: TaskActor, roadmapId: string, signal?: AbortSignal) {
    return this.owner.getUserRoadmapDetail(actor.userId, roadmapId, { traceId: actor.traceId }, signal);
  }
}
