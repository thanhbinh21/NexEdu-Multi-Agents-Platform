import { createHash } from 'node:crypto';
import { operatorDecisionSchema, type AiCapabilityRequest, type ProviderDecisionResult } from '@lms/types';
import { serviceBodyHash } from '@lms/nestjs-common';
import { AiCapabilityError, AiCapabilityService } from '../../capabilities/ai-capability.service.js';
import { AI_POLICY, deriveAgentRoutingRequirements, loadAgentRoutingQualification } from '../../agent-core/policies/ai-policy.js';
import { OperatorProviderError } from '../../agent-core/tools/operator-provider-protocol.js';

type DecisionInput = {
  backupConsent?: { accepted: true; profileVersion: string; termsVersion: string };
  actorId?: string;
  reviewedGoal: string;
  checkpoint: unknown;
  toolSchemas: Record<string, unknown>[];
  sourceRefs: string[];
  policyVersion: string;
  requestId: string;
  taskId: string;
  taskRevision: number;
  profileVersion: string;
  termsVersion: string;
  traceId?: string;
  deadlineAt?: string;
};

export function deriveOperatorCapabilityRequestId(taskId: string, decisionNumber: number): string {
  if (!Number.isSafeInteger(decisionNumber) || decisionNumber < 1) throw new TypeError('INVALID_DECISION_NUMBER');
  const digest = createHash('sha256').update(`nexedu.operator-capability.v1\0${taskId}\0${decisionNumber}`).digest().subarray(0, 16);
  digest[6] = (digest[6]! & 0x0f) | 0x80;
  digest[8] = (digest[8]! & 0x3f) | 0x80;
  const hex = digest.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export class AiDecisionProvider {
  constructor(private readonly capabilities: AiCapabilityService) {}

  getUsageProjection(requestId: string) {
    return this.capabilities.getUsageProjection('ai-service', requestId);
  }

  getBackupConsentProfile() {
    return this.capabilities.getBackupConsentProfile('operator-decision', ['ai:operator:use']);
  }

  private async buildBackupRequest(input: DecisionInput): Promise<AiCapabilityRequest> {
    const profile = await this.getBackupConsentProfile();
    if (!profile || !input.backupConsent?.accepted || input.backupConsent.profileVersion !== profile.profileVersion
      || input.backupConsent.termsVersion !== profile.termsVersion
      || input.sourceRefs.some(ref => !ref.startsWith('ROADMAP:') && !ref.startsWith('ITEM:') && !ref.startsWith('SOURCE:'))) {
      throw new OperatorProviderError('POLICY_MISMATCH', undefined, undefined, undefined, undefined, true);
    }
    const payload = { reviewedGoal: input.reviewedGoal, checkpoint: input.checkpoint, toolSchemas: input.toolSchemas,
      sourceRefs: input.sourceRefs, policyVersion: input.policyVersion };
    const deadline = input.deadlineAt === undefined ? Date.now() + AI_POLICY.geminiFunctionTimeoutMs : Date.parse(input.deadlineAt);
    if (!Number.isFinite(deadline) || deadline <= Date.now()) throw new OperatorProviderError('PROVIDER_TIMEOUT', undefined, undefined, undefined, undefined, true);
    return { requestId: input.requestId, purpose: 'operator-decision',
      resource: { kind: 'OPERATOR_TASK', id: input.taskId, revision: input.taskRevision },
      provenance: { source: 'SYSTEM', actorId: input.actorId, requestId: input.requestId, taskId: input.taskId,
        ...(input.traceId ? { traceId: input.traceId } : {}) },
      inputHash: serviceBodyHash(payload), inputSchema: 'operator.decision.v1', dataPolicy: 'GENERAL',
      consent: input.backupConsent, backupConsent: input.backupConsent, input: payload, options: { maxOutputTokens: AI_POLICY.operator.provider.maxOutputTokens },
      deadlineAt: new Date(deadline).toISOString() };
  }

  async buildCapabilityRequest(input: DecisionInput): Promise<AiCapabilityRequest> {
    let profile: Awaited<ReturnType<AiCapabilityService['getCapabilityProfile']>>;
    try { profile = await this.capabilities.getCapabilityProfile('operator-decision', ['ai:operator:use']); }
    catch (error) {
      if (error instanceof AiCapabilityError && ['QUOTA_EXCEEDED', 'UNAVAILABLE'].includes(error.code)) {
        throw new OperatorProviderError('CAPACITY_UNAVAILABLE', undefined, error.statusCode, undefined, undefined, true);
      }
      throw error;
    }
    if (!profile.termsVersion || profile.profileVersion !== input.profileVersion || profile.termsVersion !== input.termsVersion) {
      throw new OperatorProviderError('POLICY_MISMATCH', undefined, undefined, undefined, undefined, true);
    }
    const payload = { reviewedGoal: input.reviewedGoal, checkpoint: input.checkpoint, toolSchemas: input.toolSchemas,
      sourceRefs: input.sourceRefs, policyVersion: input.policyVersion };
    const routingRequirements = profile.agentRoutingEnabled
      ? deriveAgentRoutingRequirements('OPERATOR', 'operator.decision.v1', payload) : undefined;
    const qualification = routingRequirements && input.actorId ? loadAgentRoutingQualification() : undefined;
    const routingQualificationV1 = input.actorId && qualification?.allowedActors.includes(input.actorId)
      ? { version: 1 as const, runId: qualification.runId } : undefined;
    const now = Date.now();
    const outerDeadline = input.deadlineAt === undefined ? now + AI_POLICY.geminiFunctionTimeoutMs : Date.parse(input.deadlineAt);
    if (!Number.isFinite(outerDeadline) || outerDeadline <= now) {
      throw new OperatorProviderError('PROVIDER_TIMEOUT', undefined, undefined, undefined, undefined, true);
    }
    const request: AiCapabilityRequest = {
      requestId: input.requestId, purpose: 'operator-decision', resource: { kind: 'OPERATOR_TASK', id: input.taskId, revision: input.taskRevision },
      provenance: { source: 'SYSTEM', ...(input.actorId ? { actorId: input.actorId } : {}), requestId: input.requestId, taskId: input.taskId,
        ...(input.traceId ? { traceId: input.traceId } : {}) },
      inputHash: serviceBodyHash(payload), inputSchema: 'operator.decision.v1',
      dataPolicy: input.sourceRefs.some(ref => ref.startsWith('MY_ROADMAP:')) ? 'OWNER_SCOPED_READ' : 'GENERAL',
      consent: { termsVersion: input.termsVersion, profileVersion: input.profileVersion, accepted: true }, input: payload,
      ...(routingRequirements ? { routingRequirements } : {}),
      ...(routingQualificationV1 ? { routingQualificationV1 } : {}),
      options: { maxOutputTokens: profile.maxOutputTokens },
      deadlineAt: new Date(Math.min(outerDeadline, now + AI_POLICY.geminiFunctionTimeoutMs)).toISOString(),
    };
    return request;
  }

  async decide(input: DecisionInput, signal?: AbortSignal): Promise<ProviderDecisionResult> {
    const request = input.backupConsent ? await this.buildBackupRequest(input) : await this.buildCapabilityRequest(input);
    let view: Awaited<ReturnType<AiCapabilityService['submitCapability']>>;
    try { view = input.backupConsent
      ? await this.capabilities.submitOpenRouterCapability('ai-service', request, ['ai:operator:use'], signal)
      : await this.capabilities.submitCapability('ai-service', request, ['ai:operator:use'], signal); }
    catch (error) {
      if (!(error instanceof AiCapabilityError) || !['QUOTA_EXCEEDED', 'UNAVAILABLE'].includes(error.code)) throw error;
      let notDispatched = false;
      try {
        const projection = await this.getUsageProjection(input.requestId);
        notDispatched = (projection.dispatchCertainty ?? projection.generateDispatchState) === 'NOT_SENT';
      }
      catch (lookupError) {
        notDispatched = lookupError instanceof AiCapabilityError && lookupError.code === 'NOT_FOUND';
      }
      throw new OperatorProviderError(notDispatched ? 'CAPACITY_UNAVAILABLE' : error.code === 'QUOTA_EXCEEDED' ? 'LOCAL_QUOTA_DENIED' : 'UNAVAILABLE',
        undefined, error.statusCode, undefined, undefined, notDispatched);
    }
    if (view.status !== 'SETTLED' || !view.result) {
      let dispatchState: 'NOT_SENT' | 'SENT' | 'UNKNOWN' | undefined = view.harness?.dispatchCertainty;
      let projection: Awaited<ReturnType<AiCapabilityService['getUsageProjection']>> | undefined;
      if (['UNKNOWN', 'RUNNING', 'PENDING'].includes(view.status) || view.status === 'FAILED' && dispatchState !== 'NOT_SENT') {
        try { projection = await this.getUsageProjection(input.requestId); } catch { /* Missing proof stays uncertain. */ }
      }
      dispatchState ??= projection?.dispatchCertainty ?? projection?.generateDispatchState;
      const notDispatched = dispatchState === 'NOT_SENT';
      const failure = projection?.providerFailure;
      if (failure?.category === 'BAD_REQUEST' && failure.providerStatus === 400) {
        throw new OperatorProviderError('PROVIDER_HTTP_ERROR', undefined, 400, undefined, undefined, notDispatched,
          { phase: failure.phase === 'COUNT_TOKENS' ? 'countTokens' : 'generateContent' });
      }
      if (failure?.category === 'TRANSIENT_SERVER_ERROR' && failure.providerStatus !== undefined
        && failure.providerStatus >= 500 && failure.providerStatus < 600) {
        throw new OperatorProviderError('PROVIDER_HTTP_ERROR', undefined, failure.providerStatus, undefined, undefined, notDispatched,
          { phase: failure.phase === 'COUNT_TOKENS' ? 'countTokens' : 'generateContent' });
      }
      if (view.status === 'UNKNOWN' || view.status === 'RUNNING' || view.status === 'PENDING') {
        throw new OperatorProviderError('PROVIDER_TIMEOUT', undefined, undefined, undefined, undefined, notDispatched);
      }
      if (view.reason === 'POLICY_DENIED' || view.reason === 'CONSENT_STALE') {
        const generateNotDispatched = (view.reason === 'POLICY_DENIED' && projection?.generateDispatchState === 'NOT_SENT') || notDispatched;
        throw new OperatorProviderError('POLICY_MISMATCH', view.usage, undefined, undefined, undefined, generateNotDispatched);
      }
      const code = view.reason === 'QUOTA_EXCEEDED' ? 'LOCAL_QUOTA_DENIED'
        : view.reason === 'PROVIDER_RESPONSE_INVALID' ? 'PROVIDER_RESPONSE_INVALID' : 'UNAVAILABLE';
      throw new OperatorProviderError(notDispatched && ['QUOTA_EXCEEDED', 'UNAVAILABLE'].includes(String(view.reason))
        ? 'CAPACITY_UNAVAILABLE' : code, view.usage, undefined, undefined, undefined, notDispatched);
    }
    const result = view.result;
    const decision = operatorDecisionSchema.safeParse(result.decision);
    const usage = parseUsage(result.usage ?? view.usage);
    if (!decision.success || !usage) throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', usage, undefined, undefined, undefined, false);
    return { decision: decision.data, usage,
      ...(typeof result.providerStatus === 'string' ? { providerStatus: result.providerStatus } : {}),
      ...(typeof result.rawResponseHash === 'string' ? { rawResponseHash: result.rawResponseHash } : {}),
      ...(typeof result.providerRequestId === 'string' ? { providerRequestId: result.providerRequestId } : {}),
      ...(typeof result.model === 'string' ? { model: result.model } : {}),
      ...(typeof result.projectId === 'string' ? { projectId: result.projectId } : {}),
      ...(Array.isArray(result.failoverChain) ? { failoverChain: result.failoverChain.filter((v): v is string => typeof v === 'string').slice(0, 8) } : {}),
    } as ProviderDecisionResult;
  }
}

function parseUsage(value: unknown): ProviderDecisionResult['usage'] | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const usage = value as Record<string, unknown>;
  return Number.isSafeInteger(usage.inputTokens) && Number(usage.inputTokens) >= 0
    && Number.isSafeInteger(usage.outputTokens) && Number(usage.outputTokens) >= 0
    ? { inputTokens: Number(usage.inputTokens), outputTokens: Number(usage.outputTokens) } : undefined;
}
