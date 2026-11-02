import { z } from 'zod';
import {
  operatorDecisionSchema,
  operatorExecutionModeSchema,
  operatorOperationStatusSchema,
  ownerDispatchResolutionSchema,
  operatorReasonClaimSchema,
  operatorTaskKindSchema,
  operatorTaskStatusSchema,
  ownerPreparedProposalSchema,
  validatePersonalRoadmapDocument,
  type OperatorTaskMessage,
  type OperatorTaskOutcome,
  type OperatorTaskView,
  type PersonalRoadmapDocument,
} from '@lms/types';
import type { LearningOperatorOperation, LearningOperatorTask } from '../generated/prisma/index.js';
import { legacyOperatorTaskMessages, maskOperatorGoal, operatorError } from './operator-task.service.js';
import { compactOperatorCheckpoint } from '../providers/operator-provider-protocol.js';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function databaseEnum<T extends string>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw operatorError('INTEGRITY_FAILURE', 500);
  return parsed.data;
}

function safeOutcome(value: unknown): OperatorTaskOutcome | undefined {
  if (!record(value)) return undefined;
  const resolution = ownerDispatchResolutionSchema.safeParse(value);
  if (resolution.success && resolution.data.kind === 'NO_EFFECT_FENCED') return { reason: 'NO_EFFECT_FENCED' };
  if (value.status === 'APPLIED_UNVERIFIED') {
    return { status: 'APPLIED_UNVERIFIED', ...(typeof value.planId === 'string' ? { planId: value.planId } : {}) };
  }
  if (typeof value.kind !== 'string' || typeof value.reason !== 'string') {
    return typeof value.reason === 'string' ? { reason: value.reason } : undefined;
  }
  if (value.kind === 'COMPLETE' && typeof value.planId === 'string' && Number.isSafeInteger(value.committedRevision) && Number.isSafeInteger(value.currentRevision)) {
    return { kind: 'COMPLETE', reason: value.reason, planId: value.planId, committedRevision: value.committedRevision as number, currentRevision: value.currentRevision as number };
  }
  if (value.kind === 'APPLIED_THEN_CHANGED' || value.kind === 'APPLIED_THEN_LEARNING_CHANGED') {
    return {
      kind: value.kind, reason: value.reason, ...(typeof value.planId === 'string' ? { planId: value.planId } : {}),
      ...(Number.isSafeInteger(value.committedRevision) ? { committedRevision: value.committedRevision as number } : {}),
      ...(Number.isSafeInteger(value.currentRevision) ? { currentRevision: value.currentRevision as number } : {}),
    };
  }
  if (value.kind === 'APPLIED_UNVERIFIED' || value.kind === 'UNKNOWN' || value.kind === 'INTEGRITY_FAILURE') {
    return {
      kind: value.kind, reason: value.reason, ...(typeof value.planId === 'string' ? { planId: value.planId } : {}),
      ...(Number.isSafeInteger(value.committedRevision) ? { committedRevision: value.committedRevision as number } : {}),
      ...(Number.isSafeInteger(value.currentRevision) ? { currentRevision: value.currentRevision as number } : {}),
    };
  }
  return undefined;
}

export function operatorTaskView(
  task: LearningOperatorTask,
  op?: LearningOperatorOperation | null,
  readback?: unknown,
  evaluationEvidenceAllowed = false,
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
    ...(typeof projection.sourceRoadmapId === 'string' || projection.sourceRoadmapId === null ? { sourceRoadmapId: projection.sourceRoadmapId } : {}),
    ...(projection.document !== undefined && validatePersonalRoadmapDocument(projection.document).errors.length === 0
      ? { document: projection.document as unknown as PersonalRoadmapDocument } : {}),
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
        return [{ name: parsed.data.name, args: parsed.data.args, observation: compact.observations[0]!.observation }];
      }),
    } } : {}),
    ...(proposal ? { proposal } : {}),
    budget: { reservedUsdMicros: task.reservedUsdMicros.toString(), actualUsdMicros: task.actualUsdMicros.toString() },
    counters: { decisions: task.decisionCount, tools: task.toolCount },
    ...(outcome ? { outcome } : {}),
    toolTrace: observations.flatMap((row) => record(row) && typeof row.name === 'string' && record(row.observation)
      && typeof row.observation.status === 'string' && Array.isArray(row.observation.sourceRefs)
      ? [{ name: row.name, status: row.observation.status, sourceRefs: row.observation.sourceRefs.filter((ref): ref is string => typeof ref === 'string') }] : []),
  };
}
