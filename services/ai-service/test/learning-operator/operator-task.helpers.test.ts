import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { operatorError, operatorRequestHash, maskOperatorGoal, operatorTaskBudget, OperatorTaskService, projectOperatorRequirements, retainedInferenceSources, LIVE_OPERATOR_STATUSES } from '../../src/learning-operator/operator-task.service.js';
import { OperatorRunnerService, operatorNoMatchResponse, operatorSearchQueries, operatorSearchTerms, operatorTechnologyCompatible,
  explicitOperatorRenameTitle, operatorFeedbackNeedsCatalogSearch, orderedOperatorSearchIds } from '../../src/learning-operator/operator-runner.service.js';
import { operatorTaskView } from '../../src/learning-operator/operator-task-view.js';
import { deriveOperatorCapabilityRequestId } from '../../src/learning-operator/providers/ai-decision.provider.js';
import { compactOperatorCheckpoint, OperatorProviderError } from '../../src/agent-core/tools/operator-provider-protocol.js';
import { AI_POLICY } from '../../src/agent-core/policies/ai-policy.js';
import { OwnerDispatchNotStartedError } from '../../src/learning-operator/remote-operator-write.boundary.js';
import { deriveAgentTaskId, serviceBodyHash } from '@lms/nestjs-common';
import { stableOwnerCommandId, stableOwnerOperationId } from '../../src/learning-operator/operator-tools.js';
import { AiProviderRegistry } from '../../src/infrastructure/llm/provider-registry.js';
import * as browserRuntime from '../../src/qualification/browser-live-session.js';

function backgroundOutbox() {
  let row: any;
  return {
    createMany: vi.fn(async ({ data }: any) => { row = { ...data, deliveryRevision: 1 }; return { count: 1 }; }),
    findUnique: vi.fn(async () => row),
  };
}

function availableOperatorCatalogTools() {
  return { execute: vi.fn(async (context: any, decision: any) => {
    if (decision.name === 'search_skills') {
      const roadmapId = 'roadmap.python';
      const skillId = 'skill.python';
      context.observedSkills[skillId] = { id: skillId, label: 'Python', catalogRef: { kind: 'ROADMAP', id: roadmapId } };
      if (!context.observedRefs.includes(`ROADMAP:${roadmapId}`)) context.observedRefs.push(`ROADMAP:${roadmapId}`);
      return { status: 'data', data: { results: [{ id: skillId, label: 'Python', roadmapId }] },
        sourceRefs: [`ROADMAP:${roadmapId}`], truncated: false };
    }
    if (decision.name === 'read_skill') {
      const roadmapId = decision.args.roadmapId;
      const itemId = 'item.python.basics';
      context.readSkills.push(roadmapId);
      context.observedSkillSnapshots ??= {};
      context.observedSkillSnapshots[roadmapId] = 'snapshot-v1';
      context.observedSkillItems ??= {};
      context.observedSkillItems[roadmapId] = [itemId];
      context.observedItems.push(itemId);
      if (!context.observedRefs.includes(`ITEM:${itemId}`)) context.observedRefs.push(`ITEM:${itemId}`);
      return { status: 'data', data: { roadmapId, items: [{ id: itemId, title: 'Python basics' }] },
        sourceRefs: [`ROADMAP:${roadmapId}`, `ITEM:${itemId}`], truncated: false };
    }
    return { status: 'data', sourceRefs: [], truncated: false };
  }) };
}

describe('AI Operator task helpers', () => {
  it('projects the original goal and all distinct accepted learner inputs, excluding assistant text', () => {
    const messages = Array.from({ length: 18 }, (_, index) => ({ id: `request-${index}`, role: 'user', text: `constraint-${index}` }));
    const requirements = projectOperatorRequirements({ id: 'task-1', payload: {
      goal: 'Learn SQL in 4 hours', messages,
      answers: [{ requestId: 'request-0', answer: 'constraint-0' }, { requestId: 'legacy-input', answer: 'Beginner' }],
    } } as never);

    expect(requirements).toEqual({ originalGoal: 'Learn SQL in 4 hours', userInputs: [
      { id: 'legacy-input', text: 'Beginner' }, ...messages.map(({ id, text }) => ({ id, text })),
    ], latestUserInputId: 'request-17' });
    expect(requirements.userInputs.map(input => input.id)).toEqual(['legacy-input', ...messages.map(message => message.id)]);
  });

  it('keeps the complete accepted user-input packet through provider checkpoint compaction', () => {
    const messages = Array.from({ length: 18 }, (_, index) => ({ role: 'user', text: `constraint-${index}` }));
    const compacted = compactOperatorCheckpoint({ messages, requirements: {
      originalGoal: 'Learn SQL in 4 hours', userInputs: messages.map((row, index) => ({ id: `${index}`, ...row })),
      latestUserInputId: '17',
    }, currentProposal: { title: 'SQL', skillRoadmapIds: ['roadmap.sql'], proposalRevision: 8 } }) as {
      messages: unknown[]; requirements: { userInputs: unknown[] };
      currentProposal: { proposalRevision: number };
    };

    expect(compacted.messages).toHaveLength(16);
    expect(compacted.requirements.userInputs).toHaveLength(18);
    expect(compacted.currentProposal.proposalRevision).toBe(8);
  });

  it('keeps canonical chat message order when legacy answers duplicate newer messages', () => {
    const requirements = projectOperatorRequirements({ id: 'task-order', payload: {
      goal: 'Learn SQL',
      answers: [{ requestId: 'reply', answer: 'Beginner' }, { requestId: 'legacy-only', answer: 'Four hours per week' }],
      messages: [
        { id: 'feedback', role: 'user', text: 'Keep SQL and shorten the roadmap.' },
        { id: 'reply', role: 'user', text: 'Beginner' },
      ],
    } } as never);

    expect(requirements.userInputs.map(input => input.id)).toEqual(['legacy-only', 'feedback', 'reply']);
    expect(requirements.latestUserInputId).toBe('reply');
  });

  it('excludes synthetic confirmation transcript entries from refinement requirements only', () => {
    const confirmationText = 'Xác nhận thao tác đã xem trước.';
    const requirements = projectOperatorRequirements({ id: 'task-confirm', payload: {
      goal: 'Learn SQL',
      messages: [
        { id: 'real-user-message', role: 'user', text: confirmationText },
        { id: 'synthetic-confirmation', role: 'user', text: confirmationText },
      ],
      syntheticConfirmationMessageIds: ['synthetic-confirmation'],
    } } as never);

    expect(requirements.userInputs).toEqual([{ id: 'real-user-message', text: confirmationText }]);
    expect(requirements.latestUserInputId).toBe('real-user-message');
  });

  it('lists owned live and uncertain tasks without filtering expiry or exposing payload fields', async () => {
    const acceptedAt = new Date('2026-11-18T10:00:00.000Z');
    const tasks = new OperatorTaskService({ learningOperatorTask: {
      findMany: vi.fn(async () => [{ id: '11111111-1111-4111-8111-111111111111', kind: 'GOAL_TO_SKILLS', status: 'UNKNOWN',
        taskRevision: 4, acceptedAt, updatedAt: acceptedAt, expiresAt: new Date('2026-11-17T10:00:00.000Z'),
        payload: { goal: 'private' }, requestHash: 'private' }]),
    } } as any, {} as any);

    const result = await tasks.listActive({ userId: 'learner-1', userRole: 'learner', traceId: 'trace-1' });

    expect(result.items).toEqual([{ taskId: '11111111-1111-4111-8111-111111111111', kind: 'GOAL_TO_SKILLS', status: 'UNKNOWN',
      revision: 4, acceptedAt: acceptedAt.toISOString(), updatedAt: acceptedAt.toISOString(), expiresAt: '2026-11-17T10:00:00.000Z' }]);
    expect(result.items[0]).not.toHaveProperty('payload');
    expect(result.nextCursor).toBeUndefined();
    expect((tasks as any).prisma.learningOperatorTask.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { ownerId: 'learner-1', status: { in: [...LIVE_OPERATOR_STATUSES, 'UNKNOWN', 'PARTIAL'] } },
      orderBy: [{ acceptedAt: 'desc' }, { id: 'desc' }], take: 21,
    }));
  });

  it('uses a bounded stable cursor and rejects malformed cursors before querying', async () => {
    const rows = Array.from({ length: 21 }, (_, index) => ({ id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      kind: 'GOAL_TO_SKILLS', status: index === 20 ? 'PARTIAL' : 'RUNNING', taskRevision: 1,
      acceptedAt: new Date(Date.UTC(2026, 10, 18, 0, 0, 21 - index)),
      updatedAt: new Date('2026-11-18T00:00:00.000Z'), expiresAt: new Date('2026-11-19T00:00:00.000Z') }));
    const findMany = vi.fn(async () => rows);
    const tasks = new OperatorTaskService({ learningOperatorTask: { findMany } } as any, {} as any);

    const firstPage = await tasks.listActive({ userId: 'learner-1', userRole: 'learner', traceId: 'trace-1' });
    expect(firstPage.items).toHaveLength(20);
    expect(firstPage.nextCursor).toBeTruthy();
    await tasks.listActive({ userId: 'learner-1', userRole: 'learner', traceId: 'trace-1' }, firstPage.nextCursor);
    expect(findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: expect.objectContaining({
      ownerId: 'learner-1', status: { in: [...LIVE_OPERATOR_STATUSES, 'UNKNOWN', 'PARTIAL'] },
      OR: expect.arrayContaining([expect.objectContaining({ id: expect.objectContaining({ lt: rows[19]!.id }) })]),
    }) }));
    await expect(tasks.listActive({ userId: 'learner-1', userRole: 'learner', traceId: 'trace-1' }, 'bad-cursor')).rejects.toMatchObject({ statusCode: 400 });
    expect(findMany).toHaveBeenCalledTimes(2);
  });

  it('purges only expired workspace drafts even while task admission authority is inactive', async () => {
    const expiredDrafts = { findMany: vi.fn(async () => [{ id: '11111111-1111-4111-8111-111111111111' }]),
      deleteMany: vi.fn(async () => ({ count: 1 })) };
    const prisma = { aiWorkspaceDraft: expiredDrafts, $transaction: vi.fn(async (operation: (tx: any) => Promise<any>) => operation({
      $queryRaw: vi.fn(async () => []), $executeRaw: vi.fn(async () => 1),
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ state: 'FROZEN', generation: 1 })) },
    })) };
    const tasks = new OperatorTaskService(prisma as any, {} as any);
    const now = new Date('2026-11-18T10:00:00.000Z');

    const result = await tasks.cleanupExpired(now, 5);

    expect(result).toMatchObject({ expiredTasks: 0, purgedDrafts: 1 });
    expect(expiredDrafts.findMany).toHaveBeenCalledWith({ where: { expiresAt: { lte: now } }, take: 5, select: { id: true } });
    expect(expiredDrafts.deleteMany).toHaveBeenCalledWith({ where: {
      id: { in: ['11111111-1111-4111-8111-111111111111'] }, expiresAt: { lte: now },
    } });
  });

  it('projects Skills for serving and P/PQ while preserving the historical B0/Q control arms', async () => {
    const runArm = async (arm?: 'B0' | 'P' | 'Q' | 'PQ') => {
      const taskId = '11111111-1111-4111-8111-111111111111';
      const actorId = 'nexedu-canonical-student-free';
      let currentTask: any = {
        id: taskId, ownerId: actorId, ownerRole: 'learner', kind: 'GOAL_TO_SKILLS', status: 'RUNNING',
        taskRevision: 0, leaseToken: 1, workerSlot: 1, writerGeneration: 1,
        leaseUntil: new Date(Date.now() + 60_000), expiresAt: new Date(Date.now() + 60_000),
        decisionCount: 0, toolCount: 0, activeUsedMs: 0, segmentStartedAt: new Date(),
        manifestVersion: 'manifest-v1', policyVersion: 'policy-v1', profileVersion: 'profile-v1', consentVersion: 'terms-v1',
        executionMode: 'OPERATOR', currentOperationId: null,
        payload: { goal: 'SQL Python GraphQL. T\u1ea1o t\u1eeb \u0111\u00fang m\u1ed9t Skill; t\u00f4i ch\u1ecdn SQL, kh\u00f4ng ch\u1ecdn thay t\u00f4i.', answers: [] },
        checkpoint: null,
      };
      const tasks: any = {
        policy: { enabled: true, allowApply: false, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1',
          profileVersion: 'profile-v1', allowedActors: [], maxActiveMs: 120_000, maxCalls: 2, maxTools: 8, maxSlots: 2,
          provider: { termsVersion: 'terms-v1', profileVersion: 'profile-v1' } },
        prisma: { learningOperatorUsageAttempt: { count: vi.fn(async () => 0) }, learningOperatorOperation: { count: vi.fn(async () => 0) } },
        get: vi.fn(async () => currentTask),
        updateLease: vi.fn(async (_lease: any, data: any) => {
          currentTask = { ...currentTask, ...data,
            decisionCount: data.decisionCount?.increment ? currentTask.decisionCount + data.decisionCount.increment : currentTask.decisionCount,
            toolCount: data.toolCount?.increment ? currentTask.toolCount + data.toolCount.increment : currentTask.toolCount,
            taskRevision: data.taskRevision?.increment ? currentTask.taskRevision + data.taskRevision.increment : currentTask.taskRevision };
          return currentTask;
        }),
        recordCapabilityRequest: vi.fn(async () => {}),
        releaseLease: vi.fn(async (_lease: any, data: any) => { currentTask = { ...currentTask, ...data }; return currentTask; }),
      };
      const roadmaps = ['roadmap.graphql', 'roadmap.python', 'roadmap.sql'];
      const tools: any = {
        execute: vi.fn(async (ctx: any, call: any) => {
          if (call.name === 'search_skills') {
            for (const id of roadmaps) {
              ctx.observedSkills[`skill.${id}`] = { id: `skill.${id}`, label: id.replace('roadmap.', '').toUpperCase(),
                priority: 'UNSPECIFIED', catalogRef: { kind: 'ROADMAP', id } };
              ctx.observedRefs.push(`ROADMAP:${id}`);
            }
            return { status: 'data', data: { results: roadmaps.map(roadmapId => ({ roadmapId })) }, sourceRefs: roadmaps.map(id => `ROADMAP:${id}`) };
          }
          if (call.name === 'read_skill') {
            ctx.readSkills.push(call.args.roadmapId);
            return { status: 'data', data: { id: call.args.roadmapId, title: call.args.roadmapId }, sourceRefs: [`ROADMAP:${call.args.roadmapId}`] };
          }
          if (call.name === 'preview_skills') {
            const candidateId = 'cand-sql-1';
            ctx.candidates[candidateId] = { operationId: '22222222-2222-4222-8222-222222222222', proposalRevision: 1,
              controlEpoch: 1, commandId: '33333333-3333-4333-8333-333333333333', recipe: { mode: 'SKILLS', skills: [] },
              recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), sourceFingerprint: 'c'.repeat(64),
              documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64),
              projection: { title: 'SQL', document: { placements: [] } },
              publicSources: { roadmapIds: call.args.roadmapIds, itemIds: ['sql'] }, gaps: [] };
            return { status: 'data', candidateId, sourceRefs: [`ROADMAP:${call.args.roadmapIds[0]}`] };
          }
          return { status: 'empty', sourceRefs: [] };
        }),
      };
      let capturedInput: any;
      const provider: any = {
        decide: vi.fn(async (input: any) => {
          capturedInput = input;
          return { decision: { kind: 'tool', name: 'preview_skills', args: { roadmapIds: ['roadmap.sql'] } } };
        }),
      };
      const boundary: any = { persistProposal: vi.fn(async () => {}), renewWriter: vi.fn(async () => {}), revokeWriter: vi.fn(async () => {}) };
      const owner: any = {};
      const runtime: any = arm ? { mode: 'CHECK', manifest: { qualificationArm: arm } } : undefined;
      const runner = new OperatorRunnerService(tasks, tools, provider, boundary, owner, async () => {}, undefined, runtime);
      await (runner as any).run({ taskId, ownerId: actorId, userId: actorId, userRole: 'learner', traceId: 'trace-1', leaseToken: 1, workerSlot: 1, writerGeneration: 1, executionMode: 'OPERATOR' });
      return capturedInput;
    };

    const prod = await runArm(undefined);
    const b0 = await runArm('B0');
    const p = await runArm('P');
    const q = await runArm('Q');
    const pq = await runArm('PQ');

    expect(b0.checkpoint.skills).toBeUndefined();
    expect(q.checkpoint.skills).toBeUndefined();
    expect(p.checkpoint.skills.map((s: any) => s.roadmapId)).toEqual(['roadmap.graphql', 'roadmap.python', 'roadmap.sql']);
    expect(pq.checkpoint.skills.map((s: any) => s.roadmapId)).toEqual(['roadmap.graphql', 'roadmap.python', 'roadmap.sql']);
    expect(prod.checkpoint.skills).toEqual(p.checkpoint.skills);
  });

  it('preserves arm isolation across countTokensBody and generationBody and candidate ordering after resume for default, B0, P, Q, and PQ', async () => {
    const registry = new AiProviderRegistry();
    const runResumedArm = async (arm?: 'B0' | 'P' | 'Q' | 'PQ') => {
      const taskId = '11111111-1111-4111-8111-111111111111';
      const actorId = 'nexedu-canonical-student-free';
      const roadmaps = ['roadmap.ansible', 'roadmap.apache-kafka', 'roadmap.aspnet-core'];
      let currentTask: any = {
        id: taskId, ownerId: actorId, ownerRole: 'learner', kind: 'GOAL_TO_SKILLS', status: 'RUNNING',
        taskRevision: 0, leaseToken: 1, workerSlot: 1, writerGeneration: 1,
        leaseUntil: new Date(Date.now() + 60_000), expiresAt: new Date(Date.now() + 60_000),
        decisionCount: 0, toolCount: 0, activeUsedMs: 0, segmentStartedAt: new Date(),
        manifestVersion: 'manifest-v1', policyVersion: 'policy-v1', profileVersion: 'profile-v1', consentVersion: 'terms-v1',
        executionMode: 'OPERATOR', currentOperationId: null,
        payload: { goal: 'I am torn between learning web and data analysis.', messages: [] },
        checkpoint: null,
      };
      const tasks: any = {
        policy: { enabled: true, allowApply: false, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1',
          profileVersion: 'profile-v1', allowedActors: [], maxActiveMs: 120_000, maxCalls: 2, maxTools: 8, maxSlots: 2,
          provider: { termsVersion: 'terms-v1', profileVersion: 'profile-v1' } },
        prisma: {
          learningOperatorUsageAttempt: { count: vi.fn(async () => currentTask.decisionCount) },
          learningOperatorOperation: { count: vi.fn(async () => 0), create: vi.fn(async ({ data }: any) => data) },
          $transaction: vi.fn(async (work: any) => work({
            $queryRaw: vi.fn(async () => []),
            learningOperatorTask: { findUnique: vi.fn(async () => currentTask), update: vi.fn(async ({ data }: any) => Object.assign(currentTask, data)) },
            learningOperatorOperation: { create: vi.fn(async ({ data }: any) => data) },
          })),
        },
        get: vi.fn(async () => currentTask),
        updateLease: vi.fn(async (_lease: any, data: any) => {
          currentTask = { ...currentTask, ...data,
            decisionCount: data.decisionCount?.increment ? currentTask.decisionCount + data.decisionCount.increment : currentTask.decisionCount,
            toolCount: data.toolCount?.increment ? currentTask.toolCount + data.toolCount.increment : currentTask.toolCount,
            taskRevision: data.taskRevision?.increment ? currentTask.taskRevision + data.taskRevision.increment : currentTask.taskRevision };
          return currentTask;
        }),
        recordCapabilityRequest: vi.fn(async () => {}),
        releaseLease: vi.fn(async (_lease: any, data: any) => { currentTask = { ...currentTask, ...data }; return currentTask; }),
      };
      const tools: any = {
        execute: vi.fn(async (ctx: any, call: any) => {
          if (call.name === 'search_skills') {
            const results = /PostgreSQL/iu.test(call.args.query)
              ? ['roadmap.sql', 'roadmap.postgresql', 'roadmap.mysql'] : roadmaps;
            for (const id of results) {
              ctx.observedSkills[`skill.${id}`] = { id: `skill.${id}`, label: id.replace('roadmap.', '').toUpperCase(),
                priority: 'UNSPECIFIED', catalogRef: { kind: 'ROADMAP', id } };
              ctx.observedRefs.push(`ROADMAP:${id}`);
            }
            return { status: 'data', data: { results: results.map(roadmapId => ({ roadmapId })) }, sourceRefs: results.map(id => `ROADMAP:${id}`) };
          }
          if (call.name === 'read_skill') {
            ctx.readSkills.push(call.args.roadmapId);
            return { status: 'data', data: { id: call.args.roadmapId, title: call.args.roadmapId,
              summary: `Summary for ${call.args.roadmapId}` }, sourceRefs: [`ROADMAP:${call.args.roadmapId}`] };
          }
          if (call.name === 'preview_skills') {
            const candidateId = 'cand-sql-1';
            ctx.candidates[candidateId] = { operationId: '22222222-2222-4222-8222-222222222222', proposalRevision: 1,
              controlEpoch: 1, commandId: '33333333-3333-4333-8333-333333333333', recipe: { mode: 'SKILLS', skills: [] },
              recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), sourceFingerprint: 'c'.repeat(64),
              documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64),
              projection: { title: 'SQL', document: { placements: [] } },
              publicSources: { roadmapIds: call.args.roadmapIds, itemIds: ['sql'] }, gaps: [] };
            return { status: 'data', candidateId, sourceRefs: [`ROADMAP:${call.args.roadmapIds[0]}`] };
          }
          return { status: 'empty', sourceRefs: [] };
        }),
      };
      const bodies: Array<{ countTokensBody: string; generationBody: string }> = [];
      let turn = 0;
      const provider: any = {
        decide: vi.fn(async (input: any) => {
          turn++;
          const prepared = registry.prepare({
            purpose: 'operator-decision', inputSchema: 'operator.decision.v1', dataPolicy: 'GENERAL',
            input: { reviewedGoal: input.reviewedGoal, checkpoint: input.checkpoint, toolSchemas: input.toolSchemas,
              sourceRefs: input.sourceRefs, policyVersion: input.policyVersion },
            options: { maxOutputTokens: 2_000 },
          } as any, { model: 'gemini-3.5-flash-lite', policyVersion: 'policy-v1', maxOutputTokens: 2_000,
            maxPromptBytes: 48_000, maxInputTokens: 1_000_000 } as any, { ...(arm ? { qualificationArm: arm } : {}), maxOutputTokens: 1_000 });
          bodies.push(prepared);
          return turn === 1
            ? { decision: { kind: 'ask', question: 'Bạn chọn Skill nào?' } }
            : { decision: { kind: 'tool', name: 'preview_skills', args: { roadmapIds: ['roadmap.sql'] } } };
        }),
      };
      const boundary: any = { persistProposal: vi.fn(async () => {}), renewWriter: vi.fn(async () => {}), revokeWriter: vi.fn(async () => {}) };
      const runner = new OperatorRunnerService(tasks, tools, provider, boundary, { prepare: vi.fn(async () => ({})) } as never,
        async () => {}, undefined, arm ? { mode: 'LIVE', manifest: { qualificationArm: arm } } as any : undefined);
      const lease = { taskId, ownerId: actorId, userId: actorId, userRole: 'learner', traceId: 'trace-1', leaseToken: 1, workerSlot: 1, writerGeneration: 1, executionMode: 'OPERATOR' };
      await (runner as any).run(lease);
      expect(currentTask.status).toBe('WAITING_INPUT');

      // Mutate map key insertion order before resume (DB round-trip + alphabetical sort regression check).
      currentTask.checkpoint = JSON.parse(JSON.stringify(currentTask.checkpoint));
      currentTask.checkpoint.context.observedSkills = Object.fromEntries(
        Object.entries(currentTask.checkpoint.context.observedSkills).sort(([a], [b]) => a.localeCompare(b)),
      );
      currentTask.payload.messages.push({ id: '44444444-4444-4444-8444-444444444444', role: 'user',
        text: 'I choose data analysis; beginner and want SQL with PostgreSQL first.', createdAt: new Date().toISOString() });
      currentTask.leaseToken = 2;
      currentTask.status = 'RUNNING';
      await (runner as any).run({ ...lease, leaseToken: 2 });
      expect(bodies).toHaveLength(2);
      expect(tools.execute.mock.calls.filter(([, call]: any[]) => call.name === 'preview_skills')
        .map(([, call]: any[]) => call.args.roadmapIds)).toEqual([['roadmap.sql']]);
      expect(currentTask.toolCount).toBe(8);
      return bodies[1]!;
    };

    const [undef, b0, p, q, pq] = await Promise.all([
      runResumedArm(undefined), runResumedArm('B0'), runResumedArm('P'), runResumedArm('Q'), runResumedArm('PQ'),
    ]);
    const parsePair = (entry: { countTokensBody: string; generationBody: string }) => ({
      ct: JSON.parse(entry.countTokensBody).generateContentRequest,
      gen: JSON.parse(entry.generationBody),
    });
    const [undefP, b0p, pp, qp, pqp] = [undef, b0, p, q, pq].map(parsePair);

    expect(undefP!.gen).toEqual(pp!.gen);
    expect(undefP!.ct).toEqual(pp!.ct);

    // Same ordering after resume in P and PQ across both CT and GEN bodies:
    expect(JSON.parse(pp!.gen.contents[0].parts[0].text).checkpoint.skills.map((s: any) => s.roadmapId))
      .toEqual(['roadmap.sql', 'roadmap.postgresql']);
    expect(JSON.parse(pqp!.ct.contents[0].parts[0].text).checkpoint.skills.map((s: any) => s.roadmapId))
      .toEqual(['roadmap.sql', 'roadmap.postgresql']);
    expect(JSON.parse(b0p!.gen.contents[0].parts[0].text).checkpoint.skills).toBeUndefined();
    expect(JSON.parse(qp!.ct.contents[0].parts[0].text).checkpoint.skills).toBeUndefined();
    // Exact arm isolation on both serialized bodies after resume:
    expect(b0p!.gen.contents).toEqual(qp!.gen.contents);
    expect(b0p!.ct.contents).toEqual(qp!.ct.contents);
    expect(pp!.gen.contents).toEqual(pqp!.gen.contents);
    expect(pp!.ct.contents).toEqual(pqp!.ct.contents);
    expect(b0p!.gen.systemInstruction).toEqual(pp!.gen.systemInstruction);
    expect(qp!.gen.systemInstruction).toEqual(pqp!.gen.systemInstruction);
    expect(b0p!.gen.systemInstruction).not.toEqual(qp!.gen.systemInstruction);
    expect(b0p!.gen.generationConfig.maxOutputTokens).toBe(1_000);
    expect(pqp!.gen.generationConfig.maxOutputTokens).toBe(1_000);
  });

  it('clears persisted checkpoint.pendingAiRequestId when settled second clarification ask releases PARTIAL WORKFLOW_SELECTION_INCOMPLETE', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const actorId = 'nexedu-canonical-student-free';
    const roadmaps = ['roadmap.sql', 'roadmap.python', 'roadmap.graphql'];
    let currentTask: any = {
      id: taskId, ownerId: actorId, ownerRole: 'learner', kind: 'GOAL_TO_SKILLS', status: 'RUNNING',
      taskRevision: 0, leaseToken: 1, workerSlot: 1, writerGeneration: 1,
      leaseUntil: new Date(Date.now() + 60_000), expiresAt: new Date(Date.now() + 60_000),
      decisionCount: 0, toolCount: 0, activeUsedMs: 0, segmentStartedAt: new Date(),
      manifestVersion: 'manifest-v1', policyVersion: 'policy-v1', profileVersion: 'profile-v1', consentVersion: 'terms-v1',
      executionMode: 'OPERATOR', currentOperationId: null,
      payload: { goal: 'SQL Python GraphQL', messages: [] },
      checkpoint: null,
    };
    const tasks: any = {
      policy: { enabled: true, allowApply: false, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1',
        profileVersion: 'profile-v1', allowedActors: [], maxActiveMs: 120_000, maxCalls: 2, maxTools: 8, maxSlots: 2,
        provider: { termsVersion: 'terms-v1', profileVersion: 'profile-v1' } },
      prisma: {
        learningOperatorUsageAttempt: { count: vi.fn(async () => currentTask.decisionCount) },
        learningOperatorOperation: { count: vi.fn(async () => 0), create: vi.fn(async ({ data }: any) => data) },
        $transaction: vi.fn(async (work: any) => work({
          $queryRaw: vi.fn(async () => []),
          learningOperatorTask: { findUnique: vi.fn(async () => currentTask), update: vi.fn(async ({ data }: any) => Object.assign(currentTask, data)) },
          learningOperatorOperation: { create: vi.fn(async ({ data }: any) => data) },
        })),
      },
      get: vi.fn(async () => currentTask),
      updateLease: vi.fn(async (_lease: any, data: any) => {
        const persisted = data.checkpoint !== undefined ? { ...data, checkpoint: JSON.parse(JSON.stringify(data.checkpoint)) } : data;
        currentTask = { ...currentTask, ...persisted,
          decisionCount: data.decisionCount?.increment ? currentTask.decisionCount + data.decisionCount.increment : currentTask.decisionCount,
          toolCount: data.toolCount?.increment ? currentTask.toolCount + data.toolCount.increment : currentTask.toolCount,
          taskRevision: data.taskRevision?.increment ? currentTask.taskRevision + data.taskRevision.increment : currentTask.taskRevision };
        return currentTask;
      }),
      recordCapabilityRequest: vi.fn(async () => {}),
      releaseLease: vi.fn(async (_lease: any, data: any) => { currentTask = { ...currentTask, ...data }; return currentTask; }),
    };
    const tools: any = {
      execute: vi.fn(async (ctx: any, call: any) => {
        if (call.name === 'search_skills') {
          for (const id of roadmaps) {
            ctx.observedSkills[`skill.${id}`] = { id: `skill.${id}`, label: id.replace('roadmap.', '').toUpperCase(),
              priority: 'UNSPECIFIED', catalogRef: { kind: 'ROADMAP', id } };
            ctx.observedRefs.push(`ROADMAP:${id}`);
          }
          return { status: 'data', data: { results: roadmaps.map(roadmapId => ({ roadmapId })) }, sourceRefs: roadmaps.map(id => `ROADMAP:${id}`) };
        }
        if (call.name === 'read_skill') {
          ctx.readSkills.push(call.args.roadmapId);
          return { status: 'data', data: { id: call.args.roadmapId, title: call.args.roadmapId }, sourceRefs: [`ROADMAP:${call.args.roadmapId}`] };
        }
        return { status: 'empty', sourceRefs: [] };
      }),
    };
    const provider: any = {
      decide: vi.fn(async () => ({ decision: { kind: 'ask', question: 'Bạn muốn chọn Skill nào?' } })),
    };
    const boundary: any = { persistProposal: vi.fn(async () => {}), renewWriter: vi.fn(async () => {}), revokeWriter: vi.fn(async () => {}) };
    const runner = new OperatorRunnerService(tasks, tools, provider, boundary, { prepare: vi.fn(async () => ({})) } as never,
      async () => {}, undefined, { mode: 'LIVE', manifest: { qualificationArm: 'Q' } } as any);
    const lease = { taskId, ownerId: actorId, userId: actorId, userRole: 'learner', traceId: 'trace-1', leaseToken: 1, workerSlot: 1, writerGeneration: 1, executionMode: 'OPERATOR' };
    await (runner as any).run(lease);
    expect(currentTask.status).toBe('WAITING_INPUT');
    expect(currentTask.checkpoint.pendingAiRequestId).toBeUndefined();

    currentTask.checkpoint = JSON.parse(JSON.stringify(currentTask.checkpoint));
    currentTask.payload.messages.push({ id: '44444444-4444-4444-8444-444444444444', role: 'user',
      text: 'SQL Python GraphQL; ưu tiên SQL', createdAt: new Date().toISOString() });
    currentTask.leaseToken = 2;
    currentTask.status = 'RUNNING';
    await (runner as any).run({ ...lease, leaseToken: 2 });

    expect(currentTask.status).toBe('PARTIAL');
    expect(currentTask.outcome).toEqual({ reason: 'WORKFLOW_SELECTION_INCOMPLETE' });
    expect(currentTask.checkpoint.pendingAiRequestId).toBeUndefined();
    expect(provider.decide).toHaveBeenCalledTimes(2);
    expect(provider.decide.mock.calls[0][0].toolSchemas.map((t: any) => t.name)).toContain('ask_user');
    expect(provider.decide.mock.calls[1][0].toolSchemas.map((t: any) => t.name)).toEqual(['preview_skills']);
  });

  it('searches named technologies without treating schedule details and JavaScript as Java', () => {
    const vietnameseGoal = 'T\u00f4i m\u1edbi b\u1eaft \u0111\u1ea7u h\u1ecdc SQL/PostgreSQL, 4 gi\u1edd/tu\u1ea7n trong 6 tu\u1ea7n';
    expect(operatorSearchTerms(vietnameseGoal)).toEqual(['SQL', 'PostgreSQL']);
    expect(operatorSearchTerms('Learn programming, 4h/week for 6 weeks')).toEqual([]);
    const vagueVietnameseGoal = 'T\u00f4i mu\u1ed1n h\u1ecdc l\u1eadp tr\u00ecnh nh\u01b0ng ch\u01b0a r\u00f5 n\u00ean ch\u1ecdn web hay d\u1eef li\u1ec7u.';
    expect(operatorNoMatchResponse(vagueVietnameseGoal).needsClarification).toBe(true);
    expect(operatorSearchQueries(vietnameseGoal, undefined, [])).toEqual([vietnameseGoal]);
    const changedGoal = 'Tôi đổi mục tiêu sang JavaScript nền tảng để học web, năm giờ mỗi tuần trong sáu tuần; chưa lưu.';
    expect(operatorSearchQueries(vietnameseGoal, changedGoal, [vietnameseGoal])).toEqual([changedGoal]);
    const sixPriorTerms = ['programming', 'web', 'application', 'website', 'design', 'data'];
    expect(operatorSearchQueries('I want to learn programming for web data', 'Java', sixPriorTerms)).toEqual(['Java']);
    expect(operatorSearchQueries('HTML CSS React Python SQL PostgreSQL', undefined, []))
      .toEqual(['HTML CSS React Python SQL PostgreSQL']);
    expect(operatorSearchQueries('HTML CSS React Python SQL PostgreSQL', 'Java', ['HTML', 'CSS', 'React', 'Python']))
      .toEqual(['Java']);
    expect(operatorNoMatchResponse('Learn programming').needsClarification).toBe(true);
    expect(operatorNoMatchResponse('Learn Java').needsClarification).toBe(true);
    expect(operatorNoMatchResponse('Learn Java', 'Scala').needsClarification).toBe(false);
    expect(operatorTechnologyCompatible('Learn Java', 'Java')).toBe(true);
    expect(operatorTechnologyCompatible('Learn Java', 'JavaScript')).toBe(false);
    expect(operatorTechnologyCompatible('Learn Java', 'JavaScript', 'JavaScript')).toBe(false);
    expect(operatorTechnologyCompatible('Learn JavaScript', 'Java')).toBe(false);
    expect(operatorTechnologyCompatible('Learn Java and JavaScript', 'JavaScript')).toBe(true);
    expect(operatorTechnologyCompatible('Learn programming', 'JavaScript', 'Java')).toBe(false);
  });
  it('prioritizes the latest search results after a workflow clarification while preserving earlier candidates as fallback', () => {
    const searches = [['roadmap.aspnet-core', 'roadmap.apache-kafka'], ['roadmap.sql', 'roadmap.postgresql', 'roadmap.mysql']];
    expect(orderedOperatorSearchIds(searches, false)).toEqual([
      'roadmap.aspnet-core', 'roadmap.apache-kafka', 'roadmap.sql', 'roadmap.postgresql', 'roadmap.mysql',
    ]);
    expect(orderedOperatorSearchIds(searches, true)).toEqual([
      'roadmap.sql', 'roadmap.postgresql', 'roadmap.mysql', 'roadmap.aspnet-core', 'roadmap.apache-kafka',
    ]);
  });
  it('treats an exact quoted title as data and leaves mixed feedback with the normal decision workflow', () => {
    expect(explicitOperatorRenameTitle('Rename the roadmap to "Replace SQL with Python".')).toBe('Replace SQL with Python');
    expect(explicitOperatorRenameTitle('Đổi tên thành “Python”, rồi thay SQL bằng Python.')).toBeUndefined();
    expect(explicitOperatorRenameTitle('Đổi tên thành “Python”. Chỉ đổi tên, giữ nguyên nội dung và Skill đang chọn.')).toBe('Python');
    expect(explicitOperatorRenameTitle('Hãy đổi tên lộ trình này thành "SQL Core". Giữ nguyên các Skill.')).toBe('SQL Core');
    expect(explicitOperatorRenameTitle('Đặt lại tên đề xuất thành “Python Backend”')).toBe('Python Backend');
    expect(explicitOperatorRenameTitle('Please rename my plan to "SQL Core". Keep the current skills.')).toBe('SQL Core');
    expect(explicitOperatorRenameTitle('Đổi tên thành "SQL Core" và thêm Docker.')).toBeUndefined();
    expect(explicitOperatorRenameTitle('Đổi tiêu đề lộ trình thành "NexEdu V1 — Báo cáo bán hàng" và giữ nguyên các kỹ năng.')).toBe('NexEdu V1 — Báo cáo bán hàng');
    expect(explicitOperatorRenameTitle('Đổi tiêu đề lộ trình thành "NexEdu V1 — Báo cáo bán hàng" và giữ nguyên kỹ năng SQL.', ['SQL'])).toBe('NexEdu V1 — Báo cáo bán hàng');
    expect(explicitOperatorRenameTitle('Đổi tên thành "SQL Core" và giữ nguyên kỹ năng Docker.', ['SQL'])).toBeUndefined();
    expect(operatorFeedbackNeedsCatalogSearch('Đổi tiêu đề lộ trình thành "NexEdu V1 — Báo cáo bán hàng" và giữ nguyên kỹ năng SQL.', ['SQL'])).toBe(false);
    expect(operatorFeedbackNeedsCatalogSearch('Đổi tên thành "SQL Core" và thêm Docker.', ['SQL'])).toBe(true);
  });
  it.each([false, true, 'handoff', 'explicit-rename'] as const)('revalidates Catalog candidates without depending on new search (%s)', async (scenario) => {
    const explicitRename = scenario === 'explicit-rename';
    const renameOnly = scenario === true || explicitRename;
    const handoff = scenario === 'handoff';
    const taskId = '11111111-1111-4111-8111-111111111111';
    const ownerId = 'learner-1';
    const roadmapId = 'roadmap.javascript';
    const itemId = 'item.javascript.basics';
    const candidateId = '22222222-2222-4222-8222-222222222222';
    const operationId = stableOwnerOperationId(taskId, 2);
    const commandId = stableOwnerCommandId(taskId, 2);
    const newTitle = 'Python — NexEdu S18 A';
    const changedGoal = explicitRename ? `Đổi tên lộ trình thành “${newTitle}”. Chỉ đổi tên, giữ nguyên nội dung và Skill đang chọn.`
      : renameOnly ? 'Rename this roadmap to API practice' : 'Change the goal to JavaScript';
    const reviewedGoal = renameOnly ? changedGoal : 'Learn JavaScript';
    const clarification = 'Beginner';
    const task: Record<string, any> = { id: taskId, ownerId, taskRevision: 2, writerGeneration: 1, backgroundRevision: 2,
      kind: 'GOAL_TO_SKILLS', status: 'RUNNING', executionMode: 'OPERATOR', expiresAt: new Date(Date.now() + 60_000),
      acceptedAt: new Date(), metadataExpiresAt: new Date(Date.now() + 60_000), currentOperationId: null,
      controls: { ownerControlEpoch: 2, traceId: 'trace-changed-goal' }, payload: { goal: 'Learn Java',
        ...(handoff ? { selectedSkillRoadmapIds: [roadmapId] } : {}), messages: [
        { id: '33333333-3333-4333-8333-333333333333', role: 'user', text: changedGoal },
        ...(!explicitRename ? [{ id: '44444444-4444-4444-8444-444444444444', role: 'user', text: clarification }] : []),
      ] }, checkpoint: { context: { observedRefs: [], observedSkills: {}, observedItems: [],
          readSkills: renameOnly ? [roadmapId] : [], candidates: {} },
        observations: renameOnly ? [{ name: 'read_skill', args: { roadmapId },
          observation: { status: 'data', data: { roadmapId }, sourceRefs: [`ROADMAP:${roadmapId}`] } }] : [],
        currentProposal: handoff ? undefined : renameOnly
          ? { title: 'JavaScript roadmap', skillRoadmapIds: [roadmapId], skillLabels: ['JavaScript'],
            ...(explicitRename ? { sourceFingerprints: { [roadmapId]: 'snapshot-v1' }, excludedCanonicalItemIds: ['item.optional'] } : {}) }
          : { title: 'Java', skillRoadmapIds: ['roadmap.java'], skillLabels: ['Java'] }, reviewedGoal,
        consumedMessageId: '33333333-3333-4333-8333-333333333333',
        conversation: [{ question: 'Would you like to keep this proposal or change it?', answer: changedGoal }],
        question: explicitRename ? undefined : 'What experience level?', workflowSelectionAttempted: false, workflowClarificationUsed: true },
      decisionCount: 2, toolCount: renameOnly ? 6 : 5, activeUsedMs: 0, leaseToken: 2, workerSlot: 1,
      leaseUntil: new Date(Date.now() + 60_000), segmentStartedAt: null,
      policyVersion: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1', consentVersion: 'terms-v1' };
    const lease = { taskId, ownerId, leaseToken: 2, workerSlot: 1, writerGeneration: 1, executionMode: 'OPERATOR', traceId: 'trace-changed-goal' };
    const prepared = { operationId, proposalRevision: 2, controlEpoch: 2, commandId,
      recipe: { mode: 'SKILLS' as const, commandId, title: explicitRename ? newTitle : 'JavaScript roadmap', skills: [
        { id: 'skill.javascript', label: 'JavaScript', priority: 'UNSPECIFIED' as const,
          catalogRef: { kind: 'ROADMAP' as const, id: roadmapId } },
      ], sourceFingerprint: 'a'.repeat(64), ...(explicitRename ? { excludedCanonicalItemIds: ['item.optional'] } : {}) },
      recipeHash: 'b'.repeat(64), effectiveHash: 'c'.repeat(64),
      sourceFingerprint: 'a'.repeat(64), documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64),
      projection: { title: explicitRename ? newTitle : 'JavaScript roadmap', document: { title: explicitRename ? newTitle : 'JavaScript roadmap' } },
      publicSources: { roadmapIds: [roadmapId], itemIds: [itemId] }, gaps: [] };
    const tx = { $queryRaw: vi.fn(async () => []), learningOperatorTask: {
      findUnique: vi.fn(async () => task), update: vi.fn(async ({ data }: any) => { Object.assign(task, data); return task; }),
    }, learningOperatorOperation: { create: vi.fn(async ({ data }: any) => ({ id: data.id, ...data })) } };
    const tasks = { policy: { enabled: true, allowApply: false, providerEnabled: true, version: 'policy-v1',
      manifestVersion: 'manifest-v1', profileVersion: 'profile-v1', allowedActors: [], maxCalls: 8, maxTools: renameOnly ? 8 : 12,
      maxActiveMs: 120_000, maxSlots: 1, provider: { termsVersion: 'terms-v1', profileVersion: 'profile-v1' } },
      get: vi.fn(async () => task), updateLease: vi.fn(async (_lease: unknown, patch: Record<string, any>) => {
        for (const [key, value] of Object.entries(patch)) {
          if (value && typeof value === 'object' && 'increment' in value) task[key] += value.increment;
          else task[key] = value;
        }
      }), recordCapabilityRequest: vi.fn(async () => undefined),
      prisma: { learningOperatorOperation: { count: vi.fn(async () => 1) }, learningOperatorUsageAttempt: { count: vi.fn(async () => 1) },
        $transaction: vi.fn(async (work: (value: unknown) => unknown) => work(tx as never)) } };
    const provider = { decide: vi.fn(async () => ({ decision: { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [roadmapId] } } })) };
    const tools: any = { revalidateSelectedSkills: vi.fn(async (context: any, ids: string[]) => {
      const id = ids[0]!;
      const label = id === 'roadmap.javascript' ? 'JavaScript' : 'Java';
      context.observedSkills[`skill.${id}`] = { id: `skill.${id}`, label, catalogRef: { kind: 'ROADMAP', id } };
      context.observedRefs.push(`ROADMAP:${id}`);
      context.observedSkillSnapshots = { [id]: 'snapshot-v1' };
      return { status: 'data', data: { results: [{ roadmapId: id }], staleIds: [] }, sourceRefs: [`ROADMAP:${id}`], truncated: false };
    }), execute: vi.fn(async (context: any, decision: any, persistOwnerPrepare: (pending: any) => Promise<void>) => {
      if (decision.name === 'search_skills') {
        if (handoff || renameOnly || !/javascript/iu.test(decision.args.query)) {
          return { status: 'data', data: { results: [] }, sourceRefs: [], truncated: false };
        }
        context.observedSkills['skill.javascript'] = { id: 'skill.javascript', label: 'JavaScript', catalogRef: { kind: 'ROADMAP', id: roadmapId } };
        context.observedRefs.push(`ROADMAP:${roadmapId}`);
        return { status: 'data', data: { results: [{ id: 'skill.javascript', label: 'JavaScript', roadmapId }] },
          sourceRefs: [`ROADMAP:${roadmapId}`], truncated: false };
      }
      if (decision.name === 'read_skill') {
        context.readSkills.push(roadmapId);
        context.observedSkillSnapshots ??= {};
        context.observedSkillSnapshots[roadmapId] = 'snapshot-v1';
        context.observedSkillItems ??= {};
        context.observedSkillItems[roadmapId] = [itemId];
        context.observedItems.push(itemId);
        context.observedRefs.push(`ITEM:${itemId}`);
        return { status: 'data', data: { roadmapId, items: [{ id: itemId, title: 'JavaScript basics' }] },
          sourceRefs: [`ROADMAP:${roadmapId}`, `ITEM:${itemId}`], truncated: false };
      }
      await persistOwnerPrepare({ request: { taskId, operationId, proposalRevision: 2, expectedControlEpoch: 2,
        recipe: prepared.recipe }, requestHash: 'request-hash', args: decision.args });
      context.candidates[candidateId] = prepared;
      return { status: 'data', candidateId, sourceRefs: [`ROADMAP:${roadmapId}`], truncated: false };
    }) };
    tools.searchAndRevalidateSelectedSkills = vi.fn(async (context: any, decision: any, ids: string[], fingerprints: any) => ({
      search: await tools.execute(context, decision),
      revalidation: await tools.revalidateSelectedSkills(context, ids, fingerprints),
    }));
    tools.prepareSkills = vi.fn(async (context, roadmapIds, title, persistOwnerPrepare) => {
      context.observedSkillSnapshots = { [roadmapId]: 'snapshot-v1' };
      await persistOwnerPrepare({ request: { taskId, operationId, proposalRevision: 2, expectedControlEpoch: 2,
        recipe: prepared.recipe }, requestHash: 'request-hash', args: { roadmapIds, title }, origin: 'EXPLICIT_RENAME' });
      context.candidates[candidateId] = prepared;
      return { status: 'data', candidateId, sourceRefs: [`ROADMAP:${roadmapId}`], truncated: false };
    });
    const boundary = { renewWriter: vi.fn().mockResolvedValue(undefined), revokeWriter: vi.fn().mockResolvedValue(undefined) };
    const runner = new OperatorRunnerService(tasks as never, tools as never, provider as never, boundary as never, {} as never,
      async () => undefined);

    await runner.runClaimed(lease as never, new AbortController().signal);

    if (explicitRename) {
      expect(provider.decide).not.toHaveBeenCalled();
      expect(tools.execute).not.toHaveBeenCalled();
      expect(tools.prepareSkills).toHaveBeenCalledWith(expect.anything(), [roadmapId], newTitle, expect.any(Function),
        { [roadmapId]: 'snapshot-v1' }, ['item.optional']);
      expect(task.toolCount).toBe(7);
      expect(task.status).toBe('WAITING_CONFIRMATION');
      expect(tx.learningOperatorOperation.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ payload: expect.objectContaining({ title: newTitle, excludedCanonicalItemIds: ['item.optional'], skills: [expect.objectContaining({
          catalogRef: { kind: 'ROADMAP', id: roadmapId },
        })] }) }),
      }));
      return;
    }
    expect(tasks.updateLease).toHaveBeenCalledWith(lease,
      expect.objectContaining({ decisionCount: { increment: 1 } }), false, 15_000);
    expect(provider.decide.mock.calls[0]?.[0]).toMatchObject({ reviewedGoal: 'Learn Java',
      checkpoint: { requirements: { originalGoal: 'Learn Java', userInputs: expect.arrayContaining([
        expect.objectContaining({ id: '33333333-3333-4333-8333-333333333333', text: changedGoal }),
        expect.objectContaining({ id: '44444444-4444-4444-8444-444444444444', text: clarification }),
      ]) } } });
    expect(tools.execute.mock.calls.map(([, decision]) => decision.name)).toEqual(renameOnly
      ? ['search_skills', 'preview_skills'] : ['search_skills', 'read_skill', 'preview_skills']);
    expect(tools.execute.mock.calls[0]?.[1].args.query).toBe(`${reviewedGoal} Beginner`);
    if (renameOnly) {
      expect(tools.revalidateSelectedSkills).toHaveBeenCalledWith(expect.anything(), [roadmapId], undefined);
      expect(tools.searchAndRevalidateSelectedSkills).toHaveBeenCalledTimes(1);
      expect(task.toolCount).toBe(8);
      expect(provider.decide.mock.calls[0]?.[0]).toMatchObject({
        checkpoint: { currentProposal: { title: 'JavaScript roadmap', skillRoadmapIds: [roadmapId] } },
      });
    }
    if (handoff) {
      expect(tools.revalidateSelectedSkills).toHaveBeenCalledWith(expect.anything(), [roadmapId], undefined);
      expect(provider.decide.mock.calls[0]?.[0]).toMatchObject({ checkpoint: { selectedSkillRoadmapIds: [roadmapId] } });
    }
    expect(tx.learningOperatorOperation.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ payload: expect.objectContaining({ skills: [expect.objectContaining({
        catalogRef: { kind: 'ROADMAP', id: roadmapId },
      })] }) }),
    }));
  });

  it('skips redundant search_skills and read_skill during conversational refinement without Skill change (headroom <= 7/8)', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const ownerId = 'learner-1';
    const roadmapId = 'roadmap.sql';
    const itemId = 'item.sql.select';
    const candidateId = '22222222-2222-4222-8222-222222222222';
    const operationId = stableOwnerOperationId(taskId, 3);
    const commandId = stableOwnerCommandId(taskId, 3);
    const feedback = 'Giữ nguyên Skill SQL, đặt tiêu đề ngắn gọn hơn cho người mới.';
    const task: Record<string, any> = {
      id: taskId, ownerId, taskRevision: 3, writerGeneration: 1, backgroundRevision: 3,
      kind: 'GOAL_TO_SKILLS', status: 'RUNNING', executionMode: 'OPERATOR',
      expiresAt: new Date(Date.now() + 60_000), acceptedAt: new Date(), metadataExpiresAt: new Date(Date.now() + 60_000),
      currentOperationId: null, controls: { ownerControlEpoch: 3, traceId: 'trace-t5-refine' },
      payload: {
        goal: 'Học SQL từ đầu',
        messages: [
          { id: '33333333-3333-4333-8333-333333333333', role: 'user', text: 'Tập trung cơ bản' },
          { id: '44444444-4444-4444-8444-444444444444', role: 'user', text: feedback },
        ],
      },
      checkpoint: {
        context: { observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {},
          observedSkillSnapshots: {}, observedSkillItems: {} },
        observations: [],
        currentProposal: {
          title: 'Lộ trình SQL', proposalRevision: 2,
          skillRoadmapIds: [roadmapId], skillLabels: ['SQL'],
          sourceFingerprints: { [roadmapId]: 'snapshot-v1' },
        },
        reviewedGoal: feedback,
        consumedMessageId: '44444444-4444-4444-8444-444444444444',
        workflowSelectionAttempted: false, workflowClarificationUsed: false,
      },
      decisionCount: 2, toolCount: 5, activeUsedMs: 0, leaseToken: 3, workerSlot: 1,
      leaseUntil: new Date(Date.now() + 60_000), segmentStartedAt: null,
      policyVersion: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1', consentVersion: 'terms-v1',
    };
    const lease = { taskId, ownerId, leaseToken: 3, workerSlot: 1, writerGeneration: 1, executionMode: 'OPERATOR', traceId: 'trace-t5-refine' };
    const prepared = {
      operationId, proposalRevision: 3, controlEpoch: 3, commandId,
      recipe: { mode: 'SKILLS' as const, commandId, title: 'SQL Cơ Bản', skills: [
        { id: 'skill.sql', label: 'SQL', priority: 'UNSPECIFIED' as const, catalogRef: { kind: 'ROADMAP' as const, id: roadmapId } },
      ], sourceFingerprint: 'a'.repeat(64) },
      recipeHash: 'b'.repeat(64), effectiveHash: 'c'.repeat(64), sourceFingerprint: 'a'.repeat(64),
      documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64),
      projection: { title: 'SQL Cơ Bản', document: { title: 'SQL Cơ Bản' } },
      publicSources: { roadmapIds: [roadmapId], itemIds: [itemId] }, gaps: [],
    };
    const tx = {
      $queryRaw: vi.fn(async () => []),
      learningOperatorTask: { findUnique: vi.fn(async () => task), update: vi.fn(async ({ data }: any) => { Object.assign(task, data); return task; }) },
      learningOperatorOperation: { create: vi.fn(async ({ data }: any) => ({ id: data.id, ...data })) },
    };
    const tasks = {
      policy: {
        enabled: true, allowApply: false, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1',
        allowedActors: [], maxCalls: 6, maxTools: 8, maxActiveMs: 120_000, maxSlots: 1,
        provider: { termsVersion: 'terms-v1', profileVersion: 'profile-v1' },
      },
      get: vi.fn(async () => task),
      updateLease: vi.fn(async (_lease: unknown, patch: Record<string, any>) => {
        for (const [key, value] of Object.entries(patch)) {
          if (value && typeof value === 'object' && 'increment' in value) task[key] += value.increment;
          else task[key] = value;
        }
      }),
      recordCapabilityRequest: vi.fn(async () => undefined),
      prisma: { learningOperatorOperation: { count: vi.fn(async () => 1) }, learningOperatorUsageAttempt: { count: vi.fn(async () => 1) },
        $transaction: vi.fn(async (work: (value: unknown) => unknown) => work(tx as never)) },
    };
    const provider = { decide: vi.fn(async () => ({
      decision: { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [roadmapId], title: 'SQL Cơ Bản' } },
    })) };
    const tools: any = {
      revalidateSelectedSkills: vi.fn(async (context: any) => {
        context.observedSkills['skill.sql'] = { id: 'skill.sql', label: 'SQL', catalogRef: { kind: 'ROADMAP', id: roadmapId } };
        context.observedRefs.push(`ROADMAP:${roadmapId}`);
        context.observedSkillSnapshots[roadmapId] = 'snapshot-v1';
        context.observedSkillItems[roadmapId] = [itemId];
        context.readSkills.push(roadmapId);
        return { status: 'data', data: { results: [{ roadmapId }], staleIds: [] }, sourceRefs: [`ROADMAP:${roadmapId}`], truncated: false };
      }),
      searchAndRevalidateSelectedSkills: vi.fn(),
      execute: vi.fn(async (context: any, decision: any, persistOwnerPrepare: (pending: any) => Promise<void>) => {
        expect(decision.name).toBe('preview_skills');
        await persistOwnerPrepare({ request: { taskId, operationId, proposalRevision: 3, expectedControlEpoch: 3, recipe: prepared.recipe },
          requestHash: 'request-hash', args: decision.args });
        context.candidates[candidateId] = prepared;
        return { status: 'data', candidateId, sourceRefs: [`ROADMAP:${roadmapId}`], truncated: false };
      }),
    };
    const boundary = { renewWriter: vi.fn().mockResolvedValue(undefined), revokeWriter: vi.fn().mockResolvedValue(undefined) };
    const runner = new OperatorRunnerService(tasks as never, tools as never, provider as never, boundary as never, {} as never, async () => undefined);

    await runner.runClaimed(lease as never, new AbortController().signal);

    expect(tools.searchAndRevalidateSelectedSkills).not.toHaveBeenCalled();
    expect(tools.revalidateSelectedSkills).toHaveBeenCalledWith(expect.anything(), [roadmapId], { [roadmapId]: 'snapshot-v1' });
    expect(tools.execute.mock.calls.map(([, d]) => d.name)).toEqual(['preview_skills']);
    expect(task.toolCount).toBe(7);
    expect(task.status).toBe('WAITING_CONFIRMATION');
  });
  it('uses the shared canonical hash and keeps safe error codes stable', () => {
    expect(operatorRequestHash({ b: 2, a: 1 })).toBe('43258cff783fe7036d8a43033f830adfc60ec037382473548ac742b888292777');
    expect(operatorError('UNKNOWN_OUTCOME').code).toBe('UNKNOWN_OUTCOME');
    expect(operatorError('UNKNOWN_OUTCOME').statusCode).toBe(409);
  });

  it('masks sensitive goal text before it enters persisted operator summaries', () => {
    expect(maskOperatorGoal('use email person@example.com with api_key=superSecret')).toBe('use email [email] with [credential]');
  });

  it('clamps a trusted composition child to its remaining bounded generation, read, tool and active-time budgets', () => {
    const policy = { maxCalls: 8, maxTools: 12, maxActiveMs: 120_000 };
    const child = { version: 1, parentTurnId: '11111111-1111-4111-8111-111111111111', stepId: 'edit-1', compositionRevision: 2,
      remaining: { generationSlots: 4, readSlots: 2, toolSlots: 6, activeMs: 30_000 } } as const;
    expect(operatorTaskBudget(policy, child)).toEqual({ generationSlots: 4, readSlots: 2, toolSlots: 6, activeMs: 30_000 });
    const policyLimit = { maxCalls: 3, maxTools: 5, maxActiveMs: 20_000 };
    const generousChild = { ...child, remaining: { generationSlots: 8, readSlots: 8, toolSlots: 12, activeMs: 120_000 } };
    expect(operatorTaskBudget(policyLimit, generousChild)).toEqual({ generationSlots: 3, readSlots: 8, toolSlots: 5, activeMs: 20_000 });
    expect(() => operatorTaskBudget(policy, { ...child, remaining: { ...child.remaining, toolSlots: 13 } } as never))
      .toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
  });

  it('checks capacity before new Operator tasks but lets exact replays reach Owner validation', async () => {
    const actor = { userId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a23', userRole: 'learner', traceId: 'trace-1' };
    const input = { requestId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a21', kind: 'GOAL_TO_SKILLS', goal: 'Learn TypeScript',
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true } };
    let prior: { id: string; requestHash: string } | null = null;
    const capacity = vi.fn(async () => { throw operatorError('QUOTA_EXCEEDED', 429); });
    const prisma = { learningOperatorTask: { findUnique: vi.fn(async () => prior) } };
    const service = new OperatorTaskService(prisma as never, { enabled: true, providerEnabled: true, allowedActors: [] } as never, capacity);

    await expect(service.assertStartAvailable(actor, input)).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED', statusCode: 429 });
    expect(capacity).toHaveBeenCalledOnce();

    await expect(service.assertStartAvailable(actor, { ...input, append: {
      planId: '11111111-1111-4111-8111-111111111111', expectedRevision: 1, skillRoadmapId: 'roadmap.docker',
    } })).rejects.toMatchObject({ code: 'OUTSIDE_SCOPE' });
    expect(capacity).toHaveBeenCalledOnce();

    await expect(service.assertStartAvailable(actor, { requestId: input.requestId, kind: 'ARCHIVE_CREATED_PLAN',
      sourceTaskId: '11111111-1111-4111-8111-111111111111' })).rejects.toMatchObject({ code: 'OUTSIDE_SCOPE' });
    await expect(service.assertStartAvailable(actor, { requestId: input.requestId, kind: 'EDIT_OWNED_ROADMAP',
      operations: ['RENAME_TITLE'], recipe: { mode: 'RENAME_TITLE', planId: '11111111-1111-4111-8111-111111111111',
        expectedRevision: 1, title: 'New title' }, consent: input.consent })).rejects.toMatchObject({ code: 'OUTSIDE_SCOPE' });

    prior = { id: deriveAgentTaskId(actor.userId, input.requestId), requestHash: operatorRequestHash(input) };
    await expect(service.assertStartAvailable(actor, input)).resolves.toBeUndefined();
    expect(capacity).toHaveBeenCalledOnce();
    prior = { ...prior, requestHash: '0'.repeat(64) };
    await expect(service.assertStartAvailable(actor, input)).rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });
  });

  it('passes the validated backup consent to capacity admission for a new goal task', async () => {
    const actor = { userId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a23', userRole: 'learner', traceId: 'trace-1' };
    const backupConsent = { accepted: true as const, profileVersion: `or-profile-v1@${'a'.repeat(32)}`, termsVersion: 'or-terms-v1' };
    const consentProfile = { profileVersion: backupConsent.profileVersion, termsVersion: backupConsent.termsVersion,
      disclosure: 'Approved OpenRouter disclosure.' };
    const input = { requestId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a21', kind: 'GOAL_TO_SKILLS', goal: 'Learn TypeScript',
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true }, backupConsent };
    const capacity = vi.fn(async () => {});
    const prisma = { learningOperatorTask: { findUnique: vi.fn(async () => null) } };
    const service = new OperatorTaskService(prisma as never, { enabled: true, providerEnabled: true, allowedActors: [] } as never,
      capacity, undefined, async () => consentProfile);

    await expect(service.assertStartAvailable(actor, input)).resolves.toBeUndefined();

    expect(capacity).toHaveBeenCalledExactlyOnceWith(backupConsent);
  });

  it('allows exact native write previews through admission when Apply is enabled without provider capacity', async () => {
    const actor = { userId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a23', userRole: 'creator', traceId: 'trace-1' };
    const requestId = randomUUID();
    const planId = randomUUID();
    const consent = { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true };
    const capacity = vi.fn(async () => { throw operatorError('QUOTA_EXCEEDED', 429); });
    const service = new OperatorTaskService({ learningOperatorTask: { findUnique: vi.fn(async () => null) } } as never,
      { enabled: true, providerEnabled: true, allowApply: true, allowedActors: [] } as never, capacity);

    await expect(service.assertStartAvailable(actor, { requestId, kind: 'GOAL_TO_SKILLS', goal: 'Append Docker', consent,
      append: { planId, expectedRevision: 1, skillRoadmapId: 'roadmap.docker' } })).resolves.toBeUndefined();
    await expect(service.assertStartAvailable(actor, { requestId, kind: 'EDIT_OWNED_ROADMAP', operations: ['RENAME_TITLE'],
      recipe: { mode: 'RENAME_TITLE', title: 'A new title', planId, expectedRevision: 1 }, consent })).resolves.toBeUndefined();
    expect(capacity).not.toHaveBeenCalled();
  });

  it('requires the Owner to explicitly authorize the APPEND recipe before task creation', async () => {
    const actor = { userId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a23', userRole: 'creator', traceId: 'trace-1' };
    const requestId = randomUUID();
    const prisma = { $transaction: vi.fn() };
    const service = new OperatorTaskService(prisma as never, { enabled: true, providerEnabled: true, allowApply: true } as never);
    const input = { requestId, kind: 'GOAL_TO_SKILLS', goal: 'Append Docker',
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true },
      append: { planId: randomUUID(), expectedRevision: 1, skillRoadmapId: 'roadmap.docker' } };
    const legacyCreateAdmission = { status: 'QUEUED' as const, taskId: deriveAgentTaskId(actor.userId, requestId), requestId,
      controlEpoch: 1, replayed: false, expiresAt: new Date(Date.now() + 60_000).toISOString() };

    await expect(service.start(actor, input, undefined, legacyCreateAdmission)).rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('looks up the exact provider request for UNKNOWN without requeueing or changing its accounting', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const requestId = '22222222-2222-4222-8222-222222222222';
    const recoveryId = '33333333-3333-4333-8333-333333333333';
    const task: Record<string, any> = { id: taskId, ownerId: 'learner-1', taskRevision: 4, writerGeneration: 1,
      status: 'UNKNOWN', currentOperationId: null, outcome: { reason: 'UNKNOWN_OUTCOME' }, controls: {},
      checkpoint: { pendingAiRequestId: requestId }, profileVersion: 'profile-v1', reservedUsdMicros: 17n, actualUsdMicros: 5n };
    const attempt = { id: '44444444-4444-4444-8444-444444444444', taskId, requestId, profileVersion: 'profile-v1',
      status: 'UNKNOWN', reservedUsdMicros: 17n, actualUsdMicros: 5n };
    const tx: any = { $executeRaw: vi.fn(async () => 1),
      $queryRaw: vi.fn(async () => [{ generation: 1, state: 'ACTIVE' }]),
      learningOperatorTask: { findUnique: vi.fn(async () => task), update: vi.fn(async ({ data }: any) => {
        Object.assign(task, data, { ...(data.taskRevision?.increment ? { taskRevision: task.taskRevision + data.taskRevision.increment } : {}) });
        return task;
      }) },
      learningOperatorUsageAttempt: { findUnique: vi.fn(async () => attempt) } };
    const prisma = { learningOperatorTask: { findFirst: vi.fn(async () => task) },
      learningOperatorUsageAttempt: { findUnique: vi.fn(async () => attempt) },
      $transaction: vi.fn(async (work: (value: unknown) => unknown) => work(tx)) };
    const lookup = vi.fn(async () => ({ dispatchCertainty: 'NOT_SENT' as const, generateDispatchState: 'NOT_SENT' as const,
      reservedUsdMicros: '17', actualUsdMicros: '5' }));
    const service = new OperatorTaskService(prisma as never, {} as never, undefined, lookup);

    await expect(service.recover({ userId: task.ownerId, userRole: 'learner', traceId: 'trace-1' }, taskId,
      { requestId: recoveryId, expectedTaskRevision: 4 }, vi.fn()))
      .resolves.toMatchObject({ action: 'UNRESOLVED', task: { status: 'UNKNOWN', taskRevision: 5 } });
    expect(lookup).toHaveBeenCalledOnce();
    expect(lookup).toHaveBeenCalledWith(requestId);
    expect(task).toMatchObject({ status: 'UNKNOWN', reservedUsdMicros: 17n, actualUsdMicros: 5n,
      checkpoint: { pendingAiRequestId: requestId }, controls: { [recoveryId]: { action: 'UNRESOLVED' } } });
    expect(attempt.status).toBe('UNKNOWN');

    lookup.mockRejectedValueOnce(new Error('lookup unavailable'));
    await expect(service.recover({ userId: task.ownerId, userRole: 'learner', traceId: 'trace-1' }, taskId,
      { requestId: '55555555-5555-4555-8555-555555555555', expectedTaskRevision: 5 }, vi.fn()))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(task.taskRevision).toBe(5);

    delete task.checkpoint.pendingAiRequestId;
    await expect(service.recover({ userId: task.ownerId, userRole: 'learner', traceId: 'trace-1' }, taskId,
      { requestId: '66666666-6666-4666-8666-666666666666', expectedTaskRevision: 5 }, vi.fn()))
      .rejects.toMatchObject({ code: 'UNKNOWN_OUTCOME' });
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it('looks up a projected UNKNOWN request from PARTIAL without resuming or changing accounting', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const requestId = '22222222-2222-4222-8222-222222222222';
    const recoveryId = '33333333-3333-4333-8333-333333333333';
    const ownerId = 'learner-1';
    const task: Record<string, any> = { id: taskId, ownerId, taskRevision: 4, writerGeneration: 1,
      status: 'PARTIAL', currentOperationId: null, outcome: { kind: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME' }, controls: {},
      checkpoint: { pendingAiRequestId: requestId, observations: [{ name: 'read_skill' }] },
      profileVersion: 'profile-v1', reservedUsdMicros: 17n, actualUsdMicros: 5n, decisionCount: 2, toolCount: 1, activeUsedMs: 3_000 };
    const attempt = { id: '44444444-4444-4444-8444-444444444444', taskId, requestId, profileVersion: 'profile-v1',
      status: 'UNKNOWN', reservedUsdMicros: 17n, actualUsdMicros: 5n };
    const tx: any = { $executeRaw: vi.fn(async () => 1),
      $queryRaw: vi.fn(async () => [{ generation: 1, state: 'ACTIVE' }]),
      learningOperatorTask: { findUnique: vi.fn(async () => task), update: vi.fn(async ({ data }: any) => {
        Object.assign(task, data, { ...(data.taskRevision?.increment ? { taskRevision: task.taskRevision + data.taskRevision.increment } : {}) });
        return task;
      }) },
      learningOperatorUsageAttempt: { findUnique: vi.fn(async () => attempt) } };
    const prisma = { learningOperatorTask: { findFirst: vi.fn(async ({ where }: any) => where.ownerId === ownerId ? task : null) },
      learningOperatorUsageAttempt: { findUnique: vi.fn(async () => attempt) },
      $transaction: vi.fn(async (work: (value: unknown) => unknown) => work(tx)) };
    const lookup = vi.fn(async () => ({ dispatchCertainty: 'UNKNOWN' as const, generateDispatchState: 'UNKNOWN' as const,
      reservedUsdMicros: '17', actualUsdMicros: '5' }));
    const service = new OperatorTaskService(prisma as never, {} as never, undefined, lookup);
    const actor = { userId: ownerId, userRole: 'learner', traceId: 'trace-1' };
    const reconcileOwnerEffect = vi.fn();

    task.checkpoint.pendingOwnerPrepare = { request: {}, args: {}, requestHash: 'e'.repeat(64) };
    await expect(service.recover(actor, taskId, { requestId: '88888888-8888-4888-8888-888888888888', expectedTaskRevision: 4 }, reconcileOwnerEffect))
      .rejects.toMatchObject({ code: 'UNKNOWN_OUTCOME' });
    expect(lookup).not.toHaveBeenCalled();
    delete task.checkpoint.pendingOwnerPrepare;

    await expect(service.recover(actor, taskId, { requestId: recoveryId, expectedTaskRevision: 4 }, reconcileOwnerEffect))
      .resolves.toMatchObject({ action: 'UNRESOLVED', task: { status: 'UNKNOWN', taskRevision: 5 } });
    expect(lookup).toHaveBeenCalledExactlyOnceWith(requestId);
    expect(reconcileOwnerEffect).not.toHaveBeenCalled();
    expect(tx.learningOperatorTask.update).toHaveBeenCalledOnce();
    expect(tx.learningOperatorTask.update.mock.calls[0]?.[0].data).not.toHaveProperty('backgroundRevision');
    expect(task).toMatchObject({ status: 'UNKNOWN', reservedUsdMicros: 17n, actualUsdMicros: 5n,
      decisionCount: 2, toolCount: 1, activeUsedMs: 3_000,
      checkpoint: { pendingAiRequestId: requestId, observations: [{ name: 'read_skill' }] },
      controls: { [recoveryId]: { action: 'UNRESOLVED' } } });

    await expect(service.recover({ ...actor, userId: 'other-learner' }, taskId,
      { requestId: '55555555-5555-4555-8555-555555555555', expectedTaskRevision: 5 }, reconcileOwnerEffect))
      .rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(service.recover(actor, taskId,
      { requestId: '66666666-6666-4666-8666-666666666666', expectedTaskRevision: 4 }, reconcileOwnerEffect))
      .rejects.toMatchObject({ code: 'STALE_TASK' });
    attempt.profileVersion = 'foreign-profile';
    await expect(service.recover(actor, taskId,
      { requestId: '77777777-7777-4777-8777-777777777777', expectedTaskRevision: 5 }, reconcileOwnerEffect))
      .rejects.toMatchObject({ code: 'UNKNOWN_OUTCOME' });
    expect(lookup).toHaveBeenCalledOnce();
  });

  it('stops an Owner activation retry loop and leaves the durable operation for reconciliation', async () => {
    const task = { id: '11111111-1111-4111-8111-111111111111', ownerId: 'learner-1', writerGeneration: 1,
      leaseToken: 1, workerSlot: 1, status: 'APPLY_QUEUED', executionMode: 'OPERATOR', kind: 'GOAL_TO_SKILLS',
      currentOperationId: '22222222-2222-4222-8222-222222222222', taskRevision: 3, expiresAt: new Date(Date.now() + 60_000),
      leaseUntil: new Date(Date.now() + 60_000), activeUsedMs: 0, decisionCount: 0, toolCount: 0,
      policyVersion: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1', consentVersion: 'terms-v1',
      controls: { ownerControlEpoch: 1 }, payload: { goal: 'Learn SQL' }, checkpoint: { observations: [] } };
    const lease = { taskId: task.id, ownerId: task.ownerId, leaseToken: 1, workerSlot: 1, writerGeneration: 1 };
    const tasks = { policy: { enabled: true, allowApply: true, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1',
      profileVersion: 'profile-v1', allowedActors: [], maxSlots: 1, maxCalls: 8, maxTools: 12, maxActiveMs: 120_000,
      provider: { termsVersion: 'terms-v1', profileVersion: 'profile-v1' } },
      claim: vi.fn().mockResolvedValueOnce(lease).mockResolvedValue(null), get: vi.fn(async () => task),
      updateLease: vi.fn(async () => undefined), prisma: { learningOperatorOperation: {
        findUnique: vi.fn(async () => ({ id: task.currentOperationId, status: 'APPLYING' })),
      } } };
    const boundary = { execute: vi.fn(async () => { throw new OwnerDispatchNotStartedError(true); }),
      revokeWriter: vi.fn(async () => undefined) };
    const runner = new OperatorRunnerService(tasks as never, {} as never, {} as never, boundary as never, {} as never, async () => undefined);

    await runner.tick();

    expect(tasks.updateLease.mock.calls[0]?.[1]).toEqual(expect.objectContaining({ status: 'PARTIAL' }));
    expect(boundary.execute).toHaveBeenCalledOnce();
    expect(tasks.updateLease).toHaveBeenCalledWith(lease, expect.objectContaining({ status: 'PARTIAL',
      outcome: { reason: 'UNKNOWN_OUTCOME' } }), true);
    expect(tasks.claim).toHaveBeenCalledTimes(2);
  });

  it.each([
    { consent: 'terms-v1', shouldReconcile: true },
    { consent: 'terms-stale', shouldReconcile: false },
  ])('reconciles a persisted Owner prepare before another model decision only with current consent ($consent)', async ({ consent, shouldReconcile }) => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const task = { id: taskId, ownerId: 'learner-1', taskRevision: 2, writerGeneration: 1, kind: 'GOAL_TO_SKILLS',
      status: 'RUNNING', executionMode: 'OPERATOR', expiresAt: new Date(Date.now() + 60_000), acceptedAt: new Date(),
      metadataExpiresAt: new Date(Date.now() + 60_000), currentOperationId: null, controls: { ownerControlEpoch: 1, traceId: 'trace-runner-1' },
      payload: { goal: 'Learn SQL' }, checkpoint: { context: { actorId: 'learner-1', taskId, traceId: 'trace-1', ownerControlEpoch: 1,
        nextProposalRevision: 1, observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {} }, observations: [],
        pendingOwnerPrepare: { request: { taskId, recipe: { mode: 'SKILLS' } }, requestHash: 'a'.repeat(64), args: { roadmapIds: ['roadmap.sql'] } } },
      decisionCount: 1, toolCount: 1, activeUsedMs: 0, leaseToken: 1, workerSlot: 1, leaseUntil: new Date(Date.now() + 60_000),
      segmentStartedAt: null, policyVersion: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1', consentVersion: consent };
    const lease = { taskId, ownerId: task.ownerId, leaseToken: 1, workerSlot: 1, writerGeneration: 1, traceId: 'trace-runner-1' };
    const tasks = { policy: { enabled: true, allowApply: true, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1',
      profileVersion: 'profile-v1', allowedActors: [], maxCalls: 8, maxTools: 12, maxActiveMs: 120_000, maxSlots: 1,
      provider: { termsVersion: 'terms-v1', profileVersion: 'profile-v1' } },
      claim: vi.fn().mockResolvedValueOnce(lease).mockResolvedValue(null), get: vi.fn().mockResolvedValue(task),
      updateLease: vi.fn().mockResolvedValue(undefined), prisma: { learningOperatorOperation: { count: vi.fn().mockResolvedValue(0) } } };
    const provider = { decide: vi.fn().mockResolvedValue({ decision: { kind: 'reply', text: 'Try again.' } }) };
    const tools = { reconcilePendingPrepare: vi.fn(async () => { throw operatorError('UNKNOWN_OUTCOME'); }), execute: vi.fn() };
    const boundary = { renewWriter: vi.fn().mockResolvedValue(undefined), revokeWriter: vi.fn().mockResolvedValue(undefined) };
    const runner = new OperatorRunnerService(tasks as never, tools as never, provider as never, boundary as never, {} as never,
      async () => undefined);

    await runner.tick();

    expect(tools.reconcilePendingPrepare).toHaveBeenCalledTimes(shouldReconcile ? 1 : 0);
    expect(provider.decide).not.toHaveBeenCalled();
    expect(tools.execute).not.toHaveBeenCalled();
    expect(tasks.updateLease).toHaveBeenCalledWith(lease, expect.objectContaining({ status: 'PARTIAL',
      outcome: { reason: 'UNKNOWN_OUTCOME' } }), true);
  });

  it('offers only executable tools for edit intent and keeps Owner confirmation after preparation', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const planId = '22222222-2222-4222-8222-222222222222';
    const operationId = '33333333-3333-4333-8333-333333333333';
    const candidateId = '44444444-4444-4444-8444-444444444444';
    const sourceRef = `MY_ROADMAP:${planId}`;
    const title = 'Updated roadmap';
    const task = { id: taskId, ownerId: 'learner-1', writerGeneration: 1, leaseToken: 1, workerSlot: 1,
      leaseUntil: new Date(Date.now() + 60_000), expiresAt: new Date(Date.now() + 60_000),
      metadataExpiresAt: new Date(Date.now() + 60_000), kind: 'EDIT_OWNED_ROADMAP', status: 'RUNNING',
      executionMode: 'OPERATOR', taskRevision: 1, currentOperationId: null,
      controls: { ownerControlEpoch: 1, ownerEditOperations: ['RENAME_TITLE'] },
      payload: { requestId: '55555555-5555-4555-8555-555555555555', kind: 'EDIT_OWNED_ROADMAP',
        operations: ['RENAME_TITLE'], goal: 'Rename my roadmap', target: { planId, expectedRevision: 3 },
        consent: { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' } },
      checkpoint: { context: { actorId: 'learner-1', taskId, traceId: 'trace-1', ownerControlEpoch: 1,
        nextProposalRevision: 1, observedRefs: [sourceRef], observedSkills: {}, observedItems: [], readSkills: [],
        candidates: {}, editCandidates: {}, observedOwnedRoadmaps: { [planId]: { revision: 3, complete: true,
          placements: [], privatePlacementOmissions: 0 } } }, observations: [{ name: 'read_owned_roadmap', args: { planId, expectedRevision: 3 },
        observation: { status: 'data', data: { kind: 'OWNED_ROADMAP_EDIT_TARGET', planId, revision: 3,
          complete: true, omissions: 0, placements: [] }, sourceRefs: [sourceRef], truncated: false } }] },
      decisionCount: 0, toolCount: 0, activeUsedMs: 0, segmentStartedAt: null,
      policyVersion: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1', consentVersion: 'terms-v1' };
    const lease = { taskId, ownerId: task.ownerId, leaseToken: 1, workerSlot: 1, writerGeneration: 1 };
    const prepared = { operationId, proposalRevision: 1, controlEpoch: 1, commandId: '66666666-6666-4666-8666-666666666666',
      recipe: { mode: 'RENAME_TITLE', planId, expectedRevision: 3, title }, recipeHash: 'a'.repeat(64),
      effectiveHash: 'b'.repeat(64), sourceFingerprint: 'c'.repeat(64), documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64),
      preview: { kind: 'EDIT_OWNED_ROADMAP', planId, title, status: 'ACTIVE', revision: 3,
        operation: { kind: 'RENAME_TITLE', noOp: false, beforeTitle: 'Roadmap', afterTitle: title } } };
    const tx = { $queryRaw: vi.fn(async () => []), learningOperatorTask: {
      findUnique: vi.fn(async () => task), update: vi.fn(async () => task),
    }, learningOperatorOperation: { create: vi.fn(async () => prepared) } };
    const tasks = { policy: { enabled: true, allowApply: true, providerEnabled: true, version: 'policy-v1',
      manifestVersion: 'manifest-v1', profileVersion: 'profile-v1', allowedActors: [], maxCalls: 8, maxTools: 12,
      maxActiveMs: 120_000, maxSlots: 1, provider: { termsVersion: 'terms-v1', profileVersion: 'profile-v1' } },
      claim: vi.fn().mockResolvedValueOnce(lease).mockResolvedValue(null), get: vi.fn(async () => task),
      updateLease: vi.fn(async () => undefined), recordCapabilityRequest: vi.fn(async () => undefined),
      prisma: { learningOperatorOperation: { count: vi.fn(async () => 0) }, learningOperatorUsageAttempt: { count: vi.fn(async () => 0) },
        $transaction: vi.fn(async work => work(tx as never)) } };
    let offeredToolNames: string[] = [];
    const provider = { decide: vi.fn(async (input: { toolSchemas: Record<string, unknown>[] }) => {
      offeredToolNames = input.toolSchemas.map(tool => String(tool.name));
      return { decision: { kind: 'tool', name: 'prepare_rename_title', args: { planId, expectedRevision: 3, title } } };
    }) };
    const tools = { execute: vi.fn(async (context: { editCandidates: Record<string, typeof prepared> }) => {
      context.editCandidates[candidateId] = prepared;
      return { status: 'data', candidateId, sourceRefs: [sourceRef], truncated: false };
    }) };
    const boundary = { renewWriter: vi.fn().mockResolvedValue(undefined), revokeWriter: vi.fn().mockResolvedValue(undefined) };
    const runner = new OperatorRunnerService(tasks as never, tools as never, provider as never, boundary as never, {} as never,
      async () => undefined);

    await runner.tick();

    expect(offeredToolNames).toEqual(['prepare_rename_title', 'ask_user', 'reply_to_user', 'stop_operator']);
    expect(tools.execute).toHaveBeenCalledOnce();
    expect(tx.learningOperatorOperation.create).toHaveBeenCalledOnce();
    expect(tasks.updateLease).toHaveBeenCalledWith(lease, expect.objectContaining({ status: 'WAITING_CONFIRMATION' }), true);
  });

  it('preloads public Skill evidence before selection and carries one clarification into the proposal', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const ownerId = 'learner-1';
    const roadmapId = 'roadmap.graphql';
    const itemId = 'item.graphql.basics';
    const candidateIds = [roadmapId, 'roadmap.python', 'roadmap.sql', 'roadmap.mysql', 'roadmap.postgresql'];
    const candidateItemIds = [itemId, 'item.python.basics', 'item.sql.basics', 'item.mysql.basics', 'item.postgresql.basics'];
    const candidateLabels = ['GraphQL', 'Python', 'SQL', 'MySQL', 'PostgreSQL'];
    const candidateRefs = candidateIds.map(id => `ROADMAP:${id}`);
    const candidateId = '22222222-2222-4222-8222-222222222222';
    const operationId = stableOwnerOperationId(taskId, 1);
    const commandId = stableOwnerCommandId(taskId, 1);
    const sourceRef = `ROADMAP:${roadmapId}`;
    const task: Record<string, any> = { id: taskId, ownerId, taskRevision: 1, writerGeneration: 1, backgroundRevision: 1,
      kind: 'GOAL_TO_SKILLS', status: 'RUNNING', executionMode: 'OPERATOR', expiresAt: new Date(Date.now() + 60_000),
      acceptedAt: new Date(), metadataExpiresAt: new Date(Date.now() + 60_000), currentOperationId: null,
      controls: { ownerControlEpoch: 3, traceId: 'trace-composed-run' }, payload: { goal: 'I want to build a small web app.' },
      checkpoint: null, decisionCount: 0, toolCount: 0, activeUsedMs: 0, leaseToken: 1, workerSlot: 1,
      leaseUntil: new Date(Date.now() + 60_000), segmentStartedAt: null,
      policyVersion: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1', consentVersion: 'terms-v1' };
    const lease = { taskId, ownerId, leaseToken: 1, workerSlot: 1, writerGeneration: 1, executionMode: 'OPERATOR', traceId: 'trace-composed-run' };
    const prepared = { operationId, proposalRevision: 1, controlEpoch: 3, commandId,
      recipe: { mode: 'SKILLS' as const, commandId, title: 'GraphQL roadmap', skills: [
        { id: 'skill.graphql', label: 'GraphQL', priority: 'UNSPECIFIED' as const, catalogRef: { kind: 'ROADMAP' as const, id: roadmapId } },
      ], sourceFingerprint: 'a'.repeat(64) },
      recipeHash: 'b'.repeat(64), effectiveHash: 'c'.repeat(64), sourceFingerprint: 'a'.repeat(64),
      documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64),
      projection: { title: 'GraphQL roadmap', document: { title: 'GraphQL roadmap' } },
      publicSources: { roadmapIds: [roadmapId], itemIds: [itemId] }, gaps: [] };
    const opCreate = vi.fn(async ({ data }: any) => ({ id: data.id, ...data }));
    const tx = { $queryRaw: vi.fn(async () => []), learningOperatorTask: { findUnique: vi.fn(async () => task),
      update: vi.fn(async ({ data }: any) => { Object.assign(task, data); return task; }) },
      learningOperatorOperation: { create: opCreate } };
    const tasks = { policy: { enabled: true, allowApply: false, providerEnabled: true, version: 'policy-v1',
      manifestVersion: 'manifest-v1', profileVersion: 'profile-v1', allowedActors: [], maxCalls: 8, maxTools: 12,
      maxActiveMs: 120_000, maxSlots: 1, provider: { termsVersion: 'terms-v1', profileVersion: 'profile-v1' } },
      claim: vi.fn(), get: vi.fn(async () => task),
      updateLease: vi.fn(async (_lease: unknown, patch: Record<string, any>) => {
        for (const [key, value] of Object.entries(patch)) {
          if (value && typeof value === 'object' && 'increment' in value) task[key] += value.increment;
          else task[key] = value;
        }
      }),
      recordCapabilityRequest: vi.fn(async () => undefined),
      prisma: { learningOperatorOperation: { count: vi.fn(async () => 0) },
        learningOperatorUsageAttempt: { count: vi.fn(async () => 0) },
        $transaction: vi.fn(async (work: (value: unknown) => unknown) => work(tx as never)) } };
    const registry = new AiProviderRegistry();
    const preparedBodies: { countTokensBody: string; generationBody: string }[] = [];
    const baselineBodies: { countTokensBody: string; generationBody: string }[] = [];
    const provider = { decide: vi.fn(async (input: any) => {
      const capabilityInput = { reviewedGoal: input.reviewedGoal, checkpoint: input.checkpoint, toolSchemas: input.toolSchemas,
        sourceRefs: input.sourceRefs, policyVersion: input.policyVersion };
      const request = (checkpoint: any) => registry.prepare({ purpose: 'operator-decision', inputSchema: 'operator.decision.v1',
        dataPolicy: 'GENERAL', input: { ...capabilityInput, checkpoint }, options: { maxOutputTokens: 128 } } as any,
      { model: 'gemini-3.5-flash-lite', policyVersion: 'policy-v1', maxOutputTokens: 128, maxPromptBytes: 24_000,
        maxInputTokens: 8_000 } as any, { qualificationArm: 'PQ' });
      preparedBodies.push(request(input.checkpoint));
      const { skills: _skills, ...baselineCheckpoint } = input.checkpoint;
      baselineBodies.push(request(baselineCheckpoint));
      return preparedBodies.length === 1
        ? { decision: { kind: 'ask', question: 'Which Skill should I prepare?' } }
        : { decision: { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [roadmapId], title: 'GraphQL roadmap' } } };
    }) };
    const owner = { prepare: vi.fn(async (request: any) => ({ taskId, operationId, proposalRevision: 1, controlEpoch: 3, commandId,
      recipeHash: serviceBodyHash(request.recipe), effectiveHash: 'c'.repeat(64), sourceFingerprint: request.recipe.sourceFingerprint,
      documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64), preview: { kind: 'SKILLS', title: request.recipe.title,
        document: { title: request.recipe.title }, publicSources: { roadmapIds: [roadmapId], itemIds: [itemId] }, impacts: [], gaps: [] } })) };
    const tools = { execute: vi.fn(async (context: any, decision: any, persistOwnerPrepare: (pending: any) => Promise<void>) => {
      if (decision.name === 'search_skills') {
        for (const [index, id] of candidateIds.entries()) {
          const label = candidateLabels[index]!;
          context.observedSkills[`skill.${id}`] = { id: `skill.${id}`, label, catalogRef: { kind: 'ROADMAP', id } };
          context.observedRefs.push(`ROADMAP:${id}`);
        }
        return { status: 'data', data: { results: candidateIds.map((id, index) => ({ id: `skill.${id}`,
          label: candidateLabels[index], roadmapId: id })) }, sourceRefs: candidateRefs, truncated: false };
      }
      if (decision.name === 'read_skill') {
        const readRoadmapId = decision.args.roadmapId;
        const candidateIndex = candidateIds.indexOf(readRoadmapId);
        const readItemId = candidateItemIds[candidateIndex];
        context.readSkills.push(readRoadmapId);
        context.observedSkillSnapshots ??= {};
        context.observedSkillSnapshots[readRoadmapId] = 'snapshot-v1';
        context.observedSkillItems ??= {};
        context.observedSkillItems[readRoadmapId] = [readItemId];
        context.observedItems.push(readItemId);
        context.observedRefs.push(`ITEM:${readItemId}`);
        return { status: 'data', data: { roadmapId: readRoadmapId,
          title: candidateLabels[candidateIndex], summary: candidateIndex === 0 ? 'firstfact' : `scope-${candidateIndex}`,
          scope: { audience: 'Backend learners', inScope: [`constraint-${candidateIndex}`], outOfScope: [] },
          privateNote: 'private-note', items: [{ id: readItemId, title: `${readRoadmapId} basics` }] },
          sourceRefs: [`ROADMAP:${readRoadmapId}`, `ITEM:${readItemId}`], truncated: false };
      }
      expect(decision).toMatchObject({ name: 'preview_skills', args: { roadmapIds: [roadmapId], title: 'GraphQL roadmap' } });
      const request = { taskId, operationId, proposalRevision: 1, expectedControlEpoch: 3, recipe: prepared.recipe };
      await persistOwnerPrepare({ request, requestHash: serviceBodyHash(request), args: decision.args });
      const ownerProposal = await owner.prepare(request, { traceId: context.traceId });
      expect(ownerProposal.preview.publicSources).toEqual(prepared.publicSources);
      context.candidates[candidateId] = { ...prepared, recipeHash: ownerProposal.recipeHash };
      return { status: 'data', candidateId, sourceRefs: [sourceRef], truncated: false };
    }) };
    const boundary = { renewWriter: vi.fn().mockResolvedValue(undefined), revokeWriter: vi.fn().mockResolvedValue(undefined),
      execute: vi.fn(), reconcile: vi.fn() };
    const runner = new OperatorRunnerService(tasks as never, tools as never, provider as never, boundary as never, {} as never,
      async () => undefined, undefined, { mode: 'LIVE', manifest: { qualificationArm: 'PQ' } } as any);
    const controlOutbox = backgroundOutbox();
    const controlTx = {
      $queryRaw: vi.fn(async () => [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }]),
      $executeRaw: vi.fn(async () => 1),
      aiAgentJobOutbox: controlOutbox,
      learningOperatorTask: {
        findUnique: vi.fn(async () => task),
        update: vi.fn(async ({ data }: any) => {
          const next = { ...data };
          for (const key of ['taskRevision', 'leaseToken', 'backgroundRevision']) {
            if (data[key]?.increment) next[key] = task[key] + data[key].increment;
          }
          Object.assign(task, next);
          return task;
        }),
      },
      learningCompanionTurn: { findFirst: vi.fn(async () => null) },
    };
    const taskService = new OperatorTaskService({ $transaction: vi.fn(async work => work(controlTx as never)) } as never, {
      enabled: true, allowApply: false, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1',
      allowedActors: [], workingTtlMs: 60_000,
    } as never);

    await runner.runClaimed(lease);
    expect(task.status).toBe('WAITING_INPUT');
    expect(task.checkpoint.question).toBe('Which Skill should I prepare?');
    expect(task.checkpoint.observations.map((row: any) => row.name)).toEqual(['search_skills', 'read_skill', 'read_skill', 'read_skill']);
    expect(provider.decide).toHaveBeenCalledOnce();
    for (const { countTokensBody, generationBody } of preparedBodies) {
      for (const providerBody of [JSON.parse(countTokensBody).generateContentRequest, JSON.parse(generationBody)]) {
        const prompt = JSON.parse(providerBody.contents[0].parts[0].text);
        expect(providerBody.systemInstruction.parts[0].text).toContain('reuse answered preferences');
        expect(prompt.checkpoint.requirements).toMatchObject({ originalGoal: 'I want to build a small web app.', userInputs: [] });
        expect(prompt.checkpoint.skills.map(({ roadmapId: id }: { roadmapId: string }) => id)).toEqual(candidateIds.slice(0, 3));
        expect(JSON.stringify(prompt.checkpoint.skills[0])).toContain('firstfact');
        for (const [index, id] of candidateIds.slice(0, 3).entries()) {
          expect(JSON.stringify(prompt.checkpoint.skills[index])).toContain(`constraint-${index}`);
          expect(prompt.checkpoint.skills[index].sourceRefs).toEqual([`ROADMAP:${id}`]);
        }
        expect(JSON.stringify(prompt.checkpoint.skills)).not.toContain('private-note');
        expect(Buffer.byteLength(JSON.stringify(providerBody))).toBeLessThanOrEqual(24_000);
      }
    }
    expect(task.checkpoint.workflowSelectionAttempted).toBe(true);
    delete task.checkpoint.workflowClarificationUsed;
    expect(provider.decide.mock.calls[0]?.[0].toolSchemas.map(({ name }: any) => name)).toEqual(['preview_skills', 'ask_user']);
    expect(owner.prepare).not.toHaveBeenCalled();
    expect(opCreate).not.toHaveBeenCalled();

    const replyId = '33333333-3333-4333-8333-333333333333';
    const replyInput = { requestId: replyId, expectedTaskRevision: task.taskRevision,
      answer: 'About three hours each week; contact learner@example.com' };
    const replied = await taskService.control({ userId: ownerId, userRole: 'learner', traceId: 'trace-composed-run' },
      taskId, replyId, replyInput, 'input');
    expect(replied.status).toBe('QUEUED');
    expect(task.payload.messages.at(-1)).toMatchObject({ id: replyId, role: 'user',
      text: 'About three hours each week; contact [email]' });
    const revisionAfterReply = task.taskRevision;
    const decisionsAfterReply = task.decisionCount;
    const replay = await taskService.control({ userId: ownerId, userRole: 'learner', traceId: 'trace-composed-run' },
      taskId, replyId, replyInput, 'input');
    expect(replay.taskRevision).toBe(revisionAfterReply);
    expect(task.decisionCount).toBe(decisionsAfterReply);
    expect(controlTx.learningOperatorTask.update).toHaveBeenCalledOnce();
    expect(controlOutbox.createMany).toHaveBeenCalledOnce();
    await expect(taskService.control({ userId: 'other-learner', userRole: 'learner', traceId: 'trace-other' },
      taskId, replyId, replyInput, 'input')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(taskService.control({ userId: ownerId, userRole: 'learner', traceId: 'trace-composed-run' }, taskId,
      '44444444-4444-4444-8444-444444444444', { expectedTaskRevision: revisionAfterReply - 1, answer: 'Stale reply' }, 'input'))
      .rejects.toMatchObject({ code: 'STALE_TASK' });
    await expect(taskService.control({ userId: ownerId, userRole: 'learner', traceId: 'trace-composed-run' }, taskId,
      '55555555-5555-4555-8555-555555555555', { ...replyInput, requestId: replyId }, 'input'))
      .rejects.toMatchObject({ code: 'INVALID_INPUT' });

    task.checkpoint = JSON.parse(JSON.stringify(task.checkpoint));
    task.checkpoint.context.observedSkills = Object.fromEntries(Object.entries(task.checkpoint.context.observedSkills)
      .sort(([left], [right]) => left.localeCompare(right)));
    task.status = 'RUNNING';
    const resumedLease = { ...lease, leaseToken: task.leaseToken };
    await runner.runClaimed(resumedLease);

    expect(provider.decide).toHaveBeenCalledTimes(2);
    expect(preparedBodies).toHaveLength(2);
    for (let index = 0; index < preparedBodies.length; index++) {
      for (const key of ['countTokensBody', 'generationBody'] as const) {
        expect(Buffer.byteLength(preparedBodies[index]![key])).toBeGreaterThan(Buffer.byteLength(baselineBodies[index]![key]));
      }
    }
    for (const providerBody of [JSON.parse(preparedBodies[1]!.countTokensBody).generateContentRequest,
      JSON.parse(preparedBodies[1]!.generationBody)]) {
      const prompt = JSON.parse(providerBody.contents[0].parts[0].text);
      expect(providerBody.systemInstruction.parts[0].text).toContain('reuse answered preferences');
      expect(prompt.checkpoint.requirements).toMatchObject({ originalGoal: 'I want to build a small web app.',
        userInputs: [{ id: replyId, text: 'About three hours each week; contact [email]' }], latestUserInputId: replyId });
      expect(prompt.checkpoint.skills.map(({ roadmapId: id }: { roadmapId: string }) => id)).toEqual(candidateIds.slice(0, 3));
      expect(JSON.stringify(prompt.checkpoint.skills[0])).toContain('firstfact');
      expect(prompt.checkpoint.skills).toHaveLength(3);
      for (const [index, id] of candidateIds.slice(0, 3).entries()) {
        expect(JSON.stringify(prompt.checkpoint.skills[index])).toContain(`constraint-${index}`);
        expect(prompt.checkpoint.skills[index].sourceRefs).toEqual([`ROADMAP:${id}`]);
      }
      expect(JSON.stringify(prompt.checkpoint.skills)).not.toContain('private-note');
      expect(Buffer.byteLength(JSON.stringify(providerBody))).toBeLessThanOrEqual(24_000);
    }
    const decisions = provider.decide.mock.calls.map(([input]) => input);
    expect(decisions.map(({ requestId }) => requestId)).toEqual([1, 2]
      .map(decisionNumber => deriveOperatorCapabilityRequestId(taskId, decisionNumber)));
    expect(decisions.map(({ actorId, taskId: decidedTaskId, taskRevision, traceId, profileVersion, termsVersion }) =>
      ({ actorId, taskId: decidedTaskId, taskRevision, traceId, profileVersion, termsVersion }))).toEqual([
      { actorId: ownerId, taskId, taskRevision: 1, traceId: 'trace-composed-run', profileVersion: 'profile-v1', termsVersion: 'terms-v1' },
      { actorId: ownerId, taskId, taskRevision: revisionAfterReply, traceId: 'trace-composed-run', profileVersion: 'profile-v1', termsVersion: 'terms-v1' },
    ]);
    expect(provider.decide.mock.calls[1]?.[0].checkpoint.conversation).toEqual(expect.arrayContaining([
      expect.objectContaining({ question: 'Which Skill should I prepare?', answer: 'About three hours each week; contact [email]' }),
    ]));
    expect(provider.decide.mock.calls[1]?.[0].checkpoint.observations).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'read_skill' }),
    ]));
    expect(tools.execute.mock.calls[0]?.[1].name).toBe('search_skills');
    expect(tools.execute.mock.calls[1]?.[1].name).toBe('read_skill');
    expect(tools.execute.mock.calls.at(-1)?.[1].name).toBe('preview_skills');
    expect(owner.prepare).toHaveBeenCalledOnce();
    expect(owner.prepare.mock.calls[0]?.[0]).toMatchObject({ taskId, operationId, expectedControlEpoch: 3,
      recipe: { skills: [{ catalogRef: { kind: 'ROADMAP', id: roadmapId } }] } });
    expect(opCreate).toHaveBeenCalledOnce();
    expect(opCreate.mock.calls[0]?.[0].data).toMatchObject({ id: operationId, taskId, ownerId, kind: 'GOAL_TO_SKILLS',
      payload: { commandId, skills: [{ catalogRef: { kind: 'ROADMAP', id: roadmapId } }] } });
    expect(task).toMatchObject({ status: 'WAITING_CONFIRMATION', currentOperationId: operationId });
    expect(boundary.execute).not.toHaveBeenCalled();
    expect(tasks.updateLease).toHaveBeenCalledWith(resumedLease, expect.objectContaining({ decisionCount: { increment: 1 } }), false, 15_000);
    expect(tasks.updateLease).not.toHaveBeenCalledWith(resumedLease, expect.objectContaining({ status: 'APPLY_QUEUED' }), expect.anything());
  });

  it('stops safely after one unavailable automatic Catalog lookup', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const task = { id: taskId, ownerId: 'learner-1', taskRevision: 1, writerGeneration: 1, kind: 'GOAL_TO_SKILLS',
      status: 'RUNNING', executionMode: 'OPERATOR', expiresAt: new Date(Date.now() + 60_000), acceptedAt: new Date(),
      metadataExpiresAt: new Date(Date.now() + 60_000), currentOperationId: null, controls: { ownerControlEpoch: 1, traceId: 'trace-runner-1' },
      payload: { goal: 'Learn SQL' }, checkpoint: null, decisionCount: 0, toolCount: 0, activeUsedMs: 0,
      leaseToken: 1, workerSlot: 1, leaseUntil: new Date(Date.now() + 60_000), segmentStartedAt: null,
      policyVersion: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1', consentVersion: 'terms-v1' };
    const lease = { taskId, ownerId: task.ownerId, leaseToken: 1, workerSlot: 1, writerGeneration: 1, traceId: 'trace-runner-1' };
    const tasks = { policy: { enabled: true, allowApply: true, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1',
      profileVersion: 'profile-v1', allowedActors: [], maxCalls: 8, maxTools: 12, maxActiveMs: 120_000, maxSlots: 1,
      provider: { termsVersion: 'terms-v1', profileVersion: 'profile-v1' } },
      claim: vi.fn().mockResolvedValueOnce(lease).mockResolvedValue(null), get: vi.fn().mockResolvedValue(task),
      updateLease: vi.fn().mockResolvedValue(undefined), recordCapabilityRequest: vi.fn().mockResolvedValue(undefined),
      prisma: { learningOperatorOperation: { count: vi.fn().mockResolvedValue(0) },
        learningOperatorUsageAttempt: { count: vi.fn().mockResolvedValue(0) } } };
    const decision = { kind: 'tool', name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 } };
    const provider = { decide: vi.fn().mockResolvedValue({ decision }) };
    const tools = { execute: vi.fn().mockResolvedValue({ status: 'unavailable', sourceRefs: [], reason: 'UNAVAILABLE' }) };
    const boundary = { renewWriter: vi.fn().mockResolvedValue(undefined), revokeWriter: vi.fn().mockResolvedValue(undefined) };
    const runner = new OperatorRunnerService(tasks as never, tools as never, provider as never, boundary as never, {} as never,
      async () => undefined);

    await runner.tick();

    expect(provider.decide).not.toHaveBeenCalled();
    expect(tools.execute).toHaveBeenCalledOnce();
    expect(tasks.updateLease).toHaveBeenCalledWith(lease, expect.objectContaining({ status: 'PARTIAL',
      outcome: { reason: 'UNAVAILABLE' } }), true);
  });

  it('ends an exhausted clarification with NO_MATCHING_SKILL when the clarified search is empty', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const task: Record<string, any> = { id: taskId, ownerId: 'learner-1', taskRevision: 1, writerGeneration: 1,
      kind: 'GOAL_TO_SKILLS', status: 'RUNNING', executionMode: 'OPERATOR', expiresAt: new Date(Date.now() + 60_000),
      acceptedAt: new Date(), metadataExpiresAt: new Date(Date.now() + 60_000), currentOperationId: null,
      controls: { ownerControlEpoch: 1, traceId: 'trace-no-match' },
      payload: { goal: 'Tôi muốn học backend nhưng chưa chọn công nghệ. Hỏi tôi về nền tảng và thời gian trước khi đề xuất Skill công khai.' }, checkpoint: null,
      decisionCount: 0, toolCount: 0, activeUsedMs: 0, leaseToken: 1, workerSlot: 1,
      leaseUntil: new Date(Date.now() + 60_000), segmentStartedAt: null,
      policyVersion: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1', consentVersion: 'terms-v1' };
    const lease = { taskId, ownerId: task.ownerId, leaseToken: 1, workerSlot: 1, writerGeneration: 1,
      executionMode: 'OPERATOR', traceId: 'trace-no-match' };
    const policy = { enabled: true, allowApply: false, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1',
      profileVersion: 'profile-v1', allowedActors: [], maxCalls: 8, maxTools: 12, maxActiveMs: 120_000,
      provider: { termsVersion: 'terms-v1', profileVersion: 'profile-v1' } };
    const tasks = { policy, get: vi.fn(async () => task), updateLease: vi.fn(async (_lease: unknown, patch: Record<string, any>) => {
      for (const [key, value] of Object.entries(patch)) {
        if (value && typeof value === 'object' && 'increment' in value) task[key] += value.increment;
        else task[key] = value;
      }
    }), recordCapabilityRequest: vi.fn(async () => undefined),
    prisma: { learningOperatorOperation: { count: vi.fn(async () => 0) },
      learningOperatorUsageAttempt: { count: vi.fn(async () => 0) } } };
    const provider = { decide: vi.fn() };
    const tools = { execute: vi.fn(async () => ({ status: 'empty', reason: 'NO_MATCHING_SKILL',
      data: { results: [] }, sourceRefs: [], truncated: false })) };
    const boundary = { renewWriter: vi.fn().mockResolvedValue(undefined), revokeWriter: vi.fn().mockResolvedValue(undefined) };
    const runner = new OperatorRunnerService(tasks as never, tools as never, provider as never, boundary as never, {} as never,
      async () => undefined);

    await runner.runClaimed(lease as never);
    expect(task.status).toBe('WAITING_INPUT');
    expect(task.checkpoint.workflowClarificationUsed).toBe(true);
    expect(task.checkpoint.clarificationCount).toBe(1);

    task.payload.messages.push({ id: '22222222-2222-4222-8222-222222222222', role: 'user', text: 'Scala',
      createdAt: new Date().toISOString() });
    task.status = 'RUNNING';
    task.leaseToken++;
    await runner.runClaimed({ ...lease, leaseToken: task.leaseToken } as never);

    expect(task.status).toBe('PARTIAL');
    expect(task.outcome).toEqual({ reason: 'NO_MATCHING_SKILL' });
    expect(tools.execute.mock.calls.map(([, call]: any[]) => call.name)).toEqual(['search_skills', 'search_skills']);
    expect(provider.decide).not.toHaveBeenCalled();
  });

  it('recovers a pure read outage for one new read without resetting task budgets', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const unavailableDecision = { kind: 'tool', name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 } };
    const task: Record<string, any> = { id: taskId, ownerId: 'learner-1', taskRevision: 4, backgroundRevision: 0, recoveryRevision: 0,
      writerGeneration: 1, leaseToken: 1, workerSlot: 1, leaseUntil: new Date(Date.now() + 60_000),
      kind: 'GOAL_TO_SKILLS', executionMode: 'OPERATOR', status: 'PARTIAL', currentOperationId: null,
      outcome: { reason: 'SOURCE_UNAVAILABLE' }, controls: { ownerControlEpoch: 1 }, payload: { goal: 'Learn SQL' },
      checkpoint: { context: { actorId: 'learner-1', taskId, traceId: 'trace-1', ownerControlEpoch: 1,
        nextProposalRevision: 1, observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {} },
        observations: [{ name: 'search_skills', args: unavailableDecision.args,
          observation: { status: 'unavailable', reason: 'UNAVAILABLE', sourceRefs: [] } }],
        conversation: [{ question: 'Which technology should I search?', answer: 'SQL' }], workflowSelectionAttempted: true,
        workflowClarificationUsed: true, reviewedGoal: 'Learn SQL',
        lastAction: serviceBodyHash(unavailableDecision), repeated: 1 },
      expiresAt: new Date(Date.now() + 60_000), workingExpiresAt: new Date(Date.now() + 60_000),
      metadataExpiresAt: new Date(Date.now() + 60_000), policyVersion: 'policy-v1', manifestVersion: 'manifest-v1',
      profileVersion: 'profile-v1', consentVersion: 'terms-v1', decisionCount: 3, toolCount: 2, activeUsedMs: 5_000 };
    const policy = { enabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1',
      allowedActors: [], providerEnabled: true, provider: { termsVersion: 'terms-v1', profileVersion: 'profile-v1' },
      maxCalls: 8, maxTools: 12, maxActiveMs: 120_000 };
    const makeRecovery = (row: Record<string, any>) => {
      const tx = { $queryRaw: vi.fn(async () => [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }]), $executeRaw: vi.fn(async () => 1),
        aiAgentJobOutbox: backgroundOutbox(),
        learningOperatorTask: { findUnique: vi.fn(async () => row), update: vi.fn(async ({ data }) => {
          Object.assign(row, data, { ...(data.taskRevision?.increment ? { taskRevision: row.taskRevision + data.taskRevision.increment } : {}) });
          return row;
        }) }, learningOperatorUsageAttempt: { findFirst: vi.fn(async () => null), findUnique: vi.fn(async () => null) },
        learningOperatorOperation: { findFirst: vi.fn(async () => null) }, learningCompanionTurn: { findFirst: vi.fn(async () => null) } };
      const capacity = vi.fn(async () => undefined);
      const service = new OperatorTaskService({ learningOperatorTask: { findFirst: vi.fn(async () => row) },
        $transaction: vi.fn(async work => work(tx as never)) } as never, policy as never, capacity);
      return { service, tx, capacity };
    };
    const initialTask = structuredClone(task);
    const { service, capacity } = makeRecovery(task);
    const actor = { userId: task.ownerId, userRole: 'learner', traceId: 'trace-1' };
    const recovery = await service.recover(actor, taskId, { requestId: '44444444-4444-4444-8444-444444444444',
      expectedTaskRevision: 4 }, vi.fn());

    expect(recovery.action).toBe('RESUMED');
    expect(capacity).toHaveBeenCalledOnce();
    expect(task).toMatchObject({ status: 'QUEUED', taskRevision: 5, decisionCount: 3, toolCount: 2, activeUsedMs: 5_000,
      checkpoint: { observations: [{ name: 'search_skills' }] } });
    expect(task.checkpoint.lastAction).toBeUndefined();
    expect(task.checkpoint.repeated).toBeUndefined();

    const lease = { taskId, ownerId: task.ownerId, leaseToken: 1, workerSlot: 1, writerGeneration: 1, executionMode: 'OPERATOR' };
    const runtimeTasks = { policy: { ...policy, maxSlots: 1 },
      claim: vi.fn(async () => { task.status = 'RUNNING'; return lease; }).mockResolvedValueOnce(lease).mockResolvedValue(null),
      get: vi.fn(async () => task), updateLease: vi.fn().mockResolvedValue(undefined),
      recordCapabilityRequest: vi.fn().mockResolvedValue(undefined),
      prisma: { learningOperatorOperation: { count: vi.fn().mockResolvedValue(0) },
        learningOperatorUsageAttempt: { count: vi.fn().mockResolvedValue(0) } } };
    const provider = { decide: vi.fn() };
    const tools = { execute: vi.fn().mockResolvedValue({ status: 'data', data: { results: [] }, sourceRefs: [], truncated: false }) };
    const boundary = { renewWriter: vi.fn().mockResolvedValue(undefined), revokeWriter: vi.fn().mockResolvedValue(undefined) };
    const runner = new OperatorRunnerService(runtimeTasks as never, tools as never, provider as never, boundary as never, {} as never,
      async () => undefined);

    await runner.tick();

    expect(tools.execute).toHaveBeenCalledOnce();
    expect(provider.decide).not.toHaveBeenCalled();
    expect(runtimeTasks.updateLease).toHaveBeenCalledWith(lease, expect.objectContaining({ status: 'PARTIAL',
      outcome: { reason: 'NO_MATCHING_SKILL' } }), true);
    expect(task).toMatchObject({ decisionCount: 3, toolCount: 2, activeUsedMs: 5_000 });

    for (const [index, mutate] of [
      (row: Record<string, any>) => { row.checkpoint.observations[0].observation.status = 'unknown'; },
      (row: Record<string, any>) => { row.checkpoint.pendingAiRequestId = '55555555-5555-4555-8555-555555555555'; },
    ].entries()) {
      const blockedTask = structuredClone(initialTask);
      mutate(blockedTask);
      const blocked = makeRecovery(blockedTask);
      await expect(blocked.service.recover(actor, taskId, { requestId: index === 0
        ? '66666666-6666-4666-8666-666666666666' : '77777777-7777-4777-8777-777777777777',
        expectedTaskRevision: 4 }, vi.fn())).rejects.toMatchObject({ code: 'UNKNOWN_OUTCOME' });
      expect(blocked.tx.learningOperatorTask.update).not.toHaveBeenCalled();
      expect(blocked.capacity).not.toHaveBeenCalled();
    }
  });

  it.each([
    { renewalFailure: 'task', reason: 'TASK_LEASE_RENEWAL_FAILED' },
    { renewalFailure: 'owner', reason: 'OWNER_WRITER_RENEWAL_FAILED' },
  ] as const)('preserves $renewalFailure lease loss as the abort cause without dispatching another tool', async ({ renewalFailure, reason }) => {
    vi.useFakeTimers();
    try {
      const taskId = '11111111-1111-4111-8111-111111111111';
      const task = { id: taskId, ownerId: 'learner-1', taskRevision: 1, writerGeneration: 1, kind: 'GOAL_TO_SKILLS',
        status: 'RUNNING', executionMode: 'OPERATOR', expiresAt: new Date(Date.now() + 60_000), acceptedAt: new Date(),
        metadataExpiresAt: new Date(Date.now() + 60_000), currentOperationId: null, controls: { ownerControlEpoch: 1 },
        payload: { goal: 'Learn Python' }, checkpoint: null, decisionCount: 0, toolCount: 0, activeUsedMs: 0,
        leaseToken: 1, workerSlot: 1, leaseUntil: new Date(Date.now() + 60_000), segmentStartedAt: null,
        policyVersion: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1', consentVersion: 'terms-v1' };
      const lease = { taskId, ownerId: task.ownerId, leaseToken: 1, workerSlot: 1, writerGeneration: 1 };
      const statuses: string[] = [];
      const tasks = {
        policy: { enabled: true, allowApply: true, providerEnabled: true, version: task.policyVersion, manifestVersion: task.manifestVersion,
          profileVersion: task.profileVersion, allowedActors: [], maxCalls: 8, maxTools: 12, maxActiveMs: 120_000, maxSlots: 1,
          provider: { termsVersion: task.consentVersion, profileVersion: task.profileVersion } },
        claim: vi.fn().mockResolvedValueOnce(lease).mockResolvedValue(null), get: vi.fn().mockResolvedValue(task),
        updateLease: vi.fn(async (_lease, data) => {
          if (renewalFailure === 'task' && !Object.keys(data).length) throw operatorError('STALE_TASK');
        }),
        recordCapabilityRequest: vi.fn(async (_lease, _requestId, status) => { statuses.push(status); }),
        prisma: { learningOperatorOperation: { count: vi.fn().mockResolvedValue(0) },
          learningOperatorUsageAttempt: { count: vi.fn().mockResolvedValue(0) } },
      };
      let decisionSignal: AbortSignal | undefined;
      const provider = {
        decide: vi.fn((_input, signal: AbortSignal) => {
          decisionSignal = signal;
          return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(
            new OperatorProviderError('UNAVAILABLE', undefined, undefined, undefined, undefined, false)), { once: true }));
        }),
        getUsageProjection: vi.fn().mockResolvedValue({ attemptIds: ['attempt-1'], reservedUsdMicros: '1', actualUsdMicros: '0',
          generateDispatchState: 'UNKNOWN', dispatchCertainty: 'UNKNOWN' }),
      };
      const tools = availableOperatorCatalogTools();
      const boundary = { execute: vi.fn(), renewWriter: vi.fn(async () => {
        if (renewalFailure === 'owner') throw operatorError('STALE_TASK');
      }), revokeWriter: vi.fn(async () => {}) };
      const runner = new OperatorRunnerService(tasks as never, tools as never, provider as never, boundary as never, {} as never,
        async () => undefined);
      const running = runner.tick();
      for (let i = 0; i < 50 && !decisionSignal; i += 1) await Promise.resolve();
      expect(provider.decide).toHaveBeenCalledOnce();

      await vi.advanceTimersByTimeAsync(5_000);
      await running;

      expect(decisionSignal?.reason).toBe(reason);
      expect(statuses).toEqual(['PENDING', 'UNKNOWN']);
      expect(provider.decide).toHaveBeenCalledOnce();
      expect(tools.execute.mock.calls.map(([, decision]) => decision.name)).toEqual(['search_skills', 'read_skill']);
      expect(boundary.execute).not.toHaveBeenCalled();
      if (renewalFailure === 'owner') expect(boundary.renewWriter).toHaveBeenCalledOnce();
      else expect(boundary.renewWriter).not.toHaveBeenCalled();
      expect(tasks.updateLease).toHaveBeenCalledWith(lease, expect.objectContaining({
        status: 'PARTIAL', outcome: { reason: 'UNKNOWN_OUTCOME' },
      }), true);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    { notDispatched: true, dispatch: 'NOT_SENT', priorAttempts: 0, ordinal: 1, expected: 'FAILED' },
    { notDispatched: false, dispatch: 'UNKNOWN', priorAttempts: 0, ordinal: 1, expected: 'UNKNOWN' },
    { notDispatched: false, dispatch: 'NOT_SENT', certainty: 'UNKNOWN', priorAttempts: 0, ordinal: 1, expected: 'UNKNOWN' },
    { notDispatched: true, dispatch: 'NOT_SENT', priorAttempts: 1, ordinal: 2, expected: 'FAILED' },
    { notDispatched: false, dispatch: 'UNKNOWN', priorAttempts: 0, ordinal: 1, expected: 'UNKNOWN', errorCode: 'PROVIDER_HTTP_ERROR' },
    { notDispatched: false, dispatch: 'NOT_SENT', priorAttempts: 0, ordinal: 1, expected: 'FAILED', errorCode: 'P2028', expectedOutcomeReason: 'UNAVAILABLE' },
  ] as const)('records provider failure as $expected and allocates request ordinal $ordinal', async ({ notDispatched, dispatch, certainty, priorAttempts, ordinal, expected, errorCode, expectedOutcomeReason }) => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const task = { id: taskId, ownerId: 'learner-1', taskRevision: 1, writerGeneration: 1, kind: 'GOAL_TO_SKILLS',
      status: 'RUNNING', executionMode: 'OPERATOR', expiresAt: new Date(Date.now() + 60_000), acceptedAt: new Date(),
      metadataExpiresAt: new Date(Date.now() + 60_000), currentOperationId: null, controls: { ownerControlEpoch: 1 },
      payload: { goal: 'Learn Python' }, checkpoint: null, decisionCount: 0, toolCount: 0, activeUsedMs: 0,
      leaseToken: 1, workerSlot: 1, leaseUntil: new Date(Date.now() + 60_000), segmentStartedAt: null,
      policyVersion: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1', consentVersion: 'terms-v1' };
    const lease = { taskId, ownerId: task.ownerId, leaseToken: 1, workerSlot: 1, writerGeneration: 1 };
    const statuses: string[] = [];
    const tasks = {
      policy: { enabled: true, allowApply: true, providerEnabled: true, version: task.policyVersion, manifestVersion: task.manifestVersion,
        profileVersion: task.profileVersion, allowedActors: [], maxCalls: 8, maxTools: 12, maxActiveMs: 120_000, maxSlots: 1,
        provider: { termsVersion: task.consentVersion, profileVersion: task.profileVersion } },
      claim: vi.fn().mockResolvedValueOnce(lease).mockResolvedValue(null), get: vi.fn().mockResolvedValue(task),
      updateLease: vi.fn().mockResolvedValue(undefined),
      recordCapabilityRequest: vi.fn(async (_lease, _requestId, status) => { statuses.push(status); }),
      prisma: { learningOperatorOperation: { count: vi.fn().mockResolvedValue(0) },
        learningOperatorUsageAttempt: { count: vi.fn().mockResolvedValue(priorAttempts) } },
    };
    const provider = { decide: vi.fn().mockRejectedValue(new OperatorProviderError(errorCode ?? 'UNAVAILABLE', undefined,
      errorCode === 'PROVIDER_HTTP_ERROR' ? 400 : undefined, undefined, undefined, notDispatched)), getUsageProjection: vi.fn().mockResolvedValue({ attemptIds: ['attempt-1'], reservedUsdMicros: '0',
      actualUsdMicros: '0', generateDispatchState: dispatch, ...(certainty ? { dispatchCertainty: certainty } : {}) }) };
    const tools = availableOperatorCatalogTools();
    const boundary = { execute: vi.fn(), revokeWriter: vi.fn(async () => {}) };
    const runner = new OperatorRunnerService(tasks as never, tools as never, provider as never, boundary as never, {} as never, async () => {});
    const warning = errorCode === 'P2028' ? vi.spyOn(console, 'warn').mockImplementation(() => undefined) : undefined;

    await runner.tick();

    expect(statuses).toEqual(['PENDING', expected]);
    expect(tasks.recordCapabilityRequest.mock.calls[1]?.[1]).toBe(tasks.recordCapabilityRequest.mock.calls[0]?.[1]);
    expect(provider.decide).toHaveBeenCalledOnce();
    expect(provider.decide.mock.calls[0]?.[0].requestId).toBe(deriveOperatorCapabilityRequestId(taskId, ordinal));
    expect(tools.execute.mock.calls.map(([, decision]) => decision.name)).toEqual(['search_skills', 'read_skill']);
    expect(boundary.execute).not.toHaveBeenCalled();
    if (expectedOutcomeReason || errorCode === 'PROVIDER_HTTP_ERROR') expect(tasks.updateLease).toHaveBeenCalledWith(lease, expect.objectContaining({
      status: 'PARTIAL', outcome: { reason: expectedOutcomeReason ?? 'UNKNOWN_OUTCOME' },
    }), true);
    if (warning) {
      expect(warning).toHaveBeenCalledWith('[AgentOperator] evaluation decision failed', { taskId, code: 'P2028' });
      warning.mockRestore();
    }
  });

  it('keeps failed capacity attempts on unique per-task ordinals after an explicit safe recovery', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const task = { id: taskId, ownerId: 'learner-1', writerGeneration: 1, leaseToken: 2, workerSlot: 1,
      status: 'RUNNING', leaseUntil: new Date(Date.now() + 60_000), expiresAt: new Date(Date.now() + 60_000), profileVersion: 'profile-v1' };
    let created: Record<string, unknown> | undefined;
    const tx = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => strings.join('').includes('ai_runtime_authorities')
        ? [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }] : []),
      $executeRaw: vi.fn(async () => 1),
      learningOperatorTask: { findUnique: vi.fn(async () => task), updateMany: vi.fn(async () => ({ count: 1 })) },
      learningOperatorUsageAttempt: { findUnique: vi.fn(async () => null), count: vi.fn(async () => 1),
        create: vi.fn(async ({ data }) => { created = data; }), aggregate: vi.fn(async () => ({ _sum: {} })) },
    };
    const prisma = { $transaction: vi.fn(async work => work(tx as never)) };
    const service = new OperatorTaskService(prisma as never, {} as never);
    const lease = { taskId, ownerId: task.ownerId, writerGeneration: 1, leaseToken: 2, workerSlot: 1 };
    const requestId = deriveOperatorCapabilityRequestId(taskId, 2);

    await service.recordCapabilityRequest(lease, requestId, 'FAILED');

    expect(created).toMatchObject({ taskId, requestId, attemptNumber: 2, status: 'FAILED', reservedUsdMicros: 0n, actualUsdMicros: null });
  });

  it('does not exhaust a background execution lease while the current Owner operation is unresolved', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const jobId = '22222222-2222-4222-8222-222222222222';
    const operationId = '33333333-3333-4333-8333-333333333333';
    const now = Date.now();
    const task: any = { id: taskId, ownerId: 'learner-1', status: 'APPLY_QUEUED', writerGeneration: 7,
      backgroundRevision: 2, profileVersion: 'profile-v1', expiresAt: new Date(now + 60_000),
      leaseToken: 9, workerSlot: 1, leaseUntil: new Date(now + 60_000), currentOperationId: operationId,
      checkpoint: { pendingOwnerPrepare: { operationId } }, metadataExpiresAt: new Date(now + 120_000) };
    const job: any = { schemaVersion: 2, jobId, kind: 'RUN_OPERATOR', targetId: taskId, targetRevision: 2,
      deliveryRevision: 3, writerGeneration: 7, profileVersion: 'profile-v1', expiresAt: new Date(now + 60_000).toISOString() };
    const outboxRow: any = { id: jobId, schemaVersion: 2, status: 'V2', deliveryRevision: 3, job,
      deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 7, executionAttempts: 3 };
    const operation = { id: operationId, taskId, ownerId: task.ownerId, status: 'APPLYING' };
    const taskUpdates = vi.fn(async ({ data }: any) => { Object.assign(task, data); return { count: 1 }; });
    const outboxUpdates = vi.fn(async ({ data }: any) => { Object.assign(outboxRow, data); return outboxRow; });
    const tx: any = { $executeRaw: vi.fn(async () => 1), $queryRaw: vi.fn(async () => [{ generation: 7, state: 'ACTIVE' }]),
      learningOperatorTask: { findUnique: vi.fn(async () => task), updateMany: taskUpdates },
      learningOperatorOperation: { findUnique: vi.fn(async () => operation) },
      aiAgentJobOutbox: { findUnique: vi.fn(async () => outboxRow), update: outboxUpdates } };
    const service = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx)) } as never,
      { metadataTtlMs: 60_000 } as never);

    const result = await service.startBackgroundExecution({ taskId, ownerId: task.ownerId, leaseToken: 9, workerSlot: 1,
      writerGeneration: 7 }, job);

    expect(result).toEqual({ started: false, exhausted: true });
    expect(taskUpdates).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      status: 'UNKNOWN', outcome: { reason: 'UNKNOWN_OUTCOME' }, leaseToken: { increment: 1 },
    }) }));
    expect(outboxUpdates).toHaveBeenCalledWith({ where: { id: jobId }, data: expect.objectContaining({
      deliveryState: 'COMPLETE', lastErrorCode: 'UNKNOWN_OUTCOME', boundLeaseToken: null,
    }) });
    expect(task.status).toBe('UNKNOWN');
    expect(outboxRow.deliveryState).toBe('COMPLETE');
  });

  it('keeps retry exhaustion terminal when Owner Apply is confirmed but has not started', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const jobId = '22222222-2222-4222-8222-222222222222';
    const operationId = '33333333-3333-4333-8333-333333333333';
    const now = Date.now();
    const task: any = { id: taskId, ownerId: 'learner-1', status: 'APPLY_QUEUED', writerGeneration: 7,
      backgroundRevision: 2, profileVersion: 'profile-v1', expiresAt: new Date(now + 60_000),
      leaseToken: 9, workerSlot: 1, leaseUntil: new Date(now + 60_000), currentOperationId: operationId,
      checkpoint: {}, metadataExpiresAt: new Date(now + 120_000) };
    const job: any = { schemaVersion: 2, jobId, kind: 'RUN_OPERATOR', targetId: taskId, targetRevision: 2,
      deliveryRevision: 3, writerGeneration: 7, profileVersion: 'profile-v1', expiresAt: new Date(now + 60_000).toISOString() };
    const outboxRow: any = { id: jobId, schemaVersion: 2, status: 'V2', deliveryRevision: 3, job,
      deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 7, executionAttempts: 3 };
    const taskUpdates = vi.fn(async ({ data }: any) => { Object.assign(task, data); return { count: 1 }; });
    const outboxUpdates = vi.fn(async ({ data }: any) => { Object.assign(outboxRow, data); return outboxRow; });
    const tx: any = { $executeRaw: vi.fn(async () => 1), $queryRaw: vi.fn(async () => [{ generation: 7, state: 'ACTIVE' }]),
      learningOperatorTask: { findUnique: vi.fn(async () => task), updateMany: taskUpdates },
      learningOperatorOperation: { findUnique: vi.fn(async () => ({ id: operationId, status: 'CONFIRMED' })) },
      aiAgentJobOutbox: { findUnique: vi.fn(async () => outboxRow), update: outboxUpdates } };
    const service = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx)) } as never,
      { metadataTtlMs: 60_000 } as never);

    await service.startBackgroundExecution({ taskId, ownerId: task.ownerId, leaseToken: 9, workerSlot: 1,
      writerGeneration: 7 }, job);

    expect(task).toMatchObject({ status: 'PARTIAL', outcome: { reason: 'WORKER_ATTEMPTS_EXHAUSTED' } });
    expect(outboxRow.deliveryState).toBe('DEAD_LETTER');
  });

  it('continues only the committed Owner readback after background execution attempts are exhausted', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const jobId = '22222222-2222-4222-8222-222222222222';
    const operationId = '33333333-3333-4333-8333-333333333333';
    const now = Date.now();
    const task: any = { id: taskId, ownerId: 'learner-1', status: 'APPLY_QUEUED', writerGeneration: 7,
      backgroundRevision: 2, profileVersion: 'profile-v1', expiresAt: new Date(now + 60_000),
      leaseToken: 9, workerSlot: 1, leaseUntil: new Date(now + 60_000), currentOperationId: operationId,
      checkpoint: {}, metadataExpiresAt: new Date(now + 120_000) };
    const job: any = { schemaVersion: 2, jobId, kind: 'RUN_OPERATOR', targetId: taskId, targetRevision: 2,
      deliveryRevision: 3, writerGeneration: 7, profileVersion: 'profile-v1', expiresAt: new Date(now + 60_000).toISOString() };
    const outboxRow: any = { id: jobId, schemaVersion: 2, status: 'V2', deliveryRevision: 3, job,
      deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 7, executionAttempts: 3,
      activeDeadlineAt: new Date(now + 30_000) };
    const updateTask = vi.fn(async ({ data }: any) => { Object.assign(task, data); return { count: 1 }; });
    const updateOutbox = vi.fn(async ({ data }: any) => { Object.assign(outboxRow, data); return outboxRow; });
    const tx: any = { $executeRaw: vi.fn(async () => 1), $queryRaw: vi.fn(async () => [{ generation: 7, state: 'ACTIVE' }]),
      learningOperatorTask: { findUnique: vi.fn(async () => task), updateMany: updateTask },
      learningOperatorOperation: { findUnique: vi.fn(async () => ({ id: operationId, taskId, ownerId: task.ownerId,
        status: 'COMMITTED', planId: 'plan-1' })) },
      aiAgentJobOutbox: { findUnique: vi.fn(async () => outboxRow), update: updateOutbox } };
    const service = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx)) } as never,
      { metadataTtlMs: 60_000 } as never);

    await expect(service.startBackgroundExecution({ taskId, ownerId: task.ownerId, leaseToken: 9, workerSlot: 1,
      writerGeneration: 7 }, job)).resolves.toEqual({ started: true });

    expect(task).toMatchObject({ status: 'VERIFYING', workerSlot: 1, leaseToken: 9, currentOperationId: operationId });
    expect(task.outcome).toEqual({ status: 'APPLIED_UNVERIFIED', planId: 'plan-1' });
    expect(updateTask).toHaveBeenCalledOnce();
    expect(updateOutbox).not.toHaveBeenCalled();
    expect(outboxRow.executionAttempts).toBe(3);
  });

  it('takes the existing committed-operation readback path without calling provider or Apply', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const operationId = '33333333-3333-4333-8333-333333333333';
    const task: any = { id: taskId, ownerId: 'learner-1', status: 'VERIFYING', currentOperationId: operationId,
      writerGeneration: 7, leaseToken: 9, workerSlot: 1, leaseUntil: new Date(Date.now() + 60_000),
      expiresAt: new Date(Date.now() + 60_000), executionMode: 'OPERATOR' };
    const lease: any = { taskId, ownerId: task.ownerId, writerGeneration: 7, leaseToken: 9, workerSlot: 1 };
    const evidence = { receipt: { status: 'COMMITTED', commandId: 'command-1' },
      readback: { kind: 'COMPLETE', planId: 'plan-1', committedRevision: 2, currentRevision: 2 } };
    const tasks: any = { get: vi.fn(async () => task), updateLease: vi.fn(),
      finishOwnerOperation: vi.fn(async () => undefined), prisma: { learningOperatorOperation: {
        findUnique: vi.fn(async () => ({ id: operationId, status: 'COMMITTED', receiptKey: 'receipt-1' })) } } };
    const provider = { decide: vi.fn() };
    const tools = { execute: vi.fn() };
    const boundary = { reconcile: vi.fn(async () => evidence), execute: vi.fn(), revokeWriter: vi.fn(async () => undefined) };
    const runner = new OperatorRunnerService(tasks, tools as never, provider as never, boundary as never, {} as never, async () => undefined);

    await runner.runClaimed(lease, new AbortController().signal);

    expect(boundary.reconcile).toHaveBeenCalledWith({ userId: task.ownerId, userRole: 'learner', traceId: '' }, taskId, operationId);
    expect(tasks.finishOwnerOperation).toHaveBeenCalledWith({ userId: task.ownerId, userRole: 'learner', traceId: '' },
      taskId, operationId, lease, evidence);
    expect(boundary.execute).not.toHaveBeenCalled();
    expect(provider.decide).not.toHaveBeenCalled();
    expect(tools.execute).not.toHaveBeenCalled();
  });

  it.each(['UNKNOWN', 'APPLYING'] as const)('does not admit readback-only continuation for unresolved Owner status %s', async operationStatus => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const jobId = '22222222-2222-4222-8222-222222222222';
    const operationId = '33333333-3333-4333-8333-333333333333';
    const now = Date.now();
    const task: any = { id: taskId, ownerId: 'learner-1', status: 'VERIFYING', writerGeneration: 7,
      backgroundRevision: 2, profileVersion: 'profile-v1', expiresAt: new Date(now + 60_000),
      leaseToken: 9, workerSlot: 1, leaseUntil: new Date(now + 60_000), currentOperationId: operationId,
      checkpoint: {}, metadataExpiresAt: new Date(now + 120_000) };
    const job: any = { schemaVersion: 2, jobId, kind: 'RUN_OPERATOR', targetId: taskId, targetRevision: 2,
      deliveryRevision: 3, writerGeneration: 7, profileVersion: 'profile-v1', expiresAt: new Date(now + 60_000).toISOString() };
    const outboxRow: any = { id: jobId, schemaVersion: 2, status: 'V2', deliveryRevision: 3, job,
      deliveryState: 'CLAIMED', boundLeaseToken: 9, boundWriterGeneration: 7, executionAttempts: 3 };
    const tx: any = { $executeRaw: vi.fn(async () => 1), $queryRaw: vi.fn(async () => [{ generation: 7, state: 'ACTIVE' }]),
      learningOperatorTask: { findUnique: vi.fn(async () => task), updateMany: vi.fn(async () => ({ count: 1 })) },
      learningOperatorOperation: { findUnique: vi.fn(async () => ({ id: operationId, status: operationStatus })) },
      aiAgentJobOutbox: { findUnique: vi.fn(async () => outboxRow), update: vi.fn() } };
    const service = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx)) } as never,
      { metadataTtlMs: 60_000 } as never);

    await expect(service.startBackgroundExecution({ taskId, ownerId: task.ownerId, leaseToken: 9, workerSlot: 1,
      writerGeneration: 7 }, job)).resolves.toEqual({ started: false, exhausted: true });
    expect(tx.learningOperatorTask.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      status: 'UNKNOWN', outcome: { reason: 'UNKNOWN_OUTCOME' }, leaseToken: { increment: 1 },
    }) }));
    expect(tx.aiAgentJobOutbox.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      deliveryState: 'COMPLETE', lastErrorCode: 'UNKNOWN_OUTCOME',
    }) }));
  });

  it('preserves the Companion read checkpoint when Operator claim releases its stale lease', async () => {
    const now = new Date();
    const checkpoint = { observations: [{ capability: 'search_public_roadmaps' }] };
    const turn: any = { id: '55555555-5555-4555-8555-555555555555', ownerId: 'learner-1', conversationId: '66666666-6666-4666-8666-666666666666',
      status: 'RUNNING', writerGeneration: 7, workerSlot: 1, leaseToken: 9, leaseUntil: new Date(now.getTime() - 1),
      payloadExpiresAt: new Date(now.getTime() + 60_000), dispatchState: 'SENT', usageJournal: { phase: 'GENERATE' },
      revision: 0, result: { readCheckpoint: checkpoint } };
    const updateTurn = vi.fn(async ({ data }: any) => { Object.assign(turn, data, {
      leaseToken: turn.leaseToken + data.leaseToken.increment, revision: turn.revision + data.revision.increment,
    }); return turn; });
    let turnFindManyCalls = 0;
    const tx: any = { $executeRaw: vi.fn(async () => 1),
      $queryRaw: vi.fn(async () => [{ generation: 7, state: 'ACTIVE', lane: 'DATABASE' }]),
      learningOperatorTask: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
      learningCompanionTurn: { findMany: vi.fn(async () => ++turnFindManyCalls === 1 ? [turn] : []),
        findUnique: vi.fn(async () => turn), update: updateTurn, findFirst: vi.fn(async () => null) },
      learningCompanionConversation: { findUnique: vi.fn(async () => ({ status: 'ACTIVE' })) } };
    const service = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx)) } as never,
      { enabled: true, maxSlots: 2, maxLiveTasks: 5, maxActiveMs: 60_000, maxCalls: 10, maxTools: 10 } as never);

    await expect(service.claim()).resolves.toBeNull();

    expect(updateTurn).toHaveBeenCalledOnce();
    expect(turn).toMatchObject({ status: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME', dispatchState: 'UNKNOWN', leaseToken: 10, revision: 1,
      workerSlot: null, leaseUntil: null, result: { readCheckpoint: checkpoint } });
  });

  it('keeps exact Operator claims from expiring foreign tasks or recovering Companion leases', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const tx: any = { $executeRaw: vi.fn(async () => 1), $queryRaw: vi.fn(async () => [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }]),
      learningOperatorTask: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
      learningCompanionTurn: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) } };
    const service = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx)) } as never,
      { enabled: true, maxSlots: 2, maxLiveTasks: 5, maxActiveMs: 60_000, maxCalls: 10, maxTools: 10 } as never);

    await service.claim(taskId);

    expect(tx.learningOperatorTask.findFirst).toHaveBeenCalledOnce();
    const expiry = tx.learningOperatorTask.findMany.mock.calls.find(([args]: any[]) => args.where?.expiresAt);
    expect(expiry?.[0].where.id).toBe(taskId);
    expect(tx.learningCompanionTurn.findMany.mock.calls.some(([args]: any[]) => args.where?.leaseUntil)).toBe(false);
  });

  it('does not recover a target task before validating a supplied Operator job revision', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const tx: any = { $executeRaw: vi.fn(async () => 1), $queryRaw: vi.fn(async () => [{ generation: 1, state: 'ACTIVE', lane: 'KAFKA' }]),
      learningOperatorTask: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
      learningCompanionTurn: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) } };
    const service = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx)) } as never,
      { enabled: true, maxSlots: 2, maxLiveTasks: 5, maxActiveMs: 60_000, maxCalls: 10, maxTools: 10 } as never);
    const job: any = { kind: 'RUN_OPERATOR', targetId: taskId, targetRevision: 999, writerGeneration: 1,
      profileVersion: 'profile-v1', expiresAt: new Date(Date.now() + 60_000).toISOString() };

    await service.claim(taskId, job);

    expect(tx.learningOperatorTask.findMany.mock.calls.some(([args]: any[]) => args.where?.expiresAt || args.where?.leaseUntil)).toBe(false);
    expect(tx.learningCompanionTurn.findMany.mock.calls.some(([args]: any[]) => args.where?.leaseUntil)).toBe(false);
  });

  it('does not lease an Operator task when its exact background outbox row is missing', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const task: any = { id: taskId, ownerId: 'learner-1', status: 'QUEUED', writerGeneration: 1, leaseToken: 4,
      workerSlot: null, backgroundRevision: 3, profileVersion: 'profile-v1', expiresAt: new Date(Date.now() + 60_000),
      acceptedAt: new Date(), executionMode: 'INFERENCE_ONLY', controls: {} };
    const updateMany = vi.fn(async ({ data }: any) => { Object.assign(task, data, { leaseToken: task.leaseToken + data.leaseToken.increment }); return { count: 1 }; });
    const tx: any = { $executeRaw: vi.fn(async () => 1), $queryRaw: vi.fn(async () => [{ generation: 1, state: 'ACTIVE', lane: 'KAFKA' }]),
      learningOperatorTask: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => task), updateMany,
        findUniqueOrThrow: vi.fn(async () => task) },
      learningCompanionTurn: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
      aiAgentJobOutbox: { findUnique: vi.fn(async () => null), updateMany: vi.fn() } };
    const service = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx)) } as never,
      { enabled: true, maxSlots: 2, maxLiveTasks: 5, maxActiveMs: 60_000, maxCalls: 10, maxTools: 10 } as never);
    const job: any = { jobId: '93000000-0000-4000-8000-000000000011', kind: 'RUN_OPERATOR', targetId: taskId,
      targetRevision: 3, deliveryRevision: 1, writerGeneration: 1, profileVersion: 'profile-v1',
      expiresAt: new Date(Date.now() + 60_000).toISOString() };

    await expect(service.claim(taskId, job)).resolves.toBeNull();

    expect(updateMany).not.toHaveBeenCalled();
    expect(task.leaseToken).toBe(4);
  });

  it.each([
    { label: 'provider request checkpoint', checkpoint: { pendingAiRequestId: '77777777-7777-4777-8777-777777777777' }, attempt: { id: 'attempt-1', status: 'UNKNOWN' }, expired: false },
    { label: 'Owner prepare checkpoint', checkpoint: { pendingOwnerPrepare: { operationId: '88888888-8888-4888-8888-888888888888' } }, attempt: null, expired: false },
    { label: 'expired provider checkpoint', checkpoint: { pendingAiRequestId: '99999999-9999-4999-8999-999999999999' }, attempt: { id: 'attempt-2', status: 'UNKNOWN' }, expired: true },
  ])('keeps an exhausted stale Operator lease UNKNOWN with an unresolved $label', async ({ checkpoint, attempt, expired }) => {
    const now = new Date();
    const task: any = { id: '11111111-1111-4111-8111-111111111111', ownerId: 'learner-1', status: 'RUNNING', writerGeneration: 7,
      backgroundRevision: 2, profileVersion: 'profile-v1', expiresAt: new Date(now.getTime() + (expired ? -1 : 60_000)), decisionCount: 10,
      toolCount: 0, activeUsedMs: 0, leaseToken: 9, workerSlot: 1, leaseUntil: new Date(now.getTime() - 1),
      segmentStartedAt: null, currentOperationId: null, checkpoint, metadataExpiresAt: new Date(now.getTime() + 120_000) };
    const tx: any = { $executeRaw: vi.fn(async () => 1), $queryRaw: vi.fn(async () => [{ generation: 7, state: 'ACTIVE', lane: 'DATABASE' }]),
      learningOperatorTask: { findMany: vi.fn(async () => [task]), findUnique: vi.fn(async () => task), update: vi.fn(async ({ data }: any) => {
        Object.assign(task, data, { leaseToken: task.leaseToken + data.leaseToken.increment }); return task;
      }), findFirst: vi.fn(async () => null) },
      learningOperatorOperation: { findUnique: vi.fn(async () => null), updateMany: vi.fn(async () => ({ count: 1 })) },
      learningOperatorUsageAttempt: { findFirst: vi.fn(async () => attempt) },
      learningCompanionTurn: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) } };
    const service = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx)) } as never,
      { enabled: true, maxSlots: 2, maxLiveTasks: 5, maxActiveMs: 60_000, maxCalls: 10, maxTools: 10 } as never);

    await expect(service.claim()).resolves.toBeNull();

    expect(task).toMatchObject({ status: 'UNKNOWN', outcome: { reason: 'UNKNOWN_OUTCOME' }, leaseToken: 10,
      workerSlot: null, leaseUntil: null });
  });

  it('fails closed before persistence when the Learning owner admission task id does not match the actor/request pair', async () => {
    const transaction = vi.fn();
    const service = new OperatorTaskService({ $transaction: transaction } as never, {} as never);
    const input = { requestId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a21', kind: 'GOAL_TO_SKILLS', goal: 'Learn TypeScript',
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true } };

    await expect(service.start({ userId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a23', userRole: 'learner', traceId: 'trace-1' }, input,
      undefined, { taskId: '11111111-1111-4111-8111-111111111111', requestId: input.requestId, status: 'QUEUED',
        controlEpoch: 1, expiresAt: '2026-10-30T12:00:00.000Z', replayed: false }))
      .rejects.toMatchObject({ code: 'REQUEST_MISMATCH' });
    expect(transaction).not.toHaveBeenCalled();
  });

  it.each([false, true])('creates one runnable Task intent atomically and handles scoped browser capacity=%s', async (scopedBrowser) => {
    vi.stubEnv('AI_QUALIFICATION_MODE', 'CHECK');
    const actor = { userId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a23', userRole: 'learner', traceId: 'trace-task-start' };
    const input = { requestId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a21', kind: 'GOAL_TO_SKILLS', goal: 'Learn TypeScript',
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true } };
    const admission = { taskId: deriveAgentTaskId(actor.userId, input.requestId), requestId: input.requestId, status: 'QUEUED',
      controlEpoch: 1, expiresAt: new Date(Date.now() + 60_000).toISOString(), replayed: false };
    let prior: Record<string, any> | null = null;
    const outbox = backgroundOutbox();
    const startsAt = Date.now() - 1_000;
    const browser = vi.spyOn(browserRuntime, 'browserLiveSession');
    if (scopedBrowser) browser.mockReturnValue({ startsAt, allows: () => true } as never);
    const tx = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => strings.join(' ').includes('ai_runtime_authorities')
        ? [{ generation: 7, state: 'ACTIVE', lane: 'DATABASE' }]
        : [{ globalTasks: Number(scopedBrowser), globalTurns: 0,
          actorTasks: Number(scopedBrowser && !values.some(value => {
            const filter = value as { values?: unknown[]; sql?: string } | undefined;
            return filter?.values?.some(boundary => boundary instanceof Date && boundary.getTime() === startsAt)
              && /WAITING_CONFIRMATION.*workerSlot/s.test(filter.sql ?? '');
          })), actorTurns: 0 }]),
      $executeRaw: vi.fn(async () => 1),
      aiAgentJobOutbox: outbox,
      learningOperatorTask: {
        findUnique: vi.fn(async () => prior), findMany: vi.fn(async () => []),
        findFirst: vi.fn(async () => null),
        create: vi.fn(async ({ data }: any) => { prior = { status: 'QUEUED', ...data }; return prior; }),
      },
      learningOperatorOperation: { findFirst: vi.fn(async () => null) },
      learningCompanionTurn: { findFirst: vi.fn(async () => null) },
    };
    const service = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx as never)) } as never, {
      enabled: true, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1',
      allowedActors: [actor.userId], maxLiveTasks: 20, maxActorTasks: 1, taskTtlMs: 60_000, workingTtlMs: 60_000,
      metadataTtlMs: 60_000, maxCalls: 8, maxTools: 12, maxActiveMs: 120_000,
    } as never);

    const [created, replay] = await (async () => {
      try { return [await service.start(actor, input, undefined, admission), await service.start(actor, input, undefined, admission)]; }
      finally { browser.mockRestore(); }
    })();

    expect(created).toMatchObject({ id: admission.taskId, writerGeneration: 7, backgroundRevision: 1, status: 'QUEUED' });
    expect(replay).toBe(created);
    expect(tx.learningOperatorTask.findMany).not.toHaveBeenCalled();
    expect(tx.learningOperatorTask.create).toHaveBeenCalledOnce();
    expect(outbox.createMany).toHaveBeenCalledOnce();
    expect(outbox.findUnique).toHaveBeenCalledOnce();
    expect(outbox.createMany).toHaveBeenCalledWith({ data: expect.objectContaining({
      schemaVersion: 2, status: 'V2', deliveryState: 'PENDING',
      dedupeKey: `v2:RUN_OPERATOR:${admission.taskId}:1`,
      job: expect.objectContaining({ kind: 'RUN_OPERATOR', targetId: admission.taskId, targetRevision: 1, writerGeneration: 7,
        profileVersion: 'profile-v1', deliveryRevision: 1 }), traceId: actor.traceId, causationId: input.requestId,
    }), skipDuplicates: true });
    expect(tx.learningOperatorTask.create.mock.invocationCallOrder[0]).toBeLessThan(outbox.createMany.mock.invocationCallOrder[0]);
    vi.unstubAllEnvs();
  });

  it('denies Operator admission when browserLiveSession enforces COMPANION_ONLY lane', async () => {
    const actor = { userId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a23', userRole: 'learner', traceId: 'trace-companion-only' };
    const input = {
      requestId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a22',
      kind: 'GOAL_TO_SKILLS' as const,
      goal: 'Learn SQL',
      consent: { termsVersion: 'terms-v1', profileVersion: 'profile-v1', accepted: true as const },
    };
    const browser = vi.spyOn(browserRuntime, 'browserLiveSession').mockReturnValue({
      startsAt: Date.now() - 1_000,
      allows: (_actorId: string, _now?: number, lane?: 'COMPANION' | 'OPERATOR') => lane !== 'OPERATOR',
    } as never);
    const service = new OperatorTaskService({ learningOperatorTask: { findUnique: vi.fn(async () => null) }, $transaction: vi.fn() } as never, {
      enabled: true, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1',
      allowedActors: [actor.userId], maxLiveTasks: 20, maxActorTasks: 1, taskTtlMs: 60_000, workingTtlMs: 60_000,
      metadataTtlMs: 60_000, maxCalls: 8, maxTools: 12, maxActiveMs: 120_000,
    } as never);
    try {
      await expect(service.assertStartAvailable(actor, input)).rejects.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });
    } finally {
      browser.mockRestore();
    }
  });

  it.each([true, false])('uses the exact Owner expiry for confirmation (%s)', async valid => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const operationId = '22222222-2222-4222-8222-222222222222';
    const requestId = '33333333-3333-4333-8333-333333333333';
    const now = Date.now();
    const task = { id: taskId, ownerId: 'learner-1', status: 'WAITING_CONFIRMATION', taskRevision: 1, backgroundRevision: 0,
      writerGeneration: 1, profileVersion: 'profile-v1', expiresAt: new Date(now + 60_000), currentOperationId: operationId,
      kind: 'GOAL_TO_SKILLS', controls: { ownerControlEpoch: 1 }, payload: { goal: 'SQL' } };
    const operation = { id: operationId, taskId, ownerId: task.ownerId, status: 'DRAFT', proposalRevision: 1,
      recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64) };
    const tx = { $queryRaw: vi.fn(async (parts: TemplateStringsArray) => parts.join(' ').includes('ai_runtime_authorities')
      ? [{ generation: 1, state: 'ACTIVE', lane: 'KAFKA' }] : []), $executeRaw: vi.fn(),
      learningOperatorTask: { findUnique: vi.fn(async () => task), update: vi.fn(async () => task) },
      learningOperatorOperation: { findFirst: vi.fn(async () => operation), update: vi.fn() },
      learningCompanionTurn: { findFirst: vi.fn(async () => null) }, aiAgentJobOutbox: backgroundOutbox() };
    const service = new OperatorTaskService({ $transaction: async (work: (transaction: unknown) => unknown) => work(tx) } as never,
      { enabled: true, allowApply: true, providerEnabled: true, version: 'policy-v1' } as never);
    const input = { requestId, operationId, expectedTaskRevision: 1, proposalRevision: 1,
      recipeHash: operation.recipeHash, effectiveHash: operation.effectiveHash };
    const expiresAt = new Date(now + (valid ? 15_000 : -1_000));
    const ack = { taskId, requestId, operationId, proposalRevision: 1, controlEpoch: 1, expiresAt: expiresAt.toISOString(), replayed: false };
    const confirmation = service.control({ userId: task.ownerId, userRole: 'learner', traceId: 'trace-1' }, taskId, requestId, input, 'confirm', ack);
    if (!valid) {
      await expect(confirmation).rejects.toMatchObject({ code: 'STALE_PROPOSAL' });
      expect(tx.learningOperatorOperation.update).not.toHaveBeenCalled();
      return;
    }
    await confirmation;
    expect(tx.learningOperatorOperation.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'CONFIRMED', grantExpiresAt: expiresAt }),
    }));
    expect(tx.learningOperatorTask.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      payload: expect.objectContaining({ syntheticConfirmationMessageIds: [requestId],
        messages: expect.arrayContaining([expect.objectContaining({ id: requestId, role: 'user',
          text: 'Xác nhận thao tác đã xem trước.' })]) }),
    }) }));
  });

  it('invalidates the old draft on proposal feedback and rejects stale confirmation after an exact replay', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const operationId = '22222222-2222-4222-8222-222222222222';
    const requestId = '33333333-3333-4333-8333-333333333333';
    const task = { id: taskId, ownerId: 'learner-1', taskRevision: 1, backgroundRevision: 0, writerGeneration: 1, kind: 'GOAL_TO_SKILLS',
      status: 'WAITING_CONFIRMATION', executionMode: 'OPERATOR', expiresAt: new Date(Date.now() + 60_000),
      acceptedAt: new Date(), metadataExpiresAt: new Date(Date.now() + 60_000), profileVersion: 'profile-v1', currentOperationId: operationId,
      controls: { ownerControlEpoch: 4 }, payload: { goal: 'Learn SQL', messages: [] }, checkpoint: {
        context: { observedSkills: { sql: { label: 'SQL' } }, observedRefs: ['ROADMAP:roadmap.sql'],
          observedItems: ['sql'], readSkills: ['roadmap.sql'], observedSkillSnapshots: { 'roadmap.sql': 'old' },
          observedSkillItems: { 'roadmap.sql': ['sql'] }, candidates: { old: {} } },
        observations: [{ name: 'search_skills', args: { query: 'Learn SQL' } }], workflowSelectionAttempted: true,
        workflowClarificationUsed: true, currentProposal: { title: 'SQL', proposalRevision: 1 } },
      decisionCount: 1, toolCount: 1, reservedUsdMicros: 0n, actualUsdMicros: 0n };
    const operation = { id: operationId, taskId, ownerId: task.ownerId, proposalRevision: 1, status: 'DRAFT',
      recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), payload: { title: 'SQL', skills: [
        { label: 'SQL', catalogRef: { kind: 'ROADMAP', id: 'roadmap.sql' } },
      ] }, projection: {} };
    let persisted: Record<string, unknown> | undefined;
    const outbox = backgroundOutbox();
    const tx = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => strings.join(' ').includes('ai_runtime_authorities')
        ? [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }] : []),
      $executeRaw: vi.fn(async () => 1),
      aiAgentJobOutbox: outbox,
      learningOperatorTask: { findUnique: vi.fn(async () => task), update: vi.fn(async ({ data }) => {
        persisted = data;
        const next = { ...data };
        for (const key of ['taskRevision', 'leaseToken', 'backgroundRevision']) {
          if (data[key]?.increment) next[key] = task[key] + data[key].increment;
        }
        Object.assign(task, next);
        return task;
      }) },
      learningOperatorOperation: { findFirst: vi.fn(async () => operation), update: vi.fn(async ({ data }) => {
        Object.assign(operation, data); return operation;
      }), updateMany: vi.fn(async () => ({ count: 1 })) },
      learningCompanionTurn: { findFirst: vi.fn(async () => null) },
    };
    const service = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx as never)) } as never, {
      enabled: true, allowApply: true, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1',
      allowedActors: [], maxCalls: 8, maxTools: 12, maxActiveMs: 120_000, maxLiveTasks: 20, maxActorTasks: 1, maxSlots: 2,
      taskTtlMs: 60_000, workingTtlMs: 60_000, metadataTtlMs: 60_000, leaseMs: 30_000,
    } as never);
    const actor = { userId: task.ownerId, userRole: 'learner', traceId: 'trace-1' };
    const input = { requestId, expectedTaskRevision: 1, text: 'Change the goal to JavaScript analytics' };
    const invalidation = { taskId, requestId, expectedTaskRevision: 1, operationId, proposalRevision: 1, action: 'FEEDBACK', controlEpoch: 4 };
    const ownerAck = { taskId, requestId, action: 'FEEDBACK', status: 'INVALIDATED', expectedTaskRevision: 1, controlEpoch: 5, replayed: false };

    await expect(service.control(actor, taskId, requestId,
      { requestId, expectedTaskRevision: 1, answer: 'Change the goal to JavaScript analytics' }, 'input'))
      .rejects.toMatchObject({ code: 'STALE_TASK' });
    expect(tx.learningOperatorOperation.updateMany).not.toHaveBeenCalled();
    await expect(service.control(actor, taskId, requestId, input, 'message')).rejects.toMatchObject({ code: 'STALE_PROPOSAL' });
    expect(tx.learningOperatorTask.update).not.toHaveBeenCalled();
    await service.control(actor, taskId, requestId, input, 'message', ownerAck, invalidation);
    expect(persisted?.controls).toMatchObject({ ownerControlEpoch: 5, [requestId]: { hash: expect.any(String) } });
    expect(task).toMatchObject({ status: 'QUEUED', taskRevision: 2, currentOperationId: null,
      controls: { ownerControlEpoch: 5, [requestId]: { hash: expect.any(String) } } });
    expect(task.payload.messages).toEqual([expect.objectContaining({ id: requestId, role: 'user', text: input.text })]);
    expect(operation.status).toBe('REJECTED');
    expect(task.checkpoint).toMatchObject({ observations: [], workflowSelectionAttempted: false, clarificationCount: 1,
      workflowClarificationUsed: false,
      currentProposal: { title: 'SQL', proposalRevision: 1, skillRoadmapIds: ['roadmap.sql'], skillLabels: ['SQL'] },
      context: { observedSkills: {}, observedRefs: [], observedItems: [], readSkills: [],
        observedSkillSnapshots: {}, observedSkillItems: {}, candidates: {} } });
    expect(task.checkpoint.reviewedGoal).toBe(input.text);
    expect(task.decisionCount).toBe(1);
    expect(task.toolCount).toBe(1);
    expect(outbox.createMany).toHaveBeenCalledOnce();
    expect(outbox.createMany.mock.calls[0]?.[0].data).toMatchObject({ dedupeKey: `v2:RUN_OPERATOR:${taskId}:1`,
      job: { targetId: taskId, targetRevision: 1, profileVersion: 'profile-v1' }, traceId: actor.traceId, causationId: requestId });
    expect(tx.learningOperatorOperation.update).toHaveBeenCalledWith({ where: { id: operationId }, data: { status: 'REJECTED' } });

    const revisionAfterInvalidation = task.taskRevision;
    const replay = await service.control(actor, taskId, requestId, input, 'message');
    expect(replay.taskRevision).toBe(revisionAfterInvalidation);
    expect(tx.learningOperatorTask.update).toHaveBeenCalledOnce();
    expect(outbox.createMany).toHaveBeenCalledOnce();
    await expect(service.control({ ...actor, userId: 'other-learner' }, taskId, requestId, input, 'message'))
      .rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(service.control(actor, taskId, '44444444-4444-4444-8444-444444444444',
      { expectedTaskRevision: 1, text: 'A stale new message' }, 'message')).rejects.toMatchObject({ code: 'STALE_TASK' });
    await expect(service.control(actor, taskId, '55555555-5555-4555-8555-555555555555',
      { ...input, requestId }, 'message')).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(service.control(actor, taskId, '66666666-6666-4666-8666-666666666666', {
      expectedTaskRevision: revisionAfterInvalidation, operationId, proposalRevision: 1,
      recipeHash: operation.recipeHash, effectiveHash: operation.effectiveHash,
    }, 'confirm', { taskId, requestId: '66666666-6666-4666-8666-666666666666', operationId,
      proposalRevision: 1, controlEpoch: 5, expiresAt: new Date(Date.now() + 60_000).toISOString(), replayed: false }))
      .rejects.toMatchObject({ code: 'STALE_PROPOSAL' });
    expect(operation.status).toBe('REJECTED');
    expect(operation.grantAt).toBeUndefined();
  });

  it.each([{ taskStatus: 'APPLY_QUEUED', operationStatus: 'CONFIRMED', taskRevision: 2 },
    { taskStatus: 'WAITING_CONFIRMATION', operationStatus: 'DRAFT', taskRevision: 4 }])('reconciles an Owner-cancelled fence after local $taskStatus revision advances', async ({ taskStatus, operationStatus, taskRevision }) => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const operationId = '22222222-2222-4222-8222-222222222222';
    const requestId = '33333333-3333-4333-8333-333333333333';
    const task = { id: taskId, ownerId: 'learner-1', taskRevision, writerGeneration: 1, kind: 'GOAL_TO_SKILLS',
      status: taskStatus, executionMode: 'OPERATOR', expiresAt: new Date(Date.now() + 60_000), acceptedAt: new Date(),
      metadataExpiresAt: new Date(Date.now() + 60_000), currentOperationId: operationId, controls: { ownerControlEpoch: 4 },
      payload: { goal: 'Learn SQL', messages: [] }, checkpoint: { observations: [] }, decisionCount: 1, toolCount: 1,
      reservedUsdMicros: 0n, actualUsdMicros: 0n };
    const operation = { id: operationId, taskId, ownerId: task.ownerId, proposalRevision: 1, status: operationStatus, payload: {}, projection: {} };
    let persisted: Record<string, unknown> | undefined;
    const tx = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => strings.join(' ').includes('ai_runtime_authorities')
        ? [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }] : []),
      $executeRaw: vi.fn(async () => 1),
      learningOperatorTask: { findUnique: vi.fn(async () => task), update: vi.fn(async ({ data }) => { persisted = data; return { ...task, ...data }; }) },
      learningOperatorOperation: { findUnique: vi.fn(async () => operation), updateMany: vi.fn(async () => ({ count: 1 })) },
      learningCompanionTurn: { findFirst: vi.fn(async () => null) },
    };
    const service = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx as never)) } as never, {
      enabled: true, allowApply: true, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1',
      allowedActors: [], maxCalls: 8, maxTools: 12, maxActiveMs: 120_000, maxLiveTasks: 20, maxActorTasks: 1, maxSlots: 2,
      taskTtlMs: 60_000, workingTtlMs: 60_000, metadataTtlMs: 60_000, leaseMs: 30_000,
    } as never);
    const actor = { userId: task.ownerId, userRole: 'learner', traceId: 'trace-1' };
    const input = { requestId, expectedTaskRevision: 1 };
    const invalidation = { taskId, requestId, expectedTaskRevision: 1, action: 'CANCEL', controlEpoch: 4 };
    const ownerAck = { taskId, requestId, action: 'CANCEL', status: 'CANCELLED', expectedTaskRevision: 1, controlEpoch: 5, replayed: false };

    await service.control(actor, taskId, requestId, input, 'cancel', ownerAck, invalidation);

    expect(persisted).toMatchObject({ status: 'CANCELLED', controls: { ownerControlEpoch: 5, __cancel: { hash: expect.any(String), requestId } } });
    expect(tx.learningOperatorOperation.updateMany).toHaveBeenCalledWith({
      where: { id: operationId, status: { not: 'COMMITTED' } }, data: { status: 'REVOKED' },
    });
  });

  it.each([false, true])('binds receipt recovery to Owner epoch with a full transcript (%s)', async fullTranscript => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const operationId = '22222222-2222-4222-8222-222222222222';
    const confirmRequestId = '33333333-3333-4333-8333-333333333333';
    const commandId = '44444444-4444-4444-8444-444444444444';
    const planId = '55555555-5555-4555-8555-555555555555';
    const task: Record<string, any> = { id: taskId, ownerId: 'learner-1', taskRevision: 7, backgroundRevision: 0, recoveryRevision: 1, writerGeneration: 1,
      kind: 'GOAL_TO_SKILLS', status: 'WAITING_CONFIRMATION', executionMode: 'OPERATOR', expiresAt: new Date(Date.now() + 60_000),
      workingExpiresAt: new Date(Date.now() + 60_000), acceptedAt: new Date(), metadataExpiresAt: new Date(Date.now() + 60_000), profileVersion: 'profile-v1',
      currentOperationId: operationId, controls: { ownerControlEpoch: 1 }, payload: { goal: 'Learn SQL', messages: [] },
      checkpoint: { observations: [] }, decisionCount: 1, toolCount: 1, reservedUsdMicros: 0n, actualUsdMicros: 0n,
      leaseToken: 1, workerSlot: 1, activeUsedMs: 0 };
    const operation: Record<string, any> = { id: operationId, taskId, ownerId: task.ownerId, proposalRevision: 2, status: 'DRAFT',
      commandId, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), payload: {}, projection: {}, proof: null,
      receiptKey: null, planId: null };
    const outbox = backgroundOutbox();
    const tx = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => strings.join(' ').includes('ai_runtime_authorities')
        ? [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }] : []),
      $executeRaw: vi.fn(async () => 1),
      aiAgentJobOutbox: { ...outbox, updateMany: vi.fn(async () => ({ count: 1 })) },
      learningOperatorTask: {
        findUnique: vi.fn(async () => task),
        update: vi.fn(async ({ data }) => { Object.assign(task, data); task.taskRevision += 1; return task; }),
        updateMany: vi.fn(async ({ data }) => { Object.assign(task, data); task.status = data.status; return { count: 1 }; }),
      },
      learningOperatorOperation: {
        findFirst: vi.fn(async () => operation),
        findUnique: vi.fn(async () => operation),
        update: vi.fn(async ({ data }) => { Object.assign(operation, data); return operation; }),
        updateMany: vi.fn(async ({ data }) => { Object.assign(operation, data); return { count: 1 }; }),
      },
      learningCompanionTurn: { findFirst: vi.fn(async () => null) },
    };
    const prisma = {
      $transaction: vi.fn(async work => work(tx as never)),
      learningOperatorTask: { findFirst: vi.fn(async () => task) },
      learningOperatorOperation: { findFirst: vi.fn(async () => operation) },
    };
    const service = new OperatorTaskService(prisma as never, {
      enabled: true, allowApply: true, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1',
      allowedActors: [], maxCalls: 8, maxTools: 12, maxActiveMs: 120_000, maxLiveTasks: 20, maxActorTasks: 1, maxSlots: 2,
      taskTtlMs: 60_000, workingTtlMs: 60_000, metadataTtlMs: 60_000, leaseMs: 30_000,
    } as never);
    const actor = { userId: task.ownerId, userRole: 'learner', traceId: 'trace-1' };

    await service.control(actor, taskId, confirmRequestId, { expectedTaskRevision: 7, operationId, proposalRevision: 2,
      recipeHash: operation.recipeHash, effectiveHash: operation.effectiveHash }, 'confirm', {
      taskId, requestId: confirmRequestId, operationId, proposalRevision: 2, controlEpoch: 1,
      expiresAt: new Date(Date.now() + 60_000).toISOString(), replayed: false,
    });
    expect(outbox.createMany).toHaveBeenCalledOnce();
    expect(outbox.createMany.mock.calls[0]?.[0].data).toMatchObject({ dedupeKey: `v2:RUN_OPERATOR:${taskId}:1`,
      job: { targetId: taskId, targetRevision: 1, profileVersion: 'profile-v1' }, causationId: confirmRequestId });
    expect(operation.grantFence).toBe(1);

    task.status = 'PARTIAL';
    operation.status = 'UNKNOWN';
    const proofLocator = 'f'.repeat(64);
    const evidence = { receipt: { status: 'COMMITTED', commandId, ownerEpoch: 1, proofLocator,
      ack: { planId, revision: 3, commandId, replayed: true, ownerEpoch: 1, proofLocator } },
      readback: { kind: 'COMPLETE', reason: 'OWNER_READBACK_VERIFIED', planId, committedRevision: 3, currentRevision: 3 } };
    if (fullTranscript) {
      task.taskRevision = 9;
      task.payload = { goal: 'Learn SQL', messages: [{ id: randomUUID(), role: 'user', text: 'a'.repeat(7_850),
        createdAt: new Date().toISOString() }] };
      await service.recover(actor, taskId, { expectedTaskRevision: task.taskRevision, requestId: randomUUID() }, async () => evidence as never);
    } else {
      await service.reconcileOwnerOperationJob({ kind: 'RECONCILE_OWNER', taskId, operationId, recoveryRevision: 1 } as any, evidence);
    }

    expect(operation).toMatchObject({ status: 'COMMITTED', grantFence: 1, receiptKey: proofLocator, proof: evidence.receipt.ack });
    expect(task.status).toBe('COMPLETED');
  });

  it.each([
    { operationStatus: 'APPLYING', ackStatus: 'COMMITTED', controlEpoch: 4 },
    { operationStatus: 'APPLYING', ackStatus: 'INVALIDATED', controlEpoch: 5 },
    { operationStatus: 'UNKNOWN', ackStatus: 'INVALIDATED', controlEpoch: 5 },
  ] as const)('keeps an owner $ackStatus $operationStatus write recoverable after cancellation', async ({ operationStatus, ackStatus, controlEpoch }) => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const operationId = '22222222-2222-4222-8222-222222222222';
    const requestId = '33333333-3333-4333-8333-333333333333';
    const recoveryRequestId = '44444444-4444-4444-8444-444444444444';
    const task: Record<string, any> = { id: taskId, ownerId: 'learner-1', taskRevision: 2, writerGeneration: 1, kind: 'GOAL_TO_SKILLS',
      status: 'APPLY_QUEUED', executionMode: 'OPERATOR', expiresAt: new Date(Date.now() + 60_000), acceptedAt: new Date(),
      metadataExpiresAt: new Date(Date.now() + 60_000), currentOperationId: operationId, controls: { ownerControlEpoch: 4 },
      payload: { goal: 'Learn SQL', messages: [] }, checkpoint: { observations: [] }, decisionCount: 1, toolCount: 1,
      reservedUsdMicros: 0n, actualUsdMicros: 0n, leaseToken: 2, workerSlot: 1 };
    const operation: Record<string, any> = { id: operationId, taskId, ownerId: task.ownerId, proposalRevision: 1, status: operationStatus,
      commandId: '55555555-5555-4555-8555-555555555555', payload: {}, projection: {}, grantFence: 1 };
    const tx = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => strings.join(' ').includes('ai_runtime_authorities')
        ? [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }] : []),
      $executeRaw: vi.fn(async () => 1),
      aiAgentJobOutbox: { findUnique: vi.fn(async () => ({ retryCount: 1 })), updateMany: vi.fn(async () => ({ count: 0 })) },
      learningOperatorTask: {
        findUnique: vi.fn(async () => task),
        update: vi.fn(async ({ data }) => {
          Object.assign(task, data, {
            ...(data.taskRevision?.increment ? { taskRevision: task.taskRevision + data.taskRevision.increment } : {}),
            ...(data.leaseToken?.increment ? { leaseToken: task.leaseToken + data.leaseToken.increment } : {}),
          });
          return task;
        }),
      },
      learningOperatorOperation: {
        findUnique: vi.fn(async () => operation),
        findFirst: vi.fn(async () => operation),
        update: vi.fn(async ({ data }) => { Object.assign(operation, data); return operation; }),
        updateMany: vi.fn(async ({ where, data }) => {
          if (where.status?.not && operation.status === where.status.not) return { count: 0 };
          Object.assign(operation, data);
          return { count: 1 };
        }),
      },
      learningCompanionTurn: { findFirst: vi.fn(async () => null) },
    };
    const service = new OperatorTaskService({
      $transaction: vi.fn(async work => work(tx as never)),
      learningOperatorTask: { findFirst: vi.fn(async () => task) },
      learningOperatorOperation: { findFirst: vi.fn(async () => operation) },
    } as never, {
      enabled: true, allowApply: true, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1',
      allowedActors: [], maxCalls: 8, maxTools: 12, maxActiveMs: 120_000, maxLiveTasks: 20, maxActorTasks: 1, maxSlots: 2,
      taskTtlMs: 60_000, workingTtlMs: 60_000, metadataTtlMs: 60_000, leaseMs: 30_000,
    } as never);
    const actor = { userId: task.ownerId, userRole: 'learner', traceId: 'trace-1' };
    const input = { requestId, expectedTaskRevision: 2 };
    const invalidation = { taskId, requestId, expectedTaskRevision: 2, action: 'CANCEL', controlEpoch: 4 };
    const ownerAck = { taskId, requestId, action: 'CANCEL', status: ackStatus, expectedTaskRevision: 2, controlEpoch, replayed: false };
    if (ackStatus === 'INVALIDATED') task.taskRevision++;

    await service.control(actor, taskId, requestId, input, 'cancel', ownerAck, invalidation);

    expect(task).toMatchObject(ackStatus === 'INVALIDATED'
      ? { status: 'UNKNOWN', currentOperationId: operationId, outcome: { reason: 'UNKNOWN_OUTCOME' } }
      : { status: 'PARTIAL', currentOperationId: operationId, outcome: { status: 'APPLIED_UNVERIFIED' } });
    expect(operation.status).toBe(operationStatus);

    const proofLocator = 'f'.repeat(64);
    const evidence = { receipt: { status: 'COMMITTED', commandId: operation.commandId, ownerEpoch: 1, proofLocator,
      ack: { planId: '66666666-6666-4666-8666-666666666666', revision: 3, commandId: operation.commandId,
        replayed: true, ownerEpoch: 1, proofLocator } },
      readback: { kind: 'COMPLETE', reason: 'OWNER_READBACK_VERIFIED',
        planId: '66666666-6666-4666-8666-666666666666', committedRevision: 3, currentRevision: 3 } };
    const reconcile = vi.fn(async () => ackStatus === 'INVALIDATED'
      ? { receipt: { status: 'UNKNOWN', commandId: operation.commandId }, readback: { kind: 'UNKNOWN', reason: 'READBACK_UNAVAILABLE' } }
      : evidence);
    await service.recover(actor, taskId, { requestId: recoveryRequestId, expectedTaskRevision: task.taskRevision }, reconcile);
    expect(reconcile).toHaveBeenCalledWith(operationId);
    if (ackStatus === 'INVALIDATED') {
      expect(task).toMatchObject({ status: 'UNKNOWN', outcome: { kind: 'UNKNOWN' } });
    } else {
      expect(operation).toMatchObject({ status: 'COMMITTED', receiptKey: proofLocator, proof: evidence.receipt.ack });
      expect(task.status).toBe('COMPLETED');
    }
  });

  it('does not revoke a dispatched operation when releasing a task as partial', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const operationId = '22222222-2222-4222-8222-222222222222';
    const task: Record<string, any> = { id: taskId, ownerId: 'learner-1', taskRevision: 4, writerGeneration: 1, kind: 'GOAL_TO_SKILLS',
      status: 'RUNNING', leaseToken: 2, workerSlot: 1, leaseUntil: new Date(Date.now() + 60_000), expiresAt: new Date(Date.now() + 60_000),
      segmentStartedAt: null, activeUsedMs: 0, currentOperationId: operationId, metadataExpiresAt: new Date(Date.now() + 60_000) };
    const operation = { id: operationId, taskId, ownerId: task.ownerId, status: 'APPLYING' };
    const tx = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => strings.join(' ').includes('ai_runtime_authorities')
        ? [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }] : []),
      $executeRaw: vi.fn(async () => 1),
      learningOperatorTask: {
        findUnique: vi.fn(async () => task),
        updateMany: vi.fn(async ({ data }) => { Object.assign(task, data); return { count: 1 }; }),
        findUniqueOrThrow: vi.fn(async () => task),
      },
      learningOperatorOperation: { updateMany: vi.fn(async ({ where, data }) => {
        if (where.status?.in?.includes(operation.status)) Object.assign(operation, data);
        return { count: operation.status === data.status ? 1 : 0 };
      }) },
    };
    const service = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx as never)) } as never, {
      metadataTtlMs: 60_000, leaseMs: 30_000, maxActiveMs: 120_000,
    } as never);
    const lease = { taskId, ownerId: task.ownerId, leaseToken: 2, workerSlot: 1, writerGeneration: 1 };

    await service.updateLease(lease, { status: 'PARTIAL', outcome: { reason: 'UNKNOWN_OUTCOME' } }, true);

    expect(task.status).toBe('PARTIAL');
    expect(operation.status).toBe('APPLYING');
    expect(tx.learningOperatorOperation.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: { in: ['DRAFT', 'CONFIRMED'] } }),
      data: { status: 'REVOKED' },
    }));
  });

  it('fences a stale primary release after the fallback claim wins the task row', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const sourceRequestId = '22222222-2222-4222-8222-222222222222';
    const backupRequestId = '33333333-3333-4333-8333-333333333333';
    const task: Record<string, any> = { id: taskId, ownerId: 'learner-1', taskRevision: 4, writerGeneration: 7, kind: 'GOAL_TO_SKILLS',
      status: 'RUNNING', leaseToken: 3, workerSlot: 1, leaseUntil: new Date(Date.now() + 60_000), expiresAt: new Date(Date.now() + 60_000),
      segmentStartedAt: null, activeUsedMs: 0, currentOperationId: null, metadataExpiresAt: new Date(Date.now() + 60_000),
      checkpoint: { pendingAiRequestId: backupRequestId, inferenceFallback: { version: 1, workflowAttempt: 1, switchConsumed: true,
        activeProvider: 'openrouter', sourceRequestId, backupRootRequestId: backupRequestId, activeRequestId: backupRequestId,
        sourceRevision: 3, claimedAt: new Date().toISOString(), reasonCode: 'PROVIDER_UNAVAILABLE', state: 'RUNNING',
        sourceRequestIds: [sourceRequestId], backupRequestIds: [backupRequestId] } } };
    const tx = {
      $executeRaw: vi.fn(async () => 1),
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => strings.join(' ').includes('ai_runtime_authorities')
        ? [{ generation: 7, state: 'ACTIVE' }] : []),
      learningOperatorTask: {
        findUnique: vi.fn(async () => task),
        updateMany: vi.fn(async () => ({ count: 1 })),
        findUniqueOrThrow: vi.fn(async () => task),
      },
    };
    const service = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx as never)) } as never,
      { leaseMs: 30_000, maxActiveMs: 120_000 } as never);
    const primaryLease = { taskId, ownerId: task.ownerId, writerGeneration: 7, leaseToken: 3, workerSlot: 1 };

    await expect(service.updateLease(primaryLease, { status: 'PARTIAL', outcome: { reason: 'PROVIDER_TIMEOUT' } }, true))
      .rejects.toMatchObject({ code: 'STALE_TASK' });

    expect(tx.learningOperatorTask.updateMany).not.toHaveBeenCalled();
  });

  it('fences stale primary checkpoint writes and accepts writes carrying the active fallback root', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const sourceRequestId = '22222222-2222-4222-8222-222222222222';
    const backupRequestId = '33333333-3333-4333-8333-333333333333';
    const checkpoint = { pendingAiRequestId: backupRequestId, inferenceFallback: { version: 1, workflowAttempt: 1, switchConsumed: true,
      activeProvider: 'openrouter', sourceRequestId, backupRootRequestId: backupRequestId, activeRequestId: backupRequestId,
      sourceRevision: 3, claimedAt: new Date().toISOString(), reasonCode: 'PROVIDER_UNAVAILABLE', state: 'RUNNING',
      sourceRequestIds: [sourceRequestId], backupRequestIds: [backupRequestId] } };
    const task: Record<string, any> = { id: taskId, ownerId: 'learner-1', taskRevision: 4, writerGeneration: 7, kind: 'GOAL_TO_SKILLS',
      status: 'RUNNING', leaseToken: 3, workerSlot: 1, leaseUntil: new Date(Date.now() + 60_000), expiresAt: new Date(Date.now() + 60_000),
      segmentStartedAt: null, activeUsedMs: 0, currentOperationId: null, metadataExpiresAt: new Date(Date.now() + 60_000), checkpoint };
    const tx = {
      $executeRaw: vi.fn(async () => 1),
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => strings.join(' ').includes('ai_runtime_authorities')
        ? [{ generation: 7, state: 'ACTIVE' }] : []),
      learningOperatorTask: {
        findUnique: vi.fn(async () => task),
        updateMany: vi.fn(async () => ({ count: 1 })),
        findUniqueOrThrow: vi.fn(async () => task),
      },
    };
    const service = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx as never)) } as never,
      { leaseMs: 30_000, maxActiveMs: 120_000 } as never);
    const staleLease = { taskId, ownerId: task.ownerId, writerGeneration: 7, leaseToken: 3, workerSlot: 1 };

    await expect(service.updateLease(staleLease, { checkpoint }, false)).rejects.toMatchObject({ code: 'STALE_TASK' });
    expect(tx.learningOperatorTask.updateMany).not.toHaveBeenCalled();

    const currentLease = { ...staleLease, inferenceFallbackRootRequestId: backupRequestId };
    await service.updateLease(currentLease, { checkpoint }, false);
    expect(tx.learningOperatorTask.updateMany).toHaveBeenCalledOnce();
  });

  it('retains only a consent-bound fallback source when lineage evidence is complete', () => {
    const sourceRequestId = '22222222-2222-4222-8222-222222222222';
    const backupRequestId = '33333333-3333-4333-8333-333333333333';
    const task = { profileVersion: 'profile-v1', payload: { backupConsent: {
      accepted: true, profileVersion: 'backup-profile-v1', termsVersion: 'backup-terms-v1',
    } }, checkpoint: { inferenceFallback: { version: 1, workflowAttempt: 1, switchConsumed: true,
      activeProvider: 'openrouter', sourceRequestId, backupRootRequestId: backupRequestId, activeRequestId: backupRequestId,
      sourceRevision: 3, claimedAt: new Date().toISOString(), reasonCode: 'PROVIDER_UNAVAILABLE', state: 'RUNNING',
      sourceRequestIds: [sourceRequestId], backupRequestIds: [backupRequestId] },
      inferenceSourceBinding: { requestId: sourceRequestId, inputHash: 'a'.repeat(64), ownerDispatchAtSwitch: 'NOT_SENT',
        profileVersion: 'profile-v1', backupProfileVersion: 'backup-profile-v1', backupTermsVersion: 'backup-terms-v1' } } } as never;

    expect(retainedInferenceSources(task)).toEqual([sourceRequestId]);
    expect(retainedInferenceSources({ ...task, payload: { backupConsent: { accepted: false,
      profileVersion: 'backup-profile-v1', termsVersion: 'backup-terms-v1' } } } as never)).toEqual([]);
  });

  it('gives the pending-decision checkpoint write a 15 second transaction window', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const task: Record<string, any> = { id: taskId, ownerId: 'learner-1', writerGeneration: 7, leaseToken: 3, workerSlot: 1,
      status: 'RUNNING', leaseUntil: new Date(Date.now() + 60_000), expiresAt: new Date(Date.now() + 60_000),
      segmentStartedAt: new Date(), activeUsedMs: 0, taskRevision: 2 };
    const tx = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => strings.join(' ').includes('ai_runtime_authorities')
        ? [{ generation: 7, state: 'ACTIVE' }] : []),
      learningOperatorTask: {
        findUnique: vi.fn(async () => task),
        updateMany: vi.fn(async () => ({ count: 1 })),
        findUniqueOrThrow: vi.fn(async () => task),
      },
    };
    const transaction = vi.fn(async (work, _options) => work(tx as never));
    const service = new OperatorTaskService({ $transaction: transaction } as never, { leaseMs: 30_000, maxActiveMs: 120_000 } as never);
    const lease = { taskId, ownerId: task.ownerId, writerGeneration: 7, leaseToken: 3, workerSlot: 1 };

    await service.updateLease(lease, { checkpoint: { pendingAiRequestId: 'request-4' }, decisionCount: { increment: 1 } }, false, 15_000);

    expect(transaction).toHaveBeenCalledWith(expect.any(Function), { timeout: 15_000 });
    expect(tx.learningOperatorTask.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ writerGeneration: 7, leaseToken: 3, workerSlot: 1, ownerId: 'learner-1' }),
    }));
  });

  it('readback-recovers a legacy revoked operation only for a partial unknown outcome', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const operationId = '22222222-2222-4222-8222-222222222222';
    const requestId = '33333333-3333-4333-8333-333333333333';
    const task: Record<string, any> = { id: taskId, ownerId: 'learner-1', taskRevision: 4, writerGeneration: 1,
      status: 'PARTIAL', currentOperationId: operationId, outcome: { reason: 'UNKNOWN_OUTCOME' }, controls: {}, payload: { messages: [] } };
    const operation: Record<string, any> = { id: operationId, taskId, ownerId: task.ownerId, commandId: '44444444-4444-4444-8444-444444444444',
      status: 'REVOKED', grantFence: 1 };
    const tx = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => strings.join(' ').includes('ai_runtime_authorities')
        ? [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }] : []),
      $executeRaw: vi.fn(async () => 1),
      aiAgentJobOutbox: { findUnique: vi.fn(async () => ({ retryCount: 1 })), updateMany: vi.fn(async () => ({ count: 0 })) },
      learningOperatorTask: {
        findUnique: vi.fn(async () => task),
        update: vi.fn(async ({ data }) => {
          Object.assign(task, data, { ...(data.taskRevision?.increment ? { taskRevision: task.taskRevision + data.taskRevision.increment } : {}) });
          return task;
        }),
      },
      learningOperatorOperation: { update: vi.fn(async ({ data }) => { Object.assign(operation, data); return operation; }) },
    };
    const prisma = {
      learningOperatorTask: { findFirst: vi.fn(async () => task) },
      learningOperatorOperation: { findFirst: vi.fn(async ({ where }) => {
        const allowed = where.status?.in ?? [where.status];
        return where.id === operationId && where.taskId === taskId && where.ownerId === task.ownerId && allowed.includes(operation.status)
          ? operation : null;
      }) },
      $transaction: vi.fn(async work => work(tx as never)),
    };
    const service = new OperatorTaskService(prisma as never, {} as never);
    const actor = { userId: task.ownerId, userRole: 'learner', traceId: 'trace-1' };
    const proofLocator = 'e'.repeat(64);
    const receipt = { status: 'COMMITTED', commandId: operation.commandId, ownerEpoch: 1, proofLocator,
      ack: { planId: '55555555-5555-4555-8555-555555555555', revision: 2, commandId: operation.commandId,
        replayed: true, ownerEpoch: 1, proofLocator } };
    const readback = vi.fn()
      .mockResolvedValueOnce({ receipt, readback: { kind: 'UNKNOWN', reason: 'READBACK_UNAVAILABLE' } })
      .mockResolvedValue({ receipt, readback: { kind: 'COMPLETE', reason: 'OWNER_READBACK_VERIFIED',
        planId: '55555555-5555-4555-8555-555555555555', committedRevision: 2, currentRevision: 2 } });

    await service.recover(actor, taskId, { requestId, expectedTaskRevision: 4 }, readback);
    expect(operation).toMatchObject({ status: 'COMMITTED', receiptKey: proofLocator, proof: receipt.ack });
    expect(task.status).toBe('PARTIAL');
    await service.recover(actor, taskId, { requestId: '66666666-6666-4666-8666-666666666666', expectedTaskRevision: task.taskRevision }, readback);

    expect(readback).toHaveBeenCalledTimes(2);
    expect(readback).toHaveBeenLastCalledWith(operationId);
    expect(operation.status).toBe('COMMITTED');
    expect(task.status).toBe('COMPLETED');
  });

  it('rejects APPLIED_THEN_LEARNING_CHANGED when readback does not match the committed revision', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const operationId = '22222222-2222-4222-8222-222222222222';
    const commandId = '44444444-4444-4444-8444-444444444444';
    const task: Record<string, any> = { id: taskId, ownerId: 'learner-1', taskRevision: 4, backgroundRevision: 0, recoveryRevision: 2,
      writerGeneration: 1, status: 'PARTIAL', currentOperationId: operationId, outcome: { kind: 'UNKNOWN' }, controls: {}, payload: { messages: [] } };
    const operation: Record<string, any> = { id: operationId, taskId, ownerId: task.ownerId, commandId, status: 'APPLYING', grantFence: 1 };
    const tx = {
      $queryRaw: vi.fn(async () => [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }]), $executeRaw: vi.fn(async () => 1),
      aiAgentJobOutbox: { ...backgroundOutbox(), updateMany: vi.fn(async () => ({ count: 1 })) },
      learningOperatorTask: { findUnique: vi.fn(async () => task), update: vi.fn(async ({ data }) => {
        Object.assign(task, data, { ...(data.taskRevision?.increment ? { taskRevision: task.taskRevision + data.taskRevision.increment } : {}) });
        return task;
      }) },
      learningOperatorOperation: { update: vi.fn(async ({ data }) => { Object.assign(operation, data); return operation; }) },
    };
    const prisma = { learningOperatorTask: { findFirst: vi.fn(async () => task) },
      learningOperatorOperation: { findFirst: vi.fn(async () => operation) },
      $transaction: vi.fn(async work => work(tx as never)) };
    const service = new OperatorTaskService(prisma as never, {} as never);
    const proofLocator = 'e'.repeat(64);
    const receipt = { status: 'COMMITTED', commandId, ownerEpoch: 1, proofLocator,
      ack: { planId: '55555555-5555-4555-8555-555555555555', revision: 2, commandId,
        replayed: true, ownerEpoch: 1, proofLocator } };

    await service.recover({ userId: task.ownerId, userRole: 'learner', traceId: 'trace-1' }, taskId,
      { requestId: '33333333-3333-4333-8333-333333333333', expectedTaskRevision: 4 },
      async () => ({ receipt, readback: { kind: 'APPLIED_THEN_LEARNING_CHANGED', reason: 'LEARNING_SOURCE_CHANGED',
        planId: receipt.ack.planId, committedRevision: 2, currentRevision: 3 } }));

    expect(operation).toMatchObject({ status: 'COMMITTED', proof: receipt.ack, readback: { kind: 'INTEGRITY_FAILURE', reason: 'READBACK_MISMATCH' } });
    expect(task).toMatchObject({ status: 'PARTIAL', outcome: { kind: 'INTEGRITY_FAILURE', reason: 'READBACK_MISMATCH' } });
    expect(task.status).not.toBe('COMPLETED');
  });

  it('requires an explicit recover request before retrying the exact Owner command proven to have no effect', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const operationId = '22222222-2222-4222-8222-222222222222';
    const requestId = '33333333-3333-4333-8333-333333333333';
    const commandId = '44444444-4444-4444-8444-444444444444';
    const now = new Date(Date.now() + 60_000);
    const resolution = { kind: 'NO_EFFECT_FENCED' as const, taskId, commandId,
      expectedWriterPermit: { taskId, writerGeneration: 1, leaseToken: 4,
        permitId: '55555555-5555-4555-8555-555555555555', expiresAt: now.toISOString() },
      fencedThrough: { writerGeneration: 1, leaseToken: 4 } };
    const task: Record<string, any> = { id: taskId, ownerId: 'learner-1', taskRevision: 4, backgroundRevision: 0, recoveryRevision: 2,
      writerGeneration: 1, kind: 'GOAL_TO_SKILLS', status: 'PARTIAL', currentOperationId: operationId, outcome: resolution,
      controls: {}, payload: { messages: [] }, policyVersion: 'policy-1', manifestVersion: 'manifest-1', profileVersion: 'profile-1',
      consentVersion: 'terms-1', expiresAt: now, workingExpiresAt: now, decisionCount: 1, toolCount: 1, activeUsedMs: 0 };
    const operation = { id: operationId, taskId, ownerId: task.ownerId, commandId, status: 'CONFIRMED',
      grantExpiresAt: now, grantPolicy: 'policy-1', proof: null, receiptKey: null, planId: null };
    const outbox = backgroundOutbox();
    const tx = {
      $queryRaw: vi.fn(async () => [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }]), $executeRaw: vi.fn(async () => 1),
      aiAgentJobOutbox: { ...outbox, updateMany: vi.fn(async () => ({ count: 0 })) },
      learningOperatorTask: { findUnique: vi.fn(async () => task), update: vi.fn(async ({ data }) => {
        Object.assign(task, data, { ...(data.taskRevision?.increment ? { taskRevision: task.taskRevision + data.taskRevision.increment } : {}) });
        return task;
      }) },
      learningOperatorOperation: { findFirst: vi.fn(async () => operation) },
    };
    const prisma = { learningOperatorTask: { findFirst: vi.fn(async () => task) },
      learningOperatorOperation: { findFirst: vi.fn(async () => operation) },
      aiAgentJobOutbox: { updateMany: vi.fn(async () => ({ count: 0 })) },
      $transaction: vi.fn(async work => work(tx as never)) };
    const service = new OperatorTaskService(prisma as never, { enabled: true, allowApply: true, version: 'policy-1',
      manifestVersion: 'manifest-1', profileVersion: 'profile-1', allowedActors: [], providerEnabled: true,
      provider: { termsVersion: 'terms-1', profileVersion: 'profile-1' }, maxActiveMs: 120_000 } as never);
    const reconcile = vi.fn();

    await expect(service.recover({ userId: task.ownerId, userRole: 'learner', traceId: 'trace-1' }, taskId,
      { requestId, expectedTaskRevision: task.taskRevision }, reconcile)).resolves.toMatchObject({ action: 'RESUMED',
        task: { status: 'APPLY_QUEUED', currentOperationId: operationId } });

    expect(operation.status).toBe('CONFIRMED');
    expect(task.outcome).not.toEqual(resolution);
    expect(task.controls[requestId].action).toBe('RESUMED');
    expect(outbox.createMany).toHaveBeenCalledOnce();
    expect(outbox.createMany.mock.calls[0]?.[0].data).toMatchObject({ dedupeKey: `v2:RUN_OPERATOR:${taskId}:1`,
      job: { targetId: taskId, targetRevision: 1, profileVersion: 'profile-1' }, causationId: requestId });
    expect(reconcile).not.toHaveBeenCalled();
  });

  it.each([
    { reason: 'CAPACITY_UNAVAILABLE', status: 'FAILED', outcome: 'CENTRAL_REQUEST_FAILED', reservedUsdMicros: 0n, actualUsdMicros: null, capacityAvailable: true, resumes: true },
    { reason: 'CAPACITY_UNAVAILABLE', status: 'UNKNOWN', outcome: 'CENTRAL_OUTCOME_UNKNOWN', reservedUsdMicros: 0n, actualUsdMicros: null, capacityAvailable: true, resumes: false },
    { reason: 'CAPACITY_UNAVAILABLE', status: 'FAILED', outcome: 'CENTRAL_REQUEST_FAILED', reservedUsdMicros: 0n, actualUsdMicros: 1n, capacityAvailable: true, resumes: false },
    { reason: 'CAPACITY_UNAVAILABLE', status: 'FAILED', outcome: 'CENTRAL_REQUEST_FAILED', reservedUsdMicros: 0n, actualUsdMicros: null, capacityAvailable: false, resumes: false },
    { reason: 'QUOTA_EXCEEDED', status: 'FAILED', outcome: 'CENTRAL_REQUEST_FAILED', reservedUsdMicros: 0n, actualUsdMicros: null, capacityAvailable: true, resumes: false },
  ])('resumes only a proven capacity stop ($reason, $status, $resumes)', async evidence => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const requestId = '22222222-2222-4222-8222-222222222222';
    const recoveryId = '33333333-3333-4333-8333-333333333333';
    const now = new Date(Date.now() + 60_000);
    const checkpoint = { pendingAiRequestId: requestId, observations: [{ name: 'read_skill' }], context: { taskId } };
    const task: Record<string, any> = { id: taskId, ownerId: 'learner-1', taskRevision: 4, backgroundRevision: 0, recoveryRevision: 1,
      writerGeneration: 1, kind: 'GOAL_TO_SKILLS', status: 'PARTIAL', currentOperationId: null,
      outcome: { reason: evidence.reason }, controls: {}, payload: { goal: 'Learn SQL' }, checkpoint,
      policyVersion: 'policy-1', manifestVersion: 'manifest-1', profileVersion: 'profile-1', consentVersion: 'terms-1',
      expiresAt: now, workingExpiresAt: now, decisionCount: 2, toolCount: 1, activeUsedMs: 5_000 };
    const attempt = { taskId, profileVersion: 'profile-1', ...evidence };
    const outbox = backgroundOutbox();
    const tx = {
      $queryRaw: vi.fn(async () => [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }]), $executeRaw: vi.fn(async () => 1),
      aiAgentJobOutbox: outbox,
      learningOperatorTask: { findUnique: vi.fn(async () => task), update: vi.fn(async ({ data }) => {
        Object.assign(task, data, { ...(data.taskRevision?.increment ? { taskRevision: task.taskRevision + data.taskRevision.increment } : {}) });
        return task;
      }), findFirst: vi.fn(async () => null) },
      learningOperatorOperation: { findFirst: vi.fn(async () => null) },
      learningOperatorUsageAttempt: { findUnique: vi.fn(async () => attempt), findFirst: vi.fn(async () => null) },
      learningCompanionTurn: { findFirst: vi.fn(async () => null) },
    };
    const prisma = { learningOperatorTask: { findFirst: vi.fn(async () => task) },
      learningOperatorOperation: { findFirst: vi.fn(async () => null) },
      $transaction: vi.fn(async work => work(tx as never)) };
    const service = new OperatorTaskService(prisma as never, { enabled: true, allowApply: true, version: 'policy-1',
      manifestVersion: 'manifest-1', profileVersion: 'profile-1', allowedActors: [], providerEnabled: true,
      provider: { termsVersion: 'terms-1', profileVersion: 'profile-1' }, maxCalls: 8, maxTools: 12, maxActiveMs: 120_000 } as never,
      async () => { if (!evidence.capacityAvailable) throw operatorError('UNAVAILABLE', 503); });

    const recovery = service.recover({ userId: task.ownerId, userRole: 'learner', traceId: 'trace-1' }, taskId,
      { requestId: recoveryId, expectedTaskRevision: 4 }, vi.fn());
    if (!evidence.resumes) {
      await expect(recovery).rejects.toMatchObject({ code: evidence.capacityAvailable ? 'UNKNOWN_OUTCOME' : 'UNAVAILABLE' });
      expect(task.status).toBe('PARTIAL');
      return;
    }
    const recovered = await recovery;
    expect(recovered).toMatchObject({ action: 'RESUMED', task: { status: 'QUEUED', decisionCount: 2, toolCount: 1, activeUsedMs: 5_000 } });
    expect(task.checkpoint).toEqual({ observations: [{ name: 'read_skill' }], context: { taskId } });
    expect(task.outcome).not.toEqual({ reason: 'CAPACITY_UNAVAILABLE' });
    expect(outbox.createMany).toHaveBeenCalledOnce();
  });

  it.each(['PARTIAL', 'UNKNOWN'])('resumes a %s pinned prepare only with its original request and active task fence', async initialStatus => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const request = { taskId, operationId: stableOwnerOperationId(taskId, 1), proposalRevision: 1, expectedControlEpoch: 3,
      recipe: { mode: 'SKILLS', commandId: stableOwnerCommandId(taskId, 1), title: 'SQL', skills: [
        { id: 'skill.sql', label: 'SQL', priority: 'UNSPECIFIED', catalogRef: { kind: 'ROADMAP', id: 'roadmap.sql' } },
      ], sourceFingerprint: 'a'.repeat(64) } };
    const pendingOwnerPrepare = { request, requestHash: serviceBodyHash(request), args: { roadmapIds: ['roadmap.sql'] } };
    const actor = { userId: 'learner-1', userRole: 'learner', traceId: 'trace-1' };
    const makeHarness = (overrides: Record<string, unknown> = {}) => {
      const now = new Date(Date.now() + 60_000);
      const task: Record<string, any> = { id: taskId, ownerId: actor.userId, taskRevision: 4, backgroundRevision: 0, recoveryRevision: 0,
        writerGeneration: 1, kind: 'GOAL_TO_SKILLS', status: initialStatus, currentOperationId: null,
        outcome: { reason: 'UNKNOWN_OUTCOME' }, controls: { ownerControlEpoch: 3 }, payload: { goal: 'Learn SQL' },
        checkpoint: { context: { taskId, ownerControlEpoch: 3, nextProposalRevision: 1 }, observations: [], pendingOwnerPrepare },
        policyVersion: 'policy-1', manifestVersion: 'manifest-1', profileVersion: 'profile-1', consentVersion: 'terms-1',
        expiresAt: now, workingExpiresAt: now, decisionCount: 2, toolCount: 2, activeUsedMs: 5_000, ...overrides };
      const outbox = backgroundOutbox();
      const tx = { $queryRaw: vi.fn(async () => [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }]), $executeRaw: vi.fn(async () => 1),
        aiAgentJobOutbox: outbox,
        learningOperatorTask: { findUnique: vi.fn(async () => task), update: vi.fn(async ({ data }) => {
          Object.assign(task, data, {
            ...(data.taskRevision?.increment ? { taskRevision: task.taskRevision + data.taskRevision.increment } : {}),
            ...(data.backgroundRevision?.increment ? { backgroundRevision: task.backgroundRevision + data.backgroundRevision.increment } : {}),
          });
          return task;
        }) }, learningOperatorUsageAttempt: { findFirst: vi.fn(async () => null) },
        learningOperatorOperation: { findFirst: vi.fn(async () => null) } };
      const prisma = { learningOperatorTask: { findFirst: vi.fn(async () => task) }, $transaction: vi.fn(async work => work(tx as never)) };
      const service = new OperatorTaskService(prisma as never, { enabled: true, version: 'policy-1', manifestVersion: 'manifest-1',
        profileVersion: 'profile-1', providerEnabled: true, provider: { termsVersion: 'terms-1', profileVersion: 'profile-1' } } as never);
      return { task, tx, service, outbox };
    };
    const valid = makeHarness();

    const recovered = await valid.service.recover(actor, taskId, { requestId: '44444444-4444-4444-8444-444444444444',
      expectedTaskRevision: 4 }, vi.fn());

    expect(recovered).toMatchObject({ action: 'RESUMED', task: { status: 'QUEUED' } });
    expect(valid.task.checkpoint.pendingOwnerPrepare).toEqual(pendingOwnerPrepare);
    expect(valid.task.taskRevision).toBe(5);
    expect(valid.outbox.createMany).toHaveBeenCalledOnce();
    expect(valid.task.backgroundRevision).toBe(1);

    const invalidCases = [
      { label: 'cancelled task', overrides: { status: 'CANCELLED' }, revision: 4, code: 'STALE_TASK' },
      { label: 'stale task revision', overrides: { taskRevision: 5 }, revision: 4, code: 'STALE_TASK' },
      { label: 'changed request hash', overrides: { checkpoint: { ...valid.task.checkpoint,
        pendingOwnerPrepare: { ...pendingOwnerPrepare, requestHash: '0'.repeat(64) } } }, revision: 4, code: 'UNKNOWN_OUTCOME' },
      { label: 'changed Owner fence', overrides: { controls: { ownerControlEpoch: 4 }, checkpoint: { ...valid.task.checkpoint,
        context: { taskId, ownerControlEpoch: 4, nextProposalRevision: 1 } } }, revision: 4, code: 'UNKNOWN_OUTCOME' },
    ];
    for (const invalid of invalidCases) {
      const harness = makeHarness(invalid.overrides);
      await expect(harness.service.recover(actor, taskId, { requestId: '55555555-5555-4555-8555-555555555555',
        expectedTaskRevision: invalid.revision }, vi.fn()), invalid.label).rejects.toMatchObject({ code: invalid.code });
      expect(harness.tx.learningOperatorTask.update).not.toHaveBeenCalled();
    }
  });

  it.each(['claim', 'cleanupExpired'] as const)('keeps expired uncertain writes readback-recoverable during %s', async method => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const operationId = '22222222-2222-4222-8222-222222222222';
    const task: Record<string, any> = { id: taskId, ownerId: 'learner-1', writerGeneration: 1, status: 'RUNNING',
      currentOperationId: operationId, workerSlot: 1, leaseToken: 2, expiresAt: new Date(Date.now() - 1_000) };
    const operation = { id: operationId, status: 'APPLYING' };
    const tx = {
      $queryRaw: vi.fn(async () => [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }]), $executeRaw: vi.fn(async () => 1),
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE', backgroundTransportLane: 'DATABASE' })) },
      learningOperatorTask: {
        findMany: vi.fn(async ({ where }) => where.expiresAt ? [task] : []),
        findUnique: vi.fn(async () => task), findFirst: vi.fn(async () => null),
        update: vi.fn(async ({ data }) => { Object.assign(task, data); return task; }),
      },
      learningOperatorUsageAttempt: { findFirst: vi.fn(async () => null) },
      learningOperatorOperation: { findUnique: vi.fn(async () => operation), findMany: vi.fn(async () => []),
        updateMany: vi.fn(async () => ({ count: 0 })) },
      learningCompanionTurn: { findMany: vi.fn(async () => []) },
    };
    const service = new OperatorTaskService({ aiWorkspaceDraft: { findMany: vi.fn(async () => []), deleteMany: vi.fn(async () => ({ count: 0 })) },
      $transaction: vi.fn(async work => work(tx as never)) } as never,
      { enabled: true, maxLiveTasks: 20, maxSlots: 2, metadataTtlMs: 60_000 } as never);

    await service[method]();

    expect(task).toMatchObject({ status: method === 'claim' ? 'UNKNOWN' : 'PARTIAL', currentOperationId: operationId,
      outcome: { reason: 'UNKNOWN_OUTCOME' }, workerSlot: null });
    expect(operation.status).toBe('APPLYING');
  });

  it('expires working content without losing the pending provider request locator', async () => {
    const now = new Date();
    const taskId = '11111111-1111-4111-8111-111111111111';
    const requestId = '22222222-2222-4222-8222-222222222222';
    const task = { id: taskId, writerGeneration: 1, status: 'RUNNING', workerSlot: 1, leaseToken: 2,
      expiresAt: new Date(now.getTime() - 1_000), workingExpiresAt: new Date(now.getTime() - 1_000),
      payload: { goal: 'Private goal' }, checkpoint: { pendingAiRequestId: requestId, observations: ['Private context'] } };
    const tx = {
      $queryRaw: vi.fn(async () => []), $executeRaw: vi.fn(async () => 1),
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
      learningOperatorTask: {
        findMany: vi.fn(async ({ where }) => where.expiresAt || where.workingExpiresAt ? [task] : []),
        findUnique: vi.fn(async () => task),
        update: vi.fn(async ({ data }) => Object.assign(task, data)),
        updateMany: vi.fn(async ({ data }) => { Object.assign(task, data); return { count: 1 }; }),
      },
      learningOperatorUsageAttempt: { findFirst: vi.fn(async () => ({ id: requestId })) },
      learningOperatorOperation: { findMany: vi.fn(async () => []) },
    };
    const service = new OperatorTaskService({ aiWorkspaceDraft: { findMany: vi.fn(async () => []) },
      $transaction: async (work: (value: unknown) => unknown) => work(tx) } as never, { metadataTtlMs: 60_000 } as never);

    await service.cleanupExpired(now);

    expect(task).toMatchObject({ status: 'UNKNOWN', workerSlot: null, outcome: { reason: 'UNKNOWN_OUTCOME' } });
    expect(task.checkpoint).toEqual({ pendingAiRequestId: requestId });
    expect(JSON.stringify(task.payload)).not.toContain('Private goal');
  });

  it('projects an archive as the desired ARCHIVED state while keeping the owner preview ACTIVE', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const sourceTaskId = '22222222-2222-4222-8222-222222222222';
    const sourceOperationId = '33333333-3333-4333-8333-333333333333';
    const operationId = '44444444-4444-4444-8444-444444444444';
    const ownerId = 'learner-1';
    const task = { id: taskId, ownerId, taskRevision: 1, writerGeneration: 2, kind: 'ARCHIVE_CREATED_PLAN', status: 'RUNNING',
      executionMode: 'OPERATOR', leaseToken: 7, workerSlot: 1, leaseUntil: new Date(Date.now() + 60_000),
      expiresAt: new Date(Date.now() + 60_000), payload: { sourceTaskId }, controls: { ownerControlEpoch: 3 } };
    const source = { id: sourceTaskId, currentOperationId: sourceOperationId };
    const original = { id: sourceOperationId, receiptKey: 'receipt-1', status: 'COMMITTED', kind: 'GOAL_TO_SKILLS', commandId: 'command-1' };
    const ownerPreview = { kind: 'ARCHIVE', planId: '55555555-5555-4555-8555-555555555555', title: 'My roadmap', revision: 9,
      status: 'ACTIVE', changesSinceCreate: { documentChanged: false, localStateChanged: false,
        learningProgressChanged: false, titleChanged: false } };
    const tx = {
      $queryRaw: vi.fn(async () => []),
      learningOperatorTask: { findUnique: vi.fn(async () => task), update: vi.fn(async ({ data }) => ({ ...task, ...data })) },
      learningOperatorOperation: { create: vi.fn(async ({ data }) => data) },
    };
    const prisma = {
      learningOperatorOperation: { findUnique: vi.fn(async () => original), create: tx.learningOperatorOperation.create },
      $transaction: vi.fn(async work => work(tx as never)),
    };
    const tasks = { prisma, get: vi.fn(async () => source), updateLease: vi.fn(async () => task) };
    const owner = {
      receipt: vi.fn(async () => ({ status: 'COMMITTED', ack: { planId: ownerPreview.planId, revision: 9 } })),
      prepare: vi.fn(async (request: import('@lms/types').OwnerPrepareRequest) => ({
        taskId: request.taskId, operationId: request.operationId, proposalRevision: request.proposalRevision,
        controlEpoch: request.expectedControlEpoch, commandId: request.recipe.commandId, recipeHash: serviceBodyHash(request.recipe), effectiveHash: 'b'.repeat(64),
        sourceFingerprint: 'c'.repeat(64), documentHash: 'd'.repeat(64), initStateHash: 'e'.repeat(64), preview: ownerPreview })),
    };
    const runner = new OperatorRunnerService(tasks as never, {} as never, {} as never, {} as never, owner as never, async () => {});
    const actor = { userId: ownerId, userRole: 'learner', traceId: 'trace-1' };
    const lease = { taskId, ownerId, leaseToken: 7, workerSlot: 1, writerGeneration: 2, executionMode: 'OPERATOR' };

    await (runner as any).prepareArchive(actor, task, lease);

    expect(ownerPreview.status).toBe('ACTIVE');
    expect(tx.learningOperatorOperation.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ projection: expect.objectContaining({ status: 'ARCHIVED' }) }),
    }));
  });

  it('normalizes only legacy ACTIVE archive snapshots while rejecting other persisted statuses', () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const sourceTaskId = '22222222-2222-4222-8222-222222222222';
    const operation = { id: '33333333-3333-4333-8333-333333333333', proposalRevision: 1, status: 'DRAFT',
      recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), payload: { mode: 'ARCHIVE' },
      projection: { planId: '44444444-4444-4444-8444-444444444444', title: 'My roadmap', revision: 2, status: 'ACTIVE',
        changesSinceCreate: { documentChanged: false, localStateChanged: false, learningProgressChanged: false, titleChanged: false } } };
    const task = { id: taskId, taskRevision: 3, kind: 'ARCHIVE_CREATED_PLAN', status: 'WAITING_CONFIRMATION', executionMode: 'OPERATOR',
      acceptedAt: new Date(), payload: { sourceTaskId }, checkpoint: null, reservedUsdMicros: 0n, actualUsdMicros: 0n,
      decisionCount: 0, toolCount: 0, outcome: null };

    const view = operatorTaskView(task as never, operation as never);
    expect(view.proposal).toMatchObject({ status: 'ARCHIVED', archive: {
      sourceTaskId, status: 'ARCHIVED', planId: operation.projection.planId, revision: 2,
    } });
    expect(() => operatorTaskView(task as never, { ...operation, projection: { ...operation.projection, status: 'DELETED' } } as never))
      .toThrow(expect.objectContaining({ code: 'INTEGRITY_FAILURE' }));
  });

  it('projects a fenced no-effect proof as a safe recoverable outcome without exposing permit identity', () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const operationId = '22222222-2222-4222-8222-222222222222';
    const commandId = '33333333-3333-4333-8333-333333333333';
    const permitId = '44444444-4444-4444-8444-444444444444';
    const task = { id: taskId, taskRevision: 4, kind: 'GOAL_TO_SKILLS', status: 'PARTIAL', executionMode: 'OPERATOR',
      acceptedAt: new Date(), payload: { goal: 'Learn SQL', messages: [] }, checkpoint: null,
      reservedUsdMicros: 0n, actualUsdMicros: 0n, decisionCount: 1, toolCount: 1,
      outcome: { kind: 'NO_EFFECT_FENCED', taskId, commandId,
        expectedWriterPermit: { taskId, writerGeneration: 1, leaseToken: 2, permitId, expiresAt: '2026-11-02T12:00:00.000Z' },
        fencedThrough: { writerGeneration: 1, leaseToken: 2 } } };
    const operation = { id: operationId, proposalRevision: 1, status: 'CONFIRMED', recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64),
      payload: { skills: [] }, projection: { title: 'SQL', status: 'ACTIVE', revision: 1 } };

    const view = operatorTaskView(task as never, operation as never);

    expect(view.outcome).toEqual({ reason: 'NO_EFFECT_FENCED' });
    expect(JSON.stringify(view)).not.toContain(permitId);
  });

  it('projects verified Owner state only from a completed task readback', () => {
    const task = { id: '11111111-1111-4111-8111-111111111111', taskRevision: 2, kind: 'GOAL_TO_SKILLS', status: 'COMPLETED',
      executionMode: 'OPERATOR', acceptedAt: new Date(), payload: { goal: 'Learn SQL' }, checkpoint: null,
      reservedUsdMicros: 0n, actualUsdMicros: 0n, decisionCount: 1, toolCount: 1,
      outcome: { kind: 'COMPLETE', reason: 'OWNER_READBACK_VERIFIED', planId: '22222222-2222-4222-8222-222222222222',
        committedRevision: 4, currentRevision: 4 } };

    expect(operatorTaskView(task as never).harness).toMatchObject({ phase: 'OPERATOR', state: 'COMPLETED',
      resultStatus: 'OWNER_VERIFIED', dispatchCertainty: 'NOT_SENT' });
    expect(operatorTaskView({ ...task, status: 'FAILED', outcome: { reason: 'UNAVAILABLE' } } as never, null, undefined, false,
      { certainty: 'UNKNOWN' }).harness).toMatchObject({ state: 'UNKNOWN', availability: 'UNKNOWN', resultStatus: 'UNKNOWN' });
    expect(operatorTaskView({ ...task, status: 'PARTIAL', outcome: { kind: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME' } } as never).harness)
      .toMatchObject({ state: 'UNKNOWN', availability: 'UNKNOWN', resultStatus: 'UNKNOWN' });
    expect(operatorTaskView({ ...task, status: 'PARTIAL', outcome: { reason: 'CAPACITY_UNAVAILABLE' } } as never).harness)
      .toMatchObject({ state: 'PARTIAL', availability: 'UNAVAILABLE', reason: 'UNAVAILABLE' });
  });

  it('projects the exact owner-bound pending action and keeps UNKNOWN unverified', () => {
    const task = { id: '11111111-1111-4111-8111-111111111111', ownerId: 'learner-a', requestId: '33333333-3333-4333-8333-333333333333',
      taskRevision: 4, kind: 'GOAL_TO_SKILLS', status: 'WAITING_CONFIRMATION', executionMode: 'OPERATOR', acceptedAt: new Date(),
      expiresAt: new Date('2026-11-04T12:00:00.000Z'), payload: { goal: 'Learn SQL', append: { planId: '44444444-4444-4444-8444-444444444444', expectedRevision: 3 } },
      checkpoint: null, reservedUsdMicros: 0n, actualUsdMicros: 0n, decisionCount: 1, toolCount: 1, outcome: null };
    const operation = { id: '22222222-2222-4222-8222-222222222222', proposalRevision: 2, status: 'DRAFT', kind: 'GOAL_TO_SKILLS',
      recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), payload: { mode: 'ADD_SKILL', planId: '44444444-4444-4444-8444-444444444444', expectedRevision: 3, skillRoadmapId: 'skill.docker' },
      projection: { title: 'Backend', revision: 4, status: 'ACTIVE' } };
    const origin = { conversationId: '55555555-5555-4555-8555-555555555555', turnId: '66666666-6666-4666-8666-666666666666' };
    const project = operatorTaskView as unknown as (...args: any[]) => ReturnType<typeof operatorTaskView>;

    expect(project(task, operation, undefined, false, { certainty: 'NOT_SENT' }, origin).pendingAction).toMatchObject({
      version: 1, lane: 'OPERATOR', operation: 'APPEND', origin, state: 'WAITING_CONFIRMATION',
      taskId: task.id, taskRevision: 4, operationId: operation.id, proposalRevision: 2,
      recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), targetRefs: [
        { kind: 'MY_ROADMAP', id: '44444444-4444-4444-8444-444444444444', revision: 3 },
        { kind: 'SKILL_ROADMAP', id: 'skill.docker' },
      ],
    });
    expect(project({ ...task, status: 'PARTIAL', outcome: { kind: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME' } },
      { ...operation, status: 'UNKNOWN' }, undefined, false, { certainty: 'UNKNOWN' }, origin).pendingAction)
      .toMatchObject({ state: 'UNKNOWN', verification: { status: 'UNKNOWN' } });
    expect(project({ ...task, status: 'COMPLETED', outcome: { kind: 'COMPLETE', reason: 'OWNER_READBACK_VERIFIED',
      planId: '44444444-4444-4444-8444-444444444444', committedRevision: 4, currentRevision: 4 } },
      { ...operation, status: 'COMMITTED', receiptKey: null, proof: null }, undefined, false, { certainty: 'SENT' }, origin).pendingAction)
      .toMatchObject({ state: 'UNKNOWN', verification: { status: 'UNKNOWN' } });
    const verifiedTask = { ...task, status: 'COMPLETED', outcome: { kind: 'COMPLETE', reason: 'OWNER_READBACK_VERIFIED',
      planId: '44444444-4444-4444-8444-444444444444', committedRevision: 4, currentRevision: 4 } };
    const verifiedOperation = { ...operation, status: 'COMMITTED', receiptKey: 'owner-receipt-1', proof: {
      taskId: task.id, actorId: task.ownerId, operationId: operation.id, recipeHash: operation.recipeHash, effectiveHash: operation.effectiveHash,
      planId: '44444444-4444-4444-8444-444444444444', committedRevision: 4,
    } };
    expect(project(verifiedTask, verifiedOperation, undefined, false, { certainty: 'UNKNOWN' }, origin).pendingAction)
      .toMatchObject({ state: 'COMPLETED', verification: { status: 'VERIFIED', receiptRef: 'owner-receipt-1', appliedRevision: 4 } });
  });

  it('projects an exact Owner edit preview and binds its pending action to the same plan revision', () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const planId = '44444444-4444-4444-8444-444444444444';
    const operationId = '22222222-2222-4222-8222-222222222222';
    const task = { id: taskId, ownerId: 'learner-a', requestId: '33333333-3333-4333-8333-333333333333',
      taskRevision: 4, kind: 'EDIT_OWNED_ROADMAP', status: 'WAITING_CONFIRMATION', executionMode: 'OPERATOR',
      acceptedAt: new Date(), expiresAt: new Date('2026-11-04T12:00:00.000Z'),
      payload: { requestId: '33333333-3333-4333-8333-333333333333', kind: 'EDIT_OWNED_ROADMAP',
        operations: ['RENAME_TITLE'], recipe: { mode: 'RENAME_TITLE', planId, expectedRevision: 3, title: 'Java Backend Platform' },
        consent: { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' } },
      checkpoint: null, reservedUsdMicros: 0n, actualUsdMicros: 0n, decisionCount: 0, toolCount: 1, outcome: null };
    const edit = { kind: 'EDIT_OWNED_ROADMAP', planId, title: 'Java Backend Platform', status: 'ACTIVE', revision: 3,
      operation: { kind: 'RENAME_TITLE', noOp: false, beforeTitle: 'Java Backend', afterTitle: 'Java Backend Platform' } };
    const operation = { id: operationId, taskId, ownerId: task.ownerId, proposalRevision: 1, status: 'DRAFT', kind: 'EDIT_OWNED_ROADMAP',
      planId, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), payload: { mode: 'RENAME_TITLE', planId,
        expectedRevision: 3, title: 'Java Backend Platform' },
      projection: { title: 'Java Backend Platform', status: 'ACTIVE', revision: 3, edit } };
    const origin = { conversationId: '55555555-5555-4555-8555-555555555555', turnId: '66666666-6666-4666-8666-666666666666' };

    const view = operatorTaskView(task as never, operation as never, undefined, false, { certainty: 'NOT_SENT' }, origin);

    expect(view.proposal?.edit).toEqual(edit);
    expect(view.pendingAction).toMatchObject({ operation: 'RENAME_TITLE', planId, expectedRevision: 3,
      targetRefs: [{ kind: 'MY_ROADMAP', id: planId, revision: 3 }] });
    expect(() => operatorTaskView(task as never, { ...operation, projection: { ...operation.projection, edit: { ...edit, note: 'private' } } } as never))
      .toThrow(expect.objectContaining({ code: 'INTEGRITY_FAILURE' }));
  });

  it('projects a V2 Owner item-action preview while retaining the V1 edit preview mapping', () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const planId = '44444444-4444-4444-8444-444444444444';
    const operationId = '22222222-2222-4222-8222-222222222222';
    const task = { id: taskId, ownerId: 'learner-a', requestId: '33333333-3333-4333-8333-333333333333',
      taskRevision: 4, kind: 'EDIT_OWNED_ROADMAP', status: 'WAITING_CONFIRMATION', executionMode: 'OPERATOR',
      acceptedAt: new Date(), expiresAt: new Date('2026-11-04T12:00:00.000Z'),
      payload: { requestId: '33333333-3333-4333-8333-333333333333', kind: 'EDIT_OWNED_ROADMAP',
        operations: ['ITEM_UPDATE'], recipe: { schemaVersion: 2, mode: 'ITEM_UPDATE', planId, expectedRevision: 4,
          placementId: 'placement.backend', context: 'Review later' },
        consent: { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' } },
      checkpoint: null, reservedUsdMicros: 0n, actualUsdMicros: 0n, decisionCount: 0, toolCount: 1, outcome: null };
    const edit = { kind: 'EDIT_OWNED_ROADMAP', planId, title: 'Java Backend Platform', status: 'ACTIVE', revision: 4,
      operation: { kind: 'ITEM_UPDATE', noOp: false, placementId: 'placement.backend', importanceChanged: false, contextChanged: true,
        before: { importance: 'REQUIRED', contextLength: 0, privateTitleChanged: false, privateDescriptionLength: 0 },
        after: { importance: 'REQUIRED', contextLength: 12, privateTitleChanged: false, privateDescriptionLength: 0, context: 'Review later' } } };
    const operation = { id: operationId, taskId, ownerId: task.ownerId, proposalRevision: 1, status: 'DRAFT', kind: 'EDIT_OWNED_ROADMAP',
      planId, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), payload: { commandId: '55555555-5555-4555-8555-555555555555',
        schemaVersion: 2, mode: 'ITEM_UPDATE', planId, expectedRevision: 4, placementId: 'placement.backend', context: 'Review later' },
      projection: { title: 'Java Backend Platform', status: 'ACTIVE', revision: 4, edit } };

    const origin = { conversationId: '77777777-7777-4777-8777-777777777777', turnId: '88888888-8888-4888-8888-888888888888' };
    const view = operatorTaskView(task as never, operation as never, undefined, false, { certainty: 'NOT_SENT' }, origin);

    expect(view.proposal?.edit).toEqual(edit);
    expect(view.pendingAction).toMatchObject({ operation: 'ITEM_UPDATE', planId, expectedRevision: 4,
      targetRefs: [{ kind: 'MY_ROADMAP', id: planId, revision: 4 }] });
  });

  it('maps provider transport codes to safe copy without clearing UNKNOWN dispatch certainty', () => {
    const task = { id: '11111111-1111-4111-8111-111111111111', taskRevision: 2, kind: 'GOAL_TO_SKILLS', status: 'PARTIAL',
      executionMode: 'OPERATOR', acceptedAt: new Date(), payload: { goal: 'Learn SQL' }, checkpoint: null,
      reservedUsdMicros: 0n, actualUsdMicros: 0n, decisionCount: 1, toolCount: 0, outcome: { reason: 'PROVIDER_HTTP_ERROR' } };
    const view = operatorTaskView(task as never, null, undefined, false, { certainty: 'UNKNOWN' });

    expect(view.outcome).toEqual({ reason: 'UNAVAILABLE' });
    expect(view.harness).toMatchObject({ state: 'UNKNOWN', availability: 'UNKNOWN', dispatchCertainty: 'UNKNOWN' });
    expect(JSON.stringify(view)).not.toContain('PROVIDER_HTTP_ERROR');
  });

  it('reads back an UNKNOWN task with its uncertainty intact', () => {
    const task = { id: '11111111-1111-4111-8111-111111111111', taskRevision: 2, kind: 'GOAL_TO_SKILLS', status: 'UNKNOWN',
      executionMode: 'OPERATOR', acceptedAt: new Date(), payload: { goal: 'Learn SQL' }, checkpoint: { pendingAiRequestId: '22222222-2222-4222-8222-222222222222' },
      reservedUsdMicros: 4n, actualUsdMicros: 0n, decisionCount: 1, toolCount: 0, outcome: { reason: 'UNKNOWN_OUTCOME' } };
    const view = operatorTaskView(task as never, null, undefined, false, {
      requestId: '22222222-2222-4222-8222-222222222222', certainty: 'UNKNOWN',
    });

    expect(view).toMatchObject({ taskId: task.id, status: 'UNKNOWN', budget: { reservedUsdMicros: '4', actualUsdMicros: '0' },
      harness: { state: 'UNKNOWN', availability: 'UNKNOWN', dispatchCertainty: 'UNKNOWN', resultStatus: 'UNKNOWN' } });
  });

  it.each([
    ['INVALID_INPUT', 'AVAILABLE'],
    ['OUTSIDE_SCOPE', 'AVAILABLE'],
    ['UNSUPPORTED_COVERAGE', 'AVAILABLE'],
    ['SOURCE_UNAVAILABLE', 'UNAVAILABLE'],
    ['INTEGRITY_FAILURE', 'UNAVAILABLE'],
    ['BUSY', 'UNAVAILABLE'],
    ['LOCAL_QUOTA_DENIED', 'QUOTA_EXCEEDED'],
  ])('projects availability independently of terminal task state for %s', (reason, availability) => {
    const task = { id: '11111111-1111-4111-8111-111111111111', taskRevision: 2, kind: 'GOAL_TO_SKILLS', status: 'FAILED',
      executionMode: 'OPERATOR', acceptedAt: new Date(), payload: { goal: 'Learn SQL' }, checkpoint: null,
      reservedUsdMicros: 0n, actualUsdMicros: 0n, decisionCount: 1, toolCount: 1, outcome: { reason } };

    expect(operatorTaskView(task as never).harness).toMatchObject({ state: 'FAILED', availability });
  });

  it('appends masked clarification replies submitted via /input to payload.messages so UI views stay consistent', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const requestId = '33333333-3333-4333-8333-333333333333';
    const questionMessage = { id: '22222222-2222-4222-8222-222222222222', role: 'assistant',
      text: 'Bạn muốn tập trung vào mức độ nào?', createdAt: new Date('2026-11-14T00:00:01.000Z').toISOString() };
    const task: Record<string, any> = { id: taskId, ownerId: 'learner-1', taskRevision: 2, backgroundRevision: 1, writerGeneration: 1,
      kind: 'GOAL_TO_SKILLS', status: 'WAITING_INPUT', executionMode: 'OPERATOR', expiresAt: new Date(Date.now() + 60_000),
      acceptedAt: new Date('2026-11-14T00:00:00.000Z'), metadataExpiresAt: new Date(Date.now() + 60_000),
      profileVersion: 'profile-v1', currentOperationId: null, controls: { ownerControlEpoch: 1 },
      payload: { goal: 'Tôi muốn học SQL cơ bản', messages: [questionMessage] },
      checkpoint: { question: questionMessage.text, observations: [] },
      decisionCount: 1, toolCount: 1, reservedUsdMicros: 0n, actualUsdMicros: 0n };
    let persisted: Record<string, unknown> | undefined;
    const outbox = backgroundOutbox();
    const tx = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => strings.join(' ').includes('ai_runtime_authorities')
        ? [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }] : []),
      $executeRaw: vi.fn(async () => 1),
      aiAgentJobOutbox: outbox,
      learningOperatorTask: {
        findUnique: vi.fn(async () => task),
        update: vi.fn(async ({ data }) => { persisted = data; return { ...task, ...data }; }),
      },
      learningCompanionTurn: { findFirst: vi.fn(async () => null) },
    };
    const service = new OperatorTaskService({ $transaction: vi.fn(async work => work(tx as never)) } as never, {
      enabled: true, allowApply: false, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1', profileVersion: 'profile-v1',
      allowedActors: [], maxCalls: 8, maxTools: 12, maxActiveMs: 120_000, maxLiveTasks: 20, maxActorTasks: 1, maxSlots: 2,
      taskTtlMs: 60_000, workingTtlMs: 60_000, metadataTtlMs: 60_000, leaseMs: 30_000,
    } as never);
    const actor = { userId: task.ownerId, userRole: 'learner', traceId: 'trace-input-1' };

    const updated = await service.control(actor, taskId, requestId, {
      requestId, expectedTaskRevision: 2, answer: 'Cơ bản đến thực hành; contact learner@example.com',
    }, 'input');

    expect(persisted?.payload).toMatchObject({
      answers: [{ requestId, expectedTaskRevision: 2, answer: 'Cơ bản đến thực hành; contact [email]' }],
      messages: [questionMessage, expect.objectContaining({ id: requestId, role: 'user', text: 'Cơ bản đến thực hành; contact [email]' })],
    });
    const view = operatorTaskView(updated as never);
    expect(view.messages.map(m => ({ role: m.role, text: m.text }))).toEqual([
      { role: 'user', text: 'Tôi muốn học SQL cơ bản' },
      { role: 'assistant', text: 'Bạn muốn tập trung vào mức độ nào?' },
      { role: 'user', text: 'Cơ bản đến thực hành; contact [email]' },
    ]);
  });

  it('allows R05 pendingOwnerPrepare and PARTIAL recovery after fallback while still blocking non-retained UNKNOWN attempts', async () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    const sourceRequestId = '22222222-2222-4222-8222-222222222222';
    const backupRequestId = '33333333-3333-4333-8333-333333333333';
    const policy = {
      enabled: true, allowApply: false, providerEnabled: true, version: 'policy-v1', manifestVersion: 'manifest-v1',
      profileVersion: 'profile-v1', allowedActors: [], maxCalls: 8, maxTools: 12, maxActiveMs: 120_000, maxLiveTasks: 20,
      maxActorTasks: 1, maxSlots: 2, taskTtlMs: 60_000, workingTtlMs: 60_000, metadataTtlMs: 60_000, leaseMs: 30_000,
      provider: { termsVersion: 'terms-v1', profileVersion: 'profile-v1' },
    };
    const basePayload = {
      goal: 'Learn SQL',
      backupConsent: { accepted: true, profileVersion: 'backup-v1', termsVersion: 'backup-terms-v1' },
    };
    const inferenceFallback = {
      version: 1, workflowAttempt: 1, switchConsumed: true, activeProvider: 'openrouter',
      sourceRequestId, backupRootRequestId: backupRequestId, activeRequestId: backupRequestId,
      sourceRevision: 2, claimedAt: new Date().toISOString(), reasonCode: 'PROVIDER_QUOTA', state: 'COMPLETED',
      sourceRequestIds: [sourceRequestId], backupRequestIds: [backupRequestId],
    };
    const inferenceSourceBinding = {
      requestId: sourceRequestId, inputHash: 'a'.repeat(64), ownerDispatchAtSwitch: 'NOT_SENT',
      profileVersion: policy.profileVersion, backupProfileVersion: 'backup-v1', backupTermsVersion: 'backup-terms-v1',
    };
    const actor = { userId: 'learner-1', userRole: 'learner', traceId: 'trace-r05-fallback' };

    const makeHarness = (taskOverride: Record<string, any>, attempts: Array<{ id: string; requestId: string; status: string }>) => {
      const task: Record<string, any> = {
        id: taskId, ownerId: actor.userId, taskRevision: 4, backgroundRevision: 2, writerGeneration: 1,
        kind: 'GOAL_TO_SKILLS', status: 'PARTIAL', executionMode: 'OPERATOR',
        expiresAt: new Date(Date.now() + 60_000), workingExpiresAt: new Date(Date.now() + 60_000),
        acceptedAt: new Date(), metadataExpiresAt: new Date(Date.now() + 60_000),
        policyVersion: policy.version, manifestVersion: policy.manifestVersion, profileVersion: policy.profileVersion,
        consentVersion: policy.provider.termsVersion, currentOperationId: null, controls: {},
        payload: basePayload, decisionCount: 2, toolCount: 4, activeUsedMs: 5_000,
        ...taskOverride,
      };
      const outbox = backgroundOutbox();
      const tx = {
        $queryRaw: vi.fn(async (strings: TemplateStringsArray) => strings.join(' ').includes('ai_runtime_authorities')
          ? [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }] : []),
        $executeRaw: vi.fn(async () => 1),
        aiAgentJobOutbox: outbox,
        learningOperatorTask: {
          findUnique: vi.fn(async () => task),
          update: vi.fn(async ({ data }) => {
            Object.assign(task, data, {
              ...(data.taskRevision?.increment ? { taskRevision: task.taskRevision + data.taskRevision.increment } : {}),
              ...(data.backgroundRevision?.increment ? { backgroundRevision: task.backgroundRevision + data.backgroundRevision.increment } : {}),
            });
            return task;
          }),
        },
        learningOperatorUsageAttempt: {
          findFirst: vi.fn(async ({ where }: any) => {
            const notIn = where.requestId?.notIn as string[] | undefined;
            const allowedStatuses = where.status?.in ?? [where.status];
            return attempts.find((a) => allowedStatuses.includes(a.status) && (!notIn || !notIn.includes(a.requestId))) ?? null;
          }),
          findUnique: vi.fn(async () => null),
        },
        learningOperatorOperation: { findFirst: vi.fn(async () => null) },
        learningCompanionTurn: { findFirst: vi.fn(async () => null) },
      };
      const service = new OperatorTaskService({
        learningOperatorTask: { findFirst: vi.fn(async () => task) },
        $transaction: vi.fn(async (work) => work(tx as never)),
      } as never, policy as never, vi.fn(async () => undefined));
      return { service, task };
    };

    const retainedOnly = [{ id: 'attempt-src', requestId: sourceRequestId, status: 'UNKNOWN' }];
    const withUnresolvedBackup = [
      { id: 'attempt-src', requestId: sourceRequestId, status: 'UNKNOWN' },
      { id: 'attempt-backup', requestId: backupRequestId, status: 'UNKNOWN' },
    ];
    const prepareRequest = {
      taskId, operationId: stableOwnerOperationId(taskId, 1), proposalRevision: 1, expectedControlEpoch: 3,
      recipe: {
        mode: 'SKILLS', commandId: stableOwnerCommandId(taskId, 1), title: 'SQL Plan',
        skills: [{ id: 'skill.sql', label: 'SQL', priority: 'UNSPECIFIED', catalogRef: { kind: 'ROADMAP', id: 'roadmap.sql' } }],
        sourceFingerprint: 'a'.repeat(64),
      },
    };
    const pendingOwnerPrepare = {
      request: prepareRequest,
      requestHash: serviceBodyHash(prepareRequest),
      args: { roadmapIds: ['roadmap.sql'] },
    };

    // 1. R05 pendingOwnerPrepare recovery (true Path-1 at operator-task.service.ts:1458) succeeds when only retained Gemini source is UNKNOWN
    const r05Task = makeHarness({
      outcome: { reason: 'UNKNOWN_OUTCOME' },
      controls: { ownerControlEpoch: 3 },
      checkpoint: {
        inferenceFallback, inferenceSourceBinding,
        context: { taskId, ownerControlEpoch: 3, nextProposalRevision: 1 },
        observations: [],
        pendingOwnerPrepare,
      },
    }, retainedOnly);
    const r05Result = await r05Task.service.recover(actor, taskId, { requestId: '44444444-4444-4444-8444-444444444444', expectedTaskRevision: 4 }, vi.fn());
    expect(r05Result.action).toBe('RESUMED');
    expect(r05Task.task.status).toBe('QUEUED');
    expect(r05Task.task.checkpoint.pendingOwnerPrepare).toEqual(pendingOwnerPrepare);

    // 2. PARTIAL (UNAVAILABLE) recovery (Path-2 at operator-task.service.ts:1627) succeeds when only retained Gemini source is UNKNOWN
    const partialTask = makeHarness({
      outcome: { reason: 'UNAVAILABLE' },
      checkpoint: { inferenceFallback, inferenceSourceBinding },
    }, retainedOnly);
    const partialResult = await partialTask.service.recover(actor, taskId, { requestId: '55555555-5555-4555-8555-555555555555', expectedTaskRevision: 4 }, vi.fn());
    expect(partialResult.action).toBe('RESUMED');
    expect(partialTask.task.status).toBe('QUEUED');

    // 3. Both R05 Path-1 and PARTIAL Path-2 MUST still block when a non-retained attempt (e.g., backup) is UNKNOWN
    for (const [index, override] of [
      {
        outcome: { reason: 'UNKNOWN_OUTCOME' },
        controls: { ownerControlEpoch: 3 },
        checkpoint: {
          inferenceFallback, inferenceSourceBinding,
          context: { taskId, ownerControlEpoch: 3, nextProposalRevision: 1 },
          observations: [],
          pendingOwnerPrepare,
        },
      },
      {
        outcome: { reason: 'UNAVAILABLE' },
        checkpoint: { inferenceFallback, inferenceSourceBinding },
      },
    ].entries()) {
      const blocked = makeHarness(override, withUnresolvedBackup);
      await expect(blocked.service.recover(actor, taskId, {
        requestId: index === 0 ? '66666666-6666-4666-8666-666666666666' : '77777777-7777-4777-8777-777777777777',
        expectedTaskRevision: 4,
      }, vi.fn())).rejects.toMatchObject({ code: 'UNKNOWN_OUTCOME' });
    }
  });

  it('allows multiple unfinished operator tasks per actor and claims sequentially per owner', async () => {
    expect(AI_POLICY.operator.maxActorTasks).toBeGreaterThan(1);
    const findFirst = vi.fn(async () => null);
    const tx = {
      $executeRaw: vi.fn(async () => 1),
      $queryRaw: vi.fn(async () => [{ generation: 1, state: 'ACTIVE', lane: 'DATABASE' }]),
      aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE', backgroundTransportLane: 'DATABASE' })) },
      learningOperatorTask: {
        findMany: vi.fn(async ({ where }: any) => (where.workerSlot?.not === null && !where.leaseUntil
          ? [{ workerSlot: 1, ownerId: 'actor-1' }] : [])),
        findFirst,
      },
      learningCompanionTurn: {
        findMany: vi.fn(async () => []),
      },
    };
    const service = new OperatorTaskService({
      $transaction: vi.fn(async (work) => work(tx as never)),
    } as never, {
      ...AI_POLICY.operator,
      enabled: true,
      allowedActors: ['actor-1'],
      providerEnabled: true,
    } as never, vi.fn(async () => undefined));
    const claimed = await service.claim();
    expect(claimed).toBeNull();
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ ownerId: { notIn: ['actor-1'] } }),
    }));
  });
});
