import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import type { AiContextPacketV1, ChildTaskBindingV1 } from '@lms/types';
import { buildAiProviderRouteSetConsent } from '../../src/agent-core/policies/canonical-routes.js';
import { ChildTaskService } from '../../src/agent-core/child-task.service.js';
import { joinChildResult } from '../../src/agent-core/child-result-join.js';
import {
  analysisIntent,
  bindAnalysisResult,
  freezeCriterionAssessmentForAnalyst,
} from '../../src/learning-research/knowledge-analyst.js';
import { buildAiContextPacket } from '../../src/learning-companion/unified-context.js';
import { OpenAiCompatibleProviderAdapter } from '../../src/infrastructure/llm/openai-compatible-provider.js';
import { catalog, configured } from '../agent-core/policies/canonical-routes.fixture.js';
import { loadAiPolicy } from '../../src/agent-core/policies/ai-policy.js';

const routeSet = buildAiProviderRouteSetConsent(['PRIMARY', 'SECONDARY'].map((slot, index) => ({
  slot,
  processorId: index ? 'groq' : 'deepseek',
  model: index ? 'openai/gpt-oss-120b' : 'deepseek-v4.1-flash',
  profileVersion: `processing-v1.${(index ? 'b' : 'a').repeat(32)}`,
  termsVersion: `${slot.toLowerCase()}-terms-v1`,
  taskClasses: ['GROUNDED_CHAT', 'STUDY_TURN', 'KNOWLEDGE_SYNTHESIS'],
  dataClasses: ['GENERAL'],
}))) as any;

const now = '2026-12-03T00:00:00.000Z';
const future = '2026-12-03T05:00:00.000Z';
const pg16Url = 'https://www.postgresql.org/docs/16/release-16.html';
const pg17Url = 'https://www.postgresql.org/docs/17/release-17.html';

function makeExternalPassage(refId: string, url: string, text: string, expiresAt = future) {
  return {
    sourceRef: {
      schemaVersion: 2 as const,
      refId,
      sourceOwner: 'EXTERNAL' as const,
      entityId: 'postgresql-docs',
      sectionLocator: 'heading:sql-json',
      contentFingerprint: 'a'.repeat(64),
      publisherKey: 'postgresql-docs',
      rightsRef: 'POSTGRESQL_DOC_LICENSE',
      normalizedUrl: url,
      fetchedAt: now,
      expiresAt,
    },
    rights: {
      schemaVersion: 1 as const,
      accessScope: 'PUBLIC' as const,
      exportScope: 'APPROVED' as const,
      releaseStage: 'CONTENT' as const,
      fetchedAt: now,
      expiresAt,
    },
    text,
  };
}

function makePacket(passages: unknown[]): AiContextPacketV1 {
  return buildAiContextPacket({
    ownerId: 'learner-1',
    conversationId: randomUUID(),
    turnId: randomUUID(),
    runId: randomUUID(),
    purpose: 'ANALYSIS',
    goal: 'So sánh PostgreSQL 16 và PostgreSQL 17 theo JSON_TABLE.',
    policyVersion: 'p1',
    termsVersion: 't1',
    profileVersion: 'pr1',
    consentRevision: 1,
    createdAt: now,
    expiresAt: future,
    passages,
    selectedRefIds: passages.map((p: any) => p.sourceRef.refId),
    candidateOrder: passages.map((p: any) => p.sourceRef.refId),
  });
}

function makeRun(packet: AiContextPacketV1) {
  return {
    id: packet.runId,
    ownerId: packet.ownerId,
    conversationId: packet.conversationId,
    revision: 1,
    workflowEpoch: 1,
    writerGeneration: 1,
    goalHash: packet.goalHash,
    contextHash: packet.packetHash,
    profileVersion: 'processing-v1.' + 'a'.repeat(32),
    termsVersion: 'primary-terms-v1',
    createdAt: new Date(now),
    deadlineAt: new Date(future),
    payloadExpiresAt: new Date(future),
    metadataExpiresAt: new Date(future),
    status: 'RUNNING',
    contextPacket: packet,
  };
}

describe('Knowledge Analyst criterion-evidence verification', () => {
  it('preserves all five mandatory criteria through verification and rejects incomplete matrices', () => {
    const packet = makePacket([makeExternalPassage(randomUUID(), pg17Url, 'PostgreSQL 17 release notes.')]);
    const run = makeRun(packet);
    const options = ['16', '17', '18'].map(release => ({ id: 'pg' + release, productId: 'postgresql', release }));
    const criteria = ['Storage', 'Types', 'TTL', 'Availability', 'Scaling'].map(text => ({ id: text.toLowerCase(), text }));
    const frozen = freezeCriterionAssessmentForAnalyst({ packet, asOf: now, request: { options, criteria } });
    const binding: ChildTaskBindingV1 = {
      schemaVersion: 1, taskId: randomUUID(), revision: 1, parentEpoch: 1, workflowEpoch: 1, writerGeneration: 1,
      goalHash: packet.goalHash, contextHash: packet.packetHash, inputHash: serviceBodyHash(packet),
      parentRunId: run.id, conversationId: run.conversationId, ownerId: run.ownerId, kind: 'KNOWLEDGE_ANALYST',
      purpose: 'ANALYSIS', profileVersion: run.profileVersion, sourceRefIds: [], allocationId: randomUUID(),
      deadlineAt: future, expiresAt: future, goal: packet.goal,
      analysisOutputSchemaRef: 'ai.analysis.result.v3', criterionAssessment: frozen,
    };
    const cells = options.flatMap(option => criteria.map(criterion => ({
      optionId: option.id, criterionId: criterion.id, rawVerdict: 'INSUFFICIENT', anchors: [],
    })));
    const output = { schemaVersion: 3, title: 'Comparison', summary: 'Insufficient evidence', body: 'No supporting excerpts.',
      sourceRefIds: [], limitations: [], criterionAssessment: { packetId: frozen.packetHash, cells } };
    const verification = bindAnalysisResult(binding, output).criterionVerification;
    expect(verification?.criteria).toEqual(criteria);
    expect(verification?.cells).toHaveLength(15);
    expect(verification?.decision).toMatchObject({ type: 'DEFER', blockingCells: expect.any(Array) });
    cells.pop();
    expect(() => bindAnalysisResult(binding, output)).toThrow('INCOMPLETE_MATRIX');
  });

  it('matches whole technical terms and retains the scope preceding a selected statement', () => {
    const scope = 'Only the server edition exposes this capability.';
    const statement = 'Java support is unavailable in the embedded edition.';
    const text = `JavaScript libraries run in a browser. ${'Background reference material. '.repeat(70)} ${scope} ${statement}`;
    const packet = { ...makePacket([makeExternalPassage(randomUUID(), pg17Url, text)]), goal: 'Java' };
    const frozen = freezeCriterionAssessmentForAnalyst({ packet, asOf: now, request: {
      options: [{ id: 'p16', productId: 'postgresql', release: '16' }, { id: 'p17', productId: 'postgresql', release: '17' }],
      criteria: [{ id: 'java', text: 'Java' }],
    } });
    expect(frozen.evidence[0]!.excerpt).toContain(statement);
    expect(frozen.evidence[0]!.excerpt).toContain(scope);
  });
  it('preserves complete evidence for separate mandatory criteria instead of cutting the later restriction', () => {
    const support = 'PostgreSQL 18 supports virtual generated columns.';
    const restriction = 'A virtual generated column must not reference user-defined functions or types.';
    const text = `${support} ${'A generated column uses an expression evaluated for each row. '.repeat(35)} ${restriction} This restriction does not exist for stored generated columns.`;
    const packet = { ...makePacket([makeExternalPassage(randomUUID(), 'https://www.postgresql.org/docs/18/ddl-generated-columns.html', text)]),
      goal: 'Compare virtual generated columns and immutable user-defined functions.' };
    const frozen = freezeCriterionAssessmentForAnalyst({ packet, asOf: now, request: {
      options: [{ id: 'p17', productId: 'postgresql', release: '17' }, { id: 'p18', productId: 'postgresql', release: '18' }],
      criteria: [{ id: 'virtual', text: 'Supports virtual generated columns' },
        { id: 'udf', text: 'Virtual generated columns permit immutable user-defined functions' }],
    } });
    expect(frozen.evidence[0]!.excerpt).toContain(support);
    expect(frozen.evidence[0]!.excerpt).toContain(restriction);
    expect(frozen.evidence[0]!.excerpt.length).toBeLessThanOrEqual(1_600);
  });
  it('uses remaining excerpt space for nearby scope beyond the immediately adjacent sentence', () => {
    const restriction = 'This release implements only the persisted kind.';
    const text = `Computed attributes can be persisted or virtual. The first kind occupies disk space. The second is evaluated when read. ${restriction} ${'Background reference material. '.repeat(75)}`;
    const packet = { ...makePacket([makeExternalPassage(randomUUID(), pg17Url, text)]), goal: 'Computed attributes' };
    const frozen = freezeCriterionAssessmentForAnalyst({ packet, asOf: now, request: {
      options: [{ id: 'p16', productId: 'postgresql', release: '16' }, { id: 'p17', productId: 'postgresql', release: '17' }],
      criteria: [{ id: 'virtual', text: 'Virtual computed attributes' }],
    } });
    expect(frozen.evidence[0]!.excerpt).toContain(restriction);
    expect(frozen.evidence[0]!.excerpt.length).toBeLessThanOrEqual(1_600);
  });
  it('freezes URL-pinned source metadata without fabrication and verifies RECOMMEND KEEP cleanly', () => {
    const ev17Quote = 'PostgreSQL 17 adds JSON_TABLE for relational projection.';
    const ev16Quote = 'PostgreSQL 16 lacks SQL/JSON JSON_TABLE support.';
    const ev17Id = '11111111-1111-4111-8111-111111111117';
    const ev16Id = '11111111-1111-4111-8111-111111111116';
    const packet = makePacket([
      makeExternalPassage(ev16Id, pg16Url, ev16Quote),
      makeExternalPassage(ev17Id, pg17Url, ev17Quote),
    ]);
    const run = makeRun(packet);
    const frozen = freezeCriterionAssessmentForAnalyst({
      request: {
        options: [
          { id: 'pg-16', productId: 'postgresql', release: '16' },
          { id: 'pg-17', productId: 'postgresql', release: '17' },
        ],
        criteria: [
          { id: 'c1', text: 'Supports JSON_TABLE', applicability: { productId: 'postgresql' } },
        ],
      },
      packet,
      asOf: now,
    });

    expect(frozen.methodVersion).toBe('criterion-evidence-v2');
    expect(frozen.evidence).toHaveLength(2);
    expect(frozen.evidence.find(e => e.id === ev16Id)).toMatchObject({ productId: 'postgresql', release: '16', metadataBasis: 'PINNED_URL' });
    expect(frozen.evidence.find(e => e.id === ev17Id)).toMatchObject({ productId: 'postgresql', release: '17', metadataBasis: 'PINNED_URL' });

    const intent = analysisIntent(run as never, packet, randomUUID(), routeSet, frozen);
    expect(intent.outputSchemaRef).toBe('ai.analysis.result.v2');
    expect(intent.messages[0]!.content).not.toContain('SSRC');

    const binding: ChildTaskBindingV1 = {
      schemaVersion: 1,
      taskId: randomUUID(),
      revision: 1,
      parentEpoch: 1,
      workflowEpoch: 1,
      writerGeneration: 1,
      goalHash: packet.goalHash,
      contextHash: packet.packetHash,
      inputHash: serviceBodyHash(intent.messages),
      parentRunId: run.id,
      conversationId: run.conversationId,
      ownerId: run.ownerId,
      kind: 'KNOWLEDGE_ANALYST',
      purpose: 'ANALYSIS',
      profileVersion: run.profileVersion,
      sourceRefIds: [ev16Id, ev17Id],
      allocationId: randomUUID(),
      deadlineAt: future,
      expiresAt: future,
      goal: packet.goal,
      criterionAssessment: frozen,
    };

    const result = bindAnalysisResult(binding, {
      schemaVersion: 2,
      title: 'So sánh PostgreSQL 16 và 17 theo JSON_TABLE',
      summary: 'PostgreSQL 17 đáp ứng tiêu chí JSON_TABLE.',
      body: `PostgreSQL 17 hỗ trợ JSON_TABLE [${ev17Id}], còn PostgreSQL 16 chưa hỗ trợ [${ev16Id}].`,
      sourceRefIds: [ev17Id, ev16Id],
      limitations: [],
      criterionAssessment: {
        packetId: frozen.packetHash,
        draftTopOptionId: 'pg-17',
        cells: [
          {
            optionId: 'pg-16',
            criterionId: 'c1',
            rawVerdict: 'CONTRADICTED',
            anchors: [{ evidenceId: ev16Id, quote: ev16Quote, relation: 'CONTRADICTS' }],
          },
          {
            optionId: 'pg-17',
            criterionId: 'c1',
            rawVerdict: 'SUPPORTED',
            anchors: [{ evidenceId: ev17Id, quote: ev17Quote, relation: 'SUPPORTS' }],
          },
        ],
      },
    });

    expect(result.disposition).toBe('COMPLETE');
    expect(result.criterionVerification?.decision).toMatchObject({
      type: 'RECOMMEND',
      optionId: 'pg-17',
      reason: 'KEEP',
    });
    expect(result.criterionVerification?.cells.find(c => c.optionId === 'pg-17')?.effectiveVerdict).toBe('SUPPORTED');
    expect(result.criterionVerification?.cells.find(c => c.optionId === 'pg-16')?.effectiveVerdict).toBe('CONTRADICTED');
    expect(JSON.stringify(result)).not.toContain('SSRC');
  });

  it('reselects alternative option (RESELECT) when draft option cites cross-version evidence failing P_opt/P_ver', () => {
    const wrongVersionUrl = pg16Url;
    const wrongVersionQuote = 'JSON_TABLE experimental branch discussed for PostgreSQL.';
    const pg17Quote = 'PostgreSQL 17 implements full SQL/JSON JSON_TABLE syntax.';
    const evWrong = '22222222-2222-4222-8222-222222222216';
    const ev17 = '22222222-2222-4222-8222-222222222217';
    const packet = makePacket([
      makeExternalPassage(evWrong, wrongVersionUrl, wrongVersionQuote),
      makeExternalPassage(ev17, pg17Url, pg17Quote),
    ]);
    const run = makeRun(packet);
    const frozen = freezeCriterionAssessmentForAnalyst({
      request: {
        options: [
          { id: 'pg-draft', productId: 'postgresql', release: '18' },
          { id: 'pg-17', productId: 'postgresql', release: '17' },
        ],
        criteria: [{ id: 'c1', text: 'JSON_TABLE supported' }],
      },
      packet,
      asOf: now,
    });

    const intent = analysisIntent(run as never, packet, randomUUID(), routeSet, frozen);
    const binding: ChildTaskBindingV1 = {
      schemaVersion: 1, taskId: randomUUID(), revision: 1, parentEpoch: 1, workflowEpoch: 1, writerGeneration: 1,
      goalHash: packet.goalHash, contextHash: packet.packetHash, inputHash: serviceBodyHash(intent.messages),
      parentRunId: run.id, conversationId: run.conversationId, ownerId: run.ownerId, kind: 'KNOWLEDGE_ANALYST',
      purpose: 'ANALYSIS', profileVersion: run.profileVersion, sourceRefIds: [evWrong, ev17], allocationId: randomUUID(),
      deadlineAt: future, expiresAt: future, criterionAssessment: frozen,
    };

    const result = bindAnalysisResult(binding, {
      schemaVersion: 2,
      title: 'Kiểm chứng chéo phiên bản',
      summary: 'Draft ban đầu chọn pg-draft.',
      body: `Phân tích [${evWrong}] và [${ev17}].`,
      sourceRefIds: [evWrong, ev17],
      limitations: [],
      criterionAssessment: {
        packetId: frozen.packetHash,
        draftTopOptionId: 'pg-draft',
        cells: [
          {
            optionId: 'pg-draft',
            criterionId: 'c1',
            rawVerdict: 'SUPPORTED',
            // Model tries to cite PG16 URL to support PG18 draft!
            anchors: [{ evidenceId: evWrong, quote: wrongVersionQuote, relation: 'SUPPORTS' }],
          },
          {
            optionId: 'pg-17',
            criterionId: 'c1',
            rawVerdict: 'SUPPORTED',
            anchors: [{ evidenceId: ev17, quote: pg17Quote, relation: 'SUPPORTS' }],
          },
        ],
      },
    });

    expect(result.criterionVerification?.decision).toMatchObject({
      type: 'RECOMMEND',
      optionId: 'pg-17',
      reason: 'RESELECT',
    });
    expect(result.criterionVerification?.cells.find(c => c.optionId === 'pg-draft')?.effectiveVerdict).toBe('INSUFFICIENT');
    expect(result.artifact?.body).toContain('pg-17');
    expect(result.disposition).toBe('PARTIAL');
  });

  it('defers on CONFLICT, INSUFFICIENT, NO_FEASIBLE_OPTION, resolves repeated-quote UTF-16 locators, and fails closed on duplicate cells', () => {
    const repeatedText = 'PostgreSQL 17 supports JSON_TABLE. Read the release notes. PostgreSQL 17 supports JSON_TABLE.';
    const ev17 = '33333333-3333-4333-8333-333333333317';
    const packet = makePacket([makeExternalPassage(ev17, pg17Url, repeatedText)]);
    const run = makeRun(packet);
    const frozen = freezeCriterionAssessmentForAnalyst({
      request: {
        options: [
          { id: 'pg-16', productId: 'postgresql', release: '16' },
          { id: 'pg-17', productId: 'postgresql', release: '17' },
        ],
        criteria: [{ id: 'c1', text: 'JSON_TABLE support' }],
      },
      packet,
      asOf: now,
    });
    const intent = analysisIntent(run as never, packet, randomUUID(), routeSet, frozen);
    const binding: ChildTaskBindingV1 = {
      schemaVersion: 1, taskId: randomUUID(), revision: 1, parentEpoch: 1, workflowEpoch: 1, writerGeneration: 1,
      goalHash: packet.goalHash, contextHash: packet.packetHash, inputHash: serviceBodyHash(intent.messages),
      parentRunId: run.id, conversationId: run.conversationId, ownerId: run.ownerId, kind: 'KNOWLEDGE_ANALYST',
      purpose: 'ANALYSIS', profileVersion: run.profileVersion, sourceRefIds: [ev17], allocationId: randomUUID(),
      deadlineAt: future, expiresAt: future, criterionAssessment: frozen,
    };

    // Repeated quote without locator -> P_span FAIL -> DEFER INSUFFICIENT
    const missingLocator = bindAnalysisResult(binding, {
      schemaVersion: 2, title: 'Missing span', summary: 'Summary', body: `Check [${ev17}]`, sourceRefIds: [ev17], limitations: [],
      criterionAssessment: {
        packetId: frozen.packetHash,
        cells: [
          { optionId: 'pg-16', criterionId: 'c1', rawVerdict: 'INSUFFICIENT', anchors: [] },
          { optionId: 'pg-17', criterionId: 'c1', rawVerdict: 'SUPPORTED',
            anchors: [{ evidenceId: ev17, quote: 'PostgreSQL 17 supports JSON_TABLE.', relation: 'SUPPORTS' }] },
        ],
      },
    });
    expect(missingLocator.criterionVerification?.decision).toMatchObject({ type: 'DEFER', reason: 'INSUFFICIENT' });
    expect(missingLocator.disposition).toBe('PARTIAL');

    // Repeated quote WITH exact UTF-16 locator -> P_span PASS + conflict anchors -> DEFER CONFLICT
    const conflict = bindAnalysisResult(binding, {
      schemaVersion: 2, title: 'Conflict', summary: 'Summary', body: `Check [${ev17}]`, sourceRefIds: [ev17], limitations: [],
      criterionAssessment: {
        packetId: frozen.packetHash,
        cells: [
          { optionId: 'pg-16', criterionId: 'c1', rawVerdict: 'INSUFFICIENT', anchors: [] },
          {
            optionId: 'pg-17',
            criterionId: 'c1',
            rawVerdict: 'CONFLICT',
            anchors: [
              { evidenceId: ev17, quote: 'PostgreSQL 17 supports JSON_TABLE.', relation: 'SUPPORTS', locator: { start: 0, end: 34 } },
              { evidenceId: ev17, quote: 'PostgreSQL 17 supports JSON_TABLE.', relation: 'CONTRADICTS', locator: { start: 59, end: 93 } },
            ],
          },
        ],
      },
    });
    expect(conflict.criterionVerification?.decision).toMatchObject({ type: 'DEFER', reason: 'CONFLICT' });

    // All contradicted -> NO_FEASIBLE_OPTION
    const ev16Infeasible = '33333333-3333-4333-8333-333333333316';
    const infeasiblePacket = makePacket([
      makeExternalPassage(ev16Infeasible, pg16Url, 'PostgreSQL 16 lacks SQL/JSON JSON_TABLE support.'),
      makeExternalPassage(ev17, pg17Url, repeatedText),
    ]);
    const infeasibleFrozen = freezeCriterionAssessmentForAnalyst({
      request: {
        options: [
          { id: 'pg-16', productId: 'postgresql', release: '16' },
          { id: 'pg-17', productId: 'postgresql', release: '17' },
        ],
        criteria: [{ id: 'c1', text: 'JSON_TABLE support' }],
      },
      packet: infeasiblePacket,
      asOf: now,
    });
    const infeasibleBinding: ChildTaskBindingV1 = {
      ...binding,
      contextHash: infeasiblePacket.packetHash,
      goalHash: infeasiblePacket.goalHash,
      sourceRefIds: [ev16Infeasible, ev17],
      criterionAssessment: infeasibleFrozen,
    };
    const infeasible = bindAnalysisResult(infeasibleBinding, {
      schemaVersion: 2, title: 'No feasible', summary: 'Summary', body: `Check [${ev16Infeasible}] [${ev17}]`, sourceRefIds: [ev16Infeasible, ev17], limitations: [],
      criterionAssessment: {
        packetId: infeasibleFrozen.packetHash,
        cells: [
          {
            optionId: 'pg-16', criterionId: 'c1', rawVerdict: 'CONTRADICTED',
            anchors: [{ evidenceId: ev16Infeasible, quote: 'PostgreSQL 16 lacks SQL/JSON JSON_TABLE support.', relation: 'CONTRADICTS' }],
          },
          {
            optionId: 'pg-17', criterionId: 'c1', rawVerdict: 'CONTRADICTED',
            anchors: [{ evidenceId: ev17, quote: 'Read the release notes.', relation: 'CONTRADICTS' }],
          },
        ],
      },
    });
    expect(infeasible.criterionVerification?.decision).toMatchObject({ type: 'DEFER', reason: 'NO_FEASIBLE_OPTION' });

    // Duplicate cell -> rejects cleanly (so ChildTaskService marks FAILED while settling CPM)
    expect(() => bindAnalysisResult(binding, {
      schemaVersion: 2, title: 'Dup', summary: 'Summary', body: 'Body', sourceRefIds: [ev17], limitations: [],
      criterionAssessment: {
        packetId: frozen.packetHash,
        cells: [
          { optionId: 'pg-16', criterionId: 'c1', rawVerdict: 'INSUFFICIENT', anchors: [] },
          { optionId: 'pg-16', criterionId: 'c1', rawVerdict: 'INSUFFICIENT', anchors: [] },
        ],
      },
    })).toThrow();
  });

  it('keeps matrix excerpts once while preserving references under the child input cap', () => {
    const passages = Array.from({ length: 14 }, (_, index) => {
      const refId = `88888888-8888-4888-8888-${String(index + 1).padStart(12, '0')}`;
      const excerpt = `PostgreSQL 17 JSON_TABLE behavior for source ${index + 1}. ${'This excerpt contains verified implementation details and operational boundaries. '.repeat(14)}`;
      return makeExternalPassage(refId, pg17Url, excerpt);
    });
    const packet = makePacket(passages);
    const frozen = freezeCriterionAssessmentForAnalyst({
      request: {
        options: [{ id: 'pg-16', productId: 'postgresql', release: '16' }, { id: 'pg-17', productId: 'postgresql', release: '17' }],
        criteria: [{ id: 'c1', text: 'Supports JSON_TABLE' }],
      },
      packet,
      asOf: now,
    });
    const largeCatalog = {
      ...catalog,
      profiles: catalog.profiles.map(profile => ({ ...profile, limits: {
        ...profile.limits, maxInputTokens: 32_000, maxOutputTokens: 32_000, maxWireBytes: 128_000, contextWindow: 64_000,
      } })),
    };
    const env = configured();
    for (const slot of ['PRIMARY', 'SECONDARY']) {
      env[`NEXEDU_AI_${slot}_LIMITS_JSON`] = JSON.stringify(largeCatalog.profiles[0]!.limits);
    }
    const routes = loadAiPolicy(env, true, largeCatalog).canonicalRoutes;
    if (routes?.status !== 'READY') throw new Error('expected READY canonical routes');
    const candidates = routes.candidates('KNOWLEDGE_SYNTHESIS');
    const routeSet = buildAiProviderRouteSetConsent(candidates.map(profile => profile.canonicalRoute!));
    const run = { ...makeRun(packet), profileVersion: routeSet.routeSetVersion };
    const intent = analysisIntent(run as never, packet, randomUUID(), routeSet, frozen, {
      outputSchemaRef: 'ai.analysis.result.v3',
      delegatedGoal: 'Compare PostgreSQL 16 and 17 JSON_TABLE support',
      optionLabels: { 'pg-16': 'PostgreSQL 16', 'pg-17': 'PostgreSQL 17' },
    });
    const payload = JSON.parse(intent.messages[1]!.content);
    expect(payload.criterionEvidence).toHaveLength(14);
    for (const evidence of frozen.evidence) {
      expect(payload.criterionEvidence.find((item: any) => item.evidenceId === evidence.id)?.excerpt).toBe(evidence.excerpt);
      expect(payload.passages.find((item: any) => item.refId === evidence.id)).toMatchObject({
        refId: evidence.id,
        entityId: 'postgresql-docs',
        locator: 'heading:sql-json',
      });
      expect(payload.passages.find((item: any) => item.refId === evidence.id)).not.toHaveProperty('text');
    }

    const selected = candidates[0]!;
    const prepared = new OpenAiCompatibleProviderAdapter().prepareUnifiedForAdmission({
      requestId: intent.requestId,
      callerService: 'ai-service',
      purpose: 'analysis',
      resource: { kind: 'UNIFIED_RUN', id: run.id, revision: 1 },
      inputSchema: 'ai.analysis.result.v3',
      dataPolicy: 'GENERAL',
      consent: intent.consent,
      input: intent,
      options: { maxOutputTokens: intent.maxOutputTokens },
      deadlineAt: future,
    } as any, selected);
    expect(prepared.inputEstimateTokens).toBeLessThanOrEqual(16_000);
    expect(prepared.maxOutputTokens).toBe(32_000);
  });

  it('admits ai.analysis.result.v2 through OpenAiCompatibleProviderAdapter and persists verification on joinChildResult', async () => {
    const highOutCatalog = {
      ...catalog,
      profiles: catalog.profiles.map(p => ({ ...p, limits: { ...p.limits, maxOutputTokens: 4_000, contextWindow: 16_000 } })),
    };
    const env = configured();
    for (const slot of ['PRIMARY', 'SECONDARY']) {
      env[`NEXEDU_AI_${slot}_LIMITS_JSON`] = JSON.stringify(highOutCatalog.profiles[0]!.limits);
    }
    const routes = loadAiPolicy(env, true, highOutCatalog).canonicalRoutes;
    if (routes?.status !== 'READY') throw new Error('expected READY canonical routes');
    const selected = routes.candidates('KNOWLEDGE_SYNTHESIS')[0]!;
    const adapter = new OpenAiCompatibleProviderAdapter();
    const ev17 = '44444444-4444-4444-8444-444444444417';
    const packet = makePacket([makeExternalPassage(ev17, pg17Url, 'PostgreSQL 17 adds JSON_TABLE.')]);
    const run = makeRun(packet);
    const frozen = freezeCriterionAssessmentForAnalyst({
      request: {
        options: [{ id: 'pg-16', productId: 'postgresql', release: '16' }, { id: 'pg-17', productId: 'postgresql', release: '17' }],
        criteria: [{ id: 'c1', text: 'JSON_TABLE' }],
      },
      packet,
      asOf: now,
    });
    const intent = analysisIntent(run as never, packet, randomUUID(), routeSet, frozen);
    const prepared = adapter.prepareUnifiedForAdmission({
      requestId: intent.requestId,
      callerService: 'ai-service',
      purpose: 'analysis',
      resource: { kind: 'UNIFIED_RUN', id: run.id, revision: 1 },
      inputSchema: 'ai.analysis.result.v2',
      dataPolicy: 'GENERAL',
      consent: { accepted: true, profileVersion: selected.profileVersion, termsVersion: selected.termsVersion },
      input: intent,
      options: { maxOutputTokens: 4_000 },
      deadlineAt: future,
    } as any, selected);
    expect(JSON.parse(prepared.generationBody).max_tokens).toBe(4_000);

    const binding = {
      schemaVersion: 1 as const, taskId: randomUUID(), revision: 1, parentEpoch: 1, workflowEpoch: 1, writerGeneration: 1,
      goalHash: packet.goalHash, contextHash: packet.packetHash, inputHash: serviceBodyHash(intent.messages),
      parentRunId: run.id, conversationId: run.conversationId, ownerId: run.ownerId, kind: 'KNOWLEDGE_ANALYST' as const,
      purpose: 'ANALYSIS' as const, profileVersion: run.profileVersion, sourceRefIds: [ev17], allocationId: randomUUID(),
      deadlineAt: future, expiresAt: future, criterionAssessment: frozen,
    };
    const result = bindAnalysisResult(binding, {
      schemaVersion: 2, title: 'PG 16 vs 17', summary: 'Summary', body: `Result [${ev17}]`, sourceRefIds: [ev17], limitations: [],
      criterionAssessment: {
        packetId: frozen.packetHash,
        cells: [
          { optionId: 'pg-16', criterionId: 'c1', rawVerdict: 'INSUFFICIENT', anchors: [] },
          { optionId: 'pg-17', criterionId: 'c1', rawVerdict: 'SUPPORTED',
            anchors: [{ evidenceId: ev17, quote: 'PostgreSQL 17 adds JSON_TABLE.', relation: 'SUPPORTS' }] },
        ],
      },
    });
    const artifactCreate = vi.fn(async ({ data }: any) => ({ id: randomUUID(), ...data }));
    const childUpdate = vi.fn(async () => ({}));
    const runUpdate = vi.fn(async () => ({}));
    const childRow: any = {
      id: binding.taskId, parentRunId: run.id, ownerId: run.ownerId, conversationId: run.conversationId,
      kind: 'KNOWLEDGE_ANALYST', purpose: 'ANALYSIS', revision: 1, parentEpoch: 1, workflowEpoch: 1,
      writerGeneration: 1, goalHash: packet.goalHash, contextHash: packet.packetHash,
      status: 'COMPLETED', cancelRequestId: null, tombstonedAt: null,
      binding, result, resultHash: serviceBodyHash(result), resultRevision: 1, joinedAt: null,
      deliveryUntil: new Date(future), payloadExpiresAt: new Date(future), metadataExpiresAt: new Date(future),
    };
    const outcome = await joinChildResult({
      aiUnifiedArtifact: { create: artifactCreate },
      aiChildTask: { update: childUpdate },
      aiUnifiedRun: { update: runUpdate },
    } as any, childRow, run as any, packet, 1, new Date(now));

    expect(outcome).toBe('JOINED');
    expect(artifactCreate.mock.calls[0]![0].data.payload.criterionVerification).toBeDefined();
    expect(artifactCreate.mock.calls[0]![0].data.payload.criterionVerification.decision.optionId).toBe('pg-17');
  });

  it('B1: normalizes product aliases like apache-kafka without misattributing rabbitmq compare docs and selects relevant excerpt window', () => {
    const kafkaId = '55555555-5555-4555-8555-555555555501';
    const rabbitCompareId = '55555555-5555-4555-8555-555555555502';
    const kafkaLongText = `${'General architecture overview without retention details. '.repeat(35)}Apache Kafka retains messages in log partitions by retention policy and tracks consumer offsets for replay.`;
    const rabbitCompareText = 'Comparing RabbitMQ with Kafka: RabbitMQ traditional queues delete acknowledged messages, while Kafka keeps logs.';

    const packet = makePacket([
      {
        ...makeExternalPassage(kafkaId, 'https://kafka.apache.org/43/documentation/design/', kafkaLongText),
        sourceRef: {
          ...makeExternalPassage(kafkaId, 'https://kafka.apache.org/43/documentation/design/', kafkaLongText).sourceRef,
          entityId: 'kafka-docs',
          publisherKey: 'kafka-docs',
          rightsRef: 'APACHE_KAFKA_DOCS_APACHE_2_0',
        },
      },
      {
        ...makeExternalPassage(rabbitCompareId, 'https://www.rabbitmq.com/docs/compare/kafka', rabbitCompareText),
        sourceRef: {
          ...makeExternalPassage(rabbitCompareId, 'https://www.rabbitmq.com/docs/compare/kafka', rabbitCompareText).sourceRef,
          entityId: 'rabbitmq-docs',
          publisherKey: 'rabbitmq-docs',
          rightsRef: 'RABBITMQ_DOCS_APACHE_2_0_OR_MPL_2_0',
        },
      },
    ]);

    const frozen = freezeCriterionAssessmentForAnalyst({
      request: {
        options: [
          { id: 'opt-kafka', productId: 'apache-kafka' },
          { id: 'opt-rabbitmq', productId: 'rabbitmq' },
        ],
        criteria: [
          { id: 'c1', text: 'Supports event replay via retained log offsets' },
        ],
      },
      packet,
      asOf: now,
    });

    expect(frozen.options.find(o => o.id === 'opt-kafka')?.productId).toBe('kafka');
    const kafkaEv = frozen.evidence.find(e => e.id === kafkaId)!;
    const rabbitEv = frozen.evidence.find(e => e.id === rabbitCompareId)!;
    expect(kafkaEv.productId).toBe('kafka');
    expect(kafkaEv.excerpt).toContain('retains messages in log partitions');
    expect(kafkaEv.excerpt.length).toBeLessThanOrEqual(1_600);
    // RabbitMQ compare page must NOT be attributed to kafka even though 'kafka' is in its URL.
    expect(rabbitEv.productId).toBe('rabbitmq');

    const run = makeRun(packet);
    const v3Intent = analysisIntent(run as never, packet, randomUUID(), routeSet, frozen, {
      outputSchemaRef: 'ai.analysis.result.v3',
      delegatedGoal: 'Compare Kafka and RabbitMQ Streams for event replay',
      optionLabels: { 'opt-kafka': 'Apache Kafka', 'opt-rabbitmq': 'RabbitMQ Streams' },
      analysisBrief: {
        preferences: ['Prefer simple ops if both replay'],
        focusNotes: ['Check RabbitMQ Streams in addition to classic queues'],
      },
    });
    expect(v3Intent.outputSchemaRef).toBe('ai.analysis.result.v3');
    const userPayload = JSON.parse(v3Intent.messages[1]!.content);
    expect(userPayload.userGoal).toBe(packet.goal);
    expect(userPayload.delegatedBrief).toMatchObject({
      goal: 'Compare Kafka and RabbitMQ Streams for event replay',
      optionLabels: { 'opt-kafka': 'Apache Kafka', 'opt-rabbitmq': 'RabbitMQ Streams' },
      preferences: ['Prefer simple ops if both replay'],
    });
    expect(v3Intent.messages[0]!.content).toContain('profile');
  });

  it('B1: freezes unversioned React Hooks with canonical react productId without inventing React 19 or dropping statement metadata', () => {
    const useStateId = '66666666-6666-4666-8666-666666666601';
    const unrelatedId = '66666666-6666-4666-8666-666666666602';
    const packet = makePacket([
      {
        ...makeExternalPassage(useStateId, 'https://react.dev/reference/react/useState', 'useState is a React Hook that lets you add a state variable to your component.'),
        sourceRef: {
          ...makeExternalPassage(useStateId, 'https://react.dev/reference/react/useState', 'x').sourceRef,
          entityId: 'react-docs',
          publisherKey: 'react-docs',
          rightsRef: 'REACT_CC_BY_4_0',
        },
      },
      {
        ...makeExternalPassage(unrelatedId, 'https://nodejs.org/api/fs.html', 'File system module documentation.'),
        sourceRef: {
          ...makeExternalPassage(unrelatedId, 'https://nodejs.org/api/fs.html', 'x').sourceRef,
          entityId: 'nodejs-docs',
          publisherKey: 'nodejs-docs',
          rightsRef: 'NODEJS_MIT_DOC_LICENSE',
        },
      },
    ]);
    const frozen = freezeCriterionAssessmentForAnalyst({
      request: {
        options: [
          { id: 'useState', productId: 'react.hooks.usestate' },
          { id: 'useReducer', productId: 'react.hooks.usereducer' },
        ],
        criteria: [{ id: 'c1', text: 'Triggers component re-render when state changes' }],
      },
      packet,
      asOf: now,
    });
    expect(frozen.options.every(o => o.productId === 'react' && o.release === undefined)).toBe(true);
    expect(frozen.evidence.find(e => e.id === useStateId)?.productId).toBe('react');
    expect(frozen.evidence.find(e => e.id === unrelatedId)?.productId).toBeUndefined();
  });

  it('B3: retains conditional recommendation when DEFER INSUFFICIENT has bound condition, withholds mandatory CONTRADICTED recommendation, and never prepends DEFER', () => {
    const ev18Id = '77777777-7777-4777-8777-777777777718';
    const ev17Id = '77777777-7777-4777-8777-777777777717';
    const pg18Url = 'https://www.postgresql.org/docs/18/ddl-generated-columns.html';
    const pg17UrlV = 'https://www.postgresql.org/docs/17/ddl-generated-columns.html';
    const pg18Quote = 'PostgreSQL 18 supports virtual generated columns as the default.';
    const pg17Quote = 'In PostgreSQL 17, a generated column is always stored and cannot be virtual.';
    const packet = makePacket([
      makeExternalPassage(ev17Id, pg17UrlV, pg17Quote),
      makeExternalPassage(ev18Id, pg18Url, pg18Quote),
    ]);
    const run = makeRun(packet);
    const frozen = freezeCriterionAssessmentForAnalyst({
      request: {
        options: [
          { id: 'opt-pg17', productId: 'postgresql', release: '17' },
          { id: 'opt-pg18', productId: 'postgresql', release: '18' },
        ],
        criteria: [
          { id: 'c1', text: 'Hỗ trợ virtual generated columns' },
          { id: 'c2', text: 'Không giới hạn kiểu dữ liệu' },
        ],
      },
      packet,
      asOf: now,
    });
    const optionLabels = { 'opt-pg17': 'PostgreSQL 17', 'opt-pg18': 'PostgreSQL 18' };
    const intent = analysisIntent(run as never, packet, randomUUID(), routeSet, frozen, {
      outputSchemaRef: 'ai.analysis.result.v3',
      delegatedGoal: 'So sánh virtual generated columns trên PG17 và PG18',
      optionLabels,
    });
    const binding: ChildTaskBindingV1 = {
      schemaVersion: 1, taskId: randomUUID(), revision: 1, parentEpoch: 1, workflowEpoch: 1, writerGeneration: 1,
      goalHash: packet.goalHash, contextHash: packet.packetHash, inputHash: serviceBodyHash(intent.messages),
      parentRunId: run.id, conversationId: run.conversationId, ownerId: run.ownerId, kind: 'KNOWLEDGE_ANALYST',
      purpose: 'ANALYSIS', profileVersion: run.profileVersion, sourceRefIds: [ev17Id, ev18Id], allocationId: randomUUID(),
      deadlineAt: future, expiresAt: future, goal: 'So sánh PG17 và PG18',
      analysisOutputSchemaRef: 'ai.analysis.result.v3', optionLabels, criterionAssessment: frozen,
    };

    // 1) DEFER INSUFFICIENT on c2, SUPPORTED on c1 for opt-pg18 -> retains conditional recommendation with no blanket DEFER prepend.
    const conditionalResult = bindAnalysisResult(binding, {
      schemaVersion: 3,
      title: 'So sánh virtual generated columns PostgreSQL 17 và 18',
      summary: 'Nên dùng PostgreSQL 18 vì hỗ trợ virtual generated columns.',
      body: `PostgreSQL 18 hỗ trợ virtual generated columns [${ev18Id}], còn PostgreSQL 17 chỉ hỗ trợ stored [${ev17Id}].`,
      sourceRefIds: [ev17Id, ev18Id],
      limitations: [],
      recommendation: {
        optionIds: ['opt-pg18'],
        summary: 'Khuyến nghị chọn PostgreSQL 18 vì đáp ứng yêu cầu virtual generated columns.',
        conditions: [{
          text: 'Kiểm tra lại danh sách giới hạn cụ thể trên kiểu dữ liệu của bạn vì tài liệu hiện tại chưa nêu đủ.',
          optionId: 'opt-pg18',
          criterionId: 'c2',
        }],
        sourceRefIds: [ev18Id],
      },
      criterionAssessment: {
        packetId: frozen.packetHash,
        draftTopOptionId: 'opt-pg18',
        cells: [
          { optionId: 'opt-pg17', criterionId: 'c1', rawVerdict: 'CONTRADICTED', anchors: [{ evidenceId: ev17Id, quote: pg17Quote, relation: 'CONTRADICTS' }] },
          { optionId: 'opt-pg17', criterionId: 'c2', rawVerdict: 'INSUFFICIENT', anchors: [] },
          { optionId: 'opt-pg18', criterionId: 'c1', rawVerdict: 'SUPPORTED', anchors: [{ evidenceId: ev18Id, quote: pg18Quote, relation: 'SUPPORTS' }] },
          { optionId: 'opt-pg18', criterionId: 'c2', rawVerdict: 'INSUFFICIENT', anchors: [] },
        ],
      },
    });

    expect(conditionalResult.criterionVerification?.decision.type).toBe('DEFER');
    expect(conditionalResult.recommendation?.optionIds).toEqual(['opt-pg18']);
    expect(conditionalResult.optionLabels).toEqual(optionLabels);
    expect(conditionalResult.artifact?.summary).toContain('PostgreSQL 18');
    expect(conditionalResult.artifact?.summary).not.toMatch(/^Chưa thể chốt phương án/u);
    expect(conditionalResult.artifact?.body).not.toMatch(/^Chưa thể chốt phương án/u);

    // 2) Unconditional recommendation when selected option has unresolved cell -> withheld cleanly.
    const unconditionalWithheld = bindAnalysisResult(binding, {
      schemaVersion: 3,
      title: 'Unconditional test',
      summary: 'PG18 là lựa chọn duy nhất.',
      body: `Chi tiết [${ev18Id}].`,
      sourceRefIds: [ev18Id],
      limitations: [],
      recommendation: {
        optionIds: ['opt-pg18'],
        summary: 'Chọn PostgreSQL 18 không cần điều kiện.',
        conditions: [],
        sourceRefIds: [ev18Id],
      },
      criterionAssessment: {
        packetId: frozen.packetHash,
        cells: [
          { optionId: 'opt-pg17', criterionId: 'c1', rawVerdict: 'CONTRADICTED', anchors: [{ evidenceId: ev17Id, quote: pg17Quote, relation: 'CONTRADICTS' }] },
          { optionId: 'opt-pg17', criterionId: 'c2', rawVerdict: 'INSUFFICIENT', anchors: [] },
          { optionId: 'opt-pg18', criterionId: 'c1', rawVerdict: 'SUPPORTED', anchors: [{ evidenceId: ev18Id, quote: pg18Quote, relation: 'SUPPORTS' }] },
          { optionId: 'opt-pg18', criterionId: 'c2', rawVerdict: 'INSUFFICIENT', anchors: [] },
        ],
      },
    });
    expect(unconditionalWithheld.recommendation).toBeUndefined();
    expect(unconditionalWithheld.artifact?.summary).not.toContain('Chọn PostgreSQL 18 không cần điều kiện');
    expect(unconditionalWithheld.artifact?.summary).not.toContain('opt-pg18');

    // 3) Recommending an option with valid mandatory CONTRADICTED -> withhold recommendation while preserving body & verification.
    const contradictedWithheld = bindAnalysisResult(binding, {
      schemaVersion: 3,
      title: 'Contradicted test',
      summary: 'Nên dùng PG17.',
      body: `Phân tích đầy đủ [${ev17Id}] và [${ev18Id}].`,
      sourceRefIds: [ev17Id, ev18Id],
      limitations: [],
      recommendation: {
        optionIds: ['opt-pg17'],
        summary: 'Đề xuất dùng PostgreSQL 17.',
        conditions: [{ text: 'Điều kiện', optionId: 'opt-pg17', criterionId: 'c2' }],
        sourceRefIds: [ev17Id],
      },
      criterionAssessment: {
        packetId: frozen.packetHash,
        cells: [
          { optionId: 'opt-pg17', criterionId: 'c1', rawVerdict: 'CONTRADICTED', anchors: [{ evidenceId: ev17Id, quote: pg17Quote, relation: 'CONTRADICTS' }] },
          { optionId: 'opt-pg17', criterionId: 'c2', rawVerdict: 'INSUFFICIENT', anchors: [] },
          { optionId: 'opt-pg18', criterionId: 'c1', rawVerdict: 'SUPPORTED', anchors: [{ evidenceId: ev18Id, quote: pg18Quote, relation: 'SUPPORTS' }] },
          { optionId: 'opt-pg18', criterionId: 'c2', rawVerdict: 'INSUFFICIENT', anchors: [] },
        ],
      },
    });
    expect(contradictedWithheld.recommendation).toBeUndefined();
    expect(contradictedWithheld.artifact?.body).toContain('Phân tích đầy đủ');
    expect(contradictedWithheld.criterionVerification).toBeDefined();
    expect(contradictedWithheld.artifact?.summary).not.toContain('Đề xuất dùng PostgreSQL 17');

    // 4) Shortened hex citation marker outside code blocks logs a concise limitation without guessing UUIDs.
    const shortMarkerResult = bindAnalysisResult(binding, {
      schemaVersion: 3,
      title: 'Short marker test',
      summary: 'Tóm tắt.',
      body: `Phân tích [fd0b] và ví dụ \`const x = [abcd];\`. Tham khảo [${ev18Id}].`,
      sourceRefIds: [ev18Id],
      limitations: [],
      recommendation: {
        optionIds: [],
        summary: 'Cần bổ sung thêm thông tin ngữ cảnh.',
        conditions: [],
        sourceRefIds: [],
      },
      criterionAssessment: {
        packetId: frozen.packetHash,
        cells: [
          { optionId: 'opt-pg17', criterionId: 'c1', rawVerdict: 'CONTRADICTED', anchors: [{ evidenceId: ev17Id, quote: pg17Quote, relation: 'CONTRADICTS' }] },
          { optionId: 'opt-pg17', criterionId: 'c2', rawVerdict: 'INSUFFICIENT', anchors: [] },
          { optionId: 'opt-pg18', criterionId: 'c1', rawVerdict: 'SUPPORTED', anchors: [{ evidenceId: ev18Id, quote: pg18Quote, relation: 'SUPPORTS' }] },
          { optionId: 'opt-pg18', criterionId: 'c2', rawVerdict: 'INSUFFICIENT', anchors: [] },
        ],
      },
    });
    expect(shortMarkerResult.limitations.some(l => l.includes('trích dẫn'))).toBe(true);

    // 5) Duplicate optionIds withhold recommendation gracefully; duplicate sourceRefIds are deduplicated cleanly.
    const dupOptionsWithheld = bindAnalysisResult(binding, {
      schemaVersion: 3,
      title: 'Duplicate options test',
      summary: 'Tóm tắt.',
      body: `Phân tích đầy đủ [${ev18Id}].`,
      sourceRefIds: [ev18Id],
      limitations: [],
      recommendation: {
        optionIds: ['opt-pg18', 'opt-pg18'],
        summary: 'Đề xuất PostgreSQL 18.',
        conditions: [{ text: `Kiểm tra bổ sung [${ev18Id}]`, optionId: 'opt-pg18', criterionId: 'c2' }],
        sourceRefIds: [ev18Id],
      },
      criterionAssessment: {
        packetId: frozen.packetHash,
        cells: [
          { optionId: 'opt-pg17', criterionId: 'c1', rawVerdict: 'CONTRADICTED', anchors: [{ evidenceId: ev17Id, quote: pg17Quote, relation: 'CONTRADICTS' }] },
          { optionId: 'opt-pg17', criterionId: 'c2', rawVerdict: 'INSUFFICIENT', anchors: [] },
          { optionId: 'opt-pg18', criterionId: 'c1', rawVerdict: 'SUPPORTED', anchors: [{ evidenceId: ev18Id, quote: pg18Quote, relation: 'SUPPORTS' }] },
          { optionId: 'opt-pg18', criterionId: 'c2', rawVerdict: 'INSUFFICIENT', anchors: [] },
        ],
      },
    });
    expect(dupOptionsWithheld.recommendation).toBeUndefined();
    expect(dupOptionsWithheld.artifact?.body).toContain('Phân tích đầy đủ');

    const dupRefsDeduped = bindAnalysisResult(binding, {
      schemaVersion: 3,
      title: 'Duplicate sourceRefs test',
      summary: 'Tóm tắt.',
      body: `Phân tích đầy đủ [${ev18Id}].`,
      sourceRefIds: [ev18Id],
      limitations: [],
      recommendation: {
        optionIds: ['opt-pg18'],
        summary: `Ưu tiên PostgreSQL 18 [${ev18Id}].`,
        conditions: [{ text: `Xác nhận c2 [${ev18Id}]`, optionId: 'opt-pg18', criterionId: 'c2' }],
        sourceRefIds: [ev18Id, ev18Id],
      },
      criterionAssessment: {
        packetId: frozen.packetHash,
        cells: [
          { optionId: 'opt-pg17', criterionId: 'c1', rawVerdict: 'CONTRADICTED', anchors: [{ evidenceId: ev17Id, quote: pg17Quote, relation: 'CONTRADICTS' }] },
          { optionId: 'opt-pg17', criterionId: 'c2', rawVerdict: 'INSUFFICIENT', anchors: [] },
          { optionId: 'opt-pg18', criterionId: 'c1', rawVerdict: 'SUPPORTED', anchors: [{ evidenceId: ev18Id, quote: pg18Quote, relation: 'SUPPORTS' }] },
          { optionId: 'opt-pg18', criterionId: 'c2', rawVerdict: 'INSUFFICIENT', anchors: [] },
        ],
      },
    });
    expect(dupRefsDeduped.recommendation?.optionIds).toEqual(['opt-pg18']);
    expect(dupRefsDeduped.recommendation?.sourceRefIds).toEqual([ev18Id]);
    expect(dupRefsDeduped.recommendation?.summary).toContain(`[${ev18Id}]`);
    expect(dupRefsDeduped.recommendation?.summary).not.toContain('(Điều kiện:');
    expect(dupRefsDeduped.artifact?.summary).not.toContain(ev18Id);
    expect(dupRefsDeduped.artifact?.summary).toContain('Ưu tiên PostgreSQL 18');

    const longSynthBinding = {
      schemaVersion: 1 as const, taskId: randomUUID(), revision: 1, parentEpoch: 1, workflowEpoch: 1, writerGeneration: 1,
      goalHash: packet.goalHash, contextHash: packet.packetHash, inputHash: serviceBodyHash({ goal: 'auth' }),
      parentRunId: randomUUID(), conversationId: randomUUID(), ownerId: 'learner-1', kind: 'KNOWLEDGE_ANALYST' as const,
      purpose: 'ANALYSIS' as const, profileVersion: 'p-1', sourceRefIds: [ev17Id], allocationId: randomUUID(),
      deadlineAt: future, expiresAt: future,
      analysisOutputSchemaRef: 'ai.analysis.result.v3' as const,
      goal: 'Authentication vs Authorization',
    };
    const longSynthBody = `${'SecurityFilterChain tách biệt AuthenticationFilter và AuthorizationFilter. '.repeat(220)}[${ev17Id}]`;
    expect(longSynthBody.length).toBeGreaterThan(12_000);
    const boundLong = bindAnalysisResult(longSynthBinding, {
      schemaVersion: 3,
      title: 'Spring Security Authentication vs Authorization',
      summary: `Tóm tắt [${ev17Id}].`,
      body: longSynthBody,
      sourceRefIds: [ev17Id],
      limitations: [],
    });
    expect(boundLong.artifact?.body.length).toBeGreaterThan(12_000);
    expect(boundLong.artifact?.body).toContain(ev17Id);
    expect(boundLong.artifact?.summary).toBe('Tóm tắt.');
  });

  it('preserves deep analysis guidance with room for HIGH reasoning and the complete artifact', () => {
    const packet = makePacket([]);
    const run = {
      id: packet.runId, ownerId: packet.ownerId, conversationId: packet.conversationId,
      revision: 1, workflowEpoch: 1, profileVersion: 'p-1', termsVersion: 't-1',
      deadlineAt: new Date(Date.now() + 120_000),
    };
    const req = analysisIntent(run as never, packet, randomUUID(), routeSet, undefined, {
      outputSchemaRef: 'ai.analysis.result.v3',
    });
    const sys = String(req.messages[0]?.content ?? '');
    expect(sys).toContain('4,000–10,000');
    expect(sys).toContain('failure scenarios');
    expect(sys).toContain('32,000-token');
    expect(req.maxOutputTokens).toBe(32_000);
    expect(sys).not.toContain('Study Coach');
    const combined = analysisIntent(run as never, packet, randomUUID(), routeSet, undefined, {
      outputSchemaRef: 'ai.analysis.result.v3', studyFollowUp: true,
    });
    expect(combined.messages[0]?.content).toContain('Leave all quiz questions and answer keys to Study Coach');
    expect(JSON.parse(combined.messages[1]!.content).userGoal).toBe(packet.goal);
  });
});
