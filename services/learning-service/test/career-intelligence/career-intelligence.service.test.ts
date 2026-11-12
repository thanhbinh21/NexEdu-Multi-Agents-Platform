import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiProviderClientError, serviceBodyHash } from '@lms/nestjs-common';

const { getPublicRoadmapCatalog, importPublicJdUrl } = vi.hoisted(() => ({ getPublicRoadmapCatalog: vi.fn(), importPublicJdUrl: vi.fn() }));
vi.mock('../../src/modules/roadmap-knowledge/clients/course-roadmap-client.js', () => ({ getPublicRoadmapCatalog }));
vi.mock('../../src/modules/roadmap-knowledge/career-intelligence/public-jd-import.js', () => ({ importPublicJdUrl }));

import { CareerIntelligenceService } from '../../src/modules/roadmap-knowledge/career-intelligence/career-intelligence.service.js';

const routeModel = 'gemini-3.5-flash-lite';
const routeTerms = 'career-gemini-free-reviewed-v1:test-route-v1';
const requestId = '96d73db1-1c8d-4e91-8d77-b8f77a11c9d0';
const profile = {
  capability: 'career-intelligence' as const,
  configured: true,
  enabled: true,
  provider: 'gemini',
  model: routeModel,
  routeVersion: 'test-route-v1',
  profileVersion: 'career-profile-v1',
  termsVersion: routeTerms,
  disclosure: 'Reviewed redacted career text is sent to Google Gemini Free.',
  maxOutputTokens: 2_000,
};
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

function providerResponse(content: unknown, id = requestId) {
  return {
    requestId: id,
    status: 'SETTLED' as const,
    usage: { inputTokens: 100, outputTokens: 50 },
    result: { model: routeModel, text: JSON.stringify(content), providerCalls: 1 },
    expiresAt: '2026-10-30T18:00:00.000Z',
  };
}

function configureAi() {
  vi.stubEnv('CAREER_AI_ENABLED', 'true');
  const ai = {
    getCapabilityProfile: vi.fn(async () => profile),
    generateCapability: vi.fn(async (request: { requestId: string; input: Record<string, unknown> }) => providerResponse({ mentions: [] }, request.requestId)),
  };
  return ai;
}

function careerConsent(overrides: Record<string, unknown> = {}) {
  return { accepted: true as const, provider: 'gemini' as const, model: routeModel, termsVersion: routeTerms,
    reviewedRedacted: true as const, dataRightsConfirmed: true as const, ...overrides };
}

describe('CareerIntelligenceService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getPublicRoadmapCatalog.mockResolvedValue({ dataset });
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.useRealTimers(); });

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
      inputSchema: 'gemini.text.v1', dataPolicy: 'GENERAL', options: { maxOutputTokens: 2_000 },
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

  it('keeps the capability off unless both the central profile and local gate are enabled', async () => {
    vi.stubEnv('CAREER_AI_ENABLED', 'true');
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
});
