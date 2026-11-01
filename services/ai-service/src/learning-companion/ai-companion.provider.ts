import { createHash } from 'node:crypto';
import {
  COMPANION_BOUNDS,
  aiCapabilityRequestSchema,
  companionActionDecisionSchema,
  companionPrepareRoadmapToolArgsSchema,
  companionDraftAnswerSchema,
  companionGenerationInputSchema,
  companionGenerationResultSchema,
  hasValidCompanionAnswerReferences,
  type AiCapabilityRequest,
  type CompanionDraftAnswer,
  type CompanionGenerationInput,
  type CompanionGenerationResult,
  type CompanionActionDecision,
} from '@lms/types';
import { serviceBodyHash } from '@lms/nestjs-common';
import { AiCapabilityService } from '../ai/ai-capability.service.js';
import { AI_POLICY } from '../ai/ai-policy.js';
import { OperatorProviderError } from '../providers/operator-provider-protocol.js';

export type CompanionCapabilityContext = {
  actorId: string;
  conversationId: string;
  turnId: string;
  requestId: string;
  turnRevision: number;
};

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

export class AiCompanionProvider {
  constructor(private readonly capabilities: AiCapabilityService) {}

  async generateCompanionAnswer(input: CompanionGenerationInput, signal: AbortSignal,
    imagePart?: { mimeType: string; dataBase64: string }, context?: CompanionCapabilityContext): Promise<CompanionGenerationResult> {
    const parsed = companionGenerationInputSchema.safeParse(input);
    if (!parsed.success || !context || imagePart
      || context.requestId !== deriveCompanionCapabilityRequestId(context.actorId, context.turnId)) {
      throw new OperatorProviderError('INPUT_TOO_LARGE', undefined, undefined, undefined, undefined, true);
    }
    if (signal.aborted) throw new OperatorProviderError('PROVIDER_TIMEOUT', undefined, undefined, undefined, undefined, true);

    const profile = await this.capabilities.getCapabilityProfile('companion-text', ['ai:companion:use']);
    if (!profile.termsVersion || profile.profileVersion !== parsed.data.approvedProfile.version) {
      throw new OperatorProviderError('POLICY_MISMATCH', undefined, undefined, undefined, undefined, true);
    }
    if (!profile.enabled) throw new OperatorProviderError('PROVIDER_DISABLED', undefined, undefined, undefined, undefined, true);

    const safeInput = companionGenerationInputSchema.parse({
      ...parsed.data,
      passages: parsed.data.passages.slice(0, COMPANION_BOUNDS.passages),
      retrievalReason: parsed.data.retrievalReason,
    });
    const request: AiCapabilityRequest = aiCapabilityRequestSchema.parse({
      requestId: context.requestId,
      purpose: 'companion-text',
      resource: { kind: 'COMPANION_TURN', id: context.turnId, revision: context.turnRevision },
      provenance: { source: 'SYSTEM', requestId: context.requestId, conversationId: context.conversationId, turnId: context.turnId },
      inputHash: serviceBodyHash(safeInput),
      inputSchema: 'companion.generation.v1',
      dataPolicy: 'GENERAL',
      consent: { termsVersion: profile.termsVersion, profileVersion: profile.profileVersion, accepted: true },
      input: safeInput,
      options: { maxOutputTokens: Math.min(COMPANION_BOUNDS.answerTokens, profile.maxOutputTokens) },
      deadlineAt: new Date(Date.now() + AI_POLICY.geminiFunctionTimeoutMs).toISOString(),
    });
    const view = await this.capabilities.submitCapability('ai-service', request, ['ai:companion:use'], signal);
    const usage = safeUsage(view.usage);
    if (view.status === 'UNKNOWN' || view.status === 'PENDING' || view.status === 'RUNNING') {
      throw new OperatorProviderError('PROVIDER_TIMEOUT', usage, undefined, undefined, undefined, false);
    }
    if (view.status !== 'SETTLED' || !view.result) {
      const code = view.reason === 'QUOTA_EXCEEDED' ? 'LOCAL_QUOTA_DENIED'
        : view.reason === 'CONSENT_STALE' ? 'POLICY_MISMATCH'
          : view.reason === 'INVALID_INPUT' ? 'INPUT_TOO_LARGE' : 'UNAVAILABLE';
      throw new OperatorProviderError(code, usage, undefined, undefined, undefined, true);
    }

    const result = view.result;
    const call = asRecord(result.functionCall) ? result.functionCall : undefined;
    if (!call || !asRecord(call.args) || !usage) {
      throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
    }
    const raw = call.args;
    let actionDecision: CompanionActionDecision;
    let answer: CompanionDraftAnswer;

    if (call.name === 'read_my_roadmaps') {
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
      } else if (safeInput.actionOptions) {
        throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
      }
      answer = { blocks: [{ text: destination.kind === 'APPEND'
        ? 'Mình đã xác định được Roadmap và Skill để bạn xem trước. Lộ trình chỉ được cập nhật sau khi bạn xác nhận.'
        : 'Mình sẽ chuẩn bị một đề xuất lộ trình để bạn xem trước và xác nhận; chưa có dữ liệu nào được lưu.',
      evidence: 'GENERAL', citationRefs: [] }], groundingStatus: 'GENERAL' };
    } else if (call.name === 'answer_learning') {
      actionDecision = { kind: 'CHAT' };
      const hasGroundedBlock = Array.isArray(raw.blocks) && raw.blocks.some((block) => asRecord(block) && block.evidence === 'GROUNDED');
      const validPassageRefs = new Set(safeInput.passages.map((p) => p.refId));
      const canGround = hasGroundedBlock && safeInput.passages.length > 0;
      const groundingStatus: CompanionDraftAnswer['groundingStatus'] =
        raw.groundingStatus === 'SOURCE_UNAVAILABLE' && safeInput.retrievalReason === 'SOURCE_UNAVAILABLE'
          ? 'SOURCE_UNAVAILABLE'
          : raw.groundingStatus === 'INSUFFICIENT_EVIDENCE'
            ? 'INSUFFICIENT_EVIDENCE'
            : canGround && raw.groundingStatus === 'GROUNDED'
              ? 'GROUNDED'
              : 'GENERAL';

      const normalizedBlocks = Array.isArray(raw.blocks)
        ? raw.blocks.map((block) => {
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
        ...raw,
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
    return companionGenerationResultSchema.parse({ answer, actionDecision, ...(result.truncated === true ? { truncated: true } : {}), usage,
      dispatch: { provider: 'gemini', model: typeof result.model === 'string' ? result.model : profile.model ?? 'gemini', state: 'SENT' } });
  }

  async getUsageProjection(requestId: string) {
    return this.capabilities.getUsageProjection('ai-service', requestId);
  }
}
