import { companionContextResolutionSchema, type CompanionContextRef, type CompanionContextResolution } from '@lms/types';
import type { RemoteOwnerClient } from '../owner/remote-owner.client.js';
import type { TaskActor } from '../learning-operator/operator-task.service.js';

export class RemoteCompanionContextResolver {
  constructor(private readonly owner: RemoteOwnerClient) {}

  async resolveCompanionContexts(actor: TaskActor, refs: CompanionContextRef[], signal: AbortSignal): Promise<CompanionContextResolution> {
    const response = await this.owner.resolveContext({ actorId: actor.userId, refs }, { traceId: actor.traceId }, signal);
    return companionContextResolutionSchema.parse({ contexts: response.contexts, rejected: [] });
  }
}
