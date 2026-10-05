#!/usr/bin/env node
// Dormant Phase B probe. Never run in Phase A, even if local keys already exist.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const option = (name) => {
  const index = args.indexOf(name);
  return index < 0 ? undefined : args[index + 1];
};
const safeId = (value) => typeof value === 'string' && /^[a-zA-Z0-9_./-]{1,160}$/.test(value);
const emit = (value) => {
  const line = JSON.stringify({ observedAt: new Date().toISOString(), ...value });
  if (args.includes('--record')) fs.appendFileSync(path.join(root, 'scripts/fixtures/m5-provider-observations.jsonl'), line + '\n');
  console.log(line);
};

async function main() {
  // User confirmation is a workflow requirement; this flag records main's check,
  // it is not proof that the user confirmed or that the account has no billing.
  if (!args.includes('--after-key-confirmation')) throw new Error();
  const provider = option('--provider');
  if (!['gemini', 'groq'].includes(provider)) throw new Error();
  const config = JSON.parse(fs.readFileSync(path.join(root, 'scripts/fixtures/m5-provider-config.json'), 'utf8'));
  const selected = config.providers[provider];
  // Explicit root file, not service ENV or shell override of the canonical key.
  const { parseEnv } = await import('node:util');
  const localEnv = parseEnv(fs.readFileSync(path.join(root, config.credentialFile), 'utf8'));
  for (const entry of Object.values(config.providers)) emit({ variable: entry.credentialVariable, status: localEnv[entry.credentialVariable]?.trim() ? 'PRESENT' : 'MISSING' });
  if (args.includes('--credentials-only')) return;
  const key = localEnv[selected.credentialVariable]?.trim();
  if (!key) { process.exitCode = 1; return; }
  const modelsOnly = args.includes('--models');
  // Metadata discovery does not generate content. Generation requires the
  // separately verified free account tier; key/listing alone is not evidence.
  if (!modelsOnly && !args.includes('--free-tier-confirmed')) throw new Error();
  const headers = { 'content-type': 'application/json', [selected.credentialHeader]: provider === 'groq' ? `Bearer ${key}` : key };
  let endpoint = `${selected.apiBase}${selected.modelsPath}${provider === 'gemini' ? '?pageSize=1000' : ''}`;
  let body;
  if (!modelsOnly) {
    const model = option('--model');
    if (!safeId(model)) throw new Error();
    const prompt = 'Synthetic test. Return JSON with ok set to true. No other fields.';
    const schema = { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false };
    if (provider === 'gemini') {
      endpoint = `${selected.apiBase}/models/${encodeURIComponent(model.replace(/^models\//, ''))}:generateContent`;
      const thinkingLevel = model.includes('gemini-3.8-flash') ? 'LOW' : 'MINIMAL';
      body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: config.preflightLimits.smokeMaxOutputTokens, responseMimeType: 'application/json', responseJsonSchema: schema, thinkingConfig: { thinkingLevel } } };
    } else {
      endpoint = `${selected.apiBase}/chat/completions`;
      body = { model, messages: [{ role: 'user', content: prompt }], max_completion_tokens: config.preflightLimits.smokeMaxOutputTokens, reasoning_effort: model.startsWith('openai/gpt-oss-') ? 'low' : 'none', response_format: { type: 'json_schema', json_schema: { name: 'm5_smoke', strict: true, schema } } };
    }
  }
  const started = performance.now();
  const response = await fetch(endpoint, { method: modelsOnly ? 'GET' : 'POST', headers, ...(body ? { body: JSON.stringify(body) } : {}), redirect: 'error', signal: AbortSignal.timeout(config.preflightLimits.timeoutMs) });
  const rate = {};
  for (const name of ['retry-after', 'x-ratelimit-limit-requests', 'x-ratelimit-limit-tokens', 'x-ratelimit-remaining-requests', 'x-ratelimit-remaining-tokens', 'x-ratelimit-reset-requests', 'x-ratelimit-reset-tokens']) {
    const value = response.headers.get(name);
    if (value && /^[0-9.dhms -]{1,80}$/.test(value)) rate[name] = value;
  }
  emit({ provider, httpStatus: response.status, latencyMs: Math.round(performance.now() - started), rate, retries: 0 });
  if (!response.ok) { process.exitCode = 1; return; } // Never log provider errors/payloads.
  const payload = await response.json();
  if (modelsOnly) {
    const models = (provider === 'gemini' ? payload.models : payload.data) || [];
    emit({ provider, models: models.map((m) => ({ id: provider === 'gemini' ? m.name : m.id, ...(Number.isFinite(m.inputTokenLimit) ? { inputTokenLimit: m.inputTokenLimit } : {}), ...(Number.isFinite(m.outputTokenLimit) ? { outputTokenLimit: m.outputTokenLimit } : {}), ...(Number.isFinite(m.context_window) ? { contextWindow: m.context_window } : {}), ...(Array.isArray(m.supportedGenerationMethods) ? { supportedGenerationMethods: m.supportedGenerationMethods.filter((name) => ['generateContent', 'countTokens', 'embedContent', 'batchGenerateContent', 'batchEmbedContents', 'bidiGenerateContent'].includes(name)) } : {}) })).filter((m) => safeId(m.id) && !m.id.includes(key)), morePages: Boolean(payload.nextPageToken), modelSelection: 'NOT_SELECTED' });
  } else {
    const resultText = provider === 'gemini' ? payload.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text || '').join('') : payload.choices?.[0]?.message?.content;
    let valid = false;
    try { const result = JSON.parse(resultText); valid = result.ok === true && Object.keys(result).length === 1; } catch { /* Count truncated/invalid output as failure. */ }
    const usage = provider === 'gemini' ? payload.usageMetadata : payload.usage;
    emit({ provider, model: option('--model'), schemaValid: valid, usage: Object.fromEntries(Object.entries(usage || {}).filter(([name, value]) => /^(promptTokenCount|candidatesTokenCount|totalTokenCount|thoughtsTokenCount|prompt_tokens|completion_tokens|total_tokens)$/.test(name) && Number.isFinite(value))), dataClass: 'SYNTHETIC', tierEvidence: 'MAIN_VERIFIED_SEPARATELY' });
    if (!valid) process.exitCode = 1;
  }
}

main().catch(() => { console.error('M5_PROBE_REFUSED_OR_FAILED'); process.exitCode = 1; });
