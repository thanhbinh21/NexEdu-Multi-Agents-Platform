import { z } from 'zod';
import { mkdir, writeFile } from 'node:fs/promises';
import { QualificationCallBudget } from '../capabilities/qualification-call-budget.js';

const routeSchema = z.object({
  model: z.literal('gemini-3.5-flash-lite'),
  projectId: z.string().regex(/^[a-z0-9-]{6,30}$/u),
  profileVersion: z.string().min(1).max(120),
  termsVersion: z.string().min(1).max(120),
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
    || process.env.AI_PROVIDER_DISPATCH_ENABLED !== 'true' || process.env.NEXEDU_OPERATOR_ALLOW_APPLY !== 'false'
    || process.env.NEXEDU_INFERENCE_FALLBACK_ENABLED !== 'false' || process.env.NEXEDU_OPENROUTER_QUALIFIED !== 'false') {
    throw new Error('INVALID_BROWSER_LIVE_RUNTIME');
  }
  if (cached?.raw !== raw) cached = { raw, session: parseBrowserLiveSession(raw) };
  return cached.session;
}
