import { Prisma } from '../generated/prisma/index.js';
import type { PrismaService } from '../infrastructure/prisma/prisma.service.js';
type UsageAttempt = { phase: string; dispatchState: string; observedInputTokens: number | null; observedOutputTokens: number | null; observedUsdMicros?: bigint | number | null };
type UsageRequest = { id: string; requestId: string; callerService: string; capability: string; purpose?: string | null; provider: string | null;
  model: string | null; status: string; routingSnapshot: unknown; ownerResourceRef?: string | null; attempts: UsageAttempt[] };
export function usageRange(from?: string, to?: string, now = new Date()) {
  const end = to ? new Date(to) : now;
  const start = from ? new Date(from) : new Date(end.getTime() - 7 * 86_400_000);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start >= end
    || end.getTime() - start.getTime() > 90 * 86_400_000) throw new Error('INVALID_USAGE_RANGE');
  return { from: start, to: end };
}

function snapshot(row: UsageRequest): Record<string, unknown> {
  return row.routingSnapshot && typeof row.routingSnapshot === 'object' && !Array.isArray(row.routingSnapshot)
    ? row.routingSnapshot as Record<string, unknown> : {};
}

function modelSearchPattern(model?: string): string | null {
  const trimmed = model?.trim();
  if (!trimmed) return null;
  return `%${trimmed.replace(/[!%_]/g, '!$&')}%`;
}

function counters(rows: UsageRequest[]) {
  const attempts = rows.flatMap(row => row.attempts);
  // NOT_SENT reservations are admission evidence, not physical upstream consumption.
  const generate = attempts.filter(a => a.phase === 'GENERATE' && !['NOT_SENT', 'RESERVED'].includes(a.dispatchState));
  const known = generate.filter(a => a.observedInputTokens !== null && a.observedOutputTokens !== null);
  const knownInputTokens = generate.reduce((sum, a) => sum + (a.observedInputTokens ?? 0), 0);
  const knownOutputTokens = generate.reduce((sum, a) => sum + (a.observedOutputTokens ?? 0), 0);
  const priced = generate.filter(a => Number(a.observedUsdMicros ?? 0) > 0);
  const estimatedCostUsdMicros = priced.length > 0
    ? priced.reduce((sum, a) => sum + Number(a.observedUsdMicros ?? 0), 0)
    : null;
  const unmeteredRequests = rows.filter(row => ['creator-path-thumbnail', 'transcription'].includes(row.capability)).length;
  const workflows = new Map<string, string[]>();
  for (const row of rows) {
    const root = snapshot(row).fallbackRootRequestId;
    const key = `${row.callerService}:${typeof root === 'string' ? root : row.requestId}`;
    const status = ['THUMBNAIL_SETTLED', 'COMPLETED'].includes(row.status) ? 'SETTLED'
      : row.status === 'THUMBNAIL_UNKNOWN' ? 'UNKNOWN' : ['THUMBNAIL_REJECTED', 'THUMBNAIL_QUOTA'].includes(row.status) ? 'FAILED' : row.status;
    workflows.set(key, [...(workflows.get(key) ?? []), status]);
  }
  let succeeded = 0, failed = 0, unknown = 0, pending = 0;
  for (const states of workflows.values()) {
    if (states.includes('UNKNOWN')) unknown++;
    else if (states.includes('SETTLED')) succeeded++;
    else if (states.every(s => ['FAILED', 'CANCELLED', 'EXPIRED'].includes(s))) failed++;
    else pending++;
  }
  const incomplete = known.length !== generate.length || unmeteredRequests > 0;
  return { providerRequests: rows.length, logicalRequests: workflows.size, physicalGenerateAttempts: unmeteredRequests ? null : generate.length,
    knownPhysicalGenerateAttempts: generate.length, unmeteredRequests,
    physicalUnknownAttempts: attempts.filter(a => a.phase === 'GENERATE' && a.dispatchState === 'UNKNOWN').length,
    countTokenAttempts: attempts.filter(a => a.phase === 'COUNT_TOKENS' && !['NOT_SENT', 'RESERVED'].includes(a.dispatchState)).length,
    inputTokens: incomplete ? null : knownInputTokens, outputTokens: incomplete ? null : knownOutputTokens,
    knownInputTokens, knownOutputTokens, knownTotalTokens: knownInputTokens + knownOutputTokens,
    estimatedCostUsdMicros, pricedAttempts: priced.length, unpricedAttempts: generate.length - priced.length,
    usageKnownAttempts: known.length, usageUnknownAttempts: generate.length - known.length,
    succeeded, failed, pending, unknown, successDenominator: succeeded + failed,
    successRate: succeeded + failed ? succeeded / (succeeded + failed) : null, incomplete };
}

export function summarizeAiUsage(rows: UsageRequest[]) {
  const groups = new Map<string, { capability: string; purpose: string; logicalModel: string | null; model: string | null; gateway: string | null; rows: UsageRequest[] }>();
  for (const row of rows) {
    const provenance = snapshot(row);
    const logicalModel = typeof provenance.logicalModelId === 'string' ? provenance.logicalModelId : row.model;
    const gateway = typeof provenance.gatewayId === 'string' ? provenance.gatewayId : row.provider;
    const capability = row.capability === 'career-intelligence' && provenance.operation === 'ROADMAP_GENERATION' ? 'career-roadmap-generation' : row.capability;
    const purpose = row.purpose === 'MAIN' || row.purpose === 'STUDY' || row.purpose === 'ANALYSIS' ? row.purpose : 'UNATTRIBUTED';
    const key = JSON.stringify([capability, purpose, logicalModel, row.model, gateway]);
    const group = groups.get(key) ?? { capability, purpose, logicalModel, model: row.model, gateway, rows: [] };
    group.rows.push(row);
    groups.set(key, group);
  }
  return { ...counters(rows), outcomeBasis: 'PROVIDER_INFERENCE' as const, productSuccessRate: null,
    groups: [...groups.values()].map(({ rows: groupRows, ...identity }) => ({ ...identity, ...counters(groupRows) })) };
}

/** Aggregate in PostgreSQL: response size depends on day/model groups, not request/attempt volume. */
export async function readAiUsageSummary(db: Pick<PrismaService, '$queryRaw'>, range: ReturnType<typeof usageRange>,
  filter: { capability?: string; model?: string }) {
  const modelPattern = modelSearchPattern(filter.model);
  const rows = await db.$queryRaw<Array<{ identity: Record<string, unknown> | []; counters: Record<string, number> }>>(Prisma.sql`
    WITH journal AS (
      SELECT id, request_id, caller_service, owner_resource_ref,
        CASE WHEN capability = 'career-intelligence' AND routing_snapshot->>'operation' = 'ROADMAP_GENERATION'
          THEN 'career-roadmap-generation' ELSE capability END AS capability,
        purpose,
        provider, model, CASE WHEN status = 'THUMBNAIL_SETTLED' THEN 'SETTLED'
          WHEN status = 'THUMBNAIL_UNKNOWN' THEN 'UNKNOWN' WHEN status IN ('THUMBNAIL_REJECTED','THUMBNAIL_QUOTA') THEN 'FAILED' ELSE status END AS status,
        routing_snapshot, created_at FROM ai_provider_requests
      UNION ALL SELECT 'transcription:' || id, request_id, caller_service, NULL::text, 'transcription', NULL::text, 'gemini', model,
        CASE WHEN status = 'COMPLETED' THEN 'SETTLED' ELSE status END, NULL::jsonb, created_at FROM ai_transcription_requests
    ), scoped AS (
      SELECT r.*, COALESCE(r.routing_snapshot->>'fallbackRootRequestId', r.request_id) AS root,
        jsonb_build_object(
          'day', to_char(r.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD'),
          'userKey', CASE WHEN r.owner_resource_ref ~ 'actor-[a-f0-9]{64}$'
            THEN 'u_' || substring(r.owner_resource_ref FROM 'actor-([a-f0-9]{16})[a-f0-9]{48}$') ELSE NULL END,
          'capability', r.capability,
          'purpose', CASE WHEN r.purpose IN ('MAIN','STUDY','ANALYSIS') THEN r.purpose ELSE 'UNATTRIBUTED' END,
          'logicalModel', COALESCE(r.routing_snapshot->>'logicalModelId', r.model),
          'model', r.model
        ) AS group_identity
      FROM journal r WHERE r.created_at >= ${range.from} AND r.created_at < ${range.to}
        ${filter.capability ? Prisma.sql`AND r.capability = ${filter.capability}` : Prisma.empty}
        ${modelPattern ? Prisma.sql`AND (r.model ILIKE ${modelPattern} ESCAPE '!' OR COALESCE(r.routing_snapshot->>'logicalModelId', '') ILIKE ${modelPattern} ESCAPE '!')` : Prisma.empty}
    ), per_request AS (
      SELECT s.id, s.caller_service, s.root, s.status, s.group_identity,
        CASE WHEN s.capability IN ('transcription', 'creator-path-thumbnail') THEN 1 ELSE 0 END AS unmetered,
        count(a.id) FILTER (WHERE a.phase = 'GENERATE' AND a.dispatch_state NOT IN ('NOT_SENT','RESERVED')) AS generates,
        count(a.id) FILTER (WHERE a.phase = 'COUNT_TOKENS' AND a.dispatch_state NOT IN ('NOT_SENT','RESERVED')) AS counts,
        count(a.id) FILTER (WHERE a.phase = 'GENERATE' AND a.dispatch_state NOT IN ('NOT_SENT','RESERVED')
          AND a.observed_input_tokens IS NOT NULL AND a.observed_output_tokens IS NOT NULL) AS known,
        COALESCE(sum(a.observed_input_tokens) FILTER (WHERE a.phase = 'GENERATE' AND a.dispatch_state NOT IN ('NOT_SENT','RESERVED')),0) AS inputs,
        COALESCE(sum(a.observed_output_tokens) FILTER (WHERE a.phase = 'GENERATE' AND a.dispatch_state NOT IN ('NOT_SENT','RESERVED')),0) AS outputs,
        count(a.id) FILTER (WHERE a.phase = 'GENERATE' AND a.dispatch_state NOT IN ('NOT_SENT','RESERVED')
          AND a.observed_usd_micros IS NOT NULL AND a.observed_usd_micros > 0) AS priced,
        count(a.id) FILTER (WHERE a.phase = 'GENERATE' AND a.dispatch_state = 'UNKNOWN') AS unknown_attempts,
        COALESCE(sum(a.observed_usd_micros) FILTER (WHERE a.phase = 'GENERATE' AND a.dispatch_state NOT IN ('NOT_SENT','RESERVED')
          AND a.observed_usd_micros IS NOT NULL AND a.observed_usd_micros > 0),0) AS usd_micros
      FROM scoped s LEFT JOIN ai_provider_attempts a ON a.request_row_id = s.id
      GROUP BY s.id, s.caller_service, s.root, s.status, s.group_identity, s.capability
    ), entries AS (
      SELECT p.*, p.group_identity AS group_key FROM per_request p
      UNION ALL SELECT p.*, '{}'::jsonb AS group_key FROM per_request p
    ), metrics AS (
      SELECT group_key, count(*) AS requests, sum(generates) AS generates, sum(counts) AS counts,
        sum(known) AS known, sum(inputs) AS inputs, sum(outputs) AS outputs, sum(unmetered) AS unmetered,
        sum(priced) AS priced, sum(unknown_attempts) AS unknown_attempts, sum(usd_micros) AS usd_micros
      FROM entries GROUP BY group_key
    ), lineages AS (
      SELECT group_key, caller_service, root, bool_or(status = 'UNKNOWN') AS unknown,
        bool_or(status = 'SETTLED') AS succeeded, bool_and(status IN ('FAILED','CANCELLED','EXPIRED')) AS failed
      FROM entries GROUP BY group_key, caller_service, root
    ), outcomes AS (
      SELECT group_key, count(*) AS logical,
        count(*) FILTER (WHERE unknown) AS unknown,
        count(*) FILTER (WHERE NOT unknown AND succeeded) AS succeeded,
        count(*) FILTER (WHERE NOT unknown AND NOT succeeded AND failed) AS failed,
        count(*) FILTER (WHERE NOT unknown AND NOT succeeded AND NOT failed) AS pending
      FROM lineages GROUP BY group_key
    ) SELECT m.group_key AS identity, jsonb_build_object(
      'providerRequests', m.requests, 'logicalRequests', o.logical, 'physicalGenerateAttempts', m.generates,
      'countTokenAttempts', m.counts, 'knownInputTokens', m.inputs, 'knownOutputTokens', m.outputs,
      'pricedAttempts', m.priced, 'estimatedUsdMicros', m.usd_micros,
      'physicalUnknownAttempts', m.unknown_attempts,
      'usageKnownAttempts', m.known, 'usageUnknownAttempts', m.generates-m.known,
      'unmeteredRequests', m.unmetered,
      'succeeded', o.succeeded, 'failed', o.failed, 'pending', o.pending, 'unknown', o.unknown
    ) AS counters FROM metrics m JOIN outcomes o USING (group_key)
  `);
  const project = (c: Record<string, number>) => {
    const pricedAttempts = Number(c.pricedAttempts ?? 0);
    const knownPhysicalGenerateAttempts = Number(c.physicalGenerateAttempts ?? 0);
    const knownInputTokens = Number(c.knownInputTokens ?? 0);
    const knownOutputTokens = Number(c.knownOutputTokens ?? 0);
    return {
      ...c,
      providerRequests: Number(c.providerRequests ?? 0),
      inputTokens: c.usageUnknownAttempts || c.unmeteredRequests ? null : knownInputTokens,
      outputTokens: c.usageUnknownAttempts || c.unmeteredRequests ? null : knownOutputTokens,
      knownInputTokens,
      knownOutputTokens,
      knownTotalTokens: knownInputTokens + knownOutputTokens,
      pricedAttempts,
      unpricedAttempts: Math.max(0, knownPhysicalGenerateAttempts - pricedAttempts),
      estimatedCostUsdMicros: pricedAttempts > 0 ? Number(c.estimatedUsdMicros ?? 0) : null,
      knownPhysicalGenerateAttempts,
      physicalGenerateAttempts: c.unmeteredRequests ? null : c.physicalGenerateAttempts,
      incomplete: c.usageUnknownAttempts! > 0 || c.unmeteredRequests! > 0,
      successDenominator: c.succeeded! + c.failed!,
      successRate: c.succeeded! + c.failed! ? c.succeeded! / (c.succeeded! + c.failed!) : null,
    };
  };
  const total = rows.find(row => Array.isArray(row.identity) || Object.keys(row.identity).length === 0);
  if (!total) return { ...summarizeAiUsage([]), outcomeBasis: 'PROVIDER_INFERENCE' as const, productSuccessRate: null };
  return { ...project(total.counters), outcomeBasis: 'PROVIDER_INFERENCE' as const, productSuccessRate: null,
    groups: rows.filter(row => !Array.isArray(row.identity) && Object.keys(row.identity).length > 0).map(row => {
      return { ...row.identity, ...project(row.counters) };
    }) };
}

/** Report-only Neon & synthetic demo history; deliberately excluded from current CPM and quota reads. */
export async function readHistoricalAiUsageSummary(db: Pick<PrismaService, '$queryRaw'>, range: ReturnType<typeof usageRange>,
  filter: { capability?: string; model?: string; source?: string }) {
  const modelPattern = modelSearchPattern(filter.model);
  const rows = await db.$queryRaw<Array<{ identity: Record<string, unknown> | []; counters: Record<string, number> }>>(Prisma.sql`
    WITH scoped AS (
      SELECT r.source_request_id AS id, r.request_id, r.caller_service, r.status, r.created_at, r.latency_ms,
        CASE WHEN r.capability = 'career-intelligence' AND r.routing_snapshot->>'operation' = 'ROADMAP_GENERATION'
          THEN 'career-roadmap-generation' ELSE r.capability END AS capability,
        r.purpose, r.provider, r.model, r.routing_snapshot, r.source,
        COALESCE(r.routing_snapshot->>'fallbackRootRequestId', r.request_id) AS root,
        jsonb_build_object(
          'day', to_char(r.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD'),
          'capability', CASE WHEN r.capability = 'career-intelligence' AND r.routing_snapshot->>'operation' = 'ROADMAP_GENERATION'
            THEN 'career-roadmap-generation' ELSE r.capability END,
          'purpose', CASE WHEN r.purpose IN ('MAIN','STUDY','ANALYSIS') THEN r.purpose ELSE 'UNATTRIBUTED' END,
          'provider', r.provider, 'logicalModel', COALESCE(r.routing_snapshot->>'logicalModelId', r.model), 'model', r.model,
          'source', r.source
        ) AS group_identity
      FROM ai_historical_usage_requests r
      WHERE r.created_at >= ${range.from} AND r.created_at < ${range.to}
        ${filter.capability ? Prisma.sql`AND (CASE WHEN r.capability = 'career-intelligence' AND r.routing_snapshot->>'operation' = 'ROADMAP_GENERATION' THEN 'career-roadmap-generation' ELSE r.capability END) = ${filter.capability}` : Prisma.empty}
        ${modelPattern ? Prisma.sql`AND (r.model ILIKE ${modelPattern} ESCAPE '!' OR COALESCE(r.routing_snapshot->>'logicalModelId', '') ILIKE ${modelPattern} ESCAPE '!')` : Prisma.empty}
        ${filter.source ? Prisma.sql`AND r.source = ${filter.source}` : Prisma.empty}
    ), per_request AS (
      SELECT s.id, s.caller_service, s.root, s.status, s.group_identity,
        count(a.source_attempt_id) FILTER (WHERE a.phase = 'GENERATE' AND a.dispatch_state NOT IN ('NOT_SENT','RESERVED')) AS generates,
        count(a.source_attempt_id) FILTER (WHERE a.phase = 'COUNT_TOKENS' AND a.dispatch_state NOT IN ('NOT_SENT','RESERVED')) AS counts,
        count(a.source_attempt_id) FILTER (WHERE a.phase = 'GENERATE' AND a.dispatch_state NOT IN ('NOT_SENT','RESERVED')
          AND a.observed_input_tokens IS NOT NULL AND a.observed_output_tokens IS NOT NULL) AS known,
        COALESCE(sum(a.observed_input_tokens) FILTER (WHERE a.phase = 'GENERATE' AND a.dispatch_state NOT IN ('NOT_SENT','RESERVED')),0) AS inputs,
        COALESCE(sum(a.observed_output_tokens) FILTER (WHERE a.phase = 'GENERATE' AND a.dispatch_state NOT IN ('NOT_SENT','RESERVED')),0) AS outputs,
        count(a.source_attempt_id) FILTER (WHERE a.phase = 'GENERATE' AND a.dispatch_state NOT IN ('NOT_SENT','RESERVED')
          AND a.observed_usd_micros IS NOT NULL AND a.observed_usd_micros > 0) AS priced,
        count(a.source_attempt_id) FILTER (WHERE a.phase = 'GENERATE' AND a.dispatch_state NOT IN ('NOT_SENT','RESERVED')
          AND a.observed_usd_micros IS NOT NULL) AS cost_known,
        count(a.source_attempt_id) FILTER (WHERE a.phase = 'GENERATE' AND a.dispatch_state NOT IN ('NOT_SENT','RESERVED')
          AND a.observed_usd_micros IS NULL) AS cost_missing,
        CASE WHEN max(s.latency_ms) IS NULL THEN 0 ELSE 1 END
          + count(a.source_attempt_id) FILTER (WHERE a.latency_ms IS NOT NULL) AS latency_count,
        COALESCE(max(s.latency_ms), 0) + COALESCE(sum(a.latency_ms), 0) AS latency_total,
        count(a.source_attempt_id) FILTER (WHERE a.phase = 'GENERATE' AND a.dispatch_state = 'UNKNOWN') AS unknown_attempts,
        COALESCE(sum(a.observed_usd_micros) FILTER (WHERE a.phase = 'GENERATE' AND a.dispatch_state NOT IN ('NOT_SENT','RESERVED')
          AND a.observed_usd_micros IS NOT NULL),0) AS usd_micros
      FROM scoped s LEFT JOIN ai_historical_usage_attempts a ON a.source_request_id = s.id
      GROUP BY s.id, s.caller_service, s.root, s.status, s.group_identity
    ), entries AS (
      SELECT p.*, p.group_identity AS group_key FROM per_request p
      UNION ALL SELECT p.*, '{}'::jsonb AS group_key FROM per_request p
    ), metrics AS (
      SELECT group_key, count(*) AS requests, sum(generates) AS generates, sum(counts) AS counts,
        sum(known) AS known, sum(inputs) AS inputs, sum(outputs) AS outputs,
        sum(priced) AS priced, sum(cost_known) AS cost_known, sum(cost_missing) AS cost_missing,
        sum(latency_count) AS latency_count, sum(latency_total) AS latency_total,
        sum(unknown_attempts) AS unknown_attempts, sum(usd_micros) AS usd_micros
      FROM entries GROUP BY group_key
    ), lineages AS (
      SELECT group_key, caller_service, root, bool_or(status = 'UNKNOWN') AS unknown,
        bool_or(status IN ('SETTLED','COMPLETED','THUMBNAIL_SETTLED')) AS succeeded,
        bool_and(status IN ('FAILED','CANCELLED','EXPIRED','THUMBNAIL_REJECTED','THUMBNAIL_QUOTA')) AS failed
      FROM entries GROUP BY group_key, caller_service, root
    ), outcomes AS (
      SELECT group_key, count(*) AS logical, count(*) FILTER (WHERE unknown) AS unknown,
        count(*) FILTER (WHERE NOT unknown AND succeeded) AS succeeded,
        count(*) FILTER (WHERE NOT unknown AND NOT succeeded AND failed) AS failed,
        count(*) FILTER (WHERE NOT unknown AND NOT succeeded AND NOT failed) AS pending
      FROM lineages GROUP BY group_key
    ) SELECT m.group_key AS identity, jsonb_build_object(
      'providerRequests', m.requests, 'logicalRequests', o.logical, 'physicalGenerateAttempts', m.generates,
      'countTokenAttempts', m.counts, 'knownInputTokens', m.inputs, 'knownOutputTokens', m.outputs,
      'pricedAttempts', m.priced, 'estimatedUsdMicros', m.usd_micros, 'physicalUnknownAttempts', m.unknown_attempts,
      'costKnownAttempts', m.cost_known, 'costMissingAttempts', m.cost_missing,
      'reportedLatencyCount', m.latency_count, 'averageLatencyMs', CASE WHEN m.latency_count > 0 THEN m.latency_total::numeric / m.latency_count ELSE NULL END,
      'usageKnownAttempts', m.known, 'usageUnknownAttempts', m.generates-m.known, 'unmeteredRequests', 0,
      'succeeded', o.succeeded, 'failed', o.failed, 'pending', o.pending, 'unknown', o.unknown
    ) AS counters FROM metrics m JOIN outcomes o USING (group_key)
  `);
  const project = (c: Record<string, number>) => {
    const pricedAttempts = Number(c.pricedAttempts ?? 0);
    const knownPhysicalGenerateAttempts = Number(c.physicalGenerateAttempts ?? 0);
    const knownInputTokens = Number(c.knownInputTokens ?? 0);
    const knownOutputTokens = Number(c.knownOutputTokens ?? 0);
    return { ...c,
      providerRequests: Number(c.providerRequests ?? 0),
      inputTokens: c.usageUnknownAttempts ? null : knownInputTokens,
      outputTokens: c.usageUnknownAttempts ? null : knownOutputTokens,
      knownInputTokens, knownOutputTokens, knownTotalTokens: knownInputTokens + knownOutputTokens,
      pricedAttempts, unpricedAttempts: Math.max(0, knownPhysicalGenerateAttempts - pricedAttempts),
      estimatedCostUsdMicros: Number(c.costKnownAttempts ?? 0) > 0 ? Number(c.estimatedUsdMicros ?? 0) : null,
      observedCostUsdMicros: Number(c.costKnownAttempts ?? 0) > 0 ? Number(c.estimatedUsdMicros ?? 0) : null,
      knownPhysicalGenerateAttempts, incomplete: c.usageUnknownAttempts! > 0,
      successDenominator: c.succeeded! + c.failed!,
      successRate: c.succeeded! + c.failed! ? c.succeeded! / (c.succeeded! + c.failed!) : null,
    };
  };
  const total = rows.find(row => Array.isArray(row.identity) || Object.keys(row.identity).length === 0);
  if (!total) {
    return {
      ...summarizeAiUsage([]),
      costKnownAttempts: 0,
      costMissingAttempts: 0,
      observedCostUsdMicros: null,
      reportedLatencyCount: 0,
      averageLatencyMs: null,
      sources: [] as string[],
      outcomeBasis: 'PROVIDER_INFERENCE' as const,
      productSuccessRate: null,
    };
  }
  const groups = rows.filter(row => !Array.isArray(row.identity) && Object.keys(row.identity).length > 0)
    .map(row => ({ ...row.identity, ...project(row.counters) }));
  const sources = [...new Set(groups
    .map(group => ('source' in group && typeof group.source === 'string' ? group.source : null))
    .filter((value): value is string => Boolean(value)))].sort();
  return { ...project(total.counters), sources, outcomeBasis: 'PROVIDER_INFERENCE' as const, productSuccessRate: null, groups };
}
