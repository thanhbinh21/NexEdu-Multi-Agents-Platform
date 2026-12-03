import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, readFile, rmdir, unlink } from 'node:fs/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import { aiBackgroundJobSchema, companionGenerationInputSchema } from '@lms/types';
import { AppModule } from '../app.module.js';
import { AiCapabilityService } from '../capabilities/ai-capability.service.js';
import { OpenAiCompatibleProviderTransport } from '../infrastructure/llm/openai-compatible-provider.js';
import { AI_QUALIFICATION_RUNTIME, QUALIFICATION_CALL_BUDGET, bindApprovedDeepSeekOperatorChild, parseQualificationManifest,
  qualificationContextMatches, resolveAiQualificationRuntime, resolveQualificationCommand } from './qualification-runtime.js';
import { configureAiRuntimeEnvironment, loadLocalEnv } from '../runtime-bootstrap.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { AiDecisionProvider, deriveOperatorCapabilityRequestId } from '../learning-operator/providers/ai-decision.provider.js';
import { AiCompanionProvider, deriveCompanionCapabilityRequestId } from '../learning-companion/providers/ai-companion.provider.js';
import { CompanionGrounding } from '../learning-companion/companion-grounding.js';
import { projectOperatorProviderDeclarations } from '../agent-core/tools/capability-definitions.js';
import { maskOperatorGoal, OperatorTaskService, projectOperatorCheckpointSkills, type TaskActor } from '../learning-operator/operator-task.service.js';
import { OperatorRunnerService } from '../learning-operator/operator-runner.service.js';
import { CompanionService } from '../learning-companion/companion.service.js';
import { AI_POLICY } from '../agent-core/policies/ai-policy.js';
import { createAiHttpRuntime } from '../http-runtime.js';
import { onQualificationParentDisconnect, runQualificationStageProtocol, type QualificationStage } from './stage-protocol.js';
import { createQualificationAdmission } from './admission.js';
import { withQualificationGeminiFault } from './fault-injection.js';
import { deliverBoundBackgroundJob } from './kafka-delivery.js';
import { BackgroundJobDispatcherService } from '../learning-operator/jobs/background-job-dispatcher.service.js';
import { runOperatorDialogue } from './operator-dialogue.js';
import { assertDeepSeekOperatorFixtures, assertQualificationAiDatabaseIdentity, assertQualificationAiRuntimeTarget, parseQualificationCorpus,
  qualificationCaseExitCode, requireQualificationCorpusApprovalBinding, runQualificationChildProcess,
  runQualificationCorpus } from './corpus.js';
import type { QualificationCaseSummary } from './corpus.js';
import { buildGroqBenchmarkCorpus, buildGroqBenchmarkQualificationManifest, parseGroqBenchmarkCorpus,
  groqRollingTpmWaitMs, requireGroqBenchmarkApprovalBinding, scoreGroqBenchmarkCase } from './groq-benchmark.js';
import type { QualificationBudgetUsageSnapshot } from '../capabilities/qualification-call-budget.js';
import { createVibiUsageReconciler, loadVibiQualificationGrant, readVibiQualificationCases, runVibiQualificationCases } from './vibi-qualification.js';
import { parseWpR4StudySchedule, requireWpR4ApprovalBinding, resolveWpR4AccessToken, runWpR4QualificationStudy, wpR4MinutePacingWaitMs } from './wp-r4-study.js';
import type { DevelopmentTarget } from '../../../../scripts/lib/development-targets.mjs';

type SafePrepared = { status: 'PREPARED'; dispatchCertainty: 'NOT_SENT'; model: string; profileVersion: string;
  requestBytes: { countTokens: number; generation: number };
  requestHashes?: { countTokens: string; generation: string };
  qualificationArm?: 'B0' | 'P' | 'Q' | 'PQ';
  systemPromptHash?: string };
type LaneResult = SafePrepared | { status: 'ADMISSION_REQUIRED' | 'PREPARATION_PENDING' | 'DENIED'; code: string };

function safeResult(value: unknown): LaneResult {
  if (typeof value !== 'object' || value === null) return { status: 'DENIED', code: 'PREPARATION_UNAVAILABLE' };
  const row = value as Record<string, unknown>;
  if (row.status === 'PREPARED' && row.dispatchCertainty === 'NOT_SENT' && typeof row.model === 'string'
    && typeof row.profileVersion === 'string' && typeof row.requestBytes === 'object' && row.requestBytes !== null) {
    const bytes = row.requestBytes as Record<string, unknown>;
    if (Number.isSafeInteger(bytes.countTokens) && Number.isSafeInteger(bytes.generation)) {
      const hashes = typeof row.requestHashes === 'object' && row.requestHashes !== null
        ? row.requestHashes as Record<string, unknown> : undefined;
      const requestHashes = hashes && typeof hashes.countTokens === 'string' && typeof hashes.generation === 'string'
        ? { countTokens: hashes.countTokens, generation: hashes.generation } : undefined;
      const qualificationArm = typeof row.qualificationArm === 'string'
        && ['B0', 'P', 'Q', 'PQ'].includes(row.qualificationArm)
        ? row.qualificationArm as SafePrepared['qualificationArm'] : undefined;
      const systemPromptHash = typeof row.systemPromptHash === 'string' ? row.systemPromptHash : undefined;
      return {
        status: 'PREPARED', dispatchCertainty: 'NOT_SENT', model: row.model, profileVersion: row.profileVersion,
        requestBytes: { countTokens: bytes.countTokens as number, generation: bytes.generation as number },
        ...(requestHashes ? { requestHashes } : {}),
        ...(qualificationArm ? { qualificationArm } : {}),
        ...(systemPromptHash ? { systemPromptHash } : {}),
      };
    }
  }
  const code = typeof row.code === 'string' && /^[A-Z_]{2,50}$/u.test(row.code) ? row.code : 'PREPARATION_UNAVAILABLE';
  return { status: code === 'ADMISSION_REQUIRED' ? 'ADMISSION_REQUIRED' : 'DENIED', code };
}

async function prepareOperator(app: Awaited<ReturnType<typeof NestFactory.createApplicationContext>>,
  manifest: ReturnType<typeof parseQualificationManifest>): Promise<LaneResult> {
  const resource = manifest.resources?.taskId;
  if (!resource) return { status: 'ADMISSION_REQUIRED', code: 'ADMISSION_REQUIRED' };
  const prisma = app.get(PrismaService, { strict: false });
  const task = await prisma.learningOperatorTask.findFirst({ where: { id: resource, ownerId: manifest.actorId } });
  if (!task || task.requestId !== manifest.requestIds.operator) return { status: 'DENIED', code: 'RESOURCE_SCOPE_DENIED' };
  const payload = task.payload && typeof task.payload === 'object' && !Array.isArray(task.payload)
    ? task.payload as Record<string, unknown> : {};
  if (task.kind !== 'GOAL_TO_SKILLS' || typeof payload.goal !== 'string') return { status: 'PREPARATION_PENDING', code: 'UNSUPPORTED_OPERATOR_JOB' };
  const stored = task.checkpoint && typeof task.checkpoint === 'object' && !Array.isArray(task.checkpoint)
    ? task.checkpoint as Record<string, unknown> : undefined;
  const controls = task.controls && typeof task.controls === 'object' && !Array.isArray(task.controls)
    ? task.controls as Record<string, unknown> : {};
  const ownerControlEpoch = Number.isSafeInteger(controls.ownerControlEpoch) ? controls.ownerControlEpoch as number : 1;
  const traceId = typeof controls.traceId === 'string' && controls.traceId.length > 0 ? controls.traceId : manifest.runId;
  const rawCheckpoint = stored ?? { context: { actorId: task.ownerId, taskId: task.id, traceId, ownerControlEpoch,
    nextProposalRevision: 1, observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {} }, observations: [] };
  const includeP = manifest.qualificationArm === 'P' || manifest.qualificationArm === 'PQ';
  const rawSkills = includeP && !Array.isArray(rawCheckpoint.skills)
    ? projectOperatorCheckpointSkills(rawCheckpoint as { context?: Record<string, unknown>; observations?: unknown[] })
    : undefined;
  const checkpoint = !includeP
    ? (({ skills: _omitted, ...rest }) => rest)(rawCheckpoint)
    : rawSkills?.length ? { ...rawCheckpoint, skills: rawSkills } : rawCheckpoint;
  const context = checkpoint.context && typeof checkpoint.context === 'object' && !Array.isArray(checkpoint.context)
    ? checkpoint.context as Record<string, unknown> : {};
  const decisionCount = await prisma.learningOperatorUsageAttempt.count({ where: { taskId: task.id } });
  const requestId = deriveOperatorCapabilityRequestId(task.id, Math.max(task.decisionCount + 1, decisionCount + 1));
  const toolNames = ['search_skills', 'read_skill', 'read_item', 'preview_skills', 'present_candidate', 'ask_user', 'reply_to_user', 'stop_operator'];
  const toolSchemas = projectOperatorProviderDeclarations(toolNames).map(({ name }) => ({ name }));
  const actor: TaskActor = { userId: task.ownerId, userRole: 'learner', traceId };
  const requests = await app.get(AiDecisionProvider, { strict: false }).buildCapabilityRequest({
    actorId: actor.userId, reviewedGoal: maskOperatorGoal(payload.goal), checkpoint,
    toolSchemas, sourceRefs: Array.isArray(context.observedRefs) ? context.observedRefs.filter((ref): ref is string => typeof ref === 'string') : [],
    policyVersion: task.policyVersion, requestId, taskId: task.id, taskRevision: task.taskRevision,
    profileVersion: task.profileVersion, termsVersion: task.consentVersion,
    traceId: actor.traceId, deadlineAt: new Date(Date.now() + AI_POLICY.geminiFunctionTimeoutMs).toISOString(),
  });
  return safeResult(await app.get(AiCapabilityService, { strict: false }).prepareCapability('ai-service', requests,
    ['ai:operator:use'], { runId: manifest.runId, actorId: manifest.actorId,
      resource: { kind: 'OPERATOR_TASK', id: task.id, revision: task.taskRevision }, requestId, mode: 'CHECK' }));
}

async function prepareCompanion(app: Awaited<ReturnType<typeof NestFactory.createApplicationContext>>,
  manifest: ReturnType<typeof parseQualificationManifest>, turnId: string): Promise<LaneResult> {
  const conversationId = manifest.resources?.conversationId;
  if (!conversationId) return { status: 'ADMISSION_REQUIRED', code: 'ADMISSION_REQUIRED' };
  const prisma = app.get(PrismaService, { strict: false });
  const turn = await prisma.learningCompanionTurn.findFirst({ where: { id: turnId, conversationId, ownerId: manifest.actorId }, include: { conversation: true } });
  const turnIndex = manifest.resources?.turnIds?.indexOf(turnId) ?? -1;
  if (!turn || !turn.conversation || turnIndex < 0 || turn.sequence !== turnIndex + 1
    || !turn.input || typeof turn.input !== 'object' || Array.isArray(turn.input)) {
    return { status: 'PREPARATION_PENDING', code: 'INITIAL_GENERAL_TURN_REQUIRED' };
  }
  const turnInput = turn.input as Record<string, unknown>;
  const admittedTurn = manifest.admissions?.companion?.[turnIndex];
  if (turn.requestId !== manifest.requestIds.companion[turnIndex]
    || !admittedTurn || typeof turnInput.text !== 'string' || turnInput.text !== maskOperatorGoal(admittedTurn.text)
    || !qualificationContextMatches(turnInput.contextRefs, admittedTurn.contextRefs)
    || !qualificationContextMatches(turnInput.contextSnapshot, admittedTurn.contextSnapshot)
    || !qualificationContextMatches(turnInput.backupConsent, admittedTurn.backupConsent)
    || turnInput.imageRefs !== undefined
    || turnInput.mode === 'PRACTICE' || turnInput.kind !== undefined) return { status: 'DENIED', code: 'RESOURCE_SCOPE_DENIED' };
  const abort = new AbortController();
  const bundle = await app.get(CompanionGrounding, { strict: false }).retrieveCompanionKnowledge(turnInput.text, abort.signal);
  const input = companionGenerationInputSchema.parse({ approvedProfile: { id: 'companion.default', version: turn.conversation.profileVersion },
    query: turnInput.text, messages: [], passages: bundle.passages, retrievalReason: bundle.retrievalReason });
  const requestId = deriveCompanionCapabilityRequestId(manifest.actorId, turn.id);
  const request = (await app.get(AiCompanionProvider, { strict: false }).buildCapabilityRequest(input, abort.signal, undefined, {
    actorId: manifest.actorId, conversationId, turnId: turn.id, requestId, turnRevision: turn.revision,
    traceId: typeof turnInput.traceId === 'string' ? turnInput.traceId : undefined,
    deadlineAt: new Date(Date.now() + AI_POLICY.geminiFunctionTimeoutMs).toISOString(),
  })).request;
  return safeResult(await app.get(AiCapabilityService, { strict: false }).prepareCapability('ai-service', request,
    ['ai:companion:use'], { runId: manifest.runId, actorId: manifest.actorId,
      resource: { kind: 'COMPANION_TURN', id: turn.id, revision: turn.revision }, requestId, mode: 'CHECK' }));
}

async function runCheck(app: Awaited<ReturnType<typeof NestFactory.createApplicationContext>>,
  manifest: ReturnType<typeof parseQualificationManifest>) {
  const runtime = app.get(AI_QUALIFICATION_RUNTIME, { strict: false });
  const budget = app.get(QUALIFICATION_CALL_BUDGET, { strict: false });
  const capability = app.get(AiCapabilityService, { strict: false });
  const operatorRunner = app.get(OperatorRunnerService, { strict: false });
  const companionService = app.get(CompanionService, { strict: false });
  if (!runtime || runtime.manifest.runId !== manifest.runId || budget !== runtime.budget
    || capability.qualificationBudget !== budget || operatorRunner.qualificationBudget !== budget
    || companionService.qualificationBudget !== budget) throw new Error('QUALIFICATION_DI_BUDGET_MISMATCH');
  const prisma = app.get(PrismaService, { strict: false });
  let target: { database: string; schema: string; authorityState: string; lane: string } | undefined;
  try {
    [target] = await prisma.$queryRaw<Array<{ database: string; schema: string; authorityState: string; lane: string }>>`
      SELECT current_database()::text AS database, current_schema()::text AS schema,
        a.state::text AS "authorityState", a.background_transport_lane::text AS lane
      FROM ai_runtime_authorities a WHERE a.id = 'ai'
    `;
  } catch { return { mode: 'CHECK', runId: manifest.runId, status: 'DENIED', code: 'TARGET_CHECK_FAILED' }; }
  if (!target) return { mode: 'CHECK', runId: manifest.runId, status: 'ADMISSION_REQUIRED', code: 'TARGET_NOT_FOUND' };
  if (target.authorityState !== 'ACTIVE' || target.lane !== 'KAFKA') {
    return { mode: 'CHECK', runId: manifest.runId, status: 'DENIED', code: 'TARGET_NOT_READY' };
  }
  const operator = await prepareOperator(app, manifest).catch(() => ({ status: 'DENIED' as const, code: 'OPERATOR_PREPARATION_FAILED' }));
  const companion = await Promise.all((manifest.scope === 'OPERATOR_ONLY' ? [] : manifest.resources?.turnIds ?? []).map(turnId =>
    prepareCompanion(app, manifest, turnId).catch(() => ({ status: 'DENIED' as const, code: 'COMPANION_PREPARATION_FAILED' }))));
  const results = [...(manifest.resources?.taskId ? [operator] : []), ...companion];
  const status = results.some(result => result.status === 'DENIED' || result.status === 'PREPARATION_PENDING') ? 'DENIED'
    : results.length === 0 ? 'ADMISSION_REQUIRED' : results.every(result => result.status === 'PREPARED') ? 'PREPARED' : 'ADMISSION_REQUIRED';
  return { mode: 'CHECK', runId: manifest.runId, status, dispatchCertainty: 'NOT_SENT', physicalCalls: 0,
    target: { database: target.database, schema: target.schema, authorityState: target.authorityState, lane: target.lane },
    operator: manifest.resources?.taskId ? operator : { status: 'ADMISSION_REQUIRED', code: 'ADMISSION_REQUIRED' },
    companion: manifest.scope === 'OPERATOR_ONLY' ? [] : manifest.resources?.turnIds?.length ? companion : [{ status: 'ADMISSION_REQUIRED', code: 'ADMISSION_REQUIRED' }] };
}

type QualificationApp = Awaited<ReturnType<typeof NestFactory.createApplicationContext>>;

async function executeQualificationWorker(app: QualificationApp, manifest: ReturnType<typeof parseQualificationManifest>, stage: string,
  kind: 'RUN_COMPANION' | 'RUN_OPERATOR', targetId: string, job: ReturnType<typeof aiBackgroundJobSchema.parse>,
  faultState: { consumed: boolean }, signal?: AbortSignal): Promise<void> {
  const worker = app.get((await import('../learning-operator/jobs/background-job-worker.service.js')).BackgroundJobWorkerService,
    { strict: false });
  const dispatcher = app.get(BackgroundJobDispatcherService, { strict: false });
  const timeout = AbortSignal.timeout(180_000);
  const deliverySignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const run = () => deliverBoundBackgroundJob(dispatcher, job, manifest.runId,
    async (boundJob, source, abort) => { await worker.executeExactQualificationJob(boundJob, abort, source.heartbeat); },
    deliverySignal);
  const fault = manifest.qualificationFault;
  if (!faultState.consumed && fault && (fault.lane === (kind === 'RUN_OPERATOR' ? 'OPERATOR' : 'COMPANION')) && fault.stage === stage) {
    if (!manifest.pinnedRoute) throw new TypeError('QUALIFICATION_GEMINI_ROUTE_REQUIRED');
    let providerRequestId: string;
    if (fault.lane === 'COMPANION') providerRequestId = deriveCompanionCapabilityRequestId(manifest.actorId, targetId);
    else {
      const prisma = app.get(PrismaService, { strict: false });
      const task = await prisma.learningOperatorTask.findFirst({ where: { id: targetId, ownerId: manifest.actorId },
        select: { id: true, decisionCount: true } });
      if (!task) throw new TypeError('QUALIFICATION_FAULT_SCOPE_MISMATCH');
      const attempts = await prisma.learningOperatorUsageAttempt.count({ where: { taskId: task.id } });
      providerRequestId = deriveOperatorCapabilityRequestId(task.id, Math.max(task.decisionCount + 1, attempts + 1));
    }
    await withQualificationGeminiFault(app.get(AiCapabilityService, { strict: false }),
      app.get(OpenAiCompatibleProviderTransport, { strict: false }), { lane: fault.lane, actorId: manifest.actorId,
        resourceId: targetId, admissionRequestId: fault.requestId, providerRequestId, geminiRoute: manifest.pinnedRoute,
        caseId: fault.caseId }, run);
    faultState.consumed = true;
    return;
  }
  await run();
}

async function assertPrismaAiTarget(app: QualificationApp, aiTarget: DevelopmentTarget): Promise<void> {
  const prisma = app.get(PrismaService, { strict: false });
  const [actual] = await prisma.$queryRaw<Array<{ database: string; schema: string }>>`
    SELECT current_database()::text AS database, current_schema()::text AS schema
  `;
  assertQualificationAiDatabaseIdentity(aiTarget, actual);
}

type LiveBindings = { conversationId?: string; turnIds: [string?, string?]; taskId?: string; operationId?: string; operatorSubmittedAt?: number };

async function liveJob(app: QualificationApp, manifest: ReturnType<typeof parseQualificationManifest>, stage: string,
  bound: LiveBindings, faultState: { consumed: boolean }, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const prisma = app.get(PrismaService, { strict: false });
  const conversation = manifest.scope === 'OPERATOR_ONLY' ? undefined : await prisma.learningCompanionConversation.findFirst({ where: { ownerId: manifest.actorId,
    requestId: manifest.requestIds.conversationCreate } });
  if (!manifest.scope && (!conversation || conversation.status !== 'ACTIVE')) return { status: 'ADMISSION_REQUIRED', code: 'CONVERSATION_ADMISSION_REQUIRED' } as const;
  if (manifest.scope === 'OPERATOR_ONLY' && stage !== 'operator') throw new TypeError('QUALIFICATION_RESOURCE_SCOPE_DENIED');
  if (stage === 'conversation') return { status: 'ADMITTED' as const, resourceId: conversation!.id };
  if (!manifest.scope && bound.conversationId !== conversation!.id) throw new TypeError('QUALIFICATION_RESOURCE_SCOPE_DENIED');

  let kind: 'RUN_COMPANION' | 'RUN_OPERATOR';
  let targetId: string;
  if (stage === 'companion:0' || stage === 'companion:1') {
    const index = stage === 'companion:0' ? 0 : 1;
    const turn = await prisma.learningCompanionTurn.findUnique({ where: { ownerId_requestId: {
      ownerId: manifest.actorId, requestId: manifest.requestIds.companion[index],
    } } });
    if (!turn) return { status: 'ADMISSION_REQUIRED', code: 'TURN_ADMISSION_REQUIRED' } as const;
    if (turn.conversationId !== conversation!.id
      || manifest.scope !== 'COMPANION_ONLY' && manifest.resources?.conversationId && manifest.resources.conversationId !== conversation!.id
      || manifest.scope !== 'COMPANION_ONLY' && manifest.resources?.turnIds?.[index] && manifest.resources.turnIds[index] !== turn.id
      || bound.turnIds[index] && bound.turnIds[index] !== turn.id) {
      throw new TypeError('QUALIFICATION_RESOURCE_SCOPE_DENIED');
    }
    if (index === 0 && bound.turnIds[1]) throw new TypeError('QUALIFICATION_STAGE_ORDER_INVALID');
    if (index === 1 && !bound.turnIds[0]) throw new TypeError('QUALIFICATION_STAGE_ORDER_INVALID');
    const turnIds = [...(manifest.resources?.turnIds ?? [])];
    turnIds[index] = turn.id;
    manifest.resources = { ...manifest.resources, conversationId: conversation!.id, turnIds };
    const runtimeManifest = app.get(AI_QUALIFICATION_RUNTIME, { strict: false })?.manifest;
    if (!runtimeManifest || runtimeManifest.runId !== manifest.runId) throw new TypeError('QUALIFICATION_RUNTIME_MANIFEST_MISMATCH');
    runtimeManifest.resources = manifest.resources;
    kind = 'RUN_COMPANION'; targetId = turn.id;
  } else if (stage === 'operator') {
    const task = await prisma.learningOperatorTask.findFirst({ where: { ownerId: manifest.actorId, requestId: manifest.requestIds.operator } });
    if (!task) return { status: 'ADMISSION_REQUIRED', code: 'OPERATOR_ADMISSION_REQUIRED' } as const;
    if (!manifest.scope && (!bound.turnIds[0] || !bound.turnIds[1]) || manifest.resources?.taskId && manifest.resources.taskId !== task.id
      || bound.taskId && bound.taskId !== task.id) throw new TypeError('QUALIFICATION_RESOURCE_SCOPE_DENIED');
    kind = 'RUN_OPERATOR'; targetId = task.id;
  } else throw new TypeError('INVALID_QUALIFICATION_STAGE');

  const targetRevision = kind === 'RUN_COMPANION'
    ? (await prisma.learningCompanionTurn.findUnique({ where: { id: targetId }, select: { backgroundRevision: true } }))?.backgroundRevision
    : (await prisma.learningOperatorTask.findUnique({ where: { id: targetId }, select: { backgroundRevision: true } }))?.backgroundRevision;
  if (!Number.isSafeInteger(targetRevision) || (targetRevision as number) < 1) throw new TypeError('QUALIFICATION_JOB_NOT_FOUND');
  const dedupeKey = `v2:${kind}:${targetId}:${targetRevision}`;
  const outbox = await prisma.aiAgentJobOutbox.findUnique({ where: { dedupeKey, schemaVersion: 2 } });
  const parsed = aiBackgroundJobSchema.safeParse(outbox?.job);
  if (!outbox || !parsed.success || parsed.data.jobId !== outbox.id) throw new TypeError('QUALIFICATION_JOB_NOT_FOUND');
  await executeQualificationWorker(app, manifest, stage, kind, targetId, parsed.data, faultState, signal);
  if (kind === 'RUN_OPERATOR') {
    const task = await prisma.learningOperatorTask.findUnique({ where: { id: targetId }, select: { status: true } });
    if (!task) throw new TypeError('QUALIFICATION_RESOURCE_NOT_FOUND');
    return { status: 'DECISION_SETTLED' as const, dispatchCertainty: 'MAY_HAVE_BEEN_SENT' as const,
      taskStatus: task.status, resourceId: targetId };
  }
  const turn = await prisma.learningCompanionTurn.findUnique({ where: { id: targetId }, select: { status: true } });
  if (turn?.status !== 'COMPLETED') throw new TypeError('QUALIFICATION_COMPANION_NOT_COMPLETED');
  return { status: 'EXECUTED' as const, dispatchCertainty: 'MAY_HAVE_BEEN_SENT' as const, resourceId: targetId };
}

async function assertLiveAppReady(app: QualificationApp, manifest: ReturnType<typeof parseQualificationManifest>): Promise<void> {
  const runtime = app.get(AI_QUALIFICATION_RUNTIME, { strict: false });
  const budget = app.get(QUALIFICATION_CALL_BUDGET, { strict: false });
  const capability = app.get(AiCapabilityService, { strict: false });
  const operatorRunner = app.get(OperatorRunnerService, { strict: false });
  const companionService = app.get(CompanionService, { strict: false });
  const tasks = app.get(OperatorTaskService, { strict: false });
  if (!runtime || runtime.manifest.runId !== manifest.runId || budget !== runtime.budget
    || capability.qualificationBudget !== budget || operatorRunner.qualificationBudget !== budget
    || companionService.qualificationBudget !== budget || tasks.policy.allowApply !== Boolean(manifest.ownerApply)) {
    throw new TypeError('QUALIFICATION_DI_BUDGET_OR_POLICY_MISMATCH');
  }
}

async function runLiveStages(app: QualificationApp, manifest: ReturnType<typeof parseQualificationManifest>,
  admit: ReturnType<typeof createQualificationAdmission>): Promise<0 | 1> {
  const bound: LiveBindings = { turnIds: [] };
  const faultState = { consumed: false };
  const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
  const controller = new AbortController();
  let closing = false;
  const closeInput = () => {
    if (closing) return;
    closing = true;
    controller.abort();
    process.exitCode = 1;
    app.get(OperatorRunnerService, { strict: false }).beginDrain();
    app.get(CompanionService, { strict: false }).beginDrain();
    input.close();
  };
  process.once('SIGINT', closeInput);
  process.once('SIGTERM', closeInput);
  const removeDisconnectListener = onQualificationParentDisconnect(closeInput);
  let result: 0 | 1;
  const emit = (value: Record<string, unknown>) => process.stdout.write(`${JSON.stringify(value)}\n`);
  try {
    result = await runQualificationStageProtocol(input, async (stage: QualificationStage) => {
      const companionActive = (stage === 'operator' || stage === 'operator:admit') && Boolean(await app.get(PrismaService, { strict: false })
        .learningCompanionTurn.findFirst({ where: { ownerId: manifest.actorId, status: { in: ['QUEUED', 'RUNNING'] } }, select: { id: true } }));
      if (stage === 'operator:admit') {
        const prisma = app.get(PrismaService, { strict: false });
        const where = { ownerId: manifest.actorId, requestId: manifest.requestIds.operator };
        if (manifest.qualificationProvider === 'DEEPSEEK' && await prisma.learningOperatorTask.findFirst({ where, select: { id: true } })) {
          throw new TypeError('DEEPSEEK_OPERATOR_ADMISSION_ALREADY_USED');
        }
        bound.operatorSubmittedAt = performance.now();
        await admit('operator', undefined, companionActive, controller.signal);
        const task = await prisma.learningOperatorTask.findFirst({ where });
        if (!task) throw new TypeError('QUALIFICATION_ADMISSION_NOT_PERSISTED');
        const view = await admit.readTask(task.id, controller.signal);
        const input = manifest.admissions?.operator;
        if (view.status !== 'QUEUED' || view.counters.decisions !== 0 || view.counters.tools !== 0 || view.proposal
          || input?.kind !== 'GOAL_TO_SKILLS' || view.reviewedGoal !== maskOperatorGoal(input.goal)
          || task.profileVersion !== input.consent.profileVersion || task.consentVersion !== input.consent.termsVersion) {
          throw new TypeError('QUALIFICATION_ADMISSION_NOT_BOUND');
        }
        bound.taskId = task.id;
        emit({ mode: 'LIVE', runId: manifest.runId, event: 'OPERATOR_ADMISSION_GATE', taskId: task.id,
          physicalCalls: app.get(QUALIFICATION_CALL_BUDGET, { strict: false }).physicalCalls });
        return { status: 'ADMITTED' as const, resourceId: task.id };
      }
      if (stage === 'operator' && manifest.operatorDialogue) {
        if (companionActive || !bound.taskId) throw new TypeError('QUALIFICATION_STAGE_ORDER_INVALID');
        const taskId = bound.taskId;
        const view = await runOperatorDialogue(manifest, taskId, admit, async () => {
          const outcome = await liveJob(app, manifest, 'operator', bound, faultState, controller.signal);
          if (outcome.resourceId !== taskId) throw new TypeError('QUALIFICATION_RESOURCE_SCOPE_DENIED');
        }, emit, controller.signal, bound.operatorSubmittedAt);
        if (manifest.wpR4Study && !view.proposal && (view.status === 'PARTIAL' || view.status === 'WAITING_INPUT')) {
          emit({ mode: 'LIVE', runId: manifest.runId,
            event: view.status === 'WAITING_INPUT' ? 'OPERATOR_UNEXPECTED_CLARIFICATION' : 'OPERATOR_PARTIAL',
            taskId, counters: view.counters,
            physicalCalls: app.get(QUALIFICATION_CALL_BUDGET, { strict: false }).physicalCalls });
          return { status: 'EXECUTED' as const, taskStatus: view.status, resourceId: taskId };
        }
        emit({ mode: 'LIVE', runId: manifest.runId, event: 'OPERATOR_PROPOSAL', taskId, counters: view.counters,
          operationId: view.proposal!.operationId, physicalCalls: app.get(QUALIFICATION_CALL_BUDGET, { strict: false }).physicalCalls });
        bound.operationId = view.proposal!.operationId;
        return { status: 'PROPOSAL_READY' as const, taskStatus: view.status, resourceId: taskId };
      }
      if (stage === 'operator:apply') {
        if (!manifest.ownerApply || !bound.taskId || !bound.operationId) throw new TypeError('QUALIFICATION_APPLY_NOT_BOUND');
        const before = await admit.readTask(bound.taskId, controller.signal);
        if (before.status !== 'APPLY_QUEUED' || before.proposal?.operationId !== bound.operationId
          || before.proposal.operationStatus !== 'CONFIRMED') throw new TypeError('QUALIFICATION_EXACT_CONFIRMATION_REQUIRED');
        const calls = app.get(QUALIFICATION_CALL_BUDGET, { strict: false }).physicalCalls;
        await liveJob(app, manifest, 'operator', bound, faultState, controller.signal);
        const after = await admit.readTask(bound.taskId, controller.signal);
        if (after.status !== 'COMPLETED' || after.outcome?.kind !== 'COMPLETE'
          || app.get(QUALIFICATION_CALL_BUDGET, { strict: false }).physicalCalls !== calls) throw new TypeError('QUALIFICATION_APPLY_NOT_VERIFIED');
        emit({ mode: 'LIVE', runId: manifest.runId, event: 'OPERATOR_APPLIED', taskId: bound.taskId,
          operationId: bound.operationId, outcome: after.outcome, physicalCalls: calls });
        return { status: 'EXECUTED' as const, resourceId: bound.taskId, taskStatus: after.status };
      }
      if (stage === 'operator:cancel') {
        if (!manifest.draftCancel || !bound.taskId) throw new TypeError('QUALIFICATION_DRAFT_CANCEL_NOT_BOUND');
        const before = await admit.readTask(bound.taskId, controller.signal);
        if (manifest.wpR4Study && before.status === 'PARTIAL' && !before.proposal) {
          emit({ mode: 'LIVE', runId: manifest.runId, event: 'OPERATOR_DRAFT_CANCEL_SKIPPED', taskId: bound.taskId,
            taskStatus: before.status, physicalCalls: app.get(QUALIFICATION_CALL_BUDGET, { strict: false }).physicalCalls });
          return { status: 'EXECUTED' as const, resourceId: bound.taskId, taskStatus: before.status };
        }
        if (manifest.wpR4Study && before.status === 'WAITING_INPUT' && !before.proposal) {
          await admit.cancel(bound.taskId, before.revision, controller.signal);
          const after = await admit.readTask(bound.taskId, controller.signal);
          if (after.status !== 'CANCELLED' || after.revision <= before.revision
            || after.counters.decisions !== before.counters.decisions || after.counters.tools !== before.counters.tools) {
            throw new TypeError('QUALIFICATION_CLARIFICATION_CANCEL_NOT_VERIFIED');
          }
          emit({ mode: 'LIVE', runId: manifest.runId, event: 'OPERATOR_CLARIFICATION_CANCELLED', taskId: bound.taskId,
            revision: after.revision, physicalCalls: app.get(QUALIFICATION_CALL_BUDGET, { strict: false }).physicalCalls });
          return { status: 'EXECUTED' as const, resourceId: bound.taskId, taskStatus: after.status };
        }
        if (before.status !== 'WAITING_CONFIRMATION' || before.proposal?.operationStatus !== 'DRAFT'
          || !before.proposal.operationId) throw new TypeError('QUALIFICATION_DRAFT_CANCEL_REQUIRES_DRAFT');
        await admit.cancel(bound.taskId, before.revision, controller.signal);
        const after = await admit.readTask(bound.taskId, controller.signal);
        if (after.status !== 'CANCELLED' || after.revision <= before.revision
          || after.counters.decisions !== before.counters.decisions || after.counters.tools !== before.counters.tools) {
          throw new TypeError('QUALIFICATION_DRAFT_CANCEL_NOT_VERIFIED');
        }
        emit({ mode: 'LIVE', runId: manifest.runId, event: 'OPERATOR_DRAFT_CANCELLED', taskId: bound.taskId,
          operationId: before.proposal.operationId, revision: after.revision,
          physicalCalls: app.get(QUALIFICATION_CALL_BUDGET, { strict: false }).physicalCalls });
        return { status: 'EXECUTED' as const, resourceId: bound.taskId, taskStatus: after.status };
      }
      if (stage === 'companion:readback') {
        if (manifest.scope !== 'COMPANION_ONLY' || !bound.conversationId || !bound.turnIds[0] || !bound.turnIds[1]
          || bound.turnIds[0] === bound.turnIds[1]) throw new TypeError('QUALIFICATION_COMPANION_READBACK_NOT_BOUND');
        return { status: 'EXECUTED' as const, resourceId: bound.conversationId };
      }
      await admit(stage, bound.conversationId, companionActive, controller.signal);
      const outcome = await liveJob(app, manifest, stage, bound, faultState, controller.signal);
      if (outcome.status !== 'ADMISSION_REQUIRED') {
        if (stage === 'conversation') {
          bound.conversationId = outcome.resourceId;
          manifest.resources = { ...manifest.resources, conversationId: outcome.resourceId };
        }
        else if (stage === 'companion:0') bound.turnIds[0] = outcome.resourceId;
        else if (stage === 'companion:1') bound.turnIds[1] = outcome.resourceId;
        else if (stage === 'operator') bound.taskId = outcome.resourceId;
      }
      return outcome;
    }, emit, manifest.runId, controller.signal, manifest.scope, Boolean(manifest.operatorDialogue), Boolean(manifest.ownerApply), Boolean(manifest.draftCancel));
  } finally {
    input.close();
    process.off('SIGINT', closeInput);
    process.off('SIGTERM', closeInput);
    removeDisconnectListener();
  }
  if (result !== 0) process.exitCode = result;
  return result;
}

function waitForProcessClose(child: ChildProcess): Promise<void> {
  if ((child as ChildProcess & { qualificationClosed?: boolean }).qualificationClosed) return Promise.resolve();
  return new Promise(resolve => child.once('close', () => resolve()));
}

export async function stopLearningSupervisor(child: ChildProcess): Promise<void> {
  const supervisor = child as ChildProcess & { qualificationStopProof?: boolean; qualificationExitProof?: boolean;
    qualificationClosed?: boolean };
  if (supervisor.qualificationClosed) {
    if (child.exitCode !== 0 || child.signalCode !== null || supervisor.qualificationStopProof !== true
      || supervisor.qualificationExitProof !== true) throw new Error('LEARNING_QUALIFICATION_STOP_UNCONFIRMED');
    return;
  }
  try { (child.stdio[3] as NodeJS.WritableStream | null)?.write('QUALIFICATION_STOP\n'); } catch { /* The wrapper will detect pipe loss. */ }
  if (process.platform !== 'win32') child.kill('SIGTERM');
  await Promise.race([waitForProcessClose(child), new Promise(resolve => setTimeout(resolve, 40_000))]);
  if (!supervisor.qualificationClosed) child.kill('SIGKILL');
  await waitForProcessClose(child);
  if (child.exitCode !== 0 || child.signalCode !== null || supervisor.qualificationStopProof !== true
    || supervisor.qualificationExitProof !== true) throw new Error('LEARNING_QUALIFICATION_STOP_UNCONFIRMED');
}

export async function startLearningSupervisor(manifest: ReturnType<typeof parseQualificationManifest>,
  target: DevelopmentTarget, baseEnvironment: NodeJS.ProcessEnv, signal?: AbortSignal): Promise<ChildProcess> {
  signal?.throwIfAborted();
  const { targetEnvironment } = await import('../../../../scripts/lib/development-targets.mjs');
  const env = targetEnvironment(target, baseEnvironment);
  delete env.NEXEDU_AGENT_QUALIFICATION_POLICY_JSON;
  delete env.NEXEDU_AI_QUALIFICATION_ACCESS_TOKEN;
  delete env.AI_PROCESS_ROLE;
  delete env.AI_PROVIDER_DISPATCH_ENABLED;
  env.NEXEDU_AI_QUALIFICATION_PARENT_PIPE = '3';
  env.NEXEDU_AI_QUALIFICATION_PARENT_PID = String(process.pid);
  env.NEXEDU_AI_QUALIFICATION_PARENT_HEARTBEAT_FILE = process.env.NEXEDU_AI_QUALIFICATION_PARENT_HEARTBEAT_FILE ?? '';
  env.AI_QUALIFICATION_MODE = manifest.mode;
  env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON = JSON.stringify(manifest);
  env.NEXEDU_OPERATOR_ALLOW_APPLY = 'false';
  const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../scripts/qualification-learning-supervisor.mjs');
  const child = spawn(process.execPath, [script], { cwd: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../'),
    env, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true });
  child.once('close', () => {
    (child as ChildProcess & { qualificationClosed?: boolean }).qualificationClosed = true;
  });
  return new Promise((resolve, reject) => {
    let settled = false;
    let statusBuffer = '';
    let timer: NodeJS.Timeout | undefined;
    let abort: () => void = () => undefined;
    const livenessPipe = child.stdio[3] as NodeJS.WritableStream;
    const statusPipe = child.stdio[4] as NodeJS.ReadableStream;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      if (error) void stopLearningSupervisor(child).then(() => reject(error), () => reject(error));
      else resolve(child);
    };
    const sendHeartbeat = () => {
      try { livenessPipe.write('QUALIFICATION_HEARTBEAT\n'); }
      catch { finish(new Error('LEARNING_QUALIFICATION_PROCESS_LOST')); }
    };
    const heartbeat = setInterval(sendHeartbeat, 500);
    heartbeat.unref();
    sendHeartbeat();
    abort = () => finish(new Error('QUALIFICATION_PARENT_ABORTED'));
    const onMessage = (message: unknown) => {
      const record = message && typeof message === 'object' ? message as Record<string, unknown> : {};
      const event = record.event;
      if (event === 'READY') finish();
      else if (event === 'FAILED') finish(new Error('LEARNING_QUALIFICATION_START_FAILED'));
      else if (event === 'STOPPED') {
        (child as ChildProcess & { qualificationStopProof?: boolean }).qualificationStopProof = record.drained === true;
      }
      else if (event === 'EXITED') {
        const supervisor = child as ChildProcess & { qualificationExited?: boolean; qualificationExitProof?: boolean;
          qualificationStopProof?: boolean };
        supervisor.qualificationExited = true;
        supervisor.qualificationExitProof = record.drained === true && record.exitCode === 0
          && supervisor.qualificationStopProof === true;
        child.emit('message', message);
      }
    };
    const onStatusData = (chunk: Buffer | string) => {
      statusBuffer += chunk.toString();
      if (Buffer.byteLength(statusBuffer) > 4_096) return finish(new Error('LEARNING_QUALIFICATION_STATUS_INVALID'));
      const lines = statusBuffer.split(/\r?\n/u);
      statusBuffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line) continue;
        try { onMessage(JSON.parse(line)); }
        catch { finish(new Error('LEARNING_QUALIFICATION_STATUS_INVALID')); return; }
      }
    };
    const onError = () => {
      if (settled) {
        (child as ChildProcess & { qualificationExited?: boolean }).qualificationExited = true;
        child.emit('message', { event: 'EXITED' });
      }
      else finish(new Error('LEARNING_QUALIFICATION_START_FAILED'));
    };
    const onExit = () => {
      if (settled) {
        (child as ChildProcess & { qualificationExited?: boolean }).qualificationExited = true;
        child.emit('message', { event: 'EXITED' });
      } else finish(new Error('LEARNING_QUALIFICATION_START_FAILED'));
    };
    timer = setTimeout(() => finish(new Error('LEARNING_QUALIFICATION_START_TIMEOUT')), 30_000);
    signal?.addEventListener('abort', abort, { once: true });
    statusPipe.setEncoding('utf8');
    statusPipe.on('data', onStatusData);
    child.once('error', onError);
    child.once('exit', onExit);
    child.on('close', () => clearInterval(heartbeat));
    if (signal?.aborted) abort();
  });
}

export async function runCorpusChild(manifest: ReturnType<typeof parseQualificationManifest>, childRunner: string,
  learningTarget: DevelopmentTarget, baseEnvironment: NodeJS.ProcessEnv, aiEnvironment: NodeJS.ProcessEnv, signal?: AbortSignal,
  budgetSnapshot?: QualificationBudgetUsageSnapshot) {
  const learning = await startLearningSupervisor(manifest, learningTarget, baseEnvironment, signal);
  const childController = new AbortController();
  const abortChild = () => childController.abort(signal?.reason);
  const onLearningExit = (message: unknown) => {
    if (message && typeof message === 'object' && (message as Record<string, unknown>).event === 'EXITED') {
      childController.abort(new Error('LEARNING_QUALIFICATION_PROCESS_LOST'));
    }
  };
  signal?.addEventListener('abort', abortChild, { once: true });
  learning.on('message', onLearningExit);
  if ((learning as ChildProcess & { qualificationExited?: boolean }).qualificationExited) onLearningExit({ event: 'EXITED' });
  if (signal?.aborted) abortChild();
  try {
    if (learning.exitCode !== null || learning.signalCode !== null) return { exitCode: null };
    const childEnvironment = { ...aiEnvironment };
    delete childEnvironment.NEXEDU_AI_QUALIFICATION_BUDGET_SNAPSHOT_JSON;
    if (budgetSnapshot) childEnvironment.NEXEDU_AI_QUALIFICATION_BUDGET_SNAPSHOT_JSON = JSON.stringify(budgetSnapshot);
    return await runQualificationChildProcess(process.execPath, [childRunner, '--live'], manifest, childController.signal, childEnvironment);
  } finally {
    signal?.removeEventListener('abort', abortChild);
    learning.off('message', onLearningExit);
    await stopLearningSupervisor(learning);
  }
}

async function withQualificationSupervisorContext<T>(
  baseEnvironment: NodeJS.ProcessEnv,
  run: (ctx: {
    childRunner: string;
    learningTarget: DevelopmentTarget;
    aiEnvironment: NodeJS.ProcessEnv;
    signal: AbortSignal;
  }) => Promise<T>,
  verifyApproval: () => void = requireQualificationCorpusApprovalBinding,
): Promise<T> {
  verifyApproval();
  const childRunner = process.argv[1];
  if (!childRunner) throw new TypeError('QUALIFICATION_RUNNER_PATH_REQUIRED');
  const { resolveDevelopmentTarget, targetEnvironment, verifyDevelopmentTarget } = await import('../../../../scripts/lib/development-targets.mjs');
  const learningTarget = resolveDevelopmentTarget('learning', { env: baseEnvironment, includeGenericOverrides: false });
  await verifyDevelopmentTarget(learningTarget);
  const aiTarget = resolveDevelopmentTarget('ai', { env: process.env, includeGenericOverrides: false });
  await verifyDevelopmentTarget(aiTarget);
  const aiEnvironment = targetEnvironment(aiTarget, process.env);
  assertQualificationAiRuntimeTarget(aiTarget, aiEnvironment);
  const heartbeatDirectory = await mkdtemp(path.join(tmpdir(), 'nexedu-ai-qualification-'));
  const heartbeatPath = path.join(heartbeatDirectory, 'parent.heartbeat');
  let heartbeatSequence = 0;
  writeFileSync(heartbeatPath, '0'.repeat(16));
  const previousHeartbeatPath = process.env.NEXEDU_AI_QUALIFICATION_PARENT_HEARTBEAT_FILE;
  process.env.NEXEDU_AI_QUALIFICATION_PARENT_HEARTBEAT_FILE = heartbeatPath;
  const controller = new AbortController();
  const abort = () => controller.abort();
  process.once('SIGINT', abort);
  process.once('SIGTERM', abort);
  const pulse = setInterval(() => {
    try { writeFileSync(heartbeatPath, String(++heartbeatSequence).padStart(16, '0'), { flag: 'r+' }); }
    catch { abort(); }
  }, 500);
  pulse.unref();
  try {
    return await run({ childRunner, learningTarget, aiEnvironment, signal: controller.signal });
  } finally {
    clearInterval(pulse);
    process.off('SIGINT', abort);
    process.off('SIGTERM', abort);
    if (previousHeartbeatPath === undefined) delete process.env.NEXEDU_AI_QUALIFICATION_PARENT_HEARTBEAT_FILE;
    else process.env.NEXEDU_AI_QUALIFICATION_PARENT_HEARTBEAT_FILE = previousHeartbeatPath;
    await unlink(heartbeatPath).catch(() => undefined);
    await rmdir(heartbeatDirectory).catch(() => undefined);
  }
}

async function runCorpusSupervisor(corpusPath: string, baseEnvironment: NodeJS.ProcessEnv): Promise<void> {
  if (process.argv.slice(2).length !== 2 || !corpusPath.trim()) throw new TypeError('INVALID_AI_QUALIFICATION_CORPUS_COMMAND');
  const corpus = parseQualificationCorpus(await readFile(corpusPath, 'utf8'));
  const approvalRecord = baseEnvironment.NEXEDU_AI_QUALIFICATION_CORPUS_APPROVAL_RECORD_JSON;
  if (corpus.cases[0]?.manifest.qualificationProvider === 'DEEPSEEK') {
    assertDeepSeekOperatorFixtures(corpus, await readFile(new URL('../../../learning-service/test/learning-operator/eval/v2/cases.json', import.meta.url)));
  }
  const result = await withQualificationSupervisorContext(baseEnvironment, ({ childRunner, learningTarget, aiEnvironment, signal }) =>
    runQualificationCorpus(corpus, (manifest, childSignal, budgetSnapshot) => runCorpusChild(
      manifest, childRunner, learningTarget, baseEnvironment, { ...aiEnvironment,
        NEXEDU_AI_QUALIFICATION_PARENT_HEARTBEAT_FILE: process.env.NEXEDU_AI_QUALIFICATION_PARENT_HEARTBEAT_FILE,
        NEXEDU_AI_DEEPSEEK_OPERATOR_CHILD: manifest.qualificationProvider === 'DEEPSEEK' ? manifest.runId : undefined,
        NEXEDU_AI_DEEPSEEK_OPERATOR_CORPUS_PATH: manifest.qualificationProvider === 'DEEPSEEK' ? path.resolve(corpusPath) : undefined,
        NEXEDU_AI_QUALIFICATION_CORPUS_APPROVAL_RECORD_JSON: approvalRecord,
      }, childSignal, budgetSnapshot), signal),
    () => { requireQualificationCorpusApprovalBinding(corpus, approvalRecord); });
  process.stdout.write(`${JSON.stringify({ event: 'CORPUS_SUMMARY', ...result })}\n`);
  if (result.status === 'STOPPED') process.exitCode = 1;
}

function groqAttemptMetadata(outcome: string | null | undefined) {
  const value = outcome ?? '';
  const httpStatus = /(?:^|\|)HTTP_(\d{3})(?:\||$)/u.exec(value)?.[1];
  const category = /^GENERATE_GROQ_([A-Z_]+)_HTTP_(?:NONE|\d{3})/u.exec(value)?.[1] ?? (value.startsWith('SETTLED|GROQ|') ? 'SETTLED' : undefined);
  const quotaHeaders: Record<string, string> = {};
  for (const part of value.split('|')) {
    const match = /^(limit-requests|limit-tokens|remaining-requests|remaining-tokens|reset-requests|reset-tokens)=([A-Za-z0-9.+:-]{1,64})$/u.exec(part);
    if (match) quotaHeaders[match[1]!] = match[2]!;
  }
  return { ...(httpStatus ? { httpStatus: Number(httpStatus) } : {}), ...(category ? { category } : {}), quotaHeaders };
}

async function runGroqBenchmarkSupervisor(corpusPath: string): Promise<void> {
  if (process.argv.slice(2).length !== 2 || !corpusPath.trim() || process.env.NODE_ENV !== 'development') {
    throw new TypeError('INVALID_GROQ_BENCHMARK_COMMAND');
  }
  const corpus = parseGroqBenchmarkCorpus(await readFile(corpusPath, 'utf8'));
  requireGroqBenchmarkApprovalBinding(corpus, process.env.NEXEDU_GROQ_BENCHMARK_APPROVAL_JSON);
  if ((process.env.AI_PROCESS_ROLE ?? 'api') !== 'api') throw new TypeError('AI_QUALIFICATION_HTTP_ROLE_REQUIRED');

  const manifest = buildGroqBenchmarkQualificationManifest(corpus);
  parseQualificationManifest(JSON.stringify(manifest));
  const previous = { role: process.env.AI_PROCESS_ROLE, mode: process.env.AI_QUALIFICATION_MODE,
    manifest: process.env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON };
  process.env.AI_PROCESS_ROLE ??= 'api';
  process.env.AI_QUALIFICATION_MODE = 'LIVE';
  process.env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON = JSON.stringify(manifest);
  configureAiRuntimeEnvironment();
  const { resolveAiServiceConfig } = await import('../config.js');
  const config = resolveAiServiceConfig();
  const runtime = resolveAiQualificationRuntime(process.env);
  if (!runtime || runtime.mode !== 'LIVE' || runtime.manifest.groqBenchmark?.corpusSha256 !== corpus.corpusSha256) {
    throw new TypeError('INVALID_AI_QUALIFICATION_RUNTIME');
  }
  const { resolveDevelopmentTarget, verifyDevelopmentTarget } = await import('../../../../scripts/lib/development-targets.mjs');
  const aiTarget = resolveDevelopmentTarget('ai', { env: process.env, includeGenericOverrides: false });
  assertQualificationAiRuntimeTarget(aiTarget, process.env);
  await verifyDevelopmentTarget(aiTarget);
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  const controller = new AbortController();
  const abort = () => controller.abort();
  process.once('SIGINT', abort);
  process.once('SIGTERM', abort);
  const expiryTimer = setTimeout(abort, Math.max(0, Date.parse(corpus.expiresAt) - Date.now()));
  expiryTimer.unref();
  const outcomes: Array<Record<string, unknown>> = [];
  let stopReason: string | undefined;
  let inputTokens = 0;
  let outputTokens = 0;
  let usdMicros = 0;
  let physicalCalls = 0;
  let accountingKnown = true;
  try {
    await assertPrismaAiTarget(app, aiTarget);
    const capability = app.get(AiCapabilityService, { strict: false });
    const budget = app.get(QUALIFICATION_CALL_BUDGET, { strict: false });
    if (capability.qualificationRuntime?.manifest.groqBenchmark?.corpusSha256 !== corpus.corpusSha256
      || capability.qualificationRuntime.budget !== budget || capability.qualificationBudget !== budget) {
      throw new TypeError('QUALIFICATION_DI_BUDGET_MISMATCH');
    }
    const prisma = app.get(PrismaService, { strict: false });
    const priorRequests = await prisma.aiProviderRequest.findMany({ where: { callerService: 'ai-qualification',
      requestId: { in: corpus.cases.map(entry => entry.request.requestId) } }, select: { requestId: true } });
    if (priorRequests.length > 0) throw new TypeError('GROQ_BENCHMARK_CORPUS_ALREADY_USED');
    for (const entry of corpus.cases) {
      if (controller.signal.aborted) { stopReason = 'AUTHORIZATION_EXPIRED_OR_ABORTED'; break; }
      while (true) {
        const pacingNow = Date.now();
        const recentAttempts = await prisma.aiProviderAttempt.findMany({ where: { phase: 'GENERATE', dispatchState: 'SETTLED',
          settledAt: { gt: new Date(pacingNow - 60_000) }, request: { provider: 'groq' } },
          select: { settledAt: true, observedInputTokens: true, observedOutputTokens: true } });
        const waitMs = groqRollingTpmWaitMs(recentAttempts, pacingNow, 8_000,
          corpus.limits.maxInputTokensPerCall + corpus.limits.maxOutputTokensPerCall);
        if (waitMs === 0) break;
        if (Date.now() + waitMs >= Date.parse(corpus.expiresAt)) { stopReason = 'AUTHORIZATION_EXPIRED'; break; }
        try { await sleepAbortable(waitMs, controller.signal); }
        catch { stopReason = 'AUTHORIZATION_EXPIRED_OR_ABORTED'; break; }
      }
      if (stopReason || controller.signal.aborted) { stopReason ??= 'AUTHORIZATION_EXPIRED_OR_ABORTED'; break; }
      const startedAt = Date.now();
      let view;
      try { view = await capability.submitQualificationBenchmarkCase(entry.request, entry.model, controller.signal); }
      catch { /* Read back the exact request before deciding whether dispatch was certain. */ }
      const row = await prisma.aiProviderRequest.findUnique({ where: { callerService_requestId: {
        callerService: 'ai-qualification', requestId: entry.request.requestId,
      } }, select: { status: true, provider: true, model: true, attempts: { orderBy: { attemptNumber: 'asc' }, select: {
        attemptId: true, phase: true, dispatchState: true, observedInputTokens: true, observedOutputTokens: true,
        observedUsdMicros: true, outcome: true,
      } } } });
      const attempts = row?.attempts ?? [];
      const generateAttempts = attempts.filter(attempt => attempt.phase === 'GENERATE');
      const settledAttempt = generateAttempts.length === 1 && generateAttempts[0]!.dispatchState === 'SETTLED'
        ? generateAttempts[0] : undefined;
      const dispatchedCalls = generateAttempts.filter(attempt => ['DISPATCHING', 'UNKNOWN', 'SETTLED'].includes(attempt.dispatchState)).length;
      const metadata = groqAttemptMetadata(generateAttempts.at(-1)?.outcome);
      const usage = view?.usage;
      const settledInput = usage?.inputTokens ?? settledAttempt?.observedInputTokens ?? null;
      const settledOutput = usage?.outputTokens ?? settledAttempt?.observedOutputTokens ?? null;
      const settledUsd = settledAttempt?.observedUsdMicros?.toString();
      const certainty = settledAttempt ? 'SENT' : generateAttempts.some(attempt => attempt.dispatchState === 'UNKNOWN')
        ? 'UNKNOWN' : view?.harness?.dispatchCertainty ?? 'NOT_SENT';
      const score = row?.status === 'SETTLED' && view?.status === 'SETTLED'
        ? scoreGroqBenchmarkCase(entry.caseId, view.result, entry.request.inputSchema === 'research.synthesize.v1') : undefined;
      const caseResult = { caseId: entry.caseId, repetition: entry.repetition, model: entry.model,
        requestId: entry.request.requestId, status: view?.status ?? row?.status ?? 'NOT_SENT',
        dispatchCertainty: certainty, physicalCalls: dispatchedCalls, attemptIds: attempts.map(attempt => attempt.attemptId),
        inputTokens: settledInput, outputTokens: settledOutput, usdMicros: settledUsd ?? null,
        wallMs: Date.now() - startedAt, timeToFirstTokenMs: null, ...metadata,
        ...(score ? { score } : {}) };
      outcomes.push(caseResult);
      if (!settledAttempt) {
        physicalCalls += dispatchedCalls;
        if (dispatchedCalls > 0) accountingKnown = false;
        stopReason = certainty === 'UNKNOWN' ? 'DISPATCH_UNKNOWN' : 'PROVIDER_OR_ADMISSION_FAILURE';
        break;
      }
      physicalCalls += dispatchedCalls;
      if (row?.provider !== 'groq' || row.model !== entry.model || view?.status !== 'SETTLED'
        || dispatchedCalls !== 1 || generateAttempts.length !== 1 || settledInput === null || settledOutput === null || settledUsd !== '0'
        || settledInput > corpus.limits.maxInputTokensPerCall || settledOutput > corpus.limits.maxOutputTokensPerCall || !score) {
        accountingKnown = false;
        stopReason = settledUsd !== '0' ? 'ACCOUNTING_OR_QUALITY_RESULT_INCOMPLETE' : 'SETTLEMENT_OR_PROFILE_MISMATCH';
        break;
      }
      inputTokens += settledInput;
      outputTokens += settledOutput;
      usdMicros += Number(settledUsd);
      if (inputTokens > corpus.limits.inputTokens || outputTokens > corpus.limits.outputTokens || budget.snapshot().usdMicros !== 0
        || budget.snapshot().generateCalls !== physicalCalls || budget.snapshot().calls !== physicalCalls) {
        stopReason = 'BUDGET_OR_ACCOUNTING_MISMATCH';
        break;
      }
    }
    const budgetSnapshot = budget.snapshot();
    const completed = outcomes.length === corpus.cases.length && !stopReason;
    process.stdout.write(`${JSON.stringify({ event: 'GROQ_BENCHMARK_SUMMARY', campaignId: corpus.campaignId,
      actorId: corpus.actorId, model: corpus.cases[0]!.model, corpusSha256: corpus.corpusSha256,
      sourceSha256: corpus.sourceSha256, profileVersion: corpus.profileVersion, status: completed ? 'COMPLETED' : 'STOPPED',
      ...(stopReason ? { stopReason } : {}), calls: physicalCalls,
      inputTokens: accountingKnown ? inputTokens : null, outputTokens: accountingKnown ? outputTokens : null,
      usdMicros: accountingKnown ? usdMicros : null,
      noRetry: true, concurrency: 1, timeToFirstTokenObserved: false, cases: outcomes,
      notRunCaseIds: corpus.cases.slice(outcomes.length).map(({ caseId, repetition }) => ({ caseId, repetition })),
      budget: { calls: budgetSnapshot.calls, generateCalls: budgetSnapshot.generateCalls,
        groqGenerateCalls: budgetSnapshot.providerPhaseCalls?.groqGenerateCalls ?? 0, usdMicros: budgetSnapshot.usdMicros } })}\n`);
    if (!completed) process.exitCode = 1;
  } finally {
    clearTimeout(expiryTimer);
    process.off('SIGINT', abort);
    process.off('SIGTERM', abort);
    await app.close();
    if (previous.role === undefined) delete process.env.AI_PROCESS_ROLE; else process.env.AI_PROCESS_ROLE = previous.role;
    if (previous.mode === undefined) delete process.env.AI_QUALIFICATION_MODE; else process.env.AI_QUALIFICATION_MODE = previous.mode;
    if (previous.manifest === undefined) delete process.env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON;
    else process.env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON = previous.manifest;
  }
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, ms);
    const onAbort = () => { clearTimeout(timer); reject(signal?.reason ?? new Error('Aborted')); };
    if (signal?.aborted) { clearTimeout(timer); reject(signal.reason ?? new Error('Aborted')); return; }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function runWpR4Supervisor(schedulePath: string, baseEnvironment: NodeJS.ProcessEnv): Promise<void> {
  if (process.argv.slice(2).length !== 2 || !schedulePath.trim()) throw new TypeError('INVALID_AI_QUALIFICATION_CORPUS_COMMAND');
  const schedule = parseWpR4StudySchedule(await readFile(schedulePath, 'utf8'));
  let minuteWindow: number | undefined;
  let callsInMinute = 0;
  const result = await withQualificationSupervisorContext(baseEnvironment, ({ childRunner, learningTarget, aiEnvironment, signal }) =>
    runWpR4QualificationStudy(schedule, async (cell, budgetSnapshot, cellSignal) => {
      const waitMs = wpR4MinutePacingWaitMs({
        minuteWindow,
        callsInMinute,
        expectedNextCalls: cell.caseSpec.maxDecisions * 2,
        nowMs: Date.now(),
        windowDeadlineMs: budgetSnapshot.windowDeadlineMs ?? Date.parse(schedule.expiresAt),
      });
      if (waitMs === null) return { exitCode: null, preLaunchStopReason: 'AUTHORIZATION_EXPIRED' };
      const effectiveSignal = cellSignal ?? signal;
      if (waitMs > 0) {
        try { await sleepAbortable(waitMs, effectiveSignal); }
        catch { return { exitCode: null, preLaunchStopReason: signal.aborted ? 'PARENT_ABORTED' : 'AUTHORIZATION_EXPIRED' }; }
      }
      if (effectiveSignal.aborted) {
        return { exitCode: null, preLaunchStopReason: signal.aborted ? 'PARENT_ABORTED' : 'AUTHORIZATION_EXPIRED' };
      }
      const resolvedAccessToken = resolveWpR4AccessToken(baseEnvironment, filePath => readFileSync(filePath, 'utf8'));
      const cellAiEnv: NodeJS.ProcessEnv = {
        ...aiEnvironment,
        ...(resolvedAccessToken !== undefined ? { NEXEDU_AI_QUALIFICATION_ACCESS_TOKEN: resolvedAccessToken } : {}),
        NEXEDU_AI_QUALIFICATION_BUDGET_SNAPSHOT_JSON: JSON.stringify(budgetSnapshot),
      };
      delete cellAiEnv.NEXEDU_AI_QUALIFICATION_ACCESS_TOKEN_FILE;
      const outcome = await runCorpusChild(cell.manifest, childRunner, learningTarget, baseEnvironment, cellAiEnv, effectiveSignal,
        budgetSnapshot) as Awaited<
        ReturnType<Parameters<typeof runWpR4QualificationStudy>[1]>
      >;
      const settledMinute = Math.floor(Date.now() / 60_000);
      const cellCalls = outcome.summary?.physicalCalls ?? (cell.caseSpec.maxDecisions * 2);
      callsInMinute = minuteWindow === settledMinute ? callsInMinute + cellCalls : cellCalls;
      minuteWindow = settledMinute;
      return outcome;
    }, () => Date.now(), signal), () => { requireWpR4ApprovalBinding(schedule, baseEnvironment.NEXEDU_WP_R4_APPROVAL_RECORD_JSON); });
  process.stdout.write(`${JSON.stringify({ event: 'WP_R4_STUDY_SUMMARY', ...result })}\n`);
  if (result.status === 'STOPPED') process.exitCode = 1;
}

async function main(): Promise<void> {
  const baseEnvironment = { ...process.env };
  loadLocalEnv();
  const args = process.argv.slice(2);
  if (args[0] === '--vibi-qualification') {
    if (args.length !== 2) throw new TypeError('INVALID_VIBI_QUALIFICATION_COMMAND');
    await runVibiQualificationSupervisor(args[1]!, baseEnvironment);
    return;
  }
  if (args[0] === '--prepare-groq-benchmark') {
    const retest = args.length === 4 && (args[3] === '--agent2-price' ? 'agent2-price' : args[3] === '--retest');
    if (args.length !== 3 && !retest) throw new TypeError('INVALID_GROQ_BENCHMARK_COMMAND');
    const now = new Date();
    const corpus = buildGroqBenchmarkCorpus({ actorId: args[1]!, campaignId: randomUUID(), boundAt: now.toISOString(), expiresAt: args[2]!, retest });
    process.stdout.write(`${JSON.stringify(corpus)}\n`);
    return;
  }
  if (args[0] === '--groq-benchmark') {
    if (args.length !== 2) throw new TypeError('INVALID_GROQ_BENCHMARK_COMMAND');
    await runGroqBenchmarkSupervisor(args[1]!);
    return;
  }
  if (args[0] === '--corpus') {
    if (args.length !== 2) throw new TypeError('INVALID_AI_QUALIFICATION_CORPUS_COMMAND');
    await runCorpusSupervisor(args[1], baseEnvironment);
    return;
  }
  if (args[0] === '--wp-r4') {
    if (args.length !== 2) throw new TypeError('INVALID_AI_QUALIFICATION_CORPUS_COMMAND');
    await runWpR4Supervisor(args[1], baseEnvironment);
    return;
  }
  const manifest = parseQualificationManifest(process.env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON ?? '');
  const command = resolveQualificationCommand(args, manifest);
  if (manifest.qualificationProvider === 'DEEPSEEK') {
    const corpusPath = baseEnvironment.NEXEDU_AI_DEEPSEEK_OPERATOR_CORPUS_PATH;
    if (!corpusPath || !path.isAbsolute(corpusPath)) throw new TypeError('DEEPSEEK_OPERATOR_SUPERVISOR_REQUIRED');
    const corpus = parseQualificationCorpus(await readFile(corpusPath, 'utf8'));
    const record = requireQualificationCorpusApprovalBinding(corpus, baseEnvironment.NEXEDU_AI_QUALIFICATION_CORPUS_APPROVAL_RECORD_JSON);
    if (record.kind !== 'DEEPSEEK_OPERATOR_PO_APPROVAL'
      || !corpus.cases.some(entry => qualificationContextMatches(entry.manifest, manifest))) {
      throw new TypeError('DEEPSEEK_OPERATOR_APPROVAL_BINDING_REQUIRED');
    }
    assertDeepSeekOperatorFixtures(corpus, await readFile(new URL('../../../learning-service/test/learning-operator/eval/v2/cases.json', import.meta.url)));
    bindApprovedDeepSeekOperatorChild(manifest);
  }
  const admit = command.mode === 'LIVE'
    ? createQualificationAdmission(manifest, process.env.NEXEDU_AI_QUALIFICATION_ACCESS_TOKEN ?? '') : undefined;
  process.env.AI_QUALIFICATION_MODE = command.mode;
  configureAiRuntimeEnvironment();
  const { resolveAiServiceConfig } = await import('../config.js');
  const config = resolveAiServiceConfig();
  const runtime = resolveAiQualificationRuntime(process.env);
  if (!runtime) throw new TypeError('INVALID_AI_QUALIFICATION_RUNTIME');
  if (command.mode === 'LIVE' && config.processRole !== 'api' && config.processRole !== 'combined') {
    throw new TypeError('AI_QUALIFICATION_HTTP_ROLE_REQUIRED');
  }
  const developmentTargets = await import('../../../../scripts/lib/development-targets.mjs');
  const aiTarget = developmentTargets.resolveDevelopmentTarget('ai', { env: process.env, includeGenericOverrides: false });
  assertQualificationAiRuntimeTarget(aiTarget, process.env);
  await developmentTargets.verifyDevelopmentTarget(aiTarget);
  const httpRuntime = command.mode === 'LIVE' ? await createAiHttpRuntime(config, false) : undefined;
  const app = httpRuntime?.app ?? await NestFactory.createApplicationContext(AppModule, { logger: false });
  let caseSummary: QualificationCaseSummary | undefined;
  let budgetSnapshot: QualificationBudgetUsageSnapshot | undefined;
  let liveStageResult: 0 | 1 = 1;
  let liveStagesStarted = false;
  let admissionDrainFailed = false;
  try {
    await assertPrismaAiTarget(app, aiTarget);
    app.get(AI_QUALIFICATION_RUNTIME, { strict: false });
    if (command.mode === 'CHECK') {
      const result = await runCheck(app, manifest);
      process.stdout.write(`${JSON.stringify(result)}\n`);
      if (result.status === 'DENIED') process.exitCode = 1;
    } else {
      await assertLiveAppReady(app, manifest);
      await httpRuntime!.listen();
      liveStagesStarted = true;
      liveStageResult = await runLiveStages(app, manifest, admit!);
    }
  } finally {
    if (httpRuntime) {
      try {
        if (liveStagesStarted) {
          app.get(OperatorRunnerService, { strict: false }).beginDrain();
          app.get(CompanionService, { strict: false }).beginDrain();
          if (httpRuntime.drain) {
            await httpRuntime.drain.beginDrain();
            if (!await httpRuntime.drain.waitForDrain(18_000)) {
              admissionDrainFailed = true;
              process.stderr.write(`${JSON.stringify({ event: 'QUALIFICATION_SHUTDOWN_FAILED', code: 'QUALIFICATION_ADMISSION_DRAIN_FAILED' })}\n`);
            }
          }
          const worker = app.get((await import('../learning-operator/jobs/background-job-worker.service.js')).BackgroundJobWorkerService,
            { strict: false });
          await worker.stopQualificationRun();
          caseSummary = await worker.readQualificationCaseSummary();
          budgetSnapshot = app.get(QUALIFICATION_CALL_BUDGET, { strict: false }).snapshot();
        }
      } finally { await httpRuntime.close(); }
    } else await app.close();
  }
  if (caseSummary) {
    process.stdout.write(`${JSON.stringify({ event: 'CASE_SUMMARY', ...caseSummary })}\n`);
    if (budgetSnapshot) process.stdout.write(`${JSON.stringify({ event: 'BUDGET_SNAPSHOT', snapshot: budgetSnapshot })}\n`);
    if (qualificationCaseExitCode(liveStageResult, caseSummary, Boolean(manifest.wpR4Study), admissionDrainFailed) !== 0) process.exitCode = 1;
  }
}

async function runVibiQualificationSupervisor(casePath: string, baseEnvironment: NodeJS.ProcessEnv): Promise<void> {
  if (!casePath.trim() || process.env.NODE_ENV !== 'development' || process.env.AI_PROCESS_ROLE !== 'api'
    || baseEnvironment.AI_QUALIFICATION_MODE !== undefined || process.env.AI_QUALIFICATION_MODE !== undefined
    || process.env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON !== undefined
    || ['NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON', 'NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON',
      'NEXEDU_AGENT_BROWSER_LIVE_JSON', 'NEXEDU_AGENT_RESEARCH_STUDY_GRANT_JSON',
      'NEXEDU_AGENT_RESEARCH_DEMO_GRANT_JSON', 'NEXEDU_AI_QUALIFICATION_BUDGET_SNAPSHOT_JSON']
      .some((name) => process.env[name] !== undefined)) throw new TypeError('VIBI_QUALIFICATION_RUNTIME_NOT_ISOLATED');
  const grant = loadVibiQualificationGrant(process.env);
  const cases = await readVibiQualificationCases(casePath, grant);
  process.env.AI_QUALIFICATION_MODE = 'VIBI';
  configureAiRuntimeEnvironment();
  const { resolveAiServiceConfig } = await import('../config.js');
  if (resolveAiServiceConfig().processRole !== 'api') throw new TypeError('VIBI_QUALIFICATION_API_ROLE_REQUIRED');
  const developmentTargets = await import('../../../../scripts/lib/development-targets.mjs');
  const aiTarget = developmentTargets.resolveDevelopmentTarget('ai', { env: process.env, includeGenericOverrides: false });
  assertQualificationAiRuntimeTarget(aiTarget, process.env);
  await developmentTargets.verifyDevelopmentTarget(aiTarget);
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  const controller = new AbortController();
  const abort = () => controller.abort();
  process.once('SIGINT', abort);
  process.once('SIGTERM', abort);
  const expiryTimer = setTimeout(abort, Math.max(0, grant.expiresAt - Date.now()));
  expiryTimer.unref();
  try {
    await assertPrismaAiTarget(app, aiTarget);
    const capability = app.get(AiCapabilityService);
    const reconcile = await createVibiUsageReconciler(grant, controller.signal);
    const outcome = await runVibiQualificationCases(cases,
      ({ request, model }) => capability.submitVibiQualificationCase(request, model, controller.signal),
      (requestId) => capability.getUsageProjection('ai-vibi-qualification', requestId), grant, reconcile);
    process.stdout.write(`${JSON.stringify({ event: 'VIBI_QUALIFICATION_SUMMARY', grantId: grant.definition.grantId,
      accountAlias: grant.definition.accountAlias, ...outcome })}\n`);
    if (outcome.status !== 'COMPLETE') process.exitCode = 1;
  } finally {
    clearTimeout(expiryTimer);
    process.off('SIGINT', abort);
    process.off('SIGTERM', abort);
    await app.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main().catch((error: unknown) => {
    const safeCodes = ['G_L_APPROVAL_BINDING_REQUIRED', 'GROQ_BENCHMARK_APPROVAL_BINDING_REQUIRED', 'GROQ_BENCHMARK_CORPUS_ALREADY_USED',
      'INVALID_GROQ_BENCHMARK_COMMAND', 'INVALID_GROQ_BENCHMARK_CORPUS', 'AI_QUALIFICATION_HTTP_ROLE_REQUIRED',
      'QUALIFICATION_DI_BUDGET_MISMATCH', 'OPENROUTER_QUALIFICATION_RETIRED', 'INVALID_VIBI_QUALIFICATION_COMMAND',
      'VIBI_QUALIFICATION_RUNTIME_NOT_ISOLATED', 'VIBI_QUALIFICATION_API_ROLE_REQUIRED', 'VIBI_QUALIFICATION_GRANT_REQUIRED',
      'INVALID_VIBI_QUALIFICATION_GRANT', 'VIBI_QUALIFICATION_CASE_ORDER_MISMATCH', 'VIBI_QUALIFICATION_CASE_NOT_AUTHORIZED',
      'VIBI_QUALIFICATION_CASE_FILE_TOO_LARGE'];
    const code = error instanceof TypeError && safeCodes.includes(error.message)
      ? error.message : 'AI_QUALIFICATION_CHECK_FAILED';
    process.stderr.write(`[ai-service] Qualification check failed (${code}).\n`);
    process.exitCode = 1;
  });
}
