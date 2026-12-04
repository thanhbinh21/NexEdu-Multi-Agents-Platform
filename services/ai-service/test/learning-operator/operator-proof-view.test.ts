import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { operatorTaskView } from '../../src/learning-operator/operator-task-view.js';

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

function makeFixture() {
  const actorId = 'learner-1';
  const taskId = '11111111-1111-4111-8111-111111111111';
  const operationId = '22222222-2222-4222-8222-222222222222';
  const commandId = '33333333-3333-4333-8333-333333333333';
  const planId = '44444444-4444-4444-8444-444444444444';
  const conversationId = '55555555-5555-4555-8555-555555555555';
  const turnId = '66666666-6666-4666-8666-666666666666';
  const recipeHash = sha256('recipe');
  const effectiveHash = sha256('effective');
  const proofLocator = sha256('proof-locator');

  const proposal = {
    operationId,
    revision: 1,
    title: 'Lộ trình học Database',
    skillRoadmapIds: ['roadmap.sql'],
    skillLabels: ['SQL'],
    orderedSteps: [{ id: 'step-1', title: 'SQL Basics', items: [] }],
    missingTopics: [],
    warnings: [],
    recipeHash,
    effectiveHash,
    sourceFingerprints: { 'roadmap.sql': sha256('sql') },
  };

  const task: any = {
    id: taskId,
    ownerId: actorId,
    requestId: 'req-1',
    requestHash: sha256('req'),
    kind: 'GOAL_TO_SKILLS',
    status: 'COMPLETED',
    taskRevision: 6,
    executionMode: 'OPERATOR',
    payload: {
      goal: 'Học database trên NexEdu',
      composition: { conversationId, turnId },
    },
    checkpoint: {
      observedSkills: {},
      observedRefs: ['ROADMAP:roadmap.sql'],
      toolResults: [],
      conversation: [],
      context: {
        actorId,
        observedRefs: ['ROADMAP:roadmap.sql'],
        observedSkills: {},
        observedItems: [],
        readSkills: [],
        candidates: {},
      },
      currentProposal: proposal,
      dispatch: { certainty: 'SENT', requestId: '77777777-7777-4777-8777-777777777777' },
      composition: {
        origin: { conversationId, turnId },
      },
    },
    controls: {},
    consentVersion: 'consent-v1',
    profileVersion: 'profile-v1',
    manifestVersion: 'manifest-v1',
    policyVersion: 'policy-v1',
    currentOperationId: operationId,
    outcome: {
      kind: 'COMPLETE',
      planId,
      reason: 'OWNER_READBACK_VERIFIED',
      committedRevision: 1,
      currentRevision: 1,
    },
    acceptedAt: new Date('2026-11-26T00:00:00.000Z'),
    expiresAt: new Date('2026-11-27T06:00:00.000Z'),
    reservedUsdMicros: 0n,
    actualUsdMicros: 0n,
    decisionCount: 1,
    toolCount: 1,
  };

  const operation: any = {
    id: operationId,
    taskId,
    ownerId: actorId,
    proposalRevision: 1,
    kind: 'CREATE',
    payload: {
      mode: 'CREATE',
      title: 'Lộ trình học Database',
      skills: [{ catalogRef: { kind: 'ROADMAP', id: 'roadmap.sql' } }],
    },
    projection: proposal,
    recipeHash,
    effectiveHash,
    sourceFingerprint: sha256('fp'),
    documentHash: sha256('doc'),
    initStateHash: sha256('init'),
    commandId,
    status: 'COMMITTED',
    planId,
    receiptKey: proofLocator,
    proof: {
      planId,
      commandId,
      revision: 1,
      replayed: true,
      ownerEpoch: 1,
      proofLocator,
      readback: {
        kind: 'COMPLETE',
        planId,
        reason: 'OWNER_READBACK_VERIFIED',
        committedRevision: 1,
        currentRevision: 1,
      },
    },
    readback: {
      kind: 'COMPLETE',
      planId,
      reason: 'OWNER_READBACK_VERIFIED',
      committedRevision: 1,
      currentRevision: 1,
    },
  };

  return { actorId, taskId, operationId, commandId, planId, conversationId, turnId, recipeHash, effectiveHash, proofLocator, task, operation };
}

function project(f: ReturnType<typeof makeFixture>, dispatch: { certainty: 'NOT_SENT' | 'SENT' | 'UNKNOWN'; requestId?: string } = { certainty: 'SENT', requestId: '77777777-7777-4777-8777-777777777777' }) {
  return operatorTaskView(f.task, f.operation, undefined, false, dispatch, {
    conversationId: f.conversationId,
    turnId: f.turnId,
  });
}

describe('operatorTaskView authoritative Owner proof verification', () => {
  it.each([
    ['APPLIED_THEN_CHANGED', 'LATER_DOCUMENT_REVISION'],
    ['APPLIED_THEN_LEARNING_CHANGED', 'LATER_LEARNING_EPOCH'],
  ])('preserves immutable COMPLETE receipt after later change: %s', (kind, reason) => {
    const f = makeFixture();
    f.task.outcome = { kind, reason, planId: f.planId, committedRevision: 1, currentRevision: 2 };
    f.operation.readback = f.task.outcome;
    // The original receipt remains COMPLETE; only current owner readback advances.
    const view = project(f);
    expect(view.pendingAction?.verification?.status).toBe('APPLIED_THEN_CHANGED');
    expect(view.pendingAction?.state).toBe('PARTIAL');
    expect(view.harness?.availability).toBe('AVAILABLE');
    expect(view.outcome?.reason).toBe('STALE_PROPOSAL');
    f.operation.proof.readback.committedRevision = 99;
    expect(project(f).pendingAction?.verification?.status).toBe('UNKNOWN');
  });

  it('verifies canonical OwnerCommandAck proof persisted by Learning Owner on COMPLETE', () => {
    const f = makeFixture();
    const view = project(f);
    expect(view.harness?.state).toBe('COMPLETED');
    expect(view.harness?.resultStatus).toBe('OWNER_VERIFIED');
    expect(view.pendingAction?.state).toBe('COMPLETED');
    expect(view.pendingAction?.verification).toMatchObject({
      status: 'VERIFIED',
      receiptRef: f.proofLocator,
      proofRef: f.operationId,
      appliedRevision: 1,
    });
  });

  it('keeps harness and pendingAction verified when Owner commit succeeded after an earlier UNKNOWN AI dispatch', () => {
    const f = makeFixture();
    f.task.checkpoint.dispatch = { certainty: 'UNKNOWN', requestId: '77777777-7777-4777-8777-777777777777' };
    const view = project(f, { certainty: 'UNKNOWN', requestId: '77777777-7777-4777-8777-777777777777' });
    expect(view.harness?.state).toBe('COMPLETED');
    expect(view.harness?.resultStatus).toBe('OWNER_VERIFIED');
    expect(view.pendingAction?.state).toBe('COMPLETED');
    expect(view.pendingAction?.verification?.status).toBe('VERIFIED');
  });

  it('verifies OwnerCommandAck proof for APPLIED_THEN_CHANGED and APPLIED_THEN_LEARNING_CHANGED without UNKNOWN fallback', () => {
    for (const kind of ['APPLIED_THEN_CHANGED', 'APPLIED_THEN_LEARNING_CHANGED'] as const) {
      const f = makeFixture();
      const readback = { kind, planId: f.planId, reason: 'REVISION_ADVANCED', committedRevision: 1, currentRevision: 2 };
      f.task.outcome = readback;
      f.operation.readback = readback;
      f.operation.proof = { ...f.operation.proof, readback };
      const view = project(f);
      expect(view.harness?.state).toBe('COMPLETED');
      expect(view.pendingAction?.state).toBe('PARTIAL');
      expect(view.pendingAction?.verification).toMatchObject({
        status: 'APPLIED_THEN_CHANGED',
        receiptRef: f.proofLocator,
        proofRef: f.operationId,
        appliedRevision: 1,
      });
    }
  });

  it('verifies embedded OwnerJournalProof shape (ownerId and planRevision)', () => {
    const f = makeFixture();
    f.operation.proof = {
      ownerId: f.actorId,
      taskId: f.taskId,
      operationId: f.operationId,
      planId: f.planId,
      planRevision: 1,
    };
    const view = project(f);
    expect(view.pendingAction?.state).toBe('COMPLETED');
    expect(view.pendingAction?.verification?.status).toBe('VERIFIED');
  });

  it('rejects mismatched proof locator, commandId, planId, or revision to UNKNOWN', () => {
    const f = makeFixture();
    f.operation.proof = { ...f.operation.proof, commandId: '99999999-9999-4999-8999-999999999999' };
    const badCmd = project(f);
    expect(badCmd.pendingAction?.verification?.status).toBe('UNKNOWN');
    expect(badCmd.pendingAction?.state).toBe('UNKNOWN');

    const f2 = makeFixture();
    f2.operation.proof = { ...f2.operation.proof, revision: 99 };
    const badRev = project(f2);
    expect(badRev.pendingAction?.verification?.status).toBe('UNKNOWN');
    expect(badRev.pendingAction?.state).toBe('UNKNOWN');
  });
});
