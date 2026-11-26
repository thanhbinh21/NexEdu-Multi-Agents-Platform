import { readFile, stat } from 'node:fs/promises';
import { z } from 'zod';
import { fetchBounded, serviceBodyHash } from '@lms/nestjs-common';
import { setTimeout as delay } from 'node:timers/promises';
import { aiCapabilityRequestSchema, type AiCapabilityRequest, type AiRequestView } from '@lms/types';
import type { AiUsageProjection } from '../capabilities/ai-capability.service.js';
import { VIBI_MODELS, type VibiModel } from '../agent-core/policies/ai-policy.js';

const hash = z.string().regex(/^[a-f0-9]{64}$/u);
const cap = (max: number) => z.number().int().min(1).max(max);
const MAX_CASE_FILE_BYTES = 12 * 1024 * 1024;
const MAX_VIBI_CASES = 16;
const MAX_VIBI_WINDOW_MS = 45 * 60_000;

const grantSchema = z.object({
  version: z.literal(1),
  grantId: z.string().uuid(),
  actorId: z.string().trim().min(1).max(160),
  accountAlias: z.string().regex(/^[a-z0-9][a-z0-9._-]{0,63}$/u),
  startsAt: z.string().datetime({ offset: true }),
  expiresAt: z.string().datetime({ offset: true }),
  termsVersion: z.string().regex(/^[a-z0-9][a-z0-9._:-]{0,79}$/u),
  dataClass: z.literal('SYNTHETIC_PUBLIC'),
  maxInputTokensPerCall: cap(24_000),
  maxOutputTokensPerCall: cap(6_000),
  maxUsdMicros: cap(1_000_000),
  maxPhysicalCalls: cap(MAX_VIBI_CASES),
  cases: z.array(z.object({
    requestId: z.string().uuid(),
    requestHash: hash,
    model: z.enum(VIBI_MODELS),
  }).strict()).min(1).max(MAX_VIBI_CASES),
}).strict();

export type VibiQualificationGrant = {
  definition: z.infer<typeof grantSchema>;
  expiresAt: number;
};

const caseFileSchema = z.array(z.object({
  request: aiCapabilityRequestSchema,
  model: z.enum(VIBI_MODELS),
}).strict()).min(1).max(MAX_VIBI_CASES);

export type VibiQualificationCase = z.infer<typeof caseFileSchema>[number];

const allowedSchemas: Partial<Record<AiCapabilityRequest['purpose'], readonly string[]>> = {
  'companion-text': ['companion.generation.v1', 'companion.read.v1'],
  'operator-decision': ['operator.decision.v1'],
  'career-intelligence': ['gemini.text.v1'],
  'creator-metadata': ['gemini.text.v1'],
  'creator-metadata-titles': ['gemini.text.v1'],
  'research-text': [
    'research.plan.v1', 'research.plan.v2', 'research.next-action.v1',
    'research.analyze.v2', 'research.synthesize.v1', 'research.synthesize.v2',
  ],
};

export function loadVibiQualificationGrant(env: NodeJS.ProcessEnv = process.env, now = Date.now()): VibiQualificationGrant {
  const raw = env.NEXEDU_VIBI_QUALIFICATION_JSON;
  if (!raw) throw new TypeError('VIBI_QUALIFICATION_GRANT_REQUIRED');
  const definition = grantSchema.parse(JSON.parse(raw));
  const startsAt = Date.parse(definition.startsAt);
  const expiresAt = Date.parse(definition.expiresAt);
  if (!Number.isFinite(startsAt) || startsAt > now || !Number.isFinite(expiresAt) || expiresAt <= now
    || expiresAt - startsAt > MAX_VIBI_WINDOW_MS || definition.cases.length > definition.maxPhysicalCalls
    || new Set(definition.cases.map(({ requestId }) => requestId)).size !== definition.cases.length) {
    throw new TypeError('INVALID_VIBI_QUALIFICATION_GRANT');
  }
  return { definition, expiresAt };
}

export function authorizeVibiQualificationCase(
  grant: VibiQualificationGrant,
  rawRequest: unknown,
  model: VibiModel,
  now = Date.now(),
): AiCapabilityRequest {
  const request = aiCapabilityRequestSchema.parse(rawRequest);
  const item = grant.definition.cases.find((candidate) => candidate.requestId === request.requestId);
  const deadline = Date.parse(request.deadlineAt);
  if (!item || item.model !== model || item.requestHash !== serviceBodyHash(request)
    || request.provenance.source !== 'SYSTEM' || request.provenance.actorId !== grant.definition.actorId
    || Object.keys(request.provenance).some((key) => !['source', 'actorId', 'requestId'].includes(key))
    || request.provenance.requestId !== undefined && request.provenance.requestId !== request.requestId
    || request.resource !== undefined || request.purpose === 'draft-assistance' || !allowedSchemas[request.purpose]?.includes(request.inputSchema)
    || request.routingRequirements !== undefined || request.routingQualificationV1 !== undefined
    || request.dataPolicy !== 'GENERAL' || request.consent.accepted !== true
    || request.consent.profileVersion !== 'vibi-qualification-v1'
    || request.consent.termsVersion !== grant.definition.termsVersion || request.backupConsent !== undefined
    || request.options.maxOutputTokens > grant.definition.maxOutputTokensPerCall || request.options.preferredModel !== undefined
    || !Number.isFinite(deadline) || deadline <= now || deadline > grant.expiresAt) {
    throw new TypeError('VIBI_QUALIFICATION_CASE_NOT_AUTHORIZED');
  }
  return request;
}

export function parseVibiQualificationCases(raw: string, grant: VibiQualificationGrant, now = Date.now()): VibiQualificationCase[] {
  const cases = caseFileSchema.parse(JSON.parse(raw));
  if (cases.length !== grant.definition.cases.length
    || cases.some((item, index) => {
      const expected = grant.definition.cases[index]!;
      return item.request.requestId !== expected.requestId || item.model !== expected.model;
    })) throw new TypeError('VIBI_QUALIFICATION_CASE_ORDER_MISMATCH');
  return cases.map(({ request, model }) => ({ request: authorizeVibiQualificationCase(grant, request, model, now), model }));
}

export async function readVibiQualificationCases(path: string, grant: VibiQualificationGrant, now = Date.now()): Promise<VibiQualificationCase[]> {
  const info = await stat(path);
  if (!info.isFile() || info.size > MAX_CASE_FILE_BYTES) throw new TypeError('VIBI_QUALIFICATION_CASE_FILE_TOO_LARGE');
  const raw = await readFile(path, 'utf8');
  if (Buffer.byteLength(raw, 'utf8') > MAX_CASE_FILE_BYTES) throw new TypeError('VIBI_QUALIFICATION_CASE_FILE_TOO_LARGE');
  return parseVibiQualificationCases(raw, grant, now);
}

export type VibiQualificationOutcome = {
  status: 'COMPLETE' | 'STOPPED';
  completedCases: number;
  stopReason?: string;
  actualUsdMicros: string;
  reservedUsdMicros: string;
  physicalCalls: number;
  gatewayUsdMicros?: string;
  cases: Array<{ requestId: string; model: VibiModel; status: string; costBasis: 'REPORTED' | 'ESTIMATED' | 'MISSING'; actualUsdMicros: string; reservedUsdMicros: string;
    wallMs: number; inputTokens?: number; outputTokens?: number; cachedTokens?: number; reasoningTokens?: number }>;
};

const gatewayUsageSchema = z.object({
  quota: z.object({ unit: z.literal('USD') }),
  usage: z.object({ range: z.object({ requests: z.number().int().nonnegative(), cost: z.number().finite().nonnegative(),
    input_tokens: z.number().int().nonnegative(), output_tokens: z.number().int().nonnegative() }) }),
});

type VibiUsageTotals = { inputTokens: number; outputTokens: number };
export async function createVibiUsageReconciler(grant: VibiQualificationGrant, signal: AbortSignal) {
  const apiKey = process.env.VIBI_API_KEY?.trim();
  if (!apiKey) throw new TypeError('VIBI_QUALIFICATION_KEY_REQUIRED');
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' });
  const body = JSON.stringify({ apiKey, startDate: date.format(new Date(grant.definition.startsAt)), endDate: date.format(grant.expiresAt) });
  const readUsage = async () => {
    // This is the read-only endpoint used by Vibi's own usage checker.
    const response = await fetchBounded('https://vibi.top/docs-setup/api/usage', {
      method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json' }, body, signal,
    }, { deadlineAt: Math.min(Date.now() + 10_000, grant.expiresAt), maxRequestBytes: 4_096, maxResponseBytes: 256_000, now: Date.now });
    if (!response.ok) throw new TypeError('VIBI_QUALIFICATION_GATEWAY_USAGE_UNAVAILABLE');
    return gatewayUsageSchema.parse(await response.json()).usage.range;
  };
  const baseline = await readUsage();
  return async (physicalCalls: number, ledgerUsdMicros: bigint, tokens: VibiUsageTotals): Promise<bigint | undefined> => {
    let usage = await readUsage();
    if (usage.requests - baseline.requests < physicalCalls) {
      await delay(750, undefined, { signal });
      usage = await readUsage();
    }
    if (usage.requests - baseline.requests !== physicalCalls || usage.input_tokens - baseline.input_tokens !== tokens.inputTokens
      || usage.output_tokens - baseline.output_tokens !== tokens.outputTokens) return undefined;
    const observed = Math.round((usage.cost - baseline.cost) * 1_000_000);
    if (!Number.isSafeInteger(observed) || observed < 0 || observed > grant.definition.maxUsdMicros) return undefined;
    const actual = BigInt(observed);
    // The provider rounds quota points and the local ledger rounds input and output separately.
    const difference = actual > ledgerUsdMicros ? actual - ledgerUsdMicros : ledgerUsdMicros - actual;
    return difference <= BigInt(4 * physicalCalls) ? actual : undefined;
  };
}

export async function runVibiQualificationCases(
  cases: readonly VibiQualificationCase[],
  submit: (item: VibiQualificationCase) => Promise<AiRequestView>,
  readback: (requestId: string) => Promise<AiUsageProjection>,
  grant?: VibiQualificationGrant,
  reconcile?: (physicalCalls: number, ledgerUsdMicros: bigint, tokens: VibiUsageTotals) => Promise<bigint | undefined>,
): Promise<VibiQualificationOutcome> {
  let actual = 0n;
  let reserved = 0n;
  let physicalCalls = 0;
  let completedCases = 0;
  const totals: VibiUsageTotals = { inputTokens: 0, outputTokens: 0 };
  let gatewayUsdMicros: bigint | undefined;
  const outcomes: VibiQualificationOutcome['cases'] = [];
  for (const item of cases) {
    if (grant && (Date.now() >= grant.expiresAt || Date.now() >= Date.parse(item.request.deadlineAt))) return stopped('GRANT_OR_CASE_EXPIRED');
    let view: AiRequestView;
    const startedAt = Date.now();
    try { view = await submit(item); } catch { view = { requestId: item.request.requestId, status: 'UNKNOWN', expiresAt: item.request.deadlineAt }; }
    const wallMs = Date.now() - startedAt;
    let ledger: AiUsageProjection;
    try { ledger = await readback(item.request.requestId); } catch { return stopped('LEDGER_READBACK_FAILED'); }
    if (view.status === 'FAILED' && ledger.dispatchCertainty === 'NOT_SENT' && ledger.generateDispatchState === 'NOT_SENT'
      && ledger.physicalPhases?.length === 0 && ledger.actualUsdMicros === '0' && ledger.reservedUsdMicros === '0') {
      return stopped('NOT_DISPATCHED');
    }
    const costBasis = ledger.costBasis;
    if (!/^\d+$/u.test(ledger.actualUsdMicros) || !/^\d+$/u.test(ledger.reservedUsdMicros)
      || !Array.isArray(ledger.physicalPhases) || ledger.physicalPhases.length !== 1
      || ledger.physicalPhases[0]?.phase !== 'GENERATE' || costBasis === undefined) return stopped('LEDGER_STATE_UNCERTAIN');
    const caseActual = BigInt(ledger.actualUsdMicros);
    const caseReserved = BigInt(ledger.reservedUsdMicros);
    actual += caseActual;
    reserved += caseReserved;
    physicalCalls += ledger.physicalPhases.length;
    const usage = {
      ...(ledger.inputTokens !== undefined ? { inputTokens: ledger.inputTokens } : {}),
      ...(ledger.outputTokens !== undefined ? { outputTokens: ledger.outputTokens } : {}),
      ...(ledger.cachedTokens !== undefined ? { cachedTokens: ledger.cachedTokens } : {}),
      ...(ledger.reasoningTokens !== undefined ? { reasoningTokens: ledger.reasoningTokens } : {}),
    };
    if (Object.values(usage).some((value) => !Number.isSafeInteger(value) || value < 0)) return stopped('LEDGER_STATE_UNCERTAIN');
    outcomes.push({ requestId: item.request.requestId, model: item.model, status: view.status,
      costBasis, wallMs, actualUsdMicros: ledger.actualUsdMicros,
      reservedUsdMicros: ledger.reservedUsdMicros, ...usage });
    if (caseActual + caseReserved > BigInt(Number.MAX_SAFE_INTEGER)
      || caseActual + caseReserved > BigInt(grant?.definition.maxUsdMicros ?? Number.MAX_SAFE_INTEGER)) return stopped('COST_CAP_EXCEEDED');
    if (grant && (actual + reserved > BigInt(grant.definition.maxUsdMicros)
      || physicalCalls > grant.definition.maxPhysicalCalls)) return stopped('GRANT_CAP_EXCEEDED');
    if (view.status !== 'SETTLED' || view.requestId !== item.request.requestId) {
      if (reconcile) await reconcile(physicalCalls, actual, totals).catch(() => undefined);
      return stopped(view.status === 'UNKNOWN' ? 'OUTCOME_UNKNOWN' : 'NOT_SETTLED');
    }
    if (costBasis === 'MISSING') return stopped('COST_BASIS_MISSING');
    if (grant && (usage.inputTokens === undefined || usage.outputTokens === undefined
      || usage.inputTokens > grant.definition.maxInputTokensPerCall || usage.outputTokens > grant.definition.maxOutputTokensPerCall)) {
      return stopped('TOKEN_CAP_EXCEEDED');
    }
    if (ledger.dispatchCertainty !== 'SENT' || ledger.generateDispatchState !== 'SENT'
      || ledger.physicalPhases.some(({ state }) => state !== 'SENT')) return stopped('LEDGER_STATE_UNCERTAIN');
    if (reconcile) {
      if (usage.inputTokens === undefined || usage.outputTokens === undefined) return stopped('LEDGER_STATE_UNCERTAIN');
      totals.inputTokens += usage.inputTokens;
      totals.outputTokens += usage.outputTokens;
      const confirmed = await reconcile(physicalCalls, actual, totals).catch(() => undefined);
      if (confirmed === undefined) return stopped('GATEWAY_ACCOUNTING_UNRECONCILED');
      gatewayUsdMicros = confirmed;
    }
    completedCases += 1;
  }
  return { status: 'COMPLETE', completedCases, actualUsdMicros: String(actual), reservedUsdMicros: String(reserved), physicalCalls, cases: outcomes,
    ...(gatewayUsdMicros === undefined ? {} : { gatewayUsdMicros: String(gatewayUsdMicros) }) };

  function stopped(stopReason: string): VibiQualificationOutcome {
    return { status: 'STOPPED', completedCases, stopReason, actualUsdMicros: String(actual),
      reservedUsdMicros: String(reserved), physicalCalls, cases: outcomes,
      ...(gatewayUsdMicros === undefined ? {} : { gatewayUsdMicros: String(gatewayUsdMicros) }) };
  }
}
