import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { careerReviewedDemand, careerSkillIdentity, groupCareerSkills, setCareerRequirementsIncluded } from '@lms/types';
import type { CareerMatchInput, CareerMatchResult, CareerRequirement, CareerSourceText, RoadmapDataset } from '@lms/types';

type MappingStatus = 'EXACT' | 'PARTIAL' | 'AMBIGUOUS' | 'UNSUPPORTED' | 'NEGATED';
interface GoldMention {
  kind: 'CV' | 'JD' | 'GOAL';
  label: string;
  mapping: MappingStatus;
  priority?: 'MUST' | 'NICE' | 'UNSPECIFIED';
  negated?: boolean;
  alternativeGroup?: string;
  scope?: string;
  itemIds?: string[];
  canonicalLabel?: string | null;
  rationale?: string;
}
interface HoldoutCase {
  id: string;
  slice: string;
  tags: string[];
  sources: Array<{ kind: 'CV' | 'JD' | 'GOAL'; text: string }>;
  gold: GoldMention[];
  expectedGap?: Record<string, string>;
  recommendation?: { expected: 'USEFUL_BASE' | 'NO_USEFUL_BASE'; acceptableRoadmapIds: string[] };
  rationale?: string;
}
interface Manifest {
  version: string;
  split: string;
  rubricVersion: string;
  rubricStatus: 'PENDING_REVIEW' | 'APPROVED';
  catalogSnapshot?: string;
  catalogSha256?: string;
  cases: HoldoutCase[];
}
interface Envelope<T> { success: boolean; code: number; message: string; data: T | null; trace_id: string; }
interface Requirement {
  id: string;
  sourceKind: string;
  start: number;
  end: number;
  label: string;
  priority: string;
  negated: boolean;
  alternativeGroup?: string;
  scope?: string;
  confirmed: boolean;
  intent: string;
  evidenceState?: 'ASSERTED' | 'UNKNOWN' | 'NOT_REQUIRED' | 'EXCLUDED';
  evidenceContext?: string;
  ambiguityReason?: string;
}
interface AnalysisResult {
  requirements: Requirement[];
  provider: { requested: boolean; used: boolean; status: string; reason?: string };
}
interface MatchResult {
  mappings: Array<{ requirementId: string; status: MappingStatus; itemIds: string[] }>;
  recommendations: Array<{ roadmapId: string; matchedWeight: number; totalWeight: number }>;
}
interface ExpectedMention { gold: GoldMention; sourceIndex: number; start: number; end: number; }

const QUALIFICATION_THRESHOLDS = {
  validSpanStructure: 1,
  mappingItemIdPrecision: 0.95,
  mappingItemIdRecallSupported: 0.85,
  uncertaintyPrecision: 0.95,
  uncertaintyRecall: 0.95,
  recommendationUsefulBaseHitRate: 0.9,
  noUsefulBaseAbstentionRate: 1,
} as const;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
interface ProviderCorpus { manifest: Manifest; hashPath: string; corpusHash: string; }

export function loadProviderCorpus(version = 'v1'): ProviderCorpus {
  if (version !== 'v1' && version !== 'v2') throw new Error('Provider evaluation supports --fixture=v1|v2.');
  return loadCorpus(version);
}

function loadCorpus(version: string): ProviderCorpus {
  const fixturesPath = path.join(root, 'services/learning-service/test/career-intelligence/fixtures');
  const fixturePath = path.join(fixturesPath, `career-intelligence-holdout-${version}.json`);
  const hashPath = path.join(fixturesPath, `career-intelligence-holdout-${version}.sha256`);
  const fixtureBytes = readFileSync(fixturePath);
  return {
    manifest: JSON.parse(fixtureBytes.toString('utf8')) as Manifest,
    hashPath,
    corpusHash: createHash('sha256').update(fixtureBytes).digest('hex'),
  };
}

const defaultCorpus = loadProviderCorpus();
const fixture = defaultCorpus.manifest;
const corpusHash = defaultCorpus.corpusHash;
const require = createRequire(import.meta.url);
const { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } = require(path.join(root, 'scripts/lib/development-identities.cjs')) as {
  loadDevelopmentIdentityEnv: () => void;
  resolveDevelopmentIdentities: () => Array<{ email: string; password: string; role: string }>;
};

export function hasApprovedRubric(manifest: Pick<Manifest, 'rubricStatus' | 'catalogSnapshot'>): boolean {
  return manifest.rubricStatus === 'APPROVED' && Boolean(manifest.catalogSnapshot?.trim());
}

export function assertCorpus(requireApprovedRubric = false, corpus: ProviderCorpus = defaultCorpus): void {
  const { manifest, hashPath, corpusHash } = corpus;
  if (manifest.cases.length !== 80 || new Set(manifest.cases.map((item) => item.id)).size !== 80) {
    throw new Error('Expected 80 unique career-intelligence corpus cases.');
  }
  for (const testCase of manifest.cases) {
    const kinds = testCase.sources.map((source) => source.kind);
    if (!testCase.sources.length || testCase.sources.length > 3 || new Set(kinds).size !== kinds.length
      || testCase.sources.some((source) => !source.text.trim())) throw new Error(`Invalid sources in ${testCase.id}.`);
    for (const gold of testCase.gold) {
      if (!testCase.sources.some((source) => source.kind === gold.kind && source.text.includes(gold.label))) {
        throw new Error(`Gold span not found in ${testCase.id}; review the rubric before qualification.`);
      }
    }
  }
  if (!requireApprovedRubric) return;
  if (!hasApprovedRubric(manifest)) {
    throw new Error('Provider run blocked: the reviewed rubric and public catalog snapshot are not approved.');
  }
  if (!existsSync(hashPath) || !sameSha256(readFileSync(hashPath, 'utf8').trim(), corpusHash)) {
    throw new Error('Provider run blocked: the approved corpus does not match its frozen SHA-256 sidecar.');
  }
  if (manifest.cases.some((item) => !item.recommendation
    || !Array.isArray(item.recommendation.acceptableRoadmapIds)
    || item.gold.some((gold) => !Array.isArray(gold.itemIds)))) {
    throw new Error('Provider run blocked: mapping IDs and recommendation gold are incomplete.');
  }
}

function expectedMentions(testCase: HoldoutCase): ExpectedMention[] {
  const cursors = new Map<string, number>();
  return testCase.gold.flatMap((gold) => {
    const sourceIndex = testCase.sources.findIndex((source) => source.kind === gold.kind);
    const source = testCase.sources[sourceIndex];
    if (!source) return [];
    const cursor = cursors.get(gold.kind) ?? 0;
    let start = source.text.indexOf(gold.label, cursor);
    if (start < 0) start = source.text.indexOf(gold.label);
    if (start < 0) return [];
    cursors.set(gold.kind, start + gold.label.length);
    return [{ gold, sourceIndex, start, end: start + gold.label.length }];
  });
}

function canonical(value: string | undefined): string { return (value ?? '').trim().toLocaleLowerCase(); }

export function scoreHoldoutCase(testCase: HoldoutCase, analysis: AnalysisResult, match: MatchResult | null, version?: 2) {
  const expected = expectedMentions(testCase);
  const predictions = analysis.requirements;
  const matchedGold = new Set<number>();
  const aligned = new Map<string, { gold: GoldMention; prediction: Requirement; mapping: MatchResult['mappings'][number] | undefined }>();
  let fieldCorrect = 0;
  let canonicalCorrect = 0;
  let canonicalPredicted = 0;
  const contextLabels: Array<{ field: string; expected: string; predicted: string }> = [];
  let scopeCompared = 0;
  let scopeCorrect = 0;
  let mappingStatusCorrect = 0;
  let goldMappingIds = 0;
  let predictedMappingIds = 0;
  let correctMappingIds = 0;
  let goldUncertain = 0;
  let predictedUncertain = 0;
  let correctUncertain = 0;
  const mappingStatusConfusion: Array<{ gold: string; predicted: string; count: number }> = [];
  const addConfusion = (gold: string, predicted: string) => {
    const previous = mappingStatusConfusion.find((item) => item.gold === gold && item.predicted === predicted);
    if (previous) previous.count += 1;
    else mappingStatusConfusion.push({ gold, predicted, count: 1 });
  };
  const goldPairs = new Set<string>();
  const predictedPairs = new Set<string>();

  for (const gold of expected) {
    for (const itemId of gold.gold.itemIds ?? []) goldPairs.add(`${gold.sourceIndex}:${gold.start}:${gold.end}:${itemId}`);
    if (gold.gold.mapping === 'AMBIGUOUS' || gold.gold.mapping === 'UNSUPPORTED') goldUncertain += 1;
  }
  for (const prediction of predictions) {
    if (!prediction.ambiguityReason) canonicalPredicted += 1;
    const sourceIndex = testCase.sources.findIndex((source) => source.kind === prediction.sourceKind);
    const predictionMapping = match?.mappings.find((mapping) => mapping.requirementId === prediction.id)
      ?? (prediction.negated ? { requirementId: prediction.id, status: 'NEGATED' as const, itemIds: [] }
        : version === 2 && prediction.ambiguityReason ? { requirementId: prediction.id, status: 'AMBIGUOUS' as const, itemIds: [] } : undefined);
    for (const itemId of predictionMapping?.itemIds ?? []) predictedPairs.add(`${sourceIndex}:${prediction.start}:${prediction.end}:${itemId}`);
    const goldIndex = expected.findIndex((item, index) => !matchedGold.has(index)
      && item.sourceIndex === sourceIndex && item.start === prediction.start && item.end === prediction.end && item.gold.label === prediction.label);
    if (goldIndex < 0) {
      contextLabels.push({ field: 'priority', expected: 'UNLABELED', predicted: prediction.priority },
        { field: 'negation', expected: 'UNLABELED', predicted: String(prediction.negated) });
      if (predictionMapping?.status === 'AMBIGUOUS' || predictionMapping?.status === 'UNSUPPORTED') predictedUncertain += 1;
      continue;
    }
    matchedGold.add(goldIndex);
    const goldMention = expected[goldIndex]!;
    const gold = goldMention.gold;
    if (gold.canonicalLabel && !prediction.ambiguityReason
      && canonical(careerSkillIdentity(prediction.label).label) === canonical(gold.canonicalLabel)) canonicalCorrect += 1;
    if (gold.priority !== undefined) contextLabels.push({ field: 'priority', expected: gold.priority, predicted: prediction.priority });
    contextLabels.push({ field: 'negation', expected: String(Boolean(gold.negated)), predicted: String(prediction.negated) });
    const key = `${prediction.sourceKind}:${prediction.start}:${prediction.end}`;
    const groupPeers = gold.alternativeGroup
      ? expected.filter((item) => item.gold.kind === gold.kind && item.gold.alternativeGroup === gold.alternativeGroup)
      : [];
    const groupCorrect = gold.alternativeGroup
      ? Boolean(prediction.alternativeGroup && groupPeers.length > 1 && groupPeers.every((peer) => {
          const peerPrediction = predictions.find((item) => item.sourceKind === peer.gold.kind && item.label === peer.gold.label && item.start === peer.start);
          return peerPrediction?.alternativeGroup === prediction.alternativeGroup;
        }))
      : !prediction.alternativeGroup;
    const scopeMatches = canonical(prediction.scope) === canonical(gold.scope);
    if (gold.scope !== undefined) scopeCompared += 1;
    if (scopeMatches && gold.scope !== undefined) scopeCorrect += 1;
    const statusMatches = predictionMapping?.status === gold.mapping;
    if (statusMatches) mappingStatusCorrect += 1;
    const predictedIds = [...(predictionMapping?.itemIds ?? [])].sort();
    const expectedIds = [...(gold.itemIds ?? [])].sort();
    if (scopeMatches && statusMatches) {
      for (const itemId of new Set(predictedIds)) if (expectedIds.includes(itemId)) correctMappingIds += 1;
    }
    const idsCorrect = expectedIds.length === predictedIds.length && expectedIds.every((itemId, index) => itemId === predictedIds[index]);
    const fieldsCorrect = (gold.priority === undefined || prediction.priority === gold.priority)
      && prediction.negated === Boolean(gold.negated) && groupCorrect && scopeMatches && statusMatches && idsCorrect;
    if (fieldsCorrect) fieldCorrect += 1;
    if (predictionMapping) addConfusion(gold.mapping, predictionMapping.status);
    else addConfusion(gold.mapping, 'MAPPING_ERROR');
    if ((gold.mapping === 'AMBIGUOUS' || gold.mapping === 'UNSUPPORTED') && statusMatches) correctUncertain += 1;
    if (predictionMapping?.status === 'AMBIGUOUS' || predictionMapping?.status === 'UNSUPPORTED') predictedUncertain += 1;
    aligned.set(key, { gold, prediction, mapping: predictionMapping });
  }
  for (const [index, item] of expected.entries()) {
    if (matchedGold.has(index)) continue;
    addConfusion(item.gold.mapping, 'MISSING');
    if (item.gold.priority !== undefined) contextLabels.push({ field: 'priority', expected: item.gold.priority, predicted: 'MISSING' });
    contextLabels.push({ field: 'negation', expected: String(Boolean(item.gold.negated)), predicted: 'MISSING' });
  }
  goldMappingIds = goldPairs.size;
  predictedMappingIds = predictedPairs.size;

  const validSpans = predictions.every((prediction) => {
    const source = testCase.sources.find((item) => item.kind === prediction.sourceKind);
    return Boolean(source && prediction.start >= 0 && prediction.end > prediction.start
      && source.text.slice(prediction.start, prediction.end) === prediction.label);
  });
  const recommendationIds = match?.recommendations.slice(0, 3).map((item) => item.roadmapId) ?? [];
  const accepted = testCase.recommendation?.acceptableRoadmapIds ?? [];
  const recommendationHit = match && testCase.recommendation
    ? testCase.recommendation.expected === 'USEFUL_BASE'
      ? recommendationIds.some((id) => accepted.includes(id))
      : testCase.recommendation.expected === 'NO_USEFUL_BASE' && recommendationIds.length === 0
    : undefined;
  const matchableRequirements = productMatchRequirements(analysis.requirements);
  const isCvOnlyReview = matchableRequirements.length > 0 && matchableRequirements.every((requirement) =>
    requirement.sourceKind === 'CV' && requirement.confirmed && requirement.intent === 'REVIEW');
  const recommendationRubricConflict = Boolean(match && testCase.recommendation?.expected === 'NO_USEFUL_BASE'
    && isCvOnlyReview && recommendationIds.length > 0);
  return {
    goldMentions: expected.length,
    predictedMentions: predictions.length,
    canonicalCorrect,
    canonicalPredicted,
    contextLabels,
    exactSpans: matchedGold.size,
    fieldCorrect,
    scopeCompared,
    scopeCorrect,
    mappingStatusCorrect,
    goldMappingIds,
    predictedMappingIds,
    correctMappingIds,
    goldUncertain,
    predictedUncertain,
    correctUncertain,
    mappingStatusConfusion,
    spansValid: validSpans,
    recommendationExpected: testCase.recommendation?.expected,
    recommendationIds,
    recommendationHit,
    recommendationRubricConflict,
    recommendationPrecisionCount: recommendationIds.filter((id) => accepted.includes(id)).length,
    recommendationGoldCount: accepted.length,
    alignedMentions: aligned.size,
  };
}

function sleep(ms: number): Promise<void> { return new Promise((resolve) => setTimeout(resolve, ms)); }

export async function runOfflineEvaluation(
  cases: HoldoutCase[],
  dataset: RoadmapDataset,
  extract: (sources: CareerSourceText[], dataset: RoadmapDataset, version?: 2) => CareerRequirement[],
  match: (dataset: RoadmapDataset, input: CareerMatchInput) => Promise<CareerMatchResult>,
  version?: 2,
): Promise<Record<string, unknown>> {
  const records = [];
  const extractTimes: number[] = [];
  const matchTimes: number[] = [];
  const gapLabels: Array<{ expected: string; predicted: string }> = [];
  const roleIds = new Set(dataset.roadmaps.filter((roadmap) =>
    roadmap.kind === 'ROLE_BASED' && (roadmap.status === 'PREVIEW' || roadmap.status === 'SUPPORTED')).map(({ id }) => id));
  const reviewedRoleCases = cases.filter(({ recommendation }) => recommendation?.expected === 'USEFUL_BASE'
    && recommendation.acceptableRoadmapIds.some((id) => roleIds.has(id)));
  for (const testCase of cases) {
    const started = performance.now();
    const extracted = extract(testCase.sources, dataset, version);
    extractTimes.push(performance.now() - started);
    const extractedRequirements = version === 2 ? setCareerRequirementsIncluded(extracted, true) : productSelectedRequirements(extracted);
    const kinds = testCase.sources.map((source) => source.kind);
    if (version === 2 && testCase.expectedGap) {
      const skills = groupCareerSkills(extracted, kinds);
      for (const [label, expected] of Object.entries(testCase.expectedGap)) {
        const skill = skills.find((entry) => canonical(entry.label) === canonical(label));
        const job = skill?.evidence.filter((entry) => entry.sourceKind === 'JD') ?? [];
        const state = job.length && job.every((entry) => entry.evidenceState === 'NOT_REQUIRED' || entry.evidenceState === 'EXCLUDED')
          ? 'NOT_REQUIRED' : ({ EVIDENCED: 'COVERED', MISSING: 'GAP', REVIEW: 'REVIEW_REQUIRED' } as Record<string, string>)[skill?.gap ?? ''] ?? 'MISSING';
        const normalized = expected === 'PARTIAL' || expected === 'UNKNOWN' ? 'REVIEW_REQUIRED' : expected === 'ALTERNATIVE_SATISFIED' ? 'COVERED' : expected;
        gapLabels.push({ expected: normalized, predicted: state });
      }
    }
    const matchRequirements = version === 2
      ? extractedRequirements.filter((requirement) => requirement.confirmed)
      : productMatchRequirements(extractedRequirements);
    const analysis: AnalysisResult = {
      requirements: extractedRequirements,
      provider: { requested: false, used: false, status: 'OFF' },
    };
    let matched: MatchResult | null = { mappings: [], recommendations: [] };
    let status = 'OFFLINE_SCORED';
    if (matchRequirements.length) {
      const matchStarted = performance.now();
      try {
        matched = await match(dataset, { requirements: matchRequirements, ...(version === 2 ? { version } : {}) });
        if (version === 2) {
          const demand = careerReviewedDemand(extractedRequirements, kinds);
          matched = { ...matched, recommendations: demand.length ? (await match(dataset, { version, requirements: demand })).recommendations : [] };
        }
      } catch (error) {
        matched = null;
        status = error instanceof Error ? error.message : 'MATCH_FAILED';
      } finally {
        matchTimes.push(performance.now() - matchStarted);
      }
    }
    const result = { status, elapsedMs: performance.now() - started, provider: analysis.provider, score: scoreHoldoutCase(testCase, analysis, matched, version) };
    records.push({ id: testCase.id, slice: testCase.slice, baseline: result, provider: result, matchRequestMade: matchRequirements.length > 0 });
  }
  return {
    mode: 'OFFLINE_DETERMINISTIC',
    analysisVersion: version ?? 1,
    extractMs: latencyPercentiles(extractTimes),
    matchMs: latencyPercentiles(matchTimes),
    gap: macroF1(gapLabels),
    roleRecommendationAudit: {
      usefulCasesWithRoleGold: reviewedRoleCases.length,
      usefulCasesWithoutRoleGold: cases.filter(({ recommendation }) => recommendation?.expected === 'USEFUL_BASE').length - reviewedRoleCases.length,
      hitsOnRoleGold: reviewedRoleCases.filter(({ id, recommendation }) =>
        records.find((row) => row.id === id)?.baseline.score.recommendationIds.some((roadmapId) =>
          roleIds.has(roadmapId) && recommendation?.acceptableRoadmapIds.includes(roadmapId))).length,
    },
    ...aggregate(records, 'baseline', cases),
    perCase: records.map(({ id, slice, baseline, matchRequestMade }) => ({ id, slice, status: baseline.status, matchRequestMade, score: baseline.score })),
  };
}

function macroF1(labels: Array<{ expected: string; predicted: string }>) {
  const byClass = [...new Set(labels.map((row) => row.expected).filter((label) => label !== 'UNLABELED'))].map((label) => {
    const expected = labels.filter((row) => row.expected === label).length;
    const predicted = labels.filter((row) => row.predicted === label).length;
    const correct = labels.filter((row) => row.expected === label && row.predicted === label).length;
    return { label, expected, predicted, correct, f1: 2 * correct / (expected + predicted) };
  });
  return { sampleCount: labels.length, byClass, macroF1: byClass.length ? byClass.reduce((sum, row) => sum + row.f1, 0) / byClass.length : null };
}

function latencyPercentiles(times: number[]) {
  const sorted = [...times].sort((left, right) => left - right);
  const percentile = (p: number) => sorted[Math.ceil(sorted.length * p) - 1] ?? null;
  return { samples: sorted.length, p50: percentile(0.5), p95: percentile(0.95) };
}

function productSelectedRequirements(requirements: Requirement[]): Requirement[] {
  return requirements.map((requirement) => ({
    ...requirement,
    ...(requirement.confirmed && ['LEARN', 'REVIEW'].includes(requirement.intent) ? {} : requirement.negated || requirement.evidenceState === 'NOT_REQUIRED'
      ? {}
      : {
          confirmed: true,
          intent: requirement.sourceKind === 'CV' && requirement.evidenceState === 'ASSERTED' ? 'REVIEW' : 'LEARN',
        }),
  }));
}

export function productMatchRequirements(requirements: Requirement[]): Requirement[] {
  return productSelectedRequirements(requirements).filter((requirement) =>
    requirement.confirmed && !requirement.negated && requirement.intent !== 'UNDECIDED' && requirement.label.trim());
}

interface HoldoutTokenPair { accessToken: string; refreshToken: string; }

export function createHoldoutAccessTokenProvider(
  initial: HoldoutTokenPair,
  refresh: (refreshToken: string) => Promise<HoldoutTokenPair>,
  now: () => number = Date.now,
): () => Promise<string> {
  let tokens = initial;
  return async () => {
    const payload = tokens.accessToken.split('.')[1];
    let expiresAt = 0;
    try {
      expiresAt = Number((JSON.parse(Buffer.from(payload ?? '', 'base64url').toString('utf8')) as { exp?: unknown }).exp) * 1000;
    } catch { /* Invalid or opaque access token: refresh it before use. */ }
    if (!Number.isFinite(expiresAt) || expiresAt - now() <= 60_000) tokens = await refresh(tokens.refreshToken);
    return tokens.accessToken;
  };
}

async function request<T>(baseUrl: string, pathName: string, token: string | undefined, method = 'GET', input?: unknown): Promise<{ response: Response; body: Envelope<T> }> {
  const response = await fetch(new URL(pathName, baseUrl), {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(input === undefined ? {} : { body: JSON.stringify(input) }),
    signal: AbortSignal.timeout(30_000),
  });
  const body = await response.json() as Envelope<T>;
  if (body.code !== response.status || body.success !== response.ok || typeof body.trace_id !== 'string') throw new Error(`INVALID_ENVELOPE_${response.status}`);
  return { response, body };
}

export async function matchRequirements(baseUrl: string, getAccessToken: () => Promise<string>, analysis: AnalysisResult): Promise<MatchResult> {
  const requirements = productMatchRequirements(analysis.requirements);
  if (!requirements.length) return { mappings: [], recommendations: [] };
  const result = await request<MatchResult>(baseUrl, '/learning/api/roadmap-intelligence/match', await getAccessToken(), 'POST', { requirements });
  if (!result.response.ok || !result.body.data) throw new Error(`MATCH_HTTP_${result.response.status}`);
  return result.body.data;
}

async function summarizeAnalysis(baseUrl: string, getAccessToken: () => Promise<string>, testCase: HoldoutCase, analysis: AnalysisResult, elapsedMs: number) {
  const productAnalysis = { ...analysis, requirements: productSelectedRequirements(analysis.requirements) };
  try {
    const matched = await matchRequirements(baseUrl, getAccessToken, productAnalysis);
    return { status: 'SCORED', elapsedMs, provider: analysis.provider, score: scoreHoldoutCase(testCase, productAnalysis, matched) };
  } catch (error) {
    return { status: error instanceof Error ? error.message : 'MATCH_FAILED', elapsedMs, provider: analysis.provider, score: scoreHoldoutCase(testCase, productAnalysis, null) };
  }
}

function summarizeFailure(status: string) {
  return { status, elapsedMs: null, provider: null, score: null };
}

export function aggregate(records: Array<{ id: string; slice: string; baseline: ReturnType<typeof summarizeFailure> | Awaited<ReturnType<typeof summarizeAnalysis>>; provider: ReturnType<typeof summarizeFailure> | Awaited<ReturnType<typeof summarizeAnalysis>> }>, side: 'baseline' | 'provider', cases: HoldoutCase[] = fixture.cases, includePerSlice = true): Record<string, unknown> {
  const outputs = records.map((record) => record[side].score).filter((score): score is NonNullable<typeof score> => score !== null);
  const sums = outputs.reduce((total, score) => ({
    predicted: total.predicted + score.predictedMentions,
    exact: total.exact + score.exactSpans,
    fields: total.fields + score.fieldCorrect,
    scopeCompared: total.scopeCompared + score.scopeCompared,
    scopeCorrect: total.scopeCorrect + score.scopeCorrect,
    mappingStatusCorrect: total.mappingStatusCorrect + score.mappingStatusCorrect,
    predictedMappingIds: total.predictedMappingIds + score.predictedMappingIds,
    correctMappingIds: total.correctMappingIds + score.correctMappingIds,
    predictedUncertain: total.predictedUncertain + score.predictedUncertain,
    correctUncertain: total.correctUncertain + score.correctUncertain,
    invalidSpans: total.invalidSpans + (score.spansValid ? 0 : 1),
    usefulBaseHits: total.usefulBaseHits + (score.recommendationExpected === 'USEFUL_BASE' && score.recommendationHit === true ? 1 : 0),
    noUsefulBaseAbstentions: total.noUsefulBaseAbstentions + (score.recommendationExpected === 'NO_USEFUL_BASE' && score.recommendationHit === true ? 1 : 0),
    recommendationCorrectIds: total.recommendationCorrectIds + score.recommendationPrecisionCount,
    recommendationPredictedIds: total.recommendationPredictedIds + score.recommendationIds.length,
    confusion: [...total.confusion, ...score.mappingStatusConfusion],
  }), {
    predicted: 0, exact: 0, fields: 0, scopeCompared: 0, scopeCorrect: 0, mappingStatusCorrect: 0,
    predictedMappingIds: 0, correctMappingIds: 0,
    predictedUncertain: 0, correctUncertain: 0, invalidSpans: 0,
    usefulBaseHits: 0, noUsefulBaseAbstentions: 0, recommendationCorrectIds: 0, recommendationPredictedIds: 0,
    confusion: [] as Array<{ gold: string; predicted: string; count: number }>,
  });
  const expected = cases.flatMap((testCase) => expectedMentions(testCase).map((mention) => ({ ...mention, slice: testCase.slice })));
  const gold = expected.length;
  const canonicalGold = expected.filter((mention) => mention.gold.canonicalLabel).length;
  const canonicalCorrect = outputs.reduce((sum, score) => sum + score.canonicalCorrect, 0);
  const canonicalPredicted = outputs.reduce((sum, score) => sum + score.canonicalPredicted, 0);
  const contextLabels = outputs.flatMap((score) => score.contextLabels);
  const scopeGold = expected.filter((mention) => mention.gold.scope !== undefined).length;
  const goldMappingIds = expected.reduce((total, mention) => total + new Set(mention.gold.itemIds ?? []).size, 0);
  const supportedMappingIds = expected.filter((mention) => mention.slice === 'SUPPORTED')
    .reduce((total, mention) => total + new Set(mention.gold.itemIds ?? []).size, 0);
  const goldUncertain = expected.filter((mention) => mention.gold.mapping === 'AMBIGUOUS' || mention.gold.mapping === 'UNSUPPORTED').length;
  const correctMappingIds = outputs.reduce((total, score) => total + score.correctMappingIds, 0);
  const supportedCorrectMappingIds = records.filter((record) => record.slice === 'SUPPORTED')
    .reduce((total, record) => total + (record[side].score?.correctMappingIds ?? 0), 0);
  const scopeCorrect = outputs.reduce((total, score) => total + score.scopeCorrect, 0);
  const validSpanCases = outputs.filter((score) => score.spansValid).length;
  const usefulBaseCases = cases.filter((testCase) => testCase.recommendation?.expected === 'USEFUL_BASE').length;
  const noUsefulBaseCases = cases.filter((testCase) => testCase.recommendation?.expected === 'NO_USEFUL_BASE').length;
  const recommendationGoldIds = cases.reduce((total, testCase) => total + (testCase.recommendation?.acceptableRoadmapIds.length ?? 0), 0);
  const rubricConflictCases = outputs.filter((score) => score.recommendationRubricConflict === true);
  const evaluationErrors = records.filter((record) => !['SCORED', 'OFFLINE_SCORED'].includes(record[side].status));
  const confusion = new Map<string, number>();
  for (const item of sums.confusion) {
    const key = `${item.gold}:${item.predicted}`;
    confusion.set(key, (confusion.get(key) ?? 0) + item.count);
  }
  const summary: Record<string, unknown> = {
    caseCount: cases.length,
    casesExpected: cases.length,
    casesScored: outputs.length,
    caseOutputCoverage: cases.length ? outputs.length / cases.length : null,
    goldMentions: gold,
    exactSpans: sums.exact,
    fullFieldCorrect: sums.fields,
    mentionPrecision: sums.predicted ? sums.exact / sums.predicted : null,
    mentionRecall: gold ? sums.exact / gold : null,
    canonicalMentions: canonicalGold ? { gold: canonicalGold, predicted: canonicalPredicted, correct: canonicalCorrect,
      precision: canonicalPredicted ? canonicalCorrect / canonicalPredicted : null, recall: canonicalCorrect / canonicalGold } : null,
    priority: macroF1(contextLabels.filter((row) => row.field === 'priority')),
    negation: macroF1(contextLabels.filter((row) => row.field === 'negation')),
    fullGoldMentionAccuracy: gold ? sums.fields / gold : null,
    scopeCorrect,
    scopeGold,
    scopeAccuracy: scopeGold ? scopeCorrect / scopeGold : null,
    mappingStatusAccuracy: gold ? sums.mappingStatusCorrect / gold : null,
    correctMappingItemIds: correctMappingIds,
    mappingItemIdPrecision: sums.predictedMappingIds ? sums.correctMappingIds / sums.predictedMappingIds : null,
    mappingItemIdRecall: goldMappingIds ? correctMappingIds / goldMappingIds : null,
    mappingItemIdsGold: goldMappingIds,
    mappingItemIdsPredicted: sums.predictedMappingIds,
    mappingItemIdRecallSupported: supportedMappingIds ? supportedCorrectMappingIds / supportedMappingIds : null,
    mappingItemIdsSupportedGold: supportedMappingIds,
    uncertaintyPrecision: sums.predictedUncertain ? sums.correctUncertain / sums.predictedUncertain : null,
    uncertaintyRecall: goldUncertain ? sums.correctUncertain / goldUncertain : null,
    uncertaintyGold: goldUncertain,
    uncertaintyPredicted: sums.predictedUncertain,
    uncertaintyCorrect: sums.correctUncertain,
    mappingStatusConfusion: [...confusion].map(([key, count]) => ({ mapping: key, count })),
    validSpanStructure: outputs.length === cases.length && sums.invalidSpans === 0,
    validSpanCases,
    recommendationUsefulBaseHitRate: usefulBaseCases ? sums.usefulBaseHits / usefulBaseCases : null,
    noUsefulBaseAbstentionRate: noUsefulBaseCases ? sums.noUsefulBaseAbstentions / noUsefulBaseCases : null,
    usefulBaseHits: sums.usefulBaseHits,
    usefulBaseCases,
    noUsefulBaseAbstentions: sums.noUsefulBaseAbstentions,
    noUsefulBaseCases,
    recommendationRubricConflictCount: rubricConflictCases.length,
    recommendationRubricConflictCaseIds: records.filter((record) => record[side].score?.recommendationRubricConflict === true).map((record) => record.id),
    evaluationErrorCount: evaluationErrors.length,
    evaluationErrors: evaluationErrors.map((record) => ({ id: record.id, status: record[side].status })),
    recommendationIdPrecision: sums.recommendationPredictedIds ? sums.recommendationCorrectIds / sums.recommendationPredictedIds : null,
    recommendationIdRecall: recommendationGoldIds ? sums.recommendationCorrectIds / recommendationGoldIds : null,
    recommendationIdsGold: recommendationGoldIds,
    recommendationIdsPredicted: sums.recommendationPredictedIds,
  };
  if (includePerSlice) {
    summary.perSlice = Object.fromEntries([...new Set(cases.map((testCase) => testCase.slice))].map((slice) => {
      const sliceCases = cases.filter((testCase) => testCase.slice === slice);
      const ids = new Set(sliceCases.map((testCase) => testCase.id));
      const sliceRecords = records.filter((record) => ids.has(record.id));
      const { perSlice: _ignored, ...sliceSummary } = aggregate(sliceRecords, side, sliceCases, false);
      return [slice, sliceSummary];
    }));
  }
  return summary;
}

async function main(): Promise<void> {
  if (process.argv.includes('--local')) {
    await mainOffline();
    return;
  }
  const fixtureName = process.argv.find((argument) => argument.startsWith('--fixture='))?.slice('--fixture='.length);
  const providerCorpus = loadProviderCorpus(fixtureName);
  const providerFixture = providerCorpus.manifest;
  assertCorpus(false, providerCorpus);
  if (process.argv.includes('--validate-only')) {
    process.stdout.write(`${JSON.stringify({ mode: 'VALIDATE_ONLY', rubricStatus: providerFixture.rubricStatus, version: providerFixture.version, split: providerFixture.split, cases: providerFixture.cases.length, sha256: providerCorpus.corpusHash })}\n`);
    return;
  }
  assertCorpus(true, providerCorpus);
  if (process.env.CAREER_HOLDOUT_RUN !== 'true') throw new Error('Set CAREER_HOLDOUT_RUN=true to explicitly opt in to the bounded synthetic provider evaluation.');

  loadDevelopmentIdentityEnv();
  const student = resolveDevelopmentIdentities().find((identity) => identity.role === 'STUDENT');
  if (!student) throw new Error('Reusable development Student identity is unavailable.');
  const baseUrl = process.env.GATEWAY_URL || 'http://localhost:8000';
  const login = await request<HoldoutTokenPair>(baseUrl, '/auth/login', undefined, 'POST', { email: student.email, password: student.password });
  if (!login.response.ok) throw new Error(`DEVELOPMENT_STUDENT_LOGIN_HTTP_${login.response.status}`);
  const tokens = login.body.data;
  if (!tokens?.accessToken || !tokens.refreshToken) throw new Error('Development Student login returned no token pair.');
  const getAccessToken = createHoldoutAccessTokenProvider(tokens, async (refreshToken) => {
    const result = await request<HoldoutTokenPair>(baseUrl, '/auth/refresh', undefined, 'POST', { refreshToken });
    if (!result.response.ok || !result.body.data?.accessToken || !result.body.data.refreshToken) {
      throw new Error(`DEVELOPMENT_STUDENT_TOKEN_REFRESH_HTTP_${result.response.status}`);
    }
    return result.body.data;
  });
  const capability = await request<{ provider: { id: string; model: string; configured: boolean; consentTermsAvailable: boolean; consentTermsVersion: string } }>(
    baseUrl, '/learning/api/roadmap-intelligence/capabilities', await getAccessToken(),
  );
  if (!capability.response.ok || !capability.body.data?.provider.configured || !capability.body.data.provider.consentTermsAvailable) {
    throw new Error('Career AI provider is not configured with versioned consent; no holdout calls were sent.');
  }
  const consent = { accepted: true, provider: capability.body.data.provider.id, model: capability.body.data.provider.model, termsVersion: capability.body.data.provider.consentTermsVersion };
  const records: Array<{ id: string; slice: string; baseline: ReturnType<typeof summarizeFailure> | Awaited<ReturnType<typeof summarizeAnalysis>>; provider: ReturnType<typeof summarizeFailure> | Awaited<ReturnType<typeof summarizeAnalysis>> }> = [];
  let lastProviderStart = 0;
  let stopReason: string | undefined;

  for (const testCase of providerFixture.cases) {
    let baseline: typeof records[number]['baseline'];
    try {
      const startedAt = Date.now();
      const result = await request<AnalysisResult>(baseUrl, '/learning/api/roadmap-intelligence/analyze', await getAccessToken(), 'POST', { sources: testCase.sources, useAi: false });
      baseline = result.response.ok && result.body.data
        ? await summarizeAnalysis(baseUrl, getAccessToken, testCase, result.body.data, Date.now() - startedAt)
        : summarizeFailure(`ANALYZE_HTTP_${result.response.status}`);
    } catch (error) { baseline = summarizeFailure(error instanceof Error ? error.message : 'BASELINE_FAILED'); }

    const waitMs = Math.max(0, 13_000 - (Date.now() - lastProviderStart));
    if (lastProviderStart && waitMs) await sleep(waitMs);
    let provider: typeof records[number]['provider'];
    try {
      lastProviderStart = Date.now();
      const startedAt = lastProviderStart;
      const result = await request<AnalysisResult>(baseUrl, '/learning/api/roadmap-intelligence/analyze', await getAccessToken(), 'POST', {
        sources: testCase.sources, useAi: true, requestId: randomUUID(), consent,
      });
      if (!result.response.ok || !result.body.data) {
        provider = summarizeFailure(`ANALYZE_HTTP_${result.response.status}`);
        if (result.response.status === 429) stopReason = 'HTTP_429';
      } else {
        provider = await summarizeAnalysis(baseUrl, getAccessToken, testCase, result.body.data, Date.now() - startedAt);
        if (!result.body.data.provider.used && /QUOTA|RATE_LIMIT/u.test(result.body.data.provider.reason ?? '')) {
          stopReason = result.body.data.provider.reason;
        }
      }
    } catch (error) { provider = summarizeFailure(error instanceof Error ? error.message : 'PROVIDER_REQUEST_FAILED'); }
    records.push({ id: testCase.id, slice: testCase.slice, baseline, provider });
    process.stdout.write(`${JSON.stringify({ case: testCase.id, baseline: baseline.status, provider: provider.status, providerUsed: provider.provider?.used ?? false })}\n`);
    if (stopReason) break;
  }

  const recordedIds = new Set(records.map((record) => record.id));
  for (const testCase of providerFixture.cases) if (!recordedIds.has(testCase.id)) {
    records.push({ id: testCase.id, slice: testCase.slice, baseline: summarizeFailure(`NOT_RUN_${stopReason ?? 'INTERRUPTED'}`), provider: summarizeFailure(`NOT_RUN_${stopReason ?? 'INTERRUPTED'}`) });
  }
  const completedProviderCalls = records.filter((record) => !record.provider.status.startsWith('NOT_RUN_')).length;
  const providerUsed = records.filter((record) => record.provider.provider?.used === true).length;
  const fallbackCount = records.filter((record) => record.provider.provider && !record.provider.provider.used).length;
  const failedCount = records.filter((record) => record.provider.score === null).length;
  const summary = {
    mode: 'DEVELOPMENT_SYNTHETIC_PROVIDER_EVALUATION',
    rubricStatus: providerFixture.rubricStatus,
    rubricVersion: providerFixture.rubricVersion,
    catalogSnapshot: providerFixture.catalogSnapshot,
    corpusSha256: providerCorpus.corpusHash,
    qualification: 'NOT_ASSESSED',
    qualificationThresholdsStatus: 'PROPOSED_PENDING_REVIEW',
    proposedQualificationThresholds: QUALIFICATION_THRESHOLDS,
    casesExpected: providerFixture.cases.length,
    caseDenominator: providerFixture.cases.length,
    casesRecorded: records.length,
    providerCallsAttempted: completedProviderCalls,
    providerCasesUsed: providerUsed,
    providerFallbacks: fallbackCount,
    providerOrMatchFailures: failedCount,
    stopReason: stopReason ?? null,
    baseline: aggregate(records, 'baseline', providerFixture.cases),
    providerFinalOutput: aggregate(records, 'provider', providerFixture.cases),
    perCase: records,
  };
  process.stdout.write(`${JSON.stringify(summary)}\n`);
  if (completedProviderCalls !== providerFixture.cases.length) process.exitCode = 2;
}

async function mainOffline(): Promise<void> {
  const fixtureName = process.argv.find((argument) => argument.startsWith('--fixture='))?.slice('--fixture='.length);
  const extractorName = process.argv.find((argument) => argument.startsWith('--extractor='))?.slice('--extractor='.length);
  if ((fixtureName !== 'v2' && fixtureName !== 'v3') || (extractorName !== 'baseline' && extractorName !== 'current')) {
    throw new Error('Offline mode requires --fixture=v2|v3 and --extractor=baseline|current.');
  }

  const corpus = loadCorpus(fixtureName);
  const { manifest, hashPath, corpusHash: corpusSha256 } = corpus;
  assertCorpus(false, corpus);
  if (manifest.version !== `career-intelligence-holdout-${fixtureName}` || manifest.split !== 'HOLDOUT'
    || !['PENDING_REVIEW', 'APPROVED'].includes(manifest.rubricStatus)) {
    throw new Error('Offline evaluation requires a frozen holdout corpus with a pending or approved rubric.');
  }
  if (!sameSha256(readFileSync(hashPath, 'utf8').trim(), corpusSha256)) throw new Error('Corpus SHA-256 does not match its frozen sidecar.');
  const catalogBytes = gunzipSync(readFileSync(hashPath.replace(/\.sha256$/u, '.catalog.json.gz')));
  const catalogSha256 = createHash('sha256').update(catalogBytes).digest('hex');
  if (!manifest.catalogSha256 || !sameSha256(manifest.catalogSha256, catalogSha256)) throw new Error('Corpus is bound to a different public catalog snapshot.');
  const dataset = JSON.parse(catalogBytes.toString('utf8')) as RoadmapDataset;

  const currentModulePath = path.join(root, 'packages/types/dist/career-intelligence.js');
  const currentModuleSha256 = createHash('sha256').update(readFileSync(currentModulePath)).digest('hex');
  const currentModule = await import(pathToFileURL(currentModulePath).href) as {
    extractCareerMentions: (sources: CareerSourceText[], dataset: RoadmapDataset, version?: 2) => CareerRequirement[];
    matchCareerRoadmaps: (dataset: RoadmapDataset, input: CareerMatchInput) => Promise<CareerMatchResult>;
  };
  let baselineModule = currentModule;
  let evaluatorModuleSha256 = currentModuleSha256;
  if (extractorName === 'baseline') {
    const pinnedModule = process.argv.find((argument) => argument.startsWith('--baseline-module='))?.slice('--baseline-module='.length);
    if (pinnedModule) {
      const baselineModulePath = path.resolve(pinnedModule);
      evaluatorModuleSha256 = createHash('sha256').update(readFileSync(baselineModulePath)).digest('hex');
      baselineModule = await import(pathToFileURL(baselineModulePath).href) as typeof currentModule;
    } else {
      const snapshotRoot = path.join(root, 'tmp/career-intelligence-v2-baseline');
      const snapshotManifest = JSON.parse(readFileSync(path.join(snapshotRoot, 'baseline-manifest.json'), 'utf8')) as {
        moduleSha256: string;
        catalogSha256: string;
        moduleSnapshotVerified: boolean;
      };
      const baselineModulePath = path.join(snapshotRoot, 'modules/career-intelligence.js');
      evaluatorModuleSha256 = createHash('sha256').update(readFileSync(baselineModulePath)).digest('hex');
      if (!snapshotManifest.moduleSnapshotVerified || !sameSha256(snapshotManifest.moduleSha256, evaluatorModuleSha256)
        || !sameSha256(snapshotManifest.catalogSha256, catalogSha256)) throw new Error('Frozen pre-change extractor or catalog snapshot failed integrity verification.');
      baselineModule = await import(pathToFileURL(baselineModulePath).href) as typeof currentModule;
    }
  }
  const evaluatorModule = selectOfflineEvaluationModule(extractorName, currentModule, baselineModule);
  const metrics = await runOfflineEvaluation(manifest.cases, dataset, evaluatorModule.extractCareerMentions, evaluatorModule.matchCareerRoadmaps, extractorName === 'current' ? 2 : undefined);
  process.stdout.write(`${JSON.stringify({
    ...metrics,
    extractor: extractorName === 'baseline' ? 'FROZEN_PRE_CHANGE_EXTRACTOR' : 'CURRENT_EXTRACTOR',
    extractorSha256: evaluatorModuleSha256,
    mapper: extractorName === 'baseline' ? 'FROZEN_PRE_CHANGE_DETERMINISTIC_PUBLIC_CATALOG_MATCHER' : 'CURRENT_DETERMINISTIC_PUBLIC_CATALOG_MATCHER',
    mapperSha256: evaluatorModuleSha256,
    rubricStatus: manifest.rubricStatus,
    rubricVersion: manifest.rubricVersion,
    corpusSha256,
    catalogSha256,
    qualification: 'NOT_ASSESSED',
  })}\n`);
}

export function selectOfflineEvaluationModule<T>(mode: 'baseline' | 'current', current: T, baseline: T): T {
  return mode === 'baseline' ? baseline : current;
}

export function sameSha256(left: string, right: string): boolean {
  return left.toLowerCase() === right.toLowerCase();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Unknown holdout runner failure.';
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  });
}
