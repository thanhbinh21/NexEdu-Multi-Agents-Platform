import { z } from 'zod';
import { inferenceFallbackV1Schema } from '../infrastructure/llm/inference-fallback.js';
import {
  operatorDecisionSchema,
  operatorExecutionModeSchema,
  operatorOperationStatusSchema,
  ownerDispatchResolutionSchema,
  operatorReasonClaimSchema,
  operatorTaskKindSchema,
  operatorTaskStatusSchema,
  aiPendingActionV1Schema,
  aiHarnessObservationSchema,
  aiHarnessProjectionSchema,
  aiHarnessReasonSchema,
  ownerPreparedProposalSchema,
  ownerItemPruningSchema,
  validatePersonalRoadmapDocument,
  type OperatorTaskMessage,
  type OperatorTaskOutcome,
  type OperatorTaskView,
  type AiPendingActionV1,
  type AiHarnessProjection,
  type PersonalRoadmapDocument,
  type PersonalRoadmapEditPreviewV1,
  type PersonalRoadmapItemActionPreviewV2,
} from '@lms/types';
import type { LearningOperatorOperation, LearningOperatorTask } from '../generated/prisma/index.js';
import { legacyOperatorTaskMessages, maskOperatorGoal, operatorError } from './operator-task.service.js';
import { compactOperatorCheckpoint } from '../agent-core/tools/operator-provider-protocol.js';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function projectPendingAction(input: unknown): AiPendingActionV1 {
  const parsed = aiPendingActionV1Schema.safeParse(input);
  if (!parsed.success) throw operatorError('INTEGRITY_FAILURE', 500);
  return parsed.data;
}

function databaseEnum<T extends string>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw operatorError('INTEGRITY_FAILURE', 500);
  return parsed.data;
}

function safeOutcomeReason(value: unknown, kind?: string): string {
  if (typeof value !== 'string') return 'UNAVAILABLE';
  if (kind === 'APPLIED_THEN_CHANGED' && value === 'LATER_DOCUMENT_REVISION'
    || kind === 'APPLIED_THEN_LEARNING_CHANGED' && value === 'LATER_LEARNING_EPOCH') return 'STALE_PROPOSAL';
  const parsed = aiHarnessReasonSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  if (value === 'LOCAL_QUOTA_DENIED' || value === 'PROVIDER_RATE_LIMITED') return 'QUOTA_EXCEEDED';
  if (value === 'OWNER_READBACK_VERIFIED' && ['COMPLETE', 'APPLIED_THEN_CHANGED', 'APPLIED_THEN_LEARNING_CHANGED'].includes(kind ?? '')) {
    return value;
  }
  if (['READBACK_MISMATCH', 'RECEIPT_MISMATCH', 'RECOVERY_EVIDENCE_INVALID'].includes(value)) return 'INTEGRITY_FAILURE';
  return 'UNAVAILABLE';
}

function safeOutcome(value: unknown): OperatorTaskOutcome | undefined {
  if (!record(value)) return undefined;
  const resolution = ownerDispatchResolutionSchema.safeParse(value);
  if (resolution.success && resolution.data.kind === 'NO_EFFECT_FENCED') return { reason: 'NO_EFFECT_FENCED' };
  if (value.status === 'APPLIED_UNVERIFIED') {
    return { status: 'APPLIED_UNVERIFIED', ...(typeof value.planId === 'string' ? { planId: value.planId } : {}) };
  }
  if (typeof value.kind !== 'string' || typeof value.reason !== 'string') {
    return typeof value.reason === 'string' ? { reason: safeOutcomeReason(value.reason) } : undefined;
  }
  if (value.kind === 'COMPLETE' && typeof value.planId === 'string' && Number.isSafeInteger(value.committedRevision) && Number.isSafeInteger(value.currentRevision)) {
    return { kind: 'COMPLETE', reason: safeOutcomeReason(value.reason, value.kind), planId: value.planId, committedRevision: value.committedRevision as number, currentRevision: value.currentRevision as number };
  }
  if (value.kind === 'APPLIED_THEN_CHANGED' || value.kind === 'APPLIED_THEN_LEARNING_CHANGED') {
    return {
      kind: value.kind, reason: safeOutcomeReason(value.reason, value.kind), ...(typeof value.planId === 'string' ? { planId: value.planId } : {}),
      ...(Number.isSafeInteger(value.committedRevision) ? { committedRevision: value.committedRevision as number } : {}),
      ...(Number.isSafeInteger(value.currentRevision) ? { currentRevision: value.currentRevision as number } : {}),
    };
  }
  if (value.kind === 'APPLIED_UNVERIFIED' || value.kind === 'UNKNOWN' || value.kind === 'INTEGRITY_FAILURE') {
    return {
      kind: value.kind, reason: safeOutcomeReason(value.reason, value.kind), ...(typeof value.planId === 'string' ? { planId: value.planId } : {}),
      ...(Number.isSafeInteger(value.committedRevision) ? { committedRevision: value.committedRevision as number } : {}),
      ...(Number.isSafeInteger(value.currentRevision) ? { currentRevision: value.currentRevision as number } : {}),
    };
  }
  return undefined;
}

/** Verifies persisted Learning Owner proof across canonical ack and journal proof shapes. */
export function operatorOperationProofMatches(input: {
  ownerId?: unknown;
  taskId?: unknown;
  operation?: Record<string, unknown> | null;
  outcome?: Record<string, unknown> | null;
}): boolean {
  const op = input.operation ?? undefined;
  const outcome = input.outcome ?? undefined;
  const receiptRef = typeof op?.receiptKey === 'string' && op.receiptKey.length > 0 ? op.receiptKey : undefined;
  const proof = op && record(op.proof) ? op.proof : undefined;
  const outcomePlanId = typeof outcome?.planId === 'string' && outcome.planId.length > 0 ? outcome.planId : undefined;
  const committedRevision = typeof outcome?.committedRevision === 'number' && Number.isSafeInteger(outcome.committedRevision)
    ? outcome.committedRevision : undefined;
  if (!op || op.status !== 'COMMITTED' || !receiptRef || !proof || !outcome || !outcomePlanId || committedRevision === undefined) {
    return false;
  }
  if (typeof op.planId === 'string' && op.planId !== outcomePlanId) return false;
  const isOwnerCommandAck = Object.hasOwn(proof, 'proofLocator')
    || (Object.hasOwn(proof, 'commandId') && !Object.hasOwn(proof, 'taskId') && !Object.hasOwn(proof, 'operationId'));
  if (isOwnerCommandAck) {
    const readback = record(proof.readback) ? proof.readback : undefined;
    return typeof op.commandId === 'string' && proof.commandId === op.commandId
      && proof.proofLocator === receiptRef
      && proof.planId === outcomePlanId
      && proof.revision === committedRevision
      && typeof proof.ownerEpoch === 'number' && Number.isSafeInteger(proof.ownerEpoch) && proof.ownerEpoch >= 1
      && (!readback || (readback.planId === outcomePlanId && (readback.kind === outcome.kind
        || readback.kind === 'COMPLETE' && ['APPLIED_THEN_CHANGED', 'APPLIED_THEN_LEARNING_CHANGED'].includes(String(outcome.kind)))
        && readback.committedRevision === committedRevision));
  }
  const proofOwnerId = proof.ownerId ?? proof.actorId;
  const proofRevision = proof.planRevision ?? proof.committedRevision;
  return (input.ownerId === undefined || proofOwnerId === input.ownerId)
    && (input.taskId === undefined || proof.taskId === input.taskId)
    && proof.operationId === op.id
    && proof.planId === outcomePlanId
    && proofRevision === committedRevision
    && (!Object.hasOwn(proof, 'commandId') || proof.commandId === undefined || proof.commandId === op.commandId)
    && (!Object.hasOwn(proof, 'recipeHash') || proof.recipeHash === undefined || proof.recipeHash === op.recipeHash)
    && (!Object.hasOwn(proof, 'effectiveHash') || proof.effectiveHash === undefined || proof.effectiveHash === op.effectiveHash);
}

export function operatorTaskView(
  task: LearningOperatorTask,
  op?: LearningOperatorOperation | null,
  readback?: unknown,
  evaluationEvidenceAllowed = false,
  dispatch: { requestId?: string; certainty: AiHarnessProjection['dispatchCertainty'] } = { certainty: 'NOT_SENT' },
  origin?: { conversationId: string; turnId: string },
): OperatorTaskView {
  const kind = databaseEnum(operatorTaskKindSchema, task.kind);
  const status = databaseEnum(operatorTaskStatusSchema, task.status);
  const executionMode = databaseEnum(operatorExecutionModeSchema, task.executionMode);
  const checkpoint = record(task.checkpoint) ? task.checkpoint : undefined;
  const payload = record(task.payload) ? task.payload : undefined;
  const rawProjection = op && record(op.projection) ? op.projection : undefined;
  // Older archive rows persisted the owner's current ACTIVE snapshot instead of the desired post-confirm state.
  const projection = rawProjection && kind === 'ARCHIVE_CREATED_PLAN' && rawProjection.status === 'ACTIVE'
    ? { ...rawProjection, status: 'ARCHIVED' } : rawProjection;
  const recipe = op && record(op.payload) ? op.payload : undefined;
  const observations = Array.isArray(checkpoint?.observations) ? checkpoint.observations : [];
  const conversation = Array.isArray(checkpoint?.conversation) ? checkpoint.conversation.flatMap((entry) =>
    record(entry) && typeof entry.question === 'string' && typeof entry.answer === 'string'
      ? [{ question: maskOperatorGoal(entry.question).slice(0, 500), answer: maskOperatorGoal(entry.answer).slice(0, 4000) }] : []).slice(-3) : [];
  const messages: OperatorTaskMessage[] = [];
  const createdAt = task.acceptedAt instanceof Date ? task.acceptedAt.toISOString() : new Date(0).toISOString();
  if (typeof payload?.goal === 'string') messages.push({ id: task.id, role: 'user', text: maskOperatorGoal(payload.goal).slice(0, 4000), createdAt });
  if (Array.isArray(payload?.messages)) {
    for (const row of payload.messages.slice(-32)) {
      if (!record(row) || typeof row.id !== 'string' || !['user', 'assistant'].includes(String(row.role))
        || typeof row.text !== 'string' || typeof row.createdAt !== 'string') continue;
      messages.push({
        id: row.id.slice(0, 120), role: row.role as 'user' | 'assistant',
        text: maskOperatorGoal(row.text).slice(0, row.role === 'user' ? 4000 : 1000), createdAt: row.createdAt,
      });
    }
  } else {
    messages.push(...legacyOperatorTaskMessages(task.id, checkpoint, task.acceptedAt));
  }
  const proposal: OperatorTaskView['proposal'] = op && projection ? {
    operationId: op.id,
    revision: op.proposalRevision,
    ...(Number.isSafeInteger(projection.revision) ? { planRevision: projection.revision as number } : {}),
    recipeHash: op.recipeHash,
    effectiveHash: op.effectiveHash,
    operationStatus: databaseEnum(operatorOperationStatusSchema, op.status),
    ...(typeof projection.title === 'string' ? { title: projection.title } : {}),
    ...(typeof projection.status === 'string' ? { status: projection.status } : {}),
    ...(projection.append !== undefined ? (() => {
      const parsed = ownerPreparedProposalSchema.shape.preview.safeParse(projection.append);
      if (!parsed.success || parsed.data.kind !== 'ADD_SKILL') throw operatorError('INTEGRITY_FAILURE', 500);
      return { append: parsed.data };
    })() : {}),
    ...(projection.edit !== undefined ? (() => {
      const parsed = ownerPreparedProposalSchema.shape.preview.safeParse(projection.edit);
      if (!parsed.success || parsed.data.kind !== 'EDIT_OWNED_ROADMAP') throw operatorError('INTEGRITY_FAILURE', 500);
      const operationKind = parsed.data.operation.kind;
      return { edit: operationKind.startsWith('ITEM_')
        ? parsed.data as unknown as PersonalRoadmapItemActionPreviewV2
        : parsed.data as unknown as PersonalRoadmapEditPreviewV1 };
    })() : {}),
    ...(projection.structureEdit !== undefined ? (() => {
      const parsed = ownerPreparedProposalSchema.shape.preview.safeParse(projection.structureEdit);
      if (!parsed.success || parsed.data.kind !== 'EDIT_COMPOSED_STRUCTURE') throw operatorError('INTEGRITY_FAILURE', 500);
      const { kind: _k, ...rest } = parsed.data;
      return { structureEdit: { ...rest, resultingDocument: parsed.data.resultingDocument as PersonalRoadmapDocument } };
    })() : {}),
    ...(projection.composition !== undefined ? (() => {
      const parsed = ownerPreparedProposalSchema.shape.preview.safeParse(projection.composition);
      if (!parsed.success || parsed.data.kind !== 'COMPOSED_ROADMAP') throw operatorError('INTEGRITY_FAILURE', 500);
      const { kind: _k, ...rest } = parsed.data;
      return { composition: { ...rest, document: parsed.data.document as PersonalRoadmapDocument } };
    })() : {}),
    ...(typeof projection.sourceRoadmapId === 'string' || projection.sourceRoadmapId === null ? { sourceRoadmapId: projection.sourceRoadmapId } : {}),
    ...(projection.document !== undefined && validatePersonalRoadmapDocument(projection.document).errors.length === 0
      ? { document: projection.document as unknown as PersonalRoadmapDocument } : {}),
    ...(projection.itemPruning !== undefined ? (() => {
      const parsed = ownerItemPruningSchema.safeParse(projection.itemPruning);
      if (!parsed.success) throw operatorError('INTEGRITY_FAILURE', 500);
      return { itemPruning: parsed.data };
    })() : {}),
    skillRoadmapIds: Array.isArray(recipe?.skills) ? recipe.skills.flatMap((skill) => record(skill) && record(skill.catalogRef)
      && skill.catalogRef.kind === 'ROADMAP' && typeof skill.catalogRef.id === 'string' ? [skill.catalogRef.id] : []) : [],
    ...(Array.isArray(projection.reasonClaims) ? (() => {
      const parsed = z.array(operatorReasonClaimSchema).max(20).safeParse(projection.reasonClaims);
      if (!parsed.success) throw operatorError('INTEGRITY_FAILURE', 500);
      return { reasonClaims: parsed.data };
    })() : {}),
    ...(kind === 'ARCHIVE_CREATED_PLAN' ? (() => {
      const changes = projection.changesSinceCreate;
      const sourceTaskId = z.string().uuid().safeParse(payload?.sourceTaskId);
      if (typeof projection.planId !== 'string' || typeof projection.title !== 'string' || !Number.isSafeInteger(projection.revision)
        || projection.status !== 'ARCHIVED' || !sourceTaskId.success || !record(changes)
        || !['documentChanged', 'localStateChanged', 'learningProgressChanged', 'titleChanged'].every(key => typeof changes[key] === 'boolean')) {
        throw operatorError('INTEGRITY_FAILURE', 500);
      }
      return { archive: {
        sourceTaskId: sourceTaskId.data,
        planId: projection.planId, title: projection.title, revision: projection.revision as number, status: 'ARCHIVED' as const,
        changesSinceCreate: {
          documentChanged: changes.documentChanged as boolean, localStateChanged: changes.localStateChanged as boolean,
          learningProgressChanged: changes.learningProgressChanged as boolean, titleChanged: changes.titleChanged as boolean,
        },
      } };
    })() : {}),
  } : undefined;
  const outcome = safeOutcome(readback ?? task.outcome);
  const outcomeRecord = record(outcome) ? outcome as Record<string, unknown> : undefined;
  const inferenceFallback = inferenceFallbackV1Schema.safeParse(checkpoint?.inferenceFallback);
  const backupAnswered = inferenceFallback.success && inferenceFallback.data.state === 'COMPLETED';
  const ownerReceiptRef = typeof op?.receiptKey === 'string' && op.receiptKey.length > 0 ? op.receiptKey : undefined;
  const ownerProofMatches = operatorOperationProofMatches({
    ownerId: task.ownerId,
    taskId: task.id,
    operation: op ?? undefined,
    outcome: outcomeRecord,
  });
  const ownerDefinitiveVerified = op?.status === 'COMMITTED' && ownerProofMatches
    && (outcome?.kind === 'COMPLETE' || outcome?.kind === 'APPLIED_THEN_CHANGED' || outcome?.kind === 'APPLIED_THEN_LEARNING_CHANGED');
  const state: AiHarnessProjection['state'] = op?.status === 'UNKNOWN' || outcome?.kind === 'UNKNOWN'
    || (dispatch.certainty === 'UNKNOWN' && !backupAnswered && !ownerDefinitiveVerified && ['COMPLETED', 'PARTIAL', 'FAILED'].includes(status))
    || status === 'PARTIAL' && outcome?.reason === 'UNKNOWN_OUTCOME' ? 'UNKNOWN'
    : status === 'APPLY_QUEUED' ? 'EXECUTING' : status;
  const rawReason = record(outcome) ? outcome.reason : undefined;
  const projectedReason = rawReason === 'CAPACITY_UNAVAILABLE' ? 'UNAVAILABLE'
    : rawReason === 'LOCAL_QUOTA_DENIED' || rawReason === 'PROVIDER_RATE_LIMITED' ? 'QUOTA_EXCEEDED' : rawReason;
  const reason = aiHarnessReasonSchema.safeParse(projectedReason);
  const availability: AiHarnessProjection['availability'] = state === 'UNKNOWN' || reason.data === 'UNKNOWN_OUTCOME' ? 'UNKNOWN'
    : reason.data === 'QUOTA_EXCEEDED' ? 'QUOTA_EXCEEDED'
      : ['UNAVAILABLE', 'SOURCE_UNAVAILABLE', 'INTEGRITY_FAILURE', 'BUSY'].includes(reason.data ?? '')
        || ['PROVIDER_TIMEOUT', 'PROVIDER_RESPONSE_INVALID'].includes(String(rawReason)) ? 'UNAVAILABLE' : 'AVAILABLE';
  const latest = observations.at(-1);
  const latestObservation = record(latest) && record(latest.observation) ? latest.observation : undefined;
  const observationStatus = aiHarnessObservationSchema.shape.status.safeParse(latestObservation?.status);
  const observation = latestObservation && observationStatus.success && Array.isArray(latestObservation.sourceRefs)
    ? aiHarnessObservationSchema.parse({ status: observationStatus.data,
      sourceRefs: latestObservation.sourceRefs.filter((ref): ref is string => typeof ref === 'string').slice(0, 20),
      truncated: latestObservation.sourceRefs.length > 20 }) : undefined;
  const ownerVerified = status === 'COMPLETED' && outcome?.kind === 'COMPLETE';
  const ownerUnverified = outcome?.kind === 'APPLIED_UNVERIFIED' || outcomeRecord?.status === 'APPLIED_UNVERIFIED';
  const harness = aiHarnessProjectionSchema.parse({ version: 1, runId: task.id,
    ...(dispatch.requestId ? { requestId: dispatch.requestId } : {}),
    phase: op?.status === 'COMMITTED' || op?.status === 'UNKNOWN' ? 'OWNER_VERIFY'
      : op?.status === 'APPLYING' ? 'OWNER_EXECUTE' : op ? 'OWNER_PREPARE' : 'OPERATOR',
    state,
    availability,
    dispatchCertainty: dispatch.certainty,
    ...(inferenceFallback.success ? { inferenceRecovery: { mode: 'BACKUP',
      state: ['FAILED', 'PARTIAL', 'UNKNOWN', 'CANCELLED', 'EXPIRED'].includes(status) ? 'FAILED'
        : inferenceFallback.data.state } } : {}),
    ...(reason.success ? { reason: reason.data } : {}), ...(observation ? { observation } : {}),
    resultStatus: state === 'UNKNOWN' ? 'UNKNOWN' : ownerVerified ? 'OWNER_VERIFIED' : ownerUnverified ? 'OWNER_UNVERIFIED'
      : proposal ? 'PREVIEW' : status === 'COMPLETED' ? 'ANSWER' : status === 'FAILED' ? 'FAILED' : 'NONE',
  });
  const pendingAction = proposal && origin && (kind === 'GOAL_TO_SKILLS' || kind === 'EDIT_OWNED_ROADMAP') && task.expiresAt instanceof Date
    ? (() => {
        const append = recipe?.mode === 'ADD_SKILL';
        const edit = kind === 'EDIT_OWNED_ROADMAP' ? proposal.edit : undefined;
        const structureEdit = kind === 'EDIT_OWNED_ROADMAP' ? proposal.structureEdit : undefined;
        if (kind === 'EDIT_OWNED_ROADMAP' && !edit && !structureEdit) throw operatorError('INTEGRITY_FAILURE', 500);
        if (edit && edit.operation.kind !== recipe?.mode) throw operatorError('INTEGRITY_FAILURE', 500);
        if (structureEdit && recipe?.mode !== 'EDIT_COMPOSED_STRUCTURE') throw operatorError('INTEGRITY_FAILURE', 500);
        const planId = append && typeof recipe?.planId === 'string' ? recipe.planId : undefined;
        const expectedRevision = append && Number.isSafeInteger(recipe?.expectedRevision) ? Number(recipe.expectedRevision) : undefined;
        const composedRoadmapIds = proposal.composition?.publicSources.roadmapIds ?? [];
        const skillRefs = (Array.isArray(recipe?.skills) ? recipe.skills.flatMap(skill => record(skill) && record(skill.catalogRef)
          && skill.catalogRef.kind === 'ROADMAP' && typeof skill.catalogRef.id === 'string'
          ? [{ kind: 'SKILL_ROADMAP' as const, id: skill.catalogRef.id }] : [])
          : composedRoadmapIds.slice(0, 20).map(id => ({ kind: 'SKILL_ROADMAP' as const, id })));
        const ownerStatus = outcome?.kind === 'COMPLETE' || outcome?.kind === 'APPLIED_THEN_CHANGED'
          || outcome?.kind === 'APPLIED_THEN_LEARNING_CHANGED' || ownerUnverified;
        const verificationStatus = outcome?.kind === 'UNKNOWN' || outcome?.kind === 'INTEGRITY_FAILURE'
          || ownerStatus && !ownerProofMatches ? 'UNKNOWN'
          : ownerVerified && ownerProofMatches ? 'VERIFIED'
            : outcome?.kind === 'APPLIED_THEN_CHANGED' || outcome?.kind === 'APPLIED_THEN_LEARNING_CHANGED' ? 'APPLIED_THEN_CHANGED'
              : ownerUnverified ? 'APPLIED_UNVERIFIED' : undefined;
        const pendingState: AiPendingActionV1['state'] = verificationStatus === 'VERIFIED' ? 'COMPLETED'
          : verificationStatus === 'UNKNOWN' ? 'UNKNOWN'
          : verificationStatus === 'APPLIED_THEN_CHANGED' || verificationStatus === 'APPLIED_UNVERIFIED' ? 'PARTIAL'
            : state === 'COMPLETED' && verificationStatus !== 'VERIFIED' ? 'UNKNOWN' : state;
        const targetRefs = structureEdit
          ? [{ kind: 'MY_ROADMAP' as const, id: structureEdit.planId, revision: structureEdit.sourceRevision }]
          : edit
          ? [{ kind: 'MY_ROADMAP' as const, id: edit.planId, revision: edit.revision }]
          : append && planId && expectedRevision
          ? [{ kind: 'MY_ROADMAP' as const, id: planId, revision: expectedRevision },
            ...(typeof recipe?.skillRoadmapId === 'string' ? [{ kind: 'SKILL_ROADMAP' as const, id: recipe.skillRoadmapId }] : [])]
          : skillRefs;
        return projectPendingAction({ version: 1, lane: 'OPERATOR',
          operation: structureEdit ? 'EDIT_COMPOSED_STRUCTURE' : edit?.operation.kind ?? (append ? 'APPEND' : 'CREATE'), origin,
          targetRefs,
          expiresAt: task.expiresAt.toISOString(), state: pendingState, ...(reason.success ? { reason: reason.data } : {}),
          taskId: task.id, taskRevision: task.taskRevision, operationId: op!.id, proposalRevision: op!.proposalRevision,
          recipeHash: op!.recipeHash, effectiveHash: op!.effectiveHash,
          ...(structureEdit ? { planId: structureEdit.planId, expectedRevision: structureEdit.sourceRevision }
            : edit ? { planId: edit.planId, expectedRevision: edit.revision }
            : append && planId && expectedRevision ? { planId, expectedRevision } : {}),
          ...(verificationStatus ? { verification: { status: verificationStatus,
            ...(ownerReceiptRef ? { receiptRef: ownerReceiptRef } : {}),
            ...(ownerProofMatches && op ? { proofRef: op.id } : {}),
            ...(Number.isSafeInteger(outcomeRecord?.committedRevision)
              ? { appliedRevision: outcomeRecord!.committedRevision as number } : {}) } } : {}) });
      })()
    : undefined;
  return {
    taskId: task.id, revision: task.taskRevision, kind, status, executionMode,
    ...(typeof task.evalBatchId === 'string' ? { evalBatchId: task.evalBatchId } : {}),
    ...(typeof payload?.goal === 'string' ? { reviewedGoal: maskOperatorGoal(payload.goal) } : {}),
    ...(typeof checkpoint?.question === 'string' && (status === 'WAITING_INPUT' || status === 'WAITING_CONFIRMATION' && executionMode === 'OPERATOR')
      ? { question: maskOperatorGoal(checkpoint.question).slice(0, 500) } : {}),
    ...(conversation.length ? { conversation } : {}),
    ...(messages.length ? { messages } : {}),
    ...(evaluationEvidenceAllowed ? { evaluationEvidence: { conversation,
      ...(typeof checkpoint?.question === 'string' ? { question: maskOperatorGoal(checkpoint.question).slice(0, 500) } : {}),
      toolCalls: observations.slice(-12).flatMap(row => {
        if (!record(row) || typeof row.name !== 'string') return [];
        const parsed = operatorDecisionSchema.safeParse({ kind: 'tool', name: row.name, args: row.args });
        if (!parsed.success || parsed.data.kind !== 'tool') return [];
        const compact = compactOperatorCheckpoint({ observations: [row] }) as { observations: Array<{ observation: import('@lms/types').OperatorObservation }> };
        const args = Object.fromEntries(Object.entries(parsed.data.args).map(([key, value]) => [key,
          typeof value === 'string' ? maskOperatorGoal(value).slice(0, 200)
            : Array.isArray(value) ? value.map(item => typeof item === 'string' ? maskOperatorGoal(item).slice(0, 200) : item) : value]));
        return [{ name: parsed.data.name, args, observation: compact.observations[0]!.observation }];
      }),
    } } : {}),
    ...(proposal ? { proposal } : {}),
    ...(pendingAction ? { pendingAction } : {}),
    budget: { reservedUsdMicros: task.reservedUsdMicros.toString(), actualUsdMicros: task.actualUsdMicros.toString() },
    counters: { decisions: task.decisionCount, tools: task.toolCount },
    ...(outcome ? { outcome } : {}),
    harness,
    toolTrace: observations.flatMap((row) => record(row) && typeof row.name === 'string' && record(row.observation)
      && typeof row.observation.status === 'string' && Array.isArray(row.observation.sourceRefs)
      ? [{ name: row.name, status: row.observation.status, sourceRefs: row.observation.sourceRefs.filter((ref): ref is string => typeof ref === 'string') }] : []),
  };
}
