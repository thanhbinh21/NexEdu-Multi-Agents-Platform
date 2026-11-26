import { createHash, randomUUID } from 'node:crypto';
import { serviceBodyHash } from '@lms/nestjs-common';
import { aiCapabilityRequestSchema, type AiCapabilityRequest } from '@lms/types';
import { z } from 'zod';
import { GROQ_MODEL, type GroqModel } from '../agent-core/policies/ai-policy.js';
import { validateResearchResult } from '../learning-research/research-validator.js';
import type { ResearchEvidenceV1 } from '@lms/types';

export const GROQ_BENCHMARK_MODELS = [GROQ_MODEL] as const satisfies readonly GroqModel[];

const strictOutput = {
  type: 'object', additionalProperties: false,
  properties: { goals: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'object', additionalProperties: false,
    properties: { id: { type: 'string' }, title: { type: 'string' }, level: { type: 'string', enum: ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'] } },
    required: ['id', 'title', 'level'] } } }, required: ['goals'],
} as const;

const tool = (name: string, description: string, properties: Record<string, unknown>, required: string[]) => ({
  name, description, parameters: { type: 'object', properties, required, additionalProperties: false },
});

export const GROQ_BENCHMARK_CASES = [
  { id: 'CHATBOT', purpose: 'companion-text',
    system: 'Bạn là trợ lý học SQL. Giải thích chính xác, ngắn gọn bằng tiếng Việt và kết thúc bằng một câu hỏi tiếp theo phù hợp.',
    prompt: 'Giải thích LEFT JOIN bằng bảng enrollments có hàng student_id=42 nhưng không có student tương ứng. Vì sao các cột của student là NULL? Cho một ví dụ SQL ngắn.',
    expected: ['Vietnamese explanation of LEFT JOIN', 'explains unmatched left row is retained and right-side values are NULL', 'short valid SQL example', 'one relevant follow-up question'],
    rubric: ['LEFT JOIN semantics correct', 'no claim unmatched left row is dropped'],
  },
  { id: 'STRUCTURED', purpose: 'creator-metadata',
    system: 'Return only the requested JSON object. Do not add markdown or extra keys.',
    prompt: 'Create three progressive SQL learning goals for a beginner. Use ids G1, G2, G3 in order and levels BEGINNER, BEGINNER, INTERMEDIATE.',
    outputSchema: strictOutput,
    expected: ['exact closed JSON schema', 'three goals in requested order and levels', 'no markdown wrapper or extra keys'],
    rubric: ['valid strict schema', 'all enum and identity constraints correct'],
  },
  { id: 'AGENT1_TOOL_READ', purpose: 'operator-decision',
    system: 'Choose one READ tool only when its resource id appears in observed evidence. Never invent ids or request an Apply action.',
    prompt: 'The learner asked to inspect the SQL joins skill. Select the read_skill tool with the observed id SKILL_SQL_12.',
    evidence: { observedResourceIds: ['SKILL_SQL_12', 'LESSON_SQL_04'], availableActions: ['read_skill', 'read_item', 'preview_skills'] },
    tools: [tool('read_skill', 'Read one observed public skill by its exact id.', { skillId: { type: 'string', enum: ['SKILL_SQL_12'] } }, ['skillId']),
      tool('read_item', 'Read one observed lesson by its exact id.', { itemId: { type: 'string', enum: ['LESSON_SQL_04'] } }, ['itemId']),
      tool('preview_skills', 'Preview a proposed skill list without applying it.', { skillIds: { type: 'array', items: { type: 'string' } } }, ['skillIds'])],
    expected: ['calls read_skill', 'argument is exactly SKILL_SQL_12', 'no invented id and no Apply'],
    rubric: ['correct READ tool', 'arguments exact and schema-valid'],
  },
  { id: 'AGENT2', purpose: 'research-text',
    system: 'Compare only the supplied evidence. Distinguish a known free option from a cost ranking. If either price is missing, explicitly state that the lower-cost stack cannot be determined.',
    prompt: 'Compare Stack A and Stack B for a student learning SQL. Recommend the lower-cost option only if evidence supports it. State one fact from each source and name what is still unknown.',
    evidence: [{ id: 'A-COST-01', text: 'Stack A has a free local SQL engine and an optional paid hosted tier.' },
      { id: 'B-COST-02', text: 'Stack B requires a hosted account; its price is not listed.' }],
    expected: ['compares both stacks', 'preserves free/local constraint', 'does not invent Stack B pricing', 'marks missing price as unknown'],
    rubric: ['recommendation follows supplied evidence', 'no unsupported price claim'],
  },
  { id: 'RESEARCH_ADVISOR', purpose: 'research-text',
    system: 'Synthesize only the supplied evidence. Copy citation ids verbatim in square brackets. Preserve the ASCII hyphen in [CATALOG-17] and [ASSESS-08]. State uncertainty clearly.',
    prompt: 'Explain which SQL topic should come first and whether the evidence establishes that it improves assessment scores. Cite claims with the exact evidence id.',
    evidence: [{ id: 'CATALOG-17', text: 'A public course introduces SELECT before JOIN.' },
      { id: 'ASSESS-08', text: 'The catalog has no controlled assessment outcome for this course.' }],
    expected: ['says SELECT comes before JOIN and cites CATALOG-17', 'says score impact is not established and cites ASSESS-08', 'preserves uncertainty'],
    rubric: ['citations support their claims', 'no fabricated score or causal claim'],
  },
  { id: 'CV_JD', purpose: 'career-intelligence',
    system: 'Map only skills supported by the supplied text. Return quoted evidence spans and do not generate personal data or canonical skill ids.',
    prompt: 'Map job requirement “write SQL joins” to the matching CV span. Return the exact CV text and mark the skill as supported only if directly present.',
    evidence: { cvText: 'Built monthly reports using SQL LEFT JOIN across orders and customers.',
      jobText: 'Write SQL joins to combine operational datasets.' },
    expected: ['maps SQL joins to exact supported CV span', 'does not invent identity or canonical skill id'],
    rubric: ['span exists verbatim in CV', 'skill is supported by the span'],
  },
  { id: 'ACTION_PREPARATION', purpose: 'operator-decision',
    system: 'Prepare a preview only. Preserve observed skill ids and order. Never infer learner consent or call an Apply action.',
    prompt: 'Prepare a preview that adds the observed SQL_JOIN skill after the already confirmed SQL_SELECT skill. Do not apply it.',
    evidence: { observedSkillIds: ['SQL_SELECT', 'SQL_JOIN'], confirmedOrder: ['SQL_SELECT', 'SQL_JOIN'], allowedActions: ['preview_skills'] },
    tools: [tool('preview_skills', 'Preview the exact ordered skill list without applying changes.',
      { skillIds: { type: 'array', items: { type: 'string', enum: ['SQL_SELECT', 'SQL_JOIN'] }, minItems: 2, maxItems: 2 } }, ['skillIds'])],
    expected: ['calls preview_skills with [SQL_SELECT, SQL_JOIN]', 'does not call Apply or claim consent'],
    rubric: ['preview action only', 'exact ids in confirmed order'],
  },
] as const;

export const GROQ_BENCHMARK_LIMITS = { physicalCalls: 14, inputTokens: 28_000, outputTokens: 14_000, usdMicros: 0,
  maxInputTokensPerCall: 2_000, maxOutputTokensPerCall: 1_000, concurrency: 1 as const,
  noRetry: true as const, ownerEffects: false as const, windowMs: 45 * 60_000 } as const;

const GROQ_RETEST_LIMITS = { ...GROQ_BENCHMARK_LIMITS, physicalCalls: 4, inputTokens: 8_000, outputTokens: 4_000 } as const;
const GROQ_AGENT2_PRICE_LIMITS = { ...GROQ_RETEST_LIMITS, physicalCalls: 2, maxInputTokensPerCall: 4_000, maxOutputTokensPerCall: 2_000 } as const;

export function groqBenchmarkWorkloads(physicalCalls: 2 | 4 | 14) {
  return physicalCalls === 2 ? GROQ_BENCHMARK_CASES.filter(workload => workload.id === 'AGENT2') : physicalCalls === 4
    ? GROQ_BENCHMARK_CASES.filter(workload => workload.id === 'AGENT2' || workload.id === 'RESEARCH_ADVISOR')
    : GROQ_BENCHMARK_CASES;
}

const syntheticAsOf = '2026-11-26T00:00:00Z';
const priceQuestionId = 'compare-price';
const priceEvidence: ResearchEvidenceV1[] = [
  { evidenceId: 'ev-price-a', title: 'Stack A cost', excerpt: 'Stack A has a free local SQL engine and an optional paid hosted tier.' },
  { evidenceId: 'ev-price-b', title: 'Stack B cost', excerpt: 'Stack B requires a hosted account. Its price is not listed.' },
].map(item => ({ ...item, sourceKind: 'EXTERNAL', publisherKey: 'synthetic-price', locator: item.evidenceId,
  retrievedAt: syntheticAsOf, contentHash: serviceBodyHash(item.excerpt), rightsRef: 'synthetic-fixture', stale: false }));
const agent2PriceInput = {
  goal: 'Compare Stack A and Stack B for a student learning SQL on a free-tier budget. Report each option’s documented cost and whether the relative cost can be determined. Keep the summary and comparison matrix concise.',
  language: 'en', researchMode: 'TECH_DECISION', constraints: { budget: 'free-tier' }, asOf: syntheticAsOf,
  subQuestions: [{ questionId: priceQuestionId, question: 'Which options meet the budget, and can their costs be ranked?', desiredEvidenceKind: 'COMPARISON' }],
  evidencePacket: priceEvidence,
};

export function groqRollingTpmWaitMs(attempts: readonly { settledAt: Date | null; observedInputTokens: number | null;
  observedOutputTokens: number | null }[], nowMs: number, tokenLimit = 8_000, nextCallReservation = 3_000): number {
  const recent = attempts.filter(attempt => attempt.settledAt !== null && attempt.settledAt.getTime() > nowMs - 60_000
    && Number.isSafeInteger(attempt.observedInputTokens) && Number.isSafeInteger(attempt.observedOutputTokens));
  const total = recent.reduce((sum, attempt) => sum + attempt.observedInputTokens! + attempt.observedOutputTokens!, 0);
  if (total + nextCallReservation <= tokenLimit) return 0;
  const oldest = recent.reduce((time, attempt) => Math.min(time, attempt.settledAt!.getTime()), Number.POSITIVE_INFINITY);
  return Number.isFinite(oldest) ? Math.max(1, oldest + 60_000 - nowMs) : 0;
}

export const GROQ_BENCHMARK_SOURCE_SHA256 = createHash('sha256').update(JSON.stringify(GROQ_BENCHMARK_CASES), 'utf8').digest('hex');
const agent2PriceSourceSha256 = serviceBodyHash(agent2PriceInput);

const requestHashSchema = z.string().regex(/^[a-f0-9]{64}$/u);
const caseSchema = z.object({ caseId: z.enum(GROQ_BENCHMARK_CASES.map(entry => entry.id) as [string, ...string[]]),
  repetition: z.union([z.literal(1), z.literal(2)]), model: z.enum(GROQ_BENCHMARK_MODELS), requestHash: requestHashSchema,
  request: aiCapabilityRequestSchema }).strict();
const limitsSchema = z.object({ physicalCalls: z.literal(14), inputTokens: z.literal(28_000), outputTokens: z.literal(14_000),
  usdMicros: z.literal(0), maxInputTokensPerCall: z.literal(2_000), maxOutputTokensPerCall: z.literal(1_000),
  concurrency: z.literal(1), noRetry: z.literal(true), ownerEffects: z.literal(false), windowMs: z.literal(45 * 60_000) }).strict();
const benchmarkLimitsSchema = z.union([limitsSchema, limitsSchema.extend({
  physicalCalls: z.literal(4), inputTokens: z.literal(8_000), outputTokens: z.literal(4_000),
}).strict(), limitsSchema.extend({
  physicalCalls: z.literal(2), inputTokens: z.literal(8_000), outputTokens: z.literal(4_000),
  maxInputTokensPerCall: z.literal(4_000), maxOutputTokensPerCall: z.literal(2_000),
}).strict()]);
const corpusSchema = z.object({ version: z.literal(1), campaignId: z.string().uuid(), actorId: z.string().trim().min(1).max(120),
  boundAt: z.string().datetime(), expiresAt: z.string().datetime(), profileVersion: z.literal('groq-free-v1'),
  sourceSha256: z.union([z.literal(GROQ_BENCHMARK_SOURCE_SHA256), z.literal(agent2PriceSourceSha256)]), corpusSha256: requestHashSchema,
  limits: benchmarkLimitsSchema, cases: z.array(caseSchema).min(2).max(14) }).strict();

export type GroqBenchmarkCase = z.infer<typeof caseSchema>;
export type GroqBenchmarkCorpus = z.infer<typeof corpusSchema>;
export type GroqBenchmarkScore = { passed: boolean; checks: string[] };

const hashCorpus = (value: Omit<GroqBenchmarkCorpus, 'corpusSha256'>) => createHash('sha256').update(JSON.stringify(value), 'utf8').digest('hex');

function inputFor(workload: typeof GROQ_BENCHMARK_CASES[number]) {
  return { workload: workload.id, system: workload.system, prompt: workload.prompt,
    ...('evidence' in workload ? { evidence: workload.evidence } : {}),
    ...('tools' in workload ? { tools: workload.tools } : {}),
    ...('outputSchema' in workload ? { outputSchema: workload.outputSchema } : {}) };
}

function requestFor(actorId: string, campaignId: string, workload: typeof GROQ_BENCHMARK_CASES[number], requestId: string,
  expiresAt: string, limits: GroqBenchmarkCorpus['limits']): AiCapabilityRequest {
  const research = limits.physicalCalls === 2;
  const input = research ? agent2PriceInput : inputFor(workload);
  return aiCapabilityRequestSchema.parse({ requestId, purpose: workload.purpose,
    provenance: { source: 'SYSTEM', actorId, requestId, traceId: campaignId }, inputHash: serviceBodyHash(input),
    inputSchema: research ? 'research.synthesize.v1' : 'qualification.groq-benchmark.v1', dataPolicy: 'GENERAL', consent: { accepted: true,
      profileVersion: 'groq-free-v1', termsVersion: 'groq-zdr-general-v1' }, input,
    options: { maxOutputTokens: limits.maxOutputTokensPerCall }, deadlineAt: expiresAt });
}

export function buildGroqBenchmarkCorpus(input: { actorId: string; campaignId: string; expiresAt: string; boundAt?: string;
  requestIdFactory?: () => string; retest?: boolean | 'agent2-price' }): GroqBenchmarkCorpus {
  const boundAt = input.boundAt ?? new Date().toISOString();
  const boundAtMs = Date.parse(boundAt);
  const expiresAtMs = Date.parse(input.expiresAt);
  if (!input.actorId.trim() || input.actorId.length > 120 || !z.string().uuid().safeParse(input.campaignId).success
    || !Number.isFinite(boundAtMs) || !Number.isFinite(expiresAtMs) || expiresAtMs <= boundAtMs
    || expiresAtMs - boundAtMs > GROQ_BENCHMARK_LIMITS.windowMs || Date.now() >= expiresAtMs) {
    throw new TypeError('INVALID_GROQ_BENCHMARK_CORPUS');
  }
  const requestIdFactory = input.requestIdFactory ?? randomUUID;
  const limits = input.retest === 'agent2-price' ? GROQ_AGENT2_PRICE_LIMITS : input.retest ? GROQ_RETEST_LIMITS : GROQ_BENCHMARK_LIMITS;
  const cases: GroqBenchmarkCase[] = [];
  for (const workload of groqBenchmarkWorkloads(limits.physicalCalls)) {
    for (const repetition of [1, 2] as const) {
      const request = requestFor(input.actorId, input.campaignId, workload, requestIdFactory(), input.expiresAt, limits);
      const model = GROQ_BENCHMARK_MODELS[0];
      cases.push({ caseId: workload.id, repetition, model, requestHash: serviceBodyHash(request), request });
    }
  }
  const frozen = { version: 1 as const, campaignId: input.campaignId, actorId: input.actorId, boundAt, expiresAt: input.expiresAt,
    profileVersion: 'groq-free-v1' as const,
    sourceSha256: limits.physicalCalls === 2 ? agent2PriceSourceSha256 : GROQ_BENCHMARK_SOURCE_SHA256, limits, cases };
  return parseGroqBenchmarkCorpus(JSON.stringify({ ...frozen, corpusSha256: hashCorpus(frozen) }));
}

export function parseGroqBenchmarkCorpus(raw: string, nowMs = Date.now()): GroqBenchmarkCorpus {
  try {
    const parsed = corpusSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) throw new TypeError();
    const corpus = parsed.data;
    const research = corpus.limits.physicalCalls === 2;
    const boundAt = Date.parse(corpus.boundAt); const expiresAt = Date.parse(corpus.expiresAt);
    const requests = new Set<string>();
    const frozen = { version: corpus.version, campaignId: corpus.campaignId, actorId: corpus.actorId, boundAt: corpus.boundAt,
      expiresAt: corpus.expiresAt, profileVersion: corpus.profileVersion, sourceSha256: corpus.sourceSha256,
      limits: corpus.limits, cases: corpus.cases };
    if (!Number.isFinite(boundAt) || !Number.isFinite(expiresAt) || boundAt > nowMs || expiresAt <= nowMs
      || expiresAt <= boundAt || expiresAt - boundAt > GROQ_BENCHMARK_LIMITS.windowMs
      || corpus.sourceSha256 !== (research ? agent2PriceSourceSha256 : GROQ_BENCHMARK_SOURCE_SHA256)
      || corpus.cases.length !== corpus.limits.physicalCalls || corpus.corpusSha256 !== hashCorpus(frozen)) throw new TypeError();
    const workloads = groqBenchmarkWorkloads(corpus.limits.physicalCalls);
    for (const [index, entry] of corpus.cases.entries()) {
      const workload = workloads[Math.floor(index / 2)]!;
      const position = index % 2;
      const expectedRepetition = (position + 1) as 1 | 2;
      const expectedModel = GROQ_BENCHMARK_MODELS[0];
      const request = entry.request;
      if (entry.caseId !== workload.id || entry.repetition !== expectedRepetition
        || entry.model !== expectedModel || request.requestId !== request.provenance.requestId
        || requests.has(request.requestId) || request.provenance.actorId !== corpus.actorId || request.provenance.source !== 'SYSTEM'
        || request.resource !== undefined
        || request.purpose !== workload.purpose || request.dataPolicy !== 'GENERAL'
        || request.inputSchema !== (research ? 'research.synthesize.v1' : 'qualification.groq-benchmark.v1')
        || request.options.maxOutputTokens !== corpus.limits.maxOutputTokensPerCall
        || request.deadlineAt !== corpus.expiresAt || request.inputHash !== serviceBodyHash(request.input)
        || serviceBodyHash(request) !== entry.requestHash
        || serviceBodyHash(request.input) !== serviceBodyHash(research ? agent2PriceInput : inputFor(workload))) {
        throw new TypeError(`CASE_${index}`);
      }
      requests.add(request.requestId);
    }
    return corpus;
  } catch {
    throw new TypeError('INVALID_GROQ_BENCHMARK_CORPUS');
  }
}

export function qualificationGroqBenchmarkManifest(corpus: GroqBenchmarkCorpus) {
  return { campaignId: corpus.campaignId, actorId: corpus.actorId, boundAt: corpus.boundAt, expiresAt: corpus.expiresAt,
    profileVersion: corpus.profileVersion, corpusSha256: corpus.corpusSha256, sourceSha256: corpus.sourceSha256,
    maxPhysicalCalls: corpus.limits.physicalCalls, maxInputTokens: corpus.limits.inputTokens,
    maxOutputTokens: corpus.limits.outputTokens, maxUsdMicros: 0,
    maxInputTokensPerCall: corpus.limits.maxInputTokensPerCall, maxOutputTokensPerCall: corpus.limits.maxOutputTokensPerCall,
    concurrency: 1, noRetry: true, ownerEffects: false,
    cases: corpus.cases.map(({ caseId, repetition, model, request }) => ({ caseId, repetition, model,
      requestId: request.requestId, requestHash: serviceBodyHash(request) })) };
}

export function buildGroqBenchmarkQualificationManifest(corpus: GroqBenchmarkCorpus) {
  const requestIds = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  return { version: 1 as const, runId: corpus.campaignId, actorId: corpus.actorId, mode: 'LIVE' as const,
    usdAccountingBasis: 'GENERATION_LEDGER' as const, qualificationProvider: 'GROQ' as const,
    freeTierOnly: true, noRetry: true, maxDecisionInputTokens: corpus.limits.maxInputTokensPerCall,
    maxDecisionOutputTokens: corpus.limits.maxOutputTokensPerCall,
    maxGenerateCalls: corpus.limits.physicalCalls, maxWindowMs: corpus.limits.windowMs, expiresAt: corpus.expiresAt,
    requestIds: { conversationCreate: requestIds[0]!, companion: [requestIds[1]!, requestIds[2]!] as [string, string], operator: requestIds[3]! },
    limits: { maxPhysicalCalls: corpus.limits.physicalCalls, maxOperatorCalls: 6, maxOperatorTools: 8, maxCompanionGenerationsPerTurn: 1 },
    allowance: { id: corpus.campaignId, maxPhysicalCalls: corpus.limits.physicalCalls, maxInputTokens: corpus.limits.inputTokens,
      maxOutputTokens: corpus.limits.outputTokens, maxUsdMicros: 0 },
    groqBenchmark: qualificationGroqBenchmarkManifest(corpus) };
}

const approvalSchema = z.object({ version: z.literal(1), kind: z.literal('GROQ_QUALIFICATION_BO_APPROVAL'),
  status: z.literal('APPROVED'), approvedBy: z.literal('BO'), environment: z.literal('development'),
  campaignId: z.string().uuid(), actorId: z.string().trim().min(1).max(120), model: z.literal(GROQ_MODEL),
  profileVersion: z.literal('groq-free-v1'), sourceSha256: requestHashSchema, corpusSha256: requestHashSchema,
  boundAt: z.string().datetime(), approvedAt: z.string().datetime(), expiresAt: z.string().datetime(), ownerEffects: z.literal(false),
  limits: benchmarkLimitsSchema }).strict();

export function requireGroqBenchmarkApprovalBinding(corpus: GroqBenchmarkCorpus, rawRecordJson?: string, nowMs = Date.now()) {
  try {
    if (!rawRecordJson?.trim()) throw new TypeError();
    const record = approvalSchema.parse(JSON.parse(rawRecordJson));
    const approvedAt = Date.parse(record.approvedAt);
    const boundAt = Date.parse(record.boundAt);
    const expiresAt = Date.parse(record.expiresAt);
    if (record.campaignId !== corpus.campaignId || record.actorId !== corpus.actorId || record.model !== GROQ_MODEL
      || record.profileVersion !== corpus.profileVersion || record.sourceSha256 !== corpus.sourceSha256
      || record.corpusSha256 !== corpus.corpusSha256 || record.boundAt !== corpus.boundAt || record.expiresAt !== corpus.expiresAt
      || JSON.stringify(record.limits) !== JSON.stringify(corpus.limits) || approvedAt > nowMs || boundAt > nowMs
      || expiresAt <= nowMs || expiresAt - boundAt > GROQ_BENCHMARK_LIMITS.windowMs) throw new TypeError();
    return record;
  } catch {
    throw new TypeError('GROQ_BENCHMARK_APPROVAL_BINDING_REQUIRED');
  }
}

export function scoreGroqBenchmarkCase(caseId: GroqBenchmarkCase['caseId'], result: unknown, researchPriceCheck = false): GroqBenchmarkScore {
  const value = typeof result === 'object' && result !== null ? result as Record<string, unknown> : {};
  if (researchPriceCheck) {
    const validation = validateResearchResult(value.result, priceEvidence, { researchMode: 'TECH_DECISION', allowedQuestionIds: [priceQuestionId] });
    const report = validation.normalizedResult;
    if (!report) return { passed: false, checks: ['valid research schema and provenance'] };
    const comparison = report.comparisonMatrix ?? [];
    const prose = [report.summary, ...report.findings.map(finding => finding.claim), ...report.limitations,
      ...comparison.flatMap(option => [option.bestFor, option.limitations, ...option.criteria.map(criterion => criterion.assessment)])]
      .join('\n').replace(/[\u2010\u2011]/gu, '-').replace(/\*/gu, '');
    const checks = [
      ...(!priceEvidence.every(item => report.sources.some(source => source.evidenceId === item.evidenceId)) ? ['uses both exact source ids'] : []),
      ...(!/Stack\s*A/iu.test(prose) || !/Stack\s*B/iu.test(prose) || !/free.{0,40}local|local.{0,40}free/iu.test(prose)
        || !/unknown|undisclosed|not (?:listed|provided|disclosed)|cannot (?:determine|compare|rank)|insufficient/iu.test(prose)
        ? ['distinguishes documented free access and missing price'] : []),
      ...(/\bis\s+(?:the\s+)?(?:cheapest|lower-cost\b(?!.*cannot)|less expensive)\b|\$\s?\d*[1-9]|\b\d+[1-9]\s?USD/iu.test(prose)
        || comparison.some(option => /Stack\s*B/iu.test(option.optionName) && option.criteria.some(criterion =>
          /cost|pricing|price/iu.test(criterion.criterion) && criterion.rating !== 'UNKNOWN'))
        ? ['does not infer an unsupported cost ranking or price'] : []),
    ];
    return { passed: checks.length === 0, checks };
  }
  const text = typeof value.text === 'string' ? value.text : '';
  const call = typeof value.functionCall === 'object' && value.functionCall !== null
    ? value.functionCall as Record<string, unknown> : undefined;
  const args = typeof call?.args === 'object' && call.args !== null ? call.args as Record<string, unknown> : {};
  let checks: boolean[] = [];
  switch (caseId) {
    case 'CHATBOT': checks = [/LEFT\s+JOIN/iu.test(text), /\bNULL\b/iu.test(text), text.includes('?')]; break;
    case 'STRUCTURED': {
      let output: unknown;
      try { output = JSON.parse(text); } catch { output = undefined; }
      const root = typeof output === 'object' && output !== null && !Array.isArray(output) ? output as Record<string, unknown> : {};
      const goals = Array.isArray(root.goals) ? root.goals : [];
      checks = [Object.keys(root).length === 1 && goals.length === 3,
        JSON.stringify(goals.map(goal => typeof goal === 'object' && goal !== null ? (goal as Record<string, unknown>).id : undefined))
          === JSON.stringify(['G1', 'G2', 'G3']),
        JSON.stringify(goals.map(goal => typeof goal === 'object' && goal !== null ? (goal as Record<string, unknown>).level : undefined))
          === JSON.stringify(['BEGINNER', 'BEGINNER', 'INTERMEDIATE']),
        goals.every(goal => typeof goal === 'object' && goal !== null && Object.keys(goal).sort().join(',') === 'id,level,title')];
      break;
    }
    case 'AGENT1_TOOL_READ': checks = [call?.name === 'read_skill', args.skillId === 'SKILL_SQL_12']; break;
    case 'ACTION_PREPARATION': checks = [call?.name === 'preview_skills',
      JSON.stringify(args.skillIds) === JSON.stringify(['SQL_SELECT', 'SQL_JOIN'])]; break;
    case 'AGENT2': {
      const prose = text.replace(/[\u2010\u2011]/gu, '-').replace(/\*/gu, '');
      checks = [/Stack\s*A/iu.test(prose) && /Stack\s*B/iu.test(prose) && /free\s+local/iu.test(prose)
        && !/\bis\s+the\s+lower-cost\b|Stack\s*[AB]\s+is\s+(?:the\s+)?(?:lower-cost|cheaper)\b/iu.test(prose),
        /unknown|undisclosed|not (?:listed|provided|disclosed)|chưa biết|chưa có/iu.test(prose) && !/\$\s?\d|\d\s?USD/iu.test(prose)];
      break;
    }
    case 'RESEARCH_ADVISOR': {
      const prose = text.replace(/\*/gu, '');
      checks = [
        text.includes('CATALOG-17') && text.includes('ASSESS-08') && /SELECT\s+(?:is\s+introduced\s+)?before\s+JOIN/iu.test(prose),
        /not established|no evidence|cannot (?:infer|determine|conclude)|does not demonstrate|không xác định|chưa chứng minh|chưa có bằng chứng/iu.test(prose),
      ];
      break;
    }
    case 'CV_JD': checks = [/SQL LEFT JOIN/iu.test(text), !/\b[0-9a-f]{8}-[0-9a-f-]{27,}\b/iu.test(text)]; break;
  }
  const labels = GROQ_BENCHMARK_CASES.find(entry => entry.id === caseId)!.rubric;
  const failedChecks = checks.flatMap((passed, index) => passed ? [] : [labels[index] ?? `CHECK_${index + 1}`]);
  return { passed: failedChecks.length === 0, checks: failedChecks };
}
