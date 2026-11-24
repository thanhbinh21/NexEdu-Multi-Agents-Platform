import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import { AiCapabilityService } from '../../src/capabilities/ai-capability.service.js';
import { parseResearchDemoGrant, allowsDemoDispatch } from '../../src/qualification/browser-live-session.js';
import { studyCaptureAllowsSnapshots } from '../../src/qualification/research-study-capture.js';
import {
  isAllowRecordActiveForGrant,
  parseResearchStudyGrant,
  readResearchStudyAllowRecord,
  researchStudyGrant,
  researchStudyLogicalInputHash,
  resolveResearchStudyCase,
} from '../../src/qualification/research-study-grant.js';

const route = {
  projectId: 'nexedu-dev-test',
  model: 'gemini-3.5-flash-lite' as const,
  profileVersion: 'test-v1',
  termsVersion: 'test-terms-v1',
};
const BASE_TIME = '2026-11-24T10:00:00Z';
const NOW_MS = Date.parse('2026-11-24T10:05:00Z');
const STORED_INPUT = { goal: 'Compare PostgreSQL 18 vs 16 for JSON_TABLE()', researchMode: 'TECH_DECISION' };
const INPUT_HASH = serviceBodyHash(STORED_INPUT);

const STUDY_CASE = {
  caseId: 'study-case-1',
  familyId: 'fam-1',
  variant: 'ASSESS' as const,
  cohort: 'CONTROLLED' as const,
  researchRequestId: '11111111-1111-4111-8111-111111111101',
  conversationId: '11111111-1111-4111-8111-111111111201',
  researchInputHash: INPUT_HASH,
  asOf: BASE_TIME,
  sourcePolicyVersion: 'publisher-index-v1' as const,
  options: [
    { optionId: 'pg18', label: 'PostgreSQL 18' },
    { optionId: 'pg16', label: 'PostgreSQL 16' },
  ],
  criteria: [
    { criterionId: 'c1', statement: 'Supports JSON_TABLE', inputAnchor: 'Must support JSON_TABLE', role: 'MANDATORY' as const },
  ],
};

const STUDY_GRANT_DEF = {
  grantId: '00000000-0000-4000-8000-000000000099',
  kind: 'TECH_DECISION_SSRC' as const,
  approvalRef: 'PO-SSRC-2026-01',
  freeTierEvidence: {
    ref: 'billing-test',
    projectId: route.projectId,
    checkedAt: '2026-11-24T09:59:00Z',
    billingDisabled: true as const,
  },
  actorId: 'student-study',
  startsAt: '2026-11-24T10:00:00Z',
  expiresAt: '2026-11-24T10:45:00Z',
  sourcePolicyVersion: 'publisher-index-v1' as const,
  mode: 'TECH_DECISION' as const,
  phaseAllowlist: ['PLAN', 'DECIDE', 'SYNTH'] as const,
  route,
  concurrency: 1 as const,
  maxUsdMicros: 0 as const,
  capture: {
    rightsRef: 'APPROVAL-SSRC-CAPTURE-01',
    expiresAt: '2026-11-24T11:00:00Z',
    sources: [{ publisherKey: 'postgresql-docs', rightsRef: 'POSTGRESQL_DOC_LICENSE' }],
  },
  perCaseCaps: { calls: 6, inputTokens: 24_000, outputTokens: 6_000 },
  aggregateCaps: { calls: 12, inputTokens: 48_000, outputTokens: 12_000 },
  cases: [STUDY_CASE],
};

describe('WP3 finite TECH_DECISION_SSRC qualification grant & binding', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    vi.unstubAllEnvs();
    for (const dir of tempDirs.splice(0)) {
      await rm(dir, { recursive: true, force: true });
    }
  });

  async function writeAllowRecord(overrides: Record<string, unknown> = {}, definition = STUDY_GRANT_DEF) {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'ssrc-allow-'));
    tempDirs.push(dir);
    const allowPath = path.join(dir, 'allow-record.json');
    const grant = parseResearchStudyGrant(JSON.stringify(definition));
    await writeFile(allowPath, JSON.stringify({
      approvalRef: definition.approvalRef,
      manifestHash: grant.grantHash,
      expiresAt: definition.expiresAt,
      ...overrides,
    }));
    return { allowPath, grant };
  }

  function stubIsolatedStudyRuntime(allowPath: string, grant = STUDY_GRANT_DEF) {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('AI_PROCESS_ROLE', 'combined');
    vi.stubEnv('NEXEDU_DEV_LOOPBACK_ONLY', 'true');
    vi.stubEnv('NEXEDU_OPERATOR_ALLOW_APPLY', 'false');
    vi.stubEnv('NEXEDU_INFERENCE_FALLBACK_ENABLED', 'false');
    vi.stubEnv('NEXEDU_OPENROUTER_QUALIFIED', 'false');
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_STUDY_GRANT_JSON', JSON.stringify(grant));
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_STUDY_ALLOW_RECORD_PATH', allowPath);
  }

  it('rejects TECH_DECISION with APP_BLUEPRINT grant and preserves legacy APP_BLUEPRINT checks', async () => {
    const demoDef = {
      id: '00000000-0000-4000-8000-000000000001',
      actorId: 'student-demo',
      approvalRef: 'PO-demo',
      sourcePolicyVersion: 'publisher-index-v1',
      freeTierEvidence: { ref: 'billing-test', projectId: route.projectId, checkedAt: '2026-11-24T09:59:00Z', billingDisabled: true },
      startsAt: '2026-11-24T10:00:00Z',
      expiresAt: '2026-11-24T10:15:00Z',
      conversationId: STUDY_CASE.conversationId,
      researchRequestId: STUDY_CASE.researchRequestId,
      followUpRequestId: '00000000-0000-4000-8000-000000000004',
      researchInputHash: INPUT_HASH,
      followUpText: 'Narrow MVP to 2 weeks.',
      research: { ...route, calls: 6, inputTokens: 24_000, outputTokens: 6_000 },
      companion: { ...route, calls: 2, inputTokens: 8_000, outputTokens: 3_000 },
      aggregate: { calls: 8, inputTokens: 32_000, outputTokens: 9_000 },
      maxUsdMicros: 0,
      concurrency: 1,
    };
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXEDU_DEV_LOOPBACK_ONLY', 'true');
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_DEMO_GRANT_JSON', JSON.stringify(demoDef));

    const demoGrant = parseResearchDemoGrant(JSON.stringify(demoDef));
    expect(allowsDemoDispatch(demoGrant, {
      ownerId: demoDef.actorId,
      conversationId: demoDef.conversationId,
      requestId: demoDef.researchRequestId,
      acceptedAt: new Date(NOW_MS),
      purpose: 'research-text',
      consent: { accepted: true, ...route },
      provider: 'default',
      callerService: 'ai-service',
      dataPolicy: 'GENERAL',
    }, NOW_MS)).toBe(true);

    const db = { researchTask: { findUnique: vi.fn() } };
    const service = new AiCapabilityService(db as never, {} as never, {} as never, {} as never, () => NOW_MS);

    await expect((service as any).authorizeResearchDemo(
      {
        purpose: 'research-text',
        inputSchema: 'research.plan.v2',
        input: STORED_INPUT,
        consent: { accepted: true, profileVersion: route.profileVersion, termsVersion: route.termsVersion },
        dataPolicy: 'GENERAL',
      },
      {
        ownerId: demoDef.actorId,
        conversationId: demoDef.conversationId,
        requestId: demoDef.researchRequestId,
        acceptedAt: new Date(NOW_MS),
        sourcePolicyVersion: 'publisher-index-v1',
        profileVersion: route.profileVersion,
        termsVersion: route.termsVersion,
        input: STORED_INPUT,
        usageJournal: { engine: 'LANGGRAPH_V1' },
      },
      'ai-service',
      'default',
      db,
    )).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('rejects manifest without an active matching approval record', async () => {
    const { allowPath } = await writeAllowRecord({ manifestHash: 'f'.repeat(64) });
    stubIsolatedStudyRuntime(allowPath);

    // Mismatched hash -> undefined (not admitted)
    expect(resolveResearchStudyCase({
      ownerId: STUDY_GRANT_DEF.actorId,
      conversationId: STUDY_CASE.conversationId,
      requestId: STUDY_CASE.researchRequestId,
      input: STORED_INPUT,
      sourcePolicyVersion: 'publisher-index-v1',
    }, { researchMode: 'TECH_DECISION' }, NOW_MS)).toBeUndefined();

    // Missing allow record file -> undefined
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_STUDY_ALLOW_RECORD_PATH', path.join(path.dirname(allowPath), 'missing.json'));
    expect(resolveResearchStudyCase({
      ownerId: STUDY_GRANT_DEF.actorId,
      conversationId: STUDY_CASE.conversationId,
      requestId: STUDY_CASE.researchRequestId,
      input: STORED_INPUT,
      sourcePolicyVersion: 'publisher-index-v1',
    }, { researchMode: 'TECH_DECISION' }, NOW_MS)).toBeUndefined();
  });

  it('requires an explicit bounded regular allow-record file and rejects symlinks', async () => {
    const { allowPath } = await writeAllowRecord();
    expect(readResearchStudyAllowRecord({})).toBeUndefined();
    expect(readResearchStudyAllowRecord({ NEXEDU_AGENT_RESEARCH_STUDY_ALLOW_RECORD_PATH: allowPath })).toBeDefined();

    const linkPath = `${allowPath}.link`;
    try {
      await symlink(allowPath, linkPath);
      expect(readResearchStudyAllowRecord({ NEXEDU_AGENT_RESEARCH_STUDY_ALLOW_RECORD_PATH: linkPath })).toBeUndefined();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EPERM') throw error;
    }

    const oversizedPath = `${allowPath}.large`;
    await writeFile(oversizedPath, `${JSON.stringify({ approvalRef: 'a', manifestHash: '0'.repeat(64), expiresAt: STUDY_GRANT_DEF.expiresAt })}${' '.repeat(16_385)}`);
    expect(readResearchStudyAllowRecord({ NEXEDU_AGENT_RESEARCH_STUDY_ALLOW_RECORD_PATH: oversizedPath })).toBeUndefined();
  });

  it('requires the isolated Development process gates and rejects conflicting session modes', async () => {
    const { allowPath } = await writeAllowRecord();
    const env = {
      NODE_ENV: 'development', AI_PROCESS_ROLE: 'combined', NEXEDU_DEV_LOOPBACK_ONLY: 'true',
      NEXEDU_OPERATOR_ALLOW_APPLY: 'false', NEXEDU_INFERENCE_FALLBACK_ENABLED: 'false',
      NEXEDU_OPENROUTER_QUALIFIED: 'false',
      NEXEDU_AGENT_RESEARCH_STUDY_GRANT_JSON: JSON.stringify(STUDY_GRANT_DEF),
      NEXEDU_AGENT_RESEARCH_STUDY_ALLOW_RECORD_PATH: allowPath,
    } as NodeJS.ProcessEnv;
    expect(researchStudyGrant(env, NOW_MS)).toBeDefined();
    expect(researchStudyGrant({ ...env, AI_PROCESS_ROLE: 'api' }, NOW_MS)).toBeUndefined();
    expect(researchStudyGrant({ ...env, NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON: '{}' }, NOW_MS)).toBeUndefined();
    expect(researchStudyGrant({ ...env, NEXEDU_OPERATOR_ALLOW_APPLY: 'true' }, NOW_MS)).toBeUndefined();
    expect(researchStudyGrant({ ...env, NEXEDU_INFERENCE_FALLBACK_ENABLED: 'true' }, NOW_MS)).toBeUndefined();
  });

  it('requires source-specific protected capture rights that cover the grant window', () => {
    expect(() => parseResearchStudyGrant(JSON.stringify({
      ...STUDY_GRANT_DEF,
      capture: { ...STUDY_GRANT_DEF.capture, expiresAt: '2026-11-24T10:44:59Z' },
    }))).toThrow('INVALID_RESEARCH_STUDY_GRANT');
    expect(() => parseResearchStudyGrant(JSON.stringify({
      ...STUDY_GRANT_DEF,
      capture: { ...STUDY_GRANT_DEF.capture, sources: [{ publisherKey: 'postgresql-docs', rightsRef: 'UNRELATED' }] },
    }))).toThrow('INVALID_RESEARCH_STUDY_GRANT');
  });

  it('binds natural pairs to request-independent logical input and frozen asOf', async () => {
    const inputA = { requestId: '11111111-1111-4111-8111-111111111101', ...STORED_INPUT, asOf: '2026-11-24' };
    const inputB = { requestId: '11111111-1111-4111-8111-111111111102', ...STORED_INPUT, asOf: '2026-11-24' };
    const logicalInputHash = researchStudyLogicalInputHash(inputA)!;
    expect(researchStudyLogicalInputHash(inputB)).toBe(logicalInputHash);
    const pair = [
      { ...STUDY_CASE, caseId: 'natural-native', familyId: 'natural-family', variant: 'NATIVE' as const,
        cohort: 'NATURAL' as const, pairId: 'natural-pair', logicalInputHash, researchRequestId: inputA.requestId,
        conversationId: '11111111-1111-4111-8111-111111111201', researchInputHash: serviceBodyHash(inputA),
        asOf: '2026-11-24T10:00:00Z' },
      { ...STUDY_CASE, caseId: 'natural-assess', familyId: 'natural-family', variant: 'ASSESS' as const,
        cohort: 'NATURAL' as const, pairId: 'natural-pair', logicalInputHash, researchRequestId: inputB.requestId,
        conversationId: '11111111-1111-4111-8111-111111111202', researchInputHash: serviceBodyHash(inputB),
        asOf: '2026-11-24T10:00:00Z' },
    ];
    const draft = { ...STUDY_GRANT_DEF, cases: pair };
    const { allowPath: draftAllowPath } = await writeAllowRecord({}, draft);
    stubIsolatedStudyRuntime(draftAllowPath, draft);
    expect(researchStudyGrant(process.env, NOW_MS)).toBeUndefined();

    const snapshot = { normalizedUrl: 'https://www.postgresql.org/docs/18/functions-json.html', contentHash: 'a'.repeat(64) };
    const definition = { ...draft, capture: { ...draft.capture, snapshots: [snapshot] } };
    const { allowPath } = await writeAllowRecord({}, definition);
    stubIsolatedStudyRuntime(allowPath, definition);
    expect(parseResearchStudyGrant(JSON.stringify(definition)).definition.cases).toHaveLength(2);
    expect(studyCaptureAllowsSnapshots(definition.capture.snapshots, [snapshot])).toBe(true);
    expect(studyCaptureAllowsSnapshots(definition.capture.snapshots, [{ ...snapshot, contentHash: 'b'.repeat(64) }])).toBe(false);
    expect(studyCaptureAllowsSnapshots(definition.capture.snapshots, [{ ...snapshot, normalizedUrl: snapshot.normalizedUrl.replace('/18/', '/16/') }])).toBe(false);
    expect(() => parseResearchStudyGrant(JSON.stringify({ ...draft,
      capture: { ...draft.capture, snapshots: [{ ...snapshot, normalizedUrl: 'https://example.org/invalid' }] },
    }))).toThrow('INVALID_RESEARCH_STUDY_GRANT');
    expect(resolveResearchStudyCase({ ownerId: definition.actorId, conversationId: pair[0]!.conversationId,
      requestId: pair[0]!.researchRequestId, input: inputA, sourcePolicyVersion: pair[0]!.sourcePolicyVersion },
    { researchMode: 'TECH_DECISION' }, NOW_MS)?.studyCase.caseId).toBe(pair[0]!.caseId);
    expect(resolveResearchStudyCase({ ownerId: definition.actorId, conversationId: pair[0]!.conversationId,
      requestId: pair[0]!.researchRequestId, input: { ...inputA, asOf: '2026-11-25' }, sourcePolicyVersion: pair[0]!.sourcePolicyVersion },
    { researchMode: 'TECH_DECISION' }, NOW_MS)).toBeUndefined();
    expect(() => parseResearchStudyGrant(JSON.stringify({ ...definition, cases: pair.map(({ pairId: _pairId, ...c }) => c) })))
      .toThrow('INVALID_NATURAL_STUDY_PAIR');
  });

  it('rejects scope or case revision mismatch at admission and dispatch, and unrelated ordinary task never becomes study task', async () => {
    const { allowPath, grant } = await writeAllowRecord();
    stubIsolatedStudyRuntime(allowPath);

    const db = {};
    const service = new AiCapabilityService(db as never, {} as never, {} as never, {} as never, () => NOW_MS);
    const authorize = (req: object, owner: object) =>
      (service as any).authorizeResearchStudy(req, owner, 'ai-service', 'default', db);

    const validOwner = {
      ownerId: STUDY_GRANT_DEF.actorId,
      conversationId: STUDY_CASE.conversationId,
      requestId: STUDY_CASE.researchRequestId,
      acceptedAt: new Date(NOW_MS),
      sourcePolicyVersion: 'publisher-index-v1',
      profileVersion: route.profileVersion,
      termsVersion: route.termsVersion,
      input: STORED_INPUT,
    };

    const validReq = {
      purpose: 'research-text',
      inputSchema: 'research.plan.v2',
      input: STORED_INPUT,
      consent: { accepted: true, profileVersion: route.profileVersion, termsVersion: route.termsVersion },
      dataPolicy: 'GENERAL',
    };

    await expect(authorize(validReq, validOwner)).resolves.toMatchObject({
      grantHash: grant.grantHash,
      studyCase: { caseId: STUDY_CASE.caseId },
    });

    // Companion and Operator routes for the study actor are denied
    await expect(authorize(
      { purpose: 'companion-text', inputSchema: 'companion.generation.v1', input: {}, consent: validReq.consent, dataPolicy: 'GENERAL' },
      validOwner,
    )).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(authorize(
      { purpose: 'operator-decision', inputSchema: 'operator.decision.v1', input: {}, consent: validReq.consent, dataPolicy: 'GENERAL' },
      { ownerId: STUDY_GRANT_DEF.actorId, requestId: '88888888-8888-4888-8888-888888888888' },
    )).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(authorize(
      { ...validReq, purpose: 'career-intelligence' },
      { ...validOwner, ownerId: 'other-actor' },
    )).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(authorize(
      { ...validReq, input: { ...STORED_INPUT, researchMode: 'APP_BLUEPRINT' } }, validOwner,
    )).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(authorize(validReq, { ...validOwner, ownerId: 'other-actor' }))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });

    // A dedicated study actor cannot fall through to ordinary live authorization on an unlisted task.
    await expect(authorize(
      validReq,
      { ...validOwner, requestId: '99999999-9999-4999-8999-999999999999' },
    )).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // A changed case payload is also denied instead of becoming ordinary dispatch.
    await expect(authorize(
      validReq,
      { ...validOwner, input: { goal: 'Tampered goal', researchMode: 'TECH_DECISION' } },
    )).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // ASSESS without criterionStudy in SYNTH -> FORBIDDEN
    await expect(authorize(
      { ...validReq, inputSchema: 'research.synthesize.v1', input: { ...STORED_INPUT, evidencePacket: [] } },
      validOwner,
    )).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // ASSESS with tampered criterionStudy options/criteria -> FORBIDDEN
    await expect(authorize(
      {
        ...validReq,
        inputSchema: 'research.synthesize.v1',
        input: {
          ...STORED_INPUT,
          evidencePacket: [],
          criterionStudy: {
            caseId: STUDY_CASE.caseId,
            inputHash: STUDY_CASE.researchInputHash,
            options: [{ optionId: 'tampered', label: 'Tampered' }, { optionId: 'pg16', label: 'PG16' }],
            criteria: STUDY_CASE.criteria,
          },
        },
      },
      validOwner,
    )).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('preserves normal Development authorization when no study grant is configured', async () => {
    vi.unstubAllEnvs();
    const service = new AiCapabilityService({} as never, {} as never, {} as never, {} as never, () => NOW_MS);
    await expect((service as any).authorizeResearchStudy(
      { purpose: 'research-text', inputSchema: 'research.plan.v2', input: { ...STORED_INPUT, researchMode: 'APP_BLUEPRINT' },
        consent: { accepted: true, profileVersion: route.profileVersion, termsVersion: route.termsVersion }, dataPolicy: 'GENERAL' },
      { ownerId: 'ordinary-actor', requestId: STUDY_CASE.researchRequestId, input: { researchMode: 'APP_BLUEPRINT' } },
      'ai-service', 'default', {},
    )).resolves.toBeUndefined();
  });

  it('blocks an in-flight unbound provider request at the dispatch marker when study isolation is configured', async () => {
    const { allowPath } = await writeAllowRecord();
    stubIsolatedStudyRuntime(allowPath);
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      aiRuntimeAuthority: { findUnique: vi.fn().mockResolvedValue({ generation: 1, state: 'ACTIVE' }) },
      aiProviderRequest: {
        findUnique: vi.fn().mockResolvedValue({ id: 'row-1', dispatchGeneration: 1, capability: 'companion-text',
          callerService: 'ai-service', requestId: '11111111-1111-4111-8111-111111111301', inputHash: 'a'.repeat(64),
          ownerResourceRef: null, provider: 'gemini', deadlineAt: new Date(NOW_MS + 60_000), projectId: route.projectId,
          model: route.model, profileVersion: route.profileVersion, routingSnapshot: {} }),
      },
    };
    const db = { $transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)) };
    const service = new AiCapabilityService(db as never, {} as never, {} as never, {} as never, () => NOW_MS);
    await expect((service as any).markDispatched(
      { id: 'row-1' }, { id: 'attempt-1', dispatchState: 'RESERVED' }, 1,
    )).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(tx.aiProviderRequest.findUnique).toHaveBeenCalledTimes(1);
  });

  it('rejects criterionStudy synthesis data unless the request is bound to its exact grant case', async () => {
    const studyInput = {
      ...STORED_INPUT,
      evidencePacket: [],
      criterionStudy: {
        caseId: STUDY_CASE.caseId,
        inputHash: STUDY_CASE.researchInputHash,
        options: STUDY_CASE.options,
        criteria: STUDY_CASE.criteria,
      },
    };
    const service = new AiCapabilityService({} as never, {} as never, {} as never, {} as never, () => NOW_MS);
    await expect((service as any).authorizeResearchStudy(
      { purpose: 'research-text', inputSchema: 'research.synthesize.v1', input: studyInput,
        consent: { accepted: true, profileVersion: route.profileVersion, termsVersion: route.termsVersion }, dataPolicy: 'GENERAL' },
      { ownerId: 'ordinary-actor', requestId: STUDY_CASE.researchRequestId, input: STORED_INPUT },
      'ai-service', 'default', {},
    )).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('COUNT and GENERATE exhaust one shared finite allowance and denies after revocation, stop or expiry across restart while retaining UNKNOWN', async () => {
    const { allowPath, grant } = await writeAllowRecord();
    stubIsolatedStudyRuntime(allowPath);

    const service = new AiCapabilityService({} as never, {} as never, {} as never, {} as never, () => NOW_MS);
    const taskId = 'task-1';
    const currentAttemptId = 'att-current';

    const makeTx = (requests: any[]) => ({
      researchTask: {
        findUnique: vi.fn().mockResolvedValue({ id: taskId, status: 'SYNTHESIZING' }),
        findMany: vi.fn().mockResolvedValue([{ id: taskId }]),
      },
      aiProviderRequest: {
        findMany: vi.fn().mockResolvedValue(requests),
      },
    });

    // 5 settled calls across PLAN/DECIDE/SYNTH + 1 current RESERVED = 6 (within perCaseCaps.calls=6) -> OK
    const withinCapTx = makeTx([
      {
        id: 'req-plan',
        requestId: STUDY_CASE.researchRequestId,
        status: 'SETTLED',
        routingSnapshot: { researchStudyGrantHash: grant.grantHash, researchStudyCaseId: STUDY_CASE.caseId },
        attempts: [
          { id: 'a1', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', reservedInputTokens: null, reservedOutputTokens: null, observedInputTokens: 100, observedOutputTokens: 0, deadlineAt: new Date(NOW_MS + 60_000) },
          { id: 'a2', phase: 'GENERATE', dispatchState: 'SETTLED', reservedInputTokens: 1000, reservedOutputTokens: 1000, observedInputTokens: 900, observedOutputTokens: 800, deadlineAt: new Date(NOW_MS + 60_000) },
        ],
      },
      {
        id: 'req-decide',
        requestId: STUDY_CASE.researchRequestId,
        status: 'SETTLED',
        routingSnapshot: { researchStudyGrantHash: grant.grantHash, researchStudyCaseId: STUDY_CASE.caseId },
        attempts: [
          { id: 'a3', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', reservedInputTokens: null, reservedOutputTokens: null, observedInputTokens: 100, observedOutputTokens: 0, deadlineAt: new Date(NOW_MS + 60_000) },
          { id: 'a4', phase: 'GENERATE', dispatchState: 'SETTLED', reservedInputTokens: 1000, reservedOutputTokens: 1000, observedInputTokens: 900, observedOutputTokens: 800, deadlineAt: new Date(NOW_MS + 60_000) },
        ],
      },
      {
        id: 'req-1',
        requestId: STUDY_CASE.researchRequestId,
        status: 'RUNNING',
        routingSnapshot: { researchStudyGrantHash: grant.grantHash, researchStudyCaseId: STUDY_CASE.caseId },
        attempts: [
          { id: 'a5', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', reservedInputTokens: null, reservedOutputTokens: null, observedInputTokens: 100, observedOutputTokens: 0, deadlineAt: new Date(NOW_MS + 60_000) },
          { id: currentAttemptId, phase: 'GENERATE', dispatchState: 'RESERVED', reservedInputTokens: 1000, reservedOutputTokens: 1000, observedInputTokens: null, observedOutputTokens: null, deadlineAt: new Date(NOW_MS + 60_000) },
        ],
      },
    ]);

    await expect((service as any).assertStudyDispatchBudget(
      withinCapTx, grant, grant.grantHash, STUDY_CASE,
      { id: 'req-1', capability: 'research-text' }, currentAttemptId,
      { kind: 'RESEARCH_TASK', id: taskId, revision: 1 }, 1000,
    )).resolves.toBeUndefined();
    expect(withinCapTx.aiProviderRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        callerService: 'ai-service',
        capability: 'research-text',
        OR: expect.arrayContaining([expect.objectContaining({
          ownerResourceRef: { startsWith: expect.stringMatching(/^RESEARCH_TASK:[a-f0-9]{64}:$/u) },
        })]),
      }),
    }));

    // 6 settled calls + 1 current RESERVED = 7 (> 6) -> QUOTA_EXCEEDED
    const overCapTx = makeTx([
      {
        id: 'req-plan',
        requestId: STUDY_CASE.researchRequestId,
        status: 'SETTLED',
        routingSnapshot: { researchStudyGrantHash: grant.grantHash, researchStudyCaseId: STUDY_CASE.caseId },
        attempts: [
          { id: 'a1', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', reservedInputTokens: null, reservedOutputTokens: null, observedInputTokens: 100, observedOutputTokens: 0, deadlineAt: new Date(NOW_MS + 60_000) },
          { id: 'a2', phase: 'GENERATE', dispatchState: 'SETTLED', reservedInputTokens: 1000, reservedOutputTokens: 1000, observedInputTokens: 900, observedOutputTokens: 800, deadlineAt: new Date(NOW_MS + 60_000) },
        ],
      },
      {
        id: 'req-decide',
        requestId: STUDY_CASE.researchRequestId,
        status: 'SETTLED',
        routingSnapshot: { researchStudyGrantHash: grant.grantHash, researchStudyCaseId: STUDY_CASE.caseId },
        attempts: [
          { id: 'a3', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', reservedInputTokens: null, reservedOutputTokens: null, observedInputTokens: 100, observedOutputTokens: 0, deadlineAt: new Date(NOW_MS + 60_000) },
          { id: 'a4', phase: 'GENERATE', dispatchState: 'SETTLED', reservedInputTokens: 1000, reservedOutputTokens: 1000, observedInputTokens: 900, observedOutputTokens: 800, deadlineAt: new Date(NOW_MS + 60_000) },
        ],
      },
      {
        id: 'req-synth-1',
        requestId: STUDY_CASE.researchRequestId,
        status: 'SETTLED',
        routingSnapshot: { researchStudyGrantHash: grant.grantHash, researchStudyCaseId: STUDY_CASE.caseId },
        attempts: [
          { id: 'a5', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED', reservedInputTokens: null, reservedOutputTokens: null, observedInputTokens: 100, observedOutputTokens: 0, deadlineAt: new Date(NOW_MS + 60_000) },
          { id: 'a6', phase: 'GENERATE', dispatchState: 'SETTLED', reservedInputTokens: 1000, reservedOutputTokens: 1000, observedInputTokens: 900, observedOutputTokens: 800, deadlineAt: new Date(NOW_MS + 60_000) },
        ],
      },
      {
        id: 'req-1',
        requestId: STUDY_CASE.researchRequestId,
        status: 'RUNNING',
        routingSnapshot: { researchStudyGrantHash: grant.grantHash, researchStudyCaseId: STUDY_CASE.caseId },
        attempts: [
          { id: currentAttemptId, phase: 'COUNT_TOKENS', dispatchState: 'RESERVED', reservedInputTokens: null, reservedOutputTokens: null, observedInputTokens: null, observedOutputTokens: null, deadlineAt: new Date(NOW_MS + 60_000) },
        ],
      },
    ]);

    await expect((service as any).assertStudyDispatchBudget(
      overCapTx, grant, grant.grantHash, STUDY_CASE,
      { id: 'req-1', capability: 'research-text' }, currentAttemptId,
      { kind: 'RESEARCH_TASK', id: taskId, revision: 1 }, 1000,
    )).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });

    // Retained UNKNOWN attempt across restart blocks dispatch with QUOTA_EXCEEDED
    const unknownTx = makeTx([
      {
        id: 'req-1',
        requestId: STUDY_CASE.researchRequestId,
        status: 'UNKNOWN',
        routingSnapshot: { researchStudyGrantHash: grant.grantHash, researchStudyCaseId: STUDY_CASE.caseId },
        attempts: [
          { id: 'a-unk', phase: 'GENERATE', dispatchState: 'UNKNOWN', reservedInputTokens: 1000, reservedOutputTokens: 1000, observedInputTokens: null, observedOutputTokens: null, deadlineAt: new Date(NOW_MS + 60_000) },
          { id: currentAttemptId, phase: 'COUNT_TOKENS', dispatchState: 'RESERVED', reservedInputTokens: null, reservedOutputTokens: null, observedInputTokens: null, observedOutputTokens: null, deadlineAt: new Date(NOW_MS + 60_000) },
        ],
      },
    ]);
    await expect((service as any).assertStudyDispatchBudget(
      unknownTx, grant, grant.grantHash, STUDY_CASE,
      { id: 'req-1', capability: 'research-text' }, currentAttemptId,
      { kind: 'RESEARCH_TASK', id: taskId, revision: 1 }, 1000,
    )).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });

    // Prior terminal FAILED request row under same grant blocks subsequent dispatch across restart
    const failedPriorTx = makeTx([
      {
        id: 'req-prior-failed',
        requestId: STUDY_CASE.researchRequestId,
        status: 'FAILED',
        routingSnapshot: { researchStudyGrantHash: grant.grantHash, researchStudyCaseId: STUDY_CASE.caseId },
        attempts: [
          { id: 'a-fail', phase: 'GENERATE', dispatchState: 'NOT_SENT', reservedInputTokens: 1000, reservedOutputTokens: 1000, observedInputTokens: null, observedOutputTokens: null, deadlineAt: new Date(NOW_MS + 60_000) },
        ],
      },
      {
        id: 'req-1',
        requestId: STUDY_CASE.researchRequestId,
        status: 'RUNNING',
        routingSnapshot: { researchStudyGrantHash: grant.grantHash, researchStudyCaseId: STUDY_CASE.caseId },
        attempts: [
          { id: currentAttemptId, phase: 'COUNT_TOKENS', dispatchState: 'RESERVED', reservedInputTokens: null, reservedOutputTokens: null, observedInputTokens: null, observedOutputTokens: null, deadlineAt: new Date(NOW_MS + 60_000) },
        ],
      },
    ]);
    await expect((service as any).assertStudyDispatchBudget(
      failedPriorTx, grant, grant.grantHash, STUDY_CASE,
      { id: 'req-1', capability: 'research-text' }, currentAttemptId,
      { kind: 'RESEARCH_TASK', id: taskId, revision: 1 }, 1000,
    )).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });

    // Revoked allow record denies immediately
    expect(isAllowRecordActiveForGrant(grant, {
      approvalRef: STUDY_GRANT_DEF.approvalRef,
      manifestHash: grant.grantHash,
      expiresAt: STUDY_GRANT_DEF.expiresAt,
      revokedAt: '2026-11-24T10:04:00Z',
      revokedReason: 'PO_STOPPED',
    }, NOW_MS)).toBe(false);

    // Expired allow record denies
    expect(isAllowRecordActiveForGrant(grant, {
      approvalRef: STUDY_GRANT_DEF.approvalRef,
      manifestHash: grant.grantHash,
      expiresAt: STUDY_GRANT_DEF.expiresAt,
    }, Date.parse(STUDY_GRANT_DEF.expiresAt))).toBe(false);
  });
});
