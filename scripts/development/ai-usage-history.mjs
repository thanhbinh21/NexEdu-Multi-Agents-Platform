import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { fileURLToPath } from 'node:url';
import { assertAiHistorySourceUrl, resolveDevelopmentTarget, verifyDevelopmentTarget } from '../lib/development-targets.mjs';

const REPORT_SOURCE = 'NEON_AI_REPORT_ONLY';
const safeRoutingFields = ['logicalModelId', 'gatewayId', 'operation', 'fallbackRootRequestId'];

function reportHash(record) {
  const serializable = Object.fromEntries(Object.entries(record).map(([key, value]) => [
    key, typeof value === 'bigint' ? value.toString() : value instanceof Date ? value.toISOString() : value,
  ]));
  return crypto.createHash('sha256').update(JSON.stringify(serializable)).digest('hex');
}

export function mapHistoricalUsageRequest(row) {
  const sourceSnapshot = row.routing_snapshot && typeof row.routing_snapshot === 'object' && !Array.isArray(row.routing_snapshot)
    ? row.routing_snapshot : {};
  const routingSnapshot = Object.fromEntries(safeRoutingFields
    .filter(key => typeof sourceSnapshot[key] === 'string')
    .map(key => [key, sourceSnapshot[key]]));
  const report = {
    id: row.id,
    requestId: row.request_id,
    callerService: row.caller_service,
    capability: row.capability,
    purpose: row.purpose,
    provider: row.provider,
    model: row.model,
    status: row.status,
    routingSnapshot: Object.keys(routingSnapshot).length ? routingSnapshot : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    latencyMs: row.latency_ms ?? null,
    source: REPORT_SOURCE,
  };
  return { ...report, sourceHash: reportHash(report) };
}

export function mapHistoricalUsageAttempt(row) {
  const report = {
    id: row.id,
    requestRowId: row.request_row_id,
    attemptNumber: row.attempt_number,
    attemptId: row.attempt_id,
    phase: row.phase,
    dispatchState: row.dispatch_state,
    observedInputTokens: row.observed_input_tokens,
    observedOutputTokens: row.observed_output_tokens,
    observedUsdMicros: row.observed_usd_micros === null || row.observed_usd_micros === undefined
      ? null : BigInt(row.observed_usd_micros),
    deadlineAt: row.deadline_at,
    outcome: row.outcome,
    providerRequestId: row.provider_request_id,
    createdAt: row.created_at,
    settledAt: row.settled_at,
    latencyMs: row.latency_ms ?? null,
    source: REPORT_SOURCE,
  };
  return { ...report, sourceHash: reportHash(report) };
}

function envValue(file, name) {
  const line = fs.readFileSync(file, 'utf8').split(/\r?\n/u).find(entry => entry.trimStart().startsWith(`${name}=`));
  if (!line) throw new Error('AI_USAGE_HISTORY_SOURCE_NOT_CONFIGURED');
  return line.slice(line.indexOf('=') + 1).trim().replace(/^(['"])(.*)\1$/u, '$2');
}

function reportMetrics(requests, attempts) {
  const sum = (field) => attempts.reduce((total, row) => total + (row[field] === null || row[field] === undefined ? 0n : BigInt(row[field])), 0n).toString();
  const nulls = (field) => attempts.filter(row => row[field] === null || row[field] === undefined).length;
  const distribution = (rows, field) => Object.fromEntries([...rows.reduce((counts, row) => counts.set(row[field], (counts.get(row[field]) ?? 0) + 1), new Map())]
    .sort(([left], [right]) => String(left).localeCompare(String(right))));
  const dates = [...requests.map(row => row.createdAt), ...attempts.map(row => row.createdAt)].filter(Boolean);
  return {
    requestCount: requests.length,
    attemptCount: attempts.length,
    requestStatus: distribution(requests, 'status'),
    requestProvider: distribution(requests, 'provider'),
    requestModel: distribution(requests, 'model'),
    attemptState: distribution(attempts, 'dispatchState'),
    phase: distribution(attempts, 'phase'),
    inputTokenSum: sum('observedInputTokens'), inputTokenNulls: nulls('observedInputTokens'),
    outputTokenSum: sum('observedOutputTokens'), outputTokenNulls: nulls('observedOutputTokens'),
    costUsdMicrosSum: sum('observedUsdMicros'), costNulls: nulls('observedUsdMicros'),
    costZeroes: attempts.filter(row => row.observedUsdMicros !== null && row.observedUsdMicros !== undefined && BigInt(row.observedUsdMicros) === 0n).length,
    latencyReported: [...requests, ...attempts].filter(row => row.latencyMs !== null && row.latencyMs !== undefined).length,
    firstAt: dates.length ? new Date(Math.min(...dates.map(date => new Date(date).getTime()))).toISOString() : null,
    lastAt: dates.length ? new Date(Math.max(...dates.map(date => new Date(date).getTime()))).toISOString() : null,
  };
}

function queryRows(client, sql, params) { return client.query(sql, params).then(result => result.rows); }

async function main() {
  const serviceDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../services/ai-service');
  const sourceUrl = envValue(path.join(serviceDir, '.env.usage-source.local'), 'AI_USAGE_HISTORY_SOURCE_URL');
  const sourceTarget = assertAiHistorySourceUrl(sourceUrl);
  const destinationTarget = resolveDevelopmentTarget('ai', { useMigrationTarget: true });
  await Promise.all([verifyDevelopmentTarget(sourceTarget), verifyDevelopmentTarget(destinationTarget)]);
  const source = new pg.Client({ connectionString: sourceTarget.connectionString, connectionTimeoutMillis: 15_000 });
  const destination = new pg.Client({ connectionString: destinationTarget.connectionString, connectionTimeoutMillis: 15_000 });
  let sourceOpen = false;
  let destinationOpen = false;
  try {
    await source.connect(); sourceOpen = true;
    await source.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const identity = await queryRows(source, 'SELECT current_database() AS database, current_schema() AS schema');
    if (identity[0]?.database !== 'nexedu_ai' || identity[0]?.schema !== 'public') throw new Error('AI_USAGE_HISTORY_SOURCE_IDENTITY_MISMATCH');
    const latencyColumns = await queryRows(source, `SELECT table_name FROM information_schema.columns
      WHERE table_schema='public' AND column_name='latency_ms'
        AND table_name IN ('ai_provider_requests','ai_provider_attempts')`);
    const latencyTables = new Set(latencyColumns.map(row => row.table_name));
    const requestLatency = latencyTables.has('ai_provider_requests') ? 'latency_ms' : 'NULL::integer';
    const attemptLatency = latencyTables.has('ai_provider_attempts') ? 'latency_ms' : 'NULL::integer';
    const requestRows = await queryRows(source, `SELECT id, request_id, caller_service, capability, purpose, provider, model,
      status, routing_snapshot, created_at, updated_at, ${requestLatency} AS latency_ms FROM ai_provider_requests ORDER BY id`);
    const attemptRows = await queryRows(source, `SELECT id, request_row_id, attempt_number, attempt_id, phase::text AS phase,
      dispatch_state::text AS dispatch_state, observed_input_tokens, observed_output_tokens, observed_usd_micros,
      deadline_at, outcome, provider_request_id, created_at, settled_at, ${attemptLatency} AS latency_ms
      FROM ai_provider_attempts ORDER BY request_row_id, attempt_number`);
    const requests = requestRows.map(mapHistoricalUsageRequest);
    const attempts = attemptRows.map(mapHistoricalUsageAttempt);
    const before = reportMetrics(requests, attempts);

    await destination.connect(); destinationOpen = true;
    await destination.query('BEGIN');
    await destination.query("SELECT pg_advisory_xact_lock(hashtext('ai-usage-history-import-v1'))");
    const destinationIdentity = await queryRows(destination, 'SELECT current_database() AS database, current_schema() AS schema');
    if (destinationIdentity[0]?.database !== 'nexedu_ai' || destinationIdentity[0]?.schema !== 'public') throw new Error('AI_USAGE_HISTORY_DESTINATION_IDENTITY_MISMATCH');
    const [authority] = await queryRows(destination, `SELECT state, background_transport_lane AS lane FROM ai_runtime_authorities WHERE id='ai' FOR UPDATE`);
    if (authority?.state !== 'FROZEN' || authority.lane !== 'DATABASE') throw new Error('AI_USAGE_HISTORY_REQUIRES_FROZEN_DATABASE_AUTHORITY');
    const canonicalBefore = await queryRows(destination, `SELECT
      (SELECT count(*) FROM ai_provider_requests)::bigint AS requests,
      (SELECT count(*) FROM ai_provider_attempts)::bigint AS attempts,
      (SELECT count(*) FROM ai_provider_daily_usage)::bigint AS daily_usage,
      (SELECT count(*) FROM ai_agent_job_outbox)::bigint AS outbox`);

    for (const row of requests) {
      await destination.query(`INSERT INTO ai_historical_usage_requests
        (source_request_id,request_id,caller_service,capability,purpose,provider,model,status,routing_snapshot,created_at,updated_at,latency_ms,source,source_hash)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) ON CONFLICT (source_request_id) DO NOTHING`,
      [row.id,row.requestId,row.callerService,row.capability,row.purpose,row.provider,row.model,row.status,row.routingSnapshot,
        row.createdAt,row.updatedAt,row.latencyMs,row.source,row.sourceHash]);
      const [{ source_hash: hash }] = await queryRows(destination, 'SELECT source_hash FROM ai_historical_usage_requests WHERE source_request_id=$1', [row.id]);
      if (!hash || hash !== row.sourceHash) throw new Error('AI_USAGE_HISTORY_REQUEST_SOURCE_CHANGED');
    }
    for (const row of attempts) {
      await destination.query(`INSERT INTO ai_historical_usage_attempts
        (source_attempt_id,source_request_id,attempt_number,attempt_id,phase,dispatch_state,observed_input_tokens,observed_output_tokens,
         observed_usd_micros,deadline_at,outcome,provider_request_id,created_at,settled_at,latency_ms,source,source_hash)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) ON CONFLICT (source_attempt_id) DO NOTHING`,
      [row.id,row.requestRowId,row.attemptNumber,row.attemptId,row.phase,row.dispatchState,row.observedInputTokens,row.observedOutputTokens,
        row.observedUsdMicros,row.deadlineAt,row.outcome,row.providerRequestId,row.createdAt,row.settledAt,row.latencyMs,row.source,row.sourceHash]);
      const [{ source_hash: hash }] = await queryRows(destination, 'SELECT source_hash FROM ai_historical_usage_attempts WHERE source_attempt_id=$1', [row.id]);
      if (!hash || hash !== row.sourceHash) throw new Error('AI_USAGE_HISTORY_ATTEMPT_SOURCE_CHANGED');
    }

    const storedRequestRows = await queryRows(destination, `SELECT source_request_id AS id,request_id AS "requestId",caller_service AS "callerService",
      capability,purpose,provider,model,status,routing_snapshot AS "routingSnapshot",created_at AS "createdAt",updated_at AS "updatedAt",
      latency_ms AS "latencyMs",source,source_hash AS "sourceHash" FROM ai_historical_usage_requests WHERE source=$1 ORDER BY source_request_id`, [REPORT_SOURCE]);
    const storedAttemptRows = await queryRows(destination, `SELECT source_attempt_id AS id,source_request_id AS "requestRowId",attempt_number AS "attemptNumber",
      attempt_id AS "attemptId",phase,dispatch_state AS "dispatchState",observed_input_tokens AS "observedInputTokens",
      observed_output_tokens AS "observedOutputTokens",observed_usd_micros AS "observedUsdMicros",deadline_at AS "deadlineAt",outcome,
      provider_request_id AS "providerRequestId",created_at AS "createdAt",settled_at AS "settledAt",latency_ms AS "latencyMs",source,
      source_hash AS "sourceHash" FROM ai_historical_usage_attempts WHERE source=$1 ORDER BY source_request_id,attempt_number`, [REPORT_SOURCE]);
    const after = reportMetrics(storedRequestRows, storedAttemptRows);
    if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('AI_USAGE_HISTORY_AGGREGATE_RECONCILIATION_FAILED');
    const [canonicalAfter] = await queryRows(destination, `SELECT
      (SELECT count(*) FROM ai_provider_requests)::bigint AS requests,
      (SELECT count(*) FROM ai_provider_attempts)::bigint AS attempts,
      (SELECT count(*) FROM ai_provider_daily_usage)::bigint AS daily_usage,
      (SELECT count(*) FROM ai_agent_job_outbox)::bigint AS outbox`);
    if (JSON.stringify(canonicalBefore[0]) !== JSON.stringify(canonicalAfter)) throw new Error('AI_USAGE_HISTORY_CHANGED_CANONICAL_ACCOUNTING');
    await destination.query('COMMIT');
    await source.query('ROLLBACK');
    console.log(JSON.stringify({ source: 'NEON_AI_REPORT_ONLY', destination: 'local:nexedu_ai.public', before, after,
      canonicalAccountingBefore: canonicalBefore[0], canonicalAccountingAfter: canonicalAfter, dispatchEnabled: false }));
  } catch (error) {
    if (destinationOpen) await destination.query('ROLLBACK').catch(() => undefined);
    if (sourceOpen) await source.query('ROLLBACK').catch(() => undefined);
    const message = error instanceof Error ? error.message : '';
    const code = /^[A-Z][A-Z0-9_]{2,79}$/u.test(message) ? message : 'AI_USAGE_HISTORY_DATABASE_OPERATION_FAILED';
    process.stderr.write(`${code}\n`);
    process.exitCode = 1;
  } finally {
    if (destinationOpen) await destination.end().catch(() => undefined);
    if (sourceOpen) await source.end().catch(() => undefined);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main().catch((error) => {
    const message = error instanceof Error ? error.message : '';
    const code = /^[A-Z][A-Z0-9_]{2,79}$/u.test(message) ? message : 'AI_USAGE_HISTORY_DATABASE_OPERATION_FAILED';
    process.stderr.write(`${code}\n`);
    process.exitCode = 1;
  });
}
