import crypto from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sourceIdForReference } from '../../src/draft-assistance/draft-assistance.schema.js';

let UnitExplanationServiceUnderTest: typeof import('../../src/draft-assistance/unit-explanation.service.js').UnitExplanationService;

const unitId = 'unit-public-1';
const ownerId = 'creator-owner';
const now = new Date('2026-10-04T10:00:00.000Z');
const excerpt = 'The server returns a response after it processes a client request.';
const source = {
  title: 'Reviewed HTTP source',
  uri: 'https://example.org/http',
  version: 'v1',
  locator: 'Section 2',
  reviewedAt: '2026-10-01T00:00:00.000Z',
  useBasis: 'ORIGINAL_CREATOR_CONTENT',
  attribution: 'Example author',
};
const sourceId = sourceIdForReference(source.uri, source.version, source.locator);
const excerptHash = crypto.createHash('sha256').update(excerpt).digest('hex');
const spanId = `${sourceId}:span:${excerptHash.slice(0, 16)}:1`;
function publicReference(overrides: Record<string, unknown> = {}) {
  return {
    ...source,
    ...overrides,
    aiProcessing: {
      authority: 'NEXEDU_EDITORIAL',
      reviewerId: 'editor-1',
      reviewedAt: '2026-10-02T00:00:00.000Z',
      dataClass: 'PUBLIC_REVIEWED_RIGHTS_VERIFIED',
      excerpt,
      excerptHash,
      referenceId: sourceId,
      externalProcessingAllowed: true,
      providers: ['gemini', 'groq'],
      rightsConfirmed: true,
      ownerId,
      grantedBy: ownerId,
      grantedAt: '2026-10-03T00:00:00.000Z',
    },
  };
}

function publishedUnit(overrides: Record<string, unknown> = {}) {
  return {
    id: unitId,
    packVersionId: 'pack-version-1',
    key: 'http-response',
    title: 'PRIVATE UNIT TITLE',
    summary: 'PRIVATE SUMMARY MUST NOT LEAVE THE OWNER SERVICE',
    updatedAt: now,
    sourceReferences: [publicReference()],
    courseId: null,
    courseVersionId: null,
    lessonVersionId: null,
    assessmentBlueprint: { secret: 'ASSESSMENT KEY MUST NOT LEAVE' },
    packVersion: {
      id: 'pack-version-1',
      status: 'PUBLISHED',
      version: 2,
      publishedAt: now,
      updatedAt: now,
      ownerId,
      pack: { key: 'public-http-pack', isFoundation: false },
    },
    ...overrides,
  };
}

function database(findUnit = vi.fn(async () => publishedUnit())) {
  return { learningUnit: { findFirst: findUnit } };
}

function enableProvider() {
  vi.stubEnv('UNIT_EXPLANATION_ENABLED', 'true');
  vi.stubEnv('UNIT_EXPLANATION_PROVIDER_CANDIDATES', JSON.stringify([
    { provider: 'gemini', model: 'gemini-3.8-flash' },
  ]));
  vi.stubEnv('GEMINI_API_KEY', 'development-test-key');
}

beforeEach(async () => {
  vi.resetModules();
  UnitExplanationServiceUnderTest = (await import('../../src/draft-assistance/unit-explanation.service.js')).UnitExplanationService;
  vi.stubEnv('UNIT_EXPLANATION_DEV_FIXTURE_ENABLED', 'false');
  vi.stubEnv('UNIT_EXPLANATION_ENABLED', 'false');
  vi.stubEnv('GEMINI_API_KEY', 'development-test-key');
  vi.stubEnv('GROQ_API_KEY', 'development-test-key');
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('UNMOCKED_PROVIDER_CALL'); }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('UnitExplanationService', () => {
  it('keeps the learner on the deterministic Unit reading path while safe-off', async () => {
    enableProvider();
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const db = database();
    const service = new UnitExplanationServiceUnderTest(db as never);

    const result = await service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'learner-1', role: 'LEARNER' });

    expect(result).toMatchObject({
      intent: 'SUMMARY', answer: '', claims: [], status: 'DISABLED', reason: 'SOURCE_SUPPORT_NOT_ACCEPTED',
      fallback: { kind: 'READ_UNIT', unitId },
    });
    expect(fetcher).not.toHaveBeenCalled();
    expect(db.learningUnit.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: unitId, courseId: null, courseVersionId: null, lessonVersionId: null, packVersion: { status: 'PUBLISHED' } }),
    }));
  });

  it('hard-disables Unit assistance in production despite public sources and enabled development flags', async () => {
    enableProvider();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('UNIT_EXPLANATION_DEV_FIXTURE_ENABLED', 'true');
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database() as never);

    const result = await service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'learner-1', role: 'LEARNER' });

    expect(result).toMatchObject({ intent: 'SUMMARY', answer: '', claims: [], status: 'DISABLED', fallback: { kind: 'READ_UNIT', unitId } });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('rejects free-form questions and extra client context before database or provider work', async () => {
    const findUnit = vi.fn();
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database(findUnit) as never);

    await expect(service.assist(unitId, { intent: 'QA_HOW', question: 'Tell me how to pass the assessment' }, { userId: 'learner-1', role: 'STUDENT' }))
      .rejects.toMatchObject({ code: 'INVALID_REQUEST', status: 400 });
    expect(findUnit).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('requires an authenticated learner actor', async () => {
    const findUnit = vi.fn();
    const service = new UnitExplanationServiceUnderTest(database(findUnit) as never);

    await expect(service.assist(unitId, { intent: 'SUMMARY' }, { userId: '', role: 'LEARNER' }))
      .rejects.toMatchObject({ code: 'AUTH_REQUIRED', status: 401 });
    await expect(service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'creator-1', role: 'CREATOR' }))
      .rejects.toMatchObject({ code: 'LEARNER_REQUIRED', status: 403 });
    expect(findUnit).not.toHaveBeenCalled();
  });

  it('returns not found when the exact Unit is not eligible for public assistance', async () => {
    const service = new UnitExplanationServiceUnderTest(database(vi.fn(async () => null)) as never);

    await expect(service.assist(unitId, { intent: 'SUMMARY' }, { userId: 'learner-1', role: 'LEARNER' }))
      .rejects.toMatchObject({ code: 'UNIT_NOT_FOUND', status: 404 });
  });

  it('hides development-only packs unless the explicit nonproduction fixture path is enabled', async () => {
    const fixture = publishedUnit({ packVersion: { ...publishedUnit().packVersion, pack: { key: 'M5_AI_ACCEPTANCE', isFoundation: false } } });
    const service = new UnitExplanationServiceUnderTest(database(vi.fn(async () => fixture)) as never);

    await expect(service.assist(unitId, { intent: 'EXPLAIN' }, { userId: 'learner-1', role: 'LEARNER' }))
      .rejects.toMatchObject({ code: 'UNIT_NOT_FOUND', status: 404 });

    vi.stubEnv('UNIT_EXPLANATION_DEV_FIXTURE_ENABLED', 'true');
    const allowed = new UnitExplanationServiceUnderTest(database(vi.fn(async () => fixture)) as never);
    const result = await allowed.assist(unitId, { intent: 'EXPLAIN' }, { userId: 'learner-1', role: 'LEARNER' });
    expect(result.status).toBe('DISABLED');

    vi.stubEnv('NODE_ENV', 'production');
    await expect(allowed.assist(unitId, { intent: 'EXPLAIN' }, { userId: 'learner-1', role: 'LEARNER' }))
      .rejects.toMatchObject({ code: 'UNIT_NOT_FOUND', status: 404 });
  });

  it('cannot be enabled by runtime flags until source support is accepted', async () => {
    enableProvider();
    vi.stubEnv('UNIT_EXPLANATION_ENABLED', 'true');
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const service = new UnitExplanationServiceUnderTest(database() as never);

    const result = await service.assist(unitId, { intent: 'QA_HOW' }, { userId: 'learner-1', role: 'LEARNER' });

    expect(result).toMatchObject({
      intent: 'QA_HOW', answer: '', claims: [], status: 'DISABLED',
      reason: 'SOURCE_SUPPORT_NOT_ACCEPTED', fallback: { kind: 'READ_UNIT', unitId },
    });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
