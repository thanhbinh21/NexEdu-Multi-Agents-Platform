import { describe, expect, it } from 'vitest';
import {
  DeterministicMockProvider,
  createGeminiAdapter,
  createOpenAiAdapter,
  type LlmMessage,
} from '../../src/research/provider-adapter.js';
import { RESEARCH_READ_TOOL_DEFINITIONS_V2 } from '../../src/research/research-read-tools-v2.js';

describe('LLM Provider Adapters & Mock Conformance', () => {
  it('DeterministicMockProvider replays configured turns sequentially', async () => {
    const provider = new DeterministicMockProvider([
      () => ({
        role: 'assistant',
        content: null,
        toolCalls: [
          {
            id: 'call-1',
            name: 'get_case_brief',
            arguments: {},
          },
        ],
      }),
      () => ({
        role: 'assistant',
        content: 'Finished diagnosis',
      }),
    ]);

    const res1 = await provider.generateTurn(
      [{ role: 'user', content: 'Begin' }],
      RESEARCH_READ_TOOL_DEFINITIONS_V2,
    );
    expect(res1.message.toolCalls).toHaveLength(1);
    expect(res1.message.toolCalls![0].name).toBe('get_case_brief');
    expect(res1.usage.promptTokens).toBeGreaterThan(0);

    const res2 = await provider.generateTurn(
      [{ role: 'assistant', content: null }, { role: 'tool', content: '{}', toolCallId: 'call-1' }],
      RESEARCH_READ_TOOL_DEFINITIONS_V2,
    );
    expect(res2.message.content).toBe('Finished diagnosis');
  });

  it('Generic adapters handle fallback cleanly when no API key is provided', async () => {
    const gemini = createGeminiAdapter();
    const res = await gemini.generateTurn(
      [{ role: 'user', content: 'Test' }],
      RESEARCH_READ_TOOL_DEFINITIONS_V2,
    );
    expect(res.message.content).toContain('No live API key');
    expect(res.usage.requestId).toBeDefined();

    const openai = createOpenAiAdapter();
    const res2 = await openai.generateTurn(
      [{ role: 'user', content: 'Test' }],
      RESEARCH_READ_TOOL_DEFINITIONS_V2,
    );
    expect(res2.message.content).toContain('No live API key');
  });
});
