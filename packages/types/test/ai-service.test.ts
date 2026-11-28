import { describe, expect, it } from 'vitest';
import { agentDevelopmentSessionSchema, aiActorContextSchema, aiCapabilityRequestSchema, aiHarnessProjectionSchema, aiRequestViewSchema } from '../src/ai-service.js';

const request = {
  requestId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a21',
  purpose: 'companion-text',
  resource: { kind: 'COMPANION_TURN', id: '528253b1-4717-4ff3-b460-bf21c3f58a22', revision: 3 },
  provenance: { source: 'LEARNING_FACADE', requestId: 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a21' },
  inputHash: 'a'.repeat(64),
  inputSchema: 'companion-turn.v1',
  dataPolicy: 'GENERAL',
  consent: { termsVersion: 'terms-1', profileVersion: 'profile-1', accepted: true },
  input: { text: 'Explain closures briefly' },
  options: { maxOutputTokens: 1200 },
  deadlineAt: '2026-10-30T12:01:30.000Z',
};

describe('AI service contracts', () => {
  it('distinguishes Career generation while preserving omitted legacy ANALYSIS and rejecting cross-capability operation injection', () => {
    const career = { ...request, purpose: 'career-intelligence', resource: { kind: 'CAREER_PROFILE', id: 'actor' } };
    expect(aiCapabilityRequestSchema.safeParse(career).success).toBe(true);
    expect(aiCapabilityRequestSchema.safeParse({ ...career, operation: 'ROADMAP_GENERATION' }).success).toBe(true);
    expect(aiCapabilityRequestSchema.safeParse({ ...request, purpose: 'companion-text', operation: 'ROADMAP_GENERATION' }).success).toBe(false);
    expect(aiCapabilityRequestSchema.safeParse({ ...career, operation: 'BYPASS_ACCESS' }).success).toBe(false);
  });
  it('persists a safe backup inference status without exposing provider diagnostics', () => {
    const projection = { version: 1, runId: request.resource.id, phase: 'CHAT', state: 'RUNNING',
      availability: 'AVAILABLE', dispatchCertainty: 'UNKNOWN', resultStatus: 'NONE' };
    for (const state of ['RUNNING', 'COMPLETED', 'FAILED']) {
      const recovered = { ...projection, inferenceRecovery: { mode: 'BACKUP', state } };
      expect(aiHarnessProjectionSchema.safeParse(recovered).success).toBe(true);
      expect(aiHarnessProjectionSchema.safeParse({ ...recovered,
        inferenceRecovery: { ...recovered.inferenceRecovery, provider: 'private-provider' } }).success).toBe(false);
    }
    expect(aiHarnessProjectionSchema.safeParse({ ...projection,
      inferenceRecovery: { mode: 'BACKUP', state: 'ACKNOWLEDGED' } }).success).toBe(false);
  });

  it('accepts bounded opaque Auth IDs in actor context', () => {
    expect(aiActorContextSchema.safeParse({ actorId: 'nexedu-canonical-student-free', actorRole: 'learner',
      callerService: 'learning-service', scopes: ['ai:companion:use'], traceId: 'trace-1' }).success).toBe(true);
  });

  it('accepts a bounded request and rejects caller-injected identity, grant, provider, model, key, and unknown fields', () => {
    expect(aiCapabilityRequestSchema.safeParse(request).success).toBe(true);
    for (const field of ['actorId', 'actor', 'scope', 'grant', 'model', 'apiKey', 'provider', 'unknown']) {
      expect(aiCapabilityRequestSchema.safeParse({ ...request, [field]: 'forged' }).success).toBe(false);
    }
  });

  it('accepts a qualification run only on an Agent routing request', () => {
    const qualified = { ...request, routingRequirements: { version: 1, mode: 'SINGLE_STEP', sourceCount: 0,
      requiresSynthesis: false, unresolvedReferent: false, reasoning: 'STANDARD' },
      routingQualificationV1: { version: 1, runId: 'b3a09166-ae65-4ea3-9278-768e0ca091e4' } };

    expect(aiCapabilityRequestSchema.safeParse(qualified).success).toBe(true);
    expect(aiCapabilityRequestSchema.safeParse({ ...qualified, routingQualificationV1: { ...qualified.routingQualificationV1, runId: 'bad' } }).success).toBe(false);
    expect(aiCapabilityRequestSchema.safeParse({ ...qualified, purpose: 'creator-metadata' }).success).toBe(false);
    expect(aiCapabilityRequestSchema.safeParse({ ...request, routingQualificationV1: qualified.routingQualificationV1 }).success).toBe(false);
    expect(aiCapabilityRequestSchema.safeParse({ ...qualified, routingQualificationV1: { ...qualified.routingQualificationV1, model: 'gemini-3.6-flash' } }).success).toBe(false);
  });

  it('accepts the scoped READ export policy only as an explicit versioned capability value', () => {
    expect(aiCapabilityRequestSchema.safeParse({ ...request,
      provenance: { source: 'SYSTEM', requestId: request.requestId, actorId: 'learner-1', conversationId: request.resource.id, turnId: request.resource.id },
      inputSchema: 'companion.read.v1', dataPolicy: 'OWNER_SCOPED_READ' }).success).toBe(true);
    expect(aiCapabilityRequestSchema.safeParse({ ...request, dataPolicy: 'EXPORT_EVERYTHING' }).success).toBe(false);
  });

  it('rejects malformed route-bound consent version hashes', () => {
    expect(aiCapabilityRequestSchema.safeParse({ ...request,
      consent: { ...request.consent, profileVersion: 'part2-gemini-free-v1@not-a-hash' } }).success).toBe(false);
  });

  it('rejects invalid UUIDs, request hashes, purpose names, and oversized inputs', () => {
    expect(aiCapabilityRequestSchema.safeParse({ ...request, requestId: 'not-a-uuid' }).success).toBe(false);
    expect(aiCapabilityRequestSchema.safeParse({ ...request, inputHash: 'wrong' }).success).toBe(false);
    expect(aiCapabilityRequestSchema.safeParse({ ...request, purpose: 'arbitrary' }).success).toBe(false);
    expect(aiCapabilityRequestSchema.safeParse({ ...request, input: { text: 'x'.repeat(600_000) } }).success).toBe(false);
  });

  it('returns only safe request status fields and rejects model or key leakage', () => {
    const view = { requestId: request.requestId, status: 'SETTLED', usage: { inputTokens: 12, outputTokens: 24 }, result: { text: 'Done' }, expiresAt: '2026-10-30T12:02:00.000Z' };
    expect(aiRequestViewSchema.safeParse(view).success).toBe(true);
    expect(aiRequestViewSchema.safeParse({ ...view, model: 'private-model-name' }).success).toBe(false);
    expect(aiRequestViewSchema.safeParse({ ...view, apiKey: 'secret' }).success).toBe(false);
  });

  it('shares a versioned run projection and never projects verified owner results from UNKNOWN state', () => {
    const projection = { version: 1, runId: request.resource.id, requestId: request.requestId, phase: 'CONTEXT', state: 'UNKNOWN',
      availability: 'UNKNOWN', dispatchCertainty: 'UNKNOWN', resultStatus: 'UNKNOWN',
      observation: { status: 'unavailable', sourceRefs: [], truncated: false } };
    const view = { requestId: request.requestId, status: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME', expiresAt: '2026-10-30T12:02:00.000Z' };

    expect(aiHarnessProjectionSchema.safeParse(projection).success).toBe(true);
    expect(aiHarnessProjectionSchema.safeParse({ ...projection, resultStatus: 'OWNER_VERIFIED' }).success).toBe(false);
    expect(aiRequestViewSchema.safeParse(view).success).toBe(true);
    expect(aiRequestViewSchema.safeParse({ ...view, harness: projection }).success).toBe(true);
  });

  it('validates finite bounds and CREATE_AUTHORIZED scope on agentDevelopmentSessionSchema', () => {
    const validInference = {
      version: 1,
      id: 'b3a09166-ae65-4ea3-9278-768e0ca091e4',
      mode: 'INFERENCE_READY',
      allowedActors: ['learner-1'],
      startsAt: '2026-11-20T08:00:00.000Z',
      expiresAt: '2026-11-20T16:00:00.000Z',
      allowCompanion: true,
      allowOperator: true,
      allowApply: false,
      caps: {
        maxPhysicalCalls: 40,
        maxCountTokens: 20,
        maxGenerate: 20,
        maxInputTokens: 240_000,
        maxOutputTokens: 60_000,
        maxUsdMicros: 5_000,
      },
      approvalHash: 'a'.repeat(64),
    };
    expect(agentDevelopmentSessionSchema.safeParse(validInference).success).toBe(true);
    expect(agentDevelopmentSessionSchema.safeParse({
      ...validInference,
      mode: 'CREATE_AUTHORIZED',
      allowApply: true,
      nativeCreate: { maxEffects: 3 },
    }).success).toBe(true);
    expect(agentDevelopmentSessionSchema.safeParse({
      ...validInference,
      mode: 'CREATE_AUTHORIZED',
      allowApply: true,
    }).success).toBe(false);
    expect(agentDevelopmentSessionSchema.safeParse({
      ...validInference,
      nativeCreate: { maxEffects: 3 },
    }).success).toBe(false);
    expect(agentDevelopmentSessionSchema.safeParse({
      ...validInference,
      expiresAt: '2026-11-20T07:00:00.000Z',
    }).success).toBe(false);
  });
});
