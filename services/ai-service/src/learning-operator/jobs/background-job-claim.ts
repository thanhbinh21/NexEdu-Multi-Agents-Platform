import { serviceBodyHash } from '@lms/nestjs-common';
import {
  aiBackgroundJobAnySchema,
  researchCapacityPolicyV1Schema,
  type AiBackgroundJobAny,
  type ResearchCapacityPolicyV1,
} from '@lms/types';
import type { Prisma } from '../../generated/prisma/index.js';
import { DEFAULT_CAPACITY_POLICY } from '../../learning-research/research-scheduling.js';

export type ExecutionSlotLane = 'INTERACTIVE' | 'RESEARCH';

type UnifiedTurnIdentity = { input?: unknown; conversation?: { engineVersion?: unknown } };

export function isReadOnlyUnifiedCompanionTurn(turn: UnifiedTurnIdentity): boolean {
  const input = turn.input;
  if (turn.conversation?.engineVersion !== 'UNIFIED_V1' || !input || typeof input !== 'object' || Array.isArray(input)) return false;
  const value = input as Record<string, unknown>;
  const unified = value.unified;
  if (!unified || typeof unified !== 'object' || Array.isArray(unified)) return false;
  const identity = unified as Record<string, unknown>;
  return identity.schemaVersion === 1 && typeof identity.runId === 'string'
    && (identity.purpose === 'MAIN' || identity.purpose === 'STUDY')
    && !Object.hasOwn(value, 'kind') && !Object.hasOwn(value, 'actionBinding')
    && !Object.hasOwn(value, 'imageRefs') && !Object.hasOwn(value, 'backupConsent')
    && value.mode !== 'PRACTICE';
}

const ACTIVE_INTERACTIVE_TURN_STATUSES = ['RUNNING'];
const ACTIVE_INTERACTIVE_OPERATOR_STATUSES = ['RUNNING', 'APPLY_QUEUED', 'VERIFYING'];
const ACTIVE_RESEARCH_STATUSES = ['QUEUED', 'PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING'];

/**
 * Shared DB execution slot allocator (§10.1 / WP3).
 * Caller MUST hold ai_runtime_authorities['ai'] FOR UPDATE + operatorAdmissionLock
 * (and researchAdmissionLock for RESEARCH) before invoking.
 *
 * - Lane INTERACTIVE: scans both learning_companion_turns and learning_operator_tasks
 *   for unexpired leases (slots 1..interactiveReservedSlots), serializing actors except read-only
 *   Unified Main/Study turns in distinct conversations. Owner operations remain actor-exclusive.
 * - Lane RESEARCH: scans research_tasks for unexpired leases (slots 0..researchSlots-1),
 *   enforcing per-actor researchExecutionsPerActor cap.
 */
export async function allocateExecutionSlot(
  tx: Prisma.TransactionClient,
  params: {
    lane: ExecutionSlotLane;
    ownerId: string;
    targetId: string;
    targetConversationId?: string;
    target?: UnifiedTurnIdentity;
    policy?: ResearchCapacityPolicyV1;
    now?: Date;
  },
): Promise<number | null> {
  const policy = researchCapacityPolicyV1Schema.parse(params.policy ?? DEFAULT_CAPACITY_POLICY);
  const now = params.now ?? new Date();

  if (params.lane === 'INTERACTIVE') {
    const [activeTurns, activeOperators] = await Promise.all([
      tx.learningCompanionTurn.findMany({
        where: {
          status: { in: ACTIVE_INTERACTIVE_TURN_STATUSES },
          workerSlot: { not: null },
          leaseUntil: { gt: now },
        },
        select: { id: true, ownerId: true, workerSlot: true, conversationId: true, input: true,
          conversation: { select: { engineVersion: true } } },
      }),
      tx.learningOperatorTask.findMany({
        where: {
          status: { in: ACTIVE_INTERACTIVE_OPERATOR_STATUSES },
          workerSlot: { not: null },
          leaseUntil: { gt: now },
        },
        select: { id: true, ownerId: true, workerSlot: true },
      }),
    ]);

    const usedSlots = new Set<number>();
    for (const turn of activeTurns) {
      if (turn.id === params.targetId) continue;
      if (turn.ownerId === params.ownerId) {
        const canShareActor = params.targetConversationId !== undefined
          && turn.conversationId !== params.targetConversationId
          && isReadOnlyUnifiedCompanionTurn(turn)
          && params.target !== undefined && isReadOnlyUnifiedCompanionTurn(params.target);
        if (!canShareActor) return null;
      }
      if (typeof turn.workerSlot === 'number') usedSlots.add(turn.workerSlot);
    }
    for (const task of activeOperators) {
      if (task.id === params.targetId) continue;
      if (task.ownerId === params.ownerId) return null;
      if (typeof task.workerSlot === 'number') usedSlots.add(task.workerSlot);
    }

    for (let slot = 1; slot <= policy.interactiveReservedSlots; slot++) {
      if (!usedSlots.has(slot)) return slot;
    }
    return null;
  }

  // Lane RESEARCH: separate DB slot namespace 0..researchSlots - 1
  const activeResearch = await tx.researchTask.findMany({
    where: {
      status: { in: ACTIVE_RESEARCH_STATUSES },
      workerSlot: { not: null },
      leaseUntil: { gt: now },
    },
    select: { id: true, ownerId: true, workerSlot: true },
  });

  const usedSlots = new Set<number>();
  let actorActive = 0;
  for (const task of activeResearch) {
    if (task.id === params.targetId) continue;
    if (task.ownerId === params.ownerId) actorActive += 1;
    if (typeof task.workerSlot === 'number') usedSlots.add(task.workerSlot);
  }
  if (actorActive >= policy.researchExecutionsPerActor) return null;

  for (let slot = 0; slot < policy.researchSlots; slot++) {
    if (!usedSlots.has(slot)) return slot;
  }
  return null;
}

export function backgroundJobMatches(row: { id: string; schemaVersion: number; status: string; deliveryRevision: number; job: unknown }, job: AiBackgroundJobAny) {
  if (row.id !== job.jobId || row.deliveryRevision !== job.deliveryRevision) return false;
  return backgroundJobRefsMatch(row, job);
}

export function backgroundJobRefsMatch(row: { id: string; schemaVersion: number; status: string; job: unknown }, job: AiBackgroundJobAny) {
  if (row.id !== job.jobId || row.schemaVersion !== job.schemaVersion || row.status !== `V${job.schemaVersion}`) return false;
  const canonical = aiBackgroundJobAnySchema.safeParse(row.job);
  if (!canonical.success) return false;
  const { deliveryRevision: _canonicalRevision, ...canonicalRefs } = canonical.data;
  const { deliveryRevision: _eventRevision, ...eventRefs } = job;
  return serviceBodyHash(canonicalRefs) === serviceBodyHash(eventRefs);
}

export async function lockBackgroundJob(tx: Prisma.TransactionClient, job: AiBackgroundJobAny) {
  await tx.$queryRaw`SELECT id FROM ai_agent_job_outbox WHERE id = ${job.jobId} FOR UPDATE`;
  const row = await tx.aiAgentJobOutbox.findUnique({ where: { id: job.jobId } });
  return row && backgroundJobMatches(row, job) ? row : null;
}

export async function bindBackgroundJob(tx: Prisma.TransactionClient, job: AiBackgroundJobAny, leaseToken: number): Promise<boolean> {
  const row = await lockBackgroundJob(tx, job);
  if (!row || !['PENDING', 'DELIVERED', 'RETRY_WAIT', 'CLAIMED'].includes(row.deliveryState ?? '')) return false;
  const expectedStatus = `V${job.schemaVersion}`;
  const updated = await tx.aiAgentJobOutbox.updateMany({
    where: {
      id: row.id,
      schemaVersion: job.schemaVersion,
      status: expectedStatus,
      deliveryRevision: job.deliveryRevision,
      deliveryState: row.deliveryState,
    },
    data: { deliveryState: 'CLAIMED', boundLeaseToken: leaseToken, boundWriterGeneration: job.writerGeneration },
  });
  return updated.count === 1;
}
