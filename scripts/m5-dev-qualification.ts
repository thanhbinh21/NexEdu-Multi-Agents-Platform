import fs from 'node:fs';
import crypto from 'node:crypto';
import { parseEnv } from 'node:util';
import { DraftTextProviderAdapter, ProviderAdapterError } from '../services/course-service/src/draft-assistance/text-provider.js';
import { buildPrompt, strictResponseSchema, validateGroundedProposal } from '../services/course-service/src/draft-assistance/grounded-output.js';

async function main() {
const protocolFile = 'scripts/fixtures/m5-dev-qualification-protocol-v3.json';
const corpusFile = 'scripts/fixtures/m5-dev-qualification-corpus-v3.json';
const gateFile = 'scripts/fixtures/m5-dev-qualification-review-v3.json';
const ledgerFile = 'scripts/fixtures/m5-dev-qualification-runs-v3.jsonl';
const sha = (file: string) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const protocol = JSON.parse(fs.readFileSync(protocolFile, 'utf8'));
const corpus = JSON.parse(fs.readFileSync(corpusFile, 'utf8'));
for (const [file, hash] of Object.entries(protocol.files)) if (sha(file) !== hash) throw Error('FROZEN_FILE_CHANGED');
if (!process.argv.includes('--measure')) {
  console.log(JSON.stringify({ status: 'PLAN_ONLY', tasks: corpus.tasks.length, candidates: protocol.candidates, providerCalls: 0 }));
  process.exit(0);
}
const gate = JSON.parse(fs.readFileSync(gateFile, 'utf8'));
if (gate.disposition !== 'PASS' || gate.protocolSha256 !== sha(protocolFile) || gate.corpusSha256 !== sha(corpusFile)) throw Error('INDEPENDENT_REVIEW_REQUIRED');
if (fs.existsSync(ledgerFile)) throw Error('MEASUREMENT_ALREADY_EXISTS_NO_RERUN');
const env = parseEnv(fs.readFileSync('.env', 'utf8'));
for (const name of ['GEMINI_API_KEY', 'GROQ_API_KEY']) if (!env[name]) throw Error('CREDENTIAL_MISSING');
function record(row: object) {
  fs.appendFileSync(ledgerFile, JSON.stringify({ observedAt: new Date().toISOString(), classification: 'TECHNICAL_DEVELOPMENT_EVIDENCE', ...row }) + '\n');
}
const classify = (code: string) => code === 'PROVIDER_ACCESS_DENIED' ? 'ACCESS_DENIED' : code === 'PROVIDER_RATE_LIMIT' ? 'QUOTA_LIMIT' : code === 'PROVIDER_UNAVAILABLE' ? 'PROVIDER_503' : code === 'PROVIDER_TIMEOUT' ? 'TIMEOUT' : ['MODEL_OUTPUT_INVALID','PROVIDER_SCHEMA_REJECTED','SCHEMA_FAIL'].includes(code) ? 'SCHEMA_FAIL' : code === 'GROUNDING_FAIL' ? 'GROUNDING_FAIL' : 'REQUEST_OR_TRANSPORT_FAIL';
let started = 0;
for (const candidate of protocol.candidates) {
  let stopped = false;
  for (const task of corpus.tasks) {
    if (stopped) { record({ model: candidate.model, taskId: task.id, status: 'NOT_EVALUATED_AFTER_STOP' }); continue; }
    const wait = protocol.pacingMs - (Date.now() - started);
    if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
    started = Date.now();
    const id = `${candidate.provider}:${candidate.model}:${task.id}`;
    record({ id, event: 'START', provider: candidate.provider, model: candidate.model, taskId: task.id });
    let attempts: unknown = [];
    let tokens: unknown = {};
    try {
      const result = await new DraftTextProviderAdapter().generate({
        dataClassification: 'SYNTHETIC', candidates: [{ ...candidate, apiKey: env[candidate.provider === 'gemini' ? 'GEMINI_API_KEY' : 'GROQ_API_KEY']! }],
        prompt: buildPrompt({ packVersionId: 'synthetic', unitId: 'synthetic', expectedUpdatedAt: protocol.frozenAt, operation: task.operation, claim: 'Source extraction', unitOutline: 'Source extraction', learnerLevel: 'BEGINNER', sourceBundle: [corpus.source] }),
        schema: strictResponseSchema(), timeoutMs: protocol.timeoutMs, maxOutputTokens: protocol.maxOutputTokens,
      });
      attempts = 'attempts' in result ? result.attempts : [{ count: result.attemptCount }];
      tokens = result.usage;
      const output = validateGroundedProposal(result.text, [corpus.source]);
      const matched = Object.keys(corpus.manualBaseline.fields).filter(key => JSON.stringify(output.fields[key as keyof typeof output.fields]) === JSON.stringify(corpus.manualBaseline.fields[key]));
      const quality = matched.length === 7;
      record({ id, event: 'RESULT', provider: candidate.provider, model: candidate.model, taskId: task.id, status: quality ? 'DEVELOPMENT_OUTPUT_PASS' : 'QUALITY_FAIL', schema: 'PASS', grounding: 'EXTRACTIVE_PASS', matchedFields: matched.length, latencyMs: Date.now() - started, attempts, tokens, output, baselineImprovement: 'NOT_ESTABLISHED', humanValidation: 'PENDING' });
    } catch (error) {
      const code = error instanceof ProviderAdapterError ? error.code : error instanceof Error && ['SCHEMA_FAIL','GROUNDING_FAIL'].includes(error.message) ? error.message : 'LOCAL_VALIDATION_FAIL';
      if (error instanceof ProviderAdapterError) attempts = 'attempts' in error ? error.attempts : [{ count: error.attemptCount }];
      const status = classify(code);
      record({ id, event: 'RESULT', provider: candidate.provider, model: candidate.model, taskId: task.id, status, code, latencyMs: Date.now() - started, attempts, tokens });
      // No output rescue. Availability/quota denial stops only that candidate.
      if (['ACCESS_DENIED','QUOTA_LIMIT'].includes(status)) stopped = true;
      if (status === 'GROUNDING_FAIL') stopped = true;
    }
  }
}
console.log(JSON.stringify({ status: 'MEASUREMENT_RECORDED', productionQualified: false, primary: null, fallback: null, baselineImprovement: 'NOT_ESTABLISHED' }));

}
main().catch(() => { console.error("LOCAL_QUALIFICATION_RUNNER_FAILED"); process.exitCode=1; });
