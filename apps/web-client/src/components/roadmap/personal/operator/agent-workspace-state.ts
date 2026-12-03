import { isOperatorTaskId } from './learning-operator-state';

export type WorkspaceSelection =
  | { kind: 'empty' }
  | { kind: 'conversation'; conversationId: string; workflowTaskId?: string }
  | { kind: 'task'; taskId: string }
  | { kind: 'invalid'; message: string };

export type ComposerIntent =
  | { kind: 'chat' }
  | { kind: 'create-roadmap' }
  | { kind: 'workflow-input'; taskId: string }
  | { kind: 'workflow-feedback'; taskId: string }
  | { kind: 'proposal-edit'; taskId: string };

export type ParsedCommand =
  | { kind: 'create-roadmap'; goal: string }
  | { kind: 'chat'; text: string }
  | { kind: 'unknown-command'; command: string; argument: string };

export function isWorkspaceSubmitReady(input: {
  conversationId: string;
  loadedConversationId?: string;
  draftReady: boolean;
}): boolean {
  return input.draftReady && (!input.conversationId || input.loadedConversationId === input.conversationId);
}

export function parseWorkspaceCommand(raw: string): ParsedCommand {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) {
    return { kind: 'chat', text: raw };
  }
  const spaceIndex = trimmed.search(/\s/u);
  const command = spaceIndex === -1 ? trimmed : trimmed.slice(0, spaceIndex);
  const argument = spaceIndex === -1 ? '' : trimmed.slice(spaceIndex + 1).trim();
  if (command === '/create-roadmap') {
    return { kind: 'create-roadmap', goal: argument };
  }
  return { kind: 'unknown-command', command, argument };
}

export type NormalizedWorkspaceUrl = WorkspaceSelection & {
  canonicalQuery?: string;
  shouldReplace?: boolean;
};

export function normalizeWorkspaceUrlParams(params: Record<string, string | string[] | undefined>): NormalizedWorkspaceUrl {
  const first = (key: string) => {
    const val = params[key];
    return Array.isArray(val) ? val[0] : val;
  };
  const rawTask = first('task');
  const rawConv = first('conversation');
  const rawWorkflow = first('workflow');
  const rawMode = first('mode');
  const rawView = first('view');

  if (rawTask && rawConv) {
    return { kind: 'invalid', message: 'Chỉ mở một hội thoại hoặc một yêu cầu lộ trình mỗi lần.' };
  }

  const hasLegacyParams = rawMode !== undefined || rawView !== undefined;
  if (rawConv !== undefined) {
    if (!isOperatorTaskId(rawConv)) {
      return { kind: 'invalid', message: 'Không thể mở hội thoại theo liên kết này.' };
    }
    const validWorkflow = rawWorkflow && isOperatorTaskId(rawWorkflow) ? rawWorkflow : undefined;
    const query = validWorkflow ? `?conversation=${rawConv}&workflow=${validWorkflow}` : `?conversation=${rawConv}`;
    return {
      kind: 'conversation',
      conversationId: rawConv,
      ...(validWorkflow ? { workflowTaskId: validWorkflow } : {}),
      canonicalQuery: query,
      shouldReplace: hasLegacyParams || (rawWorkflow !== undefined && !validWorkflow),
    };
  }

  if (rawTask !== undefined) {
    if (!isOperatorTaskId(rawTask)) {
      return { kind: 'invalid', message: 'Không thể mở yêu cầu lộ trình theo liên kết này.' };
    }
    return {
      kind: 'task',
      taskId: rawTask,
      canonicalQuery: `?task=${rawTask}`,
      shouldReplace: hasLegacyParams,
    };
  }

  return {
    kind: 'empty',
    canonicalQuery: '',
    shouldReplace: hasLegacyParams || rawWorkflow !== undefined,
  };
}

export function verifyWorkflowLinkage(input: {
  requestedConversationId: string;
  requestedWorkflowTaskId: string;
  loadedConversationTurns: ReadonlyArray<{
    actionRef?: { kind: string; taskId: string } | null;
    actionRecovery?: { taskId?: string | null } | null;
  }>;
  loadedTaskOrigin?: { conversationId: string; turnId: string } | null;
}): { linked: true; taskId: string } | { linked: false } {
  if (input.loadedTaskOrigin?.conversationId === input.requestedConversationId) {
    return { linked: true, taskId: input.requestedWorkflowTaskId };
  }
  const matchesLoadedTurn = input.loadedConversationTurns.some(
    (turn) =>
      turn.actionRef?.taskId === input.requestedWorkflowTaskId
      || turn.actionRecovery?.taskId === input.requestedWorkflowTaskId,
  );
  if (matchesLoadedTurn) {
    return { linked: true, taskId: input.requestedWorkflowTaskId };
  }
  return { linked: false };
}

export function composeSlotFromIntent(intent: ComposerIntent): 'COMPANION' | 'OPERATOR' {
  return intent.kind === 'chat' ? 'COMPANION' : 'OPERATOR';
}

export function canRecoverRoadmapAction(
  recovery: {
    requestId?: string;
    reviewedGoal?: string;
    phase: string;
    recoveryAvailable: boolean;
    taskId?: string;
    expectedRevision?: number;
    operatorConsent?: { accepted: true; termsVersion: string; profileVersion: string };
  } | null | undefined,
  operatorEnabled: boolean,
): boolean {
  if (!recovery || !recovery.recoveryAvailable) return false;
  if (recovery.phase === 'BOUND') return isOperatorTaskId(recovery.taskId);
  if (recovery.phase !== 'PREPARED') return false;
  if (isOperatorTaskId(recovery.taskId)) return true;
  return operatorEnabled && recovery.expectedRevision !== undefined && Boolean(recovery.operatorConsent?.accepted);
}

export function resetWorkspaceStateForActorSwitch() {
  return {
    conversationId: null as string | null,
    conversation: null,
    activeTaskId: null as string | null,
    selectedTask: null,
    intent: { kind: 'chat' } as ComposerIntent,
    contextRefs: [] as unknown[],
    selectedSkillRoadmapIds: [] as string[],
    proposalEdit: null,
    companionConsentAccepted: false,
    operatorConsentAccepted: false,
    backupConsentAccepted: false,
    pendingSubmit: null,
    error: '',
  };
}

/** Avoids rehydrating a standalone OPERATOR draft task whenever viewing a Companion conversation. */
export function shouldRestoreOperatorDraftTask(input: {
  requestedTaskId?: string;
  requestedConversationId?: string;
  activeConversationId?: string;
  draftTaskId?: string;
  currentTaskId?: string;
}): boolean {
  if (!input.draftTaskId || input.requestedTaskId || input.currentTaskId) return false;
  if (input.requestedConversationId || input.activeConversationId) return false;
  return true;
}

/** Only persists an active or recovery-pending Operator task in the OPERATOR draft slot. */
export function shouldPersistOperatorTaskDraft(
  taskId: string,
  task: { status: string; outcome?: unknown; harness?: unknown; pendingAction?: unknown; kind?: string; proposal?: unknown } | null | undefined,
  needsRecovery: boolean,
): boolean {
  if (!taskId || !task) return false;
  if (needsRecovery) return true;
  return ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status);
}

/** Ensures a standalone Operator task never leaks into an unrelated Companion conversation timeline. */
export function shouldRenderStandaloneOperatorTask(input: {
  operatorTask: Pick<import('@lms/types').OperatorTaskView, 'pendingAction'> | null | undefined;
  conversationId: string;
  linkedInConversation: boolean;
}): boolean {
  if (!input.operatorTask || input.linkedInConversation) return false;
  if (!input.conversationId) return true;
  return input.operatorTask.pendingAction?.origin?.conversationId === input.conversationId;
}

/** Use the proposal title only when its workflow has focus. */
export function resolveWorkspaceHeaderTitle(input: {
  operatorTask: { proposal?: { title?: string } } | null | undefined;
  showStandaloneOperator: boolean;
}): string {
  if (input.showStandaloneOperator && input.operatorTask?.proposal?.title) {
    return input.operatorTask.proposal.title;
  }
  return 'NexEdu Learning Copilot';
}
