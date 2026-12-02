import { describe, expect, it } from 'vitest';
import {
  canRecoverRoadmapAction,
  composeSlotFromIntent,
  isWorkspaceSubmitReady,
  normalizeWorkspaceUrlParams,
  parseWorkspaceCommand,
  resetWorkspaceStateForActorSwitch,
  verifyWorkflowLinkage,
} from './agent-workspace-state';

const convId = '11111111-1111-4111-8111-111111111111';
const convOther = '22222222-2222-4222-8222-222222222222';
const taskId = '33333333-3333-4333-8333-333333333333';
const taskOther = '44444444-4444-4444-8444-444444444444';

describe('agent-workspace-state', () => {
  it('waits for draft and selected conversation hydration before enabling submit', () => {
    expect(isWorkspaceSubmitReady({ conversationId: convId, loadedConversationId: undefined, draftReady: true })).toBe(false);
    expect(isWorkspaceSubmitReady({ conversationId: convId, loadedConversationId: convOther, draftReady: true })).toBe(false);
    expect(isWorkspaceSubmitReady({ conversationId: convId, loadedConversationId: convId, draftReady: false })).toBe(false);
    expect(isWorkspaceSubmitReady({ conversationId: convId, loadedConversationId: convId, draftReady: true })).toBe(true);
    expect(isWorkspaceSubmitReady({ conversationId: '', loadedConversationId: undefined, draftReady: true })).toBe(true);
  });

  it('parses /create-roadmap commands only at start of trimmed text outside code fences and quotes', () => {
    expect(parseWorkspaceCommand('  /create-roadmap   Học SQL phân tích dữ liệu  ')).toEqual({
      kind: 'create-roadmap',
      goal: 'Học SQL phân tích dữ liệu',
    });
    expect(parseWorkspaceCommand('/create-roadmap')).toEqual({
      kind: 'create-roadmap',
      goal: '',
    });
    expect(parseWorkspaceCommand('Hãy dùng `/create-roadmap Học SQL` cho mình')).toEqual({
      kind: 'chat',
      text: 'Hãy dùng `/create-roadmap Học SQL` cho mình',
    });
    expect(parseWorkspaceCommand('```\n/create-roadmap SQL\n```')).toEqual({
      kind: 'chat',
      text: '```\n/create-roadmap SQL\n```',
    });
    expect(parseWorkspaceCommand('> /create-roadmap SQL')).toEqual({
      kind: 'chat',
      text: '> /create-roadmap SQL',
    });
    expect(parseWorkspaceCommand('/model gemini-3.8')).toEqual({
      kind: 'unknown-command',
      command: '/model',
      argument: 'gemini-3.8',
    });
  });

  it('normalizes legacy query params once and rejects ambiguous ?conversation&task pairs', () => {
    expect(normalizeWorkspaceUrlParams({ conversation: convId, mode: 'COMPANION' })).toEqual({
      kind: 'conversation',
      conversationId: convId,
      canonicalQuery: `?conversation=${convId}`,
      shouldReplace: true,
    });
    expect(normalizeWorkspaceUrlParams({ task: taskId, mode: 'OPERATOR', view: 'tasks' })).toEqual({
      kind: 'task',
      taskId,
      canonicalQuery: `?task=${taskId}`,
      shouldReplace: true,
    });
    expect(normalizeWorkspaceUrlParams({ conversation: convId, workflow: taskId })).toEqual({
      kind: 'conversation',
      conversationId: convId,
      workflowTaskId: taskId,
      canonicalQuery: `?conversation=${convId}&workflow=${taskId}`,
      shouldReplace: false,
    });
    expect(normalizeWorkspaceUrlParams({ conversation: convId, task: taskId })).toEqual({
      kind: 'invalid',
      message: 'Chỉ mở một hội thoại hoặc một yêu cầu lộ trình mỗi lần.',
    });
  });

  it('verifies ?conversation=C&workflow=T linkage from server proof even outside initial 50 turns', () => {
    expect(verifyWorkflowLinkage({
      requestedConversationId: convId,
      requestedWorkflowTaskId: taskId,
      loadedConversationTurns: [],
      loadedTaskOrigin: { conversationId: convId, turnId: '55555555-5555-4555-8555-555555555555' },
    })).toEqual({ linked: true, taskId });

    expect(verifyWorkflowLinkage({
      requestedConversationId: convId,
      requestedWorkflowTaskId: taskId,
      loadedConversationTurns: [
        { actionRef: { kind: 'ROADMAP', taskId } },
      ],
    })).toEqual({ linked: true, taskId });

    expect(verifyWorkflowLinkage({
      requestedConversationId: convId,
      requestedWorkflowTaskId: taskId,
      loadedConversationTurns: [],
      loadedTaskOrigin: { conversationId: convOther, turnId: '55555555-5555-4555-8555-555555555555' },
    })).toEqual({ linked: false });

    expect(verifyWorkflowLinkage({
      requestedConversationId: convId,
      requestedWorkflowTaskId: taskOther,
      loadedConversationTurns: [],
    })).toEqual({ linked: false });
  });

  it('maps ComposerIntent deterministically to the two server draft slots and supports exact/lookup recovery', () => {
    expect(composeSlotFromIntent({ kind: 'chat' })).toBe('COMPANION');
    expect(composeSlotFromIntent({ kind: 'create-roadmap' })).toBe('OPERATOR');
    expect(composeSlotFromIntent({ kind: 'workflow-input', taskId })).toBe('OPERATOR');
    expect(composeSlotFromIntent({ kind: 'workflow-feedback', taskId })).toBe('OPERATOR');
    expect(composeSlotFromIntent({ kind: 'proposal-edit', taskId })).toBe('OPERATOR');

    expect(canRecoverRoadmapAction({
      requestId: '66666666-6666-4666-8666-666666666666',
      phase: 'PREPARED',
      reviewedGoal: 'Học SQL',
      recoveryAvailable: true,
      expectedRevision: 3,
      operatorConsent: { termsVersion: 't1', profileVersion: 'p1', accepted: true },
    }, true)).toBe(true);

    expect(canRecoverRoadmapAction({
      requestId: '66666666-6666-4666-8666-666666666666',
      phase: 'PREPARED',
      reviewedGoal: 'Học SQL',
      recoveryAvailable: true,
      expectedRevision: 3,
      operatorConsent: { termsVersion: 't1', profileVersion: 'p1', accepted: true },
    }, false)).toBe(false);

    expect(canRecoverRoadmapAction({
      requestId: '66666666-6666-4666-8666-666666666666',
      phase: 'PREPARED',
      reviewedGoal: 'Học SQL',
      recoveryAvailable: true,
      taskId,
    }, false)).toBe(true);
  });

  it('resets ephemeral selection, caches, consent, and proposal state completely on actor switch', () => {
    const reset = resetWorkspaceStateForActorSwitch();
    expect(reset).toEqual({
      conversationId: null,
      conversation: null,
      activeTaskId: null,
      selectedTask: null,
      intent: { kind: 'chat' },
      contextRefs: [],
      selectedSkillRoadmapIds: [],
      proposalEdit: null,
      companionConsentAccepted: false,
      operatorConsentAccepted: false,
      backupConsentAccepted: false,
      pendingSubmit: null,
      error: '',
    });
  });
});
