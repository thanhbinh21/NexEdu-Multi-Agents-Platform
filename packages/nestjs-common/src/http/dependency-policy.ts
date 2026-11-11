import { dependencyMetrics, type DependencyMetricOutcome } from './dependency-metrics';

export type DependencyOperation = 'READ' | 'IDEMPOTENT_WRITE' | 'UNSAFE_WRITE';
export type DependencyEffect = 'NOT_SENT' | 'UNKNOWN' | 'NONE';
export type DependencyErrorCode = 'TRANSPORT_ERROR' | 'DEPENDENCY_REJECTED' | 'DEADLINE_EXCEEDED' | 'REQUEST_ABORTED' | 'CIRCUIT_OPEN' | 'CONCURRENCY_LIMIT' | 'REQUEST_TOO_LARGE' | 'RESPONSE_TOO_LARGE';

export class DependencyCallError extends Error {
  readonly effect: DependencyEffect;
  readonly httpStatus?: number;
  readonly retryAfter?: string;
  readonly responseStarted: boolean;
  constructor(readonly code: DependencyErrorCode, options: { effect?: DependencyEffect; httpStatus?: number; retryAfter?: string; responseStarted?: boolean } = {}) {
    super(code);
    this.name = 'DependencyCallError';
    this.effect = options.effect ?? 'UNKNOWN';
    this.httpStatus = options.httpStatus;
    this.retryAfter = options.retryAfter;
    this.responseStarted = options.responseStarted ?? false;
  }
}

export interface DependencyCall<T> {
  dependency: string;
  capability: string;
  operation: DependencyOperation;
  deadlineAt: number;
  signal?: AbortSignal;
  idempotencyKey?: string;
  idempotency?: { durable: true; payloadHash: string };
  execute: (remainingMs: number, signal: AbortSignal) => Promise<T>;
  now?: () => number;
  random?: () => number;
}

export function parseRetryAfter(value: string | null | undefined, nowMs: number, remainingMs: number): number | null {
  if (!value || value.length > 128) return null;
  const trimmed = value.trim();
  const delay = /^\d+$/u.test(trimmed) ? Number(trimmed) * 1_000
    : /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/u.test(trimmed)
      ? Math.max(0, Date.parse(trimmed) - nowMs) : NaN;
  return Number.isSafeInteger(delay) && delay >= 0 && delay < remainingMs ? delay : null;
}

interface DependencyState { failures: number[]; openUntil: number; probe: boolean; reads: number; writes: number }
const states = new Map<string, DependencyState>();
const TRANSIENT_STATUSES = new Set([502, 503, 504]);

export function resetDependencyBreakers(): void {
  states.clear();
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const finish = (aborted = false) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      if (aborted) reject(new DependencyCallError('REQUEST_ABORTED'));
      else resolve();
    };
    const onAbort = () => finish(true);
    const timer = setTimeout(finish, ms);
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) onAbort();
  });
}

export async function callDependency<T>(input: DependencyCall<T>): Promise<T> {
  const now = input.now ?? Date.now;
  if (!Number.isSafeInteger(input.deadlineAt) || input.deadlineAt <= 0) throw new TypeError('INVALID_DEADLINE');
  if (!/^[a-z0-9][a-z0-9._:-]{0,119}$/u.test(input.dependency) || !/^[a-z0-9][a-z0-9._:-]{0,119}$/u.test(input.capability)
    || !['READ', 'IDEMPOTENT_WRITE', 'UNSAFE_WRITE'].includes(input.operation)) throw new TypeError('INVALID_DEPENDENCY_CALL');
  if (input.signal?.aborted) {
    dependencyMetrics.finish(input.dependency, 'aborted', 0, 'not_sent');
    throw new DependencyCallError('REQUEST_ABORTED', { effect: 'NOT_SENT' });
  }
  if (input.deadlineAt <= now()) {
    dependencyMetrics.finish(input.dependency, 'timeout', 0, 'not_sent');
    throw new DependencyCallError('DEADLINE_EXCEEDED', { effect: 'NOT_SENT' });
  }
  const key = JSON.stringify([input.dependency, input.capability]);
  let state = states.get(key);
  if (!state) { state = { failures: [], openUntil: 0, probe: false, reads: 0, writes: 0 }; states.set(key, state); }
  if (state.probe || state.openUntil > now()) {
    dependencyMetrics.breakerOpen(input.dependency, 'not_sent');
    throw new DependencyCallError('CIRCUIT_OPEN', { effect: 'NOT_SENT' });
  }
  const slot = input.operation === 'READ' ? 'reads' : 'writes';
  if (state[slot] >= (slot === 'reads' ? 8 : 4)) throw new DependencyCallError('CONCURRENCY_LIMIT', { effect: 'NOT_SENT' });
  const probe = state.openUntil > 0;
  if (probe) state.probe = true;
  state[slot]++;

  const controller = new AbortController();
  const abort = () => controller.abort();
  input.signal?.addEventListener('abort', abort, { once: true });
  let expired = false;
  const timer = setTimeout(() => { expired = true; controller.abort(); }, Math.min(input.deadlineAt - now(), 2_147_483_647));
  const canRetry = !probe && (input.operation === 'READ' || input.operation === 'IDEMPOTENT_WRITE'
    && !!input.idempotencyKey?.trim() && input.idempotency?.durable === true && /^[a-f0-9]{64}$/u.test(input.idempotency.payloadHash));
  let dispatched = false;
  let outcomeRecorded = false;
  const assertBudget = () => {
    const effect = dispatched ? 'UNKNOWN' : 'NOT_SENT';
    if (input.signal?.aborted) throw new DependencyCallError('REQUEST_ABORTED', { effect });
    if (expired || input.deadlineAt <= now()) throw new DependencyCallError('DEADLINE_EXCEEDED', { effect });
  };
  const recordOutcome = (transient: boolean, healthy: boolean) => {
    const time = now();
    state!.failures = state!.failures.filter((failure) => time - failure < 30_000);
    if (transient) state!.failures.push(time);
    if (probe && healthy) { state!.openUntil = 0; state!.failures = []; }
    else if (transient && (probe || state!.failures.length >= 5)) state!.openUntil = time + 15_000;
  };
  try {
    for (let attempt = 0; ; attempt++) {
      assertBudget();
      if (state.openUntil > now() && !probe) {
        dependencyMetrics.breakerOpen(input.dependency, dispatched ? 'unknown' : 'not_sent');
        throw new DependencyCallError('CIRCUIT_OPEN', { effect: dispatched ? 'UNKNOWN' : 'NOT_SENT' });
      }
      let result!: T;
      let failure: unknown;
      let failed = false;
      let outcome: DependencyMetricOutcome = 'unknown';
      const attemptStartedAt = now();
      try {
        outcomeRecorded = false;
        dispatched = true;
        dependencyMetrics.attempt(input.dependency);
        if (attempt > 0) dependencyMetrics.retry(input.dependency);
        result = await input.execute(input.deadlineAt - now(), controller.signal);
        assertBudget();
      } catch (error) {
        try { assertBudget(); } catch (budgetError) { error = budgetError; }
        failure = error;
        failed = true;
      } finally {
        const response = !failed && result instanceof Response ? result : undefined;
        const typedError = failure instanceof DependencyCallError ? failure : undefined;
        outcome = input.signal?.aborted || typedError?.code === 'REQUEST_ABORTED' ? 'aborted'
          : typedError?.code === 'DEADLINE_EXCEEDED' ? 'timeout'
          : typedError?.code === 'TRANSPORT_ERROR' ? 'transport_error'
          : failed ? 'unknown' : response && !response.ok ? 'http_error' : 'success';
        dependencyMetrics.finish(input.dependency, outcome, Math.max(0, now() - attemptStartedAt) / 1_000,
          outcome === 'timeout' && typedError?.effect === 'NOT_SENT' ? 'not_sent' : 'unknown');
      }
      const response = !failed && result instanceof Response ? result : undefined;
      const typedError = failure instanceof DependencyCallError ? failure : undefined;
      const status = response?.status ?? typedError?.httpStatus;
      const cancelled = input.signal?.aborted || typedError?.code === 'REQUEST_ABORTED';
      const transportFailure = typedError?.code === 'TRANSPORT_ERROR' || typedError?.code === 'DEADLINE_EXCEEDED' && typedError.effect !== 'NOT_SENT';
      const transient = !cancelled && (status !== undefined && TRANSIENT_STATUSES.has(status)
        || (status === undefined || status < 400) && transportFailure);
      const retryable = transient && typedError?.code !== 'DEADLINE_EXCEEDED'
        && (!typedError?.responseStarted || typedError.code === 'DEPENDENCY_REJECTED');
      const rateLimited = !cancelled && status === 429;
      recordOutcome(transient, !failed && (response === undefined || response.ok));
      outcomeRecorded = true;
      const finish = () => { if (failed) throw failure; return result; };
      if (!canRetry || attempt >= 1 || !retryable && !rateLimited || state.openUntil > now()) return finish();
      const remainingMs = input.deadlineAt - now();
      const retryAfter = response?.headers.get('retry-after') ?? typedError?.retryAfter;
      // A valid Retry-After beyond the budget must not trigger an earlier retry.
      const requestedWait = parseRetryAfter(retryAfter, now(), Number.MAX_SAFE_INTEGER);
      if (requestedWait !== null && requestedWait >= remainingMs) return finish();
      const jitter = Math.floor(Math.max(0, Math.min(1, (input.random ?? Math.random)())) * 200);
      const delay = Math.max(jitter, requestedWait ?? 0);
      if (delay >= remainingMs) return finish();
      if (response?.body) await response.body.cancel();
      if (delay > 0) {
        try { await wait(delay, controller.signal); }
        catch (error) { assertBudget(); throw error; }
      }
    }
  } catch (error) {
    if (error instanceof DependencyCallError && error.code === 'DEADLINE_EXCEEDED' && dispatched && !outcomeRecorded && !input.signal?.aborted) recordOutcome(true, false);
    throw error;
  } finally {
    clearTimeout(timer);
    input.signal?.removeEventListener('abort', abort);
    state[slot]--;
    if (probe) state.probe = false;
  }
}

