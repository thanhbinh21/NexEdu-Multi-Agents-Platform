import { z } from 'zod';
import { mkdir, writeFile } from 'node:fs/promises';
import { QualificationCallBudget } from '../capabilities/qualification-call-budget.js';
import { COMPANION_BOUNDS, RESEARCH_GRAPH_BOUNDS } from '@lms/types';

const routeFields = {
  projectId: z.string().regex(/^[a-z0-9-]{6,30}$/u),
  profileVersion: z.string().min(1).max(120),
  termsVersion: z.string().min(1).max(120),
};
const routeSchema = z.object({
  model: z.literal('gemini-3.5-flash-lite'),
  ...routeFields,
}).strict();
const researchDemoRouteSchema = z.object({
  model: z.enum(['gemini-4-hydrogen', 'gemini-3.5-flash-lite']),
  ...routeFields,
}).strict();
const cap = (maximum: number) => z.number().int().min(1).max(maximum);
const schema = z.object({
  id: z.string().uuid(),
  actorId: z.string().trim().min(1).max(160),
  startsAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  scope: z.enum(['COMPANION_ONLY', 'OPERATOR_ONLY', 'BOTH']).optional(),
  companion: routeSchema,
  operator: routeSchema.optional(),
  publicRoadmapIds: z.array(z.string().regex(/^roadmap\.[a-z0-9-]+$/u)).min(1).max(3),
  maxCount: cap(12),
  maxGenerate: cap(12),
  maxInputTokens: cap(144_000),
  maxOutputTokens: cap(36_000),
  maxUsdMicros: cap(2_000),
}).strict().superRefine((value, ctx) => {
  if ((value.scope ?? 'BOTH') !== 'COMPANION_ONLY' && !value.operator) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['operator'], message: 'OPERATOR_ROUTE_REQUIRED' });
  }
});

export function parseBrowserLiveSession(raw: string) {
  try {
    const definition = schema.parse(JSON.parse(raw));
    const startsAt = Date.parse(definition.startsAt);
    const expiresAt = Date.parse(definition.expiresAt);
    if (expiresAt <= startsAt || expiresAt - startsAt > 45 * 60_000) throw new Error();
    let state: 'UNBOUND' | 'BINDING' | 'ACTIVE' | 'STOPPED' = 'UNBOUND';
    const budget = new QualificationCallBudget({
      expiresAtMs: expiresAt, noRetry: true, maxPhysicalCalls: definition.maxCount + definition.maxGenerate,
      maxCountTokensCalls: definition.maxCount, maxGenerateCalls: definition.maxGenerate,
      maxInputTokens: definition.maxInputTokens, maxOutputTokens: definition.maxOutputTokens, maxUsdMicros: definition.maxUsdMicros,
      maxDecisionInputTokens: 12_000, maxDecisionOutputTokens: 3_000,
      maxOperatorCalls: 6, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 3,
    });
    return {
      definition, startsAt, expiresAt, budget,
      allows(actorId: string, now = Date.now(), lane?: 'COMPANION' | 'OPERATOR') {
        if (lane === 'OPERATOR' && definition.scope === 'COMPANION_ONLY') return false;
        if (lane === 'COMPANION' && definition.scope === 'OPERATOR_ONLY') return false;
        return state === 'ACTIVE' && actorId === definition.actorId && now >= startsAt && now < expiresAt
          && budget.countTokensCalls < definition.maxCount && budget.generateCalls < definition.maxGenerate;
      },
      async bind(claimOnce: () => Promise<boolean>) {
        if (state !== 'UNBOUND') throw new Error('BROWSER_LIVE_SESSION_ALREADY_BOUND');
        state = 'BINDING';
        try {
          if (!await claimOnce()) throw new Error('BROWSER_LIVE_SESSION_ALREADY_BOUND');
          state = 'ACTIVE';
        } catch (error) { state = 'STOPPED'; throw error; }
      },
      stop() { state = 'STOPPED'; },
    };
  } catch { throw new Error('INVALID_BROWSER_LIVE_SESSION'); }
}

let cached: { raw: string; session: ReturnType<typeof parseBrowserLiveSession> } | undefined;

export async function recordBrowserLiveBinding(scope: ReturnType<typeof parseBrowserLiveSession>) {
  const directory = new URL('../../../../.tmp/agent1-browser-live/', import.meta.url);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL(`${scope.definition.id}.json`, directory),
    JSON.stringify({ actorId: scope.definition.actorId, startsAt: scope.definition.startsAt,
      expiresAt: scope.definition.expiresAt, boundAt: new Date().toISOString() }),
    { flag: 'wx', flush: true });
}

export function browserLiveSession() {
  const raw = process.env.NEXEDU_AGENT_BROWSER_LIVE_JSON;
  if (raw === undefined) return undefined;
  if (process.env.NODE_ENV !== 'development' || process.env.AI_PROCESS_ROLE !== 'combined'
    || process.env.NEXEDU_DEV_LOOPBACK_ONLY !== 'true' || process.env.AI_QUALIFICATION_MODE !== undefined
    || process.env.NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON !== undefined
    || process.env.NEXEDU_AGENT_RESEARCH_STUDY_GRANT_JSON !== undefined
    || process.env.AI_PROVIDER_DISPATCH_ENABLED !== 'true' || process.env.NEXEDU_OPERATOR_ALLOW_APPLY !== 'false'
    || process.env.NEXEDU_INFERENCE_FALLBACK_ENABLED !== 'false' || process.env.NEXEDU_OPENROUTER_QUALIFIED !== 'false') {
    throw new Error('INVALID_BROWSER_LIVE_RUNTIME');
  }
  if (cached?.raw !== raw) cached = { raw, session: parseBrowserLiveSession(raw) };
  return cached.session;
}

const researchCaps = { calls: RESEARCH_GRAPH_BOUNDS.maxPhysicalCalls, inputTokens: RESEARCH_GRAPH_BOUNDS.maxInputTokens,
  outputTokens: RESEARCH_GRAPH_BOUNDS.maxOutputTokens };
const companionCaps = { calls: 2, inputTokens: COMPANION_BOUNDS.inputTokens, outputTokens: COMPANION_BOUNDS.answerTokens };
type DemoUsage = { calls: number; inputTokens: number; outputTokens: number };
const demoLimits = (limits: DemoUsage) => ({
  calls: cap(limits.calls), inputTokens: cap(limits.inputTokens), outputTokens: cap(limits.outputTokens),
});
const demoSchema = z.object({
  id: z.string().uuid(),
  approvalRef: z.string().trim().min(1).max(160),
  freeTierEvidence: z.object({
    ref: z.string().trim().min(1).max(160), projectId: routeSchema.shape.projectId,
    checkedAt: z.string().datetime(), billingDisabled: z.literal(true),
  }).strict(),
  actorId: z.string().trim().min(1).max(160),
  startsAt: z.string().datetime(), expiresAt: z.string().datetime(),
  conversationId: z.string().uuid(), researchRequestId: z.string().uuid(), followUpRequestId: z.string().uuid(),
  researchInputHash: z.string().regex(/^[0-9a-f]{64}$/u),
  followUpText: z.string().trim().min(1).max(500),
  sourcePolicyVersion: z.literal('publisher-index-v1'),
  research: researchDemoRouteSchema.extend(demoLimits(researchCaps)),
  companion: routeSchema.extend(demoLimits(companionCaps)),
  aggregate: z.object(demoLimits({ calls: 8, inputTokens: researchCaps.inputTokens + companionCaps.inputTokens,
    outputTokens: researchCaps.outputTokens + companionCaps.outputTokens })).strict(),
  maxUsdMicros: z.literal(0),
  concurrency: z.literal(1),
}).strict();

export type ResearchDemoGrant = ReturnType<typeof parseResearchDemoGrant>;

export function parseResearchDemoGrant(raw: string) {
  const definition = demoSchema.parse(JSON.parse(raw));
  const startsAt = Date.parse(definition.startsAt);
  const expiresAt = Date.parse(definition.expiresAt);
  const billingCheckedAt = Date.parse(definition.freeTierEvidence.checkedAt);
  if (expiresAt <= startsAt || expiresAt - startsAt > 45 * 60_000
    || definition.researchRequestId === definition.followUpRequestId
    || definition.research.projectId !== definition.companion.projectId
    || definition.research.projectId !== definition.freeTierEvidence.projectId
    || billingCheckedAt > startsAt || expiresAt - billingCheckedAt > 60 * 60_000) throw new Error('INVALID_RESEARCH_DEMO_GRANT');
  return { definition, startsAt, expiresAt };
}

export function researchDemoGrant(env = process.env): ResearchDemoGrant | undefined {
  const raw = env.NEXEDU_AGENT_RESEARCH_DEMO_GRANT_JSON;
  if (raw === undefined) return undefined;
  if (env.NODE_ENV !== 'development' || env.NEXEDU_DEV_LOOPBACK_ONLY !== 'true'
    || env.NEXEDU_AGENT_BROWSER_LIVE_JSON !== undefined || env.AI_QUALIFICATION_MODE !== undefined
    || env.NEXEDU_AGENT_RESEARCH_STUDY_GRANT_JSON !== undefined) {
    return undefined;
  }
  try { return parseResearchDemoGrant(raw); }
  catch { return undefined; }
}

export function allowsDemoDispatch(grant: ResearchDemoGrant | undefined, input: {
  ownerId: string; conversationId: string | null; requestId: string; acceptedAt?: Date;
  purpose: string; consent: { accepted: boolean; profileVersion: string; termsVersion: string };
  provider: string; callerService: string; dataPolicy: string; backupConsent?: unknown;
}, now: number): boolean {
  if (!grant || now < grant.startsAt || now >= grant.expiresAt || !input.acceptedAt
    || input.acceptedAt.getTime() < grant.startsAt || input.acceptedAt.getTime() > now) return false;
  const definition = grant.definition;
  const research = input.purpose === 'research-text';
  if (!research && input.purpose !== 'companion-text') return false;
  const route = research ? definition.research : definition.companion;
  return input.ownerId === definition.actorId && input.conversationId === definition.conversationId
    && input.requestId === (research ? definition.researchRequestId : definition.followUpRequestId)
    && input.provider === 'default' && input.callerService === 'ai-service' && input.dataPolicy === 'GENERAL'
    && !input.backupConsent && input.consent.accepted === true && input.consent.profileVersion === route.profileVersion
    && input.consent.termsVersion === route.termsVersion;
}

export function withinDemoBudget(grant: ResearchDemoGrant, usage: { research: DemoUsage; companion: DemoUsage }): boolean {
  return (['calls', 'inputTokens', 'outputTokens'] as const).every(key =>
    usage.research[key] <= grant.definition.research[key] && usage.companion[key] <= grant.definition.companion[key]
    && usage.research[key] + usage.companion[key] <= grant.definition.aggregate[key]);
}
