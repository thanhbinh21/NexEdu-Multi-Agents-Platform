import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import type { ResearchEvidenceV1, ResearchStepArtifactV2, StartResearchInputV1 } from '@lms/types';
import {
  filterVibiResearchArtifacts,
  filterVibiResearchEvidence,
  loadVibiResearchTaskAuthorization,
} from '../../src/qualification/vibi-research-authorization.js';
import { PUBLISHER_INDEX_POLICY_VERSION } from '../../src/learning-research/publisher-manifest.js';

const NOW = Date.parse('2026-11-26T02:00:00.000Z');
const ACTOR = 'nexedu-ai-development-test-actor';

function makeTask(overrides: Record<string, unknown> = {}) {
  const input: StartResearchInputV1 = {
    requestId: randomUUID(),
    goal: 'Compare public PostgreSQL and Node.js documentation for a synthetic test project.',
    seeds: [],
    language: 'en',
    researchMode: 'APP_BLUEPRINT',
    consent: { accepted: true, profileVersion: 'vibi-research-synthetic-v1', termsVersion: 'vibi-synthetic-public-v1' },
  };
  return {
    id: randomUUID(),
    requestId: input.requestId,
    ownerId: ACTOR,
    input,
    sourcePolicyVersion: PUBLISHER_INDEX_POLICY_VERSION,
    acceptedAt: new Date(NOW - 1_000),
    deadlineAt: new Date(NOW + 10 * 60_000),
    conversationId: null,
    parentRequestId: null,
    status: 'QUEUED',
    usageJournal: null,
    ...overrides,
  };
}

function makeEnv(task: ReturnType<typeof makeTask>, overrides: Record<string, unknown> = {}) {
  const definition = {
    version: 1,
    grantId: randomUUID(),
    approvalRef: 'BO-VIBI-RESEARCH-DEV-001',
    actorId: ACTOR,
    accountAlias: 'nexedu-dev-vibi',
    profileVersion: 'vibi-research-synthetic-v1',
    termsVersion: 'vibi-synthetic-public-v1',
    model: 'deepseek-v4-flash',
    startsAt: new Date(NOW - 30_000).toISOString(),
    expiresAt: new Date(NOW + 24 * 60_000).toISOString(),
    dataClass: 'SYNTHETIC_PUBLIC',
    sourcePolicyVersion: PUBLISHER_INDEX_POLICY_VERSION,
    allowedPublisherKeys: ['postgresql-docs', 'nodejs-docs'],
    maxTasks: 1,
    maxPhysicalCalls: 6,
    maxUsdMicros: 100_000,
    maxInputTokensPerTask: 24_000,
    maxOutputTokensPerTask: 9_000,
    cases: [{ requestId: task.requestId, inputHash: serviceBodyHash(task.input) }],
    ...overrides,
  };
  return { NODE_ENV: 'development', NEXEDU_VIBI_RESEARCH_GRANT_JSON: JSON.stringify(definition) };
}

describe('Vibi Research task authorization', () => {
  it('binds an AI-owned task to its exact canonical input, source policy, route terms, and finite grant', () => {
    const task = makeTask();
    const authorization = loadVibiResearchTaskAuthorization(task, makeEnv(task), NOW);

    expect(authorization).toMatchObject({
      actorId: ACTOR,
      taskId: task.id,
      requestId: task.requestId,
      inputHash: serviceBodyHash(task.input),
      sourcePolicyVersion: PUBLISHER_INDEX_POLICY_VERSION,
      allowedPublisherKeys: ['postgresql-docs', 'nodejs-docs'],
      model: 'deepseek-v4-flash',
      expiresAt: NOW + 24 * 60_000,
      maxPhysicalCallsPerTask: 6,
      maxUsdMicros: 100_000,
      maxInputTokensPerTask: 24_000,
      maxOutputTokensPerTask: 9_000,
    });
    expect(authorization?.grantHash).toMatch(/^[a-f0-9]{64}$/u);
  });

  it.each([
    ['another actor', { ownerId: 'ordinary-learner' }],
    ['different source policy', { sourcePolicyVersion: 'publisher-index-next-v1' }],
    ['expired task', { deadlineAt: new Date(NOW + 60 * 60_000) }],
    ['conversation task', { conversationId: randomUUID() }],
  ])('denies %s before any Vibi route can be selected', (_name, overrides) => {
    const task = makeTask(overrides);
    expect(loadVibiResearchTaskAuthorization(task, makeEnv(task), NOW)).toBeUndefined();
  });

  it('denies an input edit after the approved case hash was issued', () => {
    const task = makeTask();
    const env = makeEnv(task);
    const editedTask = { ...task, input: { ...task.input, goal: 'private user goal unrelated to approved case' } };
    expect(loadVibiResearchTaskAuthorization(editedTask, env, NOW)).toBeUndefined();
  });

  it.each([
    ['private data class', { dataClass: 'PRIVATE' }],
    ['unknown source policy', { sourcePolicyVersion: 'caller-defined-source-policy' }],
    ['non-exportable publisher', { allowedPublisherKeys: ['private-corpus'] }],
    ['too many tasks', { maxTasks: 2 }],
    ['too many calls', { maxPhysicalCalls: 7 }],
    ['cost above approval', { maxUsdMicros: 100_001 }],
    ['unbounded input', { maxInputTokensPerTask: 24_001 }],
  ])('rejects a grant that declares %s', (_name, grantOverrides) => {
    const task = makeTask();
    expect(loadVibiResearchTaskAuthorization(task, makeEnv(task, grantOverrides), NOW)).toBeUndefined();
  });

  it('does not authorize a task when the grant is absent or expired', () => {
    const task = makeTask();
    expect(loadVibiResearchTaskAuthorization(task, {}, NOW)).toBeUndefined();
    expect(loadVibiResearchTaskAuthorization(task,
      makeEnv(task, { expiresAt: new Date(NOW).toISOString() }), NOW)).toBeUndefined();
  });

  it('does not authorize a live-looking task outside Development', () => {
    const task = makeTask();
    const env = makeEnv(task);
    expect(loadVibiResearchTaskAuthorization(task, { ...env, NODE_ENV: 'production' }, NOW)).toBeUndefined();
  });

  it('sends only currently exportable evidence from granted publisher keys', () => {
    const evidence: ResearchEvidenceV1[] = [
      {
        evidenceId: 'pg-public', sourceKind: 'EXTERNAL', publisherKey: 'postgresql-docs',
        normalizedUrl: 'https://www.postgresql.org/docs/17/queries-union.html',
        title: 'Combining Queries', locator: 'UNION', retrievedAt: new Date(NOW).toISOString(),
        contentHash: 'a'.repeat(64), rightsRef: 'POSTGRESQL_DOC_LICENSE', excerpt: 'Synthetic excerpt.', stale: false,
      },
      {
        evidenceId: 'node-public', sourceKind: 'EXTERNAL', publisherKey: 'nodejs-docs',
        normalizedUrl: 'https://nodejs.org/api/fs.html', title: 'File system', locator: 'API',
        retrievedAt: new Date(NOW).toISOString(), contentHash: 'b'.repeat(64),
        rightsRef: 'NODEJS_MIT_DOC_LICENSE', excerpt: 'Synthetic excerpt.', stale: false,
      },
      {
        evidenceId: 'catalog', sourceKind: 'NEXEDU_PUBLIC', publisherKey: 'nexedu-public-catalog',
        normalizedUrl: '/roadmaps/test-roadmap', entityId: 'test-roadmap', title: 'Catalog item',
        locator: 'catalog', retrievedAt: new Date(NOW).toISOString(), contentHash: 'c'.repeat(64),
        rightsRef: 'NEXEDU_PUBLIC_CATALOG', excerpt: 'Internal catalog excerpt.', stale: false,
      },
    ];
    const allowed = filterVibiResearchEvidence(evidence, ['postgresql-docs']);
    expect(allowed.map((item) => item.evidenceId)).toEqual(['pg-public']);
  });

  it('excludes resumed artifacts that reference evidence outside the persisted publisher allowlist', () => {
    const artifacts = [
      { stepId: 'analyze-1', phase: 'ANALYZE', basisHash: 'd'.repeat(64), questionIds: ['q1'],
        claims: [{ claimId: 'c1', questionId: 'q1', statement: 'Supported claim.', status: 'SUPPORTED', evidenceIds: ['pg-public'], scopeOrVersion: '17' }],
        coverage: { q1: 'COVERED' }, validatedAt: new Date(NOW).toISOString(), provider: 'vibi', model: 'deepseek-v4-flash' },
      { stepId: 'analyze-2', phase: 'ANALYZE', basisHash: 'e'.repeat(64), questionIds: ['q1'],
        claims: [{ claimId: 'c2', questionId: 'q1', statement: 'Unapproved source claim.', status: 'SUPPORTED', evidenceIds: ['catalog'], scopeOrVersion: 'current' }],
        coverage: { q1: 'COVERED' }, validatedAt: new Date(NOW).toISOString(), provider: 'groq', model: 'openai/gpt-oss-120b' },
    ] as ResearchStepArtifactV2[];
    expect(filterVibiResearchArtifacts(artifacts, new Set(['pg-public'])).map((item) => item.stepId)).toEqual(['analyze-1']);
  });
});
