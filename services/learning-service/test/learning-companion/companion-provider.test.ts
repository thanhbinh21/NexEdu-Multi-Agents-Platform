import { describe, expect, it, vi } from 'vitest';
import {
  companionGenerationInputSchema,
  type CompanionDraftAnswer,
  type CompanionGenerationInput,
} from '@lms/types';
import { CompanionProvider } from '../../src/agent-owner/learning-companion/companion-provider.js';
import { GeminiOperatorProvider } from '../../src/agent-owner/learning-operator/gemini-operator-provider.js';

const passage = {
  refId: '11111111-1111-4111-8111-111111111111',
  target: { kind: 'ITEM' as const, itemId: 'sql-joins' },
  locator: 'coreIdea:join-relations',
  text: 'A join combines rows from related tables using a matching condition.',
  contentHash: 'a'.repeat(64),
  retrievedAt: '2026-10-24T00:00:00.000Z',
  sourceIds: ['sql-core'],
  access: 'PUBLIC' as const,
  providerUseEligible: true as const,
};

const input: CompanionGenerationInput = companionGenerationInputSchema.parse({
  approvedProfile: { id: 'technology-learning', version: 'profile-v1' },
  query: 'What does a join do?',
  messages: [{ role: 'user', text: 'What does a join do?' }],
  passages: [passage],
  retrievalReason: 'MATCH',
});

const answer: CompanionDraftAnswer = {
  blocks: [{ text: 'A join combines related rows from tables.', evidence: 'GROUNDED', citationRefs: [passage.refId] }],
  groundingStatus: 'GROUNDED',
};

const approvedGemini = {
  mode: 'gemini' as const,
  nodeEnv: 'development',
  enabled: true,
  operationApproved: true,
  maxProtocolBytes: 48_000,
};

function geminiConfig() {
  return {
    enabled: true,
    profileVersion: 'profile-v1',
    apiKey: 'fixture-key',
    maxInputTokens: 12_000,
    maxProtocolBytes: 16_384,
    maxOutputTokens: 3_000,
    route: {
      enabled: true,
      chain: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'],
      projects: [{
        projectId: 'companion-project', apiKeyEnv: 'COMPANION_GEMINI_KEY', keyFingerprint: 'fixture',
        enabled: true, verified: true, authorized: true, freeTier: true,
        modelLimits: {
          'gemini-3.5-flash-lite': { rpm: 10, tpm: 20_000, rpd: 100 },
          'gemini-3.1-flash-lite': { rpm: 10, tpm: 20_000, rpd: 100 },
          'gemini-3.8-flash': { rpm: 10, tpm: 20_000, rpd: 100 },
        },
      }],
      fingerprint: 'fixture', capabilities: { provider: 'gemini', enabled: true,
        chain: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'], projectCount: 1 },
    },
  };
}

function quotaStore() {
  return { reserve: vi.fn(async () => ({ reserved: true as const })), recordCooldown: vi.fn(async () => undefined) };
}

function geminiSuccess(answerValue: CompanionDraftAnswer) {
  return new Response(JSON.stringify({
    responseId: 'companion_fixture_request',
    candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: { name: 'answer_learning', args: answerValue } }] } }],
    usageMetadata: { promptTokenCount: 80, candidatesTokenCount: 20, thoughtsTokenCount: 0, totalTokenCount: 100 },
  }), { status: 200 });
}

describe('CompanionProvider', () => {
  it('provides an explicitly authored Java preview without a Gemini dispatch or invented citations', async () => {
    const generator = { generateFunctionCall: vi.fn() };
    const result = await new CompanionProvider({ mode: 'scripted', nodeEnv: 'development', scriptModeApproved: true }, generator)
      .generateCompanionAnswer({ ...input, query: 'Java là gì?', passages: [], retrievalReason: 'NO_MATCH' }, new AbortController().signal);
    expect(result.answer.blocks[0]?.text).toContain('JVM');
    expect(result.answer.blocks[0]?.text).toContain('bản minh họa');
    expect(result.answer.blocks[0]?.citationRefs).toEqual([]);
    expect(result.dispatch.state).toBe('NOT_SENT');
    expect(generator.generateFunctionCall).not.toHaveBeenCalled();
  });
  it('defaults to off and rejects without Companion approval', async () => {
    await expect(new CompanionProvider().generateCompanionAnswer(input, new AbortController().signal))
      .rejects.toMatchObject({ code: 'PROVIDER_DISABLED', notDispatched: true });
  });

  it('marks invalid input as proven pre-dispatch and never invokes Gemini', async () => {
    const generator = { generateFunctionCall: vi.fn() };
    const oversized = { ...input, query: 'x'.repeat(4_001) } as CompanionGenerationInput;

    await expect(new CompanionProvider(approvedGemini, generator as any)
      .generateCompanionAnswer(oversized, new AbortController().signal))
      .rejects.toMatchObject({ code: 'INPUT_TOO_LARGE', notDispatched: true });
    expect(generator.generateFunctionCall).not.toHaveBeenCalled();
  });

  it('uses the approved provider protocol cap independently from the browser body cap', async () => {
    const calls: any[] = [];
    const generalAnswer: CompanionDraftAnswer = {
      blocks: [{ text: 'A join combines related rows.', evidence: 'GENERAL', citationRefs: [] }],
      groundingStatus: 'GENERAL',
    };
    const messages = Array.from({ length: 6 }, (_, index) => ({
      role: index % 2 ? 'assistant' as const : 'user' as const,
      text: `Earlier message ${index}: ${'sample '.repeat(400)}`,
    }));
    const largeInput = companionGenerationInputSchema.parse({ ...input, messages });
    const fetcher = vi.fn(async (_resource: string, init?: RequestInit) => {
      const body = String(init?.body ?? '');
      calls.push(body);
      if (calls.length === 1) return new Response(JSON.stringify({ totalTokens: 2_000 }), { status: 200 });
      return geminiSuccess(generalAnswer);
    });
    const quota = quotaStore();
    const transport = new GeminiOperatorProvider({ ...geminiConfig(), maxProtocolBytes: 48_000 } as any,
      fetcher as typeof fetch, () => 'fixture-key', new Map(), quota as any);

    const result = await new CompanionProvider({ ...approvedGemini, maxProtocolBytes: 48_000 } as any, transport)
      .generateCompanionAnswer(largeInput, new AbortController().signal);

    expect(result.answer).toEqual(generalAnswer);
    expect(Buffer.byteLength(calls[0]!, 'utf8')).toBeGreaterThan(16_384);
    expect(Buffer.byteLength(calls[0]!, 'utf8')).toBeLessThanOrEqual(48_000);
    expect(calls).toHaveLength(2);
  });

  it('sends the same image bytes to count and generate under the explicit image protocol cap', async () => {
    const requests: any[] = [];
    const imageBytes = Buffer.alloc(50_000, 0x61);
    const imagePart = { mimeType: 'image/png', dataBase64: imageBytes.toString('base64') };
    const fetcher = vi.fn(async (_resource: string, init?: RequestInit) => {
      const body = String(init?.body ?? '');
      requests.push(JSON.parse(body));
      return requests.length === 1
        ? new Response(JSON.stringify({ totalTokens: 100 }), { status: 200 })
        : geminiSuccess({ blocks: [{ text: 'I can see a code screenshot.', evidence: 'GENERAL', citationRefs: [] }], groundingStatus: 'GENERAL' });
    });
    const quota = quotaStore();
    const imageProtocolBytes = 128_000;
    const transport = new GeminiOperatorProvider({ ...geminiConfig(), maxProtocolBytes: imageProtocolBytes } as any,
      fetcher as typeof fetch, () => 'fixture-key', new Map(), quota as any);
    const provider = new CompanionProvider({ ...approvedGemini, maxProtocolBytes: 48_000,
      maxImageProtocolBytes: imageProtocolBytes } as any, transport);

    await provider.generateCompanionAnswer(input, new AbortController().signal, imagePart);

    expect(requests).toHaveLength(2);
    expect(JSON.stringify(requests[0])).toContain(imagePart.dataBase64);
    expect(JSON.stringify(requests[1])).toContain(imagePart.dataBase64);
    expect(Buffer.byteLength(JSON.stringify(requests[0]), 'utf8')).toBeGreaterThan(48_000);
    expect(Buffer.byteLength(JSON.stringify(requests[0]), 'utf8')).toBeLessThan(imageProtocolBytes);
  });

  it('prunes oldest history first while preserving the current query and all eligible evidence', async () => {
    const calls: any[] = [];
    const generalAnswer: CompanionDraftAnswer = {
      blocks: [{ text: 'A join combines related rows.', evidence: 'GENERAL', citationRefs: [] }],
      groundingStatus: 'GENERAL',
    };
    const history = Array.from({ length: 16 }, (_, index) => ({
      role: index % 2 ? 'assistant' as const : 'user' as const,
      text: `Earlier message ${index}: ${'sample '.repeat(350)}`,
    }));
    const currentQuery = 'Explain a SQL join compared with a subquery.';
    const oversizedHistory = companionGenerationInputSchema.parse({
      ...input,
      query: currentQuery,
      messages: history,
    });
    const generator = {
      generateFunctionCall: vi.fn(async (request: any) => {
        calls.push(request);
        return {
          functionCall: { name: 'answer_learning', args: generalAnswer },
          usage: { inputTokens: 78, outputTokens: 22 },
          model: 'gemini-3.5-flash-lite',
        };
      }),
    };

    const result = await new CompanionProvider({ ...approvedGemini, maxProtocolBytes: 48_000 } as any, generator as any)
      .generateCompanionAnswer(oversizedHistory, new AbortController().signal);

    expect(calls[0]!.prompt.query).toBe(currentQuery);
    expect(calls[0]!.prompt.passages).toEqual([{ refId: passage.refId, locator: passage.locator, text: passage.text }]);
    expect(calls[0]!.prompt.messages.length).toBeLessThan(history.length);
    expect(calls[0]!.prompt.messages).toEqual(history.slice(-calls[0]!.prompt.messages.length));
    expect(result.answer).toEqual(generalAnswer);
    expect(result.truncated).toBe(true);
  });

  it('asks in the learner language, gives useful technology explanations, and never claims code was run', async () => {
    const generator = {
      generateFunctionCall: vi.fn(async () => ({
        functionCall: { name: 'answer_learning', args: {
          blocks: [{ text: 'A join combines related rows.', evidence: 'GENERAL', citationRefs: [] }],
          groundingStatus: 'GENERAL',
        } },
        usage: { inputTokens: 78, outputTokens: 22 },
        model: 'gemini-3.5-flash-lite',
      })),
    };

    await new CompanionProvider(approvedGemini, generator as any)
      .generateCompanionAnswer(input, new AbortController().signal);

    const prompt = generator.generateFunctionCall.mock.calls[0]?.[0].systemPrompt as string;
    expect(prompt).toMatch(/tiếng Việt/i);
    expect(prompt).toMatch(/so sánh/i);
    expect(prompt).toMatch(/câu hỏi tiếp theo/i);
    expect(prompt).toMatch(/không.*(?:chạy|thực thi).*code/i);
    expect(prompt).toMatch(/xuống dòng.*thật/i);
    expect(prompt).toMatch(/không.*dấu gạch chéo.*n/i);
    expect(prompt).toMatch(/trong code.*escape/i);
    expect(prompt).toMatch(/ôn tập.*hỏi từng câu.*đợi người học/i);
    expect(prompt).toMatch(/không chấm điểm.*bằng chứng học tập chính thức/i);
    expect(prompt).toMatch(/câu hỏi mơ hồ.*hỏi lại/i);
    expect(prompt).toMatch(/đổi chủ đề.*dừng nhịp/i);
  });

  it('maps one read-only Gemini function and validates answer refs against the supplied passages', async () => {
    const calls: any[] = [];
    const generator = {
      generateFunctionCall: vi.fn(async (request: any) => {
        calls.push(request);
        return {
          functionCall: { name: 'answer_learning', args: answer },
          usage: { inputTokens: 78, outputTokens: 22 },
          providerRequestId: 'fixture-request',
          model: 'gemini-3.5-flash-lite',
          projectId: 'fixture-project',
        };
      }),
    };

    const result = await new CompanionProvider(approvedGemini, generator as any)
      .generateCompanionAnswer(input, new AbortController().signal);

    expect(result).toEqual({
      answer,
      actionDecision: { kind: 'CHAT' },
      usage: { inputTokens: 78, outputTokens: 22 },
      dispatch: { provider: 'gemini', model: 'gemini-3.5-flash-lite', state: 'SENT' },
    });
    expect(calls[0].declarations.map((declaration: { name: string }) => declaration.name)).toEqual(['answer_learning']);
    expect(calls[0].allowedFunctionNames).toEqual(['answer_learning']);
    expect(calls[0].prompt).toEqual({
      approvedProfile: input.approvedProfile,
      query: input.query,
      retrievalReason: 'MATCH',
      messages: input.messages,
      passages: [{ refId: passage.refId, locator: passage.locator, text: passage.text }],
    });
    expect(JSON.stringify(calls[0].prompt)).not.toMatch(/itemId|contentHash|sourceIds|access|providerUseEligible|href|title/);
    expect(calls[0].systemPrompt).toMatch(/read.only/i);
    expect(calls[0].systemPrompt).toMatch(/follow-up/i);
    expect(calls[0].systemPrompt).toMatch(/untrusted data/i);
    expect(calls[0].maxInputTokens).toBe(12_000);
    expect(calls[0].maxOutputTokens).toBe(3_000);
  });

  it('rejects model citations that do not name an eligible passage', async () => {
    const generator = {
      generateFunctionCall: vi.fn(async () => ({
        functionCall: { name: 'answer_learning', args: {
          blocks: [{ text: 'This came from an unknown source.', evidence: 'GROUNDED', citationRefs: ['22222222-2222-4222-8222-222222222222'] }],
          groundingStatus: 'GROUNDED',
        } },
        usage: { inputTokens: 78, outputTokens: 22 },
        model: 'gemini-3.5-flash-lite',
      })),
    };

    await expect(new CompanionProvider(approvedGemini, generator as any)
      .generateCompanionAnswer(input, new AbortController().signal))
      .rejects.toMatchObject({ code: 'PROVIDER_RESPONSE_INVALID' });
  });

  it('rejects model-authored title and href fields instead of treating them as source metadata', async () => {
    const generator = {
      generateFunctionCall: vi.fn(async () => ({
        functionCall: { name: 'answer_learning', args: {
          blocks: [{ text: 'A join combines rows.', evidence: 'GENERAL', citationRefs: [], title: 'Fake source', href: 'https://attacker.invalid' }],
          groundingStatus: 'GENERAL',
        } },
        usage: { inputTokens: 78, outputTokens: 22 },
        model: 'gemini-3.5-flash-lite',
      })),
    };

    await expect(new CompanionProvider(approvedGemini, generator as any)
      .generateCompanionAnswer(input, new AbortController().signal))
      .rejects.toMatchObject({ code: 'PROVIDER_RESPONSE_INVALID' });
  });

  it('allows a GENERAL technology answer without fabricated citations after NO_MATCH', async () => {
    const generalAnswer: CompanionDraftAnswer = {
      blocks: [{ text: 'A database index is a data structure that speeds up lookups.', evidence: 'GENERAL', citationRefs: [] }],
      groundingStatus: 'GENERAL',
    };
    const generator = {
      generateFunctionCall: vi.fn(async () => ({
        functionCall: { name: 'answer_learning', args: generalAnswer },
        usage: { inputTokens: 78, outputTokens: 18 },
        model: 'gemini-3.5-flash-lite',
      })),
    };

    const noMatchInput = companionGenerationInputSchema.parse({ ...input, passages: [], retrievalReason: 'NO_MATCH' });
    const result = await new CompanionProvider(approvedGemini, generator as any)
      .generateCompanionAnswer(noMatchInput, new AbortController().signal);

    expect(result.answer).toEqual(generalAnswer);
  });

  it('preserves retrieval failure as SOURCE_UNAVAILABLE while keeping a general explanation uncited', async () => {
    const unavailableInput = companionGenerationInputSchema.parse({
      ...input, passages: [], retrievalReason: 'SOURCE_UNAVAILABLE',
    });
    const generator = {
      generateFunctionCall: vi.fn(async () => ({
        functionCall: { name: 'answer_learning', args: {
          blocks: [{ text: 'A join combines rows using a related key.', evidence: 'GENERAL', citationRefs: [] }],
          groundingStatus: 'GENERAL',
        } },
        usage: { inputTokens: 78, outputTokens: 18 },
        model: 'gemini-3.5-flash-lite',
      })),
    };

    const result = await new CompanionProvider(approvedGemini, generator as any)
      .generateCompanionAnswer(unavailableInput, new AbortController().signal);

    expect(result.answer).toEqual({
      blocks: [{ text: 'A join combines rows using a related key.', evidence: 'GENERAL', citationRefs: [] }],
      groundingStatus: 'SOURCE_UNAVAILABLE',
    });
    expect(result.dispatch.state).toBe('SENT');
  });

  it('keeps no-match distinct from an unavailable source for source-specific questions', async () => {
    const noMatchInput = companionGenerationInputSchema.parse({ ...input, passages: [], retrievalReason: 'NO_MATCH' });
    const generator = {
      generateFunctionCall: vi.fn(async () => ({
        functionCall: { name: 'answer_learning', args: {
          blocks: [{ text: 'The requested lesson detail is not in the available evidence.', evidence: 'GENERAL', citationRefs: [] }],
          groundingStatus: 'INSUFFICIENT_EVIDENCE',
        } },
        usage: { inputTokens: 60, outputTokens: 18 },
        model: 'gemini-3.5-flash-lite',
      })),
    };

    const result = await new CompanionProvider(approvedGemini, generator as any)
      .generateCompanionAnswer(noMatchInput, new AbortController().signal);

    expect(result.answer.groundingStatus).toBe('INSUFFICIENT_EVIDENCE');
    expect(result.answer.blocks[0]?.citationRefs).toEqual([]);
  });

  it('rejects a fabricated SOURCE_UNAVAILABLE label after a successful no-match retrieval', async () => {
    const noMatchInput = companionGenerationInputSchema.parse({ ...input, passages: [], retrievalReason: 'NO_MATCH' });
    const generator = {
      generateFunctionCall: vi.fn(async () => ({
        functionCall: { name: 'answer_learning', args: {
          blocks: [{ text: 'I could not find a matching NexEdu lesson.', evidence: 'GENERAL', citationRefs: [] }],
          groundingStatus: 'SOURCE_UNAVAILABLE',
        } },
        usage: { inputTokens: 60, outputTokens: 18 },
        model: 'gemini-3.5-flash-lite',
      })),
    };

    await expect(new CompanionProvider(approvedGemini, generator as any)
      .generateCompanionAnswer(noMatchInput, new AbortController().signal))
      .rejects.toMatchObject({ code: 'PROVIDER_RESPONSE_INVALID' });
  });

  it('keeps scripted development answers distinct and never falls through to Gemini', async () => {
    const generator = { generateFunctionCall: vi.fn() };
    const provider = new CompanionProvider({ mode: 'scripted', nodeEnv: 'development', scriptModeApproved: true }, generator as any);
    const scripted = await provider.generateCompanionAnswer(input, new AbortController().signal);

    expect(scripted.dispatch).toEqual({ provider: 'scripted', model: 'development-script', state: 'NOT_SENT' });
    expect(scripted.answer).toMatchObject({ groundingStatus: 'GENERAL', blocks: [{ evidence: 'GENERAL', citationRefs: [] }] });
    expect(generator.generateFunctionCall).not.toHaveBeenCalled();
    await expect(new CompanionProvider({ mode: 'scripted', nodeEnv: 'production', scriptModeApproved: true }, generator as any)
      .generateCompanionAnswer(input, new AbortController().signal)).rejects.toMatchObject({ code: 'PROVIDER_DISABLED' });
    const cancelled = new AbortController();
    cancelled.abort();
    await expect(provider.generateCompanionAnswer(input, cancelled.signal)).rejects.toMatchObject({ code: 'PROVIDER_TIMEOUT' });
  });

  it('does not change model on a pre-dispatch count service outage', async () => {
    const fetcher = vi.fn(async () => new Response('unavailable', { status: 503 }));
    const quota = quotaStore();
    const generator = new GeminiOperatorProvider(geminiConfig() as any, fetcher as typeof fetch, () => 'fixture-key', new Map(), quota as any);
    await expect(new CompanionProvider(approvedGemini, generator).generateCompanionAnswer(input, new AbortController().signal))
      .rejects.toMatchObject({ code: 'PROVIDER_HTTP_ERROR', notDispatched: true });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(quota.reserve).not.toHaveBeenCalled();
  });

  it('keeps quota reserved and does not hop after an ambiguous generate failure', async () => {
    const fetcher = vi.fn(async (resource: string) => {
      if (String(resource).includes(':countTokens')) return new Response(JSON.stringify({ totalTokens: 80 }), { status: 200 });
      throw new TypeError('Connection ended after generateContent dispatch.');
    });
    const quota = quotaStore();
    const generator = new GeminiOperatorProvider(geminiConfig() as any, fetcher as typeof fetch, () => 'fixture-key', new Map(), quota as any);

    await expect(new CompanionProvider(approvedGemini, generator).generateCompanionAnswer(input, new AbortController().signal))
      .rejects.toMatchObject({ code: 'PROVIDER_NETWORK_ERROR', phase: 'generateContent', notDispatched: false, failoverEligible: false });

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(quota.reserve).toHaveBeenCalledOnce();
    expect(generator.getModelStateForTest('companion-project', 'gemini-3.5-flash-lite')).toMatchObject({
      pendingRequests: 0, pendingTokens: 0, minuteRequests: 1, dayRequests: 1, minuteTokens: 3_080,
    });
  });

  it('keeps live practice disabled without its separate D5 approval and rejects contextual input before dispatch', async () => {
    const generator = { generateFunctionCall: vi.fn() };
    const provider = new CompanionProvider(approvedGemini, generator as any);
    const practiceInput = { ...input, passages: [], retrievalReason: 'NO_MATCH' as const, practice: { count: 3, format: 'MCQ' as const } };

    await expect(provider.generateCompanionPractice(practiceInput, new AbortController().signal))
      .rejects.toMatchObject({ code: 'PROVIDER_DISABLED', notDispatched: true });
    await expect(new CompanionProvider({ ...approvedGemini, practiceOperationApproved: true }, generator as any)
      .generateCompanionPractice({ ...input, practice: { count: 3, format: 'MCQ' } }, new AbortController().signal))
      .rejects.toMatchObject({ code: 'PROVIDER_DISABLED', notDispatched: true });
    expect(generator.generateFunctionCall).not.toHaveBeenCalled();
  });

  it('generates bounded practice through one dedicated function and returns typed usage and dispatch', async () => {
    const generator = {
      generateFunctionCall: vi.fn(async (request: any) => ({
        functionCall: { name: 'generate_learning_practice', args: {
          questions: [{ kind: 'MCQ', prompt: 'Which step helps verify a small code change?', options: ['Run a focused check', 'Delete unrelated tests', 'Ignore compiler output', 'Repeat the same edit'], answer: 0,
            hint: 'Start with the changed path.', explanation: 'A focused check gives direct evidence for the edited behavior.', citationRefs: [] }],
          groundingStatus: 'GENERAL',
        } },
        usage: { inputTokens: 80, outputTokens: 55 }, model: 'gemini-3.5-flash-lite',
      })),
    };
    const provider = new CompanionProvider({ ...approvedGemini, practiceOperationApproved: true }, generator as any);
    const result = await provider.generateCompanionPractice({
      ...input, query: 'safe coding checks', passages: [], retrievalReason: 'NO_MATCH', practice: { count: 3, format: 'MCQ' },
    }, new AbortController().signal);

    expect(result.practice.questions).toHaveLength(1);
    expect(result.practice.questions[0]!.options).toHaveLength(4);
    expect(result.practice.questions[0]!.answer).toBe(result.practice.questions[0]!.options![0]!.id);
    expect(result.truncated).toBe(true);
    expect(result.usage).toEqual({ inputTokens: 80, outputTokens: 55 });
    expect(result.dispatch).toEqual({ provider: 'gemini', model: 'gemini-3.5-flash-lite', state: 'SENT' });
    expect(generator.generateFunctionCall).toHaveBeenCalledOnce();
    expect(generator.generateFunctionCall.mock.calls[0]?.[0].declarations.map((item: any) => item.name)).toEqual(['generate_learning_practice']);
  });

  it('offers only an explicit generic development sample in scripted mode', async () => {
    const generator = { generateFunctionCall: vi.fn() };
    const provider = new CompanionProvider({ mode: 'scripted', nodeEnv: 'development', scriptModeApproved: true }, generator as any);
    const result = await provider.generateCompanionPractice({
      ...input, query: 'any learner topic', passages: [], retrievalReason: 'NO_MATCH', practice: { count: 3, format: 'MCQ' },
    }, new AbortController().signal);

    expect(result.practice.groundingStatus).toBe('GENERAL');
    expect(result.practice.questions[0]?.prompt).toMatch(/concept/i);
    expect(result.dispatch).toEqual({ provider: 'scripted', model: 'development-script', state: 'NOT_SENT' });
    expect(generator.generateFunctionCall).not.toHaveBeenCalled();
  });
});
