import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Prisma } from '../../generated/prisma/index.js';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { LIVE_OPERATOR_STATUSES, operatorAdmissionLock } from '../operator-task.service.js';
import { applyLocalEnvDefaults } from '../../process-role.js';

export type BackgroundTransportActivationInput = { expectedGeneration: number; apply: boolean };
export type BackgroundTransportBootstrapInput = { expectedGeneration: number; apply: boolean; databaseUrl?: string };
export type BackgroundTransportPauseInput = { expectedGeneration: number; apply: boolean };
export type BackgroundTransportRestoreInput = { expectedGeneration: number; apply: boolean };

function assertLocalAiDatabaseUrl(databaseUrl?: string): void {
  if (process.env.NODE_ENV === 'production') throw new Error('LOCAL_TARGET_REQUIRED');
  const raw = databaseUrl?.trim();
  if (!raw) throw new Error('LOCAL_TARGET_REQUIRED');
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('LOCAL_TARGET_REQUIRED');
  }
  const dbName = parsed.pathname.replace(/^\//u, '');
  const schema = parsed.searchParams.get('schema')?.trim() || 'public';
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)
    || !['127.0.0.1', 'localhost'].includes(parsed.hostname)
    || dbName !== 'nexedu_ai'
    || schema !== 'public') {
    throw new Error('LOCAL_TARGET_REQUIRED');
  }
}

export async function pauseAiBackgroundTransport(prisma: PrismaService, input: BackgroundTransportPauseInput) {
  if (!Number.isSafeInteger(input.expectedGeneration) || input.expectedGeneration < 1) throw new Error('INVALID_ACTIVATION_GENERATION');
  return prisma.$transaction(async tx => {
    const [authority] = input.apply
      ? await tx.$queryRaw<Array<{ state: string; generation: number; lane: string }>>`
        SELECT state, generation, background_transport_lane AS lane
        FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE
      `
      : await tx.$queryRaw<Array<{ state: string; generation: number; lane: string }>>`
        SELECT state, generation, background_transport_lane AS lane
        FROM ai_runtime_authorities WHERE id = 'ai'
      `;
    if (input.apply) await operatorAdmissionLock(tx, { authorityAlreadyLocked: true });
    if (authority?.state !== 'ACTIVE' || authority.generation !== input.expectedGeneration || authority.lane !== 'KAFKA') {
      return { ready: false, paused: false, reason: 'AUTHORITY_NOT_READY' };
    }
    if (!input.apply) return { ready: true, paused: false, generation: input.expectedGeneration };
    const changed = await tx.aiRuntimeAuthority.updateMany({ where: { id: 'ai', state: 'ACTIVE',
      generation: input.expectedGeneration, backgroundTransportLane: 'KAFKA' }, data: { state: 'FROZEN' } });
    if (changed.count !== 1) return { ready: false, paused: false, reason: 'AUTHORITY_CHANGED' };
    return { ready: true, paused: true, generation: input.expectedGeneration };
  }, { timeout: 15_000 });
}

export async function activateAiBackgroundTransport(prisma: PrismaService, input: BackgroundTransportActivationInput) {
  if (!Number.isSafeInteger(input.expectedGeneration) || input.expectedGeneration < 1) throw new Error('INVALID_ACTIVATION_GENERATION');
  return prisma.$transaction(async tx => {
    const now = new Date();
    const [authority] = input.apply
      ? await tx.$queryRaw<Array<{ state: string; generation: number; lane: string }>>`
        SELECT state, generation, background_transport_lane AS lane
        FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE
      `
      : await tx.$queryRaw<Array<{ state: string; generation: number; lane: string }>>`
        SELECT state, generation, background_transport_lane AS lane
        FROM ai_runtime_authorities WHERE id = 'ai'
      `;
    if (input.apply) await operatorAdmissionLock(tx, { authorityAlreadyLocked: true });
    if (authority?.state !== 'ACTIVE' || authority.generation !== input.expectedGeneration
      || authority.lane !== 'DATABASE') return { ready: false, activated: false, reason: 'AUTHORITY_NOT_READY' };

    const [task, turn, staleTask, staleTurn, legacyTask, legacyTurn, attempt, operation, unresolvedCommit] = await Promise.all([
      tx.learningOperatorTask.findFirst({ where: { workerSlot: { not: null } }, select: { id: true } }),
      tx.learningCompanionTurn.findFirst({ where: { OR: [{ workerSlot: { not: null } }, { dispatchState: 'UNKNOWN' }] }, select: { id: true } }),
      tx.learningOperatorTask.findFirst({ where: { backgroundRevision: { gt: 0 }, writerGeneration: { not: input.expectedGeneration }, status: { in: ['QUEUED', 'RUNNING', 'APPLY_QUEUED', 'VERIFYING'] } }, select: { id: true } }),
      tx.learningCompanionTurn.findFirst({ where: { backgroundRevision: { gt: 0 }, writerGeneration: { not: input.expectedGeneration }, status: { in: ['QUEUED', 'RUNNING'] } }, select: { id: true } }),
      tx.learningOperatorTask.findFirst({ where: { backgroundRevision: 0, status: { in: ['QUEUED', 'RUNNING', 'APPLY_QUEUED', 'VERIFYING'] }, OR: [
        { status: { not: 'QUEUED' } },
        { workerSlot: { not: null } }, { leaseUntil: { not: null } }, { currentOperationId: { not: null } },
        { outcome: { not: Prisma.DbNull } }, { expiresAt: { lte: now } }, { workingExpiresAt: { lte: now } }, { attempts: { some: {} } },
        { checkpoint: { path: ['pendingAiRequestId'], not: Prisma.DbNull } },
        { checkpoint: { path: ['pendingOwnerPrepare'], not: Prisma.DbNull } },
      ] }, select: { id: true } }),
      tx.learningCompanionTurn.findFirst({ where: { backgroundRevision: 0, status: 'QUEUED', OR: [
        { workerSlot: { not: null } }, { leaseUntil: { not: null } }, { dispatchState: { not: 'NOT_SENT' } },
        { usageJournal: { not: Prisma.DbNull } }, { payloadExpiresAt: { lte: now } },
        { conversation: { is: { status: { not: 'ACTIVE' } } } }, { conversation: { is: { payloadExpiresAt: { lte: now } } } },
      ] }, select: { id: true } }),
      tx.learningOperatorUsageAttempt.findFirst({ where: { status: { in: ['PENDING', 'UNKNOWN'] } }, select: { id: true } }),
      tx.learningOperatorOperation.findFirst({ where: { status: { in: ['APPLYING', 'UNKNOWN'] } }, select: { id: true } }),
      tx.learningOperatorOperation.findFirst({ where: { status: 'COMMITTED', OR: [
        { readback: { equals: Prisma.DbNull } },
        { readback: { path: ['kind'], equals: 'UNKNOWN' } },
        { readback: { path: ['kind'], equals: 'APPLIED_UNVERIFIED' } },
        { readback: { path: ['kind'], equals: 'INTEGRITY_FAILURE' } },
      ] }, select: { id: true } }),
    ]);
    const blockers = [task && 'OPERATOR_LEASE_ACTIVE', turn && 'COMPANION_LEASE_OR_UNKNOWN',
      staleTask && 'OPERATOR_GENERATION_RECOVERY_REQUIRED', staleTurn && 'COMPANION_GENERATION_RECOVERY_REQUIRED',
      legacyTask && 'LEGACY_OPERATOR_RECONCILIATION_REQUIRED', legacyTurn && 'LEGACY_COMPANION_RECONCILIATION_REQUIRED',
      attempt && 'PROVIDER_ATTEMPT_UNRESOLVED', (operation || unresolvedCommit) && 'OWNER_OPERATION_UNRESOLVED'].filter(Boolean);
    if (blockers.length) return { ready: false, activated: false, reason: 'DRAIN_REQUIRED', blockers };
    if (!input.apply) return { ready: true, activated: false, generation: input.expectedGeneration };

    const changed = await tx.aiRuntimeAuthority.updateMany({ where: { id: 'ai', state: 'ACTIVE',
      generation: input.expectedGeneration, backgroundTransportLane: 'DATABASE' }, data: { backgroundTransportLane: 'KAFKA' } });
    if (changed.count !== 1) throw new Error('BACKGROUND_ACTIVATION_CAS_CONFLICT');
    return { ready: true, activated: true, generation: input.expectedGeneration };
  }, { timeout: 15_000 });
}

export async function restoreAiBackgroundTransport(prisma: PrismaService, input: BackgroundTransportRestoreInput) {
  if (!Number.isSafeInteger(input.expectedGeneration) || input.expectedGeneration < 1) throw new Error('INVALID_ACTIVATION_GENERATION');
  return prisma.$transaction(async tx => {
    const [authority] = input.apply
      ? await tx.$queryRaw<Array<{ state: string; generation: number; lane: string }>>`
        SELECT state, generation, background_transport_lane AS lane
        FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE
      `
      : await tx.$queryRaw<Array<{ state: string; generation: number; lane: string }>>`
        SELECT state, generation, background_transport_lane AS lane
        FROM ai_runtime_authorities WHERE id = 'ai'
      `;
    if (input.apply) await operatorAdmissionLock(tx, { authorityAlreadyLocked: true });
    const nextGeneration = input.expectedGeneration + 1;
    if (authority?.state !== 'FROZEN' || authority.generation !== input.expectedGeneration
      || authority.lane !== 'KAFKA' || !Number.isSafeInteger(nextGeneration)) {
      return { ready: false, restored: false, reason: 'AUTHORITY_NOT_READY' };
    }

    const [taskActive, turnActive, pendingOutbox, activeRequest, activeAttempt, unresolvedOperation] = await Promise.all([
      tx.learningOperatorTask.findFirst({
        where: { OR: [{ workerSlot: { not: null } }, { status: { in: LIVE_OPERATOR_STATUSES } }] },
        select: { id: true },
      }),
      tx.learningCompanionTurn.findFirst({
        where: { OR: [{ workerSlot: { not: null } }, { status: { in: ['QUEUED', 'RUNNING'] } }] },
        select: { id: true },
      }),
      tx.aiAgentJobOutbox.findFirst({
        where: { schemaVersion: 2, status: 'V2', deliveryState: { in: ['PENDING', 'DELIVERED', 'RETRY_WAIT', 'CLAIMED'] } },
        select: { id: true },
      }),
      tx.aiProviderRequest.findFirst({
        where: { status: { in: ['ADMITTED', 'PENDING', 'RUNNING'] } },
        select: { id: true },
      }),
      tx.aiProviderAttempt.findFirst({
        where: { dispatchState: { in: ['RESERVED', 'DISPATCHING'] } },
        select: { id: true },
      }),
      tx.learningOperatorOperation.findFirst({
        where: {
          OR: [
            { status: { in: ['APPLYING', 'UNKNOWN'] } },
            {
              status: 'COMMITTED',
              OR: [
                { readback: { equals: Prisma.DbNull } },
                { readback: { path: ['kind'], equals: 'UNKNOWN' } },
                { readback: { path: ['kind'], equals: 'APPLIED_UNVERIFIED' } },
                { readback: { path: ['kind'], equals: 'INTEGRITY_FAILURE' } },
              ],
            },
          ],
        },
        select: { id: true },
      }),
    ]);
    const blockers = [
      taskActive && 'OPERATOR_WORK_ACTIVE',
      turnActive && 'COMPANION_WORK_ACTIVE',
      pendingOutbox && 'OUTBOX_WORK_ACTIVE',
      activeRequest && 'PROVIDER_REQUEST_ACTIVE',
      activeAttempt && 'PROVIDER_ATTEMPT_ACTIVE',
      unresolvedOperation && 'OWNER_OPERATION_UNRESOLVED',
    ].filter(Boolean);
    if (blockers.length) return { ready: false, restored: false, reason: 'DRAIN_REQUIRED', blockers };
    if (!input.apply) {
      return { ready: true, restored: false, previousGeneration: input.expectedGeneration, generation: nextGeneration };
    }

    const changed = await tx.aiRuntimeAuthority.updateMany({
      where: { id: 'ai', state: 'FROZEN', generation: input.expectedGeneration, backgroundTransportLane: 'KAFKA' },
      data: { state: 'ACTIVE', generation: nextGeneration, backgroundTransportLane: 'DATABASE' },
    });
    if (changed.count !== 1) throw new Error('BACKGROUND_RESTORE_CAS_CONFLICT');
    return { ready: true, restored: true, previousGeneration: input.expectedGeneration, generation: nextGeneration };
  }, { timeout: 15_000 });
}

export async function bootstrapLocalAiBackgroundTransport(prisma: PrismaService, input: BackgroundTransportBootstrapInput) {
  if (!Number.isSafeInteger(input.expectedGeneration) || input.expectedGeneration < 1) throw new Error('INVALID_ACTIVATION_GENERATION');
  assertLocalAiDatabaseUrl(input.databaseUrl ?? process.env.DATABASE_URL_AI);
  return prisma.$transaction(async tx => {
    const [authority] = input.apply
      ? await tx.$queryRaw<Array<{ state: string; generation: number; lane: string }>>`
        SELECT state, generation, background_transport_lane AS lane
        FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE
      `
      : await tx.$queryRaw<Array<{ state: string; generation: number; lane: string }>>`
        SELECT state, generation, background_transport_lane AS lane
        FROM ai_runtime_authorities WHERE id = 'ai'
      `;
    if (input.apply) await operatorAdmissionLock(tx, { authorityAlreadyLocked: true });
    if (authority?.state !== 'FROZEN' || authority.generation !== input.expectedGeneration || authority.lane !== 'DATABASE') {
      return { ready: false, initialized: false, reason: 'AUTHORITY_NOT_READY' };
    }

    const checks: Array<[string, Promise<{ id: string } | null>]> = [
      ['AI_PROVIDER_REQUEST_PRESENT', tx.aiProviderRequest.findFirst({ select: { id: true } })],
      ['AI_PROVIDER_ATTEMPT_PRESENT', tx.aiProviderAttempt.findFirst({ select: { id: true } })],
      ['AI_PROVIDER_DAILY_USAGE_PRESENT', tx.aiProviderDailyUsage.findFirst({ select: { id: true } })],
      ['AI_TRANSCRIPTION_REQUEST_PRESENT', tx.aiTranscriptionRequest.findFirst({ select: { id: true } })],
      ['AI_AGENT_OUTBOX_PRESENT', tx.aiAgentJobOutbox.findFirst({ select: { id: true } })],
      ['OPERATOR_TASK_PRESENT', tx.learningOperatorTask.findFirst({ select: { id: true } })],
      ['OPERATOR_USAGE_ATTEMPT_PRESENT', tx.learningOperatorUsageAttempt.findFirst({ select: { id: true } })],
      ['COMPANION_CONVERSATION_PRESENT', tx.learningCompanionConversation.findFirst({ select: { id: true } })],
      ['COMPANION_TURN_PRESENT', tx.learningCompanionTurn.findFirst({ select: { id: true } })],
      ['OPERATOR_OPERATION_PRESENT', tx.learningOperatorOperation.findFirst({ select: { id: true } })],
      ['STUDY_SESSION_PRESENT', tx.aiStudySession.findFirst({ select: { id: true } })],
      ['UNIFIED_RUN_PRESENT', tx.aiUnifiedRun.findFirst({ select: { id: true } })],
      ['CHILD_TASK_PRESENT', tx.aiChildTask.findFirst({ select: { id: true } })],
      ['RESEARCH_TASK_PRESENT', tx.researchTask.findFirst({ select: { id: true } })],
    ];
    const results = await Promise.all(checks.map(([, query]) => query));
    const blockers = checks.filter((_, index) => Boolean(results[index])).map(([code]) => code);
    if (blockers.length) return { ready: false, initialized: false, reason: 'LOCAL_STATE_NOT_EMPTY', blockers };
    if (!input.apply) return { ready: true, initialized: false, generation: input.expectedGeneration, lane: 'KAFKA' as const };

    const changed = await tx.aiRuntimeAuthority.updateMany({
      where: { id: 'ai', state: 'FROZEN', generation: input.expectedGeneration, backgroundTransportLane: 'DATABASE' },
      data: { state: 'ACTIVE', backgroundTransportLane: 'KAFKA' },
    });
    if (changed.count !== 1) throw new Error('BACKGROUND_BOOTSTRAP_CAS_CONFLICT');
    return { ready: true, initialized: true, generation: input.expectedGeneration, lane: 'KAFKA' as const };
  }, { timeout: 15_000 });
}

async function main(): Promise<void> {
  const serviceDir = path.dirname(fileURLToPath(import.meta.url));
  const envPath = [path.resolve(serviceDir, '../../../.env'), path.resolve(process.cwd(), '.env')].find(fs.existsSync);
  if (envPath) applyLocalEnvDefaults(fs.readFileSync(envPath, 'utf8'), process.env);
  let generation: number | undefined;
  let apply = false;
  let pause = false;
  let restore = false;
  let bootstrapLocal = false;
  for (let index = 2; index < process.argv.length; index++) {
    const arg = process.argv[index];
    if (arg === '--generation') {
      const raw = process.argv[++index];
      if (!raw || !/^[1-9][0-9]*$/u.test(raw)) generation = undefined;
      else generation = Number(raw);
    } else if (arg === '--apply') apply = true;
    else if (arg === '--dry-run') apply = false;
    else if (arg === '--pause') pause = true;
    else if (arg === '--restore') restore = true;
    else if (arg === '--bootstrap-local') bootstrapLocal = true;
    else generation = undefined;
  }
  const modeCount = Number(pause) + Number(restore) + Number(bootstrapLocal);
  if (!Number.isSafeInteger(generation) || !generation || modeCount > 1) {
    const command = pause ? 'pause' : restore ? 'restore' : bootstrapLocal ? 'bootstrap-local' : 'activate';
    process.stderr.write(`Usage: pnpm ai:background:${command} -- --generation <expected-generation> [--dry-run|--apply]\n`);
    process.exitCode = 2;
    return;
  }

  let prisma: PrismaService | undefined;
  let cacheReady = false;
  try {
    if (bootstrapLocal) assertLocalAiDatabaseUrl(process.env.DATABASE_URL_AI);
    if (apply && !pause && !restore) {
      const redisUrl = process.env.CACHE_REDIS_URL?.trim();
      if (!redisUrl) throw new Error('BACKGROUND_REDIS_REQUIRED');
      const { initCache, cachePing } = await import('@lms/cache');
      await initCache(redisUrl);
      cacheReady = true;
      if (!await cachePing()) throw new Error('BACKGROUND_REDIS_UNAVAILABLE');
      const { ensureAiBackgroundTopics } = await import('@lms/kafka-client');
      await ensureAiBackgroundTopics();
    }
    const { PrismaService: PrismaOwner } = await import('../../infrastructure/prisma/prisma.service.js');
    prisma = new PrismaOwner();
    const result = pause
      ? await pauseAiBackgroundTransport(prisma, { expectedGeneration: generation, apply })
      : restore
        ? await restoreAiBackgroundTransport(prisma, { expectedGeneration: generation, apply })
        : bootstrapLocal
          ? await bootstrapLocalAiBackgroundTransport(prisma, { expectedGeneration: generation, apply })
          : await activateAiBackgroundTransport(prisma, { expectedGeneration: generation, apply });
    process.stdout.write(`${JSON.stringify(result)}\n`);
    if (!result.ready) process.exitCode = 2;
  } catch {
    process.stderr.write('BACKGROUND_ACTIVATION_FAILED\n');
    process.exitCode = 1;
  } finally {
    await prisma?.$disconnect().catch(() => undefined);
    if (cacheReady) await (await import('@lms/cache')).closeCache().catch(() => undefined);
  }
}

if (process.argv[1]?.endsWith('background-transport-activation.js')) void main();
