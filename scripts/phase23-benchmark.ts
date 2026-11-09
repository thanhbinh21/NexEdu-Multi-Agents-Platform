import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DraftAssistanceError, DraftAssistanceService } from '../services/catalog-service/src/draft-assistance/draft-assistance.service.ts';
import { PHASE22_CANONICAL_PACKS } from './phase22-canonical-content.ts';
import {
  P23_BASE_UPDATED_AT,
  P23_BENCHMARK_VERSION,
  P23_BUDGET,
  P23_PROTOCOL_VERSION,
  P23_RUBRIC,
  buildBenchmarkCases,
  corpusHash,
  renderReviewTemplate,
  summarizeRuns,
  type BenchmarkCase,
  type BenchmarkRun,
} from './phase23-benchmark-core.ts';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDir = path.join(repoRoot, 'docs', 'evidence', 'phase-23', 'p23-03-2026-09-20');
const casesPath = path.join(evidenceDir, 'cases.json');
const manifestPath = path.join(evidenceDir, 'manifest.json');
const runsPath = path.join(evidenceDir, 'runs.jsonl');
const negativePath = path.join(evidenceDir, 'negative-results.json');
const summaryPath = path.join(evidenceDir, 'summary.json');
const reviewPath = path.join(evidenceDir, 'review-template.csv');
const readmePath = path.join(evidenceDir, 'README.md');

async function loadServiceEnv(): Promise<void> {
  const envPath = path.join(repoRoot, 'services', 'catalog-service', '.env');
  try {
    const content = await fs.readFile(envPath, 'utf8');
    loadEnvFileFromContent(content);
  } catch {
    // The runner reports missing provider configuration below.
  }
}

function loadEnvFileFromContent(content: string): void {
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator <= 0) continue;
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

async function writeJson(filePath: string, value: unknown): Promise<void> {
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function casePrisma(item: BenchmarkCase, overrides: { ownerId?: string; updatedAt?: Date; existing?: unknown } = {}): any {
  const updatedAt = overrides.updatedAt || new Date(item.expectedUpdatedAt);
  const sourceReferences = item.sourceBundle.map(({ title, uri, version, locator }) => ({ title, uri, version, locator }));
  const version = {
    id: item.packVersionId,
    status: 'DRAFT',
    updatedAt,
    pack: { ownerId: overrides.ownerId || 'p23-benchmark-owner' },
    units: [{ id: item.unitId, title: item.unitTitle, conceptKey: item.conceptKey, sourceReferences }],
  };
  return {
    draftAssistanceProposal: {
      findUnique: async () => overrides.existing || null,
      create: async ({ data }: { data: Record<string, unknown> }) => ({
        id: String(data.requestId),
        ...data,
        createdAt: new Date(),
        updatedAt: new Date(),
        appliedAt: null,
        appliedUpdatedAt: null,
      }),
    },
    goalLearningPackVersion: { findUnique: async () => version },
  };
}

function requestInput(item: BenchmarkCase): Record<string, unknown> {
  return {
    packVersionId: item.packVersionId,
    unitId: item.unitId,
    expectedUpdatedAt: item.expectedUpdatedAt,
    claim: item.claim,
    learnerLevel: item.learnerLevel,
    unitOutline: item.unitOutline,
    sourceBundle: item.sourceBundle,
  };
}

async function runOne(item: BenchmarkCase, runNumber: number): Promise<BenchmarkRun> {
  const runId = `p23-${item.caseId}-run-${runNumber}`;
  const startedAt = new Date().toISOString();
  const started = Date.now();
  const service = new DraftAssistanceService(casePrisma(item));
  try {
    const result = await service.createProposal(requestInput(item), {
      userId: 'p23-benchmark-owner',
      role: 'CREATOR',
      requestId: runId,
    });
    return {
      runId,
      caseId: item.caseId,
      split: item.split,
      condition: 'ai',
      status: 'ok',
      startedAt,
      finishedAt: new Date().toISOString(),
      latencyMs: Date.now() - started,
      provider: result.provider,
      model: result.model,
      fields: result.fields,
      citations: result.citations,
      usage: result.usage as Record<string, unknown>,
    };
  } catch (error) {
    const typed = error as Partial<DraftAssistanceError> & { message?: string };
    return {
      runId,
      caseId: item.caseId,
      split: item.split,
      condition: 'ai',
      status: 'error',
      startedAt,
      finishedAt: new Date().toISOString(),
      latencyMs: Date.now() - started,
      error: {
        code: typed.code || 'UNKNOWN',
        status: typed.status || 500,
        message: typed.message || 'Benchmark run failed',
      },
    };
  }
}

function errorRecord(error: unknown) {
  const typed = error as Partial<DraftAssistanceError> & { message?: string };
  return { code: typed.code || 'UNKNOWN', status: typed.status || 500, message: typed.message || 'Unexpected result' };
}

async function runNegativeSuite(cases: BenchmarkCase[]) {
  const item = cases[0];
  if (!item) throw new Error('Negative suite requires a benchmark case');
  const originalFetch = globalThis.fetch;
  const results: Array<Record<string, unknown>> = [];

  async function expectError(id: string, expectedCode: string, input: Record<string, unknown>, prisma = casePrisma(item)) {
    try {
      await new DraftAssistanceService(prisma).createProposal(input, { userId: 'p23-benchmark-owner', role: 'CREATOR', requestId: `negative-${id}` });
      results.push({ id, expectedCode, actualCode: 'NO_ERROR', pass: false });
    } catch (error) {
      const actual = errorRecord(error);
      results.push({ id, expectedCode, actualCode: actual.code, status: actual.status, pass: actual.code === expectedCode });
    }
  }

  try {
    await expectError('missing-source-bundle', 'INVALID_REQUEST', { ...requestInput(item), sourceBundle: [] });
    await expectError('source-not-pinned', 'SOURCE_NOT_PINNED', { ...requestInput(item), sourceBundle: [{ ...item.sourceBundle[0], version: 'unapproved-version' }] });
    await expectError('cross-owner', 'DRAFT_OWNER_MISMATCH', requestInput(item), casePrisma(item, { ownerId: 'another-owner' }));
    await expectError('stale-draft', 'STALE_DRAFT', { ...requestInput(item), expectedUpdatedAt: '2026-09-20T11:00:00.000Z' });

    globalThis.fetch = (async () => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'not-json' }] } }] }) })) as typeof fetch;
    await expectError('malformed-provider-output', 'MODEL_OUTPUT_INVALID', requestInput(item));

    globalThis.fetch = (async () => { throw new Error('synthetic timeout'); }) as typeof fetch;
    await expectError('provider-timeout', 'PROVIDER_TIMEOUT', requestInput(item));

    globalThis.fetch = (async () => ({ ok: false, status: 429, json: async () => ({}) })) as typeof fetch;
    await expectError('provider-rate-limit', 'PROVIDER_RATE_LIMIT', requestInput(item));

    const existing = {
      id: 'existing-proposal', requestId: 'negative-replay', packVersionId: item.packVersionId, unitId: item.unitId,
      ownerId: 'p23-benchmark-owner', baseDraftUpdatedAt: new Date(item.expectedUpdatedAt), sourceBundleHash: 'fixture-hash',
      sourceBundle: [], fields: item.manualBaseline.fields, citations: [{ sourceId: item.sourceId }], status: 'PROPOSED',
      provider: 'gemini', model: process.env.DRAFT_ASSISTANCE_GEMINI_MODEL || 'unknown', promptVersion: 'p23-one-call-v1',
      schemaVersion: 'p23-draft-v1', usage: {}, appliedAt: null, appliedUpdatedAt: null, createdAt: new Date(), updatedAt: new Date(),
    };
    const replay = await new DraftAssistanceService(casePrisma(item, { existing })).createProposal(requestInput(item), { userId: 'p23-benchmark-owner', role: 'CREATOR', requestId: 'negative-replay' });
    results.push({ id: 'request-replay-dedupe', expectedCode: 'REPLAY_SAFE', actualCode: replay.id === 'existing-proposal' ? 'REPLAY_SAFE' : 'WRONG_PROPOSAL', pass: replay.id === 'existing-proposal' });
  } finally {
    globalThis.fetch = originalFetch;
  }

  return results;
}

async function prepareArtifacts(cases: BenchmarkCase[], preserveReview = false): Promise<void> {
  await fs.mkdir(evidenceDir, { recursive: true });
  await writeJson(casesPath, cases);
  await writeJson(manifestPath, {
    benchmarkVersion: P23_BENCHMARK_VERSION,
    protocolVersion: P23_PROTOCOL_VERSION,
    frozenAt: P23_BASE_UPDATED_AT,
    corpusHash: corpusHash(cases),
    caseCount: cases.length,
    developmentCases: cases.filter((item) => item.split === 'development').length,
    heldOutCases: cases.filter((item) => item.split === 'held-out').length,
    repeatsPerHeldOutCase: 3,
    budget: P23_BUDGET,
    rubric: P23_RUBRIC,
    reviewer: { status: 'PENDING', role: 'independent domain reviewer / project owner sign-off' },
    dataPolicy: 'Synthetic benchmark excerpts derived from the approved Phase 22 canonical content; no learner PII, secrets, submissions, answer keys, or published proposal writes.',
  });
  if (!preserveReview || !(await fs.stat(reviewPath).catch(() => null))) {
    await fs.writeFile(reviewPath, renderReviewTemplate(cases, []), 'utf8');
  }
  await fs.writeFile(readmePath, [
    '# Phase 23 P23-03 benchmark evidence',
    '',
    'Protocol: ' + P23_PROTOCOL_VERSION,
    'Corpus: ' + cases.length + ' cases, 16 development + 8 held-out; corpus hash is recorded in manifest.json.',
    `Provider budget: ${P23_BUDGET.maxProviderCalls} calls maximum, ${P23_BUDGET.maxOutputTokens} output tokens/request, ${P23_BUDGET.timeoutMs}ms timeout, USD ${P23_BUDGET.costCapUsd} cap.`,
    '',
    'Run `pnpm exec tsx scripts/phase23-benchmark.ts run` from the repository root after reviewing the frozen manifest.',
    'If a run is interrupted by quota, use `pnpm exec tsx scripts/phase23-benchmark.ts resume`; it skips recorded run IDs.',
    'The runner uses the real Course Service DraftAssistanceService boundary with a mocked Prisma persistence boundary. It never writes proposals to the database.',
    'Human review is required for held-out AI rows and manual baseline rows in `review-template.csv`; blank scores are not treated as passing scores.',
  ].join('\n') + '\n', 'utf8');
}

async function runBenchmark(cases: BenchmarkCase[], resume = false): Promise<void> {
  if (process.env.DRAFT_ASSISTANCE_ENABLED?.trim().toLowerCase() !== 'true' || process.env.DRAFT_ASSISTANCE_PROVIDER?.trim() !== 'gemini') {
    throw new Error('P23 benchmark requires DRAFT_ASSISTANCE_ENABLED=true and DRAFT_ASSISTANCE_PROVIDER=gemini in the Course Service environment');
  }
  await fs.mkdir(evidenceDir, { recursive: true });
  const existingContent = resume ? await fs.readFile(runsPath, 'utf8').catch(() => '') : '';
  const runs: BenchmarkRun[] = existingContent.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line) as BenchmarkRun);
  if (!resume) await fs.writeFile(runsPath, '', 'utf8');
  const targets = [
    ...cases.filter((item) => item.split === 'development').map((item) => ({ item, runNumber: 1 })),
    ...cases.filter((item) => item.split === 'held-out').flatMap((item) => [1, 2, 3].map((runNumber) => ({ item, runNumber }))),
  ].filter((target) => !runs.some((run) => run.runId === `p23-${target.item.caseId}-run-${target.runNumber}`));
  if (targets.length > P23_BUDGET.maxProviderCalls) throw new Error(`Benchmark call plan exceeds frozen cap: ${targets.length} > ${P23_BUDGET.maxProviderCalls}`);

  for (const [index, target] of targets.entries()) {
    const result = await runOne(target.item, target.runNumber);
    runs.push(result);
    await fs.appendFile(runsPath, `${JSON.stringify(result)}\n`, 'utf8');
    const status = result.status === 'ok' ? `ok ${result.latencyMs}ms` : `error ${result.error?.code || 'UNKNOWN'}`;
    console.log(`[${index + 1}/${targets.length}] ${target.item.caseId} run=${target.runNumber} ${status}`);
  }

  await finalizeEvidence(cases, runs, false);
}

async function finalizeEvidence(cases: BenchmarkCase[], runs: BenchmarkRun[], partial: boolean): Promise<void> {
  const negative = await runNegativeSuite(cases);
  await writeJson(negativePath, { generatedAt: new Date().toISOString(), results: negative, pass: negative.every((item) => item.pass === true) });
  const technical = summarizeRuns(runs);
  await writeJson(summaryPath, {
    benchmarkVersion: P23_BENCHMARK_VERSION,
    protocolVersion: P23_PROTOCOL_VERSION,
    generatedAt: new Date().toISOString(),
    model: process.env.DRAFT_ASSISTANCE_GEMINI_MODEL || 'UNKNOWN',
    corpusHash: corpusHash(cases),
    budget: P23_BUDGET,
    expectedProviderRuns: P23_BUDGET.maxProviderCalls,
    partial,
    technical,
    negativeSuite: { total: negative.length, passed: negative.filter((item) => item.pass === true).length, failed: negative.filter((item) => item.pass !== true).length },
    disposition: 'DEFER',
    dispositionReason: partial
      ? 'Benchmark was stopped after provider rate limiting; complete the remaining frozen runs before human review and promotion decision.'
      : 'Technical provider runs are recorded, but human review, manual timing, and verified provider cost evidence are pending.',
  });
  await fs.writeFile(reviewPath, renderReviewTemplate(cases, runs), 'utf8');
}

async function main(): Promise<void> {
  const command = process.argv[2] || 'prepare';
  if (command === 'run' || command === 'resume') {
    throw new Error('P23 direct-provider measurement is retired; use an approved keyless AI Service capability.');
  }
  await loadServiceEnv();
  const cases = buildBenchmarkCases(PHASE22_CANONICAL_PACKS);
  if (command === 'prepare') {
    await prepareArtifacts(cases);
    console.log(JSON.stringify({ status: 'prepared', evidenceDir, caseCount: cases.length, corpusHash: corpusHash(cases) }));
    return;
  }
  if (command === 'run') {
    await prepareArtifacts(cases);
    await runBenchmark(cases);
    console.log(JSON.stringify({ status: 'completed', evidenceDir, summaryPath, reviewPath }));
    return;
  }
  if (command === 'resume') {
    await prepareArtifacts(cases, true);
    await runBenchmark(cases, true);
    console.log(JSON.stringify({ status: 'resumed', evidenceDir, summaryPath, reviewPath }));
    return;
  }
  if (command === 'summarize') {
    const content = await fs.readFile(runsPath, 'utf8').catch(() => '');
    const runs = content.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line) as BenchmarkRun);
    await finalizeEvidence(cases, runs, runs.length < P23_BUDGET.maxProviderCalls);
    console.log(JSON.stringify({ status: 'summarized', evidenceDir, observedRuns: runs.length, summaryPath, reviewPath }));
    return;
  }
  throw new Error(`Unknown command: ${command}. Use prepare, run, resume, or summarize.`);
}

main().catch((error: unknown) => {
  const typed = error as { message?: string };
  console.error(JSON.stringify({ status: 'failed', message: typed.message || 'Benchmark failed' }));
  process.exitCode = 1;
});
