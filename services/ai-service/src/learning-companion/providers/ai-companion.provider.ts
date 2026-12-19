import { createHash } from 'node:crypto';
import { z } from 'zod';
import {
  COMPANION_BOUNDS,
  aiCapabilityRequestSchema,
  companionActionDecisionSchema,
  companionPrepareRoadmapToolArgsSchema,
  companionClarifyToolArgsSchema,
  companionUnsupportedToolArgsSchema,
  companionDraftAnswerSchema,
  companionGenerationInputSchema,
  companionGenerationResultSchema,
  companionReadDecisionInputV1Schema,
  companionReadDecisionV1Schema,
  researchUseSelectionV1Schema,
  hasValidCompanionAnswerReferences,
  type AiCapabilityRequest,
  type BackupConsentProfile,
  type CompanionDraftAnswer,
  type CompanionGenerationInput,
  type CompanionGenerationResult,
  type CompanionReadDecisionInputV1,
  type CompanionReadDecisionV1,
  type CompanionActionDecision,
  type CreateCompanionTextTurnRequest,
} from '@lms/types';
import { serviceBodyHash, type AiCapabilityProfile } from '@lms/nestjs-common';
import { AiCapabilityError, AiCapabilityService } from '../../capabilities/ai-capability.service.js';
import { AI_POLICY, deriveAgentRoutingRequirements, resolveAgentRouting } from '../../agent-core/policies/ai-policy.js';
import { parseCompanionDelegationCall, unflattenCompanionReadProviderCalls } from '../../agent-core/tools/capability-definitions.js';
import { OperatorProviderError } from '../../agent-core/tools/operator-provider-protocol.js';
import { cleanCompanionAnswerText } from '../../infrastructure/llm/provider-registry.js';
import { deriveFallbackCapabilityRequestId } from '../../infrastructure/llm/inference-fallback.js';

export type CompanionCapabilityContext = {
  actorId: string;
  conversationId: string;
  turnId: string;
  requestId: string;
  turnRevision: number;
  traceId?: string;
  deadlineAt?: string;
  phase?: 'INITIAL' | 'INITIAL_ADVANCED';
  provider?: NonNullable<BackupConsentProfile['provider']>;
  backupConsent?: { accepted: true; profileVersion: string; termsVersion: string };
  qualificationOnly?: true;
};

export type CompanionReadCapabilityContext = CompanionCapabilityContext & {
  generation: 1 | 2 | 3;
  dataPolicy: 'GENERAL' | 'OWNER_SCOPED_READ';
};

const companionProviderIdSchema = z.enum(['gemini', 'groq', 'deepseek', 'vibi', 'openai-compatible']);
type CompanionProviderId = z.infer<typeof companionProviderIdSchema>;

function resolvedProvider(value: unknown): CompanionProviderId {
  const parsed = companionProviderIdSchema.safeParse(value);
  if (!parsed.success) throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', undefined, undefined, undefined, undefined, false);
  return parsed.data;
}

function asRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safeUsage(value: unknown): { inputTokens: number; outputTokens: number } | undefined {
  if (!asRecord(value) || !Number.isSafeInteger(value.inputTokens) || Number(value.inputTokens) < 0
    || Number(value.inputTokens) > COMPANION_BOUNDS.inputTokens
    || !Number.isSafeInteger(value.outputTokens) || Number(value.outputTokens) < 0
    || Number(value.outputTokens) > COMPANION_BOUNDS.answerTokens) return undefined;
  return { inputTokens: Number(value.inputTokens), outputTokens: Number(value.outputTokens) };
}

export function deriveCompanionCapabilityRequestId(actorId: string, turnId: string): string {
  // Turn IDs are AI-owned and unique, while the actor is included to preserve per-owner request semantics.
  const digest = createHash('sha256').update(`nexedu.companion-capability.v1\0${actorId}\0${turnId}`).digest().subarray(0, 16);
  digest[6] = (digest[6]! & 0x0f) | 0x80;
  digest[8] = (digest[8]! & 0x3f) | 0x80;
  const hex = digest.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function deriveCompanionReadRequestId(actorId: string, turnId: string,
  phase: 'DECIDE' | 'REFINE' | 'SYNTHESIZE' | 'INITIAL_ADVANCED'): string {
  const digest = createHash('sha256').update(`nexedu.companion-read.v1\0${actorId}\0${turnId}\0${phase}`).digest().subarray(0, 16);
  digest[6] = (digest[6]! & 0x0f) | 0x80;
  digest[8] = (digest[8]! & 0x3f) | 0x80;
  const hex = digest.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const companionAdvancedRequestArgsSchema = z.object({
  reason: z.literal('MULTI_CONSTRAINT_REASONING'),
}).strict();
export const companionAdvancedRequestSchema = z.object({
  kind: z.literal('REQUEST_ADVANCED'), reason: z.literal('MULTI_CONSTRAINT_REASONING'),
  usage: z.object({ inputTokens: z.number().int().min(0).max(COMPANION_BOUNDS.inputTokens),
    outputTokens: z.number().int().min(0).max(COMPANION_BOUNDS.answerTokens) }).strict(),
  dispatch: z.object({ provider: z.enum(['gemini', 'openrouter', 'groq', 'deepseek', 'vibi', 'openai-compatible']), model: z.string().trim().min(1).max(120), state: z.literal('SENT') }).strict(),
}).strict();
export type CompanionAdvancedRequest = z.infer<typeof companionAdvancedRequestSchema>;
export type CompanionProviderResult = CompanionGenerationResult | CompanionAdvancedRequest;
export type CompanionReadDecisionResult = { decision: CompanionReadDecisionV1; usage: { inputTokens: number; outputTokens: number };
  dispatch: CompanionGenerationResult['dispatch'] };

export class AiCompanionProvider {
  constructor(private readonly capabilities: AiCapabilityService) {}

  getCurrentProfile(): Promise<AiCapabilityProfile> {
    return this.capabilities.getCapabilityProfile('companion-text', ['ai:companion:use']);
  }

  getBackupConsentProfile(): Promise<BackupConsentProfile | undefined> {
    return this.capabilities.getBackupConsentProfile('companion-text', ['ai:companion:use']);
  }

  getCompanionReadiness(): Promise<{
    availabilityState: 'SAFE_OFF' | 'INFERENCE_READY' | 'CREATE_READY' | 'DEGRADED_CAPACITY' | 'SESSION_EXPIRED';
    availabilityReason: string;
  }> {
    return this.capabilities.getAgentReadinessStatus('companion-text', ['ai:companion:use']);
  }

  async assertBackupRequestAbsent(requestId: string): Promise<boolean> {
    try {
      await this.capabilities.getCapabilityRequest('ai-service', 'companion-text', requestId, ['ai:companion:use']);
      return false;
    } catch (error) {
      if (error instanceof AiCapabilityError && error.code === 'NOT_FOUND') return true;
      throw error;
    }
  }

  async lookupBackupRequest(requestId: string): Promise<
    | { state: 'ABSENT' }
    | { state: 'EXISTS' }
    | { state: 'FAILED'; dispatchState: 'NOT_SENT' | 'SENT' | 'UNKNOWN' }
    | { state: 'SETTLED'; result: CompanionGenerationResult }
  > {
    try {
      const view = await this.capabilities.getCapabilityRequest('ai-service', 'companion-text', requestId, ['ai:companion:use']);
      const result = companionGenerationResultSchema.safeParse(view.result);
      if (view.status === 'SETTLED' && result.success) return { state: 'SETTLED', result: result.data };
      if (view.status === 'FAILED') return { state: 'FAILED',
        dispatchState: view.harness?.dispatchCertainty ?? 'UNKNOWN' };
      return { state: 'EXISTS' };
    } catch (error) {
      if (error instanceof AiCapabilityError && error.code === 'NOT_FOUND') return { state: 'ABSENT' };
      throw error;
    }
  }

  async lookupBackupReadRequest(requestId: string): Promise<
    | { state: 'ABSENT' }
    | { state: 'EXISTS' }
    | { state: 'FAILED'; dispatchState: 'NOT_SENT' | 'SENT' | 'UNKNOWN' }
    | { state: 'SETTLED'; result: CompanionReadDecisionResult }
  > {
    try {
      const view = await this.capabilities.getCapabilityRequest('ai-service', 'companion-text', requestId, ['ai:companion:use']);
      const raw = asRecord(view.result) ? view.result : undefined;
      const decision = companionReadDecisionV1Schema.safeParse(raw?.decision);
      const usage = safeUsage(view.usage ?? raw?.usage);
      if (view.status === 'SETTLED' && decision.success && usage && raw) return { state: 'SETTLED', result: {
        decision: decision.data, usage,
        dispatch: { provider: 'groq', model: typeof raw.model === 'string' ? raw.model : '', state: 'SENT' },
      } };
      if (view.status === 'FAILED') return { state: 'FAILED', dispatchState: view.harness?.dispatchCertainty ?? 'UNKNOWN' };
      return { state: 'EXISTS' };
    } catch (error) {
      if (error instanceof AiCapabilityError && error.code === 'NOT_FOUND') return { state: 'ABSENT' };
      throw error;
    }
  }

  async assertAvailableForNewWork(capability: 'companion-text' | 'operator-decision',
    backupConsent?: NonNullable<CreateCompanionTextTurnRequest['backupConsent']>): Promise<void> {
    const scope = capability === 'companion-text' ? 'ai:companion:use' : 'ai:operator:use';
    try { await this.capabilities.assertCapabilityAvailable(capability, [scope], backupConsent); }
    catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'QUOTA_EXCEEDED') {
        throw new OperatorProviderError('LOCAL_QUOTA_DENIED', undefined, 429, undefined, undefined, true);
      }
      throw new OperatorProviderError('UNAVAILABLE', undefined, 503, undefined, undefined, true);
    }
  }

  async buildCapabilityRequest(input: CompanionGenerationInput, signal: AbortSignal,
    imagePart?: { mimeType: string; dataBase64: string }, context?: CompanionCapabilityContext) {
    const parsed = companionGenerationInputSchema.safeParse(input);
    if (!parsed.success || !context || imagePart
      || context.phase !== undefined && context.phase !== 'INITIAL' && context.phase !== 'INITIAL_ADVANCED'
      || context.requestId !== (context.provider && context.qualificationOnly === true
        ? context.phase === 'INITIAL_ADVANCED' ? deriveCompanionReadRequestId(context.actorId, context.turnId, 'INITIAL_ADVANCED')
          : deriveCompanionCapabilityRequestId(context.actorId, context.turnId)
        : context.provider
          ? deriveFallbackCapabilityRequestId('COMPANION', context.turnId, context.phase ?? 'INITIAL', 1)
        : context.phase === 'INITIAL_ADVANCED'
          ? deriveCompanionReadRequestId(context.actorId, context.turnId, 'INITIAL_ADVANCED')
        : deriveCompanionCapabilityRequestId(context.actorId, context.turnId))) {
      throw new OperatorProviderError('INPUT_TOO_LARGE', undefined, undefined, undefined, undefined, true);
    }
    if (signal.aborted) throw new OperatorProviderError('PROVIDER_TIMEOUT', undefined, undefined, undefined, undefined, true);

    const profile = await this.capabilities.getCapabilityProfile('companion-text', ['ai:companion:use']);
    if (!profile.termsVersion || profile.profileVersion !== parsed.data.approvedProfile.version) {
      throw new OperatorProviderError('POLICY_MISMATCH', undefined, undefined, undefined, undefined, true);
    }
    const backupProfile = context.provider ? await this.getBackupConsentProfile() : undefined;
    if (context.provider && (!backupProfile || backupProfile.provider && backupProfile.provider !== context.provider
      || !context.backupConsent?.accepted
      || context.backupConsent.profileVersion !== backupProfile.profileVersion
      || context.backupConsent.termsVersion !== backupProfile.termsVersion)) {
      throw new OperatorProviderError('POLICY_MISMATCH', undefined, undefined, undefined, undefined, true);
    }
    if (!profile.enabled && !context.provider) {
      let priorExists = false;
      try {
        await this.capabilities.getCapabilityRequest('ai-service', 'companion-text', context.requestId, ['ai:companion:use']);
        priorExists = true;
      } catch (error) {
        if (!(error instanceof AiCapabilityError) || error.code !== 'NOT_FOUND') throw error;
      }
      if (!priorExists) {
        await this.assertAvailableForNewWork('companion-text');
        throw new OperatorProviderError('PROVIDER_DISABLED', undefined, undefined, undefined, undefined, true);
      }
    }

    const safeInput = companionGenerationInputSchema.parse({
      ...parsed.data,
      passages: parsed.data.passages.slice(0, COMPANION_BOUNDS.passages),
      retrievalReason: parsed.data.retrievalReason,
    });
    const routingRequirements = profile.agentRoutingEnabled
      ? deriveAgentRoutingRequirements('COMPANION_INITIAL', 'companion.generation.v1', safeInput,
        context.phase === 'INITIAL_ADVANCED')
      : undefined;
    const routingQualificationV1 = undefined;
    if (context.phase === 'INITIAL_ADVANCED' && !routingRequirements) {
      throw new OperatorProviderError('POLICY_MISMATCH', undefined, undefined, undefined, undefined, true);
    }
    const now = Date.now();
    const outerDeadline = context.deadlineAt === undefined ? now + AI_POLICY.geminiFunctionTimeoutMs : Date.parse(context.deadlineAt);
    if (!Number.isFinite(outerDeadline) || outerDeadline <= now) {
      throw new OperatorProviderError('PROVIDER_TIMEOUT', undefined, undefined, undefined, undefined, true);
    }
    const request: AiCapabilityRequest = aiCapabilityRequestSchema.parse({
      requestId: context.requestId,
      purpose: 'companion-text',
      resource: { kind: 'COMPANION_TURN', id: context.turnId, revision: context.turnRevision },
      provenance: { source: 'SYSTEM', requestId: context.requestId, conversationId: context.conversationId, turnId: context.turnId,
        ...(context.traceId ? { traceId: context.traceId } : {}) },
      inputHash: serviceBodyHash(safeInput),
      inputSchema: 'companion.generation.v1',
      dataPolicy: 'GENERAL',
      consent: { termsVersion: backupProfile?.termsVersion ?? profile.termsVersion,
        profileVersion: backupProfile?.profileVersion ?? profile.profileVersion, accepted: true },
      ...(context.provider ? { backupConsent: context.backupConsent } : {}),
      ...(routingRequirements ? { routingRequirements } : {}),
      ...(routingQualificationV1 ? { routingQualificationV1 } : {}),
      input: safeInput,
      options: {
        maxOutputTokens: Math.min(profile.agentRoutingEnabled ? COMPANION_BOUNDS.answerTokens : 1_800,
          COMPANION_BOUNDS.answerTokens, profile.maxOutputTokens),
      },
      deadlineAt: new Date(Math.min(outerDeadline, now + AI_POLICY.geminiFunctionTimeoutMs)).toISOString(),
    });
    return { request, profile, safeInput, routingRequirements };
  }

  async generateCompanionAnswer(input: CompanionGenerationInput, signal: AbortSignal,
    imagePart?: { mimeType: string; dataBase64: string }, context?: CompanionCapabilityContext): Promise<CompanionProviderResult> {
    if (!context) throw new OperatorProviderError('INPUT_TOO_LARGE', undefined, undefined, undefined, undefined, true);
    const { request, profile, safeInput, routingRequirements } = await this.buildCapabilityRequest(input, signal, imagePart, context);
    let view: Awaited<ReturnType<AiCapabilityService['submitCapability']>>;
    try { view = context.provider
      ? await this.capabilities.submitBackupCapability('ai-service', request, ['ai:companion:use'], signal)
      : await this.capabilities.submitCapability('ai-service', request, ['ai:companion:use'], signal); }
    catch (error) {
      if (error instanceof AiCapabilityError && error.code === 'QUOTA_EXCEEDED') {
        throw new OperatorProviderError('LOCAL_QUOTA_DENIED', undefined, 429, undefined, undefined, true);
      }
      if (error instanceof AiCapabilityError && error.code === 'UNAVAILABLE') {
        throw new OperatorProviderError('UNAVAILABLE', undefined, 503, undefined, undefined, true);
      }
      throw error;
    }
    const usage = safeUsage(view.usage);
    if (view.status !== 'SETTLED' || !view.result) {
      let dispatchState: 'NOT_SENT' | 'SENT' | 'UNKNOWN' | undefined = view.harness?.dispatchCertainty;
      if (!dispatchState) {
        try {
          const projection = await this.getUsageProjection(context.requestId);
          dispatchState = projection.dispatchCertainty ?? projection.generateDispatchState;
        } catch { /* Missing proof stays uncertain. */ }
      }
      const notDispatched = dispatchState === 'NOT_SENT';
      if (view.status === 'UNKNOWN' || view.status === 'PENDING' || view.status === 'RUNNING') {
        throw new OperatorProviderError('PROVIDER_TIMEOUT', usage, undefined, undefined, undefined, notDispatched);
      }
      const code = view.reason === 'QUOTA_EXCEEDED' ? 'LOCAL_QUOTA_DENIED'
        : view.reason === 'CONSENT_STALE' ? 'POLICY_MISMATCH'
          : view.reason === 'PROVIDER_RESPONSE_INVALID' ? 'PROVIDER_RESPONSE_INVALID' : 'UNAVAILABLE';
      throw new OperatorProviderError(code, usage, undefined, undefined, undefined, notDispatched, { dispatchCertainty: dispatchState });
    }

    const result = view.result;
    const provider = resolvedProvider(context.provider ?? profile.provider);
    const call = asRecord(result.functionCall) ? result.functionCall : undefined;
    if (!call || !asRecord(call.args) || !usage) {
      throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
    }
    const raw = call.args;
    if (call.name === 'request_advanced') {
      const requestDecision = companionAdvancedRequestArgsSchema.safeParse(raw);
      if (!requestDecision.success || !routingRequirements || context.phase === 'INITIAL_ADVANCED'
        || resolveAgentRouting(routingRequirements).group !== 'LIGHTWEIGHT') {
        throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
      }
      return companionAdvancedRequestSchema.parse({ kind: 'REQUEST_ADVANCED', ...requestDecision.data, usage,
        dispatch: { provider,
          model: typeof result.model === 'string' ? result.model : profile.model ?? '', state: 'SENT' } });
    }
    let actionDecision: CompanionActionDecision;
    let answer: CompanionDraftAnswer;
    let researchUseSelection: CompanionGenerationResult['researchUseSelection'];

    if (call.name === 'read_roadmaps') {
      if (Object.keys(raw).length !== 1 || !Object.hasOwn(raw, 'calls')) {
        throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
      }
      const parsedDecision = companionReadDecisionV1Schema.safeParse({ kind: 'READ', calls: unflattenCompanionReadProviderCalls(raw.calls) });
      if (!parsedDecision.success || parsedDecision.data.kind !== 'READ') {
        throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
      }
      actionDecision = parsedDecision.data;
      answer = { blocks: [{ text: 'Mình đang kiểm tra roadmap theo yêu cầu của bạn.', evidence: 'GENERAL', citationRefs: [] }], groundingStatus: 'GENERAL' };
    } else if (call.name === 'read_my_roadmaps') {
      if (Object.keys(raw).length > 0) throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
      actionDecision = { kind: 'READ_MY_ROADMAPS' };
      answer = { blocks: [{ text: 'Đang kiểm tra My Roadmap của bạn.', evidence: 'GENERAL', citationRefs: [] }], groundingStatus: 'GENERAL' };
    } else if (call.name === 'prepare_roadmap') {
      const parsedArgs = companionPrepareRoadmapToolArgsSchema.safeParse(raw);
      if (!parsedArgs.success) throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
      const decisionValue = parsedArgs.data.destination.kind === 'CREATE'
        ? { kind: 'PREPARE_ROADMAP', goal: parsedArgs.data.goal, destination: parsedArgs.data.destination }
        : { kind: 'PREPARE_ROADMAP', destination: parsedArgs.data.destination };
      const parsedDecision = companionActionDecisionSchema.safeParse(decisionValue);
      if (!parsedDecision.success || parsedDecision.data.kind !== 'PREPARE_ROADMAP') {
        throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
      }
      actionDecision = parsedDecision.data;
      const destination = actionDecision.destination;
      if (destination.kind === 'APPEND') {
        const actionOptions = safeInput.actionOptions;
        if (!actionOptions?.ownedRoadmaps.some((row) => row.roadmapId === destination.roadmapId)
          || !actionOptions.publicSkills.some((row) => row.skillRoadmapId === destination.skillRoadmapId)) {
          throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
        }
      } else if (destination.kind === 'CLONE') {
        const actionOptions = safeInput.actionOptions;
        if (actionOptions?.publicRoadmaps && !actionOptions.publicRoadmaps.some((row) => row.roadmapId === destination.sourceRoadmapId)) {
          throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
        }
      } else if (safeInput.actionOptions && !safeInput.actionOptions.publicRoadmaps) {
        throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
      }
      answer = { blocks: [{ text: destination.kind === 'APPEND'
        ? 'Mình đã xác định được Roadmap và Skill để bạn xem trước. Lộ trình chỉ được cập nhật sau khi bạn xác nhận.'
        : destination.kind === 'CLONE'
          ? 'Mình đã chuẩn bị bản xem trước để sao chép lộ trình này vào My Roadmap của bạn. Bạn hãy kiểm tra và xác nhận trên giao diện; chưa có dữ liệu nào được lưu.'
          : 'Mình sẽ chuẩn bị một đề xuất lộ trình để bạn xem trước và xác nhận; chưa có dữ liệu nào được lưu.',
      evidence: 'GENERAL', citationRefs: [] }], groundingStatus: 'GENERAL' };
    } else if (call.name === 'clarify_intent') {
      const parsedArgs = companionClarifyToolArgsSchema.safeParse(raw);
      if (!parsedArgs.success) throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
      actionDecision = { kind: 'CLARIFY', operation: parsedArgs.data.operation ?? 'UNKNOWN', unresolvedFields: parsedArgs.data.unresolvedFields ?? ['target'], message: parsedArgs.data.message };
      answer = { blocks: [{ text: parsedArgs.data.message, evidence: 'GENERAL', citationRefs: [] }], groundingStatus: 'GENERAL' };
    } else if (call.name === 'report_unsupported') {
      const parsedArgs = companionUnsupportedToolArgsSchema.safeParse(raw);
      if (!parsedArgs.success) throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
      actionDecision = { kind: 'UNSUPPORTED', attemptedOperation: parsedArgs.data.attemptedOperation, message: parsedArgs.data.message };
      answer = { blocks: [{ text: parsedArgs.data.message, evidence: 'GENERAL', citationRefs: [] }], groundingStatus: 'GENERAL' };
    } else if (call.name === 'delegate_research') {
      if (!safeInput.delegationOptions?.enabled || !safeInput.delegationOptions.availableCapabilities.includes('research.advisor')) {
        throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
      }
      const allowedContextRefIds = new Set((safeInput.delegationOptions.observedContextRefs ?? []).map((ref) => ref.id));
      const parsedDelegation = parseCompanionDelegationCall(raw, allowedContextRefIds);
      if (!parsedDelegation) {
        throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
      }
      actionDecision = parsedDelegation;
      answer = {
        blocks: [{
          text: parsedDelegation.language === 'en'
            ? 'I have prepared a scoped research brief for Research Advisor to investigate and compare verified sources. Please review the details and confirm consent below to start the background research.'
            : 'Mình đã chuẩn bị đề xuất nghiên cứu chi tiết để Research Advisor đối chiếu tài liệu nguồn. Bạn hãy xem lại phạm vi, dữ liệu đính kèm và xác nhận đồng ý bên dưới trước khi bắt đầu nghiên cứu.',
          evidence: 'GENERAL',
          citationRefs: [],
        }],
        groundingStatus: 'GENERAL',
      };
    } else if (call.name === 'answer_learning') {
      actionDecision = { kind: 'CHAT' };
      const proposedSelection = safeInput.researchContext?.length
        ? researchUseSelectionV1Schema.safeParse(raw.researchUseSelection)
        : { success: false as const };
      if (proposedSelection.success) researchUseSelection = proposedSelection.data;
      const hasGroundedBlock = Array.isArray(raw.blocks) && raw.blocks.some((block) => asRecord(block) && block.evidence === 'GROUNDED');
      const validPassageRefs = new Set(safeInput.passages.map((p) => p.refId));
      const canGround = hasGroundedBlock && safeInput.passages.length > 0;
      const rawBlocks = Array.isArray(raw.blocks) ? raw.blocks.filter(asRecord) : [];
      const rawGroundedBlocks = rawBlocks.filter((block): block is Record<string, unknown> => block.evidence === 'GROUNDED');
      const claimsGrounding = raw.groundingStatus === 'GROUNDED' || rawGroundedBlocks.length > 0;
      const researchFindingIds = new Set(safeInput.researchContext?.flatMap((item) => item.findings.map((finding) => finding.findingId)) ?? []);
      const leakedResearchFindingIds = !canGround && rawGroundedBlocks.length > 0 && rawGroundedBlocks.every((block) =>
        Array.isArray(block.citationRefs) && block.citationRefs.length > 0
          && block.citationRefs.every((ref: unknown) => typeof ref === 'string' && researchFindingIds.has(ref)));
      const researchContextGrounding = !canGround && proposedSelection.success
        && Boolean(safeInput.researchContext?.some((item) =>
          item.childTaskId === proposedSelection.data.childTaskId && item.resultHash === proposedSelection.data.resultHash))
        && rawGroundedBlocks.length > 0
        && rawGroundedBlocks.every((block) => Array.isArray(block.citationRefs) && block.citationRefs.length === 0);
      if (claimsGrounding && (raw.groundingStatus !== 'GROUNDED' || rawGroundedBlocks.length === 0 || !canGround
        && !leakedResearchFindingIds && !researchContextGrounding || canGround && rawGroundedBlocks.some((block) => !Array.isArray(block.citationRefs)
          || !block.citationRefs.some((ref: unknown) => typeof ref === 'string' && validPassageRefs.has(ref))))) {
        throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
      }
      const groundingStatus: CompanionDraftAnswer['groundingStatus'] =
        raw.groundingStatus === 'SOURCE_UNAVAILABLE' && safeInput.retrievalReason === 'SOURCE_UNAVAILABLE'
          ? 'SOURCE_UNAVAILABLE'
          : raw.groundingStatus === 'INSUFFICIENT_EVIDENCE'
            ? 'INSUFFICIENT_EVIDENCE'
            : canGround && raw.groundingStatus === 'GROUNDED'
              ? 'GROUNDED'
              : 'GENERAL';

      const answerArgs = { ...raw };
      delete answerArgs.researchUseSelection;
      const cleaned = cleanCompanionAnswerText(answerArgs) as Record<string, unknown>;
      const normalizedBlocks = Array.isArray(cleaned.blocks)
        ? cleaned.blocks.map((block) => {
            if (!asRecord(block)) return block;
            const isGrounded = groundingStatus === 'GROUNDED' && block.evidence === 'GROUNDED';
            const citations = Array.isArray(block.citationRefs)
              ? block.citationRefs.filter((ref): ref is string => typeof ref === 'string' && validPassageRefs.has(ref))
              : [];
            if (isGrounded && citations.length > 0) {
              return { ...block, evidence: 'GROUNDED', citationRefs: citations };
            }
            return { ...block, evidence: 'GENERAL', citationRefs: [] };
          })
        : raw.blocks;

      const hasActualGroundedBlock = Array.isArray(normalizedBlocks) && normalizedBlocks.some((b) => asRecord(b) && b.evidence === 'GROUNDED');
      const effectiveGroundingStatus: CompanionDraftAnswer['groundingStatus'] = hasActualGroundedBlock
        ? 'GROUNDED'
        : (groundingStatus === 'GROUNDED' ? 'GENERAL' : groundingStatus);

      const normalized = companionDraftAnswerSchema.safeParse({
        ...cleaned,
        groundingStatus: effectiveGroundingStatus,
        blocks: normalizedBlocks,
      });
      if (!normalized.success || !hasValidCompanionAnswerReferences(normalized.data, {
        query: safeInput.query, passages: safeInput.passages, relatedResources: [], retrievalReason: safeInput.retrievalReason,
      })) throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);

      answer = safeInput.retrievalReason === 'SOURCE_UNAVAILABLE'
        && normalized.data.groundingStatus !== 'SOURCE_UNAVAILABLE'
        ? { ...normalized.data, groundingStatus: 'SOURCE_UNAVAILABLE' } : normalized.data;
    } else {
      throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
    }
    return companionGenerationResultSchema.parse({ answer, actionDecision,
      ...(researchUseSelection ? { researchUseSelection } : {}),
      ...(result.truncated === true ? { truncated: true } : {}), usage,
      dispatch: { provider,
        model: typeof result.model === 'string' ? result.model : context.provider ? '' : profile.model ?? '', state: 'SENT' } });
  }

  async generateReadDecision(input: CompanionReadDecisionInputV1, signal: AbortSignal,
    context: CompanionReadCapabilityContext): Promise<CompanionReadDecisionResult> {
    const parsed = companionReadDecisionInputV1Schema.safeParse(input);
    if (!parsed.success || !context || context.requestId !== (context.provider && context.qualificationOnly === true
      ? deriveCompanionReadRequestId(context.actorId, context.turnId, parsed.data.phase)
      : context.provider
        ? deriveFallbackCapabilityRequestId('COMPANION', context.turnId, parsed.data.phase, context.generation)
      : deriveCompanionReadRequestId(context.actorId, context.turnId, parsed.data.phase))
      || context.generation !== ({ DECIDE: 1, REFINE: 2, SYNTHESIZE: 3 } as const)[parsed.data.phase]
      || parsed.data.phase === 'SYNTHESIZE' && parsed.data.allowedTools.length > 0) {
      throw new OperatorProviderError('INPUT_TOO_LARGE', undefined, undefined, undefined, undefined, true);
    }
    const ownerPages = parsed.data.observations.filter(({ page }) =>
      page.status === 'OK' && page.provenance.owner === 'LEARNING');
    const ownerReadView = parsed.data.generation.readView?.searchCapability === 'search_owned_roadmaps';
    if (ownerPages.some(({ page }) => page.status === 'OK' && page.provenance.exportDisposition !== 'OWNER_SCOPED_READ')
      || (ownerPages.length > 0 || ownerReadView) && context.dataPolicy !== 'OWNER_SCOPED_READ'
      || parsed.data.observations.some(({ page }) =>
        page.status === 'OK' && page.provenance.exportDisposition === 'LOCAL_ONLY')) {
      throw new OperatorProviderError('POLICY_MISMATCH', undefined, undefined, undefined, undefined, true);
    }
    if (signal.aborted) throw new OperatorProviderError('PROVIDER_TIMEOUT', undefined, undefined, undefined, undefined, true);

    const profile = await this.capabilities.getCapabilityProfile('companion-text', ['ai:companion:use']);
    if (!profile.termsVersion || profile.profileVersion !== parsed.data.generation.approvedProfile.version) {
      throw new OperatorProviderError('POLICY_MISMATCH', undefined, undefined, undefined, undefined, true);
    }
    const backupProfile = context.provider ? await this.getBackupConsentProfile() : undefined;
    if (context.provider && (!backupProfile || backupProfile.provider && backupProfile.provider !== context.provider
      || context.dataPolicy !== 'GENERAL' || ownerPages.length > 0 || ownerReadView
      || !context.backupConsent?.accepted || context.backupConsent.profileVersion !== backupProfile.profileVersion
      || context.backupConsent.termsVersion !== backupProfile.termsVersion)) {
      throw new OperatorProviderError('POLICY_MISMATCH', undefined, undefined, undefined, undefined, true);
    }
    if (!profile.enabled && !context.provider) {
      let priorExists = false;
      try {
        await this.capabilities.getCapabilityRequest('ai-service', 'companion-text', context.requestId, ['ai:companion:use']);
        priorExists = true;
      } catch (error) {
        if (!(error instanceof AiCapabilityError) || error.code !== 'NOT_FOUND') throw error;
      }
      if (!priorExists) {
        await this.assertAvailableForNewWork('companion-text');
        throw new OperatorProviderError('PROVIDER_DISABLED', undefined, undefined, undefined, undefined, true);
      }
    }

    const safeInput = companionReadDecisionInputV1Schema.parse(parsed.data);
    const routingRequirements = profile.agentRoutingEnabled
      ? deriveAgentRoutingRequirements('COMPANION_READ', 'companion.read.v1', safeInput) : undefined;
    const routingQualificationV1 = undefined;
    const now = Date.now();
    const outerDeadline = context.deadlineAt === undefined ? now + AI_POLICY.geminiFunctionTimeoutMs : Date.parse(context.deadlineAt);
    if (!Number.isFinite(outerDeadline) || outerDeadline <= now) {
      throw new OperatorProviderError('PROVIDER_TIMEOUT', undefined, undefined, undefined, undefined, true);
    }
    const request = aiCapabilityRequestSchema.parse({
      requestId: context.requestId,
      purpose: 'companion-text',
      resource: { kind: 'COMPANION_TURN', id: context.turnId, revision: context.turnRevision },
      provenance: { source: 'SYSTEM', requestId: context.requestId, conversationId: context.conversationId, turnId: context.turnId,
        ...(context.traceId ? { traceId: context.traceId } : {}) },
      inputHash: serviceBodyHash(safeInput),
      inputSchema: 'companion.read.v1',
      dataPolicy: context.dataPolicy,
      consent: { termsVersion: backupProfile?.termsVersion ?? profile.termsVersion,
        profileVersion: backupProfile?.profileVersion ?? profile.profileVersion, accepted: true },
      ...(context.provider ? { backupConsent: context.backupConsent } : {}),
      ...(routingRequirements ? { routingRequirements } : {}),
      ...(routingQualificationV1 ? { routingQualificationV1 } : {}),
      input: safeInput,
      options: {
        maxOutputTokens: Math.min(
          safeInput.phase === 'SYNTHESIZE'
            ? (profile.agentRoutingEnabled ? COMPANION_BOUNDS.answerTokens : 1_500)
            : (profile.agentRoutingEnabled ? 1_500 : 900),
          COMPANION_BOUNDS.answerTokens, profile.maxOutputTokens),
      },
      deadlineAt: new Date(Math.min(outerDeadline, now + AI_POLICY.geminiFunctionTimeoutMs)).toISOString(),
    });
    let view: Awaited<ReturnType<AiCapabilityService['submitCapability']>>;
    try { view = context.provider
      ? await this.capabilities.submitBackupCapability('ai-service', request, ['ai:companion:use'], signal)
      : await this.capabilities.submitCapability('ai-service', request, ['ai:companion:use'], signal); }
    catch (error) {
      if (error instanceof AiCapabilityError && error.code === 'QUOTA_EXCEEDED') {
        throw new OperatorProviderError('LOCAL_QUOTA_DENIED', undefined, 429, undefined, undefined, true);
      }
      if (error instanceof AiCapabilityError && error.code === 'UNAVAILABLE') {
        throw new OperatorProviderError('UNAVAILABLE', undefined, 503, undefined, undefined, true);
      }
      throw error;
    }
    const usage = safeUsage(view.usage);
    if (view.status !== 'SETTLED' || !view.result) {
      let certainty: 'NOT_SENT' | 'SENT' | 'UNKNOWN' | undefined = view.harness?.dispatchCertainty;
      if (!certainty) {
        try {
          const projection = await this.getUsageProjection(context.requestId);
          certainty = projection.dispatchCertainty ?? projection.generateDispatchState;
        } catch { /* Missing proof stays uncertain. */ }
      }
      const notDispatched = certainty === 'NOT_SENT';
      if (view.status === 'UNKNOWN' || view.status === 'PENDING' || view.status === 'RUNNING') {
        throw new OperatorProviderError('PROVIDER_TIMEOUT', usage, undefined, undefined, undefined, notDispatched);
      }
      const code = view.reason === 'QUOTA_EXCEEDED' ? 'LOCAL_QUOTA_DENIED'
        : view.reason === 'CONSENT_STALE' ? 'POLICY_MISMATCH'
          : view.reason === 'PROVIDER_RESPONSE_INVALID' ? 'PROVIDER_RESPONSE_INVALID' : 'UNAVAILABLE';
      throw new OperatorProviderError(code, usage, undefined, undefined, undefined, notDispatched, { dispatchCertainty: certainty });
    }

    const result = view.result;
    const provider = resolvedProvider(context.provider ?? profile.provider);
    const decisionInput = asRecord(result.decision) && result.decision.kind === 'ANSWER'
      ? { ...result.decision, answer: cleanCompanionAnswerText(result.decision.answer) } : result.decision;
    const decision = companionReadDecisionV1Schema.safeParse(decisionInput);
    if (!decision.success || !usage
      || decision.data.kind === 'READ' && (decision.data.calls.some((readCall) => !safeInput.allowedTools.includes(readCall.name))
        || safeInput.phase === 'SYNTHESIZE')
      || decision.data.kind === 'CLARIFY' && decision.data.candidateRefs.some((ref) =>
        ![...safeInput.displayedRefs, ...safeInput.observations.flatMap(({ page }) => page.status === 'OK' || page.status === 'NO_MATCH'
          ? page.provenance.entityRefs : [])].some((candidate) => JSON.stringify(candidate) === JSON.stringify(ref)))
      || decision.data.kind === 'ANSWER' && !hasValidCompanionAnswerReferences(decision.data.answer, {
        query: safeInput.generation.query, passages: safeInput.generation.passages, relatedResources: [],
        retrievalReason: safeInput.generation.retrievalReason,
      })) {
      throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
    }
    return { decision: decision.data, usage, dispatch: { provider,
      model: typeof result.model === 'string' ? result.model : context.provider ? '' : profile.model ?? '', state: 'SENT' } };
  }

  async getUsageProjection(requestId: string) {
    return this.capabilities.getUsageProjection('ai-service', requestId);
  }
}
