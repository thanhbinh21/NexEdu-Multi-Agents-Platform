import { operatorDecisionSchema } from '@lms/types';
import { describe, expect, it, vi } from 'vitest';
import { loadOperatorPolicy } from '../../src/learning-operator/operator-policy.js';
import * as operatorProviderModule from '../../src/learning-operator/operator-provider.js';
import { compactOperatorCheckpoint, OperatorProvider, OperatorProviderError } from '../../src/learning-operator/operator-provider.js';
import { readFileSync } from 'node:fs';
import { OperatorTools, type OperatorToolContext } from '../../src/learning-operator/operator-tools.js';
import { prepareSkillsCreate } from '../../src/roadmap/personal-roadmap-skills.js';
import type { RoadmapCatalogSnapshot } from '@lms/types';

const env = {
  NODE_ENV: 'development',
  NEXEDU_OPERATOR_ENABLED: 'true', NEXEDU_OPERATOR_ALLOW_APPLY: 'true', NEXEDU_OPERATOR_PROVIDER: 'groq', NEXEDU_OPERATOR_PROVIDER_OPERATION_APPROVED: 'true',
  NEXEDU_OPERATOR_MODEL: 'openai/gpt-oss-120b', NEXEDU_OPERATOR_API_KEY: 'provider-test-key',
  NEXEDU_OPERATOR_PROFILE_VERSION: 'profile-v1', NEXEDU_OPERATOR_MANIFEST_VERSION: 'manifest-v1', NEXEDU_OPERATOR_TERMS_VERSION: 'terms-v1',
  NEXEDU_OPERATOR_DISCLOSURE: 'Reviewed learning context is sent to Groq.',
  NEXEDU_OPERATOR_INPUT_USD_PER_1M_TOKENS: '0.15', NEXEDU_OPERATOR_OUTPUT_USD_PER_1M_TOKENS: '0.60',
  NEXEDU_OPERATOR_PRICING_VERSION: 'pricing-v1', NEXEDU_OPERATOR_TASK_BUDGET_USD_MICROS: '1000000',
  NEXEDU_OPERATOR_ACTOR_DAILY_BUDGET_USD_MICROS: '1000000', NEXEDU_OPERATOR_GLOBAL_DAILY_BUDGET_USD_MICROS: '20000000',
  NEXEDU_OPERATOR_EVAL_BATCH_BUDGET_USD_MICROS: '15000000', NEXEDU_OPERATOR_RESERVATION_TTL_MS: '30000',
  NEXEDU_OPERATOR_INPUT_TOKEN_BOUND_VERSION: 'utf8-bound-v1', NEXEDU_OPERATOR_MAX_INPUT_TOKENS: '12000',
  NEXEDU_OPERATOR_MAX_OUTPUT_TOKENS: '2000', NEXEDU_OPERATOR_MAX_CALLS: '8', NEXEDU_OPERATOR_MAX_TOOLS: '12',
  NEXEDU_OPERATOR_MAX_ACTIVE_MS: '120000', NEXEDU_OPERATOR_VERSION: 'policy-v1',
  NEXEDU_OPERATOR_MANIFEST_IDS: 'manifest-a', NEXEDU_OPERATOR_ALLOWED_ACTORS: 'actor-a',
  NEXEDU_OPERATOR_CAPACITY_APPROVED: 'true', NEXEDU_OPERATOR_STORAGE_APPROVED: 'true',
  NEXEDU_OPERATOR_CONFIRMATION_APPROVED: 'true', NEXEDU_OPERATOR_MAX_LIVE_TASKS: '20',
  NEXEDU_OPERATOR_MAX_ACTOR_TASKS: '1', NEXEDU_OPERATOR_MAX_SLOTS: '2',
  NEXEDU_OPERATOR_TASK_TTL_MS: '86400000', NEXEDU_OPERATOR_WORKING_TTL_MS: '604800000',
  NEXEDU_OPERATOR_METADATA_TTL_MS: '2592000000', NEXEDU_OPERATOR_LEASE_MS: '30000',
};
const loadedPolicy = loadOperatorPolicy(env);
// Fake transport fixture: this exercises request/response handling only. Production policy stays fail-closed.
const policy = {
  ...loadedPolicy,
  providerEnabled: true,
  provider: { ...loadedPolicy.provider, id: 'groq' as const, maxProtocolBytes: 48_000 },
};
const decision = { kind: 'tool', name: 'search_skills', args: { query: 'typescript', page: 1, limit: 8 } };
const input = {
  reviewedGoal: 'Learn TypeScript for backend development.',
  checkpoint: { observations: [] },
  toolSchemas: [{ name: 'search_skills', parameters: { type: 'object' } }],
  sourceRefs: [],
  policyVersion: 'policy-v1',
};

describe('exact operator greeting allowlist', () => {
  const classify = (value: string) => (operatorProviderModule as any).operatorGreetingLanguage?.(value);

  it.each([
    ['Chào bạn, bạn có thể giúp mình bắt đầu học công nghệ không?', 'vi'],
    ['  CHÀO   BẠN!!! ', 'vi'],
    ['Hello!', 'en'],
    ['What can you do?', 'en'],
  ])('classifies normalized capability-only phrase %s', (phrase, language) => {
    expect(classify(phrase)).toBe(language);
  });

  it.each(['Go', 'R', 'AWS', 'Java', 'Chào tôi muốn học Java', 'Hi, I want to learn Go'])
    ('does not classify mixed or technology goals as a greeting: %s', phrase => {
      expect(classify(phrase)).toBeUndefined();
    });
});

function response(content: unknown = decision) {
  const value = content as any;
  return new Response(JSON.stringify({
    id: 'req_123',
    model: 'openai/gpt-oss-120b',
    choices: [{ message: { content: null, tool_calls: [{ type: 'function', function: {
      name: value.kind === 'tool' ? value.name : value.kind,
      arguments: JSON.stringify(value.kind === 'tool' ? value.args : Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'kind'))),
    } }] }, finish_reason: 'tool_calls' }],
    usage: { prompt_tokens: 45, completion_tokens: 28, total_tokens: 73 },
  }), { status: 200, headers: { 'content-type': 'application/json' } });
}

describe('OperatorProvider', () => {
  it('preserves bounded tool repair details beside typed reasons without projecting node content', () => {
    const checkpoint = compactOperatorCheckpoint({ observations: [
      { name: 'preview_skills', observation: { status: 'needs-input', reason: 'INVALID_INPUT', data: {
        reason: 'Read the public Skill scope before preview', title: 'SQL', skillRoadmapIds: ['roadmap.sql'], privateNodeContent: 'must-not-leak',
      } } },
      { name: 'read_skill', observation: { status: 'needs-input', reason: 'INVALID_INPUT', data: {
        reason: 'Select a discovered Skill before reading', id: 'roadmap.sql', privateNodeContent: 'must-not-leak',
      } } },
    ] }) as any;

    expect(checkpoint.observations[0].observation).toMatchObject({
      status: 'needs-input', reason: 'INVALID_INPUT', repairDetail: 'Read the public Skill scope before preview',
    });
    expect(checkpoint.observations[1].observation).toMatchObject({
      status: 'needs-input', reason: 'INVALID_INPUT', repairDetail: 'Select a discovered Skill before reading',
    });
    expect(JSON.stringify(checkpoint)).not.toContain('must-not-leak');
  });

  it('projects only bounded validated discovered Skill facts', () => {
    const facts = [
      { roadmapId: 'roadmap.java', title: 'J'.repeat(140), scopeRead: false },
      ...Array.from({ length: 8 }, (_, index) => ({ roadmapId: `roadmap.skill${index}`, title: `Skill ${index}`, scopeRead: true })),
      { roadmapId: '__proto__', title: 'Unsafe', scopeRead: true },
      { roadmapId: 'roadmap.invalid', title: 'Invalid read flag', scopeRead: 'true' },
    ];
    const projected = compactOperatorCheckpoint({ skills: facts }) as any;

    expect(projected.skills).toHaveLength(8);
    expect(projected.skills[0]).toEqual({ roadmapId: 'roadmap.java', title: 'J'.repeat(120), scopeRead: false });
    expect(projected.skills.some((skill: any) => skill.roadmapId === '__proto__' || skill.roadmapId === 'roadmap.invalid')).toBe(false);
  });

  it.each(['sql', 'python'])('fits the actual public %s catalog through scope, native preview and present without exposing teaching data', async skill => {
    const catalog = JSON.parse(readFileSync(new URL('../../../../docs/evidence/agent1/wp09-20261021/public-catalog.json', import.meta.url), 'utf8')) as RoadmapCatalogSnapshot;
    const id = `roadmap.${skill}`;
    const tools = new OperatorTools({ prepareSkillsCreate: async (_actor, input, snapshot) => prepareSkillsCreate(snapshot!, input) },
      { getPublicRoadmapCatalog: async () => catalog });
    const ctx: OperatorToolContext = { actorId: 'public-fixture', manifestIds: [id], observedRefs: [], observedSkills: {}, observedItems: [], readSkills: [], candidates: {} };
    const observations: Array<{ name: string; observation: unknown }> = [];
    const requests: number[] = [];
    const scopeBytes: number[] = [];
    let next: any;
    const transport = vi.fn(async (_url, init: RequestInit | undefined) => {
      const body = String(init!.body); requests.push(Buffer.byteLength(body));
      expect(Math.ceil(Buffer.byteLength(body) / 3) + 2000).toBeLessThanOrEqual(8000);
      expect(body).not.toMatch(/coreIdeas|accessedAt|useBasis|publisher/);
      const view = JSON.parse(JSON.parse(body).messages[1].content);
      const read = view.checkpoint.observations.find((row: any) => row.name === 'read_skill');
      if (read) expect(read.observation.data).toMatchObject({ id, title: skill === 'sql' ? 'SQL' : 'Python', scope: expect.objectContaining({ inScope: expect.any(Array) }) });
      return response(next);
    });
    const adapter = new OperatorProvider(policy, transport as typeof fetch);
    for (const call of [
      { kind: 'tool', name: 'search_skills', args: { query: skill, page: 1, limit: 8 } },
      { kind: 'tool', name: 'read_skill', args: { roadmapId: id } },
      { kind: 'tool', name: 'preview_skills', args: { roadmapIds: [id] } },
    ]) {
      next = call;
      const result = await adapter.decide({ ...input, reviewedGoal: `Learn ${skill}`, checkpoint: { observations }, sourceRefs: ctx.observedRefs }, new AbortController().signal);
      const observation = await tools.execute(ctx, result.decision);
      expect(observation.status).toBe('data');
      if (call.name === 'read_skill') scopeBytes.push(Buffer.byteLength(JSON.stringify(observation)));
      observations.push({ name: call.name, observation });
    }
    const candidateId = Object.keys(ctx.candidates)[0]!;
    expect(ctx.candidates[candidateId]!.publicSources.itemIds).toHaveLength(catalog.dataset.roadmaps.find(row => row.id === id)!.placements.length);
    next = { kind: 'present', candidateId, reasonClaims: [{ text: `${skill} scope`, sourceRefs: [`ROADMAP:${id}`] }] };
    await adapter.decide({ ...input, reviewedGoal: `Learn ${skill}`, checkpoint: { observations }, sourceRefs: ctx.observedRefs }, new AbortController().signal);
    expect(transport).toHaveBeenCalledTimes(4);
    expect(Math.ceil(requests[2]! / 3) + 2000 + 2105).toBeLessThanOrEqual(8000);
    process.stdout.write(JSON.stringify({ evidence: 'SCRIPTED_TRANSPORT_NO_PROVIDER', skill, requestBytes: requests, scopeObservationBytes: scopeBytes[0], thirdEstimatedInputTokens: Math.ceil(requests[2]! / 3), modelCalls: 0 }) + '\n');
  });

  it('omits duplicated schemas and obsolete teaching content but preserves paired learner intent', async () => {
    const fetcher = vi.fn(async () => response());
    await new OperatorProvider(policy, fetcher as typeof fetch).decide({ ...input,
      checkpoint: { observations: [{ name: 'read_skill', observation: { status: 'data', sourceRefs: ['ROADMAP:roadmap.sql'],
        data: { id: 'roadmap.sql', title: 'SQL', scope: { audience: 'Beginners', inScope: ['queries'], outOfScope: ['Python'] },
          items: [{ id: 'sql', title: 'SQL', coreIdeas: [{ explanation: 'obsolete-teaching-'.repeat(1500) }] }] } } }],
        conversation: [{ question: 'SQL or Python?', answer: 'SQL for relational queries, not Python.' }] },
    }, new AbortController().signal);
    const body = JSON.parse(String((fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    const context = JSON.parse(body.messages[1].content);
    expect(context).not.toHaveProperty('toolSchemas');
    expect(context).not.toHaveProperty('policyVersion');
    expect(JSON.stringify(context)).not.toContain('obsolete-teaching-');
    expect(context.checkpoint.conversation).toEqual([{ question: 'SQL or Python?', answer: 'SQL for relational queries, not Python.' }]);
    expect(Buffer.byteLength(JSON.stringify(body))).toBeLessThan(9000);
  });

  it('classifies a proven local admission rejection without inventing remote usage or network failure', async () => {
    const fetcher = vi.fn(async () => { throw Object.assign(new Error('local quota'), {
      code: 'NEXEDU_LOCAL_QUOTA_DENIAL', dispatchState: 'NOT_DISPATCHED', quota: { predicate: 'PER_REQUEST_TPM', requestBytes: 20000, estimatedInputTokens: 6667, estimatedTpmTokens: 8667 },
    }); });
    await expect(new OperatorProvider(policy, fetcher as typeof fetch).decide(input, new AbortController().signal))
      .rejects.toMatchObject({ code: 'LOCAL_QUOTA_DENIED', notDispatched: true, usage: undefined });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('sends one fixed-host Groq native function call request and returns verified usage', async () => {
    const fetcher = vi.fn(async () => response());
    const result = await new OperatorProvider(policy, fetcher as typeof fetch).decide(input, new AbortController().signal);

    expect(result).toMatchObject({
      decision,
      usage: { inputTokens: 45, outputTokens: 28 },
      providerRequestId: 'req_123',
      providerStatus: 'OK',
    });
    expect(operatorDecisionSchema.safeParse(result.decision).success).toBe(true);
    expect(result.rawResponseHash).toMatch(/^[a-f0-9]{64}$/u);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer provider-test-key');
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      model: 'openai/gpt-oss-120b',
      max_completion_tokens: 2000,
      reasoning_effort: 'low',
      include_reasoning: false,
      parallel_tool_calls: false,
      tool_choice: 'required',
    });
    expect(body.tools.map((tool: any) => tool.function.name)).toEqual(['search_skills', 'read_skill', 'read_item', 'preview_skills', 'present', 'ask', 'reply', 'stop']);
    expect(body.messages[0].content).toContain('Questions about an observed public Skill\'s scope, audience, prerequisites, or how the current proposal fits are within technology learning scope.');
    expect(body.messages[0].content).toContain('If Skill scope is absent, call read_skill first;');
    expect(body.messages[0].content).toContain('Do not provide general tutoring, mastery predictions, or job/career claims.');
    const replyTool = body.tools.find((tool: any) => tool.function.name === 'reply').function;
    expect(replyTool.description).toContain('observed public Skill scope');
    expect(replyTool.description).toContain('1–1000 characters');
    expect(replyTool.parameters.properties.text).toMatchObject({ type: 'string', minLength: 1, maxLength: 1000 });
    expect(JSON.stringify(result)).not.toContain('provider-test-key');
  });

  it('refuses to dispatch when policy version or provider approval is stale', async () => {
    const fetcher = vi.fn(async () => response());
    const staleInput = { ...input, policyVersion: 'old-policy' };

    await expect(new OperatorProvider(policy, fetcher as typeof fetch).decide(staleInput, new AbortController().signal))
      .rejects.toMatchObject({ code: 'POLICY_MISMATCH' });
    await expect(new OperatorProvider(loadOperatorPolicy({}), fetcher as typeof fetch).decide(input, new AbortController().signal))
      .rejects.toMatchObject({ code: 'PROVIDER_DISABLED' });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('rejects a serialized request larger than the explicitly approved protocol byte cap before dispatch', async () => {
    const fetcher = vi.fn(async () => response());
    const tooLarge = { ...input, reviewedGoal: 'é'.repeat(30_000) };

    await expect(new OperatorProvider(policy, fetcher as typeof fetch).decide(tooLarge, new AbortController().signal))
      .rejects.toMatchObject({ code: 'INPUT_TOO_LARGE' });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('keeps provider usage attached when model JSON fails the shared decision schema', async () => {
    const fetcher = vi.fn(async () => response({ kind: 'tool', name: 'unknown_tool', args: {} }));

    try {
      await new OperatorProvider(policy, fetcher as typeof fetch).decide(input, new AbortController().signal);
      throw new Error('expected invalid decision');
    } catch (error) {
      expect(error).toMatchObject<Partial<OperatorProviderError>>({
        code: 'INVALID_DECISION',
        usage: { inputTokens: 45, outputTokens: 28 },
      });
    }
  });

  it('rejects a body larger than the response bound without exposing its contents', async () => {
    const secret = 'private-provider-response-'.repeat(4000);
    const fetcher = vi.fn(async () => new Response(secret, { status: 200 }));

    await expect(new OperatorProvider(policy, fetcher as typeof fetch).decide(input, new AbortController().signal))
      .rejects.toMatchObject({ code: 'RESPONSE_TOO_LARGE' });
    expect(JSON.stringify(fetcher.mock.results)).not.toContain(secret);
  });

  it('normalizes an abort while reading a successful response as a provider timeout', async () => {
    const controller = new AbortController();
    const fetcher = vi.fn(async () => {
      controller.abort();
      return new Response(new ReadableStream({ start() {} }));
    });

    await expect(new OperatorProvider(policy, fetcher as typeof fetch).decide(input, controller.signal))
      .rejects.toMatchObject({ code: 'PROVIDER_TIMEOUT' });
  });

  it('classifies only Groq tool-call validation errors for one safe repair retry', async () => {
    const toolCallError = new Response(JSON.stringify({ error: { type: 'invalid_request_error', failed_generation: {
      reason: 'Tool call arguments are not valid JSON', attempted_arguments: 'private echoed content',
    } } }), { status: 400, headers: { 'content-type': 'application/json' } });
    const ordinaryError = new Response(JSON.stringify({ error: { type: 'invalid_request_error', message: 'Invalid parameter' } }), { status: 400 });
    await expect(new OperatorProvider(policy, vi.fn(async () => toolCallError) as typeof fetch).decide(input, new AbortController().signal))
      .rejects.toMatchObject({ code: 'PROVIDER_HTTP_ERROR', httpStatus: 400, retryHint: 'REPAIR_TOOL_CALL' });
    await expect(new OperatorProvider(policy, vi.fn(async () => ordinaryError) as typeof fetch).decide(input, new AbortController().signal))
      .rejects.toMatchObject({ code: 'PROVIDER_HTTP_ERROR', httpStatus: 400, retryHint: undefined });
  });

  it('parses Groq Retry-After without retaining response content', async () => {
    const response = new Response(JSON.stringify({ error: { message: 'Rate limited' } }), { status: 429, headers: { 'retry-after': '2' } });
    await expect(new OperatorProvider(policy, vi.fn(async () => response) as typeof fetch).decide(input, new AbortController().signal))
      .rejects.toMatchObject({ code: 'PROVIDER_HTTP_ERROR', httpStatus: 429, retryAfterMs: 2000 });
  });
});
