import { AI_POLICY } from './ai-policy.js';
import { DraftTextProviderAdapter, ProviderAdapterError, buildGeminiCountTokensBody, isValidProviderJsonSchema, type ProviderJsonSchema, type DraftTextProviderRequest } from '@lms/nestjs-common';
import { getCacheClient, initCache } from '@lms/cache';
import { loadOperatorPolicy, type GeminiRouteModel } from '../learning-operator/operator-policy.js';
import { RedisGeminiQuotaStore, type GeminiQuotaStore } from '../learning-operator/gemini-quota-store.js';

const GEMINI_API_ROOT = 'https://generativelanguage.googleapis.com/v1beta/models';
const MAX_COUNT_RESPONSE_BYTES = AI_POLICY.generation.maxCountResponseBytes;

export type GeminiGenerationPurpose = 'creator-metadata' | 'creator-metadata-titles' | 'career-intelligence';
export type GeminiGenerationInput = {
  purpose: GeminiGenerationPurpose;
  prompt: string;
  schema: ProviderJsonSchema;
  model?: string;
  maxOutputTokens?: number;
  timeoutMs?: number;
};

export class GeminiGenerationUnavailableError extends Error {
  constructor(readonly phase = 'generation', readonly providerStatus?: number, readonly providerCode?: string) {
    super('Gemini generation is unavailable');
    this.name = 'GeminiGenerationUnavailableError';
  }
}

export class GeminiQuotaUnavailableError extends Error {
  constructor(readonly phase = 'quota') {
    super('Gemini quota service is unavailable');
    this.name = 'GeminiQuotaUnavailableError';
  }
}

async function readBounded(response: Response, signal: AbortSignal): Promise<string> {
  if (!response.body) throw new GeminiGenerationUnavailableError();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const parts: string[] = [];
  let bytes = 0;
  const aborted = new Promise<never>((_, reject) => {
    const onAbort = () => reject(new GeminiGenerationUnavailableError());
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) onAbort();
    reader.closed.finally(() => signal.removeEventListener('abort', onAbort)).catch(() => undefined);
  });
  try {
    while (true) {
      const next = await Promise.race([reader.read(), aborted]);
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > MAX_COUNT_RESPONSE_BYTES) throw new GeminiGenerationUnavailableError();
      parts.push(decoder.decode(next.value, { stream: true }));
    }
    parts.push(decoder.decode());
    return parts.join('');
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
}

async function awaitWithinDeadline<T>(promise: Promise<T>, deadlineAt: number): Promise<T> {
  const remainingMs = deadlineAt - Date.now();
  if (remainingMs <= 0) throw new GeminiQuotaUnavailableError();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new GeminiQuotaUnavailableError()), remainingMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export class GeminiGenerationService {
  constructor(
    private readonly quotaStore: GeminiQuotaStore = new RedisGeminiQuotaStore(() => getCacheClient()),
    private readonly fetcher: typeof fetch = globalThis.fetch,
  ) {}

  async onModuleInit(): Promise<void> {
    const cacheUrl = process.env.CACHE_REDIS_URL?.trim();
    if (cacheUrl && this.capabilities('creator-metadata').configured) {
      try { await initCache(cacheUrl); } catch { /* provider dispatch remains fail-closed */ }
    }
  }

  capabilities(purpose: GeminiGenerationPurpose, env: Record<string, string | undefined> = process.env) {
    const route = loadOperatorPolicy(env).geminiRoute;
    const configured = Boolean(route?.projects.length && env.CACHE_REDIS_URL?.trim());
    return { configured, models: configured ? [AI_POLICY.geminiTasks[purpose]] : [], routeVersion: configured ? route!.fingerprint : null, purpose };
  }

  async generate(input: GeminiGenerationInput, env: Record<string, string | undefined> = process.env) {
    if (!input || !['creator-metadata', 'creator-metadata-titles', 'career-intelligence'].includes(input.purpose)
      || typeof input.prompt !== 'string' || !input.prompt.trim()
      || Buffer.byteLength(input.prompt, 'utf8') > AI_POLICY.generation.maxPromptBytes) throw new Error('Gemini prompt is too large');

    let schemaBytes: number;
    try { schemaBytes = Buffer.byteLength(JSON.stringify(input.schema), 'utf8'); }
    catch { throw new Error('Gemini schema is invalid'); }
    if (schemaBytes > AI_POLICY.generation.maxSchemaBytes || !isValidProviderJsonSchema(input.schema)) throw new Error('Gemini schema is invalid');

    const route = loadOperatorPolicy(env).geminiRoute;
    if (!route?.projects.length || !env.CACHE_REDIS_URL?.trim()) throw new GeminiGenerationUnavailableError('configuration');
    const model = input.model ?? AI_POLICY.geminiTasks[input.purpose];
    if (model !== AI_POLICY.geminiTasks[input.purpose] || !route.chain.includes(model as GeminiRouteModel)) throw new Error('Gemini model is not approved');
    const safeModel = model as GeminiRouteModel;
    const maxOutputTokens = input.maxOutputTokens ?? AI_POLICY.generation.maxOutputTokens;
    const timeoutMs = input.timeoutMs ?? AI_POLICY.generation.timeoutMs;
    if (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > AI_POLICY.generation.maxOutputTokens) {
      throw new Error('Gemini output limit is invalid');
    }
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > AI_POLICY.generation.timeoutMs) throw new Error('Gemini timeout is invalid');
    const deadlineAt = Date.now() + timeoutMs;

    const project = route.projects[0];
    const apiKey = env[project.apiKeyEnv]?.trim();
    if (!apiKey) throw new GeminiGenerationUnavailableError('configuration');
    const request: DraftTextProviderRequest = {
      dataClassification: 'PUBLIC_REVIEWED_RIGHTS_VERIFIED', prompt: input.prompt, schema: input.schema,
      candidates: [{ provider: 'gemini', model: safeModel, apiKey }],
      maxOutputTokens, singleAttempt: true,
    };
    let countedTokens: number;
    try {
      const remainingMs = deadlineAt - Date.now();
      if (remainingMs <= 0) throw new GeminiGenerationUnavailableError();
      countedTokens = await this.countTokens(apiKey, safeModel, buildGeminiCountTokensBody(request, safeModel, maxOutputTokens), deadlineAt);
    } catch (error) {
      if (error instanceof GeminiGenerationUnavailableError) throw error;
      throw new GeminiGenerationUnavailableError('countTokens');
    }

    let reservation;
    try {
      reservation = await awaitWithinDeadline(this.quotaStore.reserve({
        projectId: project.projectId, model: safeModel, limits: project.modelLimits[safeModel],
        countedInputTokens: countedTokens, maxOutputTokens, nowMs: Date.now(),
      }), deadlineAt);
    } catch { throw new GeminiQuotaUnavailableError(); }
    if (!reservation.reserved) throw new GeminiGenerationUnavailableError('quota-exhausted');

    const remainingMs = deadlineAt - Date.now();
    if (remainingMs <= 0) throw new GeminiGenerationUnavailableError();
    try {
      const result = await new DraftTextProviderAdapter(this.fetcher).generate({ ...request, timeoutMs: remainingMs });
      return {
        model: result.model, text: result.text,
        usage: {
          inputTokens: result.usage.inputTokens ?? countedTokens,
          outputTokens: result.usage.outputTokens,
          totalTokens: result.usage.totalTokens,
        },
        providerCalls: result.attemptCount,
      };
    } catch (error) {
      if (error instanceof ProviderAdapterError && error.code === 'PROVIDER_RATE_LIMIT') {
        const retryAfterMs = Math.min(300_000, Math.max(1_000, (error.rateLimits.retryAfterSeconds ?? 60) * 1_000));
        try { await awaitWithinDeadline(this.quotaStore.recordCooldown(project.projectId, safeModel, Date.now(), retryAfterMs), deadlineAt); }
        catch { throw new GeminiQuotaUnavailableError(); }
      }
      if (error instanceof ProviderAdapterError) {
        throw new GeminiGenerationUnavailableError('generateContent', error.status, error.code);
      }
      if (error instanceof GeminiGenerationUnavailableError) throw error;
      throw new GeminiGenerationUnavailableError('generateContent');
    }
  }

  private async countTokens(apiKey: string, model: GeminiRouteModel, body: string, deadlineAt: number): Promise<number> {
    const remainingMs = deadlineAt - Date.now();
    if (remainingMs <= 0) throw new GeminiGenerationUnavailableError();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remainingMs);
    try {
      const response = await this.fetcher(GEMINI_API_ROOT + '/' + model + ':countTokens', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body,
        signal: controller.signal,
        redirect: 'error',
      });
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        throw new GeminiGenerationUnavailableError('countTokens', response.status);
      }
      const length = Number(response.headers.get('content-length'));
      if (Number.isFinite(length) && length > MAX_COUNT_RESPONSE_BYTES) throw new GeminiGenerationUnavailableError();
      const responseBody = await readBounded(response, controller.signal);
      let parsed: unknown;
      try { parsed = JSON.parse(responseBody); } catch { throw new GeminiGenerationUnavailableError(); }
      const count = (parsed as { totalTokens?: unknown } | null)?.totalTokens;
      if (!Number.isSafeInteger(count) || (count as number) < 0) throw new GeminiGenerationUnavailableError();
      return count as number;
    } finally {
      clearTimeout(timer);
    }
  }
}
