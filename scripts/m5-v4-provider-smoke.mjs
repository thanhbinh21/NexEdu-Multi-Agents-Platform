// Two bounded synthetic contract checks. Does not qualify a production model.
import fs from 'node:fs';
import { parseEnv } from 'node:util';
import { DraftTextProviderAdapterV4 } from '../services/course-service/src/draft-assistance/text-provider-v4.ts';
if (!process.argv.includes('--rotation-confirmed') || !process.argv.includes('--free-plans-confirmed')) throw Error('CONFIRMATION_REQUIRED');
const env = parseEnv(fs.readFileSync('.env', 'utf8'));
const ledger = 'scripts/fixtures/m5-v4-provider-smoke.jsonl';
const fd = fs.openSync(ledger, 'wx'); // Atomic no-rerun claim before requests.
const record = row => { const safe = { observedAt: new Date().toISOString(), classification: 'TECHNICAL_DEVELOPMENT_EVIDENCE', dataClass: 'SYNTHETIC', billingAuthorized: false, ...row }; fs.writeSync(fd, JSON.stringify(safe) + '\n'); console.log(JSON.stringify(safe)); };
try {
  for (const [provider, model, key] of [['gemini', 'gemini-3.8-flash', env.GEMINI_API_KEY], ['groq', 'openai/gpt-oss-120b', env.GROQ_API_KEY]]) {
    record({ event: 'START', provider, model, credential: key ? 'PRESENT' : 'MISSING' });
    if (!key) { record({ event: 'RESULT', provider, code: 'CREDENTIAL_MISSING' }); continue; }
    const begin = Date.now();
    try {
      const result = await new DraftTextProviderAdapterV4().generate({ dataClassification: 'SYNTHETIC', candidates: [{ provider, model, apiKey: key }], prompt: 'Synthetic API connection check. Return only the JSON object {"ok":true}.', schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false }, responseMode: 'JSON_OBJECT', timeoutMs: 15000, maxOutputTokens: 256 });
      let valid = false; try { const data = JSON.parse(result.text); valid = data.ok === true && Object.keys(data).length === 1; } catch {}
      record({ event: 'RESULT', provider, model, code: valid ? 'BASIC_JSON_VALID' : 'SCHEMA_FAIL', latencyMs: Date.now() - begin, attempts: result.attempts, usage: result.usage });
    } catch (error) { record({ event: 'RESULT', provider, model, code: error.code || 'LOCAL_FAILURE', providerCode: error.providerCode, latencyMs: Date.now() - begin, attempts: error.attempts || [] }); }
    if (provider === 'gemini') await new Promise(resolve => setTimeout(resolve, 2000));
  }
} finally { fs.closeSync(fd); }
