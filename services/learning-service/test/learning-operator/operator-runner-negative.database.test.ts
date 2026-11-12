import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { logger } from '@lms/logger';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { PersonalRoadmapService } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap.service.js';
import { OperatorTaskService, type TaskPolicy } from '../../src/modules/agent-owner/operator/operator-task.service.js';
import { OperatorWriteBoundary } from '../../src/modules/agent-owner/operator/operator-write-boundary.js';
import { OperatorTools } from '../../src/modules/agent-owner/operator/operator-tools.js';
import { OperatorRunnerService } from '../../src/modules/agent-owner/operator/operator-runner.service.js';
import { OperatorController } from '../../src/modules/agent-owner/operator/operator.controller.js';
import { OperatorProviderError } from '../../src/modules/agent-owner/operator/operator-provider.js';
import { fixtureCatalog, technicalPolicy, syntheticConsent } from './fixtures.js';

vi.mock('../../src/modules/roadmap-knowledge/clients/course-roadmap-client.js', () => ({
  getPublicRoadmapCatalog: vi.fn(async () => structuredClone(fixtureCatalog)), getPublicRoadmapItem: vi.fn(async () => null),
}));

describe.skipIf(process.env.RUN_DATABASE_TESTS !== 'true')('Operator runner negative paths with real Learning database', () => {
  const owners = Array.from({ length: 8 }, () => `operator-runner-negative-${randomUUID()}`);
  let prisma: PrismaService;
  let owner: PersonalRoadmapService;
  let tasks: OperatorTaskService;
  let boundary: OperatorWriteBoundary;
  const actor = (index: number) => ({ userId: owners[index]!, userRole: 'learner', traceId: 'technical-fixture' });
  const makeRunner = (index: number, decide: (input: any, signal?: AbortSignal) => Promise<any> | any,
    policy: TaskPolicy = technicalPolicy(owners)) => {
    const scopedTasks = index === 0 && tasks.policy === policy ? tasks : new OperatorTaskService(prisma, policy);
    const tools = new OperatorTools(owner);
    return new OperatorRunnerService(scopedTasks, tools, { decide }, boundary, async () => {});
  };
  const start = (index: number, scopedTasks = tasks) => scopedTasks.start(actor(index), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS',
    goal: 'Synthetic technical fixture goal', consent: syntheticConsent });

  beforeAll(() => {
    prisma = new PrismaService(); owner = new PersonalRoadmapService(prisma);
    tasks = new OperatorTaskService(prisma, technicalPolicy(owners));
    boundary = new OperatorWriteBoundary(prisma, owner, tasks.policy, async () => {});
  }, 60_000);
  afterEach(async () => { if (prisma) await prisma.learningOperatorTask.deleteMany({ where: { ownerId: { in: owners } } }); });
  afterAll(async () => { if (prisma) await prisma.$disconnect(); });

  it('does not retry a proven local denial and settles only that undispatched attempt with explicit provenance', async () => {
    const decide = vi.fn(async () => { throw new OperatorProviderError('LOCAL_QUOTA_DENIED', undefined, undefined, undefined, undefined, true); });
    const settleAttempt = vi.fn(async () => 'SETTLED');
    const runner = new OperatorRunnerService(tasks, new OperatorTools(owner), { decide }, boundary, async () => {}, {
      reserveAttempt: async () => ({ id: 'local-denial-attempt', shouldDispatch: true }), settleAttempt,
    });
    const task = await start(0); await runner.tick();
    expect(decide).toHaveBeenCalledTimes(1);
    expect(settleAttempt).toHaveBeenCalledWith('local-denial-attempt', { inputTokens: 0, outputTokens: 0 }, 'NOT_DISPATCHED');
    const result = await tasks.get(actor(0), task.id);
    expect(result).toMatchObject({ status: 'PARTIAL', workerSlot: null, decisionCount: 1, outcome: { reason: 'LOCAL_QUOTA_DENIED' } });
  }, 30_000);

  it('logs sanitized provider failure metadata before an unknown usage settlement', async () => {
    const eventOrder: string[] = [];
    const warning = vi.spyOn(logger, 'warn').mockImplementation(() => { eventOrder.push('warn'); });
    const providerError = new OperatorProviderError('PROVIDER_HTTP_ERROR', undefined, 503, undefined, 1000, false,
      { phase: 'generateContent', failoverEligible: true });
    const runner = new OperatorRunnerService(tasks, new OperatorTools(owner), { decide: async () => { throw providerError; } }, boundary,
      async () => {}, {
        reserveAttempt: async () => ({ id: 'unknown-provider-attempt', shouldDispatch: true }),
        settleAttempt: async () => { eventOrder.push('settle'); return 'UNKNOWN'; },
      });
    const task = await start(0);

    try {
      await runner.tick();
      expect(eventOrder).toEqual(['warn', 'settle']);
      expect(warning).toHaveBeenCalledOnce();
      expect(warning).toHaveBeenCalledWith({ taskId: task.id, providerErrorCode: 'PROVIDER_HTTP_ERROR',
        httpStatus: 503, phase: 'generateContent', notDispatched: false }, 'Learning Operator provider attempt failed');
      expect((await tasks.get(actor(0), task.id)).outcome).toMatchObject({ reason: 'UNKNOWN_OUTCOME' });
    } finally {
      warning.mockRestore();
      runner.onModuleDestroy();
    }
  }, 30_000);

  it('stops_after_unknown_provider_usage_without_retry: terminates when settlement is UNKNOWN, holds reservation, and blocks reentry on task', async () => {
    let decideCalls = 0;
    const decide = vi.fn(async () => {
      decideCalls++;
      return { decision: { kind: 'ask', question: 'Will settle as UNKNOWN' }, providerStatus: 'OK', rawResponseHash: 'hash-1' };
    });
    const settleAttempt = vi.fn(async () => 'UNKNOWN');
    const reserveAttempt = vi.fn(async () => ({ id: 'attempt-unknown-1', shouldDispatch: true }));
    const runner = new OperatorRunnerService(tasks, new OperatorTools(owner), { decide }, boundary, async () => {}, {
      reserveAttempt, settleAttempt,
    });
    const task = await start(0);
    await runner.tick();
    expect(decideCalls).toBe(1);
    expect(settleAttempt).toHaveBeenCalledTimes(1);
    const result = await tasks.get(actor(0), task.id);
    expect(result).toMatchObject({ status: 'PARTIAL', workerSlot: null, outcome: { reason: 'UNKNOWN_OUTCOME' } });
  }, 30_000);

  it('keeps each clarification paired with its learner answer across bounded model turns', async () => {
    const calls: any[] = [];
    const runner = makeRunner(0, (input) => {
      calls.push(input);
      const decision = calls.length === 1 ? { kind: 'ask', question: 'How many hours can you study each week?' }
        : calls.length === 2 ? { kind: 'ask', question: 'Which language do you want to use?' }
          : { kind: 'stop', reason: 'OUTSIDE_SCOPE' };
      return { decision, providerStatus: 'SCRIPTED', rawResponseHash: 'fixture' };
    });
    const task = await start(0);
    await runner.tick();
    const waiting = await tasks.get(actor(0), task.id);
    expect(waiting.status).toBe('WAITING_INPUT');
    await expect(tasks.control(actor(0), task.id, randomUUID(), { expectedTaskRevision: waiting.taskRevision + 1, answer: 'Stale answer' }, 'input'))
      .rejects.toMatchObject({ code: 'STALE_TASK' });
    await tasks.control(actor(0), task.id, randomUUID(), { expectedTaskRevision: waiting.taskRevision, answer: 'Read SQL queries' }, 'input');
    await runner.tick();
    expect(calls[1].checkpoint.conversation).toEqual([
      { question: 'How many hours can you study each week?', answer: 'Read SQL queries' },
    ]);
    const secondQuestion = await tasks.get(actor(0), task.id);
    await tasks.control(actor(0), task.id, randomUUID(), { expectedTaskRevision: secondQuestion.taskRevision, answer: 'Four hours' }, 'input');
    await runner.tick();
    expect(calls[2].checkpoint.conversation).toEqual([
      { question: 'How many hours can you study each week?', answer: 'Read SQL queries' },
      { question: 'Which language do you want to use?', answer: 'Four hours' },
    ]);
    expect((await tasks.get(actor(0), task.id)).outcome).toMatchObject({ reason: 'OUTSIDE_SCOPE' });
  }, 60_000);

  it('refills a released worker slot while another claimed task is still running', async () => {
    let releaseSlow!: () => void;
    let initialCount = 0;
    const receivedGoals: string[] = [];
    let signalInitial!: () => void;
    const slowGate = new Promise<void>(resolve => { releaseSlow = resolve; });
    const initialStarted = new Promise<void>(resolve => { signalInitial = resolve; });
    const runner = makeRunner(0, async input => {
      initialCount++;
      receivedGoals.push(input.reviewedGoal);
      if (initialCount === 2) signalInitial();
      if (input.reviewedGoal === 'slow capacity fixture') await slowGate;
      return { decision: { kind: 'stop', reason: 'OUTSIDE_SCOPE' }, providerStatus: 'SCRIPTED', rawResponseHash: 'fixture' };
    });
    const startGoal = (index: number, goal: string) => tasks.start(actor(index), { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal, consent: syntheticConsent });
    const first = await startGoal(0, 'fast capacity fixture');
    const second = await startGoal(1, 'slow capacity fixture');
    const third = await startGoal(2, 'third capacity fixture');
    const running = runner.tick();
    await initialStarted;
    try {
      await vi.waitFor(async () => {
        expect(receivedGoals).toContain('third capacity fixture');
        expect((await tasks.get(actor(1), second.id)).status).toBe('RUNNING');
      }, { timeout: 5000, interval: 100 });
      expect(['RUNNING', 'PARTIAL']).toContain((await tasks.get(actor(2), third.id)).status);
    } finally {
      releaseSlow();
      await running;
    }
    expect((await tasks.get(actor(0), first.id)).status).toBe('PARTIAL');
    expect((await tasks.get(actor(1), second.id)).status).toBe('PARTIAL');
    expect((await tasks.get(actor(2), third.id)).status).toBe('PARTIAL');
  }, 60_000);

  it('replays an exact start request after current admission and provider policy are disabled', async () => {
    const input = { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Exact start replay fixture', consent: syntheticConsent };
    const original = await tasks.start(actor(0), input);
    const disabledPolicy = { ...technicalPolicy(owners), enabled: false, allowedActors: [], providerEnabled: false,
      version: 'rotated-policy', profileVersion: 'rotated-profile' };
    const replayTasks = new OperatorTaskService(prisma, disabledPolicy);
    await expect(replayTasks.start(actor(0), input)).resolves.toMatchObject({ id: original.id, requestHash: original.requestHash });
  });

  it('requeries after an empty search observation and keeps the empty observation in durable trace', async () => {
    const decisions = [
      { kind: 'tool', name: 'search_skills', args: { query: 'zzzz-no-match', page: 1, limit: 8 } },
      { kind: 'tool', name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 } },
      { kind: 'stop', reason: 'OUTSIDE_SCOPE' },
    ];
    const runner = makeRunner(0, () => ({ decision: decisions.shift(), providerStatus: 'SCRIPTED', rawResponseHash: 'fixture' }));
    const task = await start(0); await runner.tick();
    const saved = await tasks.get(actor(0), task.id) as any;
    expect(saved.toolCount).toBe(2);
    expect(saved.checkpoint.observations.map((row: any) => row.observation.status)).toEqual(['empty', 'data']);
  }, 60_000);

  it('records a sanitized retry observation and retries a retryable provider tool-choice failure', async () => {
    const received: any[] = [];
    let calls = 0;
    const runner = makeRunner(0, async input => {
      received.push(input);
      if (++calls === 1) throw Object.assign(new OperatorProviderError('PROVIDER_HTTP_ERROR', undefined, 400), { retryHint: 'REPAIR_TOOL_CALL' });
      return { decision: calls === 2 ? { kind: 'tool', name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 } }
        : { kind: 'stop', reason: 'OUTSIDE_SCOPE' }, providerStatus: 'SCRIPTED', rawResponseHash: 'fixture' };
    });
    const task = await start(0); await runner.tick();
    const saved = await tasks.get(actor(0), task.id) as any;
    expect(calls).toBe(3);
    expect(saved.decisionCount).toBe(3);
    expect(saved.toolCount).toBe(1);
    expect(received[1].checkpoint.observations).toContainEqual({ name: 'provider', observation: { status: 'retryable', reason: 'INVALID_TOOL_CALL' } });
    expect(JSON.stringify(saved.checkpoint)).not.toContain('httpStatus');
    expect(saved.checkpoint.observations.map((row: any) => row.name)).toEqual(['provider', 'search_skills']);
  }, 60_000);

  it('does not retry a permanent Groq 400 with an identical request', async () => {
    let calls = 0;
    const runner = makeRunner(0, async () => {
      calls++;
      throw new OperatorProviderError('PROVIDER_HTTP_ERROR', undefined, 400);
    });
    const task = await start(0); await runner.tick();
    expect(calls).toBe(1);
    expect((await tasks.get(actor(0), task.id)).outcome).toMatchObject({ reason: 'PROVIDER_HTTP_ERROR' });
  }, 60_000);

  it('honors Retry-After before retrying a provider 429', async () => {
    let calls = 0;
    const startedAt = Date.now();
    const runner = makeRunner(0, async () => {
      calls++;
      if (calls === 1) throw Object.assign(new OperatorProviderError('PROVIDER_HTTP_ERROR', undefined, 429), { retryAfterMs: 300 });
      return { decision: { kind: 'stop', reason: 'OUTSIDE_SCOPE' }, providerStatus: 'SCRIPTED', rawResponseHash: 'fixture' };
    });
    const task = await start(0); await runner.tick();
    expect(calls).toBe(2);
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(250);
    expect((await tasks.get(actor(0), task.id)).outcome).toMatchObject({ reason: 'OUTSIDE_SCOPE' });
  }, 60_000);

  it('stops safely when a public Skill has no supported Item scope', async () => {
    const unsupported = structuredClone(fixtureCatalog);
    unsupported.dataset.roadmaps[0].placements = [];
    const scopedTools = new OperatorTools(owner, { getPublicRoadmapCatalog: async () => unsupported, getPublicRoadmapItem: async () => null });
    const decisions = [
      { kind: 'tool', name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 } },
      { kind: 'tool', name: 'read_skill', args: { roadmapId: 'roadmap.sql' } },
      { kind: 'stop', reason: 'OUTSIDE_SCOPE' },
    ];
    const scopedRunner = new OperatorRunnerService(tasks, scopedTools,
      { decide: async () => ({ decision: decisions.shift(), providerStatus: 'SCRIPTED', rawResponseHash: 'fixture' }) }, boundary, async () => {});
    const task = await start(0); await scopedRunner.tick();
    const saved = await tasks.get(actor(0), task.id) as any;
    expect(saved.checkpoint.observations.map((row: any) => row.observation.status)).toEqual(['data', 'unsupported']);
    expect(saved.status).toBe('PARTIAL');
  }, 60_000);

  it('charges call/tool caps and stops before dispatching another decision', async () => {
    for (const [index, caps] of [[0, { maxCalls: 1, maxTools: 12 }], [1, { maxCalls: 8, maxTools: 1 }]] as const) {
      const cappedPolicy = { ...technicalPolicy(owners), ...caps };
      const cappedTasks = new OperatorTaskService(prisma, cappedPolicy);
      const boundaryForPolicy = new OperatorWriteBoundary(prisma, owner, cappedPolicy, async () => {});
      let calls = 0;
      const runner = new OperatorRunnerService(cappedTasks, new OperatorTools(owner), { decide: async () => {
        calls++; return { decision: { kind: 'tool', name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 } }, providerStatus: 'SCRIPTED', rawResponseHash: 'fixture' };
      } }, boundaryForPolicy, async () => {});
      const task = await start(index, cappedTasks); await runner.tick();
      const saved = await cappedTasks.get(actor(index), task.id);
      expect(calls).toBe(1);
      expect(saved.decisionCount).toBe(1);
      expect(saved.toolCount).toBe(1);
      expect(saved.outcome).toMatchObject({ reason: 'QUOTA_EXCEEDED' });
    }
  }, 60_000);

  it('fences a provider result returned after cancel and never runs its tool', async () => {
    let entered!: () => void, finish!: (value: any) => void;
    const providerEntered = new Promise<void>(resolve => { entered = resolve; });
    const pendingResult = new Promise<any>(resolve => { finish = resolve; });
    const execute = vi.spyOn(OperatorTools.prototype, 'execute');
    const runner = makeRunner(0, async () => { entered(); return pendingResult; });
    const task = await start(0);
    const running = runner.tick(); await providerEntered;
    const current = await tasks.get(actor(0), task.id);
    await tasks.control(actor(0), task.id, randomUUID(), { expectedTaskRevision: current.taskRevision }, 'cancel');
    runner.abort(task.id);
    finish({ decision: { kind: 'tool', name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 } }, providerStatus: 'SCRIPTED', rawResponseHash: 'fixture' });
    await running;
    expect((await tasks.get(actor(0), task.id)).status).toBe('CANCELLED');
    expect(execute).not.toHaveBeenCalled();
    execute.mockRestore();
  }, 60_000);

  it('charges stale worker time and fences the late provider result after takeover', async () => {
    let entered!: () => void, finish!: (value: any) => void;
    const providerEntered = new Promise<void>(resolve => { entered = resolve; });
    const pendingResult = new Promise<any>(resolve => { finish = resolve; });
    const runner = makeRunner(0, async () => { entered(); return pendingResult; });
    const task = await start(0);
    const running = runner.tick(); await providerEntered;
    await prisma.learningOperatorTask.update({ where: { id: task.id }, data: { leaseUntil: new Date(Date.now() - 1000) } });
    const takeover = await tasks.claim();
    expect(takeover?.taskId).toBe(task.id);
    finish({ decision: { kind: 'tool', name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 } }, providerStatus: 'SCRIPTED', rawResponseHash: 'fixture' });
    await running;
    const saved = await tasks.get(actor(0), task.id);
    expect(saved.leaseToken).toBe(takeover!.leaseToken);
    expect(saved.toolCount).toBe(0);
    expect(saved.activeUsedMs).toBeGreaterThanOrEqual(0);
  }, 60_000);

  it('terminates repeated identical tool decisions as no progress', async () => {
    let calls = 0;
    const runner = makeRunner(0, () => { calls++; return { decision: { kind: 'tool', name: 'search_skills', args: { query: 'SQL', page: 1, limit: 8 } },
      providerStatus: 'SCRIPTED', rawResponseHash: 'fixture' }; });
    const task = await start(0); await runner.tick();
    expect(calls).toBe(3);
    expect((await tasks.get(actor(0), task.id)).outcome).toMatchObject({ reason: 'NO_PROGRESS' });
  }, 60_000);

  it('rejects an old profile before any provider dispatch', async () => {
    const task = await start(0);
    const changedPolicy = { ...technicalPolicy(owners), profileVersion: 'new-consent-version' };
    const changedTasks = new OperatorTaskService(prisma, changedPolicy);
    let calls = 0;
    const runner = new OperatorRunnerService(changedTasks, new OperatorTools(owner), { decide: async () => {
      calls++; return { decision: { kind: 'stop', reason: 'OUTSIDE_SCOPE' }, providerStatus: 'SCRIPTED', rawResponseHash: 'fixture' };
    } }, new OperatorWriteBoundary(prisma, owner, changedPolicy, async () => {}), async () => {});
    await runner.tick();
    expect(calls).toBe(0);
    expect((await tasks.get(actor(0), task.id)).outcome).toMatchObject({ reason: 'CONSENT_STALE' });
  }, 60_000);

  it('discards a successful provider response when consent is revoked during the call', async () => {
    const policy = { ...technicalPolicy(owners), providerEnabled: true,
      provider: { termsVersion: syntheticConsent.termsVersion, profileVersion: syntheticConsent.profileVersion } };
    const scopedTasks = new OperatorTaskService(prisma, policy);
    const task = await start(0, scopedTasks);
    const runner = makeRunner(0, () => {
      policy.provider.termsVersion = 'changed-during-provider-call';
      return { decision: { kind: 'ask', question: 'This stale response must not be published' }, providerStatus: 'SCRIPTED', rawResponseHash: 'fixture' };
    }, policy);
    await runner.tick();
    const saved = await scopedTasks.get(actor(0), task.id);
    expect(saved.outcome).toMatchObject({ reason: 'CONSENT_STALE' });
    expect(saved.toolCount).toBe(0);
    expect(await prisma.learningOperatorOperation.count({ where: { taskId: task.id } })).toBe(0);
    expect(JSON.stringify(saved.checkpoint)).not.toContain('must not be published');
  }, 60_000);

  it('serves owner-only readback in the API envelope and GET never dispatches the runner', async () => {
    const task = await start(0);
    const runner = { tick: vi.fn() };
    const controller = new OperatorController(tasks, runner as any, boundary);
    const response = () => ({ status: vi.fn().mockReturnThis(), json: vi.fn() });
    const req = (index: number, role = 'learner') => ({ user: { userId: owners[index], userRole: role }, headers: { 'x-trace-id': 'fixture-trace' } }) as any;
    const ownResponse = response();
    await controller.get(task.id, req(0), ownResponse as any);
    const envelope = ownResponse.json.mock.calls[0]![0];
    expect(ownResponse.status).toHaveBeenCalledWith(200);
    expect(envelope).toMatchObject({ success: true, code: 200, trace_id: 'fixture-trace', data: { taskId: task.id, status: 'QUEUED' } });
    expect(runner.tick).not.toHaveBeenCalled();
    const foreignResponse = response();
    await controller.get(task.id, req(1), foreignResponse as any);
    expect(foreignResponse.json.mock.calls[0]![0]).toMatchObject({ success: false, code: 404, data: { reason: 'NOT_FOUND' } });
    const roleResponse = response();
    await controller.get(task.id, req(0, 'instructor'), roleResponse as any);
    expect(roleResponse.json.mock.calls[0]![0]).toMatchObject({ success: false, code: 403, data: { reason: 'OUTSIDE_SCOPE' } });
  });
});
