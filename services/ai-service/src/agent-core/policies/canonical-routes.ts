import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { isValidProviderJsonSchema, validatePublicHttpsUrl } from '@lms/nestjs-common';
import { AI_REQUEST_MAX_BYTES, AI_UNIFIED_LIMITS, authUserIdSchema } from '@lms/types';
import { z } from 'zod';
import type { ProviderProfile } from './ai-policy.js';

const slotSchema = z.enum(['PRIMARY', 'SECONDARY']);
const taskClassSchema = z.enum(['GROUNDED_CHAT', 'STUDY_TURN', 'KNOWLEDGE_SYNTHESIS', 'NATIVE_DECISION', 'CAREER', 'CREATOR']);
const dataClassSchema = z.enum(['GENERAL', 'OWNER_SCOPED_READ']);
export type TaskClass = z.infer<typeof taskClassSchema>;
const name = z.string().regex(/^[a-z0-9][a-z0-9._:-]{0,79}$/u);
const hash = z.string().regex(/^[a-f0-9]{64}$/u);
const text = z.string().trim().min(1);
const order = z.array(slotSchema).min(1).max(2).refine(v => new Set(v).size === v.length);
const policySchema = z.object({ version: z.literal(1), defaultOrder: order.default(['PRIMARY','SECONDARY']),
  taskClassOrder: z.partialRecord(taskClassSchema,order).optional() }).strict();
const positive = (max: number) => z.number().int().min(1).max(max);
const capabilitiesSchema = z.object({ modalities: z.tuple([z.literal('TEXT')]), tools: z.boolean(),
  structuredOutput: z.enum(['NONE','JSON_OBJECT','JSON_SCHEMA']), streaming: z.boolean(),
  reasoningModes: z.array(z.enum(['none','low','medium','high'])).min(1).max(4).refine(v => new Set(v).size === v.length),
  tokenCount: z.literal('LOCAL_O200K') }).strict();
const limitsSchema = z.object({ timeoutMs: positive(600_000), maxInputTokens: positive(2_000_000),
  maxOutputTokens: positive(256_000), maxWireBytes: positive(AI_REQUEST_MAX_BYTES), contextWindow: positive(2_000_000),
  headroom: z.number().int().min(0).max(256_000), maxConcurrency: positive(1000), rpm: positive(100_000),
  tpm: positive(100_000_000), rpd: positive(10_000_000).optional(), tpd: positive(1_000_000_000).optional() }).strict();
const optionsSchema = z.object({ outputTokenField: z.enum(['max_tokens','max_completion_tokens']).default('max_completion_tokens'),
  reasoningEffort: z.enum(['none','low','medium','high']).optional(), temperature: z.number().min(0).max(2).optional(),
  streaming:z.boolean().optional(), unifiedWireMode:z.enum(['JSON_INTENT','NATIVE_TOOLS']).default('JSON_INTENT') }).strict()
  .default({outputTokenField:'max_completion_tokens',unifiedWireMode:'JSON_INTENT'});
const credentialName = z.string().regex(/^(?:NEXEDU_AI_SECRET_[A-Z][A-Z0-9_]{0,47}|GROQ_API_KEY|VIBI_API_KEY|DEEPSEEK_API_KEY)$/u);
const baseUrl = z.string().max(512).refine(raw => {
  try {
    const u = validatePublicHttpsUrl(raw);
    return !/[?#\\]/u.test(raw) && !u.username && !u.password && !raw.endsWith('/chat/completions')
      && raw === u.toString().replace(/\/$/u,'');
  } catch { return false; }
});
const profileSchema = z.object({
  id: name, version: name, processorId: name, gatewayId: name, accountPoolId: name, termsVersion: name,
  disclosure: text.max(2000), region: text.max(128), retention: text.max(128),
  dataClasses: z.array(dataClassSchema).min(1).max(2).refine(v => new Set(v).size === v.length),
  taskClasses: z.array(taskClassSchema).min(1).max(6).refine(v => new Set(v).size === v.length), entitlementRef: name,
  costPolicy: z.enum(['REPORTED_REQUIRED','EXTERNALLY_MANAGED']), protocol: z.literal('openai-chat-completions'),
  model: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9/.:_-]{0,159}$/u), baseUrl, apiKeyEnv: credentialName,
  capabilities: capabilitiesSchema, limits: limitsSchema, options: optionsSchema,
}).strict();
const catalogSchema = z.object({ version: z.literal(1), profiles: z.array(profileSchema).min(1).max(64) }).strict();
const slotFields = new Set(['ENABLED','BASE_URL','MODEL','PROTOCOL','API_KEY_ENV','PROFILE_ID','PROFILE_VERSION',
  'CAPABILITIES_JSON','LIMITS_JSON','ACCOUNT_POOL_ID','OPTIONS_JSON']);

function digest(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex'); }
function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}
export type ResolvedRouteSnapshotV1 = ReturnType<typeof snapshot>;
function snapshot(slot: z.infer<typeof slotSchema>, p: z.infer<typeof profileSchema>,
  limits: z.infer<typeof limitsSchema>, key: string) {
  const { apiKeyEnv, version: approvedProfileVersion, ...processing } = p;
  const { limits: _limits, ...identity } = processing;
  const profileVersion = 'processing-v1.' + digest([identity,approvedProfileVersion]).slice(0,32);
  return deepFreeze({ version: 1 as const, slot, ...processing, limits, profileId: p.id, profileVersion,
    approvedProfileVersion: p.version, bindingVersion: digest([slot,p,limits,digest(key)]) });
}
export type CanonicalRoutes = { status: 'INVALID' | 'DISABLED' } | {
  status: 'READY'; candidates(taskClass: TaskClass): ProviderProfile[];
};
export type UnifiedPurposeV1 = 'MAIN' | 'STUDY' | 'ANALYSIS';
export type AiProviderRouteConsentV1 = {
  bindingId:string; slot:'PRIMARY'|'SECONDARY'; providerId:string; modelId:string; profileVersion:string; termsVersion:string;
  purposes:UnifiedPurposeV1[]; dataClasses:Array<z.infer<typeof dataClassSchema>>;
};
export type AiProviderRouteSetConsentV1 = { version:1; routeSetVersion:string; approvedRoutes:AiProviderRouteConsentV1[] };
export type UnifiedProviderResultV1 =
  | { mode:'JSON_INTENT'; decision:Record<string,unknown> }
  | { mode:'NATIVE_TOOLS'; toolCalls:[{id:string;name:string;arguments:unknown}]; text?:string };
export function unwrapUnifiedJsonIntentResult(value: unknown): unknown {
  if (value && typeof value === 'object' && !Array.isArray(value) && (value as Record<string, unknown>).mode === 'JSON_INTENT') {
    return (value as Record<string, unknown>).decision;
  }
  return value;
}
export const aiProviderRouteConsentV1Schema = z.object({bindingId:z.string().regex(/^provider-route-v1\.[a-f0-9]{32}$/u),slot:slotSchema,
  providerId:name,modelId:z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9/.:_-]{0,159}$/u),
  profileVersion:z.string().regex(/^processing-v1\.[a-f0-9]{32}$/u),termsVersion:name,
  purposes:z.array(z.enum(['MAIN','STUDY','ANALYSIS'])).min(1).max(3).refine(v=>new Set(v).size===v.length),
  dataClasses:z.array(dataClassSchema).min(1).max(2).refine(v=>new Set(v).size===v.length)}).strict();
export const aiProviderRouteSetConsentV1Schema = z.object({version:z.literal(1),routeSetVersion:z.string().regex(/^processing-v1\.[a-f0-9]{32}$/u),
  approvedRoutes:z.array(aiProviderRouteConsentV1Schema).min(1).max(2).refine(routes=>new Set(routes.map(route=>route.slot)).size===routes.length)}).strict();
const unifiedToolSchema = z.object({name:z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/u),
  description:z.string().trim().min(1).max(512),parameters:z.record(z.string(),z.unknown())}).strict()
  .refine(tool=>isValidProviderJsonSchema(tool.parameters));
const purposeOrder:UnifiedPurposeV1[]=['MAIN','STUDY','ANALYSIS'];
function purposeForTaskClass(taskClass:TaskClass):UnifiedPurposeV1|undefined {
  if(taskClass==='GROUNDED_CHAT'||taskClass==='NATIVE_DECISION')return 'MAIN';
  if(taskClass==='STUDY_TURN')return 'STUDY';
  if(taskClass==='KNOWLEDGE_SYNTHESIS')return 'ANALYSIS';
  return undefined;
}
function routeBindingId(binding:Omit<AiProviderRouteConsentV1,'bindingId'>) {
  return 'provider-route-v1.'+digest(binding).slice(0,32);
}
function canonicalRouteBinding(binding:AiProviderRouteConsentV1) {
  return {bindingId:binding.bindingId,slot:binding.slot,providerId:binding.providerId,modelId:binding.modelId,
    profileVersion:binding.profileVersion,termsVersion:binding.termsVersion,purposes:binding.purposes,dataClasses:binding.dataClasses};
}
export function buildAiProviderRouteSetConsent(routes:readonly ResolvedRouteSnapshotV1[]):AiProviderRouteSetConsentV1 {
  const bySlot=new Map<string,AiProviderRouteConsentV1>();
  for(const route of routes) {
    const purposes=[...new Set(route.taskClasses.map(purposeForTaskClass).filter((purpose):purpose is UnifiedPurposeV1=>purpose!==undefined))]
      .sort((a,b)=>purposeOrder.indexOf(a)-purposeOrder.indexOf(b));
    if(!purposes.length)continue;
    const binding={slot:route.slot,providerId:route.processorId,modelId:route.model,profileVersion:route.profileVersion,
      termsVersion:route.termsVersion,purposes,dataClasses:[...route.dataClasses]};
    const consent={...binding,bindingId:routeBindingId(binding)};
    const prior=bySlot.get(route.slot);
    if(prior&&prior.bindingId!==consent.bindingId)throw new Error('ROUTE_SET_DUPLICATE_SLOT');
    bySlot.set(route.slot,consent);
  }
  const approvedRoutes=[...bySlot.values()].sort((a,b)=>slotSchema.options.indexOf(a.slot)-slotSchema.options.indexOf(b.slot));
  const routeSetVersion='processing-v1.'+digest(approvedRoutes.map(canonicalRouteBinding)).slice(0,32);
  return aiProviderRouteSetConsentV1Schema.parse({version:1,routeSetVersion,approvedRoutes});
}
export function isCurrentAiProviderRouteSetConsent(value:unknown):value is AiProviderRouteSetConsentV1 {
  const parsed=aiProviderRouteSetConsentV1Schema.safeParse(value);
  if(!parsed.success)return false;
  const {approvedRoutes,routeSetVersion}=parsed.data;
  return approvedRoutes.every(({bindingId,...binding})=>bindingId===routeBindingId(binding))
    && routeSetVersion==='processing-v1.'+digest(approvedRoutes.map(canonicalRouteBinding)).slice(0,32);
}
export function unifiedRouteSetProfileVersion(routeSet:AiProviderRouteSetConsentV1) {
  return routeSet.routeSetVersion;
}
function mountedCatalog() {
  const file = new URL('../../../config/approved-processing-profiles.v1.json', import.meta.url);
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.size > 64_000) throw Error('INVALID_CATALOG');
  return JSON.parse(readFileSync(file,'utf8')) as unknown;
}
type Binding = {route: ResolvedRouteSnapshotV1; apiKey: string};
type ParsedRoutes = {status:'INVALID'|'DISABLED'} | {status:'READY';policy:z.infer<typeof policySchema>;bindings:Map<string,Binding>};
export function parseCanonicalRoutes(env: NodeJS.ProcessEnv, approved?: unknown): ParsedRoutes | undefined {
  const keys = Object.keys(env).filter(k => env[k] !== undefined && /^NEXEDU_AI_(PRIMARY_|SECONDARY_|ROUTING_POLICY_JSON$)/u.test(k));
  if (!keys.length) return undefined;
  try {
    const policy = policySchema.parse(JSON.parse(env.NEXEDU_AI_ROUTING_POLICY_JSON!));
    // Canonical slots serve Unified runs; legacy capability scopes retain their versioned recovery/runtime path.
    if (['AI_QUALIFICATION_MODE','NEXEDU_AGENT_BROWSER_LIVE_JSON','NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON'].some(k => env[k]?.trim())
      || keys.some(k => k !== 'NEXEDU_AI_ROUTING_POLICY_JSON' && !slotFields.has(k.replace(/^NEXEDU_AI_(PRIMARY|SECONDARY)_/u,'')))) {
      return { status: 'INVALID' };
    }
    const bindings = new Map<string, Binding>();
    let profiles: z.infer<typeof catalogSchema>['profiles'] | undefined;
    for (const slot of slotSchema.options) {
      const prefix = 'NEXEDU_AI_' + slot + '_';
      const field = (key: string) => env[prefix + key];
      if (field('ENABLED') === 'false') continue;
      if (field('ENABLED') !== 'true') return {status:'INVALID'};
      profiles ??= catalogSchema.parse(approved ?? mountedCatalog()).profiles;
      const matches = profiles.filter(p => p.id === field('PROFILE_ID') && p.version === field('PROFILE_VERSION'));
      const p = matches[0];
      if (!p || matches.length !== 1 || p.model !== field('MODEL') || p.baseUrl !== field('BASE_URL')
        || p.protocol !== field('PROTOCOL') || p.accountPoolId !== field('ACCOUNT_POOL_ID') || p.apiKeyEnv !== field('API_KEY_ENV')) return {status:'INVALID'};
      const declared = capabilitiesSchema.parse(JSON.parse(field('CAPABILITIES_JSON')!));
      const options = optionsSchema.parse(JSON.parse(field('OPTIONS_JSON') ?? '{}'));
      const limits = limitsSchema.parse(JSON.parse(field('LIMITS_JSON')!));
      if (digest(declared) !== digest(p.capabilities) || digest(options) !== digest(p.options)
        || (options.reasoningEffort && !declared.reasoningModes.includes(options.reasoningEffort))
        || (options.streaming && !declared.streaming) || (declared.streaming && declared.tools)) return {status:'INVALID'};
      for (const k of Object.keys(p.limits) as (keyof typeof limits)[]) {
        const cap = p.limits[k]!;
        limits[k] = k === 'headroom' ? Math.max(limits[k] ?? 0,cap) : Math.min(limits[k] ?? cap,cap);
      }
      if (limits.headroom + limits.maxOutputTokens >= limits.contextWindow) return {status:'INVALID'};
      const apiKey = env[p.apiKeyEnv];
      if (!apiKey || !/^[!-~]{1,2048}$/u.test(apiKey)) return {status:'INVALID'};
      const route = snapshot(slot,p,limits,apiKey);
      bindings.set(slot,{route,apiKey});
    }
    if (!bindings.size) return {status:'DISABLED'};
    if (!bindings.has('PRIMARY')) return {status:'INVALID'};
    return {status:'READY',policy,bindings};
  } catch { return {status:'INVALID'}; }
}

export function loadCanonicalRoutes(env: NodeJS.ProcessEnv, enabled: boolean, base: ProviderProfile, approved?: unknown): CanonicalRoutes | undefined {
  const parsed = parseCanonicalRoutes(env,approved);
  if (!parsed || parsed.status !== 'READY') return parsed;
  const {policy,bindings} = parsed;
  const routes = new Map<string,ProviderProfile>();
  for (const [slot,{route,apiKey}] of bindings) {
    const {limits,capabilities} = route;
    routes.set(slot,{...base,canonicalRoute:route,configured:true,enabled,provider:'openai-compatible',
      protocol:route.protocol,model:route.model,logicalModelId:route.model,accountAlias:route.accountPoolId,projectId:route.accountPoolId,gatewayId:route.gatewayId,
      apiKey,endpoint:route.baseUrl + '/chat/completions',profileVersion:route.profileVersion,termsVersion:route.termsVersion,
      disclosure:route.disclosure,routeVersion:route.bindingVersion,configSource:'CANONICAL_V1',eligibilityState:'ENABLED',
      pinnedPublicHttps:true,maxInputTokens:limits.maxInputTokens,maxOutputTokens:limits.maxOutputTokens,maxPromptBytes:limits.maxWireBytes,
      timeoutMs:limits.timeoutMs,supportsTools:capabilities.tools,supportsStructuredOutputs:capabilities.structuredOutput === 'JSON_SCHEMA',
      supportsStreaming:capabilities.streaming,reasoningEffort:route.options.reasoningEffort,
      pricing:{...base.pricing,version:'canonical-account-v1'}});
  }
  // Shared upstream limits are part of the persisted binding for either gateway.
  for (const p of routes.values()) {
    const route = p.canonicalRoute!;
    const peers = [...bindings.values()].map(b => b.route).filter(r => r.accountPoolId === route.accountPoolId);
    p.limits = Object.freeze({rpm: Math.min(...peers.map(r => r.limits.rpm)),tpm: Math.min(...peers.map(r => r.limits.tpm)),
      rpd: minimumOptional(peers.map(r => r.limits.rpd))});
    p.tokensPerDay = minimumOptional(peers.map(r => r.limits.tpd));
    p.accountMaxConcurrency = Math.min(...peers.map(r => r.limits.maxConcurrency));
    const limits = {...route.limits,...p.limits,tpd:p.tokensPerDay,maxConcurrency:p.accountMaxConcurrency};
    p.routeVersion = digest([route.bindingVersion,limits]);
    p.canonicalRoute = deepFreeze({...route,limits,bindingVersion:p.routeVersion});
    Object.freeze(p);
  }
  return { status:'READY', candidates(taskClass) {
    return (policy.taskClassOrder?.[taskClass] ?? policy.defaultOrder).flatMap(slot => {
      const profile = routes.get(slot);
      return profile?.canonicalRoute?.taskClasses.includes(taskClass) ? [profile] : [];
    });
  }};
}
function minimumOptional(values: (number | undefined)[]) {
  const present = values.filter((v): v is number => v !== undefined);
  return present.length ? Math.min(...present) : undefined;
}
export const aiInferenceIntentV1Schema = z.object({
  schemaVersion:z.literal(1), requestId:z.string().uuid(), runId:z.string().uuid(), logicalStepId:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/u),
  ownerId:authUserIdSchema, conversationId:z.string().uuid(), runRevision:positive(2_147_483_647), workflowEpoch:positive(2_147_483_647),
  purpose:z.enum(['MAIN','STUDY','ANALYSIS']), taskClass:taskClassSchema, contextHash:hash,
  messages:z.array(z.object({role:z.enum(['system','user','assistant']),content:z.string().min(1).max(96_000)}).strict()).min(1).max(32),
  outputSchemaRef:z.enum(['ai.main.decision.v1','ai.main.decision.v2','ai.study.turn.v1','ai.study.turn.v2','ai.study.batch.v1','ai.analysis.result.v1','ai.analysis.result.v2','ai.analysis.result.v3']),
  dataClass:dataClassSchema.optional(),
  consent:z.object({accepted:z.literal(true),termsVersion:name,profileVersion:z.string().regex(/^processing-v1\.[a-f0-9]{32}$/u),
    routeSet:aiProviderRouteSetConsentV1Schema.optional()}).strict(),
  tools:z.array(unifiedToolSchema).min(1).max(8).refine(tools=>new Set(tools.map(tool=>tool.name)).size===tools.length).optional(),
  maxOutputTokens:positive(AI_UNIFIED_LIMITS.analystOutputTokens),deadlineAt:z.string().datetime({offset:true})
}).strict().refine(intent => ({
  MAIN:['ai.main.decision.v1','ai.main.decision.v2'],
  STUDY:['ai.study.turn.v1','ai.study.turn.v2','ai.study.batch.v1'],
  ANALYSIS:['ai.analysis.result.v1','ai.analysis.result.v2','ai.analysis.result.v3'],
}[intent.purpose].includes(intent.outputSchemaRef))
  && intent.maxOutputTokens <= (intent.outputSchemaRef === 'ai.analysis.result.v3'
    ? AI_UNIFIED_LIMITS.analystOutputTokens : AI_UNIFIED_LIMITS.childOutputTokens)
  && (intent.purpose === 'MAIN' ? ['GROUNDED_CHAT','NATIVE_DECISION'].includes(intent.taskClass)
    : intent.taskClass === (intent.purpose === 'STUDY' ? 'STUDY_TURN' : 'KNOWLEDGE_SYNTHESIS'))
  && Buffer.byteLength(JSON.stringify(intent)) <= AI_REQUEST_MAX_BYTES
  && (!intent.tools || Buffer.byteLength(JSON.stringify(intent.tools)) <= 16_000)
  && (!intent.consent.routeSet || isCurrentAiProviderRouteSetConsent(intent.consent.routeSet))
  && (!intent.consent.routeSet || intent.consent.routeSet.approvedRoutes.some(route => route.dataClasses.includes(intent.dataClass ?? 'GENERAL')))
  && (!intent.consent.routeSet || intent.consent.profileVersion === unifiedRouteSetProfileVersion(intent.consent.routeSet)));
export type AiInferenceIntentV1 = z.infer<typeof aiInferenceIntentV1Schema>;
export type UnifiedChildExecutionFence = { taskId:string; revision:number; workflowEpoch:number; leaseToken:number };
export type TaskRequirementsV1 = Pick<AiInferenceIntentV1,'taskClass'|'maxOutputTokens'|'deadlineAt'> & {
  inputTokens:number; wireBytes:number; structuredOutput:'JSON_OBJECT'|'JSON_SCHEMA'; tools:boolean; streaming:boolean;
};
export function routeMeetsRequirements(route: ResolvedRouteSnapshotV1, requirements: TaskRequirementsV1) {
  const {capabilities,limits} = route;
  const nativeTools=route.options.unifiedWireMode==='NATIVE_TOOLS';
  return route.taskClasses.includes(requirements.taskClass) && (nativeTools ? capabilities.tools : capabilities.structuredOutput !== 'NONE')
    && (nativeTools || requirements.structuredOutput !== 'JSON_SCHEMA' || capabilities.structuredOutput === 'JSON_SCHEMA')
    && (!requirements.tools || capabilities.tools) && (!requirements.streaming || capabilities.streaming)
    && requirements.inputTokens <= limits.maxInputTokens && requirements.maxOutputTokens <= limits.maxOutputTokens
    && requirements.inputTokens + requirements.maxOutputTokens <= limits.contextWindow && requirements.wireBytes <= limits.maxWireBytes;
}
