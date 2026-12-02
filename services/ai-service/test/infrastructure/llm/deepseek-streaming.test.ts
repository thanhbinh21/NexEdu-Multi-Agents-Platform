import { describe, expect, it } from 'vitest';
import { loadDeepSeekServingProfile, type ProviderProfile } from '../../../src/agent-core/policies/ai-policy.js';
import { OpenAiCompatibleProviderAdapter, OpenAiCompatibleProviderError, OpenAiCompatibleProviderTransport } from '../../../src/infrastructure/llm/openai-compatible-provider.js';

const base = { capability: 'research-text', configured: true, maxPromptBytes: 256_000,
  maxSchemaBytes: 64_000, maxInputTokens: 96_000, maxOutputTokens: 12_000 } as ProviderProfile;
const route = loadDeepSeekServingProfile(base, true, { NODE_ENV: 'development', DEEPSEEK_API_KEY: 'synthetic-key',
  DEEPSEEK_BASE_URL: 'https://gateway.example.net/v1', DEEPSEEK_MODEL: 'deepseek-v4-flash' })!;
const event = (value: unknown) => `data: ${JSON.stringify(value)}\r\n\r\n`;
const chunk = (delta: unknown, finish_reason: string | null = null) => ({ id: 'synthetic-stream', model: route.model,
  choices: [{ index: 0, delta, finish_reason }] });
const usage = { prompt_tokens: 123, completion_tokens: 45, prompt_tokens_details: { cached_tokens: 100 },
  completion_tokens_details: { reasoning_tokens: 5 }, cost: '0.00123' };
const terminal = event({ id: 'synthetic-stream', model: route.model, choices: [], usage });
const wire = ': heartbeat\r\n\r\n' + event(chunk({ role: 'assistant', reasoning_content: 'private reasoning' }))
  + event(chunk({ content: 'Báo cáo ' })) + event(chunk({ content: 'TOEIC' }, 'stop')) + terminal + 'data: [DONE]\r\n\r\n';
const generate = (text: string, contentType = 'text/event-stream') => new OpenAiCompatibleProviderTransport(async (_url, _init, bounds) => {
  const headers = new Headers({ 'content-type': contentType });
  const consumer = bounds.streamResponse?.accept(200, headers) ? bounds.streamResponse : undefined;
  // Byte-sized delivery forces UTF-8 code points and CRLF delimiters across chunks.
  if (consumer) for (const byte of new TextEncoder().encode(text)) consumer.onChunk(Uint8Array.of(byte));
  return new Response(consumer ? '' : text, { headers });
}).generate(route,
    JSON.stringify({ model: route.model, stream: true, stream_options: { include_usage: true } }), Date.now() + 5_000);

describe('DeepSeek Research backend SSE', () => {
  it('requests SSE with usage without changing the structured PLAN or token bound', () => {
    const request: any = { purpose: 'research-text', inputSchema: 'research.plan.v2', dataPolicy: 'GENERAL',
      consent: { accepted: true, profileVersion: route.profileVersion, termsVersion: route.termsVersion },
      input: { goal: 'Research database transactions', language: 'en', qualityVersion: 1, contentVersion: 1,
        allowedPublishers: ['postgresql-docs'] }, options: { maxOutputTokens: 8_000 } };
    const body = JSON.parse(new OpenAiCompatibleProviderAdapter().prepare(request, route).generationBody);
    expect(body).toMatchObject({ stream: true, stream_options: { include_usage: true }, max_tokens: 8_000,
      response_format: { type: 'json_object' } });
  });

  it('assembles content and exact terminal usage while discarding reasoning', async () => {
    const response = await generate(wire);
    expect(response.body).toEqual({ id: 'synthetic-stream', model: route.model,
      choices: [{ finish_reason: 'stop', message: { content: 'Báo cáo TOEIC' } }], usage });
    expect(JSON.stringify(response)).not.toContain('private reasoning');
  });

  it('accepts LF framing, preserves length finish and empty content for existing diagnostics', async () => {
    const response: any = await generate((event(chunk({}, 'length')) + terminal + 'data: [DONE]\n\n').replace(/\r\n/g, '\n'));
    expect(response.body.choices[0]).toEqual({ finish_reason: 'length', message: { content: '' } });
  });

  it('accepts DeepSeek usage attached to the last choice with finish_reason', async () => {
    const response: any = await generate(event(chunk({ content: 'Báo cáo' }))
      + event({ ...chunk({}, 'stop'), usage }) + 'data: [DONE]\n\n');
    expect(response.body.usage).toEqual(usage);
    expect(response.body.choices[0].message.content).toBe('Báo cáo');
  });

  it.each([
    ['missing DONE', wire.replace('data: [DONE]\r\n\r\n', '')],
    ['missing usage', wire.replace(terminal, '')],
    ['duplicate usage', wire.replace(terminal, terminal + terminal)],
    ['missing finish', wire.replace('"stop"', 'null')],
    ['changing model within stream', wire.replace(route.model, 'other-model')],
    ['invalid JSON', 'data: {invalid}\n\n'],
    ['error event', event({ error: { message: 'private provider error' } }) + 'data: [DONE]\n\n'],
    ['multiple choices', event({ ...chunk({}), choices: [{ index: 1, delta: { content: 'wrong' } }] }) + terminal + 'data: [DONE]\n\n'],
  ])('holds uncertain responses: %s', async (_name, body) => {
    await expect(generate(body)).rejects.toMatchObject({ category: 'MALFORMED_RESPONSE', dispatchCertainty: 'SENT', usage: undefined });
  });

  it('does not silently accept a JSON response to a streaming request', async () => {
    await expect(generate('{}', 'application/json')).rejects.toMatchObject({ category: 'MALFORMED_RESPONSE', dispatchCertainty: 'SENT',
      errorOrigin: 'VALIDATION', malformedDetail: 'SSE_CONTENT_TYPE' });
  });

  it.each([
    ['SSE_MISSING_DONE', wire.replace('data: [DONE]\r\n\r\n', '')],
    ['SSE_MISSING_USAGE', wire.replace(terminal, '')],
    ['SSE_MODEL_MISMATCH', wire.replace(route.model, 'wrong-model')],
    ['SSE_INVALID_JSON', 'data: {invalid}\n\n'],
  ])('preserves the safe parser reason %s without raw provider data', async (reason, text) => {
    await expect(generate(text)).rejects.toMatchObject({ malformedDetail: reason, errorOrigin: 'VALIDATION', usage: undefined });
  });

  it('accepts a consistent response model alias while preserving the requested model binding', async () => {
    const response:any=await generate(wire.replaceAll(route.model,'upstream-canonical-flash'));
    expect(response.body.model).toBe(route.model);
    expect(response.body.responseModelHash).toMatch(/^[a-f0-9]{64}$/u);
    expect(response.body.choices[0].message.content).toBe('Báo cáo TOEIC');
    expect(response.body.usage).toEqual(usage);
  });

  it('inherits metadata only for a usage-only chunk after the finishing content frame', async () => {
    const response:any=await generate(wire.replace(terminal,event({choices:[],usage})));
    expect(response.body.usage).toEqual(usage);
    expect(response.body.model).toBe(route.model);
    expect(response.body.id).toBe('synthetic-stream');
    expect(response.body.choices[0].message.content).toBe('Báo cáo TOEIC');
  });

  it('retains authoritative error usage without treating a provider error as successful content', async () => {
    const response:any=await generate(event(chunk({content:'unreviewed'}))
      +event({choices:[],error:{message:'private upstream detail'},usage}));
    expect(response.body.usage).toEqual(usage);
    expect(response.body.error).toEqual({code:'STREAM_GENERATION_FAILED'});
    expect(JSON.stringify(response)).not.toMatch(/private upstream detail|unreviewed/);
    const adapter=new OpenAiCompatibleProviderAdapter();
    try {adapter.extract({} as any,route,{} as any,response.body);throw new Error('Expected failure');}
    catch(error){expect(error).toBeInstanceOf(OpenAiCompatibleProviderError);expect((error as OpenAiCompatibleProviderError).usage).toEqual({inputTokens:123,outputTokens:45});expect(error).toMatchObject({errorOrigin:'PROVIDER',category:'TRANSIENT_SERVER_ERROR',providerStatus:200});}
  });

  it.each([{id:'different-id'},{model:'different-model'}])('rejects conflicting error completion metadata %j',async metadata=>{
    await expect(generate(event(chunk({content:'partial'}))+event({...metadata,choices:[],error:{code:'failure'},usage})))
      .rejects.toMatchObject({category:'MALFORMED_RESPONSE',usage:undefined});
  });

  it.each(['aborted','insufficient_system_resource','unexpected_finish'])('never accepts %s as a successful completion',async reason=>{
    const response:any=await generate(event(chunk({content:'valid JSON is not a successful generation'},reason))+terminal+'data: [DONE]\n\n');
    expect(response.body.error).toEqual({code:'STREAM_GENERATION_FAILED'});
    expect(response.body.usage).toEqual(usage);
  });
});
