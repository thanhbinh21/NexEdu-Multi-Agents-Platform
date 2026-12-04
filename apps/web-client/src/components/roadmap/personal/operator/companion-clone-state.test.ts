import { describe, expect, it } from 'vitest';
import { canClearClonePreviewMarker, canRestoreCloneProposalCommand, classifyCloneFailure, classifyCloneProposalLookup, cloneFlowFromPendingAction, cloneProposalResolution, cloneReadbackMatches, companionClonePersistenceMessage, conversationAfterCloneCancellation, hasActiveCompanionClone, isCompanionAssent, isSafeCloneProposalAbsence, isTerminalCloneProposalStatus, parseCloneProposalView, readCompanionCloneFlows, restoreCloneProposalPreview, serializeCompanionCloneFlows, shouldIgnoreCloneProposalView } from './companion-clone-state';

const command = {
  commandId: '00000000-0000-4000-8000-000000000004',
  title: 'Backend cá nhân',
  mode: 'CLONE' as const,
  sourceRoadmapId: 'roadmap.backend',
  sourceFingerprint: 'a'.repeat(64),
  proposalId: '00000000-0000-4000-8000-000000000005',
  selectedChoices: { phase: 'foundation' },
};

describe('companion clone recovery state', () => {
  it('keeps changed or unavailable owner readback unverified and checks the receipt revision', () => {
    const proposal = { proposalId: command.proposalId, expiresAt: '2026-11-02T12:00:00.000Z', status: 'CONFIRMED' as const,
      planId: '00000000-0000-4000-8000-000000000099', receipt: { status: 'COMMITTED' as const,
        ack: { commandId: command.commandId, planId: '00000000-0000-4000-8000-000000000099', revision: 1, replayed: false } } };
    expect(cloneProposalResolution({ ...proposal, readback: { kind: 'APPLIED_THEN_CHANGED', committedRevision: 1, currentRevision: 2 } })).toBe('UNKNOWN');
    expect(cloneProposalResolution({ ...proposal, readback: { kind: 'UNKNOWN', committedRevision: 1 } })).toBe('UNKNOWN');
    expect(cloneReadbackMatches({ id: proposal.planId, title: command.title, sourceRoadmapId: command.sourceRoadmapId,
      revision: 2, status: 'ACTIVE' }, { planId: proposal.planId, sourceRoadmapId: command.sourceRoadmapId, revision: 1 })).toBe(false);
  });
  it('treats the server pending-action as an actor-bound locator, never as confirmation', () => {
    const conversationId = '00000000-0000-4000-8000-000000000001';
    const turnId = command.commandId;
    const action = {
      version: 1 as const, lane: 'NATIVE_CLONE' as const, operation: 'CLONE' as const,
      origin: { conversationId, turnId }, targetRefs: [], expiresAt: '2026-11-02T12:00:00.000Z', state: 'WAITING_CONFIRMATION' as const,
      proposalId: command.proposalId, proposalRequestId: turnId, sourceRoadmapId: command.sourceRoadmapId,
      sourceFingerprint: command.sourceFingerprint,
    };

    expect(cloneFlowFromPendingAction(action, conversationId, turnId)).toEqual({
      kind: 'PENDING', status: 'UNKNOWN', lookupOnly: true, proposalId: command.proposalId,
      commandId: turnId, sourceRoadmapId: command.sourceRoadmapId, sourceFingerprint: command.sourceFingerprint,
    });
    expect(cloneFlowFromPendingAction(action, '00000000-0000-4000-8000-000000000002', turnId)).toBeNull();
    expect(cloneFlowFromPendingAction({ ...action, proposalRequestId: '00000000-0000-4000-8000-000000000099' }, conversationId, turnId)).toBeNull();
  });

  it('treats only a by-turn 404 as proof that no Owner proposal exists', () => {
    const absent = classifyCloneProposalLookup({ success: false, code: 404, data: null }, true);
    expect(absent).toEqual({ kind: 'ABSENT' });
    expect(classifyCloneProposalLookup({ success: false, code: 503, data: null }, true)).toEqual({ kind: 'UNKNOWN' });
    expect(classifyCloneProposalLookup({ success: false, code: 404, data: null }, false)).toEqual({ kind: 'UNKNOWN' });
    expect(isSafeCloneProposalAbsence(absent, false, false)).toBe(true);
    expect(isSafeCloneProposalAbsence(absent, true, false)).toBe(false);
    expect(isSafeCloneProposalAbsence(absent, false, true)).toBe(false);
  });

  it('clears only a matching pre-preview marker after allowlisted no-effect rejection has settled', () => {
    for (const code of [400, 401, 403, 404, 413]) {
      expect(canClearClonePreviewMarker(code, true, false)).toBe(true);
    }
    for (const code of [409, 422, 500, 503]) {
      expect(canClearClonePreviewMarker(code, true, false)).toBe(false);
    }
    expect(canClearClonePreviewMarker(400, false, false)).toBe(false);
    expect(canClearClonePreviewMarker(400, true, true)).toBe(false);
  });

  it('describes a verified receipt as saved while pending proposals remain unsaved', () => {
    expect(companionClonePersistenceMessage({ kind: 'RECEIPT', planId: 'plan-1', title: command.title,
      commandId: command.commandId, sourceRoadmapId: command.sourceRoadmapId, sourceTitle: 'Backend', itemCount: 8, groupCount: 2, command })).toBe('Đã lưu và xác minh bản sao trong My Roadmap.');
    expect(companionClonePersistenceMessage({ kind: 'PENDING', status: 'READY', sourceTitle: 'Backend',
      itemCount: 8, groupCount: 2, command })).toBe('Đề xuất cập nhật My Roadmap; chưa có thay đổi nào được lưu.');
    expect(companionClonePersistenceMessage(undefined)).toBe('Đề xuất cập nhật My Roadmap; chưa có thay đổi nào được lưu.');
    expect(companionClonePersistenceMessage({ kind: 'PENDING', status: 'UNKNOWN', sourceTitle: 'Backend',
      itemCount: 8, groupCount: 2, command })).toBe('Chưa xác minh được kết quả sao chép. Hãy kiểm tra trạng thái trước khi thử lại.');
  });
  it('recognizes only affirmative continuation as an assent', () => {
    expect(isCompanionAssent('Đồng ý')).toBe(true);
    expect(isCompanionAssent('Đồng ý sau khi đã hủy')).toBe(false);
    expect(isCompanionAssent('Đổi sang React')).toBe(false);
  });
  it('persists only actor-scoped proposal locators and leaves recovery unverified', () => {
    const flows = {
      '00000000-0000-4000-8000-000000000003': {
        kind: 'PENDING' as const,
        status: 'UNKNOWN' as const,
        sourceTitle: 'Backend',
        groupCount: 2,
        itemCount: 8,
        sourceRoadmapId: command.sourceRoadmapId,
        sourceFingerprint: command.sourceFingerprint,
        proposalId: command.proposalId,
        commandId: command.commandId,
        command,
      },
    };
    const saved = serializeCompanionCloneFlows(flows);
    expect(saved).not.toContain(command.title);
    expect(saved).not.toContain('selectedChoices');
    expect(saved).not.toContain(command.sourceFingerprint);
    expect(readCompanionCloneFlows(saved)).toEqual({
      '00000000-0000-4000-8000-000000000003': {
        kind: 'PENDING', status: 'UNKNOWN', proposalId: command.proposalId,
        sourceRoadmapId: command.sourceRoadmapId, commandId: command.commandId, lookupOnly: true,
      },
    });
  });

  it('lets a matching Owner commit supersede a local cancelled hint but ignores stale READY reads', () => {
    const cancelled = { kind: 'PENDING' as const, status: 'CANCELLED' as const, sourceTitle: 'Backend',
      proposalId: command.proposalId, sourceRoadmapId: command.sourceRoadmapId, commandId: command.commandId };
    const base = { proposalId: command.proposalId, expiresAt: '2026-11-02T12:00:00.000Z', originatingTurnId: command.commandId };
    const ready = parseCloneProposalView({ ...base, status: 'READY' })!;
    const committed = parseCloneProposalView({ ...base, status: 'CONFIRMED', planId: '00000000-0000-4000-8000-000000000006', receipt: {
      status: 'COMMITTED', ack: { planId: '00000000-0000-4000-8000-000000000006', revision: 1, commandId: command.commandId, replayed: false },
    } })!;

    expect(shouldIgnoreCloneProposalView(cancelled, ready)).toBe(true);
    expect(shouldIgnoreCloneProposalView(cancelled, committed)).toBe(false);
  });

  it('restores only the exact saved command when Owner still reports its proposal READY', () => {
    const turnId = command.commandId;
    const flow = { kind: 'PENDING' as const, status: 'UNKNOWN' as const, lookupOnly: true,
      sourceTitle: 'Backend', proposalId: command.proposalId, sourceRoadmapId: command.sourceRoadmapId, command };
    const proposal = parseCloneProposalView({ proposalId: command.proposalId, status: 'READY',
      expiresAt: '2026-11-02T12:00:00.000Z', originatingTurnId: turnId })!;

    expect(canRestoreCloneProposalCommand(flow, proposal, turnId)).toBe(true);
    expect(canRestoreCloneProposalCommand(flow, { ...proposal, previewStatus: 'STALE' }, turnId)).toBe(false);
    expect(canRestoreCloneProposalCommand(flow, { ...proposal, previewStatus: 'UNAVAILABLE' }, turnId)).toBe(false);
    expect(canRestoreCloneProposalCommand(flow, { ...proposal, originatingTurnId: undefined }, turnId)).toBe(false);
    expect(canRestoreCloneProposalCommand(flow, { ...proposal, proposalId: '00000000-0000-4000-8000-000000000099' }, turnId)).toBe(false);
    expect(canRestoreCloneProposalCommand({ ...flow, command: { ...command, commandId: '00000000-0000-4000-8000-000000000099' } }, proposal, turnId)).toBe(false);
    expect(canRestoreCloneProposalCommand({ ...flow, sourceRoadmapId: 'roadmap.react' }, proposal, turnId)).toBe(false);
  });

  it('rehydrates the exact current Owner preview after reload and requires the destination title again', () => {
    const turnId = command.commandId;
    const proposal = parseCloneProposalView({
      proposalId: command.proposalId, status: 'READY', expiresAt: new Date(Date.now() + 60_000).toISOString(), originatingTurnId: turnId,
      sourceRoadmapId: command.sourceRoadmapId, sourceFingerprint: command.sourceFingerprint,
      selectedChoices: command.selectedChoices, previewStatus: 'CURRENT',
      preview: {
        title: 'Backend public',
        document: { planNote: '', groups: [{ id: 'foundation' }], placements: [{ id: 'item-1' }], relations: [], branches: [], choiceSets: [], privateItems: [] },
        initialSelectedChoices: command.selectedChoices, previewHash: 'b'.repeat(64),
      },
    })!;
    const flow = { kind: 'PENDING' as const, status: 'UNKNOWN' as const, lookupOnly: true,
      proposalId: command.proposalId, sourceRoadmapId: command.sourceRoadmapId,
      sourceFingerprint: command.sourceFingerprint, previewHash: 'b'.repeat(64) };

    expect(restoreCloneProposalPreview(flow, proposal, turnId)).toEqual({
      kind: 'PENDING', status: 'READY', lookupOnly: false, sourceTitle: 'Backend public',
      itemCount: 1, groupCount: 1, proposalId: command.proposalId, sourceRoadmapId: command.sourceRoadmapId,
      sourceFingerprint: command.sourceFingerprint, previewHash: 'b'.repeat(64),
      command: { ...command, title: '', sourceFingerprint: command.sourceFingerprint, proposalId: command.proposalId, selectedChoices: command.selectedChoices },
    });
    expect(restoreCloneProposalPreview(flow, { ...proposal, previewStatus: 'STALE', preview: undefined }, turnId)).toBeNull();
    expect(restoreCloneProposalPreview(flow, { ...proposal, sourceFingerprint: 'c'.repeat(64) }, turnId)).toBeNull();
    expect(restoreCloneProposalPreview(flow, proposal, '00000000-0000-4000-8000-000000000099')).toBeNull();
  });

  it('only treats the matching roadmap id, title and source as a successful readback', () => {
    const expected = { planId: 'plan-1', title: command.title, sourceRoadmapId: command.sourceRoadmapId };
    const view = { id: 'plan-1', title: command.title, sourceRoadmapId: command.sourceRoadmapId };
    expect(cloneReadbackMatches(view, expected)).toBe(true);
    expect(cloneReadbackMatches({ ...view, id: 'plan-2' }, expected)).toBe(false);
    expect(cloneReadbackMatches({ ...view, title: 'Different title' }, expected)).toBe(false);
    expect(cloneReadbackMatches({ ...view, sourceRoadmapId: 'roadmap.react' }, expected)).toBe(false);
    expect(cloneReadbackMatches({ ...view, title: 'Recovered title' }, { planId: 'plan-1', sourceRoadmapId: command.sourceRoadmapId })).toBe(true);
    expect(cloneReadbackMatches(view, { planId: 'plan-1', title: '', sourceRoadmapId: command.sourceRoadmapId })).toBe(false);
  });

  it('restores a saved receipt as unverified until a fresh owner readback runs', () => {
    const flows = {
      '00000000-0000-4000-8000-000000000003': {
        kind: 'RECEIPT' as const,
        commandId: command.commandId, sourceRoadmapId: command.sourceRoadmapId,
        planId: 'plan-1', title: 'Backend cá nhân', sourceTitle: 'Backend', itemCount: 8, groupCount: 2, command,
      },
    };
    expect(readCompanionCloneFlows(serializeCompanionCloneFlows(flows))).toEqual({
      '00000000-0000-4000-8000-000000000003': {
        kind: 'PENDING', status: 'UNKNOWN', proposalId: command.proposalId,
        sourceRoadmapId: command.sourceRoadmapId, commandId: command.commandId, lookupOnly: true,
      },
    });
  });

  it('keeps legacy blocked hints active until the service proves cancellation or expiry', () => {
    const blocked = { kind: 'PENDING' as const, status: 'BLOCKED' as const, sourceTitle: 'Backend', itemCount: 8, groupCount: 2, command };
    expect(isTerminalCloneProposalStatus('EXPIRED')).toBe(true);
    expect(isTerminalCloneProposalStatus('CANCELLED')).toBe(true);
    expect(isTerminalCloneProposalStatus('CONFIRMED')).toBe(false);
    expect(hasActiveCompanionClone({ '00000000-0000-4000-8000-000000000003': {
      kind: 'PENDING', status: 'READY', sourceTitle: 'Backend', itemCount: 8, groupCount: 2, command,
    } })).toBe(true);
    const recovered = readCompanionCloneFlows(JSON.stringify({ '00000000-0000-4000-8000-000000000003': blocked }))
    expect(recovered)
      .toMatchObject({ '00000000-0000-4000-8000-000000000003': { kind: 'PENDING', status: 'UNKNOWN' } });
    expect(hasActiveCompanionClone(recovered)).toBe(true);
  });

  it('strictly parses both confirmed receipt states and keeps unknown receipts nonterminal', () => {
    const base = { proposalId: command.proposalId, expiresAt: '2026-11-02T12:00:00.000Z', originatingTurnId: command.commandId };
    const ready = parseCloneProposalView({ ...base, status: 'READY' })!;
    const cancelled = parseCloneProposalView({ ...base, status: 'CANCELLED' })!;
    const expired = parseCloneProposalView({ ...base, status: 'EXPIRED' })!;
    const confirmedUnknown = parseCloneProposalView({ ...base, status: 'CONFIRMED', planId: '00000000-0000-4000-8000-000000000006', receipt: { status: 'UNKNOWN' } })!;
    const confirmedCommitted = parseCloneProposalView({ ...base, status: 'CONFIRMED', planId: '00000000-0000-4000-8000-000000000006', receipt: {
      status: 'COMMITTED', ack: { planId: '00000000-0000-4000-8000-000000000006', revision: 1, commandId: command.commandId, replayed: false },
    } })!;
    expect(ready.status).toBe('READY');
    expect(cancelled.status).toBe('CANCELLED');
    expect(expired.status).toBe('EXPIRED');
    expect(confirmedUnknown).toMatchObject({ status: 'CONFIRMED', receipt: { status: 'UNKNOWN' } });
    expect(confirmedCommitted).toMatchObject({ status: 'CONFIRMED', receipt: { status: 'COMMITTED' } });
    expect([ready, cancelled, expired, confirmedUnknown, confirmedCommitted].map(cloneProposalResolution))
      .toEqual(['READY', 'TERMINAL', 'TERMINAL', 'UNKNOWN', 'READBACK']);
    expect(parseCloneProposalView({ ...base, status: 'CONFIRMED' })).toBeNull();
    expect(hasActiveCompanionClone({ '00000000-0000-4000-8000-000000000003': {
      kind: 'PENDING', status: 'UNKNOWN', sourceTitle: 'Backend', proposalId: command.proposalId,
      sourceRoadmapId: command.sourceRoadmapId, commandId: command.commandId, lookupOnly: true,
    } })).toBe(true);
    expect(hasActiveCompanionClone({ '00000000-0000-4000-8000-000000000003': {
      kind: 'PENDING', status: 'CANCELLED', sourceTitle: 'Backend', proposalId: command.proposalId,
      sourceRoadmapId: command.sourceRoadmapId,
    } })).toBe(false);
    expect(hasActiveCompanionClone({ '00000000-0000-4000-8000-000000000003': {
      kind: 'PENDING', status: 'EXPIRED', sourceTitle: 'Backend', proposalId: command.proposalId,
      sourceRoadmapId: command.sourceRoadmapId,
    } })).toBe(false);
    expect(parseCloneProposalView({ ...base, status: 'CONFIRMED', planId: '00000000-0000-4000-8000-000000000006', receipt: {
      status: 'COMMITTED', ack: { planId: '00000000-0000-4000-8000-000000000007', revision: 1, commandId: command.commandId, replayed: false },
    } })).toBeNull();
    expect(parseCloneProposalView({ ...base, status: 'CONFIRMED', receipt: { status: 'UNKNOWN' }, debug: 'internal' })).toBeNull();
  });

  it('uses the refreshed conversation revision after cancelling a clone before the next turn', () => {
    const before = { conversationId: 'conversation-1', revision: 18 };
    const after = { conversationId: 'conversation-1', revision: 19 };
    const current = conversationAfterCloneCancellation(before, after);

    expect(current).toEqual(after);
    expect({ expectedRevision: current?.revision, text: 'Không' }).toEqual({ expectedRevision: 19, text: 'Không' });
    expect(conversationAfterCloneCancellation(before, { ...before, conversationId: 'conversation-2' })).toBeNull();
    expect(conversationAfterCloneCancellation(before, { ...before, revision: 17 })).toBeNull();
  });

  it('classifies clone failures without exposing owner error text', () => {
    expect(classifyCloneFailure({ success: false, code: 409, message: 'TITLE_CONFLICT: duplicate', data: { suggestedTitle: 'Backend (1)' }, trace_id: '' }))
      .toEqual({ kind: 'TITLE_CONFLICT', suggestedTitle: 'Backend (1)' });
    expect(classifyCloneFailure({ success: false, code: 409, message: 'SOURCE_CHANGED: source changed', data: null, trace_id: '' }))
      .toEqual({ kind: 'SOURCE_CHANGED' });
    expect(classifyCloneFailure({ success: false, code: 409, message: 'COMMAND_MISMATCH: reused', data: null, trace_id: '' }))
      .toEqual({ kind: 'COMMAND_MISMATCH' });
    expect(classifyCloneFailure({ success: false, code: 503, message: 'provider secret', data: null, trace_id: '' }))
      .toEqual({ kind: 'UNKNOWN' });
  });
});
