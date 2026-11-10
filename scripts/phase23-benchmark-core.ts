import crypto from 'node:crypto';
import type { Phase22CanonicalPack, Phase22CanonicalUnit } from './phase22-canonical-content.ts';
import { sourceIdForReference, type DraftAssistanceFields, type DraftAssistanceSourceBundleItem } from '../services/catalog-service/src/draft-assistance/draft-assistance.schema.ts';

export const P23_BENCHMARK_VERSION = 'p23-03-v1';
export const P23_PROTOCOL_VERSION = 'p23-01-freeze-2026-09-20';
export const P23_BASE_UPDATED_AT = '2026-09-20T10:00:00.000Z';

export const P23_BUDGET = {
  maxProviderCalls: 40,
  maxOutputTokens: 4_000,
  timeoutMs: 30_000,
  costCapUsd: 2,
  retries: 0,
} as const;

export const P23_RUBRIC = [
  { key: 'correctness', label: 'Correctness', scale: '0-2' },
  { key: 'sourceSupport', label: 'Source support', scale: '0-2' },
  { key: 'alignment', label: 'Claim/unit alignment', scale: '0-2' },
  { key: 'clarity', label: 'Clarity', scale: '0-2' },
  { key: 'usefulness', label: 'Usefulness after light edit', scale: '0-2' },
] as const;

export type BenchmarkCase = {
  caseId: string;
  packKey: string;
  packTitle: string;
  unitKey: string;
  unitTitle: string;
  conceptKey: string;
  split: 'development' | 'held-out';
  variant: 'core' | 'boundary';
  learnerLevel: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
  packVersionId: string;
  unitId: string;
  expectedUpdatedAt: string;
  claim: string;
  unitOutline: string;
  sourceBundle: DraftAssistanceSourceBundleItem[];
  sourceId: string;
  expectedChecklist: string[];
  manualBaseline: {
    fields: DraftAssistanceFields;
    activeEffortMinutes: null;
    elapsedMinutes: null;
    reviewerId: null;
  };
};

export type BenchmarkRun = {
  runId: string;
  caseId: string;
  split: BenchmarkCase['split'];
  condition: 'ai';
  status: 'ok' | 'error';
  startedAt: string;
  finishedAt: string;
  latencyMs: number;
  provider?: string;
  model?: string;
  fields?: DraftAssistanceFields;
  citations?: Array<{ sourceId: string; locator?: string }>;
  usage?: Record<string, unknown>;
  error?: { code: string; status: number; message: string };
};

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function sourceExcerpt(pack: Phase22CanonicalPack, unit: Phase22CanonicalUnit): string {
  return [
    `Approved benchmark source for ${pack.title}.`,
    `Unit: ${unit.title}.`,
    `Core claim: ${unit.summary}`,
    `Mental model: ${unit.mentalModel}`,
    `Examples: ${unit.examples.join(' | ')}`,
    `Counterexamples: ${unit.counterexamples.join(' | ')}`,
    `Misconceptions: ${unit.misconceptions.join(' | ')}`,
    `Tradeoffs: ${unit.tradeoffs.join(' | ')}`,
    `Verification cues: ${unit.verificationCues.join(' | ')}`,
  ].join('\n');
}

function baselineFields(unit: Phase22CanonicalUnit): DraftAssistanceFields {
  return {
    summary: unit.summary,
    mentalModel: unit.mentalModel,
    examples: unit.examples,
    counterexamples: unit.counterexamples,
    misconceptions: unit.misconceptions,
    tradeoffs: unit.tradeoffs,
    verificationCues: unit.verificationCues,
  };
}

export function buildBenchmarkCases(packs: Phase22CanonicalPack[]): BenchmarkCase[] {
  return packs.flatMap((pack) => pack.units.flatMap((unit, unitIndex) => (['core', 'boundary'] as const).map((variant, variantIndex) => {
    const ordinal = unitIndex * 2 + variantIndex;
    const sourceBundle = [{
      title: unit.source.title,
      uri: unit.source.uri,
      version: unit.source.version,
      locator: unit.source.locator,
      excerpt: sourceExcerpt(pack, unit),
    }];
    const sourceId = sourceIdForReference(sourceBundle[0].uri, sourceBundle[0].version, sourceBundle[0].locator);
    const split = ordinal < 4 ? 'development' : 'held-out';
    const learnerLevel = unitIndex === 0 ? 'BEGINNER' : unitIndex === 1 ? 'INTERMEDIATE' : 'ADVANCED';
    const claim = variant === 'core'
      ? `Explain the central learning claim for ${unit.title}.`
      : `Explain when the idea in ${unit.title} applies and when it should not be applied.`;
    const unitOutline = [
      pack.description,
      `Focus unit: ${unit.title}.`,
      unit.prerequisiteKeys.length > 0 ? `Prerequisites: ${unit.prerequisiteKeys.join(', ')}.` : 'Prerequisites: none.',
      variant === 'boundary' ? 'The draft must make limits and counterexamples explicit.' : 'The draft must make the core mental model explicit.',
    ].join(' ');

    return {
      caseId: `p23-${slug(pack.key)}-${slug(unit.key)}-${variant}`,
      packKey: pack.key,
      packTitle: pack.title,
      unitKey: unit.key,
      unitTitle: unit.title,
      conceptKey: unit.conceptKey,
      split,
      variant,
      learnerLevel,
      packVersionId: `p23-benchmark-${slug(pack.key)}`,
      unitId: `p23-${slug(pack.key)}-${slug(unit.key)}`,
      expectedUpdatedAt: P23_BASE_UPDATED_AT,
      claim,
      unitOutline,
      sourceBundle,
      sourceId,
      expectedChecklist: [
        `Ground the summary in: ${unit.summary}`,
        `Preserve the mental model: ${unit.mentalModel}`,
        `Include a boundary or counterexample: ${unit.counterexamples[0] || 'state when the rule does not apply'}`,
        `Include a verification cue: ${unit.verificationCues[0] || 'name observable evidence'}`,
        `Cite source locator: ${unit.source.locator}`,
      ],
      manualBaseline: {
        fields: baselineFields(unit),
        activeEffortMinutes: null,
        elapsedMinutes: null,
        reviewerId: null,
      },
    } satisfies BenchmarkCase;
  })));
}

export function corpusHash(cases: BenchmarkCase[]): string {
  return crypto.createHash('sha256').update(JSON.stringify(cases)).digest('hex');
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

export function summarizeRuns(runs: BenchmarkRun[]) {
  const successful = runs.filter((run) => run.status === 'ok');
  const failed = runs.filter((run) => run.status === 'error');
  const tokenCounts = successful
    .map((run) => run.usage?.totalTokenCount)
    .filter((value): value is number => typeof value === 'number');
  const errorCounts = failed.reduce<Record<string, number>>((counts, run) => {
    const code = run.error?.code || 'UNKNOWN';
    counts[code] = (counts[code] || 0) + 1;
    return counts;
  }, {});

  return {
    totalRuns: runs.length,
    successfulRuns: successful.length,
    failedRuns: failed.length,
    successRate: runs.length === 0 ? null : successful.length / runs.length,
    latencyMs: {
      median: median(successful.map((run) => run.latencyMs)),
      min: successful.length === 0 ? null : Math.min(...successful.map((run) => run.latencyMs)),
      max: successful.length === 0 ? null : Math.max(...successful.map((run) => run.latencyMs)),
    },
    usage: {
      totalTokenCount: tokenCounts.length === successful.length ? tokenCounts.reduce((sum, value) => sum + value, 0) : 'UNKNOWN',
      observedRuns: tokenCounts.length,
      costUsd: 'UNKNOWN',
    },
    errors: errorCounts,
    humanReview: { status: 'PENDING', reviewedRows: 0 },
    qualityGate: 'NOT_ASSESSED',
    timeValueGate: 'NOT_ASSESSED',
    disposition: 'DEFER',
    blockingReasons: [
      'Human reviewer has not scored held-out AI outputs and manual baselines.',
      'Manual active-effort and elapsed-time measurements are still blank.',
      'Provider usage does not expose a verified USD cost in this run.',
    ],
  } as const;
}

export function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function renderReviewTemplate(cases: BenchmarkCase[], runs: BenchmarkRun[]): string {
  const headers = [
    'caseId', 'split', 'condition', 'runId', 'model', 'status', 'correctness_0_2', 'sourceSupport_0_2',
    'alignment_0_2', 'clarity_0_2', 'usefulness_0_2', 'criticalDefect', 'fabricatedCitation',
    'lightEditOnly', 'activeEffortMinutes', 'elapsedMinutes', 'reviewerId', 'reviewNotes',
  ];
  const rows = [headers.join(',')];
  const byId = new Map(cases.map((item) => [item.caseId, item]));

  for (const run of runs.filter((item) => item.split === 'held-out')) {
    rows.push([
      run.caseId, run.split, run.condition, run.runId, run.model || '', run.status,
      '', '', '', '', '', '', '', '', '', '', '', '', '',
    ].map(csvCell).join(','));
  }
  for (const item of cases.filter((benchmarkCase) => benchmarkCase.split === 'held-out')) {
    rows.push([
      item.caseId, item.split, 'manual', `baseline-${item.caseId}`, 'manual-template', 'reference',
      '', '', '', '', '', '', '', '', item.manualBaseline.activeEffortMinutes ?? '', item.manualBaseline.elapsedMinutes ?? '', '', '',
    ].map(csvCell).join(','));
  }

  if (byId.size === 0) throw new Error('Benchmark review template requires at least one case');
  return `${rows.join('\n')}\n`;
}
