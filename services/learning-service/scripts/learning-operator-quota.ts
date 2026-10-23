import { createHash, randomUUID } from 'node:crypto';
import { access, mkdir, open, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const endpoint = 'https://api.groq.com/openai/v1/chat/completions';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const reservePerCall = 131_072 + 2_000;
const journalSchemaVersion = 1;

type QuotaConfig = {
  schemaVersion: 1; provider: 'groq'; model: 'openai/gpt-oss-120b'; freeTierVerified: true; paidUsd: 0;
  proofPath: string; proofSha256: string; maxRequests: number; batchTokenBudget: number;
  maxInputTokens: number; maxOutputTokens: number; rpm: number; rpd: number; tpm: number; tpd: number;
  minRequestIntervalMs: number; logPath: string; priorJournalPaths?: { path: string; sha256: string }[];
};
type Proof = { observedAt: string; source: string; plan: string; monthlyUsd: number; organization: string; project: string;
  inheritsOrganizationLimits: boolean; model: string; limits: { rpm: number; rpd: number; tpm: number; tpd: number } };
type Reservation = { id: string; batchTokens: number; estimatedTpmTokens: number; createdAt: number };
type Usage = { prompt_tokens?: unknown; completion_tokens?: unknown; total_tokens?: unknown };
type SettledHeaders = { remainingRequests: number | null; requestResetMs: number | null; remainingTokens: number | null; tokenResetMs: number | null };
type QuotaDenialPredicate = 'GUARD_HALTED' | 'REQUEST_IN_FLIGHT' | 'REQUEST_CEILING' | 'PROVIDER_DAILY_REQUEST_QUOTA'
  | 'REQUEST_ESTIMATE_INVALID' | 'MODEL_INPUT_BOUND' | 'PER_REQUEST_TPM' | 'BATCH_TOKEN_BUDGET'
  | 'ROLLING_TPM_WAIT' | 'PROVIDER_TPM_HEADROOM' | 'PROVIDER_TPM_WAIT' | 'REQUEST_SHAPE' | 'RESERVATION_FAILED' | 'ADMISSION_ABORTED';
export type QuotaDenialDetails = { predicate: QuotaDenialPredicate; requestBytes: number | null;
  estimatedInputTokens: number | null; estimatedOutputTokens: number | null; estimatedTpmTokens: number | null };
type GuardOptions = { now?: () => number; wait?: (ms: number, signal?: AbortSignal) => Promise<void>; writeJournal?: (row: Record<string, unknown>) => Promise<void> };
export type JournalRow = { event: string; schemaVersion?: number; model?: string; id?: string | null; configSha256?: string;
  proofSha256?: string;
  batchTokens?: number; promptTokens?: number; completionTokens?: number; totalTokens?: number; at?: number;
  remainingRequests?: number; requestResetMs?: number; remainingTokens?: number; tokenResetMs?: number; reason?: string;
  code?: string; dispatchState?: string; predicate?: QuotaDenialPredicate; requestBytes?: number | null;
  estimatedInputTokens?: number | null; estimatedOutputTokens?: number | null; estimatedTpmTokens?: number | null };

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const isInt = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;

export class QuotaAdmissionDeniedError extends Error {
  readonly code = 'NEXEDU_LOCAL_QUOTA_DENIAL';
  readonly dispatchState = 'NOT_DISPATCHED';
  constructor(readonly quota: QuotaDenialDetails) {
    super(`Local quota admission denied: ${quota.predicate}`);
    this.name = 'QuotaAdmissionDeniedError';
  }
}

export function validateQuotaConfig(input: unknown, proofBytes: Uint8Array) {
  const config = input as QuotaConfig;
  if (config.schemaVersion !== 1 || config.provider !== 'groq') throw new Error('Quota provider config is invalid');
  if (config.model !== 'openai/gpt-oss-120b') throw new Error('Quota model does not match the approved model');
  if (config.freeTierVerified !== true || config.paidUsd !== 0) throw new Error('Quota config is not verified free Groq access');
  if (!config.proofPath || !/^[a-f0-9]{64}$/u.test(config.proofSha256) || sha256(proofBytes) !== config.proofSha256) {
    throw new Error('Quota proof hash is missing or does not match');
  }
  const proof = JSON.parse(Buffer.from(proofBytes).toString('utf8')) as Proof;
  if (!Number.isFinite(Date.parse(proof.observedAt)) || proof.source !== 'PO_DIRECT_GROQ_CONSOLE_CONFIRMATION' || proof.plan !== 'Free' || proof.monthlyUsd !== 0
    || proof.organization !== 'Personal' || proof.project !== 'Default Project' || proof.inheritsOrganizationLimits !== true
    || proof.model !== config.model) throw new Error('Quota proof does not confirm the current free Groq project');
  const proofLimits = proof.limits;
  if (!proofLimits || ['rpm', 'rpd', 'tpm', 'tpd'].some(key => !isInt(proofLimits[key as keyof typeof proofLimits])
    || config[key as 'rpm' | 'rpd' | 'tpm' | 'tpd'] !== proofLimits[key as keyof typeof proofLimits])) {
    throw new Error('Quota limits do not match the verified console proof');
  }
  if (!isInt(config.maxRequests) || config.maxRequests < 1 || config.maxRequests > Math.min(1_000, config.rpd)
    || !isInt(config.batchTokenBudget) || config.batchTokenBudget < reservePerCall || config.batchTokenBudget > 200_000
    || config.maxInputTokens !== 131_072 || !isInt(config.maxOutputTokens) || config.maxOutputTokens < 1 || config.maxOutputTokens > 2_000
    || config.rpm !== 30 || config.rpd !== 1_000
    || config.tpm !== 8_000 || config.tpd !== 200_000 || !isInt(config.minRequestIntervalMs) || config.minRequestIntervalMs < 2_100
    || !config.logPath || config.priorJournalPaths !== undefined && (!Array.isArray(config.priorJournalPaths)
      || config.priorJournalPaths.some(item => !item || typeof item.path !== 'string' || !item.path
        || !/^[a-f0-9]{64}$/u.test(item.sha256)))) throw new Error('Quota config exceeds approved request or token bounds');
  return true;
}

function abortError() { return new DOMException('The operation was aborted', 'AbortError'); }
function defaultWait(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(abortError());
  return new Promise((resolveWait, reject) => {
    const timer = setTimeout(done, ms);
    function done() { signal?.removeEventListener('abort', aborted); resolveWait(); }
    function aborted() { clearTimeout(timer); signal?.removeEventListener('abort', aborted); reject(abortError()); }
    signal?.addEventListener('abort', aborted, { once: true });
  });
}

export class QuotaGuard {
  private readonly now: () => number;
  private readonly wait: (ms: number, signal?: AbortSignal) => Promise<void>;
  readonly writeJournal: (row: Record<string, unknown>) => Promise<void>;
  private calls = 0;
  private usedTokens = 0;
  private reservedTokens = 0;
  private minuteUsage: { at: number; tokens: number }[] = [];
  private remoteRemainingRequests: number | null = null;
  private remoteRemainingTokens: number | null = null;
  private remoteTokenResetMs: number | null = null;
  private lastStartedAt = 0;
  private active: Reservation | null = null;
  private starting = false;
  private halted = false;
  private haltReason: string | null = null;
  private readonly config: QuotaConfig;
  constructor(config: QuotaConfig, options: GuardOptions = {}) {
    this.config = config;
    this.now = options.now ?? Date.now;
    this.wait = options.wait ?? defaultWait;
    this.writeJournal = options.writeJournal ?? (async () => undefined);
  }
  snapshot() { return { calls: this.calls, usedTokens: this.usedTokens, reservedTokens: this.reservedTokens,
    remainingRequests: Math.max(0, this.config.maxRequests - this.calls), remoteRemainingRequests: this.remoteRemainingRequests,
    remainingBatchTokens: Math.max(0, this.config.batchTokenBudget - this.usedTokens - this.reservedTokens),
    remoteRemainingTokens: this.remoteRemainingTokens, halted: this.halted, haltReason: this.haltReason }; }
  validateRequest(model: unknown, maxCompletionTokens: unknown, requestBytes: number | null = null) {
    if (model !== this.config.model || !isInt(maxCompletionTokens) || maxCompletionTokens < 1
      || maxCompletionTokens > this.config.maxOutputTokens) throw new QuotaAdmissionDeniedError({ predicate: 'REQUEST_SHAPE', requestBytes,
        estimatedInputTokens: requestBytes === null ? null : Math.max(1, Math.ceil(requestBytes / 3)),
        estimatedOutputTokens: isInt(maxCompletionTokens) ? maxCompletionTokens : this.config.maxOutputTokens,
        estimatedTpmTokens: requestBytes === null ? null : Math.max(1, Math.ceil(requestBytes / 3))
          + (isInt(maxCompletionTokens) ? maxCompletionTokens : this.config.maxOutputTokens) });
  }
  haltReasonCode(reason: string) { this.halted = true; this.haltReason ??= reason; }
  async halt(reason: string, reservation?: Reservation, status?: number, headers: SettledHeaders = emptyHeaders) {
    this.haltReasonCode(reason);
    await this.writeJournal({ event: 'HALT', schemaVersion: journalSchemaVersion, id: reservation?.id ?? null,
      model: this.config.model, status: safeStatus(status), reason, reservedTokens: reservation?.batchTokens ?? 0,
      remainingRequests: headers.remainingRequests, requestResetMs: headers.requestResetMs,
      remainingTokens: headers.remainingTokens, tokenResetMs: headers.tokenResetMs, at: this.now() });
  }
  async recordDenial(error: QuotaAdmissionDeniedError) {
    try {
      await this.writeJournal({ event: 'DENY', schemaVersion: journalSchemaVersion, model: this.config.model,
        code: error.code, dispatchState: error.dispatchState, ...error.quota, at: this.now() });
    } catch {
      this.haltReasonCode('JOURNAL_FAILURE');
    }
  }
  async reserve(signal?: AbortSignal, requestTokens = this.config.maxInputTokens, requestBytes: number | null = null,
    requestedOutputTokens = this.config.maxOutputTokens) {
    const estimatedOutputTokens = isInt(requestedOutputTokens) ? requestedOutputTokens : null;
    const estimatedTokens = isInt(requestTokens) && estimatedOutputTokens !== null ? requestTokens + estimatedOutputTokens : null;
    const deny = (predicate: QuotaDenialPredicate): never => { throw new QuotaAdmissionDeniedError({ predicate, requestBytes,
      estimatedInputTokens: isInt(requestTokens) ? requestTokens : null, estimatedOutputTokens, estimatedTpmTokens: estimatedTokens }); };
    if (this.halted) deny('GUARD_HALTED');
    if (this.active || this.starting) deny('REQUEST_IN_FLIGHT');
    this.starting = true;
    try {
    if (signal?.aborted) deny('ADMISSION_ABORTED');
    if (this.calls >= this.config.maxRequests) deny('REQUEST_CEILING');
    if (this.remoteRemainingRequests !== null && this.remoteRemainingRequests <= 0) deny('PROVIDER_DAILY_REQUEST_QUOTA');
    if (!isInt(requestTokens)) deny('REQUEST_ESTIMATE_INVALID');
    if (requestTokens > this.config.maxInputTokens) deny('MODEL_INPUT_BOUND');
    if (!isInt(requestedOutputTokens) || requestedOutputTokens < 1 || requestedOutputTokens > this.config.maxOutputTokens) deny('REQUEST_ESTIMATE_INVALID');
    const estimatedTpmTokens = requestTokens + requestedOutputTokens;
    if (estimatedTpmTokens > this.config.tpm) deny('PER_REQUEST_TPM');
    if (this.usedTokens + this.reservedTokens + reservePerCall > this.config.batchTokenBudget) deny('BATCH_TOKEN_BUDGET');
    const signalAtStart = this.lastStartedAt;
    const elapsed = this.now() - signalAtStart;
    const paceWait = signalAtStart ? Math.max(0, this.config.minRequestIntervalMs - elapsed) : 0;
    if (paceWait) await this.waitBounded(paceWait, signal);
    this.trimMinuteUsage();
    const minuteUsed = this.minuteUsage.reduce((sum, row) => sum + row.tokens, 0);
    if (minuteUsed + estimatedTpmTokens > this.config.tpm) {
      const untilWindow = Math.max(0, 60_000 - (this.now() - (this.minuteUsage[0]?.at ?? this.now())));
      if (untilWindow > 15_000) deny('ROLLING_TPM_WAIT');
      await this.waitBounded(untilWindow, signal);
      this.trimMinuteUsage();
      if (this.minuteUsage.reduce((sum, row) => sum + row.tokens, 0) + estimatedTpmTokens > this.config.tpm) {
        deny('ROLLING_TPM_WAIT');
      }
    }
    if (this.remoteRemainingTokens !== null && this.remoteRemainingTokens < estimatedTpmTokens) {
      const reset = this.remoteTokenResetMs ?? 0;
      if (reset <= 0 || reset > 15_000) deny('PROVIDER_TPM_HEADROOM');
      await this.waitBounded(reset, signal);
      this.remoteRemainingTokens = this.config.tpm;
    }
    if (signal?.aborted) throw abortError();
    const reservation: Reservation = { id: randomUUID(), batchTokens: reservePerCall, estimatedTpmTokens, createdAt: this.now() };
    await this.writeJournal({ event: 'RESERVE', schemaVersion: journalSchemaVersion, id: reservation.id, model: this.config.model,
      batchTokens: reservation.batchTokens, estimatedInputTokens: requestTokens, estimatedOutputTokens: requestedOutputTokens, estimatedTpmTokens,
      requestNumber: this.calls + 1, remainingRequests: this.config.maxRequests - this.calls, at: reservation.createdAt });
    this.calls += 1; this.reservedTokens += reservation.batchTokens; this.active = reservation; this.lastStartedAt = reservation.createdAt;
    return reservation;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') deny('ADMISSION_ABORTED');
      throw error;
    } finally { this.starting = false; }
  }
  async settle(reservation: Reservation, result: { status: number; usage?: Usage; headers?: SettledHeaders }) {
    if (this.active !== reservation) throw new Error('Quota reservation does not match the in-flight request');
    const headers = result.headers ?? emptyHeaders;
    this.remoteRemainingRequests = headers.remainingRequests ?? this.remoteRemainingRequests;
    this.remoteRemainingTokens = headers.remainingTokens ?? this.remoteRemainingTokens;
    this.remoteTokenResetMs = headers.tokenResetMs;
    const prompt = result.usage?.prompt_tokens; const completion = result.usage?.completion_tokens;
    const total = result.usage?.total_tokens;
    if (result.status < 200 || result.status >= 300) {
      await this.halt(`HTTP_${safeStatus(result.status)}`, reservation, result.status, headers);
      return;
    }
    if (!isInt(prompt) || !isInt(completion) || !isInt(total) || total !== prompt + completion || total > this.config.tpm) {
      await this.halt('USAGE_UNKNOWN_OR_OUT_OF_BOUNDS', reservation, result.status, headers);
      return;
    }
    this.reservedTokens -= reservation.batchTokens; this.usedTokens += total;
    this.minuteUsage.push({ at: this.now(), tokens: total }); this.active = null;
    await this.writeJournal({ event: 'SETTLE', schemaVersion: journalSchemaVersion, id: reservation.id, model: this.config.model,
      status: safeStatus(result.status), promptTokens: prompt, completionTokens: completion, totalTokens: total,
      remainingRequests: headers.remainingRequests, requestResetMs: headers.requestResetMs,
      remainingTokens: headers.remainingTokens, tokenResetMs: headers.tokenResetMs,
      remainingBatchTokens: Math.max(0, this.config.batchTokenBudget - this.usedTokens - this.reservedTokens), at: this.now() });
    if (headers.remainingRequests !== null && headers.remainingRequests <= 0) await this.halt('PROVIDER_DAILY_REQUEST_LIMIT', undefined, result.status, headers);
  }
  restore(rows: JournalRow[], utcDay?: string) {
    const pending = new Map<string, number>();
    for (const row of rows) {
      if (utcDay !== undefined && !isInt(row.at)) { this.haltReasonCode('INVALID_QUOTA_JOURNAL'); continue; }
      const inDay = utcDay === undefined || new Date(row.at!).toISOString().slice(0, 10) === utcDay;
      if (row.schemaVersion !== journalSchemaVersion || row.model !== this.config.model) { this.haltReasonCode('INVALID_QUOTA_JOURNAL'); continue; }
      if (row.event === 'RESERVE' && typeof row.id === 'string' && isInt(row.batchTokens)) {
        if (pending.size || pending.has(row.id) || row.batchTokens !== reservePerCall || this.halted) {
          this.haltReasonCode('INVALID_QUOTA_JOURNAL'); continue;
        }
        this.calls += 1; this.reservedTokens += row.batchTokens;
        pending.set(row.id, row.batchTokens);
        if (isInt(row.at)) this.lastStartedAt = Math.max(this.lastStartedAt, row.at);
      } else if (row.event === 'SETTLE' && typeof row.id === 'string' && pending.has(row.id) && isInt(row.totalTokens)) {
        if (!isInt(row.promptTokens) || !isInt(row.completionTokens) || row.promptTokens + row.completionTokens !== row.totalTokens
          || row.totalTokens > this.config.tpm || this.halted) { this.haltReasonCode('INVALID_QUOTA_JOURNAL'); continue; }
        this.reservedTokens -= pending.get(row.id)!; this.usedTokens += row.totalTokens;
        if (inDay) {
          if (isInt(row.at)) this.minuteUsage.push({ at: row.at, tokens: row.totalTokens });
          if (isInt(row.remainingRequests)) this.remoteRemainingRequests = row.remainingRequests;
          if (isInt(row.remainingTokens)) this.remoteRemainingTokens = row.remainingTokens;
          if (isInt(row.tokenResetMs)) this.remoteTokenResetMs = row.tokenResetMs;
        }
        pending.delete(row.id);
      } else if (row.event === 'HALT') this.haltReasonCode(typeof row.reason === 'string' ? row.reason : 'PERSISTED_HALT');
      else if (row.event === 'DENY') {
        if (row.code !== 'NEXEDU_LOCAL_QUOTA_DENIAL' || row.dispatchState !== 'NOT_DISPATCHED'
          || !['GUARD_HALTED', 'REQUEST_IN_FLIGHT', 'REQUEST_CEILING', 'PROVIDER_DAILY_REQUEST_QUOTA', 'REQUEST_ESTIMATE_INVALID',
            'MODEL_INPUT_BOUND', 'PER_REQUEST_TPM', 'BATCH_TOKEN_BUDGET', 'ROLLING_TPM_WAIT', 'PROVIDER_TPM_HEADROOM',
            'PROVIDER_TPM_WAIT', 'REQUEST_SHAPE', 'RESERVATION_FAILED', 'ADMISSION_ABORTED'].includes(String(row.predicate))
          || ![row.requestBytes, row.estimatedInputTokens, row.estimatedTpmTokens].every(value => value === null || isInt(value))
          || row.estimatedOutputTokens !== undefined && row.estimatedOutputTokens !== null && !isInt(row.estimatedOutputTokens)) {
          this.haltReasonCode('INVALID_QUOTA_JOURNAL');
        }
      }
      else if (row.event !== 'ARMED') this.haltReasonCode('INVALID_QUOTA_JOURNAL');
    }
    if (pending.size) this.haltReasonCode('INTERRUPTED_PROVIDER_REQUEST');
    this.trimMinuteUsage();
    if (this.calls > this.config.maxRequests || this.usedTokens + this.reservedTokens > this.config.batchTokenBudget) {
      this.haltReasonCode('PERSISTED_BUDGET_EXCEEDED');
    }
  }
  private trimMinuteUsage() { const cutoff = this.now() - 60_000; this.minuteUsage = this.minuteUsage.filter(row => row.at > cutoff); }
  private async waitBounded(ms: number, signal?: AbortSignal) {
    if (ms > 15_000) throw new Error('Quota wait exceeds the approved 15-second limit');
    await this.wait(ms, signal);
  }
}

const emptyHeaders: SettledHeaders = { remainingRequests: null, requestResetMs: null, remainingTokens: null, tokenResetMs: null };
function safeStatus(value: unknown) { return isInt(value) && Number(value) <= 599 ? Number(value) : null; }
function numericHeader(headers: Headers, names: string[]) {
  for (const name of names) {
    const value = headers.get(name); const parsed = value && /^\d+$/u.test(value) ? Number(value) : Number.NaN;
    if (isInt(parsed)) return parsed;
  }
  return null;
}
function resetHeaderMs(headers: Headers, bucket: 'requests' | 'tokens') {
  const value = bucket === 'tokens'
    ? headers.get('x-ratelimit-reset-tokens') ?? headers.get('x-ratelimit-reset-tokens-minute')
    : headers.get('x-ratelimit-reset-requests');
  if (!value) return null;
  const raw = value.trim();
  const seconds = raw.match(/^(\d+(?:\.\d+)?)s$/u);
  const milliseconds = raw.match(/^(\d+(?:\.\d+)?)ms$/u);
  const plain = raw.match(/^\d+(?:\.\d+)?$/u);
  const parsed = seconds ? Number(seconds[1]) * 1000 : milliseconds ? Number(milliseconds[1]) : plain ? Number(raw) * 1000 : Number.NaN;
  return Number.isFinite(parsed) && parsed >= 0 ? Math.min(60_000, Math.ceil(parsed)) : null;
}
function headersSnapshot(headers: Headers): SettledHeaders {
  return { remainingRequests: numericHeader(headers, ['x-ratelimit-remaining-requests']),
    requestResetMs: resetHeaderMs(headers, 'requests'), remainingTokens: numericHeader(headers, ['x-ratelimit-remaining-tokens']),
    tokenResetMs: resetHeaderMs(headers, 'tokens') };
}
async function usageFrom(response: Response, signal?: AbortSignal): Promise<Usage | undefined> {
  const clone = response.clone(); const reader = clone.body?.getReader();
  if (!reader) return undefined;
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const next = signal ? await readAbortable(reader, signal) : await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > 1_048_576) { await reader.cancel(); return undefined; }
      chunks.push(next.value);
    }
    const body = JSON.parse(Buffer.concat(chunks.map(chunk => Buffer.from(chunk))).toString('utf8')) as { usage?: Usage };
    return body?.usage;
  } catch { try { await reader.cancel(); } catch { /* already closed */ } return undefined; }
}
function readAbortable(reader: ReadableStreamDefaultReader<Uint8Array>, signal: AbortSignal) {
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise<ReadableStreamReadResult<Uint8Array>>((resolveRead, reject) => {
    const onAbort = () => { signal.removeEventListener('abort', onAbort); reject(abortError()); };
    signal.addEventListener('abort', onAbort, { once: true });
    reader.read().then(value => { signal.removeEventListener('abort', onAbort); resolveRead(value); }, error => {
      signal.removeEventListener('abort', onAbort); reject(error);
    });
  });
}

async function durableJournal(path: string, row: Record<string, unknown>) {
  await mkdir(dirname(path), { recursive: true });
  const file = await open(path, 'a');
  try { await file.write(`${JSON.stringify(row)}\n`); await file.sync(); } finally { await file.close(); }
}
async function lockJournal(path: string) {
  const lockPath = `${path}.lock`;
  await mkdir(dirname(path), { recursive: true });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try { await writeFile(lockPath, `${process.pid}\n`, { flag: 'wx' }); return lockPath; }
    catch {
      let pid = 0;
      try { pid = Number((await readFile(lockPath, 'utf8')).trim()); } catch { throw new Error('Quota journal lock cannot be verified'); }
      if (!Number.isSafeInteger(pid) || pid <= 0) throw new Error('Quota journal lock is invalid');
      try { process.kill(pid, 0); throw new Error('Another learning service owns the quota journal'); }
      catch (error) {
        if (error instanceof Error && error.message.includes('owns the quota journal')) throw error;
        if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw new Error('Quota journal lock owner cannot be verified');
      }
      try { await access(path); } catch { throw new Error('Quota journal is missing after a previous guard start'); }
      await rm(lockPath, { force: true });
    }
  }
  throw new Error('Quota journal lock is busy');
}

async function loadGuard(configPath: string) {
  const resolvedConfig = isAbsolute(configPath) ? configPath : resolve(root, configPath);
  const configBytes = await readFile(resolvedConfig);
  const config = JSON.parse(configBytes.toString('utf8')) as QuotaConfig;
  const proofPath = resolve(root, config.proofPath);
  const proofRelative = relativeRoot(proofPath);
  if (!proofRelative || proofRelative.startsWith('..')) throw new Error('Quota proof path must remain inside the repository');
  const proofBytes = await readFile(proofPath);
  validateQuotaConfig(config, proofBytes);
  const journalPath = resolve(root, config.logPath);
  const journalRelative = relativeRoot(journalPath);
  if (!journalRelative || journalRelative.startsWith('..')) throw new Error('Quota journal path must remain inside the repository');
  const configSha256 = sha256(configBytes);
  const priorJournalFiles = (config.priorJournalPaths ?? []).map(({ path, sha256: expectedHash }) => {
    const journalPath = resolve(root, path);
    const journalRelative = relativeRoot(journalPath);
    if (!journalRelative || journalRelative.startsWith('..') || journalPath === resolve(root, config.logPath)) {
      throw new Error('Prior quota journal path must be distinct and remain inside the repository');
    }
    return { path: journalPath, expectedHash };
  });
  if (new Set(priorJournalFiles.map(item => item.path)).size !== priorJournalFiles.length) throw new Error('Prior quota journal paths must be unique');
  const lockPath = await lockJournal(journalPath);
  const guard = new QuotaGuard(config, { writeJournal: row => durableJournal(journalPath, { ...row, pid: process.pid,
    configSha256, proofSha256: config.proofSha256 }) });
  try {
    let currentRows: JournalRow[] = [];
    try { currentRows = parseJournal(await readFile(journalPath)); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    for (const row of currentRows) if (row.configSha256 !== configSha256) throw new Error('Quota journal belongs to a different config proof');
    const utcDay = new Date().toISOString().slice(0, 10);
    const historicalRows: JournalRow[] = [];
    for (const prior of priorJournalFiles) {
      const bytes = await readFile(prior.path);
      if (sha256(bytes) !== prior.expectedHash) throw new Error('Prior quota journal hash does not match');
      const priorRows = parseJournal(bytes);
      for (const row of priorRows) {
        if (row.model !== config.model || !row.proofSha256 || !/^[a-f0-9]{64}$/u.test(row.proofSha256) || !isInt(row.at)) {
          throw new Error('Prior quota journal is not bound to the verified provider proof');
        }
      }
      historicalRows.push(...priorRows);
    }
    guard.restore([...historicalRows, ...currentRows], utcDay);
    await guard.writeJournal({ event: 'ARMED', schemaVersion: journalSchemaVersion, model: config.model, at: Date.now(),
      remainingRequests: Math.max(0, config.maxRequests - guard.snapshot().calls),
      remainingBatchTokens: Math.max(0, config.batchTokenBudget - guard.snapshot().usedTokens - guard.snapshot().reservedTokens) });
  } catch (error) { throw error; }
  return guard;
}
function relativeRoot(path: string) { return relative(root, resolve(path)); }
function parseJournal(bytes: Uint8Array): JournalRow[] {
  return Buffer.from(bytes).toString('utf8').split(/\r?\n/u).filter(Boolean).map(line => JSON.parse(line) as JournalRow);
}
async function install() {
  const configPath = process.env.NEXEDU_WP09_QUOTA_CONFIG;
  if (!configPath) return;
  const guard = await loadGuard(configPath);
  const originalFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url !== endpoint) return originalFetch(input, init);
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined) ?? undefined;
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const body = init?.body;
    const requestBytes = typeof body === 'string' ? Buffer.byteLength(body) : null;
    const requestTokens = requestBytes === null ? null : Math.max(1, Math.ceil(requestBytes / 3));
    const shapeError = (outputTokens?: unknown) => new QuotaAdmissionDeniedError({ predicate: 'REQUEST_SHAPE', requestBytes,
      estimatedInputTokens: requestTokens, estimatedOutputTokens: isInt(outputTokens) ? outputTokens : null,
      estimatedTpmTokens: requestTokens === null || !isInt(outputTokens) ? null : requestTokens + outputTokens });
    if (method !== 'POST' || typeof body !== 'string') {
      const error = shapeError(); await guard.recordDenial(error); throw error;
    }
    let payload: Record<string, unknown>;
    try { payload = JSON.parse(body) as Record<string, unknown>; } catch {
      const error = shapeError(); await guard.recordDenial(error); throw error;
    }
    try { guard.validateRequest(payload.model, payload.max_completion_tokens, requestBytes); }
    catch (value) {
      const error = value instanceof QuotaAdmissionDeniedError ? value : shapeError(payload.max_completion_tokens);
      await guard.recordDenial(error); throw error;
    }
    let reservation: Reservation;
    try { reservation = await guard.reserve(signal, requestTokens!, requestBytes, payload.max_completion_tokens as number); }
    catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error;
      const denial = error instanceof QuotaAdmissionDeniedError ? error : new QuotaAdmissionDeniedError({ predicate: 'RESERVATION_FAILED',
        requestBytes, estimatedInputTokens: requestTokens, estimatedOutputTokens: payload.max_completion_tokens as number,
        estimatedTpmTokens: requestTokens! + (payload.max_completion_tokens as number) });
      await guard.recordDenial(denial);
      throw denial;
    }
    try {
      const response = await originalFetch(input, { ...init, redirect: 'error' });
      const headers = headersSnapshot(response.headers);
      if (!response.ok) {
        await guard.halt('PROVIDER_HTTP_FAILURE', reservation, response.status, headers);
        return response;
      }
      const usage = await usageFrom(response, signal ?? undefined);
      await guard.settle(reservation, { status: response.status, usage, headers });
      return response;
    } catch {
      await guard.halt('PROVIDER_NETWORK_FAILURE', reservation);
      throw new Error('Quota guarded Groq request failed');
    }
  }) as typeof fetch;
}

if (process.env.NEXEDU_WP09_QUOTA_CONFIG) await install();
