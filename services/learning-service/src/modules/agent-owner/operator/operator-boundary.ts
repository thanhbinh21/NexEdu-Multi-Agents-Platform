import type { Prisma } from '../../../generated/prisma/index.js';
import type { OperatorReadbackOutcome } from '@lms/types';
import { PersonalRoadmapError, personalFingerprint } from '../../roadmap-knowledge/roadmap/personal-roadmap-command.js';

export const operatorJson = (value: unknown) => value as Prisma.InputJsonValue;
export const operatorError = (reason: string, status = 409) => new PersonalRoadmapError(reason, status, reason);

export interface TaskPolicy {
  enabled: boolean; allowApply: boolean; version: string; manifestVersion: string; profileVersion: string;
  allowedActors: readonly string[];
  maxLiveTasks: number; maxActorTasks: number; maxSlots: number;
  taskTtlMs: number; workingTtlMs: number; metadataTtlMs: number;
  maxActiveMs: number; maxCalls: number; maxTools: number; leaseMs: number;
  evaluationProfile?: { mode: 'DETERMINISTIC' | 'AI_WORKFLOW'; batchId: string; batchStartDay: Date; profileVersion: string; allowedActors: readonly string[] };
  providerEnabled?: boolean;
  fixtureTextHashes?: readonly string[];
  provider?: { termsVersion: string; profileVersion: string };
}

export interface TaskActor { userId: string; userRole: string; traceId: string }

export interface OperatorProof {
  ownerId: string; taskId?: string; operationId?: string; planId: string; planRevision: number; progressRevision: number;
  title: string; status: string; documentHash: string; initStateHash: string;
  recipeHash?: string; effectiveHash?: string; payloadHash?: string; commandId?: string; sourceRoadmapId?: string | null;
}

type VerificationSnapshot = {
  ownerId: string; planId: string; title: string; status: string; planRevision: number;
  document: unknown; learningState: unknown; progressRevision: number; sourceRoadmapId: string | null;
};

export function verifyOperatorSnapshot(proof: OperatorProof | null, current: VerificationSnapshot): OperatorReadbackOutcome {
  if (!proof) return { kind: 'APPLIED_UNVERIFIED', reason: 'MISSING_COMMIT_PROOF', planId: current.planId, currentRevision: current.planRevision };
  if (proof.ownerId !== current.ownerId || proof.planId !== current.planId || current.planRevision < proof.planRevision) return {
    kind: 'INTEGRITY_FAILURE', reason: 'IDENTITY_OR_REVISION_MISMATCH', planId: current.planId,
    committedRevision: proof.planRevision, currentRevision: current.planRevision,
  };
  if (current.planRevision > proof.planRevision) return { kind: 'APPLIED_THEN_CHANGED', reason: 'LATER_DOCUMENT_REVISION', planId: current.planId,
    committedRevision: proof.planRevision, currentRevision: current.planRevision };
  const sourceChanged = Object.prototype.hasOwnProperty.call(proof, 'sourceRoadmapId')
    ? current.sourceRoadmapId !== proof.sourceRoadmapId : current.sourceRoadmapId !== null;
  if (current.title !== proof.title || current.status !== proof.status
    || sourceChanged || personalFingerprint(current.document) !== proof.documentHash) return {
    kind: 'INTEGRITY_FAILURE', reason: 'DOCUMENT_MISMATCH', planId: current.planId,
    committedRevision: proof.planRevision, currentRevision: current.planRevision,
  };
  if (personalFingerprint(current.learningState) !== proof.initStateHash) {
    return current.progressRevision > proof.progressRevision
      ? { kind: 'APPLIED_THEN_LEARNING_CHANGED', reason: 'LATER_LEARNING_EPOCH', planId: current.planId, committedRevision: proof.planRevision, currentRevision: current.planRevision }
      : { kind: 'INTEGRITY_FAILURE', reason: 'LOCAL_STATE_MISMATCH', planId: current.planId, committedRevision: proof.planRevision, currentRevision: current.planRevision };
  }
  return { kind: 'COMPLETE', reason: 'OWNER_READBACK_VERIFIED', planId: current.planId,
    committedRevision: proof.planRevision, currentRevision: current.planRevision };
}
