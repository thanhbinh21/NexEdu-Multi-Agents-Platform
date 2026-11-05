import { describe, expect, it } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import { createAgentComposition, displayedCompositionFingerprint, recordCompositionGeneration, reserveCompositionGeneration,
  reserveCompositionToolCall, reconcileCompositionProviderPhases, resolveCompositionSelection,
  resolveReservedCompositionSelection, reconcileCompositionChildUsage, terminalizeCompositionSelection,
  compositionActiveBudgetRemaining, settleCompositionActiveSegment } from '../../src/learning-companion/companion-composition.js';

const conversationId = 'f395a798-da34-4623-801c-6eca4166183c';
const turnId = '80ca9a0c-3f03-4e08-aea8-ece79f82ab10';
const requestId = '5748d044-4b56-41c4-b057-63e92dde44ac';
const callId = 'a0e9fd91-cd24-4520-a51e-b738a0e220e4';
const readView = {
  version: 1 as const,
  searchCapability: 'search_public_roadmaps' as const,
  queryFingerprint: 'a'.repeat(64),
  candidates: [
    { id: 'roadmap.python', type: 'PUBLIC_ROADMAP' as const, scope: 'PUBLIC' as const, kind: 'ROLE_BASED' as const,
      title: 'Python Developer', status: 'SUPPORTED' as const, revisionOrFingerprint: 1, matchedItems: [] },
    { id: 'skill.data-engineering', type: 'PUBLIC_ROADMAP' as const, scope: 'PUBLIC' as const, kind: 'SKILL_BASED' as const,
      title: 'Data Engineering', status: 'SUPPORTED' as const, revisionOrFingerprint: 'b'.repeat(64), matchedItems: [] },
  ],
  complete: true,
};

describe('Companion composition', () => {
  it('starts with one bounded sequential flow and immutable origin', () => {
    const composition = createAgentComposition({ conversationId, turnId, conversationRevision: 4 });

    expect(composition).toMatchObject({ version: 1, id: turnId, revision: 1, status: 'RUNNING',
      origin: { conversationId, turnId, conversationRevision: 4 },
      steps: [{ id: 'read', kind: 'READ', state: 'RUNNING' }, { id: 'choose', kind: 'CHOOSE', dependsOn: 'read' },
        { id: 'prepare', kind: 'PREPARE', dependsOn: 'choose' }, { id: 'confirm', kind: 'AWAIT_CONFIRMATION', dependsOn: 'prepare' },
        { id: 'verify', kind: 'VERIFY', dependsOn: 'confirm' }, { id: 'report', kind: 'REPORT', dependsOn: 'verify' }],
      budget: { generationSlotsReserved: 0, generationsUsed: 0, readsUsed: 0, toolsUsed: 0, activeUsedMs: 0 } });
  });

  it('reserves provider and tool budget once per stable request/call reference', () => {
    const initial = createAgentComposition({ conversationId, turnId, conversationRevision: 4 });
    const reserved = reserveCompositionGeneration(initial, { turnId, requestId, phase: 'DECIDE' });
    expect(reserved).toBeDefined();
    expect(reserveCompositionGeneration(reserved!, { turnId, requestId, phase: 'DECIDE' })).toEqual(reserved);
    const sent = recordCompositionGeneration(reserved!, requestId, 'SENT');
    expect(recordCompositionGeneration(sent, requestId, 'SENT').budget.generationsUsed).toBe(1);

    const tool = reserveCompositionToolCall(sent, callId, true);
    expect(tool).toBeDefined();
    expect(reserveCompositionToolCall(tool!, callId, true)).toEqual(tool);
    expect(tool!.budget).toMatchObject({ readsUsed: 1, toolsUsed: 1 });

    const full = { ...tool!, budget: { ...tool!.budget, generationSlotsReserved: 8, readsUsed: 8, toolsUsed: 12 } };
    expect(reserveCompositionGeneration(full, { turnId: requestId, requestId: callId, phase: 'REFINE' })).toBeUndefined();
    expect(reserveCompositionToolCall(full, 'e1111111-1111-4111-8111-111111111111', true)).toBeUndefined();
  });

  it('projects dispatched phases separately from attempt rows and merges repeated polls by attempt identity', () => {
    let composition = createAgentComposition({ conversationId, turnId, conversationRevision: 4 });
    const requests = Array.from({ length: 8 }, (_, index) => ({
      turnId,
      requestId: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      phase: 'DECIDE' as const,
    }));
    for (const request of requests) composition = reserveCompositionGeneration(composition, request)!;
    const dispatched = [
      ...Array.from({ length: 8 }, (_, index) => ({ attemptId: `10000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
        phase: 'GENERATE' as const, state: index === 7 ? 'UNKNOWN' as const : 'SENT' as const })),
      ...Array.from({ length: 4 }, (_, index) => ({ attemptId: `20000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
        phase: 'COUNT_TOKENS' as const, state: 'SENT' as const })),
    ];
    // Central usage projection omits the other 12 RESERVED/NOT_SENT rows from a 24-attempt snapshot.
    composition = reconcileCompositionProviderPhases(composition, dispatched);
    const repeated = reconcileCompositionProviderPhases(composition, dispatched);

    expect(repeated.providerUsageRefs).toHaveLength(12);
    expect(repeated.budget).toMatchObject({ generationsUsed: 8, generationUnknown: 1, countTokensDispatched: 4 });
    expect(repeated.budget).toEqual(composition.budget);
  });

  it('does not count a settled COUNT_TOKENS phase as a GENERATE dispatch', () => {
    const reserved = reserveCompositionGeneration(createAgentComposition({ conversationId, turnId, conversationRevision: 4 }),
      { turnId, requestId, phase: 'DECIDE' })!;
    const counted = reconcileCompositionProviderPhases(reserved, [
      { attemptId: callId, phase: 'COUNT_TOKENS', state: 'SENT' },
    ]);
    expect(counted.budget).toMatchObject({ generationsUsed: 0, countTokensDispatched: 1 });
  });

  it('chooses only a candidate from the exact displayed set and binds the full set fingerprint', () => {
    const composition = { ...createAgentComposition({ conversationId, turnId, conversationRevision: 4 }),
      displayedSetFingerprint: displayedCompositionFingerprint(readView) };
    const selection = { originTurnId: turnId, expectedTurnRevision: 3, compositionRevision: composition.revision,
      displayedSetFingerprint: displayedCompositionFingerprint(readView), ref: { kind: 'SKILL_ROADMAP' as const, id: 'skill.data-engineering' } };

    expect(resolveCompositionSelection(composition, readView, selection)).toMatchObject({
      ref: { kind: 'SKILL_ROADMAP', id: 'skill.data-engineering' }, candidate: { title: 'Data Engineering' },
    });
    expect(resolveCompositionSelection(composition, readView, { ...selection, ref: { kind: 'SKILL_ROADMAP', id: 'skill.python' } })).toBeUndefined();
    expect(resolveCompositionSelection(composition, readView, { ...selection, displayedSetFingerprint: serviceBodyHash(readView.candidates[0]) })).toBeUndefined();
    expect(displayedCompositionFingerprint(readView)).not.toBe(displayedCompositionFingerprint({ ...readView,
      candidates: [...readView.candidates].reverse() }));
  });

  it('resumes a same-request reserved selection only for the original exact candidate and unchanged display set', () => {
    const fingerprint = displayedCompositionFingerprint(readView);
    const composition = { ...createAgentComposition({ conversationId, turnId, conversationRevision: 4 }),
      revision: 5, status: 'WAITING_INPUT' as const, displayedSetFingerprint: fingerprint,
      selectionReceipt: { requestId, requestHash: 'c'.repeat(64), phase: 'REVALIDATING' as const } };
    const selection = { originTurnId: turnId, expectedTurnRevision: 3, compositionRevision: 1,
      displayedSetFingerprint: fingerprint, ref: { kind: 'SKILL_ROADMAP' as const, id: 'skill.data-engineering' } };

    expect(resolveReservedCompositionSelection(composition, readView, selection)).toMatchObject({
      candidate: { id: 'skill.data-engineering' },
    });
    expect(resolveReservedCompositionSelection(composition, readView, { ...selection,
      ref: { kind: 'SKILL_ROADMAP', id: 'skill.python' } })).toBeUndefined();
    expect(resolveReservedCompositionSelection(composition, { ...readView, candidates: [...readView.candidates].reverse() }, selection)).toBeUndefined();
    expect(resolveReservedCompositionSelection({ ...composition, selectionReceipt: undefined }, readView, selection)).toBeUndefined();
  });

  it('deduplicates child physical attempts and takes monotonic usage counters on repeated reconciliation', () => {
    const reserved = reserveCompositionGeneration(createAgentComposition({ conversationId, turnId, conversationRevision: 4 }),
      { turnId, requestId, phase: 'DECIDE' })!;
    const base = { ...reserved, requestRefs: reserved.requestRefs.map((ref) => ({ ...ref, dispatchState: 'SENT' as const })),
      budget: { ...reserved.budget, generationsUsed: 1 } };
    const usage = { taskId: '30000000-0000-4000-8000-000000000001', used: { generationSlots: 2, readSlots: 1, toolSlots: 3, activeMs: 1500 },
      attempts: [
        { attemptId: '40000000-0000-4000-8000-000000000001', phase: 'GENERATE', dispatchState: 'SETTLED' },
        { attemptId: '40000000-0000-4000-8000-000000000002', phase: 'GENERATE', dispatchState: 'DISPATCHING' },
        { attemptId: '40000000-0000-4000-8000-000000000003', phase: 'COUNT_TOKENS', dispatchState: 'SETTLED' },
        { attemptId: '40000000-0000-4000-8000-000000000004', phase: 'GENERATE', dispatchState: 'NOT_SENT' },
      ] };
    const first = reconcileCompositionChildUsage(base, usage)!;
    const repeated = reconcileCompositionChildUsage(first, usage)!;

    expect(repeated.childUsageRefs).toHaveLength(3);
    expect(repeated.budget).toMatchObject({ generationSlotsReserved: 3, generationsUsed: 3,
      generationUnknown: 1, countTokensDispatched: 1, readsUsed: 1, toolsUsed: 3, activeUsedMs: 1500 });
    expect(repeated.budget).toEqual(first.budget);
    expect(repeated.revision).toBe(first.revision);
  });

  it('terminalizes failed selection revalidation so another body is not trapped behind a stale receipt', () => {
    const pending = { ...createAgentComposition({ conversationId, turnId, conversationRevision: 4 }),
      selectionReceipt: { requestId, requestHash: 'a'.repeat(64), phase: 'REVALIDATING' as const } };
    const terminal = terminalizeCompositionSelection(pending);

    expect(terminal).toMatchObject({ status: 'PARTIAL' });
    expect(terminal.steps[0]).toMatchObject({ id: 'read', state: 'RUNNING' });
    expect(terminal.steps[1]).toMatchObject({ id: 'choose', state: 'FAILED' });
    expect(terminal.selectionReceipt).toBeUndefined();
    expect(terminal.revision).toBe(pending.revision + 1);
  });

  it('charges only active segments and stops charging while waiting for user input', () => {
    const active = { ...createAgentComposition({ conversationId, turnId, conversationRevision: 4 }), activeStartedAt: 1_000 };
    expect(compositionActiveBudgetRemaining(active, 91_000)).toBe(30_000);
    const settled = settleCompositionActiveSegment(active, 91_000)!;
    expect(settled.budget.activeUsedMs).toBe(90_000);
    expect(settled.activeStartedAt).toBeUndefined();
    expect(compositionActiveBudgetRemaining(settled, 10_000_000)).toBe(30_000);
  });
});
