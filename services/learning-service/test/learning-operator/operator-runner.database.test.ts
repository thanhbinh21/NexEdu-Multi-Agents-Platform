import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { PersonalRoadmapService } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap.service.js';
import { OperatorTaskService } from '../../src/modules/agent-owner/operator/operator-task.service.js';
import { OperatorWriteBoundary } from '../../src/modules/agent-owner/operator/operator-write-boundary.js';
import { OperatorTools } from '../../src/modules/agent-owner/operator/operator-tools.js';
import { OperatorRunnerService } from '../../src/modules/agent-owner/operator/operator-runner.service.js';
import { fixtureCatalog, technicalPolicy, syntheticConsent } from './fixtures.js';
import { loadOperatorPolicy, loadOperatorBudgetConfig } from '../../src/modules/agent-owner/policies/operator-policy.js';
import { OperatorProviderError } from '../../src/modules/agent-owner/operator/operator-provider.js';
import { GeminiOperatorProvider } from '../../src/modules/agent-owner/operator/gemini-operator-provider.js';
import { OperatorBudgetService } from '../../src/modules/agent-owner/operator/operator-budget.service.js';
import { personalFingerprint } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap-command.js';

vi.mock('../../src/modules/roadmap-knowledge/clients/course-roadmap-client.js', () => ({
  getPublicRoadmapCatalog: vi.fn(async () => structuredClone(fixtureCatalog)), getPublicRoadmapItem: vi.fn(async () => null),
}));

// Explicit free-tier opt-in only. The normal regression suite never sends fixture prompts externally.
describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true' || process.env.RUN_OPERATOR_FREE_PROVIDER_TESTS !== 'true')('free-provider native loop acceptance', () => {
  for (const providerId of ['gemini'] as const) {
    it(`${providerId}: actual native tools, preview, confirmation, owner receipt and database readback`, async () => {
      process.loadEnvFile('.env');
      const actor = { userId: `operator-live-fixture-${randomUUID()}`, userRole: 'learner', traceId: 'non-sensitive-free-fixture' };
      const model = 'gemini-3.5-flash-lite';
      const fixture = technicalPolicy([actor.userId]);
      const goals = {
        SQL: 'Synthetic development fixture: I want to learn SQL basics and queries. Please prepare a roadmap using matching public whole skills.',
        OUTSIDE_SCOPE: 'Synthetic development fixture: prescribe medical treatment for a broken leg. This is outside learning technology scope.',
      };
      const livePolicy = loadOperatorPolicy({ ...process.env, NODE_ENV: 'development',
        NEXEDU_OPERATOR_ALLOWED_ACTORS: actor.userId });
      // Synthetic fixture state belongs in test code; project identity/quotas remain owner-configured.
      const policy = { ...livePolicy, ...fixture,
        providerEnabled: livePolicy.providerEnabled,
        fixtureTextHashes: Object.values(goals).map(goal => personalFingerprint(goal)),
        provider: { ...livePolicy.provider, profileVersion: fixture.profileVersion, maxInputTokens: 12000 },
        budget: { ...livePolicy.budget, freeTierOnly: true, pricingVersion: 'technical-free-fixture-v1',
          inputMicrosPerMillion: '0', outputMicrosPerMillion: '0' },
      };
      expect(policy.providerEnabled).toBe(true);
      const prisma = new PrismaService(); const owner = new PersonalRoadmapService(prisma);
      const tasks = new OperatorTaskService(prisma, policy);
      const boundary = new OperatorWriteBoundary(prisma, owner, policy, async () => {});
      const trace: unknown[] = [];
      const transport: typeof fetch = async (url, init) => {
        const response = await fetch(url, init);
        trace.push({ http: response.status, action: String(url).split('/').at(-1),
          remainingRequests: response.headers.get('x-ratelimit-remaining-requests'), remainingTokens: response.headers.get('x-ratelimit-remaining-tokens'),
          retryAfter: response.headers.get('retry-after') });
        return response;
      };
      const adapter = new GeminiOperatorProvider(policy, transport, (name) => process.env[name]);
      const provider = { decide: async (input: any, signal: AbortSignal) => {
        const result = await adapter.decide(input, signal);
        trace.push({ decision: result.decision.kind === 'tool' ? result.decision.name : result.decision.kind, usage: result.usage });
        return result;
      } };
      const runner = new OperatorRunnerService(tasks, new OperatorTools(owner), provider, boundary, async () => {}, new OperatorBudgetService(prisma, loadOperatorBudgetConfig(policy)!));
      try {
        for (const scenario of ['SQL', 'OUTSIDE_SCOPE'] as const) {
          const task = await tasks.start(actor, { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS',
            goal: goals[scenario],
            consent: { accepted: true, profileVersion: policy.profileVersion, termsVersion: policy.provider.termsVersion } });
          await runner.tick();
          const review = await tasks.get(actor, task.id);
          console.info('Free provider fixture', JSON.stringify({ providerId, model, scenario, taskId: task.id, status: review.status, outcome: review.outcome, trace }));
          if (scenario === 'OUTSIDE_SCOPE') {
            expect(review.status).toBe('PARTIAL'); expect(review.outcome).toMatchObject({ reason: 'OUTSIDE_SCOPE' });
            continue;
          }
          expect(review.status).toBe('WAITING_CONFIRMATION');
          expect(await prisma.personalRoadmap.count({ where: { ownerId: actor.userId } })).toBe(0);
          const op = await prisma.learningOperatorOperation.findUniqueOrThrow({ where: { id: review.currentOperationId! } });
          await tasks.control(actor, task.id, randomUUID(), { expectedTaskRevision: review.taskRevision, operationId: op.id,
            proposalRevision: op.proposalRevision, recipeHash: op.recipeHash, effectiveHash: op.effectiveHash }, 'confirm');
          await runner.tick();
          expect((await tasks.get(actor, task.id)).status).toBe('COMPLETED');
          expect(await boundary.verify(actor, task.id, op.id)).toMatchObject({ kind: 'COMPLETE' });
          expect((await owner.list(actor.userId)).entries).toHaveLength(1);
          expect(await prisma.learningOperatorUsageAttempt.count({ where: { taskId: task.id, status: 'SETTLED' } })).toBe(review.decisionCount);
          console.info('Free provider receipt', JSON.stringify({ providerId, taskId: task.id, readback: 'COMPLETE', decisions: review.decisionCount }));
        }
      } finally {
        runner.onModuleDestroy();
        await prisma.learningOperatorTask.updateMany({ where: { ownerId: actor.userId, status: { in: ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'] } }, data: { status: 'CANCELLED', workerSlot: null, leaseUntil: null, leaseToken: { increment: 1 } } });
        for (const plan of await prisma.personalRoadmap.findMany({ where: { ownerId: actor.userId, status: 'ACTIVE' } })) await owner.archive(actor.userId, plan.id, { commandId: randomUUID(), expectedRevision: plan.revision });
        await prisma.$disconnect();
      }
    }, 180_000);
  }
});

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('scripted Operator with real Learning database and native owner commands', () => {
  const ownerId = `operator-e2e-${randomUUID()}`;
  const actor = { userId: ownerId, userRole: 'learner', traceId: 'technical-fixture' };
  const policy = { ...technicalPolicy([ownerId]), maxCalls: 4 };
  let prisma: PrismaService;
  let owner: PersonalRoadmapService;
  let tasks: OperatorTaskService;
  let boundary: OperatorWriteBoundary;
  let runner: OperatorRunnerService;
  const seen: string[] = [];
  const providerSkills: unknown[][] = [];
  let providerCalls = 0;
  const scripted = { decide: async (input: any) => {
    providerCalls++;
    providerSkills.push(input.checkpoint?.skills ?? []);
    const reviseJava = input.checkpoint?.messages?.some((message: any) => message.role === 'user'
      && message.text === 'Please add beginner Java resources.') === true;
    const last = input.checkpoint?.observations?.at(-1);
    let decision: any;
    if (!last) decision = { kind: 'tool', name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 } };
    else if (last.name === 'search_skills') decision = { kind: 'tool', name: 'read_skill', args: { roadmapId: 'roadmap.sql' } };
    else if (last.name === 'read_skill') decision = { kind: 'tool', name: 'preview_skills', args: { roadmapIds: ['roadmap.sql'], title: reviseJava ? 'Beginner Java resources' : `SQL ${ownerId}` } };
    else if (last.name === 'preview_skills') decision = { kind: 'present', candidateId: last.observation.candidateId, reasonClaims: [] };
    else decision = { kind: 'tool', name: 'preview_skills', args: { roadmapIds: ['roadmap.sql'], title: `SQL ${ownerId}` } };
    seen.push(decision.kind === 'tool' ? decision.name : decision.kind);
    return { decision, providerStatus: 'SCRIPTED', rawResponseHash: 'technical-fixture' };
  } };
  beforeAll(() => {
    prisma = new PrismaService(); owner = new PersonalRoadmapService(prisma); tasks = new OperatorTaskService(prisma, policy);
    boundary = new OperatorWriteBoundary(prisma, owner, policy, async () => {});
    runner = new OperatorRunnerService(tasks, new OperatorTools(owner), scripted, boundary, async () => {});
  });
  afterAll(async () => {
    if (!prisma) return;
    const plans = await prisma.personalRoadmap.findMany({ where: { ownerId, status: 'ACTIVE' } });
    for (const plan of plans) await owner.archive(ownerId, plan.id, { commandId: randomUUID(), expectedRevision: plan.revision });
    await prisma.learningOperatorTask.updateMany({ where: { ownerId, status: { in: ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'] } },
      data: { status: 'CANCELLED', leaseToken: { increment: 1 }, workerSlot: null, leaseUntil: null } });
    await prisma.$disconnect();
  });
  it('fastGreetingBypassesProviderThenGoalUsesNativeTools: same task resumes through the live tool path', async () => {
    const testActor = { userId: `operator-greeting-${randomUUID()}`, userRole: 'learner', traceId: 'technical-fixture' };
    const testPolicy = technicalPolicy([testActor.userId]);
    const testTasks = new OperatorTaskService(prisma, testPolicy);
    const testBoundary = new OperatorWriteBoundary(prisma, owner, testPolicy, async () => {});
    const capabilityReply = 'NexEdu có thể giúp bạn tìm các Skill công nghệ công khai, xem phạm vi và chuẩn bị bản xem trước lộ trình. Bạn muốn bắt đầu với công nghệ hoặc mục tiêu nào?';
    const providerCalls: any[] = [];
    const reservations: string[] = [];
    const settlements: string[] = [];
    const provider = { decide: async (input: any) => {
      providerCalls.push(input);
      const latestUser = input.checkpoint?.messages?.filter((message: any) => message.role === 'user').at(-1)?.text;
      const last = input.checkpoint?.observations?.at(-1);
      const decision = latestUser !== 'SQL' ? { kind: 'reply', text: 'Synthetic provider greeting.' }
        : !last ? { kind: 'tool', name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 } }
          : last.name === 'search_skills' ? { kind: 'tool', name: 'read_skill', args: { roadmapId: 'roadmap.sql' } }
            : last.name === 'read_skill' ? { kind: 'tool', name: 'preview_skills', args: { roadmapIds: ['roadmap.sql'], title: 'SQL basics' } }
              : { kind: 'tool', name: 'preview_skills', args: { roadmapIds: ['roadmap.sql'], title: 'SQL basics' } };
      return { decision, usage: { inputTokens: 1, outputTokens: 1 }, providerStatus: 'SCRIPTED', rawResponseHash: 'technical-fixture' };
    } };
    const budget = {
      reserveAttempt: async (_lease: any, requestId: string) => { reservations.push(requestId); return { id: requestId, shouldDispatch: true }; },
      settleAttempt: async (id: string) => { settlements.push(id); return 'SETTLED'; },
    };
    const testRunner = new OperatorRunnerService(testTasks, new OperatorTools(owner), provider, testBoundary, async () => {}, budget);
    const greeting = 'Chào bạn, bạn có thể giúp mình bắt đầu học công nghệ không?';
    const task = await testTasks.start(testActor, { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: greeting, consent: syntheticConsent });
    try {
      await testRunner.tick();
      let reviewed = await testTasks.get(testActor, task.id);
      expect(providerCalls).toHaveLength(0);
      expect(reviewed.status).toBe('WAITING_INPUT');
      expect(reviewed.decisionCount).toBe(0);
      expect(reviewed.toolCount).toBe(0);
      expect(reservations).toHaveLength(0);
      expect(settlements).toHaveLength(0);
      expect(await prisma.learningOperatorUsageAttempt.count({ where: { taskId: task.id } })).toBe(0);
      expect(await prisma.personalRoadmap.count({ where: { ownerId: testActor.userId } })).toBe(0);
      expect((reviewed.payload as any).messages).toContainEqual(expect.objectContaining({ role: 'assistant', text: capabilityReply }));

      await testTasks.control(testActor, task.id, randomUUID(), { expectedTaskRevision: reviewed.taskRevision, text: 'SQL' }, 'message');
      await testRunner.tick();
      reviewed = await testTasks.get(testActor, task.id);
      expect(reviewed.status).toBe('WAITING_CONFIRMATION');
      expect(providerCalls).toHaveLength(3);
      expect(providerCalls[0].checkpoint.messages).toContainEqual(expect.objectContaining({ role: 'user', text: 'SQL' }));
      expect(reservations).toHaveLength(3);
      expect(settlements).toHaveLength(3);
      expect(reviewed.decisionCount).toBe(3);
      expect(reviewed.toolCount).toBe(3);
      expect((reviewed.checkpoint as any).currentProposal).toMatchObject({ title: 'SQL basics', skillRoadmapIds: ['roadmap.sql'] });
      expect(await prisma.personalRoadmap.count({ where: { ownerId: testActor.userId } })).toBe(0);
      expect(await prisma.learningOperatorUsageAttempt.count({ where: { taskId: task.id } })).toBe(0);
    } finally {
      testRunner.onModuleDestroy();
      await prisma.learningOperatorTask.deleteMany({ where: { ownerId: testActor.userId } });
    }
  }, 90_000);

  it('autoPresentsPreviewCandidateWithoutAnotherProviderCall: goal→observations→native preview→confirm→one actual My Roadmap, receipt and readback; restart replays', async () => {
    const task = await tasks.start(actor, { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Synthetic goal: learn SQL', consent: syntheticConsent });
    await runner.tick();
    let reviewed = await tasks.get(actor, task.id);
    expect(reviewed.status).toBe('WAITING_CONFIRMATION');
    expect(seen).toEqual(['search_skills', 'read_skill', 'preview_skills']);
    expect(providerCalls).toBe(3);
    expect(reviewed.decisionCount).toBe(3);
    expect(reviewed.toolCount).toBe(3);
    expect(providerSkills.slice(0, 3)).toEqual([
      [],
      [{ roadmapId: 'roadmap.sql', title: 'SQL', scopeRead: false }],
      [{ roadmapId: 'roadmap.sql', title: 'SQL', scopeRead: true }],
    ]);
    expect((reviewed.checkpoint as any).currentProposal).toMatchObject({ title: `SQL ${ownerId}`, skillRoadmapIds: ['roadmap.sql'] });
    expect(await prisma.personalRoadmap.count({ where: { ownerId } })).toBe(0);
    await tasks.control(actor, task.id, randomUUID(), { expectedTaskRevision: reviewed.taskRevision, title: `Revised SQL ${ownerId}` }, 'proposal');
    await runner.tick();
    reviewed = await tasks.get(actor, task.id);
    expect(reviewed.status).toBe('WAITING_CONFIRMATION');
    expect(seen).toHaveLength(3);
    const op = await prisma.learningOperatorOperation.findUniqueOrThrow({ where: { id: reviewed.currentOperationId! } });
    const groundingOnly = new OperatorTaskService(prisma, { ...policy, allowApply: false });
    await expect(groundingOnly.control(actor, task.id, randomUUID(), { expectedTaskRevision: reviewed.taskRevision,
      operationId: op.id, proposalRevision: op.proposalRevision, recipeHash: op.recipeHash, effectiveHash: op.effectiveHash }, 'confirm'))
      .rejects.toMatchObject({ code: 'STALE_PROPOSAL' });
    expect((await prisma.learningOperatorOperation.findUniqueOrThrow({ where: { id: op.id } })).status).toBe('DRAFT');
    expect((await tasks.get(actor, task.id)).taskRevision).toBe(reviewed.taskRevision);
    expect(await prisma.personalRoadmap.count({ where: { ownerId } })).toBe(0);
    await tasks.control(actor, task.id, randomUUID(), { expectedTaskRevision: reviewed.taskRevision, operationId: op.id,
      proposalRevision: op.proposalRevision, recipeHash: op.recipeHash, effectiveHash: op.effectiveHash }, 'confirm');
    await runner.tick();
    const completed = await tasks.get(actor, task.id);
    expect({ status: completed.status, outcome: completed.outcome }).toMatchObject({ status: 'COMPLETED' });
    const committed = await prisma.learningOperatorOperation.findUniqueOrThrow({ where: { id: op.id } });
    expect(committed.status).toBe('COMMITTED');
    expect(committed.proof).toBeTruthy();
    expect((await owner.list(ownerId)).entries[0].title).toBe(`Revised SQL ${ownerId}`);
    expect(await boundary.verify(actor, task.id, op.id)).toMatchObject({ kind: 'COMPLETE' });
    expect(await prisma.personalRoadmap.count({ where: { ownerId } })).toBe(1);
    expect((await owner.list(ownerId)).entries[0].id).toBe(committed.planId);
    console.info('Operator technical fixture:', { taskId: task.id, planId: committed.planId, operationId: op.id });
    const restarted = new OperatorRunnerService(tasks, new OperatorTools(owner), scripted, boundary, async () => {});
    await restarted.tick();
    expect(await prisma.personalRoadmap.count({ where: { ownerId } })).toBe(1);
    await expect(tasks.start(actor, { requestId: randomUUID(), kind: 'ARCHIVE_CREATED_PLAN', sourceTaskId: committed.planId! }))
      .rejects.toMatchObject({ statusCode: 404 });
    const archive = async () => {
      const recovery = await tasks.start(actor, { requestId: randomUUID(), kind: 'ARCHIVE_CREATED_PLAN', sourceTaskId: task.id });
      await restarted.tick();
      const review = await tasks.get(actor, recovery.id);
      expect(review.status).toBe('WAITING_CONFIRMATION');
      const operation = await prisma.learningOperatorOperation.findUniqueOrThrow({ where: { id: review.currentOperationId! } });
      await tasks.control(actor, review.id, randomUUID(), { expectedTaskRevision: review.taskRevision, operationId: operation.id,
        proposalRevision: operation.proposalRevision, recipeHash: operation.recipeHash, effectiveHash: operation.effectiveHash }, 'confirm');
      return review;
    };
    const stale = await archive();
    const current = await prisma.personalRoadmap.findUniqueOrThrow({ where: { id: committed.planId! } });
    await owner.save(ownerId, current.id, { commandId: randomUUID(), expectedRevision: current.revision,
      title: `Edited SQL ${ownerId}`, document: current.document });
    await restarted.tick();
    expect((await tasks.get(actor, stale.id)).status).toBe('PARTIAL');
    expect((await prisma.learningOperatorOperation.findUniqueOrThrow({ where: { id: stale.currentOperationId! } })).status).toBe('REVOKED');
    expect((await prisma.personalRoadmap.findUniqueOrThrow({ where: { id: current.id } })).status).toBe('ACTIVE');
    const fresh = await archive();
    await restarted.tick();
    expect((await tasks.get(actor, fresh.id)).status).toBe('COMPLETED');
    expect((await prisma.personalRoadmap.findUniqueOrThrow({ where: { id: current.id } })).status).toBe('ARCHIVED');
    expect(seen).toHaveLength(3);
  }, 90_000);

  it('chat regression: consumes a structured proposal edit before processing a later chat revision', async () => {
    const testActor = { userId: `operator-chat-edit-${randomUUID()}`, userRole: 'learner', traceId: 'technical-fixture' };
    const testPolicy = technicalPolicy([testActor.userId]);
    const testTasks = new OperatorTaskService(prisma, testPolicy);
    const testBoundary = new OperatorWriteBoundary(prisma, owner, testPolicy, async () => {});
    const initialProvider = { decide: async (input: any) => {
      const last = input.checkpoint?.observations?.at(-1);
      const decision = !last ? { kind: 'tool', name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 } }
        : last.name === 'search_skills' ? { kind: 'tool', name: 'read_skill', args: { roadmapId: 'roadmap.sql' } }
          : last.name === 'read_skill' ? { kind: 'tool', name: 'preview_skills', args: { roadmapIds: ['roadmap.sql'], title: 'SQL plan' } }
            : { kind: 'present', candidateId: last.observation.candidateId, reasonClaims: [] };
      return { decision, providerStatus: 'SCRIPTED', rawResponseHash: 'technical-fixture' };
    } };
    const initialRunner = new OperatorRunnerService(testTasks, new OperatorTools(owner), initialProvider, testBoundary, async () => {});
    const task = await testTasks.start(testActor, { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Synthetic goal: learn SQL', consent: syntheticConsent });
    try {
      await initialRunner.tick();
      let reviewed = await testTasks.get(testActor, task.id);
      expect(reviewed.status).toBe('WAITING_CONFIRMATION');
      await testTasks.control(testActor, task.id, randomUUID(), { expectedTaskRevision: reviewed.taskRevision, title: 'Edited SQL plan' }, 'proposal');
      await initialRunner.tick();
      reviewed = await testTasks.get(testActor, task.id);
      expect(reviewed.status).toBe('WAITING_CONFIRMATION');
      expect(reviewed.payload).not.toHaveProperty('answers');

      const revision = 'Keep the current Skill and change the title.';
      await testTasks.control(testActor, task.id, randomUUID(), { expectedTaskRevision: reviewed.taskRevision, text: revision }, 'message');
      const received: any[] = [];
      const chatRunner = new OperatorRunnerService(testTasks, new OperatorTools(owner), { decide: async input => {
        received.push(input.checkpoint);
        return { decision: { kind: 'reply', text: 'I will update the title.' }, providerStatus: 'SCRIPTED', rawResponseHash: 'technical-fixture' };
      } }, testBoundary, async () => {});
      await chatRunner.tick();
      expect(received).toHaveLength(1);
      expect(received[0].messages).toContainEqual({ role: 'user', text: revision });
      expect((await testTasks.get(testActor, task.id)).status).toBe('WAITING_INPUT');
    } finally {
      initialRunner.onModuleDestroy();
      await prisma.learningOperatorTask.deleteMany({ where: { ownerId: testActor.userId } });
    }
  }, 90_000);

  it('chat revision invalidates the rejected preview candidate before accepting a fresh preview', async () => {
    const testActor = { userId: `operator-chat-preview-${randomUUID()}`, userRole: 'learner', traceId: 'technical-fixture' };
    const seenLength = seen.length, skillsLength = providerSkills.length, initialProviderCalls = providerCalls;
    policy.allowedActors.push(testActor.userId);
    const task = await tasks.start(testActor, { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS',
      goal: 'Synthetic goal: learn public Java', consent: syntheticConsent });
    try {
      await runner.tick();
      const firstReview = await tasks.get(testActor, task.id);
      expect(firstReview.status).toBe('WAITING_CONFIRMATION');
      const rejected = await prisma.learningOperatorOperation.findUniqueOrThrow({ where: { id: firstReview.currentOperationId! } });

      await tasks.control(testActor, task.id, randomUUID(), { expectedTaskRevision: firstReview.taskRevision,
        text: 'Please add beginner Java resources.' }, 'message');
      const afterFeedback = await tasks.get(testActor, task.id);
      const checkpoint = afterFeedback.checkpoint as any;
      expect(checkpoint.currentProposal.title).toBe(`SQL ${ownerId}`);
      expect(checkpoint.context.observedSkills).toHaveProperty('skill.roadmap.sql');
      expect(checkpoint.context.candidates).toEqual({});
      expect(checkpoint.observations.some((row: any) => row.name === 'preview_skills')).toBe(false);
      await expect(tasks.control(testActor, task.id, randomUUID(), { expectedTaskRevision: afterFeedback.taskRevision,
        operationId: rejected.id, proposalRevision: rejected.proposalRevision, recipeHash: rejected.recipeHash,
        effectiveHash: rejected.effectiveHash }, 'confirm')).rejects.toMatchObject({ code: 'STALE_PROPOSAL' });

      await runner.tick();
      const secondReview = await tasks.get(testActor, task.id);
      expect(secondReview.status).toBe('WAITING_CONFIRMATION');
      const fresh = await prisma.learningOperatorOperation.findUniqueOrThrow({ where: { id: secondReview.currentOperationId! } });
      expect((await prisma.learningOperatorOperation.findUniqueOrThrow({ where: { id: rejected.id } })).status).toBe('REJECTED');
      expect(fresh.id).not.toBe(rejected.id);
      expect(fresh.commandId).not.toBe(rejected.commandId);
      expect((fresh.payload as any).title).toBe('Beginner Java resources');
      expect((secondReview.checkpoint as any).observations.some((row: any) => row.name === 'preview_skills')).toBe(true);
      expect(await prisma.personalRoadmap.count({ where: { ownerId: testActor.userId } })).toBe(0);
    } finally {
      await prisma.learningOperatorTask.deleteMany({ where: { ownerId: testActor.userId } });
      policy.allowedActors.splice(policy.allowedActors.indexOf(testActor.userId), 1);
      seen.splice(seenLength);
      providerSkills.splice(skillsLength);
      providerCalls = initialProviderCalls;
    }
  }, 90_000);

  it('chat regression: sends each clarification turn once in the provider transcript', async () => {
    const testActor = { userId: `operator-chat-context-${randomUUID()}`, userRole: 'learner', traceId: 'technical-fixture' };
    const testPolicy = technicalPolicy([testActor.userId]);
    const testTasks = new OperatorTaskService(prisma, testPolicy);
    const testBoundary = new OperatorWriteBoundary(prisma, owner, testPolicy, async () => {});
    const contexts: any[] = [];
    let call = 0;
    const testRunner = new OperatorRunnerService(testTasks, new OperatorTools(owner), { decide: async input => {
      contexts.push(input.checkpoint);
      const decision = call++ === 0 ? { kind: 'ask', question: 'Which Skill should come first?' }
        : { kind: 'reply', text: 'I will start with SQL.' };
      return { decision, providerStatus: 'SCRIPTED', rawResponseHash: 'technical-fixture' };
    } }, testBoundary, async () => {});
    const task = await testTasks.start(testActor, { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Synthetic goal: learn SQL', consent: syntheticConsent });
    try {
      await testRunner.tick();
      let waiting = await testTasks.get(testActor, task.id);
      expect(waiting.status).toBe('WAITING_INPUT');
      await testTasks.control(testActor, task.id, randomUUID(), { expectedTaskRevision: waiting.taskRevision, text: 'SQL' }, 'message');
      await testRunner.tick();

      expect(contexts[1].messages).toEqual([
        { role: 'assistant', text: 'Which Skill should come first?' },
        { role: 'user', text: 'SQL' },
      ]);
      expect(contexts[1].conversation).toBeUndefined();
    } finally {
      testRunner.onModuleDestroy();
      await prisma.learningOperatorTask.deleteMany({ where: { ownerId: testActor.userId } });
    }
  }, 90_000);

  it('chat regression: masks legacy goal and message content before provider dispatch', async () => {
    const testActor = { userId: `operator-legacy-mask-${randomUUID()}`, userRole: 'learner', traceId: 'technical-fixture' };
    const testPolicy = technicalPolicy([testActor.userId]);
    const testTasks = new OperatorTaskService(prisma, testPolicy);
    const testBoundary = new OperatorWriteBoundary(prisma, owner, testPolicy, async () => {});
    let received: any;
    const testRunner = new OperatorRunnerService(testTasks, new OperatorTools(owner), { decide: async input => {
      received = input;
      return { decision: { kind: 'reply', text: 'I can help with SQL.' }, providerStatus: 'SCRIPTED', rawResponseHash: 'technical-fixture' };
    } }, testBoundary, async () => {});
    const task = await testTasks.start(testActor, { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Synthetic goal', consent: syntheticConsent });
    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { payload: {
      goal: 'Legacy goal: learner@example.com', messages: [{ id: randomUUID(), role: 'user', text: 'Legacy phone +1 (415) 555-0100', createdAt: new Date().toISOString() }],
    }, checkpoint: {
      context: { actorId: testActor.userId, observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {} },
      observations: [], question: 'Current question learner@example.com?', currentProposal: { title: 'Legacy title learner@example.com', skillRoadmapIds: ['roadmap.sql'] },
      conversation: [{ question: 'Legacy question learner@example.com?', answer: 'Legacy credential api_key=sk-secret-value-123456' }],
    } } });
    try {
      await testRunner.tick();
      expect(received.reviewedGoal).toBe('Legacy goal: [email]');
      expect(received.checkpoint.messages).toEqual([{ role: 'user', text: 'Legacy phone [phone]' }]);
      expect(received.checkpoint.conversation).toEqual([
        { question: 'Legacy question [email]?', answer: 'Legacy credential [credential]' },
        { question: 'Current question [email]?', answer: 'Legacy phone [phone]' },
      ]);
      expect(received.checkpoint.currentProposal.title).toBe('Legacy title [email]');
      expect(JSON.stringify(received)).not.toContain('learner@example.com');
      expect(JSON.stringify(received)).not.toContain('sk-secret-value');
    } finally {
      testRunner.onModuleDestroy();
      await prisma.learningOperatorTask.deleteMany({ where: { ownerId: testActor.userId } });
    }
  }, 90_000);

  it('runs the pinned deterministic baseline through exact-match search without dispatching the model', async () => {
    const evaluationPolicy = { ...policy, evaluationProfile: { mode: 'DETERMINISTIC' as const, batchId: 'd-fixture',
      batchStartDay: new Date('2026-10-20T00:00:00.000Z'), profileVersion: policy.profileVersion, allowedActors: [ownerId] } };
    const evalTasks = new OperatorTaskService(prisma, evaluationPolicy);
    const evalBoundary = new OperatorWriteBoundary(prisma, owner, evaluationPolicy, async () => {});
    let providerCalls = 0;
    const evalRunner = new OperatorRunnerService(evalTasks, new OperatorTools(owner), { decide: async () => {
      providerCalls++; throw new Error('DETERMINISTIC must not dispatch a provider');
    } }, evalBoundary, async () => {});
    const task = await evalTasks.start(actor, { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL', consent: syntheticConsent });
    await evalRunner.tick();
    const proposal = await evalTasks.get(actor, task.id);
    const op = await prisma.learningOperatorOperation.findUniqueOrThrow({ where: { id: proposal.currentOperationId! } });
    expect(proposal).toMatchObject({ executionMode: 'DETERMINISTIC', evalBatchId: 'd-fixture', status: 'WAITING_CONFIRMATION' });
    expect((op.payload as any).skills[0].catalogRef.id).toBe('roadmap.sql');
    expect(providerCalls).toBe(0);
    await evalTasks.control(actor, task.id, randomUUID(), { expectedTaskRevision: proposal.taskRevision }, 'cancel');
  }, 30_000);

  it('runs the pinned AI workflow baseline with one structured selection after fixed reads', async () => {
    const evaluationPolicy = { ...policy, providerEnabled: true, provider: { termsVersion: syntheticConsent.termsVersion,
      profileVersion: syntheticConsent.profileVersion }, evaluationProfile: { mode: 'AI_WORKFLOW' as const, batchId: 'w-fixture',
      batchStartDay: new Date('2026-10-20T00:00:00.000Z'), profileVersion: policy.profileVersion, allowedActors: [ownerId] } };
    const evalTasks = new OperatorTaskService(prisma, evaluationPolicy);
    const evalBoundary = new OperatorWriteBoundary(prisma, owner, evaluationPolicy, async () => {});
    const calls: string[][] = [];
    const evalRunner = new OperatorRunnerService(evalTasks, new OperatorTools(owner), { decide: async input => {
      calls.push((input.checkpoint as { observations: { name: string }[] }).observations.map(row => row.name));
      return { decision: { kind: 'tool', name: 'preview_skills', args: { roadmapIds: ['roadmap.sql'] } }, providerStatus: 'SCRIPTED', rawResponseHash: 'fixture' };
    } }, evalBoundary, async () => {});
    const task = await evalTasks.start(actor, { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL', consent: syntheticConsent });
    await evalRunner.tick();
    const proposal = await evalTasks.get(actor, task.id);
    expect(proposal).toMatchObject({ executionMode: 'AI_WORKFLOW', evalBatchId: 'w-fixture', status: 'WAITING_CONFIRMATION' });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual(expect.arrayContaining(['search_skills', 'read_skill']));
    await evalTasks.control(actor, task.id, randomUUID(), { expectedTaskRevision: proposal.taskRevision }, 'cancel');
  }, 30_000);

  it('keeps proven local denial accounting consistent in the dormant AI workflow mode', async () => {
    const evaluationPolicy = { ...policy, providerEnabled: true, provider: { termsVersion: syntheticConsent.termsVersion,
      profileVersion: syntheticConsent.profileVersion }, evaluationProfile: { mode: 'AI_WORKFLOW' as const, batchId: 'w-local-denial',
      batchStartDay: new Date('2026-10-20T00:00:00.000Z'), profileVersion: policy.profileVersion, allowedActors: [ownerId] } };
    const scoped = new OperatorTaskService(prisma, evaluationPolicy);
    const calls: unknown[][] = [];
    const runner = new OperatorRunnerService(scoped, new OperatorTools(owner), { decide: async () => {
      throw new OperatorProviderError('LOCAL_QUOTA_DENIED', undefined, undefined, undefined, undefined, true);
    } }, new OperatorWriteBoundary(prisma, owner, evaluationPolicy, async () => {}), async () => {}, {
      reserveAttempt: async () => ({ id: 'workflow-not-dispatched', shouldDispatch: true }),
      settleAttempt: async (...args) => { calls.push(args); return 'SETTLED'; },
    });
    const task = await scoped.start(actor, { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL', consent: syntheticConsent });
    await runner.tick();
    expect(calls).toEqual([['workflow-not-dispatched', { inputTokens: 0, outputTokens: 0 }, 'NOT_DISPATCHED']]);
    expect((await scoped.get(actor, task.id)).status).toBe('PARTIAL');
  }, 30_000);
});
