import { beforeEach, describe, expect, it, vi } from 'vitest';
import { operatorDecisionSchema } from '@lms/types';
import { closeCache, getCacheClient, initCache } from '@lms/cache';
import { GeminiOperatorProvider, getPacificDayString } from '../../src/learning-operator/gemini-operator-provider.js';
import { compactOperatorCheckpoint, OPERATOR_SYSTEM_PROMPT } from '../../src/learning-operator/operator-provider.js';
import { RedisGeminiQuotaStore } from '../../src/learning-operator/gemini-quota-store.js';
import { loadOperatorPolicy, type OperatorPolicy } from '../../src/learning-operator/operator-policy.js';

const policy = {
  providerEnabled: true,
  version: 'policy-v1',
  provider: { id: 'gemini', model: 'gemini-2.5-flash-lite', apiKey: 'fixture-only', maxInputTokens: 100, maxProtocolBytes: 48_000, maxOutputTokens: 200 },
} as OperatorPolicy;
const input = {
  reviewedGoal: 'Learn TypeScript.', checkpoint: { observations: [] }, toolSchemas: [], sourceRefs: [], policyVersion: 'policy-v1',
};

describe('GeminiOperatorProvider', () => {
  beforeEach(() => {
    new GeminiOperatorProvider(policy).resetStateForTest();
  });
  it('preserves selected roadmap IDs and guides the model from search to scope read', () => {
    const checkpoint = compactOperatorCheckpoint({ skills: [{ roadmapId: 'roadmap.java', title: 'Java', scopeRead: false }], observations: [{ name: 'search_skills', observation: {
      status: 'data', sourceRefs: ['ROADMAP:roadmap.java'], data: { results: [{ roadmapId: 'roadmap.java', title: 'Java', kind: 'SKILL_BASED', status: 'SUPPORTED' }] },
    } }] }) as any;

    expect(checkpoint.observations[0].observation.data.results[0].roadmapId).toBe('roadmap.java');
    expect(checkpoint.skills).toEqual([{ roadmapId: 'roadmap.java', title: 'Java', scopeRead: false }]);
    expect(OPERATOR_SYSTEM_PROMPT).toContain('Reuse discovered Skill facts and successful search results; never repeat an identical successful search.');
    expect(OPERATOR_SYSTEM_PROMPT).toContain('For each selected Skill with scopeRead false, call read_skill with its roadmapId before one preview_skills call.');
    expect(OPERATOR_SYSTEM_PROMPT).toContain('If preview requests unread scope, read all selected Skills before previewing again.');
  });
  it('uses the shared compact context and Groq operator guidance in both Gemini requests', async () => {
    const checkpoint = {
      observations: [{ name: 'read_skill', observation: { status: 'needs-input', reason: 'INVALID_INPUT', data: {
        reason: 'Read a discovered Skill before preview', id: 'roadmap.sql', title: 'SQL',
        scope: { audience: 'beginners', inScope: ['relational queries', 'joins'], outOfScope: ['career advice'] },
        coreIdeas: [{ explanation: 'private teaching content' }], rawCatalog: 'private catalog data',
      } } }],
      conversation: [{ question: 'Is this Skill suitable for a beginner?', answer: 'Its public scope covers relational queries.' }],
      messages: [{ role: 'user', text: 'Why does the current SQL proposal fit a beginner?' }],
      currentProposal: { title: 'SQL foundations', skillRoadmapIds: ['roadmap.sql'] },
      skills: [{ roadmapId: 'roadmap.sql', title: 'SQL', scopeRead: true }],
    };
    const requests: RequestInit[] = [];
    const fetcher = vi.fn(async (_url: string, init: RequestInit) => {
      requests.push(init);
      return requests.length === 1
        ? new Response(JSON.stringify({ totalTokens: 22 }), { status: 200 })
        : new Response(JSON.stringify({
          responseId: 'gemini_req_1',
          candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: {
            name: 'ask_user', args: { question: 'Which SQL topic?' },
          } }] } }],
          usageMetadata: { promptTokenCount: 20, toolUsePromptTokenCount: 2, candidatesTokenCount: 8, thoughtsTokenCount: 0, totalTokenCount: 30 },
        }), { status: 200 });
    });

    const result = await new GeminiOperatorProvider(policy, fetcher as typeof fetch).decide({
      ...input, checkpoint, toolSchemas: [{ privateSchema: true }], sourceRefs: ['private-ref'], policyVersion: 'policy-v1',
    }, new AbortController().signal);

    expect(result.decision).toEqual({ kind: 'ask', question: 'Which SQL topic?' });
    const [countInit, generateInit] = requests;
    const countBody = JSON.parse(String(countInit.body));
    const generateBody = JSON.parse(String(generateInit.body));
    const expectedContext = { reviewedGoal: input.reviewedGoal, checkpoint: compactOperatorCheckpoint(checkpoint) };
    const expectedSystem = OPERATOR_SYSTEM_PROMPT;
    expect(JSON.parse(countBody.generateContentRequest.contents[0].parts[0].text)).toEqual(expectedContext);
    expect(JSON.parse(generateBody.contents[0].parts[0].text)).toEqual(expectedContext);
    expect(countBody.generateContentRequest.systemInstruction.parts[0].text).toBe(expectedSystem);
    expect(generateBody.systemInstruction.parts[0].text).toBe(expectedSystem);
    expect(JSON.stringify(generateBody)).not.toMatch(/private teaching content|private catalog data|privateSchema|private-ref/);
    expect(JSON.stringify(expectedContext)).toContain('Read a discovered Skill before preview');
    expect(JSON.stringify(expectedContext)).toContain('relational queries');
    expect(JSON.stringify(expectedContext)).toContain('SQL foundations');
    const policyText = generateBody.systemInstruction.parts[0].text;
    expect(policyText).toContain('Questions about an observed public Skill\'s scope, audience, prerequisites, or how the current proposal fits are within technology learning scope.');
    expect(policyText).toContain('If Skill scope is absent, call read_skill first;');
    expect(policyText).toContain('Do not provide general tutoring, mastery predictions, or job/career claims.');
    const replyTool = generateBody.tools[0].functionDeclarations.find((item: { name: string }) => item.name === 'reply_to_user');
    expect(replyTool.description).toContain('observed public Skill scope');
    expect(replyTool.description).toContain('1–1000 characters');
  });

  it('counts the full native-function prompt, requires one validated function call, and charges thought tokens', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ totalTokens: 22 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        responseId: 'gemini_req_1',
        candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: {
          name: 'search_skills', args: { query: 'typescript', page: 1, limit: 8 },
        } }] } }],
        usageMetadata: { promptTokenCount: 20, toolUsePromptTokenCount: 2, candidatesTokenCount: 8, thoughtsTokenCount: 5, totalTokenCount: 35 },
      }), { status: 200 }));

    const result = await new GeminiOperatorProvider(policy, fetcher as typeof fetch).decide(input, new AbortController().signal);

    expect(result).toMatchObject({
      decision: { kind: 'tool', name: 'search_skills', args: { query: 'typescript', page: 1, limit: 8 } },
      usage: { inputTokens: 22, outputTokens: 13 }, providerRequestId: 'gemini_req_1', providerStatus: 'OK',
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
    const [countUrl, countInit] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    const [generateUrl, generateInit] = fetcher.mock.calls[1] as unknown as [string, RequestInit];
    expect(countUrl).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:countTokens');
    expect(generateUrl).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent');
    expect(new Headers(generateInit.headers).get('x-goog-api-key')).toBe('fixture-only');
    const countBody = JSON.parse(String(countInit.body));
    expect(countBody.generateContentRequest.model).toBe('models/gemini-2.5-flash-lite');
    expect(countBody.generateContentRequest.tools[0].functionDeclarations.map((item: { name: string }) => item.name)).toContain('search_skills');
    expect(JSON.parse(String(generateInit.body)).toolConfig.functionCallingConfig.mode).toBe('ANY');
    expect(JSON.stringify(JSON.parse(String(generateInit.body)).tools)).not.toMatch(/minItems|maxItems/);
  });

  it('maps a bounded reply function to the chat decision contract', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ totalTokens: 22 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: { name: 'reply_to_user', args: { text: 'I can help with technology roadmaps.' } } }] } }],
        usageMetadata: { promptTokenCount: 20, toolUsePromptTokenCount: 2, candidatesTokenCount: 8, thoughtsTokenCount: 0, totalTokenCount: 30 },
      }), { status: 200 }));

    const result = await new GeminiOperatorProvider(policy, fetcher as typeof fetch).decide(input, new AbortController().signal);

    expect(result.decision).toEqual({ kind: 'reply', text: 'I can help with technology roadmaps.' });
  });

  it('keeps only bounded transcript and current proposal context in provider projection', () => {
    const projected = compactOperatorCheckpoint({ messages: Array.from({ length: 20 }, (_, index) => ({ role: 'user', text: `turn-${index}` })),
      currentProposal: { title: 'Java plan', skillRoadmapIds: ['roadmap.java'], privatePayload: 'never-send' }, checkpointSecret: 'never-send' }) as any;
    expect(projected.messages).toHaveLength(16);
    expect(projected.messages[0]).toEqual({ role: 'user', text: 'turn-4' });
    expect(projected.currentProposal).toEqual({ title: 'Java plan', skillRoadmapIds: ['roadmap.java'] });
    expect(JSON.stringify(projected)).not.toContain('never-send');
  });

  it.each([
    ['gemini-3.5-flash-lite', 'MINIMAL'],
    ['gemini-3.1-flash-lite', 'MINIMAL'],
    ['gemini-3.8-flash', 'LOW'],
  ] as const)('uses %s with its supported low-latency thinking level', async (model, thinkingLevel) => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ totalTokens: 22 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: {
          name: 'stop_operator', args: { reason: 'OUTSIDE_SCOPE' },
        } }] } }],
        usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 8, totalTokenCount: 28 },
      }), { status: 200 }));
    const selectedPolicy = { ...policy, provider: { ...policy.provider, model } } as OperatorPolicy;

    await new GeminiOperatorProvider(selectedPolicy, fetcher as typeof fetch).decide(input, new AbortController().signal);

    const [countUrl, countInit] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    const [generateUrl, generateInit] = fetcher.mock.calls[1] as unknown as [string, RequestInit];
    expect(countUrl).toContain(`/models/${model}:countTokens`);
    expect(generateUrl).toContain(`/models/${model}:generateContent`);
    expect(JSON.parse(String(generateInit.body)).generationConfig.thinkingConfig)
      .toEqual({ thinkingLevel });
    expect(JSON.parse(String(countInit.body)).generateContentRequest.model).toBe(`models/${model}`);
  });

  it('does not generate when countTokens exceeds the configured input limit', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ totalTokens: 101 }), { status: 200 }));
    await expect(new GeminiOperatorProvider(policy, fetcher as typeof fetch).decide(input, new AbortController().signal))
      .rejects.toMatchObject({ code: 'INPUT_TOO_LARGE' });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('cancels a non-OK countTokens response before reporting its HTTP status', async () => {
    const cancel = vi.fn();
    const body = new ReadableStream({ cancel });
    const fetcher = vi.fn(async () => new Response(body, { status: 503 }));

    await expect(new GeminiOperatorProvider(policy, fetcher as typeof fetch).decide(input, new AbortController().signal))
      .rejects.toMatchObject({ code: 'PROVIDER_HTTP_ERROR', httpStatus: 503, phase: 'countTokens', failoverEligible: true, usage: undefined });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it.each([
    [429, true], [503, true], [404, true], [400, false], [401, false], [403, false],
  ] as const)('marks only explicit %i generation HTTP responses as known failover candidates', async (status, failoverEligible) => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ totalTokens: 22 }), { status: 200 }))
      .mockResolvedValueOnce(new Response('provider error', { status, headers: { 'retry-after': '3600' } }));

    await expect(new GeminiOperatorProvider(policy, fetcher as typeof fetch).decide(input, new AbortController().signal))
      .rejects.toMatchObject({ code: 'PROVIDER_HTTP_ERROR', phase: 'generateContent', httpStatus: status,
        failoverEligible, usage: undefined, retryAfterMs: 60_000 });
  });

  it('keeps generation network failures unknown and attaches their phase', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ totalTokens: 22 }), { status: 200 }))
      .mockRejectedValueOnce(new TypeError('connection reset'));

    await expect(new GeminiOperatorProvider(policy, fetcher as typeof fetch).decide(input, new AbortController().signal))
      .rejects.toMatchObject({ code: 'PROVIDER_NETWORK_ERROR', phase: 'generateContent', failoverEligible: false, usage: undefined });
  });

  it('keeps generation timeouts unknown and attaches their phase', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ totalTokens: 22 }), { status: 200 }))
      .mockRejectedValueOnce(new DOMException('request timed out', 'TimeoutError'));

    await expect(new GeminiOperatorProvider(policy, fetcher as typeof fetch).decide(input, new AbortController().signal))
      .rejects.toMatchObject({ code: 'PROVIDER_TIMEOUT', phase: 'generateContent', failoverEligible: false, usage: undefined });
  });

  describe('Multi-Model Failover & Multi-Project Routing', () => {
    const projectA = {
      projectId: 'project-a',
      displayName: 'Project A',
      apiKeyEnv: 'GEMINI_KEY_A',
      keyFingerprint: 'fingerprint-a',
      enabled: true,
      verified: true,
      authorized: true,
      freeTier: true,
      modelLimits: {
        'gemini-3.5-flash-lite': { rpm: 10, tpm: 100_000, rpd: 1000 },
        'gemini-3.1-flash-lite': { rpm: 8, tpm: 80_000, rpd: 800 },
        'gemini-3.8-flash': { rpm: 5, tpm: 50_000, rpd: 500 },
      },
    };
    const projectB = {
      projectId: 'project-b',
      displayName: 'Project B',
      apiKeyEnv: 'GEMINI_KEY_B',
      keyFingerprint: 'fingerprint-b',
      enabled: true,
      verified: true,
      authorized: true,
      freeTier: true,
      modelLimits: {
        'gemini-3.5-flash-lite': { rpm: 10, tpm: 100_000, rpd: 1000 },
        'gemini-3.1-flash-lite': { rpm: 8, tpm: 80_000, rpd: 800 },
        'gemini-3.8-flash': { rpm: 5, tpm: 50_000, rpd: 500 },
      },
    };
    const routePolicy = {
      ...policy,
      provider: { ...policy.provider, model: 'gemini-3.5-flash-lite' },
      geminiRoute: {
        enabled: true,
        chain: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'],
        projects: [projectA, projectB],
        fingerprint: 'route-fp',
        capabilities: { provider: 'gemini', enabled: true, chain: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'], projectCount: 2 },
      },
    } as unknown as OperatorPolicy;

    const keyResolver = (envVar: string) => {
      if (envVar === 'GEMINI_KEY_A') return 'secret-key-a';
      if (envVar === 'GEMINI_KEY_B') return 'secret-key-b';
      return undefined;
    };

    it.skipIf(process.env.RUN_OPERATOR_GEMINI_LIVE_FAILOVER_TEST !== 'true')(
      'fails over from an injected pre-inference primary error to the approved live backup with revision context within 15 seconds',
      async () => {
        await import('../../src/lib/load-env.js');
        const approvedPolicy = loadOperatorPolicy();
        const route = approvedPolicy.geminiRoute;
        const redisUrl = process.env.CACHE_REDIS_URL;
        if (!approvedPolicy.providerEnabled || approvedPolicy.provider.id !== 'gemini' || !route?.enabled
          || !route.projects.length || !redisUrl) {
          throw new Error('Opt-in live failover requires the existing approved Gemini route and Redis configuration.');
        }
        const project = route.projects[0]!;
        if (!project.enabled || !project.verified || !project.authorized || !project.freeTier || !process.env[project.apiKeyEnv]) {
          throw new Error('Opt-in live failover requires an existing authorized free-tier project key.');
        }

        await initCache(redisUrl);
        try {
          if (!getCacheClient()) throw new Error('Opt-in live failover requires the configured Redis quota store.');
          const [primary, backup] = route.chain;
          let primaryCountCalls = 0;
          let primaryGenerateCalls = 0;
          let backupCountCalls = 0;
          let backupGenerateCalls = 0;
          let backupProjection: any;
          const transport: typeof fetch = async (resource, init) => {
            const url = String(resource);
            if (url.includes(`/models/${primary}:countTokens`)) {
              primaryCountCalls++;
              return new Response('Synthetic pre-inference rejection fixture.', { status: 503 });
            }
            if (url.includes(`/models/${primary}:generateContent`)) {
              primaryGenerateCalls++;
              throw new Error('Primary inference must not be dispatched by this fixture.');
            }
            if (url.includes(`/models/${backup}:countTokens`)) {
              backupCountCalls++;
              const request = JSON.parse(String(init?.body));
              backupProjection = JSON.parse(request.generateContentRequest.contents[0].parts[0].text);
            }
            if (url.includes(`/models/${backup}:generateContent`)) backupGenerateCalls++;
            return fetch(resource, init);
          };
          const provider = new GeminiOperatorProvider(approvedPolicy, transport, name => process.env[name], undefined,
            new RedisGeminiQuotaStore(() => getCacheClient()));
          const liveInput = {
            reviewedGoal: 'Synthetic development fixture: revise a beginner SQL roadmap and explain its scope.',
            checkpoint: {
              observations: [{ name: 'read_skill', observation: { status: 'data', sourceRefs: ['ROADMAP:roadmap.sql'], data: {
                id: 'roadmap.sql', roadmapId: 'roadmap.sql', title: 'SQL',
                scope: { audience: 'beginners', inScope: ['relational queries', 'joins'], outOfScope: ['career claims'] },
              } } }],
              messages: [
                { role: 'assistant', text: 'The current preview is SQL foundations.' },
                { role: 'user', text: 'Why does it fit a beginner? Please rename it to Query Basics.' },
              ],
              currentProposal: { title: 'SQL foundations', skillRoadmapIds: ['roadmap.sql'] },
              skills: [{ roadmapId: 'roadmap.sql', title: 'SQL', scopeRead: true }],
            },
            toolSchemas: [], sourceRefs: ['ROADMAP:roadmap.sql'], policyVersion: approvedPolicy.version,
          };
          const startedAt = performance.now();
          const result = await provider.decide(liveInput, new AbortController().signal);

          expect(performance.now() - startedAt).toBeLessThanOrEqual(15_000);
          expect(result.model).toBe(backup);
          expect(result.failoverChain).toContain(`${primary}:503`);
          expect(operatorDecisionSchema.safeParse(result.decision).success).toBe(true);
          expect([primaryCountCalls, primaryGenerateCalls, backupCountCalls, backupGenerateCalls]).toEqual([1, 0, 1, 1]);
          expect(backupProjection.checkpoint.messages).toContainEqual({ role: 'user', text: 'Why does it fit a beginner? Please rename it to Query Basics.' });
          expect(backupProjection.checkpoint.currentProposal).toEqual({ title: 'SQL foundations', skillRoadmapIds: ['roadmap.sql'] });
          expect(backupProjection.checkpoint.observations[0].observation.data.scope).toMatchObject({ audience: 'beginners' });
        } finally {
          await closeCache();
        }
      },
      30_000,
    );

    it('cancels a stalled countTokens body and reports a pre-dispatch timeout', async () => {
      const singleModelPolicy = {
        ...routePolicy,
        geminiRoute: { ...routePolicy.geminiRoute, chain: ['gemini-3.5-flash-lite'] },
      } as unknown as OperatorPolicy;
      let markBodyRead!: () => void;
      let bodyController!: ReadableStreamDefaultController<Uint8Array>;
      const bodyReadStarted = new Promise<void>(resolve => { markBodyRead = resolve; });
      const cancel = vi.fn();
      const body = new ReadableStream<Uint8Array>({
        start(controller) { bodyController = controller; },
        pull() { setTimeout(markBodyRead, 0); },
        cancel,
      });
      const fetcher = vi.fn(async () => new Response(body, { status: 200 }));
      const quotaStore = {
        reserve: vi.fn().mockResolvedValue({ reserved: true }),
        recordCooldown: vi.fn().mockResolvedValue(undefined),
      };
      const provider = new GeminiOperatorProvider(singleModelPolicy, fetcher as typeof fetch, keyResolver, undefined, quotaStore as never);
      const controller = new AbortController();
      const attempt = provider.decide(input, controller.signal);
      await bodyReadStarted;
      controller.abort(new DOMException('Decision deadline exceeded', 'TimeoutError'));
      const outcome = await Promise.race([
        attempt.then(value => ({ kind: 'resolved' as const, value }), error => ({ kind: 'rejected' as const, error })),
        new Promise<{ kind: 'hung' }>(resolve => setTimeout(() => resolve({ kind: 'hung' }), 100)),
      ]);
      if (outcome.kind === 'hung') bodyController.error(new Error('cleanup stalled stream'));

      expect(outcome.kind).toBe('rejected');
      if (outcome.kind === 'rejected') {
        expect(outcome.error).toMatchObject({
          code: 'PROVIDER_TIMEOUT', phase: 'countTokens', notDispatched: true,
        });
      }
      expect(cancel).toHaveBeenCalledOnce();
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(fetcher.mock.calls[0]?.[0]).toContain(':countTokens');
      expect(quotaStore.reserve).not.toHaveBeenCalled();
    });

    it('cancels a stalled generateContent body as an ambiguous timeout without same-task fallback', async () => {
      let markBodyRead!: () => void;
      let bodyController!: ReadableStreamDefaultController<Uint8Array>;
      const bodyReadStarted = new Promise<void>(resolve => { markBodyRead = resolve; });
      const cancel = vi.fn();
      const body = new ReadableStream<Uint8Array>({
        start(controller) { bodyController = controller; },
        pull() { setTimeout(markBodyRead, 0); },
        cancel,
      });
      const fetcher = vi.fn(async (url: string) => {
        if (url.includes(':countTokens')) return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        if (url.includes('gemini-3.5-flash-lite:generateContent')) return new Response(body, { status: 200 });
        throw new Error(`Unexpected fallback URL: ${url}`);
      });
      const quotaStore = {
        reserve: vi.fn().mockResolvedValue({ reserved: true }),
        recordCooldown: vi.fn().mockResolvedValue(undefined),
      };
      const provider = new GeminiOperatorProvider(routePolicy, fetcher as typeof fetch, keyResolver, undefined, quotaStore as never);
      const controller = new AbortController();
      const attempt = provider.decide(input, controller.signal);
      await bodyReadStarted;
      controller.abort(new DOMException('Decision deadline exceeded', 'TimeoutError'));
      const outcome = await Promise.race([
        attempt.then(value => ({ kind: 'resolved' as const, value }), error => ({ kind: 'rejected' as const, error })),
        new Promise<{ kind: 'hung' }>(resolve => setTimeout(() => resolve({ kind: 'hung' }), 100)),
      ]);
      if (outcome.kind === 'hung') bodyController.error(new Error('cleanup stalled stream'));

      expect(outcome.kind).toBe('rejected');
      if (outcome.kind === 'rejected') {
        expect(outcome.error).toMatchObject({
          code: 'PROVIDER_TIMEOUT', phase: 'generateContent', notDispatched: false, failoverEligible: false,
        });
      }
      expect(cancel).toHaveBeenCalledOnce();
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(quotaStore.reserve).toHaveBeenCalledOnce();
      expect(quotaStore.recordCooldown).toHaveBeenCalledOnce();
      expect(provider.getModelStateForTest('project-a', 'gemini-3.5-flash-lite').minuteRequests).toBe(1);
    });

    it('normalizes a failed generateContent body as an ambiguous network error without fallback', async () => {
      const fetcher = vi.fn(async (url: string) => {
        if (url.includes(':countTokens')) return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        if (url.includes('gemini-3.5-flash-lite:generateContent')) {
          return new Response(new ReadableStream<Uint8Array>({
            start(controller) { controller.error(new TypeError('response stream failed')); },
          }), { status: 200 });
        }
        throw new Error(`Unexpected fallback URL: ${url}`);
      });
      const quotaStore = {
        reserve: vi.fn().mockResolvedValue({ reserved: true }),
        recordCooldown: vi.fn().mockResolvedValue(undefined),
      };
      const provider = new GeminiOperatorProvider(routePolicy, fetcher as typeof fetch, keyResolver, undefined, quotaStore as never);

      await expect(provider.decide(input, new AbortController().signal)).rejects.toMatchObject({
        code: 'PROVIDER_NETWORK_ERROR', phase: 'generateContent', notDispatched: false, failoverEligible: false,
      });
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
        expect.stringContaining('gemini-3.5-flash-lite:countTokens'),
        expect.stringContaining('gemini-3.5-flash-lite:generateContent'),
      ]);
      expect(quotaStore.reserve).toHaveBeenCalledOnce();
      expect(quotaStore.recordCooldown).toHaveBeenCalledOnce();
      expect(provider.getModelStateForTest('project-a', 'gemini-3.5-flash-lite').minuteRequests).toBe(1);
    });

    it('fails closed before generateContent when the injected persistent quota store is unavailable', async () => {
      const singleModelPolicy = {
        ...routePolicy,
        geminiRoute: { ...routePolicy.geminiRoute, chain: ['gemini-3.5-flash-lite'] },
      } as unknown as OperatorPolicy;
      const fetcher = vi.fn(async () => new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 }));
      const quotaStore = {
        reserve: vi.fn().mockRejectedValue(new Error('redis unavailable')),
        recordCooldown: vi.fn(),
      };
      const provider = new GeminiOperatorProvider(singleModelPolicy, fetcher as typeof fetch, keyResolver, undefined, quotaStore as never);

      await expect(provider.decide(input, new AbortController().signal)).rejects.toMatchObject({
        code: 'LOCAL_QUOTA_DENIED', notDispatched: true,
      });
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(fetcher.mock.calls[0]?.[0]).toContain(':countTokens');
      expect(quotaStore.reserve).toHaveBeenCalledWith(expect.objectContaining({
        projectId: 'project-a', model: 'gemini-3.5-flash-lite', countedInputTokens: 25,
        maxOutputTokens: 200, limits: projectA.modelLimits['gemini-3.5-flash-lite'],
      }));
    });

    it('aborts a stalled quota reservation on the existing decision signal before generation', async () => {
      const singleModelPolicy = {
        ...routePolicy,
        geminiRoute: { ...routePolicy.geminiRoute, chain: ['gemini-3.5-flash-lite'] },
      } as unknown as OperatorPolicy;
      const fetcher = vi.fn(async () => new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 }));
      const quotaStore = {
        reserve: vi.fn(() => new Promise(() => {})),
        recordCooldown: vi.fn(),
      };
      const provider = new GeminiOperatorProvider(singleModelPolicy, fetcher as typeof fetch, keyResolver, undefined, quotaStore as never);
      const controller = new AbortController();
      const abortTimer = setTimeout(() => controller.abort(new DOMException('Decision deadline exceeded', 'TimeoutError')), 25);

      try {
        await expect(provider.decide(input, controller.signal)).rejects.toMatchObject({
          code: 'PROVIDER_TIMEOUT', notDispatched: true,
        });
        expect(fetcher).toHaveBeenCalledTimes(1);
        expect(fetcher.mock.calls[0]?.[0]).toContain(':countTokens');
      } finally {
        clearTimeout(abortTimer);
      }
    });

    it('consumes a late Redis reservation rejection when abort occurs during store invocation', async () => {
      const singleModelPolicy = {
        ...routePolicy,
        geminiRoute: { ...routePolicy.geminiRoute, chain: ['gemini-3.5-flash-lite'] },
      } as unknown as OperatorPolicy;
      const fetcher = vi.fn(async () => new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 }));
      const controller = new AbortController();
      const delayedReservation = new Promise((_resolve, reject) => setTimeout(() => reject(new Error('late Redis rejection')), 25));
      const reservationCatch = vi.spyOn(delayedReservation, 'catch');
      const quotaStore = {
        reserve: vi.fn(() => {
          controller.abort();
          return delayedReservation;
        }),
        recordCooldown: vi.fn(),
      };
      const provider = new GeminiOperatorProvider(singleModelPolicy, fetcher as typeof fetch, keyResolver, undefined, quotaStore as never);
      const unhandled: unknown[] = [];
      const onUnhandled = (reason: unknown) => unhandled.push(reason);
      process.on('unhandledRejection', onUnhandled);

      try {
        await expect(provider.decide(input, controller.signal)).rejects.toMatchObject({
          code: 'PROVIDER_TIMEOUT', notDispatched: true,
        });
        await new Promise(resolve => setTimeout(resolve, 50));
        expect(unhandled).toEqual([]);
        expect(reservationCatch).toHaveBeenCalledOnce();
        expect(fetcher).toHaveBeenCalledTimes(1);
      } finally {
        void delayedReservation.catch(() => undefined);
        process.off('unhandledRejection', onUnhandled);
      }
    });

    it('does not cascade after the shared decision deadline expires while persisting cooldown', async () => {
      const twoModelPolicy = {
        ...routePolicy,
        geminiRoute: { ...routePolicy.geminiRoute, chain: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'] },
      } as unknown as OperatorPolicy;
      const fetcher = vi.fn(async (url: string) => url.includes(':countTokens')
        ? new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 })
        : new Response('Rate limited', { status: 429 }));
      const quotaStore = {
        reserve: vi.fn().mockResolvedValue({ reserved: true }),
        recordCooldown: vi.fn(() => new Promise(() => {})),
      };
      const provider = new GeminiOperatorProvider(twoModelPolicy, fetcher as typeof fetch, keyResolver, undefined, quotaStore as never);
      const controller = new AbortController();
      const abortTimer = setTimeout(() => controller.abort(new DOMException('Decision deadline exceeded', 'TimeoutError')), 25);

      try {
        await expect(provider.decide(input, controller.signal)).rejects.toMatchObject({
          code: 'PROVIDER_TIMEOUT', notDispatched: false,
        });
        expect(fetcher).toHaveBeenCalledTimes(2);
        expect(quotaStore.recordCooldown).toHaveBeenCalledOnce();
      } finally {
        clearTimeout(abortTimer);
      }
    });

    it('keeps a countTokens-only failure marked not-dispatched when cooldown persistence times out', async () => {
      const singleModelPolicy = {
        ...routePolicy,
        geminiRoute: { ...routePolicy.geminiRoute, chain: ['gemini-3.5-flash-lite'] },
      } as unknown as OperatorPolicy;
      const fetcher = vi.fn(async () => new Response('Provider unavailable', { status: 503 }));
      const quotaStore = {
        reserve: vi.fn(),
        recordCooldown: vi.fn(() => new Promise(() => {})),
      };
      const provider = new GeminiOperatorProvider(singleModelPolicy, fetcher as typeof fetch, keyResolver, undefined, quotaStore as never);
      const controller = new AbortController();
      const abortTimer = setTimeout(() => controller.abort(new DOMException('Decision deadline exceeded', 'TimeoutError')), 25);

      try {
        await expect(provider.decide(input, controller.signal)).rejects.toMatchObject({
          code: 'PROVIDER_TIMEOUT', notDispatched: true,
        });
        expect(fetcher).toHaveBeenCalledTimes(1);
        expect(quotaStore.reserve).not.toHaveBeenCalled();
        expect(quotaStore.recordCooldown).toHaveBeenCalledOnce();
      } finally {
        clearTimeout(abortTimer);
      }
    });

    const successResponses = (question: string) => [
      new Response(JSON.stringify({ totalTokens: 22 }), { status: 200 }),
      new Response(JSON.stringify({
        responseId: 'req_success',
        candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: {
          name: 'ask_user', args: { question },
        } }] } }],
        usageMetadata: { promptTokenCount: 20, toolUsePromptTokenCount: 2, candidatesTokenCount: 8, thoughtsTokenCount: 0, totalTokenCount: 30 },
      }), { status: 200 }),
    ];

    it('fails over from primary 3.5 (429) to backup 3.1 within the same task', async () => {
      const calls: string[] = [];
      const fetcher = vi.fn(async (url: string, init: RequestInit) => {
        calls.push(url);
        // gemini-3.5-flash-lite countTokens succeeds
        if (url.includes('gemini-3.5-flash-lite:countTokens')) {
          return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        }
        // gemini-3.5-flash-lite generateContent fails with 429
        if (url.includes('gemini-3.5-flash-lite:generateContent')) {
          return new Response('Quota exceeded', { status: 429, headers: { 'retry-after': '60' } });
        }
        // gemini-3.1-flash-lite countTokens succeeds
        if (url.includes('gemini-3.1-flash-lite:countTokens')) {
          return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        }
        // gemini-3.1-flash-lite generateContent succeeds
        if (url.includes('gemini-3.1-flash-lite:generateContent')) {
          expect(new Headers(init.headers).get('x-goog-api-key')).toBe('secret-key-a');
          return new Response(JSON.stringify({
            responseId: 'req_31',
            candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: {
              name: 'ask_user', args: { question: 'Answered by 3.1' },
            } }] } }],
            usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 8, totalTokenCount: 28 },
          }), { status: 200 });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const provider = new GeminiOperatorProvider(routePolicy, fetcher as typeof fetch, keyResolver);
      const result = await provider.decide(input, new AbortController().signal);

      expect(result.decision).toEqual({ kind: 'ask', question: 'Answered by 3.1' });
      expect(result.model).toBe('gemini-3.1-flash-lite');
      expect(result.projectId).toBe('project-a');
      expect(result.failoverChain).toEqual(['gemini-3.5-flash-lite:429']);
      expect(calls.some(url => url.includes('gemini-3.5-flash-lite'))).toBe(true);
      expect(calls.some(url => url.includes('gemini-3.1-flash-lite'))).toBe(true);
    });

    it('fails over from 3.5 (503) through 3.1 (429) to backup 3.8 within the same task', async () => {
      const fetcher = vi.fn(async (url: string) => {
        if (url.includes('gemini-3.5-flash-lite:countTokens')) return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        if (url.includes('gemini-3.5-flash-lite:generateContent')) return new Response('Unavailable', { status: 503 });
        if (url.includes('gemini-3.1-flash-lite:countTokens')) return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        if (url.includes('gemini-3.1-flash-lite:generateContent')) return new Response('Rate limited', { status: 429 });
        if (url.includes('gemini-3.8-flash:countTokens')) return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        if (url.includes('gemini-3.8-flash:generateContent')) {
          return new Response(JSON.stringify({
            responseId: 'req_38',
            candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: {
              name: 'ask_user', args: { question: 'Answered by 3.8' },
            } }] } }],
            usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 8, totalTokenCount: 28 },
          }), { status: 200 });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const provider = new GeminiOperatorProvider(routePolicy, fetcher as typeof fetch, keyResolver);
      const result = await provider.decide(input, new AbortController().signal);

      expect(result.decision).toEqual({ kind: 'ask', question: 'Answered by 3.8' });
      expect(result.model).toBe('gemini-3.8-flash');
      expect(result.projectId).toBe('project-a');
      expect(result.failoverChain).toEqual(['gemini-3.5-flash-lite:503', 'gemini-3.1-flash-lite:429']);
    });

    it('throws terminal 429 when all 3 models in the chain exhaust quota', async () => {
      const fetcher = vi.fn(async (url: string) => {
        if (url.includes(':countTokens')) return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        return new Response('Quota exhausted', { status: 429 });
      });

      const singleProjectPolicy = {
        ...routePolicy,
        geminiRoute: { ...routePolicy.geminiRoute, projects: [projectA] },
      } as unknown as OperatorPolicy;
      const provider = new GeminiOperatorProvider(singleProjectPolicy, fetcher as typeof fetch, keyResolver);

      await expect(provider.decide(input, new AbortController().signal)).rejects.toMatchObject({
        code: 'PROVIDER_HTTP_ERROR',
        httpStatus: 429,
        failoverEligible: true,
      });
    });

    it('does not failover on non-eligible HTTP 400 bad request error', async () => {
      const fetcher = vi.fn(async (url: string) => {
        if (url.includes(':countTokens')) return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        if (url.includes('gemini-3.5-flash-lite:generateContent')) return new Response('Bad request', { status: 400 });
        throw new Error(`Unexpected failover call: ${url}`);
      });

      const provider = new GeminiOperatorProvider(routePolicy, fetcher as typeof fetch, keyResolver);

      await expect(provider.decide(input, new AbortController().signal)).rejects.toMatchObject({
        code: 'PROVIDER_HTTP_ERROR',
        httpStatus: 400,
        failoverEligible: false,
      });
      expect(fetcher).toHaveBeenCalledTimes(2); // Only 3.5 countTokens and generateContent
    });

    it('remembers model cooldowns across decision turns and skips exhausted models', async () => {
      let turn = 1;
      const fetcher = vi.fn(async (url: string) => {
        if (url.includes(':countTokens')) return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        if (turn === 1) {
          if (url.includes('gemini-3.5-flash-lite')) return new Response('Rate limited', { status: 429, headers: { 'retry-after': '60' } });
          if (url.includes('gemini-3.1-flash-lite')) {
            return new Response(JSON.stringify({
              candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: {
                name: 'ask_user', args: { question: 'Turn 1' },
              } }] } }],
              usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 8, totalTokenCount: 28 },
            }), { status: 200 });
          }
        }
        if (turn === 2) {
          // On turn 2, 3.5 should be skipped automatically because it is in cooldown!
          if (url.includes('gemini-3.5-flash-lite')) throw new Error('gemini-3.5 should have been skipped due to cooldown!');
          if (url.includes('gemini-3.1-flash-lite')) {
            return new Response(JSON.stringify({
              candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: {
                name: 'ask_user', args: { question: 'Turn 2' },
              } }] } }],
              usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 8, totalTokenCount: 28 },
            }), { status: 200 });
          }
        }
        throw new Error(`Unexpected URL on turn ${turn}: ${url}`);
      });

      const provider = new GeminiOperatorProvider(routePolicy, fetcher as typeof fetch, keyResolver);
      // Turn 1
      const res1 = await provider.decide(input, new AbortController().signal);
      expect(res1.model).toBe('gemini-3.1-flash-lite');
      expect(res1.failoverChain).toEqual(['gemini-3.5-flash-lite:429']);

      // Turn 2
      turn = 2;
      const res2 = await provider.decide(input, new AbortController().signal);
      expect(res2.model).toBe('gemini-3.1-flash-lite');
      expect(res2.failoverChain).toEqual(['gemini-3.5-flash-lite:COOLDOWN']);
    });

    it.each([
      ['timeout', () => new DOMException('request timed out', 'TimeoutError'), 'PROVIDER_TIMEOUT'],
      ['network failure', () => new TypeError('connection reset'), 'PROVIDER_NETWORK_ERROR'],
    ] as const)('cools an ambiguously dispatched primary after a generateContent %s for the next task', async (_kind, makeError, expectedCode) => {
      const calls: string[] = [];
      let firstTask = true;
      const fetcher = vi.fn(async (url: string) => {
        calls.push(url);
        if (url.includes('gemini-3.5-flash-lite:countTokens')) {
          return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        }
        if (url.includes('gemini-3.5-flash-lite:generateContent')) {
          if (firstTask) throw makeError();
          throw new Error('primary should have been cooled before the next task');
        }
        if (url.includes('gemini-3.1-flash-lite:countTokens')) {
          return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        }
        if (url.includes('gemini-3.1-flash-lite:generateContent')) {
          return new Response(JSON.stringify({
            candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: {
              name: 'ask_user', args: { question: 'Answered by 3.1' },
            } }] } }],
            usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 8, totalTokenCount: 28 },
          }), { status: 200 });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });
      const quotaStore = {
        reserve: vi.fn().mockResolvedValue({ reserved: true }),
        recordCooldown: vi.fn().mockRejectedValue(new Error('Redis cooldown write failed')),
      };
      const provider = new GeminiOperatorProvider(routePolicy, fetcher as typeof fetch, keyResolver, undefined, quotaStore as never);

      await expect(provider.decide(input, new AbortController().signal)).rejects.toMatchObject({
        code: expectedCode, phase: 'generateContent', notDispatched: false, failoverEligible: false,
      });
      expect(calls).toEqual([
        expect.stringContaining('gemini-3.5-flash-lite:countTokens'),
        expect.stringContaining('gemini-3.5-flash-lite:generateContent'),
      ]);
      expect(quotaStore.recordCooldown).toHaveBeenCalledWith(
        'project-a', 'gemini-3.5-flash-lite', expect.any(Number), 300_000,
      );

      firstTask = false;
      const nextTask = await provider.decide(input, new AbortController().signal);

      expect(nextTask.model).toBe('gemini-3.1-flash-lite');
      expect(nextTask.failoverChain).toEqual(['gemini-3.5-flash-lite:COOLDOWN']);
      expect(calls.slice(2)).toEqual([
        expect.stringContaining('gemini-3.1-flash-lite:countTokens'),
        expect.stringContaining('gemini-3.1-flash-lite:generateContent'),
      ]);
    });

    it('does not cool a healthy route when the caller cancels generation', async () => {
      const calls: string[] = [];
      let firstTask = true;
      let signalGenerateStarted!: () => void;
      const generateStarted = new Promise<void>(resolve => { signalGenerateStarted = resolve; });
      const fetcher = vi.fn(async (url: string, init: RequestInit) => {
        calls.push(url);
        if (url.includes('gemini-3.5-flash-lite:countTokens')) {
          return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        }
        if (url.includes('gemini-3.5-flash-lite:generateContent')) {
          if (firstTask) {
            signalGenerateStarted();
            const requestSignal = init.signal as AbortSignal;
            return await new Promise<Response>((_resolve, reject) => {
              requestSignal.addEventListener('abort', () => reject(requestSignal.reason), { once: true });
            });
          }
          return new Response(JSON.stringify({
            candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: {
              name: 'ask_user', args: { question: 'Primary remains healthy' },
            } }] } }],
            usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 8, totalTokenCount: 28 },
          }), { status: 200 });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });
      const quotaStore = {
        reserve: vi.fn().mockResolvedValue({ reserved: true }),
        recordCooldown: vi.fn().mockResolvedValue(undefined),
      };
      const provider = new GeminiOperatorProvider(routePolicy, fetcher as typeof fetch, keyResolver, undefined, quotaStore as never);
      const controller = new AbortController();
      const canceledTask = provider.decide(input, controller.signal);
      await generateStarted;
      controller.abort();

      await expect(canceledTask).rejects.toMatchObject({
        code: 'PROVIDER_TIMEOUT', phase: 'generateContent', notDispatched: false, failoverEligible: false,
      });
      expect(quotaStore.recordCooldown).not.toHaveBeenCalled();

      firstTask = false;
      const nextTask = await provider.decide(input, new AbortController().signal);

      expect(nextTask.model).toBe('gemini-3.5-flash-lite');
      expect(calls.filter(url => url.includes('gemini-3.5-flash-lite:generateContent'))).toHaveLength(2);
      expect(calls.some(url => url.includes('gemini-3.1-flash-lite'))).toBe(false);
    });

    it('respects task project affinity from checkpoint and routes to specified project', async () => {
      const fetcher = vi.fn(async (url: string, init: RequestInit) => {
        expect(new Headers(init.headers).get('x-goog-api-key')).toBe('secret-key-b');
        if (url.includes(':countTokens')) return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        return new Response(JSON.stringify({
          candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: {
            name: 'ask_user', args: { question: 'Project B response' },
          } }] } }],
          usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 8, totalTokenCount: 28 },
        }), { status: 200 });
      });

      const provider = new GeminiOperatorProvider(routePolicy, fetcher as typeof fetch, keyResolver);
      const inputWithProjectB = {
        ...input,
        checkpoint: { ...input.checkpoint, projectId: 'project-b' },
      };

      const result = await provider.decide(inputWithProjectB, new AbortController().signal);
      expect(result.projectId).toBe('project-b');
      expect(result.decision).toEqual({ kind: 'ask', question: 'Project B response' });
    });

    it('routes task to Project B when Project A models have all exhausted their daily quota (RPD)', async () => {
      const provider = new GeminiOperatorProvider(routePolicy, vi.fn() as typeof fetch, keyResolver);

      // Simulate Project A reaching RPD on all 3 models
      const chain = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'] as const;
      for (const model of chain) {
        const state = provider.getModelStateForTest('project-a', model);
        state.dayRequests = projectA.modelLimits[model].rpd;
      }

      const fetcher = vi.fn(async (url: string, init: RequestInit) => {
        expect(new Headers(init.headers).get('x-goog-api-key')).toBe('secret-key-b');
        if (url.includes(':countTokens')) return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        return new Response(JSON.stringify({
          candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: {
            name: 'ask_user', args: { question: 'Routed to Project B' },
          } }] } }],
          usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 8, totalTokenCount: 28 },
        }), { status: 200 });
      });

      const activeProvider = new GeminiOperatorProvider(routePolicy, fetcher as typeof fetch, keyResolver);
      for (const model of chain) {
        const state = activeProvider.getModelStateForTest('project-a', model);
        state.dayRequests = projectA.modelLimits[model].rpd;
      }

      const result = await activeProvider.decide(input, new AbortController().signal);
      expect(result.projectId).toBe('project-b');
      expect(result.model).toBe('gemini-3.5-flash-lite');
      expect(result.decision).toEqual({ kind: 'ask', question: 'Routed to Project B' });
    });

    it('denies_generation_over_project_model_tpm: denies generation when counted tokens exceed model tpm', async () => {
      const tightTpmPolicy = {
        ...routePolicy,
        provider: {
          ...routePolicy.provider,
          maxInputTokens: 1000,
        },
        geminiRoute: {
          ...routePolicy.geminiRoute,
          chain: ['gemini-3.5-flash-lite'],
          projects: [{
            ...projectA,
            modelLimits: {
              'gemini-3.5-flash-lite': { rpm: 15, tpm: 100, rpd: 1500 },
            },
          }],
        },
      } as unknown as OperatorPolicy;

      let generationCalled = false;
      const fetcher = vi.fn(async (url: string) => {
        if (url.includes(':countTokens')) {
          // Counted tokens is 150, which exceeds TPM limit of 100
          return new Response(JSON.stringify({ totalTokens: 150 }), { status: 200 });
        }
        if (url.includes(':generateContent')) {
          generationCalled = true;
          return new Response('{}', { status: 200 });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const provider = new GeminiOperatorProvider(tightTpmPolicy, fetcher as typeof fetch, keyResolver);
      await expect(provider.decide(input, new AbortController().signal)).rejects.toMatchObject({
        code: 'LOCAL_QUOTA_DENIED',
        notDispatched: true,
      });
      expect(generationCalled).toBe(false);
    });

    it('reserves_last_capacity_once_across_two_slots: prevents concurrent calls from exceeding RPM ceiling', async () => {
      const tightRpmPolicy = {
        ...routePolicy,
        geminiRoute: {
          ...routePolicy.geminiRoute,
          chain: ['gemini-3.5-flash-lite'],
          projects: [{
            ...projectA,
            modelLimits: {
              'gemini-3.5-flash-lite': { rpm: 1, tpm: 100_000, rpd: 1500 },
            },
          }],
        },
      } as unknown as OperatorPolicy;

      let slot1Resolve: (value: Response) => void;
      const slot1Gate = new Promise<Response>((resolve) => { slot1Resolve = resolve; });
      let generationCount = 0;

      const fetcher = vi.fn(async (url: string) => {
        if (url.includes(':countTokens')) {
          return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        }
        if (url.includes(':generateContent')) {
          generationCount++;
          if (generationCount === 1) {
            return await slot1Gate;
          }
          return new Response(JSON.stringify({
            candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: { name: 'ask_user', args: { question: 'Slot 2' } } }] } }],
            usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 8, totalTokenCount: 28 },
          }), { status: 200 });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const provider = new GeminiOperatorProvider(tightRpmPolicy, fetcher as typeof fetch, keyResolver);
      const promise1 = provider.decide(input, new AbortController().signal);

      // Wait a tick for slot 1 to complete countTokens and reserve capacity
      await new Promise((r) => setTimeout(r, 20));

      // Slot 2 enters while slot 1 is still in generateContent
      const promise2 = provider.decide(input, new AbortController().signal);

      // Slot 2 must be rejected with LOCAL_QUOTA_DENIED without dispatching generation
      await expect(promise2).rejects.toMatchObject({
        code: 'LOCAL_QUOTA_DENIED',
        notDispatched: true,
      });

      // Release slot 1
      slot1Resolve!(new Response(JSON.stringify({
        candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: { name: 'ask_user', args: { question: 'Slot 1' } } }] } }],
        usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 8, totalTokenCount: 28 },
      }), { status: 200 }));

      const res1 = await promise1;
      expect(res1.decision).toEqual({ kind: 'ask', question: 'Slot 1' });
      expect(generationCount).toBe(1);
    });

    it('RPD day boundary follows America/Los_Angeles Pacific midnight, not UTC midnight', () => {
      // 2026-10-23T05:00:00.000Z is 2026-10-22 22:00:00 in PDT (UTC-7)
      const beforePacificMidnight = new Date('2026-10-23T05:00:00.000Z').getTime();
      expect(getPacificDayString(beforePacificMidnight)).toBe('2026-10-22');

      // 2026-10-23T06:59:59.000Z is 2026-10-22 23:59:59 in PDT (UTC-7)
      const rightBeforePacificMidnight = new Date('2026-10-23T06:59:59.000Z').getTime();
      expect(getPacificDayString(rightBeforePacificMidnight)).toBe('2026-10-22');

      // 2026-10-23T07:00:00.000Z is 2026-10-23 00:00:00 in PDT (UTC-7)
      const afterPacificMidnight = new Date('2026-10-23T07:00:00.000Z').getTime();
      expect(getPacificDayString(afterPacificMidnight)).toBe('2026-10-23');

      // UTC midnight (2026-10-23T00:00:00.000Z) is 2026-10-22 17:00:00 in PDT
      const utcMidnight = new Date('2026-10-23T00:00:00.000Z').getTime();
      expect(getPacificDayString(utcMidnight)).toBe('2026-10-22');
    });

    it('recreate provider/restart retains used quota across instances', async () => {
      const fetcher = vi.fn(async (url: string) => {
        if (url.includes(':countTokens')) return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        return new Response(JSON.stringify({
          candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: { name: 'ask_user', args: { question: 'First run' } } }] } }],
          usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 8, totalTokenCount: 28 },
        }), { status: 200 });
      });

      const provider1 = new GeminiOperatorProvider(routePolicy, fetcher as typeof fetch, keyResolver);
      await provider1.decide(input, new AbortController().signal);

      // Recreate provider with same policy and key resolver
      const provider2 = new GeminiOperatorProvider(routePolicy, fetcher as typeof fetch, keyResolver);
      const state = provider2.getModelStateForTest('project-a', 'gemini-3.5-flash-lite');
      expect(state.minuteRequests).toBe(1);
      expect(state.dayRequests).toBe(1);
      expect(state.minuteTokens).toBe(28);
    });

    it('ambiguous dispatch retains conservative allowance and does not refund as NOT_DISPATCHED', async () => {
      const fetcher = vi.fn(async (url: string) => {
        if (url.includes(':countTokens')) return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        if (url.includes(':generateContent')) {
          // Network failure after dispatch
          throw new TypeError('Failed to fetch');
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const provider = new GeminiOperatorProvider(routePolicy, fetcher as typeof fetch, keyResolver);
      await expect(provider.decide(input, new AbortController().signal)).rejects.toMatchObject({
        code: 'PROVIDER_NETWORK_ERROR',
        notDispatched: false,
      });

      const state = provider.getModelStateForTest('project-a', 'gemini-3.5-flash-lite');
      expect(state.pendingRequests).toBe(0);
      expect(state.minuteRequests).toBe(1);
      expect(state.dayRequests).toBe(1);
      // Retains conservative allowance: countedTokens (25) + maxOutputTokens (200) = 225
      expect(state.minuteTokens).toBe(225);
    });

    it('cascades from Project A (all models 429) to Project B within the same decide() call', async () => {
      const calls: string[] = [];
      const fetcher = vi.fn(async (url: string, init: RequestInit) => {
        calls.push(url);
        const key = new Headers(init.headers).get('x-goog-api-key');
        if (url.includes(':countTokens')) return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        if (key === 'secret-key-a') {
          // All models on Project A fail with 429
          return new Response('Rate limited on Project A', { status: 429 });
        }
        if (key === 'secret-key-b') {
          // Project B succeeds on primary model
          return new Response(JSON.stringify({
            candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: {
              name: 'ask_user', args: { question: 'Handled by Project B' },
            } }] } }],
            usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 8, totalTokenCount: 28 },
          }), { status: 200 });
        }
        throw new Error(`Unexpected key: ${key}`);
      });

      const provider = new GeminiOperatorProvider(routePolicy, fetcher as typeof fetch, keyResolver);
      const result = await provider.decide(input, new AbortController().signal);

      expect(result.projectId).toBe('project-b');
      expect(result.model).toBe('gemini-3.5-flash-lite');
      expect(result.decision).toEqual({ kind: 'ask', question: 'Handled by Project B' });
      expect(result.failoverChain).toEqual([
        'gemini-3.5-flash-lite:429',
        'gemini-3.1-flash-lite:429',
        'gemini-3.8-flash:429',
      ]);
      expect(calls.filter((c) => c.includes('generateContent'))).toHaveLength(4); // 3 on A + 1 on B
    });

    it('non-failover-eligible errors (HTTP 400) do NOT cascade to Project B', async () => {
      const fetcher = vi.fn(async (url: string, init: RequestInit) => {
        const key = new Headers(init.headers).get('x-goog-api-key');
        if (url.includes(':countTokens')) return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        if (key === 'secret-key-a') {
          return new Response('Bad request', { status: 400 });
        }
        throw new Error('Project B should not have been called for HTTP 400!');
      });

      const provider = new GeminiOperatorProvider(routePolicy, fetcher as typeof fetch, keyResolver);
      await expect(provider.decide(input, new AbortController().signal)).rejects.toMatchObject({
        code: 'PROVIDER_HTTP_ERROR',
        httpStatus: 400,
        failoverEligible: false,
      });
      expect(fetcher).toHaveBeenCalledTimes(2); // Only countTokens and generateContent for 3.5 on Project A
    });

    it('enforces deadline across countTokens, generation and failover hops without fresh 15s', async () => {
      let hopCount = 0;
      const fetcher = vi.fn(async (url: string, init: RequestInit) => {
        const signal = init.signal as AbortSignal;
        if (url.includes(':countTokens')) {
          return new Response(JSON.stringify({ totalTokens: 25 }), { status: 200 });
        }
        hopCount++;
        await new Promise((resolve) => setTimeout(resolve, 40));
        if (signal.aborted) {
          throw new DOMException('The operation was aborted.', 'TimeoutError');
        }
        return new Response('Rate limited', { status: 429 });
      });

      const provider = new GeminiOperatorProvider(routePolicy, fetcher as typeof fetch, keyResolver);
      const deadlineSignal = AbortSignal.timeout(70);
      await expect(provider.decide(input, deadlineSignal)).rejects.toMatchObject({
        code: 'PROVIDER_TIMEOUT',
      });
      expect(hopCount).toBeLessThanOrEqual(2);
    });

  it('uses the agreed 15 second default deadline when the caller does not set one', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(new AbortController().signal);
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ totalTokens: 22 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: { name: 'stop_operator', args: { reason: 'OUTSIDE_SCOPE' } } }] } }],
        usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 3, thoughtsTokenCount: 0, totalTokenCount: 23 },
      }), { status: 200 }));
    try {
      await new GeminiOperatorProvider(policy, fetcher as typeof fetch).decide(input, new AbortController().signal);
      expect(timeout).toHaveBeenCalledWith(15_000);
    } finally {
      timeout.mockRestore();
    }
  });
});
});
