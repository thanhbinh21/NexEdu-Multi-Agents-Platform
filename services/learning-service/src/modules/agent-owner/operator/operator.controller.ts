import { operatorActorAllowed } from './operator-task.service.js';
import { Body, Controller, Get, Header, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard, canonicalRole } from '@lms/nestjs-common';
import { z } from 'zod';
import { startOperatorTaskInputSchema, respondOperatorTaskInputSchema, reviseOperatorProposalInputSchema,
  sendOperatorMessageInputSchema, confirmOperatorTaskInputSchema, cancelOperatorTaskInputSchema, operatorExecutionModeSchema, operatorOperationStatusSchema,
  recoverOperatorTaskInputSchema, operatorReasonClaimSchema, operatorDecisionSchema, operatorTaskKindSchema, operatorTaskStatusSchema, validatePersonalRoadmapDocument } from '@lms/types';
import type { OperatorTaskMessage, OperatorTaskOutcome, OperatorTaskView, PersonalRoadmapDocument } from '@lms/types';
import type { LearningOperatorOperation, LearningOperatorTask } from '../../../generated/prisma/index.js';
import { AgentAccountGuard } from '../../../common/auth/active-account.guard.js';
import { readHeaderValue, type Request, type Response } from '../../../common/http.js';
import { PersonalRoadmapError } from '../../roadmap-knowledge/roadmap/personal-roadmap-command.js';
import { legacyOperatorTaskMessages, maskOperatorGoal, OperatorTaskService, operatorError, type TaskActor } from './operator-task.service.js';
import { OperatorRunnerService } from './operator-runner.service.js';
import { OperatorWriteBoundary } from './operator-write-boundary.js';
import type { OperatorPolicy } from '../policies/operator-policy.js';
import { compactOperatorCheckpoint } from './operator-provider.js';
import { personalFingerprint } from '../../roadmap-knowledge/roadmap/personal-roadmap-command.js';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function databaseEnum<T extends string>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw operatorError('INTEGRITY_FAILURE', 500);
  return parsed.data;
}

function safeOutcome(value: unknown): OperatorTaskOutcome | undefined {
  if (!record(value)) return undefined;
  if (value.status === 'APPLIED_UNVERIFIED') return { status: 'APPLIED_UNVERIFIED', ...(typeof value.planId === 'string' ? { planId: value.planId } : {}) };
  if (typeof value.kind !== 'string' || typeof value.reason !== 'string') return typeof value.reason === 'string' ? { reason: value.reason } : undefined;
  if (value.kind === 'COMPLETE' && typeof value.planId === 'string' && Number.isSafeInteger(value.committedRevision) && Number.isSafeInteger(value.currentRevision)) {
    return { kind: 'COMPLETE', reason: value.reason, planId: value.planId, committedRevision: value.committedRevision as number, currentRevision: value.currentRevision as number };
  }
  if (value.kind === 'APPLIED_THEN_CHANGED' || value.kind === 'APPLIED_THEN_LEARNING_CHANGED') {
    return { kind: value.kind, reason: value.reason, ...(typeof value.planId === 'string' ? { planId: value.planId } : {}),
      ...(Number.isSafeInteger(value.committedRevision) ? { committedRevision: value.committedRevision as number } : {}),
      ...(Number.isSafeInteger(value.currentRevision) ? { currentRevision: value.currentRevision as number } : {}) };
  }
  if (value.kind === 'APPLIED_UNVERIFIED' || value.kind === 'UNKNOWN' || value.kind === 'INTEGRITY_FAILURE') {
    return { kind: value.kind, reason: value.reason, ...(typeof value.planId === 'string' ? { planId: value.planId } : {}),
      ...(Number.isSafeInteger(value.committedRevision) ? { committedRevision: value.committedRevision as number } : {}),
      ...(Number.isSafeInteger(value.currentRevision) ? { currentRevision: value.currentRevision as number } : {}) };
  }
  return undefined;
}

export function operatorTaskView(task: LearningOperatorTask, op?: LearningOperatorOperation | null, readback?: unknown, evaluationEvidenceAllowed = false): OperatorTaskView {
  const kind = databaseEnum(operatorTaskKindSchema, task.kind);
  const status = databaseEnum(operatorTaskStatusSchema, task.status);
  const executionMode = databaseEnum(operatorExecutionModeSchema, task.executionMode);
  const checkpoint = record(task.checkpoint) ? task.checkpoint : undefined;
  const payload = record(task.payload) ? task.payload : undefined;
  const projection = op && record(op.projection) ? op.projection : undefined;
  const recipe = op && record(op.payload) ? op.payload : undefined;
  const observations = Array.isArray(checkpoint?.observations) ? checkpoint.observations : [];
  const conversation = Array.isArray(checkpoint?.conversation) ? checkpoint.conversation.flatMap((entry) =>
    record(entry) && typeof entry.question === 'string' && typeof entry.answer === 'string'
      ? [{ question: maskOperatorGoal(entry.question).slice(0, 500), answer: maskOperatorGoal(entry.answer).slice(0, 4000) }] : []).slice(-3) : [];
  const messages: OperatorTaskMessage[] = [];
  const createdAt = task.acceptedAt instanceof Date ? task.acceptedAt.toISOString() : new Date(0).toISOString();
  if (typeof payload?.goal === 'string') messages.push({ id: task.id, role: 'user', text: maskOperatorGoal(payload.goal).slice(0, 4000), createdAt });
  if (Array.isArray(payload?.messages)) {
    for (const row of payload.messages.slice(-32)) {
      if (!record(row) || typeof row.id !== 'string' || !['user', 'assistant'].includes(String(row.role))
        || typeof row.text !== 'string' || typeof row.createdAt !== 'string') continue;
      messages.push({ id: row.id.slice(0, 120), role: row.role as 'user' | 'assistant',
        text: maskOperatorGoal(row.text).slice(0, row.role === 'user' ? 4000 : 1000), createdAt: row.createdAt });
    }
  } else {
    messages.push(...legacyOperatorTaskMessages(task.id, checkpoint, task.acceptedAt));
  }
  const proposal: OperatorTaskView['proposal'] = op && projection ? {
    operationId: op.id,
    revision: op.proposalRevision,
    ...(Number.isSafeInteger(projection.revision) ? { planRevision: projection.revision as number } : {}),
    recipeHash: op.recipeHash,
    effectiveHash: op.effectiveHash,
    operationStatus: databaseEnum(operatorOperationStatusSchema, op.status),
    ...(typeof projection.title === 'string' ? { title: projection.title } : {}),
    ...(typeof projection.status === 'string' ? { status: projection.status } : {}),
    ...(typeof projection.sourceRoadmapId === 'string' || projection.sourceRoadmapId === null ? { sourceRoadmapId: projection.sourceRoadmapId } : {}),
    ...(projection.document !== undefined && validatePersonalRoadmapDocument(projection.document).errors.length === 0
      ? { document: projection.document as unknown as PersonalRoadmapDocument } : {}),
    skillRoadmapIds: Array.isArray(recipe?.skills) ? recipe.skills.flatMap((skill) => record(skill) && record(skill.catalogRef)
      && skill.catalogRef.kind === 'ROADMAP' && typeof skill.catalogRef.id === 'string' ? [skill.catalogRef.id] : []) : [],
    ...(Array.isArray(projection.reasonClaims) ? (() => {
      const parsed = z.array(operatorReasonClaimSchema).max(20).safeParse(projection.reasonClaims);
      if (!parsed.success) throw operatorError('INTEGRITY_FAILURE', 500);
      return { reasonClaims: parsed.data };
    })() : {}),
    ...(kind === 'ARCHIVE_CREATED_PLAN' ? (() => {
      const changes = projection.changesSinceCreate;
      const sourceTaskId = z.string().uuid().safeParse(payload?.sourceTaskId);
      if (typeof projection.planId !== 'string' || typeof projection.title !== 'string' || !Number.isSafeInteger(projection.revision)
        || projection.status !== 'ARCHIVED' || !sourceTaskId.success || !record(changes)
        || !['documentChanged', 'localStateChanged', 'learningProgressChanged', 'titleChanged'].every(key => typeof changes[key] === 'boolean')) {
        throw operatorError('INTEGRITY_FAILURE', 500);
      }
      return { archive: {
        sourceTaskId: sourceTaskId.data,
        planId: projection.planId, title: projection.title, revision: projection.revision as number, status: 'ARCHIVED' as const,
        changesSinceCreate: {
          documentChanged: changes.documentChanged as boolean, localStateChanged: changes.localStateChanged as boolean,
          learningProgressChanged: changes.learningProgressChanged as boolean, titleChanged: changes.titleChanged as boolean,
        },
      } };
    })() : {}),
  } : undefined;
  const outcome = safeOutcome(readback ?? task.outcome);
  return {
    taskId: task.id, revision: task.taskRevision, kind, status, executionMode,
    ...(typeof task.evalBatchId === 'string' ? { evalBatchId: task.evalBatchId } : {}),
    ...(typeof payload?.goal === 'string' ? { reviewedGoal: maskOperatorGoal(payload.goal) } : {}),
    ...(typeof checkpoint?.question === 'string' && (status === 'WAITING_INPUT' || status === 'WAITING_CONFIRMATION' && executionMode === 'OPERATOR')
      ? { question: maskOperatorGoal(checkpoint.question).slice(0, 500) } : {}),
    ...(conversation.length ? { conversation } : {}),
    ...(messages.length ? { messages } : {}),
    ...(evaluationEvidenceAllowed ? { evaluationEvidence: { conversation,
      ...(typeof checkpoint?.question === 'string' ? { question: maskOperatorGoal(checkpoint.question).slice(0, 500) } : {}),
      toolCalls: observations.slice(-12).flatMap(row => {
        if (!record(row) || typeof row.name !== 'string') return [];
        const parsed = operatorDecisionSchema.safeParse({ kind: 'tool', name: row.name, args: row.args });
        if (!parsed.success || parsed.data.kind !== 'tool') return [];
        const compact = compactOperatorCheckpoint({ observations: [row] }) as { observations: Array<{ observation: import('@lms/types').OperatorObservation }> };
        return [{ name: parsed.data.name, args: parsed.data.args, observation: compact.observations[0]!.observation }];
      }),
    } } : {}),
    ...(proposal ? { proposal } : {}),
    budget: { reservedUsdMicros: task.reservedUsdMicros.toString(), actualUsdMicros: task.actualUsdMicros.toString() },
    counters: { decisions: task.decisionCount, tools: task.toolCount },
    ...(outcome ? { outcome } : {}),
    toolTrace: observations.flatMap((row) => record(row) && typeof row.name === 'string' && record(row.observation)
      && typeof row.observation.status === 'string' && Array.isArray(row.observation.sourceRefs)
      ? [{ name: row.name, status: row.observation.status, sourceRefs: row.observation.sourceRefs.filter((ref): ref is string => typeof ref === 'string') }] : []),
  };
}

@Controller('api/learning-operator')
@UseGuards(AuthGuard, AgentAccountGuard)
export class OperatorController {
  constructor(readonly tasks: OperatorTaskService, readonly runner: OperatorRunnerService, readonly boundary: OperatorWriteBoundary) {}
  private actor(req: Request): TaskActor {
    const actor = { userId: req.user?.userId ?? readHeaderValue(req.headers['x-user-id']),
      userRole: canonicalRole(req.user?.userRole ?? readHeaderValue(req.headers['x-user-role'])), traceId: readHeaderValue(req.headers['x-trace-id']) };
    if (!actor.userId) throw operatorError('UNAUTHENTICATED', 401);
    if (actor.userRole !== 'learner') throw operatorError('OUTSIDE_SCOPE', 403);
    return actor;
  }
  private async view(actor: TaskActor, id: string) {
    return this.project(actor, await this.tasks.get(actor, z.string().uuid().parse(id)));
  }
  private async project(actor: TaskActor, task: LearningOperatorTask) {
    const id = task.id;
    const op = task.currentOperationId ? await this.tasks.prisma.learningOperatorOperation.findFirst({ where: { id: task.currentOperationId, taskId: id, ownerId: actor.userId } }) : null;
    const readback = op?.receiptKey ? await this.boundary.verify(actor, id, op.id) : undefined;
    const policy = this.tasks.policy as OperatorPolicy;
    const payload = record(task.payload) ? task.payload : {};
    const fixture = policy.budget?.freeTierOnly && typeof payload.goal === 'string'
      && policy.fixtureTextHashes?.includes(personalFingerprint(payload.goal));
    const evaluation = policy.evaluationProfile && task.evalBatchId === policy.evaluationProfile.batchId;
    return operatorTaskView(task, op, readback, Boolean(policy.enabled && operatorActorAllowed(policy, actor.userId) && (fixture || evaluation)));
  }
  private async run(req: Request, res: Response, status: number, operation: (actor: TaskActor) => Promise<unknown>) {
    const trace = readHeaderValue(req.headers['x-trace-id']);
    try {
      const data = await operation(this.actor(req));
      return res.status(status).json({ success: true, code: status, message: 'Operator request completed', data, trace_id: trace });
    } catch (error) {
      const code = error instanceof PersonalRoadmapError ? error.statusCode : error instanceof z.ZodError ? 400 : 503;
      const reason = error instanceof PersonalRoadmapError ? error.code : error instanceof z.ZodError ? 'INVALID_INPUT' : 'UNAVAILABLE';
      return res.status(code).json({ success: false, code, message: 'Operator request could not be completed', data: { reason }, trace_id: trace });
    }
  }
  private boundedBody(body: unknown) {
    if (Buffer.byteLength(JSON.stringify(body) ?? '', 'utf8') > 16_384) throw operatorError('INVALID_INPUT', 413);
    return body;
  }
  @Get('capabilities') @Header('Cache-Control', 'private, no-store')
  capabilities(@Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 200, async actor => {
      const policy = this.tasks.policy as OperatorPolicy;
      const evaluation = policy.evaluationProfile;
      const evaluationAllowed = !evaluation || evaluation.allowedActors.includes(actor.userId);
      const modeReady = evaluation?.mode === 'DETERMINISTIC' || policy.providerEnabled !== false;
      return { enabled: policy.enabled && operatorActorAllowed(policy, actor.userId) && evaluationAllowed && modeReady, allowApply: policy.allowApply,
        providerEnabled: policy.providerEnabled ?? false, provider: policy.provider?.id ?? 'disabled',
        model: policy.providerEnabled ? policy.provider.model : null, profileVersion: policy.profileVersion,
        policyVersion: policy.version, manifestVersion: policy.manifestVersion,
        termsVersion: policy.providerEnabled ? policy.provider.termsVersion : evaluation?.mode === 'DETERMINISTIC' ? policy.version : null,
        disclosure: policy.providerEnabled ? policy.provider.disclosure : evaluation?.mode === 'DETERMINISTIC'
          ? 'Chế độ kiểm thử kỹ thuật: chọn Skill theo quy tắc, không gửi mục tiêu đến AI provider.' : null,
        fallback: { automatic: false, candidate: 'gemini', activation: 'EXPLICIT_PROFILE_AND_CONSENT_REQUIRED' },
        executionMode: evaluation?.mode ?? 'OPERATOR', ...(evaluation && evaluationAllowed ? { evalBatchId: evaluation.batchId } : {}),
        bounds: { skills: 3, calls: policy.maxCalls, tools: policy.maxTools, activeMs: policy.maxActiveMs } };
    });
  }
  @Post('tasks') @Header('Cache-Control', 'private, no-store')
  start(@Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    return this.run(req, res, 202, async actor => {
      const input = startOperatorTaskInputSchema.parse(this.boundedBody(body));
      const task = await this.tasks.start(actor, input);
      return { taskId: task.id, revision: task.taskRevision, status: task.status };
    });
  }
  @Get('tasks') @Header('Cache-Control', 'private, no-store')
  lookup(@Query('requestId') requestId: string, @Req() req: Request, @Res() res: Response) {
    return this.run(req, res, 200, async actor => this.project(actor, await this.tasks.getByRequestId(actor, z.string().uuid().parse(requestId))));
  }
  @Get('tasks/:taskId') @Header('Cache-Control', 'private, no-store')
  get(@Param('taskId') id: string, @Req() req: Request, @Res() res: Response) { return this.run(req, res, 200, actor => this.view(actor, id)); }
  @Post('tasks/:taskId/input') @Header('Cache-Control', 'private, no-store')
  input(@Param('taskId') id: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown) { return this.control(req, res, id, body, 'input'); }
  @Post('tasks/:taskId/messages') @Header('Cache-Control', 'private, no-store')
  messages(@Param('taskId') id: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown) { return this.control(req, res, id, body, 'message'); }
  @Post('tasks/:taskId/recover') @Header('Cache-Control', 'private, no-store')
  recover(@Param('taskId') id: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown) {
    return this.run(req, res, 202, async actor => {
      z.string().uuid().parse(id);
      const input = recoverOperatorTaskInputSchema.parse(this.boundedBody(body));
      const result = await this.tasks.recover(actor, id, input, operationId => this.boundary.verify(actor, id, operationId));
      return { taskId: result.task.id, revision: result.task.taskRevision, status: result.task.status, action: result.action };
    });
  }
  @Post('tasks/:taskId/proposal') @Header('Cache-Control', 'private, no-store')
  proposal(@Param('taskId') id: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown) { return this.control(req, res, id, body, 'proposal'); }
  @Post('tasks/:taskId/confirm') @Header('Cache-Control', 'private, no-store')
  confirm(@Param('taskId') id: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown) { return this.control(req, res, id, body, 'confirm'); }
  @Post('tasks/:taskId/cancel') @Header('Cache-Control', 'private, no-store')
  cancel(@Param('taskId') id: string, @Req() req: Request, @Res() res: Response, @Body() body: unknown) { return this.control(req, res, id, body, 'cancel'); }
  private control(req: Request, res: Response, id: string, raw: unknown, action: 'input' | 'message' | 'proposal' | 'confirm' | 'cancel') {
    return this.run(req, res, 202, async actor => {
      z.string().uuid().parse(id);
      const schema = { input: respondOperatorTaskInputSchema, message: sendOperatorMessageInputSchema, proposal: reviseOperatorProposalInputSchema,
        confirm: confirmOperatorTaskInputSchema, cancel: cancelOperatorTaskInputSchema }[action];
      const input = schema.parse(this.boundedBody(raw));
      const task = await this.tasks.control(actor, id, input.requestId, input, action);
      if (action === 'cancel') this.runner.abort(id);
      return { taskId: task.id, revision: task.taskRevision, status: task.status,
        ...(action === 'message' ? { acceptedMessageId: input.requestId } : {}) };
    });
  }
}
