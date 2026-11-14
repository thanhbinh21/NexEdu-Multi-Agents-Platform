import 'reflect-metadata';
import { createInterface } from 'node:readline';
import { NestFactory } from '@nestjs/core';
import { aiBackgroundJobSchema, companionGenerationInputSchema } from '@lms/types';
import { AppModule } from '../app.module.js';
import { AiCapabilityService } from '../capabilities/ai-capability.service.js';
import { AI_QUALIFICATION_RUNTIME, QUALIFICATION_CALL_BUDGET, parseQualificationManifest,
  resolveAiQualificationRuntime, resolveQualificationCommand } from './qualification-runtime.js';
import { configureAiRuntimeEnvironment, loadLocalEnv } from '../runtime-bootstrap.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { AiDecisionProvider, deriveOperatorCapabilityRequestId } from '../learning-operator/providers/ai-decision.provider.js';
import { AiCompanionProvider, deriveCompanionCapabilityRequestId } from '../learning-companion/providers/ai-companion.provider.js';
import { CompanionGrounding } from '../learning-companion/companion-grounding.js';
import { projectOperatorProviderDeclarations } from '../agent-core/tools/capability-definitions.js';
import { maskOperatorGoal, OperatorTaskService, type TaskActor } from '../learning-operator/operator-task.service.js';
import { OperatorRunnerService } from '../learning-operator/operator-runner.service.js';
import { CompanionService } from '../learning-companion/companion.service.js';
import { AI_POLICY } from '../agent-core/policies/ai-policy.js';
import { createAiHttpRuntime } from '../http-runtime.js';
import { runQualificationStageProtocol, type QualificationStage } from './stage-protocol.js';
import { createQualificationAdmission } from './admission.js';
import { runOperatorDialogue } from './operator-dialogue.js';

type SafePrepared = { status: 'PREPARED'; dispatchCertainty: 'NOT_SENT'; model: string; profileVersion: string;
  requestBytes: { countTokens: number; generation: number } };
type LaneResult = SafePrepared | { status: 'ADMISSION_REQUIRED' | 'PREPARATION_PENDING' | 'DENIED'; code: string };

function safeResult(value: unknown): LaneResult {
  if (typeof value !== 'object' || value === null) return { status: 'DENIED', code: 'PREPARATION_UNAVAILABLE' };
  const row = value as Record<string, unknown>;
  if (row.status === 'PREPARED' && row.dispatchCertainty === 'NOT_SENT' && typeof row.model === 'string'
    && typeof row.profileVersion === 'string' && typeof row.requestBytes === 'object' && row.requestBytes !== null) {
    const bytes = row.requestBytes as Record<string, unknown>;
    if (Number.isSafeInteger(bytes.countTokens) && Number.isSafeInteger(bytes.generation)) return {
      status: 'PREPARED', dispatchCertainty: 'NOT_SENT', model: row.model, profileVersion: row.profileVersion,
      requestBytes: { countTokens: bytes.countTokens as number, generation: bytes.generation as number },
    };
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
  const checkpoint = stored ?? { context: { actorId: task.ownerId, taskId: task.id, traceId, ownerControlEpoch,
    nextProposalRevision: 1, observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {} }, observations: [] };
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
    || JSON.stringify(turnInput.contextRefs) !== JSON.stringify(admittedTurn.contextRefs)
    || JSON.stringify(turnInput.contextSnapshot) !== JSON.stringify(admittedTurn.contextSnapshot)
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

type LiveBindings = { conversationId?: string; turnIds: [string?, string?]; taskId?: string; operationId?: string };

async function liveJob(app: QualificationApp, manifest: ReturnType<typeof parseQualificationManifest>, stage: string,
  bound: LiveBindings, signal?: AbortSignal) {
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
    if (turn.conversationId !== conversation!.id || manifest.resources?.conversationId && manifest.resources.conversationId !== conversation!.id
      || manifest.resources?.turnIds?.[index] && manifest.resources.turnIds[index] !== turn.id
      || bound.turnIds[index] && bound.turnIds[index] !== turn.id) {
      throw new TypeError('QUALIFICATION_RESOURCE_SCOPE_DENIED');
    }
    if (index === 0 && bound.turnIds[1]) throw new TypeError('QUALIFICATION_STAGE_ORDER_INVALID');
    if (index === 1 && !bound.turnIds[0]) throw new TypeError('QUALIFICATION_STAGE_ORDER_INVALID');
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
  await app.get((await import('../learning-operator/jobs/background-job-worker.service.js')).BackgroundJobWorkerService,
    { strict: false }).executeExactQualificationJob(parsed.data, signal);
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
  admit: ReturnType<typeof createQualificationAdmission>): Promise<void> {
  const bound: LiveBindings = { turnIds: [] };
  const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
  const controller = new AbortController();
  const closeInput = () => {
    controller.abort();
    process.exitCode = 1;
    app.get(OperatorRunnerService, { strict: false }).beginDrain();
    app.get(CompanionService, { strict: false }).beginDrain();
    input.close();
  };
  process.once('SIGINT', closeInput);
  process.once('SIGTERM', closeInput);
  let result: 0 | 1;
  const emit = (value: Record<string, unknown>) => process.stdout.write(`${JSON.stringify(value)}\n`);
  try {
    result = await runQualificationStageProtocol(input, async (stage: QualificationStage) => {
      const companionActive = (stage === 'operator' || stage === 'operator:admit') && Boolean(await app.get(PrismaService, { strict: false })
        .learningCompanionTurn.findFirst({ where: { ownerId: manifest.actorId, status: { in: ['QUEUED', 'RUNNING'] } }, select: { id: true } }));
      if (stage === 'operator:admit') {
        await admit('operator', undefined, companionActive, controller.signal);
        const task = await app.get(PrismaService, { strict: false }).learningOperatorTask.findFirst({ where: {
          ownerId: manifest.actorId, requestId: manifest.requestIds.operator } });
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
          const outcome = await liveJob(app, manifest, 'operator', bound, controller.signal);
          if (outcome.resourceId !== taskId) throw new TypeError('QUALIFICATION_RESOURCE_SCOPE_DENIED');
        }, emit, controller.signal);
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
        await liveJob(app, manifest, 'operator', bound, controller.signal);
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
      const outcome = await liveJob(app, manifest, stage, bound, controller.signal);
      if (outcome.status !== 'ADMISSION_REQUIRED') {
        if (stage === 'conversation') bound.conversationId = outcome.resourceId;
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
  }
  if (result !== 0) process.exitCode = result;
}

async function main(): Promise<void> {
  loadLocalEnv();
  const manifest = parseQualificationManifest(process.env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON ?? '');
  const command = resolveQualificationCommand(process.argv.slice(2), manifest);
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
  const httpRuntime = command.mode === 'LIVE' ? await createAiHttpRuntime(config, false) : undefined;
  const app = httpRuntime?.app ?? await NestFactory.createApplicationContext(AppModule, { logger: false });
  try {
    app.get(AI_QUALIFICATION_RUNTIME, { strict: false });
    if (command.mode === 'CHECK') {
      const result = await runCheck(app, manifest);
      process.stdout.write(`${JSON.stringify(result)}\n`);
      if (result.status === 'DENIED') process.exitCode = 1;
    } else {
      await assertLiveAppReady(app, manifest);
      await httpRuntime!.listen();
      await runLiveStages(app, manifest, admit!);
    }
  } finally {
    if (httpRuntime) {
      app.get(OperatorRunnerService, { strict: false }).beginDrain();
      app.get(CompanionService, { strict: false }).beginDrain();
      try {
        if (httpRuntime.drain) {
          await httpRuntime.drain.beginDrain();
          if (!await httpRuntime.drain.waitForDrain(18_000)) throw new Error('QUALIFICATION_ADMISSION_DRAIN_FAILED');
        }
        await app.get((await import('../learning-operator/jobs/background-job-worker.service.js')).BackgroundJobWorkerService,
          { strict: false }).stopQualificationRun();
      } finally { await httpRuntime.close(); }
    } else await app.close();
  }
}

void main().catch(() => {
  process.stderr.write('[ai-service] Qualification check failed (AI_QUALIFICATION_CHECK_FAILED).\n');
  process.exitCode = 1;
});
