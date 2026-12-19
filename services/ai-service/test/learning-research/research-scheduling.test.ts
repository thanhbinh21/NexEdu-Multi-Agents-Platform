import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CAPACITY_POLICY,
  loadAuthorityCapacityPolicy,
  selectResearchCandidates,
  type ResearchSchedulingRow,
} from '../../src/learning-research/research-scheduling.js';

const NOW = new Date('2026-12-01T10:05:00.000Z');
const t = (offsetSec: number) => new Date(NOW.getTime() + offsetSec * 1000);

describe('WP3 Research fair scheduling (selectResearchCandidates)', () => {
  it('honors the active authority capacity policy and keeps a conservative fallback', () => {
    const policy = {
      revision: 3,
      researchSlots: 20,
      interactiveReservedSlots: 2,
      maxOutstandingResearch: 100,
      maxOutstandingResearchPerActor: 8,
      researchExecutionsPerActor: 5,
      leaseMs: 30_000,
    };
    expect(loadAuthorityCapacityPolicy({ capacityRevision: 4, capacityPolicy: policy }))
      .toEqual({ ...policy, revision: 4 });
    expect(loadAuthorityCapacityPolicy(null)).toMatchObject({ researchSlots: 2, researchExecutionsPerActor: 1 });
    expect(loadAuthorityCapacityPolicy({ capacityPolicy: null }))
      .toMatchObject({ researchSlots: 2, researchExecutionsPerActor: 1 });
  });

  it('runs 2 different actors concurrently while 3rd waits, keeps per-actor FIFO, and prevents starvation via round-robin actorLastScheduledAt', () => {
    const rows: ResearchSchedulingRow[] = [
      // Actor A has 3 queued tasks (backlog)
      { taskId: 'A1', ownerId: 'actor-A', acceptedAt: t(-300), lastScheduledAt: null, actorLastScheduledAt: null, leaseUntil: null, dueAt: t(-10), status: 'QUEUED' },
      { taskId: 'A2', ownerId: 'actor-A', acceptedAt: t(-200), lastScheduledAt: null, actorLastScheduledAt: null, leaseUntil: null, dueAt: t(-10), status: 'QUEUED' },
      { taskId: 'A3', ownerId: 'actor-A', acceptedAt: t(-100), lastScheduledAt: null, actorLastScheduledAt: null, leaseUntil: null, dueAt: t(-10), status: 'QUEUED' },
      // Actor B and Actor C each have 1 queued task
      { taskId: 'B1', ownerId: 'actor-B', acceptedAt: t(-250), lastScheduledAt: null, actorLastScheduledAt: null, leaseUntil: null, dueAt: t(-10), status: 'QUEUED' },
      { taskId: 'C1', ownerId: 'actor-C', acceptedAt: t(-150), lastScheduledAt: null, actorLastScheduledAt: null, leaseUntil: null, dueAt: t(-10), status: 'QUEUED' },
    ];

    // Round 1: 2 Research slots -> A1 and B1 win (oldest heads among unscheduled actors), C1 waits
    const round1 = selectResearchCandidates(rows, DEFAULT_CAPACITY_POLICY, NOW);
    expect(round1).toEqual(['A1', 'B1']);

    // While A1 and B1 hold active unexpired leases -> 0 available slots
    const whileRunning: ResearchSchedulingRow[] = rows.map((r) =>
      r.taskId === 'A1' || r.taskId === 'B1'
        ? { ...r, status: 'PLANNING', lastScheduledAt: t(-5), actorLastScheduledAt: t(-5), leaseUntil: t(25) }
        : r.ownerId === 'actor-A'
          ? { ...r, actorLastScheduledAt: t(-5) }
          : r,
    );
    expect(selectResearchCandidates(whileRunning, DEFAULT_CAPACITY_POLICY, NOW)).toEqual([]);

    // A1 completes -> 1 slot free, B1 still running -> previously unscheduled C1 beats A2!
    const afterA1Completes: ResearchSchedulingRow[] = whileRunning.map((r) =>
      r.taskId === 'A1'
        ? { ...r, status: 'COMPLETED', leaseUntil: null }
        : r,
    );
    expect(selectResearchCandidates(afterA1Completes, DEFAULT_CAPACITY_POLICY, NOW)).toEqual(['C1']);

    // B1 completes while C1 is running -> A2 (FIFO head of A) runs next (not A3!)
    const afterB1Completes: ResearchSchedulingRow[] = afterA1Completes.map((r) =>
      r.taskId === 'B1'
        ? { ...r, status: 'COMPLETED', leaseUntil: null }
        : r.taskId === 'C1'
          ? { ...r, status: 'PLANNING', lastScheduledAt: t(-2), actorLastScheduledAt: t(-2), leaseUntil: t(28) }
          : r,
    );
    expect(selectResearchCandidates(afterB1Completes, DEFAULT_CAPACITY_POLICY, NOW)).toEqual(['A2']);
  });

  it('enforces researchExecutionsPerActor <= 1 even when second global Research slot is free', () => {
    const rows: ResearchSchedulingRow[] = [
      { taskId: 'A1', ownerId: 'actor-A', acceptedAt: t(-300), lastScheduledAt: t(-10), actorLastScheduledAt: t(-10), leaseUntil: t(20), dueAt: t(-10), status: 'COLLECTING' },
      { taskId: 'A2', ownerId: 'actor-A', acceptedAt: t(-200), lastScheduledAt: null, actorLastScheduledAt: t(-10), leaseUntil: null, dueAt: t(-10), status: 'QUEUED' },
    ];
    expect(selectResearchCandidates(rows, DEFAULT_CAPACITY_POLICY, NOW)).toEqual([]);
  });

  it('ignores CANCELLED, EXPIRED, FAILED, and not-yet-due tasks', () => {
    const rows: ResearchSchedulingRow[] = [
      { taskId: 'T-cancel', ownerId: 'actor-A', acceptedAt: t(-300), lastScheduledAt: null, actorLastScheduledAt: null, leaseUntil: null, dueAt: t(-10), status: 'CANCELLED' },
      { taskId: 'T-exp', ownerId: 'actor-B', acceptedAt: t(-290), lastScheduledAt: null, actorLastScheduledAt: null, leaseUntil: null, dueAt: t(-10), status: 'EXPIRED' },
      { taskId: 'T-future', ownerId: 'actor-C', acceptedAt: t(-280), lastScheduledAt: null, actorLastScheduledAt: null, leaseUntil: null, dueAt: t(30), status: 'QUEUED' },
      { taskId: 'T-ok', ownerId: 'actor-D', acceptedAt: t(-100), lastScheduledAt: null, actorLastScheduledAt: null, leaseUntil: null, dueAt: t(-1), status: 'QUEUED' },
    ];
    expect(selectResearchCandidates(rows, DEFAULT_CAPACITY_POLICY, NOW)).toEqual(['T-ok']);
  });
});
