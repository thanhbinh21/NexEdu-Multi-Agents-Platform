import { afterEach, describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import { AiCapabilityService } from '../../src/capabilities/ai-capability.service.js';
import { parseResearchDemoGrant, allowsDemoDispatch, withinDemoBudget } from '../../src/qualification/browser-live-session.js';

const route = { projectId: 'nexedu-dev-test', model: 'gemini-3.5-flash-lite', profileVersion: 'test-v1', termsVersion: 'test-terms-v1' };
const research = { calls: 6, inputTokens: 24_000, outputTokens: 6_000 };
const companion = { calls: 2, inputTokens: 8_000, outputTokens: 3_000 };
const definition = {
  id: '00000000-0000-4000-8000-000000000001', actorId: 'student-demo',
  approvalRef: 'PO-test', sourcePolicyVersion: 'publisher-index-v1',
  freeTierEvidence: { ref: 'billing-test', projectId: route.projectId, checkedAt: '2026-11-22T09:59:00Z', billingDisabled: true },
  startsAt: '2026-11-22T10:00:00Z', expiresAt: '2026-11-22T10:15:00Z',
  conversationId: '00000000-0000-4000-8000-000000000002',
  researchRequestId: '00000000-0000-4000-8000-000000000003',
  followUpRequestId: '00000000-0000-4000-8000-000000000004',
  researchInputHash: 'a'.repeat(64), followUpText: 'Dựa vào Blueprint, thu hẹp MVP còn một người trong hai tuần.',
  research: { ...route, ...research }, companion: { ...route, ...companion },
  aggregate: { calls: 8, inputTokens: 32_000, outputTokens: 9_000 }, maxUsdMicros: 0, concurrency: 1,
};
const now = Date.parse('2026-11-22T10:03:00Z');
const input = { ownerId: definition.actorId, conversationId: definition.conversationId,
  requestId: definition.researchRequestId, acceptedAt: new Date(now), purpose: 'research-text',
  consent: { accepted: true, ...route }, provider: 'default', callerService: 'ai-service', dataPolicy: 'GENERAL' };

describe('finite browser Research demo grant', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('admits only the exact actor, capability, conversation, request, consent and time window', () => {
    const grant = parseResearchDemoGrant(JSON.stringify(definition));
    expect(allowsDemoDispatch(grant, input, now)).toBe(true);
    for (const change of [{ ownerId: 'someone-else' }, { conversationId: definition.id },
      { requestId: definition.followUpRequestId }, { purpose: 'operator-decision' },
      { provider: 'openrouter' }, { consent: { ...input.consent, termsVersion: 'other' } }]) {
      expect(allowsDemoDispatch(grant, { ...input, ...change }, now)).toBe(false);
    }
    expect(allowsDemoDispatch(undefined, input, now)).toBe(false);
    expect(allowsDemoDispatch(grant, input, Date.parse(definition.expiresAt))).toBe(false);
    expect(() => parseResearchDemoGrant(JSON.stringify({ ...definition, maxUsdMicros: 1 }))).toThrow();
    expect(() => parseResearchDemoGrant(JSON.stringify({ ...definition,
      freeTierEvidence: { ...definition.freeTierEvidence, projectId: 'other-project' } }))).toThrow();
  });

  it('charges the current generation reservation before dispatch and caps both the lane and grant', () => {
    const grant = parseResearchDemoGrant(JSON.stringify({ ...definition, aggregate: { ...definition.aggregate, calls: 7 } }));
    const usage = { research: { calls: 6, inputTokens: 20_000, outputTokens: 5_000 },
      companion: { calls: 1, inputTokens: 0, outputTokens: 0 } };
    expect(withinDemoBudget(grant, usage)).toBe(true);
    expect(withinDemoBudget(grant, { ...usage, companion: { ...usage.companion, calls: 2 } })).toBe(false);
    expect(withinDemoBudget(grant, { ...usage, research: { ...usage.research, outputTokens: 6_001 } })).toBe(false);
  });

  it('blocks transport for missing, expired and mismatched Graph grants', async () => {
    const nowReal = Date.now();
    const taskId = definition.id;
    const storedInput = { goal: 'Dental booking MVP', researchMode: 'APP_BLUEPRINT' };
    const consent = { accepted: true, profileVersion: route.profileVersion, termsVersion: route.termsVersion };
    const request = { requestId: definition.researchRequestId, purpose: 'research-text',
      resource: { kind: 'RESEARCH_TASK', id: taskId, revision: 1 },
      provenance: { source: 'SYSTEM', taskId }, input: storedInput, inputHash: serviceBodyHash(storedInput),
      inputSchema: 'research.plan.v2', dataPolicy: 'GENERAL', consent, options: { maxOutputTokens: 1200 },
      deadlineAt: new Date(nowReal + 60_000).toISOString() };
    const owner = { ...input, ...consent, input: storedInput, sourcePolicyVersion: definition.sourcePolicyVersion,
      revision: 1, acceptedAt: new Date(nowReal), usageJournal: { engine: 'LANGGRAPH_V1' } };
    const prisma = { aiProviderRequest: { findUnique: vi.fn().mockResolvedValue(null) },
      aiRuntimeAuthority: { findUnique: vi.fn().mockResolvedValue({ generation: 1, state: 'ACTIVE' }) },
      researchTask: { findUnique: vi.fn().mockResolvedValue(owner) } };
    const wire = { countTokens: vi.fn(), generate: vi.fn() };
    const service = new AiCapabilityService(prisma as never, {} as never, {} as never, wire as never, () => nowReal);
    const dispatch = () => service.submitCapability('ai-service', request, ['ai:research:use']);
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_DEMO_GRANT_JSON', undefined);
    await expect(dispatch()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXEDU_DEV_LOOPBACK_ONLY', 'true');
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_DEMO_GRANT_JSON', JSON.stringify(definition));
    await expect(dispatch()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_DEMO_GRANT_JSON', JSON.stringify({ ...definition, actorId: 'another-student',
      freeTierEvidence: { ...definition.freeTierEvidence, checkedAt: new Date(nowReal - 2000).toISOString() },
      startsAt: new Date(nowReal - 1000).toISOString(), expiresAt: new Date(nowReal + 60_000).toISOString() }));
    await expect(dispatch()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(wire.countTokens).not.toHaveBeenCalled();
    expect(wire.generate).not.toHaveBeenCalled();
  });

  it('admits the Blueprint and only the follow-up with the exact joined result', async () => {
    const taskId = '00000000-0000-4000-8000-000000000021';
    const storedInput = { goal: 'Dental booking MVP', researchMode: 'APP_BLUEPRINT' };
    const raw = JSON.stringify({ ...definition, researchInputHash: serviceBodyHash(storedInput) });
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXEDU_DEV_LOOPBACK_ONLY', 'true');
    vi.stubEnv('NEXEDU_AGENT_RESEARCH_DEMO_GRANT_JSON', raw);
    const versions = { profileVersion: route.profileVersion, termsVersion: route.termsVersion };
    const consent = { accepted: true, ...versions };
    const task = {
      id: taskId, status: 'COMPLETED', handoffStatus: 'JOINED', conversationId: definition.conversationId,
      workflowEpoch: 1, resultHash: 'b'.repeat(64), evidence: [], workingExpiresAt: new Date(now + 60000),
      input: storedInput, usageJournal: { engine: 'LANGGRAPH_V1' }, sourcePolicyVersion: definition.sourcePolicyVersion,
    };
    const db = { researchTask: { findUnique: vi.fn().mockResolvedValue(task) } };
    const service = new AiCapabilityService(db as never, {} as never, {} as never, {} as never, () => now);
    const authorize = (request: object, owner: object) => (service as any).authorizeResearchDemo(request,
      { ownerId: definition.actorId, conversationId: definition.conversationId, acceptedAt: new Date(now), ...versions, ...owner },
      'ai-service', 'default', db);
    const researchRequest = { purpose: 'research-text', inputSchema: 'research.plan.v2', input: storedInput, consent, dataPolicy: 'GENERAL' };
    await expect(authorize(researchRequest, { ...task, requestId: definition.researchRequestId })).resolves.toMatchObject({ definition: { id: definition.id } });
    const companionInput = { approvedProfile: { id: 'companion.default', version: 'fixture-v1' }, query: definition.followUpText,
      messages: [], passages: [], retrievalReason: 'NO_MATCH',
      researchContext: [{ childTaskId: taskId, resultHash: task.resultHash, workflowEpoch: 1, disposition: 'ANSWER', summary: 'Booking MVP', findings: [] }],
    };
    const companionRequest = { purpose: 'companion-text', inputSchema: 'companion.generation.v1', input: companionInput, consent, dataPolicy: 'GENERAL' };
    const turn = { requestId: definition.followUpRequestId, input: { text: definition.followUpText } };
    await expect(authorize(companionRequest, turn)).resolves.toMatchObject({ definition: { id: definition.id } });
    db.researchTask.findUnique.mockResolvedValueOnce({ ...task, status: 'PARTIAL' });
    await expect(authorize(companionRequest, turn)).resolves.toMatchObject({ definition: { id: definition.id } });
    db.researchTask.findUnique.mockResolvedValueOnce({ ...task, status: 'FAILED' });
    await expect(authorize(companionRequest, turn)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(authorize({ ...companionRequest, input: { ...companionInput, messages: [{ role: 'user', text: 'Old subject' }] } }, turn))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    db.researchTask.findUnique.mockResolvedValue({ ...task, resultHash: 'c'.repeat(64) });
    await expect(authorize(companionRequest, turn)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('accepts gemini-4-hydrogen and gemini-3.5-flash-lite for researchDemoGrant while rejecting unknown models', () => {
    const hydrogenGrant = parseResearchDemoGrant(JSON.stringify({
      ...definition,
      research: { ...route, model: 'gemini-4-hydrogen', ...research },
    }));
    expect(hydrogenGrant.definition.research.model).toBe('gemini-4-hydrogen');
    expect(hydrogenGrant.definition.companion.model).toBe('gemini-3.5-flash-lite');

    const fallbackGrant = parseResearchDemoGrant(JSON.stringify({
      ...definition,
      research: { ...route, model: 'gemini-3.5-flash-lite', ...research },
    }));
    expect(fallbackGrant.definition.research.model).toBe('gemini-3.5-flash-lite');

    expect(() => parseResearchDemoGrant(JSON.stringify({
      ...definition,
      research: { ...route, model: 'gemini-9-unknown', ...research },
    }))).toThrow();
  });
});
