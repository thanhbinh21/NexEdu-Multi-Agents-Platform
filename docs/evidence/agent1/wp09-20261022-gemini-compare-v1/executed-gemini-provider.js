import { createHash } from 'node:crypto';
import { operatorDecisionSchema } from '@lms/types';
import { cancelResponseBody, compactOperatorCheckpoint, normalizeOptionalFields, OPERATOR_SYSTEM_PROMPT, OperatorProviderError, readBounded, } from './operator-provider.js';
const GEMINI_API_ROOT = 'https://generativelanguage.googleapis.com/v1beta';
const TIMEOUT_MS = 15_000;
const SUPPORTED_GEMINI_MODELS = new Set(['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-3.1-flash-lite']);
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
    { name: 'stop_operator', description: 'Safely stop, including refusal of requests outside technology learning with OUTSIDE_SCOPE.', parameters: { type: 'object', properties: {
                reason: { type: 'string', enum: ['INVALID_INPUT', 'OUTSIDE_SCOPE', 'BUSY', 'STALE_TASK', 'STALE_PROPOSAL', 'CONSENT_STALE', 'QUOTA_EXCEEDED', 'EXPIRED', 'UNAVAILABLE', 'UNKNOWN_OUTCOME', 'INTEGRITY_FAILURE'] },
            }, required: ['reason'] } },
];
const functionNames = functionDeclarations.map(({ name }) => name);
function json(value) {
    try {
        const encoded = JSON.stringify(value);
        if (encoded === undefined)
            throw new Error();
        return encoded;
    }
    catch {
        throw new OperatorProviderError('INPUT_TOO_LARGE');
    }
}
function tokenUsage(value) {
    if (typeof value !== 'object' || value === null || Array.isArray(value))
        return undefined;
    const counts = value;
    const inputTokens = counts.promptTokenCount;
    const toolPromptTokens = counts.toolUsePromptTokenCount ?? 0;
    const outputTokens = counts.candidatesTokenCount;
    const thoughtsTokens = counts.thoughtsTokenCount ?? 0;
    const totalTokens = counts.totalTokenCount;
    if (![inputTokens, toolPromptTokens, outputTokens, thoughtsTokens].every((count) => Number.isSafeInteger(count) && count >= 0)
        || (totalTokens !== undefined && totalTokens !== inputTokens + toolPromptTokens + outputTokens + thoughtsTokens))
        return undefined;
    return { inputTokens: inputTokens + toolPromptTokens, outputTokens: outputTokens + thoughtsTokens };
}
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
export class GeminiOperatorProvider {
    policy;
    fetcher;
    constructor(policy, fetcher = fetch) {
        this.policy = policy;
        this.fetcher = fetcher;
    }
    async decide(input, signal) {
        if (!this.policy.providerEnabled || this.policy.provider.id !== 'gemini')
            throw new OperatorProviderError('PROVIDER_DISABLED');
        if (input.policyVersion !== this.policy.version)
            throw new OperatorProviderError('POLICY_MISMATCH');
        const { model, apiKey, maxInputTokens, maxProtocolBytes, maxOutputTokens } = this.policy.provider;
        if (!apiKey || !maxInputTokens || !maxProtocolBytes || !maxOutputTokens)
            throw new OperatorProviderError('PROVIDER_DISABLED');
        if (!SUPPORTED_GEMINI_MODELS.has(model))
            throw new OperatorProviderError('MODEL_NOT_QUALIFIED');
        const contents = [{ parts: [{ text: json({
                            reviewedGoal: input.reviewedGoal,
                            checkpoint: compactOperatorCheckpoint(input.checkpoint),
                        }) }] }];
        const basePayload = {
            systemInstruction: { parts: [{ text: OPERATOR_SYSTEM_PROMPT }] },
            contents,
            tools: [{ functionDeclarations }],
            toolConfig: { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: functionNames } },
            generationConfig: {
                candidateCount: 1,
                maxOutputTokens,
                temperature: model === 'gemini-3.1-flash-lite' ? 1 : 0,
                ...(model === 'gemini-3.1-flash-lite'
                    ? { thinkingConfig: { thinkingLevel: 'MINIMAL' } }
                    : { thinkingConfig: { thinkingBudget: 0 } }),
            },
        };
        const requestBody = json(basePayload);
        const countRequestBody = json({ generateContentRequest: { model: `models/${model}`, ...basePayload } });
        if (Buffer.byteLength(requestBody, 'utf8') > maxProtocolBytes || Buffer.byteLength(countRequestBody, 'utf8') > maxProtocolBytes) {
            throw new OperatorProviderError('INPUT_TOO_LARGE');
        }
        if (signal.aborted)
            throw new OperatorProviderError('PROVIDER_TIMEOUT');
        const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]);
        const call = async (action, body) => {
            try {
                return await this.fetcher(`${GEMINI_API_ROOT}/models/${model}:${action}`, {
                    method: 'POST',
                    headers: { 'x-goog-api-key': apiKey, 'content-type': 'application/json' },
                    body,
                    signal: requestSignal,
                });
            }
            catch (error) {
                if (requestSignal.aborted || (error instanceof DOMException && error.name === 'TimeoutError')) {
                    throw new OperatorProviderError('PROVIDER_TIMEOUT');
                }
                throw new OperatorProviderError('PROVIDER_NETWORK_ERROR');
            }
        };
        const countResponse = await call('countTokens', countRequestBody);
        if (!countResponse.ok) {
            await cancelResponseBody(countResponse);
            throw new OperatorProviderError('PROVIDER_HTTP_ERROR', undefined, countResponse.status);
        }
        let countEnvelope;
        try {
            countEnvelope = JSON.parse(await readBounded(countResponse, requestSignal));
        }
        catch (error) {
            if (error instanceof OperatorProviderError)
                throw error;
            throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID');
        }
        const countedTokens = isRecord(countEnvelope) ? countEnvelope.totalTokens : undefined;
        if (!Number.isSafeInteger(countedTokens) || countedTokens < 0)
            throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID');
        if (countedTokens > maxInputTokens)
            throw new OperatorProviderError('INPUT_TOO_LARGE');
        const response = await call('generateContent', requestBody);
        if (!response.ok) {
            await cancelResponseBody(response);
            throw new OperatorProviderError('PROVIDER_HTTP_ERROR', undefined, response.status);
        }
        const rawBody = await readBounded(response, requestSignal);
        const rawResponseHash = createHash('sha256').update(rawBody).digest('hex');
        let envelope;
        try {
            envelope = JSON.parse(rawBody);
        }
        catch {
            throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID');
        }
        if (!isRecord(envelope) || !Array.isArray(envelope.candidates) || envelope.candidates.length !== 1) {
            throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID');
        }
        const candidate = envelope.candidates[0];
        const actualUsage = tokenUsage(envelope.usageMetadata);
        if (!isRecord(candidate) || candidate.finishReason !== 'STOP' || !isRecord(candidate.content)
            || !Array.isArray(candidate.content.parts) || candidate.content.parts.length !== 1 || !actualUsage) {
            throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', actualUsage);
        }
        const part = candidate.content.parts[0];
        if (!isRecord(part) || !isRecord(part.functionCall) || typeof part.functionCall.name !== 'string' || !isRecord(part.functionCall.args)) {
            throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', actualUsage);
        }
        const { name, args } = part.functionCall;
        const parsedDecision = name === 'search_skills' || name === 'read_skill' || name === 'read_item' || name === 'preview_skills'
            ? { kind: 'tool', name, args }
            : name === 'present_candidate' ? { kind: 'present', ...args }
                : name === 'ask_user' ? { kind: 'ask', ...args }
                    : name === 'stop_operator' ? { kind: 'stop', ...args }
                        : undefined;
        if (!parsedDecision)
            throw new OperatorProviderError('PROVIDER_RESPONSE_INVALID', actualUsage);
        const decision = operatorDecisionSchema.safeParse(normalizeOptionalFields(parsedDecision));
        if (!decision.success)
            throw new OperatorProviderError('INVALID_DECISION', actualUsage);
        return {
            decision: decision.data,
            usage: actualUsage,
            providerRequestId: typeof envelope.responseId === 'string' && /^[a-zA-Z0-9_-]{1,200}$/u.test(envelope.responseId) ? envelope.responseId : undefined,
            providerStatus: 'OK',
            rawResponseHash,
        };
    }
}
//# sourceMappingURL=gemini-operator-provider.js.map