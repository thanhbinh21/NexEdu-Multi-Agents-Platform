import { describe, expect, it, vi } from 'vitest';
import { GeminiGenerationController } from '../../src/ai/gemini-generation.controller.js';

describe('GeminiGenerationController', () => {
  it('selects Lightweight only for title-only metadata, before dispatch', async () => {
    const generate = vi.fn(async () => ({ model: 'gemini-3.1-flash-lite', text: '{}', usage: {}, providerCalls: 1 }));
    const controller = new GeminiGenerationController({ generate } as never);
    await controller.generate({ prompt: 'Reviewed source', schema: { type: 'object', properties: { courseTitle: { type: 'string' } }, required: ['courseTitle'], additionalProperties: false } }, 'fixture');
    expect(generate).toHaveBeenCalledWith(expect.objectContaining({ purpose: 'creator-metadata-titles' }), 'fixture');
  });

  it('validates the bounded request and wraps generation in ApiResponse', async () => {
    const generation = { generate: vi.fn(async () => ({
      model: 'gemini-3.5-flash-lite', text: '{"courseTitle":"React"}',
      usage: { inputTokens: 8 }, providerCalls: 1,
    })) };
    const controller = new GeminiGenerationController(generation as never);

    const result = await controller.generate({
      prompt: 'Reviewed course source',
      schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
    }, 'trace-fixture');

    expect(generation.generate).toHaveBeenCalledWith(expect.objectContaining({ purpose: 'creator-metadata' }), 'trace-fixture');
    expect(result).toMatchObject({ success: true, code: 200, trace_id: 'trace-fixture', data: { providerCalls: 1 } });
    expect(JSON.stringify(result)).not.toContain('apiKey');
  });

  it('rejects malformed requests and returns a sanitized provider error', async () => {
    const generation = { generate: vi.fn().mockRejectedValue(new Error('private provider detail')) };
    const controller = new GeminiGenerationController(generation as never);

    await expect(controller.generate({ prompt: 'x'.repeat(24_001), schema: {} }, 'trace-fixture'))
      .rejects.toMatchObject({ status: 400 });
    await expect(controller.generate({ prompt: 'valid prompt', schema: {} }, 'trace-fixture'))
      .rejects.toMatchObject({ status: 503, response: { message: 'Gemini generation unavailable', trace_id: 'trace-fixture' } });
    expect(generation.generate).toHaveBeenCalledTimes(1);
  });
});
