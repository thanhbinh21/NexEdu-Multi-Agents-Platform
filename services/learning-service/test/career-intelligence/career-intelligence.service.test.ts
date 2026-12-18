import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiProviderClientError, serviceBodyHash } from '@lms/nestjs-common';
import { createHash } from 'node:crypto';

const { getPublicRoadmapCatalog, importPublicJdUrl } = vi.hoisted(() => ({ getPublicRoadmapCatalog: vi.fn(), importPublicJdUrl: vi.fn() }));
vi.mock('../../src/modules/roadmap-knowledge/clients/course-roadmap-client.js', () => ({ getPublicRoadmapCatalog }));
vi.mock('../../src/modules/roadmap-knowledge/career-intelligence/public-jd-import.js', () => ({ importPublicJdUrl }));

import { CareerIntelligenceService } from '../../src/modules/roadmap-knowledge/career-intelligence/career-intelligence.service.js';
import { prepareCareerDraft } from '../../src/modules/roadmap-knowledge/roadmap/personal-roadmap-skills.js';

const routeModel = 'openai/gpt-oss-120b';
const routeTerms = 'career-groq-zdr-v1:test-route-v1';
const requestId = '96d73db1-1c8d-4e91-8d77-b8f77a11c9d0';
const profile = {
  capability: 'career-intelligence' as const,
  configured: true,
  enabled: true,
  featureEnabled: true,
  provider: 'groq',
  model: routeModel,
  routeVersion: 'test-route-v1',
  profileVersion: 'career-profile-v1',
  termsVersion: routeTerms,
  disclosure: 'Reviewed redacted career text is sent to the approved Groq route.',
  maxOutputTokens: 2_000,
};
const groqModel = 'openai/gpt-oss-20b';
const groqTerms = 'career-groq-zdr-v1:test-route-v2';
const groqProfile = { ...profile, provider: 'groq', model: groqModel, termsVersion: groqTerms,
  disclosure: 'Reviewed redacted career text is sent to the approved Groq route.' };
const dataset = {
  id: 'catalog',
  items: [{ id: 'sql', title: 'SQL', aliases: [], tags: [], content: {
    scope: 'SQL fundamentals', inScope: ['SQL basics'], outOfScope: [], outcomes: [{ id: 'outcome', description: 'SQL basics' }], coreIdeas: [], sourceIds: [],
  }, provenance: { derivation: 'NEXEDU_AUTHORED', topic: 'SQL', sourceIds: [], accessedAt: '2026-01-01', sourceRevision: '1', editorId: 'editor' } }],
  roadmaps: [{ id: 'backend', slug: 'backend', title: 'Backend', description: 'Backend', kind: 'SKILL_BASED', status: 'SUPPORTED',
    scope: { audience: 'Learner', inScope: [], outOfScope: [], entryAssumptions: [], outcomes: [] }, groups: [], choiceSets: [], branches: [],
    placements: [{ id: 'placement', itemId: 'sql', groupId: 'main', order: 0, importance: 'REQUIRED', context: '' }], relations: [], links: [], coverageManifest: { requirements: [], benchmarks: [] } }],
  sources: [], resources: [], itemResourceMappings: [],
};

function providerResponse(content: unknown, id = requestId, model = routeModel) {
  return {
    requestId: id,
    status: 'SETTLED' as const,
    usage: { inputTokens: 100, outputTokens: 50 },
    result: { model, text: JSON.stringify(content), providerCalls: 1 },
    expiresAt: '2026-10-30T18:00:00.000Z',
  };
}

function configureAi(capabilityProfile = profile) {
  const ai = {
    getCapabilityProfile: vi.fn(async () => capabilityProfile),
    generateCapability: vi.fn(async (request: { requestId: string; input: Record<string, unknown> }) =>
      providerResponse({ mentions: [] }, request.requestId, capabilityProfile.model)),
  };
  return ai;
}

function careerConsent(overrides: Record<string, unknown> = {}) {
  return { accepted: true as const, provider: 'groq' as const, model: routeModel, termsVersion: routeTerms,
    profileVersion: profile.profileVersion, reviewedRedacted: true as const, dataRightsConfirmed: true as const, ...overrides };
}

describe('CareerIntelligenceService', () => {
  it('does not infer consent for a new gateway when the client omits the current binding', async () => {
    const ai = configureAi();
    const result = await new CareerIntelligenceService(ai as never).analyzeCareerSources('learner-1', {
      sources: [{ kind: 'CV', text: 'SQL development experience' }], useAi: true, requestId,
      consent: careerConsent({ profileVersion: undefined }),
    });
    expect(result.provider.used).toBe(false);
    expect(ai.generateCapability).not.toHaveBeenCalled();
  });
  it('reports an unavailable provider when no compatible Career route is configured', async () => {
    const ai = configureAi({ ...profile, configured: false, enabled: false, provider: 'disabled', model: null });
    const capabilities = await new CareerIntelligenceService(ai as never).capabilities();
    expect(capabilities.provider).toMatchObject({ id: 'disabled', configured: false, consentTermsAvailable: false });
  });
  beforeEach(() => {
    vi.clearAllMocks();
    getPublicRoadmapCatalog.mockResolvedValue({ dataset });
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.useRealTimers(); });

  it('blocks new analysis and matching during Career maintenance before catalog or provider work', async () => {
    const ai = configureAi({ ...profile, featureEnabled: false });
    const service = new CareerIntelligenceService(ai as never);

    await expect(service.analyzeCareerSources('creator-1', {
      sources: [{ kind: 'JD', text: 'Required SQL.' }],
    })).rejects.toMatchObject({ code: 'AI_FEATURE_DISABLED', statusCode: 503 });
    await expect(service.match('admin-1', { requirements: [] } as never))
      .rejects.toMatchObject({ code: 'AI_FEATURE_DISABLED', statusCode: 503 });
    expect(getPublicRoadmapCatalog).not.toHaveBeenCalled();
    expect(ai.generateCapability).not.toHaveBeenCalled();
  });

  it('rejects new Career work if the persisted feature state cannot be read', async () => {
    const ai = configureAi();
    ai.getCapabilityProfile.mockRejectedValue(new Error('unavailable'));
    await expect(new CareerIntelligenceService(ai as never).match('creator-1', { requirements: [] } as never))
      .rejects.toMatchObject({ code: 'CAREER_FEATURE_UNAVAILABLE', statusCode: 503 });
    expect(getPublicRoadmapCatalog).not.toHaveBeenCalled();
  });

  it('generates a source-free proposal with the dedicated operation after verifying owner fingerprints', async () => {
    const deepseek = { ...profile, provider: 'deepseek', model: 'deepseek-v4-flash', termsVersion: 'deepseek-reviewed-v1' };
    const ai = configureAi(deepseek);
    ai.generateCapability.mockImplementation(async request => providerResponse({ skillOrder: ['sql-skill'], stages: [{ title: 'Nền tảng SQL', skillIds: ['sql-skill'] }] }, request.requestId, deepseek.model));
    const service = new CareerIntelligenceService(ai as never);
    const skills = [{ id: 'sql-skill', label: 'SQL', priority: 'MUST' as const, catalogRef: { kind: 'ITEM' as const, id: 'sql' } }];
    const careerDraft = { version: 2 as const, sourceKinds: ['CV' as const] };
    const title = 'Private title private@example.invalid';
    const baseline = await prepareCareerDraft({ dataset } as never, 'learner-1', title, skills, careerDraft);
    const command = { requestId, title, skills, careerDraft, sourceFingerprint: baseline.sourceFingerprint, draftFingerprint: baseline.draftFingerprint,
      consent: { ...careerConsent({ provider: 'deepseek', model: deepseek.model, termsVersion: deepseek.termsVersion }), profileVersion: deepseek.profileVersion } };
    const result = await service.generateRoadmap('learner-1', command);
    expect(result.proposal.title).toBe(title);
    expect(result.proposal.skills).toEqual(skills);
    const dispatched = ai.generateCapability.mock.calls[0]![0] as any;
    expect(dispatched).toMatchObject({ operation: 'ROADMAP_GENERATION', purpose: 'career-intelligence', provenance: { actorId: 'learner-1' } });
    expect(JSON.stringify(dispatched.input)).not.toContain('private@example.invalid');
    expect(ai.getCapabilityProfile).toHaveBeenCalledWith('career-intelligence', undefined, 'ROADMAP_GENERATION');
    ai.generateCapability.mockClear();
    await expect(service.generateRoadmap('learner-1', { ...command, sourceFingerprint: 'a'.repeat(64) })).rejects.toMatchObject({ code: 'CAREER_REVIEW_STALE' });
    expect(ai.generateCapability).not.toHaveBeenCalled();
  });

  it('preserves a learner review intent on the selected catalog item', async () => {
    const result = await prepareCareerDraft({ dataset } as never, 'learner-1', 'Review SQL',
      [{ id: 'skill.sql', label: 'SQL', priority: 'MUST', catalogRef: { kind: 'ITEM', id: 'sql' } }],
      { version: 2, sourceKinds: ['CV'], reviewSkillIds: ['skill.sql'] });

    expect(result.skillComposition.canonicalItems[0]).toMatchObject({ itemId: 'sql', intent: 'REVIEW' });
    expect(result.document.placements.find(({ ref }) => ref.kind === 'CANONICAL' && ref.itemId === 'sql')?.context).toContain('Ôn tập');
  });

  it('keeps one shared placement for learning when another selection only requests review', async () => {
    const catalog = { ...dataset, items: [{ ...dataset.items[0]!, aliases: ['Data queries'] }] };
    const skills = [{ id: 'skill.sql', label: 'SQL', priority: 'MUST' as const },
      { id: 'skill.query', label: 'Data queries', priority: 'NICE' as const }];
    for (const order of [skills, [...skills].reverse()]) {
      const result = await prepareCareerDraft({ dataset: catalog } as never, 'learner-1', 'Shared SQL', order,
        { version: 2, sourceKinds: ['CV'], reviewSkillIds: ['skill.sql'] });
      expect(result.document.placements).toHaveLength(1);
      expect(result.document.placements[0]).toMatchObject({ context: '', importance: 'REQUIRED' });
      expect(result.skillComposition.canonicalItems[0]?.intent).toBe('LEARN');
    }
  });

  it('returns V2 source-bound skills and keeps private CV out of provider requests', async () => {
    const ai = configureAi();
    vi.stubEnv('CAREER_V2_AI_PUBLIC_EXPORT_ENABLED', 'true');
    const service = new CareerIntelligenceService(ai as never);
    const result = await service.analyzeCareerSources('learner-1', {
      version: 2, sourceRevision: 5, sources: [{ kind: 'CV', text: 'Role: Backend Developer\nSkills: SQL' }], useAi: true, requestId,
    });
    expect(result).toMatchObject({ version: 2, sourceRevision: 5, catalogAvailable: true, provider: { used: false },
      roleHints: [{ kind: 'CV', title: 'Backend Developer' }], skills: [{ skillKey: 'sql', gap: 'CV_ONLY' }] });
    expect(result.requirements[0]).not.toHaveProperty('evidenceContext');
    expect(ai.generateCapability).not.toHaveBeenCalled();
  });

  it('keeps deterministic candidates when the provider omits them and quarantines its novel grounded mention', async () => {
    const ai = configureAi();
    vi.stubEnv('CAREER_V2_AI_PUBLIC_EXPORT_ENABLED', 'true');
    const service = new CareerIntelligenceService(ai as never);
    const text = 'Required SQL and Pulumi.';
    vi.stubEnv('CAREER_V2_AI_PUBLIC_JD_SHA256_ALLOWLIST', createHash('sha256').update(text).digest('hex'));
    const start = text.indexOf('Pulumi');
    ai.generateCapability.mockResolvedValueOnce(providerResponse({ mentions: [
      { sourceIndex: 0, start, end: start + 6, label: 'Pulumi', priority: 'MUST', negated: false, alternativeGroup: '', scope: '', ambiguityReason: '' },
    ], learningOrder: [{ sourceIndex: 0, start, end: start + 6 }, { sourceIndex: 0, start: 0, end: 3 }, { sourceIndex: 0, start: 9, end: 12 }] }));
    const input = { version: 2 as const, sourceRevision: 7, sources: [{ kind: 'JD' as const, text }], useAi: true, requestId };
    const consent = careerConsent({ sourceRevision: 7, publicJdSha256: createHash('sha256').update(text).digest('hex') });
    const result = await service.analyzeCareerSources('learner-1', { ...input, consent });
    expect(result.provider).toMatchObject({ used: true, status: 'USED' });
    expect(result.skills).toEqual([
      expect.objectContaining({ skillKey: 'sql', confidence: 'VERIFIED_ALIAS' }),
      expect.objectContaining({ skillKey: 'pulumi', confidence: 'REVIEW_REQUIRED', evidence: [expect.objectContaining({ origin: 'AI_CANDIDATE', confirmed: false })] }),
    ]);
    expect(result.learningOrder).toEqual(['pulumi', 'sql']);
    const stale = await service.analyzeCareerSources('learner-1', { ...input, sourceRevision: 8, consent });
    expect(stale.provider.used).toBe(false);
    const unpublished = 'Internal hiring project. SQL required.';
    const privateJd = await service.analyzeCareerSources('learner-1', { ...input, sources: [{ kind: 'JD', text: unpublished }],
      consent: careerConsent({ sourceRevision: 7, publicJdSha256: createHash('sha256').update(unpublished).digest('hex') }) });
    expect(privateJd.provider.used).toBe(false);
    expect(privateJd.requirements.map(({ label }) => label)).toEqual(['SQL']);
    expect(ai.generateCapability).toHaveBeenCalledTimes(1);
  });

  it('returns only evidence-linked contextual suggestions and a safe topic for unsupported catalog evidence', async () => {
    const ai = configureAi();
    vi.stubEnv('CAREER_V2_AI_PUBLIC_EXPORT_ENABLED', 'true');
    const text = 'Backend Engineer with production responsibility for Pulumi infrastructure.';
    const start = text.indexOf('Pulumi');
    ai.generateCapability.mockImplementationOnce(async request => providerResponse({
      mentions: [{ sourceIndex: 0, start, end: start + 6, label: 'Pulumi', priority: 'UNSPECIFIED', negated: false,
        alternativeGroup: '', scope: '', ambiguityReason: '' }],
      learningOrder: [], documentAssessment: { valid: true, status: 'VALID', reason: 'CV công nghệ hợp lệ.' },
      inferredRole: { title: 'Backend Engineer', company: '' }, stageSuggestions: [],
      evidenceAnalysis: [{ sourceIndex: 0, start, end: start + 6, context: 'OPERATED', recommendation: 'CONFIRM',
        suggestedTopic: 'Tìm hiểu Pulumi nâng cao' }],
    }, request.requestId));

    const result = await new CareerIntelligenceService(ai as never).analyzeCareerSources('learner-1', {
      version: 2, sourceRevision: 14, sources: [{ kind: 'CV', text }], useAi: true, requestId,
      consent: careerConsent({ sourceRevision: 14 }),
    });

    expect(result.provider).toMatchObject({ used: true, status: 'USED' });
    expect(result.evidenceAnalysis).toEqual([{ requirementId: result.requirements.find(({ label }) => label === 'Pulumi')?.id,
      sourceIndex: 0, start, end: start + 6, context: 'OPERATED', recommendation: 'CONFIRM',
      suggestedTopic: 'Tìm hiểu Pulumi nâng cao' }]);
    const providerInput = ai.generateCapability.mock.calls[0]![0].input as {
      prompt: string; schema: { properties: { evidenceAnalysis?: unknown } };
    };
    expect(providerInput.prompt).toContain('evidenceAnalysis');
    expect(providerInput.schema.properties.evidenceAnalysis).toBeDefined();
  });

  it('keeps JD demand separate from CV experience and hides suggestions for a supported skill', async () => {
    const ai = configureAi();
    const text = 'Backend developer. Required SQL. Docker preferred.';
    const mentions = ['SQL', 'Docker'].map(label => ({ sourceIndex: 0, start: text.indexOf(label), end: text.indexOf(label) + label.length,
      label, priority: 'UNSPECIFIED', negated: false, alternativeGroup: '', scope: '', ambiguityReason: '' }));
    ai.generateCapability.mockImplementationOnce(async request => providerResponse({
      mentions, evidenceAnalysis: mentions.map(({ sourceIndex, start, end, label }) => ({
        sourceIndex, start, end, context: label === 'SQL' ? 'PRIMARY_DUTY' : 'OPERATED',
        recommendation: 'LEARN_FIRST', suggestedTopic: `Tìm hiểu ${label} nâng cao`,
      })),
    }, request.requestId));
    const result = await new CareerIntelligenceService(ai as never).analyzeCareerSources('learner-1', {
      version: 2, sourceRevision: 3, sources: [{ kind: 'JD', text }], useAi: true, requestId,
      consent: careerConsent({ sourceRevision: 3 }),
    });
    expect(result.evidenceAnalysis).toHaveLength(1);
    expect(result.evidenceAnalysis?.[0]?.context).toBe('PRIMARY_DUTY');
    expect(ai.generateCapability.mock.calls[0]![0].input.schema).toMatchObject({
      properties: { evidenceAnalysis: { items: { properties: { context: { enum: ['PRIMARY_DUTY', 'MUST', 'NICE', 'ALTERNATIVE', 'UNCLEAR'] } } } } },
    });
    expect(result.evidenceAnalysis?.[0]?.suggestedTopic).toBeUndefined();
    expect(result.requirements.every(entry => !entry.confirmed)).toBe(true);
  });

  it('keeps the original analysis request when enrichment would exceed the native byte limit', async () => {
    const ai = configureAi();
    const text = 'Backend Engineer. Skills: SQL. ' + 'x'.repeat(18_100);
    await new CareerIntelligenceService(ai as never).analyzeCareerSources('learner-1', {
      version: 2, sourceRevision: 3, sources: [{ kind: 'CV', text }], useAi: true, requestId,
      consent: careerConsent({ sourceRevision: 3 }),
    });
    expect(ai.generateCapability).toHaveBeenCalledTimes(1);
    const input = ai.generateCapability.mock.calls[0]![0].input;
    expect(JSON.parse(String(input.prompt))).not.toHaveProperty('evidencePolicy');
    expect(input.schema).not.toHaveProperty('properties.evidenceAnalysis');
  });

  it('drops unsafe topics and contextual rows that do not resolve to verified evidence', async () => {
    const ai = configureAi();
    const text = 'Backend Engineer with production responsibility for Pulumi infrastructure.';
    const start = text.indexOf('Pulumi');
    ai.generateCapability.mockImplementationOnce(async request => providerResponse({
      mentions: [{ sourceIndex: 0, start, end: start + 6, label: 'Pulumi', priority: 'UNSPECIFIED', negated: false,
        alternativeGroup: '', scope: '', ambiguityReason: '' }],
      learningOrder: [], documentAssessment: { valid: true, status: 'VALID', reason: 'CV công nghệ hợp lệ.' },
      inferredRole: { title: 'Backend Engineer', company: '' }, stageSuggestions: [],
      evidenceAnalysis: [
        { sourceIndex: 0, start, end: start + 6, context: 'OPERATED', recommendation: 'CONFIRM',
          suggestedTopic: 'Tìm hiểu Pulumi cùng Nguyễn Văn A user@example.com https://example.com\u0001' },
        { sourceIndex: 0, start: start + 1, end: start + 7, context: 'OPERATED', recommendation: 'CONFIRM' },
      ],
    }, request.requestId));

    const result = await new CareerIntelligenceService(ai as never).analyzeCareerSources('learner-1', {
      version: 2, sourceRevision: 15, sources: [{ kind: 'CV', text }], useAi: true, requestId,
      consent: careerConsent({ sourceRevision: 15 }),
    });

    expect(result.provider).toMatchObject({ used: true, status: 'USED' });
    expect(result.evidenceAnalysis).toEqual([{ requirementId: result.requirements.find(({ label }) => label === 'Pulumi')?.id,
      sourceIndex: 0, start, end: start + 6, context: 'OPERATED', recommendation: 'CONFIRM' }]);
  });

  it.each([
    ['CV', 'Đang học Redis.', 'WANTS_TO_LEARN', 'LEARN_FIRST', undefined],
    ['CV', 'Muốn học Redis.', 'WANTS_TO_LEARN', 'LEARN_FIRST', 'LEARN_FIRST'],
    ['CV', 'Skills: Redis.', 'LISTED', 'REVIEW_IF_WANTED', 'ASK_LEARNER'],
    ['JD', 'Ưu tiên Redis.', 'NICE', 'REVIEW_IF_WANTED', 'ASK_LEARNER'],
  ] as const)('grounds learning intent in %s %s', async (kind, statement, context, recommendation, expected) => {
    const text = 'Backend developer. ' + statement;
    const ai = configureAi();
    const start = text.indexOf('Redis');
    const span = { sourceIndex: 0, start, end: start + 5 };
    ai.generateCapability.mockImplementationOnce(async request => providerResponse({
      mentions: [{ ...span, label: 'Redis', priority: 'UNSPECIFIED', negated: false, alternativeGroup: '', scope: '', ambiguityReason: '' }],
      evidenceAnalysis: [{ ...span, context, recommendation, suggestedTopic: '' }],
    }, request.requestId));
    const result = await new CareerIntelligenceService(ai as never).analyzeCareerSources('learner-1', {
      version: 2, sourceRevision: 3, sources: [{ kind, text }], useAi: true, requestId,
      consent: careerConsent({ sourceRevision: 3 }),
    });
    expect(result.provider.used).toBe(true);
    expect(result.evidenceAnalysis?.[0]?.recommendation).toBe(expected);
  });

  it('accepts the added CV contexts without turning self-report into mastery', async () => {
    const ai = configureAi();
    const text = 'Backend Engineer with limited exposure to Docker and no experience with Rust.';
    const dockerStart = text.indexOf('Docker');
    const rustStart = text.indexOf('Rust');
    ai.generateCapability.mockImplementationOnce(async request => providerResponse({
      mentions: [
        { sourceIndex: 0, start: dockerStart, end: dockerStart + 6, label: 'Docker', priority: 'UNSPECIFIED', negated: false,
          alternativeGroup: '', scope: '', ambiguityReason: '' },
        { sourceIndex: 0, start: rustStart, end: rustStart + 4, label: 'Rust', priority: 'UNSPECIFIED', negated: false,
          alternativeGroup: '', scope: '', ambiguityReason: '' },
      ],
      learningOrder: [], documentAssessment: { valid: true, status: 'VALID', reason: 'CV công nghệ hợp lệ.' },
      inferredRole: { title: 'Backend Engineer', company: '' }, stageSuggestions: [],
      evidenceAnalysis: [
        { sourceIndex: 0, start: dockerStart, end: dockerStart + 6, context: 'LIMITED', recommendation: 'ASK_LEARNER' },
        { sourceIndex: 0, start: rustStart, end: rustStart + 4, context: 'NO_EXPERIENCE', recommendation: 'ABSTAIN' },
      ],
    }, request.requestId));

    const result = await new CareerIntelligenceService(ai as never).analyzeCareerSources('learner-1', {
      version: 2, sourceRevision: 16, sources: [{ kind: 'CV', text }], useAi: true, requestId,
      consent: careerConsent({ sourceRevision: 16 }),
    });

    expect(result.evidenceAnalysis?.map(({ requirementId, context, recommendation }) => ({
      requirementId, context, recommendation,
    }))).toEqual([
      { requirementId: result.requirements.find(({ label }) => label === 'Docker')?.id, context: 'LIMITED', recommendation: 'ASK_LEARNER' },
      { requirementId: result.requirements.find(({ label }) => label === 'Rust')?.id, context: 'NO_EXPERIENCE', recommendation: 'ABSTAIN' },
    ]);
    expect(result.requirements.every(({ confirmed }) => !confirmed)).toBe(true);
  });

  it('does not accept V2 scopes that the reviewed source does not support', async () => {
    const ai = configureAi();
    const text = 'Required SQL and Docker.';
    const mentions = ['SQL', 'Docker'].map((label) => {
      const start = text.indexOf(label);
      return { sourceIndex: 0, start, end: start + label.length, label,
        priority: 'MUST', negated: false, alternativeGroup: '', scope: label === 'SQL' ? 'technology' : 'tool', ambiguityReason: '' };
    });
    ai.generateCapability.mockResolvedValueOnce(providerResponse({
      documentAssessment: { valid: true, status: 'VALID', reason: 'JD công nghệ hợp lệ.' },
      inferredRole: { title: 'Backend Developer', company: '' }, mentions, learningOrder: [], stageSuggestions: [],
    }));
    const result = await new CareerIntelligenceService(ai as never).analyzeCareerSources('learner-1', {
      version: 2, sourceRevision: 11, sources: [{ kind: 'JD', text }], useAi: true, requestId,
      consent: careerConsent({ sourceRevision: 11 }),
    });

    expect(result.requirements.map(({ label, scope }) => [label, scope])).toEqual([['SQL', undefined], ['Docker', undefined]]);
  });

  it('keeps V2 scopes derived from explicit source wording', async () => {
    const ai = configureAi();
    const text = 'Required SQL and Docker. Advanced Java. Python for data pipelines.';
    const mentions = ['SQL', 'Docker', 'Java', 'Python'].map((label) => {
      const start = text.indexOf(label);
      return { sourceIndex: 0, start, end: start + label.length, label,
        priority: 'MUST', negated: false, alternativeGroup: '', scope: 'skill', ambiguityReason: '' };
    });
    ai.generateCapability.mockResolvedValueOnce(providerResponse({
      documentAssessment: { valid: true, status: 'VALID', reason: 'JD công nghệ hợp lệ.' },
      inferredRole: { title: 'Backend Developer', company: '' }, mentions, learningOrder: [], stageSuggestions: [],
    }));
    const result = await new CareerIntelligenceService(ai as never).analyzeCareerSources('learner-1', {
      version: 2, sourceRevision: 12, sources: [{ kind: 'JD', text }], useAi: true, requestId,
      consent: careerConsent({ sourceRevision: 12 }),
    });

    expect(result.requirements.map(({ label, scope }) => [label, scope])).toEqual([
      ['SQL', undefined], ['Docker', undefined], ['Java', 'Advanced'], ['Python', 'data pipelines'],
    ]);
  });

  it('preserves provider scopes for V1 compatibility', async () => {
    const ai = configureAi();
    const text = 'Required SQL.';
    const start = text.indexOf('SQL');
    ai.generateCapability.mockResolvedValueOnce(providerResponse({ mentions: [{
      sourceIndex: 0, start, end: start + 3, label: 'SQL', priority: 'MUST', negated: false,
      alternativeGroup: '', scope: 'backend data access', ambiguityReason: '',
    }] }));
    const result = await new CareerIntelligenceService(ai as never).analyzeCareerSources('learner-1', {
      sources: [{ kind: 'JD', text }], useAi: true, requestId, consent: careerConsent(),
    });

    expect(result.requirements[0]?.scope).toBe('backend data access');
  });

  it('keeps public JD URL import disabled unless explicitly enabled', async () => {
    const service = new CareerIntelligenceService({} as never);
    await expect(service.importJd('learner-1', 'https://jobs.example.test/role'))
      .rejects.toMatchObject({ code: 'JD_URL_IMPORT_DISABLED_PASTE_TEXT', statusCode: 503 });
    expect(importPublicJdUrl).not.toHaveBeenCalled();
  });

  it('keeps deterministic extraction available without a versioned consent grant', async () => {
    const ai = configureAi();
    const service = new CareerIntelligenceService(ai as never);
    const result = await service.analyzeCareerSources('learner-1', {
      sources: [{ kind: 'JD', text: 'Required SQL.' }], useAi: true, consent: true, commandId: 'request-1',
    });
    expect(result.provider).toMatchObject({ requested: true, used: false, status: 'FALLBACK', reason: 'AI_CONSENT_REQUIRED' });
    expect(result.requirements.map((requirement) => requirement.label)).toEqual(['SQL']);
    expect(ai.generateCapability).not.toHaveBeenCalled();
  });

  it('rejects legacy Groq consent and missing reviewed-source rights confirmations', async () => {
    const ai = configureAi();
    const service = new CareerIntelligenceService(ai as never);
    const base = { sources: [{ kind: 'CV' as const, text: 'Reviewed redacted SQL experience.' }], useAi: true, commandId: 'consent-check' };
    const staleGroq = await service.analyzeCareerSources('learner-1', {
      ...base, consent: { accepted: true, provider: 'groq', model: 'old-model', termsVersion: 'old-terms' } as never,
    });
    const missingRights = await service.analyzeCareerSources('learner-2', { ...base, consent: careerConsent({ dataRightsConfirmed: false }) });
    const missingReview = await service.analyzeCareerSources('learner-3', { ...base, consent: careerConsent({ reviewedRedacted: false }) });
    expect([staleGroq, missingRights, missingReview].map(({ provider }) => provider.reason))
      .toEqual(['AI_CONSENT_REQUIRED', 'AI_CONSENT_REQUIRED', 'AI_CONSENT_REQUIRED']);
    expect(ai.generateCapability).not.toHaveBeenCalled();
  });

  it('uses the effective provider from the capability profile for public consent and uses the provider-neutral text contract', async () => {
    const ai = configureAi(groqProfile);
    ai.generateCapability.mockImplementationOnce(async (request: { requestId: string }) => providerResponse({ mentions: [
      { sourceIndex: 0, start: 9, end: 12, label: 'SQL', priority: 'MUST', negated: false },
    ] }, request.requestId, groqModel));
    const service = new CareerIntelligenceService(ai as never);
    const capability = await service.capabilities();
    expect(capability.provider).toMatchObject({ id: 'groq', model: groqModel, consentTermsVersion: groqTerms,
      configured: true, consentTermsAvailable: true });

    const consent = careerConsent({ provider: 'groq', model: groqModel, termsVersion: groqTerms });
    const result = await service.analyzeCareerSources('learner-groq', {
      sources: [{ kind: 'JD', text: 'Required SQL.' }], useAi: true, commandId: 'groq-career-consent', consent,
    });
    expect(result.provider).toMatchObject({ used: true, status: 'USED' });
    expect(ai.generateCapability).toHaveBeenCalledOnce();
    expect(ai.generateCapability.mock.calls[0]![0]).toMatchObject({
      purpose: 'career-intelligence', inputSchema: 'draft.text.v1',
      consent: { accepted: true, termsVersion: groqTerms, profileVersion: 'career-profile-v1' },
    });
  });

  it('rejects old Gemini consent when the effective career provider has changed to Groq', async () => {
    const ai = configureAi(groqProfile);
    const service = new CareerIntelligenceService(ai as never);
    const result = await service.analyzeCareerSources('learner-stale-provider', {
      sources: [{ kind: 'JD', text: 'Required SQL.' }], useAi: true, commandId: 'stale-gemini-career-consent',
      consent: careerConsent({ provider: 'gemini', model: 'gemini-legacy-model', termsVersion: 'gemini-legacy-terms' }),
    });
    expect(result.provider).toMatchObject({ used: false, status: 'FALLBACK', reason: 'AI_CONSENT_REQUIRED' });
    expect(ai.generateCapability).not.toHaveBeenCalled();
  });

  it('rejects duplicate source kinds before catalog retrieval', async () => {
    const service = new CareerIntelligenceService({} as never);
    await expect(service.analyzeCareerSources('learner-1', {
      sources: [{ kind: 'CV', text: 'SQL' }, { kind: 'CV', text: 'Java' }],
    })).rejects.toMatchObject({ code: 'DUPLICATE_CAREER_SOURCE_KIND', statusCode: 400 });
    expect(getPublicRoadmapCatalog).not.toHaveBeenCalled();
  });

  it('sends redacted sources with stable capability identity and validates exact UTF-16 evidence spans', async () => {
    const ai = configureAi();
    const text = 'Contact me at user@example.com. Required SQL.';
    const start = text.indexOf('SQL');
    ai.generateCapability.mockImplementationOnce(async (request: { requestId: string; input: Record<string, unknown> }) => {
      return providerResponse({ mentions: [
        { sourceIndex: 0, start, end: start + 3, label: 'SQL', priority: 'MUST', negated: false, alternativeGroup: '', scope: '', ambiguityReason: '' },
      ] }, request.requestId);
    });
    const service = new CareerIntelligenceService(ai as never);
    const result = await service.analyzeCareerSources('learner-1', {
      sources: [{ kind: 'JD', text }], useAi: true, commandId: 'stable-career-command', consent: careerConsent(),
    }, 'trace-fixture');

    expect(result.provider).toMatchObject({ requested: true, used: true, status: 'USED' });
    expect(result.requirements[0]).toMatchObject({ label: 'SQL', sourceText: 'SQL', confirmed: false, start });
    const request = ai.generateCapability.mock.calls[0]![0];
    expect(request.requestId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
    await service.analyzeCareerSources('learner-1', {
      sources: [{ kind: 'JD', text }], useAi: true, commandId: 'stable-career-command', consent: careerConsent(),
    });
    expect(ai.generateCapability.mock.calls[1]![0].requestId).toBe(request.requestId);
    expect(request).toMatchObject({
      purpose: 'career-intelligence', resource: { kind: 'CAREER_PROFILE', id: 'learner-1' },
      inputSchema: 'draft.text.v1', dataPolicy: 'GENERAL', options: { maxOutputTokens: 2_000 },
    });
    expect(request.inputHash).toBe(serviceBodyHash(request.input));
    expect(JSON.stringify(request.input)).not.toContain('user@example.com');
    expect(JSON.parse(String(request.input.prompt)).knownSpans).toContainEqual({ sourceIndex: 0, start, end: start + 3, label: 'SQL' });
  });

  it('lets the central request identity reject a changed payload for the same owner command', async () => {
    const ai = configureAi();
    ai.generateCapability.mockResolvedValueOnce(providerResponse({ mentions: [{
      sourceIndex: 0, start: 9, end: 12, label: 'SQL', priority: 'MUST', negated: false,
      alternativeGroup: null, scope: null, ambiguityReason: null,
    }] }));
    ai.generateCapability.mockRejectedValueOnce(new AiProviderClientError('AI_REQUEST_REJECTED', 409, 'INTEGRITY_FAILURE'));
    const service = new CareerIntelligenceService(ai as never);
    const input = { sources: [{ kind: 'JD' as const, text: 'Required SQL.' }], useAi: true, commandId: 'request-policy-change', consent: careerConsent() };

    expect((await service.analyzeCareerSources('learner-1', input)).provider.used).toBe(true);
    const changed = await service.analyzeCareerSources('learner-1', {
      ...input, sources: [{ kind: 'JD', text: 'Required SQL and Java.' }],
    });
    expect(changed.provider.reason).toBe('AI_REQUEST_ID_CONFLICT');
    expect(ai.generateCapability.mock.calls[0]![0].requestId).toBe(ai.generateCapability.mock.calls[1]![0].requestId);
    expect(ai.generateCapability.mock.calls[0]![0].inputHash).not.toBe(ai.generateCapability.mock.calls[1]![0].inputHash);
  });

  it('maps allowlisted central policy failures to stable Career fallback reasons', async () => {
    const ai = configureAi();
    ai.generateCapability.mockRejectedValueOnce(new AiProviderClientError('AI_REQUEST_REJECTED', 403, 'POLICY_DENIED'));
    const result = await new CareerIntelligenceService(ai as never).analyzeCareerSources('learner-1', {
      sources: [{ kind: 'JD', text: 'Required SQL.' }], useAi: true, commandId: 'policy-denied', consent: careerConsent(),
    });

    expect(result.provider).toMatchObject({ requested: true, used: false, reason: 'AI_NOT_CONFIGURED' });
  });

  it('falls back when the public catalog is unavailable and does not dispatch AI', async () => {
    const ai = configureAi();
    getPublicRoadmapCatalog.mockRejectedValueOnce(new Error('catalog unavailable'));
    const result = await new CareerIntelligenceService(ai as never).analyzeCareerSources('learner-1', {
      sources: [{ kind: 'JD', text: 'Required SQL.' }], useAi: true, commandId: 'request-catalog-down', consent: careerConsent(),
    });
    expect(result.provider.reason).toBe('AI_CATALOG_UNAVAILABLE');
    expect(result.requirements.map((requirement) => requirement.label)).toEqual(['SQL']);
    expect(ai.generateCapability).not.toHaveBeenCalled();
  });

  it('uses deterministic extraction when the provider profile is disabled', async () => {
    const ai = {
      getCapabilityProfile: vi.fn(async () => ({ ...profile, enabled: false })),
      generateCapability: vi.fn(),
    };
    const result = await new CareerIntelligenceService(ai as never).analyzeCareerSources('learner-1', {
      sources: [{ kind: 'JD', text: 'Required SQL.' }], useAi: true, commandId: 'disabled-profile', consent: careerConsent(),
    });
    expect(result.provider.reason).toBe('AI_NOT_CONFIGURED');
    expect(ai.generateCapability).not.toHaveBeenCalled();
  });

  it('falls back on invalid model output and empty output without changing native extraction', async () => {
    const ai = configureAi();
    ai.generateCapability.mockResolvedValueOnce(providerResponse({ mentions: Array.from({ length: 101 }, () => ({})) }));
    ai.generateCapability.mockResolvedValueOnce(providerResponse({ mentions: [] }));
    const service = new CareerIntelligenceService(ai as never);
    const invalid = await service.analyzeCareerSources('learner-1', {
      sources: [{ kind: 'JD', text: 'Required SQL.' }], useAi: true, commandId: 'bad-output', consent: careerConsent(),
    });
    expect(invalid.provider.reason).toBe('AI_PROVIDER_INVALID_OUTPUT');
    expect(invalid.requirements.map((requirement) => requirement.label)).toEqual(['SQL']);
    const empty = await service.analyzeCareerSources('learner-2', {
      sources: [{ kind: 'JD', text: 'Required SQL and Docker.' }], useAi: true, commandId: 'empty-output', consent: careerConsent(),
    });
    expect(empty.provider.reason).toBe('AI_EMPTY_OUTPUT_FALLBACK');
    expect(empty.requirements.map((requirement) => requirement.label)).toEqual(['SQL', 'Docker']);
  });

  it('blocks random non-CV/JD content and out-of-domain documents before mapping', async () => {
    const ai = configureAi();
    const service = new CareerIntelligenceService(ai as never);
    const receipt = await service.analyzeCareerSources('learner-1', {
      version: 2,
      sourceRevision: 1,
      sources: [{ kind: 'CV', text: 'Hóa đơn mua sắm tháng 11 tại siêu thị, mua bàn phím và cà phê Java hết 250000 VND.' }],
      useAi: false,
      commandId: 'non-career-receipt',
    });
    expect(receipt.documentAssessment).toMatchObject({ valid: false, status: 'NOT_CV_JD' });
    expect(receipt.requirements).toEqual([]);
    expect(ai.generateCapability).not.toHaveBeenCalled();

    const accounting = await service.analyzeCareerSources('learner-1', {
      version: 2,
      sourceRevision: 1,
      sources: [{ kind: 'CV', text: 'Kế toán trưởng với 5 năm kinh nghiệm báo cáo thuế, lập sổ cái kế toán và đối chiếu công nợ.' }],
      useAi: false,
      commandId: 'out-of-domain-accounting',
    });
    expect(accounting.documentAssessment).toMatchObject({ valid: false, status: 'OUT_OF_DOMAIN' });
    expect(accounting.requirements).toEqual([]);
  });

  it('blocks document when AI semantic assessment rejects it even with empty or deterministic spans', async () => {
    const ai = configureAi();
    vi.stubEnv('CAREER_V2_AI_PUBLIC_EXPORT_ENABLED', 'true');
    const text = 'Software technical manual note mentioning SQL syntax examples for reference only.';
    vi.stubEnv('CAREER_V2_AI_PUBLIC_JD_SHA256_ALLOWLIST', createHash('sha256').update(text).digest('hex'));
    ai.generateCapability.mockResolvedValueOnce(providerResponse({
      documentAssessment: { valid: false, status: 'NOT_CV_JD', reason: 'Tài liệu tham khảo kỹ thuật, không phải CV hoặc JD.' },
      mentions: [],
    }));
    const service = new CareerIntelligenceService(ai as never);
    const result = await service.analyzeCareerSources('learner-1', {
      version: 2,
      sourceRevision: 9,
      sources: [{ kind: 'JD', text }],
      useAi: true,
      requestId,
      consent: careerConsent({ sourceRevision: 9, publicJdSha256: createHash('sha256').update(text).digest('hex') }),
    });
    expect(result.documentAssessment).toMatchObject({ valid: false, status: 'NOT_CV_JD' });
    expect(result.requirements).toEqual([]);
    expect(result.provider).toMatchObject({ used: true, status: 'USED', reason: 'NOT_CV_JD' });
  });

  it('recovers AI-extracted skills when casing differs slightly from reviewed CV/JD text', async () => {
    const ai = configureAi();
    const text = 'Tuyển Backend Developer thành thạo PostgreSQL và TypeScript cho hệ thống API.';
    ai.generateCapability.mockResolvedValueOnce(providerResponse({
      documentAssessment: { valid: true, status: 'VALID', reason: 'JD công nghệ hợp lệ.' },
      inferredRole: { title: 'Backend Developer', company: '' },
      mentions: [{
        sourceIndex: 0, start: 0, end: 10, label: 'postgresql',
        priority: 'MUST', negated: false, alternativeGroup: '', scope: '', ambiguityReason: '',
      }],
      learningOrder: [],
      stageSuggestions: [{ title: 'Backend Core', skillLabels: ['PostgreSQL'] }],
    }));
    const service = new CareerIntelligenceService(ai as never);
    const result = await service.analyzeCareerSources('learner-1', {
      version: 2,
      sourceRevision: 3,
      sources: [{ kind: 'JD', text }],
      useAi: true,
      requestId,
      consent: careerConsent({ sourceRevision: 3 }),
    });
    expect(result.provider).toMatchObject({ used: true, status: 'USED' });
    expect(result.inferredRole).toMatchObject({ title: 'Backend Developer' });
    expect(result.requirements.some((req) => req.sourceText === 'PostgreSQL')).toBe(true);
  });

  it('strips markdown fences and preserves non-catalog skills in generateRoadmap', async () => {
    const deepseek = { ...profile, provider: 'deepseek', model: 'deepseek-v4-flash', termsVersion: 'deepseek-reviewed-v1' };
    const ai = configureAi(deepseek);
    ai.generateCapability.mockImplementationOnce(async (request) => ({
      ...providerResponse({}, request.requestId, deepseek.model),
      result: {
        model: deepseek.model,
        providerCalls: 1,
        text: '```json\n{"skillOrder":["sql-skill"],"stages":[{"title":"Nền tảng SQL","skillIds":["sql-skill"]}]}\n```',
      },
    }));
    const service = new CareerIntelligenceService(ai as never);
    const skills = [
      { id: 'sql-skill', label: 'SQL', priority: 'MUST' as const, catalogRef: { kind: 'ITEM' as const, id: 'sql' } },
      { id: 'custom-ml', label: 'Uncatalogued Tensor Skill', priority: 'NICE' as const },
    ];
    const careerDraft = { version: 2 as const, sourceKinds: ['CV' as const] };
    const baseline = await prepareCareerDraft({ dataset } as never, 'learner-1', 'SQL + Custom', skills, careerDraft);
    const command = {
      requestId,
      title: 'SQL + Custom',
      skills,
      careerDraft,
      sourceFingerprint: baseline.sourceFingerprint,
      draftFingerprint: baseline.draftFingerprint,
      consent: { ...careerConsent({ provider: 'deepseek', model: deepseek.model, termsVersion: deepseek.termsVersion }), profileVersion: deepseek.profileVersion },
    };
    const result = await service.generateRoadmap('learner-1', command);
    expect(result.proposal.skills.map((s) => s.id)).toEqual(['sql-skill', 'custom-ml']);
    expect(result.proposal.careerDraft.stageSuggestions).toEqual([{ title: 'Nền tảng SQL', skillLabels: ['SQL'] }]);
  });

  it('maps AiProviderClientError and invalid settled generation payloads to stable status codes', async () => {
    const deepseek = { ...profile, provider: 'deepseek', model: 'deepseek-v4-flash', termsVersion: 'deepseek-reviewed-v1' };
    const ai = configureAi(deepseek);
    const service = new CareerIntelligenceService(ai as never);
    const skills = [{ id: 'sql-skill', label: 'SQL', priority: 'MUST' as const, catalogRef: { kind: 'ITEM' as const, id: 'sql' } }];
    const careerDraft = { version: 2 as const, sourceKinds: ['CV' as const] };
    const baseline = await prepareCareerDraft({ dataset } as never, 'learner-1', 'SQL', skills, careerDraft);
    const baseCommand = {
      requestId,
      title: 'SQL',
      skills,
      careerDraft,
      sourceFingerprint: baseline.sourceFingerprint,
      draftFingerprint: baseline.draftFingerprint,
      consent: { ...careerConsent({ provider: 'deepseek', model: deepseek.model, termsVersion: deepseek.termsVersion }), profileVersion: deepseek.profileVersion },
    };

    for (const status of ['PENDING', 'RUNNING', 'UNKNOWN'] as const) {
      ai.generateCapability.mockResolvedValueOnce({ requestId, status });
      const pendingService = new CareerIntelligenceService(ai as never);
      await expect(pendingService.generateRoadmap('learner-1', baseCommand)).rejects.toMatchObject({ code: 'CAREER_GENERATION_UNKNOWN', statusCode: 409 });
    }

    ai.generateCapability.mockResolvedValueOnce({ requestId, status: 'FAILED', reason: 'PROVIDER_RESPONSE_INVALID' });
    await expect(service.generateRoadmap('learner-1', baseCommand)).rejects.toMatchObject({ code: 'CAREER_GENERATION_INVALID', statusCode: 422 });

    ai.generateCapability.mockRejectedValueOnce(new AiProviderClientError('AI_REQUEST_REJECTED', 429, 'QUOTA_EXCEEDED'));
    await expect(service.generateRoadmap('learner-1', baseCommand)).rejects.toMatchObject({ code: 'CAREER_RATE_LIMITED', statusCode: 429 });

    ai.generateCapability.mockRejectedValueOnce(new AiProviderClientError('AI_TRANSPORT_UNCERTAIN', 409, 'UNKNOWN_OUTCOME'));
    await expect(service.generateRoadmap('learner-1', baseCommand)).rejects.toMatchObject({ code: 'CAREER_GENERATION_UNKNOWN', statusCode: 409 });

    ai.generateCapability.mockRejectedValueOnce(new AiProviderClientError('AI_SERVICE_UNAVAILABLE', 503));
    await expect(service.generateRoadmap('learner-1', baseCommand)).rejects.toMatchObject({ code: 'CAREER_GENERATION_FAILED', statusCode: 503 });

    ai.generateCapability.mockResolvedValueOnce({
      ...providerResponse({}, requestId, deepseek.model),
      result: { model: deepseek.model, providerCalls: 1, text: '{not-json' },
    });
    await expect(service.generateRoadmap('learner-1', baseCommand)).rejects.toMatchObject({ code: 'CAREER_GENERATION_INVALID', statusCode: 422 });
  });
});
