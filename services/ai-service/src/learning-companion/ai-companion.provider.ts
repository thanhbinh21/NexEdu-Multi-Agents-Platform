import { createHash } from 'node:crypto';
import {
  COMPANION_BOUNDS,
  aiCapabilityRequestSchema,
  companionDraftAnswerSchema,
  companionGenerationInputSchema,
  companionGenerationResultSchema,
  hasValidCompanionAnswerReferences,
  type AiCapabilityRequest,
  type CompanionDraftAnswer,
  type CompanionGenerationInput,
  type CompanionGenerationResult,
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
    if (!parsed.success || !context || parsed.data.passages.length || parsed.data.retrievalReason === 'MATCH' || imagePart
      || context.requestId !== deriveCompanionCapabilityRequestId(context.actorId, context.turnId)) {
      throw new OperatorProviderError('INPUT_TOO_LARGE', undefined, undefined, undefined, undefined, true);
    }
    if (signal.aborted) throw new OperatorProviderError('PROVIDER_TIMEOUT', undefined, undefined, undefined, undefined, true);

    const profile = await this.capabilities.getCapabilityProfile('companion-text', ['ai:companion:use']);
    if (!profile.termsVersion || profile.profileVersion !== parsed.data.approvedProfile.version) {
      throw new OperatorProviderError('POLICY_MISMATCH', undefined, undefined, undefined, undefined, true);
    }
    if (!profile.enabled) throw new OperatorProviderError('PROVIDER_DISABLED', undefined, undefined, undefined, undefined, true);

    const safeInput = companionGenerationInputSchema.parse({ ...parsed.data, passages: [],
      retrievalReason: parsed.data.retrievalReason === 'SOURCE_UNAVAILABLE' ? 'SOURCE_UNAVAILABLE' : 'NO_MATCH' });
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
    if (!call || call.name !== 'answer_learning' || !asRecord(call.args) || !usage) {
      throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
    }
    const raw = call.args;
    const hasGroundedBlock = Array.isArray(raw.blocks) && raw.blocks.some((block) => asRecord(block) && block.evidence === 'GROUNDED');
    const groundingStatus = raw.groundingStatus === 'SOURCE_UNAVAILABLE' && safeInput.retrievalReason === 'SOURCE_UNAVAILABLE'
      ? 'SOURCE_UNAVAILABLE' : raw.groundingStatus === 'INSUFFICIENT_EVIDENCE' ? 'INSUFFICIENT_EVIDENCE' : 'GENERAL';
    const normalized = companionDraftAnswerSchema.safeParse({ ...raw, groundingStatus,
      blocks: Array.isArray(raw.blocks) ? raw.blocks.map((block) => asRecord(block) ? {
        ...block, evidence: hasGroundedBlock ? 'GROUNDED' : 'GENERAL', citationRefs: [],
      } : block) : raw.blocks });
    if (!normalized.success || hasGroundedBlock || !hasValidCompanionAnswerReferences(normalized.data, {
      query: safeInput.query, passages: [], relatedResources: [], retrievalReason: safeInput.retrievalReason,
    })) throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);

    const answer: CompanionDraftAnswer = safeInput.retrievalReason === 'SOURCE_UNAVAILABLE'
      && normalized.data.groundingStatus !== 'SOURCE_UNAVAILABLE'
      ? { ...normalized.data, groundingStatus: 'SOURCE_UNAVAILABLE' } : normalized.data;
    return companionGenerationResultSchema.parse({ answer, ...(result.truncated === true ? { truncated: true } : {}), usage,
      dispatch: { provider: 'gemini', model: typeof result.model === 'string' ? result.model : profile.model ?? 'gemini', state: 'SENT' } });
  }

  async getUsageProjection(requestId: string) {
    return this.capabilities.getUsageProjection('ai-service', requestId);
  }
}
