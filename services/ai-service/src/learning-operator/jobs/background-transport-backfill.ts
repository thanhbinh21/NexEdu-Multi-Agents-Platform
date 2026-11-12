import { z } from 'zod';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Prisma } from '../../generated/prisma/index.js';
import type { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { operatorAdmissionLock } from '../operator-task.service.js';
import { enqueueBackgroundJob } from './background-job-outbox.js';

const idSchema = z.string().uuid();
const MAX_IDS = 100;
export type BackgroundBackfillInput = { expectedGeneration: number; taskIds: string[]; turnIds: string[]; apply: boolean };
type BackfillItem = { kind: 'RUN_OPERATOR' | 'RUN_COMPANION'; id: string; disposition: 'READY' | 'ALREADY' | 'BLOCKED'; reason?: string };

export function parseBackgroundBackfillArgs(args: string[]): BackgroundBackfillInput {
  let expectedGeneration: number | undefined;
  let apply = false;
  const taskIds: string[] = [];
  const turnIds: string[] = [];
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--apply') { apply = true; continue; }
    if (arg === '--dry-run') { apply = false; continue; }
    if (arg === '--generation') {
      const raw = args[++index];
      if (!raw || !/^[1-9][0-9]*$/u.test(raw)) throw new Error('INVALID_BACKFILL_ARGUMENTS');
      expectedGeneration = Number(raw);
      continue;
    }
    if (arg === '--task' || arg === '--turn') {
      const id = args[++index];
      if (!idSchema.safeParse(id).success) throw new Error('INVALID_BACKFILL_ARGUMENTS');
      (arg === '--task' ? taskIds : turnIds).push(id!);
      continue;
    }
    throw new Error('INVALID_BACKFILL_ARGUMENTS');
  }
  const ids = [...taskIds, ...turnIds];
  if (!Number.isSafeInteger(expectedGeneration) || ids.length < 1 || ids.length > MAX_IDS
    || new Set(ids).size !== ids.length) throw new Error('INVALID_BACKFILL_ARGUMENTS');
  return { expectedGeneration: expectedGeneration!, taskIds, turnIds, apply };
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
function taskIsSafe(task: any, attempts: any[], generation: number, now: Date): string | undefined {
  if (task.backgroundRevision !== 0) return 'REVISION_NOT_LEGACY';
  if (task.status !== 'QUEUED' || task.workerSlot !== null || task.leaseUntil !== null || task.currentOperationId !== null) return 'TASK_NOT_QUIESCENT';
  if (task.writerGeneration > generation) return 'FUTURE_GENERATION';
  if (task.expiresAt <= now || task.workingExpiresAt <= now) return 'TARGET_EXPIRED';
  if (attempts.length > 0) return 'PROVIDER_ATTEMPT_EXISTS';
  if (task.checkpoint !== null && (!record(task.checkpoint) || task.checkpoint.pendingAiRequestId !== undefined
    || task.checkpoint.pendingOwnerPrepare !== undefined)) return 'CHECKPOINT_UNCERTAIN';
  if (task.outcome !== null) return 'TASK_HAS_OUTCOME';
  return undefined;
}
function turnIsSafe(turn: any, generation: number, now: Date): string | undefined {
  if (turn.backgroundRevision !== 0) return 'REVISION_NOT_LEGACY';
  if (turn.status !== 'QUEUED' || turn.workerSlot !== null || turn.leaseUntil !== null) return 'TURN_NOT_QUIESCENT';
  if (turn.writerGeneration > generation) return 'FUTURE_GENERATION';
  if (turn.dispatchState !== 'NOT_SENT' || turn.usageJournal !== null) return 'DISPATCH_UNCERTAIN';
  if (turn.payloadExpiresAt <= now || turn.conversation.payloadExpiresAt <= now) return 'TARGET_EXPIRED';
  if (turn.conversation.status !== 'ACTIVE') return 'CONVERSATION_NOT_ACTIVE';
  return undefined;
}

export async function backfillAiBackgroundTargets(prisma: PrismaService, input: BackgroundBackfillInput,
  now = new Date()): Promise<{ dryRun: boolean; ready: boolean; generation: number; counts: { ready: number; already: number; blocked: number }; items: BackfillItem[] }> {
  const ids = [...input.taskIds, ...input.turnIds];
  if (!Number.isSafeInteger(input.expectedGeneration) || input.expectedGeneration < 1 || ids.length < 1
    || ids.length > MAX_IDS || new Set(ids).size !== ids.length || ids.some(id => !idSchema.safeParse(id).success)) {
    throw new Error('INVALID_BACKFILL_ARGUMENTS');
  }
  return prisma.$transaction(async tx => {
    if (input.apply) await operatorAdmissionLock(tx);
    const [authority] = input.apply
      ? await tx.$queryRaw<Array<{ state: string; generation: number; lane: string }>>`
        SELECT state, generation, background_transport_lane AS lane
        FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE
      `
      : await tx.$queryRaw<Array<{ state: string; generation: number; lane: string }>>`
        SELECT state, generation, background_transport_lane AS lane
        FROM ai_runtime_authorities WHERE id = 'ai'
      `;
    const authorityReady = authority?.state === 'ACTIVE' && authority.lane === 'KAFKA'
      && authority.generation === input.expectedGeneration;
    if (!authorityReady) {
      const items: BackfillItem[] = [
        ...input.taskIds.map(id => ({ kind: 'RUN_OPERATOR' as const, id, disposition: 'BLOCKED' as const, reason: 'AUTHORITY_NOT_READY' })),
        ...input.turnIds.map(id => ({ kind: 'RUN_COMPANION' as const, id, disposition: 'BLOCKED' as const, reason: 'AUTHORITY_NOT_READY' })),
      ];
      if (input.apply) throw new Error('BACKGROUND_AUTHORITY_NOT_READY');
      return { dryRun: true, ready: false, generation: input.expectedGeneration,
        counts: { ready: 0, already: 0, blocked: items.length }, items };
    }

    const items: BackfillItem[] = [];
    for (const id of input.taskIds) {
      if (input.apply) await tx.$queryRaw`SELECT id FROM learning_operator_tasks WHERE id = ${id} FOR UPDATE`;
      const task = await tx.learningOperatorTask.findUnique({ where: { id } });
      if (!task) { items.push({ kind: 'RUN_OPERATOR', id, disposition: 'BLOCKED', reason: 'TARGET_MISSING' }); continue; }
      const existing = await tx.aiAgentJobOutbox.findUnique({ where: { dedupeKey: `v2:RUN_OPERATOR:${id}:${task.backgroundRevision}`, schemaVersion: 2 } });
      const canonical = record(existing?.job) ? existing.job : undefined;
      if (task.backgroundRevision > 0 && task.writerGeneration === input.expectedGeneration && existing
        && canonical?.kind === 'RUN_OPERATOR' && canonical.targetId === id
        && canonical.targetRevision === task.backgroundRevision && canonical.writerGeneration === input.expectedGeneration) {
        items.push({ kind: 'RUN_OPERATOR', id, disposition: 'ALREADY' }); continue;
      }
      const attempts = task.backgroundRevision === 0 ? await tx.learningOperatorUsageAttempt.findMany({ where: { taskId: id }, select: { id: true } }) : [];
      const reason = taskIsSafe(task, attempts, input.expectedGeneration, now);
      if (reason) { items.push({ kind: 'RUN_OPERATOR', id, disposition: 'BLOCKED', reason }); continue; }
      if (existing) { items.push({ kind: 'RUN_OPERATOR', id, disposition: 'BLOCKED', reason: 'OUTBOX_CONFLICT' }); continue; }
      items.push({ kind: 'RUN_OPERATOR', id, disposition: 'READY' });
      if (input.apply) {
        const changed = await tx.learningOperatorTask.updateMany({ where: { id, backgroundRevision: 0,
          writerGeneration: task.writerGeneration, status: 'QUEUED', currentOperationId: null,
          leaseToken: task.leaseToken, workerSlot: null, leaseUntil: null, expiresAt: task.expiresAt,
          workingExpiresAt: task.workingExpiresAt, checkpoint: { equals: task.checkpoint ?? Prisma.DbNull } },
          data: { backgroundRevision: 1, writerGeneration: input.expectedGeneration, leaseToken: { increment: 1 } } });
        if (changed.count !== 1) throw new Error('BACKGROUND_BACKFILL_CAS_CONFLICT');
        await enqueueBackgroundJob(tx, { kind: 'RUN_OPERATOR', targetId: id, targetRevision: 1,
          writerGeneration: input.expectedGeneration, profileVersion: task.profileVersion,
          expiresAt: task.expiresAt.toISOString(), traceId: 'background-backfill', causationId: `backfill:${id}` });
      }
    }
    for (const id of input.turnIds) {
      const reference = await tx.learningCompanionTurn.findUnique({ where: { id }, select: { conversationId: true } });
      if (!reference) { items.push({ kind: 'RUN_COMPANION', id, disposition: 'BLOCKED', reason: 'TARGET_MISSING' }); continue; }
      if (input.apply) {
        await tx.$queryRaw`SELECT id FROM learning_companion_conversations WHERE id = ${reference.conversationId} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM learning_companion_turns WHERE id = ${id} FOR UPDATE`;
      }
      const turn = await tx.learningCompanionTurn.findUnique({ where: { id }, include: { conversation: true } });
      if (!turn) { items.push({ kind: 'RUN_COMPANION', id, disposition: 'BLOCKED', reason: 'TARGET_MISSING' }); continue; }
      const existing = await tx.aiAgentJobOutbox.findUnique({ where: { dedupeKey: `v2:RUN_COMPANION:${id}:${turn.backgroundRevision}`, schemaVersion: 2 } });
      const canonical = record(existing?.job) ? existing.job : undefined;
      if (turn.backgroundRevision > 0 && turn.writerGeneration === input.expectedGeneration && existing
        && canonical?.kind === 'RUN_COMPANION' && canonical.targetId === id
        && canonical.targetRevision === turn.backgroundRevision && canonical.writerGeneration === input.expectedGeneration) {
        items.push({ kind: 'RUN_COMPANION', id, disposition: 'ALREADY' }); continue;
      }
      const reason = turnIsSafe(turn, input.expectedGeneration, now);
      if (reason) { items.push({ kind: 'RUN_COMPANION', id, disposition: 'BLOCKED', reason }); continue; }
      if (existing) { items.push({ kind: 'RUN_COMPANION', id, disposition: 'BLOCKED', reason: 'OUTBOX_CONFLICT' }); continue; }
      items.push({ kind: 'RUN_COMPANION', id, disposition: 'READY' });
      if (input.apply) {
        const changed = await tx.learningCompanionTurn.updateMany({ where: { id, backgroundRevision: 0,
          writerGeneration: turn.writerGeneration, status: 'QUEUED', dispatchState: 'NOT_SENT', usageJournal: { equals: Prisma.DbNull },
          leaseToken: turn.leaseToken, workerSlot: null, leaseUntil: null, payloadExpiresAt: turn.payloadExpiresAt },
          data: { backgroundRevision: 1, writerGeneration: input.expectedGeneration, leaseToken: { increment: 1 } } });
        if (changed.count !== 1) throw new Error('BACKGROUND_BACKFILL_CAS_CONFLICT');
        await enqueueBackgroundJob(tx, { kind: 'RUN_COMPANION', targetId: id, targetRevision: 1,
          writerGeneration: input.expectedGeneration, profileVersion: turn.conversation.profileVersion,
          expiresAt: turn.payloadExpiresAt.toISOString(), traceId: 'background-backfill', causationId: `backfill:${id}` });
      }
    }
    const counts = { ready: items.filter(item => item.disposition === 'READY').length,
      already: items.filter(item => item.disposition === 'ALREADY').length,
      blocked: items.filter(item => item.disposition === 'BLOCKED').length };
    if (input.apply && counts.blocked) throw new Error('BACKGROUND_BACKFILL_TARGET_UNSAFE');
    return { dryRun: !input.apply, ready: counts.blocked === 0, generation: input.expectedGeneration, counts, items };
  }, { timeout: 15_000 });
}

async function runCli(): Promise<void> {
  let input: BackgroundBackfillInput;
  try { input = parseBackgroundBackfillArgs(process.argv.slice(2)); }
  catch {
    process.stderr.write('Usage: pnpm ai:background:backfill -- --generation <active-generation> [--task <uuid>] [--turn <uuid>] [--dry-run|--apply]\n');
    process.exitCode = 2;
    return;
  }
  let prisma: PrismaService | undefined;
  try {
    const { PrismaService: PrismaOwner } = await import('../../infrastructure/prisma/prisma.service.js');
    prisma = new PrismaOwner();
    const result = await backfillAiBackgroundTargets(prisma, input);
    process.stdout.write(`${JSON.stringify(result)}\n`);
    if (!result.ready) process.exitCode = 2;
  } catch {
    process.stderr.write('BACKGROUND_BACKFILL_FAILED\n');
    process.exitCode = 1;
  } finally {
    await prisma?.$disconnect().catch(() => undefined);
  }
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (invokedPath === pathToFileURL(fileURLToPath(import.meta.url)).href) void runCli();
