type OwnerCommandProof = {
  ownerId: string;
  planId: string;
  planRevision: number;
  taskId: string;
  operationId: string;
  commandId: string;
  payloadHash: string;
  recipeHash: string;
  effectiveHash: string;
  documentHash: string;
  initStateHash: string;
  ownerEpoch: number;
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function ownerProof(value: unknown): OwnerCommandProof | null {
  if (!record(value) || typeof value.ownerId !== 'string' || typeof value.planId !== 'string'
    || typeof value.taskId !== 'string' || typeof value.operationId !== 'string' || typeof value.commandId !== 'string'
    || typeof value.payloadHash !== 'string' || typeof value.recipeHash !== 'string' || typeof value.effectiveHash !== 'string'
    || typeof value.documentHash !== 'string' || typeof value.initStateHash !== 'string'
    || !Number.isSafeInteger(value.planRevision) || !Number.isSafeInteger(value.ownerEpoch)) return null;
  return value as unknown as OwnerCommandProof;
}

export function verifiedAgentCreatedPlanIds(
  ownerId: string,
  candidatePlanIds: string[],
  commands: Array<{ state?: unknown; kind?: unknown; commitProof?: unknown; readback?: unknown }>,
): Set<string> {
  const candidates = new Set(candidatePlanIds);
  const verified = new Set<string>();
  for (const command of commands) {
    if (command.state !== 'COMMITTED' || (command.kind !== 'SKILLS' && command.kind !== 'COMPOSED_ROADMAP')) continue;
    const proof = ownerProof(command.commitProof);
    const readback = command.readback;
    if (!proof || proof.ownerId !== ownerId || !candidates.has(proof.planId) || !record(readback)) continue;
    if (readback.kind !== 'COMPLETE' || readback.reason !== 'OWNER_READBACK_VERIFIED' || readback.planId !== proof.planId
      || readback.committedRevision !== proof.planRevision || readback.currentRevision !== proof.planRevision) continue;
    verified.add(proof.planId);
  }
  return verified;
}
