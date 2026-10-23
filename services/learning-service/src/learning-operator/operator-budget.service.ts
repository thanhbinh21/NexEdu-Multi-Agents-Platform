import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { assertOperatorLease, lockOperatorTask, operatorError, type OperatorLease } from './operator-task.service.js';
import type { OperatorBudgetConfig } from './operator-policy.js';

const MICRO_USD_PER_USD = 1_000_000n;

export type OperatorUsage = { inputTokens: number; outputTokens: number };
export type OperatorUsageAttempt = {
  id: string;
  taskId: string;
  attemptNumber: number;
  reservedUsdMicros: bigint;
  pricingVersion: string;
  dispatchDay: Date;
  deadline: Date;
  status: string;
  shouldDispatch: boolean;
};

function usageAttempt(row: {
  id: string; taskId: string; attemptNumber: number; reservedUsdMicros: bigint; pricingVersion: string;
  dispatchDay: Date; deadlineAt: Date; status: string;
}, shouldDispatch: boolean): OperatorUsageAttempt {
  return { id: row.id, taskId: row.taskId, attemptNumber: row.attemptNumber, reservedUsdMicros: row.reservedUsdMicros,
    pricingVersion: row.pricingVersion, dispatchDay: row.dispatchDay, deadline: row.deadlineAt, status: row.status, shouldDispatch };
}

export function operatorUsageCost(inputTokens: number, outputTokens: number, inputMicrosPerMillion: bigint, outputMicrosPerMillion: bigint): bigint {
  for (const tokens of [inputTokens, outputTokens]) {
    if (!Number.isSafeInteger(tokens) || tokens < 0) throw new TypeError('Token usage must be a non-negative safe integer');
  }
  if (inputMicrosPerMillion < 0n || outputMicrosPerMillion < 0n) throw new TypeError('Token prices must be non-negative integer micros');
  const ceilPrice = (tokens: number, price: bigint) => {
    const numerator = BigInt(tokens) * price;
    return (numerator + MICRO_USD_PER_USD - 1n) / MICRO_USD_PER_USD;
  };
  return ceilPrice(inputTokens, inputMicrosPerMillion) + ceilPrice(outputTokens, outputMicrosPerMillion);
}

function utcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function scopesFor(ownerId: string, evalBatchId: string | null, evalDay: Date | null, dispatchDay: Date) {
  const scopes: Array<{ key: string; day: Date; limit: 'actor' | 'global' | 'batch' }> = [
    { key: `actor:${ownerId}`, day: dispatchDay, limit: 'actor' as const },
    { key: 'global', day: dispatchDay, limit: 'global' as const },
  ];
  if (evalBatchId && evalDay) scopes.push({ key: `eval:${evalBatchId}`, day: utcDay(evalDay), limit: 'batch' });
  return scopes.sort((a, b) => a.key.localeCompare(b.key) || a.day.getTime() - b.day.getTime());
}

function safeRequestId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(value);
}

export class OperatorBudgetService {
  constructor(readonly prisma: PrismaService, readonly config: OperatorBudgetConfig) {}

  async reserveAttempt(lease: OperatorLease, requestId: string): Promise<OperatorUsageAttempt> {
    if (!this.config.enabled || !safeRequestId(requestId) || !this.config.pricingVersion.trim()) throw operatorError('UNAVAILABLE', 503);
    if (this.config.inputMicrosPerMillion < 0n || this.config.outputMicrosPerMillion < 0n
      || !this.config.freeTierOnly && (this.config.inputMicrosPerMillion === 0n || this.config.outputMicrosPerMillion === 0n)
      || this.config.maxInputTokens <= 0 || this.config.maxOutputTokens <= 0 || this.config.maxTaskUsdMicros <= 0n
      || this.config.maxActorDailyUsdMicros <= 0n || this.config.maxGlobalDailyUsdMicros <= 0n
      || this.config.maxBatchUsdMicros <= 0n || this.config.reservationTtlMs <= 0 || this.config.maxCalls <= 0) {
      throw operatorError('UNAVAILABLE', 503);
    }
    const reserve = operatorUsageCost(this.config.maxInputTokens, this.config.maxOutputTokens,
      this.config.inputMicrosPerMillion, this.config.outputMicrosPerMillion);
    return this.prisma.$transaction(async (tx) => {
      const task = await lockOperatorTask(tx, lease.taskId);
      const previous = await tx.learningOperatorUsageAttempt.findUnique({ where: { requestId } });
      if (previous) {
        if (previous.taskId !== task.id) throw operatorError('REQUEST_MISMATCH');
        return usageAttempt(previous, false);
      }
      assertOperatorLease(task, lease);
      if (!['OPERATOR', 'AI_WORKFLOW'].includes(task.executionMode) || task.profileVersion !== this.config.profileVersion) throw operatorError('CONSENT_STALE');

      const taskUnknown = await tx.learningOperatorUsageAttempt.findFirst({
        where: { taskId: task.id, status: 'UNKNOWN' }, select: { id: true },
      });
      if (taskUnknown) throw operatorError('UNKNOWN_OUTCOME');

      if (task.decisionCount < 1 || task.decisionCount > this.config.maxCalls) throw operatorError('QUOTA_EXCEEDED', 429);
      if (await tx.learningOperatorUsageAttempt.count({ where: { taskId: task.id } }) >= this.config.maxCalls) throw operatorError('QUOTA_EXCEEDED', 429);
      if (task.actualUsdMicros + task.reservedUsdMicros + reserve > this.config.maxTaskUsdMicros) throw operatorError('QUOTA_EXCEEDED', 429);

      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`learning-operator:profile:${this.config.profileVersion}`}))`;
      const profileAnomaly = await tx.learningOperatorUsageAttempt.findFirst({
        where: { profileVersion: this.config.profileVersion, outcome: 'OVER_RESERVATION' }, select: { id: true },
      });
      if (profileAnomaly) throw operatorError('UNAVAILABLE', 503);

      const now = new Date();
      const dispatchDay = utcDay(now);
      const scopes = scopesFor(task.ownerId, task.evalBatchId, task.evalBatchStartDay, dispatchDay);
      for (const scope of scopes) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`learning-operator:usage:${scope.key}:${scope.day.toISOString().slice(0, 10)}`}))`;
      for (const scope of scopes) {
        const row = await tx.learningOperatorDailyUsage.upsert({
          where: { scopeKey_day: { scopeKey: scope.key, day: scope.day } },
          create: { id: randomUUID(), scopeKey: scope.key, day: scope.day },
          update: {},
        });
        const limit = scope.limit === 'actor' ? this.config.maxActorDailyUsdMicros
          : scope.limit === 'global' ? this.config.maxGlobalDailyUsdMicros : this.config.maxBatchUsdMicros;
        if (row.actualUsdMicros + row.reservedUsdMicros + reserve > limit) throw operatorError('QUOTA_EXCEEDED', 429);
      }

      const attempt = await tx.learningOperatorUsageAttempt.create({ data: {
        id: randomUUID(), taskId: task.id,
        attemptNumber: await tx.learningOperatorUsageAttempt.count({ where: { taskId: task.id } }) + 1,
        requestId,
        profileVersion: this.config.profileVersion, pricingVersion: this.config.pricingVersion,
        dispatchDay, reservedUsdMicros: reserve, status: 'PENDING',
        deadlineAt: new Date(now.getTime() + this.config.reservationTtlMs),
      } });
      await tx.learningOperatorTask.update({ where: { id: task.id }, data: { reservedUsdMicros: { increment: reserve } } });
      for (const scope of scopes) await tx.learningOperatorDailyUsage.update({
        where: { scopeKey_day: { scopeKey: scope.key, day: scope.day } }, data: { reservedUsdMicros: { increment: reserve } },
      });
      return usageAttempt(attempt, true);
    }, { timeout: 10_000 });
  }

  async settleAttempt(attemptId: string, usage: OperatorUsage | undefined, outcome?: 'NOT_DISPATCHED'): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      const initial = await tx.learningOperatorUsageAttempt.findUnique({ where: { id: attemptId } });
      if (!initial) throw operatorError('NOT_FOUND', 404);
      const task = await lockOperatorTask(tx, initial.taskId);
      await tx.$queryRaw`SELECT id FROM learning_operator_usage_attempts WHERE id = ${attemptId} FOR UPDATE`;
      const attempt = await tx.learningOperatorUsageAttempt.findUnique({ where: { id: attemptId } });
      if (!attempt) throw operatorError('NOT_FOUND', 404);
      if (attempt.status !== 'PENDING') return attempt.status;

      if (attempt.pricingVersion !== this.config.pricingVersion || attempt.profileVersion !== this.config.profileVersion) {
        await tx.learningOperatorUsageAttempt.update({ where: { id: attempt.id }, data: {
          status: 'UNKNOWN', outcome: 'PROFILE_CHANGED', settledAt: new Date(),
        } });
        return 'UNKNOWN';
      }

      let actual: bigint;
      try {
        if (!usage) throw new TypeError('Usage unavailable');
        if (outcome === 'NOT_DISPATCHED' && (usage.inputTokens !== 0 || usage.outputTokens !== 0)) throw new TypeError('Undispatched attempts cannot have provider usage');
        actual = operatorUsageCost(usage.inputTokens, usage.outputTokens,
          this.config.inputMicrosPerMillion, this.config.outputMicrosPerMillion);
      } catch {
        await tx.learningOperatorUsageAttempt.update({ where: { id: attempt.id }, data: {
          status: 'UNKNOWN', outcome: 'USAGE_UNVERIFIED', settledAt: new Date(),
        } });
        return 'UNKNOWN';
      }

      const overReserved = actual > attempt.reservedUsdMicros
        || (usage?.inputTokens ?? 0) > this.config.maxInputTokens || (usage?.outputTokens ?? 0) > this.config.maxOutputTokens;
      if (overReserved) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`learning-operator:profile:${this.config.profileVersion}`}))`;
      const scopes = scopesFor(task.ownerId, task.evalBatchId, task.evalBatchStartDay, attempt.dispatchDay);
      for (const scope of scopes) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`learning-operator:usage:${scope.key}:${scope.day.toISOString().slice(0, 10)}`}))`;
      await tx.learningOperatorUsageAttempt.update({ where: { id: attempt.id }, data: {
        status: 'SETTLED', actualUsdMicros: actual, outcome: overReserved ? 'OVER_RESERVATION' : outcome ?? 'SETTLED', settledAt: new Date(),
      } });
      await tx.learningOperatorTask.update({ where: { id: task.id }, data: {
        reservedUsdMicros: { decrement: attempt.reservedUsdMicros }, actualUsdMicros: { increment: actual },
      } });
      for (const scope of scopes) await tx.learningOperatorDailyUsage.update({
        where: { scopeKey_day: { scopeKey: scope.key, day: scope.day } },
        data: { reservedUsdMicros: { decrement: attempt.reservedUsdMicros }, actualUsdMicros: { increment: actual } },
      });
      return overReserved ? 'ANOMALY' : 'SETTLED';
    }, { timeout: 10_000 });
  }
}
