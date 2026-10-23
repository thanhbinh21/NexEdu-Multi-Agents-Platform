import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync, rmSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MODEL = 'gemini-3.1-flash-lite';
const API_HOST = 'generativelanguage.googleapis.com';
const API_ROOT = `https://${API_HOST}/v1beta/models/${MODEL}`;
const MAX_TASKS = 3;
const MAX_DECISIONS = 24;
const MAX_REQUESTS = 48;
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

type Quotas = { rpm: number; rpd: number; tpm: number; tpd?: number };
export type GeminiQuotaProof = {
  observedAt: string; source: 'PO_DIRECT_GEMINI_AI_STUDIO_CONFIRMATION' | 'AUTHENTICATED_GEMINI_AI_STUDIO_BROWSER_OBSERVATION'; plan: 'Free'; monthlyUsd: 0;
  project: string; model: typeof MODEL; limits: Quotas;
  headroom: Quotas;
  headroomBasis?: 'CURRENT_VERIFIED_REMAINING' | 'PO_AUTHORIZED_BOUNDED_CEILINGS';
};
export type GeminiQuotaConfig = {
  schemaVersion: 1; provider: 'gemini'; model: typeof MODEL; freeTierVerified: true; paidUsd: 0;
  proofPath: string; proofSha256: string;
  maxTasks: number; maxDecisions: number; maxRequests: number; maxRequestBytes: number;
  maxInputTokens: number; maxOutputTokens: number; rpm: number; rpd: number; tpm: number; tpd?: number;
  logPath: string;
};
export type GeminiQuotaJournalRow = {
  event: 'ARMED' | 'RESERVE' | 'SETTLE' | 'HALT' | 'UNKNOWN';
  schemaVersion: 1; model: typeof MODEL; id?: string; phase?: 'countTokens' | 'generateContent';
  at: number; configSha256?: string; proofSha256?: string; pid?: number;
  requestBytes?: number; requestSha256?: string; requestNumber?: number;
  countedTokens?: number; reservedTokens?: number; actualInputTokens?: number; actualOutputTokens?: number; actualTokens?: number;
  status?: number | null; reason?: string; responseBytes?: number; responseSha256?: string;
};
type GuardOptions = { now?: () => number; writeJournal?: (row: GeminiQuotaJournalRow) => Promise<void> };
type ActivePair = { id: string; stage: 'COUNT' | 'GENERATE'; countedTokens?: number; expectedGenerateSha256?: string; reservedTokens?: number };

const sha256 = (value: Uint8Array | string) => createHash('sha256').update(value).digest('hex');
const isInteger = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;
const isPositiveInteger = (value: unknown): value is number => isInteger(value) && value > 0;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const emptyQuotas = (a: Quotas, b: Quotas) => ['rpm', 'rpd', 'tpm'].some(key => !isPositiveInteger(a[key as keyof Quotas]) || !isPositiveInteger(b[key as keyof Quotas]))
  || (a.tpd !== undefined && !isPositiveInteger(a.tpd)) || (b.tpd !== undefined && !isPositiveInteger(b.tpd));

export function validateGeminiQuotaConfig(input: unknown, proofBytes: Uint8Array, now = Date.now()): true {
  if (!isRecord(input)) throw new Error('Gemini quota config is invalid');
  const config = input as unknown as GeminiQuotaConfig;
  if (config.schemaVersion !== 1 || config.provider !== 'gemini' || config.model !== MODEL || config.freeTierVerified !== true || config.paidUsd !== 0) {
    throw new Error('Gemini quota config must pin the approved Free model and zero paid spend');
  }
  if (!config.proofPath || !/^[a-f0-9]{64}$/u.test(config.proofSha256) || sha256(proofBytes) !== config.proofSha256) {
    throw new Error('Gemini quota proof hash does not match');
  }
  const proof = JSON.parse(Buffer.from(proofBytes).toString('utf8')) as GeminiQuotaProof;
  const observedAt = Date.parse(proof.observedAt);
  const headroomBasis = proof.headroomBasis ?? 'CURRENT_VERIFIED_REMAINING';
  if (!Number.isFinite(observedAt) || observedAt > now || now - observedAt > 24 * 60 * 60 * 1000
    || !['PO_DIRECT_GEMINI_AI_STUDIO_CONFIRMATION', 'AUTHENTICATED_GEMINI_AI_STUDIO_BROWSER_OBSERVATION'].includes(proof.source)
    || proof.plan !== 'Free' || proof.monthlyUsd !== 0
    || typeof proof.project !== 'string' || !proof.project.trim() || proof.model !== MODEL
    || !['CURRENT_VERIFIED_REMAINING', 'PO_AUTHORIZED_BOUNDED_CEILINGS'].includes(headroomBasis)
    || headroomBasis === 'PO_AUTHORIZED_BOUNDED_CEILINGS' && proof.source !== 'PO_DIRECT_GEMINI_AI_STUDIO_CONFIRMATION'
    || !proof.limits || !proof.headroom || emptyQuotas(proof.limits, proof.headroom)) {
    throw new Error('Gemini quota proof does not confirm the approved Free project/model quota evidence');
  }
  for (const bucket of ['rpm', 'rpd', 'tpm', 'tpd'] as const) {
    const limit = proof.limits[bucket]; const headroom = proof.headroom[bucket]; const requested = config[bucket];
    if (headroom !== undefined && (limit === undefined || headroom > limit || !isPositiveInteger(requested) || requested > headroom)) {
      throw new Error(`Gemini ${bucket} headroom does not cover the approved ceiling`);
    }
    if ((limit === undefined) !== (headroom === undefined) || (requested !== undefined && headroom === undefined)) {
      throw new Error(`Gemini ${bucket} quota evidence is incomplete`);
    }
  }
  if (!isPositiveInteger(config.maxTasks) || config.maxTasks > MAX_TASKS
    || !isPositiveInteger(config.maxDecisions) || config.maxDecisions > MAX_DECISIONS
    || !isPositiveInteger(config.maxRequests) || config.maxRequests > MAX_REQUESTS
    || config.maxRequests > config.maxDecisions * 2
    || !isPositiveInteger(config.maxRequestBytes) || config.maxRequestBytes > 48_000
    || !isPositiveInteger(config.maxInputTokens) || config.maxInputTokens > 131_072
    || !isPositiveInteger(config.maxOutputTokens) || config.maxOutputTokens > 1024
    || !isPositiveInteger(config.rpm) || !isPositiveInteger(config.rpd) || !isPositiveInteger(config.tpm)
    || config.rpm > config.rpd || config.maxRequests > config.rpd
    || config.tpd !== undefined && !isPositiveInteger(config.tpd)
    || !config.logPath) throw new Error('Gemini quota ceilings exceed the approved bounded diagnostic');
  return true;
}

export class GeminiQuotaGuard {
  private readonly now: () => number;
  private readonly write: (row: GeminiQuotaJournalRow) => Promise<void>;
  private requests = 0;
  private usedTokens = 0;
  private reservedTokens = 0;
  private decisions = 0;
  private requestTimes: number[] = [];
  private tokenTimes: { at: number; tokens: number }[] = [];
  private active: ActivePair | null = null;
  private halted = false;
  private reason: string | null = null;

  constructor(readonly config: GeminiQuotaConfig, readonly proof: GeminiQuotaProof, options: GuardOptions = {}) {
    this.now = options.now ?? Date.now;
    this.write = options.writeJournal ?? (async () => undefined);
  }

  snapshot() {
    this.trim();
    return { requests: this.requests, decisions: this.decisions, usedTokens: this.usedTokens, reservedTokens: this.reservedTokens,
      rpmUsed: this.requestTimes.length, tpmUsed: this.tokenTimes.reduce((n, row) => n + row.tokens, 0),
      active: this.active !== null, halted: this.halted, haltReason: this.reason };
  }

  async intercept(input: RequestInfo | URL, init: RequestInit | undefined, originalFetch: typeof fetch): Promise<Response> {
    const rawUrl = input instanceof Request ? input.url : String(input);
    let url: URL;
    try { url = new URL(rawUrl); } catch { return originalFetch(input, init); }
    if (url.hostname !== API_HOST) return originalFetch(input, init);
    const phase = url.href === `${API_ROOT}:countTokens` ? 'countTokens'
      : url.href === `${API_ROOT}:generateContent` ? 'generateContent' : undefined;
    if (!phase) return this.stop('UNAPPROVED_GEMINI_ENDPOINT');
    this.assertActive();
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const body = init?.body;
    if (method !== 'POST' || typeof body !== 'string') return this.stop('REQUEST_SHAPE');
    const bodyBytes = Buffer.byteLength(body, 'utf8');
    if (bodyBytes > this.config.maxRequestBytes) return this.stop('REQUEST_TOO_LARGE');
    let payload: unknown;
    try { payload = JSON.parse(body); } catch { return this.stop('REQUEST_SHAPE'); }
    if (phase === 'countTokens') return this.countTokens(payload, body, bodyBytes, input, init, originalFetch);
    return this.generate(payload, body, bodyBytes, input, init, originalFetch);
  }

  private async countTokens(payload: unknown, body: string, bodyBytes: number, input: RequestInfo | URL, init: RequestInit | undefined, originalFetch: typeof fetch) {
    if (this.active) return this.stop('REQUEST_PAIR_MISMATCH');
    const envelope = isRecord(payload) && Object.keys(payload).length === 1 && isRecord(payload.generateContentRequest)
      ? payload.generateContentRequest : undefined;
    if (!envelope || envelope.model !== `models/${MODEL}` || !isRecord(envelope.generationConfig)
      || envelope.generationConfig.maxOutputTokens !== this.config.maxOutputTokens) return this.stop('REQUEST_SHAPE');
    const generatePayload = { ...envelope }; delete generatePayload.model;
    const expectedGenerateSha256 = sha256(JSON.stringify(generatePayload));
    const id = randomUUID();
    this.active = { id, stage: 'COUNT', expectedGenerateSha256 };
    try { await this.reserveRequest(id, 'countTokens', bodyBytes, body); }
    catch { await this.halt('LOCAL_QUOTA_DENIAL', id, 'countTokens'); throw new Error('Gemini quota local request ceiling reached'); }
    let response: Response;
    try { response = await originalFetch(input, { ...init, redirect: 'error' }); }
    catch { return this.unknown(id, 'countTokens', 'PROVIDER_NETWORK_UNKNOWN'); }
    if (!response.ok) { await this.halt('PROVIDER_HTTP_FAILURE', id, 'countTokens', response.status); return response; }
    let envelopeResponse: unknown;
    try { envelopeResponse = await readJsonBounded(response.clone()); }
    catch { return this.unknown(id, 'countTokens', 'COUNT_RESPONSE_UNKNOWN', response.status); }
    const counted = isRecord(envelopeResponse) ? envelopeResponse.totalTokens : undefined;
    if (!isInteger(counted)) return this.unknown(id, 'countTokens', 'COUNT_TOKENS_INVALID', response.status);
    if (counted > this.config.maxInputTokens) {
      await this.halt('INPUT_BOUND_EXCEEDED', id, 'countTokens', response.status, { countedTokens: counted });
      return response;
    }
    const reservation = counted + this.config.maxOutputTokens;
    if (reservation > this.config.tpm || this.snapshot().tpmUsed + reservation > this.config.tpm
      || this.config.tpd !== undefined && this.usedTokens + this.reservedTokens + reservation > this.config.tpd) {
      await this.halt('TOKEN_HEADROOM_EXCEEDED', id, 'countTokens', response.status, { countedTokens: counted, reservedTokens: reservation });
      return response;
    }
    this.active = { ...this.active!, stage: 'GENERATE', countedTokens: counted, reservedTokens: reservation };
    await this.journal({ event: 'SETTLE', schemaVersion: 1, model: MODEL, id, phase: 'countTokens', status: response.status,
      countedTokens: counted, responseBytes: response.headers.get('content-length') ? Number(response.headers.get('content-length')) : undefined,
      at: this.now() });
    return response;
  }

  private async generate(payload: unknown, body: string, bodyBytes: number, input: RequestInfo | URL, init: RequestInit | undefined, originalFetch: typeof fetch) {
    const active = this.active;
    if (!active || active.stage !== 'GENERATE' || active.expectedGenerateSha256 !== sha256(body)) return this.stop('REQUEST_PAIR_MISMATCH');
    const count = active.countedTokens!; const reserve = active.reservedTokens!;
    if (!isRecord(payload) || !isRecord(payload.generationConfig) || payload.generationConfig.maxOutputTokens !== this.config.maxOutputTokens) {
      return this.stop('REQUEST_SHAPE');
    }
    try { await this.reserveRequest(active.id, 'generateContent', bodyBytes, body, reserve); }
    catch (error) { await this.halt('LOCAL_QUOTA_DENIAL', active.id, 'generateContent'); throw error; }
    this.reservedTokens = reserve;
    let response: Response;
    try { response = await originalFetch(input, { ...init, redirect: 'error' }); }
    catch { return this.unknown(active.id, 'generateContent', 'PROVIDER_NETWORK_UNKNOWN'); }
    if (!response.ok) { await this.halt('PROVIDER_HTTP_FAILURE', active.id, 'generateContent', response.status); return response; }
    let raw: Uint8Array;
    let envelope: unknown;
    try { raw = await readBytesBounded(response.clone()); envelope = JSON.parse(Buffer.from(raw).toString('utf8')); }
    catch { return this.unknown(active.id, 'generateContent', 'GENERATION_RESPONSE_UNKNOWN', response.status); }
    const usage = isRecord(envelope) && isRecord(envelope.usageMetadata) ? usageFrom(envelope.usageMetadata) : undefined;
    if (!usage || usage.inputTokens > this.config.maxInputTokens || usage.inputTokens + usage.outputTokens !== usage.totalTokens || usage.totalTokens > reserve
      || usage.outputTokens > this.config.maxOutputTokens || usage.totalTokens > this.config.tpm
      || this.config.tpd !== undefined && this.usedTokens + usage.totalTokens > this.config.tpd) {
      return this.unknown(active.id, 'generateContent', 'UNKNOWN_USAGE', response.status, { responseBytes: raw.byteLength, responseSha256: sha256(raw) });
    }
    this.usedTokens += usage.totalTokens; this.reservedTokens = 0; this.tokenTimes.push({ at: this.now(), tokens: usage.totalTokens });
    this.active = null;
    await this.journal({ event: 'SETTLE', schemaVersion: 1, model: MODEL, id: active.id, phase: 'generateContent', status: response.status,
      countedTokens: count, actualInputTokens: usage.inputTokens, actualOutputTokens: usage.outputTokens, actualTokens: usage.totalTokens,
      responseBytes: raw.byteLength, responseSha256: sha256(raw), at: this.now() });
    return response;
  }

  private async reserveRequest(id: string, phase: 'countTokens' | 'generateContent', requestBytes: number, body: string, reservedTokens = 0) {
    this.assertActive(); this.trim();
    if (this.requests >= this.config.maxRequests || this.decisions >= this.config.maxDecisions
      || this.requestTimes.length >= this.config.rpm || this.requests >= this.config.rpd) throw new Error('Gemini quota local request ceiling reached');
    if (phase === 'generateContent' && this.snapshot().tpmUsed + reservedTokens > this.config.tpm) throw new Error('Gemini quota local TPM ceiling reached');
    const at = this.now();
    await this.journal({ event: 'RESERVE', schemaVersion: 1, model: MODEL, id, phase, requestBytes, requestSha256: sha256(body),
      reservedTokens: reservedTokens || undefined, requestNumber: this.requests + 1, at });
    this.requests += 1; this.requestTimes.push(at);
    if (phase === 'generateContent') { this.reservedTokens = reservedTokens; this.decisions += 1; }
  }

  private assertActive() { if (this.halted) throw new Error(`Gemini quota guard halted: ${this.reason}`); }
  private async journal(row: GeminiQuotaJournalRow) {
    try { await this.write(row); }
    catch { this.halted = true; this.reason ??= 'JOURNAL_FAILURE'; throw new Error('Gemini quota guard halted: JOURNAL_FAILURE'); }
  }
  private async stop(reason: string): Promise<never> { await this.halt(reason); throw new Error(`Gemini quota guard halted: ${reason}`); }
  private async unknown(id: string, phase: 'countTokens' | 'generateContent', reason: string, status?: number, extra: Partial<GeminiQuotaJournalRow> = {}): Promise<never> {
    await this.journal({ event: 'UNKNOWN', schemaVersion: 1, model: MODEL, id, phase, status, reason, at: this.now(), ...extra });
    await this.halt(reason, id, phase, status, extra);
    throw new Error(`Gemini quota guard halted: ${reason}`);
  }
  private async halt(reason: string, id?: string, phase?: 'countTokens' | 'generateContent', status?: number, extra: Partial<GeminiQuotaJournalRow> = {}) {
    this.halted = true; this.reason ??= reason;
    await this.journal({ event: 'HALT', schemaVersion: 1, model: MODEL, id, phase, status: status !== undefined && status <= 599 ? status : null,
      reason, reservedTokens: this.reservedTokens || extra.reservedTokens, at: this.now(), ...extra });
  }
  private trim() {
    const cutoff = this.now() - 60_000;
    this.requestTimes = this.requestTimes.filter(at => at > cutoff);
    this.tokenTimes = this.tokenTimes.filter(row => row.at > cutoff);
  }

  restore(rows: GeminiQuotaJournalRow[]) {
    let active: ActivePair | null = null;
    for (const row of rows) {
      if (row.schemaVersion !== 1 || row.model !== MODEL) { this.halted = true; this.reason ??= 'INVALID_JOURNAL'; continue; }
      if (row.event === 'RESERVE') {
        if (!row.id || !row.phase || !isInteger(row.at) || !isInteger(row.requestBytes) || !/^[a-f0-9]{64}$/u.test(row.requestSha256 ?? '')
          || active && active.id !== row.id) { this.halted = true; this.reason ??= 'INVALID_JOURNAL'; continue; }
        this.requests += 1; this.requestTimes.push(row.at);
        if (row.phase === 'countTokens') active = { id: row.id, stage: 'COUNT' };
        else if (active?.id === row.id && active.stage === 'GENERATE' && isInteger(row.reservedTokens)) {
          active.stage = 'GENERATE'; active.reservedTokens = row.reservedTokens; this.reservedTokens = row.reservedTokens; this.decisions += 1;
        } else { this.halted = true; this.reason ??= 'INVALID_JOURNAL'; }
      } else if (row.event === 'SETTLE' && row.phase === 'countTokens' && active !== null && active.id === row.id && active.stage === 'COUNT'
        && isInteger(row.countedTokens) && row.countedTokens <= this.config.maxInputTokens) {
        active.stage = 'GENERATE'; active.countedTokens = row.countedTokens;
      } else if (row.event === 'SETTLE' && row.phase === 'generateContent' && active !== null && active.id === row.id && active.stage === 'GENERATE'
        && isInteger(row.actualTokens) && isInteger(row.actualInputTokens) && isInteger(row.actualOutputTokens)
        && row.countedTokens === active.countedTokens && row.actualInputTokens <= this.config.maxInputTokens
        && row.actualOutputTokens <= this.config.maxOutputTokens && active.reservedTokens !== undefined && row.actualTokens <= active.reservedTokens
        && row.actualTokens === row.actualInputTokens + row.actualOutputTokens) {
        this.usedTokens += row.actualTokens; this.tokenTimes.push({ at: row.at, tokens: row.actualTokens });
        this.reservedTokens = 0; active = null;
      } else if (row.event === 'UNKNOWN' || row.event === 'HALT') {
        this.halted = true; this.reason ??= typeof row.reason === 'string' ? row.reason : 'PERSISTED_HALT';
      } else if (row.event !== 'ARMED') { this.halted = true; this.reason ??= 'INVALID_JOURNAL'; }
    }
    this.active = active;
    if (active) { this.halted = true; this.reason ??= 'INTERRUPTED_PROVIDER_REQUEST'; }
    this.trim();
    if (this.requests > this.config.maxRequests || this.usedTokens + this.reservedTokens > (this.config.tpd ?? Number.MAX_SAFE_INTEGER)) {
      this.halted = true; this.reason ??= 'PERSISTED_BUDGET_EXCEEDED';
    }
  }
}

export function installGeminiQuotaGuard(guard: GeminiQuotaGuard, originalFetch: typeof fetch = globalThis.fetch.bind(globalThis)) {
  const previous = globalThis.fetch;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => guard.intercept(input, init, originalFetch)) as typeof fetch;
  return () => { globalThis.fetch = previous; };
}

async function durableJournal(path: string, row: GeminiQuotaJournalRow) {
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
      try { pid = Number((await readFile(lockPath, 'utf8')).trim()); } catch { throw new Error('Gemini quota lock cannot be verified'); }
      if (!Number.isSafeInteger(pid) || pid <= 0) throw new Error('Gemini quota lock is invalid');
      try { process.kill(pid, 0); throw new Error('Another process owns the Gemini quota journal'); }
      catch (error) {
        if (error instanceof Error && error.message.includes('owns the Gemini quota journal')) throw error;
        if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw new Error('Gemini quota lock owner cannot be verified');
      }
      if (!existsSync(path)) throw new Error('Gemini quota journal is missing after an earlier guard start');
      await rm(lockPath, { force: true });
    }
  }
  throw new Error('Gemini quota journal lock is busy');
}

function insideRoot(path: string) { const relativePath = relative(root, resolve(path)); return relativePath && !relativePath.startsWith('..') ? relativePath : ''; }
function parseJournal(bytes: Uint8Array): GeminiQuotaJournalRow[] {
  return Buffer.from(bytes).toString('utf8').split(/\r?\n/u).filter(Boolean).map(line => JSON.parse(line) as GeminiQuotaJournalRow);
}

export async function loadGeminiQuotaGuard(configPath: string) {
  const resolvedConfig = isAbsolute(configPath) ? configPath : resolve(root, configPath);
  if (!insideRoot(resolvedConfig)) throw new Error('Gemini quota config must remain inside the repository');
  const configBytes = await readFile(resolvedConfig);
  const config = JSON.parse(configBytes.toString('utf8')) as GeminiQuotaConfig;
  const proofPath = resolve(root, config.proofPath);
  if (!insideRoot(proofPath)) throw new Error('Gemini quota proof must remain inside the repository');
  const proofBytes = await readFile(proofPath);
  validateGeminiQuotaConfig(config, proofBytes);
  const proof = JSON.parse(proofBytes.toString('utf8')) as GeminiQuotaProof;
  const journalPath = resolve(root, config.logPath);
  if (!insideRoot(journalPath) || journalPath === resolvedConfig || journalPath === proofPath) throw new Error('Gemini quota journal must be a distinct repository file');
  const configSha256 = sha256(configBytes); const proofSha256 = config.proofSha256;
  const lockPath = await lockJournal(journalPath);
  const write = (row: GeminiQuotaJournalRow) => durableJournal(journalPath, { ...row, pid: process.pid, configSha256, proofSha256 });
  const guard = new GeminiQuotaGuard(config, proof, { writeJournal: write });
  let rows: GeminiQuotaJournalRow[] = [];
  try { rows = parseJournal(await readFile(journalPath)); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  for (const row of rows) if (row.configSha256 !== configSha256 || row.proofSha256 !== proofSha256) throw new Error('Gemini journal belongs to a different quota config/proof');
  guard.restore(rows);
  await write({ event: 'ARMED', schemaVersion: 1, model: MODEL, at: Date.now() });
  process.once('exit', () => { try { rmSync(lockPath, { force: true }); } catch { /* lock cleanup is best effort at process exit */ } });
  return guard;
}

export async function readGeminiQuotaState(configPath: string, repoRoot = root) {
  const resolvedRoot = resolve(repoRoot);
  const resolvedConfig = isAbsolute(configPath) ? resolve(configPath) : resolve(resolvedRoot, configPath);
  const configRelative = relative(resolvedRoot, resolvedConfig);
  if (!configRelative || configRelative.startsWith('..')) throw new Error('Gemini quota config must remain inside the repository');
  const configBytes = await readFile(resolvedConfig);
  const config = JSON.parse(configBytes.toString('utf8')) as GeminiQuotaConfig;
  const proofPath = resolve(resolvedRoot, config.proofPath);
  const proofRelative = relative(resolvedRoot, proofPath);
  if (!proofRelative || proofRelative.startsWith('..')) throw new Error('Gemini quota proof must remain inside the repository');
  const proofBytes = await readFile(proofPath);
  validateGeminiQuotaConfig(config, proofBytes);
  const proof = JSON.parse(proofBytes.toString('utf8')) as GeminiQuotaProof;
  const journalPath = resolve(resolvedRoot, config.logPath);
  const journalRelative = relative(resolvedRoot, journalPath);
  if (!journalRelative || journalRelative.startsWith('..') || journalPath === resolvedConfig || journalPath === proofPath) {
    throw new Error('Gemini quota journal must be a distinct repository file');
  }
  const configSha256 = sha256(configBytes); const proofSha256 = config.proofSha256;
  let rows: GeminiQuotaJournalRow[] = [];
  try { rows = parseJournal(await readFile(journalPath)); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  for (const row of rows) if (row.configSha256 !== configSha256 || row.proofSha256 !== proofSha256) {
    throw new Error('Gemini journal belongs to a different quota config/proof');
  }
  const guard = new GeminiQuotaGuard(config, proof);
  guard.restore(rows);
  let lockPid: number | null = null;
  try { lockPid = Number((await readFile(`${journalPath}.lock`, 'utf8')).trim()); } catch { /* no current lock */ }
  const latestArm = [...rows].reverse().find(row => row.event === 'ARMED');
  const armedPid = Number.isSafeInteger(lockPid) && lockPid! > 0 ? lockPid : null;
  let armedProcessLive = false;
  if (armedPid !== null) {
    try { process.kill(armedPid, 0); armedProcessLive = true; }
    catch (error) { armedProcessLive = (error as NodeJS.ErrnoException).code === 'EPERM'; }
  }
  const armedMatches = Boolean(latestArm && armedProcessLive && latestArm.pid === armedPid
    && latestArm.configSha256 === configSha256 && latestArm.proofSha256 === proofSha256);
  const snapshot = guard.snapshot();
  const headroomBasis = proof.headroomBasis ?? 'CURRENT_VERIFIED_REMAINING';
  const remainingHTTP = Math.max(0, config.maxRequests - snapshot.requests);
  const remainingGenerations = Math.max(0, config.maxDecisions - snapshot.decisions);
  return { ready: armedMatches && !snapshot.halted && !snapshot.active && remainingHTTP > 0 && remainingGenerations > 0,
    halted: snapshot.halted, haltReason: snapshot.haltReason, active: snapshot.active,
    httpRequests: snapshot.requests, generations: snapshot.decisions, remainingHTTP, remainingGenerations,
    nextDispatchAtMs: null, armedPid, armedProcessLive, armedMatches,
    configPath: configRelative, configSha256, proofPath: config.proofPath, proofSha256,
    headroomBasis, headroomVerified: headroomBasis === 'CURRENT_VERIFIED_REMAINING',
    maxTasks: config.maxTasks, maxDecisions: config.maxDecisions, maxRequests: config.maxRequests,
    maxInputTokens: config.maxInputTokens, maxOutputTokens: config.maxOutputTokens,
    model: MODEL, project: proof.project };
}

async function readBytesBounded(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Provider response body is missing');
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const part = await reader.read(); if (part.done) break;
      size += part.value.byteLength; if (size > 1_048_576) throw new Error('Provider response exceeds the usage parse bound');
      chunks.push(part.value);
    }
  } catch (error) { try { await reader.cancel(); } catch { /* already closed */ } throw error; }
  return Buffer.concat(chunks.map(value => Buffer.from(value)));
}
async function readJsonBounded(response: Response): Promise<unknown> { return JSON.parse((await readBytesBounded(response)).toString('utf8')); }
function usageFrom(value: Record<string, unknown>) {
  const prompt = value.promptTokenCount; const toolPrompt = value.toolUsePromptTokenCount ?? 0;
  const candidate = value.candidatesTokenCount; const thoughts = value.thoughtsTokenCount ?? 0; const total = value.totalTokenCount;
  if (![prompt, toolPrompt, candidate, thoughts].every(isInteger)) return undefined;
  const inputTokens = (prompt as number) + (toolPrompt as number); const outputTokens = (candidate as number) + (thoughts as number);
  const totalTokens = inputTokens + outputTokens;
  if (total !== undefined && total !== totalTokens) return undefined;
  return { inputTokens, outputTokens, totalTokens };
}

async function installFromEnvironment() {
  const configPath = process.env.NEXEDU_WP09_GEMINI_QUOTA_CONFIG;
  if (!configPath) return;
  const guard = await loadGeminiQuotaGuard(configPath);
  installGeminiQuotaGuard(guard);
}

if (process.env.NEXEDU_WP09_GEMINI_QUOTA_CONFIG) await installFromEnvironment();
