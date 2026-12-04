import { once } from 'node:events';
import { createServer } from 'node:http';
import { describe, expect, it } from 'vitest';
import { fetchBounded } from '@lms/nestjs-common';
import { loadDeepSeekServingProfile, type ProviderProfile } from '../../../src/agent-core/policies/ai-policy.js';
import { OpenAiCompatibleProviderAdapter, OpenAiCompatibleProviderTransport } from '../../../src/infrastructure/llm/openai-compatible-provider.js';

const route = loadDeepSeekServingProfile({ capability: 'research-text', configured: true, maxPromptBytes: 256_000,
  maxSchemaBytes: 64_000, maxInputTokens: 96_000, maxOutputTokens: 12_000 } as ProviderProfile, true,
{ NODE_ENV: 'development', DEEPSEEK_API_KEY: 'synthetic', DEEPSEEK_BASE_URL: 'https://gateway.example.net/v1', DEEPSEEK_MODEL: 'deepseek-v4-flash' })!;
const event = (delta: unknown, finish_reason: string | null = null, usage?: unknown) => `data: ${JSON.stringify({
  id: 'long-stream', model: route.model, choices: [{ index: 0, delta, finish_reason }], ...(usage ? { usage } : {}),
})}\r\n\r\n`;
const usage = { prompt_tokens: 30_000, completion_tokens: 12_000 };

async function execute(parts: string[], options: { signal?: AbortSignal; deadline?: number; onFirstChunk?: () => void } = {}) {
  const bytes = Buffer.from(parts.join(''));
  let consumedBeforeEnd = false;
  let serverEnded = false;
  const server = createServer((_req, res) => {
    res.setHeader('content-type', 'text/event-stream');
    let offset = 0;
    const send = () => {
      if (res.destroyed) return;
      if (offset === bytes.length) { serverEnded = true; res.end(); return; }
      const next = Math.min(bytes.length, offset + 4093);
      res.write(bytes.subarray(offset, next)); offset = next;
      setImmediate(send);
    };
    send();
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  try {
    const port = (server.address() as { port: number }).port;
    const transport = new OpenAiCompatibleProviderTransport(async (_url, init, bounds) => {
      expect(bounds.pinnedPublicHttps).toBe(true);
      const stream = (bounds as any).streamResponse;
      return fetchBounded(`http://127.0.0.1:${port}`, init, { ...bounds, pinnedPublicHttps: false,
        ...(stream ? { streamResponse: { ...stream, onChunk: (chunk: Uint8Array) => {
          if (!consumedBeforeEnd) options.onFirstChunk?.();
          consumedBeforeEnd ||= !serverEnded; stream.onChunk(chunk);
        } } } : {}),
      });
    });
    const result = await transport.generate(route, JSON.stringify({ model: route.model, stream: true,
      max_tokens: 12_000, response_format: { type: 'json_object' } }), options.deadline ?? Date.now() + 10_000, options.signal);
    return { result, wireBytes: bytes.length, consumedBeforeEnd };
  } finally { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); }
}

describe('incremental DeepSeek through the real bounded HTTP reader', () => {
  it('consumes >512KiB SSE incrementally with fragmented UTF8 and exact 12k-cap terminal usage', async () => {
    const content = 'Nền tảng TOEIC: phân tích dữ liệu.\n'.repeat(900);
    const parts = Array.from({ length: 8000 }, () => event({ reasoning_content: 'discard-private-thought' }));
    for (const piece of content.match(/.{1,30}|\n/gu)!) parts.push(event({ content: piece }));
    parts.push(event({}, 'stop', usage), 'data: [DONE]\r\n\r\n');
    const { result, wireBytes, consumedBeforeEnd } = await execute(parts);
    expect(wireBytes).toBeGreaterThan(512 * 1024);
    expect(consumedBeforeEnd).toBe(true);
    expect(result.body).toMatchObject({ choices: [{ message: { content } }], usage });
    expect(JSON.stringify(result)).not.toContain('discard-private-thought');
  });

  it('continues bounded consumption after retained overflow and preserves authoritative usage', async () => {
    const parts = Array.from({ length: 130 }, () => event({ content: 'x'.repeat(4096) }));
    parts.push(event({}, 'stop', usage), 'data: [DONE]\n\n');
    const { result } = await execute(parts);
    expect(result.body).toMatchObject({ retainedContentOverflow: true, choices: [{ message: { content: '' } }], usage });
    const request: any = { purpose: 'research-text', inputSchema: 'research.plan.v2', dataPolicy: 'GENERAL',
      consent: { accepted: true, profileVersion: route.profileVersion, termsVersion: route.termsVersion },
      input: { goal: 'Research database transactions', language: 'en', qualityVersion: 1, contentVersion: 1,
        allowedPublishers: ['postgresql-docs'] }, options: { maxOutputTokens: 8_000 } };
    const adapter = new OpenAiCompatibleProviderAdapter();
    const extracted = adapter.extract(request, route, adapter.prepare(request, route), result.body);
    expect(extracted.usage).toEqual({ inputTokens: 30_000, outputTokens: 12_000 });
    expect(extracted.result).toEqual({ failure: { version: 1, stage: 'PLAN', code: 'VALIDATION_FAILURE' } });
  });

  it('holds missing DONE even when usage was observed', async () => {
    await expect(execute([event({ content: 'report' }), event({}, 'stop', usage)]))
      .rejects.toMatchObject({ category: 'MALFORMED_RESPONSE', dispatchCertainty: 'SENT', usage: undefined });
  });

  it('rejects an event exceeding 512KiB', async () => {
    await expect(execute([event({ reasoning_content: 'x'.repeat(512 * 1024) })]))
      .rejects.toMatchObject({ category: 'RESPONSE_TOO_LARGE' });
  });

  it('preserves event overflow classification when the last deferred CR crosses the bound', async () => {
    await expect(execute([':' + 'x'.repeat(512 * 1024 - 1) + '\r']))
      .rejects.toMatchObject({ category: 'RESPONSE_TOO_LARGE', errorOrigin: 'LOCAL_RUNTIME' });
  });

  it('counts both CRLF bytes in the event ceiling, including ignored comments', async () => {
    await expect(execute([':\r\n'.repeat(180_000) + '\r\n', event({}, 'stop', usage), 'data: [DONE]\r\n\r\n']))
      .rejects.toMatchObject({ category: 'RESPONSE_TOO_LARGE', errorOrigin: 'LOCAL_RUNTIME' });
  });

  it('enforces the cumulative 32MiB wire/decoded ceiling', async () => {
    await expect(execute(Array.from({ length: 70 }, () => `:${'h'.repeat(500_000)}\n\n`), { deadline: Date.now() + 20_000 }))
      .rejects.toMatchObject({ category: 'RESPONSE_TOO_LARGE' });
  }, 25_000);

  it('cancels after dispatch without inventing usage', async () => {
    const controller = new AbortController();
    await expect(execute(Array.from({ length: 10000 }, () => event({ reasoning_content: 'pending' })),
      { signal: controller.signal, onFirstChunk: () => controller.abort() }))
      .rejects.toMatchObject({ category: 'CALLER_ABORTED', usage: undefined });
  });
});
