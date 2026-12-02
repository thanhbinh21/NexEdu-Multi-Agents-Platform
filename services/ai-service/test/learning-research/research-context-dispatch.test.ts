import { describe, expect, it, vi } from 'vitest';
import { AiCapabilityService } from '../../src/capabilities/ai-capability.service.js';
import { buildResearchContext } from '../../src/learning-research/research-context.js';
import { researchContextAdditionalText } from '../../src/integrations/learning/research-context-validation.js';
import { PUBLISHER_INDEX_POLICY_VERSION } from '../../src/learning-research/publisher-manifest.js';

describe('delegated context before physical dispatch', () => {
  it.each(['expired', 'revoked', 'changed', 'unavailable', 'valid'])('checks %s owner state again after admission before the marker transaction', async (mode) => {
    let clock = Date.now();
    const id = '11111111-1111-4111-8111-111111111111';
    const source = { ref: { kind: 'MY_ROADMAP', id }, readable: true, providerDisposition: 'ELIGIBLE',
      freshness: { roadmapRevision: 4, contentHash: 'a'.repeat(64) }, title: 'Backend', scope: 'HTTP APIs' };
    const packet = buildResearchContext({ ownerId: 'actor', conversationId: id, originTurnId: id, originRequestId: id,
      originRevision: 1, decisionOrdinal: 0, traceId: 'trace' }, {
      kind: 'DELEGATE_RESEARCH', capability: 'research.advisor', capabilityVersion: 1,
      goal: 'Compare backend architectures', deliverable: 'TECH_RESEARCH_REPORT', language: 'vi', focusQuestions: [],
      contextRefIds: [`ctx-my_roadmap-${id}`],
    }, { observedCandidates: [{ id: `ctx-my_roadmap-${id}`, type: 'MY_ROADMAP', title: source.title,
      excerpt: source.scope, actorAuthorized: true, revisionOrFingerprint: 4, fetchedAt: new Date().toISOString(),
      rightsRef: 'owner-scoped-v1', exportClass: 'OWNER_SCOPED_EXPORTABLE', sourceLocator: `/my-roadmaps/${id}` }],
    exportBinding: { purpose: 'research-text', profileVersion: 'profile', termsVersion: 'terms',
      sourcePolicyVersion: PUBLISHER_INDEX_POLICY_VERSION, allowedSourceKinds: ['EXTERNAL', 'NEXEDU_PUBLIC'] } });
    const task = { ownerId: 'actor', delegationId: id, profileVersion: 'profile', termsVersion: 'terms',
      sourcePolicyVersion: PUBLISHER_INDEX_POLICY_VERSION,
      input: { goal: packet.goal, language: packet.language, additionalContext: researchContextAdditionalText(packet) },
      delegation: { ownerId: 'actor', state: 'ACCEPTED', packetHash: packet.packetHash, contextPacket: packet, consent: { actorId: 'actor', packetHash: packet.packetHash },
        payloadExpiresAt: new Date(Date.now() + 60_000) } };
    const prisma: any = { researchTask: { findUnique: vi.fn(async () => task) },
      $transaction: vi.fn(async () => { throw new Error('MARKER_REACHED'); }) };
    const owner: any = { resolveContext: vi.fn(async () => {
      if (mode === 'expired') clock += 120_000;
      if (mode === 'unavailable') throw new Error('offline');
      return { contexts: [{ ...source, readable: mode !== 'revoked',
        freshness: { ...source.freshness, roadmapRevision: mode === 'changed' ? 5 : 4 } }] };
    }) };
    const service = new AiCapabilityService(prisma, undefined, () => clock,
      undefined, undefined, undefined, undefined, undefined, undefined, owner);
    const result = (service as any).markDispatched({ requestId: id }, {}, 5, { taskId: id });
    if (mode === 'valid') await expect(result).rejects.toThrow('MARKER_REACHED');
    else { await expect(result).rejects.toMatchObject({ code: 'CONSENT_STALE' }); expect(prisma.$transaction).not.toHaveBeenCalled(); }
  });
});
