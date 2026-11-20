import { describe, expect, it, vi } from 'vitest';
import { canRebindExistingRoadmapAction, findOperatorTaskHandoff, operatorConfirmationBody, canConfirmOperatorTask, canResumeOperatorTask, canSendOperatorFeedback, canSubmitOperatorInput, isOperatorAuthContextChanged, isOperatorTaskActive, isOperatorTaskLiveStatus, isOperatorTaskId, operatorAutoPollDelay, operatorCommandHasTask, operatorCommandErrorMessage, operatorCommandRejectionMessage, operatorTaskNeedsRecovery, operatorTraceSummary, operatorVisibleStatus, readOperatorRecovery, readOperatorTaskId } from './learning-operator-state';
import type { OperatorTaskView } from '@lms/types';
import { agentBackupConsent, agentConsentVersion, formatOperatorSourceRefs, moveOperatorSkill, readOperatorProposalDraft } from './learning-operator-state';

describe('explicit backup export consent', () => {
  it('does not widen an accepted primary-only grant when backup becomes available', () => {
    const primary = { profileVersion: 'primary', termsVersion: 'primary-terms' };
    const withBackup = { ...primary, backupConsentProfile: { profileVersion: 'backup-route-hash', termsVersion: 'backup-terms', disclosure: 'Approved backup export' } };
    expect(agentBackupConsent(withBackup, agentConsentVersion(primary))).toBeUndefined();
    const acceptedVersion = agentConsentVersion(withBackup);
    expect(agentBackupConsent(withBackup, acceptedVersion)).toEqual({ accepted: true,
      profileVersion: 'backup-route-hash', termsVersion: 'backup-terms' });
    expect(agentBackupConsent({ ...withBackup, backupConsentProfile: { ...withBackup.backupConsentProfile,
      profileVersion: 'different-route' } }, acceptedVersion)).toBeUndefined();
    expect(agentBackupConsent({ ...withBackup, backupConsentProfile: { ...withBackup.backupConsentProfile,
      termsVersion: 'new-terms' } }, acceptedVersion)).toBeUndefined();
    expect(agentBackupConsent({ ...withBackup, termsVersion: 'new-primary-terms' }, acceptedVersion)).toBeUndefined();
    expect(agentBackupConsent(primary, agentConsentVersion(primary))).toBeUndefined();
  });
});

const task = (overrides: Partial<OperatorTaskView> = {}): OperatorTaskView => ({
  taskId: 'ce75d596-89df-4ad2-a3ee-8f6b7bab9b5f', revision: 1, kind: 'GOAL_TO_SKILLS', status: 'WAITING_CONFIRMATION',
  executionMode: 'DETERMINISTIC', budget: { reservedUsdMicros: '0', actualUsdMicros: '0' }, counters: { decisions: 1, tools: 2 }, toolTrace: [],
  proposal: { operationId: 'a8e2569d-1d13-430a-974e-c9aa35b9ae17', revision: 1, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64), operationStatus: 'DRAFT', skillRoadmapIds: [] },
  ...overrides,
});

describe('learning operator UI state', () => {
  it('gates new handoffs for live tasks without turning historical uncertainty labels into a permanent lock', () => {
    expect(isOperatorTaskLiveStatus('RUNNING')).toBe(true);
    expect(isOperatorTaskLiveStatus('WAITING_CONFIRMATION')).toBe(true);
    expect(isOperatorTaskLiveStatus('UNKNOWN')).toBe(false);
    expect(isOperatorTaskLiveStatus('PARTIAL')).toBe(false);
    expect(isOperatorTaskLiveStatus('COMPLETED')).toBe(false);
  });

  it('distinguishes WAITING_INPUT (/input) from WAITING_CONFIRMATION (/messages)', () => {
    expect(canSubmitOperatorInput(task({ executionMode: 'OPERATOR', status: 'WAITING_INPUT' }))).toBe(true);
    expect(canSubmitOperatorInput(task({ executionMode: 'OPERATOR', status: 'WAITING_CONFIRMATION' }))).toBe(false);
    expect(canSendOperatorFeedback(task({ executionMode: 'OPERATOR', status: 'WAITING_CONFIRMATION' }))).toBe(true);
    expect(canSendOperatorFeedback(task({ executionMode: 'OPERATOR', status: 'WAITING_INPUT' }))).toBe(false);
  });

  it('finds a live task on later pages while keeping the newest recovery locator', async () => {
    const now = Date.parse('2026-11-18T12:00:00.000Z');
    const loadPage = vi.fn(async (cursor?: string) => cursor === 'cursor-2'
      ? { items: [
        { taskId: 'older-partial', status: 'PARTIAL', expiresAt: '2026-11-18T13:00:00.000Z' },
        { taskId: 'older-live', status: 'RUNNING', expiresAt: '2026-11-18T13:00:00.000Z' },
      ] }
      : { items: [{ taskId: 'newest-unknown', status: 'UNKNOWN', expiresAt: '2026-11-18T10:00:00.000Z' }], nextCursor: 'cursor-2' });

    await expect(findOperatorTaskHandoff(loadPage, now)).resolves.toEqual({ activeTaskId: 'older-live', recoveryTaskId: 'newest-unknown' });
    expect(loadPage).toHaveBeenNthCalledWith(1, undefined);
    expect(loadPage).toHaveBeenNthCalledWith(2, 'cursor-2');

    await expect(findOperatorTaskHandoff(async () => ({ items: [], nextCursor: 'same-cursor' }), now))
      .rejects.toThrow('Repeated active-task cursor');
  });

  it('restores ordered Skill edits only for the exact current CREATE preview', () => {
    const current = task();
    const order = ['roadmap.python', 'roadmap.sql'];
    const reordered = moveOperatorSkill(order, 1, -1);
    expect(reordered).toEqual(['roadmap.sql', 'roadmap.python']);
    expect(order).toEqual(['roadmap.python', 'roadmap.sql']);
    expect(moveOperatorSkill(order, 0, -1)).toBe(order);
    const draft = { taskRevision: current.revision, operationId: current.proposal!.operationId,
      proposalRevision: current.proposal!.revision, title: 'Dữ liệu', skillRoadmapIds: reordered };
    const raw = JSON.stringify(draft);
    expect(readOperatorProposalDraft(raw, current)).toEqual({ title: 'Dữ liệu', skillRoadmapIds: reordered });
    expect(readOperatorProposalDraft(raw, { ...current, revision: 2 })).toBeNull();
    expect(readOperatorProposalDraft(raw, { ...current, status: 'COMPLETED' })).toBeNull();
    expect(readOperatorProposalDraft(raw, { ...current, kind: 'EDIT_OWNED_ROADMAP' })).toBeNull();
    expect(readOperatorProposalDraft(raw, { ...current, proposal: { ...current.proposal!, revision: 2 } })).toBeNull();
    expect(readOperatorProposalDraft(JSON.stringify({ ...draft, skillRoadmapIds: ['roadmap.sql', 'roadmap.sql'] }), current)).toBeNull();
    expect(readOperatorProposalDraft(JSON.stringify({ ...draft, title: '', skillRoadmapIds: [] }), current)).toEqual({ title: '', skillRoadmapIds: [] });
  });

  it('confirms only the exact edit target and refuses no-op or missing edit previews', () => {
    const current = task({ kind: 'EDIT_OWNED_ROADMAP', proposal: { ...task().proposal!, edit: {
      kind: 'EDIT_OWNED_ROADMAP', planId: '55555555-5555-4555-8555-555555555555', title: 'Java', status: 'ACTIVE', revision: 3,
      operation: { kind: 'RENAME_TITLE', beforeTitle: 'Java', afterTitle: 'Java Backend', noOp: false },
    } } });
    const pendingAction = { version: 1 as const, lane: 'OPERATOR' as const, operation: 'RENAME_TITLE' as const,
      origin: { conversationId: '11111111-1111-4111-8111-111111111111', turnId: current.taskId },
      targetRefs: [], expiresAt: '2026-11-06T12:00:00.000Z', state: 'WAITING_CONFIRMATION' as const,
      taskId: current.taskId, taskRevision: current.revision, operationId: current.proposal!.operationId,
      proposalRevision: current.proposal!.revision, recipeHash: current.proposal!.recipeHash, effectiveHash: current.proposal!.effectiveHash,
      planId: current.proposal!.edit!.planId, expectedRevision: 3 };
    expect(canConfirmOperatorTask({ ...current, pendingAction }, true)).toBe(true);
    expect(canConfirmOperatorTask(current, true)).toBe(true);
    expect(canConfirmOperatorTask({ ...current, pendingAction: { ...pendingAction, expectedRevision: 4 } }, true)).toBe(false);
    expect(canConfirmOperatorTask(task({ kind: 'EDIT_OWNED_ROADMAP' }), true)).toBe(false);
    expect(canConfirmOperatorTask({ ...current, pendingAction, proposal: { ...current.proposal!, edit: { ...current.proposal!.edit!,
      operation: { kind: 'RENAME_TITLE', beforeTitle: 'Java', afterTitle: 'Java', noOp: true } } } }, true)).toBe(false);
  });
  it('allows only a known existing task rebind to bypass the disabled availability gate', () => {
    const taskId = '11111111-1111-4111-8111-111111111111';
    expect(canRebindExistingRoadmapAction({ phase: 'PREPARED', recoveryAvailable: true, taskId })).toBe(true);
    expect(canRebindExistingRoadmapAction({ phase: 'BOUND', recoveryAvailable: true, taskId })).toBe(false);
    expect(canRebindExistingRoadmapAction({ phase: 'PREPARED', recoveryAvailable: false, taskId })).toBe(false);
    expect(canRebindExistingRoadmapAction({ phase: 'PREPARED', recoveryAvailable: true })).toBe(false);
    expect(canRebindExistingRoadmapAction({ phase: 'PREPARED', recoveryAvailable: true, taskId, expectedRevision: 1,
      operatorConsent: { accepted: true, termsVersion: 'terms', profileVersion: 'profile' } })).toBe(false);
  });

  it('distinguishes authentication-context changes from domain conflicts', () => {
    expect(isOperatorAuthContextChanged({ code: 401, data: null })).toBe(true);
    expect(isOperatorAuthContextChanged({ code: 409, data: null })).toBe(true);
    expect(isOperatorAuthContextChanged({ code: 409, data: { reason: 'STALE_TASK' } })).toBe(false);
  });

  it('recovers only a UUID task id from actor-scoped metadata', () => {
    expect(isOperatorTaskId(task().taskId)).toBe(true);
    expect(isOperatorTaskId('task-1')).toBe(false);
    expect(readOperatorTaskId(JSON.stringify({ taskId: task().taskId }))).toBe(task().taskId);
    expect(readOperatorTaskId(JSON.stringify({ taskId: task().taskId, goal: 'secret' }))).toBe(task().taskId);
    expect(readOperatorTaskId('{bad')).toBeNull();
    expect(readOperatorTaskId(JSON.stringify({ taskId: 'task-1' }))).toBeNull();
    expect(readOperatorRecovery(JSON.stringify({ requestId: task().taskId }))).toEqual({ requestId: task().taskId });
    expect(readOperatorRecovery(JSON.stringify({ requestId: 'secret-goal' }))).toBeNull();
  });

  it('requires the exact draft confirmation state and keeps nonterminal tasks active', () => {
    expect(canConfirmOperatorTask(task(), true)).toBe(true);
    expect(canConfirmOperatorTask(task(), false)).toBe(false);
    expect(canConfirmOperatorTask(task({ status: 'RUNNING' }), true)).toBe(false);
    expect(isOperatorTaskActive(task({ status: 'RUNNING' }))).toBe(true);
    expect(isOperatorTaskActive(task({ status: 'COMPLETED' }))).toBe(false);
    expect(operatorTaskNeedsRecovery(task({ status: 'PARTIAL' }))).toBe(true);
    expect(operatorTaskNeedsRecovery(task({ status: 'PARTIAL', outcome: { reason: 'OUTSIDE_SCOPE' } }))).toBe(false);
    expect(operatorTaskNeedsRecovery(task({ status: 'FAILED', outcome: { kind: 'UNKNOWN', reason: 'unverified' } }))).toBe(true);
    expect(operatorTaskNeedsRecovery(task({ status: 'COMPLETED', outcome: { kind: 'COMPLETE', reason: 'readback', planId: 'plan', committedRevision: 1, currentRevision: 1 } }))).toBe(false);
  });

  it('keeps PARTIAL unknown outcomes in original-operation recovery instead of offering a safe resume', () => {
    const unresolved = task({ status: 'PARTIAL', proposal: undefined, outcome: { reason: 'UNKNOWN_OUTCOME' } });
    expect(operatorTaskNeedsRecovery(unresolved)).toBe(true);
    expect(operatorAutoPollDelay(unresolved, 0)).toBe(15_000);
    expect(canResumeOperatorTask(unresolved)).toBe(false);
  });

  it('keeps an UNKNOWN task in lookup-only recovery even without optional harness metadata', () => {
    const unresolved = task({ status: 'UNKNOWN', outcome: undefined });
    expect(isOperatorTaskActive(unresolved)).toBe(true);
    expect(operatorTaskNeedsRecovery(unresolved)).toBe(true);
    expect(operatorAutoPollDelay(unresolved, 0)).toBe(15_000);
    expect(canResumeOperatorTask(unresolved)).toBe(false);
    expect(canConfirmOperatorTask(unresolved, true)).toBe(false);
  });

  it('uses the shared harness UNKNOWN state to preserve recovery before another task can start', () => {
    const unresolved = task({ status: 'FAILED', outcome: { reason: 'UNAVAILABLE' },
      harness: { version: 1, runId: task().taskId, phase: 'OPERATOR', state: 'UNKNOWN', availability: 'UNKNOWN',
        dispatchCertainty: 'UNKNOWN', resultStatus: 'UNKNOWN' } });
    expect(operatorTaskNeedsRecovery(unresolved)).toBe(true);
    expect(operatorVisibleStatus(unresolved)).toBe('UNKNOWN');
  });

  it('uses the projected pending action only when it exactly matches the current native proposal', () => {
    const current = task();
    const pendingAction = {
      version: 1 as const, lane: 'OPERATOR' as const, operation: 'CREATE' as const,
      origin: { conversationId: '11111111-1111-4111-8111-111111111111', turnId: current.taskId },
      targetRefs: [], expiresAt: '2026-11-02T12:00:00.000Z', state: 'WAITING_CONFIRMATION' as const,
      taskId: current.taskId, taskRevision: current.revision, operationId: current.proposal!.operationId,
      proposalRevision: current.proposal!.revision, recipeHash: current.proposal!.recipeHash, effectiveHash: current.proposal!.effectiveHash,
    };
    expect(canConfirmOperatorTask(task({ pendingAction }), true)).toBe(true);
    expect(canConfirmOperatorTask(task({ pendingAction: { ...pendingAction, taskRevision: 2 } }), true)).toBe(false);

    const unknown = task({ pendingAction: { ...pendingAction, state: 'UNKNOWN' } });
    expect(canConfirmOperatorTask(unknown, true)).toBe(false);
    expect(operatorTaskNeedsRecovery(unknown)).toBe(true);
    expect(operatorVisibleStatus(unknown)).toBe('UNKNOWN');
    expect(canResumeOperatorTask(task({ status: 'PARTIAL', outcome: { reason: 'NO_EFFECT_FENCED' }, pendingAction: { ...pendingAction, state: 'UNKNOWN' } }))).toBe(false);
  });

  it('offers explicit continuation only for the same confirmed operation after Owner proved no effect', () => {
    const fenced = task({ status: 'PARTIAL', outcome: { reason: 'NO_EFFECT_FENCED' }, proposal: {
      operationId: 'a8e2569d-1d13-430a-974e-c9aa35b9ae17', revision: 1, recipeHash: 'a'.repeat(64),
      effectiveHash: 'b'.repeat(64), operationStatus: 'CONFIRMED', skillRoadmapIds: [],
    } });
    expect(operatorTaskNeedsRecovery(fenced)).toBe(true);
    expect(canResumeOperatorTask(fenced)).toBe(true);
    expect(canResumeOperatorTask(task({ status: 'PARTIAL', outcome: { reason: 'UNKNOWN_OUTCOME' }, proposal: {
      ...fenced.proposal!, operationStatus: 'UNKNOWN',
    } }))).toBe(false);
  });

  it('keeps waiting tabs quiet and holds a 20-tab poll budget below the gateway limit', () => {
    expect(operatorAutoPollDelay(task({ status: 'WAITING_INPUT' }), 0)).toBeNull();
    expect(operatorAutoPollDelay(task({ status: 'WAITING_CONFIRMATION' }), 0)).toBeNull();
    expect(operatorAutoPollDelay(task({ status: 'RUNNING' }), 0)).toBe(4_000);
    expect(operatorAutoPollDelay(task({ status: 'VERIFYING' }), 0)).toBe(4_000);
    expect(operatorAutoPollDelay(task({ status: 'QUEUED' }), 0)).toBe(2_000);
    expect(operatorAutoPollDelay(task({ status: 'QUEUED' }), 4)).toBe(30_000);

    const callsPerMinute = (status: OperatorTaskView['status'], initialAttempt: number) => {
      let elapsed = 0;
      let calls = 0;
      let attempt = initialAttempt;
      while (elapsed < 60_000) {
        calls += 1;
        elapsed += operatorAutoPollDelay(task({ status }), attempt++) ?? 60_000;
      }
      return calls;
    };
    const steadyCalls = 2 * callsPerMinute('RUNNING', 0) + 18 * callsPerMinute('QUEUED', 4);
    expect(steadyCalls).toBeLessThan(100);
    expect(operatorCommandHasTask({ taskId: task().taskId, revision: 2, status: 'QUEUED' })).toBe(false);
    expect(operatorCommandHasTask(task())).toBe(true);
  });

  it('releases rejected commands with reason-specific recovery guidance but keeps uncertain failures retryable', () => {
    expect(operatorCommandRejectionMessage(409, { reason: 'STALE_PROPOSAL' })).toMatch(/đề xuất đã thay đổi/i);
    expect(operatorCommandRejectionMessage(429, { reason: 'QUOTA_EXCEEDED' })).toContain('giới hạn xử lý');
    expect(operatorCommandRejectionMessage(429, { reason: 'CAPACITY_UNAVAILABLE' })).toContain('tạm thời chưa khả dụng');
    expect(operatorCommandRejectionMessage(429, { reason: 'CAPACITY_UNAVAILABLE' })).not.toContain('giới hạn sử dụng');
    expect(operatorCommandRejectionMessage(429, { reason: 'PROVIDER_RATE_LIMITED' })).toContain('tạm giới hạn');
    expect(operatorCommandRejectionMessage(429, { reason: 'PROVIDER_RATE_LIMITED' })).not.toContain('Nhà cung cấp');
    expect(operatorCommandRejectionMessage(400, { reason: 'OUTSIDE_SCOPE' })).toContain('phạm vi đã chọn');
    expect(operatorCommandRejectionMessage(400, { reason: 'UNSUPPORTED_COVERAGE' })).toContain('phạm vi hẹp hơn');
    expect(operatorCommandRejectionMessage(409, { reason: 'ALREADY_PRESENT' })).toContain('đã có trong My Roadmap');
    expect(operatorCommandRejectionMessage(409, { reason: 'TITLE_CONFLICT' })).toContain('chọn tên khác');
    expect(operatorCommandRejectionMessage(400, { reason: 'UNAVAILABLE' })).not.toContain('Dịch vụ');
    expect(operatorCommandRejectionMessage(409, { reason: 'CONSENT_STALE' })).not.toContain('cấu hình');
    expect(operatorCommandRejectionMessage(503, null)).toBeNull();
    expect(operatorCommandRejectionMessage(0, null)).toBeNull();
    expect(operatorCommandErrorMessage(503, { message: 'raw internal failure' })).toBe('Chưa xác định được kết quả thao tác. Yêu cầu vẫn được giữ; hãy kiểm tra trạng thái trước khi tiếp tục.');
    expect(operatorCommandErrorMessage(503, { message: 'raw internal failure' })).not.toContain('raw internal failure');
  });

  it('requires a complete append delta before an ADD_SKILL proposal can be confirmed', () => {
    const append = {
      planId: 'target-plan', title: 'My Roadmap', revision: 3, skillRoadmapId: 'skill-docker', skillTitle: 'Docker',
      addedItems: [{ itemId: 'docker-basics', title: 'Docker cơ bản', groupTitle: 'Nền tảng' }], skippedExistingCount: 1,
    };
    expect(canConfirmOperatorTask(task({ proposal: { ...task().proposal!, append } }), true)).toBe(true);
    expect(canConfirmOperatorTask(task({ proposal: { ...task().proposal!, append: { ...append, addedItems: [] } } }), true)).toBe(false);
    expect(canConfirmOperatorTask(task({ proposal: { ...task().proposal!, append: undefined } }), true)).toBe(true);
  });

  it('backs off failed RUNNING and VERIFYING reads and resets the delay after a successful read', () => {
    expect(operatorAutoPollDelay(null, 0, 0)).toBe(2_000);
    expect(operatorAutoPollDelay(null, 0, 1)).toBe(4_000);
    expect(operatorAutoPollDelay(null, 0, 4)).toBe(30_000);
    for (const status of ['RUNNING', 'VERIFYING'] as const) {
      expect(operatorAutoPollDelay(task({ status }), 0, 0)).toBe(4_000);
      expect(operatorAutoPollDelay(task({ status }), 0, 1)).toBe(8_000);
      expect(operatorAutoPollDelay(task({ status }), 0, 2)).toBe(16_000);
      expect(operatorAutoPollDelay(task({ status }), 0, 3)).toBe(30_000);
      expect(operatorAutoPollDelay(task({ status }), 0, 0)).toBe(4_000);
    }
    expect(operatorAutoPollDelay(task({ status: 'WAITING_INPUT' }), 0, 3)).toBeNull();
  });

  it('renders only sanitized known tool steps and never echoes unknown trace fields', () => {
    expect(operatorTraceSummary({ name: 'search_skills', status: 'data', sourceRefs: ['ROADMAP:a'] })).toBe('Tìm Skill công khai: Đã tìm thấy nội dung (1 nguồn công khai).');
    expect(operatorTraceSummary({ name: 'provider raw thought', status: 'private response', sourceRefs: [] })).toBe('Một bước xử lý: Đã xử lý.');
  });

  it('allows chat turns while an OPERATOR task is waiting for input or proposal confirmation', () => {
    const prompted = task({ executionMode: 'OPERATOR', question: 'What would you like to change?' });
    expect(canSendOperatorFeedback(prompted)).toBe(true);
    expect(canSendOperatorFeedback(task({ ...prompted, executionMode: 'DETERMINISTIC' }))).toBe(false);
    expect(canSendOperatorFeedback(task({ ...prompted, status: 'WAITING_INPUT' }))).toBe(false);
    expect(canSubmitOperatorInput(task({ ...prompted, status: 'WAITING_INPUT' }))).toBe(true);
    expect(canSendOperatorFeedback(task({ executionMode: 'OPERATOR' }))).toBe(true);
    expect(canSendOperatorFeedback(task({ ...prompted, status: 'RUNNING' }))).toBe(false);
  });

  it('offers same-task resume only for bounded, owner-effect-free unavailable work', () => {
    expect(canResumeOperatorTask(task({ status: 'PARTIAL', proposal: undefined, outcome: { reason: 'UNAVAILABLE' } }))).toBe(true);
    expect(canResumeOperatorTask(task({ status: 'PARTIAL', proposal: undefined, outcome: { reason: 'CAPACITY_UNAVAILABLE' } }))).toBe(true);
    expect(canResumeOperatorTask(task({ status: 'PARTIAL', proposal: undefined, outcome: { reason: 'QUOTA_EXCEEDED' } }))).toBe(false);
    expect(operatorTaskNeedsRecovery(task({ status: 'PARTIAL', proposal: undefined, outcome: { reason: 'QUOTA_EXCEEDED' } }))).toBe(false);
    expect(canResumeOperatorTask(task({ status: 'PARTIAL', proposal: undefined, outcome: { reason: 'UNKNOWN_OUTCOME' } }))).toBe(false);
    expect(canResumeOperatorTask(task({ status: 'PARTIAL', proposal: undefined, outcome: { reason: 'NO_PROGRESS' } }))).toBe(false);
    expect(canResumeOperatorTask(task({ status: 'PARTIAL', outcome: { reason: 'UNAVAILABLE' } }))).toBe(false);
  });
});

it('builds the exact owner confirmation DTO from the current proposal', () => {
  const current = task();
  expect(operatorConfirmationBody(current, current.taskId)).toEqual({
    requestId: current.taskId, expectedTaskRevision: 1, operationId: current.proposal!.operationId,
    proposalRevision: 1, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64),
  });
  expect(() => operatorConfirmationBody(task({status: 'RUNNING'}), current.taskId)).toThrow();
});

it('gates GOAL_TO_SKILLS composer and EDIT_OWNED_ROADMAP button by their own supportedKinds', async () => {
  const { readFileSync } = await import('node:fs');
  const { canComposeOperatorGoal, canEditOwnedRoadmap } = await import('./learning-operator-state');
  const goalOnly = { enabled: true, supportedKinds: ['GOAL_TO_SKILLS' as const] };
  const both = { enabled: true, supportedKinds: ['GOAL_TO_SKILLS' as const, 'EDIT_OWNED_ROADMAP' as const] };
  const editOnly = { enabled: true, supportedKinds: ['EDIT_OWNED_ROADMAP' as const] };
  const disabled = { enabled: false, supportedKinds: ['GOAL_TO_SKILLS' as const, 'EDIT_OWNED_ROADMAP' as const] };

  expect(canComposeOperatorGoal(goalOnly)).toBe(true);
  expect(canComposeOperatorGoal(both)).toBe(true);
  expect(canComposeOperatorGoal(editOnly)).toBe(false);
  expect(canComposeOperatorGoal(disabled)).toBe(false);

  expect(canEditOwnedRoadmap(goalOnly)).toBe(false);
  expect(canEditOwnedRoadmap(both)).toBe(true);
  expect(canEditOwnedRoadmap(editOnly)).toBe(true);
  expect(canEditOwnedRoadmap(disabled)).toBe(false);

  const workflowSource = readFileSync(new URL('./use-operator-workflow.ts', import.meta.url), 'utf8');
  const workspaceSource = readFileSync(new URL('./agent-workspace.tsx', import.meta.url), 'utf8');
  const editorSource = readFileSync(new URL('./roadmap-proposal-editor.tsx', import.meta.url), 'utf8');
  expect(workflowSource).toContain('canEditOwnedRoadmap(capabilities)');
  expect(workspaceSource).toContain('canEditOwnedRoadmap(operatorWorkflow.capabilities)');
  expect(workspaceSource).toContain("'/my-roadmaps/operator'");
  expect(editorSource).not.toContain('>{roadmap.id}<');
  expect(editorSource).not.toContain("claim.sourceRefs.join(', ')");
  expect(operatorCommandRejectionMessage(409, { reason: 'PROVIDER_RESPONSE_INVALID' }))
    .toContain('chưa hợp lệ');
});

it('formats Operator canonical sourceRefs into friendly Vietnamese titles without raw IDs', () => {
  const dataset = {
    roadmaps: [{ id: 'roadmap.sql', title: 'SQL' }],
    items: [{ id: 'sql-joins', title: 'SQL Joins' }],
  };
  expect(formatOperatorSourceRefs(['ROADMAP:roadmap.sql', 'ITEM:sql-joins', 'SOURCE:raw-1', 'ROADMAP:roadmap.sql'], dataset))
    .toEqual(['SQL', 'SQL Joins', 'Tài liệu công khai']);
  expect(formatOperatorSourceRefs(['ROADMAP:unknown-id', 'ITEM:unknown-item'], null))
    .toEqual(['Skill công khai', 'Mục kiến thức']);
});
