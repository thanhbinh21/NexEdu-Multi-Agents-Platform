import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadAiPolicy } from '../../../src/agent-core/policies/ai-policy.js';
import { applyProviderDispatchForRole } from '../../../src/process-role.js';
import { AiCapabilityService } from '../../../src/capabilities/ai-capability.service.js';
import { OpenAiCompatibleProviderAdapter } from '../../../src/infrastructure/llm/openai-compatible-provider.js';

import { capabilities, catalog, configured, configuredFor, ownerScopedCatalog } from './canonical-routes.fixture.js';
import { validateProviderConfiguration } from '../../../src/agent-core/policies/provider-config.js';
import { aiInferenceIntentV1Schema, buildAiProviderRouteSetConsent, isCurrentAiProviderRouteSetConsent } from '../../../src/agent-core/policies/canonical-routes.js';

describe('canonical CPM route configuration', () => {
  it('preserves the approved DeepSeek 600-second execution ceiling and 32K Analyst capacity', () => {
    const approved = JSON.parse(readFileSync(new URL('../../../config/approved-processing-profiles.v1.json', import.meta.url), 'utf8'));
    const p = approved.profiles.find((p: any) => p.id === 'deepseek-v4-flash-dev' && p.version === 'v2-personalization');
    const env: NodeJS.ProcessEnv = { NODE_ENV: 'production', CACHE_REDIS_URL: 'redis://fixture',
      AI_PROVIDER_DISPATCH_ENABLED: 'true', DEEPSEEK_API_KEY: 'only-a-test',
      NEXEDU_AI_ROUTING_POLICY_JSON: JSON.stringify({ version: 1, defaultOrder: ['PRIMARY'] }),
      NEXEDU_AI_SECONDARY_ENABLED: 'false' };
    for (const [field, value] of Object.entries({ ENABLED: 'true', PROFILE_ID: p.id, PROFILE_VERSION: p.version,
      BASE_URL: p.baseUrl, MODEL: p.model, PROTOCOL: p.protocol, API_KEY_ENV: p.apiKeyEnv, ACCOUNT_POOL_ID: p.accountPoolId,
      CAPABILITIES_JSON: JSON.stringify(p.capabilities), OPTIONS_JSON: JSON.stringify(p.options),
      LIMITS_JSON: JSON.stringify({ ...p.limits, timeoutMs: 600_000 }) })) env['NEXEDU_AI_PRIMARY_' + field] = value as string;
    const routes = loadAiPolicy(env, true, approved).canonicalRoutes;
    expect(routes?.status).toBe('READY');
    if (routes?.status !== 'READY') throw new Error('expected READY canonical routes');
    for (const task of ['GROUNDED_CHAT', 'KNOWLEDGE_SYNTHESIS', 'STUDY_TURN'] as const) {
      expect(routes.candidates(task)[0]).toMatchObject({ timeoutMs: 600_000, maxOutputTokens: 32_000, reasoningEffort: 'high' });
    }
    const profile = routes.candidates('KNOWLEDGE_SYNTHESIS')[0]!;
    const routeSet = buildAiProviderRouteSetConsent([profile.canonicalRoute!]);
    for (const [purpose, taskClass, outputSchemaRef, maxOutputTokens] of [
      ['MAIN', 'GROUNDED_CHAT', 'ai.main.decision.v2', 12_000],
      ['ANALYSIS', 'KNOWLEDGE_SYNTHESIS', 'ai.analysis.result.v3', 32_000],
      ['STUDY', 'STUDY_TURN', 'ai.study.batch.v1', 12_000],
    ] as const) {
      const intent = { schemaVersion: 1, requestId: '00000000-0000-4000-8000-000000000001',
        runId: '00000000-0000-4000-8000-000000000002', logicalStepId: 'test', ownerId: 'learner-1',
        conversationId: '00000000-0000-4000-8000-000000000003', runRevision: 1, workflowEpoch: 1,
        purpose, taskClass, contextHash: 'a'.repeat(64), messages: [{ role: 'user', content: 'Compare PostgreSQL 17 and 18' }],
        outputSchemaRef, maxOutputTokens, deadlineAt: new Date(Date.now() + 600_000).toISOString(),
        consent: { accepted: true, profileVersion: routeSet.routeSetVersion, termsVersion: p.termsVersion, routeSet } };
      const prepared = new OpenAiCompatibleProviderAdapter().prepareUnifiedForAdmission({
        resource: { kind: 'UNIFIED_RUN', id: intent.runId, revision: 1 }, inputSchema: outputSchemaRef,
        dataPolicy: 'GENERAL', input: intent, options: { maxOutputTokens }, consent: intent.consent,
        deadlineAt: intent.deadlineAt,
      } as never, profile);
      expect(prepared.maxOutputTokens).toBe(maxOutputTokens);
    }
    env.NEXEDU_AI_PRIMARY_LIMITS_JSON = JSON.stringify({ ...p.limits, timeoutMs: 600_001 });
    expect(loadAiPolicy(env, true, approved).canonicalRoutes?.status).toBe('INVALID');
  });
  it('serves approved unified routes in production only with explicit dispatch, cache and active authority', () => {
    const env = { ...configured(), NODE_ENV: 'production', CACHE_REDIS_URL: 'redis://fixture', AI_PROVIDER_DISPATCH_ENABLED: 'true' };
    const candidates = (input: NodeJS.ProcessEnv, active = true) => {
      const routes = loadAiPolicy(input, active, catalog).canonicalRoutes;
      if (routes?.status !== 'READY') throw new Error('fixture not configured');
      return routes.candidates('GROUNDED_CHAT');
    };
    expect(candidates(env).some(profile => profile.enabled)).toBe(true);
    expect(candidates({ ...env, AI_PROVIDER_DISPATCH_ENABLED: undefined }).every(profile => !profile.enabled)).toBe(true);
    expect(candidates({ ...env, AI_PROVIDER_DISPATCH_ENABLED: 'false' }).every(profile => !profile.enabled)).toBe(true);
    expect(candidates({ ...env, CACHE_REDIS_URL: '' }).every(profile => !profile.enabled)).toBe(true);
    expect(candidates(env, false).every(profile => !profile.enabled)).toBe(true);
  });
  it('keeps the new unified routes independent from active legacy provider scopes', () => {
    const key = 'legacy-test-key';
    const model = 'openai/gpt-oss-120b';
    const accountAlias = 'legacy-groq';
    const keyFingerprint = createHash('sha256').update(key).digest('hex');
    const freeTierBinding = createHash('sha256').update(JSON.stringify([accountAlias, model, keyFingerprint])).digest('hex');
    const env = { ...configured(), CACHE_REDIS_URL: 'redis://fixture', GROQ_API_KEY: key, NEXEDU_GROQ_ACCOUNT_ALIAS: accountAlias,
      NEXEDU_GROQ_QUALIFIED_MODEL: model, NEXEDU_GROQ_ZDR_VERIFIED: 'true', NEXEDU_GROQ_FREE_TIER_VERIFIED: 'true',
      NEXEDU_GROQ_FREE_TIER_BINDING_SHA256: freeTierBinding, NEXEDU_AI_COMPANION_PROVIDER: 'groq',
      NEXEDU_AI_COMPANION_MODEL: model, NEXEDU_AI_COMPANION_BASE_URL: 'https://api.groq.com/openai/v1',
      NEXEDU_AI_COMPANION_API_KEY_ENV: 'GROQ_API_KEY' };
    const policy = loadAiPolicy(env, true, catalog);

    expect(policy.canonicalRoutes?.status).toBe('READY');
    expect(policy.capabilityCandidates['companion-text'][0]).toMatchObject({ provider: 'groq', model });
  });
  it('reports canonical errors and isolates new inference from independently authorized existing ingress', () => {
    expect(validateProviderConfiguration({...configured(),NEXEDU_AI_PRIMARY_BASE_URL:'http://localhost'})).toEqual({
      valid:false,errors:['INVALID_CANONICAL_PROVIDER_CONFIGURATION']});
    const legacy = {DEEPSEEK_API_KEY:'test-key',DEEPSEEK_BASE_URL:'https://another.example.com/v1',DEEPSEEK_MODEL:'other'};
    const combined = loadAiPolicy({...configured(),...legacy},true,catalog);
    expect(combined.canonicalRoutes?.status).toBe('READY');
    for (const cap of ['career-intelligence','creator-metadata','creator-metadata-titles'] as const) {
      expect(combined.capabilityCandidates[cap][0]).toMatchObject({enabled:true,model:'other'});
    }
    expect(combined.capabilityCandidates['draft-assistance'][0]!.enabled).toBe(false);
    expect(loadAiPolicy(configured(),true,catalog).capabilityCandidates['career-intelligence'][0]!.enabled).toBe(false);
  });
  it('selects approved protocol bindings by task order and preserves an immutable, secret-free snapshot across config swaps', () => {
    const policy = loadAiPolicy(configured(), true, catalog);
    expect(policy).toHaveProperty('canonicalRoutes');
    const routes = policy.canonicalRoutes!;
    expect(routes.status).toBe('READY');
    if (routes.status !== 'READY') throw Error('fixture not configured');
    const first = routes.candidates('STUDY_TURN')[0]!;
    expect(first.model).toBe('beta-model');
    expect(first.accountAlias).toBe(routes.candidates('GROUNDED_CHAT')[0]!.accountAlias);
    expect(first.canonicalRoute!.options.outputTokenField).toBe('max_tokens');
    expect(Object.isFrozen(first.canonicalRoute!.limits)).toBe(true);
    expect(JSON.stringify(first.canonicalRoute)).not.toContain('only-a-test');
    const swapped = loadAiPolicy(configured(true), true, catalog).canonicalRoutes!;
    if (swapped.status !== 'READY') throw Error('fixture not configured');
    expect(swapped.candidates('STUDY_TURN')[0]!.model).toBe('alpha-model');
    expect(first.canonicalRoute!.model).toBe('beta-model');
  });
  it('binds OWNER_SCOPED_READ capability to the approved profile hash and rejects class escalation from GENERAL consent', () => {
    const generalPolicy = loadAiPolicy(configured(), true, catalog).canonicalRoutes!;
    const scopedPolicy = loadAiPolicy(configuredFor(ownerScopedCatalog), true, ownerScopedCatalog).canonicalRoutes!;
    if (generalPolicy.status !== 'READY' || scopedPolicy.status !== 'READY') throw Error('fixture not configured');
    const generalRoute = generalPolicy.candidates('GROUNDED_CHAT')[0]!.canonicalRoute!;
    const scopedRoute = scopedPolicy.candidates('GROUNDED_CHAT')[0]!.canonicalRoute!;
    expect(generalRoute.dataClasses).toEqual(['GENERAL']);
    expect(scopedRoute.dataClasses).toEqual(['GENERAL', 'OWNER_SCOPED_READ']);
    expect(scopedRoute.profileVersion).not.toBe(generalRoute.profileVersion);

    const generalConsent = buildAiProviderRouteSetConsent([generalRoute]);
    const scopedConsent = buildAiProviderRouteSetConsent([scopedRoute]);
    expect(generalConsent.approvedRoutes[0]!.dataClasses).toEqual(['GENERAL']);
    expect(scopedConsent.approvedRoutes[0]!.dataClasses).toEqual(['GENERAL', 'OWNER_SCOPED_READ']);
    expect(scopedConsent.routeSetVersion).not.toBe(generalConsent.routeSetVersion);
    expect(isCurrentAiProviderRouteSetConsent(scopedConsent)).toBe(true);

    const intent = { schemaVersion: 1, requestId: '00000000-0000-4000-8000-000000000001',
      runId: '00000000-0000-4000-8000-000000000002', logicalStepId: 'main', ownerId: 'learner-1',
      conversationId: '00000000-0000-4000-8000-000000000003', runRevision: 1, workflowEpoch: 1, purpose: 'MAIN',
      taskClass: 'GROUNDED_CHAT', contextHash: 'a'.repeat(64), messages: [{ role: 'user', content: 'Help me plan' }],
      outputSchemaRef: 'ai.main.decision.v1', dataClass: 'OWNER_SCOPED_READ',
      consent: { accepted: true, termsVersion: scopedConsent.approvedRoutes[0]!.termsVersion,
        profileVersion: scopedConsent.routeSetVersion, routeSet: generalConsent },
      maxOutputTokens: 64, deadlineAt: '2030-01-01T00:00:00.000Z' };
    expect(aiInferenceIntentV1Schema.safeParse(intent).success).toBe(false);
    const ownerIntent = { ...intent, consent: { ...intent.consent,
      profileVersion: scopedConsent.routeSetVersion, routeSet: scopedConsent } };
    expect(aiInferenceIntentV1Schema.safeParse(ownerIntent).success).toBe(true);
    const analysis = { ...ownerIntent, purpose: 'ANALYSIS', taskClass: 'KNOWLEDGE_SYNTHESIS',
      outputSchemaRef: 'ai.analysis.result.v3', maxOutputTokens: 32_000 };
    expect(aiInferenceIntentV1Schema.safeParse(analysis).success).toBe(true);
    expect(aiInferenceIntentV1Schema.safeParse({ ...analysis, maxOutputTokens: 32_001 }).success).toBe(false);
    expect(aiInferenceIntentV1Schema.safeParse({ ...analysis, outputSchemaRef: 'ai.analysis.result.v2' }).success).toBe(false);
    expect(aiInferenceIntentV1Schema.safeParse({ ...ownerIntent, maxOutputTokens: 12_001 }).success).toBe(false);
    expect(aiInferenceIntentV1Schema.safeParse({ ...analysis, purpose: 'STUDY', taskClass: 'STUDY_TURN',
      outputSchemaRef: 'ai.study.batch.v1' }).success).toBe(false);
    const request = { resource: { kind: 'UNIFIED_RUN', id: ownerIntent.runId, revision: 1 }, inputSchema: ownerIntent.outputSchemaRef,
      dataPolicy: 'OWNER_SCOPED_READ', input: ownerIntent, options: { maxOutputTokens: 64 },
      consent: { accepted: true, profileVersion: scopedConsent.routeSetVersion, termsVersion: ownerIntent.consent.termsVersion } } as never;
    expect(() => new OpenAiCompatibleProviderAdapter().prepare(request, scopedPolicy.candidates('GROUNDED_CHAT')[0]!, {})).not.toThrow();
  });
  it.each([
    { NEXEDU_AI_PRIMARY_PROFILE_ID: 'unqualified' }, { NEXEDU_AI_PRIMARY_MODEL: 'other-model' },
    { NEXEDU_AI_PRIMARY_ACCOUNT_POOL_ID: 'new-account' }, { NEXEDU_AI_PRIMARY_BASE_URL: 'https://127.0.0.1/v1' },
    { NEXEDU_AI_PRIMARY_OPTIONS_JSON: '{"headers":{}}' }, { NEXEDU_AI_PRIMARY_API_KEY_ENV: 'SERVICE_AUTH_KEYS' },
    { NEXEDU_AI_PRIMARY_CAPABILITIES_JSON: JSON.stringify({...capabilities,tools:true}) },
    { NEXEDU_AI_PRIMARY_MODEL_HINT: 'extra' },
    { NEXEDU_AI_ROUTING_POLICY_JSON:'{"version":1,"defaultOrder":["PRIMARY","PRIMARY"]}' },
  ])('rejects invalid or conflicting configuration as a whole', override => {
    const policy = loadAiPolicy({...configured(),...override}, true, catalog);
    expect(policy.canonicalRoutes?.status).toBe('INVALID');
    expect(policy.profiles.every(p => !p.enabled)).toBe(true);
  });
  it('requires independent approval and binds credential rotation without changing consent or account', () => {
    expect(loadAiPolicy(configured(),true).canonicalRoutes?.status).toBe('INVALID');
    const a = loadAiPolicy(configured(),true,catalog).canonicalRoutes!;
    const b = loadAiPolicy({...configured(),NEXEDU_AI_SECRET_FIXTURE:'rotated-test'},true,catalog).canonicalRoutes!;
    if (a.status !== 'READY' || b.status !== 'READY') throw Error('fixture');
    const before = a.candidates('GROUNDED_CHAT')[0]!, after = b.candidates('GROUNDED_CHAT')[0]!;
    expect(before.routeVersion).not.toBe(after.routeVersion);
    expect(before.profileVersion).toBe(after.profileVersion);
    expect(before.accountAlias).toBe(after.accountAlias);
  });
  it('removes canonical credential material from the dispatcher', () => {
    const env = configured();
    applyProviderDispatchForRole('dispatcher',env);
    expect(env.NEXEDU_AI_SECRET_FIXTURE).toBeUndefined();
    expect(env.AI_PROVIDER_DISPATCH_ENABLED).toBe('false');
  });
  it('rejects external and invalid unified submissions before database or transport', async () => {
    const cpm = new AiCapabilityService({} as never);
    expect(cpm).toHaveProperty('submitUnifiedInference');
    await expect(cpm.submitUnifiedInference('course-service', {} as never,['ai:companion:use'])).rejects.toMatchObject({code:'FORBIDDEN'});
    await expect(cpm.submitUnifiedInference('ai-service', {} as never,['ai:companion:use'])).rejects.toMatchObject({code:'INVALID_INPUT'});
  });
  it('prepares a bounded approved wire request and rejects malformed model output or inconsistent usage', () => {
    const policy = loadAiPolicy(configured(),true,catalog).canonicalRoutes;
    expect(policy?.status).toBe('READY');
    if (policy?.status !== 'READY') throw Error('fixture');
    const profile = policy.candidates('STUDY_TURN')[0]!;
    const adapter = new OpenAiCompatibleProviderAdapter();
    const request = {resource:{kind:'UNIFIED_RUN'},inputSchema:'ai.study.turn.v1', dataPolicy:'GENERAL',
      input:{taskClass:'STUDY_TURN',messages:[{role:'user',content:'Test question'}]}, options:{maxOutputTokens:64},
      consent:{accepted:true,profileVersion:profile.profileVersion,termsVersion:profile.termsVersion}} as never;
    const prepared = adapter.prepare(request,profile);
    expect(JSON.parse(prepared.generationBody)).toMatchObject({model:'beta-model',max_tokens:64,response_format:{type:'json_object'}});
    const result = {schemaVersion:1,stage:'QUESTION',question:{prompt:'Which example fits?'},sourceRefIds:[],limitations:[]};
    const response = {model:'beta-model',choices:[{finish_reason:'stop',message:{content:JSON.stringify(result)}}],
      usage:{prompt_tokens:17,completion_tokens:12,total_tokens:29}};
    expect(adapter.extract(request,profile,prepared,response)).toMatchObject({result:{mode:'JSON_INTENT',decision:result},reportedCostStatus:'MISSING',usage:{inputTokens:17,outputTokens:12}});
    expect(() => adapter.extract(request,profile,prepared,{...response,usage:{...response.usage,total_tokens:2}})).toThrow();
    expect(() => adapter.extract(request,profile,prepared,{...response,choices:[{finish_reason:'length',message:{content:JSON.stringify(result)}}]})).toThrow();
    expect(() => adapter.extract(request,profile,prepared,{...response,choices:[{finish_reason:'stop',message:{content:'{"ownerId":"someone"}'}}]})).toThrow();
  });

  it('loads the mounted approved-processing-profiles.v1.json catalog without fixture override', () => {
    const mounted = JSON.parse(readFileSync(new URL('../../../config/approved-processing-profiles.v1.json', import.meta.url), 'utf8'));
    const [primary, secondary] = mounted.profiles;
    const env: NodeJS.ProcessEnv = {
      NODE_ENV: 'development',
      CACHE_REDIS_URL: 'redis://fixture',
      GROQ_API_KEY: 'test-groq-placeholder',
      DEEPSEEK_API_KEY: 'test-deepseek-placeholder',
      NEXEDU_AI_ROUTING_POLICY_JSON: JSON.stringify({
        version: 1,
        defaultOrder: ['PRIMARY', 'SECONDARY'],
        taskClassOrder: { KNOWLEDGE_SYNTHESIS: ['SECONDARY', 'PRIMARY'] },
      }),
    };
    for (const [slot, profile] of [['PRIMARY', primary], ['SECONDARY', secondary]] as const) {
      env[`NEXEDU_AI_${slot}_ENABLED`] = 'true';
      env[`NEXEDU_AI_${slot}_PROFILE_ID`] = profile.id;
      env[`NEXEDU_AI_${slot}_PROFILE_VERSION`] = profile.version;
      env[`NEXEDU_AI_${slot}_BASE_URL`] = profile.baseUrl;
      env[`NEXEDU_AI_${slot}_MODEL`] = profile.model;
      env[`NEXEDU_AI_${slot}_PROTOCOL`] = profile.protocol;
      env[`NEXEDU_AI_${slot}_API_KEY_ENV`] = profile.apiKeyEnv;
      env[`NEXEDU_AI_${slot}_ACCOUNT_POOL_ID`] = profile.accountPoolId;
      env[`NEXEDU_AI_${slot}_CAPABILITIES_JSON`] = JSON.stringify(profile.capabilities);
      env[`NEXEDU_AI_${slot}_LIMITS_JSON`] = JSON.stringify(profile.limits);
      env[`NEXEDU_AI_${slot}_OPTIONS_JSON`] = JSON.stringify(profile.options);
    }
    const policy = loadAiPolicy(env, true);
    expect(policy.canonicalRoutes?.status).toBe('READY');
    if (policy.canonicalRoutes?.status !== 'READY') throw Error('mounted catalog failed');
    expect(policy.canonicalRoutes.candidates('GROUNDED_CHAT').map((c) => c.model)).toEqual(['openai/gpt-oss-120b', 'deepseek-v4.1-flash']);
    expect(policy.canonicalRoutes.candidates('KNOWLEDGE_SYNTHESIS').map((c) => c.model)).toEqual(['deepseek-v4.1-flash', 'openai/gpt-oss-120b']);
  });

  it('allows high reasoningEffort on deepseek canonical profiles', () => {
    const deepseekCaps = { ...capabilities, reasoningModes: ['none', 'low', 'medium', 'high'] };
    const deepseekOpts = { outputTokenField: 'max_tokens', reasoningEffort: 'high', unifiedWireMode: 'JSON_INTENT' };
    const deepseekCatalog = {
      version: 1,
      profiles: [
        {
          ...catalog.profiles[0]!,
          id: 'deepseek-v4-flash-dev',
          processorId: 'deepseek',
          gatewayId: 'xah-gateway',
          model: 'deepseek-v4.1-flash',
          capabilities: deepseekCaps,
          options: deepseekOpts,
        },
        catalog.profiles[1]!,
      ],
    };
    const env = configuredFor(deepseekCatalog as typeof catalog);
    env.NEXEDU_AI_PRIMARY_CAPABILITIES_JSON = JSON.stringify(deepseekCaps);
    env.NEXEDU_AI_PRIMARY_OPTIONS_JSON = JSON.stringify(deepseekOpts);

    const ready = loadAiPolicy(env, true, deepseekCatalog).canonicalRoutes;
    expect(ready?.status).toBe('READY');
    if (ready?.status !== 'READY') throw new Error('expected READY canonical routes');
    const dsRoute = ready.candidates('KNOWLEDGE_SYNTHESIS').find((c) => c.canonicalRoute?.processorId === 'deepseek');
    expect(dsRoute?.reasoningEffort).toBe('high');
    expect(dsRoute?.canonicalRoute?.options.reasoningEffort).toBe('high');
  });
});
