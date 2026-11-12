import { AI_POLICY } from '../policies/ai-policy.js';
import { createHash } from 'node:crypto';
import { operatorDecisionSchema, type BoundedOperatorInput } from '@lms/types';
import type { OperatorPolicy, GeminiProjectProfile, GeminiRouteConfig, GeminiRouteModel } from '../policies/operator-policy.js';
import type { GeminiQuotaStore } from './gemini-quota-store.js';
import {
  cancelResponseBody, compactOperatorCheckpoint, normalizeOptionalFields, OPERATOR_SYSTEM_PROMPT, OperatorProviderError,
  readBounded, type ProviderDecisionResult,
} from './operator-provider.js';

export type GeminiApiKeyResolver = (apiKeyEnv: string) => string | undefined;

export type GeminiProviderDecisionResult = ProviderDecisionResult & {
  model?: string;
  projectId?: string;
  failoverChain?: string[];
};

export type GeminiFunctionProviderConfig = {
  enabled: boolean;
  profileVersion: string;
  apiKey: string;
  maxInputTokens: number;
  maxProtocolBytes: number;
  maxOutputTokens: number;
  route: GeminiRouteConfig;
};

export type GeminiFunctionCallInput = {
  systemPrompt: string;
  prompt: unknown;
  declarations: Array<{ name: string; description: string; parameters: Record<string, unknown> }>;
  allowedFunctionNames: string[];
  maxInputTokens: number;
  maxProtocolBytes: number;
  maxOutputTokens: number;
  imagePart?: { mimeType: string; dataBase64: string };
};

export type GeminiFunctionCallResult = {
  functionCall: { name: string; args: Record<string, unknown> };
  usage: { inputTokens: number; outputTokens: number };
  providerRequestId?: string;
  rawResponseHash: string;
  model?: string;
  projectId?: string;
  failoverChain?: string[];
};

/** Build the exact Gemini payloads shared by countTokens and generateContent. */
export function buildGeminiFunctionCallBodies(
  input: GeminiFunctionCallInput,
  model: string,
  maxOutputTokens: number,
): { requestBody: string; countRequestBody: string; protocolBytes: number } {
  const parts: Array<Record<string, unknown>> = [{ text: json(input.prompt) }];
  if (input.imagePart) {
    parts.push({
      inlineData: {
        mimeType: input.imagePart.mimeType,
        data: input.imagePart.dataBase64,
      },
    });
  }
  const basePayload = {
    systemInstruction: { parts: [{ text: input.systemPrompt }] },
    contents: [{ parts }],
    tools: [{ functionDeclarations: input.declarations }],
    toolConfig: { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: input.allowedFunctionNames } },
    generationConfig: {
      maxOutputTokens,
      ...(model === AI_POLICY.geminiRoles.lightweight ? { temperature: 1 } : {}),
      ...(model.startsWith('gemini-3.')
        ? { thinkingConfig: { thinkingLevel: model === AI_POLICY.geminiRoles.advanced ? 'LOW' : 'MINIMAL' } }
        : { thinkingConfig: { thinkingBudget: 0 } }),
    },
  };
  const requestBody = json(basePayload);
  const countRequestBody = json({ generateContentRequest: { model: `models/${model}`, ...basePayload } });
  return {
    requestBody,
    countRequestBody,
    protocolBytes: Math.max(Buffer.byteLength(requestBody, 'utf8'), Buffer.byteLength(countRequestBody, 'utf8')),
  };
}

type GeminiProviderPolicy = Pick<OperatorPolicy, 'providerEnabled' | 'version' | 'geminiRoute'> & {
  provider: Pick<OperatorPolicy['provider'], 'id' | 'apiKey' | 'model' | 'maxInputTokens' | 'maxProtocolBytes' | 'maxOutputTokens'>;
};

interface ModelRuntimeRecord {
  minuteWindow: number;
  minuteRequests: number;
  minuteTokens: number;
  dayString: string;
  dayRequests: number;
  cooldownUntil: number;
  pendingRequests: number;
  pendingTokens: number;
}

const GEMINI_API_ROOT = 'https://generativelanguage.googleapis.com/v1beta';
const TIMEOUT_MS = AI_POLICY.geminiFunctionTimeoutMs;
const SUPPORTED_GEMINI_MODELS = new Set<string>(AI_POLICY.geminiModels);
const SHARED_MODEL_STATES = new Map<string, ModelRuntimeRecord>();

export function getPacificDayString(now = Date.now()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(now));
}
// Native Gemini array bounds failed live validation; the shared Zod schema still enforces every bound.
const functionDeclarations = [
  { name: 'search_skills', description: 'Search public whole Skills matching the goal. Use page 1 initially and limit at most 8.', parameters: { type: 'object', properties: {
    query: { type: 'string', description: 'Search query, 2–200 characters.' }, page: { type: 'integer', minimum: 1 }, limit: { type: 'integer', minimum: 1, maximum: 8 },
  }, required: ['query', 'page', 'limit'] } },
  { name: 'read_skill', description: 'Read the scope of one discovered Skill. Omit page/limit for scope only. Set page (limit<=8) only to discover child Item nodes when needed.', parameters: { type: 'object', properties: {
    roadmapId: { type: 'string' }, page: { type: 'integer', minimum: 1 }, limit: { type: 'integer', minimum: 1, maximum: 8 },
  }, required: ['roadmapId'] } },
  { name: 'read_item', description: 'Read a public Item already observed in a Skill, when its details are needed.', parameters: { type: 'object', properties: {
    itemId: { type: 'string' },
  }, required: ['itemId'] } },
  { name: 'preview_skills', description: 'Prepare whole-Skill preview for 1–3 discovered Skills after reading their scope. Backend validates all Items and sources. Returns candidateId; no write.', parameters: { type: 'object', properties: {
    roadmapIds: { type: 'array', description: 'Exactly 1 to 3 distinct observed Skill roadmap IDs.', items: { type: 'string' } }, title: { type: 'string' },
  }, required: ['roadmapIds'] } },
  { name: 'present_candidate', description: 'Present an existing preview candidateId for exact learner confirmation. Cite only observed sourceRefs; performs no write.', parameters: { type: 'object', properties: {
    candidateId: { type: 'string' }, reasonClaims: { type: 'array', description: 'At most 20 evidence-linked claims.', items: { type: 'object', properties: {
      text: { type: 'string' }, sourceRefs: { type: 'array', description: '1 to 20 observed source references.', items: { type: 'string' } },
      locators: { type: 'array', description: 'At most 20 observed locators.', items: { type: 'string' } },
    }, required: ['text', 'sourceRefs'] } },
  }, required: ['candidateId', 'reasonClaims'] } },
  { name: 'ask_user', description: 'Ask one missing-information question when the goal or choice is ambiguous.', parameters: { type: 'object', properties: {
    question: { type: 'string' },
  }, required: ['question'] } },
  { name: 'reply_to_user', description: 'Reply briefly to greetings and basic capability questions, or explain observed public Skill scope, audience, prerequisites, or why the current proposal fits. Use only observed facts; call read_skill if scope is absent. Do not provide general tutoring, mastery predictions, or job/career claims. Reply text is 1–1000 characters.', parameters: { type: 'object', properties: {
    text: { type: 'string' },
  }, required: ['text'] } },
  { name: 'stop_operator', description: 'Safely stop, including refusal of requests outside technology learning with OUTSIDE_SCOPE.', parameters: { type: 'object', properties: {
    reason: { type: 'string', enum: ['INVALID_INPUT', 'OUTSIDE_SCOPE', 'BUSY', 'STALE_TASK', 'STALE_PROPOSAL', 'CONSENT_STALE', 'QUOTA_EXCEEDED', 'EXPIRED', 'UNAVAILABLE', 'UNKNOWN_OUTCOME', 'INTEGRITY_FAILURE', 'NO_MATCHING_SKILL', 'UNSUPPORTED_COVERAGE'] },
  }, required: ['reason'] } },
];
const functionNames = functionDeclarations.map(({ name }) => name);

function json(value: unknown): string {
  try {
    const encoded = JSON.stringify(value);
    if (encoded === undefined) throw new Error();
    return encoded;
  } catch {
    throw new OperatorProviderError('INPUT_TOO_LARGE', undefined, undefined, undefined, undefined, true);
  }
}

function tokenUsage(value: unknown): ProviderDecisionResult['usage'] | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const counts = value as Record<string, unknown>;
  const inputTokens = counts.promptTokenCount;
  const toolPromptTokens = counts.toolUsePromptTokenCount ?? 0;
  const outputTokens = counts.candidatesTokenCount;
  const thoughtsTokens = counts.thoughtsTokenCount ?? 0;
  const totalTokens = counts.totalTokenCount;
  if (![inputTokens, toolPromptTokens, outputTokens, thoughtsTokens].every((count) => Number.isSafeInteger(count) && (count as number) >= 0)
    || (totalTokens !== undefined && totalTokens !== (inputTokens as number) + (toolPromptTokens as number) + (outputTokens as number) + (thoughtsTokens as number))) return undefined;
  return { inputTokens: (inputTokens as number) + (toolPromptTokens as number), outputTokens: (outputTokens as number) + (thoughtsTokens as number) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function boundedRetryAfterMs(response: Response): number | undefined {
  const value = response.headers.get('retry-after');
  if (!value) return undefined;
  const seconds = /^\d+(?:\.\d+)?$/u.test(value) ? Number(value) : undefined;
  const delay = seconds === undefined ? Date.parse(value) - Date.now() : seconds * 1000;
  return Number.isFinite(delay) ? Math.min(60_000, Math.max(0, Math.ceil(delay))) : undefined;
}

function awaitBeforeAbort<T>(operation: Promise<T>, signal: AbortSignal, notDispatched: boolean): Promise<T> {
  if (signal.aborted) {
    void operation.catch(() => undefined);
    return Promise.reject(new OperatorProviderError('PROVIDER_TIMEOUT', undefined, undefined, undefined, undefined, notDispatched,
      { phase: 'generateContent', failoverEligible: false }));
  }
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const cleanup = () => signal.removeEventListener('abort', onAbort);
    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new OperatorProviderError('PROVIDER_TIMEOUT', undefined, undefined, undefined, undefined, notDispatched,
        { phase: 'generateContent', failoverEligible: false }));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) {
      onAbort();
      void operation.catch(() => undefined);
      return;
    }
    operation.then((value) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(value);
    }, (error: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    });
  });
}

function normalizeGeminiBodyReadError(
  error: unknown,
  phase: 'countTokens' | 'generateContent',
  signal: AbortSignal,
): OperatorProviderError {
  const original = error instanceof OperatorProviderError ? error : undefined;
  const isTimeout = signal.aborted || original?.code === 'PROVIDER_TIMEOUT'
    || error instanceof DOMException && error.name === 'TimeoutError';
  const code = isTimeout ? 'PROVIDER_TIMEOUT' : original?.code ?? 'PROVIDER_NETWORK_ERROR';
  const failoverEligible = phase === 'countTokens' && !signal.aborted
    && (code === 'PROVIDER_TIMEOUT' || code === 'PROVIDER_NETWORK_ERROR');
  return new OperatorProviderError(code, original?.usage, original?.httpStatus, original?.retryHint, original?.retryAfterMs,
    phase === 'countTokens', { phase, failoverEligible });
}

export class GeminiOperatorProvider {
  private readonly modelStates: Map<string, ModelRuntimeRecord>;
  private readonly policy: GeminiProviderPolicy;
  private readonly companionConfig?: GeminiFunctionProviderConfig;

  constructor(
    policy: OperatorPolicy | GeminiFunctionProviderConfig,
    private readonly fetcher: typeof fetch = fetch,
    private readonly apiKeyResolver?: GeminiApiKeyResolver,
    modelStates?: Map<string, ModelRuntimeRecord>,
    private readonly quotaStore?: GeminiQuotaStore,
  ) {
    if ('route' in policy) {
      this.companionConfig = policy;
      this.policy = {
        providerEnabled: policy.enabled,
        version: policy.profileVersion,
        geminiRoute: policy.route,
        provider: {
          id: 'gemini', apiKey: policy.apiKey, model: policy.route.chain[0],
          maxInputTokens: policy.maxInputTokens, maxProtocolBytes: policy.maxProtocolBytes,
          maxOutputTokens: policy.maxOutputTokens,
        },
      };
    } else {
      this.policy = policy;
    }
    this.modelStates = modelStates ?? SHARED_MODEL_STATES;
  }

  private getModelState(projectId: string, model: GeminiRouteModel, now = Date.now()): ModelRuntimeRecord {
    const key = `${projectId}:${model}`;
    let state = this.modelStates.get(key);
    const currentMinute = Math.floor(now / 60_000);
    const currentDay = getPacificDayString(now);
    if (!state) {
      state = {
        minuteWindow: currentMinute,
        minuteRequests: 0,
        minuteTokens: 0,
        dayString: currentDay,
        dayRequests: 0,
        cooldownUntil: 0,
        pendingRequests: 0,
        pendingTokens: 0,
      };
      this.modelStates.set(key, state);
      return state;
    }
    if (state.minuteWindow !== currentMinute) {
      state.minuteWindow = currentMinute;
      state.minuteRequests = 0;
      state.minuteTokens = 0;
    }
    if (state.dayString !== currentDay) {
      state.dayString = currentDay;
      state.dayRequests = 0;
    }
    return state;
  }

  private checkModelAvailability(
    project: GeminiProjectProfile,
    model: GeminiRouteModel,
    now = Date.now(),
    estimatedTokens = 0,
  ): { available: boolean; reason?: 'COOLDOWN' | 'RPM_EXCEEDED' | 'TPM_EXCEEDED' | 'RPD_EXCEEDED' } {
    const state = this.getModelState(project.projectId, model, now);
    if (state.cooldownUntil > now) return { available: false, reason: 'COOLDOWN' };
    const limits = project.modelLimits[model];
    if (!limits) return { available: true };
    if (limits.rpd && (state.dayRequests + state.pendingRequests) >= limits.rpd) return { available: false, reason: 'RPD_EXCEEDED' };
    if (limits.rpm && (state.minuteRequests + state.pendingRequests) >= limits.rpm) return { available: false, reason: 'RPM_EXCEEDED' };
    if (limits.tpm && (state.minuteTokens + state.pendingTokens + estimatedTokens) > limits.tpm) return { available: false, reason: 'TPM_EXCEEDED' };
    return { available: true };
  }

  private reserveModelCapacity(projectId: string, model: GeminiRouteModel, tokens: number, now = Date.now()): void {
    const state = this.getModelState(projectId, model, now);
    state.pendingRequests += 1;
    state.pendingTokens += tokens;
  }

  private releaseModelReservation(projectId: string, model: GeminiRouteModel, tokens: number, now = Date.now()): void {
    const state = this.getModelState(projectId, model, now);
    state.pendingRequests = Math.max(0, state.pendingRequests - 1);
    state.pendingTokens = Math.max(0, state.pendingTokens - tokens);
  }

  private settleModelUsage(
    projectId: string,
    model: GeminiRouteModel,
    usage: { inputTokens: number; outputTokens: number } | undefined,
    reservedTokens: number,
    now = Date.now(),
  ): void {
    const state = this.getModelState(projectId, model, now);
    state.pendingRequests = Math.max(0, state.pendingRequests - 1);
    state.pendingTokens = Math.max(0, state.pendingTokens - reservedTokens);
    state.minuteRequests += 1;
    state.dayRequests += 1;
    if (usage) {
      state.minuteTokens += usage.inputTokens + usage.outputTokens;
    }
  }

  private settleAmbiguousUsage(
    projectId: string,
    model: GeminiRouteModel,
    reservedTokens: number,
    estimatedOutputTokens: number,
    now = Date.now(),
  ): void {
    const state = this.getModelState(projectId, model, now);
    state.pendingRequests = Math.max(0, state.pendingRequests - 1);
    state.pendingTokens = Math.max(0, state.pendingTokens - reservedTokens);
    state.minuteRequests += 1;
    state.dayRequests += 1;
    state.minuteTokens += reservedTokens + estimatedOutputTokens;
  }

  private recordModelFailure(
    projectId: string,
    model: GeminiRouteModel,
    error: OperatorProviderError,
    now = Date.now(),
  ): number {
    const state = this.getModelState(projectId, model, now);
    const delay = error.retryAfterMs ?? (error.httpStatus === 429 ? 60_000 : error.httpStatus === 503 ? 30_000 : 300_000);
    state.cooldownUntil = Math.max(state.cooldownUntil, now + delay);
    return delay;
  }

  private recordModelUsage(
    projectId: string,
    model: GeminiRouteModel,
    usage?: { inputTokens: number; outputTokens: number },
    now = Date.now(),
  ): void {
    const state = this.getModelState(projectId, model, now);
    state.minuteRequests += 1;
    state.dayRequests += 1;
    if (usage) {
      state.minuteTokens += usage.inputTokens + usage.outputTokens;
    }
  }


  private resolveApiKey(project: GeminiProjectProfile): string {
    if (this.apiKeyResolver) {
      const custom = this.apiKeyResolver(project.apiKeyEnv);
      if (custom) return custom;
    }
    const fromEnv = process.env[project.apiKeyEnv];
    if (fromEnv) return fromEnv;
    return this.policy.provider.apiKey;
  }

  getModelStateForTest(projectId: string, model: GeminiRouteModel): ModelRuntimeRecord {
    return this.getModelState(projectId, model);
  }

  resetStateForTest(): void {
    this.modelStates.clear();
  }

  private async callModel(
    model: string,
    apiKey: string,
    input: GeminiFunctionCallInput,
    maxInputTokens: number,
    maxProtocolBytes: number,
    maxOutputTokens: number,
    signal: AbortSignal,
    project?: GeminiProjectProfile,
    failoverPolicy: 'operator' | 'pre-dispatch-only' = 'operator',
  ): Promise<GeminiFunctionCallResult> {
    if (!SUPPORTED_GEMINI_MODELS.has(model)) throw new OperatorProviderError('MODEL_NOT_QUALIFIED', undefined, undefined, undefined, undefined, true);

    const { requestBody, countRequestBody, protocolBytes } = buildGeminiFunctionCallBodies(input, model, maxOutputTokens);
    const effectiveMaxBytes = maxProtocolBytes;
    if (protocolBytes > effectiveMaxBytes) {
      throw new OperatorProviderError('INPUT_TOO_LARGE', undefined, undefined, undefined, undefined, true);
    }
    if (signal.aborted) throw new OperatorProviderError('PROVIDER_TIMEOUT', undefined, undefined, undefined, undefined, true);
    const requestSignal = signal;

    const call = async (action: 'countTokens' | 'generateContent', body: string): Promise<Response> => {
      try {
        return await this.fetcher(`${GEMINI_API_ROOT}/models/${model}:${action}`, {
          method: 'POST',
          headers: { 'x-goog-api-key': apiKey, 'content-type': 'application/json' },
          body,
          signal: requestSignal,
        });
      } catch (error) {
        const isCount = action === 'countTokens';
        const options = { phase: action, failoverEligible: isCount } as const;
        if (requestSignal.aborted || (error instanceof DOMException && error.name === 'TimeoutError')) {
          throw new OperatorProviderError('PROVIDER_TIMEOUT', undefined, undefined, undefined, undefined, isCount, options);
        }
        throw new OperatorProviderError('PROVIDER_NETWORK_ERROR', undefined, undefined, undefined, undefined, isCount, options);
      }
    };

    const countResponse = await call('countTokens', countRequestBody);
    if (!countResponse.ok) {
      await cancelResponseBody(countResponse);
      throw new OperatorProviderError('PROVIDER_HTTP_ERROR', undefined, countResponse.status, undefined, boundedRetryAfterMs(countResponse), true,
        { phase: 'countTokens', failoverEligible: [404, 429, 503].includes(countResponse.status) });
    }
    let countBody: string;
    try { countBody = await readBounded(countResponse, requestSignal); }
    catch (error) { throw normalizeGeminiBodyReadError(error, 'countTokens', requestSignal); }
    let countEnvelope: unknown;
    try { countEnvelope = JSON.parse(countBody); }
    catch { throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', undefined, undefined, undefined, undefined, true,
      { phase: 'countTokens', failoverEligible: false }); }
    const countedTokens = isRecord(countEnvelope) ? countEnvelope.totalTokens : undefined;
    if (!Number.isSafeInteger(countedTokens) || (countedTokens as number) < 0) {
      throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', undefined, undefined, undefined, undefined, true);
    }
    if ((countedTokens as number) > maxInputTokens) {
      throw new OperatorProviderError('INPUT_TOO_LARGE', undefined, undefined, undefined, undefined, true);
    }

    const routeModel = model as GeminiRouteModel;
    if (project) {
      const availability = this.checkModelAvailability(project, routeModel, Date.now(), countedTokens as number);
      if (!availability.available) {
        throw new OperatorProviderError('LOCAL_QUOTA_DENIED', undefined, undefined, undefined, undefined, true,
          { phase: 'countTokens', failoverEligible: false });
      }
      if (this.quotaStore) {
        let reservation;
        try {
          reservation = await awaitBeforeAbort(this.quotaStore.reserve({
            projectId: project.projectId,
            model: routeModel,
            limits: project.modelLimits[routeModel],
            countedInputTokens: countedTokens as number,
            maxOutputTokens,
            nowMs: Date.now(),
          }), requestSignal, true);
        } catch (error) {
          if (error instanceof OperatorProviderError && error.code === 'PROVIDER_TIMEOUT') throw error;
          throw new OperatorProviderError('UNAVAILABLE', undefined, undefined, undefined, undefined, true,
            { phase: 'generateContent', failoverEligible: false });
        }
        if (!reservation.reserved) {
          throw new OperatorProviderError('LOCAL_QUOTA_DENIED', undefined, undefined, undefined, undefined, true,
            { phase: 'generateContent', failoverEligible: false });
        }
      }
      this.reserveModelCapacity(project.projectId, routeModel, countedTokens as number);
    }

    let response: Response;
    try {
      response = await call('generateContent', requestBody);
    } catch (error) {
      if (project) this.settleAmbiguousUsage(project.projectId, routeModel, countedTokens as number, maxOutputTokens);
      throw error;
    }

    if (!response.ok) {
      await cancelResponseBody(response);
      if (project) {
        if (failoverPolicy === 'pre-dispatch-only' && response.status >= 500) {
          this.settleAmbiguousUsage(project.projectId, routeModel, countedTokens as number, maxOutputTokens);
        } else {
          this.releaseModelReservation(project.projectId, routeModel, countedTokens as number);
        }
      }
      const rejectedBeforeInference = failoverPolicy === 'pre-dispatch-only' && response.status === 429;
      throw new OperatorProviderError('PROVIDER_HTTP_ERROR', undefined, response.status, undefined, boundedRetryAfterMs(response), rejectedBeforeInference,
        { phase: 'generateContent', failoverEligible: [404, 429, 503].includes(response.status) });
    }

    let rawBody: string;
    try {
      rawBody = await readBounded(response, requestSignal);
    } catch (error) {
      if (project) this.settleAmbiguousUsage(project.projectId, routeModel, countedTokens as number, maxOutputTokens);
      throw normalizeGeminiBodyReadError(error, 'generateContent', requestSignal);
    }
    const rawResponseHash = createHash('sha256').update(rawBody).digest('hex');
    let envelope: unknown;
    try { envelope = JSON.parse(rawBody); } catch {
      if (project) this.settleAmbiguousUsage(project.projectId, routeModel, countedTokens as number, maxOutputTokens);
      throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID');
    }
    if (!isRecord(envelope) || !Array.isArray(envelope.candidates) || envelope.candidates.length !== 1) {
      if (project) this.settleAmbiguousUsage(project.projectId, routeModel, countedTokens as number, maxOutputTokens);
      throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID');
    }
    const candidate = envelope.candidates[0];
    const actualUsage = tokenUsage(envelope.usageMetadata);
    if (!isRecord(candidate) || candidate.finishReason !== 'STOP' || !isRecord(candidate.content)
      || !Array.isArray(candidate.content.parts) || candidate.content.parts.length !== 1 || !actualUsage) {
      if (project) {
        if (actualUsage) this.settleModelUsage(project.projectId, routeModel, actualUsage, countedTokens as number);
        else this.settleAmbiguousUsage(project.projectId, routeModel, countedTokens as number, maxOutputTokens);
      }
      throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', actualUsage);
    }
    const part = candidate.content.parts[0];
    if (!isRecord(part) || !isRecord(part.functionCall) || typeof part.functionCall.name !== 'string'
      || !isRecord(part.functionCall.args) || !input.allowedFunctionNames.includes(part.functionCall.name)) {
      if (project) this.settleModelUsage(project.projectId, routeModel, actualUsage, countedTokens as number);
      throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', actualUsage);
    }

    if (project) this.settleModelUsage(project.projectId, routeModel, actualUsage, countedTokens as number);
    return {
      functionCall: { name: part.functionCall.name, args: part.functionCall.args },
      usage: actualUsage,
      providerRequestId: typeof envelope.responseId === 'string' && /^[a-zA-Z0-9_-]{1,200}$/u.test(envelope.responseId) ? envelope.responseId : undefined,
      rawResponseHash,
    };
  }

  private async dispatchFunctionCall(
    input: GeminiFunctionCallInput,
    signal: AbortSignal,
    failoverPolicy: 'operator' | 'pre-dispatch-only',
    preferredProjectId?: string,
  ): Promise<GeminiFunctionCallResult> {
    const provider = this.policy.provider;
    const { maxInputTokens, maxProtocolBytes, maxOutputTokens } = provider;
    if (!maxInputTokens || !maxProtocolBytes || !maxOutputTokens
      || ![input.maxInputTokens, input.maxProtocolBytes, input.maxOutputTokens].every(Number.isSafeInteger)
      || input.maxInputTokens <= 0 || input.maxProtocolBytes <= 0 || input.maxOutputTokens <= 0) {
      throw new OperatorProviderError('PROVIDER_DISABLED', undefined, undefined, undefined, undefined, true);
    }
    const boundedInput = {
      ...input,
      maxInputTokens: Math.min(input.maxInputTokens, maxInputTokens),
      maxProtocolBytes: Math.min(input.maxProtocolBytes, maxProtocolBytes),
      maxOutputTokens: Math.min(input.maxOutputTokens, maxOutputTokens),
    };
    if (boundedInput.maxInputTokens <= 0 || boundedInput.maxProtocolBytes <= 0 || boundedInput.maxOutputTokens <= 0) {
      throw new OperatorProviderError('PROVIDER_DISABLED', undefined, undefined, undefined, undefined, true);
    }

    const route = this.policy.geminiRoute;
    const useRoute = Boolean(route && route.enabled && route.projects.length > 0);
    if (!useRoute) {
      if (!provider.apiKey) throw new OperatorProviderError('PROVIDER_DISABLED', undefined, undefined, undefined, undefined, true);
      return this.callModel(provider.model, provider.apiKey, boundedInput, boundedInput.maxInputTokens,
        boundedInput.maxProtocolBytes, boundedInput.maxOutputTokens, signal, undefined, failoverPolicy);
    }

    const eligible = route!.projects.filter(project => project.enabled && project.verified && project.authorized && project.freeTier);
    if (eligible.length === 0) {
      throw new OperatorProviderError('LOCAL_QUOTA_DENIED', undefined, undefined, undefined, undefined, true,
        { failoverEligible: true });
    }
    const project = preferredProjectId ? eligible.find(candidate => candidate.projectId === preferredProjectId) : eligible[0];
    if (!project) throw new OperatorProviderError('PROVIDER_DISABLED', undefined, undefined, undefined, undefined, true);
    const selectedModel = failoverPolicy === 'operator' ? provider.model : route!.chain[0];
    if (!route!.chain.includes(selectedModel as GeminiRouteModel)) {
      throw new OperatorProviderError('MODEL_NOT_QUALIFIED', undefined, undefined, undefined, undefined, true);
    }
    const model = selectedModel as GeminiRouteModel;
    const apiKey = this.resolveApiKey(project);
    if (!apiKey) throw new OperatorProviderError('PROVIDER_DISABLED', undefined, undefined, undefined, undefined, true);
    if (!this.checkModelAvailability(project, model).available) {
      throw new OperatorProviderError('LOCAL_QUOTA_DENIED', undefined, undefined, undefined, undefined, true,
        { phase: 'countTokens', failoverEligible: false });
    }
    try {
      const result = await this.callModel(model, apiKey, boundedInput, boundedInput.maxInputTokens,
        boundedInput.maxProtocolBytes, boundedInput.maxOutputTokens, signal, project, failoverPolicy);
      return { ...result, model, projectId: project.projectId };
    } catch (error) {
      const callerCancelled = signal.aborted && signal.reason?.name !== 'TimeoutError';
      if (error instanceof OperatorProviderError && !callerCancelled
        && (error.httpStatus === 429 || error.failoverEligible || error.phase === 'generateContent'
          && ['PROVIDER_TIMEOUT', 'PROVIDER_NETWORK_ERROR'].includes(error.code))) {
        const delay = this.recordModelFailure(project.projectId, model, error);
        // UNKNOWN dispatches keep their reservation; cooldown never authorizes a replacement call.
        try { void this.quotaStore?.recordCooldown(project.projectId, model, Date.now(), delay).catch(() => undefined); }
        catch { /* Preserve the original provider outcome if the quota store fails. */ }
      }
      throw error;
    }
  }

  async generateFunctionCall(input: GeminiFunctionCallInput, signal: AbortSignal): Promise<GeminiFunctionCallResult> {
    const route = this.companionConfig?.route;
    if (!this.companionConfig?.enabled || !route?.enabled || !this.quotaStore
      || this.policy.provider.id !== 'gemini' || input.declarations.length !== 1
      || input.declarations[0]?.name !== 'answer_learning'
      || input.allowedFunctionNames.length !== 1 || input.allowedFunctionNames[0] !== 'answer_learning') {
      throw new OperatorProviderError('PROVIDER_DISABLED', undefined, undefined, undefined, undefined, true);
    }
    const decisionSignal = AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]);
    return this.dispatchFunctionCall(input, decisionSignal, 'pre-dispatch-only');
  }

  async decide(input: BoundedOperatorInput, signal: AbortSignal): Promise<GeminiProviderDecisionResult> {
    if (!this.policy.providerEnabled || this.policy.provider.id !== 'gemini') {
      throw new OperatorProviderError('PROVIDER_DISABLED', undefined, undefined, undefined, undefined, true);
    }
    if (input.policyVersion !== this.policy.version) {
      throw new OperatorProviderError('POLICY_MISMATCH', undefined, undefined, undefined, undefined, true);
    }
    const provider = this.policy.provider;
    if (!provider.maxInputTokens || !provider.maxProtocolBytes || !provider.maxOutputTokens) {
      throw new OperatorProviderError('PROVIDER_DISABLED', undefined, undefined, undefined, undefined, true);
    }

    const request: GeminiFunctionCallInput = {
      systemPrompt: OPERATOR_SYSTEM_PROMPT,
      prompt: { reviewedGoal: input.reviewedGoal, checkpoint: compactOperatorCheckpoint(input.checkpoint) },
      declarations: functionDeclarations,
      allowedFunctionNames: functionNames,
      maxInputTokens: provider.maxInputTokens,
      maxProtocolBytes: provider.maxProtocolBytes,
      maxOutputTokens: provider.maxOutputTokens,
    };
    const decisionSignal = AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]);
    const preferredProjectId = isRecord(input.checkpoint) && typeof (input.checkpoint as Record<string, unknown>).projectId === 'string'
      ? (input.checkpoint as Record<string, string>).projectId : undefined;
    const result = await this.dispatchFunctionCall(request, decisionSignal, 'operator', preferredProjectId);
    const { name, args } = result.functionCall;
    const parsedDecision = name === 'search_skills' || name === 'read_skill' || name === 'read_item' || name === 'preview_skills'
      ? { kind: 'tool', name, args }
      : name === 'present_candidate' ? { kind: 'present', ...args }
        : name === 'ask_user' ? { kind: 'ask', ...args }
          : name === 'reply_to_user' ? { kind: 'reply', ...args }
            : name === 'stop_operator' ? { kind: 'stop', ...args } : undefined;
    if (!parsedDecision) throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', result.usage);
    const decision = operatorDecisionSchema.safeParse(normalizeOptionalFields(parsedDecision));
    if (!decision.success) throw new OperatorProviderError('INVALID_DECISION', result.usage);
    return {
      decision: decision.data,
      usage: result.usage,
      providerRequestId: result.providerRequestId,
      providerStatus: 'OK',
      rawResponseHash: result.rawResponseHash,
      model: result.model,
      projectId: result.projectId,
      failoverChain: result.failoverChain,
    };
  }
}
