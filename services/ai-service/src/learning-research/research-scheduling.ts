import { createHash } from 'node:crypto';
import {
  researchCapacityPolicyV1Schema,
  type ResearchCapacityPolicyV1,
  type ResearchTaskStatus,
} from '@lms/types';

export const DEFAULT_CAPACITY_POLICY: ResearchCapacityPolicyV1 = Object.freeze({
  revision: 1,
  researchSlots: 2,
  interactiveReservedSlots: 2,
  maxOutstandingResearch: 20,
  maxOutstandingResearchPerActor: 8,
  researchExecutionsPerActor: 1,
  leaseMs: 30_000,
});

const ACTIVE_STATUSES = new Set<string>(['QUEUED', 'PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING']);

export type ResearchSchedulingRow = {
  taskId: string;
  ownerId: string;
  acceptedAt: Date;
  lastScheduledAt: Date | null;
  /** DB aggregate MAX(last_scheduled_at) across all retained tasks for this actor. */
  actorLastScheduledAt: Date | null;
  leaseUntil: Date | null;
  dueAt: Date;
  status: ResearchTaskStatus | string;
};

export function loadAuthorityCapacityPolicy(authority?: {
  capacityPolicy?: unknown;
  capacityRevision?: number | null;
} | null): ResearchCapacityPolicyV1 {
  if (!authority) return DEFAULT_CAPACITY_POLICY;
  const parsed = researchCapacityPolicyV1Schema.safeParse(authority.capacityPolicy);
  if (parsed.success) {
    return {
      ...parsed.data,
      revision: Math.max(parsed.data.revision, authority.capacityRevision ?? 1),
    };
  }
  return {
    ...DEFAULT_CAPACITY_POLICY,
    revision: Math.max(1, authority.capacityRevision ?? 1),
  };
}

function stableActorHash(ownerId: string): string {
  return createHash('sha256').update(ownerId).digest('hex');
}

/**
 * Pure fair scheduling selection (§10.2 / WP3).
 * - Excludes terminal tasks and tasks not yet due (`dueAt > now`).
 * - Counts unexpired active Research leases globally and per actor.
 * - Keeps per-actor FIFO by `(acceptedAt ASC, taskId ASC)` for unstarted/eligible tasks.
 * - Round-robins eligible actors by lowest `actorLastScheduledAt` (null first),
 *   tie-breaking by `(oldest head acceptedAt ASC, stableActorHash ASC)`.
 * - Never exceeds available Research slots (`policy.researchSlots - activeGlobal`).
 */
export function selectResearchCandidates(
  rows: readonly ResearchSchedulingRow[],
  policy: ResearchCapacityPolicyV1,
  now: Date,
): string[] {
  const validatedPolicy = researchCapacityPolicyV1Schema.parse(policy);
  const nowMs = now.getTime();

  let activeGlobal = 0;
  const activePerActor = new Map<string, number>();
  const actorAggregateLastScheduled = new Map<string, number | null>();

  for (const row of rows) {
    // Track DB-supplied aggregate actorLastScheduledAt (prefer latest non-null)
    const rowActorTs = row.actorLastScheduledAt?.getTime() ?? row.lastScheduledAt?.getTime() ?? null;
    const prevActorTs = actorAggregateLastScheduled.get(row.ownerId) ?? null;
    if (rowActorTs !== null && (prevActorTs === null || rowActorTs > prevActorTs)) {
      actorAggregateLastScheduled.set(row.ownerId, rowActorTs);
    } else if (!actorAggregateLastScheduled.has(row.ownerId)) {
      actorAggregateLastScheduled.set(row.ownerId, null);
    }

    if (!ACTIVE_STATUSES.has(row.status)) continue;
    const hasUnexpiredLease = row.leaseUntil !== null && row.leaseUntil.getTime() > nowMs;
    if (hasUnexpiredLease) {
      activeGlobal += 1;
      activePerActor.set(row.ownerId, (activePerActor.get(row.ownerId) ?? 0) + 1);
    }
  }

  const availableSlots = validatedPolicy.researchSlots - activeGlobal;
  if (availableSlots <= 0) return [];

  // Group eligible unleased due tasks per actor (excluding actors already at researchExecutionsPerActor)
  const candidatesByActor = new Map<string, ResearchSchedulingRow[]>();
  for (const row of rows) {
    if (!ACTIVE_STATUSES.has(row.status)) continue;
    const hasUnexpiredLease = row.leaseUntil !== null && row.leaseUntil.getTime() > nowMs;
    if (hasUnexpiredLease) continue;
    if (row.dueAt.getTime() > nowMs) continue;
    if ((activePerActor.get(row.ownerId) ?? 0) >= validatedPolicy.researchExecutionsPerActor) continue;

    let list = candidatesByActor.get(row.ownerId);
    if (!list) {
      list = [];
      candidatesByActor.set(row.ownerId, list);
    }
    list.push(row);
  }

  // Pick FIFO head task per eligible actor: (acceptedAt ASC, taskId ASC)
  const actorHeads: Array<{
    ownerId: string;
    head: ResearchSchedulingRow;
    actorLastScheduledMs: number | null;
    actorHash: string;
  }> = [];

  for (const [ownerId, list] of candidatesByActor.entries()) {
    list.sort((a, b) => a.acceptedAt.getTime() - b.acceptedAt.getTime() || a.taskId.localeCompare(b.taskId));
    actorHeads.push({
      ownerId,
      head: list[0]!,
      actorLastScheduledMs: actorAggregateLastScheduled.get(ownerId) ?? null,
      actorHash: stableActorHash(ownerId),
    });
  }

  // Round-robin: lowest actorLastScheduledAt (null first), tie -> oldest head acceptedAt, stable actor hash
  actorHeads.sort((a, b) => {
    if (a.actorLastScheduledMs === null && b.actorLastScheduledMs !== null) return -1;
    if (a.actorLastScheduledMs !== null && b.actorLastScheduledMs === null) return 1;
    if (a.actorLastScheduledMs !== null && b.actorLastScheduledMs !== null && a.actorLastScheduledMs !== b.actorLastScheduledMs) {
      return a.actorLastScheduledMs - b.actorLastScheduledMs;
    }
    const accDiff = a.head.acceptedAt.getTime() - b.head.acceptedAt.getTime();
    if (accDiff !== 0) return accDiff;
    return a.actorHash.localeCompare(b.actorHash);
  });

  return actorHeads.slice(0, availableSlots).map((entry) => entry.head.taskId);
}
