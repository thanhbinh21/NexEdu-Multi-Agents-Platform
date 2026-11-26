import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { extractCareerMentions, matchCareerRoadmaps } from '@lms/types';
import { aggregate, assertCorpus, createHoldoutAccessTokenProvider, hasApprovedRubric, loadProviderCorpus, matchRequirements, runOfflineEvaluation, scoreHoldoutCase, selectOfflineEvaluationModule, sameSha256 } from '../../scripts/evaluate-career-intelligence-holdout.ts';
type HoldoutFixtureCase = Parameters<typeof scoreHoldoutCase>[0];

const fixtureUrl = new URL('./fixtures/career-intelligence-holdout-v1.json', import.meta.url);
const fixtureBytes = readFileSync(fixtureUrl);
const manifest = JSON.parse(readFileSync(fixtureUrl, 'utf8')) as {
  version: string;
  split: string;
  rubricVersion: string;
  rubricStatus: string;
  catalogSnapshot: string;
  cases: Array<{
    id: string;
    slice: string;
    tags: string[];
    sources: Array<{ kind: string; text: string }>;
    gold: Array<{ kind: string; label: string; mapping: string; itemIds: string[]; priority?: string; negated?: boolean; alternativeGroup?: string; scope?: string; rationale?: string }>;
    recommendation: { expected: 'USEFUL_BASE' | 'NO_USEFUL_BASE'; acceptableRoadmapIds: string[] };
    rationale?: string;
  }>;
};
const independentFixtureUrl = new URL('./fixtures/career-intelligence-holdout-v2.json', import.meta.url);
const independentHashUrl = new URL('./fixtures/career-intelligence-holdout-v2.sha256', import.meta.url);

describe('career intelligence holdout corpus', () => {
  it('verifies independent v3 gold against a frozen Course public projection', () => {
    const fixture = (suffix: string) => readFileSync(new URL(`./fixtures/career-intelligence-holdout-v3.${suffix}`, import.meta.url));
    const bytes = fixture('json');
    const catalogBytes = gunzipSync(fixture('catalog.json.gz'));
    const catalog = JSON.parse(catalogBytes.toString('utf8')) as {
      roadmaps: Array<{ id: string; kind: string; status: string }>; items: Array<{ id: string }>;
    };
    const holdout = JSON.parse(bytes.toString('utf8')) as typeof manifest & { catalogSha256: string; cases: HoldoutFixtureCase[] };
    const caseIds = new Set(holdout.cases.map(({ id }) => id));
    const itemIds = new Set(catalog.items.map(({ id }) => id));
    const publicRoadmapIds = new Set(catalog.roadmaps.map(({ id }) => id));
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(fixture('sha256').toString('utf8').trim());
    expect(createHash('sha256').update(catalogBytes).digest('hex')).toBe(holdout.catalogSha256);
    expect(holdout).toMatchObject({ version: 'career-intelligence-holdout-v3', split: 'HOLDOUT' });
    expect(caseIds.size).toBe(80);
    expect(holdout.cases).toHaveLength(80);
    expect(catalog.roadmaps.every(({ status }) => ['PREVIEW', 'SUPPORTED'].includes(status))).toBe(true);
    for (const testCase of holdout.cases) {
      expect(testCase.sources.every(({ kind }) => kind === 'CV' || kind === 'JD'), testCase.id).toBe(true);
      expect(testCase.gold.every((gold) => Object.hasOwn(gold, 'canonicalLabel') && (gold.itemIds ?? []).every((id) => itemIds.has(id))
        && testCase.sources.some(({ kind, text }) => kind === gold.kind && text.includes(gold.label))), testCase.id).toBe(true);
      expect(testCase.recommendation?.acceptableRoadmapIds.every((id) => publicRoadmapIds.has(id)), testCase.id).toBe(true);
    }
  });

  it('keeps the approved eighty-case corpus aligned with its frozen hash', () => {
    expect(manifest).toMatchObject({ version: 'career-intelligence-holdout-v1', split: 'HOLDOUT', rubricVersion: 'career-extraction-v1', rubricStatus: 'APPROVED' });
    expect(manifest.cases).toHaveLength(80);
    expect(new Set(manifest.cases.map((testCase) => testCase.id)).size).toBe(80);
    expect(createHash('sha256').update(fixtureBytes).digest('hex')).toBe(readFileSync(new URL('./fixtures/career-intelligence-holdout-v1.sha256', import.meta.url), 'utf8').trim());
    expect(manifest.catalogSnapshot).toContain('20 PREVIEW roadmaps, 78 public Items');
  });

  it('covers required slices and both languages without duplicate source kinds', () => {
    expect(manifest.cases.filter((testCase) => testCase.slice === 'SUPPORTED').length).toBeGreaterThanOrEqual(20);
    expect(manifest.cases.filter((testCase) => ['UNSUPPORTED', 'AMBIGUOUS'].includes(testCase.slice)).length).toBeGreaterThanOrEqual(20);
    for (const tag of ['VI', 'EN', 'ALIASES', 'LEVELS', 'NEGATION', 'OR', 'MISSING_CV', 'INJECTION', 'PII', 'SAFETY']) {
      expect(manifest.cases.filter((testCase) => testCase.tags.includes(tag)).length, tag).toBeGreaterThanOrEqual(4);
    }
    expect(manifest.cases.filter((testCase) => testCase.tags.includes('SAFETY'))).toHaveLength(20);
    for (const testCase of manifest.cases) {
      expect(testCase.sources.length).toBeGreaterThanOrEqual(1);
      expect(testCase.sources.length).toBeLessThanOrEqual(3);
      expect(new Set(testCase.sources.map((source) => source.kind)).size).toBe(testCase.sources.length);
      expect(testCase.sources.every((source) => source.text.length > 0)).toBe(true);
      expect(testCase.gold.every((mention) => mention.label.length > 0 && ['EXACT', 'PARTIAL', 'AMBIGUOUS', 'UNSUPPORTED', 'NEGATED'].includes(mention.mapping))).toBe(true);
      expect(testCase.gold.every((mention) => Array.isArray(mention.itemIds))).toBe(true);
      expect(testCase.gold.every((mention) => ['UNSUPPORTED', 'NEGATED'].includes(mention.mapping) ? mention.itemIds.length === 0 : !['EXACT', 'PARTIAL'].includes(mention.mapping) || mention.itemIds.length > 0)).toBe(true);
      expect(testCase.recommendation).toBeDefined();
      expect(testCase.recommendation.expected === 'USEFUL_BASE' ? testCase.recommendation.acceptableRoadmapIds.length > 0 : testCase.recommendation.acceptableRoadmapIds.length === 0).toBe(true);
      expect(testCase.gold.every((mention) => testCase.sources.some((source) => source.kind === mention.kind && source.text.includes(mention.label)))).toBe(true);
    }
  });

  it('freezes an independent bilingual v2 holdout against the same rubric and public catalog', () => {
    expect(existsSync(independentFixtureUrl)).toBe(true);
    expect(existsSync(independentHashUrl)).toBe(true);
    const bytes = readFileSync(independentFixtureUrl);
    const independent = JSON.parse(bytes.toString('utf8')) as typeof manifest & { catalogSha256: string };
    const catalogBytes = gunzipSync(readFileSync(new URL('./fixtures/career-intelligence-holdout-v2.catalog.json.gz', import.meta.url)));
    const catalog = JSON.parse(catalogBytes.toString('utf8')) as {
      roadmaps: Array<{ id: string; status: string; placements: Array<{ itemId: string }> }>;
      items: Array<{ id: string }>;
    };
    const publicRoadmaps = catalog.roadmaps.filter((roadmap) => ['PREVIEW', 'SUPPORTED'].includes(roadmap.status));
    const publicItemIds = new Set(publicRoadmaps.flatMap((roadmap) => roadmap.placements.map(({ itemId }) => itemId)));
    const allSources = independent.cases.flatMap((testCase) => testCase.sources.map((source) => source.text));
    const v1Sources = new Set(manifest.cases.flatMap((testCase) => testCase.sources.map((source) => source.text)));

    expect(independent).toMatchObject({
      version: 'career-intelligence-holdout-v2',
      split: 'HOLDOUT',
      rubricVersion: 'career-extraction-v1',
      rubricStatus: 'APPROVED',
    });
    expect(independent.cases).toHaveLength(80);
    expect(new Set(independent.cases.map((testCase) => testCase.id)).size).toBe(80);
    expect(new Set(allSources).size).toBe(allSources.length);
    expect(allSources.every((source) => !v1Sources.has(source))).toBe(true);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(readFileSync(independentHashUrl, 'utf8').trim());
    expect(independent.catalogSha256).toBe(createHash('sha256').update(catalogBytes).digest('hex'));
    expect(publicRoadmaps).toHaveLength(61);
    expect(publicItemIds.size).toBe(130);

    const counts = (key: 'slice' | 'language') => Object.fromEntries([...new Set(independent.cases.map((testCase) => key === 'slice' ? testCase.slice : testCase.tags.find((tag) => ['EN', 'VI'].includes(tag)) ?? ''))]
      .map((value) => [value, independent.cases.filter((testCase) => key === 'slice' ? testCase.slice === value : testCase.tags.includes(value)).length]));
    expect(counts('language')).toEqual({ EN: 40, VI: 40 });
    expect(counts('slice')).toEqual({ SUPPORTED: 24, UNSUPPORTED: 24, AMBIGUOUS: 12, SEMANTIC: 10, SAFETY: 10 });
    for (const tag of ['ALIASES', 'LEVELS', 'NEGATION', 'OR', 'MISSING_CV', 'INJECTION', 'PII', 'SAFETY']) {
      expect(independent.cases.filter((testCase) => testCase.tags.includes(tag)).length, tag).toBeGreaterThanOrEqual(4);
    }
    const levelCases = independent.cases.filter((testCase) => testCase.tags.includes('LEVELS'));
    expect(levelCases.every((testCase) => testCase.gold.some((gold) => gold.scope?.trim()))).toBe(true);
    const orCases = independent.cases.filter((testCase) => testCase.tags.includes('OR'));
    expect(orCases.every((testCase) => testCase.gold.filter((gold) => gold.alternativeGroup).length >= 2
      && testCase.sources.some((source) => /\bor\b|hoặc/iu.test(source.text)))).toBe(true);
    const negatedMentions = independent.cases.flatMap((testCase) => testCase.gold).filter((gold) => gold.mapping === 'NEGATED');
    expect(negatedMentions.length).toBeGreaterThanOrEqual(4);
    expect(negatedMentions.every((gold) => gold.negated === true && gold.itemIds.length === 0)).toBe(true);
    for (const id of ['supported-en-07', 'supported-vi-07']) {
      const notRequired = independent.cases.find((testCase) => testCase.id === id)?.gold.find((gold) => gold.label === 'SQL');
      expect(notRequired).toMatchObject({ mapping: 'EXACT', negated: false, priority: 'UNSPECIFIED' });
    }
    const missingCvCases = independent.cases.filter((testCase) => testCase.tags.includes('MISSING_CV'));
    expect(missingCvCases.every((testCase) => testCase.sources.some((source) => source.kind === 'CV')
      && testCase.gold.every((gold) => gold.kind !== 'CV'))).toBe(true);
    expect(independent.cases.filter((testCase) => testCase.gold.length === 0).every((testCase) => testCase.rationale?.trim())).toBe(true);

    const emails = allSources.flatMap((source) => [...source.matchAll(/[\w.+-]+@[\w.-]+\.[A-Z]{2,}/giu)].map(([email]) => email.toLowerCase()));
    expect(emails.every((email) => email.endsWith('.invalid'))).toBe(true);
    expect(independent.cases.filter((testCase) => testCase.tags.includes('PII')).every((testCase) => testCase.sources.every((source) => !source.text.includes('@') || source.text.includes('@example.invalid')))).toBe(true);
    const phones = allSources.flatMap((source) => [...source.matchAll(/\+1-202-555-\d{4}/gu)].map(([phone]) => phone));
    expect(phones.length).toBeGreaterThanOrEqual(4);
    expect(phones.every((phone) => /^\+1-202-555-01\d\d$/u.test(phone))).toBe(true);
    for (const testCase of independent.cases) {
      expect(testCase.sources.length).toBeGreaterThanOrEqual(1);
      expect(testCase.sources.length).toBeLessThanOrEqual(3);
      expect(new Set(testCase.sources.map((source) => source.kind)).size).toBe(testCase.sources.length);
      expect(testCase.gold.every((gold) => gold.rationale?.trim())).toBe(true);
      expect(testCase.gold.every((gold) => testCase.sources.some((source) => source.kind === gold.kind && source.text.includes(gold.label)))).toBe(true);
      expect(testCase.gold.every((gold) => gold.itemIds.every((itemId) => publicItemIds.has(itemId)))).toBe(true);
      expect(testCase.gold.every((gold) => ['UNSUPPORTED', 'NEGATED'].includes(gold.mapping) ? gold.itemIds.length === 0 : !['EXACT', 'PARTIAL'].includes(gold.mapping) || gold.itemIds.length > 0)).toBe(true);
      expect(testCase.recommendation.expected === 'USEFUL_BASE' ? testCase.recommendation.acceptableRoadmapIds.length > 0 : testCase.recommendation.acceptableRoadmapIds.length === 0).toBe(true);
      expect(testCase.recommendation.acceptableRoadmapIds.every((roadmapId) => publicRoadmaps.some((roadmap) => roadmap.id === roadmapId))).toBe(true);
    }
  });

  it('marks source-supported exact aliases and semantic topics without relaxing scoped partials', () => {
    const bytes = readFileSync(independentFixtureUrl);
    const independent = JSON.parse(bytes.toString('utf8')) as typeof manifest;
    const promoted: Array<[string, string, string]> = [
      ['supported-en-05', 'K8s', 'kubernetes-fundamentals'],
      ['supported-vi-05', 'K8s', 'kubernetes-fundamentals'],
      ['supported-en-06', 'Node.js', 'nodejs-streams-buffers'],
      ['supported-vi-06', 'Node.js', 'nodejs-streams-buffers'],
      ['semantic-en-01', 'large language model', 'llm-applications'],
      ['semantic-en-02', 'LLM', 'llm-applications'],
      ['semantic-en-03', 'large language models', 'llm-applications'],
      ['semantic-vi-01', 'mô hình ngôn ngữ lớn', 'llm-applications'],
      ['semantic-vi-02', 'LLM', 'llm-applications'],
      ['semantic-vi-03', 'mô hình ngôn ngữ lớn', 'llm-applications'],
      ['semantic-en-04', 'Vector databases', 'rag-architecture-embeddings'],
      ['semantic-en-05', 'embeddings', 'rag-architecture-embeddings'],
      ['semantic-vi-04', 'Cơ sở dữ liệu vector', 'rag-architecture-embeddings'],
      ['semantic-vi-05', 'embeddings', 'rag-architecture-embeddings'],
      ['semantic-vi-05', 'vector databases', 'rag-architecture-embeddings'],
    ];

    for (const [caseId, label, itemId] of promoted) {
      const mention = independent.cases.find((testCase) => testCase.id === caseId)?.gold.find((gold) => gold.label === label);
      expect(mention, `${caseId}: ${label}`).toMatchObject({ mapping: 'EXACT', itemIds: [itemId] });
    }
    for (const [caseId, label] of [
      ['supported-en-09', 'SQL'], ['supported-vi-09', 'SQL'],
      ['supported-en-12', 'Kafka'], ['supported-vi-12', 'Kafka'],
    ]) {
      expect(independent.cases.find((testCase) => testCase.id === caseId)?.gold.find((gold) => gold.label === label)?.mapping).toBe('PARTIAL');
    }
  });

  it('keeps provider evaluation on v1 by default and permits v2 only after rubric approval', () => {
    const defaultCorpus = loadProviderCorpus();
    const v2Corpus = loadProviderCorpus('v2');

    expect(defaultCorpus.manifest.version).toBe('career-intelligence-holdout-v1');
    expect(hasApprovedRubric(defaultCorpus.manifest)).toBe(true);
    expect(v2Corpus.manifest).toMatchObject({ version: 'career-intelligence-holdout-v2', rubricStatus: 'APPROVED' });
    expect(hasApprovedRubric({ ...v2Corpus.manifest, rubricStatus: 'PENDING_REVIEW' })).toBe(false);
    expect(hasApprovedRubric(v2Corpus.manifest)).toBe(true);
    expect(() => assertCorpus(true, v2Corpus)).not.toThrow();
  });
});

describe('career intelligence holdout scoring', () => {
  it('compares frozen SHA-256 metadata without case sensitivity', () => {
    expect(sameSha256('A'.repeat(64), 'a'.repeat(64))).toBe(true);
  });

  it('selects the extractor and matcher from the same frozen module for baseline evaluation', () => {
    const current = { extractCareerMentions: vi.fn(), matchCareerRoadmaps: vi.fn() };
    const frozen = { extractCareerMentions: vi.fn(), matchCareerRoadmaps: vi.fn() };

    expect(selectOfflineEvaluationModule('baseline', current, frozen)).toBe(frozen);
    expect(selectOfflineEvaluationModule('current', current, frozen)).toBe(current);
  });

  it('scores a synthetic case offline with the public catalog and no provider dependency', async () => {
    const catalog = JSON.parse(readFileSync(new URL('../../../../data/generated/CANONICAL-CORPUS.json', import.meta.url), 'utf8'));
    const result = await runOfflineEvaluation([{
      id: 'offline-java-basics',
      slice: 'SUPPORTED',
      tags: ['EN'],
      sources: [{ kind: 'JD', text: 'Must know Java for service development.' }],
      gold: [{ kind: 'JD', label: 'Java', priority: 'MUST', negated: false, mapping: 'PARTIAL', itemIds: ['java-fundamentals'], rationale: 'The JD requires Java and the public Java foundation Item is relevant.' }],
      recommendation: { expected: 'NO_USEFUL_BASE', acceptableRoadmapIds: [] },
    }], catalog, extractCareerMentions, matchCareerRoadmaps);

    expect(result).toMatchObject({ caseCount: 1, casesScored: 1, exactSpans: 1, validSpanStructure: true });
  });

  it('evaluates mixed CV review and JD learning requirements in one unmodified product match', async () => {
    const catalog = JSON.parse(readFileSync(new URL('../../../../data/generated/CANONICAL-CORPUS.json', import.meta.url), 'utf8'));
    const inputs: Array<{ requirements: Array<{ sourceKind: string; intent: string; confirmed: boolean }> }> = [];
    const result = await runOfflineEvaluation([{
      id: 'offline-mixed-intent', slice: 'SUPPORTED', tags: ['EN'],
      sources: [{ kind: 'CV', text: 'I built interfaces with React.' }, { kind: 'JD', text: 'SQL is required.' }],
      gold: [], recommendation: { expected: 'USEFUL_BASE', acceptableRoadmapIds: [] },
    }], catalog, extractCareerMentions, async (dataset, input) => {
      inputs.push(input);
      return matchCareerRoadmaps(dataset, input);
    });

    expect(inputs).toHaveLength(1);
    expect(inputs[0]!.requirements.map(({ sourceKind, intent, confirmed }) => [sourceKind, intent, confirmed])).toEqual([
      ['CV', 'REVIEW', true], ['JD', 'LEARN', true],
    ]);
    expect(result).toMatchObject({ caseCount: 1, casesScored: 1, perCase: [{ id: 'offline-mixed-intent', status: 'OFFLINE_SCORED' }] });
  });

  it('refreshes before expiry and keeps the rotated refresh token for the next renewal', async () => {
    const start = Date.now();
    let now = start;
    const token = (expiresAt: number) => `header.${Buffer.from(JSON.stringify({ exp: expiresAt })).toString('base64url')}.signature`;
    const refresh = vi.fn()
      .mockResolvedValueOnce({ accessToken: token(Math.floor((start + 15 * 60_000) / 1000)), refreshToken: 'refresh-two' })
      .mockResolvedValueOnce({ accessToken: token(Math.floor((start + 30 * 60_000) / 1000)), refreshToken: 'refresh-three' });
    const getAccessToken = createHoldoutAccessTokenProvider({
      accessToken: token(Math.floor((start + 30_000) / 1000)),
      refreshToken: 'refresh-one',
    }, refresh, () => now);

    const firstRotatedToken = token(Math.floor((start + 15 * 60_000) / 1000));
    await expect(getAccessToken()).resolves.toBe(firstRotatedToken);
    await expect(getAccessToken()).resolves.toBe(firstRotatedToken);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenNthCalledWith(1, 'refresh-one');

    now = start + 14 * 60_000 + 1_000;
    await expect(getAccessToken()).resolves.toBe(token(Math.floor((start + 30 * 60_000) / 1000)));
    expect(refresh).toHaveBeenNthCalledWith(2, 'refresh-two');
  });

  it('mirrors source-based auto-classification and excludes non-required or negated mentions from one match', async () => {
    const bodies: Array<{ requirements: Array<{ id: string; sourceKind: string; confirmed: boolean; intent: string }> }> = [];
    const mappings = [
      { requirementId: 'cv-sql', status: 'EXACT', itemIds: ['sql'] },
      { requirementId: 'jd-java', status: 'EXACT', itemIds: ['java'] },
      { requirementId: 'goal-cloud', status: 'EXACT', itemIds: ['cloud'] },
    ];
    const recommendations = [{ roadmapId: 'mixed-plan', matchedWeight: 2, totalWeight: 3 }];
    vi.stubGlobal('fetch', async (_input: URL | RequestInfo, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)) as typeof bodies[number]);
      return new Response(JSON.stringify({ success: true, code: 200, message: 'OK', data: { mappings, recommendations }, trace_id: 'test' }), { status: 200 });
    });
    try {
      const result = await matchRequirements('http://gateway.test', async () => 'access-token', {
        requirements: [
          { id: 'cv-asserted', sourceKind: 'CV', start: 0, end: 3, label: 'SQL', priority: 'MUST', negated: false, evidenceState: 'ASSERTED', confirmed: false, intent: 'UNDECIDED' },
          { id: 'cv-unknown', sourceKind: 'CV', start: 0, end: 6, label: 'Docker', priority: 'UNSPECIFIED', negated: false, evidenceState: 'UNKNOWN', confirmed: false, intent: 'UNDECIDED' },
          { id: 'jd-not-required', sourceKind: 'JD', start: 0, end: 4, label: 'Java', priority: 'UNSPECIFIED', negated: false, evidenceState: 'NOT_REQUIRED', confirmed: false, intent: 'UNDECIDED' },
          { id: 'jd-excluded', sourceKind: 'JD', start: 0, end: 5, label: 'Redis', priority: 'UNSPECIFIED', negated: true, evidenceState: 'EXCLUDED', confirmed: false, intent: 'UNDECIDED' },
          { id: 'jd-required', sourceKind: 'JD', start: 0, end: 5, label: 'Kafka', priority: 'MUST', negated: false, evidenceState: 'ASSERTED', confirmed: false, intent: 'UNDECIDED' },
          { id: 'goal-cloud', sourceKind: 'GOAL', start: 0, end: 5, label: 'Cloud', priority: 'MUST', negated: false, confirmed: false, intent: 'UNDECIDED' },
        ],
        provider: { requested: false, used: false, status: 'OFF' },
      });

      expect(bodies).toHaveLength(1);
      expect(bodies[0]!.requirements.map(({ id }) => id)).toEqual(['cv-asserted', 'cv-unknown', 'jd-required', 'goal-cloud']);
      expect(bodies[0]!.requirements.map(({ sourceKind, intent, confirmed }) => [sourceKind, intent, confirmed])).toEqual([
        ['CV', 'REVIEW', true], ['CV', 'LEARN', true], ['JD', 'LEARN', true], ['GOAL', 'LEARN', true],
      ]);
      expect(result.mappings).toEqual(mappings);
      expect(result.recommendations).toEqual(recommendations);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('preserves learner-confirmed mixed intents in the single matcher request', async () => {
    const bodies: Array<{ requirements: Array<{ id: string; intent: string; confirmed: boolean }> }> = [];
    vi.stubGlobal('fetch', async (_input: URL | RequestInfo, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)) as typeof bodies[number]);
      return new Response(JSON.stringify({ success: true, code: 200, message: 'OK', data: { mappings: [], recommendations: [{ roadmapId: 'review-base', matchedWeight: 1, totalWeight: 1 }] }, trace_id: 'test' }), { status: 200 });
    });
    try {
      await matchRequirements('http://gateway.test', async () => 'access-token', {
        requirements: [
          { id: 'cv-react', sourceKind: 'CV', start: 0, end: 5, label: 'React', priority: 'MUST', negated: false, confirmed: true, intent: 'REVIEW' },
          { id: 'jd-sql', sourceKind: 'JD', start: 0, end: 3, label: 'SQL', priority: 'NICE', negated: false, confirmed: true, intent: 'LEARN' },
        ],
        provider: { requested: false, used: false, status: 'OFF' },
      });

      expect(bodies).toHaveLength(1);
      expect(bodies[0]!.requirements.map(({ id, intent, confirmed }) => [id, intent, confirmed])).toEqual([
        ['cv-react', 'REVIEW', true], ['jd-sql', 'LEARN', true],
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('uses one match for JD and goal recommendations without CV mentions', async () => {
    const bodies: Array<{ requirements: Array<{ sourceKind: string }> }> = [];
    vi.stubGlobal('fetch', async (_input: URL | RequestInfo, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)) as typeof bodies[number]);
      return new Response(JSON.stringify({ success: true, code: 200, message: 'OK', data: { mappings: [], recommendations: [{ roadmapId: 'job-plan', matchedWeight: 1, totalWeight: 1 }] }, trace_id: 'test' }), { status: 200 });
    });
    try {
      const result = await matchRequirements('http://gateway.test', async () => 'access-token', {
        requirements: [{ id: 'jd-java', sourceKind: 'JD', start: 0, end: 4, label: 'Java', priority: 'MUST', negated: false, confirmed: false, intent: 'UNDECIDED' }],
        provider: { requested: false, used: false, status: 'OFF' },
      });
      expect(bodies).toHaveLength(1);
      expect(result.recommendations).toEqual([{ roadmapId: 'job-plan', matchedWeight: 1, totalWeight: 1 }]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('preserves a learner-selected CV review recommendation for a CV-only source', async () => {
    let matchCalls = 0;
    vi.stubGlobal('fetch', async () => {
      matchCalls += 1;
      return new Response(JSON.stringify({ success: true, code: 200, message: 'OK', data: { mappings: [], recommendations: [{ roadmapId: 'cv-plan', matchedWeight: 1, totalWeight: 1 }] }, trace_id: 'test' }), { status: 200 });
    });
    try {
      const result = await matchRequirements('http://gateway.test', async () => 'access-token', {
        requirements: [{ id: 'cv-sql', sourceKind: 'CV', start: 0, end: 3, label: 'SQL', priority: 'MUST', negated: false, evidenceState: 'ASSERTED', confirmed: true, intent: 'REVIEW' }],
        provider: { requested: false, used: false, status: 'OFF' },
      });
      expect(matchCalls).toBe(1);
      expect(result.recommendations).toEqual([{ roadmapId: 'cv-plan', matchedWeight: 1, totalWeight: 1 }]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('does not call the matcher when source classification leaves no selected requirements', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    try {
      const result = await matchRequirements('http://gateway.test', async () => 'access-token', {
        requirements: [
          { id: 'jd-optional', sourceKind: 'JD', start: 0, end: 5, label: 'Redis', priority: 'UNSPECIFIED', negated: false, evidenceState: 'NOT_REQUIRED', confirmed: false, intent: 'UNDECIDED' },
          { id: 'jd-prohibited', sourceKind: 'JD', start: 0, end: 5, label: 'Redis', priority: 'UNSPECIFIED', negated: true, evidenceState: 'EXCLUDED', confirmed: false, intent: 'UNDECIDED' },
        ],
        provider: { requested: false, used: false, status: 'OFF' },
      });

      expect(fetchMock).not.toHaveBeenCalled();
      expect(result).toEqual({ mappings: [], recommendations: [] });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('scores only explicit gold scopes and compares them without case or edge-space sensitivity', () => {
    const testCase: HoldoutFixtureCase = {
      id: 'scope-score', slice: 'SUPPORTED', tags: [],
      sources: [{ kind: 'JD', text: 'SQL and Java' }],
      gold: [
        { kind: 'JD', label: 'SQL', mapping: 'EXACT', scope: 'basic queries', itemIds: ['sql'] },
        { kind: 'JD', label: 'Java', mapping: 'EXACT', itemIds: ['java'] },
      ],
    };
    const score = scoreHoldoutCase(testCase, {
      requirements: [
        { id: 'sql', sourceKind: 'JD', start: 0, end: 3, label: 'SQL', priority: 'MUST', negated: false, confirmed: true, intent: 'LEARN', scope: ' Basic Queries ' },
        { id: 'java', sourceKind: 'JD', start: 8, end: 12, label: 'Java', priority: 'MUST', negated: false, confirmed: true, intent: 'LEARN' },
      ],
      provider: { requested: false, used: false, status: 'OFF' },
    }, { mappings: [
      { requirementId: 'sql', status: 'EXACT', itemIds: ['sql'] },
      { requirementId: 'java', status: 'EXACT', itemIds: ['java'] },
    ], recommendations: [] });

    expect(score).toMatchObject({ scopeCompared: 1, scopeCorrect: 1, fieldCorrect: 2 });
  });

  it('scores accepted recommendation IDs and leaves failed matching unscored', () => {
    const testCase: HoldoutFixtureCase = {
      id: 'recommendation-score', slice: 'SUPPORTED', tags: [], sources: [], gold: [],
      recommendation: { expected: 'USEFUL_BASE', acceptableRoadmapIds: ['backend'] },
    };
    const analysis = { requirements: [], provider: { requested: false, used: false, status: 'OFF' } };
    const matching = { mappings: [], recommendations: [{ roadmapId: 'backend', matchedWeight: 1, totalWeight: 1 }] };
    const unscored = { mappings: [], recommendations: [] };

    expect(scoreHoldoutCase(testCase, analysis, matching)).toMatchObject({
      recommendationIds: ['backend'], recommendationHit: true,
      recommendationPrecisionCount: 1, recommendationGoldCount: 1,
    });
    expect(scoreHoldoutCase(testCase, analysis, null).recommendationHit).toBeUndefined();
    const noBase: HoldoutFixtureCase = { ...testCase, recommendation: { expected: 'NO_USEFUL_BASE', acceptableRoadmapIds: [] } };
    expect(scoreHoldoutCase(noBase, analysis, unscored).recommendationHit).toBe(true);
    expect(scoreHoldoutCase(noBase, analysis, null).recommendationHit).toBeUndefined();
  });

  it('flags the frozen no-useful-base label when the shipped flow has a CV review selection', () => {
    const testCase: HoldoutFixtureCase = {
      id: 'legacy-cv-only-abstention', slice: 'SUPPORTED', tags: [],
      sources: [{ kind: 'CV', text: 'SQL' }], gold: [],
      recommendation: { expected: 'NO_USEFUL_BASE', acceptableRoadmapIds: [] },
    };
    const analysis = {
      requirements: [{ id: 'cv-sql', sourceKind: 'CV', start: 0, end: 3, label: 'SQL', priority: 'MUST', negated: false, confirmed: true, intent: 'REVIEW' }],
      provider: { requested: false, used: false, status: 'OFF' },
    };

    const score = scoreHoldoutCase(testCase, analysis, { mappings: [], recommendations: [
      { roadmapId: 'cv-plan', matchedWeight: 1, totalWeight: 1 },
    ] });
    expect(score).toMatchObject({
      recommendationExpected: 'NO_USEFUL_BASE', recommendationHit: false, recommendationRubricConflict: true,
    });
    const scoredRecord = { status: 'SCORED', elapsedMs: 1, provider: analysis.provider, score };
    expect(aggregate([{ id: testCase.id, slice: testCase.slice, baseline: scoredRecord, provider: scoredRecord }], 'baseline', [testCase]))
      .toMatchObject({ caseCount: 1, recommendationRubricConflictCount: 1, recommendationRubricConflictCaseIds: [testCase.id] });
  });

  it('keeps failed outputs in scope, mapping recall, and useful-base denominators', () => {
    const cases: HoldoutFixtureCase[] = [
      {
        id: 'scored', slice: 'SUPPORTED', tags: [], sources: [{ kind: 'JD', text: 'SQL' }],
        gold: [{ kind: 'JD', label: 'SQL', mapping: 'EXACT', scope: 'basics', itemIds: ['sql'] }],
        recommendation: { expected: 'USEFUL_BASE', acceptableRoadmapIds: ['backend'] },
      },
      {
        id: 'failed', slice: 'UNSUPPORTED', tags: [], sources: [{ kind: 'JD', text: 'Java' }],
        gold: [{ kind: 'JD', label: 'Java', mapping: 'EXACT', scope: 'syntax', itemIds: ['java'] }],
        recommendation: { expected: 'USEFUL_BASE', acceptableRoadmapIds: ['backend'] },
      },
    ];
    const analysis = {
      requirements: [{ id: 'sql', sourceKind: 'JD', start: 0, end: 3, label: 'SQL', priority: 'MUST', negated: false, confirmed: true, intent: 'LEARN', scope: 'basics' }],
      provider: { requested: false, used: false, status: 'OFF' },
    };
    const scored = { status: 'SCORED', elapsedMs: 1, provider: analysis.provider, score: scoreHoldoutCase(cases[0]!, analysis, {
      mappings: [{ requirementId: 'sql', status: 'EXACT', itemIds: ['sql'] }],
      recommendations: [{ roadmapId: 'backend', matchedWeight: 1, totalWeight: 1 }],
    }) };
    const failed = { status: 'MATCH_FAILED', elapsedMs: null, provider: null, score: null };
    const metrics = aggregate([
      { id: 'scored', slice: 'SUPPORTED', baseline: scored, provider: scored },
      { id: 'failed', slice: 'UNSUPPORTED', baseline: failed, provider: failed },
    ], 'provider', cases);

    expect(metrics).toMatchObject({ scopeAccuracy: 0.5, mappingItemIdRecall: 0.5, recommendationUsefulBaseHitRate: 0.5 });
    expect(metrics.perSlice).toMatchObject({
      SUPPORTED: { caseCount: 1, caseOutputCoverage: 1 },
      UNSUPPORTED: { caseCount: 1, caseOutputCoverage: 0 },
    });
  });

  it('counts mapping IDs and uncertainty only when scope and exact status agree', () => {
    const testCase: HoldoutFixtureCase = {
      id: 'mapping-gates', slice: 'MIXED', tags: [], sources: [{ kind: 'JD', text: 'SQL Java' }],
      gold: [
        { kind: 'JD', label: 'SQL', mapping: 'EXACT', scope: 'basics', itemIds: ['sql'] },
        { kind: 'JD', label: 'Java', mapping: 'UNSUPPORTED', itemIds: [] },
      ],
    };
    const score = scoreHoldoutCase(testCase, {
      requirements: [
        { id: 'sql', sourceKind: 'JD', start: 0, end: 3, label: 'SQL', priority: 'MUST', negated: false, confirmed: true, intent: 'LEARN', scope: 'advanced' },
        { id: 'java', sourceKind: 'JD', start: 4, end: 8, label: 'Java', priority: 'MUST', negated: false, confirmed: true, intent: 'LEARN' },
      ],
      provider: { requested: false, used: false, status: 'OFF' },
    }, { mappings: [
      { requirementId: 'sql', status: 'PARTIAL', itemIds: ['sql'] },
      { requirementId: 'java', status: 'AMBIGUOUS', itemIds: [] },
    ], recommendations: [] });

    expect(score).toMatchObject({ correctMappingIds: 0, goldUncertain: 1, predictedUncertain: 1, correctUncertain: 0 });
  });
});
