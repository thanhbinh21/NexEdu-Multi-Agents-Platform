import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { initCache, closeCache, getCacheClient } from '@lms/cache';
import { aiBackgroundJobSchema } from '@lms/types';
import { PrismaService } from '../../../src/infrastructure/prisma/prisma.service.js';
import { CompanionService } from '../../../src/learning-companion/companion.service.js';
import { projectCompanionAnswer } from '../../../src/learning-companion/companion-grounding.js';
import { OperatorTaskService } from '../../../src/learning-operator/operator-task.service.js';
import { OperatorRunnerService } from '../../../src/learning-operator/operator-runner.service.js';
import { OperatorProviderError } from '../../../src/agent-core/tools/operator-provider-protocol.js';
import { OperatorTools } from '../../../src/learning-operator/operator-tools.js';
import { deriveCompanionCapabilityRequestId } from '../../../src/learning-companion/providers/ai-companion.provider.js';
import { BackgroundJobWorkerService } from '../../../src/learning-operator/jobs/background-job-worker.service.js';
import { BackgroundJobRecoveryService } from '../../../src/learning-operator/jobs/background-job-recovery.service.js';
import { BackgroundJobDispatcherService } from '../../../src/learning-operator/jobs/background-job-dispatcher.service.js';
import { RedisBackgroundWorkerPermitStore } from '../../../src/learning-operator/jobs/background-worker-permit.store.js';
import { AI_BACKGROUND_TOPICS, enqueueBackgroundJob } from '../../../src/learning-operator/jobs/background-job-outbox.js';

const enabled = process.env.RUN_AGENT_POSTFIX_RUNTIME === 'true';
const runId = randomUUID();
const ownerId = `postfix-${runId}`;
const groupId = `nexedu-postfix-${runId}`;
const profile = `postfix-${runId}`;
const canonicalDataset = JSON.parse(readFileSync(new URL('../../../../../data/generated/CANONICAL-CORPUS.json', import.meta.url), 'utf8'));
const permitKey = 'nexedu:ai:background-worker-permits:v1:{global}';
const owned = new Set<string>();
const jobIds = new Set<string>();
const publishedJobIds = new Set<string>();
const tables = ['learning_operator_tasks', 'learning_operator_operations', 'learning_operator_usage_attempts',
  'learning_companion_conversations', 'learning_companion_turns', 'ai_agent_job_outbox', 'ai_runtime_authorities',
  'ai_provider_requests', 'ai_provider_attempts', 'ai_provider_daily_usage', 'ai_job_quarantines'];
const fail = () => { throw new Error('UNEXPECTED_EXTERNAL_CLIENT_CALL'); };
const forbiddenClient = new Proxy({}, { get: () => fail });
const projection = { attemptIds: [], reservedUsdMicros: '6', actualUsdMicros: '0',
  generateDispatchState: 'SENT', dispatchCertainty: 'SENT' };

describe.skipIf(!enabled)('post-fix worker on approved Development DB, Kafka and Redis', () => {
  let db: PrismaService;
  let store: any;
  let tasks: OperatorTaskService;
  let companion: CompanionService;
  let worker: BackgroundJobWorkerService;
  let recovery: BackgroundJobRecoveryService;
  let dispatcher: BackgroundJobDispatcherService;
  let runner: OperatorRunnerService;
  let producer: any;
  let consumer: any;
  let admin: any;
  let generation: number;
  let baseline: Record<string, string>;
  let ready = false;
  let fatal: unknown;
  let foreignSkipped = 0;
  let outboundCalls = 0;
  const handled: string[] = [];
  const commits: Array<{ topic: string; partition: number; offset: string }> = [];
  const permitMembers: any[] = [];
  const syntheticFailures = new Set<string>();
  const syntheticTools = new OperatorTools(forbiddenClient as never,
    { getPublicRoadmapSnapshot: async () => ({ dataset: canonicalDataset }) } as never);
  const searchSkills = vi.spyOn(syntheticTools, 'execute');
  const decisions = vi.fn(async (input: any) => {
    if (syntheticFailures.has(input.taskId)) throw new OperatorProviderError('PROVIDER_HTTP_ERROR', undefined, 400,
      undefined, undefined, false);
    return { decision: { kind: 'ask', question: 'Ban muon hoc chu de nao?' }, usage: { inputTokens: 5, outputTokens: 3 } };
  });
  const generated = vi.fn(async (_input: any, _signal: any, _image: any, identity: any) => {
    if (syntheticFailures.has(identity.turnId)) throw new OperatorProviderError('UNAVAILABLE', undefined, 503,
      undefined, undefined, false);
    return { answer: { blocks: [{ text: 'Synthetic runtime answer', evidence: 'GENERAL', citationRefs: [] }],
      groundingStatus: 'GENERAL' }, actionDecision: { kind: 'CHAT' }, usage: { inputTokens: 5, outputTokens: 3 },
      dispatch: { provider: 'gemini', model: 'synthetic', state: 'SENT' } };
  });
  const reconcile = vi.fn(fail);

  async function hashes() {
    const result: Record<string, string> = {};
    for (const table of tables) {
      const rows = await db.$queryRawUnsafe<Array<{ hash: string }>>(
        `SELECT md5(coalesce(jsonb_agg(to_jsonb(t) ORDER BY id)::text,'[]')) AS hash FROM ${table} t`
        + (table === 'ai_agent_job_outbox' ? ' WHERE id <> ALL($1::text[])' : ''),
        ...(table === 'ai_agent_job_outbox' ? [[...publishedJobIds]] : []));
      result[table] = rows[0].hash;
    }
    return result;
  }

  // Keep global admission/busy reads real; reject foreign writes rather than hiding work from the worker.
  function guarded(client: any): any {
    return new Proxy(client, { get(target, key) {
      if (key === '$transaction') return (work: any, options: any) => target.$transaction((tx: any) => work(guarded(tx)), options);
      const delegate = target[key];
      if (!delegate || typeof key !== 'string' || key.startsWith('$') || typeof delegate.findMany !== 'function') {
        return typeof delegate === 'function' ? delegate.bind(target) : delegate;
      }
      return new Proxy(delegate, { get(model, action) {
        const method = model[action];
        if (typeof method !== 'function') return method;
        return async (args: any = {}) => {
          if (key === 'aiAgentJobOutbox' && action === 'findMany') {
            return method.call(model, { ...args, where: { AND: [args.where ?? {}, { id: { in: [...jobIds] } }] } });
          }
          if (/^(?:create|update|delete|upsert)/u.test(String(action))) {
            if (action === 'upsert') throw new Error('UNEXPECTED_FIXTURE_UPSERT');
            if (key === 'aiRuntimeAuthority' || key.startsWith('aiProvider') || key === 'aiJobQuarantine') {
              throw new Error('FORBIDDEN_RUNTIME_MUTATION');
            }
            if (String(action).startsWith('create')) {
              for (const data of Array.isArray(args.data) ? args.data : [args.data]) {
                if (key === 'aiAgentJobOutbox') {
                  if (!owned.has(data.job?.targetId)) throw new Error('FOREIGN_JOB_CREATE');
                  jobIds.add(data.id); owned.add(data.id);
                } else if (key === 'learningOperatorUsageAttempt') {
                  if (!owned.has(data.taskId)) throw new Error('FOREIGN_ATTEMPT_CREATE');
                } else if (!owned.has(data.id) || data.ownerId !== ownerId) throw new Error('FOREIGN_FIXTURE_CREATE');
              }
            } else {
              const matches = await model.findMany({ where: args.where, select: { id: true } });
              if (matches.some((row: any) => !owned.has(row.id))) throw new Error('FOREIGN_FIXTURE_WRITE');
            }
          }
          const result = await method.call(model, args);
          if (key === 'learningOperatorUsageAttempt' && action === 'create') owned.add(result.id);
          return result;
        };
      } });
    } });
  }

  async function until(assertion: () => Promise<boolean>, timeout = 25_000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (fatal) throw fatal;
      if (await assertion()) return;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('RUNTIME_ASSERTION_DEADLINE');
  }

  async function fixture(kind: 'RUN_OPERATOR' | 'RUN_COMPANION') {
    const id = randomUUID(); owned.add(id);
    const expiresAt = new Date(Date.now() + 600_000);
    let conversationId: string | undefined;
    await store.$transaction(async (tx: any) => {
      if (kind === 'RUN_OPERATOR') {
        await tx.learningOperatorTask.create({ data: { id, ownerId, requestId: randomUUID(), requestHash: runId,
          kind: 'GOAL_TO_SKILLS', status: 'QUEUED', writerGeneration: generation, backgroundRevision: 1,
          consentVersion: profile, profileVersion: profile, manifestVersion: profile, policyVersion: profile,
          payload: { goal: 'SQL' }, controls: { ownerControlEpoch: 1 },
          expiresAt, workingExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
      } else {
        conversationId = randomUUID(); owned.add(conversationId);
        await tx.learningCompanionConversation.create({ data: { id: conversationId, ownerId, requestId: randomUUID(),
          requestHash: runId, status: 'ACTIVE', termsVersion: profile, profileVersion: profile,
          payloadExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
        await tx.learningCompanionTurn.create({ data: { id, ownerId, conversationId, requestId: randomUUID(), requestHash: runId,
          sequence: 1, conversationRevision: 1, backgroundRevision: 1, writerGeneration: generation,
          input: { text: 'Explain a programming concept' }, payloadExpiresAt: expiresAt, metadataExpiresAt: expiresAt } });
      }
      await enqueueBackgroundJob(tx, { kind, targetId: id, targetRevision: 1, writerGeneration: generation,
        profileVersion: profile, expiresAt: expiresAt.toISOString(), traceId: runId });
    });
    const row = await db.aiAgentJobOutbox.findFirstOrThrow({ where: { id: { in: [...jobIds] },
      dedupeKey: `v2:${kind}:${id}:1` } });
    return { id, conversationId, job: aiBackgroundJobSchema.parse(row.job) };
  }

  async function publish(f: Awaited<ReturnType<typeof fixture>>) {
    await dispatcher.dispatchDue();
    await until(async () => handled.includes(f.job.jobId));
    return db.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: f.job.jobId } });
  }

  beforeAll(async () => {
    const targets = await import('../../../../../scripts/lib/development-targets.mjs');
    const actual = targets.assertDevelopmentTargetUrl('ai', process.env.DATABASE_URL_AI!);
    await targets.verifyDevelopmentTarget(actual);
    expect(process.env.NODE_ENV).toBe('development');
    process.env.AI_PROVIDER_DISPATCH_ENABLED = 'false';
    process.env.NEXEDU_OPERATOR_ALLOW_APPLY = 'false';
    const local = parseEnv(readFileSync(new URL('../../../.env', import.meta.url), 'utf8'));
    expect(local.KAFKA_BROKER).toBe('localhost:9092');
    process.env.KAFKA_BROKER = local.KAFKA_BROKER;
    expect((process.env.CACHE_REDIS_URL ?? local.CACHE_REDIS_URL) === local.CACHE_REDIS_URL).toBe(true);
    await initCache(process.env.CACHE_REDIS_URL ?? local.CACHE_REDIS_URL);
    expect(await getCacheClient()!.exists(permitKey)).toBe(0);
    db = new PrismaService(); await db.$connect(); store = guarded(db);
    const authority = await db.aiRuntimeAuthority.findUniqueOrThrow({ where: { id: 'ai' } });
    expect(authority.state).toBe('ACTIVE'); expect(authority.backgroundTransportLane).toBe('KAFKA');
    generation = authority.generation;
    expect(await db.learningOperatorTask.count({ where: { OR: [{ workerSlot: { not: null } },
      { status: { in: ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'] } }] } })).toBe(0);
    expect(await db.learningCompanionTurn.count({ where: { OR: [{ workerSlot: { not: null } }, { status: { in: ['QUEUED', 'RUNNING'] } }] } })).toBe(0);
    expect(await db.learningCompanionConversation.count({ where: { status: 'ACTIVE', payloadExpiresAt: { lte: new Date() } } })).toBe(0);
    baseline = await hashes();
    vi.stubGlobal('fetch', () => { outboundCalls++; throw new Error('OUTBOUND_HTTP_FORBIDDEN'); });
    tasks = new OperatorTaskService(store, { enabled: true, allowApply: false, version: profile, manifestVersion: profile,
      profileVersion: profile, allowedActors: [ownerId], maxSlots: 2, maxLiveTasks: 20, maxActorTasks: 20,
      taskTtlMs: 600_000, workingTtlMs: 600_000, metadataTtlMs: 600_000, maxActiveMs: 120_000, maxCalls: 8,
      maxTools: 12, leaseMs: 30_000, providerEnabled: true, provider: { termsVersion: profile, profileVersion: profile } } as never);
    companion = new CompanionService(store, { enabled: true, mode: 'GEMINI', policyVersion: profile, profileVersion: profile,
      termsVersion: profile, allowedActors: [ownerId], maxSlots: 2, maxLiveJobs: 20, leaseMs: 30_000, turnTimeoutMs: 90_000,
      retrievalTimeoutMs: 1000, payloadRetentionMs: 600_000, metadataRetentionMs: 600_000 } as never,
    { generateCompanionAnswer: generated, getUsageProjection: async () => projection } as never,
    { retrieveCompanionKnowledge: async (query: string) => ({ query, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' }),
      projectCompanionAnswer } as never,
    async () => {}, tasks, undefined, async () => { throw new Error('CATALOG_NETWORK_FORBIDDEN'); });
    const boundary = { execute: fail, prepare: fail, renewWriter: async () => {}, revokeWriter: async () => {}, reconcile };
    runner = new OperatorRunnerService(tasks, syntheticTools as never,
      { decide: decisions, getUsageProjection: async () => projection } as never, boundary as never, forbiddenClient as never, async () => {});
    recovery = new BackgroundJobRecoveryService(store, forbiddenClient as never,
      { getUsageProjection: async () => projection } as never, tasks, companion);
    const permits = new RedisBackgroundWorkerPermitStore();
    const reserve = permits.reserve.bind(permits);
    permits.reserve = async (permit, slots, ttl) => { permitMembers.push(permit); return reserve(permit, slots, ttl); };
    const require = createRequire(new URL('../../../../../packages/kafka-client/package.json', import.meta.url));
    const { Kafka, logLevel } = require('kafkajs');
    const kafka = new Kafka({ clientId: groupId, brokers: ['localhost:9092'], logLevel: logLevel.NOTHING,
      retry: { retries: 0 }, connectionTimeout: 3000, requestTimeout: 10_000 });
    admin = kafka.admin(); await admin.connect();
    const topics = [AI_BACKGROUND_TOPICS.jobs, AI_BACKGROUND_TOPICS.retry, AI_BACKGROUND_TOPICS.retry2, AI_BACKGROUND_TOPICS.dlq];
    const existing = await admin.listTopics(); expect(topics.every(topic => existing.includes(topic))).toBe(true);
    const groups = await admin.listGroups();
    if (groups.groups.length) expect((await admin.describeGroups(groups.groups.map((g: any) => g.groupId)))
      .groups.every((g: any) => g.members.length === 0)).toBe(true);
    const watermarks = new Map<string, bigint>();
    for (const topic of topics) for (const p of await admin.fetchTopicOffsets(topic)) watermarks.set(`${topic}:${p.partition}`, BigInt(p.high));
    consumer = kafka.consumer({ groupId, allowAutoTopicCreation: false });
    await consumer.connect();
    let joined = false; consumer.on(consumer.events.GROUP_JOIN, () => { joined = true; });
    const adapter = { subscribe: consumer.subscribe.bind(consumer), stop: consumer.stop.bind(consumer),
      disconnect: consumer.disconnect.bind(consumer), commitOffsets: async (offsets: any[]) => {
        await consumer.commitOffsets(offsets); commits.push(...offsets);
      }, run: async (options: any) => consumer.run({ ...options, eachBatch: async (payload: any) => {
        for (const message of payload.batch.messages) {
          let jobId: string | undefined;
          try { jobId = JSON.parse(message.value.toString()).data.jobId; } catch { /* Never deliver foreign poison to worker. */ }
          const key = `${payload.batch.topic}:${payload.batch.partition}`;
          if (!jobId || !jobIds.has(jobId) || BigInt(message.offset) < watermarks.get(key)!) { foreignSkipped++; continue; }
          try {
            await options.eachBatch({ ...payload, batch: { ...payload.batch, messages: [message] } });
            handled.push(jobId);
          } catch (error) { fatal = error; return; }
        }
      } }) };
    worker = new BackgroundJobWorkerService(store, tasks, companion, runner, permits, recovery, 'worker', async () => adapter as never);
    // Only this consumer hook is invoked: no Nest bootstrap, cleanup timers or broad dispatcher startup.
    await worker.onModuleInit(); await until(async () => joined);
    producer = kafka.producer({ allowAutoTopicCreation: false }); await producer.connect();
    dispatcher = new BackgroundJobDispatcherService(store, async (envelope, key) => {
      expect(jobIds.has(envelope.data.jobId)).toBe(true);
      publishedJobIds.add(envelope.data.jobId);
      await producer.send({ topic: envelope.event_type, messages: [{ key, value: JSON.stringify(envelope) }] });
    }, undefined, 'api');
    ready = true;
  }, 60_000);

  afterAll(async () => {
    const errors: unknown[] = [];
    const attempt = async (action: () => Promise<unknown>) => { try { await action(); } catch (error) { errors.push(error); } };
    await attempt(async () => worker?.onModuleDestroy());
    await attempt(async () => producer?.disconnect());
    await attempt(async () => consumer?.disconnect());
    if (admin) {
      if (commits.length) await attempt(async () => {
        const offsets = await admin.fetchOffsets({ groupId, topics: [...new Set(commits.map(commit => commit.topic))] });
        for (const commit of commits) {
          const persisted = offsets.find((topic: any) => topic.topic === commit.topic)?.partitions
            .find((partition: any) => partition.partition === commit.partition);
          expect(BigInt(persisted.offset)).toBeGreaterThanOrEqual(BigInt(commit.offset));
        }
      });
      if (consumer) await attempt(async () => admin.deleteGroups([groupId]));
      await attempt(async () => admin.disconnect());
    }
    if (db) {
      for (const permit of permitMembers) await attempt(async () => new RedisBackgroundWorkerPermitStore().release(permit));
      await attempt(async () => db.$transaction(async tx => {
        const rows = await tx.aiAgentJobOutbox.findMany({ where: { id: { in: [...jobIds] } } });
        expect(rows.every(row => owned.has((row.job as any).targetId))).toBe(true);
        // Canonical Kafka retains messages: keep terminal metadata so later production consumers ACK without executing.
        await tx.aiAgentJobOutbox.updateMany({ where: { id: { in: [...publishedJobIds] }, deliveryState: { not: 'COMPLETE' } },
          data: { deliveryState: 'COMPLETE', boundLeaseToken: null, boundWriterGeneration: null, claimToken: null,
            lockedUntil: null, lastErrorCode: 'SYNTHETIC_ACCEPTANCE_CLEANUP' } });
        await tx.learningOperatorUsageAttempt.deleteMany({ where: { taskId: { in: [...owned] } } });
        await tx.learningOperatorOperation.deleteMany({ where: { id: { in: [...owned] }, ownerId } });
        await tx.aiAgentJobOutbox.deleteMany({ where: { id: { in: [...jobIds].filter(id => !publishedJobIds.has(id)) } } });
        await tx.learningCompanionTurn.deleteMany({ where: { id: { in: [...owned] }, ownerId } });
        await tx.learningCompanionConversation.deleteMany({ where: { id: { in: [...owned] }, ownerId } });
        await tx.learningOperatorTask.deleteMany({ where: { id: { in: [...owned] }, ownerId } });
      }));
      if (baseline) await attempt(async () => expect(await hashes()).toEqual(baseline));
      await attempt(async () => expect(outboundCalls).toBe(0));
      if (ready) await attempt(async () => expect(await getCacheClient()!.exists(permitKey)).toBe(0));
      console.info(JSON.stringify({ event: 'POSTFIX_RUNTIME_CLEANUP', runId, fixtureIds: [...owned], jobIds: [...jobIds],
        retainedTerminalOutboxIds: [...publishedJobIds],
        kafkaHandled: handled.length, commits: commits.length, foreignSkipped, outboundCalls,
        scriptedCompanionCalls: generated.mock.calls.length, scriptedOperatorCalls: decisions.mock.calls.length,
        syntheticOwnerReadbacks: reconcile.mock.calls.length }));
      await attempt(async () => db.$disconnect());
    }
    await attempt(closeCache); vi.unstubAllGlobals();
    if (errors.length) throw errors[0];
  }, 60_000);

  it('admits and completes real Kafka Companion/Operator segments with synthetic provider responses', async () => {
    expect(ready).toBe(true);
    const turn = await fixture('RUN_COMPANION');
    expect(await publish(turn)).toMatchObject({ deliveryState: 'COMPLETE', executionAttempts: 1, boundLeaseToken: null });
    expect(await db.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.id } })).toMatchObject({ status: 'COMPLETED' });
    const task = await fixture('RUN_OPERATOR');
    expect(await publish(task)).toMatchObject({ deliveryState: 'COMPLETE', executionAttempts: 1 });
    expect(await db.learningOperatorTask.findUniqueOrThrow({ where: { id: task.id } })).toMatchObject({ status: 'WAITING_INPUT' });
    expect(searchSkills).toHaveBeenCalled();
    expect(decisions).toHaveBeenCalledOnce();
    expect(commits.length).toBe(2);
  }, 60_000);

  it('preserves UNKNOWN and exhaustion on actual worker execution without redispatch', async () => {
    const turn = await fixture('RUN_COMPANION'); syntheticFailures.add(turn.id);
    expect(await publish(turn)).toMatchObject({ deliveryState: 'COMPLETE', lastErrorCode: 'UNKNOWN_OUTCOME' });
    expect(await db.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.id } }))
      .toMatchObject({ status: 'UNKNOWN', dispatchState: 'SENT' });
    const exhausted = await fixture('RUN_COMPANION');
    const lease = await companion.claim(exhausted.id, exhausted.job);
    expect(lease).not.toBeNull();
    await store.learningCompanionTurn.update({ where: { id: exhausted.id }, data: { dispatchState: 'SENT', usageJournal: { phase: 'SENT' } } });
    await store.aiAgentJobOutbox.update({ where: { id: exhausted.job.jobId }, data: { executionAttempts: 3 } });
    expect(await companion.startBackgroundExecution(lease!, exhausted.job)).toEqual({ started: false, exhausted: true });
    expect(await db.learningCompanionTurn.findUniqueOrThrow({ where: { id: exhausted.id } })).toMatchObject({ status: 'UNKNOWN' });
    expect(await db.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: exhausted.job.jobId } }))
      .toMatchObject({ deliveryState: 'COMPLETE', executionAttempts: 3 });
    const task = await fixture('RUN_OPERATOR'); syntheticFailures.add(task.id);
    expect(await publish(task)).toMatchObject({ deliveryState: 'COMPLETE', lastErrorCode: 'UNKNOWN_OUTCOME' });
    expect(await db.learningOperatorTask.findUniqueOrThrow({ where: { id: task.id } })).toMatchObject({ status: 'UNKNOWN' });
    const exhaustedTask = await fixture('RUN_OPERATOR');
    const taskLease = await tasks.claim(exhaustedTask.id, exhaustedTask.job); expect(taskLease).not.toBeNull();
    await store.learningOperatorTask.update({ where: { id: exhaustedTask.id }, data: { checkpoint: { pendingAiRequestId: randomUUID() } } });
    await store.aiAgentJobOutbox.update({ where: { id: exhaustedTask.job.jobId }, data: { executionAttempts: 3 } });
    expect(await tasks.startBackgroundExecution(taskLease!, exhaustedTask.job)).toEqual({ started: false, exhausted: true });
    expect(await db.learningOperatorTask.findUniqueOrThrow({ where: { id: exhaustedTask.id } })).toMatchObject({ status: 'UNKNOWN' });
    expect(await db.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: exhaustedTask.job.jobId } }))
      .toMatchObject({ deliveryState: 'COMPLETE', executionAttempts: 3 });
  }, 60_000);

  it('recovers real stale cross-claims without losing checkpoint or leaving CLAIMED', async () => {
    const turn = await fixture('RUN_COMPANION');
    const lease = await companion.claim(turn.id, turn.job); expect(lease).not.toBeNull();
    const checkpoint = { observations: [{ capability: 'search_public_roadmaps' }] };
    await store.learningCompanionTurn.update({ where: { id: turn.id }, data: { dispatchState: 'SENT',
      usageJournal: { phase: 'SENT', requestId: deriveCompanionCapabilityRequestId(ownerId, turn.id) },
      result: { readCheckpoint: checkpoint }, leaseUntil: new Date(Date.now() - 1000) } });
    const task = await fixture('RUN_OPERATOR');
    const operatorLease = await tasks.claim(task.id, task.job); expect(operatorLease).not.toBeNull();
    expect(await recovery.sweepStaleBindings()).toMatchObject({ completed: 1 });
    expect(await db.learningCompanionTurn.findUniqueOrThrow({ where: { id: turn.id } }))
      .toMatchObject({ status: 'UNKNOWN', result: { readCheckpoint: checkpoint }, leaseToken: lease!.leaseToken + 1 });
    expect(await db.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: turn.job.jobId } })).toMatchObject({ deliveryState: 'COMPLETE' });
    await tasks.updateLease(operatorLease!, { status: 'WAITING_INPUT' }, true);
    expect(await (worker as any).completeClaim(task.job, operatorLease!)).toBe(true);
  }, 60_000);

  it('rejects stale revision/generation/profile/lease against actual persisted fixtures', async () => {
    const task = await fixture('RUN_OPERATOR');
    for (const patch of [{ targetRevision: 2 }, { writerGeneration: generation + 1 }, { profileVersion: 'foreign-profile' }, { targetId: randomUUID() }]) {
      expect(await tasks.claim(task.id, { ...task.job, ...patch })).toBeNull();
    }
    const lease = await tasks.claim(task.id, task.job); expect(lease).not.toBeNull();
    await expect(tasks.updateLease({ ...lease!, leaseToken: lease!.leaseToken + 1 }, { status: 'COMPLETED' }, true)).rejects.toThrow();
    expect(await db.learningOperatorTask.findUniqueOrThrow({ where: { id: task.id } })).toMatchObject({ status: 'RUNNING', leaseToken: lease!.leaseToken });
    await tasks.updateLease(lease!, { status: 'WAITING_INPUT' }, true);
    expect(await (worker as any).completeClaim(task.job, lease!)).toBe(true);
  }, 60_000);

  it('resumes only the original COMMITTED receipt/readback after stale release and exhaustion', async () => {
    const task = await fixture('RUN_OPERATOR');
    const lease = await tasks.claim(task.id, task.job); expect(lease).not.toBeNull();
    const operationId = randomUUID(); owned.add(operationId);
    const planId = randomUUID(); const commandId = randomUUID(); const proofLocator = 'a'.repeat(64);
    const ack = { planId, commandId, revision: 1, replayed: false, ownerEpoch: 1, proofLocator };
    await store.learningOperatorOperation.create({ data: { id: operationId, taskId: task.id, ownerId, proposalRevision: 1,
      kind: 'GOAL_TO_SKILLS', commandId, planId, status: 'COMMITTED', receiptKey: proofLocator, proof: ack, grantFence: 1,
      recipeHash: proofLocator, effectiveHash: proofLocator, sourceFingerprint: proofLocator,
      documentHash: proofLocator, initStateHash: proofLocator } });
    await store.learningOperatorTask.update({ where: { id: task.id }, data: { currentOperationId: operationId,
      status: 'VERIFYING', outcome: { status: 'APPLIED_UNVERIFIED', planId }, leaseUntil: new Date(Date.now() - 1000) } });
    await store.aiAgentJobOutbox.update({ where: { id: task.job.jobId }, data: { executionAttempts: 3 } });
    const decoy = await fixture('RUN_OPERATOR');
    await store.aiAgentJobOutbox.update({ where: { id: decoy.job.jobId }, data: {
      deliveryState: 'RETRY_WAIT', nextAttemptAt: new Date(Date.now() + 60_000) } });
    const decoyDelivery = JSON.stringify({ event_id: `${decoy.job.jobId}:${decoy.job.deliveryRevision}`,
      event_type: AI_BACKGROUND_TOPICS.retry, schema_version: 1, timestamp: new Date().toISOString(),
      trace_id: runId, correlation_id: decoy.id, data: decoy.job });
    const callsBeforeFutureRetry = decisions.mock.calls.length;
    expect(await worker.handle(decoyDelivery, { topic: AI_BACKGROUND_TOPICS.retry, partition: 0, offset: '0' })).toBe('ACK');
    expect(decisions).toHaveBeenCalledTimes(callsBeforeFutureRetry);
    expect(await db.learningOperatorTask.findUniqueOrThrow({ where: { id: decoy.id } }))
      .toMatchObject({ status: 'QUEUED', leaseToken: 0, workerSlot: null });
    expect(await recovery.sweepStaleBindings()).toMatchObject({ requeued: 1 });
    expect(await db.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: task.job.jobId } }))
      .toMatchObject({ deliveryState: 'RETRY_WAIT', executionAttempts: 3, lastErrorCode: 'OWNER_COMMITTED_REQUIRES_READBACK' });
    await store.aiAgentJobOutbox.update({ where: { id: task.job.jobId }, data: { nextAttemptAt: new Date() } });
    reconcile.mockImplementationOnce(async (actor: any, taskId: string, opId: string) => {
      expect([actor.userId, taskId, opId]).toEqual([ownerId, task.id, operationId]);
      return { receipt: { status: 'COMMITTED', commandId, ownerEpoch: 1, proofLocator, ack },
        readback: { kind: 'COMPLETE', reason: 'OWNER_READBACK_VERIFIED', planId, committedRevision: 1, currentRevision: 1 } };
    });
    const before = decisions.mock.calls.length;
    await dispatcher.dispatchDue(new Date(), 1);
    await until(async () => handled.includes(task.job.jobId));
    expect(await db.learningOperatorTask.findUniqueOrThrow({ where: { id: task.id } }))
      .toMatchObject({ status: 'COMPLETED', currentOperationId: operationId });
    expect(await db.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: task.job.jobId } }))
      .toMatchObject({ deliveryState: 'COMPLETE', executionAttempts: 3 });
    expect(await db.learningOperatorOperation.findUniqueOrThrow({ where: { id: operationId } }))
      .toMatchObject({ status: 'COMMITTED', commandId, receiptKey: proofLocator, proof: ack });
    expect(reconcile).toHaveBeenCalledOnce(); expect(decisions.mock.calls.length).toBe(before);
    await store.aiAgentJobOutbox.update({ where: { id: decoy.job.jobId }, data: { nextAttemptAt: new Date() } });
    await publish(decoy);
  }, 60_000);
});
