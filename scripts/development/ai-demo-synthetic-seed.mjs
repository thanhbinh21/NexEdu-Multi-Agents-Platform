#!/usr/bin/env node

import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { resolveDevelopmentTarget, verifyDevelopmentTarget } from '../lib/development-targets.mjs';

export const SYNTHETIC_REPORT_SOURCE = 'SYNTHETIC_DEMO_REPORT_ONLY';
const DEMO_PREFIX = 'demo-synthetic-';
const REPORT_REQ_PREFIX = 'syn-demo-req-';
const REPORT_ATT_PREFIX = 'syn-demo-att-';
const NEON_SOURCE = 'NEON_AI_REPORT_ONLY';

function sha256(input) {
  return crypto.createHash('sha256').update(String(input)).digest('hex');
}

function reportHash(record) {
  const serializable = Object.fromEntries(Object.entries(record).map(([key, value]) => [
    key, typeof value === 'bigint' ? value.toString() : value instanceof Date ? value.toISOString() : value,
  ]));
  return sha256(JSON.stringify(serializable));
}

export function assertLocalSyntheticAiTarget(databaseUrl) {
  const raw = String(databaseUrl ?? '').trim();
  if (!raw) throw new Error('SYNTHETIC_DEMO_LOCAL_ONLY');
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('SYNTHETIC_DEMO_LOCAL_ONLY');
  }
  const dbName = parsed.pathname.replace(/^\//u, '');
  if (!['127.0.0.1', 'localhost'].includes(parsed.hostname) || dbName !== 'nexedu_ai') {
    throw new Error('SYNTHETIC_DEMO_LOCAL_ONLY');
  }
}

export function buildSyntheticHistoricalUsage(now = new Date()) {
  const specs = [
    { capability: 'companion-text', purpose: 'MAIN', provider: 'gemini', model: 'gemini-2.5-flash', logicalModelId: 'gemini-2.5-flash', callerService: 'ai-service', operation: 'CHAT', inTok: 1840, outTok: 620, micros: 380n, latency: 640 },
    { capability: 'companion-text', purpose: 'STUDY', provider: 'deepseek', model: 'deepseek-chat', logicalModelId: 'deepseek-v4', callerService: 'ai-service', operation: 'STUDY_COACH', inTok: 2150, outTok: 790, micros: 410n, latency: 720 },
    { capability: 'career-intelligence', purpose: 'ANALYSIS', provider: 'deepseek', model: 'deepseek-reasoner', logicalModelId: 'deepseek-v4', callerService: 'learning-service', operation: 'CV_JD_ANALYSIS', inTok: 3420, outTok: 1180, micros: 890n, latency: 1180 },
    { capability: 'career-intelligence', purpose: 'ANALYSIS', provider: 'groq', model: 'openai/gpt-oss-120b', logicalModelId: 'gpt-oss-120b', callerService: 'learning-service', operation: 'ROADMAP_GENERATION', inTok: 3680, outTok: 1420, micros: 950n, latency: 980 },
    { capability: 'research-text', purpose: 'ANALYSIS', provider: 'vibi', model: 'deepseek-v4-flash', logicalModelId: 'deepseek-v4-flash', callerService: 'ai-service', operation: 'RESEARCH', inTok: 2940, outTok: 1090, micros: 610n, latency: 890 },
    { capability: 'operator-decision', purpose: 'MAIN', provider: 'groq', model: 'openai/gpt-oss-120b', logicalModelId: 'gpt-oss-120b', callerService: 'ai-service', operation: 'DECISION', inTok: 1520, outTok: 390, micros: 260n, latency: 510 },
  ];

  const requests = [];
  const attempts = [];
  // Spread 18 requests across 6 days inside the default 7-day ICT window ending at `now`.
  for (let idx = 0; idx < 18; idx++) {
    const spec = specs[idx % specs.length];
    const seq = String(idx + 1).padStart(2, '0');
    const dayBucket = Math.floor(idx / 3); // 0..5 days back
    const offsetMs = (dayBucket * 24 + (idx % 3) * 3 + 2) * 3_600_000;
    const createdAt = new Date(now.getTime() - offsetMs);
    const updatedAt = new Date(createdAt.getTime() + spec.latency);
    const reqRecord = {
      id: `${REPORT_REQ_PREFIX}${seq}`,
      requestId: `${DEMO_PREFIX}usage-${seq}`,
      callerService: spec.callerService,
      capability: spec.capability,
      purpose: spec.purpose,
      provider: spec.provider,
      model: spec.model,
      status: 'SETTLED',
      routingSnapshot: { logicalModelId: spec.logicalModelId, gatewayId: spec.provider, operation: spec.operation },
      createdAt,
      updatedAt,
      latencyMs: spec.latency,
      source: SYNTHETIC_REPORT_SOURCE,
    };
    requests.push({ ...reqRecord, sourceHash: reportHash(reqRecord) });

    const attRecord = {
      id: `${REPORT_ATT_PREFIX}${seq}`,
      requestRowId: reqRecord.id,
      attemptNumber: 1,
      attemptId: `${DEMO_PREFIX}attempt-${seq}`,
      phase: 'GENERATE',
      dispatchState: 'SETTLED',
      observedInputTokens: spec.inTok + (idx % 3) * 95,
      observedOutputTokens: spec.outTok + (idx % 3) * 40,
      observedUsdMicros: spec.micros + BigInt((idx % 3) * 25),
      deadlineAt: new Date(createdAt.getTime() + 60_000),
      outcome: 'SUCCESS',
      providerRequestId: `syn-prov-${seq}`,
      createdAt,
      settledAt: updatedAt,
      latencyMs: spec.latency,
      source: SYNTHETIC_REPORT_SOURCE,
    };
    attempts.push({ ...attRecord, sourceHash: reportHash(attRecord) });
  }
  return { requests, attempts };
}

export function buildSyntheticRuntimeDemoData(now = new Date()) {
  const sessions = [];
  const runs = [];
  const reservations = [];
  const childTasks = [];

  for (let i = 1; i <= 6; i++) {
    const seq = String(i).padStart(2, '0');
    const ownerId = `${DEMO_PREFIX}learner-${String(((i - 1) % 4) + 1).padStart(2, '0')}`;
    const convId = `${DEMO_PREFIX}conv-${String(((i - 1) % 4) + 1).padStart(2, '0')}`;
    const createdAt = new Date(now.getTime() - i * 18 * 3_600_000);
    const payloadExpires = new Date(createdAt.getTime() + 7 * 86_400_000);
    const metaExpires = new Date(createdAt.getTime() + 30 * 86_400_000);
    sessions.push({
      id: `${DEMO_PREFIX}session-${seq}`,
      ownerId,
      conversationId: convId,
      requestId: `${DEMO_PREFIX}session-req-${seq}`,
      requestHash: sha256(`session:${seq}`),
      goalHash: sha256(`goal:${seq}`),
      sourcePacketHash: sha256(`packet:${seq}`),
      goal: `Kiểm tra kiến thức & check-in lộ trình phiên #${i}`,
      stage: 'SUMMARY',
      status: 'COMPLETED',
      revision: 2,
      responseCount: 3,
      profileVersion: 'demo-synthetic-profile-v1',
      termsVersion: 'demo-synthetic-terms-v1',
      policyVersion: 'demo-synthetic-policy-v1',
      consentRevision: 1,
      payloadExpiresAt: payloadExpires,
      metadataExpiresAt: metaExpires,
      createdAt,
      updatedAt: new Date(createdAt.getTime() + 120_000),
    });
  }

  for (let i = 1; i <= 10; i++) {
    const seq = String(i).padStart(2, '0');
    const linkedSession = i <= 6 ? sessions[i - 1] : null;
    const ownerId = linkedSession ? linkedSession.ownerId : `${DEMO_PREFIX}learner-${String(((i - 1) % 4) + 1).padStart(2, '0')}`;
    const convId = linkedSession ? linkedSession.conversationId : `${DEMO_PREFIX}conv-${String(((i - 1) % 4) + 1).padStart(2, '0')}`;
    const purpose = i <= 6 ? 'MAIN' : 'STUDY';
    const createdAt = new Date(now.getTime() - i * 10 * 3_600_000);
    const payloadExpires = new Date(createdAt.getTime() + 7 * 86_400_000);
    const metaExpires = new Date(createdAt.getTime() + 30 * 86_400_000);
    runs.push({
      id: `${DEMO_PREFIX}run-${seq}`,
      ownerId,
      conversationId: convId,
      turnId: `${DEMO_PREFIX}turn-${seq}`,
      requestId: `${DEMO_PREFIX}run-req-${seq}`,
      requestHash: sha256(`run:${seq}`),
      purpose,
      phase: 'COMPLETED',
      status: 'COMPLETED',
      revision: 2,
      goalHash: sha256(`run-goal:${seq}`),
      contextHash: sha256(`run-ctx:${seq}`),
      profileVersion: 'demo-synthetic-profile-v1',
      termsVersion: 'demo-synthetic-terms-v1',
      policyVersion: 'demo-synthetic-policy-v1',
      consentRevision: 1,
      sessionId: linkedSession?.id ?? null,
      sessionRevision: linkedSession ? 2 : null,
      sessionStage: linkedSession ? 'SUMMARY' : null,
      sourcePacketHash: linkedSession ? linkedSession.sourcePacketHash : null,
      deadlineAt: new Date(createdAt.getTime() + 60_000),
      payloadExpiresAt: payloadExpires,
      metadataExpiresAt: metaExpires,
      createdAt,
      updatedAt: new Date(createdAt.getTime() + 30_000),
    });
  }

  for (let i = 1; i <= 6; i++) {
    const seq = String(i).padStart(2, '0');
    const parentRun = runs[i - 1];
    const kind = i <= 3 ? 'STUDY_COACH' : 'KNOWLEDGE_ANALYST';
    const purpose = kind === 'STUDY_COACH' ? 'STUDY' : 'ANALYSIS';
    const resId = `${DEMO_PREFIX}step-${seq}`;
    const createdAt = parentRun.createdAt;
    reservations.push({
      id: resId,
      runId: parentRun.id,
      logicalStepId: `step-${kind.toLowerCase()}-${seq}`,
      requestHash: sha256(`step:${seq}`),
      generateCount: 1,
      status: 'SETTLED',
      settledAt: new Date(createdAt.getTime() + 20_000),
      createdAt,
      updatedAt: new Date(createdAt.getTime() + 20_000),
    });
    childTasks.push({
      id: `${DEMO_PREFIX}child-${seq}`,
      parentRunId: parentRun.id,
      sessionId: parentRun.sessionId,
      sessionRevision: parentRun.sessionRevision,
      sessionStage: parentRun.sessionStage,
      ownerId: parentRun.ownerId,
      conversationId: parentRun.conversationId,
      kind,
      purpose,
      status: 'COMPLETED',
      goalHash: sha256(`child-goal:${seq}`),
      inputHash: sha256(`child-in:${seq}`),
      contextHash: sha256(`child-ctx:${seq}`),
      binding: { demo: true, synthetic: true, kind },
      allocationId: resId,
      requestId: `${DEMO_PREFIX}child-req-${seq}`,
      requestHash: sha256(`child-req:${seq}`),
      profileVersion: 'demo-synthetic-profile-v1',
      deadlineAt: new Date(createdAt.getTime() + 60_000),
      deliveryUntil: new Date(createdAt.getTime() + 120_000),
      payloadExpiresAt: new Date(createdAt.getTime() + 7 * 86_400_000),
      metadataExpiresAt: new Date(createdAt.getTime() + 30 * 86_400_000),
      createdAt,
      updatedAt: new Date(createdAt.getTime() + 25_000),
    });
  }

  return { sessions, runs, reservations, childTasks };
}

async function snapshotAccountingAndNeon(client) {
  const { rows } = await client.query(`SELECT
    (SELECT count(*)::bigint FROM ai_provider_requests)::text AS provider_requests,
    (SELECT count(*)::bigint FROM ai_provider_attempts)::text AS provider_attempts,
    (SELECT count(*)::bigint FROM ai_provider_daily_usage)::text AS daily_usage,
    (SELECT count(*)::bigint FROM ai_agent_job_outbox)::text AS outbox,
    (SELECT count(*)::bigint FROM ai_historical_usage_requests WHERE source = $1)::text AS neon_requests,
    (SELECT count(*)::bigint FROM ai_historical_usage_attempts WHERE source = $1)::text AS neon_attempts`, [NEON_SOURCE]);
  return rows[0];
}

async function main(args = process.argv.slice(2)) {
  if (args.some(arg => !['--apply', '--dry-run'].includes(arg)) || (args.includes('--apply') && args.includes('--dry-run'))) {
    throw new Error('Use --dry-run (default) or --apply.');
  }
  const apply = args.includes('--apply');
  const target = resolveDevelopmentTarget('ai', { useMigrationTarget: true });
  assertLocalSyntheticAiTarget(target.connectionString);
  await verifyDevelopmentTarget(target);

  const now = new Date();
  const usage = buildSyntheticHistoricalUsage(now);
  const runtime = buildSyntheticRuntimeDemoData(now);

  const client = new pg.Client({ connectionString: target.connectionString, connectionTimeoutMillis: 15_000 });
  await client.connect();
  try {
    await client.query(apply ? 'BEGIN ISOLATION LEVEL SERIALIZABLE' : 'BEGIN READ ONLY');
    if (apply) await client.query("SELECT pg_advisory_xact_lock(hashtext('ai-demo-synthetic-seed-v1'))");
    const before = await snapshotAccountingAndNeon(client);

    if (apply) {
      await client.query(`DELETE FROM ai_historical_usage_attempts WHERE source = $1`, [SYNTHETIC_REPORT_SOURCE]);
      await client.query(`DELETE FROM ai_historical_usage_requests WHERE source = $1`, [SYNTHETIC_REPORT_SOURCE]);
      for (const r of usage.requests) {
        await client.query(`INSERT INTO ai_historical_usage_requests
          (source_request_id,request_id,caller_service,capability,purpose,provider,model,status,routing_snapshot,created_at,updated_at,latency_ms,source,source_hash)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14)`,
        [r.id, r.requestId, r.callerService, r.capability, r.purpose, r.provider, r.model, r.status,
          JSON.stringify(r.routingSnapshot), r.createdAt, r.updatedAt, r.latencyMs, r.source, r.sourceHash]);
      }
      for (const a of usage.attempts) {
        await client.query(`INSERT INTO ai_historical_usage_attempts
          (source_attempt_id,source_request_id,attempt_number,attempt_id,phase,dispatch_state,observed_input_tokens,observed_output_tokens,
           observed_usd_micros,deadline_at,outcome,provider_request_id,created_at,settled_at,latency_ms,source,source_hash)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
        [a.id, a.requestRowId, a.attemptNumber, a.attemptId, a.phase, a.dispatchState, a.observedInputTokens, a.observedOutputTokens,
          a.observedUsdMicros.toString(), a.deadlineAt, a.outcome, a.providerRequestId, a.createdAt, a.settledAt, a.latencyMs, a.source, a.sourceHash]);
      }

      await client.query(`DELETE FROM ai_child_tasks WHERE id LIKE $1`, [`${DEMO_PREFIX}%`]);
      await client.query(`DELETE FROM ai_run_step_reservations WHERE id LIKE $1`, [`${DEMO_PREFIX}%`]);
      await client.query(`DELETE FROM ai_unified_runs WHERE id LIKE $1`, [`${DEMO_PREFIX}%`]);
      await client.query(`DELETE FROM ai_learner_memories WHERE source_session_id LIKE $1`, [`${DEMO_PREFIX}%`]);
      await client.query(`DELETE FROM ai_study_sessions WHERE id LIKE $1`, [`${DEMO_PREFIX}%`]);

      for (const s of runtime.sessions) {
        await client.query(`INSERT INTO ai_study_sessions
          (id,owner_id,conversation_id,request_id,request_hash,goal_hash,source_packet_hash,goal,stage,status,revision,response_count,
           profile_version,terms_version,policy_version,consent_revision,payload_expires_at,metadata_expires_at,created_at,updated_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
        [s.id, s.ownerId, s.conversationId, s.requestId, s.requestHash, s.goalHash, s.sourcePacketHash, s.goal, s.stage, s.status,
          s.revision, s.responseCount, s.profileVersion, s.termsVersion, s.policyVersion, s.consentRevision, s.payloadExpiresAt, s.metadataExpiresAt, s.createdAt, s.updatedAt]);
      }
      for (const r of runtime.runs) {
        await client.query(`INSERT INTO ai_unified_runs
          (id,owner_id,conversation_id,turn_id,request_id,request_hash,purpose,phase,status,revision,goal_hash,context_hash,
           profile_version,terms_version,policy_version,consent_revision,session_id,session_revision,session_stage,source_packet_hash,
           deadline_at,payload_expires_at,metadata_expires_at,created_at,updated_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25)`,
        [r.id, r.ownerId, r.conversationId, r.turnId, r.requestId, r.requestHash, r.purpose, r.phase, r.status, r.revision, r.goalHash, r.contextHash,
          r.profileVersion, r.termsVersion, r.policyVersion, r.consentRevision, r.sessionId, r.sessionRevision, r.sessionStage, r.sourcePacketHash,
          r.deadlineAt, r.payloadExpiresAt, r.metadataExpiresAt, r.createdAt, r.updatedAt]);
      }
      for (const st of runtime.reservations) {
        await client.query(`INSERT INTO ai_run_step_reservations
          (id,run_id,logical_step_id,request_hash,generate_count,status,settled_at,created_at,updated_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [st.id, st.runId, st.logicalStepId, st.requestHash, st.generateCount, st.status, st.settledAt, st.createdAt, st.updatedAt]);
      }
      for (const ch of runtime.childTasks) {
        await client.query(`INSERT INTO ai_child_tasks
          (id,parent_run_id,session_id,session_revision,session_stage,owner_id,conversation_id,kind,purpose,status,
           goal_hash,input_hash,context_hash,binding,allocation_id,request_id,request_hash,profile_version,
           deadline_at,delivery_until,payload_expires_at,metadata_expires_at,created_at,updated_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)`,
        [ch.id, ch.parentRunId, ch.sessionId, ch.sessionRevision, ch.sessionStage, ch.ownerId, ch.conversationId, ch.kind, ch.purpose, ch.status,
          ch.goalHash, ch.inputHash, ch.contextHash, JSON.stringify(ch.binding), ch.allocationId, ch.requestId, ch.requestHash, ch.profileVersion,
          ch.deadlineAt, ch.deliveryUntil, ch.payloadExpiresAt, ch.metadataExpiresAt, ch.createdAt, ch.updatedAt]);
      }
    }

    const after = await snapshotAccountingAndNeon(client);
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      throw new Error('SYNTHETIC_DEMO_ACCOUNTING_OR_NEON_CHANGED');
    }
    const summaryRows = await client.query(`SELECT source, count(*)::int FROM ai_historical_usage_requests GROUP BY source ORDER BY source`);
    const runtimeCounts = await client.query(`SELECT
      (SELECT count(*)::int FROM ai_study_sessions WHERE status='COMPLETED') AS completed_sessions,
      (SELECT count(*)::int FROM ai_unified_runs WHERE status='COMPLETED') AS completed_runs,
      (SELECT count(*)::int FROM ai_child_tasks WHERE kind='STUDY_COACH' AND status='COMPLETED') AS completed_coach_children,
      (SELECT count(*)::int FROM ai_child_tasks WHERE kind='KNOWLEDGE_ANALYST' AND status='COMPLETED') AS completed_analyst_children`);

    if (apply) await client.query('COMMIT'); else await client.query('ROLLBACK');

    console.log(JSON.stringify({
      mode: apply ? 'APPLY' : 'DRY_RUN',
      target: '127.0.0.1:5433/nexedu_ai.public',
      planned: {
        syntheticReportRequests: usage.requests.length,
        syntheticReportAttempts: usage.attempts.length,
        sessions: runtime.sessions.length,
        runs: runtime.runs.length,
        childTasks: runtime.childTasks.length,
      },
      persistedHistoricalBySource: summaryRows.rows,
      persistedRuntimeCompleted: runtimeCounts.rows[0],
      canonicalAndNeonBefore: before,
      canonicalAndNeonAfter: after,
    }, null, 2));
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    await client.end().catch(() => undefined);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main().catch(err => {
    const code = /^[A-Z][A-Z0-9_]{2,79}$/u.test(err?.message ?? '') ? err.message : 'SYNTHETIC_DEMO_SEED_FAILED';
    process.stderr.write(`${code}\n`);
    process.exitCode = 1;
  });
}
