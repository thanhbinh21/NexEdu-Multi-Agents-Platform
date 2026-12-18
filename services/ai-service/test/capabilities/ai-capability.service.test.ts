import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import { AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL, RESEARCH_GRAPH_BOUNDS, RESEARCH_GRAPH_V2_BOUNDS,
  RESEARCH_QUALITY_BOUNDS_V1, RESEARCH_QUALITY_BOUNDS_V2, RESEARCH_QUALITY_BOUNDS_V3, RESEARCH_QUALITY_BOUNDS_V4,
  RESEARCH_QUALITY_BOUNDS_V6,
  RESEARCH_QUALITY_BOUNDS_V7,
  researchExecutionJournalV1Schema, researchExecutionJournalV2Schema,
  type AiCapabilityRequest } from '@lms/types';
import { serviceBodyHash, type fetchBounded } from '@lms/nestjs-common';
import { AiCapabilityService, requestPayloadHash } from '../../src/capabilities/ai-capability.service.js';
import { buildResearchLitePlan } from '../../src/learning-research/research-runner.service.js';
import { AGENT_ROUTING_POLICY_VERSION, AI_POLICY, deriveAgentRoutingRequirements, loadAiPolicy, loadDeepSeekServingProfile, type ProviderProfile } from '../../src/agent-core/policies/ai-policy.js';
import * as developmentSessionMod from '../../src/agent-core/policies/development-session.js';
import { AiProviderRegistry } from '../../src/infrastructure/llm/provider-registry.js';
import { catalog, configured, configuredFor, ownerScopedCatalog } from '../agent-core/policies/canonical-routes.fixture.js';
import type { AiInferenceIntentV1 } from '../../src/agent-core/policies/canonical-routes.js';
import { assessResearchGoalCoverage, buildStandaloneResearchLiteBrief, selectResearchContextForGoals } from '../../src/learning-research/research-quality.js';
import {
  RESEARCH_MODEL_DISPATCH_MAX_AGE_MS,
  resetResearchExecutionSessionForTest,
  resolveCurrentResearchExecutionSessionId,
  setResearchExecutionSessionIdForTest,
} from '../../src/learning-research/research-execution-session.js';


import { AiDecisionProvider, deriveOperatorCapabilityRequestId } from '../../src/learning-operator/providers/ai-decision.provider.js';
import { QualificationCallBudget } from '../../src/capabilities/qualification-call-budget.js';
import { OpenAiCompatibleProviderAdapter, OpenAiCompatibleProviderError, OpenAiCompatibleProviderTransport } from '../../src/infrastructure/llm/openai-compatible-provider.js';
import { classifyInferenceFallback } from '../../src/infrastructure/llm/inference-fallback.js';
import { deriveCompanionCapabilityRequestId } from '../../src/learning-companion/providers/ai-companion.provider.js';
import { isApprovedKnowledgeExportProfile } from '../../src/learning-companion/companion-grounding.js';
import type { AiQualificationRuntimeConfig } from '../../src/qualification/qualification-runtime.js';

function memoryPrisma() {
  const requests: Array<Record<string, any>> = [];
  const attempts: Array<Record<string, any>> = [];
  const usage: Array<Record<string, any>> = [];
  const findRequest = (where: any) => requests.find(row => row.id === where.id
    || row.callerService === where.callerService_requestId?.callerService && row.requestId === where.callerService_requestId?.requestId);
  const prisma: any = {
    aiRuntimeAuthority: {
      findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })),
      update: vi.fn(async () => ({})),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    learningOperatorTask: { findUnique: vi.fn(async ({ where }: any) => ({ id: where.id, ownerId: 'operator-owner-1' })) },
    learningOperatorUsageAttempt: { count: vi.fn(async () => 0) },
    researchTask: { findMany: vi.fn(async () => []) },
    learningCompanionTurn: { findUnique: vi.fn(async () => ({ ownerId: 'operator-owner-1', conversationId: 'conversation-1',
      conversation: { ownerId: 'operator-owner-1' } })) },
    aiProviderRequest: {
      create: vi.fn(async ({ data }: any) => {
        if (requests.some(row => row.callerService === data.callerService && row.requestId === data.requestId)) throw { code: 'P2002' };
        const row = { id: randomUUID(), status: 'ADMITTED', dispatchGeneration: 1, attempts: [], ...data };
        requests.push(row);
        return row;
      }),
      findUnique: vi.fn(async ({ where }: any) => {
        const row = findRequest(where);
        return row ? { ...row, attempts: attempts.filter(attempt => attempt.requestRowId === row.id) } : null;
      }),
      findFirst: vi.fn(async ({ where }: any) => requests.find(row => where.status?.in?.includes(row.status)) ?? null),
      findMany: vi.fn(async ({ where, take }: any) => requests.filter((row) => row.resultExpiresAt && row.resultExpiresAt <= where.resultExpiresAt.lte
        && row.result !== null && row.result !== undefined).sort((a, b) => a.resultExpiresAt.getTime() - b.resultExpiresAt.getTime())
        .slice(0, take).map(({ id }) => ({ id }))),
      update: vi.fn(async ({ where, data }: any) => {
        const row = requests.find(candidate => candidate.id === where.id);
        if (!row) throw new Error('missing request');
        Object.assign(row, data);
        return row;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const matching = requests.filter((row) => (!where.id || typeof where.id === 'string' && row.id === where.id
          || Array.isArray(where.id?.in) && where.id.in.includes(row.id))
          && (where.dispatchGeneration === undefined || row.dispatchGeneration === where.dispatchGeneration)
          && (!where.resultExpiresAt?.lte || row.resultExpiresAt && row.resultExpiresAt <= where.resultExpiresAt.lte)
          && (where.result?.not === undefined || row.result !== null && row.result !== undefined));
        for (const row of matching) Object.assign(row, { ...data, ...(data.resultRef === null ? { result: null } : {}) });
        return { count: matching.length };
      }),
    },
    aiProviderAttempt: {
      create: vi.fn(async ({ data }: any) => {
        const row = { id: randomUUID(), ...data };
        attempts.push(row);
        return row;
      }),
      count: vi.fn(async ({ where }: any) => attempts.filter(row => row.requestRowId === where.requestRowId).length),
      findFirst: vi.fn(async ({ where }: any) => attempts.find(row => row.dispatchState === where.dispatchState) ?? null),
      findMany: vi.fn(async ({ where }: any) => attempts.filter((row) => {
        if (where.requestRowId && row.requestRowId !== where.requestRowId) return false;
        if (where.quotaPool && row.quotaPool !== where.quotaPool) return false;
        if (where.quotaPacificDay && row.quotaPacificDay !== where.quotaPacificDay) return false;
        if (where.dispatchState?.in && !where.dispatchState.in.includes(row.dispatchState)) return false;
        if (where.OR && !where.OR.some((condition: any) => Object.entries(condition).every(([key, value]) => key === 'dispatchState'
          ? typeof value === 'object' ? value.in.includes(row.dispatchState) : row.dispatchState === value
          : key === 'request' ? Object.entries(value as Record<string, unknown>).every(([field, expected]) =>
            requests.find(request => request.id === row.requestRowId)?.[field] === expected)
          : row[key] === value))) return false;
        return true;
      })),
      update: vi.fn(async ({ where, data }: any) => {
        const row = attempts.find(candidate => candidate.id === where.id);
        if (!row) throw new Error('missing attempt');
        Object.assign(row, data);
        return row;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const row = attempts.find(candidate => candidate.id === where.id);
        if (!row) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      }),
    },
    aiProviderDailyUsage: {
      findUnique: vi.fn(async ({ where }: any) => usage.find(candidate => candidate.scopeKey === where.scopeKey_day.scopeKey
        && candidate.day.getTime() === where.scopeKey_day.day.getTime()) ?? null),
      upsert: vi.fn(async ({ where, create }: any) => {
        let row = usage.find(candidate => candidate.scopeKey === where.scopeKey_day.scopeKey && candidate.day.getTime() === where.scopeKey_day.day.getTime());
        if (!row) { row = { reservedUsdMicros: 0n, actualUsdMicros: 0n, ...create }; usage.push(row); }
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const row = usage.find(candidate => candidate.scopeKey === where.scopeKey_day.scopeKey && candidate.day.getTime() === where.scopeKey_day.day.getTime());
        if (!row) throw new Error('missing daily usage');
        for (const [key, value] of Object.entries(data)) {
          const change = value as { increment?: bigint; decrement?: bigint };
          if (change?.increment !== undefined) row[key] += change.increment;
          else if (change?.decrement !== undefined) row[key] -= change.decrement;
          else row[key] = value;
        }
        return row;
      }),
    },
    $transaction: vi.fn(async (operation: (tx: any) => unknown) => operation(prisma)),
    $queryRaw: vi.fn(async () => []),
    $executeRaw: vi.fn(async () => 1),
  };
  return { prisma, requests, attempts, usage };
}

const input = { prompt: 'Write a title', schema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] } };
function request(requestId = randomUUID()): AiCapabilityRequest {
  return {
    requestId,
    purpose: 'creator-metadata',
    resource: { kind: 'COURSE', id: randomUUID() },
    provenance: { source: 'COURSE_FACADE', requestId },
    inputHash: serviceBodyHash(input),
    inputSchema: 'draft.text.v1',
    dataPolicy: 'GENERAL',
    consent: { accepted: true, termsVersion: 'creator-metadata-gemini-free-v1', profileVersion: 'creator-metadata-gemini-free-v1' },
    input,
    options: { maxOutputTokens: 128 },
    deadlineAt: new Date(Date.now() + 30_000).toISOString(),
  };
}

describe('unified CPM dispatch and accounting', () => {
  it.each(['settled','not-sent','unknown','missing-cost','stale-before-send','lost-fence','tampered-packet','child-takeover','analyst-output','managed-cost','scoped-context-mismatch','scoped-context-current',
    'public-current','external-only','revoked','actor-passage','profile-not-approved','missing-validator','invalid-total','missing-count','alternate-consent','native-invalid-tool'] as const)('%s follows the durable fence',async mode => {
    const now = Date.now(), deadline = new Date(now + 45_000);
    const analystLimits = { ...catalog.profiles[0]!.limits, timeoutMs: 180_000, maxInputTokens: 32_000,
      maxOutputTokens: 32_000, maxWireBytes: 65_536, contextWindow: 128_000, tpm: 60_000 };
    const analystCatalog = { ...catalog, profiles: catalog.profiles.map(profile => ({ ...profile, limits: {
      ...analystLimits, maxOutputTokens: profile.id === 'alpha' ? 12_000 : analystLimits.maxOutputTokens,
    } })) };
    const env = mode === 'analyst-output' ? configuredFor(analystCatalog)
      : ['scoped-context-mismatch','scoped-context-current'].includes(mode) ? configuredFor(ownerScopedCatalog) : configured();
    if (mode === 'analyst-output') for (const slot of ['PRIMARY','SECONDARY']) {
      env[`NEXEDU_AI_${slot}_LIMITS_JSON`] = JSON.stringify(analystCatalog.profiles[slot === 'PRIMARY' ? 0 : 1]!.limits);
    }
    // Both slots have the same approved processor and consent, even though they are distinct bindings.
    for (const key of Object.keys(env).filter(k => k.startsWith('NEXEDU_AI_PRIMARY_') && !['alternate-consent','analyst-output'].includes(mode))) {
      env[key.replace('PRIMARY_','SECONDARY_')] = env[key];
    }
    if (mode === 'alternate-consent') env.NEXEDU_AI_PRIMARY_LIMITS_JSON = JSON.stringify({...catalog.profiles[0]!.limits,maxOutputTokens:64});
    const approved = mode === 'analyst-output' ? analystCatalog
      : ['scoped-context-mismatch','scoped-context-current'].includes(mode) ? ownerScopedCatalog
      : mode === 'managed-cost' ? {...catalog,profiles:catalog.profiles.map(p => ({...p,costPolicy:'EXTERNALLY_MANAGED'}))}
      : mode === 'native-invalid-tool' ? {...catalog,profiles:catalog.profiles.map(p => ({...p,
        capabilities:{...p.capabilities,tools:true,structuredOutput:'JSON_SCHEMA'},options:{...p.options,unifiedWireMode:'NATIVE_TOOLS'}}))} : catalog;
    if(mode==='native-invalid-tool') for(const slot of ['PRIMARY','SECONDARY']) {
      const p=approved.profiles[slot==='PRIMARY'?0:1]!;
      env[`NEXEDU_AI_${slot}_CAPABILITIES_JSON`]=JSON.stringify(p.capabilities);
      env[`NEXEDU_AI_${slot}_OPTIONS_JSON`]=JSON.stringify(p.options);
    }
    const routes = loadAiPolicy(env,true,approved).canonicalRoutes!;
    if (routes.status !== 'READY') throw Error('fixture');
    const profiles = routes.candidates(mode === 'analyst-output' ? 'KNOWLEDGE_SYNTHESIS' : 'GROUNDED_CHAT'), profile = profiles[0]!;
    const consent = {accepted:true as const,profileVersion:profile.profileVersion,termsVersion:profile.termsVersion};
    const intent: AiInferenceIntentV1 = {schemaVersion:1,requestId:randomUUID(),runId:randomUUID(),conversationId:randomUUID(),ownerId:'learner-a',
      purpose:'MAIN',logicalStepId:'initial',runRevision:1,workflowEpoch:1,contextHash:'a'.repeat(64),taskClass:'GROUNDED_CHAT',
      consent,outputSchemaRef:'ai.main.decision.v1',messages:[{role:'user',content:'Explain sorting.'}],maxOutputTokens:128,deadlineAt:deadline.toISOString(),
      ...(['scoped-context-mismatch','scoped-context-current'].includes(mode)?{dataClass:'OWNER_SCOPED_READ' as const}:{}),
      ...(mode==='native-invalid-tool'?{tools:[{name:'record_answer',description:'Prepare an answer for review.',parameters:{type:'object',properties:{
        text:{type:'string'}},required:['text'],additionalProperties:false}}]}:{})};
    if (mode === 'analyst-output') Object.assign(intent, { purpose:'ANALYSIS', taskClass:'KNOWLEDGE_SYNTHESIS',
      logicalStepId:'knowledge-analysis', outputSchemaRef:'ai.analysis.result.v3', maxOutputTokens:32_000 });
    const turnId = randomUUID(), goalHash = 'b'.repeat(64), policyVersion = 'test-policy-v1';
    const contextPacket = {schemaVersion:1,packetId:randomUUID(),packetHash:intent.contextHash,ownerId:intent.ownerId,conversationId:intent.conversationId,
      turnId,runId:intent.runId,purpose:'MAIN',goal:'Explain sorting',goalHash,constraints:[],selectedRefIds:[],candidateOrder:[],
      passages:['public-current','external-only','revoked','actor-passage','profile-not-approved','missing-validator'].includes(mode) ? [{sourceRef:mode === 'external-only'
        ? {schemaVersion:2,refId:'external-1',sourceOwner:'EXTERNAL',entityId:'typescript-docs',sectionLocator:'article',contentFingerprint:'c'.repeat(64),
          publisherKey:'postgresql-docs',rightsRef:'approved-test-rights',normalizedUrl:'https://www.postgresql.org/docs/current/',fetchedAt:new Date(now).toISOString(),expiresAt:deadline.toISOString()}
        : {schemaVersion:1,refId:'item-1',sourceOwner:'CATALOG',entityId:'typescript',sectionLocator:'item.summary',contentFingerprint:'c'.repeat(64)},rights:{schemaVersion:1,
        accessScope:mode === 'actor-passage' ? 'ACTOR' : 'PUBLIC',exportScope:'APPROVED',releaseStage:'CONTENT',fetchedAt:new Date(now).toISOString(),
        expiresAt:deadline.toISOString()},text:'Sorting example.'}] : [],
      ownerState:[],allowedCapabilities:['ANSWER'],omissions:[],policyVersion,termsVersion:consent.termsVersion,profileVersion:consent.profileVersion,
      consentRevision:1,createdAt:new Date(now).toISOString(),expiresAt:deadline.toISOString()};
    const {packetHash: _placeholder, ...contents} = contextPacket;
    contextPacket.packetHash = intent.contextHash = serviceBodyHash(contents);
    const run = {id:intent.runId,turnId,ownerId:intent.ownerId,conversationId:intent.conversationId,contextHash:intent.contextHash,goalHash,contextPacket,
      engineVersion:'UNIFIED_V1',purpose:'MAIN',status:'RUNNING',revision:1,workflowEpoch:1,writerGeneration:1,profileVersion:consent.profileVersion,
      termsVersion:consent.termsVersion,policyVersion,consentRevision:1,maxGenerates:6,reservedGenerates:1,usedGenerates:0,deadlineAt:deadline,payloadExpiresAt:deadline};
    const childFence = ['child-takeover','analyst-output'].includes(mode) ? {taskId:randomUUID(),revision:1,workflowEpoch:1,leaseToken:1} : undefined;
    if (mode === 'child-takeover') Object.assign(intent,{purpose:'ANALYSIS',taskClass:'KNOWLEDGE_SYNTHESIS',outputSchemaRef:'ai.analysis.result.v1'});
    const child = childFence ? {...childFence,id:childFence.taskId,purpose:'ANALYSIS',status:'RUNNING',parentRunId:run.id,
      ownerId:run.ownerId,conversationId:run.conversationId,parentEpoch:run.workflowEpoch,contextHash:run.contextHash,profileVersion:run.profileVersion,
      writerGeneration:1,deadlineAt:deadline,payloadExpiresAt:deadline,leaseUntil:deadline} : undefined;
    const step = {run,child,requestHash:serviceBodyHash(intent),providerRequestId:intent.requestId,generateCount:1,status:'RESERVED',providerAttemptId:null};
    const {prisma,requests,attempts} = memoryPrisma();
    prisma.aiRunStepReservation = {findUnique:async () => step,updateMany:async ({data}:any) => {
      Object.assign(step,data); return {count:1};
    }};
    prisma.learningCompanionConversation = {findUnique:async () => ({...run,status:'ACTIVE'})};
    if (mode === 'lost-fence') {
      let interrupted = false;
      prisma.$transaction.mockImplementation(async (op:any) => {
        const value = await op(prisma);
        if (step.status === 'SENT' && !interrupted) { interrupted = true; throw Error('commit acknowledgement lost'); }
        return value;
      });
    }
    const registry = new AiProviderRegistry();
    vi.spyOn(registry,'getUnifiedCandidates').mockReturnValue(profiles);
    let sends = 0;
    let sentWire: string | undefined;
    let sourceActive = true;
    const generate = vi.fn(async (selected: ProviderProfile,wire: string,_deadline: number,_signal: unknown,beforeSend: () => Promise<void>) => {
      if (mode === 'not-sent' && selected.canonicalRoute!.slot === 'PRIMARY') {
        throw new OpenAiCompatibleProviderError('GENERATE','REQUEST_LIMIT_EXCEEDED',undefined,'NOT_SENT');
      }
      if (mode === 'stale-before-send') run.revision++;
      if (mode === 'tampered-packet') contextPacket.goal = 'Different unreviewed material';
      if (mode === 'child-takeover' && child) child.leaseToken++;
      if (mode === 'revoked') sourceActive = false;
      await beforeSend();
      sends++;
      sentWire = wire;
      expect(step.status).toBe('SENT');
      if (mode === 'unknown') throw new OpenAiCompatibleProviderError('GENERATE','TRANSPORT_FAILURE',undefined,'UNKNOWN');
      if(mode==='native-invalid-tool') return {body:{model:selected.model,choices:[{finish_reason:'tool_calls',message:{content:null,tool_calls:[]}}],
        usage:{prompt_tokens:20,completion_tokens:12,total_tokens:32,cost:'0.0001'}},responseHash:'d'.repeat(64)};
      return {body:{model:selected.model,choices:[{finish_reason:'stop',message:{content:mode === 'analyst-output'
        ? '{"schemaVersion":3,"title":"Analysis","summary":"Summary","body":"Body","sourceRefIds":[],"limitations":[]}'
        : '{"schemaVersion":1,"kind":"ANSWER","text":"Sorted","sourceRefIds":[]}'}}],
        usage:{prompt_tokens:20,...(mode === 'missing-count' ? {} : {completion_tokens:12}),...(mode === 'invalid-total' ? {total_tokens:1} : {}),
          ...(['missing-cost','managed-cost'].includes(mode) ? {} : {cost:'0.0001'})}},responseHash:'c'.repeat(64)};
    });
    const cpm = new AiCapabilityService(prisma,registry,() => now,undefined,undefined,undefined,{generate} as never);
    vi.spyOn(cpm as any,'isCacheAvailable').mockReturnValue(true);
    if (mode === 'analyst-output') {
      const consentProfile = await cpm.getUnifiedConsentProfile('KNOWLEDGE_SYNTHESIS');
      Object.assign(intent, { consent: { ...consent, profileVersion: consentProfile.profileVersion,
        termsVersion: consentProfile.termsVersion, routeSet: consentProfile.routeSet } });
      Object.assign(run, { profileVersion: consentProfile.profileVersion, termsVersion: consentProfile.termsVersion });
      Object.assign(contextPacket, { profileVersion: consentProfile.profileVersion, termsVersion: consentProfile.termsVersion });
      const { packetHash: _old, ...updated } = contextPacket;
      contextPacket.packetHash = run.contextHash = intent.contextHash = serviceBodyHash(updated);
      if (child) Object.assign(child, { profileVersion: consentProfile.profileVersion, contextHash: intent.contextHash });
      Object.assign(step, { requestHash: serviceBodyHash(intent) });
    }
    if (mode === 'scoped-context-mismatch') {
      await expect(cpm.submitUnifiedInference('ai-service',intent,['ai:companion:use'])).rejects.toMatchObject({code:'FORBIDDEN'});
      expect(sends).toBe(0);
      return;
    }
    if (mode === 'scoped-context-current') {
      const consentProfile = await cpm.getUnifiedConsentProfile({taskClass:intent.taskClass,inputTokens:100,maxOutputTokens:128,deadlineAt:intent.deadlineAt,
        wireBytes:1000,structuredOutput:'JSON_OBJECT',tools:false,streaming:false});
      Object.assign(intent, { consent: { ...consent, profileVersion: consentProfile.profileVersion,
        termsVersion: consentProfile.termsVersion, routeSet: consentProfile.routeSet } });
      Object.assign(run, { profileVersion: consentProfile.profileVersion, termsVersion: consentProfile.termsVersion });
      Object.assign(contextPacket, { profileVersion: consentProfile.profileVersion, termsVersion: consentProfile.termsVersion,
        dataClass: 'OWNER_SCOPED_READ' });
      const { packetHash: _old, ...updated } = contextPacket;
      contextPacket.packetHash = run.contextHash = intent.contextHash = serviceBodyHash(updated);
      Object.assign(step, { requestHash: serviceBodyHash(intent), providerRequestId: intent.requestId });
    }
    if (mode === 'alternate-consent') {
      const consentProfile = await cpm.getUnifiedConsentProfile({taskClass:intent.taskClass,inputTokens:100,maxOutputTokens:128,deadlineAt:intent.deadlineAt,
        wireBytes:1000,structuredOutput:'JSON_OBJECT',tools:false,streaming:false});
      expect(consentProfile.routeSet.approvedRoutes).toEqual(expect.arrayContaining([
        expect.objectContaining({slot:'PRIMARY',providerId:'alpha',modelId:'alpha-model',purposes:['MAIN','STUDY','ANALYSIS'],dataClasses:['GENERAL']}),
        expect.objectContaining({slot:'SECONDARY',providerId:'beta',modelId:'beta-model',purposes:['MAIN','STUDY','ANALYSIS'],dataClasses:['GENERAL']}),
      ]));
      expect(consentProfile.routeSet.routeSetVersion).toBe(consentProfile.profileVersion);
      expect(consentProfile.profileVersion).toMatch(/^processing-v1\.[a-f0-9]{32}$/u);
      await expect(cpm.submitUnifiedInference('ai-service',intent,['ai:companion:use'])).resolves.toMatchObject({status:'SETTLED'});
      expect(JSON.parse(sentWire!).max_tokens).toBe(64);
      expect(attempts[0]?.reservedOutputTokens).toBe(64);
      expect(requests[0]?.routingSnapshot.resolvedRoute.slot).toBe('PRIMARY');
      expect(sends).toBe(1);
      const secondConsent = {...consent,profileVersion:consentProfile.profileVersion,termsVersion:consentProfile.termsVersion,
        routeSet:consentProfile.routeSet};
      await expect(cpm.assertUnifiedConsentCurrent(secondConsent,intent.taskClass)).resolves.toMatchObject({routeSet:consentProfile.routeSet});
      const tamperedRouteSet = {...secondConsent,routeSet:{...consentProfile.routeSet,approvedRoutes:consentProfile.routeSet.approvedRoutes.map((route,index) =>
        index === 1 ? {...route,termsVersion:'stale-terms'} : route)}};
      await expect(cpm.assertUnifiedConsentCurrent(tamperedRouteSet,intent.taskClass)).rejects.toMatchObject({code:'CONSENT_STALE'});
      Object.assign(intent,{consent:secondConsent,requestId:randomUUID()});
      contextPacket.profileVersion = run.profileVersion = secondConsent.profileVersion;
      contextPacket.termsVersion = run.termsVersion = secondConsent.termsVersion;
      const {packetHash: _old, ...updated} = contextPacket;
      contextPacket.packetHash = run.contextHash = intent.contextHash = serviceBodyHash(updated);
      Object.assign(step,{requestHash:serviceBodyHash(intent),providerRequestId:intent.requestId,status:'RESERVED',providerAttemptId:null});
      let candidateLookups = 0;
      vi.mocked(registry.getUnifiedCandidates).mockImplementation(() =>
        ++candidateLookups === 6 ? [profiles[1]!] : profiles);
      await expect(cpm.submitUnifiedInference('ai-service',intent,['ai:companion:use'])).resolves.toMatchObject({status:'SETTLED'});
      expect(requests[1]?.routingSnapshot.resolvedRoute.slot).toBe('SECONDARY');
      expect(sends).toBe(2);
      return;
    }
    let sourceRevalidationCalls = 0;
    if (['public-current','external-only','revoked','actor-passage'].includes(mode)) cpm.registerUnifiedSourceRevalidation(async (packet, _signal, profileId) => {
      sourceRevalidationCalls++;
      expect(step.status).toBe('RESERVED');
      expect(packet.packetHash).toBe(run.contextHash);
      expect(profiles.map(candidate => candidate.canonicalRoute!.profileId)).toContain(profileId);
      if (!sourceActive) throw Error('removed from source');
      return packet;
    });
    if (['public-current','revoked','actor-passage','profile-not-approved'].includes(mode)) {
      const exportProfileIds = mode === 'profile-not-approved' ? ['unapproved-profile']
        : [...new Set(profiles.map(candidate => candidate.canonicalRoute!.profileId))];
      vi.stubEnv('NEXEDU_KNOWLEDGE_EXPORT_POLICY_JSON', JSON.stringify({ version: 1, approvalId: 'test', approvalRef: 'test',
        purposes: ['MAIN'], profileIds: exportProfileIds, validFrom: new Date(now - 60_000).toISOString(),
        validUntil: new Date(now + 60_000).toISOString(), sources: [{ sourceId: 'test', metadataHash: 'a'.repeat(64),
          allowedFields: ['summary'] }] }));
      if (mode === 'public-current') expect(isApprovedKnowledgeExportProfile(profile.canonicalRoute!.profileId, 'MAIN')).toBe(true);
    }
    if (mode === 'actor-passage') {
      await expect(cpm.submitUnifiedInference('ai-service',intent,['ai:companion:use'])).rejects.toMatchObject({code:'FORBIDDEN'});
      expect(sends).toBe(0);
      return;
    }
    const view = await cpm.submitUnifiedInference('ai-service',intent,['ai:companion:use'],undefined,childFence);
    if (mode === 'external-only') {
      expect(view.status).toBe('SETTLED');
      expect(sourceRevalidationCalls).toBe(1);
      expect(sends).toBe(1);
      return;
    }
    if (mode === 'analyst-output') {
      expect(view.status).toBe('SETTLED');
      expect(JSON.parse(sentWire!).max_tokens).toBe(32_000);
      expect(attempts[0]?.reservedOutputTokens).toBe(32_000);
      expect(requests[0]?.model).toBe('beta-model');
      expect(requests[0]?.routingSnapshot.resolvedRoute.slot).toBe('SECONDARY');
      return;
    }
    if (mode === 'revoked' || mode === 'profile-not-approved' || mode === 'missing-validator') {
      expect(view.status).toBe('FAILED');
      expect(sends).toBe(0);
      return;
    }
    if(mode==='native-invalid-tool') {
      expect(view.status).toBe('FAILED');
      expect(view.result).toBeUndefined();
      expect(sends).toBe(1);
      expect(attempts[0]?.dispatchState).toBe('SETTLED');
      return;
    }
    if (mode === 'invalid-total' || mode === 'missing-count') {
      expect(attempts[0]).toMatchObject({dispatchState:'UNKNOWN',observedInputTokens:null,observedOutputTokens:null,observedUsdMicros:100n});
      const second = {...intent,requestId:randomUUID(),logicalStepId:'followup'};
      Object.assign(step,{requestHash:serviceBodyHash(second),providerRequestId:second.requestId,status:'RESERVED',providerAttemptId:null});
      await expect(cpm.submitUnifiedInference('ai-service',second,['ai:companion:use'])).rejects.toBeDefined();
      expect(sends).toBe(1);
      return;
    }
    const success = ['settled','not-sent','managed-cost','public-current','scoped-context-current'].includes(mode);
    expect(view.status).toBe(success ? 'SETTLED' : ['stale-before-send','tampered-packet','child-takeover'].includes(mode) ? 'FAILED' : 'UNKNOWN');
    expect(sends).toBe(['stale-before-send','lost-fence','tampered-packet','child-takeover'].includes(mode) ? 0 : 1);
    if (mode === 'scoped-context-current') {
      expect(intent.dataClass).toBe('OWNER_SCOPED_READ');
      expect(requests[0]?.inputHash).toBe(serviceBodyHash(intent));
      expect(requests[0]?.routingSnapshot.resolvedRoute.dataClasses).toContain('OWNER_SCOPED_READ');
    }
    if (mode === 'managed-cost') {
      expect(attempts[0]?.observedUsdMicros).toBeNull();
      expect((await cpm.getUsageProjection('ai-service',intent.requestId)).accountingCertainty).toBe('UNREPORTED_NONZERO_POSSIBLE');
    }
    expect(requests[0]?.routingSnapshot).toMatchObject({resolvedRoute:{slot:'PRIMARY',accountPoolId:'common-account'},runId:intent.runId});
    expect(JSON.stringify(requests[0]?.routingSnapshot)).not.toContain('only-a-test');
    if (mode === 'not-sent') {
      expect(attempts.map(a => a.dispatchState)).toEqual(['NOT_SENT','SETTLED']);
      expect(requests[1]?.routingSnapshot).toMatchObject({fallbackRootRequestId:intent.requestId,resolvedRoute:{slot:'SECONDARY'}});
    }
    if (mode === 'unknown' || mode === 'missing-cost') expect(attempts[0]?.dispatchState).toBe('UNKNOWN');
    if (mode === 'lost-fence') expect(attempts).toHaveLength(1);
    if (!['stale-before-send','lost-fence','tampered-packet','child-takeover'].includes(mode)) {
      await cpm.submitUnifiedInference('ai-service',intent,['ai:companion:use']);
      expect(sends).toBe(1);
    }
  });
});

describe('Vibi qualification dispatch', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('refuses a serving request even when a Vibi key exists', async () => {
    vi.stubEnv('VIBI_API_KEY', 'fixture-only');
    const { prisma } = memoryPrisma();
    const service = new AiCapabilityService(prisma, new AiProviderRegistry());
    await expect(service.submitVibiQualificationCase(request(), 'deepseek-v4-flash')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(prisma.aiProviderRequest.create).not.toHaveBeenCalled();
  });

  it('reserves paid capacity and journals estimated usage for the bound synthetic request', async () => {
    const now = Date.now();
    const model = 'deepseek-v4-flash';
    const termsVersion = 'vibi-synthetic-v1';
    const caseInput = { prompt: input.prompt, schema: { type: 'object', properties: { title: { type: 'string' } },
      required: ['title'], additionalProperties: false } };
    const body: AiCapabilityRequest = { ...request(), resource: undefined,
      provenance: { source: 'SYSTEM', actorId: 'vibi-test' },
      consent: { accepted: true, profileVersion: 'vibi-qualification-v1', termsVersion },
      input: caseInput, inputHash: serviceBodyHash(caseInput),
      deadlineAt: new Date(now + 40_000).toISOString() };
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('AI_QUALIFICATION_MODE', 'VIBI');
    vi.stubEnv('AI_PROCESS_ROLE', 'api');
    vi.stubEnv('AI_PROVIDER_DISPATCH_ENABLED', 'true');
    vi.stubEnv('VIBI_API_KEY', 'fixture-only');
    vi.stubEnv('NEXEDU_VIBI_PROFILE_JSON', JSON.stringify({ accountAlias: 'vibi-dev', termsVersion,
      rpm: 5, tpm: 5000, rpd: 10, tpd: 50_000,
      models: { [model]: { contextTokens: 8192, maxOutputTokens: 2048,
        inputMicrosPerMillion: 1_000_000, outputMicrosPerMillion: 2_000_000, cachedInputMicrosPerMillion: 100_000 } },
    }));
    vi.stubEnv('NEXEDU_VIBI_QUALIFICATION_JSON', JSON.stringify({ version: 1, grantId: randomUUID(), actorId: 'vibi-test',
      accountAlias: 'vibi-dev', startsAt: new Date(now).toISOString(), expiresAt: new Date(now + 60_000).toISOString(),
      termsVersion, dataClass: 'SYNTHETIC_PUBLIC',
      maxInputTokensPerCall: 4000, maxOutputTokensPerCall: 256, maxUsdMicros: 10_000, maxPhysicalCalls: 1,
      cases: [{ requestId: body.requestId, requestHash: serviceBodyHash(body), model }],
    }));
    const { prisma, attempts, usage } = memoryPrisma();
    const priorUsage = { scopeKey: 'global:vibi-credit-v1', day: new Date(new Date(now).toISOString().slice(0, 10)),
      reservedUsdMicros: 12_000n, actualUsdMicros: 400n };
    usage.push(priorUsage);
    const generate = vi.fn(async (_profile, _body, _deadline, _signal, beforeFetch) => {
      await beforeFetch();
      expect(usage.some(row => row !== priorUsage && row.reservedUsdMicros > 100n)).toBe(true);
      return { body: { id: 'vibi-case-1', model, choices: [{ finish_reason: 'stop', message: { content: '{"title":"SQL joins"}' } }],
        usage: { prompt_tokens: 100, completion_tokens: 35, prompt_tokens_details: { cached_tokens: 20 },
          completion_tokens_details: { reasoning_tokens: 5 } } }, responseHash: 'a'.repeat(64) };
    });
    const service = new AiCapabilityService(prisma, new AiProviderRegistry(), () => now, undefined, undefined, undefined, { generate } as never);
    vi.spyOn(service as any, 'isCacheAvailable').mockReturnValue(true);

    await expect(service.submitVibiQualificationCase(body, model)).resolves.toMatchObject({ status: 'SETTLED',
      usage: { inputTokens: 100, outputTokens: 35, cachedTokens: 20, reasoningTokens: 5 } });
    expect(attempts[0]).toMatchObject({ dispatchState: 'SETTLED', observedUsdMicros: 152n });
    expect(priorUsage).toMatchObject({ reservedUsdMicros: 12_000n, actualUsdMicros: 400n });
    await expect(service.getUsageProjection('ai-vibi-qualification', body.requestId)).resolves.toMatchObject({
      reservedUsdMicros: '0', actualUsdMicros: '152', costBasis: 'ESTIMATED', cachedTokens: 20, reasoningTokens: 5,
    });
    await expect(service.submitVibiQualificationCase(body, model)).rejects.toBeDefined();
    expect(generate).toHaveBeenCalledTimes(1);
  });
});

function companionReadRequest(): AiCapabilityRequest {
  const requestId = randomUUID();
  const turnId = randomUUID();
  const conversationId = randomUUID();
  const actorId = 'learner-1';
  const input = {
    version: 1 as const,
    phase: 'REFINE' as const,
    generation: { approvedProfile: { id: 'companion', version: 'profile-v1' }, query: 'Which roadmap has Docker?',
      messages: [], passages: [], retrievalReason: 'NO_MATCH' as const },
    displayedRefs: [], allowedTools: ['search_owned_roadmaps' as const],
    observations: [{ callId: randomUUID(), capability: 'search_owned_roadmaps' as const, version: 1 as const,
      argsHash: 'a'.repeat(64), page: { version: 1 as const, status: 'NO_MATCH' as const, data: [], omissions: [], complete: true as const,
        provenance: { owner: 'LEARNING' as const, entityRefs: [], revisionOrFingerprint: 1,
          fetchedAt: new Date().toISOString(), exportDisposition: 'OWNER_SCOPED_READ' as const } } }],
  };
  return {
    requestId, purpose: 'companion-text',
    resource: { kind: 'COMPANION_TURN', id: turnId, revision: 1 },
    provenance: { source: 'SYSTEM', actorId, requestId, conversationId, turnId },
    inputHash: serviceBodyHash(input), inputSchema: 'companion.read.v1', dataPolicy: 'OWNER_SCOPED_READ',
    consent: { accepted: true, termsVersion: 'creator-metadata-gemini-free-v1', profileVersion: 'creator-metadata-gemini-free-v1' },
    input, options: { maxOutputTokens: 128 }, deadlineAt: new Date(Date.now() + 30_000).toISOString(),
  };
}

function operatorOwnedEditRequest(): AiCapabilityRequest {
  const requestId = randomUUID();
  const taskId = randomUUID();
  const planId = randomUUID();
  const ownerRef = `MY_ROADMAP:${planId}`;
  const input = { reviewedGoal: 'Remove the Docker placement', policyVersion: 'policy-v1', sourceRefs: [ownerRef],
    toolSchemas: [{ name: 'prepare_remove_placements' }, { name: 'ask_user' },
      { name: 'reply_to_user' }, { name: 'stop_operator' }],
    checkpoint: { skills: [], observations: [{ name: 'read_owned_roadmap', args: { planId, expectedRevision: 7 },
      observation: { status: 'data', sourceRefs: [ownerRef], truncated: false, data: { kind: 'OWNED_ROADMAP_EDIT_TARGET',
        planId, revision: 7, complete: true, omissions: 0, placements: [{ placementId: randomUUID(), itemId: randomUUID(),
          itemTitle: 'Docker', groupId: randomUUID(), groupTitle: 'Containers', order: 2 }] } } }] } };
  return { requestId, purpose: 'operator-decision', resource: { kind: 'OPERATOR_TASK', id: taskId, revision: 1 },
    provenance: { source: 'SYSTEM', actorId: 'learner-1', requestId, taskId }, inputHash: serviceBodyHash(input),
    inputSchema: 'operator.decision.v1', dataPolicy: 'OWNER_SCOPED_READ',
    consent: { accepted: true, termsVersion: 'terms-v1', profileVersion: 'profile-v1' }, input,
    options: { maxOutputTokens: 128 }, deadlineAt: new Date(Date.now() + 30_000).toISOString() };
}

function profile(projectId: string) {
  return { capability: 'creator-metadata', enabled: true, configured: true, provider: 'groq',
    model: 'openai/gpt-oss-120b', projectId, accountAlias: projectId, apiKey: `not-a-real-key-${projectId}`, endpoint: 'https://api.groq.com/openai/v1/chat/completions', routeVersion: 'route-test',
    freeTier: true,
    profileVersion: 'creator-metadata-gemini-free-v1', termsVersion: 'creator-metadata-gemini-free-v1',
    policyVersion: 'creator-metadata-gemini-free-v1', requiredScope: 'ai:metadata:generate', timeoutMs: 30_000,
    maxPromptBytes: 24_000, maxSchemaBytes: 16_000, maxInputTokens: 8_000, maxOutputTokens: 2_000,
    limits: { rpm: 15, tpm: 250_000, rpd: 500 }, pricing: { version: 'groq-free-tier-v1', inputMicrosPerMillion: 1_000n,
      outputMicrosPerMillion: 1_000n, requestMicros: 0n, actorDailyUsdMicros: 1_000_000n,
      projectDailyUsdMicros: 15_000_000n, globalDailyUsdMicros: 20_000_000n } };
}


function groqFixtureProfile() {
  return { ...profile('approved-alias'), capability: 'operator-decision', provider: 'groq',
    accountAlias: 'approved-alias', model: 'openai/gpt-oss-120b', endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    profileVersion: 'groq-free-v1@' + 'b'.repeat(32), termsVersion: 'groq-zdr-general-v1', disclosure: 'Groq disclosure.',
    pricing: { ...profile('approved-alias').pricing, version: 'groq-free-v1', requestMicros: 0n,
      inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n } };
}

describe('production DeepSeek serving gate', () => {
  const productionEnv = {
    NODE_ENV: 'production',
    AI_PROVIDER_DISPATCH_ENABLED: 'true',
    CACHE_REDIS_URL: 'redis://cache.example.invalid',
    DEEPSEEK_API_KEY: 'unit-only',
    DEEPSEEK_BASE_URL: 'https://gateway.example.invalid/v1',
    DEEPSEEK_MODEL: 'deepseek-v4-flash',
  };

  it('allows the current DeepSeek profile only with explicit production dispatch', () => {
    const policy = loadAiPolicy(productionEnv, true);

    expect(policy.capabilityCandidates['research-text'].map(({ provider }) => provider)).toEqual(['deepseek']);
    expect(policy.capabilityCandidates['research-text'][0]).toMatchObject({ provider: 'deepseek', enabled: true });
    expect(policy.canonicalRoutes).toBeUndefined();
  });

  it('keeps production provider dispatch disabled by default', () => {
    const { AI_PROVIDER_DISPATCH_ENABLED: _enabled, ...env } = productionEnv;

    expect(loadAiPolicy(env, true).capabilityCandidates['research-text'].map(({ provider }) => provider)).toEqual(['disabled']);
  });

  it('keeps a configured production profile disabled without active authority', () => {
    expect(loadAiPolicy(productionEnv, false).capabilityCandidates['research-text'][0])
      .toMatchObject({ provider: 'deepseek', configured: true, enabled: false });
  });

  it('refuses serving profiles during qualification mode', () => {
    expect(loadDeepSeekServingProfile(profile('account'), true, {
      ...productionEnv,
      AI_QUALIFICATION_MODE: 'LIVE',
    })).toBeUndefined();
  });
});

async function dispatchGroqFixture(service: AiCapabilityService, body: AiCapabilityRequest, profile: ProviderProfile, signal?: AbortSignal) {
  const authority = { generation: 1, state: 'ACTIVE' };
  const now = new Date();
  const created = await (service as any).createRequest('ai-service', body, serviceBodyHash(body), profile, authority, now, 'e'.repeat(64));
  return (service as any).dispatchOpenAiCompatible(created.request, body, profile,
    { kind: 'OPERATOR', countTokensBody: '{}', generationBody: '{}', maxOutputTokens: 128, inputEstimateTokens: 16 },
    authority, now.getTime() + 30_000, signal);
}

function routingCheckpoint(_candidates: Array<{ projectId: string; quotaBucketId: string }>) {
  return { version: 1, pools: {} };
}

describe('DeepSeek gateway snapshot portability', () => {
  const binding = { NODE_ENV: 'development', DEEPSEEK_API_KEY: 'gateway-a-test-key',
    DEEPSEEK_BASE_URL: 'https://gateway-a.example.net/v1', DEEPSEEK_MODEL: 'vendor-a/flash' };

  it('persists the logical model and gateway binding without credential material', async () => {
    const { service } = setup();
    const route = loadDeepSeekServingProfile(profile('account'), true, binding)!;
    const body = request();
    const created = await (service as any).createRequest('course-service', body, requestPayloadHash(body), route,
      { generation: 1, state: 'ACTIVE' }, new Date());
    expect(created.request.routingSnapshot).toMatchObject({ provider: 'deepseek', logicalModelId: 'deepseek-v4-flash',
      gatewayId: route.gatewayId, model: route.model, routeVersion: route.routeVersion });
    expect(JSON.stringify(created.request.routingSnapshot)).not.toContain(binding.DEEPSEEK_API_KEY);
  });

  it.each(['DEEPSEEK_BASE_URL', 'DEEPSEEK_API_KEY', 'DEEPSEEK_MODEL'] as const)(
    'rejects a reserved request rebound after changing %s without mutating its snapshot', async (key) => {
      const { service, prisma } = setup();
      const routeA = loadDeepSeekServingProfile(profile('account'), true, binding)!;
      const replacement = key === 'DEEPSEEK_BASE_URL' ? 'https://gateway-b.example.net/compatible/v1'
        : key === 'DEEPSEEK_MODEL' ? 'vendor-b/flash' : 'gateway-b-test-key';
      const routeB = loadDeepSeekServingProfile(profile('account'), true, { ...binding, [key]: replacement })!;
      const body = request();
      const created = await (service as any).createRequest('course-service', body, requestPayloadHash(body), routeA,
        { generation: 1, state: 'ACTIVE' }, new Date());
      const original = JSON.stringify(created.request.routingSnapshot);
      const attempt = await prisma.aiProviderAttempt.create({ data: { requestRowId: created.request.id,
        phase: 'GENERATE', dispatchState: 'RESERVED' } } as any);
      vi.spyOn(service as any, 'assertOpenAiCompatibleQuota').mockResolvedValue(undefined);
      await expect((service as any).markDispatched(created.request, attempt, 1, undefined, body, 128,
        { profile: routeB, pool: 'deepseek:account', reservedTokens: 128 })).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(attempt.dispatchState).toBe('RESERVED');
      expect(JSON.stringify(created.request.routingSnapshot)).toBe(original);
    });

  it('dispatches an unchanged binding while retaining compatibility with legacy snapshots', async () => {
    for (const legacy of [false, true]) {
      const { service, prisma } = setup();
      const route = loadDeepSeekServingProfile(profile('account'), true, binding)!;
      const body = request();
      const created = await (service as any).createRequest('course-service', body, requestPayloadHash(body), route,
        { generation: 1, state: 'ACTIVE' }, new Date());
      if (legacy) created.request.routingSnapshot = { provider: 'deepseek', model: route.model };
      const attempt = await prisma.aiProviderAttempt.create({ data: { requestRowId: created.request.id,
        phase: 'GENERATE', dispatchState: 'RESERVED' } } as any);
      vi.spyOn(service as any, 'assertOpenAiCompatibleQuota').mockResolvedValue(undefined);
      await expect((service as any).markDispatched(created.request, attempt, 1, undefined, body, 128,
        { profile: route, pool: 'deepseek:account', reservedTokens: 128 })).resolves.toBeUndefined();
      expect(attempt.dispatchState).toBe('DISPATCHING');
    }
  });

  it.each(['RUNNING', 'UNKNOWN'])('returns the original %s Research request before evaluating a replacement gateway', async (status) => {
    const { service, requests, attempts } = setup();
    const now = Date.now();
    const input = { topic: 'transaction atomicity' };
    const taskId = randomUUID();
    const requestId = randomUUID();
    const body = { requestId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
      provenance: { source: 'SYSTEM', actorId: 'owner', taskId, requestId },
      inputHash: serviceBodyHash(input), inputSchema: 'research.plan.v2', dataPolicy: 'GENERAL',
      consent: { accepted: true, profileVersion: 'old-gateway-profile', termsVersion: 'old-terms' }, input,
      options: { maxOutputTokens: 1_000 }, deadlineAt: new Date(now + 60_000).toISOString() };
    const original = { id: randomUUID(), callerService: 'ai-service', requestId: body.requestId, status,
      createdAt: new Date(now), deadlineAt: new Date(now + 60_000),
      inputHash: requestPayloadHash(body as any), provider: 'deepseek', model: 'old-upstream',
      routingSnapshot: { gatewayId: 'original-gateway' } };
    requests.push(original);
    attempts.push({ id: randomUUID(), requestRowId: original.id, dispatchState: 'UNKNOWN', reservationId: 'original-reservation' });
    const snapshot = JSON.stringify({ requests, attempts });
    vi.spyOn(service as any, 'assertCaller').mockImplementation(() => {});
    vi.spyOn(service as any, 'assertProvenance').mockImplementation(() => {});
    vi.spyOn(service as any, 'assertDataPolicy').mockImplementation(() => {});
    vi.spyOn(service as any, 'persistedCapabilityOwner').mockResolvedValue({ ownerId: 'owner', acceptedAt: new Date(now) });
    const evaluate = vi.spyOn(service, 'evaluateCapabilityRoutes').mockRejectedValue(new Error('Replacement gateway must not be evaluated'));
    await expect(service.submitResearchV2Step('ai-service', body, ['ai:research:use'], undefined,
      { taskId, workflowEpoch: 1, leaseToken: 1 })).resolves.toMatchObject({ kind: 'BLOCKED_UNKNOWN', requestId: body.requestId });
    expect(evaluate).not.toHaveBeenCalled();
    expect(JSON.stringify({ requests, attempts })).toBe(snapshot);
  });
});

function setup(overrides: { countTokens?: () => Promise<number>; generate?: () => Promise<any>; reserve?: () => Promise<any> } = {},
  qualificationBudget?: QualificationCallBudget, qualificationRuntime?: AiQualificationRuntimeConfig) {
  const store = memoryPrisma();
  const quota = { isAvailable: vi.fn(async () => true), selectProjectIndex: vi.fn(async () => 0),
    inspectCapacity: vi.fn(async () => ({ available: true as const })),
    reserveCall: vi.fn(overrides.reserve ?? (async () => ({ reserved: true }))), recordCooldown: vi.fn(async () => {}) };
  const wire = { countTokens: vi.fn(), generate: vi.fn() };
  const transport = {
    assertReady: vi.fn(),
    countTokens: vi.fn(async (...args: any[]) => {
      transport.assertReady(args[0], args[1], 'COUNT_TOKENS', args[2], args[3]);
      await args[4]?.();
      wire.countTokens();
      return overrides.countTokens ? overrides.countTokens() : 5;
    }),
    generate: vi.fn(async (...args: any[]) => {
      transport.assertReady(args[0], args[1], 'GENERATE', args[2], args[3]);
      await args[4]?.();
      wire.generate();
      return overrides.generate ? overrides.generate() : { body: { text: '{"title":"Intro"}' }, responseHash: 'a'.repeat(64) };
    }),
  };
  const profiles = {
    getCapabilityCandidates: vi.fn(() => [profile('project-test')]),
    getUnifiedCandidates: vi.fn(() => []),
    getAgentRoutingProfiles: vi.fn(() => []),
    getCapabilityProfile: vi.fn(() => profile('project-test')),
    prepare: vi.fn(() => ({ kind: 'TEXT', generationBody: '{}', countTokensBody: '{}', maxOutputTokens: 128, inputEstimateTokens: 5 })),
    extract: vi.fn(() => ({ result: { text: '{"title":"Intro"}', providerCalls: 1 }, usage: { inputTokens: 5, outputTokens: 3 }, responseHash: 'a'.repeat(64) })),
  };
  const providerAdapter = { prepare: profiles.prepare, extract: profiles.extract };
  const service = new AiCapabilityService(store.prisma, profiles as any, () => Date.now(),
    qualificationBudget, qualificationRuntime, providerAdapter as any, transport as any);
  vi.spyOn(service as any, 'isCacheAvailable').mockReturnValue(true);

  return { service, ...store, quota, transport, wire, profiles };
}

describe('Unified AI runtime route projection', () => {
  it('reports canonical slot identity and measured capacity without claiming upstream health', async () => {
    const { service, profiles } = setup();
    const canonical = loadAiPolicy(configured(), true, catalog).canonicalRoutes!;
    (profiles.getUnifiedCandidates as any).mockImplementation((taskClass: any) => canonical.candidates(taskClass));
    const inspectCapacity = vi.spyOn(service as any, 'inspectOpenAiCompatibleCapacity').mockResolvedValue({ ok: true });

    const slots = await service.getUnifiedRuntimeRoutes();

    expect(slots.map((slot) => slot.slot).sort()).toEqual(['PRIMARY', 'SECONDARY']);
    expect(slots).toEqual(expect.arrayContaining([
      expect.objectContaining({ slot: 'PRIMARY', configured: true, enabled: true, health: 'UNKNOWN', capacity: 'AVAILABLE' }),
      expect.objectContaining({ slot: 'SECONDARY', configured: true, enabled: true, health: 'UNKNOWN', capacity: 'AVAILABLE' }),
    ]));
    expect(inspectCapacity).toHaveBeenCalledTimes(2);
  });
});

function researchMarkerHarness(opts: {
  phase?: 'PLAN' | 'DECIDE' | 'SYNTH';
  provider?: 'gemini' | 'deepseek';
  maxOutputTokens?: number;
  inputHashMismatch?: boolean;
  sourcePolicyMismatch?: boolean;
  omitActiveInferenceEpoch?: boolean;
  journalCursorMismatch?: boolean;
  journalOrdinalMismatch?: boolean;
  omitJournalCursor?: boolean;
  omitJournalOrdinal?: boolean;
  omitJournalWorkflowEpoch?: boolean;
  intentDeadlineMismatch?: boolean;
  currentAttemptPhase?: 'COUNT_TOKENS' | 'GENERATE';
  currentReservedInputTokens?: number;
  priorSteps?: Array<{ phase: 'PLAN' | 'DECIDE'; stepOrdinal: number; inputTokens: number; outputTokens: number }>;
} = {}) {
  const nowMs = Date.now();
  const taskId = randomUUID();
  const ownerId = 'research-owner-1';
  const workflowEpoch = 1;
  const inferenceWorkflowEpoch = 1;
  const leaseToken = 4;
  const revision = 2;
  const sourcePolicyVersion = 'publisher-index-v1';
  const effectiveDeadlineAt = new Date(nowMs + 60_000).toISOString();
  const ownerHash = createHash('sha256').update(ownerId).digest('hex');
  const resourcePrefix = `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}`;
  const ownerResourceRef = `${resourcePrefix}:${revision}:actor-${ownerHash}`;
  const stepIntents: Record<string, any> = {};
  const attempts: Array<Record<string, any>> = [];
  const requestRows = new Map<string, Record<string, any>>();

  const addPriorStep = (step: NonNullable<typeof opts.priorSteps>[number]) => {
    const requestId = randomUUID();
    const inputHash = createHash('sha256').update(`prior:${step.phase}:${step.stepOrdinal}`).digest('hex');
    const intent = { requestId, phase: step.phase, providerKind: 'PRIMARY', taskWorkflowEpoch: workflowEpoch,
      inferenceWorkflowEpoch, stepOrdinal: step.stepOrdinal, resourceRevision: revision, asOf: effectiveDeadlineAt,
      effectiveDeadlineAt, inputHash, sourcePolicyVersion };
    stepIntents[`${step.phase}:${workflowEpoch}:${inferenceWorkflowEpoch}:${step.stepOrdinal}:PRIMARY`] = intent;
    const requestRowId = randomUUID();
    const priorRequestRow = { id: requestRowId, callerService: 'ai-service', requestId, capability: 'research-text',
      provider: 'deepseek', ownerResourceRef, inputHash, deadlineAt: new Date(effectiveDeadlineAt), dispatchGeneration: 1,
      status: 'SETTLED' };
    requestRows.set(requestRowId, priorRequestRow);
    attempts.push(
      { id: randomUUID(), attemptId: randomUUID(), requestRowId, phase: 'COUNT_TOKENS', dispatchState: 'SETTLED',
        reservedInputTokens: null, observedInputTokens: step.inputTokens, reservedOutputTokens: null, observedOutputTokens: 0,
        request: priorRequestRow },
      { id: randomUUID(), attemptId: randomUUID(), requestRowId, phase: 'GENERATE', dispatchState: 'SETTLED',
        reservedInputTokens: step.inputTokens, observedInputTokens: step.inputTokens,
        reservedOutputTokens: step.outputTokens, observedOutputTokens: step.outputTokens, request: priorRequestRow },
    );
  };
  for (const step of opts.priorSteps ?? []) addPriorStep(step);

  const phase = opts.phase ?? 'PLAN';
  const provider = opts.provider ?? 'deepseek';
  const maxOutputTokens = opts.maxOutputTokens ?? (phase === 'PLAN' ? RESEARCH_GRAPH_BOUNDS.planOutputTokens
    : phase === 'DECIDE' ? RESEARCH_GRAPH_BOUNDS.decideOutputTokens : RESEARCH_GRAPH_BOUNDS.synthOutputTokens);
  const stepOrdinal = phase === 'PLAN' ? 0 : phase === 'DECIDE' ? 1 : 2;
  const requestId = randomUUID();
  const inputHash = 'a'.repeat(64);
  const intent = { requestId, phase, providerKind: 'PRIMARY', taskWorkflowEpoch: workflowEpoch, inferenceWorkflowEpoch,
    stepOrdinal, resourceRevision: revision, asOf: effectiveDeadlineAt,
    effectiveDeadlineAt: opts.intentDeadlineMismatch ? new Date(nowMs + 50_000).toISOString() : effectiveDeadlineAt,
    inputHash: opts.inputHashMismatch ? 'f'.repeat(64) : inputHash,
    sourcePolicyVersion: opts.sourcePolicyMismatch ? 'publisher-index-v0' : sourcePolicyVersion };
  stepIntents[`${phase}:${workflowEpoch}:${inferenceWorkflowEpoch}:${stepOrdinal}:PRIMARY`] = intent;
  const journal = researchExecutionJournalV1Schema.parse({ version: 1, engine: 'LANGGRAPH_V1',
    executionSessionId: resolveCurrentResearchExecutionSessionId(1),
    boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
    cursor: opts.journalCursorMismatch ? phase === 'PLAN' ? 'DECIDE' : 'PLAN'
      : phase === 'SYNTH' ? 'SYNTHESIZE' : phase,
    logicalStepOrdinal: opts.journalOrdinalMismatch ? stepOrdinal + 1 : stepOrdinal,
    taskWorkflowEpoch: workflowEpoch,
    activeInferenceEpoch: inferenceWorkflowEpoch, stepIntents });
  const rawJournal: Record<string, any> = { ...journal };
  if (opts.omitActiveInferenceEpoch) delete rawJournal.activeInferenceEpoch;
  if (opts.omitJournalCursor) delete rawJournal.cursor;
  if (opts.omitJournalOrdinal) delete rawJournal.logicalStepOrdinal;
  if (opts.omitJournalWorkflowEpoch) delete rawJournal.taskWorkflowEpoch;
  const inputSchema = phase === 'PLAN' ? 'research.plan.v2' : phase === 'DECIDE' ? 'research.next-action.v1' : 'research.synthesize.v1';
  const request = { requestId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision },
    provenance: { source: 'SYSTEM', actorId: ownerId, taskId, requestId }, inputHash, inputSchema, dataPolicy: 'GENERAL',
    consent: { accepted: true, termsVersion: 'research-v1', profileVersion: 'research-v1' }, input: { goal: 'research' },
    options: { maxOutputTokens }, deadlineAt: effectiveDeadlineAt };
  const persistedInputHash = serviceBodyHash({ purpose: request.purpose, resource: request.resource, provenance: request.provenance,
    inputHash: request.inputHash, inputSchema: request.inputSchema, dataPolicy: request.dataPolicy, consent: request.consent,
    input: request.input, options: request.options });
  const currentRequestRowId = randomUUID();
  const requestRow = { id: currentRequestRowId, callerService: 'ai-service', requestId, capability: 'research-text',
    provider, ownerResourceRef, inputHash: persistedInputHash, deadlineAt: new Date(effectiveDeadlineAt), dispatchGeneration: 1,
    status: 'ADMITTED' };
  requestRows.set(currentRequestRowId, requestRow);
  const currentAttempt: Record<string, any> = { id: randomUUID(), attemptId: randomUUID(), requestRowId: currentRequestRowId,
    phase: opts.currentAttemptPhase ?? 'COUNT_TOKENS', dispatchState: 'RESERVED',
    reservedInputTokens: opts.currentReservedInputTokens ?? (opts.currentAttemptPhase === 'GENERATE' ? 100 : null),
    observedInputTokens: null, reservedOutputTokens: opts.currentAttemptPhase === 'GENERATE' ? maxOutputTokens : null,
    observedOutputTokens: null, request: requestRow };
  attempts.push(currentAttempt);
  if (opts.currentAttemptPhase === 'GENERATE') {
    attempts.push({ id: randomUUID(), attemptId: randomUUID(), requestRowId: currentRequestRowId,
      phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', reservedInputTokens: null, observedInputTokens: 100,
      reservedOutputTokens: null, observedOutputTokens: 0, request: requestRow });
  }
  const task = { id: taskId, ownerId, status: 'PLANNING', writerGeneration: 1, workflowEpoch,
    acceptedAt: new Date(nowMs - 1_000),
    leaseToken, leaseUntil: new Date(nowMs + 30_000), deadlineAt: new Date(nowMs + 120_000), sourcePolicyVersion,
    usageJournal: rawJournal };
  const prisma: any = {
    $transaction: vi.fn(async (operation: (tx: any) => unknown) => operation(prisma)),
    $queryRaw: vi.fn(async () => []),
    aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
    researchTask: { findUnique: vi.fn(async ({ where }: any) => where.id === taskId ? task : null) },
    aiProviderRequest: {
      findUnique: vi.fn(async ({ where }: any) => requestRows.get(where.id) ?? null),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const row = requestRows.get(where.id);
        if (!row || where.dispatchGeneration !== row.dispatchGeneration) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      }),
    },
    aiProviderAttempt: {
      findMany: vi.fn(async () => attempts),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const row = attempts.find((candidate) => candidate.id === where.id && candidate.dispatchState === where.dispatchState);
        if (!row) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      }),
    },
  };
  const fence = { taskId, workflowEpoch, leaseToken, inferenceWorkflowEpoch };
  const service = new AiCapabilityService(prisma as never, undefined, () => nowMs);
  const markDispatched = () => (service as any).markDispatched(requestRow, currentAttempt, 1,
    fence, request, maxOutputTokens);
  return { service, prisma, task, request, requestRow, currentAttempt, attempts, fence, markDispatched };
}

function makeBudgetResearchReportDocument() {
  const assertion = { assertionId: 'a1', text: 'The claim is an assumption.', goalIds: ['g1'],
    kind: 'ASSUMPTION', assumptionId: 'assumption-1', basis: 'INFERRED' };
  return { version: 1, language: 'en', title: 'Research', summary: 'An assumption.', summaryAssertionIds: ['a1'],
    disposition: 'REPORT', sections: [{ sectionId: 's1', title: 'Overview', goalIds: ['g1'], blocks: [
      { kind: 'PARAGRAPH', text: 'This is an assumption.', assertionIds: ['a1'] },
    ] }], assertions: [assertion], assumptions: ['assumption-1'], materialLimitations: [] };
}

function makeBudgetResearchBrief() {
  return { version: 1, objective: 'Research the application', audience: 'A product team', language: 'en',
    scope: 'Design and delivery options', exclusions: [], assumptions: [],
    deliverables: [{ deliverableId: 'd1', title: 'Research report' }],
    goals: [{ goalId: 'g1', question: 'How should the application be designed?', priority: 'CORE',
      answerCriteria: ['Describe a suitable design'], evidenceNeeds: [], deliverableIds: ['d1'] }],
    queryPlan: [{ queryId: 'q1', goalIds: ['g1'], query: 'application design', publisherFamilies: ['postgresql-docs'], purpose: 'implementation' }],
  };
}

function makeBudgetResearchGoalContext(brief = makeBudgetResearchBrief(), artifacts: any[] = [], evidence: any[] = [], draft?: any) {
  return selectResearchContextForGoals({
    brief,
    coverage: assessResearchGoalCoverage(brief as any, artifacts as any, evidence as any, draft),
    artifacts,
    evidence,
    maxInputTokens: 32_000,
  });
}

function researchV2BudgetHarness(opts: { phase?: 'PLAN' | 'DECIDE' | 'ANALYZE' | 'SYNTH'; stepCount?: number; maxOutputTokens?: number;
  inputSchema?: string; qualityBounds?: typeof RESEARCH_QUALITY_BOUNDS_V1 | typeof RESEARCH_QUALITY_BOUNDS_V2
    | typeof RESEARCH_QUALITY_BOUNDS_V3 | typeof RESEARCH_QUALITY_BOUNDS_V4;
  deadlineOffsetMs?: number; stepId?: string } = {}) {
  const now = new Date();
  const deadlineAt = new Date(now.getTime() + (opts.deadlineOffsetMs ?? 1_200_000));
  const taskId = randomUUID();
  const requestId = randomUUID();
  const ownerId = 'research-quality-bounds-owner';
  const ownerHash = createHash('sha256').update(ownerId).digest('hex');
  const ownerResourceRef = `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}:2:actor-${ownerHash}`;
  const phase = opts.phase ?? 'SYNTH';
  const qualityBounds = opts.qualityBounds ?? RESEARCH_QUALITY_BOUNDS_V1;
  const isFinalizationV1 = qualityBounds.boundsVersion === 'research-quality-bounds-v4';
  const stepId = opts.stepId ?? (opts.inputSchema === 'research.review.v1' ? 'report-review'
    : isFinalizationV1 && phase === 'SYNTH' ? 'report-synth' : `quality-${phase.toLowerCase()}-1`);
  const qualityBrief = makeBudgetResearchBrief();
  const reviewDocument = makeBudgetResearchReportDocument();
  const goalContext = makeBudgetResearchGoalContext(structuredClone(qualityBrief), [], [],
    opts.inputSchema === 'research.review.v1' ? reviewDocument : undefined);
  const reviewDocumentHash = serviceBodyHash(reviewDocument);
  const inputHash = 'a'.repeat(64);
  const intent = { requestId, stepId, phase, logicalRevision: 1, attemptOrdinal: 1, basisHash: 'b'.repeat(64),
    taskWorkflowEpoch: 1, resourceRevision: 2, asOf: now.toISOString(), effectiveDeadlineAt: deadlineAt.toISOString(),
    inputHash, sourcePolicyVersion: 'publisher-index-v1', qualityVersion: 1 as const,
    ...(isFinalizationV1 ? { contentVersion: 1 as const, finalizationVersion: 1 as const } : {}) };
  const steps = Object.fromEntries(Array.from({ length: opts.stepCount ?? 1 }, (_, index) => {
    const id = index === 0 ? stepId : `settled-step-${index}`;
    return [id, { stepId: id, phase: index === 0 ? phase : 'ANALYZE', status: index === 0 ? 'CLAIMED' : 'SETTLED',
      basisHash: 'b'.repeat(64), ...(index === 0 ? { currentIntent: intent } : {}) }];
  }));
  const usageJournal = researchExecutionJournalV2Schema.parse({ version: 2, engine: 'LANGGRAPH_V2',
    boundsVersion: qualityBounds.boundsVersion, qualityVersion: 1,
    quality: { bounds: qualityBounds, ...(isFinalizationV1 ? { contentVersion: 1, finalizationVersion: 1 } : {}) },
    taskWorkflowEpoch: 1, cursor: phase === 'SYNTH' ? 'SYNTHESIZE' : phase === 'ANALYZE' ? 'OBSERVE' : phase, logicalStepOrdinal: 0, asOf: now.toISOString(), steps });
  usageJournal.quality!.brief = structuredClone(qualityBrief) as any;
  if (opts.inputSchema === 'research.review.v1') usageJournal.quality!.drafts = [
    { stepId: 'report-synth', hash: reviewDocumentHash, score: 10, document: reviewDocument as any },
  ];
  const request = { requestId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
    provenance: { source: 'SYSTEM', actorId: ownerId, taskId, requestId }, inputHash,
    inputSchema: opts.inputSchema ?? (phase === 'PLAN' ? 'research.plan.v2' : phase === 'DECIDE' ? 'research.next-action.v1'
      : phase === 'ANALYZE' ? 'research.analyze.v2' : 'research.synthesize.v2'),
    dataPolicy: 'GENERAL', consent: { accepted: true, profileVersion: 'deepseek-v1', termsVersion: 'deepseek-terms' },
    input: { goal: 'Research the application', qualityVersion: 1,
      ...(isFinalizationV1 ? { contentVersion: 1, finalizationVersion: 1 } : {}),
      brief: structuredClone(qualityBrief), goalContext, artifacts: [], selectedExcerpts: [],
      ...(opts.inputSchema === 'research.review.v1' ? { draft: reviewDocument } : {}) },
    options: { maxOutputTokens: opts.maxOutputTokens ?? (opts.inputSchema === 'research.review.v1' ? qualityBounds.reviewOutputTokens
      : phase === 'SYNTH' ? 12_000 : phase === 'PLAN' ? qualityBounds.planOutputTokens : 3_000) },
    deadlineAt: deadlineAt.toISOString() } as AiCapabilityRequest;
  const requestRow = { id: randomUUID(), callerService: 'ai-service', requestId, capability: 'research-text', inputHash: '',
    ownerResourceRef, provider: 'deepseek', deadlineAt, routingSnapshot: null };
  requestRow.inputHash = requestPayloadHash(request);
  const currentAttempt = { id: randomUUID(), requestRowId: requestRow.id, phase: 'GENERATE', dispatchState: 'RESERVED',
    reservedInputTokens: 1_000, observedInputTokens: null, reservedOutputTokens: request.options.maxOutputTokens, observedOutputTokens: null };
  const tx = { aiProviderAttempt: { findMany: vi.fn(async () => [{ ...currentAttempt, request: requestRow }]) } };
  const task = { ownerId, sourcePolicyVersion: 'publisher-index-v1', workflowEpoch: 1, deadlineAt, usageJournal };
  const service = new AiCapabilityService({} as any);
  const providerProfile = { provider: 'deepseek', maxInputTokens: 96_000, maxOutputTokens: 12_000 } as ProviderProfile;
  return { service, tx, task, requestRow, currentAttempt, request, providerProfile, taskId };
}

function researchLiteDispatchHarness(options: {
  goal?: string;
  focusQuestions?: string[];
  publisherKeys?: string[];
  standalone?: boolean;
} = {}) {
  const now = new Date();
  const asOf = now.toISOString();
  const deadlineAt = new Date(now.getTime() + RESEARCH_QUALITY_BOUNDS_V6.hardDeadlineMs);
  const taskId = randomUUID();
  const requestId = randomUUID();
  const ownerId = 'research-lite-cpm-owner';
  const taskInput = {
    requestId: randomUUID(),
    goal: options.goal ?? 'Choose when to use Node.js AsyncLocalStorage',
    seeds: [],
    language: 'en' as const,
    consent: { accepted: true as const, profileVersion: 'deepseek-lite-v1', termsVersion: 'deepseek-lite-terms' },
  };
  const acceptedBrief = options.standalone
    ? buildStandaloneResearchLiteBrief(taskInput)
    : {
        version: 1 as const,
        packetHash: 'a'.repeat(64),
        goal: options.goal ?? 'Choose when to use Node.js AsyncLocalStorage',
        language: 'en' as const,
        focusQuestions: options.focusQuestions ?? ['When should an application use AsyncLocalStorage?'],
        constraints: [],
      };
  const packetHash = acceptedBrief.packetHash;
  const plan = buildResearchLitePlan(acceptedBrief, options.publisherKeys ?? ['nodejs-docs']);
  const evidence = { evidenceId: 'node-evidence-1', sourceKind: 'EXTERNAL', publisherKey: 'nodejs-docs',
    normalizedUrl: 'https://nodejs.org/api/async_context.html', title: 'Asynchronous context tracking',
    locator: 'AsyncLocalStorage', retrievedAt: asOf, contentHash: 'b'.repeat(64), rightsRef: 'NODEJS_MIT_DOC_LICENSE',
    excerpt: 'AsyncLocalStorage stores state across asynchronous operations.' };
  const sourceTargets = { [evidence.evidenceId]: [plan.brief!.targets![0]!.targetId] };
  const inputHash = 'c'.repeat(64);
  const request = {
    requestId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
    provenance: { source: 'SYSTEM', actorId: ownerId, taskId, requestId }, inputHash,
    inputSchema: 'research.synthesize.v2', dataPolicy: 'GENERAL',
    consent: { accepted: true, profileVersion: 'deepseek-lite-v1', termsVersion: 'deepseek-lite-terms' },
    input: { goal: acceptedBrief.goal, language: acceptedBrief.language, researchMode: 'TECH_DECISION', asOf,
      subQuestions: plan.subQuestions, artifacts: [], selectedExcerpts: [evidence], researchLiteBrief: acceptedBrief,
      sourceTargets, brief: plan.brief, qualityVersion: 1, contentVersion: 1, finalizationVersion: 3 },
    options: { maxOutputTokens: RESEARCH_QUALITY_BOUNDS_V6.synthOutputTokens }, deadlineAt: deadlineAt.toISOString(),
  } as AiCapabilityRequest;
  const ownerHash = createHash('sha256').update(ownerId).digest('hex');
  const ownerResourceRef = `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}:2:actor-${ownerHash}`;
  const requestRow = { id: randomUUID(), callerService: 'ai-service', requestId, capability: 'research-text', inputHash: '',
    ownerResourceRef, provider: 'deepseek', deadlineAt, routingSnapshot: null };
  requestRow.inputHash = requestPayloadHash(request);
  const intent = { requestId, stepId: 'report-synth', phase: 'SYNTH', logicalRevision: 1, attemptOrdinal: 1,
    basisHash: 'd'.repeat(64), taskWorkflowEpoch: 1, resourceRevision: 2, asOf,
    effectiveDeadlineAt: deadlineAt.toISOString(), inputHash, sourcePolicyVersion: 'publisher-index-v2', providerPin: 'deepseek',
    qualityVersion: 1, contentVersion: 1, finalizationVersion: 3 };
  const usageJournal = researchExecutionJournalV2Schema.parse({
    version: 2, engine: 'LANGGRAPH_V2', executionSessionId: resolveCurrentResearchExecutionSessionId(1),
    boundsVersion: RESEARCH_QUALITY_BOUNDS_V6.boundsVersion, qualityVersion: 1,
    quality: { bounds: RESEARCH_QUALITY_BOUNDS_V6, contentVersion: 1, finalizationVersion: 3,
      researchLiteBrief: acceptedBrief, brief: plan.brief, sourceTargets },
    taskWorkflowEpoch: 1, cursor: 'SYNTHESIZE', logicalStepOrdinal: 0, asOf, plan, evidenceRefs: [evidence],
    steps: { 'report-synth': { stepId: 'report-synth', phase: 'SYNTH', status: 'CLAIMED', basisHash: intent.basisHash,
      currentIntent: intent } },
  });
  const delegatedTaskInput = { goal: acceptedBrief.goal, language: acceptedBrief.language };
  const task = {
    id: taskId,
    ownerId,
    input: options.standalone ? taskInput : delegatedTaskInput,
    delegationId: options.standalone ? null : randomUUID(),
    status: 'SYNTHESIZING',
    writerGeneration: 1,
    workflowEpoch: 1,
    profileVersion: 'deepseek-lite-v1',
    termsVersion: 'deepseek-lite-terms',
    acceptedAt: new Date(now.getTime() - 1_000),
    leaseUntil: deadlineAt,
    workingExpiresAt: new Date(now.getTime() + 86_400_000),
    deadlineAt,
    sourcePolicyVersion: 'publisher-index-v2',
    usageJournal,
  };
  const contextPacket = { packetHash };
  const delegation = { packetHash, contextPacket, consent: { packetHash }, payloadExpiresAt: deadlineAt };
  const delegatedBinding = options.standalone
    ? undefined
    : {
        delegationId: task.delegationId!,
        packetHash,
        storedPacketHash: serviceBodyHash(contextPacket),
        inputHash: serviceBodyHash(delegatedTaskInput),
        acceptedBriefHash: serviceBodyHash(acceptedBrief),
      };
  const standaloneBinding = options.standalone
    ? {
        packetHash,
        inputHash: serviceBodyHash(taskInput),
        acceptedBriefHash: serviceBodyHash(acceptedBrief),
      }
    : undefined;
  const currentAttempt = { id: randomUUID(), requestRowId: requestRow.id, phase: 'GENERATE', dispatchState: 'RESERVED',
    reservedInputTokens: 3_049, observedInputTokens: null, reservedOutputTokens: RESEARCH_QUALITY_BOUNDS_V6.synthOutputTokens,
    observedOutputTokens: null };
  const tx = {
    $queryRaw: vi.fn(async () => []),
    aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE', capacityRevision: 1 })) },
    researchTask: { findUnique: vi.fn(async () => task) },
    researchDelegation: { findUnique: vi.fn(async () => delegation) },
    aiProviderAttempt: { findMany: vi.fn(async () => [{ ...currentAttempt, request: requestRow }]) },
  };
  const providerProfile = { provider: 'deepseek', maxInputTokens: 96_000, maxOutputTokens: 12_000 } as ProviderProfile;
  return { service: new AiCapabilityService({} as any), tx, task, requestRow, currentAttempt, request, providerProfile,
    taskId, delegatedBinding, standaloneBinding, now };
}

describe('central AI capability requests', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('blocks both Career operations during Career maintenance', async () => {
    const { prisma } = setup();
    const governance = { assertEnabled: vi.fn(async () => { throw { code: 'AI_FEATURE_DISABLED' }; }) };
    const service = new AiCapabilityService(prisma as any, undefined, undefined, undefined, undefined, undefined, undefined, governance as any);
    // governance injected at index 7
    for (const operation of ['ANALYSIS', 'ROADMAP_GENERATION']) {
      await expect((service as any).assertGovernanceEnabled('career-intelligence', operation))
        .rejects.toMatchObject({ code: 'AI_FEATURE_DISABLED' });
    }
    expect(governance.assertEnabled.mock.calls).toEqual([['career-intelligence'], ['career-intelligence']]);
  });

  it('lets an already-admitted request continue after its feature is paused', async () => {
    const governance = { assertEnabled: vi.fn(async () => { throw { code: 'AI_FEATURE_DISABLED' }; }) };
    const service = new AiCapabilityService({} as any, undefined, undefined, undefined, undefined, undefined, undefined, governance as any);
    const providerDispatch = vi.spyOn(service as any, 'dispatchOpenAiCompatible').mockResolvedValue({ status: 'SUCCEEDED' });

    await expect((service as any).dispatch({ id: 'admitted-row' },
      { purpose: 'career-intelligence', operation: 'ANALYSIS' }, { provider: 'deepseek' }, {}, {}, Date.now() + 10_000))
      .resolves.toMatchObject({ status: 'SUCCEEDED' });

    expect(governance.assertEnabled).not.toHaveBeenCalled();
    expect(providerDispatch).toHaveBeenCalledTimes(1);
  });

  it('returns the governance revision used to evaluate its routes', async () => {
    const profile = { provider: 'deepseek', configured: true, enabled: true, model: 'deepseek-v4-flash',
      routeVersion: 'route-v1', profileVersion: 'profile-v1', termsVersion: 'terms-v1', accountAlias: 'account-1' } as ProviderProfile;
    const registry = { getCapabilityCandidates: vi.fn(() => [profile]) };
    const prisma = { aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ state: 'ACTIVE' })) } };
    const governance = {
      read: vi.fn()
        .mockResolvedValueOnce({ revision: 7, config: { features: { 'learning-assistant': { enabled: true },
          'career-intelligence': { enabled: true }, 'creator-assistance': { enabled: true },
          'image-generation': { enabled: true }, transcription: { enabled: true } } } })
        .mockResolvedValueOnce({ revision: 8, config: { features: { 'learning-assistant': { enabled: false },
          'career-intelligence': { enabled: true }, 'creator-assistance': { enabled: true },
          'image-generation': { enabled: true }, transcription: { enabled: true } } } }),
    };
    const service = new AiCapabilityService(prisma as any, registry as any, undefined, undefined, undefined,
      undefined, undefined, governance as any);
    vi.spyOn(service as any, 'isCacheAvailable').mockReturnValue(false);

    const evaluation = await service.evaluateCapabilityRoutes('research-text');

    expect(governance.read).toHaveBeenCalledTimes(1);
    expect(evaluation.governanceRevision).toBe(7);
    expect(evaluation.routes.map(route => route.profile)).toEqual([profile]);
  });

  it('never links a cross-provider fallback after a SENT or UNKNOWN attempt', async () => {
    const prisma = { aiProviderAttempt: { findMany: vi.fn(async () => [{ attemptNumber: 1, phase: 'GENERATE',
      dispatchState: 'UNKNOWN', outcome: 'GENERATE_GROQ_TRANSIENT_SERVER_ERROR_HTTP_503|CERTAINTY=UNKNOWN' }]) } };
    const service = new AiCapabilityService(prisma as any) as any;
    await expect(service.isLinkedFailoverEligible('row', { status: 'UNKNOWN' })).resolves.toBe(false);
    await expect(service.isLinkedFailoverEligible('row', { status: 'FAILED' })).resolves.toBe(false);
    expect(prisma.aiProviderAttempt.findMany).toHaveBeenCalledTimes(1);
  });

  it('checks active account state for the persisted Research owner', async () => {
    const { service } = setup();
    const agentAccounts = { assertActive: vi.fn(async () => undefined) };
    (service as any).agentAccounts = agentAccounts;
    const request = { requestId: randomUUID(), purpose: 'research-text',
      provenance: { source: 'SYSTEM', actorId: 'submitted-actor', traceId: 'trace-1' } };
    vi.spyOn(service as any, 'persistedCapabilityOwner').mockResolvedValue({ ownerId: 'persisted-owner' });

    await expect((service as any).assertActorAccess(request, { provider: 'deepseek' })).resolves.toBeUndefined();
    expect(agentAccounts.assertActive).toHaveBeenCalledExactlyOnceWith({
      userId: 'persisted-owner', userRole: '', traceId: 'trace-1',
    });

    agentAccounts.assertActive.mockRejectedValueOnce(new Error('Inactive account'));
    await expect((service as any).assertActorAccess(request, { provider: 'deepseek' }))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('allows bounded database latency in reservation without extending the request deadline', async () => {
    const { service, prisma } = setup();
    const body = operatorOwnedEditRequest();
    const deadline = body.deadlineAt;
    const attempt = await prisma.aiProviderAttempt.create({ data: { attemptId: randomUUID(), dispatchState: 'NOT_SENT' } });
    await (service as any).reserveBudget({ capability: 'research-text' }, attempt,
      groqFixtureProfile() as ProviderProfile, body, 1, 100, 128);
    expect(prisma.$transaction.mock.calls[0]?.[1]).toMatchObject({ timeout: 15_000, maxWait: 2_000 });
    expect(body.deadlineAt).toBe(deadline);
  });

  it('keeps a failed budget reservation NOT_SENT and logs only sanitized error identity', async () => {
    const { service, attempts, transport } = setup();
    const privateError = Object.assign(new Error('private database connection details'), { code: 'P2028' });
    vi.spyOn(service as any, 'reserveBudget').mockRejectedValue(privateError);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      const result = await dispatchGroqFixture(service, operatorOwnedEditRequest(), groqFixtureProfile() as ProviderProfile);

      expect(result).toMatchObject({ status: 'FAILED', reason: 'UNAVAILABLE' });
      expect(attempts).toHaveLength(1);
      expect(attempts[0]).toMatchObject({ dispatchState: 'NOT_SENT', outcome: 'BUDGET_UNAVAILABLE' });
      expect(transport.generate).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledWith('[AiCapabilityService] Provider budget reservation unavailable', {
        requestId: result.requestId, provider: 'groq', errorName: 'Error', errorCode: 'P2028',
      });
      expect(JSON.stringify(warn.mock.calls)).not.toContain('private database connection details');
    } finally {
      warn.mockRestore();
    }
  });

  it('admits finite developmentSession for career-intelligence only for matching actor and facade provenance', async () => {
    const now = Date.now();
    const actorId = 'career-eval-actor';
    const devSpy = vi.spyOn(developmentSessionMod, 'developmentSession').mockReturnValue({
      startsAt: now - 60_000,
      expiresAt: now + 300_000,
      allows: vi.fn((id: string) => id === actorId),
      isStopped: () => false,
      withinWindow: () => true,
      isActive: () => true,
      hasRemainingBudget: () => true,
      definition: { id: randomUUID(), operational: undefined, expiresAt: new Date(now + 300_000).toISOString() },
    } as any);
    try {
      const { service, profiles } = setup();
      const groqCareer = { ...groqFixtureProfile(), capability: 'career-intelligence', requiredScope: 'ai:career:generate' };
      profiles.getCapabilityCandidates.mockReturnValue([groqCareer]);
      const body = {
        ...request(),
        purpose: 'career-intelligence' as const,
        resource: { kind: 'CAREER_PROFILE' as const, id: actorId },
        provenance: { source: 'LEARNING_FACADE' as const, actorId },
        consent: { accepted: true as const, profileVersion: groqCareer.profileVersion, termsVersion: groqCareer.termsVersion },
      };
      body.provenance = { ...body.provenance, requestId: body.requestId } as any;
      const prepared = await (service as any).prepareCapabilityPipeline('learning-service', body, ['ai:career:generate'], false);
      expect(prepared.profile?.provider).toBe('groq');

      const mismatchBody = {
        ...body,
        requestId: randomUUID(),
        resource: { kind: 'CAREER_PROFILE' as const, id: 'other-actor' },
        provenance: { source: 'LEARNING_FACADE' as const, actorId: 'other-actor' },
      };
      await expect((service as any).prepareCapabilityPipeline('learning-service', mismatchBody, ['ai:career:generate'], false))
        .rejects.toMatchObject({ code: 'FORBIDDEN' });
    } finally {
      devSpy.mockRestore();
    }
  });

  it.each([
    { scenario: 'valid response', state: 'SETTLED', expected: { kind: 'SETTLED', provider: 'deepseek' } },
    { scenario: 'invalid response with settled accounting', state: 'FAILED',
      expected: { kind: 'FAILED', reason: 'PROVIDER_RESPONSE_INVALID' } },
    { scenario: 'invalid response with uncertain accounting', state: 'UNKNOWN',
      expected: { kind: 'BLOCKED_UNKNOWN', reason: 'PROVIDER_OUTCOME_UNCERTAIN' } },
  ])('uses the consented DeepSeek primary before the Groq Research backup for $scenario', async ({ state, expected }) => {
    const { service, attempts } = setup();
    const now = Date.now();
    const actorId = 'research-owner-route';
    const taskId = randomUUID();
    const requestId = randomUUID();
    const input = { topic: 'Research a versioned feature' };
    const deepseek = { ...profile('deepseek-account'), capability: 'research-text', provider: 'deepseek',
      model: 'deepseek-v4-flash', logicalModelId: 'deepseek-v4-flash', gatewayId: 'deepseek-api',
      accountAlias: 'deepseek-account', endpoint: 'https://api.deepseek.com/chat/completions',
      eligibilityState: 'ENABLED', profileVersion: 'deepseek-research-v1', termsVersion: 'deepseek-terms-v1',
      maxOutputTokens: 4_000, timeoutMs: 60_000, limits: { rpm: 30, tpm: 8_000, rpd: 1_000 } };
    const groq = { ...groqFixtureProfile(), capability: 'research-text', profileVersion: 'groq-research-v1',
      termsVersion: 'groq-research-terms-v1' };
    const request = { requestId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
      provenance: { source: 'SYSTEM', actorId, taskId, requestId }, inputHash: serviceBodyHash(input), inputSchema: 'research.plan.v2',
      dataPolicy: 'GENERAL', consent: { accepted: true, profileVersion: deepseek.profileVersion, termsVersion: deepseek.termsVersion },
      backupConsent: { accepted: true, profileVersion: groq.profileVersion, termsVersion: groq.termsVersion }, input,
      options: { maxOutputTokens: 1_000 }, deadlineAt: new Date(now + 60_000).toISOString() };
    const row = { id: randomUUID(), requestId, result: null };
    vi.spyOn(service as any, 'assertCaller').mockImplementation(() => {});
    vi.spyOn(service as any, 'assertProvenance').mockImplementation(() => {});
    vi.spyOn(service as any, 'assertDataPolicy').mockImplementation(() => {});
    vi.spyOn(service as any, 'persistedCapabilityOwner').mockResolvedValue({
      ownerId: actorId,
      acceptedAt: new Date(now - 60_000),
      usageJournal: { version: 2, executionSessionId: resolveCurrentResearchExecutionSessionId(1) },
    });
    vi.spyOn(service as any, 'findRequest').mockResolvedValueOnce(null).mockResolvedValueOnce(row);
    vi.spyOn(service as any, 'authority').mockResolvedValue({ generation: 1, state: 'ACTIVE' });
    vi.spyOn(service as any, 'evaluateCapabilityRoutes').mockResolvedValue({ anyAvailable: true, routes: [
      { provider: 'deepseek', profile: deepseek, capacityState: 'AVAILABLE', reason: 'READY' },
      { provider: 'groq', profile: groq, capacityState: 'AVAILABLE', reason: 'READY' },
    ] });
    (service as any).providerAdapter = { prepare: vi.fn(() => ({ maxOutputTokens: 1_000, inputEstimateTokens: 100, generationBody: '{}' })) };
    (service as any).createRequest = vi.fn(async (...args: any[]) => ({ created: true, request: { ...row, provider: args[3].provider } }));
    const dispatch = vi.fn(async () => ({ status: state, requestId,
      ...(state !== 'SETTLED' ? { reason: 'PROVIDER_RESPONSE_INVALID' } : {}) }));
    (service as any).dispatch = dispatch;
    if (state !== 'SETTLED') {
      attempts.push({ requestRowId: row.id, phase: 'GENERATE',
        dispatchState: state === 'FAILED' ? 'SETTLED' : 'UNKNOWN', reservedUsdMicros: 0n, observedUsdMicros: null });
    }

    const result = await service.submitResearchV2Step('ai-service', request, ['ai:research:use'], undefined,
      { taskId, workflowEpoch: 1, leaseToken: 1 });

    expect(result).toMatchObject(expected);
    expect((service as any).createRequest.mock.calls[0]?.[3].provider).toBe('deepseek');
    expect(dispatch).toHaveBeenCalledOnce();
  });

  it('accepts a DeepSeek Research request that fits the model context window without an inherited TPM limit', async () => {
    const { service } = setup();
    const now = Date.now();
    const actorId = 'research-owner-context';
    const taskId = randomUUID();
    const requestId = randomUUID();
    const input = { topic: 'Research a bounded technical question' };
    const deepseek = { ...profile('deepseek-account'), capability: 'research-text', provider: 'deepseek',
      model: 'deepseek-v4-flash', logicalModelId: 'deepseek-v4-flash', gatewayId: 'deepseek-api',
      accountAlias: 'deepseek-account', endpoint: 'https://api.deepseek.com/chat/completions',
      eligibilityState: 'ENABLED', profileVersion: 'deepseek-research-v1', termsVersion: 'deepseek-terms-v1',
      maxInputTokens: 10_000, maxOutputTokens: 8_000, timeoutMs: 60_000, limits: null };
    const request = { requestId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
      provenance: { source: 'SYSTEM', actorId, taskId, requestId }, inputHash: serviceBodyHash(input), inputSchema: 'research.synthesize.v2',
      dataPolicy: 'GENERAL', consent: { accepted: true, profileVersion: deepseek.profileVersion, termsVersion: deepseek.termsVersion },
      input, options: { maxOutputTokens: 8_000 }, deadlineAt: new Date(now + 60_000).toISOString() };
    const row = { id: randomUUID(), requestId, result: null };
    vi.spyOn(service as any, 'assertCaller').mockImplementation(() => {});
    vi.spyOn(service as any, 'assertProvenance').mockImplementation(() => {});
    vi.spyOn(service as any, 'assertDataPolicy').mockImplementation(() => {});
    vi.spyOn(service as any, 'persistedCapabilityOwner').mockResolvedValue({
      ownerId: actorId,
      acceptedAt: new Date(now - 60_000),
      usageJournal: { version: 2, executionSessionId: resolveCurrentResearchExecutionSessionId(1) },
    });
    vi.spyOn(service as any, 'findRequest').mockResolvedValueOnce(null).mockResolvedValueOnce(row);
    vi.spyOn(service as any, 'authority').mockResolvedValue({ generation: 1, state: 'ACTIVE' });
    vi.spyOn(service as any, 'evaluateCapabilityRoutes').mockResolvedValue({ anyAvailable: true, routes: [
      { provider: 'deepseek', profile: deepseek, capacityState: 'AVAILABLE', reason: 'READY' },
    ] });
    (service as any).providerAdapter = { prepare: vi.fn(() => ({ maxOutputTokens: 8_000, inputEstimateTokens: 6_000, generationBody: '{}' })) };
    const createRequest = vi.fn(async (...args: any[]) => ({ created: true,
      request: { ...row, provider: args[3].provider } }));
    const dispatch = vi.fn(async () => ({ status: 'SETTLED', requestId }));
    (service as any).createRequest = createRequest;
    (service as any).dispatch = dispatch;

    await expect(service.submitResearchV2Step('ai-service', request, ['ai:research:use'], undefined,
      { taskId, workflowEpoch: 1, leaseToken: 1 })).resolves.toMatchObject({ kind: 'SETTLED', provider: 'deepseek' });
    expect(createRequest).toHaveBeenCalledOnce();
    expect(dispatch).toHaveBeenCalledOnce();
  });

  it.each([
    { kind: 'request-count', limits: { rpm: 30, tpm: 8_000, rpd: 1 }, tokensPerDay: 100_000 },
    { kind: 'token-count', limits: { rpm: 30, tpm: 8_000, rpd: 100 }, tokensPerDay: 1 },
  ])('enforces serving Groq daily $kind limits on the shared provider pool', async ({ kind, limits, tokensPerDay }) => {
    const { service, prisma, attempts } = setup();
    const profile = { ...groqFixtureProfile(), limits, tokensPerDay };
    const pool = (service as any).providerAccountPool(profile);
    attempts.push({ requestRowId: randomUUID(), quotaPool: pool, phase: 'GENERATE', dispatchState: 'SETTLED',
      createdAt: new Date(Date.now() - 1_000), settledAt: new Date(Date.now() - 500), deadlineAt: new Date(Date.now() + 60_000),
      observedInputTokens: 20, observedOutputTokens: 20, reservedInputTokens: 10, reservedOutputTokens: 10,
      outcome: 'SETTLED' });

    await expect((service as any).inspectOpenAiCompatibleCapacity(prisma, profile, pool, 100)).resolves.toMatchObject({
      ok: false, kind: 'WAIT_CAPACITY', dimension: kind === 'request-count' ? 'RPD' : 'TPD',
    });
  });

  it('counts attempts across provider and model labels that share the same canonical account alias', async () => {
    const { service, prisma, attempts, requests } = setup();
    const groq = { ...groqFixtureProfile(), limits: { rpm: 30, tpm: 8_000, rpd: 1 } };
    const compatible = { ...groq, provider: 'openai-compatible' as const, model: 'vendor/alternate-model',
      endpoint: 'https://gateway.example.net/v1/chat/completions' } as ProviderProfile;
    const sharedPool = (service as any).providerAccountPool(groq);
    const requestRowId = randomUUID();
    requests.push({ id: requestRowId, provider: 'groq', projectId: groq.accountAlias });
    const legacyGroqPool = createHash('sha256').update(`groq:${groq.accountAlias}:${groq.model}`).digest('hex');
    attempts.push({ requestRowId, quotaPool: legacyGroqPool, phase: 'GENERATE', dispatchState: 'SETTLED',
      createdAt: new Date(Date.now() - 1_000), settledAt: new Date(Date.now() - 500), deadlineAt: new Date(Date.now() + 60_000),
      observedInputTokens: 20, observedOutputTokens: 20, reservedInputTokens: 10, reservedOutputTokens: 10,
      outcome: 'SETTLED' });

    const compatiblePool = (service as any).providerAccountPool(compatible);
    expect(compatiblePool).toBe(sharedPool);
    await expect((service as any).inspectOpenAiCompatibleCapacity(prisma, compatible, compatiblePool, 1)).resolves.toMatchObject({
      ok: false, kind: 'WAIT_CAPACITY', dimension: 'RPD',
    });
    const capacityQueries = [
      ...prisma.aiProviderAttempt.findFirst.mock.calls,
      ...prisma.aiProviderAttempt.findMany.mock.calls,
    ];
    expect(capacityQueries.every(([query]: [any]) => !JSON.stringify(query.where).includes('"provider"'))).toBe(true);
    for (const [query] of prisma.aiProviderAttempt.findMany.mock.calls) {
      expect(query.where.OR).toEqual(expect.arrayContaining([{ request: { projectId: groq.accountAlias } }]));
    }
  });

  it('blocks an unlimited DeepSeek profile when its shared account has an accounting anomaly', async () => {
    const { service, prisma } = setup();
    const profile = { ...groqFixtureProfile(), provider: 'deepseek' as const, eligibilityState: 'ENABLED' as const,
      accountAlias: 'shared-deepseek', projectId: 'shared-deepseek', limits: null, tokensPerDay: undefined } as ProviderProfile;
    const pool = (service as any).providerAccountPool(profile);
    prisma.aiProviderAttempt.findFirst.mockResolvedValueOnce({ id: 'malformed-cost-anomaly' });

    await expect((service as any).inspectOpenAiCompatibleCapacity(prisma, profile, pool, 1)).resolves.toMatchObject({
      ok: false, kind: 'UNAVAILABLE', reason: 'COST_ANOMALY',
    });
    expect(prisma.aiProviderAttempt.findFirst).toHaveBeenCalledOnce();
  });

  it('retains DeepSeek and Vibi attempts in capacity history after canonicalizing the account pool', async () => {
    const { service, prisma, attempts, requests } = setup();
    const accountAlias = 'shared-upstream-account';
    const compatible = { ...profile(accountAlias), provider: 'openai-compatible', accountAlias,
      model: 'vendor/alternate-model', limits: { rpm: 30, tpm: 8_000, rpd: 3 } } as ProviderProfile;
    for (const [provider, legacyPool] of [
      ['deepseek', 'deepseek:shared-upstream-account'],
      ['vibi', 'vibi:shared-upstream-account'],
    ]) {
      const requestRowId = randomUUID();
      requests.push({ id: requestRowId, provider, projectId: accountAlias });
      attempts.push({ requestRowId, quotaPool: createHash('sha256').update(legacyPool).digest('hex'), phase: 'GENERATE',
        dispatchState: 'SETTLED', createdAt: new Date(Date.now() - 1_000), settledAt: new Date(Date.now() - 500),
        deadlineAt: new Date(Date.now() + 60_000), observedInputTokens: 20, observedOutputTokens: 20,
        reservedInputTokens: 10, reservedOutputTokens: 10, outcome: 'SETTLED' });
    }

    const result = await (service as any).inspectOpenAiCompatibleCapacity(prisma, compatible,
      (service as any).providerAccountPool(compatible), 1);
    expect(result).toMatchObject({ ok: true, remainingDayRequests: 1 });
  });

  it('uses an explicit account alias across provider families and keeps provider-namespaced default aliases separate', () => {
    const { service } = setup();
    const sameAccount = [
      { ...groqFixtureProfile(), accountAlias: 'shared-upstream-account' },
      { ...profile('shared-upstream-account'), provider: 'deepseek', model: 'deepseek-v4-flash',
        accountAlias: 'shared-upstream-account' },
      { ...profile('shared-upstream-account'), provider: 'vibi', model: 'deepseek-v4-flash',
        accountAlias: 'shared-upstream-account', eligibilityState: 'QUALIFICATION_ONLY' },
      { ...profile('shared-upstream-account'), provider: 'openai-compatible', model: 'vendor/model-v2',
        accountAlias: 'shared-upstream-account' },
    ] as ProviderProfile[];
    expect(new Set(sameAccount.map(profile => (service as any).providerAccountPool(profile))).size).toBe(1);

    const defaultGroq = { ...groqFixtureProfile(), accountAlias: 'nexedu-groq-creator-metadata' };
    const defaultCompatible = { ...profile('nexedu-openai-compatible-research-text'), provider: 'openai-compatible',
      accountAlias: 'nexedu-openai-compatible-research-text' } as ProviderProfile;
    expect((service as any).providerAccountPool(defaultGroq)).not.toBe((service as any).providerAccountPool(defaultCompatible));
  });

  it('rechecks a live TPM reservation before its distant deadline without granting quota', async () => {
    const { service, prisma, attempts } = setup();
    const profile = { ...groqFixtureProfile(), limits: { rpm: 10, tpm: 100, rpd: 500 }, tokensPerDay: 100_000 };
    const pool = (service as any).providerAccountPool(profile);
    const now = Date.now();
    attempts.push({ requestRowId: randomUUID(), quotaPool: pool, phase: 'GENERATE', dispatchState: 'DISPATCHING',
      createdAt: new Date(now - 1000), settledAt: null, deadlineAt: new Date(now + 540_000),
      reservedInputTokens: 20, reservedOutputTokens: 75 });
    const cap = await (service as any).inspectOpenAiCompatibleCapacity(prisma, profile, pool, 10);
    expect(cap).toMatchObject({ ok: false, kind: 'WAIT_CAPACITY', dimension: 'TPM' });
    expect(cap.retryAtMs).toBeLessThanOrEqual(now + 6000);
  });

  it('retains serving Groq RPM and TPM backpressure when daily caps are absent', async () => {
    const { service, prisma, attempts } = setup();
    const profile = { ...groqFixtureProfile(), limits: { rpm: 1, tpm: 100, rpd: 500 }, tokensPerDay: 100_000 };
    const pool = (service as any).providerAccountPool(profile);
    attempts.push({ requestRowId: randomUUID(), quotaPool: pool, phase: 'GENERATE', dispatchState: 'SETTLED',
      createdAt: new Date(Date.now() - 1_000), settledAt: new Date(Date.now() - 500), deadlineAt: new Date(Date.now() + 60_000),
      observedInputTokens: 20, observedOutputTokens: 20, reservedInputTokens: 10, reservedOutputTokens: 10,
      outcome: 'SETTLED' });

    await expect((service as any).inspectOpenAiCompatibleCapacity(prisma, profile, pool, 10)).resolves.toMatchObject({
      ok: false, kind: 'WAIT_CAPACITY', dimension: 'RPM',
    });
    await expect((service as any).inspectOpenAiCompatibleCapacity(prisma, profile, pool, 101)).resolves.toMatchObject({
      ok: false, kind: 'REQUEST_TOO_LARGE', maxWindowTokens: 100,
    });
  });

  it('scopes canonicalRoute UNKNOWN hold check cleanly for EXTERNALLY_MANAGED vs metered routes', async () => {
    const { service, prisma, attempts } = setup();
    const now = Date.now();
    const externalRoute = {
      ...profile('shared-deepseek'),
      provider: 'openai-compatible',
      accountAlias: 'shared-deepseek',
      accountMaxConcurrency: 2,
      limits: { rpm: 30, tpm: 60_000 },
      canonicalRoute: { profileId: 'deepseek-v4-flash-dev', costPolicy: 'EXTERNALLY_MANAGED' },
    } as unknown as ProviderProfile;
    const pool = (service as any).providerAccountPool(externalRoute);
    attempts.push({
      id: 'expired-unknown-21h',
      quotaPool: pool,
      phase: 'GENERATE',
      dispatchState: 'UNKNOWN',
      deadlineAt: new Date(now - 75_600_000),
      outcome: 'GENERATE_DEEPSEEK_BAD_REQUEST_HTTP_400',
    });
    prisma.aiProviderAttempt.findFirst.mockImplementation(async (args: any) => {
      if (args?.where?.dispatchState === 'UNKNOWN') {
        const gt = args.where.deadlineAt?.gt as Date | undefined;
        return attempts.find(a => a.dispatchState === 'UNKNOWN' && (!gt || a.deadlineAt > gt)) ?? null;
      }
      return null;
    });

    await expect((service as any).inspectOpenAiCompatibleCapacity(prisma, externalRoute, pool, 500)).resolves.toMatchObject({ ok: true });

    const meteredRoute = {
      ...externalRoute,
      canonicalRoute: { profileId: 'metered-dev', costPolicy: 'LOCAL_PRICING_REQUIRED' },
    } as unknown as ProviderProfile;
    await expect((service as any).inspectOpenAiCompatibleCapacity(prisma, meteredRoute, pool, 500)).resolves.toMatchObject({
      ok: false, kind: 'UNAVAILABLE', reason: 'COST_ANOMALY',
    });

    attempts.push({
      id: 'active-unexpired-unknown',
      quotaPool: pool,
      phase: 'GENERATE',
      dispatchState: 'UNKNOWN',
      deadlineAt: new Date(now + 30_000),
      outcome: 'GENERATE_DEEPSEEK_CALLER_ABORTED_HTTP_200',
    });
    await expect((service as any).inspectOpenAiCompatibleCapacity(prisma, externalRoute, pool, 500)).resolves.toMatchObject({
      ok: false, kind: 'UNAVAILABLE', reason: 'COST_ANOMALY',
    });
  });

  it.each([
    { certainty: 'SENT' as const, status: 503, origin: 'PROVIDER' as const },
    { certainty: 'UNKNOWN' as const, status: undefined, origin: 'NETWORK' as const },
  ])('does not route DeepSeek Research to Groq after a $certainty outcome', async ({ certainty, status, origin }) => {
    const { service } = setup();
    const now = Date.now();
    const actorId = 'research-owner-no-replay';
    const taskId = randomUUID();
    const requestId = randomUUID();
    const input = { topic: 'Research a versioned feature' };
    const deepseek = { ...profile('deepseek-account'), capability: 'research-text', provider: 'deepseek',
      model: 'deepseek-v4-flash', logicalModelId: 'deepseek-v4-flash', gatewayId: 'deepseek-api',
      accountAlias: 'deepseek-account', endpoint: 'https://api.deepseek.com/chat/completions',
      eligibilityState: 'ENABLED', profileVersion: 'deepseek-research-v1', termsVersion: 'deepseek-terms-v1',
      maxOutputTokens: 4_000, timeoutMs: 60_000, limits: { rpm: 30, tpm: 8_000, rpd: 1_000 } };
    const groq = { ...groqFixtureProfile(), capability: 'research-text', profileVersion: 'groq-research-v1',
      termsVersion: 'groq-research-terms-v1' };
    const request = { requestId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
      provenance: { source: 'SYSTEM', actorId, taskId, requestId }, inputHash: serviceBodyHash(input), inputSchema: 'research.plan.v2',
      dataPolicy: 'GENERAL', consent: { accepted: true, profileVersion: deepseek.profileVersion, termsVersion: deepseek.termsVersion },
      backupConsent: { accepted: true, profileVersion: groq.profileVersion, termsVersion: groq.termsVersion }, input,
      options: { maxOutputTokens: 1_000 }, deadlineAt: new Date(now + 60_000).toISOString() };
    const row = { id: randomUUID(), requestId, result: null };
    vi.spyOn(service as any, 'assertCaller').mockImplementation(() => {});
    vi.spyOn(service as any, 'assertProvenance').mockImplementation(() => {});
    vi.spyOn(service as any, 'assertDataPolicy').mockImplementation(() => {});
    vi.spyOn(service as any, 'persistedCapabilityOwner').mockResolvedValue({
      ownerId: actorId,
      acceptedAt: new Date(now - 60_000),
      usageJournal: { version: 2, executionSessionId: resolveCurrentResearchExecutionSessionId(1) },
    });
    vi.spyOn(service as any, 'findRequest').mockResolvedValue(null);
    vi.spyOn(service as any, 'authority').mockResolvedValue({ generation: 1, state: 'ACTIVE' });
    vi.spyOn(service as any, 'evaluateCapabilityRoutes').mockResolvedValue({ anyAvailable: true, routes: [
      { provider: 'deepseek', profile: deepseek, capacityState: 'AVAILABLE', reason: 'READY' },
      { provider: 'groq', profile: groq, capacityState: 'AVAILABLE', reason: 'READY' },
    ] });
    (service as any).providerAdapter = { prepare: vi.fn(() => ({ maxOutputTokens: 1_000, inputEstimateTokens: 100, generationBody: '{}' })) };
    const createRequest = vi.fn(async (...args: any[]) => ({ created: true,
      request: { ...row, provider: args[3].provider } }));
    const dispatch = vi.fn(async () => ({ status: 'UNKNOWN', reason: 'UNAVAILABLE' }));
    (service as any).createRequest = createRequest;
    (service as any).dispatch = dispatch;
    vi.spyOn(service as any, 'getUsageProjection').mockResolvedValue({
      attemptIds: ['attempt-1'], reservedUsdMicros: '0', actualUsdMicros: '0',
      generateDispatchState: certainty, dispatchCertainty: certainty,
      providerFailure: { provider: 'deepseek', phase: 'GENERATE', errorOrigin: origin,
        category: 'TRANSIENT_SERVER_ERROR', ...(status ? { providerStatus: status } : {}) },
    });

    await expect(service.submitResearchV2Step('ai-service', request, ['ai:research:use'], undefined,
      { taskId, workflowEpoch: 1, leaseToken: 1 })).resolves.toMatchObject({ kind: 'BLOCKED_UNKNOWN' });
    expect(createRequest).toHaveBeenCalledTimes(1);
    expect(createRequest.mock.calls[0]?.[3].provider).toBe('deepseek');
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it('accepts a persisted DeepSeek Research V2 primary intent within the existing task bounds', async () => {
    const now = new Date();
    const deadlineAt = new Date(now.getTime() + 60_000);
    const taskId = randomUUID();
    const requestId = randomUUID();
    const ownerId = 'research-owner-v2';
    const actorHash = createHash('sha256').update(ownerId).digest('hex');
    const ownerResourceRef = `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}:2:actor-${actorHash}`;
    const inputHash = 'a'.repeat(64);
    const request = {
      requestId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
      provenance: { source: 'SYSTEM', actorId: ownerId, taskId, requestId }, inputHash,
      inputSchema: 'research.plan.v2', dataPolicy: 'GENERAL', consent: { accepted: true, profileVersion: 'deepseek-v1', termsVersion: 'deepseek-terms' },
      input: { topic: 'Research' }, options: { maxOutputTokens: 1_000 }, deadlineAt: deadlineAt.toISOString(),
    } as AiCapabilityRequest;
    const intent = { requestId, stepId: 'plan', phase: 'PLAN', logicalRevision: 1, attemptOrdinal: 1,
      basisHash: 'b'.repeat(64), taskWorkflowEpoch: 1, resourceRevision: 2, asOf: now.toISOString(),
      effectiveDeadlineAt: deadlineAt.toISOString(), inputHash, sourcePolicyVersion: 'publisher-index-v1' };
    const usageJournal = researchExecutionJournalV2Schema.parse({
      version: 2, engine: 'LANGGRAPH_V2', boundsVersion: RESEARCH_GRAPH_V2_BOUNDS.boundsVersion,
      taskWorkflowEpoch: 1, cursor: 'PLAN', logicalStepOrdinal: 0, asOf: now.toISOString(),
      steps: { plan: { stepId: 'plan', phase: 'PLAN', status: 'CLAIMED', basisHash: intent.basisHash, currentIntent: intent } },
    });
    const requestRow = { id: randomUUID(), callerService: 'ai-service', requestId, capability: 'research-text', inputHash: '',
      ownerResourceRef, provider: 'deepseek', deadlineAt, routingSnapshot: null };
    requestRow.inputHash = requestPayloadHash(request);
    const currentAttempt = { id: randomUUID(), requestRowId: requestRow.id, phase: 'COUNT_TOKENS', dispatchState: 'RESERVED' };
    const tx = { aiProviderAttempt: { findMany: vi.fn(async () => [{ ...currentAttempt, reservedInputTokens: null,
      observedInputTokens: null, reservedOutputTokens: null, observedOutputTokens: null, request: requestRow }]) } };
    const task = { ownerId, sourcePolicyVersion: 'publisher-index-v1', workflowEpoch: 1, deadlineAt: new Date(now.getTime() + 120_000), usageJournal };
    const service = new AiCapabilityService({} as any);

    await expect((service as any).assertResearchV2DispatchBudget(tx, task, requestRow, currentAttempt,
      { taskId, workflowEpoch: 1, leaseToken: 1 }, request, 1_000, undefined, 1_000,
      { provider: 'deepseek', maxInputTokens: 96_000, maxOutputTokens: 12_000 } as ProviderProfile)).resolves.toBeUndefined();
  });

  it('accepts one V6 report-synth dispatch bound to the persisted consent packet and evidence', async () => {
    const harness = researchLiteDispatchHarness();

    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      RESEARCH_QUALITY_BOUNDS_V6.synthOutputTokens, undefined, 3_049, harness.providerProfile, harness.delegatedBinding))
      .resolves.toBeUndefined();
  });

  it.each([8_000, 16_000])('keeps the V6 reservation within the packed-input bound: %i', async reserved => {
    const h = researchLiteDispatchHarness({ standalone: true });
    h.currentAttempt.reservedInputTokens = reserved;
    const check = (h.service as any).assertResearchV2DispatchBudget(h.tx, h.task, h.requestRow,
      h.currentAttempt, { taskId: h.taskId, workflowEpoch: 1, leaseToken: 1 }, h.request,
      4_000, undefined, 2_398, h.providerProfile, h.standaloneBinding);
    if (reserved === 8_000) await expect(check).resolves.toBeUndefined();
    else await expect(check).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('allows a V6 comparison dispatch when only one target has evidence so the finalizer can return honest partial findings', async () => {
    const harness = researchLiteDispatchHarness({ goal: 'Compare Node.js and PostgreSQL for request context propagation',
      focusQuestions: ['Compare Node.js and PostgreSQL approaches using official documentation.'],
      publisherKeys: ['nodejs-docs', 'postgresql-docs'] });
    const input = harness.request.input as any;

    expect(input.brief.targets).toHaveLength(2);
    expect(input.sourceTargets['node-evidence-1']).toEqual([input.brief.targets[0].targetId]);

    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      RESEARCH_QUALITY_BOUNDS_V6.synthOutputTokens, undefined, 3_049, harness.providerProfile, harness.delegatedBinding))
      .resolves.toBeUndefined();
  });

  it('rejects a conflicting V6 report-synth payload step id', async () => {
    const harness = researchLiteDispatchHarness();
    (harness.request.input as any).stepId = 'report-review';
    harness.requestRow.inputHash = requestPayloadHash(harness.request);

    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      RESEARCH_QUALITY_BOUNDS_V6.synthOutputTokens, undefined, 3_049, harness.providerProfile, harness.delegatedBinding))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('binds Standalone V6 Lite report-synth dispatches to persisted consent and rejects tampered input or missing delegated binding', async () => {
    const standalone = researchLiteDispatchHarness({ standalone: true });
    await expect((standalone.service as any).assertResearchV2DispatchBudget(standalone.tx, standalone.task, standalone.requestRow,
      standalone.currentAttempt, { taskId: standalone.taskId, workflowEpoch: 1, leaseToken: 1 }, standalone.request,
      RESEARCH_QUALITY_BOUNDS_V6.synthOutputTokens, undefined, 3_049, standalone.providerProfile, standalone.standaloneBinding))
      .resolves.toBeUndefined();

    // Delegated task without delegatedBinding must still fail closed (never fall back to standaloneBinding)
    const delegated = researchLiteDispatchHarness({ standalone: false });
    await expect((delegated.service as any).assertResearchV2DispatchBudget(delegated.tx, delegated.task, delegated.requestRow,
      delegated.currentAttempt, { taskId: delegated.taskId, workflowEpoch: 1, leaseToken: 1 }, delegated.request,
      RESEARCH_QUALITY_BOUNDS_V6.synthOutputTokens, undefined, 3_049, delegated.providerProfile, undefined))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });

    // markDispatched standalone binding check fails closed on consent version mismatch
    const tampered = researchLiteDispatchHarness({ standalone: true });
    tampered.task.termsVersion = 'outdated-terms';
    const prismaMock = {
      $transaction: vi.fn(async (op: (tx: unknown) => unknown) => op(tampered.tx)),
      researchTask: { findUnique: vi.fn(async () => tampered.task) },
    };
    const svc = new AiCapabilityService(prismaMock as never, undefined, () => tampered.now.getTime());
    await expect((svc as any).markDispatched(tampered.requestRow, tampered.currentAttempt, 1,
      { taskId: tampered.taskId, workflowEpoch: 1, leaseToken: 1 }, tampered.request,
      RESEARCH_QUALITY_BOUNDS_V6.synthOutputTokens, undefined, 3_049, tampered.providerProfile))
      .rejects.toMatchObject({ code: 'CONSENT_STALE' });
  });

  it('rejects a changed V6 accepted brief even when the replacement request hash is consistent', async () => {
    const harness = researchLiteDispatchHarness();
    const input = harness.request.input as any;
    input.researchLiteBrief.goal = 'Change the consented goal after research begins';
    harness.request.inputHash = 'e'.repeat(64);
    harness.task.usageJournal.steps['report-synth']!.currentIntent!.inputHash = harness.request.inputHash;
    harness.requestRow.inputHash = requestPayloadHash(harness.request);

    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      RESEARCH_QUALITY_BOUNDS_V6.synthOutputTokens, undefined, 3_049, harness.providerProfile, harness.delegatedBinding))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('binds Standalone V6 Lite report-synth dispatches to persisted consent and rejects tampered input or missing delegated binding', async () => {
    const standalone = researchLiteDispatchHarness({ standalone: true });
    await expect((standalone.service as any).assertResearchV2DispatchBudget(standalone.tx, standalone.task, standalone.requestRow,
      standalone.currentAttempt, { taskId: standalone.taskId, workflowEpoch: 1, leaseToken: 1 }, standalone.request,
      RESEARCH_QUALITY_BOUNDS_V6.synthOutputTokens, undefined, 3_049, standalone.providerProfile, standalone.standaloneBinding))
      .resolves.toBeUndefined();

    // Delegated task without delegatedBinding must still fail closed (never fall back to standaloneBinding)
    const delegated = researchLiteDispatchHarness({ standalone: false });
    await expect((delegated.service as any).assertResearchV2DispatchBudget(delegated.tx, delegated.task, delegated.requestRow,
      delegated.currentAttempt, { taskId: delegated.taskId, workflowEpoch: 1, leaseToken: 1 }, delegated.request,
      RESEARCH_QUALITY_BOUNDS_V6.synthOutputTokens, undefined, 3_049, delegated.providerProfile, undefined))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });

    // markDispatched standalone binding check fails closed on consent version mismatch
    const tampered = researchLiteDispatchHarness({ standalone: true });
    tampered.task.termsVersion = 'outdated-terms';
    const prismaMock = {
      $transaction: vi.fn(async (op: (tx: unknown) => unknown) => op(tampered.tx)),
      researchTask: { findUnique: vi.fn(async () => tampered.task) },
    };
    const svc = new AiCapabilityService(prismaMock as never, undefined, () => tampered.now.getTime());
    await expect((svc as any).markDispatched(tampered.requestRow, tampered.currentAttempt, 1,
      { taskId: tampered.taskId, workflowEpoch: 1, leaseToken: 1 }, tampered.request,
      RESEARCH_QUALITY_BOUNDS_V6.synthOutputTokens, undefined, 3_049, tampered.providerProfile))
      .rejects.toMatchObject({ code: 'CONSENT_STALE' });
  });

  it('allows Adaptive V7 plan-1 dispatch on DeepSeek while blocking PLAN dispatch on V6 Lite bounds', async () => {
    const goal = 'Should an online learning service adopt DuckDB or Apache DataFusion?';
    const v7Harness = researchLiteDispatchHarness({ standalone: true, goal });
    const planRequestId = randomUUID();
    const planInput = {
      goal,
      language: 'en' as const,
      allowedPublishers: ['duckdb-docs', 'datafusion-docs'],
      qualityVersion: 1 as const,
      contentVersion: 1 as const,
      finalizationVersion: 3 as const,
    };
    const planRequest = {
      ...v7Harness.request,
      requestId: planRequestId,
      provenance: { ...v7Harness.request.provenance, requestId: planRequestId },
      inputSchema: 'research.plan.v2' as const,
      inputHash: 'b'.repeat(64),
      options: { maxOutputTokens: RESEARCH_QUALITY_BOUNDS_V7.planOutputTokens },
      input: planInput,
    };
    const planRequestRow = {
      ...v7Harness.requestRow,
      requestId: planRequestId,
      inputHash: requestPayloadHash(planRequest),
    };
    const planAttempt = {
      ...v7Harness.currentAttempt,
      requestRowId: planRequestRow.id,
      reservedInputTokens: 1_500,
      reservedOutputTokens: RESEARCH_QUALITY_BOUNDS_V7.planOutputTokens,
    };
    const v7Journal = {
      ...v7Harness.task.usageJournal,
      boundsVersion: RESEARCH_QUALITY_BOUNDS_V7.boundsVersion,
      plan: null,
      quality: {
        ...v7Harness.task.usageJournal.quality,
        bounds: RESEARCH_QUALITY_BOUNDS_V7,
      },
      steps: {
        'plan-1': {
          stepId: 'plan-1', phase: 'PLAN', dependencyIds: [], status: 'CLAIMED',
          logicalRevision: 1, basisHash: 'f'.repeat(64), attemptIds: [],
          currentIntent: {
            requestId: planRequestId, stepId: 'plan-1', phase: 'PLAN', logicalRevision: 1, attemptOrdinal: 1,
            basisHash: 'f'.repeat(64), taskWorkflowEpoch: 1, resourceRevision: 2, asOf: v7Harness.now.toISOString(),
            effectiveDeadlineAt: v7Harness.requestRow.deadlineAt.toISOString(), inputHash: planRequest.inputHash,
            sourcePolicyVersion: 'publisher-index-v2', qualityVersion: 1, contentVersion: 1, finalizationVersion: 3,
          },
        },
      },
    };
    const v7Task = { ...v7Harness.task, usageJournal: v7Journal };
    const v7Tx = {
      ...v7Harness.tx,
      researchTask: { findUnique: vi.fn(async () => v7Task) },
      aiProviderAttempt: { findMany: vi.fn(async () => [{ ...planAttempt, request: planRequestRow }]) },
    };
    await expect((v7Harness.service as any).assertResearchV2DispatchBudget(
      v7Tx, v7Task, planRequestRow, planAttempt, { taskId: v7Harness.taskId, workflowEpoch: 1, leaseToken: 1 },
      planRequest, RESEARCH_QUALITY_BOUNDS_V7.planOutputTokens, undefined, 1_500, v7Harness.providerProfile, v7Harness.standaloneBinding,
    )).resolves.toBeUndefined();

    // Rejects plan-1 under V6 bounds
    const v6Task = { ...v7Task, usageJournal: { ...v7Journal, boundsVersion: RESEARCH_QUALITY_BOUNDS_V6.boundsVersion,
      quality: { ...v7Journal.quality, bounds: RESEARCH_QUALITY_BOUNDS_V6 } } };
    await expect((v7Harness.service as any).assertResearchV2DispatchBudget(
      { ...v7Tx, researchTask: { findUnique: vi.fn(async () => v6Task) } }, v6Task, planRequestRow, planAttempt,
      { taskId: v7Harness.taskId, workflowEpoch: 1, leaseToken: 1 }, planRequest, RESEARCH_QUALITY_BOUNDS_V7.planOutputTokens,
      undefined, 1_500, v7Harness.providerProfile, v7Harness.standaloneBinding,
    )).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('rejects mismatched quality versions across the Research V2 journal, intent, and request input', async () => {
    const now = new Date();
    const deadlineAt = new Date(now.getTime() + 60_000);
    const taskId = randomUUID();
    const requestId = randomUUID();
    const ownerId = 'research-owner-quality-v2';
    const actorHash = createHash('sha256').update(ownerId).digest('hex');
    const ownerResourceRef = `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}:2:actor-${actorHash}`;
    const inputHash = 'c'.repeat(64);
    const baseRequest = {
      requestId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
      provenance: { source: 'SYSTEM', actorId: ownerId, taskId, requestId }, inputHash,
      inputSchema: 'research.plan.v2', dataPolicy: 'GENERAL', consent: { accepted: true, profileVersion: 'deepseek-v1', termsVersion: 'deepseek-terms' },
      options: { maxOutputTokens: 1_000 }, deadlineAt: deadlineAt.toISOString(),
    } as AiCapabilityRequest;
    const baseIntent = { requestId, stepId: 'plan', phase: 'PLAN', logicalRevision: 1, attemptOrdinal: 1,
      basisHash: 'd'.repeat(64), taskWorkflowEpoch: 1, resourceRevision: 2, asOf: now.toISOString(),
      effectiveDeadlineAt: deadlineAt.toISOString(), inputHash, sourcePolicyVersion: 'publisher-index-v1' };
    const currentAttempt = { id: randomUUID(), requestRowId: '', phase: 'COUNT_TOKENS', dispatchState: 'RESERVED' };
    const service = new AiCapabilityService({} as any);
    const check = async (journalQuality: boolean, intentQuality: boolean, requestQuality: boolean, requestBrief = false) => {
      const request = { ...baseRequest, input: {
        goal: 'Research the application', language: 'en', allowedPublishers: ['postgresql-docs'],
        ...(requestQuality ? { qualityVersion: 1 } : {}),
        ...(requestBrief ? { brief: { version: 1 } } : {}),
      } };
      const currentIntent = { ...baseIntent, ...(intentQuality ? { qualityVersion: 1 as const } : {}) };
      const legacyJournal = {
        version: 2, engine: 'LANGGRAPH_V2', boundsVersion: RESEARCH_GRAPH_V2_BOUNDS.boundsVersion,
        taskWorkflowEpoch: 1, cursor: 'PLAN', logicalStepOrdinal: 0, asOf: now.toISOString(),
        steps: { plan: { stepId: 'plan', phase: 'PLAN', status: 'CLAIMED', basisHash: baseIntent.basisHash, currentIntent } },
      };
      const usageJournal = researchExecutionJournalV2Schema.parse(journalQuality ? {
        ...legacyJournal, boundsVersion: RESEARCH_QUALITY_BOUNDS_V1.boundsVersion, qualityVersion: 1,
        quality: { bounds: RESEARCH_QUALITY_BOUNDS_V1 },
      } : legacyJournal);
      const requestRow = { id: randomUUID(), callerService: 'ai-service', requestId, capability: 'research-text', inputHash: '',
        ownerResourceRef, provider: 'deepseek', deadlineAt, routingSnapshot: null };
      requestRow.inputHash = requestPayloadHash(request);
      currentAttempt.requestRowId = requestRow.id;
      const tx = { aiProviderAttempt: { findMany: vi.fn(async () => [{ ...currentAttempt, reservedInputTokens: null,
        observedInputTokens: null, reservedOutputTokens: null, observedOutputTokens: null, request: requestRow }]) } };
      const task = { ownerId, sourcePolicyVersion: 'publisher-index-v1', workflowEpoch: 1,
        deadlineAt: new Date(now.getTime() + 1_200_000), usageJournal };
      return (service as any).assertResearchV2DispatchBudget(tx, task, requestRow, currentAttempt,
        { taskId, workflowEpoch: 1, leaseToken: 1 }, request, 1_000, undefined, 1_000,
        { provider: 'deepseek', maxInputTokens: 96_000, maxOutputTokens: 12_000 } as ProviderProfile);
    };

    await expect(check(true, true, true)).resolves.toBeUndefined();
    await expect(check(false, true, true)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    await expect(check(true, false, true)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    await expect(check(true, true, false)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    await expect(check(false, false, false, true)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('accepts a quality SYNTH reservation at its pinned 12k per-call output cap', async () => {
    const harness = researchV2BudgetHarness();
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      12_000, undefined, 1_000, harness.providerProfile)).resolves.toBeUndefined();
  });

  it('denies all V4 model dispatch after a final result candidate is durable', async () => {
    for (const stage of ['PLAN', 'DECIDE', 'ANALYZE', 'SYNTH'] as const) {
      for (const phase of ['COUNT_TOKENS', 'GENERATE'] as const) {
        const h = researchV2BudgetHarness({ qualityBounds: RESEARCH_QUALITY_BOUNDS_V4, phase: stage });
        h.currentAttempt.phase = phase;
        h.task.usageJournal.resultCandidate = { version: 1, status: 'PARTIAL', summary: 'Research finalized.',
          findings: [], sources: [], conflicts: [], limitations: [], asOf: h.task.usageJournal.asOf };
        await expect((h.service as any).assertResearchV2DispatchBudget(h.tx, h.task, h.requestRow,
          h.currentAttempt, { taskId: h.taskId, workflowEpoch: 1, leaseToken: 1 }, h.request,
          h.request.options.maxOutputTokens, undefined, 1_000, h.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      }
    }
  });

  it('binds V4 finalization markers and denies direct review or refinement dispatch', async () => {
    const v4Bounds = RESEARCH_QUALITY_BOUNDS_V4;
    const valid = researchV2BudgetHarness({ qualityBounds: v4Bounds as any, maxOutputTokens: v4Bounds.synthOutputTokens });
    await expect((valid.service as any).assertResearchV2DispatchBudget(valid.tx, valid.task, valid.requestRow,
      valid.currentAttempt, { taskId: valid.taskId, workflowEpoch: 1, leaseToken: 1 }, valid.request,
      v4Bounds.synthOutputTokens, undefined, 1_000, valid.providerProfile)).resolves.toBeUndefined();

    for (const phase of ['COUNT_TOKENS', 'GENERATE'] as const) {
      const directReview = researchV2BudgetHarness({ qualityBounds: v4Bounds as any, inputSchema: 'research.review.v1', maxOutputTokens: 2_000 });
      directReview.currentAttempt.phase = phase;
      await expect((directReview.service as any).assertResearchV2DispatchBudget(directReview.tx, directReview.task,
        directReview.requestRow, directReview.currentAttempt, { taskId: directReview.taskId, workflowEpoch: 1, leaseToken: 1 },
        directReview.request, 2_000, undefined, 1_000, directReview.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    }

    const directRefine = researchV2BudgetHarness({ qualityBounds: v4Bounds as any, stepId: 'report-refine-1' });
    await expect((directRefine.service as any).assertResearchV2DispatchBudget(directRefine.tx, directRefine.task,
      directRefine.requestRow, directRefine.currentAttempt, { taskId: directRefine.taskId, workflowEpoch: 1, leaseToken: 1 },
      directRefine.request, directRefine.request.options.maxOutputTokens, undefined, 1_000, directRefine.providerProfile))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });

    const missingInputMarker = researchV2BudgetHarness({ qualityBounds: v4Bounds as any });
    delete (missingInputMarker.request.input as any).finalizationVersion;
    missingInputMarker.requestRow.inputHash = requestPayloadHash(missingInputMarker.request);
    await expect((missingInputMarker.service as any).assertResearchV2DispatchBudget(missingInputMarker.tx, missingInputMarker.task,
      missingInputMarker.requestRow, missingInputMarker.currentAttempt,
      { taskId: missingInputMarker.taskId, workflowEpoch: 1, leaseToken: 1 }, missingInputMarker.request,
      missingInputMarker.request.options.maxOutputTokens, undefined, 1_000, missingInputMarker.providerProfile))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });

    const missingIntentMarker = researchV2BudgetHarness({ qualityBounds: v4Bounds as any });
    delete missingIntentMarker.task.usageJournal.steps['report-synth']!.currentIntent!.contentVersion;
    await expect((missingIntentMarker.service as any).assertResearchV2DispatchBudget(missingIntentMarker.tx, missingIntentMarker.task,
      missingIntentMarker.requestRow, missingIntentMarker.currentAttempt,
      { taskId: missingIntentMarker.taskId, workflowEpoch: 1, leaseToken: 1 }, missingIntentMarker.request,
      missingIntentMarker.request.options.maxOutputTokens, undefined, 1_000, missingIntentMarker.providerProfile))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });

    const reviewedJournal = researchV2BudgetHarness({ qualityBounds: v4Bounds as any });
    reviewedJournal.task.usageJournal.quality!.review = { stepId: 'report-review', reportHash: 'c'.repeat(64), result: {
      version: 1, action: 'ACCEPT', criteria: [], unsupportedAssertionIds: [], issues: [], researchGaps: [],
    } } as any;
    await expect((reviewedJournal.service as any).assertResearchV2DispatchBudget(reviewedJournal.tx, reviewedJournal.task,
      reviewedJournal.requestRow, reviewedJournal.currentAttempt, { taskId: reviewedJournal.taskId, workflowEpoch: 1, leaseToken: 1 },
      reviewedJournal.request, reviewedJournal.request.options.maxOutputTokens, undefined, 1_000, reviewedJournal.providerProfile))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });

    const refinedJournal = researchV2BudgetHarness({ qualityBounds: v4Bounds as any });
    refinedJournal.task.usageJournal.quality!.refinementsUsed = 1;
    await expect((refinedJournal.service as any).assertResearchV2DispatchBudget(refinedJournal.tx, refinedJournal.task,
      refinedJournal.requestRow, refinedJournal.currentAttempt, { taskId: refinedJournal.taskId, workflowEpoch: 1, leaseToken: 1 },
      refinedJournal.request, refinedJournal.request.options.maxOutputTokens, undefined, 1_000, refinedJournal.providerProfile))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('requires V4 report-repair to match a persisted settled synthesis rejection and one reserved repair', async () => {
    for (const phase of ['COUNT_TOKENS', 'GENERATE'] as const) {
      const repair = researchV2BudgetHarness({ qualityBounds: RESEARCH_QUALITY_BOUNDS_V4 as any,
        stepId: 'report-repair', maxOutputTokens: RESEARCH_QUALITY_BOUNDS_V4.synthOutputTokens });
      repair.currentAttempt.phase = phase;
      (repair.request.input as any).repairFeedback = ['Return a corrected report.'];
      repair.requestRow.inputHash = requestPayloadHash(repair.request);
      repair.task.usageJournal.quality!.repairsUsed = 1;
      repair.task.usageJournal.quality!.lastFailure = { version: 1, stage: 'SYNTHESIS', code: 'EMPTY_CONTENT' };

      await expect((repair.service as any).assertResearchV2DispatchBudget(repair.tx, repair.task, repair.requestRow,
        repair.currentAttempt, { taskId: repair.taskId, workflowEpoch: 1, leaseToken: 1 }, repair.request,
        repair.request.options.maxOutputTokens, undefined, 1_000, repair.providerProfile))
        .rejects.toMatchObject({ code: 'UNAVAILABLE' });
    }
  });

  it('allows the single V4 repair COUNT and GENERATE only for the exact persisted rejection', async () => {
    const makeAuthorizedRepair = () => {
      const repair = researchV2BudgetHarness({ qualityBounds: RESEARCH_QUALITY_BOUNDS_V4,
        stepId: 'report-repair', maxOutputTokens: RESEARCH_QUALITY_BOUNDS_V4.synthOutputTokens });
      const sourceResult = { failure: { version: 1, stage: 'SYNTHESIS', code: 'EMPTY_CONTENT' } };
      const sourceResultHash = serviceBodyHash(sourceResult);
      const quality = repair.task.usageJournal.quality!;
      quality.repairsUsed = 1;
      quality.lastFailure = { version: 1, stage: 'SYNTHESIS', code: 'EMPTY_CONTENT' };
      quality.repairAuthorization = { version: 1, rejectedStepId: 'report-synth', sourceResultHash, code: 'EMPTY_CONTENT' };
      quality.settledResults = [{ stepId: 'report-synth', result: sourceResult, provider: 'deepseek', model: 'deepseek-v4-flash' }];
      repair.task.usageJournal.steps['report-synth'] = { stepId: 'report-synth', phase: 'SYNTH', status: 'SETTLED',
        basisHash: 'e'.repeat(64) } as any;
      (repair.request.input as any).repairFeedback = [
        `Technical validation rejected report-synth output ${sourceResultHash} (EMPTY_CONTENT); correct only section or citation validity.`,
      ];
      repair.requestRow.inputHash = requestPayloadHash(repair.request);
      return repair;
    };

    const valid = makeAuthorizedRepair();
    for (const phase of ['COUNT_TOKENS', 'GENERATE'] as const) {
      valid.currentAttempt.phase = phase;
      await expect((valid.service as any).assertResearchV2DispatchBudget(valid.tx, valid.task, valid.requestRow,
        valid.currentAttempt, { taskId: valid.taskId, workflowEpoch: 1, leaseToken: 1 }, valid.request,
        valid.request.options.maxOutputTokens, undefined, 1_000, valid.providerProfile)).resolves.toBeUndefined();
    }

    const changedFeedback = makeAuthorizedRepair();
    (changedFeedback.request.input as any).repairFeedback = ['Retry without a server-approved synthesis rejection.'];
    changedFeedback.requestRow.inputHash = requestPayloadHash(changedFeedback.request);
    await expect((changedFeedback.service as any).assertResearchV2DispatchBudget(changedFeedback.tx, changedFeedback.task,
      changedFeedback.requestRow, changedFeedback.currentAttempt,
      { taskId: changedFeedback.taskId, workflowEpoch: 1, leaseToken: 1 }, changedFeedback.request,
      changedFeedback.request.options.maxOutputTokens, undefined, 1_000, changedFeedback.providerProfile))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });

    const changedSource = makeAuthorizedRepair();
    changedSource.task.usageJournal.quality!.repairAuthorization!.sourceResultHash = 'f'.repeat(64);
    await expect((changedSource.service as any).assertResearchV2DispatchBudget(changedSource.tx, changedSource.task,
      changedSource.requestRow, changedSource.currentAttempt,
      { taskId: changedSource.taskId, workflowEpoch: 1, leaseToken: 1 }, changedSource.request,
      changedSource.request.options.maxOutputTokens, undefined, 1_000, changedSource.providerProfile))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it.each(['COUNT_TOKENS', 'GENERATE'] as const)(
    'does not dispatch legacy plan.v1 through a fenced V4 journal during %s', async (phase) => {
      const harness = researchMarkerHarness({ currentAttemptPhase: phase });
      harness.fence.inferenceWorkflowEpoch = undefined;
      harness.requestRow.provider = 'deepseek';
      harness.request.inputSchema = 'research.plan.v1';
      harness.request.input = { goal: 'Research the application' };
      harness.requestRow.inputHash = requestPayloadHash(harness.request);
      const requestId = harness.request.requestId;
      const deadlineAt = harness.request.deadlineAt;
      const inputHash = harness.request.inputHash;
      const basisHash = 'd'.repeat(64);
      harness.task.usageJournal = researchExecutionJournalV2Schema.parse({
        version: 2, engine: 'LANGGRAPH_V2', executionSessionId: resolveCurrentResearchExecutionSessionId(1),
        boundsVersion: RESEARCH_QUALITY_BOUNDS_V4.boundsVersion, qualityVersion: 1,
        quality: { bounds: RESEARCH_QUALITY_BOUNDS_V4, contentVersion: 1, finalizationVersion: 1 },
        taskWorkflowEpoch: 1, cursor: 'PLAN', logicalStepOrdinal: 0, asOf: deadlineAt,
        steps: { plan: { stepId: 'plan', phase: 'PLAN', status: 'CLAIMED', basisHash,
          currentIntent: { requestId, stepId: 'plan', phase: 'PLAN', logicalRevision: 1, attemptOrdinal: 1,
            basisHash, taskWorkflowEpoch: 1, resourceRevision: 2, asOf: deadlineAt, effectiveDeadlineAt: deadlineAt,
            inputHash, sourcePolicyVersion: 'publisher-index-v1', qualityVersion: 1, contentVersion: 1, finalizationVersion: 1 } } },
      });

      await expect(harness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(harness.currentAttempt.dispatchState).toBe('RESERVED');
      expect(harness.requestRow.status).toBe('ADMITTED');
    },
  );

  it('uses the pinned 2k quality review cap within the SYNTH phase', async () => {
    const harness = researchV2BudgetHarness({ inputSchema: 'research.review.v1', maxOutputTokens: 2_000 });
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      2_000, undefined, 1_000, harness.providerProfile)).resolves.toBeUndefined();
    const currentDraft = (harness.request.input as any).draft;
    const olderDraft = { ...currentDraft, title: 'Earlier research draft' };
    harness.task.usageJournal.quality!.drafts = [
      { stepId: 'report-synth', hash: serviceBodyHash(olderDraft), score: 10, document: olderDraft } as any,
      { stepId: 'report-synth-revision-1', hash: serviceBodyHash(currentDraft), score: 10, document: currentDraft } as any,
    ];
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      2_000, undefined, 1_000, harness.providerProfile)).resolves.toBeUndefined();
    (harness.request.input as any).draft = olderDraft;
    harness.requestRow.inputHash = requestPayloadHash(harness.request);
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      2_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    (harness.request.input as any).draft = currentDraft;
    harness.requestRow.inputHash = requestPayloadHash(harness.request);
    (harness.request.input as any).draft = { ...(harness.request.input as any).draft, summary: 'A changed draft.' };
    harness.requestRow.inputHash = requestPayloadHash(harness.request);
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      2_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('uses the pinned V2 plan and review output ceilings without widening V1 tasks', async () => {
    const v2Plan = researchV2BudgetHarness({ phase: 'PLAN', maxOutputTokens: 8_000, qualityBounds: RESEARCH_QUALITY_BOUNDS_V2 });
    await expect((v2Plan.service as any).assertResearchV2DispatchBudget(v2Plan.tx, v2Plan.task, v2Plan.requestRow,
      v2Plan.currentAttempt, { taskId: v2Plan.taskId, workflowEpoch: 1, leaseToken: 1 }, v2Plan.request,
      8_000, undefined, 1_000, v2Plan.providerProfile)).resolves.toBeUndefined();
    const v1Plan = researchV2BudgetHarness({ phase: 'PLAN', maxOutputTokens: 8_000, qualityBounds: RESEARCH_QUALITY_BOUNDS_V1 });
    await expect((v1Plan.service as any).assertResearchV2DispatchBudget(v1Plan.tx, v1Plan.task, v1Plan.requestRow,
      v1Plan.currentAttempt, { taskId: v1Plan.taskId, workflowEpoch: 1, leaseToken: 1 }, v1Plan.request,
      8_000, undefined, 1_000, v1Plan.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });

    const v2Review = researchV2BudgetHarness({ inputSchema: 'research.review.v1', maxOutputTokens: 6_000, qualityBounds: RESEARCH_QUALITY_BOUNDS_V2 });
    await expect((v2Review.service as any).assertResearchV2DispatchBudget(v2Review.tx, v2Review.task, v2Review.requestRow,
      v2Review.currentAttempt, { taskId: v2Review.taskId, workflowEpoch: 1, leaseToken: 1 }, v2Review.request,
      6_000, undefined, 1_000, v2Review.providerProfile)).resolves.toBeUndefined();
    const overV2Review = researchV2BudgetHarness({ inputSchema: 'research.review.v1', maxOutputTokens: 6_001, qualityBounds: RESEARCH_QUALITY_BOUNDS_V2 });
    await expect((overV2Review.service as any).assertResearchV2DispatchBudget(overV2Review.tx, overV2Review.task, overV2Review.requestRow,
      overV2Review.currentAttempt, { taskId: overV2Review.taskId, workflowEpoch: 1, leaseToken: 1 }, overV2Review.request,
      6_001, undefined, 1_000, overV2Review.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    const v1Review = researchV2BudgetHarness({ inputSchema: 'research.review.v1', maxOutputTokens: 6_000, qualityBounds: RESEARCH_QUALITY_BOUNDS_V1 });
    await expect((v1Review.service as any).assertResearchV2DispatchBudget(v1Review.tx, v1Review.task, v1Review.requestRow,
      v1Review.currentAttempt, { taskId: v1Review.taskId, workflowEpoch: 1, leaseToken: 1 }, v1Review.request,
      6_000, undefined, 1_000, v1Review.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });

    const v1ReviewDeadline = researchV2BudgetHarness({ inputSchema: 'research.review.v1', maxOutputTokens: 2_000,
      qualityBounds: RESEARCH_QUALITY_BOUNDS_V1, deadlineOffsetMs: 620_000 });
    await expect((v1ReviewDeadline.service as any).assertResearchV2DispatchBudget(v1ReviewDeadline.tx, v1ReviewDeadline.task,
      v1ReviewDeadline.requestRow, v1ReviewDeadline.currentAttempt,
      { taskId: v1ReviewDeadline.taskId, workflowEpoch: 1, leaseToken: 1 }, v1ReviewDeadline.request,
      2_000, undefined, 1_000, v1ReviewDeadline.providerProfile)).resolves.toBeUndefined();
    const v2ReviewDeadline = researchV2BudgetHarness({ inputSchema: 'research.review.v1', maxOutputTokens: 6_000,
      qualityBounds: RESEARCH_QUALITY_BOUNDS_V2, deadlineOffsetMs: 620_000 });
    await expect((v2ReviewDeadline.service as any).assertResearchV2DispatchBudget(v2ReviewDeadline.tx, v2ReviewDeadline.task,
      v2ReviewDeadline.requestRow, v2ReviewDeadline.currentAttempt,
      { taskId: v2ReviewDeadline.taskId, workflowEpoch: 1, leaseToken: 1 }, v2ReviewDeadline.request,
      6_000, undefined, 1_000, v2ReviewDeadline.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('debits follow-up review slots using their stable journal step IDs', async () => {
    const harness = researchV2BudgetHarness({ inputSchema: 'research.review.v1', maxOutputTokens: 2_000 });
    harness.task.usageJournal.quality!.refinementsUsed = 1;
    const initial = harness.task.usageJournal.steps['report-review']!;
    delete harness.task.usageJournal.steps['report-review'];
    initial.stepId = 'report-review-1';
    initial.currentIntent!.stepId = 'report-review-1';
    harness.task.usageJournal.steps['report-review-1'] = initial;
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      2_000, undefined, 1_000, harness.providerProfile)).resolves.toBeUndefined();
  });

  it('rejects a follow-up review ID without the matching persisted refinement', async () => {
    const harness = researchV2BudgetHarness({ inputSchema: 'research.review.v1', maxOutputTokens: 2_000 });
    const initial = harness.task.usageJournal.steps['report-review']!;
    delete harness.task.usageJournal.steps['report-review'];
    initial.stepId = 'report-review-1';
    initial.currentIntent!.stepId = 'report-review-1';
    harness.task.usageJournal.steps['report-review-1'] = initial;
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      2_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('binds quality goal context, anchors, analysis claims, and seeds to persisted research', async () => {
    const harness = researchV2BudgetHarness();
    const evidence = { evidenceId: 'ev-1', sourceKind: 'NEXEDU_PUBLIC', publisherKey: 'nexedu-public-catalog',
      normalizedUrl: '/roadmaps/application-design', entityId: 'roadmap-1', title: 'Application design roadmap',
      locator: 'section 1', retrievedAt: new Date().toISOString(), contentHash: 'f'.repeat(64),
      rightsRef: 'NEXEDU_PUBLIC_CATALOG', excerpt: 'The roadmap structures work into milestones with clear ownership.' };
    const claim = { claimId: 'claim-1', questionId: 'g1', statement: 'The roadmap structures work into milestones.',
      status: 'SUPPORTED', evidenceIds: ['ev-1'], locators: ['section 1'], scopeOrVersion: 'Current roadmap',
      contradictions: [], limitations: [] };
    const seed = { goalId: 'g1', label: 'INFERENCE', statement: 'Keep project milestones independently reviewable.' };
    const artifact = { stepId: 'analyze-1', phase: 'ANALYZE', basisHash: 'b'.repeat(64), questionIds: ['g1'],
      claims: [claim], recommendationSeeds: [seed], coverage: { g1: 'COVERED' }, limitations: [], validatedAt: new Date().toISOString() };
    harness.task.usageJournal.evidenceRefs = [evidence as any];
    harness.task.usageJournal.artifacts['analyze-1'] = artifact as any;
    const input = harness.request.input as any;
    input.goalContext = makeBudgetResearchGoalContext(input.brief, [artifact], [evidence]);
    const expectedAnchor = input.goalContext.goalPackets[0].anchors[0];
    expect(expectedAnchor?.evidenceId).toBe('ev-1');
    input.selectedExcerpts = [{ ...structuredClone(evidence), excerpt: expectedAnchor.excerpt }];
    const goalPacket = input.goalContext.goalPackets[0];
    const assertBudget = async () => (harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task,
      harness.requestRow, harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      12_000, undefined, 1_000, harness.providerProfile);
    const refreshPayloadHash = () => { harness.requestRow.inputHash = requestPayloadHash(harness.request); };

    refreshPayloadHash();
    await expect(assertBudget()).resolves.toBeUndefined();
    const originalPacket = structuredClone(goalPacket);
    const originalOmissions = structuredClone(input.goalContext.omissions);
    input.goalContext.goalPackets.push(structuredClone(goalPacket));
    refreshPayloadHash();
    await expect(assertBudget()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    input.goalContext.goalPackets.pop();
    goalPacket.criteria[0].evidenceState = 'SUPPORTED';
    refreshPayloadHash();
    await expect(assertBudget()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    goalPacket.criteria[0].evidenceState = originalPacket.criteria[0].evidenceState;
    goalPacket.contradictions = [{ evidenceIds: ['ev-1', 'ev-fabricated'], summary: 'Unbound contradiction.' }];
    refreshPayloadHash();
    await expect(assertBudget()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    goalPacket.contradictions = originalPacket.contradictions;
    input.goalContext.omissions.push({ goalId: 'g1', evidenceIds: ['ev-fabricated'], claimIds: [], reason: 'TOKEN_BUDGET' });
    refreshPayloadHash();
    await expect(assertBudget()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    input.goalContext.omissions = originalOmissions;
    goalPacket.anchors[0].excerpt = 'An excerpt absent from authorized evidence.';
    refreshPayloadHash();
    await expect(assertBudget()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    goalPacket.anchors[0].excerpt = originalPacket.anchors[0].excerpt;
    goalPacket.analyzedAssertions[0].statement = 'A fabricated assertion.';
    refreshPayloadHash();
    await expect(assertBudget()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    goalPacket.analyzedAssertions[0] = structuredClone(claim);
    goalPacket.recommendationSeeds[0].statement = 'A fabricated recommendation.';
    refreshPayloadHash();
    await expect(assertBudget()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    goalPacket.recommendationSeeds[0] = structuredClone(seed);
    input.selectedExcerpts[0].rightsRef = 'UNAUTHORIZED_RIGHTS';
    refreshPayloadHash();
    await expect(assertBudget()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });


  it('admits a full refinement-sized input only under its pinned V3 bound and still rejects overflow', async () => {
    for (const bounds of [RESEARCH_QUALITY_BOUNDS_V2, RESEARCH_QUALITY_BOUNDS_V3]) {
      const h = researchV2BudgetHarness({ qualityBounds: bounds, deadlineOffsetMs: bounds.hardDeadlineMs });
      h.task.usageJournal.providerPin = 'deepseek';
      h.task.usageJournal.steps['quality-synth-1']!.currentIntent!.providerPin = 'deepseek';
      const check = (tokens: number) => (h.service as any).assertResearchV2DispatchBudget(h.tx, h.task, h.requestRow,
        h.currentAttempt, { taskId: h.taskId, workflowEpoch: 1, leaseToken: 1 }, h.request, 12_000, undefined, tokens, h.providerProfile);
      if (bounds.boundsVersion === 'research-quality-bounds-v3') {
        await expect(check(64_000)).resolves.toBeUndefined();
        await expect(check(72_001)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      } else await expect(check(64_000)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    }
  });

  it('rejects a quality request whose persisted phase disagrees with its input schema', async () => {
    const harness = researchV2BudgetHarness({ inputSchema: 'research.plan.v2', maxOutputTokens: 1_000 });
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      1_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('reserves the remaining finalization logical steps before dispatch', async () => {
    const harness = researchV2BudgetHarness({ stepCount: 21 });
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      12_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('reserves time for the remaining synthesis finalization suffix', async () => {
    const harness = researchV2BudgetHarness();
    const deadlineAt = new Date(Date.now() + 440_000);
    harness.task.deadlineAt = deadlineAt;
    harness.requestRow.deadlineAt = deadlineAt;
    harness.request.deadlineAt = deadlineAt.toISOString();
    harness.requestRow.inputHash = requestPayloadHash(harness.request);
    const currentIntent = harness.task.usageJournal.steps['quality-synth-1']!.currentIntent!;
    currentIntent.effectiveDeadlineAt = deadlineAt.toISOString();
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      12_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('debits persisted refinement and repair use from the remaining suffix', async () => {
    const harness = researchV2BudgetHarness();
    harness.task.usageJournal.quality!.refinementsUsed = 1;
    harness.task.usageJournal.quality!.repairsUsed = 1;
    const deadlineAt = new Date(Date.now() + 400_000);
    harness.task.deadlineAt = deadlineAt;
    harness.requestRow.deadlineAt = deadlineAt;
    harness.request.deadlineAt = deadlineAt.toISOString();
    harness.requestRow.inputHash = requestPayloadHash(harness.request);
    harness.task.usageJournal.steps['quality-synth-1']!.currentIntent!.effectiveDeadlineAt = deadlineAt.toISOString();
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      12_000, undefined, 1_000, harness.providerProfile)).resolves.toBeUndefined();
  });

  it('does not reserve an unplanned second review after one is already persisted', async () => {
    const harness = researchV2BudgetHarness();
    const document = makeBudgetResearchReportDocument();
    harness.task.usageJournal.quality!.drafts = [{ stepId: 'report-synth', hash: 'a'.repeat(64), score: 10, document } as any];
    harness.task.usageJournal.quality!.review = { stepId: 'report-review-2', reportHash: 'b'.repeat(64), result: {
      version: 1, action: 'ACCEPT', criteria: [{ goalId: 'g1', criterionId: 'criterion-1', verdict: 'ANSWERED', assertionIds: ['a1'] }],
      unsupportedAssertionIds: [], issues: [], researchGaps: [],
    } } as any;
    harness.task.usageJournal.quality!.refinementsUsed = 2;
    harness.task.usageJournal.quality!.repairsUsed = 1;
    for (const stepId of ['report-review-1', 'report-review-2']) {
      harness.task.usageJournal.steps[stepId] = { stepId, phase: 'SYNTH', dependencyIds: [], status: 'SETTLED',
        logicalRevision: 1, basisHash: 'c'.repeat(64), attemptIds: [] };
    }
    const deadlineAt = new Date(Date.now() + 150_000);
    harness.task.deadlineAt = deadlineAt;
    harness.requestRow.deadlineAt = deadlineAt;
    harness.request.deadlineAt = deadlineAt.toISOString();
    harness.requestRow.inputHash = requestPayloadHash(harness.request);
    harness.task.usageJournal.steps['quality-synth-1']!.currentIntent!.effectiveDeadlineAt = deadlineAt.toISOString();
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      12_000, undefined, 1_000, harness.providerProfile)).resolves.toBeUndefined();
  });

  it('reserves packed-input capacity for the remaining finalization suffix', async () => {
    const harness = researchV2BudgetHarness();
    const prior = Array.from({ length: 7 }, () => ({ id: randomUUID(), requestRowId: randomUUID(), phase: 'GENERATE',
      dispatchState: 'SETTLED', reservedInputTokens: 47_000, observedInputTokens: 47_000,
      reservedOutputTokens: 0, observedOutputTokens: 0 }));
    harness.tx.aiProviderAttempt.findMany.mockResolvedValue([
      ...(await harness.tx.aiProviderAttempt.findMany()), ...prior,
    ]);
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      12_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('reserves total output capacity for the remaining finalization suffix', async () => {
    const harness = researchV2BudgetHarness();
    const prior = Array.from({ length: 8 }, () => ({ id: randomUUID(), requestRowId: randomUUID(), phase: 'GENERATE',
      dispatchState: 'SETTLED', reservedInputTokens: 1_000, observedInputTokens: 1_000,
      reservedOutputTokens: 12_000, observedOutputTokens: 12_000 }));
    harness.tx.aiProviderAttempt.findMany.mockResolvedValue([
      ...(await harness.tx.aiProviderAttempt.findMany()), ...prior,
    ]);
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      12_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('rejects more unique stable logical steps than the quality snapshot permits', async () => {
    const harness = researchV2BudgetHarness({ phase: 'PLAN', stepCount: 25 });
    await expect((harness.service as any).assertResearchV2DispatchBudget(harness.tx, harness.task, harness.requestRow,
      harness.currentAttempt, { taskId: harness.taskId, workflowEpoch: 1, leaseToken: 1 }, harness.request,
      3_000, undefined, 1_000, harness.providerProfile)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('rejects a Groq Companion follow-up under the retired Gemini-only demo grant before dispatch', async () => {
    const { service, prisma, profiles, wire, requests, attempts } = setup();
    const actorId = 'student-demo', conversationId = randomUUID(), turnId = randomUUID(), taskId = randomUUID();
    const researchRequestId = randomUUID(), followUpRequestId = randomUUID();
    const now = Date.now(), expiresAt = new Date(now + 60_000);
    const pinned = { ...profile('project-test'), capability: 'companion-text', freeTier: true };
    const route = { projectId: pinned.projectId, model: pinned.model, profileVersion: pinned.profileVersion, termsVersion: pinned.termsVersion };
    const storedInput = { goal: 'Dental booking MVP', researchMode: 'APP_BLUEPRINT' };
    const followUpText = 'Use the research above to cut the MVP to two weeks.';
    const resultHash = 'b'.repeat(64);
    const grant = { id: randomUUID(), actorId, conversationId, researchRequestId, followUpRequestId, followUpText,
      researchInputHash: serviceBodyHash(storedInput), sourcePolicyVersion: 'publisher-index-v1', approvalRef: 'fixture-only',
      freeTierEvidence: { ref: 'fixture', projectId: route.projectId, checkedAt: new Date(now - 2000).toISOString(), billingDisabled: true },
      startsAt: new Date(now - 1000).toISOString(), expiresAt: expiresAt.toISOString(),
      research: { ...route, calls: 6, inputTokens: 24_000, outputTokens: 6_000 },
      companion: { ...route, calls: 2, inputTokens: 8000, outputTokens: 3000 },
      aggregate: { calls: 8, inputTokens: 32_000, outputTokens: 9000 }, maxUsdMicros: 0, concurrency: 1 };
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXEDU_DEV_LOOPBACK_ONLY', 'true');
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_DEMO_GRANT_JSON', JSON.stringify(grant));
    try {
      profiles.getCapabilityCandidates.mockReturnValue([pinned]);
      prisma.learningCompanionTurn.findUnique.mockResolvedValue({ id: turnId, requestId: followUpRequestId, ownerId: actorId,
        acceptedAt: new Date(now), input: { text: followUpText }, revision: 1, writerGeneration: 1, status: 'RUNNING',
        leaseUntil: expiresAt, conversationId, conversation: { ownerId: actorId, status: 'ACTIVE', ...route } });
      prisma.researchTask = { findUnique: vi.fn().mockResolvedValue({ id: taskId, resultHash, workflowEpoch: 1,
        conversationId, status: 'COMPLETED', handoffStatus: 'JOINED', evidence: [], workingExpiresAt: expiresAt,
        sourcePolicyVersion: grant.sourcePolicyVersion, usageJournal: { engine: 'LANGGRAPH_V1' }, input: storedInput }),
        findMany: vi.fn().mockResolvedValue([{ id: taskId, usageJournal: { engine: 'LANGGRAPH_V1' } }]) };
      prisma.aiProviderRequest.findMany.mockImplementation(async () => requests.map(row => ({
        ...row, attempts: attempts.filter(attempt => attempt.requestRowId === row.id),
      })));
      const body = { requestId: randomUUID(), purpose: 'companion-text', resource: { kind: 'COMPANION_TURN', id: turnId, revision: 1 },
        provenance: { source: 'SYSTEM', conversationId, turnId }, inputSchema: 'companion.generation.v1', dataPolicy: 'GENERAL',
        consent: { accepted: true, profileVersion: route.profileVersion, termsVersion: route.termsVersion },
        options: { maxOutputTokens: 128 }, deadlineAt: expiresAt.toISOString(), input: {
          approvedProfile: { id: 'companion.default', version: 'fixture-v1' }, query: followUpText,
          messages: [], passages: [], retrievalReason: 'NO_MATCH',
          researchContext: [{ childTaskId: taskId, resultHash, workflowEpoch: 1, disposition: 'ANSWER', summary: 'Booking MVP', findings: [] }],
        } };
      const request = { ...body, inputHash: serviceBodyHash(body.input) };
      await expect(service.submitCapability('ai-service', request, ['ai:companion:use']))
        .rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(wire.generate).not.toHaveBeenCalled();
      expect(requests).toHaveLength(0);
      expect(attempts).toHaveLength(0);
    } finally { vi.unstubAllEnvs(); }
  });

  describe('LangGraph research dispatch budget and reservations', () => {
    it('fails closed when the persisted active inference epoch is missing', async () => {
      const harness = researchMarkerHarness({ omitActiveInferenceEpoch: true });

      await expect(harness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(harness.currentAttempt.dispatchState).toBe('RESERVED');
      expect(harness.prisma.aiProviderRequest.updateMany).not.toHaveBeenCalled();
    });

    it('binds the provider request to the persisted research step input hash', async () => {
      const harness = researchMarkerHarness({ inputHashMismatch: true });

      await expect(harness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(harness.currentAttempt.dispatchState).toBe('RESERVED');
      expect(harness.prisma.aiProviderRequest.updateMany).not.toHaveBeenCalled();
    });

    it('binds the provider request to the persisted research cursor and step ordinal', async () => {
      const cursorHarness = researchMarkerHarness({ journalCursorMismatch: true });
      const ordinalHarness = researchMarkerHarness({ journalOrdinalMismatch: true });

      await expect(cursorHarness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      await expect(ordinalHarness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(cursorHarness.currentAttempt.dispatchState).toBe('RESERVED');
      expect(ordinalHarness.currentAttempt.dispatchState).toBe('RESERVED');
    });

    it('requires persisted cursor, step ordinal, and task epoch instead of journal schema defaults', async () => {
      const cursorHarness = researchMarkerHarness({ omitJournalCursor: true });
      const ordinalHarness = researchMarkerHarness({ omitJournalOrdinal: true });
      const taskEpochHarness = researchMarkerHarness({ omitJournalWorkflowEpoch: true });

      await expect(cursorHarness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      await expect(ordinalHarness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      await expect(taskEpochHarness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    });

    it('binds the provider request deadline to the persisted research step intent', async () => {
      const harness = researchMarkerHarness({ intentDeadlineMismatch: true });

      await expect(harness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(harness.currentAttempt.dispatchState).toBe('RESERVED');
    });

    it('binds the provider request to the task source policy version', async () => {
      const harness = researchMarkerHarness({ sourcePolicyMismatch: true });

      await expect(harness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(harness.currentAttempt.dispatchState).toBe('RESERVED');
    });

    it('accepts DeepSeek as the Research primary while keeping the persisted primary intent', async () => {
      const harness = researchMarkerHarness({ provider: 'deepseek' });

      await expect(harness.markDispatched()).resolves.toBeUndefined();
      expect(harness.requestRow.provider).toBe('deepseek');
      expect(harness.currentAttempt.dispatchState).toBe('DISPATCHING');
    });

    it('keeps the full SYNTH allocation available when DECIDE is at its output limit', async () => {
      const harness = researchMarkerHarness({ phase: 'DECIDE', maxOutputTokens: RESEARCH_GRAPH_BOUNDS.decideOutputTokens,
        priorSteps: [{ phase: 'PLAN', stepOrdinal: 0, inputTokens: 1_000, outputTokens: RESEARCH_GRAPH_BOUNDS.planOutputTokens }] });

      await expect(harness.markDispatched()).resolves.toBeUndefined();
      expect(harness.currentAttempt.dispatchState).toBe('DISPATCHING');
    });

    it('rejects a DECIDE reservation that would consume the protected SYNTH output allocation', async () => {
      const harness = researchMarkerHarness({ phase: 'DECIDE', maxOutputTokens: RESEARCH_GRAPH_BOUNDS.decideOutputTokens + 1,
        priorSteps: [{ phase: 'PLAN', stepOrdinal: 0, inputTokens: 1_000, outputTokens: RESEARCH_GRAPH_BOUNDS.planOutputTokens }] });

      await expect(harness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(harness.currentAttempt.dispatchState).toBe('RESERVED');
      expect(harness.prisma.aiProviderRequest.updateMany).not.toHaveBeenCalled();
    });

    it('enforces the task-wide input-token cap across settled usage and a new reservation', async () => {
      const harness = researchMarkerHarness({ phase: 'SYNTH', currentAttemptPhase: 'GENERATE', currentReservedInputTokens: 17_000,
        priorSteps: [{ phase: 'PLAN', stepOrdinal: 0, inputTokens: 8_000, outputTokens: 1_000 }] });

      await expect(harness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(harness.currentAttempt.dispatchState).toBe('RESERVED');
      expect(harness.prisma.aiProviderRequest.updateMany).not.toHaveBeenCalled();
    });

    it('uses adaptive Backup suffix budget (PLAN=2800, DECIDE=2500) and caps BACKUP SYNTH maxOutputTokens <= 3000', async () => {
      const taskId = randomUUID();
      const ownerId = 'research-owner-1';
      const ownerHash = createHash('sha256').update(ownerId).digest('hex');
      const ownerResourceRef = `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}:2:actor-${ownerHash}`;
      const effectiveDeadlineAt = new Date(Date.now() + 60_000).toISOString();
      const sourceReqId = randomUUID();
      const backupPlanReqId = randomUUID();
      const backupPlanInputHash = 'a'.repeat(64);
      const stepIntents: Record<string, any> = {
        'PLAN:1:1:0:PRIMARY': {
          requestId: sourceReqId, phase: 'PLAN', providerKind: 'PRIMARY', taskWorkflowEpoch: 1,
          inferenceWorkflowEpoch: 1, stepOrdinal: 0, resourceRevision: 2, asOf: effectiveDeadlineAt,
          effectiveDeadlineAt, inputHash: 'b'.repeat(64), sourcePolicyVersion: 'publisher-index-v1',
        },
        'PLAN:1:2:0:BACKUP': {
          requestId: backupPlanReqId, phase: 'PLAN', providerKind: 'BACKUP', taskWorkflowEpoch: 1,
          inferenceWorkflowEpoch: 2, stepOrdinal: 0, resourceRevision: 2, asOf: effectiveDeadlineAt,
          effectiveDeadlineAt, inputHash: backupPlanInputHash, sourcePolicyVersion: 'publisher-index-v1',
        },
      };
      const primaryReqRow = { id: randomUUID(), callerService: 'ai-service', requestId: sourceReqId, capability: 'research-text',
        provider: 'gemini', ownerResourceRef, inputHash: 'b'.repeat(64), deadlineAt: new Date(effectiveDeadlineAt), dispatchGeneration: 1, status: 'UNKNOWN' };
      const backupRequest = {
        requestId: backupPlanReqId, purpose: 'research-text', resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
        provenance: { source: 'SYSTEM', actorId: ownerId, taskId, requestId: backupPlanReqId }, inputHash: backupPlanInputHash,
        inputSchema: 'research.plan.v2', dataPolicy: 'GENERAL', consent: { accepted: true, termsVersion: 'or-v1', profileVersion: 'or-p1' },
        input: { goal: 'research' }, options: { maxOutputTokens: 1_000 }, deadlineAt: effectiveDeadlineAt,
      };
      const backupReqRow = {
        id: randomUUID(), callerService: 'ai-service', requestId: backupPlanReqId, capability: 'research-text',
        provider: 'groq', ownerResourceRef,
        inputHash: serviceBodyHash({ purpose: backupRequest.purpose, resource: backupRequest.resource, provenance: backupRequest.provenance,
          inputHash: backupRequest.inputHash, inputSchema: backupRequest.inputSchema, dataPolicy: backupRequest.dataPolicy,
          consent: backupRequest.consent, input: backupRequest.input, options: backupRequest.options }),
        deadlineAt: new Date(effectiveDeadlineAt), dispatchGeneration: 1, status: 'ADMITTED',
      };
      const currentAttempt = {
        id: randomUUID(), attemptId: randomUUID(), requestRowId: backupReqRow.id, phase: 'GENERATE', dispatchState: 'RESERVED',
        reservedInputTokens: 200, observedInputTokens: null, reservedOutputTokens: 1_000, observedOutputTokens: null, request: backupReqRow,
      };
      const attempts = [
        { id: randomUUID(), attemptId: randomUUID(), requestRowId: primaryReqRow.id, phase: 'COUNT_TOKENS', dispatchState: 'SETTLED',
          reservedInputTokens: null, observedInputTokens: 150, reservedOutputTokens: null, observedOutputTokens: 0, request: primaryReqRow },
        { id: randomUUID(), attemptId: randomUUID(), requestRowId: primaryReqRow.id, phase: 'GENERATE', dispatchState: 'UNKNOWN',
          reservedInputTokens: 150, observedInputTokens: null, reservedOutputTokens: 1_200, observedOutputTokens: null, request: primaryReqRow },
        currentAttempt,
      ];
      const task = {
        id: taskId, ownerId, status: 'PLANNING', writerGeneration: 1, workflowEpoch: 1, leaseToken: 4,
        acceptedAt: new Date(Date.now() - 1_000),
        leaseUntil: new Date(Date.now() + 30_000), deadlineAt: new Date(Date.now() + 120_000),
        sourcePolicyVersion: 'publisher-index-v1',
        usageJournal: {
          version: 1, engine: 'LANGGRAPH_V1', executionSessionId: resolveCurrentResearchExecutionSessionId(1),
          boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion, cursor: 'PLAN',
          logicalStepOrdinal: 0, taskWorkflowEpoch: 1, activeInferenceEpoch: 2, stepIntents,
        },
      };
      const prismaMock: any = {
        $transaction: vi.fn(async (op: (tx: any) => unknown) => op(prismaMock)),
        $queryRaw: vi.fn(async () => []),
        aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
        researchTask: { findUnique: vi.fn(async () => task) },
        aiProviderRequest: {
          findUnique: vi.fn(async ({ where }: any) => where.id === backupReqRow.id ? backupReqRow : null),
          updateMany: vi.fn(async () => ({ count: 1 })),
        },
        aiProviderAttempt: {
          findMany: vi.fn(async () => attempts),
          updateMany: vi.fn(async () => { currentAttempt.dispatchState = 'DISPATCHING'; return { count: 1 }; }),
        },
      };
      const svc = new AiCapabilityService(prismaMock, undefined, () => Date.now());
      await expect((svc as any).markDispatched(backupReqRow, currentAttempt, 1,
        { taskId, workflowEpoch: 1, leaseToken: 4, inferenceWorkflowEpoch: 2 }, backupRequest, 1_000)).resolves.toBeUndefined();
      expect(currentAttempt.dispatchState).toBe('DISPATCHING');

      // BACKUP SYNTH must reject preparedMaxOutputTokens > 3_000 (OpenRouter profile ceiling)
      const synthReqId = randomUUID();
      const synthReq = { ...backupRequest, requestId: synthReqId, inputSchema: 'research.synthesize.v1', options: { maxOutputTokens: 3_001 } };
      const synthRow = {
        ...backupReqRow, id: randomUUID(), requestId: synthReqId,
        inputHash: serviceBodyHash({ purpose: synthReq.purpose, resource: synthReq.resource, provenance: synthReq.provenance,
          inputHash: synthReq.inputHash, inputSchema: synthReq.inputSchema, dataPolicy: synthReq.dataPolicy,
          consent: synthReq.consent, input: synthReq.input, options: synthReq.options }),
      };
      const synthAttempt = {
        ...currentAttempt, id: randomUUID(), requestRowId: synthRow.id, dispatchState: 'RESERVED', reservedOutputTokens: 3_001, request: synthRow,
      };
      stepIntents['SYNTH:1:2:2:BACKUP'] = {
        requestId: synthReqId, phase: 'SYNTH', providerKind: 'BACKUP', taskWorkflowEpoch: 1, inferenceWorkflowEpoch: 2,
        stepOrdinal: 2, resourceRevision: 2, asOf: effectiveDeadlineAt, effectiveDeadlineAt, inputHash: backupPlanInputHash,
        sourcePolicyVersion: 'publisher-index-v1',
      };
      task.usageJournal.cursor = 'SYNTHESIZE';
      task.usageJournal.logicalStepOrdinal = 2;
      attempts.push(synthAttempt);
      prismaMock.aiProviderRequest.findUnique.mockResolvedValueOnce(synthRow);
      await expect((svc as any).markDispatched(synthRow, synthAttempt, 1,
        { taskId, workflowEpoch: 1, leaseToken: 4, inferenceWorkflowEpoch: 2 }, synthReq, 3_001)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    });
  });

  it('returns a scope-checked Groq consent snapshot with no credentials', async () => {
    const { service, profiles } = setup();
    const groq = groqFixtureProfile();
    profiles.getCapabilityCandidates.mockReturnValue([
      { ...profile('project-test'), provider: 'gemini', capability: 'operator-decision', enabled: true, configured: true },
      groq,
    ] as never);
    await expect(service.getBackupConsentProfile('operator-decision', ['ai:operator:use'])).resolves.toEqual({
      provider: 'groq', model: groq.model, profileVersion: groq.profileVersion,
      termsVersion: groq.termsVersion, disclosure: groq.disclosure,
    });
    await expect(service.getBackupConsentProfile('operator-decision', ['ai:companion:use']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('selects DeepSeek as the current backup when Groq is the configured Research primary', async () => {
    const { service, profiles } = setup();
    const groq = { ...groqFixtureProfile(), capability: 'research-text' };
    const deepseek = { ...profile('deepseek-account'), capability: 'research-text', provider: 'deepseek',
      model: 'deepseek-v4-flash', logicalModelId: 'deepseek-v4-flash', gatewayId: 'deepseek-api',
      accountAlias: 'deepseek-account', endpoint: 'https://api.deepseek.com/chat/completions',
      profileVersion: 'deepseek-research-v1@' + 'd'.repeat(32), termsVersion: 'deepseek-authorized-processing-v1',
      disclosure: 'DeepSeek disclosure.', eligibilityState: 'ENABLED' };
    profiles.getCapabilityCandidates.mockReturnValue([groq, deepseek] as never);

    await expect(service.getBackupConsentProfile('research-text', ['ai:research:use']))
      .resolves.toMatchObject({ provider: 'deepseek', model: 'deepseek-v4-flash', termsVersion: deepseek.termsVersion });
  });

  it('rejects a retired backup consent before dispatch when the Groq lane is unconfigured', async () => {
    const { service, prisma, transport } = setup();
    const taskId = randomUUID();
    const body = { ...request(), purpose: 'operator-decision' as const,
      resource: { kind: 'OPERATOR_TASK' as const, id: taskId, revision: 1 },
      provenance: { source: 'SYSTEM' as const, taskId, actorId: 'operator-owner-1' },
      inputSchema: 'operator.decision.v1',
      backupConsent: { accepted: true as const, profileVersion: 'historic-backup-v1', termsVersion: 'historic-terms-v1' },
    };
    await expect(service.submitBackupCapability('ai-service', body, ['ai:operator:use']))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(prisma.aiProviderRequest.create).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('gives the settled provider-result write a 15-second transaction window', async () => {
    const tx = { aiRuntimeAuthority: { findUnique: vi.fn(async () => ({ generation: 1, state: 'ACTIVE' })) },
      aiProviderRequest: { updateMany: vi.fn(async () => ({ count: 1 })) } };
    const transaction = vi.fn(async (work: (value: unknown) => unknown) => work(tx));
    const service = new AiCapabilityService({ $transaction: transaction } as never, {} as never);

    await (service as any).writeRequestResult('request-row', 1, 'SETTLED', {
      payload: { functionCall: { name: 'answer_learning', args: {} } }, usage: { inputTokens: 2, outputTokens: 1 },
    }, new Date(Date.now() + 60_000));

    expect(transaction).toHaveBeenCalledWith(expect.any(Function), { timeout: 15_000 });
    expect(tx.aiProviderRequest.updateMany).toHaveBeenCalledOnce();
  });

  it('denies new Agent inference during a CREATE-only grant before journaling or calling the provider', async () => {
    const { service, requests } = setup();
    vi.stubEnv('NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON', '{}');
    try {
      await expect(service.assertCapabilityAvailable('operator-decision', ['ai:operator:use']))
        .rejects.toMatchObject({ code: 'UNAVAILABLE' });
      await expect(service.submitCapability('ai-service', request(randomUUID()), ['ai:operator:use']))
        .rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(requests).toHaveLength(0);
    } finally { vi.unstubAllEnvs(); }
  });

  it('keeps all dialogue decisions on the first dispatched project/model/key without changing normal pool rotation', async () => {
    const taskId = randomUUID(); const original = randomUUID();
    const manifest: any = { version: 1, runId: randomUUID(), mode: 'LIVE', scope: 'OPERATOR_ONLY', actorId: 'learner-1',
      operatorDialogue: { replies: [] }, requestIds: { operator: original, conversationCreate: randomUUID(), companion: [randomUUID(), randomUUID()] },
      limits: { maxPhysicalCalls: 12, maxOperatorCalls: 6, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 } };
    const runtime: any = { mode: 'LIVE', manifest, budget: new QualificationCallBudget(manifest.limits) };
    const { service, profiles, quota, prisma, requests } = setup({}, runtime.budget, runtime);
    profiles.getCapabilityCandidates.mockReturnValue([profile('project-a'), profile('project-b')] as any);
    let cursor = 0; quota.selectProjectIndex.mockImplementation(async () => cursor++ % 2);
    const resolvedOp = await service.getCapabilityProfile('operator-decision', ['ai:operator:use']);
    for (let decision = 1; decision <= 2; decision++) {
      const id = deriveOperatorCapabilityRequestId(taskId, decision);
      prisma.learningOperatorTask.findUnique.mockResolvedValue({ ownerId: 'learner-1', requestId: original, taskRevision: 1,
        decisionCount: decision - 1, checkpoint: null });
      prisma.learningOperatorUsageAttempt.count.mockResolvedValue(decision - 1);
      const body = { ...request(id), purpose: 'operator-decision', resource: { kind: 'OPERATOR_TASK', id: taskId, revision: 1 },
        consent: { accepted: true as const, profileVersion: resolvedOp.profileVersion, termsVersion: resolvedOp.termsVersion },
        provenance: { source: 'SYSTEM', requestId: id, taskId, actorId: 'learner-1' } };
      await service.submitCapability('ai-service', body, ['ai:operator:use']);
    }
    expect(requests.map(row => row.projectId)).toEqual(['project-a', 'project-a']);
    profiles.getCapabilityCandidates.mockReturnValue([{ ...profile('project-a'), apiKey: 'changed-fixture-key' }, profile('project-b')] as any);
    const nextId = deriveOperatorCapabilityRequestId(taskId, 3);
    prisma.learningOperatorTask.findUnique.mockResolvedValue({ ownerId: 'learner-1', requestId: original, taskRevision: 1, decisionCount: 2, checkpoint: null });
    prisma.learningOperatorUsageAttempt.count.mockResolvedValue(2);
    await expect(service.submitCapability('ai-service', { ...request(nextId), purpose: 'operator-decision',
      consent: { accepted: true as const, profileVersion: resolvedOp.profileVersion, termsVersion: resolvedOp.termsVersion },
      resource: { kind: 'OPERATOR_TASK', id: taskId, revision: 1 }, provenance: { source: 'SYSTEM', requestId: nextId, taskId, actorId: 'learner-1' } },
      ['ai:operator:use'])).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(requests).toHaveLength(2);
  });
  beforeEach(() => {
    vi.clearAllMocks();
    });
  afterEach(() => vi.unstubAllEnvs());

  it('keeps Course-owned metadata eligible during the Groq operational cutover', async () => {
    const session = vi.spyOn(developmentSessionMod, 'developmentSession').mockReturnValue({
      definition: { operational: true }, allows: () => false,
    } as any);
    const { service, profiles, wire } = setup();
    (service as any).providerAdapter = new OpenAiCompatibleProviderAdapter(new AiProviderRegistry());
    const candidate = { ...groqFixtureProfile(), capability: 'creator-metadata' };
    profiles.getCapabilityCandidates.mockReturnValue([candidate]);
    const metadataInput = { ...input, schema: { ...input.schema, additionalProperties: false } };
    const body = { ...request(), input: metadataInput, inputHash: serviceBodyHash(metadataInput),
      consent: { accepted: true as const, profileVersion: candidate.profileVersion, termsVersion: candidate.termsVersion } };
    try {
      const prepared = await service.prepareCapability('course-service', body, ['ai:metadata:generate']);
      expect(prepared, JSON.stringify(prepared)).toMatchObject({ status: 'PREPARED', model: candidate.model, dispatchCertainty: 'NOT_SENT' });
      expect(wire.generate).not.toHaveBeenCalled();
    } finally { session.mockRestore(); }
  });

  it('prepares a capability without persisting a request, attempt, or usage reservation', async () => {
    const { service, prisma, transport, usage } = setup();
    const body = request();

    await expect(service.prepareCapability('course-service', body, ['ai:metadata:generate'])).resolves.toMatchObject({
      status: 'PREPARED', dispatchCertainty: 'NOT_SENT', requestId: body.requestId, purpose: body.purpose,
      resource: body.resource, profileVersion: body.consent.profileVersion, model: 'openai/gpt-oss-120b',
      requestBytes: { countTokens: 2, generation: 2 },
    });

    expect(prisma.aiProviderRequest.create).not.toHaveBeenCalled();
    expect(prisma.aiProviderAttempt.create).not.toHaveBeenCalled();
    expect(prisma.aiProviderDailyUsage.upsert).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
    expect(usage).toHaveLength(0);
  });

  it('holds Groq dispatch after malformed cost metadata without treating price as eligibility', async () => {
    const { service, prisma } = setup();
    const profile = groqFixtureProfile();
    const pool = (service as any).providerAccountPool(profile);
    prisma.aiProviderAttempt.findFirst.mockResolvedValueOnce({ id: 'durable-anomaly' });
    await expect((service as any).assertOpenAiCompatibleQuota(prisma, profile, pool, 100)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(prisma.aiProviderAttempt.findFirst).toHaveBeenCalledWith({ where: expect.objectContaining({
      AND: expect.arrayContaining([
        { OR: expect.arrayContaining([{ quotaPool: pool }, { request: { projectId: profile.accountAlias } }]), phase: 'GENERATE' },
        { OR: expect.arrayContaining([{ outcome: 'GROQ_COST_MALFORMED_UNRECONCILED' }]) },
      ]),
    }), select: { id: true } });
    await expect((service as any).assertOpenAiCompatibleQuota(prisma, profile, pool, 100)).resolves.toBeUndefined();
  });

  it.each([
    { cost: 'REPORTED', amount: 25n, observed: 25n },
    { cost: 'MISSING', amount: 0n, observed: null },
  ])('persists DeepSeek settlement with $cost cost provenance', async ({ cost, amount, observed }) => {
    const { service, attempts, requests } = setup();
    const requestId = randomUUID();
    const row = { id: randomUUID(), callerService: 'ai-service', requestId, status: 'SETTLED', provider: 'deepseek', dispatchGeneration: 1 };
    requests.push(row);
    const attempt = { id: randomUUID(), attemptId: randomUUID(), requestRowId: row.id, phase: 'GENERATE',
      dispatchState: 'DISPATCHING', reservedUsdMicros: 0n };
    attempts.push(attempt);

    await (service as any).settleBudget(row, attempt, 1, { scopes: [] }, amount, {
      usage: { inputTokens: 10, outputTokens: 5 }, reportedCostStatus: cost, tokenDetails: { cachedTokens: 3, reasoningTokens: 2 },
    }, 'b'.repeat(64));

    expect(attempt).toMatchObject({ dispatchState: 'SETTLED', observedUsdMicros: observed,
      observedInputTokens: 10, observedOutputTokens: 5, outcome: `SETTLED|DEEPSEEK|COST=${cost}|ACCOUNTING=${cost === 'REPORTED' ? 'REPORTED' : cost === 'MALFORMED' ? 'MALFORMED' : 'ESTIMATED'}|CACHED=3|REASONING=2` });
    await expect(service.getUsageProjection('ai-service', requestId)).resolves.toMatchObject({
      costBasis: cost === 'REPORTED' ? 'REPORTED' : 'MISSING', cachedTokens: 3, reasoningTokens: 2,
    });
  });

  it('keeps malformed provider cost unknown when settlement is called directly', async () => {
    const { service, attempts, requests } = setup();
    const requestId = randomUUID();
    const row = { id: randomUUID(), callerService: 'ai-service', requestId, status: 'SETTLED', provider: 'deepseek', dispatchGeneration: 1 };
    requests.push(row);
    const attempt = { id: randomUUID(), attemptId: randomUUID(), requestRowId: row.id, phase: 'GENERATE',
      dispatchState: 'DISPATCHING', reservedUsdMicros: 700n, observedUsdMicros: null };
    attempts.push(attempt);

    await (service as any).settleBudget(row, attempt, 1, { scopes: [] }, 0n, {
      usage: { inputTokens: 10, outputTokens: 5 }, reportedCostStatus: 'MALFORMED',
    }, 'b'.repeat(64));

    expect(attempt).toMatchObject({ dispatchState: 'UNKNOWN', reservedUsdMicros: 700n, observedUsdMicros: null,
      observedInputTokens: 10, observedOutputTokens: 5, outcome: expect.stringContaining('|COST_ANOMALY=UNRECONCILED') });
  });

  it.each([false, true])('waits for Groq read capacity only when it fits the request deadline (too late: %s)', async tooLate => {
    const { service, attempts } = setup();
    const capacity = vi.spyOn(service as any, 'inspectOpenAiCompatibleCapacity')
      .mockResolvedValueOnce({ ok: false, kind: 'WAIT_CAPACITY', dimension: 'TPM', retryAtMs: Date.now() + (tooLate ? 60_000 : 10) })
      .mockResolvedValue({ ok: true });
    const fetched = vi.fn();
    (service as any).providerTransport = { generate: async (_profile: unknown, _body: string, _deadline: number, _signal: unknown,
      beforeFetch: () => Promise<void>) => { await beforeFetch(); fetched(); return { body: {}, responseHash: 'b'.repeat(64) }; } };
    (service as any).providerAdapter = { extract: () => ({ result: { text: 'SQL' }, usage: { inputTokens: 10, outputTokens: 5 } }) };
    const body = { ...request(), purpose: 'companion-text', inputSchema: 'companion.read.v1' } as AiCapabilityRequest;
    const result = await dispatchGroqFixture(service, body, groqFixtureProfile());
    expect(result.status).toBe(tooLate ? 'FAILED' : 'SETTLED');
    expect(fetched).toHaveBeenCalledTimes(tooLate ? 0 : 1);
    expect(attempts).toHaveLength(1);
    expect(attempts[0].dispatchState).toBe(tooLate ? 'NOT_SENT' : 'SETTLED');
    if (!tooLate) expect(capacity.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it('waits for Groq TPM capacity on operator-decision requests when within deadline', async () => {
    const { service, attempts } = setup();
    const capacity = vi.spyOn(service as any, 'inspectOpenAiCompatibleCapacity')
      .mockResolvedValueOnce({ ok: false, kind: 'WAIT_CAPACITY', dimension: 'TPM', retryAtMs: Date.now() + 10 })
      .mockResolvedValue({ ok: true });
    const fetched = vi.fn();
    (service as any).providerTransport = { generate: async (_profile: unknown, _body: string, _deadline: number, _signal: unknown,
      beforeFetch: () => Promise<void>) => { await beforeFetch(); fetched(); return { body: {}, responseHash: 'b'.repeat(64) }; } };
    (service as any).providerAdapter = { extract: () => ({ result: { decision: { kind: 'ask', question: 'Bạn muốn học phần nào?' } }, usage: { inputTokens: 10, outputTokens: 5 } }) };
    const body = { ...request(), purpose: 'operator-decision', inputSchema: 'operator.decision.v1' } as AiCapabilityRequest;
    const result = await dispatchGroqFixture(service, body, { ...groqFixtureProfile(), capability: 'operator-decision' });
    expect(result.status).toBe('SETTLED');
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(attempts).toHaveLength(1);
    expect(attempts[0].dispatchState).toBe('SETTLED');
    expect(capacity.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it('rechecks a lost quota race before sending exactly once', async () => {
    const { service, attempts } = setup();
    const capacity = vi.spyOn(service as any, 'inspectOpenAiCompatibleCapacity')
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: false, kind: 'WAIT_CAPACITY', dimension: 'COOLDOWN', retryAtMs: Date.now() + 10 })
      .mockResolvedValue({ ok: true });
    const fetched = vi.fn();
    (service as any).providerTransport = { generate: async (_profile: unknown, _body: string, _deadline: number, _signal: unknown,
      beforeFetch: () => Promise<void>) => { await beforeFetch(); fetched(); return { body: {}, responseHash: 'b'.repeat(64) }; } };
    (service as any).providerAdapter = { extract: () => ({ result: { decision: { kind: 'ask', question: 'Bạn muốn học phần nào?' } }, usage: { inputTokens: 10, outputTokens: 5 } }) };
    const body = { ...request(), purpose: 'operator-decision', inputSchema: 'operator.decision.v1' } as AiCapabilityRequest;
    const result = await dispatchGroqFixture(service, body, { ...groqFixtureProfile(), capability: 'operator-decision' });
    expect(result.status).toBe('SETTLED');
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(attempts).toHaveLength(1);
    expect(attempts[0].dispatchState).toBe('SETTLED');
    expect(capacity.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it('cancels a Groq read capacity wait before any physical dispatch', async () => {
    const { service, attempts } = setup();
    vi.spyOn(service as any, 'inspectOpenAiCompatibleCapacity').mockResolvedValue({ ok: false, kind: 'WAIT_CAPACITY',
      dimension: 'TPM', retryAtMs: Date.now() + 10_000 });
    const fetched = vi.fn();
    (service as any).providerTransport = { generate: async (_profile: unknown, _body: string, _deadline: number, _signal: unknown,
      beforeFetch: () => Promise<void>) => { await beforeFetch(); fetched(); return { body: {}, responseHash: 'b'.repeat(64) }; } };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10);
    try {
      await expect(dispatchGroqFixture(service, { ...request(), purpose: 'companion-text', inputSchema: 'companion.read.v1' },
        groqFixtureProfile(), controller.signal)).resolves.toMatchObject({ status: 'FAILED' });
      expect(fetched).not.toHaveBeenCalled();
      expect(attempts).toHaveLength(1);
      expect(attempts[0]).toMatchObject({ dispatchState: 'NOT_SENT' });
    } finally { clearTimeout(timer); }
  });

  it('journals known DeepSeek usage beyond its qualification reservation and stops further dispatch', async () => {
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 2, maxOperatorCalls: 2, maxOperatorTools: 8,
      maxCompanionGenerationsPerTurn: 1, maxDecisionInputTokens: 16, maxDecisionOutputTokens: 128, maxUsdMicros: 1_000 });
    const runtime = { mode: 'LIVE', budget, manifest: { qualificationProvider: 'DEEPSEEK' } } as AiQualificationRuntimeConfig;
    const { service, attempts } = setup({}, budget, runtime);
    const base = groqFixtureProfile();
    const deepseek: ProviderProfile = { ...base, provider: 'deepseek', eligibilityState: 'ENABLED', limits: null,
      pricing: { ...base.pricing, inputMicrosPerMillion: 1_000_000n, outputMicrosPerMillion: 1_000_000n } };
    (service as any).providerAdapter = { extract: () => { throw new OpenAiCompatibleProviderError('GENERATE', 'MALFORMED_RESPONSE', undefined, 'SENT',
      { inputTokens: 17, outputTokens: 5 }, 'gen-overrun', 200n, undefined, 'REPORTED'); } };
    (service as any).providerTransport = { generate: async (_profile: unknown, _body: string, _deadline: number, _signal: unknown,
      beforeFetch: () => Promise<void>) => { await beforeFetch(); return { body: {}, responseHash: 'b'.repeat(64) }; } };
    const body = { ...request(), purpose: 'operator-decision' } as AiCapabilityRequest;
    await expect(dispatchGroqFixture(service, body, deepseek)).resolves.toMatchObject({ status: 'FAILED', reason: 'POLICY_DENIED' });
    expect(budget.snapshot()).toMatchObject({ calls: 1, usdMicros: 200, freeProviderCostAnomaly: true,
      providerPhaseCalls: { groqGenerateCalls: 0, deepseekGenerateCalls: 1 } });
    expect(() => budget.reserve({ ...body, requestId: randomUUID() }, 'GENERATE', undefined, Date.now(), 'deepseek'))
      .toThrow('QUALIFICATION_CALL_LIMIT');
    expect(attempts[0]).toMatchObject({ dispatchState: 'SETTLED', observedUsdMicros: 200n,
      outcome: expect.stringContaining('|LIMIT_EXCEEDED') });
  });

  it.each([
    { scenario: 'reported positive cost', actual: 25n, costStatus: 'REPORTED' as const, expected: 'SETTLED', anomaly: false,
      outcome: 'SETTLED' },
    { scenario: 'positive reported cost on a verified free profile', actual: 25n, costStatus: 'REPORTED' as const, expected: 'FAILED',
      anomaly: true, outcome: 'SETTLED', freeTierViolation: true },
    { scenario: 'malformed cost metadata', actual: 0n, costStatus: 'MALFORMED' as const, expected: 'FAILED', anomaly: true,
      outcome: 'COST_ANOMALY=UNRECONCILED', accountingUnknown: true },
    { scenario: 'HTTP200 error envelope with usage and cost', actual: 25n, costStatus: 'REPORTED' as const, expected: 'FAILED', anomaly: false,
      outcome: 'SETTLED', errorEnvelope: true },
    { scenario: 'invalid semantic output with malformed cost', actual: 0n, costStatus: 'MALFORMED' as const, expected: 'FAILED', anomaly: true,
      outcome: 'COST_ANOMALY=UNRECONCILED', semanticFailure: true, accountingUnknown: true },
    { scenario: 'invalid semantic output with missing free cost', actual: 0n, costStatus: 'MISSING' as const, expected: 'FAILED', anomaly: false,
      outcome: 'SETTLED', semanticFailure: true },
    { scenario: 'unified result truncated at the provider limit', actual: 0n, costStatus: 'MISSING' as const, expected: 'FAILED', anomaly: false,
      outcome: 'SETTLED', semanticFailure: true, malformedDetail: 'FINISH_LENGTH', expectedDiagnostic: 'FINISH_LENGTH' },
    { scenario: 'invalid unified result shape', actual: 0n, costStatus: 'MISSING' as const, expected: 'FAILED', anomaly: false,
      outcome: 'SETTLED', semanticFailure: true, malformedDetail: 'INVALID_UNIFIED_RESULT', expectedDiagnostic: 'INVALID_UNIFIED_RESULT' },
    { scenario: 'omitted cost metadata', actual: 0n, costStatus: 'MISSING' as const, expected: 'SETTLED', anomaly: false,
      outcome: 'SETTLED' },
    { scenario: 'cost settlement database failure', actual: 25n, costStatus: 'REPORTED' as const, expected: 'UNKNOWN', anomaly: false,
      outcome: 'GENERATE_GROQ_UNKNOWN_HTTP_NONE|ORIGIN=UNKNOWN|CERTAINTY=UNKNOWN', failedSettlement: true },
  ])('settles $scenario without claiming provider billing reconciliation', async ({ actual, costStatus, errorEnvelope, semanticFailure, expected,
    anomaly, outcome, failedSettlement, freeTierViolation, accountingUnknown, malformedDetail, expectedDiagnostic }) => {
    const qualificationBudget = new QualificationCallBudget({ maxPhysicalCalls: 48, maxOperatorCalls: 6, maxOperatorTools: 8,
      maxCompanionGenerationsPerTurn: 1, maxGenerateCalls: 42, maxCountTokensCalls: 6, maxGroqGenerateCalls: 36 });
    const { service, profiles, transport, prisma, attempts, usage } = setup({}, qualificationBudget);
    const profile = actual > 0n && !freeTierViolation || accountingUnknown ? { ...groqFixtureProfile(), freeTier: false,
      pricing: { ...groqFixtureProfile().pricing, inputMicrosPerMillion: 1_000_000n, outputMicrosPerMillion: 1_000_000n } }
      : groqFixtureProfile();
    prisma.aiProviderAttempt.findFirst = vi.fn(async () => attempts.find(item =>
      item.dispatchState === 'UNKNOWN' || item.outcome === 'GROQ_COST_MALFORMED_UNRECONCILED'
      || item.outcome?.includes('|COST=MALFORMED') || item.outcome?.includes('|COST_ANOMALY=UNRECONCILED')) ?? null) as any;
    if (failedSettlement) vi.spyOn(service as any, 'settleBudget').mockRejectedValueOnce(new Error('settlement unavailable'));
    (service as any).providerAdapter = {
      prepare: vi.fn(() => ({ kind: 'OPERATOR', countTokensBody: '{}', generationBody: '{}', maxOutputTokens: 128, inputEstimateTokens: 16 })),
      extract: vi.fn(() => {
        if (errorEnvelope || semanticFailure) throw new OpenAiCompatibleProviderError('GENERATE', 'MALFORMED_RESPONSE', undefined, 'SENT',
          { inputTokens: 10, outputTokens: 5 }, 'gen-1', actual > 0n ? actual : undefined, undefined, costStatus, malformedDetail);
        return { result: { decision: { kind: 'reply', text: 'Done' } }, usage: { inputTokens: 10, outputTokens: 5 },
          responseHash: 'b'.repeat(64), providerRequestId: 'gen-1', ...(costStatus === 'REPORTED' ? { actualUsdMicros: actual } : {}),
          reportedCostStatus: costStatus };
      }),
    };
    const generate = vi.fn(async (_profile: unknown, _body: string, _deadline: number, _signal: unknown, beforeFetch?: () => Promise<void>) => {
      await beforeFetch?.();
      return { body: errorEnvelope ? { id: 'gen-1', error: { message: 'private detail' } } : { id: 'gen-1' }, responseHash: 'b'.repeat(64) };
    });
    (service as any).providerTransport = { generate };
    const requestId = randomUUID(); const taskId = randomUUID();
    const input = { reviewedGoal: 'Explain SELECT 1', checkpoint: { observations: [] },
      toolSchemas: [{ name: 'reply_to_user' }, { name: 'ask_user' }, { name: 'stop_operator' }], sourceRefs: [], policyVersion: 'or-policy-v1' };
    const body = { ...request(requestId), purpose: 'operator-decision', resource: { kind: 'OPERATOR_TASK', id: taskId, revision: 1 },
      provenance: { source: 'SYSTEM', requestId, taskId, actorId: 'operator-owner-1' }, inputHash: serviceBodyHash(input),
      inputSchema: 'operator.decision.v1', dataPolicy: 'GENERAL', input,
      consent: { accepted: true, profileVersion: profile.profileVersion, termsVersion: profile.termsVersion },
      backupConsent: { accepted: true, profileVersion: profile.profileVersion, termsVersion: profile.termsVersion } } as any;

    const result = await dispatchGroqFixture(service, body, profile);

    expect(result.status).toBe(expected);
    if ((errorEnvelope || semanticFailure) && expected === 'FAILED' && costStatus !== 'REPORTED' && costStatus !== 'MALFORMED') {
      expect(result.reason).toBe('PROVIDER_RESPONSE_INVALID');
    }
    if (expected === 'FAILED' && (errorEnvelope || semanticFailure)) {
      expect(attempts[0]?.dispatchState).toBe(accountingUnknown ? 'UNKNOWN' : 'SETTLED');
      expect(result.usage).toMatchObject({ inputTokens: 10, outputTokens: 5 });
      await expect(service.getCapabilityRequest('ai-service', 'operator-decision', requestId, ['ai:operator:use']))
        .resolves.toMatchObject({ status: 'FAILED', usage: { inputTokens: 10, outputTokens: 5 } });
    }
    if (expectedDiagnostic) {
      expect(attempts[0]?.outcome).toContain(`|DIAG=${expectedDiagnostic}`);
      await expect(service.getUsageProjection('ai-service', requestId)).resolves.toMatchObject({
        providerFailure: { category: 'MALFORMED_RESPONSE', errorOrigin: 'VALIDATION', diagnostic: expectedDiagnostic },
      });
    }
    const accountingHeld = failedSettlement || accountingUnknown;
    expect(usage.some(row => row.actualUsdMicros === (accountingHeld ? 0n : actual)
      && (accountingHeld ? row.reservedUsdMicros > 0n : row.reservedUsdMicros === 0n))).toBe(true);
    expect(qualificationBudget.snapshot().freeProviderCostAnomaly).toBe(anomaly);
    expect(attempts[0]?.outcome).toContain(outcome);
    if (accountingUnknown) {
      expect(attempts[0]).toMatchObject({ dispatchState: 'UNKNOWN', observedInputTokens: 10, observedOutputTokens: 5 });
      expect(attempts[0]?.observedUsdMicros ?? null).toBeNull();
      expect(qualificationBudget.snapshot()).toMatchObject({ reserved: { inputTokens: 16, outputTokens: 128 } });
    }
    if (freeTierViolation) expect(attempts[0]?.outcome).toContain('|COST_ANOMALY=UNRECONCILED');
    if (accountingHeld) {
      const nextWorker = new AiCapabilityService(prisma as never, {} as never);
      await expect((nextWorker as any).assertOpenAiCompatibleQuota(prisma, profile, (service as any).providerAccountPool(profile), 100)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(attempts[0]?.dispatchState).toBe('UNKNOWN');
    }
    if (anomaly) expect(() => qualificationBudget.reserve({ ...body, requestId: randomUUID() }, 'GENERATE', undefined, Date.now(), 'groq'))
      .toThrow('QUALIFICATION_CALL_LIMIT');
    if (freeTierViolation) await expect((service as any).assertOpenAiCompatibleQuota(prisma, profile,
      (service as any).providerAccountPool(profile), 100)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(transport.generate).not.toHaveBeenCalled();
    expect(generate).toHaveBeenCalledOnce();
    expect(attempts.map(({ phase }) => phase)).toEqual(['GENERATE']);
    expect(prisma.aiProviderRequest.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      provider: 'groq', model: 'openai/gpt-oss-120b', projectId: 'approved-alias',
    }) }));
  });

  it.each([
    { scenario: 'HTTP 429 rate limit', error: () => new OpenAiCompatibleProviderError('GENERATE', 'RATE_LIMIT_EXCEEDED', 429, 'SENT'),
      expectedReason: 'QUOTA_EXCEEDED', expected: 'FAILED' as const, costAnomaly: false, expectedCategory: 'RATE_LIMIT_EXCEEDED', expectedStatus: 429 },
    { scenario: 'HTTP 401 authentication failure', error: () => new OpenAiCompatibleProviderError('GENERATE', 'AUTH_FAILED', 401, 'SENT',
      undefined, undefined, undefined, 'PROVIDER', 'MISSING', undefined, undefined, undefined, 'PRE_GENERATION'),
      expectedReason: 'FORBIDDEN', expected: 'FAILED' as const, costAnomaly: false, expectedCategory: 'AUTH_FAILED', expectedStatus: 401 },
    { scenario: 'HTTP 403 authorization failure', error: () => new OpenAiCompatibleProviderError('GENERATE', 'AUTH_FAILED', 403, 'SENT',
      undefined, undefined, undefined, 'PROVIDER', 'MISSING', undefined, undefined, undefined, 'PRE_GENERATION'),
      expectedReason: 'FORBIDDEN', expected: 'FAILED' as const, costAnomaly: false, expectedCategory: 'AUTH_FAILED', expectedStatus: 403 },
    { scenario: 'HTTP 404 endpoint unavailable', error: () => new OpenAiCompatibleProviderError('GENERATE', 'UNKNOWN', 404, 'SENT'),
      expectedReason: 'UNAVAILABLE', expected: 'FAILED' as const, costAnomaly: false, expectedCategory: 'UNKNOWN', expectedStatus: 404 },
    { scenario: 'HTTP 408 request timeout', error: () => new OpenAiCompatibleProviderError('GENERATE', 'UNKNOWN', 408, 'SENT'),
      expectedReason: 'UNKNOWN_OUTCOME', expected: 'FAILED' as const, costAnomaly: false, expectedCategory: 'UNKNOWN', expectedStatus: 408 },
    { scenario: 'HTTP 499 client closed', error: () => new OpenAiCompatibleProviderError('GENERATE', 'UNKNOWN', 499, 'SENT'),
      expectedReason: 'UNKNOWN_OUTCOME', expected: 'FAILED' as const, costAnomaly: false, expectedCategory: 'UNKNOWN', expectedStatus: 499 },
    { scenario: 'HTTP 503 transient error', error: () => new OpenAiCompatibleProviderError('GENERATE', 'TRANSIENT_SERVER_ERROR', 503, 'SENT'),
      expectedReason: 'UNAVAILABLE', expected: 'UNKNOWN' as const, costAnomaly: false, expectedCategory: 'TRANSIENT_SERVER_ERROR', expectedStatus: 503 },
    { scenario: 'HTTP 504 gateway timeout', error: () => new OpenAiCompatibleProviderError('GENERATE', 'TRANSIENT_SERVER_ERROR', 504, 'SENT'),
      expectedReason: 'UNAVAILABLE', expected: 'UNKNOWN' as const, costAnomaly: false, expectedCategory: 'TRANSIENT_SERVER_ERROR', expectedStatus: 504 },
    { scenario: 'HTTP 524 gateway timeout', error: () => new OpenAiCompatibleProviderError('GENERATE', 'TRANSIENT_SERVER_ERROR', 524, 'SENT',
      undefined, undefined, undefined, 'PROVIDER', 'MISSING', undefined, undefined, undefined, 'POST_GENERATION'),
      expectedReason: 'UNAVAILABLE', expected: 'UNKNOWN' as const, costAnomaly: false, expectedCategory: 'TRANSIENT_SERVER_ERROR', expectedStatus: 524 },
    { scenario: 'mid-stream timeout after HTTP 200 headers', error: () => new OpenAiCompatibleProviderError('GENERATE', 'LOCAL_DEADLINE_EXCEEDED', 200, 'UNKNOWN'),
      expectedReason: 'UNKNOWN_OUTCOME', expected: 'UNKNOWN' as const, costAnomaly: false, expectedCategory: 'LOCAL_DEADLINE_EXCEEDED', expectedStatus: 200 },
    { scenario: 'mid-stream abort after HTTP 200 headers', error: () => new OpenAiCompatibleProviderError('GENERATE', 'CALLER_ABORTED', 200, 'UNKNOWN'),
      expectedReason: 'UNKNOWN_OUTCOME', expected: 'UNKNOWN' as const, costAnomaly: false, expectedCategory: 'CALLER_ABORTED', expectedStatus: 200 },
    { scenario: 'HTTP 200 MISSING_USAGE', error: () => new OpenAiCompatibleProviderError('GENERATE', 'MALFORMED_RESPONSE', undefined, 'SENT', undefined,
      'gen-missing-usage', undefined, undefined, 'MISSING', 'MISSING_USAGE'), expectedReason: 'PROVIDER_RESPONSE_INVALID',
      expected: 'FAILED' as const, costAnomaly: false, providerRequestId: 'gen-missing-usage', responseHash: 'c'.repeat(64),
      expectedCategory: 'MALFORMED_RESPONSE' },
    { scenario: 'HTTP 200 missing usage with positive cost', error: () => new OpenAiCompatibleProviderError('GENERATE', 'MALFORMED_RESPONSE', undefined,
      'SENT', undefined, 'gen-positive-cost', 25n, 'VALIDATION', 'REPORTED'), expectedReason: 'PROVIDER_RESPONSE_INVALID', expected: 'FAILED' as const,
      costAnomaly: false, observedUsdMicros: 25n, providerRequestId: 'gen-positive-cost', responseHash: 'c'.repeat(64),
      expectedCategory: 'MALFORMED_RESPONSE' },
    { scenario: 'HTTP 200 missing usage with malformed cost', error: () => new OpenAiCompatibleProviderError('GENERATE', 'MALFORMED_RESPONSE', undefined,
      'SENT', undefined, 'gen-malformed-cost', undefined, 'VALIDATION', 'MALFORMED', 'COST_MALFORMED'), expectedReason: 'POLICY_DENIED',
      expected: 'FAILED' as const, costAnomaly: true, providerRequestId: 'gen-malformed-cost', responseHash: 'c'.repeat(64),
      expectedCategory: 'MALFORMED_RESPONSE' },
    { scenario: 'local pre-dispatch error P2028', error: () => Object.assign(new Error('private database details'), {code:'P2028',providerStatus:undefined}),
      expectedReason:'UNAVAILABLE',expected:'FAILED' as const,costAnomaly:false,starts:false,expectedLocalCode:'P2028' },
    { scenario: 'local pre-dispatch error untrusted code', error: () => Object.assign(new Error('private database details'), {code:'private-code-value',providerStatus:undefined}),
      expectedReason:'UNAVAILABLE',expected:'FAILED' as const,costAnomaly:false,starts:false,expectedLocalCode:'UNCLASSIFIED' },
    { scenario: 'pre-dispatch NOT_SENT', error: () => new OpenAiCompatibleProviderError('GENERATE', 'TRANSPORT_FAILURE', undefined, 'NOT_SENT'),
      expectedReason: 'UNAVAILABLE', expected: 'FAILED' as const, costAnomaly: false, starts: false },
  ])('preserves Groq $scenario usage certainty and reservation', async ({ error, expectedReason, expected, costAnomaly, observedUsdMicros,
    providerRequestId, responseHash, expectedCategory, expectedStatus, starts = true, expectedLocalCode }) => {
    const expiresAtMs = Date.now() + 60_000;
    const budgetLimits = { maxPhysicalCalls: 48, maxOperatorCalls: 6, maxOperatorTools: 8,
      maxCompanionGenerationsPerTurn: 1, maxGenerateCalls: 42, maxCountTokensCalls: 6, maxGroqGenerateCalls: 36,
      maxInputTokens: 16, maxOutputTokens: 128, expiresAtMs };
    const qualificationBudget = new QualificationCallBudget(budgetLimits);
    const { service, profiles, prisma, attempts, usage } = setup({}, qualificationBudget);
    const profile = { ...groqFixtureProfile(), freeTier: false,
      pricing: { ...groqFixtureProfile().pricing, inputMicrosPerMillion: 1_000_000n, outputMicrosPerMillion: 1_000_000n } };
    prisma.aiProviderAttempt.findFirst = vi.fn(async () => attempts.find(item =>
      item.outcome === 'GROQ_COST_MALFORMED_UNRECONCILED'
      || item.outcome?.includes('|COST=MALFORMED') || item.outcome?.includes('|COST_ANOMALY=UNRECONCILED')) ?? null) as any;
    (service as any).providerAdapter = {
      prepare: vi.fn(() => ({ kind: 'OPERATOR', countTokensBody: '{}', generationBody: '{}', maxOutputTokens: 128, inputEstimateTokens: 16 })),
      extract: vi.fn(() => { throw error(); }),
    };
    const generate = vi.fn(async (_profile: unknown, _body: string, _deadline: number, _signal: unknown, beforeFetch?: () => Promise<void>) => {
      if (starts) await beforeFetch?.();
      const err = error();
      if (err.providerStatus || !starts) throw err;
      return { body: { id: 'gen-missing-usage' }, responseHash: 'c'.repeat(64) };
    });
    (service as any).providerTransport = {
      generate,
    };
    const requestId = randomUUID(); const taskId = randomUUID();
    const input = { reviewedGoal: 'Explain SELECT 1', checkpoint: { observations: [] }, toolSchemas: [{ name: 'reply_to_user' }], sourceRefs: [], policyVersion: 'or-policy-v1' };
    const body = { ...request(requestId), purpose: 'operator-decision', resource: { kind: 'OPERATOR_TASK', id: taskId, revision: 1 },
      provenance: { source: 'SYSTEM', requestId, taskId, actorId: 'operator-owner-1' }, inputHash: serviceBodyHash(input),
      inputSchema: 'operator.decision.v1', dataPolicy: 'GENERAL', input,
      consent: { accepted: true, profileVersion: profile.profileVersion, termsVersion: profile.termsVersion },
      backupConsent: { accepted: true, profileVersion: profile.profileVersion, termsVersion: profile.termsVersion } } as any;

    const result = await dispatchGroqFixture(service, body, profile);
    const accountingUnknown = starts && observedUsdMicros === undefined;

    expect(result.status).toBe(expected);
    expect(result.reason).toBe(expectedReason);
    if(expectedLocalCode){
      expect(attempts[0]?.outcome).toContain('|STAGE=PREPARE|');
      expect(attempts[0]?.outcome).toContain(`GROQ_LOCAL_FAILURE|LOCAL_CODE=${expectedLocalCode}`);
      expect(JSON.stringify({result,attempts},(_key,value)=>typeof value==='bigint'?value.toString():value)).not.toMatch(/private database details|private-code-value/);
    }

    expect(attempts[0]?.dispatchState).toBe(accountingUnknown ? 'UNKNOWN' : starts ? 'SETTLED' : 'NOT_SENT');
    expect(attempts[0]?.observedInputTokens).toBe(starts ? null : 0);
    expect(attempts[0]?.observedOutputTokens).toBe(starts ? null : 0);
    expect(attempts[0]?.observedUsdMicros ?? null).toBe(starts ? observedUsdMicros ?? null : 0n);
    expect(attempts[0]?.providerRequestId ?? null).toBe(providerRequestId ?? null);
    expect(attempts[0]?.responseHash ?? null).toBe(responseHash ?? null);
    if (observedUsdMicros !== undefined) expect(usage.every(row => row.actualUsdMicros === observedUsdMicros && row.reservedUsdMicros === 0n)).toBe(true);
    if (expected === 'UNKNOWN') {
      await expect(service.getUsageProjection('ai-service', requestId)).resolves.toMatchObject({
        providerFailure: {
          provider: 'groq',
          phase: 'GENERATE',
          category: expectedCategory,
          ...(expectedStatus !== undefined ? { providerStatus: expectedStatus } : {}),
        },
      });
    }
    if (expected === 'UNKNOWN' && observedUsdMicros !== undefined) {
      await expect(service.getUsageProjection('ai-service', requestId)).resolves.toMatchObject({ dispatchCertainty: 'SENT',
        actualUsdMicros: observedUsdMicros.toString(), reservedUsdMicros: '0' });
    }
    expect(qualificationBudget.snapshot().freeProviderCostAnomaly).toBe(costAnomaly);
    if (accountingUnknown) {
      const snapshot = qualificationBudget.snapshot();
      expect(snapshot).toMatchObject({ calls: 1, generateCalls: 1, providerPhaseCalls: { groqGenerateCalls: 1 },
        reserved: { inputTokens: 16, outputTokens: 128 }, windowDeadlineMs: expiresAtMs });
      const carried = new QualificationCallBudget(budgetLimits, true, snapshot);
      expect(carried.snapshot()).toMatchObject({ calls: 1, generateCalls: 1, providerPhaseCalls: { groqGenerateCalls: 1 },
        reserved: { inputTokens: 16, outputTokens: 128 }, windowDeadlineMs: expiresAtMs });
      expect(() => carried.reserve({ ...body, requestId: randomUUID(), resource: { kind: 'OPERATOR_TASK', id: randomUUID(), revision: 1 } },
        'GENERATE', { inputTokens: 1, outputTokens: 1, usdMicros: 0 }, Date.now(), 'groq')).toThrow('QUALIFICATION_CALL_LIMIT');
      if (costAnomaly) await expect((service as any).assertOpenAiCompatibleQuota(prisma, profile, (service as any).providerAccountPool(profile), 100)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      if (expected === 'UNKNOWN') {
        await expect(service.getCapabilityRequest('ai-service', 'operator-decision', body.requestId, ['ai:operator:use']))
          .resolves.toMatchObject({ status: 'UNKNOWN' });
      }
      expect(generate).toHaveBeenCalledOnce();
    } else {
      expect(qualificationBudget.snapshot()).toMatchObject({ calls: starts ? 1 : 0, generateCalls: starts ? 1 : 0,
        providerPhaseCalls: { groqGenerateCalls: starts ? 1 : 0 },
        ...(starts ? { inputTokens: 16, outputTokens: 128 } : { reserved: { inputTokens: 0, outputTokens: 0 } }) });
      await expect((service as any).assertOpenAiCompatibleQuota(prisma, profile, (service as any).providerAccountPool(profile), 100)).resolves.toBeUndefined();
    }
    expect(generate).toHaveBeenCalledOnce();
  });

  it('returns a safe NOT_SENT diagnostic for invalid capability input without persistence', async () => {
    const { service, prisma, transport } = setup();

    await expect(service.prepareCapability('course-service', {}, ['ai:metadata:generate'])).resolves.toEqual({
      status: 'NOT_SENT', dispatchCertainty: 'NOT_SENT', code: 'INVALID_INPUT',
    });

    expect(prisma.aiProviderRequest.create).not.toHaveBeenCalled();
    expect(prisma.aiProviderAttempt.create).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('does not assign fresh dispatch certainty when the request identity already exists', async () => {
    const { service, requests, transport } = setup();
    const body = request();
    const provenance = { ...body.provenance };
    delete (provenance as Record<string, unknown>).traceId;
    const payloadHash = serviceBodyHash({ purpose: body.purpose, resource: body.resource ?? null, provenance,
      inputHash: body.inputHash, inputSchema: body.inputSchema, dataPolicy: body.dataPolicy, consent: body.consent,
      input: body.input, options: body.options });
    requests.push({ id: randomUUID(), callerService: 'course-service', requestId: body.requestId, inputHash: payloadHash,
      capability: body.purpose, status: 'UNKNOWN', attempts: [] });

    await expect(service.prepareCapability('course-service', body, ['ai:metadata:generate'])).resolves.toEqual({
      status: 'REJECTED', code: 'REQUEST_EXISTS',
    });
    const changedInput = { ...(body.input as Record<string, unknown>), prompt: 'different prompt' };
    await expect(service.prepareCapability('course-service', { ...body, input: changedInput,
      inputHash: serviceBodyHash(changedInput) }, ['ai:metadata:generate'], { runId: randomUUID(), actorId: 'foreign',
      resource: { kind: 'COURSE', id: body.resource!.id }, requestId: body.requestId, mode: 'CHECK' })).resolves.toEqual({
      status: 'REJECTED', code: 'REQUEST_EXISTS',
    });
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('prepares actorless GENERAL Companion only after matching persisted turn ownership', async () => {
    const { service, prisma, transport } = setup();
    const requestId = randomUUID();
    const turnId = randomUUID();
    const conversationId = randomUUID();
    const input = { approvedProfile: { id: 'companion.default', version: 'profile-v1' }, query: 'Explain this topic',
      messages: [], passages: [], retrievalReason: 'NO_MATCH' as const };
    const body = { ...request(requestId), purpose: 'companion-text' as const, resource: { kind: 'COMPANION_TURN' as const, id: turnId },
      provenance: { source: 'SYSTEM' as const, requestId, conversationId, turnId }, inputSchema: 'companion.generation.v1',
      input, inputHash: serviceBodyHash(input) };
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'learner-1', conversationId,
      conversation: { ownerId: 'learner-1' } });

    await expect(service.prepareCapability('ai-service', body, ['ai:companion:use'])).resolves.toMatchObject({
      status: 'PREPARED', dispatchCertainty: 'NOT_SENT', requestId, purpose: 'companion-text', resource: body.resource,
    });

    expect(prisma.learningCompanionTurn.findUnique).toHaveBeenCalledOnce();
    expect(prisma.aiProviderRequest.create).not.toHaveBeenCalled();
    expect(prisma.aiProviderAttempt.create).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('binds a derived Companion capability request to the manifest turn owner and admission identity', async () => {
    const actorId = 'learner-1';
    const conversationId = randomUUID();
    const conversationRequestId = randomUUID();
    const turnId = randomUUID();
    const turnRequestId = randomUUID();
    const capabilityRequestId = deriveCompanionCapabilityRequestId(actorId, turnId);
    const manifest = { version: 1 as const, runId: randomUUID(), actorId, mode: 'CHECK' as const,
      requestIds: { conversationCreate: conversationRequestId, companion: [turnRequestId, randomUUID()] as [string, string], operator: randomUUID() },
      resources: { conversationId },
      limits: { maxPhysicalCalls: 6, maxOperatorCalls: 1 as const, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 as const } };
    const runtime: AiQualificationRuntimeConfig = { manifest, mode: 'CHECK',
      budget: new QualificationCallBudget(manifest.limits) };
    const { service, prisma, transport } = setup({}, runtime.budget, runtime);
    const input = { approvedProfile: { id: 'companion.default', version: 'profile-v1' }, query: 'Explain this topic',
      messages: [], passages: [], retrievalReason: 'NO_MATCH' as const };
    const body = { ...request(capabilityRequestId), purpose: 'companion-text' as const,
      resource: { kind: 'COMPANION_TURN' as const, id: turnId, revision: 1 },
      provenance: { source: 'SYSTEM' as const, requestId: capabilityRequestId, conversationId, turnId },
      inputSchema: 'companion.generation.v1', input, inputHash: serviceBodyHash(input) };
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: actorId, requestId: turnRequestId, revision: 1, conversationId,
      conversation: { ownerId: actorId, requestId: conversationRequestId } });

    await expect(service.prepareCapability('ai-service', body, ['ai:companion:use'], { runId: manifest.runId, actorId,
      resource: body.resource, requestId: capabilityRequestId, mode: 'CHECK' })).resolves.toMatchObject({
      status: 'PREPARED', requestId: capabilityRequestId,
    });
    runtime.manifest.resources = { conversationId, turnIds: [randomUUID(), randomUUID()] };
    await expect(service.prepareCapability('ai-service', body, ['ai:companion:use'], { runId: manifest.runId, actorId,
      resource: body.resource, requestId: capabilityRequestId, mode: 'CHECK' })).resolves.toEqual({
      status: 'NOT_SENT', dispatchCertainty: 'NOT_SENT', code: 'FORBIDDEN',
    });
    runtime.manifest.resources = { conversationId };
    runtime.manifest.scope = 'OPERATOR_ONLY';
    await expect(service.prepareCapability('ai-service', body, ['ai:companion:use'], { runId: manifest.runId, actorId,
      resource: body.resource, requestId: capabilityRequestId, mode: 'CHECK' })).resolves.toEqual({
      status: 'NOT_SENT', dispatchCertainty: 'NOT_SENT', code: 'FORBIDDEN',
    });
    delete runtime.manifest.scope;
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: actorId, requestId: turnRequestId, revision: 2, conversationId,
      conversation: { ownerId: actorId, requestId: conversationRequestId } });
    await expect(service.prepareCapability('ai-service', body, ['ai:companion:use'], { runId: manifest.runId, actorId,
      resource: body.resource, requestId: capabilityRequestId, mode: 'CHECK' })).resolves.toEqual({
      status: 'NOT_SENT', dispatchCertainty: 'NOT_SENT', code: 'FORBIDDEN',
    });
    await expect(service.submitCapability('ai-service', body, ['ai:companion:use'])).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(prisma.aiProviderRequest.create).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('rejects stale Operator revision before qualification preparation writes', async () => {
    const actorId = 'learner-1';
    const taskId = randomUUID();
    const admissionRequestId = randomUUID();
    const requestId = deriveOperatorCapabilityRequestId(taskId, 1);
    const manifest = { version: 1 as const, runId: randomUUID(), actorId, mode: 'CHECK' as const,
      requestIds: { conversationCreate: randomUUID(), companion: [randomUUID(), randomUUID()] as [string, string], operator: admissionRequestId },
      resources: { conversationId: randomUUID(), turnIds: [randomUUID(), randomUUID()] },
      limits: { maxPhysicalCalls: 6, maxOperatorCalls: 1 as const, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 as const } };
    const runtime: AiQualificationRuntimeConfig = { manifest, mode: 'CHECK', budget: new QualificationCallBudget(manifest.limits) };
    const { service, prisma, transport } = setup({}, runtime.budget, runtime);
    const base = request(requestId);
    const body = { ...base, purpose: 'operator-decision' as const, resource: { kind: 'OPERATOR_TASK' as const, id: taskId, revision: 1 },
      provenance: { source: 'SYSTEM' as const, requestId, taskId, actorId } };
    prisma.learningOperatorTask.findUnique.mockResolvedValue({ ownerId: actorId, requestId: admissionRequestId, taskRevision: 2,
      decisionCount: 0, checkpoint: null });

    await expect(service.prepareCapability('ai-service', body, ['ai:operator:use'], { runId: manifest.runId, actorId,
      resource: body.resource, requestId, mode: 'CHECK' })).resolves.toEqual({
      status: 'NOT_SENT', dispatchCertainty: 'NOT_SENT', code: 'FORBIDDEN',
    });
    prisma.learningOperatorTask.findUnique.mockResolvedValue({ ownerId: actorId, requestId: admissionRequestId, taskRevision: 1,
      decisionCount: 0, checkpoint: null });
    const actorless = { ...body, provenance: { ...body.provenance, actorId: undefined } };
    await expect(service.prepareCapability('ai-service', actorless, ['ai:operator:use'], { runId: manifest.runId, actorId,
      resource: body.resource, requestId, mode: 'CHECK' })).resolves.toEqual({
      status: 'NOT_SENT', dispatchCertainty: 'NOT_SENT', code: 'FORBIDDEN',
    });
    await expect(service.prepareCapability('ai-service', body, ['ai:operator:use'], { runId: manifest.runId, actorId,
      resource: body.resource, requestId, mode: 'CHECK' })).resolves.toMatchObject({ status: 'PREPARED', requestId });
    runtime.manifest.resources = { ...manifest.resources, taskId: randomUUID() };
    await expect(service.prepareCapability('ai-service', body, ['ai:operator:use'], { runId: manifest.runId, actorId,
      resource: body.resource, requestId, mode: 'CHECK' })).resolves.toEqual({
      status: 'NOT_SENT', dispatchCertainty: 'NOT_SENT', code: 'FORBIDDEN',
    });
    expect(prisma.aiProviderRequest.create).not.toHaveBeenCalled();
    expect(prisma.aiProviderAttempt.create).not.toHaveBeenCalled();
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('checks transport readiness and the reserved phase before each dispatch marker', async () => {
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 6, maxOperatorCalls: 1,
      maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 });
    const { service, transport, prisma } = setup({}, budget);
    const body = companionReadRequest();
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'learner-1', conversationId: body.provenance.conversationId,
      conversation: { ownerId: 'learner-1' } });
    const order: string[] = [];
    const readiness = vi.spyOn(transport, 'assertReady').mockImplementation((_profile, _body, phase) => { order.push(`ready:${phase}`); });
    const assertReserved = budget.assertReserved.bind(budget);
    const reserved = vi.spyOn(budget, 'assertReserved').mockImplementation((request, phase) => {
      order.push(`reserved:${phase}`); assertReserved(request, phase);
    });
    const markDispatched = (service as any).markDispatched.bind(service);
    const mark = vi.spyOn(service as any, 'markDispatched').mockImplementation(async (...args: any[]) => {
      order.push(`mark:${args[1].phase}`); await markDispatched(...args);
    });

    await service.submitCapability('ai-service', body, ['ai:companion:use']);

    expect(order).toEqual(['ready:GENERATE', 'reserved:GENERATE', 'mark:GENERATE']);
    expect(readiness).toHaveBeenCalledTimes(1);
    expect(reserved).toHaveBeenCalledTimes(1);
    expect(mark).toHaveBeenCalledTimes(1);
  });

  it('blocks another provider decision on a Tranche A resource before count dispatch', async () => {
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 6, maxOperatorCalls: 1,
      maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 });
    const { service, transport, prisma } = setup({}, budget);
    const first = companionReadRequest();
    const turnId = first.resource!.id;
    const conversationId = first.provenance.conversationId!;
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'learner-1', conversationId,
      conversation: { ownerId: 'learner-1' } });
    const nextRead = companionReadRequest();
    const second = { ...nextRead, resource: { kind: 'COMPANION_TURN' as const, id: turnId, revision: 2 },
      provenance: { ...nextRead.provenance, conversationId, turnId } };

    await expect(service.submitCapability('ai-service', first, ['ai:companion:use']))
      .resolves.toMatchObject({ status: 'SETTLED' });
    await expect(service.submitCapability('ai-service', second, ['ai:companion:use']))
      .resolves.toMatchObject({ status: 'FAILED', reason: 'QUOTA_EXCEEDED' });
    expect(transport.generate).toHaveBeenCalledTimes(1);
    expect(budget.physicalCalls).toBe(1);
  });

  it('releases a prewire count reservation when attempt creation fails', async () => {
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 6, maxOperatorCalls: 6,
      maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 3 });
    const { service, transport, prisma } = setup({}, budget);
    const failed = companionReadRequest();
    const conversationId = failed.provenance.conversationId!;
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'learner-1', conversationId,
      conversation: { ownerId: 'learner-1' } });
    prisma.aiProviderAttempt.create.mockRejectedValueOnce(new Error('synthetic attempt write failure'));

    await expect(service.submitCapability('ai-service', failed, ['ai:companion:use'])).rejects.toThrow();
    const next = companionReadRequest();
    const nextRequest = { ...next, resource: { ...next.resource!, id: failed.resource!.id },
      provenance: { ...next.provenance, conversationId, turnId: failed.resource!.id } };
    await expect(service.submitCapability('ai-service', nextRequest, ['ai:companion:use']))
      .resolves.toMatchObject({ status: 'SETTLED' });
    expect(transport.generate).toHaveBeenCalledOnce();
    expect(budget.physicalCalls).toBe(1);
  });



  it('rejects routing metadata that does not match the bounded input before selecting or dispatching', async () => {
    const { service, requests, quota, transport } = setup();
    await expect(service.submitCapability('ai-service', { ...companionReadRequest(), routingRequirements: {
      version: 1, mode: 'COMPOSED', sourceCount: 2, requiresSynthesis: true, unresolvedReferent: false, reasoning: 'STANDARD',
    } }, ['ai:companion:use'])).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(requests).toHaveLength(0);
    });


  it('never dispatches aggregate preflight candidates when a v1 Agent request omits routing metadata', async () => {
    const { service, profiles, quota, transport, prisma } = setup();
    const body = companionReadRequest();
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'learner-1', conversationId: body.provenance.conversationId,
      conversation: { ownerId: 'learner-1' } });
    profiles.getCapabilityCandidates.mockReturnValue([{ ...profile('project-a'), agentRoutingEnabled: true }] as any);
    await expect(service.submitCapability('ai-service', body, ['ai:companion:use']))
      .rejects.toMatchObject({ code: 'INVALID_INPUT' });
    });

  it('rejects an unconfigured qualification run before selection or provider dispatch', async () => {
    const { service, quota, transport } = setup();
    await expect(service.submitCapability('ai-service', { ...companionReadRequest(), routingRequirements: {
      version: 1, mode: 'SINGLE_STEP', sourceCount: 0, requiresSynthesis: false, unresolvedReferent: false, reasoning: 'STANDARD',
    }, routingQualificationV1: { version: 1, runId: randomUUID() } }, ['ai:companion:use']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    });


  it('keeps the approved Owner consent profile available while inference capacity is unavailable', async () => {
    const { service, quota } = setup();
    vi.spyOn(service as any, 'inspectOpenAiCompatibleCapacity').mockResolvedValue({ ok: false, kind: 'UNAVAILABLE', reason: 'UNAVAILABLE' });
    await expect(service.getCapabilityProfile('operator-decision', ['ai:operator:use']))
      .resolves.toMatchObject({ enabled: true, configured: true });
    await expect(service.assertCapabilityAvailable('operator-decision', ['ai:operator:use']))
      .rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('exposes only the pinned DeepSeek consent in a supervised Operator qualification', async () => {
    const env = { NODE_ENV: 'development', DEEPSEEK_API_KEY: 'unit-only', DEEPSEEK_BASE_URL: 'https://example.com/v1',
      DEEPSEEK_MODEL: 'deepseek-v4-flash', DEEPSEEK_ACCOUNT_ALIAS: 'qualification-account' };
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
    for (const key of ['VIBI_API_KEY', 'VIBI_BASE_URL', 'VIBI_MODEL', 'AI_PROVIDER_DISPATCH_ENABLED']) vi.stubEnv(key, undefined);
    vi.stubEnv('AI_QUALIFICATION_MODE', 'LIVE');
    const base = { ...profile('project-test'), capability: 'operator-decision' as const, requiredScope: 'ai:operator:use' };
    const binding = loadDeepSeekServingProfile(base, true, env)!;
    const pinnedRoute = { model: binding.model, projectId: binding.projectId, profileVersion: binding.profileVersion };
    const budget = new QualificationCallBudget({ maxPhysicalCalls: 2, maxOperatorCalls: 2, maxOperatorTools: 8,
      maxCompanionGenerationsPerTurn: 1 });
    const runtime = { mode: 'LIVE', budget, manifest: { qualificationProvider: 'DEEPSEEK', pinnedRoute,
      deepseekOperatorPricing: { inputMicrosPerMillion: 1_250_000, outputMicrosPerMillion: 2_250_000 },
      admissions: { operator: { consent: { termsVersion: binding.termsVersion } } },
    } } as AiQualificationRuntimeConfig;
    const { service, profiles, wire } = setup({}, budget, runtime);
    profiles.getCapabilityCandidates.mockReturnValue([base]);
    await expect(service.getCapabilityProfile('operator-decision', ['ai:operator:use']))
      .resolves.toMatchObject({ provider: 'deepseek', profileVersion: binding.profileVersion, termsVersion: binding.termsVersion });
    await expect(service.getBackupConsentProfile('operator-decision', ['ai:operator:use'])).resolves.toBeUndefined();
    await expect(service.getCapabilityProfile('companion-text', ['ai:companion:use'])).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    vi.stubEnv('DEEPSEEK_ACCOUNT_ALIAS', 'different-account');
    await expect(service.getCapabilityProfile('operator-decision', ['ai:operator:use'])).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(wire.generate).not.toHaveBeenCalled();
  });


  it('does not use historical global spend ceilings for either routed pricing group', async () => {
    const { service, usage } = setup();
    const base = profile('project-a');
    usage.push({ scopeKey: `global:${base.pricing.version}`, day: new Date(new Date().toISOString().slice(0, 10)),
      actualUsdMicros: base.pricing.globalDailyUsdMicros, reservedUsdMicros: 0n });
    for (const group of ['LIGHTWEIGHT', 'ADVANCED']) {
      const candidate = { ...base, routingGroup: group, pricing: { ...base.pricing, version: `routed-${group.toLowerCase()}` } };
      expect(await (service as any).capacityAvailability(candidate)).not.toBe('GLOBAL_SPEND_SAFETY');
      const scopes = (service as any).scopeLimits({ capability: 'companion-text', ownerResourceRef: `COMPANION_TURN:turn:actor-${'a'.repeat(64)}` }, candidate);
      expect(scopes.map(({ scopeKey }: { scopeKey: string }) => scopeKey)).toEqual([
        `global:${AI_POLICY.operator.budget.pricingVersion}`,
        `project:${candidate.projectId}:${candidate.model}:${AI_POLICY.operator.budget.pricingVersion}`,
      ]);
      expect(scopes.every(({ limit }: { limit: bigint | null }) => limit === null)).toBe(true);
    }
  });

  it('dispatches one counted request and one generation, then replays the durable result without dispatching again', async () => {
    const { service, prisma, profiles, transport, attempts } = setup();
    const body = request();

    const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const authorityReads = prisma.aiRuntimeAuthority.findUnique.mock.calls.length;
    const profileReads = profiles.getCapabilityCandidates.mock.calls.length;
    prisma.aiRuntimeAuthority.findUnique.mockImplementationOnce(async () => { throw new Error('current authority unavailable'); });
    profiles.getCapabilityCandidates.mockImplementationOnce(() => { throw new Error('current registry unavailable'); });
    const replay = await service.submitCapability('course-service', body, ['ai:metadata:generate']);

    expect(first).toMatchObject({ requestId: body.requestId, status: 'SETTLED', usage: { inputTokens: 5, outputTokens: 3 }, result: { text: '{"title":"Intro"}', providerCalls: 1 } });
    expect(first.harness).toMatchObject({ runId: expect.any(String), requestId: body.requestId, phase: 'PROVIDER',
      state: 'COMPLETED', availability: 'AVAILABLE', dispatchCertainty: 'SENT', resultStatus: 'ANSWER' });
    expect(replay).toEqual(first);
    expect(prisma.aiRuntimeAuthority.findUnique).toHaveBeenCalledTimes(authorityReads);
    expect(profiles.getCapabilityCandidates).toHaveBeenCalledTimes(profileReads);
    expect(transport.generate).toHaveBeenCalledTimes(1);
    expect(attempts.map(({ phase, dispatchState }) => [phase, dispatchState])).toEqual([['GENERATE', 'SETTLED']]);
  });

  it('rejects known exhausted capacity before creating a provider request while preserving exact replay', async () => {
    const { service, quota, transport, requests } = setup();
    const body = request();
    const settled = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    vi.spyOn(service as any, 'inspectOpenAiCompatibleCapacity').mockResolvedValue({ ok: false, kind: 'WAIT_CAPACITY', dimension: 'RPM', retryAtMs: Date.now() + 30_000 });

    await expect(service.submitCapability('course-service', body, ['ai:metadata:generate'])).resolves.toEqual(settled);
    const before = requests.length;
    await expect(service.submitCapability('course-service', request(), ['ai:metadata:generate']))
      .rejects.toMatchObject({ code: 'QUOTA_EXCEEDED', statusCode: 429 });

    expect(requests).toHaveLength(before);
    expect(transport.generate).toHaveBeenCalledTimes(1);
  });



  it('rejects Research backup under the Companion/Operator operational development grant', async () => {
    vi.stubEnv('NEXEDU_INFERENCE_FALLBACK_ENABLED', 'true');
    const now = Date.now();
    const routeVersion = 'b'.repeat(64);
    const orProfileVersion = `groq-free-v1@${routeVersion.slice(0, 32)}`;
    const orTermsVersion = 'groq-zdr-general-v1';
    const taskId = randomUUID();
    const sourceReqId = randomUUID();
    const backupReqId = randomUUID();
    const actorId = 'research-owner-1';
    const actorHash = createHash('sha256').update(actorId).digest('hex');
    const ownerResourceRef = `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}:2:actor-${actorHash}`;
    const devSpy = vi.spyOn(developmentSessionMod, 'developmentSession').mockReturnValue({
      startsAt: now - 60_000,
      expiresAt: now + 300_000,
      allows: () => true,
      isStopped: () => false,
      withinWindow: () => true,
      isActive: () => true,
      hasRemainingBudget: () => true,
      definition: {
        id: AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL.id,
        operational: {
          companion: { model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'companion-v1', termsVersion: 'companion-terms-v1' },
          operator: { model: 'gemini-3.8-flash', projectId: 'project-test', profileVersion: 'op-v1', termsVersion: 'op-terms-v1' },
        },
      },
    } as any);
    try {
      const { service, profiles, prisma, quota, requests } = setup();
      vi.spyOn(service as any, 'authorizeResearchDemo').mockResolvedValue(undefined);
      const geminiResearchProfile = {
        ...profile('project-test'),
        capability: 'research-text',
        requiredScope: 'ai:research:use',
        profileVersion: 'research-gemini-free-v1',
        termsVersion: 'research-free-20261122-v1',
        policyVersion: 'research-gemini-development-v1',
        freeTier: true,
      };
      const groqProfile = { ...groqFixtureProfile(), capability: 'research-text', requiredScope: 'ai:research:use',
        profileVersion: orProfileVersion, termsVersion: orTermsVersion, maxOutputTokens: 3_000 };
      const primaryResearchProfile = { ...geminiResearchProfile, provider: 'deepseek', model: 'deepseek-v4-flash',
        logicalModelId: 'deepseek-v4-flash', gatewayId: 'deepseek-api', accountAlias: 'deepseek-account',
        endpoint: 'https://api.deepseek.com/chat/completions', eligibilityState: 'ENABLED' };
      (profiles as any).getCapabilityCandidates = vi.fn(() => [primaryResearchProfile, groqProfile]);
      const researchInput = {
        goal: 'Check PostgreSQL 16',
        language: 'vi',
        researchMode: 'TECH_DECISION',
        allowedPublishers: ['postgresql-docs'],
      };
      const effectiveDeadlineAt = new Date(now + 60_000).toISOString();
      const taskRow = {
        id: taskId,
        ownerId: actorId,
        requestId: randomUUID(),
        revision: 2,
        writerGeneration: 1,
        workflowEpoch: 1,
        leaseToken: 1,
        leaseUntil: new Date(now + 30_000),
        deadlineAt: new Date(now + 120_000),
        sourcePolicyVersion: 'publisher-index-v1',
        acceptedAt: new Date(now),
        status: 'PLANNING',
        input: { backupConsent: { accepted: true, profileVersion: orProfileVersion, termsVersion: orTermsVersion } },
        usageJournal: {
          version: 1,
          engine: 'LANGGRAPH_V1',
          executionSessionId: resolveCurrentResearchExecutionSessionId(1),
          boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
          cursor: 'PLAN',
          logicalStepOrdinal: 0,
          taskWorkflowEpoch: 1,
          activeInferenceEpoch: 2,
          stepIntents: {
            'PLAN:1:1:0:PRIMARY': {
              requestId: sourceReqId,
              phase: 'PLAN',
              providerKind: 'PRIMARY',
              taskWorkflowEpoch: 1,
              inferenceWorkflowEpoch: 1,
              stepOrdinal: 0,
              resourceRevision: 2,
              asOf: effectiveDeadlineAt,
              effectiveDeadlineAt,
              inputHash: serviceBodyHash(researchInput),
              sourcePolicyVersion: 'publisher-index-v1',
            },
            'PLAN:1:2:0:BACKUP': {
              requestId: backupReqId,
              phase: 'PLAN',
              providerKind: 'BACKUP',
              taskWorkflowEpoch: 1,
              inferenceWorkflowEpoch: 2,
              stepOrdinal: 0,
              resourceRevision: 2,
              asOf: effectiveDeadlineAt,
              effectiveDeadlineAt,
              inputHash: serviceBodyHash(researchInput),
              sourcePolicyVersion: 'publisher-index-v1',
            },
          },
          backupClaims: {
            '1->2': {
              version: 1,
              fromInferenceEpoch: 1,
              toInferenceEpoch: 2,
              sourceRequestId: sourceReqId,
              backupRootRequestId: backupReqId,
              provider: 'groq',
              reasonCode: 'PROVIDER_UNAVAILABLE',
              state: 'CLAIMED',
              claimedAt: new Date(now).toISOString(),
            },
          },
        },
      };
      prisma.researchTask = { findUnique: vi.fn(async () => taskRow) };
      requests.push({
        id: randomUUID(),
        callerService: 'ai-service',
        requestId: sourceReqId,
        provider: 'deepseek',
        status: 'UNKNOWN',
        capability: 'research-text',
        ownerResourceRef,
        inputHash: serviceBodyHash(researchInput),
        deadlineAt: new Date(effectiveDeadlineAt),
        routingSnapshot: { developmentAuthorizationId: AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL.id },
        result: null,
      });
      const sourceAttempt = {
        id: randomUUID(),
        attemptId: randomUUID(),
        requestRowId: requests[0]!.id,
        phase: 'GENERATE',
        dispatchState: 'NOT_SENT',
        outcome: 'GEMINI_PRE_DISPATCH_PROVIDER_HOLD',
        reservedUsdMicros: 0n,
        observedUsdMicros: null,
        reservedInputTokens: 150,
        reservedOutputTokens: 1_200,
        observedInputTokens: null,
        observedOutputTokens: null,
      };
      const origAttemptFindMany = prisma.aiProviderAttempt.findMany;
      prisma.aiProviderAttempt.findMany = vi.fn(async (args: any) => {
        if (args?.where?.requestRowId === requests[0]!.id) return [sourceAttempt];
        if (args?.where?.request?.capability === 'research-text') {
          const base = await origAttemptFindMany(args);
          return [
            { ...sourceAttempt, request: requests[0] },
            ...base.map((item: any) => ({
              ...item,
              request: item.request ?? requests.find((r: any) => r.id === item.requestRowId),
            })),
          ];
        }
        return origAttemptFindMany(args);
      });
      (service as any).providerAdapter = {
        prepare: vi.fn(() => ({ kind: 'RESEARCH_PLAN_V2', countTokensBody: '{}', generationBody: '{}', maxOutputTokens: 1_000, inputEstimateTokens: 120 })),
        extract: vi.fn(() => ({
          result: {
            plan: {
              version: 2,
              researchMode: 'TECH_DECISION',
              subQuestions: [{ questionId: 'q1', question: 'Check PG', desiredEvidenceKind: 'MANUAL' }],
              queries: ['pg'],
              publisherFamilies: ['postgresql-docs'],
              initialActions: [],
              clarificationNeeded: false,
            },
            providerCalls: 1,
          },
          usage: { inputTokens: 120, outputTokens: 90 },
          responseHash: 'd'.repeat(64),
          providerRequestId: 'or-plan-1',
          reportedCostStatus: 'REPORTED',
          actualUsdMicros: 0n,
        })),
      };
      (service as any).providerTransport = {
        generate: vi.fn(async (_p: unknown, _b: string, _d: number, _s: unknown, beforeFetch?: () => Promise<void>) => {
          await beforeFetch?.();
          return { body: { id: 'or-plan-1' }, responseHash: 'd'.repeat(64) };
        }),
      };
      quota.inspectCapacity.mockResolvedValue({ available: true });

      const body = {
        requestId: backupReqId,
        purpose: 'research-text',
        resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
        provenance: { source: 'SYSTEM', actorId, taskId, traceId: 't-op-research' },
        inputHash: serviceBodyHash(researchInput),
        inputSchema: 'research.plan.v2',
        dataPolicy: 'GENERAL',
        consent: { accepted: true, profileVersion: orProfileVersion, termsVersion: orTermsVersion },
        backupConsent: { accepted: true, profileVersion: orProfileVersion, termsVersion: orTermsVersion },
        input: researchInput,
        options: { maxOutputTokens: 1_000 },
        deadlineAt: effectiveDeadlineAt,
      };
      await expect(service.submitBackupCapability(
        'ai-service',
        body,
        ['ai:research:use'],
        undefined,
        { taskId, workflowEpoch: 1, leaseToken: 1, inferenceWorkflowEpoch: 2 },
      )).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect((service as any).providerTransport.generate).not.toHaveBeenCalled();

      sourceAttempt.dispatchState = 'UNKNOWN';
      sourceAttempt.outcome = 'GENERATE_TRANSIENT_SERVER_ERROR_503|ORIGIN=GEMINI|CERTAINTY=SENT';
      await expect(service.submitBackupCapability(
        'ai-service',
        { ...body, requestId: randomUUID() },
        ['ai:research:use'],
        undefined,
        { taskId, workflowEpoch: 1, leaseToken: 1, inferenceWorkflowEpoch: 2 },
      )).rejects.toMatchObject({ code: 'FORBIDDEN' });
    } finally {
      devSpy.mockRestore();
      vi.unstubAllEnvs();
    }
  });

  it.each(['COMMON_UNAVAILABLE', 'GLOBAL_SPEND_SAFETY', 'REDIS_UNAVAILABLE', 'PROJECT_UNAVAILABLE'] as const)('never labels %s as provider outage', async (state) => {
    vi.stubEnv('NEXEDU_INFERENCE_FALLBACK_ENABLED', 'true');
    try {
      const { service, quota, requests, attempts } = setup();
      vi.spyOn(service as any, 'capacityAvailability').mockResolvedValue(state === 'REDIS_UNAVAILABLE' ? 'PROJECT_UNAVAILABLE' : state);
      const id = randomUUID(); const taskId = randomUUID();
      await expect(service.submitCapability('ai-service', { ...request(id), purpose: 'operator-decision',
        resource: { kind: 'OPERATOR_TASK', id: taskId, revision: 1 },
        provenance: { source: 'SYSTEM', requestId: id, taskId, actorId: 'operator-owner-1' } }, ['ai:operator:use'])).rejects.toMatchObject({
          code: state === 'GLOBAL_SPEND_SAFETY' ? 'QUOTA_EXCEEDED' : 'UNAVAILABLE',
        });
      expect(requests).toEqual([]);
      expect(attempts).toEqual([]);
    } finally { vi.unstubAllEnvs(); }
  });










  it('reports an active request and an expired request as available when neither indicates provider failure', async () => {
    const { service, requests } = setup();
    const runningBody = request();
    await service.submitCapability('course-service', runningBody, ['ai:metadata:generate']);
    requests[0]!.status = 'RUNNING';
    await expect(service.getCapabilityRequest('course-service', 'creator-metadata', runningBody.requestId, ['ai:metadata:generate']))
      .resolves.toMatchObject({ status: 'RUNNING', harness: { availability: 'AVAILABLE' } });

    const expiredBody = { ...request(), deadlineAt: new Date(Date.now() - 1).toISOString() };
    expiredBody.provenance.requestId = expiredBody.requestId;
    const expired = await service.submitCapability('course-service', expiredBody, ['ai:metadata:generate']);
    expect(expired).toMatchObject({ status: 'FAILED', reason: 'EXPIRED', harness: { availability: 'AVAILABLE' } });
  });

  it.each([
    ['transport failure', undefined, 'TRANSPORT_FAILURE', 'GENERATE_GROQ_TRANSPORT_FAILURE_HTTP_NONE', 'NETWORK'],
    ['HTTP 503', 503, 'TRANSIENT_SERVER_ERROR', 'GENERATE_GROQ_TRANSIENT_SERVER_ERROR_HTTP_503', 'PROVIDER'],
  ] as const)('keeps an UNKNOWN request pinned to its original project on replay after %s', async (_cause, providerStatus, category, outcome, origin) => {
    const { service, prisma, requests, transport, attempts, usage } = setup({
      generate: async () => {
        throw new OpenAiCompatibleProviderError('GENERATE', category, providerStatus,
          providerStatus === undefined ? 'UNKNOWN' : 'SENT', undefined, undefined, undefined, origin as any);
      },
    });
    (service as any).registry.getCapabilityCandidates = vi.fn(() => [profile('project-a'), profile('project-b')]);
    const prof = await service.getCapabilityProfile('creator-metadata', ['ai:metadata:generate']);
    const baseReq = request();
    const body = { ...baseReq, consent: { accepted: true as const, profileVersion: prof.profileVersion, termsVersion: prof.termsVersion } };

    const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const replay = await service.submitCapability('course-service', body, ['ai:metadata:generate']);

    expect(first.status).toBe('UNKNOWN');
    expect(first.reason).toBe(providerStatus === 503 ? 'UNAVAILABLE' : 'UNKNOWN_OUTCOME');
    const certainty = providerStatus === undefined ? 'UNKNOWN' : 'SENT';
    expect(first.harness).toMatchObject({ state: 'UNKNOWN', availability: 'UNKNOWN', dispatchCertainty: certainty, resultStatus: 'UNKNOWN' });
    expect(replay).toEqual(first);
    expect(requests).toHaveLength(1);
    expect(requests[0]!.projectId).toBe('project-a');
    expect(transport.generate).toHaveBeenCalledTimes(1);
    expect(prisma.aiProviderRequest.create).toHaveBeenCalledTimes(1);
    const failedGenerate = attempts.find(attempt => attempt.phase === 'GENERATE');
    expect(failedGenerate?.dispatchState).toBe('UNKNOWN');
    expect(failedGenerate?.outcome).toContain(outcome);
    const projection = await service.getUsageProjection('course-service', body.requestId);
    expect(projection).toMatchObject({ generateDispatchState: certainty, dispatchCertainty: certainty, generateOutcomeUnknown: true,
      providerFailure: { phase: 'GENERATE', category, ...(providerStatus ? { providerStatus } : {}) } });
    expect(usage.every(row => row.actualUsdMicros === 0n)).toBe(true);
  });

  it('reports dispatch certainty only from the durable GENERATE attempt journal', async () => {
    const { service, attempts, requests } = setup();
    const body = request();
    await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const settled = await service.getUsageProjection('course-service', body.requestId);
    expect(settled.generateDispatchState).toBe('SENT');
    expect(settled.generateOutcomeUnknown).toBeUndefined();
    expect(settled.physicalPhases).toEqual([expect.objectContaining({ phase: 'GENERATE', state: 'SENT' })]);

    const generate = attempts.find(attempt => attempt.phase === 'GENERATE')!;
    generate.dispatchState = 'UNKNOWN';
    expect((await service.getUsageProjection('course-service', body.requestId)).generateDispatchState).toBe('UNKNOWN');
    expect((await service.getUsageProjection('course-service', body.requestId)).physicalPhases)
      .toContainEqual({ attemptId: generate.attemptId, phase: 'GENERATE', state: 'UNKNOWN' });

    generate.dispatchState = 'NOT_SENT';
    expect((await service.getUsageProjection('course-service', body.requestId)).generateDispatchState).toBe('NOT_SENT');

    generate.dispatchState = 'RESERVED';
    expect((await service.getUsageProjection('course-service', body.requestId)).generateDispatchState).toBe('NOT_SENT');
    expect((await service.getUsageProjection('course-service', body.requestId)).physicalPhases)
      .not.toEqual(expect.arrayContaining([expect.objectContaining({ phase: 'GENERATE' })]));
    expect(requests).toHaveLength(1);
  });

  it('reserves only input TPM while retaining output tokens for spending safety', async () => {
    const { service, quota, attempts, usage } = setup();
    await service.submitCapability('course-service', request(), ['ai:metadata:generate']);
    expect(attempts.find(attempt => attempt.phase === 'GENERATE')).toBeDefined();
    expect(attempts.find(attempt => attempt.phase === 'GENERATE')).toMatchObject({ reservedInputTokens: 5, reservedOutputTokens: 128 });
    expect(usage.every(row => row.actualUsdMicros > 0n && row.reservedUsdMicros === 0n)).toBe(true);
  });

  it('rejects the same caller request ID with a changed input hash without a second provider call', async () => {
    const { service, transport } = setup();
    const body = request();
    await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const changedInput = { ...input, prompt: 'Write another title' };

    await expect(service.submitCapability('course-service', { ...body, input: changedInput, inputHash: serviceBodyHash(changedInput) }, ['ai:metadata:generate']))
      .rejects.toMatchObject({ code: 'REQUEST_MISMATCH', statusCode: 409 });
    expect(transport.generate).toHaveBeenCalledTimes(1);
  });

  it('replays a settled result after its original deadline without extending the request', async () => {
    const { service, transport } = setup();
    const body = request();
    const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const replay = await service.submitCapability('course-service', { ...body, deadlineAt: new Date(0).toISOString() }, ['ai:metadata:generate']);

    expect(replay).toEqual(first);
    expect(transport.generate).toHaveBeenCalledTimes(1);
  });

  it('purges expired result payloads while preserving provider attempts and uncertain records', async () => {
    const { service, prisma, requests, attempts, usage } = setup();
    const body = request();
    await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const settled = requests[0]!;
    const unknown = { id: randomUUID(), callerService: 'course-service', requestId: randomUUID(), status: 'UNKNOWN',
      result: { reason: 'UNKNOWN_OUTCOME' }, resultExpiresAt: null, dispatchGeneration: 1 };
    requests.push(unknown);
    attempts.push({ id: randomUUID(), requestRowId: unknown.id, phase: 'GENERATE', dispatchState: 'UNKNOWN', reservedUsdMicros: 42n });
    const originalAttemptCount = attempts.length;
    const originalUsage = usage.map((row) => ({ reservedUsdMicros: row.reservedUsdMicros, actualUsdMicros: row.actualUsdMicros }));

    const purged = await service.purgeExpiredResults(new Date(settled.resultExpiresAt.getTime() + 1));

    expect(purged).toBe(1);
    expect(settled.status).toBe('SETTLED');
    expect(settled.result).toBeNull();
    expect(unknown.result).toEqual({ reason: 'UNKNOWN_OUTCOME' });
    expect(attempts).toHaveLength(originalAttemptCount);
    expect(usage.map((row) => ({ reservedUsdMicros: row.reservedUsdMicros, actualUsdMicros: row.actualUsdMicros }))).toEqual(originalUsage);
    expect(prisma.aiProviderRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 100 }));
  });



  it('allows normal operator and companion use without an artificial actor or turn spending cap', async () => {
    const { service, profiles, transport, prisma } = setup();
    const profile = profiles.getCapabilityProfile();
    profiles.getCapabilityProfile.mockReturnValue({ ...profile, pricing: { ...profile.pricing, actorDailyUsdMicros: 2n } });
    const firstTaskId = randomUUID();
    const makeOperatorRequest = (taskId: string) => {
      const body = request();
      return { ...body, purpose: 'operator-decision' as const,
        resource: { kind: 'OPERATOR_TASK' as const, id: taskId, revision: 1 },
        provenance: { source: 'SYSTEM' as const, requestId: body.requestId, taskId } };
    };
    const turnId = randomUUID();
    const companionRequestId = randomUUID();
    const conversationId = randomUUID();
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'operator-owner-1', conversationId,
      conversation: { ownerId: 'operator-owner-1' } });
    const companionBody = { ...request(companionRequestId), purpose: 'companion-text' as const,
      resource: { kind: 'COMPANION_TURN' as const, id: turnId, revision: 1 },
      provenance: { source: 'SYSTEM' as const, requestId: companionRequestId, conversationId, turnId } };

    const first = await service.submitCapability('ai-service', makeOperatorRequest(firstTaskId), ['ai:operator:use']);
    const second = await service.submitCapability('ai-service', companionBody, ['ai:companion:use']);

    const actorHash = createHash('sha256').update('operator-owner-1').digest('hex');
    expect(first.status).toBe('SETTLED');
    expect(second.status).toBe('SETTLED');
    expect(transport.generate).toHaveBeenCalledTimes(2);
    expect(prisma.learningOperatorTask.findUnique).toHaveBeenCalledTimes(1);
    expect(prisma.learningCompanionTurn.findUnique).toHaveBeenCalledTimes(1);
    expect(prisma.aiProviderDailyUsage.upsert).not.toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ scopeKey_day: expect.objectContaining({ scopeKey: `actor:${actorHash}:gemini-free-tier-v1` }) }),
    }));
    const taskHash = createHash('sha256').update(firstTaskId).digest('hex');
    const scopeKeys = prisma.aiProviderDailyUsage.upsert.mock.calls.map(([args]: any) => args.where.scopeKey_day.scopeKey);
    expect(scopeKeys).not.toContain(`task:${taskHash}:gemini-free-tier-v1`);
    expect(scopeKeys.filter((key: string) => key === 'global:groq-free-tier-v1')).toHaveLength(2);
    expect(scopeKeys.filter((key: string) => key === 'project:project-test:openai/gpt-oss-120b:groq-free-tier-v1')).toHaveLength(2);
    const turnHash = createHash('sha256').update(turnId).digest('hex');
    expect(prisma.aiProviderDailyUsage.upsert).not.toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ scopeKey_day: expect.objectContaining({ scopeKey: `turn:${turnHash}:gemini-free-tier-v1` }) }),
    }));
  });

  it('admits pricing-agnostic serving without an artificial global daily spend cap while journaling usage', async () => {
    const { service, profiles, transport, requests } = setup();
    const profile = profiles.getCapabilityProfile();
    const guardedProfile = { ...profile, pricing: { ...profile.pricing, globalDailyUsdMicros: 2n } };
    profiles.getCapabilityProfile.mockReturnValue(guardedProfile);
    profiles.getCapabilityCandidates.mockReturnValue([guardedProfile]);
    expect((await service.submitCapability('course-service', request(), ['ai:metadata:generate'])).status).toBe('SETTLED');
    expect((await service.submitCapability('course-service', request(), ['ai:metadata:generate'])).status).toBe('SETTLED');
    expect(requests).toHaveLength(2);
    expect(transport.generate).toHaveBeenCalledTimes(2);
  });

  it('does not accept a new request while the central writer authority is not active', async () => {
    const { service, prisma, requests, transport } = setup();
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'FROZEN' });

    await expect(service.submitCapability('course-service', request(), ['ai:metadata:generate']))
      .rejects.toMatchObject({ code: 'UNAVAILABLE', statusCode: 503 });
    expect(requests).toHaveLength(0);
    expect(transport.generate).not.toHaveBeenCalled();
  });

  it('does not retry a generation whose external outcome is unknown', async () => {
    const { service, transport, attempts } = setup({ generate: async () => { throw new Error('timeout'); } });
    const body = request();
    const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const replay = await service.submitCapability('course-service', body, ['ai:metadata:generate']);

    expect(first).toMatchObject({ status: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME' });
    expect(replay).toEqual(first);
    expect(transport.generate).toHaveBeenCalledTimes(1);
    expect(attempts.map(({ phase, dispatchState }) => [phase, dispatchState])).toEqual([['GENERATE', 'UNKNOWN']]);
  });

  it('retries a closed result-write transaction after provider settlement without redispatching', async () => {
    const { service, prisma, requests, attempts, usage, transport } = setup();
    const persistRequestUpdate = prisma.aiProviderRequest.updateMany.getMockImplementation()!;
    let resultWriteAttempts = 0;
    prisma.aiProviderRequest.updateMany.mockImplementation(async (args: any) => {
      if (args.data.status === 'SETTLED' && ++resultWriteAttempts === 1) {
        throw Object.assign(new Error('Transaction already closed'), { code: 'P2028' });
      }
      return persistRequestUpdate(args);
    });
    const body = request();

    const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const replay = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const generation = attempts.find(attempt => attempt.phase === 'GENERATE')!;

    expect(first).toMatchObject({ status: 'SETTLED', result: { text: '{"title":"Intro"}' },
      harness: { dispatchCertainty: 'SENT', resultStatus: 'ANSWER' } });
    expect(replay).toEqual(first);
    expect(requests[0]).toMatchObject({ status: 'SETTLED', result: { payload: { text: '{"title":"Intro"}', providerCalls: 1 } } });
    expect(attempts.map(({ phase, dispatchState }) => [phase, dispatchState]))
      .toEqual([['GENERATE', 'SETTLED']]);
    expect(usage.length).toBeGreaterThan(0);
    expect(usage.every(row => row.reservedUsdMicros === 0n && row.actualUsdMicros === generation.observedUsdMicros)).toBe(true);
    expect(transport.generate).toHaveBeenCalledOnce();
    expect(resultWriteAttempts).toBe(2);
  });

  it('shares one provider deadline and reserves settlement time inside the caller deadline', async () => {
    const { service, transport } = setup();
    const now = Date.now();
    vi.spyOn(service as any, 'now').mockReturnValue(now);
    const body = { ...request(), deadlineAt: new Date(now + 60_000).toISOString() };

    await service.submitCapability('course-service', body, ['ai:metadata:generate']);

    const generateDeadline = transport.generate.mock.calls[0]?.[2] as number;
    expect(generateDeadline).toBe(now + 28_000);
  });

  it('keeps trace correlation out of idempotency while preserving the settled request', async () => {
    const { service, transport } = setup();
    const base = request();
    const body = { ...base, provenance: { ...base.provenance, traceId: 'trace-first' } } as any;
    const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const replay = await service.submitCapability('course-service', { ...body,
      provenance: { ...body.provenance, traceId: 'trace-replay' } }, ['ai:metadata:generate']);

    expect(replay).toEqual(first);
    expect(transport.generate).toHaveBeenCalledOnce();
  });

  it('persists only allowlisted origin diagnostics and request correlation after an unknown transport outcome', async () => {
    const { service, attempts } = setup({ generate: async () => {
      throw new OpenAiCompatibleProviderError('GENERATE', 'TRANSPORT_FAILURE', undefined, 'UNKNOWN', undefined, undefined, undefined, 'NETWORK');
    } });
    const base = request();
    const body = { ...base, provenance: { ...base.provenance, traceId: 'trace-safe-1' } } as any;
    await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const attempt = attempts.find(value => value.phase === 'GENERATE')!;

    expect(attempt.outcome).toContain('TRANSPORT_FAILURE');
    expect(attempt.outcome).toContain('CERTAINTY=UNKNOWN');
    expect(attempt.outcome).not.toContain('raw');
    expect((await service.getUsageProjection('course-service', body.requestId)).dispatchCertainty).toBe('UNKNOWN');
  });


  it.each([
    ['malformed response', 'MALFORMED_RESPONSE', 'PROVIDER'],
    ['local response byte cap', 'RESPONSE_TOO_LARGE', 'LOCAL_RUNTIME'],
  ] as const)('preserves HTTP-200 origin and SENT certainty for %s', async (_label, category, origin) => {
    const { service, attempts } = setup({ generate: async () => {
      throw new OpenAiCompatibleProviderError('GENERATE', category, 200, 'SENT', undefined, undefined, undefined, origin as any);
    } });
    const body = request();
    const result = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const projection = await service.getUsageProjection('course-service', body.requestId);
    const attempt = attempts.find(value => value.phase === 'GENERATE')!;

    expect(result).toMatchObject({ status: 'FAILED', harness: { state: 'FAILED', resultStatus: 'FAILED', dispatchCertainty: 'SENT' } });
    expect(attempt.dispatchState).toBe('SETTLED');
    expect(attempt.outcome).toContain('HTTP_200');
    expect(attempt.outcome).toContain('CERTAINTY=SENT');
    expect(projection).toMatchObject({ dispatchCertainty: 'SENT', generateDispatchState: 'SENT',
      providerFailure: { phase: 'GENERATE', category, providerStatus: 200 } });
  });



  it.each(['GENERATE'] as const)('records NOT_SENT if the %s dispatch marker fails before wire dispatch', async phase => {
    const { service, attempts, prisma, transport, usage, wire } = setup();
    const updateMany = prisma.aiProviderAttempt.updateMany.getMockImplementation()!;
    prisma.aiProviderAttempt.updateMany.mockImplementation(async (args: any) => {
      const attempt = attempts.find((value: any) => value.id === args.where.id);
      if (attempt?.phase === phase && args.data.dispatchState === 'DISPATCHING') throw new Error('dispatch marker failed');
      return updateMany(args);
    });
    const body = request();

    const result = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const replay = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
    const attempt = attempts.find(value => value.phase === phase)!;
    const projection = await service.getUsageProjection('course-service', body.requestId);

    expect(result).toMatchObject({ status: 'FAILED', reason: 'UNAVAILABLE' });
    expect(replay).toEqual(result);
    expect(attempt.dispatchState).toBe('NOT_SENT');
    expect(attempt.outcome).toContain('CERTAINTY=NOT_SENT');
    expect(projection.generateDispatchState).toBe('NOT_SENT');
    expect(projection.dispatchCertainty).toBe('NOT_SENT');
    expect(wire.generate).not.toHaveBeenCalled();
    expect(usage.every(row => row.reservedUsdMicros === 0n)).toBe(true);
  });




  it.each([
    { name: 'ask_user', args: { question: 'Ban muon hoc SQL cho cong viec nao?' },
      decision: { kind: 'ask', question: 'Ban muon hoc SQL cho cong viec nao?' } },
    { name: 'present_candidate', args: { candidateId: 'fresh-candidate', reasonClaims: [{ text: 'Fits SQL', sourceRefs: ['ref-sql'] }] },
      decision: { kind: 'present', candidateId: 'fresh-candidate', reasonClaims: [{ text: 'Fits SQL', sourceRefs: ['ref-sql'] }] } },
  ])('composes Operator $name through the registry, capability journal and decision adapter offline', async ({ name, args, decision }) => {
    const { profiles, prisma, requests, attempts } = setup();
    const fetcher = vi.fn(async () => Response.json({
      id: 'chatcmpl-offline-1',
      model: 'openai/gpt-oss-120b',
      choices: [{ finish_reason: 'tool_calls', message: { role: 'assistant', content: null, tool_calls: [{ id: 'tc-1', type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }],
      usage: { prompt_tokens: 5, completion_tokens: 3 },
    }));
    const registry = new AiProviderRegistry();
    const adapter = new OpenAiCompatibleProviderAdapter(registry);
    const transport = new OpenAiCompatibleProviderTransport(fetcher as unknown as typeof fetchBounded);
    const service = new AiCapabilityService(prisma, profiles as any, () => Date.now(), undefined, undefined, adapter, transport);
    vi.spyOn(service as any, 'isCacheAvailable').mockReturnValue(true);
    const taskId = randomUUID();
    const requestId = randomUUID();
    const selected = { ...groqFixtureProfile(), capability: 'operator-decision', requiredScope: 'ai:operator:use' };
    profiles.getCapabilityCandidates.mockReturnValue([selected] as any);
    profiles.getCapabilityProfile.mockReturnValue(selected as any);
    const result = await new AiDecisionProvider(service).decide({ actorId: 'operator-owner-1', reviewedGoal: 'Learn SQL',
      checkpoint: { currentProposal: { candidateId: 'fresh-candidate' } }, toolSchemas: [{ name }], sourceRefs: [],
      policyVersion: selected.policyVersion, requestId, taskId, taskRevision: 1,
      profileVersion: selected.profileVersion, termsVersion: selected.termsVersion });

    expect(result.decision).toEqual(decision);
    expect((await service.getCapabilityRequest('ai-service', 'operator-decision', requestId, ['ai:operator:use'])).result?.decision)
      .toEqual(decision);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ requestId, status: 'SETTLED', projectId: 'approved-alias' });
    expect(attempts.map(({ phase, dispatchState }) => [phase, dispatchState])).toEqual([['GENERATE', 'SETTLED']]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });







  it('rejects an invalid body hash before persisting a request', async () => {
    const { service, requests, transport } = setup();
    const body = request();

    await expect(service.submitCapability('course-service', { ...body, inputHash: 'b'.repeat(64) }, ['ai:metadata:generate']))
      .rejects.toMatchObject({ code: 'INVALID_INPUT', statusCode: 400 });
    expect(requests).toHaveLength(0);
  });

  it('rejects missing capability scopes and non-general data before any attempt exists', async () => {
    const { service, requests, attempts, transport } = setup();
    const body = request();

    await expect(service.submitCapability('course-service', body, [])).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(service.submitCapability('course-service', { ...body, dataPolicy: 'LOCAL_ONLY' }, ['ai:metadata:generate']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(requests).toHaveLength(0);
    expect(attempts).toHaveLength(0);
  });

  it.each(['companion.generation.v1', 'companion.read.v1'] as const)(
    'rejects a MY_ROADMAP-derived passage under GENERAL before provider dispatch (%s)', async (inputSchema) => {
      const { service } = setup();
      const ref = { kind: 'MY_ROADMAP', id: randomUUID() };
      const passage = { refId: randomUUID(), target: { kind: 'CONTEXT', ref, fingerprint: 'a'.repeat(64) },
        locator: 'my_roadmap.summary', text: 'Private roadmap details', contentHash: 'b'.repeat(64),
        retrievedAt: new Date().toISOString(), access: 'PUBLIC', providerUseEligible: true };
      let body: AiCapabilityRequest;
      if (inputSchema === 'companion.read.v1') {
        const read = companionReadRequest();
        const input = structuredClone(read.input) as any;
        input.generation.passages = [passage];
        input.generation.retrievalReason = 'MATCH';
        input.observations = [];
        body = { ...read, resource: { kind: 'COMPANION_TURN', id: 'turn-1' },
          provenance: { ...read.provenance, actorId: 'operator-owner-1', conversationId: 'conversation-1', turnId: 'turn-1' },
          dataPolicy: 'GENERAL', input, inputHash: serviceBodyHash(input) };
      } else {
        const input = { approvedProfile: { id: 'companion.default', version: 'profile-v1' }, query: 'Explain my roadmap',
          messages: [], passages: [passage], retrievalReason: 'MATCH' as const };
        const requestId = randomUUID();
        body = { ...request(), requestId, purpose: 'companion-text', resource: { kind: 'COMPANION_TURN', id: 'turn-1' },
          provenance: { source: 'SYSTEM', requestId, actorId: 'operator-owner-1', conversationId: 'conversation-1', turnId: 'turn-1' }, inputSchema, dataPolicy: 'GENERAL', input,
          inputHash: serviceBodyHash(input) };
      }

      expect(() => (service as any).assertDataPolicy('ai-service', body))
        .toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    });

  it('admits owner-scoped READ only for the actor-bound Companion projection and schema', async () => {
    const { service, prisma, requests, attempts, transport } = setup();
    const valid = companionReadRequest();
    const conversationId = valid.provenance.conversationId!;
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'learner-1', conversationId,
      conversation: { ownerId: 'learner-1' } });

    await expect(service.submitCapability('ai-service', valid, ['ai:companion:use'])).resolves.toMatchObject({ status: 'SETTLED' });

    const invalidRequests = [
      { ...companionReadRequest(), purpose: 'creator-metadata' as const },
      { ...companionReadRequest(), inputSchema: 'companion.generation.v1' },
      { ...companionReadRequest(), dataPolicy: 'GENERAL' as const },
      { ...companionReadRequest(), input: { ...valid.input, observations: [] }, inputHash: serviceBodyHash({ ...valid.input, observations: [] }) },
      (() => {
        const body = companionReadRequest();
        const input = structuredClone(body.input) as any;
        input.observations[0].page = { ...input.observations[0].page, status: 'OK', complete: true,
          data: [{ id: randomUUID(), type: 'MY_ROADMAP', scope: 'OWNED', title: 'Backend', status: 'ACTIVE', revisionOrFingerprint: 1,
            matchedItems: [], privateNote: 'must not reach the provider' }],
          provenance: { ...input.observations[0].page.provenance, entityRefs: [{ kind: 'MY_ROADMAP', id: randomUUID() }] } };
        return { ...body, input, inputHash: serviceBodyHash(input) };
      })(),
      (() => {
        const body = companionReadRequest();
        const input = structuredClone(body.input) as any;
        input.observations[0].page.provenance.exportDisposition = 'LOCAL_ONLY';
        return { ...body, input, inputHash: serviceBodyHash(input) };
      })(),
    ];
    for (const [index, body] of invalidRequests.entries()) {
      try {
        await service.submitCapability('ai-service', body as AiCapabilityRequest, ['ai:companion:use']);
        throw new Error(`invalid owner-read case ${index} unexpectedly passed`);
      } catch (error) {
        if (!(error instanceof Error) || !('code' in error) || error.code !== 'FORBIDDEN') {
          throw new Error(`invalid owner-read case ${index} returned ${String((error as any)?.code ?? 'no-code')}`);
        }
      }
    }
    const wrongActor = companionReadRequest();
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({ ownerId: 'learner-1',
      conversationId: wrongActor.provenance.conversationId, conversation: { ownerId: 'learner-1' } });
    wrongActor.provenance.actorId = 'another-learner';
    await expect(service.submitCapability('ai-service', wrongActor, ['ai:companion:use']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(service.submitCapability('learning-service', companionReadRequest(), ['ai:companion:use']))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });

    expect(requests).toHaveLength(1);
    expect(attempts).toHaveLength(1);
    expect(transport.generate).toHaveBeenCalledTimes(1);
  });

  it('admits only the exact actor-bound Operator edit projection and rejects incomplete placement writes', () => {
    const service = setup().service as any;
    const valid = operatorOwnedEditRequest();
    expect(() => service.assertDataPolicy('ai-service', valid)).not.toThrow();

    const unexecutablePresentation = structuredClone(valid) as any;
    unexecutablePresentation.input.toolSchemas.splice(1, 0, { name: 'present_candidate' });
    unexecutablePresentation.inputHash = serviceBodyHash(unexecutablePresentation.input);
    expect(() => service.assertDataPolicy('ai-service', unexecutablePresentation)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));

    expect(() => service.assertDataPolicy('ai-service', { ...valid, dataPolicy: 'GENERAL' }))
      .toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    const privatePlacement = structuredClone(valid) as any;
    privatePlacement.input.checkpoint.observations[0].observation.data.placements[0].privateNote = 'must not reach the provider';
    privatePlacement.inputHash = serviceBodyHash(privatePlacement.input);
    expect(() => service.assertDataPolicy('ai-service', privatePlacement)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));

    const incomplete = structuredClone(valid) as any;
    incomplete.input.checkpoint.observations[0].observation.truncated = true;
    incomplete.input.checkpoint.observations[0].observation.data.complete = false;
    incomplete.input.checkpoint.observations[0].observation.data.omissions = 1;
    incomplete.inputHash = serviceBodyHash(incomplete.input);
    expect(() => service.assertDataPolicy('ai-service', incomplete)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
  });













  it.each(['COMPANION_ONLY', 'OPERATOR_ONLY'] as const)('denies the other lane before request lookup in a %s browser LIVE session', async (scope) => {
    const startsAt = new Date(Date.now() - 60_000).toISOString();
    const expiresAt = new Date(Date.now() + 20 * 60_000).toISOString();
    const route = { model: 'gemini-3.5-flash-lite', projectId: 'project-test', profileVersion: 'profile-v1', termsVersion: 'terms-v1' };
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('AI_PROCESS_ROLE', 'combined');
    vi.stubEnv('NEXEDU_DEV_LOOPBACK_ONLY', 'true');
    vi.stubEnv('AI_PROVIDER_DISPATCH_ENABLED', 'true');
    vi.stubEnv('NEXEDU_OPERATOR_ALLOW_APPLY', 'false');
    vi.stubEnv('NEXEDU_INFERENCE_FALLBACK_ENABLED', 'false');
    vi.stubEnv('NEXEDU_OPENROUTER_QUALIFIED', 'false');
    vi.stubEnv('NEXEDU_AGENT_BROWSER_LIVE_JSON', JSON.stringify({
      id: randomUUID(),
      actorId: 'learner-1',
      startsAt,
      expiresAt,
      scope,
      companion: route,
      operator: route,
      publicRoadmapIds: ['roadmap.sql'],
      maxCount: 4,
      maxGenerate: 4,
      maxInputTokens: 48_000,
      maxOutputTokens: 12_000,
      maxUsdMicros: 100,
    }));
    try {
      const { service, prisma, transport } = setup();
      const operatorReq = {
        ...operatorOwnedEditRequest(),
        dataPolicy: 'GENERAL' as const,
        input: {
          reviewedGoal: 'Learn SQL',
          policyVersion: 'policy-v1',
          sourceRefs: [],
          toolSchemas: [{ name: 'search_skills' }, { name: 'ask_user' }, { name: 'reply_to_user' }, { name: 'stop_operator' }],
          checkpoint: { skills: [], observations: [] },
        },
      };
      operatorReq.inputHash = serviceBodyHash(operatorReq.input);
      const companionInput = { approvedProfile: { id: 'companion.default', version: 'profile-v1' }, query: 'Explain SQL',
        messages: [], passages: [], retrievalReason: 'NO_MATCH' as const };
      const companionReq: AiCapabilityRequest = { ...companionReadRequest(), dataPolicy: 'GENERAL',
        inputSchema: 'companion.generation.v1', input: companionInput, inputHash: serviceBodyHash(companionInput) };
      const body = scope === 'OPERATOR_ONLY' ? companionReq : operatorReq;
      const scopeName = scope === 'OPERATOR_ONLY' ? 'ai:companion:use' : 'ai:operator:use';
      await expect(service.submitCapability('ai-service', body, [scopeName])).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(prisma.aiProviderRequest.findUnique).not.toHaveBeenCalled();
      expect(transport.generate).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('requires active KAFKA lane, ready dispatcher/worker probe, and full token/count budget for INFERENCE_READY', async () => {
    const startsAt = new Date(Date.now() - 60_000).toISOString();
    const expiresAt = new Date(Date.now() + 20 * 60_000).toISOString();
    const devSession = {
      version: 1 as const,
      id: randomUUID(),
      mode: 'INFERENCE_READY' as const,
      startsAt,
      expiresAt,
      allowCompanion: true,
      allowOperator: true,
      allowApply: false,
      caps: {
        maxPhysicalCalls: 10,
        maxCountTokens: 1,
        maxGenerate: 5,
        maxInputTokens: 100,
        maxOutputTokens: 100,
        maxUsdMicros: 5_000,
      },
    };
    const { serviceBodyHash: hashFn } = await import('@lms/nestjs-common');
    const approvalHash = createHash('sha256')
      .update(`nexedu.agent-development-session.v1\0${JSON.stringify(devSession)}`)
      .digest('hex');

    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('AI_PROCESS_ROLE', 'combined');
    vi.stubEnv('AI_PROVIDER_DISPATCH_ENABLED', 'true');
    vi.stubEnv('NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON', JSON.stringify({ ...devSession, approvalHash }));

    try {
      const { prisma, service } = setup();
      prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', backgroundTransportLane: 'IN_MEMORY' });
      expect(await service.getAgentReadinessStatus('companion-text', ['ai:companion:use'])).toEqual({
        availabilityState: 'DEGRADED_CAPACITY',
        availabilityReason: 'TRANSPORT_LANE_INACTIVE',
      });

      prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE', backgroundTransportLane: 'KAFKA' });
      expect(await service.getAgentReadinessStatus('companion-text', ['ai:companion:use'])).toEqual({
        availabilityState: 'DEGRADED_CAPACITY',
        availabilityReason: 'WORKER_UNAVAILABLE',
      });
      const unsubFalse = (service as any).registerBackgroundReadinessProbe?.(() => false);
      expect(await service.getAgentReadinessStatus('companion-text', ['ai:companion:use'])).toEqual({
        availabilityState: 'DEGRADED_CAPACITY',
        availabilityReason: 'WORKER_UNAVAILABLE',
      });
      unsubFalse?.();

      const unsubTrue = (service as any).registerBackgroundReadinessProbe?.(() => true);
      prisma.aiRuntimeAuthority.findUnique.mockClear();
      expect(await service.getAgentReadinessStatus('companion-text', ['ai:companion:use'])).toEqual({
        availabilityState: 'INFERENCE_READY',
        availabilityReason: 'READY',
      });
      expect(prisma.aiRuntimeAuthority.findUnique).toHaveBeenCalledTimes(1);
      unsubTrue?.();

      const budget = new QualificationCallBudget({
        maxPhysicalCalls: 10,
        maxOperatorCalls: 6,
        maxOperatorTools: 8,
        maxCompanionGenerationsPerTurn: 3,
        maxCountTokensCalls: 1,
        maxGenerateCalls: 5,
        maxInputTokens: 100,
        maxOutputTokens: 100,
        maxUsdMicros: 5_000,
        expiresAtMs: Date.parse(expiresAt),
      }, true);
      budget.reserve({ ...request(), purpose: 'companion-text' }, 'COUNT_TOKENS', { inputTokens: 10, outputTokens: 0, usdMicros: 0 });
      expect(budget.hasRemainingBudget()).toBe(false);

      const { canRunAiInlinePumps } = await import('../../src/process-role.js');
      expect(canRunAiInlinePumps('combined')).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('keeps API-only readiness degraded when an external worker flag has no health evidence', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('AI_PROCESS_ROLE', 'api');
    vi.stubEnv('AI_EXTERNAL_WORKER_CONFIGURED', 'true');
    const { prisma, service } = setup();
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({
      generation: 1, state: 'ACTIVE', backgroundTransportLane: 'KAFKA',
    });

    await expect(service.getAgentReadinessStatus('companion-text', ['ai:companion:use'])).resolves.toEqual({
      availabilityState: 'DEGRADED_CAPACITY',
      availabilityReason: 'WORKER_UNAVAILABLE',
    });
  });

  it('reports resolved DeepSeek routes as worker-unavailable for the queued Agent lanes on API-only runtime', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('AI_PROCESS_ROLE', 'api');
    vi.stubEnv('AI_EXTERNAL_WORKER_CONFIGURED', 'true');
    const { prisma, service, profiles } = setup();
    const capabilities = ['companion-text', 'operator-decision', 'research-text'] as const;
    const baseProfiles = capabilities.map(capability => ({ ...profile('base'), capability, provider: 'gemini' }));
    const deepseekProfiles = capabilities.map(capability => ({ ...profile('deepseek-account'), capability, provider: 'deepseek',
      model: 'deepseek-v4-flash', logicalModelId: 'deepseek-v4-flash', gatewayId: 'deepseek-api',
      accountAlias: 'deepseek-account', endpoint: 'https://api.deepseek.com/chat/completions',
      eligibilityState: 'ENABLED', profileVersion: 'deepseek-v1@' + 'c'.repeat(32),
      termsVersion: 'deepseek-authorized-processing-v1', pricing: { ...profile('deepseek-account').pricing,
        version: 'deepseek-reported-usage-v1', inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n },
    }));
    (profiles as any).getAllCapabilityProfiles = vi.fn(() => baseProfiles);
    vi.spyOn(service as any, 'resolveCapabilityProfile').mockImplementation(async (capability: string) => ({
      profile: deepseekProfiles.find(candidate => candidate.capability === capability), state: 'AVAILABLE',
    }));
    prisma.aiRuntimeAuthority.findUnique.mockResolvedValue({ generation: 1, state: 'ACTIVE' });

    const runtime = await service.getRuntimeCapabilities();

    expect(runtime.capabilities).toEqual(expect.arrayContaining(capabilities.map(capability => expect.objectContaining({
      capability,
      provider: 'deepseek',
      model: 'deepseek-v4-flash',
      health: 'UNAVAILABLE',
      capacity: 'UNAVAILABLE',
      availabilityReason: 'WORKER_UNAVAILABLE',
    }))));
  });

  it('skips runtime authority DB read in getBackupConsentProfile when Groq is not configured', async () => {
    const { prisma, profiles, service } = setup();
    prisma.aiRuntimeAuthority.findUnique.mockClear();
    await expect(service.getBackupConsentProfile('companion-text', ['ai:companion:use'])).resolves.toBeUndefined();
    expect(prisma.aiRuntimeAuthority.findUnique).not.toHaveBeenCalled();
  });




  it('decouples research-text from companion pinning in operationalCandidates when developmentSession is active', () => {
    const now = Date.now();
    const devSpy = vi.spyOn(developmentSessionMod, 'developmentSession').mockReturnValue({
      startsAt: now - 60_000,
      expiresAt: now + 300_000,
      definition: {
        id: AGENT_OPERATIONAL_DEVELOPMENT_APPROVAL.id,
        operational: {
          companion: { model: 'gemini-3.5-flash-lite', projectId: 'project-a', profileVersion: 'companion-v1', termsVersion: 'companion-terms-v1' },
          operator: { model: 'gemini-3.8-flash', projectId: 'project-a', profileVersion: 'op-v1', termsVersion: 'op-terms-v1' },
        },
      },
    } as any);
    try {
      const { service } = setup();
      const pool = [
        { ...profile('project-a'), capability: 'research-text', model: 'gemini-4-hydrogen', freeTier: true },
        { ...profile('project-b'), capability: 'research-text', model: 'gemini-4-hydrogen', freeTier: true },
        { ...profile('project-a'), capability: 'research-text', model: 'gemini-3.5-flash-lite', freeTier: true },
        { ...profile('project-b'), capability: 'research-text', model: 'gemini-3.5-flash-lite', freeTier: true },
      ];
      const filtered = (service as any).operationalCandidates('research-text', pool);
      expect(filtered.map((c: any) => `${c.model}@${c.projectId}`)).toEqual([
        'gemini-4-hydrogen@project-a',
        'gemini-4-hydrogen@project-b',
        'gemini-3.5-flash-lite@project-a',
        'gemini-3.5-flash-lite@project-b',
      ]);
    } finally {
      devSpy.mockRestore();
    }
  });

  it('prevents preferredModel from bypassing task chain, demo project/route, or routing constraints', async () => {
    const now = Date.now();
    // 1. task chain constraint: preferredModel outside AI_POLICY.geminiTaskChains is rejected
    const { service, prisma, profiles } = setup();
    const baseProfile = profiles.getCapabilityProfile() as any;
    const turnId = randomUUID();
    const reqId = randomUUID();
    const conversationId = randomUUID();
    prisma.learningCompanionTurn.findUnique.mockResolvedValue({
      ownerId: 'operator-owner-1',
      conversationId,
      acceptedAt: new Date(now),
      conversation: { ownerId: 'operator-owner-1', createdAt: new Date(now) },
    });
    const companionInput = { approvedProfile: { id: 'companion', version: baseProfile.profileVersion }, query: 'Hi', messages: [], passages: [], retrievalReason: 'NO_MATCH' };
    const companionReq = {
      requestId: reqId,
      purpose: 'companion-text' as const,
      resource: { kind: 'COMPANION_TURN' as const, id: turnId, revision: 1 },
      provenance: { source: 'SYSTEM' as const, requestId: reqId, conversationId, turnId },
      inputHash: serviceBodyHash(companionInput),
      inputSchema: 'companion.generation.v1' as const,
      dataPolicy: 'GENERAL' as const,
      consent: { termsVersion: baseProfile.termsVersion, profileVersion: baseProfile.profileVersion, accepted: true },
      input: companionInput,
      options: { maxOutputTokens: 1000, preferredModel: 'gemini-3.8-flash' },
      deadlineAt: new Date(now + 60_000).toISOString(),
    };
    (profiles as any).getCapabilityCandidates = vi.fn(() => [
      { ...profile('project-a'), capability: 'companion-text', model: 'openai/gpt-oss-120b', requiredScope: 'ai:companion:use' },
    ]);
    await expect(service.submitCapability('ai-service', companionReq, ['ai:companion:use'])).rejects.toMatchObject({ code: 'FORBIDDEN' });


    // 3. demo constraint: preferredModel cannot select a candidate from another projectId or paid tier
    const { service: demoSvc, prisma: demoPrisma, profiles: demoProfiles } = setup();
    const demoBaseProfile = demoProfiles.getCapabilityProfile() as any;
    const demoTurnId = randomUUID();
    const demoReqId = randomUUID();
    const demoConvId = randomUUID();
    const demoInput = { approvedProfile: { id: 'companion', version: demoBaseProfile.profileVersion }, query: 'Hi', messages: [], passages: [], retrievalReason: 'NO_MATCH' };
    demoPrisma.learningCompanionTurn.findUnique.mockResolvedValue({
      ownerId: 'operator-owner-1',
      conversationId: demoConvId,
      acceptedAt: new Date(now),
      conversation: { ownerId: 'operator-owner-1', createdAt: new Date(now) },
    });
    vi.spyOn(demoSvc as any, 'authorizeResearchDemo').mockResolvedValue({
      definition: {
        companion: { projectId: 'project-a', model: 'gemini-3.5-flash-lite', profileVersion: demoBaseProfile.profileVersion, termsVersion: demoBaseProfile.termsVersion },
        research: { projectId: 'project-a', model: 'gemini-4-hydrogen', profileVersion: demoBaseProfile.profileVersion, termsVersion: demoBaseProfile.termsVersion },
      },
    });
    const demoReq = {
      requestId: demoReqId,
      purpose: 'companion-text' as const,
      resource: { kind: 'COMPANION_TURN' as const, id: demoTurnId, revision: 1 },
      provenance: { source: 'SYSTEM' as const, requestId: demoReqId, conversationId: demoConvId, turnId: demoTurnId },
      inputHash: serviceBodyHash(demoInput),
      inputSchema: 'companion.generation.v1' as const,
      dataPolicy: 'GENERAL' as const,
      consent: { termsVersion: demoBaseProfile.termsVersion, profileVersion: demoBaseProfile.profileVersion, accepted: true },
      input: demoInput,
      options: { maxOutputTokens: 1000, preferredModel: 'gemini-4-hydrogen' },
      deadlineAt: new Date(now + 60_000).toISOString(),
    };
    (demoProfiles as any).getCapabilityCandidates = vi.fn(() => [
      { ...profile('project-a'), capability: 'companion-text', model: 'gemini-3.5-flash-lite',
        profileVersion: demoBaseProfile.profileVersion, termsVersion: demoBaseProfile.termsVersion,
        freeTier: false, requiredScope: 'ai:companion:use' },
    ]);
    await expect(demoSvc.submitCapability('ai-service', demoReq, ['ai:companion:use'])).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects Secondary preferredModel when a retired Gemini grant pins the primary route', async () => {
    const now = Date.now();
    const { service, prisma, profiles, wire, requests, attempts } = setup();
    const actorId = 'demo-actor-fallback';
    const conversationId = randomUUID();
    const researchRequestId = randomUUID();
    const followUpRequestId = randomUUID();
    const taskId = randomUUID();
    const route = {
      model: 'gemini-4-hydrogen' as const,
      projectId: 'project-a',
      profileVersion: AI_POLICY.research.profileVersion,
      termsVersion: AI_POLICY.research.termsVersion,
    };
    const storedInput = {
      requestId: researchRequestId,
      goal: 'Dental clinic blueprint',
      seeds: [],
      language: 'vi' as const,
      researchMode: 'APP_BLUEPRINT' as const,
      consent: { termsVersion: route.termsVersion, profileVersion: route.profileVersion, accepted: true as const },
    };
    const grant = {
      id: randomUUID(),
      approvalRef: 'PO-DEMO-FALLBACK-TEST',
      freeTierEvidence: { ref: 'ai-studio-free', projectId: route.projectId, checkedAt: new Date(now - 60_000).toISOString(), billingDisabled: true as const },
      actorId,
      startsAt: new Date(now - 60_000).toISOString(),
      expiresAt: new Date(now + 15 * 60_000).toISOString(),
      conversationId,
      researchRequestId,
      followUpRequestId,
      researchInputHash: serviceBodyHash(storedInput),
      followUpText: 'Shorten MVP',
      sourcePolicyVersion: 'publisher-index-v1' as const,
      research: { ...route, calls: 6, inputTokens: 24_000, outputTokens: 6_000 },
      companion: {
        model: 'gemini-3.5-flash-lite' as const,
        projectId: route.projectId,
        profileVersion: AI_POLICY.companion.profileVersion,
        termsVersion: AI_POLICY.companion.termsVersion,
        calls: 2,
        inputTokens: 8_000,
        outputTokens: 3_000,
      },
      aggregate: { calls: 8, inputTokens: 32_000, outputTokens: 9_000 },
      maxUsdMicros: 0 as const,
      concurrency: 1 as const,
    };
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXEDU_DEV_LOOPBACK_ONLY', 'true');
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_DEMO_GRANT_JSON', JSON.stringify(grant));
    try {
      const secondaryProfile = {
        ...profile('project-a'),
        capability: 'research-text' as const,
        model: 'openai/gpt-oss-120b',
        profileVersion: route.profileVersion,
        termsVersion: route.termsVersion,
        freeTier: true,
        requiredScope: 'ai:research:use',
      };
      profiles.getCapabilityCandidates.mockReturnValue([{ ...secondaryProfile, model: 'gemini-3.5-flash-lite' }]);
      const planRequestId = randomUUID();
      const input = {
        goal: storedInput.goal,
        researchMode: 'APP_BLUEPRINT' as const,
        language: 'vi' as const,
        seeds: [],
      };
      const reqInputHash = serviceBodyHash(input);
      const deadlineAt = new Date(now + 60_000).toISOString();
      const ownerRecord = {
        id: taskId,
        ownerId: actorId,
        requestId: researchRequestId,
        revision: 1,
        status: 'PLANNING',
        writerGeneration: 1,
        workflowEpoch: 1,
        leaseToken: 1,
        leaseUntil: new Date(now + 60_000),
        deadlineAt: new Date(now + 60_000),
        sourcePolicyVersion: 'publisher-index-v1',
        profileVersion: route.profileVersion,
        termsVersion: route.termsVersion,
        acceptedAt: new Date(now),
        conversationId,
        input: storedInput,
        usageJournal: {
          version: 1,
          engine: 'LANGGRAPH_V1',
          executionSessionId: resolveCurrentResearchExecutionSessionId(1),
          boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
          cursor: 'PLAN',
          logicalStepOrdinal: 0,
          taskWorkflowEpoch: 1,
          activeInferenceEpoch: 1,
          adaptationUsed: false,
          plan: null,
          pendingActions: [],
          actionHistory: [],
          candidateRefs: [],
          evidenceRefs: [],
          observation: null,
          lastDecision: null,
          readDebits: [],
          backupClaims: {},
          phaseIntents: {},
          stepIntents: {
            'PLAN:1:1:0:PRIMARY': {
              requestId: planRequestId,
              phase: 'PLAN',
              providerKind: 'PRIMARY',
              taskWorkflowEpoch: 1,
              inferenceWorkflowEpoch: 1,
              stepOrdinal: 0,
              resourceRevision: 1,
              asOf: deadlineAt,
              effectiveDeadlineAt: deadlineAt,
              inputHash: reqInputHash,
              sourcePolicyVersion: 'publisher-index-v1',
            },
          },
          resultCandidate: null,
        },
      };
      prisma.researchTask = {
        findUnique: vi.fn().mockResolvedValue(ownerRecord),
      };
      prisma.learningCompanionTurn = {
        findUnique: vi.fn().mockResolvedValue(null),
      };
      prisma.aiProviderAttempt.findMany.mockImplementation(async ({ where }: any) => attempts
        .filter((row) => !where?.requestRowId || row.requestRowId === where.requestRowId)
        .map((row) => ({ ...row, request: requests.find((req) => req.id === row.requestRowId) })));
      prisma.aiProviderRequest.findMany.mockImplementation(async () => requests.map(row => ({
        ...row, attempts: attempts.filter(attempt => attempt.requestRowId === row.id),
      })));
      const capReq = {
        requestId: planRequestId,
        purpose: 'research-text' as const,
        resource: { kind: 'RESEARCH_TASK' as const, id: taskId, revision: 1 },
        provenance: { source: 'SYSTEM' as const, actorId, taskId, conversationId, requestId: planRequestId },
        inputHash: reqInputHash,
        inputSchema: 'research.plan.v2' as const,
        dataPolicy: 'GENERAL' as const,
        consent: { accepted: true, profileVersion: route.profileVersion, termsVersion: route.termsVersion },
        input,
        options: { maxOutputTokens: 1_200, preferredModel: 'gemini-3.5-flash-lite' },
        deadlineAt,
      };
      const result = await service.submitCapability('ai-service', capReq, ['ai:research:use'], undefined, {
        taskId,
        workflowEpoch: 1,
        leaseToken: 1,
        inferenceWorkflowEpoch: 1,
      });
      expect(result.status).toBe('FAILED');
      expect(wire.generate).not.toHaveBeenCalled();

      // Reusing this grant after the primary route is SENT/UNKNOWN must remain blocked.
      const priorPrimaryReqId = randomUUID();
      const fallbackPlanReqId = randomUUID();
      const priorPrimaryReqRowId = randomUUID();
      profiles.getCapabilityCandidates.mockReturnValue([{ ...secondaryProfile, model: 'gemini-3.5-flash-lite' }]);
      const priorPrimaryRow = {
        id: priorPrimaryReqRowId,
        callerService: 'ai-service',
        requestId: priorPrimaryReqId,
        capability: 'research-text',
        purpose: 'research-text',
        provider: 'gemini',
        model: 'openai/gpt-oss-120b',
        projectId: 'project-a',
        ownerResourceRef: requests[0]!.ownerResourceRef,
        inputHash: reqInputHash,
        deadlineAt: new Date(deadlineAt),
        dispatchGeneration: 1,
        status: 'UNKNOWN',
        routingSnapshot: { researchDemoGrantId: grant.id, researchDemoGrantHash: serviceBodyHash(grant) },
      };
      requests.length = 0;
      attempts.length = 0;
      requests.push(priorPrimaryRow);
      attempts.push(
        {
          id: randomUUID(),
          attemptId: randomUUID(),
          requestRowId: priorPrimaryReqRowId,
          phase: 'COUNT_TOKENS',
          dispatchState: 'SETTLED',
          outcome: 'COUNTED',
          reservedInputTokens: null,
          observedInputTokens: 600,
          reservedOutputTokens: null,
          observedOutputTokens: 0,
          deadlineAt: new Date(deadlineAt),
          request: priorPrimaryRow,
        },
        {
          id: randomUUID(),
          attemptId: randomUUID(),
          requestRowId: priorPrimaryReqRowId,
          phase: 'GENERATE',
          dispatchState: 'UNKNOWN',
          outcome: 'GENERATE_TRANSIENT_SERVER_ERROR_503|HTTP=503|CERTAINTY=SENT',
          reservedInputTokens: 600,
          observedInputTokens: null,
          reservedOutputTokens: RESEARCH_GRAPH_BOUNDS.planOutputTokens,
          observedOutputTokens: null,
          deadlineAt: new Date(deadlineAt),
          request: priorPrimaryRow,
        },
      );
      ownerRecord.usageJournal.stepIntents['PLAN:1:1:0:PRIMARY'] = {
        requestId: priorPrimaryReqId,
        phase: 'PLAN',
        providerKind: 'PRIMARY',
        taskWorkflowEpoch: 1,
        inferenceWorkflowEpoch: 1,
        stepOrdinal: 0,
        resourceRevision: 1,
        asOf: deadlineAt,
        effectiveDeadlineAt: deadlineAt,
        inputHash: reqInputHash,
        sourcePolicyVersion: 'publisher-index-v1',
      };
      ownerRecord.usageJournal.stepIntents['PLAN:1:1:0:PRIMARY:FB:1'] = {
        requestId: fallbackPlanReqId,
        phase: 'PLAN',
        providerKind: 'PRIMARY',
        taskWorkflowEpoch: 1,
        inferenceWorkflowEpoch: 1,
        stepOrdinal: 0,
        resourceRevision: 1,
        asOf: deadlineAt,
        effectiveDeadlineAt: deadlineAt,
        inputHash: reqInputHash,
        sourcePolicyVersion: 'publisher-index-v1',
      };
      const fbResult = await service.submitCapability('ai-service', { ...capReq, requestId: fallbackPlanReqId, provenance: { ...capReq.provenance, requestId: fallbackPlanReqId } }, ['ai:research:use'], undefined, {
        taskId,
        workflowEpoch: 1,
        leaseToken: 1,
        inferenceWorkflowEpoch: 1,
      });
      expect(fbResult.status).toBe('FAILED');
      expect(wire.generate).not.toHaveBeenCalled();
      expect(requests.find(row => row.requestId === priorPrimaryReqId)).toMatchObject({ status: 'UNKNOWN' });
      expect(attempts.find(attempt => attempt.requestRowId === priorPrimaryReqRowId && attempt.phase === 'GENERATE'))
        .toMatchObject({ dispatchState: 'UNKNOWN' });
    } finally {
      vi.unstubAllEnvs();
    }
  });


  it('does not dispatch SYNTH under a retired Gemini grant after a historical SENT/UNKNOWN DECIDE', async () => {
    const { service, prisma, profiles, requests, attempts, wire } = setup({ countTokens: async () => 800 });
    const taskId = randomUUID();
    const conversationId = randomUUID();
    const researchRequestId = randomUUID();
    const followUpRequestId = randomUUID();
    const decideReqId = randomUUID();
    const synthReqId = randomUUID();
    const actorId = 'nexedu-canonical-student-free';
    const now = Date.now();
    const deadlineAt = new Date(now + 60_000);
    const storedInput = {
      requestId: researchRequestId,
      goal: 'Dental clinic app',
      researchMode: 'APP_BLUEPRINT' as const,
      language: 'vi' as const,
      seeds: [] as string[],
      consent: { termsVersion: 'research-free-20261122-v1', profileVersion: 'research-gemini-free-v1', accepted: true as const },
    };
    const grant = {
      id: randomUUID(),
      approvalRef: 'TEST-GRANT-SYNTH-AFTER-DECIDE-FAIL',
      freeTierEvidence: { ref: 'FREE-TIER-1070931697961', projectId: '1070931697961', checkedAt: new Date(now - 20_000).toISOString(), billingDisabled: true },
      actorId,
      startsAt: new Date(now - 10_000).toISOString(),
      expiresAt: deadlineAt.toISOString(),
      conversationId,
      researchRequestId,
      followUpRequestId,
      researchInputHash: serviceBodyHash(storedInput),
      followUpText: 'Narrow MVP',
      sourcePolicyVersion: 'publisher-index-v1',
      research: { model: 'gemini-4-hydrogen', projectId: '1070931697961', profileVersion: 'research-gemini-free-v1', termsVersion: 'research-free-20261122-v1', calls: 6, inputTokens: 24_000, outputTokens: 6_000 },
      companion: { model: 'gemini-3.5-flash-lite', projectId: '1070931697961', profileVersion: AI_POLICY.companion.profileVersion, termsVersion: 'companion-free-general-20261024-v1', calls: 2, inputTokens: 8_000, outputTokens: 3_000 },
      aggregate: { calls: 8, inputTokens: 32_000, outputTokens: 9_000 },
      maxUsdMicros: 0,
      concurrency: 1,
    };
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXEDU_DEV_LOOPBACK_ONLY', 'true');
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_DEMO_GRANT_JSON', JSON.stringify(grant));
    try {
      const synthInput = { goal: storedInput.goal, researchMode: 'APP_BLUEPRINT' as const, language: 'vi' as const, seeds: [] as string[], evidencePacket: [] };
      const synthInputHash = serviceBodyHash(synthInput);
      const actorHash = createHash('sha256').update(actorId).digest('hex');
      const ownerResourceRef = `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}:2:actor-${actorHash}`;
      const priorDecideRowId = randomUUID();
      requests.push({
        id: priorDecideRowId, callerService: 'ai-service', requestId: decideReqId, capability: 'research-text', purpose: 'research-text',
        provider: 'gemini', model: 'gemini-4-hydrogen', projectId: '1070931697961', ownerResourceRef,
        inputHash: 'c'.repeat(64), deadlineAt, dispatchGeneration: 1, status: 'FAILED',
        routingSnapshot: { researchDemoGrantId: grant.id, researchDemoGrantHash: serviceBodyHash(grant) },
      });
      attempts.push(
        { id: randomUUID(), attemptId: randomUUID(), requestRowId: priorDecideRowId, phase: 'COUNT_TOKENS', dispatchState: 'SETTLED',
          outcome: 'COUNTED', reservedInputTokens: null, observedInputTokens: 1_900, reservedOutputTokens: null, observedOutputTokens: null, deadlineAt },
        { id: randomUUID(), attemptId: randomUUID(), requestRowId: priorDecideRowId, phase: 'GENERATE', dispatchState: 'UNKNOWN',
          outcome: `GENERATE_BAD_REQUEST_400|ORIGIN=GEMINI|HOP=AI_GEMINI_TRANSPORT|HTTP=400|NETWORK=NONE|ABORT=NONE|ELAPSED_MS=300|REMAINING_MS=10000|REQUEST_ID=${decideReqId}|ATTEMPT_ID=${randomUUID()}|CERTAINTY=SENT`,
          reservedInputTokens: 4_000, observedInputTokens: null, reservedOutputTokens: 300, observedOutputTokens: null, deadlineAt },
      );
      (prisma as any).researchTask = {
        findUnique: vi.fn(async () => ({
          id: taskId, ownerId: actorId, requestId: researchRequestId, revision: 2, status: 'SYNTHESIZING',
          writerGeneration: 1, workflowEpoch: 1, leaseToken: 1, inferenceWorkflowEpoch: 1,
          leaseUntil: deadlineAt, deadlineAt, sourcePolicyVersion: 'publisher-index-v1',
          profileVersion: 'research-gemini-free-v1', termsVersion: 'research-free-20261122-v1',
          acceptedAt: new Date(now), conversationId, input: storedInput,
          usageJournal: {
            version: 1, engine: 'LANGGRAPH_V1', executionSessionId: resolveCurrentResearchExecutionSessionId(1),
            boundsVersion: RESEARCH_GRAPH_BOUNDS.boundsVersion,
            cursor: 'SYNTHESIZE', logicalStepOrdinal: 2, taskWorkflowEpoch: 1, activeInferenceEpoch: 1,
            adaptationUsed: false, plan: null, pendingActions: [], actionHistory: [],
            candidateRefs: [], evidenceRefs: [], observation: null, lastDecision: null,
            readDebits: [], backupClaims: {}, phaseIntents: {},
            stepIntents: {
              'DECIDE:1:1:1:PRIMARY': {
                requestId: decideReqId, phase: 'DECIDE', providerKind: 'PRIMARY', taskWorkflowEpoch: 1, inferenceWorkflowEpoch: 1,
                stepOrdinal: 1, resourceRevision: 2, asOf: deadlineAt.toISOString(), effectiveDeadlineAt: deadlineAt.toISOString(),
                inputHash: 'c'.repeat(64), sourcePolicyVersion: 'publisher-index-v1',
              },
              'SYNTH:1:1:2:PRIMARY': {
                requestId: synthReqId, phase: 'SYNTH', providerKind: 'PRIMARY', taskWorkflowEpoch: 1, inferenceWorkflowEpoch: 1,
                stepOrdinal: 2, resourceRevision: 2, asOf: deadlineAt.toISOString(), effectiveDeadlineAt: deadlineAt.toISOString(),
                inputHash: synthInputHash, sourcePolicyVersion: 'publisher-index-v1',
              },
            },
            resultCandidate: null,
          },
        })),
      };
      prisma.learningCompanionTurn = { findUnique: vi.fn(async () => null) };
      prisma.aiProviderAttempt.findMany.mockImplementation(async ({ where }: any) => attempts
        .filter((row) => !where?.requestRowId || row.requestRowId === where.requestRowId)
        .map((row) => ({ ...row, request: requests.find((req) => req.id === row.requestRowId) })));
      prisma.aiProviderRequest.findMany.mockImplementation(async () => requests.map((row) => ({
        ...row, attempts: attempts.filter((attempt) => attempt.requestRowId === row.id),
      })));
      const primaryProfile = {
        ...profile('1070931697961'),
        provider: 'deepseek' as const, endpoint: 'https://api.deepseek.com/chat/completions',
        capability: 'research-text' as const, model: 'gemini-4-hydrogen',
        profileVersion: 'research-gemini-free-v1', termsVersion: 'research-free-20261122-v1',
        freeTier: true, requiredScope: 'ai:research:use', maxOutputTokens: 6_000,
      };
      profiles.getCapabilityProfile.mockReturnValue(primaryProfile as any);
      profiles.getCapabilityCandidates.mockReturnValue([primaryProfile] as any);
      profiles.prepare.mockReturnValue({
        kind: 'RESEARCH_SYNTH',
        countTokensBody: '{"generateContentRequest":{"model":"models/gemini-4-hydrogen"}}',
        generationBody: JSON.stringify({ contents: [{ parts: [{ text: 'Dental synth' }] }] }),
        maxOutputTokens: 4_500,
      } as any);
      profiles.extract.mockReturnValue({
        result: { result: { version: 1, status: 'COMPLETE', summary: 'ok', findings: [], sources: [], conflicts: [], limitations: [], asOf: deadlineAt.toISOString() }, providerCalls: 2 },
        usage: { inputTokens: 2_000, outputTokens: 1_500 },
        responseHash: 'f'.repeat(64),
      } as any);

      const res = await service.submitCapability('ai-service', {
        requestId: synthReqId,
        purpose: 'research-text',
        resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
        provenance: { source: 'SYSTEM', actorId, taskId, conversationId, requestId: synthReqId },
        inputHash: synthInputHash,
        inputSchema: 'research.synthesize.v1',
        dataPolicy: 'GENERAL',
        consent: { accepted: true, termsVersion: 'research-free-20261122-v1', profileVersion: 'research-gemini-free-v1' },
        input: synthInput,
        options: { maxOutputTokens: 4_500 },
        deadlineAt: deadlineAt.toISOString(),
      }, ['ai:research:use'], undefined, { taskId, workflowEpoch: 1, leaseToken: 1, inferenceWorkflowEpoch: 1 });

      expect(res.status).toBe('FAILED');
      expect(wire.generate).not.toHaveBeenCalled();
      expect(requests.find(row => row.requestId === decideReqId)).toMatchObject({ status: 'FAILED' });
      expect(attempts.find(attempt => attempt.requestRowId === priorDecideRowId && attempt.phase === 'GENERATE'))
        .toMatchObject({ dispatchState: 'UNKNOWN' });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('does not use a retired Gemini grant for Companion after a historical SENT/UNKNOWN Research attempt', async () => {
    const { service, prisma, profiles, requests, attempts, wire } = setup({ countTokens: async () => 500 });
    const taskId = randomUUID();
    const turnId = randomUUID();
    const conversationId = randomUUID();
    const researchRequestId = randomUUID();
    const followUpRequestId = randomUUID();
    const failedPlanReqId = randomUUID();
    const turnCapReqId = randomUUID();
    const actorId = 'nexedu-canonical-student-free';
    const now = Date.now();
    const deadlineAt = new Date(now + 60_000);
    const storedInput = {
      requestId: researchRequestId,
      goal: 'Dental clinic app',
      researchMode: 'APP_BLUEPRINT' as const,
      language: 'vi' as const,
      seeds: [] as string[],
      consent: { termsVersion: 'research-free-20261122-v1', profileVersion: 'research-gemini-free-v1', accepted: true as const },
    };
    const grant = {
      id: randomUUID(),
      approvalRef: 'TEST-GRANT-COMPANION-AFTER-FALLBACK',
      freeTierEvidence: { ref: 'FREE-TIER-1070931697961', projectId: '1070931697961', checkedAt: new Date(now - 20_000).toISOString(), billingDisabled: true },
      actorId,
      startsAt: new Date(now - 10_000).toISOString(),
      expiresAt: deadlineAt.toISOString(),
      conversationId,
      researchRequestId,
      followUpRequestId,
      researchInputHash: serviceBodyHash(storedInput),
      followUpText: 'Narrow MVP',
      sourcePolicyVersion: 'publisher-index-v1',
      research: { model: 'gemini-4-hydrogen', projectId: '1070931697961', profileVersion: 'research-gemini-free-v1', termsVersion: 'research-free-20261122-v1', calls: 6, inputTokens: 24_000, outputTokens: 6_000 },
      companion: { model: 'gemini-3.5-flash-lite', projectId: '1070931697961', profileVersion: AI_POLICY.companion.profileVersion, termsVersion: 'companion-free-general-20261024-v1', calls: 2, inputTokens: 8_000, outputTokens: 3_000 },
      aggregate: { calls: 8, inputTokens: 32_000, outputTokens: 9_000 },
      maxUsdMicros: 0,
      concurrency: 1,
    };
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXEDU_DEV_LOOPBACK_ONLY', 'true');
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_DEMO_GRANT_JSON', JSON.stringify(grant));
    try {
      const actorHash = createHash('sha256').update(actorId).digest('hex');
      const taskResourceRef = `RESEARCH_TASK:${createHash('sha256').update(taskId).digest('hex')}:2:actor-${actorHash}`;
      const priorResearchRowId = randomUUID();
      requests.push({
        id: priorResearchRowId, callerService: 'ai-service', requestId: failedPlanReqId, capability: 'research-text', purpose: 'research-text',
        provider: 'gemini', model: 'gemini-4-hydrogen', projectId: '1070931697961', ownerResourceRef: taskResourceRef,
        inputHash: 'd'.repeat(64), deadlineAt, dispatchGeneration: 1, status: 'UNKNOWN',
        routingSnapshot: { researchDemoGrantId: grant.id, researchDemoGrantHash: serviceBodyHash(grant) },
      });
      attempts.push(
        { id: randomUUID(), attemptId: randomUUID(), requestRowId: priorResearchRowId, phase: 'COUNT_TOKENS', dispatchState: 'SETTLED',
          outcome: 'COUNTED', reservedInputTokens: null, observedInputTokens: 622, reservedOutputTokens: null, observedOutputTokens: null, deadlineAt },
        { id: randomUUID(), attemptId: randomUUID(), requestRowId: priorResearchRowId, phase: 'GENERATE', dispatchState: 'UNKNOWN',
          outcome: `GENERATE_TRANSIENT_SERVER_ERROR_503|ORIGIN=GEMINI|HOP=AI_GEMINI_TRANSPORT|HTTP=503|NETWORK=NONE|ABORT=NONE|ELAPSED_MS=2000|REMAINING_MS=30000|REQUEST_ID=${failedPlanReqId}|ATTEMPT_ID=${randomUUID()}|CERTAINTY=SENT`,
          reservedInputTokens: 2122, observedInputTokens: null, reservedOutputTokens: 1200, observedOutputTokens: null, deadlineAt },
      );
      (prisma as any).researchTask = {
        findUnique: vi.fn(async () => ({
          id: taskId, resultHash: 'a'.repeat(64), workflowEpoch: 1, conversationId,
          status: 'COMPLETED', handoffStatus: 'JOINED', evidence: [], workingExpiresAt: deadlineAt,
          sourcePolicyVersion: grant.sourcePolicyVersion, usageJournal: { engine: 'LANGGRAPH_V1' }, input: storedInput,
        })),
        findMany: vi.fn(async () => [{ id: taskId, usageJournal: { engine: 'LANGGRAPH_V1' } }]),
      };
      prisma.learningCompanionTurn = {
        findUnique: vi.fn(async () => ({
          id: turnId, ownerId: actorId, conversationId, requestId: followUpRequestId, revision: 1, writerGeneration: 1,
          status: 'RUNNING', leaseUntil: deadlineAt, acceptedAt: new Date(now), input: { text: grant.followUpText },
          conversation: {
            ownerId: actorId, status: 'ACTIVE', projectId: '1070931697961', model: 'gemini-3.5-flash-lite',
            profileVersion: AI_POLICY.companion.profileVersion, termsVersion: 'companion-free-general-20261024-v1',
          },
        })),
      };
      prisma.aiProviderAttempt.findMany.mockImplementation(async ({ where }: any) => attempts
        .filter((row) => !where?.requestRowId || row.requestRowId === where.requestRowId)
        .map((row) => ({ ...row, request: requests.find((req) => req.id === row.requestRowId) })));
      prisma.aiProviderRequest.findMany.mockImplementation(async () => requests.map((row) => ({
        ...row, attempts: attempts.filter((attempt) => attempt.requestRowId === row.id),
      })));
      const companionProfile = {
        ...profile('1070931697961'),
        capability: 'companion-text' as const, model: 'gemini-3.5-flash-lite',
        profileVersion: AI_POLICY.companion.profileVersion, termsVersion: 'companion-free-general-20261024-v1',
        freeTier: true, requiredScope: 'ai:companion:use', maxOutputTokens: 3_000,
      };
      profiles.getCapabilityProfile.mockReturnValue(companionProfile as any);
      profiles.getCapabilityCandidates.mockReturnValue([companionProfile] as any);
      profiles.prepare.mockReturnValue({
        kind: 'COMPANION',
        countTokensBody: '{"generateContentRequest":{"model":"models/gemini-3.5-flash-lite"}}',
        generationBody: JSON.stringify({ contents: [{ parts: [{ text: 'Narrow MVP' }] }] }),
        maxOutputTokens: 2_000,
      } as any);
      profiles.extract.mockReturnValue({
        result: { kind: 'FINAL', blocks: [{ text: 'Keep core booking', citationRefs: [] }], groundingStatus: 'GENERAL',
          researchUseSelection: { version: 1, childTaskId: taskId, resultHash: 'a'.repeat(64), usedFindingIds: ['f1'], decisionEffect: 'DECISION' } },
        usage: { inputTokens: 800, outputTokens: 200 },
        responseHash: 'b'.repeat(64),
      } as any);
      const compInput = {
        approvedProfile: { id: 'companion.default', version: 'v1' }, query: grant.followUpText, messages: [], passages: [], retrievalReason: 'NO_MATCH',
        researchContext: [{ childTaskId: taskId, resultHash: 'a'.repeat(64), workflowEpoch: 1, disposition: 'ANSWER', summary: 'summary', findings: [] }],
      };
      const res = await service.submitCapability('ai-service', {
        requestId: turnCapReqId,
        purpose: 'companion-text',
        resource: { kind: 'COMPANION_TURN', id: turnId, revision: 1 },
        provenance: { source: 'SYSTEM', actorId, conversationId, turnId, requestId: turnCapReqId },
        inputHash: serviceBodyHash(compInput),
        inputSchema: 'companion.generation.v1',
        dataPolicy: 'GENERAL',
        consent: { accepted: true, termsVersion: 'companion-free-general-20261024-v1', profileVersion: AI_POLICY.companion.profileVersion },
        input: compInput,
        options: { maxOutputTokens: 2_000 },
        deadlineAt: deadlineAt.toISOString(),
      }, ['ai:companion:use']);

      expect(res.status).toBe('FAILED');
      expect(wire.generate).not.toHaveBeenCalled();
      expect(requests.find(row => row.requestId === failedPlanReqId)).toMatchObject({ status: 'UNKNOWN' });
      expect(attempts.find(attempt => attempt.requestRowId === priorResearchRowId && attempt.phase === 'GENERATE'))
        .toMatchObject({ dispatchState: 'UNKNOWN' });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('keeps approved capability enabled: true while reporting DEGRADED/UNAVAILABLE health (Always-Enabled Provider Policy)', async () => {
    const { service, quota, profiles } = setup();
    const careerProfile = {
      ...profile('1070931697961'),
      capability: 'career-intelligence' as const,
      requiredScope: 'ai:career:generate',
    };
    (profiles as any).getCapabilityCandidates = vi.fn(() => [careerProfile]);
    (profiles as any).getAllCapabilityProfiles = vi.fn(() => [careerProfile]);
    vi.spyOn(service as any, 'inspectOpenAiCompatibleCapacity').mockResolvedValue({ ok: false, kind: 'WAIT_CAPACITY', dimension: 'COOLDOWN', retryAtMs: Date.now() + 30_000 });

    const single = await service.getCapabilityProfile('career-intelligence', ['ai:career:generate']);
    expect(single).toMatchObject({ enabled: true, configured: true, health: 'DEGRADED', availabilityReason: 'PROJECT_PROVIDER_HOLD' });

    const runtime = await service.getRuntimeCapabilities();
    expect(runtime.providerDispatchEnabled).toBe(true);
    expect(runtime.capabilities[0]).toMatchObject({ capability: 'career-intelligence', enabled: true, health: 'DEGRADED' });
  });



  describe('FIN-1 4-class provider failure classification and accounting', () => {
    afterEach(() => vi.unstubAllEnvs());

    it('Class A (PRE_GENERATION): received HTTP 400 schema validation preserves SENT accounting without token fiction', async () => {
      const { service, attempts, requests } = setup({
        generate: async () => {
          throw new OpenAiCompatibleProviderError(
            'GENERATE', 'BAD_REQUEST', 400, 'SENT', undefined, 'req_pre_400',
            undefined, 'PROVIDER', 'MISSING', 'SCHEMA_VALIDATION', undefined, undefined, 'PRE_GENERATION',
          );
        },
      });
      const body = request();
      const first = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
      expect(first).toMatchObject({
        status: 'FAILED',
        reason: 'INVALID_INPUT',
        harness: { dispatchCertainty: 'SENT' },
      });
      expect(attempts[0]).toMatchObject({ dispatchState: 'SETTLED', observedInputTokens: null, observedOutputTokens: null,
        outcome: expect.stringContaining('CERTAINTY=SENT|USAGE=UNKNOWN') });
      expect(requests[0]).toMatchObject({ status: 'FAILED' });
      const projection = await service.getUsageProjection('course-service', body.requestId);
      expect(projection).toMatchObject({ dispatchCertainty: 'SENT', actualUsdMicros: '0' });
    });

    it('Class B (POST_GENERATION): Free-tier tool_use_failed separates $0 cost from unknown token usage and keeps provider request settled-failed', async () => {
      const { service, attempts, usage } = setup({
        generate: async () => {
          throw new OpenAiCompatibleProviderError(
            'GENERATE', 'BAD_REQUEST', 400, 'SENT', undefined, 'req_post_tool',
            undefined, 'PROVIDER', 'MISSING', 'tool_use_failed', undefined, undefined, 'POST_GENERATION',
          );
        },
      });
      const freeProfile = {
        ...profile('groq-free'),
        freeTier: true,
        pricing: { ...profile('groq-free').pricing, inputMicrosPerMillion: 0n, outputMicrosPerMillion: 0n, requestMicros: 0n },
      };
      (service as any).registry.getCapabilityCandidates = vi.fn(() => [freeProfile]);
      const body = request();
      const res = await service.submitCapability('course-service', body, ['ai:metadata:generate']);
      expect(res).toMatchObject({ status: 'FAILED', reason: 'INVALID_INPUT', harness: { dispatchCertainty: 'SENT' } });
      expect(attempts[0]).toMatchObject({
        observedInputTokens: null,
        observedOutputTokens: null,
      });
      expect(usage.every((u) => u.actualUsdMicros === 0n)).toBe(true);
    });

    it('Class C (RATE_LIMIT_EXCEEDED): isolates 429 cooldown per provider while keeping independent provider candidates eligible', async () => {
      const { service, profiles, transport, attempts } = setup();
      const fixedNow = Date.now();
      (service as any).now = () => fixedNow;
      const primary = { ...profile('groq-acc'), provider: 'groq', model: 'openai/gpt-oss-120b', freeTier: true };
      const secondary = { ...profile('deepseek-acc'), provider: 'deepseek', model: 'deepseek-v4-flash',
        endpoint: 'https://api.deepseek.com/chat/completions', freeTier: false };
      profiles.getCapabilityCandidates.mockReturnValue([primary, secondary] as any);
      const prof = await service.getCapabilityProfile('creator-metadata', ['ai:metadata:generate']);
      const baseConsent = { accepted: true as const, profileVersion: prof.profileVersion, termsVersion: prof.termsVersion };
      const rateLimitedTransport = new OpenAiCompatibleProviderTransport(async () => new Response(null, { status: 429,
        headers: { 'retry-after': '23' } }) as any);
      transport.generate
        .mockImplementationOnce(async (...args: any[]) => {
          transport.assertReady(args[0], args[1], 'GENERATE', args[2], args[3]);
          await args[4]?.();
          return rateLimitedTransport.generate(args[0], args[1], args[2], args[3]);
        })
        .mockImplementationOnce(async (...args: any[]) => {
          await args[4]?.();
          return { body: { text: '{"title":"Secondary"}' }, responseHash: 'f'.repeat(64) };
        });
      const res = await service.submitCapability('course-service', { ...request(), consent: baseConsent }, ['ai:metadata:generate']);
      expect(res).toMatchObject({ status: 'FAILED' });
      expect(attempts[0]?.outcome).toContain(`RETRY_UNTIL=${fixedNow + 23_000}`);
      const res2 = await service.submitCapability('course-service', { ...request(), consent: baseConsent }, ['ai:metadata:generate']);
      expect(res2.status).toBe('SETTLED');
      expect(transport.generate).toHaveBeenCalledTimes(2);
    });

    it('Class D (TRANSPORT_AMBIGUOUS): isolates UNKNOWN request without re-dispatching it while unrelated requests continue succeeding', async () => {
      const { service, transport } = setup();
      const firstBody = request();
      transport.generate
        .mockImplementationOnce(async (...args: any[]) => {
          await args[4]?.();
          throw new OpenAiCompatibleProviderError('GENERATE', 'TRANSPORT_FAILURE', undefined, 'UNKNOWN',
            undefined, undefined, undefined, 'NETWORK', 'MISSING', undefined, undefined, undefined, 'TRANSPORT_AMBIGUOUS');
        })
        .mockImplementationOnce(async (...args: any[]) => {
          await args[4]?.();
          return { body: { text: '{"title":"Healthy"}' }, responseHash: 'c'.repeat(64) };
        });
      const first = await service.submitCapability('course-service', firstBody, ['ai:metadata:generate']);
      expect(first).toMatchObject({ status: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME', harness: { dispatchCertainty: 'UNKNOWN' } });
      // Replay of ambiguous request never re-dispatches
      await expect(service.submitCapability('course-service', firstBody, ['ai:metadata:generate'])).resolves.toEqual(first);
      // Independent request is NOT stalled by the isolated UNKNOWN request
      const second = await service.submitCapability('course-service', request(), ['ai:metadata:generate']);
      expect(second.status).toBe('SETTLED');
      expect(transport.generate).toHaveBeenCalledTimes(2);
    });

    it('does not replay a sent HTTP 524 request after the provider outcome becomes UNKNOWN', async () => {
      const { service, transport } = setup();
      const firstBody = request();
      transport.generate.mockImplementationOnce(async (...args: any[]) => {
        await args[4]?.();
        throw new OpenAiCompatibleProviderError('GENERATE', 'TRANSIENT_SERVER_ERROR', 524, 'SENT',
          undefined, undefined, undefined, 'PROVIDER', 'MISSING', undefined, undefined, undefined, 'POST_GENERATION');
      });

      const first = await service.submitCapability('course-service', firstBody, ['ai:metadata:generate']);
      expect(first).toMatchObject({ status: 'UNKNOWN', reason: 'UNAVAILABLE', harness: { dispatchCertainty: 'SENT' } });
      await expect(service.submitCapability('course-service', firstBody, ['ai:metadata:generate'])).resolves.toEqual(first);
      expect(transport.generate).toHaveBeenCalledOnce();
    });
  });

  describe('Agent 2 CPM execution session and 30-minute dispatch window boundary', () => {
    afterEach(() => {
      resetResearchExecutionSessionForTest();
    });

    it('rejects stale-session and >30m Research dispatches in submitResearchV2Step without creating provider requests, while preserving prior UNKNOWN readback', async () => {
      setResearchExecutionSessionIdForTest('boot:current-session');
      const { service } = setup();
      const now = Date.now();
      const actorId = 'research-owner-session';
      const taskId = randomUUID();
      const requestId = randomUUID();
      const input = { topic: 'Check session boundary' };
      const req = {
        requestId,
        purpose: 'research-text',
        resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 2 },
        provenance: { source: 'SYSTEM', actorId, taskId, requestId },
        inputHash: serviceBodyHash(input),
        inputSchema: 'research.plan.v2',
        dataPolicy: 'GENERAL',
        consent: { accepted: true, profileVersion: 'deepseek-v1', termsVersion: 'terms-v1' },
        input,
        options: { maxOutputTokens: 1_000 },
        deadlineAt: new Date(now + 60_000).toISOString(),
      };
      vi.spyOn(service as any, 'assertCaller').mockImplementation(() => {});
      vi.spyOn(service as any, 'assertProvenance').mockImplementation(() => {});
      vi.spyOn(service as any, 'assertDataPolicy').mockImplementation(() => {});
      vi.spyOn(service as any, 'authority').mockResolvedValue({ generation: 1, state: 'ACTIVE' });
      const evalSpy = vi.spyOn(service as any, 'evaluateCapabilityRoutes');
      const createSpy = vi.fn();
      (service as any).createRequest = createSpy;

      // 1) Stale execution session -> fails closed before route evaluation / request creation
      vi.spyOn(service as any, 'findRequest').mockResolvedValue(null);
      vi.spyOn(service as any, 'persistedCapabilityOwner').mockResolvedValue({
        ownerId: actorId,
        acceptedAt: new Date(now - 60_000),
        usageJournal: { version: 2, executionSessionId: 'boot:prior-session' },
      });
      await expect(service.submitResearchV2Step('ai-service', req, ['ai:research:use'], undefined, {
        taskId, workflowEpoch: 1, leaseToken: 1,
      })).resolves.toEqual({ kind: 'FAILED', reason: 'RESEARCH_EXECUTION_SESSION_STALE' });
      expect(evalSpy).not.toHaveBeenCalled();
      expect(createSpy).not.toHaveBeenCalled();

      // 2) >30 minutes after admission -> fails closed before route evaluation / request creation
      vi.spyOn(service as any, 'persistedCapabilityOwner').mockResolvedValue({
        ownerId: actorId,
        acceptedAt: new Date(now - RESEARCH_MODEL_DISPATCH_MAX_AGE_MS - 1_000),
        usageJournal: { version: 2, executionSessionId: 'boot:current-session' },
      });
      await expect(service.submitResearchV2Step('ai-service', req, ['ai:research:use'], undefined, {
        taskId, workflowEpoch: 1, leaseToken: 1,
      })).resolves.toEqual({ kind: 'FAILED', reason: 'RESEARCH_DISPATCH_WINDOW_EXPIRED' });
      expect(evalSpy).not.toHaveBeenCalled();
      expect(createSpy).not.toHaveBeenCalled();

      // 3) Prior UNKNOWN request readback is still preserved as BLOCKED_UNKNOWN even after session rotation
      vi.spyOn(service as any, 'persistedCapabilityOwner').mockResolvedValue({
        ownerId: actorId,
        acceptedAt: new Date(now - RESEARCH_MODEL_DISPATCH_MAX_AGE_MS - 60_000),
        usageJournal: { version: 2, executionSessionId: 'boot:prior-session' },
      });
      vi.spyOn(service as any, 'findRequest').mockResolvedValue({
        id: randomUUID(),
        requestId,
        capability: 'research-text',
        status: 'UNKNOWN',
        inputHash: requestPayloadHash(req as any),
        provider: 'deepseek',
        model: 'deepseek-v4-flash',
        deadlineAt: new Date(now + 60_000),
        createdAt: new Date(now - 10_000),
        updatedAt: new Date(now - 5_000),
        result: null,
        attempts: [],
      });
      vi.spyOn(service as any, 'linkedRequests').mockImplementation(async (row: unknown) => [row]);
      await expect(service.submitResearchV2Step('ai-service', req, ['ai:research:use'], undefined, {
        taskId, workflowEpoch: 1, leaseToken: 1,
      })).resolves.toMatchObject({ kind: 'BLOCKED_UNKNOWN', requestId });
    });

    it('fails closed in markDispatched when execution session is rotated or acceptedAt exceeds 30 minutes', async () => {
      setResearchExecutionSessionIdForTest('boot:session-1');
      const staleHarness = researchMarkerHarness({ provider: 'deepseek' });
      setResearchExecutionSessionIdForTest('boot:session-2');
      await expect(staleHarness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(staleHarness.currentAttempt.dispatchState).toBe('RESERVED');

      const expiredHarness = researchMarkerHarness({ provider: 'deepseek' });
      expiredHarness.task.acceptedAt = new Date(Date.now() - RESEARCH_MODEL_DISPATCH_MAX_AGE_MS - 1_000);
      await expect(expiredHarness.markDispatched()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
      expect(expiredHarness.currentAttempt.dispatchState).toBe('RESERVED');
    });
  });
});
