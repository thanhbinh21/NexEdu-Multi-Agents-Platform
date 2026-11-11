import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deriveAgentTaskId } from '@lms/nestjs-common';
import { loadAiPolicy } from '../../src/agent-core/policies/ai-policy.js';
import { PrismaService } from '../../src/infrastructure/prisma/prisma.service.js';
import { RemoteOwnerClient } from '../../src/integrations/learning/remote-owner.client.js';
import { ownerReconcileDedupeKey } from '../../src/learning-operator/jobs/agent-job-outbox.js';
import { operatorAdmissionLock } from '../../src/learning-operator/operator-task.service.js';
import type { OwnerExecuteV2Request, OwnerReceiptResult } from '@lms/types';

const require = createRequire(import.meta.url);
const { loadDevelopmentIdentityEnv } = require('../../../../scripts/lib/development-identities.cjs') as {
  loadDevelopmentIdentityEnv: () => void;
};
loadDevelopmentIdentityEnv();

const enabled = process.env.RUN_PROCESS_TESTS === 'true' && process.env.RUN_DATABASE_TESTS === 'true';
const gateway = process.env.GATEWAY_URL || process.env.KONG_BASE_URL || 'http://localhost:8000';
const tsxCli = require.resolve('tsx/cli');
const workerPath = fileURLToPath(new URL('./fixtures/owner-recovery.worker.ts', import.meta.url));
const prisma = new PrismaService();

type Envelope<T> = { success: boolean; code?: number | string; data: T; trace_id?: string };
type ApiTask = { taskId: string; status: string; revision: number; proposal?: {
  operationId: string; revision: number; recipeHash: string; effectiveHash: string;
  commandId: string; append?: { planId: string; skillRoadmapId: string; revision: number };
}; outcome?: { kind?: string; reason?: string } };
type WorkerStage = { stage: string; taskId?: string; operationId?: string };

async function responseData<T>(response: Response, expected: number): Promise<T> {
  const envelope = await response.json() as Envelope<T> & { data?: { reason?: unknown } };
  if (response.status !== expected || envelope.success !== true) {
    const reason = typeof envelope.data?.reason === 'string' && /^[A-Z_]{2,40}$/u.test(envelope.data.reason)
      ? envelope.data.reason : 'UNEXPECTED_RESPONSE';
    const code = typeof envelope.code === 'number' && Number.isSafeInteger(envelope.code) ? String(envelope.code)
      : typeof envelope.code === 'string' && /^[A-Z0-9_]{2,40}$/u.test(envelope.code) ? envelope.code : 'NO_CODE';
    const dataKeys = typeof envelope.data === 'object' && envelope.data !== null
      ? Object.keys(envelope.data).filter(key => /^[A-Za-z][A-Za-z0-9_]{0,39}$/u.test(key)).sort().join('+') || 'EMPTY' : 'NON_OBJECT';
    throw new Error(`HTTP_${response.status}_${reason}_API_${code}_DATA_${dataKeys}`);
  }
  return envelope.data;
}

function userHeaders(token: string) {
  return { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
}

function filteredWorkerEnv(): NodeJS.ProcessEnv {
  const names = ['PATH', 'Path', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'APPDATA', 'LOCALAPPDATA', 'NODE_ENV',
    'DATABASE_URL_AI', 'DIRECT_URL_AI', 'LEARNING_SERVICE_URL', 'INTERNAL_SERVICE_SECRET', 'SERVICE_CLIENT_AUTH_KEYS',
    'NEXEDU_OPERATOR_ENABLED', 'NEXEDU_OPERATOR_ALLOW_APPLY', 'NEXEDU_OPERATOR_APPROVED_POLICY',
    'NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED', 'NEXEDU_OPERATOR_ALLOWED_ACTORS', 'NEXEDU_OPERATOR_MAX_CALLS',
    'NEXEDU_OPERATOR_MAX_TOOLS', 'NEXEDU_OPERATOR_MAX_ACTIVE_MS', 'NEXEDU_OPERATOR_MAX_SLOTS'];
  const env: NodeJS.ProcessEnv = {};
  for (const name of names) if (process.env[name]) env[name] = process.env[name];
  env.RUN_PROCESS_TESTS = 'true';
  env.RUN_DATABASE_TESTS = 'true';
  return env;
}

function startWorker(input: Record<string, unknown>) {
  const child = spawn(process.execPath, [tsxCli, workerPath, JSON.stringify(input)], {
    cwd: process.cwd(), env: filteredWorkerEnv(), stdio: ['ignore', 'ignore', 'ignore', 'ipc'], windowsHide: true,
  });
  const stages: WorkerStage[] = [];
  child.on('message', value => {
    if (typeof value === 'object' && value !== null && typeof (value as WorkerStage).stage === 'string') {
      stages.push(value as WorkerStage);
    }
  });
  return { child, stages };
}

function waitForStage(child: ChildProcess, stages: WorkerStage[], stage: string, timeoutMs = 20_000): Promise<WorkerStage> {
  return new Promise((resolve, reject) => {
    const existing = stages.find(item => item.stage === stage);
    if (existing) { resolve(existing); return; }
    const timer = setTimeout(() => { cleanup(); child.kill(); reject(new Error(`WORKER_STAGE_TIMEOUT_${stage}`)); }, timeoutMs);
    const check = (value: unknown) => {
      if (typeof value === 'object' && value !== null && (value as WorkerStage).stage === stage) {
        cleanup(); resolve(value as WorkerStage);
      }
    };
    const closed = (code: number | null) => { cleanup(); reject(new Error(`WORKER_EXIT_BEFORE_${stage}_${code ?? 'SIGNAL'}`)); };
    const cleanup = () => { clearTimeout(timer); child.off('message', check); child.off('exit', closed); };
    child.on('message', check);
    child.once('exit', closed);
    for (const value of stages) check(value);
  });
}

function waitForExit(child: ChildProcess, timeoutMs = 20_000): Promise<number | null> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { cleanup(); child.kill(); reject(new Error('WORKER_EXIT_TIMEOUT')); }, timeoutMs);
    const closed = (code: number | null) => { cleanup(); resolve(code); };
    const cleanup = () => { clearTimeout(timer); child.off('exit', closed); };
    child.once('exit', closed);
  });
}

async function fetchTask(token: string, taskId: string): Promise<ApiTask> {
  return responseData(await fetch(`${gateway}/learning/api/learning-operator/tasks/${taskId}`, {
    headers: userHeaders(token),
  }), 200);
}

async function archiveFixturePlan(token: string, planId: string): Promise<void> {
  const current = await responseData<{ id: string; status: string; revision: number }>(await fetch(
    `${gateway}/learning/api/my-roadmaps/${planId}`, { headers: userHeaders(token) }), 200);
  if (current.status !== 'ACTIVE') return;
  await responseData(await fetch(`${gateway}/learning/api/my-roadmaps/${planId}/archive`, {
    method: 'POST', headers: userHeaders(token), body: JSON.stringify({ commandId: randomUUID(), expectedRevision: current.revision }),
  }), 200);
}

async function acquireFixtureLease(taskId: string, ownerId: string) {
  const policy = loadAiPolicy(process.env, true).operator;
  return prisma.$transaction(async tx => {
    await operatorAdmissionLock(tx);
    const [authority] = await tx.$queryRaw<Array<{ generation: number; state: string }>>`
      SELECT generation, state FROM ai_runtime_authorities WHERE id = 'ai' FOR SHARE
    `;
    if (!authority || authority.state !== 'ACTIVE') throw new Error('AI_AUTHORITY_NOT_ACTIVE');
    const [task] = await tx.$queryRaw<Array<{ leaseToken: number; status: string; workerSlot: number | null }>>`
      SELECT "leaseToken", status, "workerSlot" FROM learning_operator_tasks WHERE id = ${taskId} AND "ownerId" = ${ownerId} FOR UPDATE
    `;
    if (!task || task.status !== 'WAITING_CONFIRMATION' || task.workerSlot !== null) throw new Error('FIXTURE_TASK_NOT_WAITING');
    const [busyTasks, busyTurns] = await Promise.all([
      tx.learningOperatorTask.findMany({ where: { writerGeneration: authority.generation, workerSlot: { not: null } }, select: { workerSlot: true } }),
      tx.learningCompanionTurn.findMany({ where: { writerGeneration: authority.generation, workerSlot: { not: null } }, select: { workerSlot: true } }),
    ]);
    const slot = Array.from({ length: policy.maxSlots }, (_, index) => index + 1)
      .find(value => !busyTasks.some(row => row.workerSlot === value) && !busyTurns.some(row => row.workerSlot === value));
    if (!slot) throw new Error('NO_FREE_OPERATOR_SLOT');
    const now = new Date();
    const leaseUntil = new Date(now.getTime() + policy.leaseMs);
    const claimed = await tx.learningOperatorTask.updateMany({ where: { id: taskId, ownerId,
      writerGeneration: authority.generation, leaseToken: task.leaseToken, status: 'WAITING_CONFIRMATION', workerSlot: null },
    data: { workerSlot: slot, leaseToken: { increment: 1 }, segmentStartedAt: now, heartbeatAt: now, leaseUntil } });
    if (claimed.count !== 1) throw new Error('FIXTURE_LEASE_CAS_FAILED');
    return { writerGeneration: authority.generation, workerSlot: slot, leaseUntil: leaseUntil.toISOString() };
  });
}

describe.skipIf(!enabled)('Owner process recovery against approved Development owners', () => {
  let connected = false;
  beforeAll(async () => {
    if (!process.env.E2E_STUDENT_FREE_EMAIL || !process.env.E2E_PASSWORD) throw new Error('STABLE_E2E_STUDENT_NOT_CONFIGURED');
    if (!process.env.DATABASE_URL_AI || !process.env.SERVICE_CLIENT_AUTH_KEYS || !process.env.INTERNAL_SERVICE_SECRET) {
      throw new Error('AI_OWNER_ENV_NOT_CONFIGURED');
    }
    await prisma.$connect();
    connected = true;
  });

  afterAll(async () => { if (connected) await prisma.$disconnect(); });

  it.each(['KILL_BEFORE_ACTIVATE', 'KILL_AFTER_OWNER_ACK', 'FAIL_AI_PERSISTENCE_AFTER_OWNER_ACK', 'STALE_WRITER_PERMIT'] as const)(
    'qualifies the real Owner write window %s', async mode => {
    const login = await responseData<{ accessToken: string; user: { id: string } }>(await fetch(`${gateway}/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: process.env.E2E_STUDENT_FREE_EMAIL, password: process.env.E2E_PASSWORD, rememberMe: false }),
    }), 200);
    const token = login.accessToken;
    const ownerId = login.user.id;
    const capabilities = await responseData<{ enabled: boolean; allowApply: boolean; profileVersion: string; termsVersion: string }>(
      await fetch(`${gateway}/learning/api/learning-operator/capabilities`, { headers: userHeaders(token) }), 200);
    if (!capabilities.enabled || !capabilities.allowApply || !capabilities.profileVersion || !capabilities.termsVersion) {
      throw new Error('OWNER_PROCESS_PROFILE_NOT_ELIGIBLE');
    }

    const runId = randomUUID();
    const title = `G1 process recovery ${runId.slice(0, 8)}`;
    let planId: string | undefined;
    let taskId: string | undefined;
    let operationId: string | undefined;
    let workerChild: ChildProcess | undefined;
    let cleanupSafe = false;
    try {
      const created = await responseData<{ planId: string }>(await fetch(`${gateway}/learning/api/my-roadmaps`, {
        method: 'POST', headers: userHeaders(token), body: JSON.stringify({ commandId: randomUUID(), title, mode: 'BLANK' }),
      }), 201);
      planId = created.planId;
      const plan = await responseData<{ revision: number }>(await fetch(`${gateway}/learning/api/my-roadmaps/${planId}`, {
        headers: userHeaders(token),
      }), 200);
      const input = { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS',
        goal: `G1 owned process fixture ${runId}`, consent: { accepted: true,
          profileVersion: capabilities.profileVersion, termsVersion: capabilities.termsVersion },
        append: { planId, expectedRevision: plan.revision, skillRoadmapId: 'roadmap.docker' } };
      const accepted = await responseData<{ taskId: string }>(await fetch(`${gateway}/learning/api/learning-operator/tasks`, {
        method: 'POST', headers: userHeaders(token), body: JSON.stringify(input),
      }), 202);
      taskId = deriveAgentTaskId(ownerId, input.requestId);
      if (accepted.taskId !== taskId) throw new Error('OWNER_PROCESS_TASK_ID_MISMATCH');
      const collisionResponse = await fetch(`${gateway}/learning/api/learning-operator/tasks`, {
        method: 'POST', headers: userHeaders(token), body: JSON.stringify({ ...input, goal: `${input.goal} changed` }),
      });
      const collision = await collisionResponse.json() as { success: boolean; code: number };
      expect(collisionResponse.status).toBe(409);
      expect(collision).toMatchObject({ success: false, code: 409 });

      let task: ApiTask | undefined;
      const prepareDeadline = Date.now() + 60_000;
      while (Date.now() < prepareDeadline) {
        task = await fetchTask(token, taskId);
        if (task.status === 'WAITING_CONFIRMATION') break;
        if (['FAILED', 'PARTIAL', 'UNKNOWN', 'CANCELLED'].includes(task.status)) throw new Error(`OWNER_PROCESS_PREPARE_${task.status}`);
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      if (!task || task.status !== 'WAITING_CONFIRMATION' || !task.proposal?.append
        || task.proposal.append.planId !== planId || task.proposal.append.skillRoadmapId !== 'roadmap.docker') {
        throw new Error('OWNER_PROCESS_PREPARE_TIMEOUT');
      }
      operationId = task.proposal.operationId;
      const leaseIdentity = await acquireFixtureLease(taskId, ownerId);
      const requestId = randomUUID();
      const confirmBody = { requestId, expectedTaskRevision: task.revision, operationId,
        proposalRevision: task.proposal.revision, recipeHash: task.proposal.recipeHash, effectiveHash: task.proposal.effectiveHash };
      const confirmUrl = `${gateway}/learning/api/learning-operator/tasks/${taskId}/confirm`;
      await responseData(await fetch(confirmUrl, {
        method: 'POST', headers: userHeaders(token), body: JSON.stringify(confirmBody),
      }), 202);
      const taskRow = await prisma.learningOperatorTask.findFirst({ where: { id: taskId, ownerId } });
      if (!taskRow || taskRow.status !== 'APPLY_QUEUED' || taskRow.workerSlot !== leaseIdentity.workerSlot
        || taskRow.writerGeneration === null || !taskRow.leaseUntil || !taskRow.segmentStartedAt) {
        throw new Error('OWNER_PROCESS_LEASE_NOT_RETAINED');
      }
      if (mode === 'STALE_WRITER_PERMIT') {
        const operation = await prisma.learningOperatorOperation.findFirst({ where: { id: operationId, taskId, ownerId } });
        if (!operation) throw new Error('OWNER_PROCESS_OPERATION_MISSING');
        const controls = taskRow.controls as { ownerControlEpoch?: unknown };
        if (!Number.isSafeInteger(controls.ownerControlEpoch)) throw new Error('OWNER_PROCESS_CONTROL_EPOCH_MISSING');
        const owner = new RemoteOwnerClient();
        const stalePermitId = randomUUID();
        const stalePermit = await owner.activateWriter({ taskId, requestId: randomUUID(),
          writerGeneration: taskRow.writerGeneration, leaseToken: taskRow.leaseToken, permitId: stalePermitId,
          leaseExpiresAt: taskRow.leaseUntil.toISOString() }, { traceId: runId });
        expect(stalePermit).toMatchObject({ status: 'ACTIVE', taskId, leaseToken: taskRow.leaseToken, permitId: stalePermitId });

        const nextLeaseToken = await prisma.$transaction(async tx => {
          await operatorAdmissionLock(tx);
          const now = new Date();
          const nextLeaseUntil = new Date(now.getTime() + loadAiPolicy(process.env, true).operator.leaseMs);
          const changed = await tx.learningOperatorTask.updateMany({ where: { id: taskId, ownerId,
            status: 'APPLY_QUEUED', currentOperationId: operationId, writerGeneration: taskRow.writerGeneration,
            workerSlot: leaseIdentity.workerSlot, leaseToken: taskRow.leaseToken, leaseUntil: { gt: now } },
          data: { leaseToken: { increment: 1 }, leaseUntil: nextLeaseUntil, heartbeatAt: now } });
          if (changed.count !== 1) throw new Error('OWNER_PROCESS_STALE_LEASE_CAS_FAILED');
          const current = await tx.learningOperatorTask.findFirst({ where: { id: taskId, ownerId }, select: { leaseToken: true } });
          if (!current) throw new Error('OWNER_PROCESS_STALE_LEASE_NOT_FOUND');
          return current.leaseToken;
        });
        const currentTask = await prisma.learningOperatorTask.findFirst({ where: { id: taskId, ownerId } });
        if (!currentTask?.leaseUntil) throw new Error('OWNER_PROCESS_CURRENT_LEASE_NOT_FOUND');
        const currentPermitId = randomUUID();
        const currentPermit = await owner.activateWriter({ taskId, requestId: randomUUID(),
          writerGeneration: taskRow.writerGeneration, leaseToken: nextLeaseToken, permitId: currentPermitId,
          leaseExpiresAt: currentTask.leaseUntil.toISOString() }, { traceId: runId });
        expect(currentPermit).toMatchObject({ status: 'ACTIVE', taskId, leaseToken: nextLeaseToken, permitId: currentPermitId });

        const controlsEpoch = Number(controls.ownerControlEpoch);
        const staleRequest: OwnerExecuteV2Request = { taskId, commandId: operation.commandId, operationId,
          proposalRevision: operation.proposalRevision, recipeHash: operation.recipeHash, effectiveHash: operation.effectiveHash,
          controlEpoch: controlsEpoch, writerPermit: { taskId, writerGeneration: stalePermit.writerGeneration,
            leaseToken: stalePermit.leaseToken, permitId: stalePermit.permitId, expiresAt: stalePermit.expiresAt } };
        await expect(owner.execute(staleRequest, { traceId: runId })).rejects.toMatchObject({ code: 'STALE_TASK', status: 409 });
        const receipt = await owner.receipt(taskId, operation.commandId, { traceId: runId }) as OwnerReceiptResult;
        const readback = await owner.readback({ traceId: runId }, taskId, operation.commandId);
        expect(receipt.status).not.toBe('COMMITTED');
        expect(readback.kind).not.toBe('COMPLETE');

        await responseData(await fetch(`${gateway}/learning/api/learning-operator/tasks/${taskId}/cancel`, {
          method: 'POST', headers: userHeaders(token), body: JSON.stringify({ requestId: randomUUID(), expectedTaskRevision: taskRow.taskRevision }),
        }), 202);
        await expect.poll(async () => (await fetchTask(token, taskId)).status, { timeout: 30_000 }).toBe('CANCELLED');
        const afterCancel = await owner.receipt(taskId, operation.commandId, { traceId: runId }) as OwnerReceiptResult;
        expect(afterCancel.status).not.toBe('COMMITTED');
        cleanupSafe = true;
        process.stdout.write(`${JSON.stringify({ evidence: 'G1_OWNER_STALE_WRITER_REJECTED', runId, taskId, operationId, planId,
          staleLeaseToken: taskRow.leaseToken, currentLeaseToken: nextLeaseToken, receipt: receipt.status, readback: readback.kind,
          task: 'CANCELLED', effect: 'NONE' })}\n`);
        return;
      }
      const actor = { userId: ownerId, userRole: 'learner', traceId: runId };
      const lease = { taskId, ownerId, leaseToken: taskRow.leaseToken, workerSlot: leaseIdentity.workerSlot,
        writerGeneration: taskRow.writerGeneration, executionMode: taskRow.executionMode, traceId: runId };
      const executeWorker = startWorker({ mode, actor, taskId, operationId, lease });
      workerChild = executeWorker.child;
      const beforeDispatch = mode === 'KILL_BEFORE_ACTIVATE';
      const stage = await waitForStage(executeWorker.child, executeWorker.stages,
        beforeDispatch ? 'OUTBOX_DURABLE_BEFORE_ACTIVATE' : 'OWNER_ACK_BEFORE_AI_PERSISTENCE');
      if (stage.taskId !== taskId || stage.operationId !== operationId) throw new Error('OWNER_PROCESS_STAGE_MISMATCH');

      const operation = await prisma.learningOperatorOperation.findFirst({ where: { id: operationId, taskId, ownerId } });
      if (!operation) throw new Error('OWNER_PROCESS_OPERATION_MISSING');
      const owner = new RemoteOwnerClient();
      const receipt = await owner.receipt(taskId, operation.commandId, { traceId: runId }) as OwnerReceiptResult;
      const readback = await owner.readback({ traceId: runId }, taskId, operation.commandId);
      if (beforeDispatch) {
        expect(receipt.status).not.toBe('COMMITTED');
        expect(readback.kind).not.toBe('COMPLETE');
      } else {
        expect(receipt.status).toBe('COMMITTED');
        expect(readback).toMatchObject({ kind: 'COMPLETE', planId });
      }
      expect(operation.status).toBe('APPLYING');
      expect(taskRow.recoveryRevision).toBeGreaterThan(0);

      if (mode !== 'FAIL_AI_PERSISTENCE_AFTER_OWNER_ACK') {
        executeWorker.child.kill();
        expect(await waitForExit(executeWorker.child)).toBeNull();
      } else {
        executeWorker.child.send?.({ continue: true });
        expect(await waitForExit(executeWorker.child)).toBe(1);
        const failedOperation = await prisma.learningOperatorOperation.findFirst({ where: { id: operationId, taskId, ownerId } });
        expect(failedOperation?.status).toBe('UNKNOWN');
      }

      const currentTask = await prisma.learningOperatorTask.findFirst({ where: { id: taskId, ownerId },
        select: { currentOperationId: true, recoveryRevision: true } });
      if (!currentTask || currentTask.currentOperationId !== operationId) throw new Error('OWNER_PROCESS_RECOVERY_TARGET_CHANGED');
      const outbox = await prisma.aiAgentJobOutbox.findUnique({
        where: { dedupeKey: ownerReconcileDedupeKey(taskId, operationId, currentTask.recoveryRevision) },
      });
      if (!outbox) throw new Error('OWNER_PROCESS_OUTBOX_MISSING');
      let recoveredOutbox = outbox;
      const recoveryDeadline = Date.now() + 60_000;
      while (recoveredOutbox.status !== 'COMPLETED' && recoveredOutbox.status !== 'FAILED' && Date.now() < recoveryDeadline) {
        await new Promise(resolve => setTimeout(resolve, 500));
        recoveredOutbox = await prisma.aiAgentJobOutbox.findUniqueOrThrow({ where: { id: outbox.id } });
      }
      const failureCode = typeof recoveredOutbox.lastErrorCode === 'string'
        && /^[A-Z0-9_]{2,40}$/u.test(recoveredOutbox.lastErrorCode) ? recoveredOutbox.lastErrorCode : 'NO_CODE';
      if (recoveredOutbox.status !== 'COMPLETED') throw new Error(`OWNER_PROCESS_RECONCILIATION_${recoveredOutbox.status}_${failureCode}`);

      const recoveredTask = await prisma.learningOperatorTask.findFirst({ where: { id: taskId, ownerId } });
      const recoveredOperation = await prisma.learningOperatorOperation.findFirst({ where: { id: operationId, taskId, ownerId } });
      expect(recoveredOutbox?.status).toBe('COMPLETED');
      if (beforeDispatch) {
        expect(recoveredTask?.status).toBe('PARTIAL');
        expect(recoveredTask?.outcome).toMatchObject({ kind: 'NO_EFFECT_FENCED' });
        expect(recoveredOperation?.status).toBe('CONFIRMED');
        const partial = await fetchTask(token, taskId);
        expect(partial).toMatchObject({ status: 'PARTIAL', outcome: { reason: 'NO_EFFECT_FENCED' } });
      } else {
        const after = await responseData<{ revision: number; status: string }>(await fetch(`${gateway}/learning/api/my-roadmaps/${planId}`, {
          headers: userHeaders(token),
        }), 200);
        expect(recoveredTask?.status).toBe('COMPLETED');
        expect(recoveredOperation?.status).toBe('COMMITTED');
        expect(recoveredOperation?.receiptKey).toBe(receipt.status === 'COMMITTED' ? receipt.proofLocator : undefined);
        expect(after.revision).toBe(readback.kind === 'COMPLETE' ? readback.currentRevision : -1);
        expect(after.status).toBe('ACTIVE');
      }
      cleanupSafe = true;
      process.stdout.write(`${JSON.stringify({ evidence: `G1_OWNER_PROCESS_${mode}_RECOVERED`, runId,
        taskId, operationId, planId, receipt: receipt.status, readback: readback.kind,
        task: recoveredTask.status, operation: recoveredOperation.status, outbox: recoveredOutbox.status })}\n`);
    } finally {
      if (workerChild && workerChild.exitCode === null && workerChild.signalCode === null) {
        workerChild.kill();
        try { await waitForExit(workerChild); }
        catch {
          cleanupSafe = false;
          process.stdout.write(`${JSON.stringify({ evidence: 'G1_OWNER_PROCESS_WORKER_CLEANUP_FAILED', runId,
            taskId: taskId ?? null, operationId: operationId ?? null, planId: planId ?? null })}\n`);
        }
      }
      if (planId && cleanupSafe) await archiveFixturePlan(token, planId);
      else if (planId) process.stdout.write(`${JSON.stringify({ evidence: 'G1_OWNER_PROCESS_FIXTURE_RETAINED', runId,
        taskId: taskId ?? null, operationId: operationId ?? null, planId, reason: 'RECOVERY_NOT_VERIFIED' })}\n`);
    }
  }, 150_000);
});
