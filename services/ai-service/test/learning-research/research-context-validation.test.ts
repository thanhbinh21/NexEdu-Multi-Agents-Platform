import { describe, expect, it, vi } from 'vitest';
import { validateResearchContext } from '../../src/integrations/learning/research-context-validation.js';
import { ResearchController } from '../../src/learning-research/research.controller.js';
import { serviceBodyHash } from '@lms/nestjs-common';

describe('delegated context current owner validation', () => {
  const selected: any = { id: 'ctx-my_roadmap-11111111-1111-4111-8111-111111111111', type: 'MY_ROADMAP', revisionOrFingerprint: 4,
    title: 'Backend', excerpt: 'HTTP', rightsRef: 'owner-scoped-v1', exportClass: 'OWNER_SCOPED_EXPORTABLE' };
  const current: any = { ref: { kind: 'MY_ROADMAP', id: '11111111-1111-4111-8111-111111111111' }, readable: true, providerDisposition: 'ELIGIBLE',
    freshness: { roadmapRevision: 4, contentHash: 'a'.repeat(64) }, title: 'Backend', scope: 'HTTP APIs' };
  it.each(['tampered', 'revoked', 'changed', 'local', 'unavailable', 'valid'])('%s source is checked without changing consent', async (mode) => {
    const packet: any = { selectedContext: [selected] };
    packet.packetHash = serviceBodyHash(packet);
    if (mode === 'tampered') packet.goal = 'Changed';
    const before = JSON.stringify(packet);
    const owner: any = { resolveContext: vi.fn(async () => {
      if (mode === 'unavailable') throw new Error('offline');
      return { contexts: [{ ...current, readable: mode !== 'revoked',
        providerDisposition: mode === 'local' ? 'LOCAL_ONLY' : 'ELIGIBLE',
        freshness: { ...current.freshness, roadmapRevision: mode === 'changed' ? 5 : 4 } }] };
    }) };
    const result = validateResearchContext(packet, owner, 'actor', 'trace');
    if (mode === 'valid') await expect(result).resolves.toBeUndefined();
    else await expect(result).rejects.toMatchObject({ code: 'CONSENT_STALE' });
    expect(JSON.stringify(packet)).toBe(before);
  });

  it('validates USER_CLARIFICATION context without calling owner resolveContext or throwing CONSENT_STALE', async () => {
    const clarification: any = {
      id: 'ctx-user_clarification-1',
      type: 'USER_CLARIFICATION',
      title: 'Làm rõ yêu cầu',
      revisionOrFingerprint: 'b'.repeat(64),
      fetchedAt: '2026-12-01T10:00:00.000Z',
      rightsRef: 'user-input-v1',
      exportClass: 'USER_INPUT',
      sourceLocator: 'turn:1',
      excerpt: 'Ưu tiên triển khai miễn phí cho 2 người.',
    };
    const packet: any = { selectedContext: [clarification] };
    packet.packetHash = serviceBodyHash(packet);
    const owner: any = { resolveContext: vi.fn() };

    await expect(validateResearchContext(packet, owner, 'actor', 'trace')).resolves.toBeUndefined();
    expect(owner.resolveContext).not.toHaveBeenCalled();

    // Mixed packet: resolves only owner-backed ref while keeping USER_CLARIFICATION valid
    const mixedPacket: any = { selectedContext: [clarification, selected] };
    mixedPacket.packetHash = serviceBodyHash(mixedPacket);
    owner.resolveContext.mockResolvedValueOnce({ contexts: [current] });
    await expect(validateResearchContext(mixedPacket, owner, 'actor', 'trace')).resolves.toBeUndefined();
    expect(owner.resolveContext).toHaveBeenCalledWith(
      { actorId: 'actor', refs: [{ kind: 'MY_ROADMAP', id: '11111111-1111-4111-8111-111111111111' }] },
      { traceId: 'trace' },
      expect.anything(),
    );

    // Rejects USER_CLARIFICATION with mismatched exportClass
    const forged: any = { selectedContext: [{ ...clarification, exportClass: 'PUBLIC_CATALOG' }] };
    forged.packetHash = serviceBodyHash(forged);
    await expect(validateResearchContext(forged, owner, 'actor', 'trace')).rejects.toMatchObject({ code: 'CONSENT_STALE' });
  });
});

describe('ResearchController security & query contract (U6)', () => {
  it('rejects missing x-user-id header even when req.body.actorId is supplied', async () => {
    const tasks = {
      startResearch: vi.fn(),
      listResearchTasks: vi.fn(),
    } as any;
    const controller = new ResearchController(tasks);

    await expect(
      controller.startStandaloneResearch(
        { headers: { 'x-trace-id': 'trace-spoof' }, body: { actorId: 'spoofed-actor' } },
        { actorId: 'spoofed-actor' },
      ),
    ).rejects.toMatchObject({ status: 401 });
    expect(tasks.startResearch).not.toHaveBeenCalled();
  });

  it('validates and forwards bounded limit (1..20) in listStandaloneResearch', async () => {
    const tasks = {
      listResearchTasks: vi.fn(async () => ({ items: [], nextCursor: null })),
    } as any;
    const controller = new ResearchController(tasks);

    await (controller as any).listStandaloneResearch(
      { headers: { 'x-user-id': 'actor-1', 'x-trace-id': 'trace-1' } },
      'cursor-1',
      'active',
      '7',
    );
    expect(tasks.listResearchTasks).toHaveBeenCalledWith('actor-1', undefined, 'cursor-1', 'active', 7);

    await expect(
      (controller as any).listStandaloneResearch(
        { headers: { 'x-user-id': 'actor-1', 'x-trace-id': 'trace-2' } },
        undefined,
        'all',
        '25',
      ),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('rejects an overlong conversation research cursor before querying tasks', async () => {
    const tasks = { listResearchTasks: vi.fn(async () => ({ items: [], nextCursor: null })) } as any;
    const controller = new ResearchController(tasks);
    const request = { headers: { 'x-user-id': 'actor-1', 'x-trace-id': 'trace-3' } };

    await expect((controller as any).listConversationResearch(request, '00000000-0000-4000-8000-000000000001', 'x'.repeat(513)))
      .rejects.toMatchObject({ status: 400 });
    expect(tasks.listResearchTasks).not.toHaveBeenCalled();

    await (controller as any).listConversationResearch(request, '00000000-0000-4000-8000-000000000001', 'x'.repeat(512));
    expect(tasks.listResearchTasks).toHaveBeenCalledWith('actor-1', '00000000-0000-4000-8000-000000000001', 'x'.repeat(512));
  });

  it('rejects an overlong conversation delegation cursor and forwards the 512-character boundary', async () => {
    const delegations = { list: vi.fn(async () => ({ items: [], nextCursor: null })) } as any;
    const controller = new ResearchController({} as any, undefined, delegations);
    const request = { headers: { 'x-user-id': 'actor-1', 'x-trace-id': 'trace-4' } };
    const conversationId = '00000000-0000-4000-8000-000000000001';

    await expect((controller as any).listConversationDelegations(request, conversationId, 'x'.repeat(513)))
      .rejects.toMatchObject({ status: 400 });
    expect(delegations.list).not.toHaveBeenCalled();

    await (controller as any).listConversationDelegations(request, conversationId, 'x'.repeat(512));
    expect(delegations.list).toHaveBeenCalledWith({ userId: 'actor-1', traceId: 'trace-4' }, conversationId, 'x'.repeat(512));
  });
});


