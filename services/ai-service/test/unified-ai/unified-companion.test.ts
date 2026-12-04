import { afterEach, describe, expect, it, vi } from 'vitest';
import { Readable } from 'node:stream';
import { serviceBodyHash } from '@lms/nestjs-common';
import { UnifiedCompanionService, projectUnifiedDecision } from '../../src/learning-companion/unified-companion.service.js';
import { buildAiContextPacket, projectLearnerPreferenceConstraints } from '../../src/learning-companion/unified-context.js';
import { acquireApprovedExternalEvidence, rebuildPacketWithPassages } from '../../src/learning-companion/unified-external-acquisition.js';
import * as externalAcquisition from '../../src/learning-companion/unified-external-acquisition.js';
import { APPROVED_PUBLISHERS } from '../../src/learning-research/publisher-manifest.js';
import { analystPassages } from '../../src/learning-research/knowledge-analyst.js';
import { buildAiProviderRouteSetConsent } from '../../src/agent-core/policies/canonical-routes.js';

vi.mock('../../src/learning-companion/course-roadmap.source.js', () => ({ getPublicRoadmapCatalog: vi.fn() }));
import { getPublicRoadmapCatalog } from '../../src/learning-companion/course-roadmap.source.js';
afterEach(() => vi.restoreAllMocks());

const request = { requestId: '00000000-0000-4000-8000-000000000001', engineVersion: 'UNIFIED_V1' as const,
  consent: { accepted: true as const, termsVersion: 'terms-v1', profileVersion: 'profile-v1' } };
const actor = { userId: 'learner-1', userRole: 'learner', traceId: 'test' };
function historicalMainStep(working: unknown = { entries: [] }) {
  return [{ inputSnapshot: { messages: [{ role: 'user', content: JSON.stringify({ working }) }] } }];
}
function fixture(enabled = true) {
  const rows: any[] = [];
  const tx = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), learningCompanionConversation: {
    findUnique: vi.fn(async ({ where }) => rows.find(row => row.ownerId === where.ownerId_requestId.ownerId && row.requestId === where.ownerId_requestId.requestId)),
    create: vi.fn(async ({ data }) => { rows.push(data); return data; }),
  } };
  const cpm = { getUnifiedConsentProfile: vi.fn(async () => ({ termsVersion: 'terms-v1', profileVersion: 'profile-v1', disclosure: 'Approved processing' })) };
  const service = new UnifiedCompanionService({ $transaction: async (fn: any) => fn(tx) } as any, cpm as any,
    {} as any, {} as any, { enabled: () => enabled, assertActive: async () => {} });
  vi.spyOn(service, 'routeConsentFor').mockResolvedValue({ version: 1, routeSetVersion: 'test-general', approvedRoutes: [] } as any);
  return { service, rows, cpm };
}

describe('Unified conversation engine admission', () => {
  it('pins the new engine and replays exact creation without duplicating history', async () => {
    const { service, rows } = fixture();
    const first = await service.createConversation(actor, request);
    const again = await service.createConversation(actor, request);
    expect(again).toEqual(first);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ engineVersion: 'UNIFIED_V1', ownerId: actor.userId, profileVersion: 'profile-v1' });
  });
  it('fails closed before persistence when activation is absent or consent is stale', async () => {
    const off = fixture(false);
    await expect(off.service.createConversation(actor, request)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(off.rows).toHaveLength(0);
    const active = fixture();
    await expect(active.service.createConversation(actor, { ...request, consent: { ...request.consent, profileVersion: 'old-profile' } })).rejects.toMatchObject({ code: 'CONSENT_STALE' });
    expect(active.rows).toHaveLength(0);
  });
});

describe('Unified Main result projection', () => {
  const sourceRefId = '00000000-0000-4000-8000-000000000010';
  const packet = { passages: [{ sourceRef: { refId: sourceRefId } }] } as any;
  it('rejects invented citations even when model JSON is valid', () => {
    expect(() => projectUnifiedDecision({ schemaVersion: 1, kind: 'ANSWER', text: 'Unsupported claim', sourceRefIds: ['source.invented'] }, packet))
      .toThrowError();
    const answer = projectUnifiedDecision({ schemaVersion: 1, kind: 'ANSWER', text: 'Supported claim', sourceRefIds: [sourceRefId] }, packet);
    expect(answer.blocks[0]).toMatchObject({ evidence: 'GROUNDED', citationRefs: [sourceRefId] });
  });
  it('projects a native request as a proposal and never claims the owner effect occurred', () => {
    const answer = projectUnifiedDecision({ schemaVersion: 1, kind: 'PREPARE', intent: { kind: 'ROADMAP', summary: 'Review access control' } }, packet);
    expect(answer.actionDecision).toEqual({ kind: 'PREPARE_CREATE', goal: 'Review access control' });
    expect(answer.blocks[0].text).not.toMatch(/saved|completed|đã lưu/i);
  });
  it('binds an item-edit intent to one server-resolved owned roadmap revision', () => {
    const decision = { schemaVersion: 1, kind: 'PREPARE', intent: { kind: 'ROADMAP_ITEM_ACTION',
      operation: 'ITEM_REMOVE', summary: 'Remove the completed placement' } };
    const target = { planId: '00000000-0000-4000-8000-000000000051', expectedRevision: 7 };
    const answer = projectUnifiedDecision(decision, packet, target);
    expect(answer.actionDecision).toEqual({ kind: 'PREPARE_ITEM_EDIT', operation: 'ITEM_REMOVE',
      summary: 'Remove the completed placement', target: { kind: 'MY_ROADMAP', ...target } });
    expect(projectUnifiedDecision(decision, packet).actionDecision).toEqual({ kind: 'CLARIFY',
      operation: 'UNKNOWN', unresolvedFields: ['MY_ROADMAP'], message: 'Chọn đúng một My Roadmap đang hoạt động để tiếp tục.' });
  });
});

describe('Unified APPEND intent projection', () => {
  const packet = { passages: [] } as any;
  const target = { planId: '00000000-0000-4000-8000-000000000051', expectedRevision: 7 };
  const decision = { schemaVersion: 1, kind: 'PREPARE', intent: {
    kind: 'APPEND_SKILL', skillRoadmapId: 'skill.postgresql', summary: 'Add PostgreSQL to this roadmap',
  } };
  const observedSkill = [{ capability: 'search_public_roadmaps', status: 'OK', data: [
    { id: 'skill.postgresql', kind: 'SKILL_BASED', title: 'PostgreSQL', slug: 'postgresql' },
  ] }];

  it('projects only the exact Skill observed in a successful public Catalog read and current owner target', () => {
    expect(projectUnifiedDecision(decision, packet, target, observedSkill).actionDecision).toEqual({
      kind: 'PREPARE_APPEND', roadmapId: target.planId, expectedRevision: target.expectedRevision, skillRoadmapId: 'skill.postgresql',
    });
  });

  it.each([
    ['no active owner target', undefined, observedSkill],
    ['unobserved Skill', target, []],
    ['observed role roadmap', target, [{ capability: 'search_public_roadmaps', status: 'OK', data: [
      { id: 'skill.postgresql', kind: 'ROLE_BASED', title: 'PostgreSQL', slug: 'postgresql' },
    ] }]],
  ])('clarifies when there is %s', (_case, ownerTarget, observations) => {
    expect(projectUnifiedDecision(decision, packet, ownerTarget as any, observations as any).actionDecision)
      .toMatchObject({ kind: 'CLARIFY', operation: 'APPEND' });
  });
});

describe('Unified Main persisted invocation', () => {
  it('rechecks forgotten preferences and current owner progress before sending a scoped packet', async () => {
    const { service } = fixture();
    const now = Date.now();
    const packet = buildAiContextPacket({ ownerId: actor.userId,
      conversationId: '00000000-0000-4000-8000-000000000081', turnId: '00000000-0000-4000-8000-000000000084',
      runId: '00000000-0000-4000-8000-000000000085', purpose: 'MAIN', dataClass: 'OWNER_SCOPED_READ', goal: 'Next step',
      constraints: ['Thời lượng học mỗi ngày đã xác nhận: 20 phút/ngày'], passages: [],
      ownerState: [{ owner: 'LEARNING', entityId: '00000000-0000-4000-8000-000000000082', revision: 5, contentHash: 'a'.repeat(64) }],
      policyVersion: 'unified-ai-v1', termsVersion: 'terms-v1', profileVersion: 'profile-v1', consentRevision: 1,
      createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 60_000).toISOString() });
    expect(rebuildPacketWithPassages(packet, []).dataClass).toBe('OWNER_SCOPED_READ');
    vi.spyOn(service, 'assertConversation').mockResolvedValue({} as any);
    const context = { ref: { kind: 'MY_ROADMAP', id: packet.ownerState[0]!.entityId }, learnerFacts: { total: 1 },
      freshness: { roadmapRevision: 5, contentHash: 'a'.repeat(64) } };
    Object.assign(service.contexts, { resolveCompanionContexts: vi.fn(async () => ({ contexts: [context] })) });
    const findMany = vi.fn(async () => [{ kind: 'AVAILABILITY', value: 20, expiresAt: new Date(now + 60_000), tombstonedAt: null }]);
    Object.assign(service.prisma, { aiLearnerPreference: { findMany } });
    await expect(service.assertPacketCurrent(actor, packet, new AbortController().signal)).resolves.toEqual(packet);
    findMany.mockResolvedValueOnce([]);
    await expect(service.assertPacketCurrent(actor, packet, new AbortController().signal)).rejects.toMatchObject({ code: 'SOURCE_UNAVAILABLE' });
    context.freshness.contentHash = 'b'.repeat(64);
    await expect(service.assertPacketCurrent(actor, packet, new AbortController().signal)).rejects.toMatchObject({ code: 'SOURCE_UNAVAILABLE' });
  });

  it('grounds prerequisite questions in current public Roadmap relations', async () => {
    const { service } = fixture();
    const roadmapId = '00000000-0000-4000-8000-000000000031';
    const dataset = { items: [{ id: 'item.react', title: 'React' }, { id: 'item.react-native', title: 'React Native' }],
      roadmaps: [{ id: roadmapId, slug: 'frontend', kind: 'ROLE_BASED', status: 'SUPPORTED', title: 'Frontend developer',
        placements: [{ id: 'placement.react', itemId: 'item.react' }, { id: 'placement.react-native', itemId: 'item.react-native' }],
        relations: [{ id: 'relation.react', type: 'PREREQUISITE', fromPlacementId: 'placement.react', toPlacementId: 'placement.react-native', reason: 'Foundation first' }] }] };
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset } as any);
    const context = { ref: { kind: 'PUBLIC_ROADMAP', id: roadmapId }, title: 'Frontend developer', providerDisposition: 'ELIGIBLE',
      freshness: { contentHash: 'a'.repeat(64) } };
    Object.assign(service, { contexts: { resolveCompanionContexts: vi.fn(async (_actor: unknown, refs: any[]) => ({
      contexts: refs.map(() => context), rejected: [],
    })) } });
    const query = 'What should I learn before React Native?';
    const bundle = { query, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH',
      relatedLearning: [{ kind: 'ROADMAP', roadmapId, slug: 'frontend', title: 'Frontend developer', href: '/roadmaps/frontend', reason: 'Matches this topic' }] };
    Object.assign(service, { grounding: { retrieveCompanionKnowledge: vi.fn(async () => ({ ...bundle, passages: [] })) } });
    const run = { id: '00000000-0000-4000-8000-000000000032', conversationId: '00000000-0000-4000-8000-000000000033',
      turnId: '00000000-0000-4000-8000-000000000034', purpose: 'MAIN', policyVersion: 'unified-ai-v1', termsVersion: 'terms-v1',
      profileVersion: 'profile-v1', consentRevision: 1, payloadExpiresAt: new Date(Date.now() + 60_000) };

    const testActor = { ...actor, userId: '00000000-0000-4000-8000-000000000035' };
    const signal = new AbortController().signal;
    const { packet, bundle: grounded } = await service.buildContext(testActor, run as any, query, [], signal);

    expect(grounded.passages).toHaveLength(1);
    expect(grounded.passages[0]).toMatchObject({ locator: 'public_roadmap.relations', target: { kind: 'CONTEXT', ref: context.ref } });
    expect(grounded.passages[0]?.text).toContain('React → React Native');
    expect(packet.passages[0]?.sourceRef).toMatchObject({ entityId: roadmapId, sectionLocator: 'public_roadmap.relations' });
    vi.mocked(getPublicRoadmapCatalog).mockClear();
    const vietnamese = await service.buildContext(testActor, run as any, 'Trước khi học React Native, mình cần biết gì?', [], signal);
    expect(getPublicRoadmapCatalog).toHaveBeenCalledOnce();
    expect(vietnamese.bundle.passages[0]?.text).toContain('React → React Native');
    vi.spyOn(service, 'assertConversation').mockResolvedValue({} as any);
    await expect(service.assertPacketCurrent(testActor, packet, signal)).resolves.toEqual(packet);
    const relation = dataset.roadmaps[0]!.relations[0]!;
    const roadmap = dataset.roadmaps[0]!;
    relation.reason = 'Changed after retrieval';
    await expect(service.assertPacketCurrent(testActor, packet, signal)).rejects.toMatchObject({ code: 'SOURCE_UNAVAILABLE' });
    relation.reason = 'Foundation first';
    roadmap.status = 'ARCHIVED';
    await expect(service.assertPacketCurrent(testActor, packet, signal)).rejects.toMatchObject({ code: 'SOURCE_UNAVAILABLE' });
    roadmap.status = 'SUPPORTED';
    context.providerDisposition = 'LOCAL_ONLY';
    await expect(service.assertPacketCurrent(testActor, packet, signal)).rejects.toMatchObject({ code: 'SOURCE_UNAVAILABLE' });
  });

  it('retrieves only the public Item id from a local-only personal placement', async () => {
    const { service } = fixture();
    const privateRoadmapId = '00000000-0000-4000-8000-000000000041';
    const ref = { kind: 'ITEM' as const, id: 'item.public', roadmapId: privateRoadmapId };
    const context = { ref, title: 'Public Item', providerDisposition: 'LOCAL_ONLY', freshness: { contentHash: 'a'.repeat(64) } };
    const dataset = { items: [{ id: 'item.public', title: 'Public Item' }], roadmaps: [{ id: 'public-roadmap', status: 'SUPPORTED', placements: [{ itemId: 'item.public' }] }] };
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset } as any);
    Object.assign(service, { contexts: { resolveCompanionContexts: vi.fn(async () => ({ contexts: [context], rejected: [] })) } });
    const retrieve = vi.fn(async () => ({ query: 'Explain this Item', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' }));
    Object.assign(service, { grounding: { retrieveCompanionKnowledge: retrieve } });
    const run = { id: '00000000-0000-4000-8000-000000000042', conversationId: '00000000-0000-4000-8000-000000000043',
      turnId: '00000000-0000-4000-8000-000000000044', purpose: 'MAIN', policyVersion: 'unified-ai-v1', termsVersion: 'terms-v1',
      profileVersion: 'profile-v1', consentRevision: 1, payloadExpiresAt: new Date(Date.now() + 60_000) };

    await service.buildContext(actor, run as any, 'Explain this Item', [ref], new AbortController().signal);

    expect(retrieve).toHaveBeenCalledWith('Explain this Item', expect.any(AbortSignal), { selectedItemIds: ['item.public'] });
    expect(JSON.stringify(retrieve.mock.calls[0])).not.toContain(privateRoadmapId);
  });

  it.each([false, true])('keeps private target details local and projects only approved coarse progress (scoped=%s)', async (scoped) => {
    const { service } = fixture();
    const planId = '00000000-0000-4000-8000-000000000052';
    const privateTitle = 'Private career change roadmap';
    const ref = { kind: 'MY_ROADMAP' as const, id: planId };
    const context = { ref, title: privateTitle, scope: 'private', readable: true, providerDisposition: 'LOCAL_ONLY',
      freshness: { contentHash: 'c'.repeat(64), roadmapRevision: 7 }, omittedFields: [], sourceSummary: [],
      learnerFacts: { schemaVersion: 1, approvalRef: 'po-unified-personalization-development-20261204',
        progressRevision: 4, total: 7, completed: 2, inProgress: 1, cursorItemId: 'local-next-item', nextItemIds: ['local-next-item'] } };
    vi.mocked(getPublicRoadmapCatalog).mockResolvedValue({ dataset: { items: [{ id: 'local-next-item', title: 'Native next Item' }],
      roadmaps: [{ status: 'SUPPORTED', slug: 'sql', placements: [{ itemId: 'local-next-item' }] }] } } as any);
    Object.assign(service, { contexts: { resolveCompanionContexts: vi.fn(async () => ({ contexts: [context], rejected: [] })) } });
    const run = { id: '00000000-0000-4000-8000-000000000053', conversationId: '00000000-0000-4000-8000-000000000054',
      turnId: '00000000-0000-4000-8000-000000000055', purpose: 'MAIN', policyVersion: 'unified-ai-v1', termsVersion: 'terms-v1',
      profileVersion: 'profile-v1', consentRevision: 1, payloadExpiresAt: new Date(Date.now() + 60_000) };

    const result = await service.buildContext(actor, run as any, 'Remove one placement', [ref], new AbortController().signal,
      scoped ? { dataClass: 'OWNER_SCOPED_READ' } : undefined);

    expect(result.ownerActionTarget).toEqual({ planId, expectedRevision: 7 });
    expect(JSON.stringify({ constraints: result.packet.constraints, passages: result.packet.passages })).not.toContain(planId);
    expect(JSON.stringify(result.packet)).not.toContain(privateTitle);
    expect(JSON.stringify(result.packet)).not.toContain('local-next-item');
    expect(result.localNextStep).toEqual({ title: 'Native next Item', href: '/roadmaps/sql/items/local-next-item' });
    expect(result.packet.ownerState).toEqual(scoped ? [{ owner: 'LEARNING', entityId: planId, revision: 7, contentHash: 'c'.repeat(64) }] : []);
    expect(result.packet.constraints.join(' ')).toContain(scoped ? '2/7' : '');
    if (!scoped) expect(result.packet.constraints).toEqual([]);
  });

  it('retrieves public knowledge for an ordinary question without selected context', async () => {
    const { service } = fixture();
    const bundle = { query: 'How does OAuth work?', passages: [{ refId: '00000000-0000-4000-8000-000000000010',
      target: { kind: 'ITEM', itemId: 'oauth' }, locator: 'item.summary', text: 'OAuth delegates authorization.', contentHash: 'a'.repeat(64),
      retrievedAt: new Date().toISOString(), sourceIds: ['source.oauth'], access: 'PUBLIC', providerUseEligible: true }],
      relatedResources: [], retrievalReason: 'MATCH' };
    const retrieve = vi.fn(async () => bundle);
    Object.assign(service, { grounding: { retrieveCompanionKnowledge: retrieve } });
    const run = { id: '00000000-0000-4000-8000-000000000021', conversationId: '00000000-0000-4000-8000-000000000022',
      turnId: '00000000-0000-4000-8000-000000000023', purpose: 'MAIN', policyVersion: 'unified-ai-v1',
      termsVersion: 'terms-v1', profileVersion: 'profile-v1', consentRevision: 1, payloadExpiresAt: new Date(Date.now() + 60_000) };

    const { packet } = await service.buildContext({ ...actor, userId: '00000000-0000-4000-8000-000000000024' }, run as any,
      'How does OAuth work?', [], new AbortController().signal);

    expect(retrieve).toHaveBeenCalledWith('How does OAuth work?', expect.any(AbortSignal), {});
    expect(packet.passages).toHaveLength(1);
    expect(packet.passages[0]?.text).toBe('OAuth delegates authorization.');
  });

  it.each(['SETTLED', 'FAILED', 'UNCERTAIN'] as const)('pins route consent and preserves authoritative settled certainty (%s)', async (status) => {
    const { service, cpm } = fixture();
    vi.mocked(service.routeConsentFor).mockRestore();
    const route = (slot: 'PRIMARY' | 'SECONDARY', processorId: string, model: string) => ({ slot, processorId, model,
      profileVersion: `processing-v1.${(slot === 'PRIMARY' ? 'a' : 'b').repeat(32)}`,
      termsVersion: `${processorId}-terms-v1`, dataClasses: ['GENERAL'], taskClasses: ['GROUNDED_CHAT', 'STUDY_TURN', 'KNOWLEDGE_SYNTHESIS'],
    });
    const routeSet = buildAiProviderRouteSetConsent([route('PRIMARY', 'deepseek', 'deepseek-v4.1-flash'),
      route('SECONDARY', 'groq', 'openai/gpt-oss-120b')] as any);
    Object.assign(service.prisma, { aiRunStepReservation: { findUnique: vi.fn(async () => undefined) },
      aiProviderRequest: { findUnique: vi.fn(async () => ({ status: 'FAILED', attempts: [{ phase: 'GENERATE',
        dispatchState: status === 'UNCERTAIN' ? 'UNKNOWN' : 'SETTLED', observedInputTokens: 15, observedOutputTokens: 10 }] })) } });
    cpm.getUnifiedConsentProfile = vi.fn(async () => ({ profileVersion: routeSet.routeSetVersion,
      termsVersion: 'unified-terms-v1', routeSet }));
    vi.spyOn(service, 'assertPacketCurrent').mockResolvedValue({ packetHash: 'a'.repeat(64) } as any);
    vi.spyOn(service.ledger, 'reserveInference').mockResolvedValue(undefined as any);
    vi.spyOn(service.ledger, 'settleInference').mockResolvedValue(undefined as any);
    const decision = { schemaVersion: 1, kind: 'ANSWER', text: 'Use an owner boundary.', sourceRefIds: [] };
    const submit = vi.fn(async (_caller: string, intent: any) => ({ status: status === 'UNCERTAIN' ? 'FAILED' : status,
      result: status === 'SETTLED' ? { mode: 'JSON_INTENT', decision } : undefined,
      harness: { dispatchCertainty: 'UNKNOWN' } } as any));
    cpm.submitUnifiedInference = submit;
    const run = { id: 'run', ownerId: actor.userId, conversationId: 'conversation', revision: 1, workflowEpoch: 1,
      profileVersion: routeSet.routeSetVersion, termsVersion: 'unified-terms-v1', deadlineAt: new Date(Date.now() + 60_000) } as any;
    const view = await service.invoke(actor, run, { packetHash: 'a'.repeat(64) } as any, 'main.1', {
      purpose: 'MAIN', taskClass: 'GROUNDED_CHAT', outputSchemaRef: 'ai.main.decision.v1', maxOutputTokens: 20,
      messages: [{ role: 'user', content: 'Explain access control' }],
    }, new AbortController().signal);
    expect(cpm.getUnifiedConsentProfile).toHaveBeenCalledWith('GROUNDED_CHAT');
    expect(submit.mock.calls[0]?.[1].consent).toEqual({ accepted: true, profileVersion: routeSet.routeSetVersion,
      termsVersion: 'unified-terms-v1', routeSet });
    expect(service.ledger.settleInference).toHaveBeenCalledWith(expect.any(String), status === 'UNCERTAIN' ? 'UNKNOWN' : 'SETTLED');
    if (status === 'SETTLED') expect(view.result).toEqual(decision);
    else {
      expect(view.status).toBe('FAILED');
      expect(view.harness.dispatchCertainty).toBe(status === 'UNCERTAIN' ? 'UNKNOWN' : 'SENT');
    }
  });

  it('stops before reservation or dispatch when the provider route changes after conversation consent', async () => {
    const { service, cpm } = fixture();
    vi.mocked(service.routeConsentFor).mockRestore();
    const route = (slot: 'PRIMARY' | 'SECONDARY', processorId: string, model: string) => ({ slot, processorId, model,
      profileVersion: `processing-v1.${(slot === 'PRIMARY' ? 'a' : 'b').repeat(32)}`,
      termsVersion: `${processorId}-terms-v1`, dataClasses: ['GENERAL'], taskClasses: ['GROUNDED_CHAT', 'STUDY_TURN', 'KNOWLEDGE_SYNTHESIS'],
    });
    const routeSet = buildAiProviderRouteSetConsent([route('PRIMARY', 'deepseek', 'deepseek-v4.1-flash'),
      route('SECONDARY', 'groq', 'openai/gpt-oss-120b')] as any);
    Object.assign(service.prisma, { aiRunStepReservation: { findUnique: vi.fn(async () => undefined) } });
    cpm.getUnifiedConsentProfile = vi.fn(async () => ({ profileVersion: 'changed-profile', termsVersion: 'unified-terms-v1', routeSet }));
    vi.spyOn(service, 'assertPacketCurrent').mockResolvedValue({ packetHash: 'a'.repeat(64) } as any);
    const reserve = vi.spyOn(service.ledger, 'reserveInference');
    const submit = vi.fn();
    cpm.submitUnifiedInference = submit;
    const run = { id: 'run', ownerId: actor.userId, conversationId: 'conversation', revision: 1, workflowEpoch: 1,
      profileVersion: routeSet.routeSetVersion, termsVersion: 'unified-terms-v1', deadlineAt: new Date(Date.now() + 60_000) } as any;

    await expect(service.invoke(actor, run, { packetHash: 'a'.repeat(64) } as any, 'main.1', {
      purpose: 'MAIN', taskClass: 'GROUNDED_CHAT', outputSchemaRef: 'ai.main.decision.v1', maxOutputTokens: 20,
      messages: [{ role: 'user', content: 'Explain access control' }],
    }, new AbortController().signal)).rejects.toMatchObject({ code: 'CONSENT_STALE' });
    expect(reserve).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
  });

  it('executes an admitted run through the canonical harness and saves its verified binding', async () => {
    const { service } = fixture();
    const run = { id: 'run', turnId: 'turn', ownerId: actor.userId, conversationId: 'conversation', status: 'QUEUED', revision: 1,
      writerGeneration: 1, deadlineAt: new Date(Date.now() + 60_000) };
    Object.assign(service.prisma, { aiUnifiedRun: { findUnique: vi.fn(async () => run), updateMany: vi.fn(async ({ data }) => { Object.assign(run, data); return { count: 1 }; }) },
      learningCompanionTurn: { findMany: vi.fn(async () => []) } });
    vi.spyOn(service, 'assertConversation').mockResolvedValue({} as any);
    const packet = { packetHash: 'a'.repeat(64), goalHash: 'b'.repeat(64), passages: [], goal: 'Explain authentication' } as any;
    vi.spyOn(service, 'buildContext').mockResolvedValue({ packet, bundle: { query: 'Explain authentication', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' } });
    vi.spyOn(service, 'assertPacketCurrent').mockResolvedValue(packet);
    const infer = vi.spyOn(service, 'invoke').mockResolvedValue({ status: 'SETTLED', result: { schemaVersion: 1, kind: 'ANSWER',
      text: 'Authentication identifies the actor.', sourceRefIds: [] } } as any);
    const result = await service.runTurn({ turnId: 'turn', conversationId: 'conversation', ownerId: actor.userId, writerGeneration: 1 } as any,
      { id: 'turn', sequence: 1, input: { text: 'Explain authentication' } } as any, new AbortController().signal);
    expect(infer).toHaveBeenCalledTimes(1);
    expect(result.status).toBe('COMPLETED');
    expect(result.answer?.blocks[0].text).toBe('Authentication identifies the actor.');
    expect(run.status).toBe('COMPLETED');
  });

  it('uses validated prior assistant answers for follow-up and drops them after an explicit topic switch', async () => {
    const prior = { id: 'prior-turn', ownerId: actor.userId, conversationId: 'conversation', sequence: 1,
      input: { text: 'Explain authentication' }, result: { answer: { groundingStatus: 'GENERAL', blocks: [
        { text: 'Authentication identifies an actor.', evidence: 'GENERAL', citationRefs: [] },
      ] }, contextSummary: [] } };
    const workingFor = async (text: string) => {
      const { service } = fixture();
      const run = { id: `run-${text}`, turnId: 'turn', ownerId: actor.userId, conversationId: 'conversation', status: 'QUEUED', revision: 1,
        writerGeneration: 1, deadlineAt: new Date(Date.now() + 60_000) };
      Object.assign(service.prisma, { aiUnifiedRun: { findUnique: vi.fn(async () => run), findMany: vi.fn(async () => []), updateMany: vi.fn(async ({ data }) => { Object.assign(run, data); return { count: 1 }; }) },
        learningCompanionTurn: { findMany: vi.fn(async () => [prior]) } });
      vi.spyOn(service, 'assertConversation').mockResolvedValue({} as any);
      const packet = { packetHash: 'a'.repeat(64), goalHash: 'b'.repeat(64), passages: [], goal: text } as any;
      vi.spyOn(service, 'buildContext').mockResolvedValue({ packet, bundle: { query: text, passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' } });
      vi.spyOn(service, 'assertPacketCurrent').mockResolvedValue(packet);
      const infer = vi.spyOn(service, 'invoke').mockResolvedValue({ status: 'SETTLED', result: { schemaVersion: 1, kind: 'ANSWER', text: 'A fresh answer.', sourceRefIds: [] } } as any);
      await service.runTurn({ turnId: 'turn', conversationId: 'conversation', ownerId: actor.userId, writerGeneration: 1 } as any,
        { id: 'turn', sequence: 2, input: { text } } as any, new AbortController().signal);
      const content = infer.mock.calls[0]![4].messages[1]!.content as string;
      return JSON.parse(content).working;
    };

    const continued = await workingFor('Why does that matter?');
    expect(continued.entries).toEqual(expect.arrayContaining([
      expect.objectContaining({ role: 'assistant', text: 'Authentication identifies an actor.' }),
    ]));
    const switched = await workingFor('Đổi chủ đề, giờ nói về Rust.');
    expect(switched.entries).toEqual([]);
  });

  it('does not recover an older owner target across an explicit topic boundary', async () => {
    const { service } = fixture();
    const run = { id: 'run', turnId: 'turn', ownerId: actor.userId, conversationId: 'conversation', status: 'QUEUED',
      revision: 1, writerGeneration: 1, deadlineAt: new Date(Date.now() + 60_000) };
    const lookup = vi.fn(async () => ({ outcome: { planId: '00000000-0000-4000-8000-000000000099' } }));
    Object.assign(service.prisma, {
      aiUnifiedRun: { findUnique: vi.fn(async () => run), findMany: vi.fn(async () => []), updateMany: vi.fn(async () => ({ count: 1 })) },
      learningCompanionTurn: { findMany: vi.fn(async () => [
        { id: 'topic', input: { text: 'Đổi chủ đề, giờ nói về Rust.' } },
        { id: 'old-action', input: { kind: 'ACTION_HANDOFF', actionBinding: { taskId: 'old-task' } } },
        { id: 'old-answer', ownerId: actor.userId, conversationId: 'conversation', sequence: 1,
          input: { text: 'Explain SQL' }, result: { answer: { groundingStatus: 'GENERAL',
          blocks: [{ text: 'Old SQL topic.', evidence: 'GENERAL', citationRefs: [] }] }, contextSummary: [] } },
      ]) },
      learningOperatorTask: { findFirst: lookup },
    });
    vi.spyOn(service, 'assertConversation').mockResolvedValue({} as any);
    const packet = { packetHash: 'a'.repeat(64), goalHash: 'b'.repeat(64), passages: [], goal: 'Continue Rust' } as any;
    vi.spyOn(service, 'buildContext').mockResolvedValue({ packet,
      bundle: { query: 'Continue Rust', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' } });
    vi.spyOn(service, 'assertPacketCurrent').mockResolvedValue(packet);
    const infer = vi.spyOn(service, 'invoke').mockResolvedValue({ status: 'SETTLED', result: {
      schemaVersion: 1, kind: 'ANSWER', text: 'Continue Rust.', sourceRefIds: [] } } as any);
    await service.runTurn({ turnId: 'turn', conversationId: 'conversation', ownerId: actor.userId, writerGeneration: 1 } as any,
      { id: 'turn', sequence: 3, input: { text: 'Continue Rust' } } as any, new AbortController().signal);
    expect(lookup).not.toHaveBeenCalled();
    expect(infer.mock.calls[0]![4].messages[1]!.content).not.toContain('Old SQL topic.');
  });

  it.each([false, true])('omits stale, private, and unfinished grounded prior answers while keeping current approved continuity (scoped=%s)', async scoped => {
    const conversationId = '00000000-0000-4000-8000-000000000051';
    const makePacket = (turnId: string, runId: string, refId: string) => {
      const now = Date.now();
      return buildAiContextPacket({ ownerId: actor.userId, conversationId, turnId, runId, purpose: 'MAIN', goal: 'Explain authentication',
        policyVersion: 'unified-ai-v1', termsVersion: 'terms-v1', profileVersion: 'profile-v1', consentRevision: 1,
        createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 60_000).toISOString(), passages: [{
          sourceRef: { schemaVersion: 1, refId, sourceOwner: 'CATALOG', entityId: 'item.authentication', sectionLocator: 'item.summary',
            contentFingerprint: 'a'.repeat(64) },
          rights: { schemaVersion: 1, accessScope: 'PUBLIC', exportScope: 'APPROVED', releaseStage: 'CONTENT',
            fetchedAt: new Date(now - 1_000).toISOString(), expiresAt: new Date(now + 60_000).toISOString() },
          text: 'Authentication identifies an actor.',
        }] });
    };
    const staleTurnId = '00000000-0000-4000-8000-000000000052';
    const privateTurnId = '00000000-0000-4000-8000-000000000053';
    const currentTurnId = '00000000-0000-4000-8000-000000000054';
    const unfinishedTurnId = '00000000-0000-4000-8000-000000000055';
    const stalePacket = makePacket(staleTurnId, '00000000-0000-4000-8000-000000000062', '00000000-0000-4000-8000-000000000072');
    const privatePacket = makePacket(privateTurnId, '00000000-0000-4000-8000-000000000063', '00000000-0000-4000-8000-000000000073');
    privatePacket.passages[0]!.rights = { ...privatePacket.passages[0]!.rights, accessScope: 'ACTOR', exportScope: 'LOCAL_ONLY' };
    const currentPacket = makePacket(currentTurnId, '00000000-0000-4000-8000-000000000064', '00000000-0000-4000-8000-000000000074');
    if (scoped) {
      currentPacket.dataClass = 'OWNER_SCOPED_READ';
      stalePacket.dataClass = 'OWNER_SCOPED_READ';
    }
    const unfinishedPacket = makePacket(unfinishedTurnId, '00000000-0000-4000-8000-000000000065', '00000000-0000-4000-8000-000000000075');
    const priorTurn = (id: string, sequence: number, packet: ReturnType<typeof makePacket>, text: string) => ({
      id, ownerId: actor.userId, conversationId, sequence, input: { text: 'Explain authentication' },
      result: { answer: projectUnifiedDecision({ schemaVersion: 1, kind: 'ANSWER', text, sourceRefIds: [packet.passages[0]!.sourceRef.refId] }, packet), contextSummary: [] },
    });
    const priorTurns = [priorTurn(currentTurnId, 4, currentPacket, 'Current public detail.'),
      priorTurn(unfinishedTurnId, 3, unfinishedPacket, 'Unfinished assistant detail.'),
      priorTurn(privateTurnId, 2, privatePacket, 'Private roadmap detail.'), priorTurn(staleTurnId, 1, stalePacket, 'Stale source detail.')];
    const priorRuns = [currentPacket, privatePacket, stalePacket].map(packet => ({ id: packet.runId, ownerId: actor.userId,
      conversationId, turnId: packet.turnId, purpose: packet.purpose, status: 'COMPLETED', contextHash: packet.packetHash, goalHash: packet.goalHash,
      profileVersion: packet.profileVersion, termsVersion: packet.termsVersion, policyVersion: packet.policyVersion,
      consentRevision: packet.consentRevision, contextPacket: packet }));
    priorRuns.push({ id: unfinishedPacket.runId, ownerId: actor.userId, conversationId, turnId: unfinishedPacket.turnId,
      purpose: unfinishedPacket.purpose, status: 'RUNNING', contextHash: unfinishedPacket.packetHash, goalHash: unfinishedPacket.goalHash,
      profileVersion: unfinishedPacket.profileVersion, termsVersion: unfinishedPacket.termsVersion, policyVersion: unfinishedPacket.policyVersion,
      consentRevision: unfinishedPacket.consentRevision, contextPacket: unfinishedPacket });
    const { service } = fixture();
    if (scoped) vi.mocked(service.routeConsentFor).mockResolvedValue({ approvedRoutes: [
      { dataClasses: ['GENERAL', 'OWNER_SCOPED_READ'] },
    ] } as any);
    const run = { id: 'current-run', turnId: 'turn', ownerId: actor.userId, conversationId, status: 'QUEUED', revision: 1,
      writerGeneration: 1, deadlineAt: new Date(Date.now() + 60_000), profileVersion: 'profile-v1', termsVersion: 'terms-v1',
      policyVersion: 'unified-ai-v1', consentRevision: 1 };
    Object.assign(service.prisma, {
      aiUnifiedRun: {
        findUnique: vi.fn(async () => run),
        findMany: vi.fn(async () => priorRuns.map(prior => ({ ...prior, steps: historicalMainStep() }))),
        updateMany: vi.fn(async ({ data }) => { Object.assign(run, data); return { count: 1 }; }),
      },
      learningCompanionTurn: { findMany: vi.fn(async () => priorTurns) },
    });
    vi.spyOn(service, 'assertConversation').mockResolvedValue({} as any);
    vi.spyOn(service, 'buildContext').mockResolvedValue({ packet: currentPacket, bundle: { query: 'Why does that matter?', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' } });
    vi.spyOn(service, 'assertPacketCurrent').mockImplementation(async (_actor, raw) => {
      if ((raw as any).runId === stalePacket.runId) throw Object.assign(new Error('stale source'), { code: 'SOURCE_UNAVAILABLE' });
      return raw as any;
    });
    const infer = vi.spyOn(service, 'invoke').mockResolvedValue({ status: 'SETTLED', result: {
      schemaVersion: 1, kind: 'ANSWER', text: 'A fresh answer.', sourceRefIds: [],
    } } as any);

    const result = await service.runTurn({ turnId: 'turn', conversationId, ownerId: actor.userId, writerGeneration: 1 } as any,
      { id: 'turn', sequence: 4, input: { text: 'Why does that matter?' } } as any, new AbortController().signal);
    const content = infer.mock.calls[0]![4].messages[1]!.content as string;
    const workingTexts = JSON.parse(content).working.entries.map((entry: { text: string }) => entry.text);

    expect(result.status).toBe('COMPLETED');
    expect(workingTexts).toContain('Current public detail.');
    expect(workingTexts).not.toContain('Private roadmap detail.');
    expect(workingTexts).not.toContain('Stale source detail.');
    expect(workingTexts).not.toContain('Unfinished assistant detail.');
  });

  it('reuses scoped general follow-up context only while its preference snapshot remains current', async () => {
    const conversationId = '00000000-0000-4000-8000-000000000091';
    const priorTurnId = '00000000-0000-4000-8000-000000000095';
    const priorRunId = '00000000-0000-4000-8000-000000000096';
    const currentTurnId = '00000000-0000-4000-8000-000000000097';
    const currentRunId = '00000000-0000-4000-8000-000000000098';
    const now = Date.now();
    const preference = { id: '00000000-0000-4000-8000-000000000092', kind: 'AVAILABILITY', value: 25,
      revision: 2, expiresAt: new Date(now + 60_000), tombstonedAt: null, confirmedAt: new Date(now) };
    const preferenceConstraints = projectLearnerPreferenceConstraints([preference]);
    const priorQuery = 'I can study 25 minutes a day. Show two SQL examples for the query we discussed.';
    const priorAnswer = 'Query 1: SELECT id FROM users WHERE active = true; Query 2: SELECT COUNT(*) FROM orders. I will fit review into your confirmed 25 minutes.';
    const makePacket = (turnId: string, runId: string, dataClass: 'GENERAL' | 'OWNER_SCOPED_READ', constraints: string[]) => buildAiContextPacket({
      ownerId: actor.userId, conversationId, turnId, runId, purpose: 'MAIN', dataClass, goal: turnId === priorTurnId ? priorQuery : 'What did the second query do?',
      constraints, passages: [], policyVersion: 'policy-v1', termsVersion: 'terms-v1', profileVersion: 'profile-v1', consentRevision: 1,
      createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 60_000).toISOString(),
    });
    const priorPacket = makePacket(priorTurnId, priorRunId, 'OWNER_SCOPED_READ', preferenceConstraints);
    const prior = { id: priorTurnId, ownerId: actor.userId, conversationId, sequence: 1, input: { text: priorQuery },
      result: { answer: { groundingStatus: 'GENERAL', blocks: [{ text: priorAnswer, evidence: 'GENERAL', citationRefs: [] }] }, contextSummary: [] } };
    const priorRun = { id: priorRunId, ownerId: actor.userId, conversationId, turnId: priorTurnId, purpose: 'MAIN', status: 'COMPLETED',
      contextHash: priorPacket.packetHash, goalHash: priorPacket.goalHash, profileVersion: 'profile-v1', termsVersion: 'terms-v1',
      policyVersion: 'policy-v1', consentRevision: 1, contextPacket: priorPacket };

    const workingFor = async (activePreferences: typeof preference[], scopedRead: boolean, personalRead = false) => {
      const { service } = fixture();
      vi.mocked(service.routeConsentFor).mockResolvedValue({ approvedRoutes: scopedRead
        ? [{ dataClasses: ['GENERAL', 'OWNER_SCOPED_READ'] }]
        : [{ dataClasses: ['GENERAL'] }] } as any);
      const run = { id: currentRunId, turnId: currentTurnId, ownerId: actor.userId, conversationId, status: 'QUEUED', revision: 1,
        writerGeneration: 1, deadlineAt: new Date(Date.now() + 60_000), payloadExpiresAt: new Date(Date.now() + 60_000),
        profileVersion: 'profile-v1', termsVersion: 'terms-v1', policyVersion: 'policy-v1', consentRevision: 2 };
      Object.assign(service.prisma, {
        aiUnifiedRun: { findUnique: vi.fn(async () => run), findMany: vi.fn(async () => [{ ...priorRun, steps: historicalMainStep() }]),
          updateMany: vi.fn(async ({ data }) => { Object.assign(run, data); return { count: 1 }; }) },
        learningCompanionTurn: { findMany: vi.fn(async () => [{ ...prior, result: { ...prior.result,
          ...(personalRead ? { answerPurpose: 'PERSONAL_ROADMAP_READ' } : {}) } }]) },
        aiLearnerPreference: { findMany: vi.fn(async () => activePreferences) },
      });
      vi.spyOn(service, 'assertConversation').mockResolvedValue({} as any);
      vi.spyOn(service, 'buildContext').mockResolvedValue({ packet: makePacket(currentTurnId, currentRunId,
        scopedRead ? 'OWNER_SCOPED_READ' : 'GENERAL', scopedRead ? projectLearnerPreferenceConstraints(activePreferences) : []),
        bundle: { query: 'What did the second query do?', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' } });
      const infer = vi.spyOn(service, 'invoke').mockResolvedValue({ status: 'SETTLED', result: {
        schemaVersion: 1, kind: 'ANSWER', text: 'A fresh answer.', sourceRefIds: [],
      } } as any);
      await service.runTurn({ turnId: currentTurnId, conversationId, ownerId: actor.userId, writerGeneration: 1 } as any,
        { id: currentTurnId, sequence: 2, input: { text: 'What did the second query do?' } } as any, new AbortController().signal);
      const content = infer.mock.calls[0]![4].messages[1]!.content as string;
      return JSON.parse(content).working.entries as Array<{ role: string; text: string }>;
    };

    const current = await workingFor([preference], true);
    expect(current).toEqual(expect.arrayContaining([
      expect.objectContaining({ role: 'user', text: priorQuery }),
      expect.objectContaining({ role: 'assistant', text: priorAnswer }),
    ]));

    const changed = await workingFor([{ ...preference, value: 30, revision: 3 }], true);
    expect(changed).not.toEqual(expect.arrayContaining([expect.objectContaining({ role: 'user', text: priorQuery })]));
    expect(changed).not.toEqual(expect.arrayContaining([expect.objectContaining({ role: 'assistant', text: priorAnswer })]));

    const forgotten = await workingFor([], true);
    expect(forgotten).not.toEqual(expect.arrayContaining([expect.objectContaining({ role: 'user', text: priorQuery })]));
    expect(forgotten).not.toEqual(expect.arrayContaining([expect.objectContaining({ role: 'assistant', text: priorAnswer })]));
    expect(await workingFor([], true, true)).not.toContainEqual(expect.objectContaining({ text: priorQuery }));
  });

  it('drops scoped-derived GENERAL history after route downgrade while preserving unscoped GENERAL history', async () => {
    const conversationId = '00000000-0000-4000-8000-000000000093';
    const currentTurnId = '00000000-0000-4000-8000-000000000099';
    const currentRunId = '00000000-0000-4000-8000-0000000000a0';
    const unscopedTurnId = '00000000-0000-4000-8000-0000000000a1';
    const unscopedRunId = '00000000-0000-4000-8000-0000000000a2';
    const scopedTurnId = '00000000-0000-4000-8000-0000000000a3';
    const scopedRunId = '00000000-0000-4000-8000-0000000000a4';
    const now = Date.now();
    const preference = { id: '00000000-0000-4000-8000-000000000094', kind: 'AVAILABILITY', value: 25,
      revision: 2, expiresAt: new Date(now + 60_000), tombstonedAt: null, confirmedAt: new Date(now) };
    const constraints = projectLearnerPreferenceConstraints([preference]);
    const makePacket = (turnId: string, runId: string, dataClass: 'GENERAL' | 'OWNER_SCOPED_READ', packetConstraints: string[], withPublicSource = false) => buildAiContextPacket({
      ownerId: actor.userId, conversationId, turnId, runId, purpose: 'MAIN', dataClass, goal: 'Earlier question',
      constraints: packetConstraints, passages: withPublicSource ? [{
        sourceRef: { schemaVersion: 1, refId: '00000000-0000-4000-8000-0000000000a5', sourceOwner: 'CATALOG',
          entityId: 'sql-joins', sectionLocator: 'item.summary', contentFingerprint: 'a'.repeat(64) },
        rights: { schemaVersion: 1, accessScope: 'PUBLIC', exportScope: 'APPROVED', releaseStage: 'CONTENT',
          fetchedAt: new Date(now - 1_000).toISOString(), expiresAt: new Date(now + 60_000).toISOString() },
        text: 'SQL JOIN combines related rows.',
      }] : [], policyVersion: 'policy-v1', termsVersion: 'terms-v1', profileVersion: 'profile-v1', consentRevision: 1,
      createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 60_000).toISOString(),
    });
    const unscopedPacket = makePacket(unscopedTurnId, unscopedRunId, 'GENERAL', []);
    const scopedPacket = makePacket(scopedTurnId, scopedRunId, 'OWNER_SCOPED_READ', constraints, true);
    const turn = (id: string, sequence: number, packet: ReturnType<typeof makePacket>, text: string) => ({ id, ownerId: actor.userId,
      conversationId, sequence, input: { text: `Question ${sequence}` },
      result: { answer: id === scopedTurnId
        ? { groundingStatus: 'GROUNDED', blocks: [
          { text: 'A source-backed public explanation.', evidence: 'GROUNDED', citationRefs: [packet.passages[0]!.sourceRef.refId] },
          { text, evidence: 'GENERAL', citationRefs: [] },
        ] }
        : { groundingStatus: 'GENERAL', blocks: [{ text, evidence: 'GENERAL', citationRefs: [] }] }, contextSummary: [] } });
    const priorTurns = [turn(scopedTurnId, 2, scopedPacket, 'Scoped preference detail: 25 minutes.'),
      turn(unscopedTurnId, 1, unscopedPacket, 'Public general explanation.')];
    const priorRuns = [
      { id: unscopedPacket.runId, ownerId: actor.userId, conversationId, turnId: unscopedPacket.turnId, purpose: 'MAIN', status: 'COMPLETED',
        contextHash: unscopedPacket.packetHash, goalHash: unscopedPacket.goalHash,
        profileVersion: unscopedPacket.profileVersion, termsVersion: unscopedPacket.termsVersion, policyVersion: unscopedPacket.policyVersion,
        consentRevision: unscopedPacket.consentRevision, contextPacket: unscopedPacket },
      { id: scopedPacket.runId, ownerId: actor.userId, conversationId, turnId: scopedPacket.turnId, purpose: 'MAIN', status: 'COMPLETED',
        contextHash: scopedPacket.packetHash, goalHash: scopedPacket.goalHash,
        profileVersion: scopedPacket.profileVersion, termsVersion: scopedPacket.termsVersion, policyVersion: scopedPacket.policyVersion,
        consentRevision: scopedPacket.consentRevision, contextPacket: scopedPacket },
    ];
    const { service } = fixture();
    vi.spyOn(service, 'assertConversation').mockResolvedValue({} as any);
    const run = { id: currentRunId, turnId: currentTurnId, ownerId: actor.userId, conversationId, status: 'QUEUED', revision: 1,
      writerGeneration: 1, deadlineAt: new Date(Date.now() + 60_000), payloadExpiresAt: new Date(Date.now() + 60_000),
      profileVersion: 'profile-v1', termsVersion: 'terms-v1', policyVersion: 'policy-v1', consentRevision: 1 };
    Object.assign(service.prisma, {
      aiUnifiedRun: { findUnique: vi.fn(async () => run), findMany: vi.fn(async () => priorRuns.map(prior => ({ ...prior, steps: historicalMainStep() }))),
        updateMany: vi.fn(async ({ data }) => { Object.assign(run, data); return { count: 1 }; }) },
      learningCompanionTurn: { findMany: vi.fn(async () => priorTurns) },
      aiLearnerPreference: { findMany: vi.fn(async () => [preference]) },
    });
    vi.spyOn(service, 'buildContext').mockResolvedValue({ packet: makePacket(currentTurnId, currentRunId, 'GENERAL', []),
      bundle: { query: 'Follow up', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' } });
    const infer = vi.spyOn(service, 'invoke').mockResolvedValue({ status: 'SETTLED', result: {
      schemaVersion: 1, kind: 'ANSWER', text: 'A fresh answer.', sourceRefIds: [],
    } } as any);

    await service.runTurn({ turnId: currentTurnId, conversationId, ownerId: actor.userId, writerGeneration: 1 } as any,
      { id: currentTurnId, sequence: 3, input: { text: 'Follow up' } } as any, new AbortController().signal);
    const content = infer.mock.calls[0]![4].messages[1]!.content as string;
    const workingTexts = JSON.parse(content).working.entries.map((entry: { text: string }) => entry.text);

    expect(workingTexts).toContain('Public general explanation.');
    expect(workingTexts).not.toContain('Scoped preference detail: 25 minutes.');
    expect(workingTexts).not.toContain('Question 2');
  });

  it.each(['CURRENT', 'EXPIRED', 'RIGHTS_REVOKED'] as const)(
    'revalidates external GENERAL history before reusing it (%s) while preserving source-free GENERAL history', async status => {
      const conversationId = '00000000-0000-4000-8000-0000000000b1';
      const externalTurnId = '00000000-0000-4000-8000-0000000000b2';
      const generalTurnId = '00000000-0000-4000-8000-0000000000b3';
      const currentTurnId = '00000000-0000-4000-8000-0000000000b4';
      const currentRunId = '00000000-0000-4000-8000-0000000000b5';
      const now = Date.now();
      const createdAt = new Date(status === 'EXPIRED' ? now - 150_000 : now).toISOString();
      const sourceFetchedAt = new Date(status === 'EXPIRED' ? now - 180_000 : now - 5_000).toISOString();
      const sourceExpiry = new Date(status === 'EXPIRED' ? now - 60_000 : now + 60_000).toISOString();
      const makeRun = (turnId: string, packet: ReturnType<typeof buildAiContextPacket>) => ({
        id: packet.runId, ownerId: actor.userId, conversationId, turnId, purpose: 'MAIN', status: 'COMPLETED',
        contextHash: packet.packetHash, goalHash: packet.goalHash, profileVersion: packet.profileVersion,
        termsVersion: packet.termsVersion, policyVersion: packet.policyVersion, consentRevision: packet.consentRevision,
        contextPacket: packet, steps: historicalMainStep(),
      });
      const externalPacket = buildAiContextPacket({
        ownerId: actor.userId, conversationId, turnId: externalTurnId, runId: '00000000-0000-4000-8000-0000000000b6',
        purpose: 'MAIN', goal: 'Explain PostgreSQL SELECT', passages: [{
          sourceRef: { schemaVersion: 2, refId: 'ext.pg.history', sourceOwner: 'EXTERNAL', entityId: 'postgresql-docs',
            sectionLocator: 'ext.select', contentFingerprint: 'a'.repeat(64), publisherKey: 'postgresql-docs',
            rightsRef: 'POSTGRESQL_DOC_LICENSE', normalizedUrl: 'https://www.postgresql.org/docs/current/sql-select.html',
            fetchedAt: sourceFetchedAt, expiresAt: sourceExpiry },
          rights: { schemaVersion: 1, accessScope: 'PUBLIC', exportScope: 'APPROVED', releaseStage: 'CONTENT',
            fetchedAt: sourceFetchedAt, expiresAt: sourceExpiry },
          text: 'PostgreSQL SELECT retrieves rows from a query.',
        }], policyVersion: 'policy-v1', termsVersion: 'terms-v1', profileVersion: 'profile-v1', consentRevision: 1,
        createdAt, expiresAt: new Date(status === 'EXPIRED' ? now - 90_000 : now + 60_000).toISOString(),
      });
      const generalPacket = buildAiContextPacket({ ownerId: actor.userId, conversationId, turnId: generalTurnId,
        runId: '00000000-0000-4000-8000-0000000000b7', purpose: 'MAIN', goal: 'Explain a general concept', passages: [],
        policyVersion: 'policy-v1', termsVersion: 'terms-v1', profileVersion: 'profile-v1', consentRevision: 1,
        createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 60_000).toISOString() });
      const externalTurn = { id: externalTurnId, ownerId: actor.userId, conversationId, sequence: 1,
        input: { text: 'Explain PostgreSQL SELECT.' },
        result: { answer: { groundingStatus: 'GENERAL', blocks: [{ text: 'EXTERNAL_DERIVED_SELECT_EXPLANATION', evidence: 'GENERAL', citationRefs: [] }] }, contextSummary: [] } };
      const generalTurn = { id: generalTurnId, ownerId: actor.userId, conversationId, sequence: 2,
        input: { text: 'Explain what a variable is.' },
        result: { answer: { groundingStatus: 'GENERAL', blocks: [{ text: 'SOURCE_FREE_VARIABLE_EXPLANATION', evidence: 'GENERAL', citationRefs: [] }] }, contextSummary: [] } };
      const { service } = fixture();
      const currentRun = { id: currentRunId, turnId: currentTurnId, ownerId: actor.userId, conversationId, status: 'QUEUED', purpose: 'MAIN',
        revision: 1, writerGeneration: 1, deadlineAt: new Date(now + 60_000), payloadExpiresAt: new Date(now + 60_000),
        profileVersion: 'profile-v1', termsVersion: 'terms-v1', policyVersion: 'policy-v1', consentRevision: 2 };
      Object.assign(service.prisma, {
        aiUnifiedRun: { findUnique: vi.fn(async () => currentRun),
          findMany: vi.fn(async () => [makeRun(externalTurnId, externalPacket), makeRun(generalTurnId, generalPacket)]),
          updateMany: vi.fn(async ({ data }) => { Object.assign(currentRun, data); return { count: 1 }; }) },
        learningCompanionTurn: { findMany: vi.fn(async () => [generalTurn, externalTurn]) },
      });
      vi.spyOn(service, 'assertConversation').mockResolvedValue({} as any);
      const currentPacket = buildAiContextPacket({ ownerId: actor.userId, conversationId, turnId: currentTurnId,
        runId: currentRunId, purpose: 'MAIN', goal: 'Continue', passages: [], policyVersion: 'policy-v1',
        termsVersion: 'terms-v1', profileVersion: 'profile-v1', consentRevision: 2,
        createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 60_000).toISOString() });
      vi.spyOn(service, 'buildContext').mockResolvedValue({ packet: currentPacket,
        bundle: { query: 'Continue', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' } });
      const infer = vi.spyOn(service, 'invoke').mockResolvedValue({ status: 'SETTLED', result: {
        schemaVersion: 1, kind: 'ANSWER', text: 'A fresh answer.', sourceRefIds: [],
      } } as any);
      const publisher = APPROVED_PUBLISHERS.find(entry => entry.publisherKey === 'postgresql-docs')!;
      const allowProviderExport = publisher.allowProviderExport;
      try {
        if (status === 'RIGHTS_REVOKED') Object.assign(publisher, { allowProviderExport: false });
        await service.runTurn({ turnId: currentTurnId, conversationId, ownerId: actor.userId, writerGeneration: 1 } as any,
          { id: currentTurnId, sequence: 3, input: { text: 'Continue' } } as any, new AbortController().signal);
      } finally {
        Object.assign(publisher, { allowProviderExport });
      }

      const workingTexts = JSON.parse(infer.mock.calls[0]![4].messages[1]!.content as string).working.entries
        .map((entry: { text: string }) => entry.text);
      expect(workingTexts).toContain('SOURCE_FREE_VARIABLE_EXPLANATION');
      expect(workingTexts).toContain('Explain what a variable is.');
      if (status === 'CURRENT') {
        expect(workingTexts).toContain('EXTERNAL_DERIVED_SELECT_EXPLANATION');
        // Only the follow-up is in the later history page; the original external turn has fallen out.
        const priorWire = JSON.parse(infer.mock.calls[0]![4].messages[1]!.content as string);
        const persistedFollowup = { ...currentRun, steps: historicalMainStep(priorWire.working) };
        const nextTurnId = '00000000-0000-4000-8000-0000000000b8';
        const nextRunId = '00000000-0000-4000-8000-0000000000b9';
        Object.assign(currentRun, { id: nextRunId, turnId: nextTurnId, status: 'QUEUED' });
        const legacyTurnId = '00000000-0000-4000-8000-0000000000ba';
        const legacyPacket = buildAiContextPacket({ ...generalPacket, turnId: legacyTurnId, passages: [] });
        const legacy = { ...makeRun(legacyTurnId, legacyPacket), steps: historicalMainStep({ entries: [{
          turnId: externalTurnId, role: 'assistant', text: 'EXTERNAL_DERIVED_SELECT_EXPLANATION',
        }] }) };
        vi.mocked(service.prisma.aiUnifiedRun.findMany).mockResolvedValue([persistedFollowup, legacy] as any);
        vi.mocked(service.prisma.learningCompanionTurn.findMany).mockResolvedValue([{ ...generalTurn,
          id: currentTurnId, sequence: 3, input: { text: 'Summarize that explanation.' },
          result: { answer: { groundingStatus: 'GENERAL', blocks: [{ text: 'A fresh answer.', evidence: 'GENERAL', citationRefs: [] }] } },
        }, { ...generalTurn, id: legacyTurnId, sequence: 2, result: { answer: {
          groundingStatus: 'GENERAL', blocks: [{ text: 'Legacy paraphrase.', evidence: 'GENERAL', citationRefs: [] }] } } }] as any);
        vi.mocked(service.buildContext).mockResolvedValue({ packet: buildAiContextPacket({ ...currentPacket,
          runId: nextRunId, turnId: nextTurnId, passages: [] }),
          bundle: { query: 'Continue', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' } });
        try {
          Object.assign(publisher, { allowProviderExport: false });
          await service.runTurn({ turnId: nextTurnId, conversationId, ownerId: actor.userId, writerGeneration: 1 } as any,
            { id: nextTurnId, sequence: 4, input: { text: 'Continue' } } as any, new AbortController().signal);
        } finally {
          Object.assign(publisher, { allowProviderExport });
        }
        const followupInput = JSON.parse(infer.mock.calls[1]![4].messages[1]!.content as string);
        expect(followupInput.working.entries).not.toContainEqual(expect.objectContaining({ text: 'A fresh answer.' }));
        expect(followupInput.working.entries).not.toContainEqual(expect.objectContaining({ text: 'Legacy paraphrase.' }));
      } else {
        expect(workingTexts).not.toContain('EXTERNAL_DERIVED_SELECT_EXPLANATION');
      }
    });

  it.each(['AVAILABLE', 'REVOKED', 'UNAVAILABLE', 'SCOPED'] as const)('threads only current selected results into runTurn (%s)', async (artifactStatus) => {
    const conversationId = '00000000-0000-4000-8000-000000000081';
    const planId = '00000000-0000-4000-8000-000000000082';
    const artifactId = '00000000-0000-4000-8000-000000000083';
    const sessionId = '00000000-0000-4000-8000-000000000088';
    const now = Date.now();
    const packet = buildAiContextPacket({
      ownerId: actor.userId, conversationId, turnId: '00000000-0000-4000-8000-000000000084',
      runId: '00000000-0000-4000-8000-000000000085', purpose: 'MAIN', goal: 'Sửa tiếp lộ trình vừa tạo',
      constraints: [],
      policyVersion: 'unified-ai-v1', termsVersion: 'terms-v1', profileVersion: 'profile-v1', consentRevision: 1,
      createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 60_000).toISOString(), passages: [],
    });
    const { service } = fixture();
    service.attachDelegation({
      delegate: vi.fn(),
      readArtifact: vi.fn(async () => {
        if (artifactStatus === 'UNAVAILABLE') throw new Error('source unavailable');
        return { id: artifactId, conversationId, revision: 2, status: artifactStatus === 'SCOPED' ? 'AVAILABLE' : artifactStatus };
      }),
      readSession: vi.fn(async () => ({ id: sessionId, conversationId, revision: 4,
        status: ['AVAILABLE', 'SCOPED'].includes(artifactStatus) ? 'COMPLETED' : 'REVOKED', stage: 'SUMMARY', summary: 'Practice JOIN again.' })),
    } as any);
    const run = {
      id: packet.runId, turnId: packet.turnId, ownerId: actor.userId, conversationId, status: 'QUEUED', revision: 1,
      writerGeneration: 1, deadlineAt: new Date(now + 60_000), payloadExpiresAt: new Date(now + 120_000),
    };
    const conversationUpdates: any[] = [];
    Object.assign(service.prisma, {
      learningCompanionConversation: {
        findUnique: vi.fn(async () => ({ id: conversationId, ownerId: actor.userId, workingState: null })),
        updateMany: vi.fn(async (args) => { conversationUpdates.push(args); return { count: 1 }; }),
      },
      aiLearnerPreference: {
        findMany: vi.fn(async () => [
          { id: '00000000-0000-4000-8000-000000000086', kind: 'AVAILABILITY', value: 20, revision: 1,
            expiresAt: new Date(now + 86_400_000), tombstonedAt: null },
        ]),
      },
      aiUnifiedArtifact: {
        findFirst: vi.fn(async () => ({
          id: artifactId, revision: 2, resultHash: 'b'.repeat(64),
          payload: { title: 'SQL Analysis', summary: 'Compare JOIN and subquery' },
          sourceRefs: [{ refId: '00000000-0000-4000-8000-000000000087', sourceOwner: 'CATALOG', entityId: 'sql' }],
        })),
      },
      aiStudySession: { findFirst: vi.fn(async () => ({ id: sessionId, status: 'COMPLETED', stage: 'SUMMARY', revision: 4,
        sourcePacketHash: 'a'.repeat(64), summary: 'Practice JOIN again.' })) },
      aiUnifiedRun: {
        findUnique: vi.fn(async () => run),
        updateMany: vi.fn(async ({ data }) => { Object.assign(run, data); return { count: 1 }; }),
      },
      learningCompanionTurn: { findMany: vi.fn(async () => []) },
    });
    vi.spyOn(service, 'assertConversation').mockResolvedValue({} as any);
    (service.grounding as any).retrieveCompanionKnowledgeWithDiagnostics = vi.fn(async () => ({ bundle: {
      query: 'SQL', retrievalReason: 'MATCH', relatedResources: [], passages: [{
        refId: 'artifact-current-sql', target: { kind: 'ITEM', itemId: 'sql' }, locator: 'item.summary', text: 'SQL JOIN practice',
        contentHash: 'a'.repeat(64), retrievedAt: new Date(now).toISOString(), access: 'PUBLIC', providerUseEligible: true,
      }],
    } }));
    if (artifactStatus === 'SCOPED') vi.mocked(service.routeConsentFor).mockResolvedValue({
      approvedRoutes: [{ dataClasses: ['GENERAL', 'OWNER_SCOPED_READ'] }],
    } as any);
    const buildSpy = vi.spyOn(service, 'buildContext').mockResolvedValue({
      packet,
      bundle: { query: 'Sửa tiếp lộ trình vừa tạo', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' },
      ownerActionTarget: { planId, expectedRevision: 5 },
    });
    vi.spyOn(service, 'assertPacketCurrent').mockResolvedValue(packet);
    const infer = vi.spyOn(service, 'invoke').mockResolvedValue({
      status: 'SETTLED',
      result: { schemaVersion: 1, kind: 'PREPARE', intent: { kind: 'ROADMAP_ITEM_ACTION', operation: 'ITEM_UPDATE', summary: 'Update SQL item context' } },
    } as any);

    const outcome = await service.runTurn(
      { turnId: packet.turnId, conversationId, ownerId: actor.userId, writerGeneration: 1 } as any,
      { id: packet.turnId, sequence: 2, input: { text: 'Sửa tiếp lộ trình vừa tạo', selectedArtifactId: artifactId, selectedSessionId: sessionId } } as any,
      new AbortController().signal,
    );

    expect(buildSpy.mock.calls[0]?.[5]?.constraints ?? []).toEqual(artifactStatus === 'SCOPED'
      ? ['Thời lượng học mỗi ngày đã xác nhận: 20 phút/ngày'] : []);
    expect(buildSpy.mock.calls[0]?.[5]?.dataClass).toBe(artifactStatus === 'SCOPED' ? 'OWNER_SCOPED_READ' : undefined);
    const userPayload = JSON.parse(infer.mock.calls[0]![4].messages[1]!.content);
    expect(userPayload.working.activeOwnerTarget).toEqual({ kind: 'MY_ROADMAP' });
    expect(JSON.stringify(userPayload)).not.toContain(planId);
    expect(JSON.stringify(userPayload)).not.toContain(actor.userId);
    expect(JSON.stringify(userPayload)).not.toContain('20 phút/ngày');
    if (['AVAILABLE', 'SCOPED'].includes(artifactStatus)) {
      expect(outcome.bundle?.passages.some(p => p.refId === 'artifact-current-sql')).toBe(true);
      expect(userPayload.working.selectedArtifactSummary).toMatchObject({ id: artifactId, title: 'SQL Analysis' });
      expect(userPayload.working.selectedSessionSummary).toMatchObject({ id: sessionId, summary: 'Practice JOIN again.' });
    } else {
      expect(userPayload.working.selectedArtifactSummary).toBeUndefined();
      expect(userPayload.working.selectedSessionSummary).toBeUndefined();
      expect(conversationUpdates[0].data.workingState.selectedArtifactRef).toBeUndefined();
    }
    expect(outcome.answer?.actionDecision).toEqual({
      kind: 'PREPARE_ITEM_EDIT',
      operation: 'ITEM_UPDATE',
      summary: 'Update SQL item context',
      target: { kind: 'MY_ROADMAP', planId, expectedRevision: 5 },
    });
    expect(conversationUpdates).toHaveLength(1);
    expect(conversationUpdates[0].data.workingState.activeOwnerTarget).toMatchObject({ planId, observedRevision: 5 });
  });

  it('executes serial READ for public Catalog knowledge, denies private export, rejects unapproved external URLs, and freezes Analyst packet before DELEGATE', async () => {
    const approvedExternal = await acquireApprovedExternalEvidence({ query: 'PostgreSQL JOIN',
      urls: ['https://www.postgresql.org/docs/current/queries-table-expressions.html'], signal: new AbortController().signal,
      runExpiresAt: new Date(Date.now() + 60_000), deps: { fetchUrl: async () => Object.assign(
        Readable.from(['<html><head><title>PostgreSQL JOIN</title></head><body><main><p>LEFT JOIN retains unmatched left rows.</p></main></body></html>']),
        { statusCode: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }) as any } });
    const originalAcquire = externalAcquisition.acquireApprovedExternalEvidence;
    vi.spyOn(externalAcquisition, 'acquireApprovedExternalEvidence').mockImplementation(params =>
      params.urls ? originalAcquire(params) : Promise.resolve(approvedExternal));
    const conversationId = '00000000-0000-4000-8000-000000000091';
    const turnId = '00000000-0000-4000-8000-000000000092';
    const runId = '00000000-0000-4000-8000-000000000093';
    const now = Date.now();
    const emptyPacket = buildAiContextPacket({
      ownerId: actor.userId, conversationId, turnId, runId,
      purpose: 'MAIN', goal: 'Phân tích SQL JOIN và nguồn docs', policyVersion: 'unified-ai-v1',
      termsVersion: 'terms-v1', profileVersion: 'profile-v1', consentRevision: 1,
      createdAt: new Date(now).toISOString(), expiresAt: new Date(now + 60_000).toISOString(), passages: [],
    });
    const retrievedPassage = {
      refId: '00000000-0000-4000-8000-000000000094',
      target: { kind: 'ITEM' as const, itemId: 'sql' },
      locator: 'coreIdea:join',
      text: 'JOIN combines rows from tables using related columns.',
      contentHash: serviceBodyHash('join-core'),
      retrievedAt: new Date(now - 1_000).toISOString(),
      access: 'PUBLIC' as const,
      providerUseEligible: true as const,
    };
    const delegateMock = vi.fn(async (_a: any, delegateRun: any, _d: any, frozenPacket: any) => {
      expect(delegateRun.contextHash).toBe(frozenPacket.packetHash);
      expect(frozenPacket.passages.some((p: any) => p.sourceRef.refId === retrievedPassage.refId)).toBe(true);
      expect(analystPassages(frozenPacket)).toHaveLength(4);
      expect(analystPassages(frozenPacket).some(p => p.sourceRef.sourceOwner === 'EXTERNAL')).toBe(true);
      return { text: 'Đang phân tích sâu.', taskId: '00000000-0000-4000-8000-000000000095' };
    });
    const { service } = fixture();
    service.attachDelegation({ delegate: delegateMock });
    (service.grounding as any).retrieveCompanionKnowledgeWithDiagnostics = vi.fn(async () => ({
      bundle: { query: 'SQL JOIN', passages: [retrievedPassage,
        { ...retrievedPassage, refId: '00000000-0000-4000-8000-000000000096', locator: 'coreIdea:inner', text: 'INNER JOIN retains matching rows.' },
        { ...retrievedPassage, refId: '00000000-0000-4000-8000-000000000097', locator: 'coreIdea:left', text: 'LEFT JOIN retains unmatched left rows.' },
      ], relatedResources: [], relatedLearning: [], retrievalReason: 'MATCH' as const },
      diagnostics: { candidateCount: 3, hydratedCount: 3, rightsEligibleCount: 3, packedCount: 3, currentlyValidCount: 3, omissions: [] },
    }));
    const run: any = {
      id: runId, turnId, ownerId: actor.userId, conversationId, status: 'QUEUED', revision: 1,
      writerGeneration: 1, deadlineAt: new Date(now + 60_000), payloadExpiresAt: new Date(now + 120_000),
      contextHash: emptyPacket.packetHash, contextPacket: emptyPacket,
    };
    Object.assign(service.prisma, {
      aiUnifiedRun: {
        findUnique: vi.fn(async () => run),
        updateMany: vi.fn(async ({ data }) => { Object.assign(run, data); return { count: 1 }; }),
      },
      learningCompanionTurn: { findMany: vi.fn(async () => []) },
    });
    vi.spyOn(service, 'assertConversation').mockResolvedValue({} as any);
    vi.spyOn(service, 'buildContext').mockResolvedValue({
      packet: emptyPacket,
      bundle: { query: 'SQL JOIN', passages: [], relatedResources: [], retrievalReason: 'NO_MATCH' },
    });
    vi.spyOn(service, 'assertPacketCurrent').mockImplementation(async (_a, pkt) => pkt as any);
    const infer = vi.spyOn(service, 'invoke')
      .mockResolvedValueOnce({
        status: 'SETTLED',
        result: {
          schemaVersion: 1, kind: 'READ',
          calls: [
            { name: 'search_owned_roadmaps', args: { limit: 5, status: 'ACTIVE' } },
            { name: 'read_approved_external', args: { urls: ['https://unapproved.example.com/post'] } },
          ],
        },
      } as any)
      .mockResolvedValueOnce({
        status: 'SETTLED',
        result: { schemaVersion: 1, kind: 'READ', calls: [{ name: 'search_public_knowledge', args: { query: 'SQL JOIN', limit: 3 } }] },
      } as any)
      .mockResolvedValueOnce({
        status: 'SETTLED',
        result: { schemaVersion: 1, kind: 'DELEGATE', childKind: 'KNOWLEDGE_ANALYST', goal: 'Compare SQL JOIN types' },
      } as any);

    const outcome = await service.runTurn(
      { turnId, conversationId, ownerId: actor.userId, writerGeneration: 1 } as any,
      { id: turnId, sequence: 1, input: { text: 'Phân tích SQL JOIN cùng tài liệu PostgreSQL chính thức và https://unapproved.example.com/post' } } as any,
      new AbortController().signal,
    );

    expect(outcome.status).toBe('COMPLETED');
    expect(delegateMock).toHaveBeenCalledOnce();
    const step2Payload = JSON.parse(infer.mock.calls[1]![4].messages[1]!.content);
    expect(step2Payload.observations).toEqual([
      { capability: 'search_owned_roadmaps', status: 'DENIED', reason: 'PRIVATE_EXPORT_REQUIRED' },
      expect.objectContaining({
        capability: 'read_approved_external', status: 'NO_MATCH', reason: 'UNSUPPORTED_PUBLISHER',
        unsupportedUrls: ['https://unapproved.example.com/post'],
      }),
    ]);
  });

  it('acquires bounded approved external HTML into AiContextPassageV2 readable by Knowledge Analyst', async () => {
    const ext = await acquireApprovedExternalEvidence({
      query: 'postgresql join',
      urls: ['https://www.postgresql.org/docs/current/queries-table-expressions.html'],
      signal: new AbortController().signal,
      runExpiresAt: new Date(Date.now() + 300_000),
      deps: {
        fetchUrl: async () => {
          const stream = Readable.from(['<html><head><title>PostgreSQL Joins</title></head><body><main><p>A JOIN combines columns from two tables.</p></main></body></html>']);
          return Object.assign(stream, { statusCode: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }) as any;
        },
      },
    });
    expect(ext.passages).toHaveLength(1);
    expect(ext.passages[0]!.sourceRef.sourceOwner).toBe('EXTERNAL');
    expect(ext.passages[0]!.sourceRef.publisherKey).toBe('postgresql-docs');
    expect(ext.passages[0]!.sourceRef.refId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const pkt = buildAiContextPacket({
      ownerId: 'learner-1', conversationId: '00000000-0000-4000-8000-000000000096',
      turnId: '00000000-0000-4000-8000-000000000097', runId: '00000000-0000-4000-8000-000000000098',
      purpose: 'ANALYSIS', goal: 'Compare JOIN', policyVersion: 'p1', termsVersion: 't1', profileVersion: 'pr1', consentRevision: 1,
      createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 120_000).toISOString(),
      passages: ext.passages,
    });
    expect(analystPassages(pkt)).toHaveLength(1);
    const projectedExt = projectUnifiedDecision({
      schemaVersion: 1,
      kind: 'ANSWER',
      text: 'EXPLAIN ANALYZE thực thi truy vấn và đo thời gian thực tế.',
      sourceRefIds: [ext.passages[0]!.sourceRef.refId],
    }, pkt);
    expect(projectedExt.blocks[0]!.text).toContain('https://www.postgresql.org/docs/current/queries-table-expressions.html');
    expect(projectedExt.blocks[0]!.citationRefs).toEqual([]);
    const earlierBase = buildAiContextPacket({
      ownerId: 'learner-1', conversationId: '00000000-0000-4000-8000-000000000096',
      turnId: '00000000-0000-4000-8000-000000000097', runId: '00000000-0000-4000-8000-000000000098',
      purpose: 'MAIN', goal: 'Compare JOIN', policyVersion: 'p1', termsVersion: 't1', profileVersion: 'pr1', consentRevision: 1,
      createdAt: new Date(Date.now() - 60_000).toISOString(), expiresAt: new Date(Date.now() + 120_000).toISOString(),
      passages: [],
    });
    const rebuilt = rebuildPacketWithPassages(earlierBase, ext.passages);
    expect(rebuilt.passages).toHaveLength(1);
    expect(Date.parse(rebuilt.createdAt)).toBeGreaterThanOrEqual(Date.parse(ext.passages[0]!.rights.fetchedAt));
    const packedBase = buildAiContextPacket({ ...earlierBase, passages: Array.from({ length: 12 }, (_, index) => ({
      sourceRef: { schemaVersion: 1, refId: `internal-${index}`, sourceOwner: 'CATALOG', entityId: 'sql',
        sectionLocator: `coreIdea:${index}`, contentFingerprint: 'a'.repeat(64) },
      rights: { schemaVersion: 1, accessScope: 'PUBLIC', exportScope: 'APPROVED', releaseStage: 'CONTENT',
        fetchedAt: earlierBase.createdAt, expiresAt: earlierBase.expiresAt }, text: 'SQL JOIN grain. '.repeat(120),
    })) } as any);
    const mixed = rebuildPacketWithPassages(packedBase, ext.passages.map(p => ({ ...p, text: 'PostgreSQL LEFT JOIN. '.repeat(110) })), true);
    expect(analystPassages(mixed).some(p => p.sourceRef.sourceOwner === 'EXTERNAL')).toBe(true);
    expect(analystPassages(mixed).some(p => p.sourceRef.sourceOwner === 'CATALOG')).toBe(true);
    const externalFirst = { ...packedBase, passages: [...ext.passages.map(p => ({ ...p, text: 'PostgreSQL LEFT JOIN. '.repeat(110) })), ...packedBase.passages] };
    const balanced = rebuildPacketWithPassages(externalFirst, [], true);
    expect(balanced.passages[0]?.sourceRef.sourceOwner).toBe('CATALOG');
    expect(balanced.passages[1]?.sourceRef.sourceOwner).toBe('EXTERNAL');
  });
});
