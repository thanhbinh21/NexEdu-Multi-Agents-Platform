import {
  extractCareerMentions,
  companionContextRefSchema,
  normalizeReturnIntent,
  type AiUnifiedHistoryRefV1,
  type AiUnifiedTaskRefV1,
  type CompanionContextRef,
  type OwnerRoadmapActionOperation,
  type PersonalRoadmapItemActionPreviewV2,
  type PersonalRoadmapView,
  type RoadmapDataset,
} from '@lms/types';
import { isOperatorTaskId } from './learning-operator-state';

const unifiedFocusKinds = ['session', 'artifact', 'job', 'workflow'] as const;

export type UnifiedWorkspaceFocus = { kind: (typeof unifiedFocusKinds)[number]; id: string };

export function parseStudyQuestionCountInput(value: string): { questionCount?: number; error?: string } {
  const trimmed = value.trim();
  if (!trimmed) return {};
  if (!/^\d+$/u.test(trimmed)) return { error: 'Số câu phải là số nguyên từ 1 đến 20.' };
  const questionCount = Number(trimmed);
  return Number.isSafeInteger(questionCount) && questionCount >= 1 && questionCount <= 20
    ? { questionCount }
    : { error: 'Số câu phải là số nguyên từ 1 đến 20.' };
}

export function personalizedStudyReviewGoal(topics: readonly { focusConcept: string; wrongCount: number }[], goal?: string): string | null {
  const concepts = [...new Set(topics.filter((topic) => topic.wrongCount > 0)
    .map((topic) => topic.focusConcept.trim()).filter(Boolean))].slice(0, 3);
  if (!concepts.length) return null;
  const scope = goal ? extractCareerMentions([{ kind: 'GOAL', text: goal }], undefined, 2) : [];
  const subject = scope.length === 1 && !concepts.some(concept => concept.toLowerCase().includes(scope[0]!.label.toLowerCase()))
    ? scope[0]!.label + ': ' : '';
  return `Ôn tiếp phần mình từng sai về ${subject}${concepts.join(', ')}`;
}

export function formatWorkspaceHistoryTimestamp(timestamp: string, now = new Date()): string {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return '';
  const timeZone = 'Asia/Ho_Chi_Minh';
  const dayKey = (value: Date) => new Intl.DateTimeFormat('en-CA', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone,
  }).format(value);
  const label = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit', month: '2-digit', timeZone,
  }).format(date);
  if (dayKey(date) !== dayKey(now)) return label;
  const time = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone,
  }).format(date);
  return `${label} · ${time}`;
}

export function selectActiveStudySessions<T extends { kind: string; id: string; status: string }>(items: readonly T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (item.kind !== 'STUDY_SESSION' || item.status !== 'ACTIVE' || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

export function selectWorkspaceTaskItems<T extends { kind?: string; sessionId?: string }>(
  items: readonly T[],
  activeSessionIds: ReadonlySet<string>,
): T[] {
  return items.filter((item) => item.kind !== 'STUDY_SESSION'
    && !(item.kind === 'STUDY_COACH' && item.sessionId && activeSessionIds.has(item.sessionId)));
}

export function selectUnifiedWorkspaceArchiveItems<T extends { kind: string }>(items: readonly T[]): T[] {
  return items.filter((item) => item.kind !== 'CONVERSATION');
}

export function workspaceProjectionRefreshInterval(input: { active: boolean; error: boolean }): number {
  return input.active || input.error ? 3_000 : 20_000;
}

export function workspaceProjectionRetryDelay(attempt: number, random = Math.random): number | null {
  const baseDelays = [2_000, 4_000, 8_000, 16_000, 30_000];
  const base = baseDelays[attempt - 1];
  if (base === undefined) return null;
  const jitter = 0.8 + Math.max(0, Math.min(1, random())) * 0.4;
  return Math.round(Math.min(30_000, base * jitter));
}

export type WorkspaceProjectionOwner = { actorId: string | null; generation: number };
export type WorkspaceProjectionState<T> = {
  owner: WorkspaceProjectionOwner;
  items: T[];
  nextCursor: string | null;
  loading: boolean;
  error: boolean;
};

export function isWorkspaceProjectionOwnerCurrent(
  owner: WorkspaceProjectionOwner,
  current: WorkspaceProjectionOwner,
): boolean {
  return owner.actorId === current.actorId && owner.generation === current.generation;
}

export function projectWorkspaceProjectionState<T>(
  state: WorkspaceProjectionState<T>,
  current: WorkspaceProjectionOwner,
): WorkspaceProjectionState<T> {
  if (isWorkspaceProjectionOwnerCurrent(state.owner, current)) return state;
  return { owner: current, items: [], nextCursor: null, loading: Boolean(current.actorId), error: false };
}

export function commitWorkspaceProjectionState<T>(
  state: WorkspaceProjectionState<T>,
  requestOwner: WorkspaceProjectionOwner,
  currentOwner: WorkspaceProjectionOwner,
  update: (current: WorkspaceProjectionState<T>) => Pick<WorkspaceProjectionState<T>, 'items' | 'nextCursor' | 'loading' | 'error'>,
): WorkspaceProjectionState<T> {
  if (!isWorkspaceProjectionOwnerCurrent(requestOwner, currentOwner)) return state;
  return { ...update(projectWorkspaceProjectionState(state, currentOwner)), owner: currentOwner };
}

export function mergeWorkspaceProjectionItems<T extends { kind: string; id: string }>(
  pageItems: readonly T[],
  trackedItems: readonly T[],
  scopedItems: readonly T[],
  failedConversationIds: ReadonlySet<string>,
): T[] {
  const items = new Map(pageItems.map((item) => [`${item.kind}:${item.id}`, item]));
  for (const item of scopedItems) items.set(`${item.kind}:${item.id}`, item);
  for (const item of trackedItems) {
    const key = `${item.kind}:${item.id}`;
    if (item.kind === 'CONVERSATION' && failedConversationIds.has(item.id) && !items.has(key)) items.set(key, item);
  }
  return [...items.values()];
}

export function clampWorkspaceSplitRatio(ratio: number, width: number): number | null {
  const dividerWidth = 12;
  const usableWidth = width - dividerWidth;
  if (usableWidth < 320 + 360) return null;
  const minChatRatio = 320 / usableWidth;
  const maxChatRatio = 1 - 360 / usableWidth;
  return Math.max(minChatRatio, Math.min(maxChatRatio, Number.isFinite(ratio) ? ratio : 0.5));
}

export type UnifiedWorkspaceFocusSourceKind = 'session' | 'artifact';
export type UnifiedWorkspaceFocusSource = { id: string; label: string };
export type UnifiedWorkspaceFocusSources = {
  conversationId: string;
  session?: UnifiedWorkspaceFocusSource;
  artifact?: UnifiedWorkspaceFocusSource;
};
export type UnifiedWorkspaceFocusSourceSelection = {
  kind: UnifiedWorkspaceFocusSourceKind;
  conversationId: string;
  id: string;
  label: string;
};
export type ItemReorderEditPreview = {
  planId: string;
  revision: number;
  operation: Extract<PersonalRoadmapItemActionPreviewV2['operation'], { kind: 'ITEM_REORDER' }>;
};

export function ownedEditMenuOperations(unified: boolean): OwnerRoadmapActionOperation[] {
  return unified
    ? ['RENAME_TITLE', 'ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER', 'EDIT_COMPOSED_STRUCTURE']
    : ['REMOVE_PLACEMENTS', 'RENAME_TITLE', 'REORDER_PLACEMENTS'];
}

export function resolveItemReorderPreviewLabels(
  edit: ItemReorderEditPreview,
  target: PersonalRoadmapView,
  dataset: RoadmapDataset | null,
): { placementLabels: Record<string, string>; groupLabels: Record<string, string> } | null {
  const { operation } = edit;
  if (target.id !== edit.planId || target.status !== 'ACTIVE' || target.revision !== edit.revision) return null;
  const group = target.document.groups.find((row) => row.id === operation.groupId);
  if (!group?.title.trim()) return null;

  const placements = target.document.placements.filter((row) => row.groupId === operation.groupId);
  const targetById = new Map(placements.map((row) => [row.id, row]));
  const beforeById = new Map(operation.before.map((row) => [row.placementId, row]));
  const afterById = new Map(operation.after.map((row) => [row.placementId, row]));
  if (!placements.length || beforeById.size !== operation.before.length || afterById.size !== operation.after.length
    || beforeById.size !== placements.length || afterById.size !== placements.length
    || placements.some((row) => beforeById.get(row.id)?.order !== row.order || !afterById.has(row.id))) return null;

  const placementLabels: Record<string, string> = {};
  for (const placement of placements) {
    const ref = placement.ref;
    const title = ref.kind === 'CANONICAL'
      ? target.resolutions.find((row) => row.itemId === ref.itemId)?.title
        ?? dataset?.items.find((row) => row.id === ref.itemId)?.title
      : target.document.privateItems.find((row) => row.id === ref.privateItemId)?.title;
    if (!title?.trim()) return null;
    placementLabels[placement.id] = title.trim();
  }

  return { placementLabels, groupLabels: { [group.id]: group.title.trim() } };
}

export function selectUnifiedWorkspaceFocusSource(
  current: UnifiedWorkspaceFocusSources | null,
  next: UnifiedWorkspaceFocusSourceSelection,
): UnifiedWorkspaceFocusSources {
  const sameConversation = current?.conversationId === next.conversationId;
  const base = sameConversation ? current : { conversationId: next.conversationId };
  return next.kind === 'session'
    ? { ...base, session: { id: next.id, label: next.label } }
    : { ...base, artifact: { id: next.id, label: next.label } };
}

export function clearUnifiedWorkspaceFocusSource(
  current: UnifiedWorkspaceFocusSources | null,
  kind: UnifiedWorkspaceFocusSourceKind,
  id: string,
): UnifiedWorkspaceFocusSources | null {
  if (!current || current[kind]?.id !== id) return current;
  return kind === 'session'
    ? current.artifact ? { conversationId: current.conversationId, artifact: current.artifact } : null
    : current.session ? { conversationId: current.conversationId, session: current.session } : null;
}

export function unifiedWorkspaceFocusRequestRefs(
  sources: UnifiedWorkspaceFocusSources | null,
  conversationId: string,
): { selectedSessionId?: string; selectedArtifactId?: string } {
  if (sources?.conversationId !== conversationId) return {};
  return {
    ...(sources.session ? { selectedSessionId: sources.session.id } : {}),
    ...(sources.artifact ? { selectedArtifactId: sources.artifact.id } : {}),
  };
}

export type UnifiedWorkspaceUrl = {
  taskId?: string;
  conversationId?: string;
  requestRecoveryId?: string;
  focus?: UnifiedWorkspaceFocus;
  view?: 'history' | 'tasks' | 'preferences';
  preselect?: CompanionContextRef;
  returnTo?: string;
  invalidMessage?: string;
};

export const workspaceLinkUnavailable = 'Không thể mở nội dung theo liên kết này.';

export function unifiedHistoryHref(item: Pick<AiUnifiedHistoryRefV1, 'kind' | 'id' | 'conversationId' | 'openTarget'>): string | null {
  if (item.openTarget) {
    switch (item.openTarget.kind) {
      case 'LEGACY_RESEARCH_ARCHIVE':
        return '/ai';
      case 'LEGACY_OPERATOR_ARCHIVE':
        return `/my-roadmaps/operator?${new URLSearchParams({ task: item.openTarget.taskId })}`;
      case 'CONVERSATION':
        return `/ai?${new URLSearchParams({ conversation: item.openTarget.conversationId })}`;
      case 'SESSION':
        return `/ai?${new URLSearchParams({ conversation: item.openTarget.conversationId, session: item.openTarget.sessionId })}`;
      case 'ARTIFACT':
        return `/ai?${new URLSearchParams({ conversation: item.openTarget.conversationId, artifact: item.openTarget.artifactId })}`;
      case 'JOB':
        return `/ai?${new URLSearchParams({ conversation: item.openTarget.conversationId, job: item.openTarget.jobId })}`;
      case 'WORKFLOW':
        return `/ai?${new URLSearchParams({ conversation: item.openTarget.conversationId, workflow: item.openTarget.taskId })}`;
    }
  }
  if (item.kind === 'LEGACY_RESEARCH') return '/ai';
  if (item.kind === 'LEGACY_OPERATOR') return `/my-roadmaps/operator?${new URLSearchParams({ task: item.id })}`;
  if (item.kind === 'CONVERSATION') return `/ai?${new URLSearchParams({ conversation: item.id })}`;
  if (!item.conversationId) return null;
  const key = item.kind === 'STUDY_SESSION' ? 'session' : item.kind === 'ARTIFACT' ? 'artifact' : 'job';
  return `/ai?${new URLSearchParams({ conversation: item.conversationId, [key]: item.id })}`;
}

export function unifiedTaskHref(item: Pick<AiUnifiedTaskRefV1, 'id' | 'conversationId' | 'status' | 'artifactId' | 'openTarget' | 'sessionId' | 'workflowTaskId'> & { kind?: AiUnifiedTaskRefV1['kind'] }): string {
  if (item.openTarget) {
    if (item.status === 'COMPLETED' && item.artifactId) {
      return `/ai?${new URLSearchParams({ conversation: item.conversationId, artifact: item.artifactId })}`;
    }
    const href = unifiedHistoryHref({ kind: 'CHILD_TASK', id: item.id, conversationId: item.conversationId, openTarget: item.openTarget });
    if (href) return href;
  }
  const query = new URLSearchParams({ conversation: item.conversationId });
  if (item.kind === 'STUDY_SESSION') query.set('session', item.sessionId ?? item.id);
  else if (item.kind === 'ROADMAP_WORKFLOW') query.set('workflow', item.workflowTaskId ?? item.id);
  else if (item.status === 'COMPLETED' && item.artifactId) query.set('artifact', item.artifactId);
  else query.set('job', item.id);
  return `/ai?${query}`;
}

export function canStartWorkspaceConversation(
  engineVersion: 'UNIFIED_V1' | undefined,
  capabilities: { enabled?: boolean; unifiedEnabled?: boolean; unifiedConsentProfile?: unknown } | null,
): boolean {
  return engineVersion === 'UNIFIED_V1'
    ? capabilities?.unifiedEnabled === true && Boolean(capabilities.unifiedConsentProfile)
    : capabilities?.enabled === true;
}

export function canNavigateFromCompanionConversation(input: {
  busy: boolean;
  activeTurnPending: boolean;
  hasPending: boolean;
  actionPending: boolean;
  hasPendingFeedback: boolean;
}): boolean {
  return (!input.busy || input.activeTurnPending)
    && !input.hasPending
    && !input.actionPending
    && !input.hasPendingFeedback;
}

export function followWorkspaceUrlSelection(
  navigation: { seen: string; mount: number; local: string },
  selection: string,
) {
  if (navigation.seen === selection) return navigation;
  return { seen: selection, mount: navigation.mount + (navigation.local === selection ? 0 : 1), local: '' };
}

export function parseUnifiedWorkspaceUrl(params: URLSearchParams): UnifiedWorkspaceUrl {
  const query = params.toString();
  if (!normalizeReturnIntent(query ? `/ai?${query}` : '/ai')) return { invalidMessage: workspaceLinkUnavailable };

  const conversationId = params.get('conversation');
  const taskId = params.get('task');
  const requestRecoveryId = params.get('requestId');
  const focusKind = unifiedFocusKinds.find((kind) => params.has(kind));
  const focusId = focusKind ? params.get(focusKind) : null;
  const view = params.get('view');
  const returnTo = params.get('returnTo');
  const contextKind = params.get('contextKind');
  const context = contextKind && companionContextRefSchema.safeParse(contextKind === 'LESSON'
    ? { kind: contextKind, courseId: params.get('courseId'), lessonId: params.get('lessonId') }
    : { kind: contextKind, id: params.get('id'), ...(params.has('roadmapId') ? { roadmapId: params.get('roadmapId') } : {}) });
  if (context && !context.success) return { invalidMessage: workspaceLinkUnavailable };

  return {
    ...(conversationId ? { conversationId } : {}),
    ...(taskId ? { taskId } : {}),
    ...(requestRecoveryId ? { requestRecoveryId } : {}),
    ...(focusKind && focusId ? { focus: { kind: focusKind, id: focusId } } : {}),
    ...(view === 'history' || view === 'tasks' || view === 'preferences' ? { view } : {}),
    ...(returnTo ? { returnTo } : {}),
    ...(context ? { preselect: context.data } : {}),
  };
}

export type WorkspaceSelection =
  | { kind: 'empty' }
  | { kind: 'conversation'; conversationId: string; workflowTaskId?: string }
  | { kind: 'task'; taskId: string }
  | { kind: 'invalid'; message: string };

export type UnifiedWorkspaceEntryAction = 'chat' | 'roadmap' | 'analysis' | 'study';
export type UnifiedWorkspaceEntryEffect = 'CHAT_REQUEST' | 'ROADMAP_REQUEST' | 'ANALYSIS_SOURCE' | 'STUDY_REQUEST' | 'STUDY_SESSION';

export function resolveUnifiedWorkspaceEntryEffect(
  action: UnifiedWorkspaceEntryAction,
  hasConversation: boolean,
): UnifiedWorkspaceEntryEffect {
  if (action === 'study') return hasConversation ? 'STUDY_SESSION' : 'STUDY_REQUEST';
  return action === 'chat' ? 'CHAT_REQUEST'
    : action === 'roadmap' ? 'ROADMAP_REQUEST'
      : 'ANALYSIS_SOURCE';
}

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
  if (input.loadedTaskOrigin) {
    return input.loadedTaskOrigin.conversationId === input.requestedConversationId
      ? { linked: true, taskId: input.requestedWorkflowTaskId }
      : { linked: false };
  }
  const matchesLoadedTurn = input.loadedConversationTurns.some(
    (turn) =>
      (turn.actionRef?.kind === 'ROADMAP' && turn.actionRef.taskId === input.requestedWorkflowTaskId)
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
  workspaceTitle?: string;
}): string {
  if (input.workspaceTitle) return input.workspaceTitle;
  if (input.showStandaloneOperator && input.operatorTask?.proposal?.title) {
    return input.operatorTask.proposal.title;
  }
  return 'NexEdu Learning Copilot';
}

export function resolveComposerSubmitState(input: {
  actorId: string | null;
  usesUnifiedEngine: boolean;
  inWorkflowReply: boolean;
  composerIntentKind: ComposerIntent['kind'];
  composerSubmitReady: boolean;
  workflowBusy: boolean;
  workflowUnknown: boolean;
  operatorProposalEdited: boolean;
  companionCapabilitiesLoaded: boolean;
  companionCapabilitiesLoading: boolean;
  companionCapabilitiesEnabled: boolean;
  operatorCapabilitiesLoaded: boolean;
  operatorCapabilitiesEnabled: boolean;
  hasConversationOrFeedback: boolean;
  newConversationEnabled: boolean;
}): { canSubmit: boolean; blockedReason: string | null } {
  if (!input.actorId) {
    return { canSubmit: false, blockedReason: null };
  }
  if (input.workflowBusy) {
    return {
      canSubmit: false,
      blockedReason: 'Đang xử lý yêu cầu lộ trình hiện tại, vui lòng chờ hoàn tất.',
    };
  }
  if (input.workflowUnknown) {
    return {
      canSubmit: false,
      blockedReason: 'Yêu cầu lộ trình đang cần kiểm tra lại trạng thái trước khi gửi tiếp.',
    };
  }
  if (!input.composerSubmitReady) {
    return {
      canSubmit: false,
      blockedReason: 'Đang đồng bộ hội thoại và bản nháp, vui lòng chờ trong giây lát.',
    };
  }
  if (input.inWorkflowReply) {
    if (input.operatorProposalEdited) {
      return {
        canSubmit: false,
        blockedReason: 'Hãy cập nhật bản xem trước hoặc bỏ thay đổi trước khi nhắn tiếp.',
      };
    }
    if (!input.operatorCapabilitiesLoaded) {
      return {
        canSubmit: false,
        blockedReason: 'Đang kiểm tra trạng thái tính năng lập lộ trình...',
      };
    }
    if (!input.operatorCapabilitiesEnabled) {
      return {
        canSubmit: false,
        blockedReason: 'Tính năng điều chỉnh lộ trình đang tạm thời chưa sẵn sàng. Vui lòng thử lại sau ít giây.',
      };
    }
    return { canSubmit: true, blockedReason: null };
  }

  if (!input.companionCapabilitiesLoaded) {
    return {
      canSubmit: false,
      blockedReason: input.companionCapabilitiesLoading
        ? 'Đang kiểm tra trạng thái trợ lý AI...'
        : 'Không tải được trạng thái trợ lý. Vui lòng thử lại.',
    };
  }
  if (!input.companionCapabilitiesEnabled) {
    return {
      canSubmit: false,
      blockedReason: 'Trợ lý AI đang tạm thời chưa sẵn sàng. Vui lòng thử lại sau ít giây.',
    };
  }
  if (!input.hasConversationOrFeedback && !input.newConversationEnabled) {
    return {
      canSubmit: false,
      blockedReason: 'Chưa thể mở hội thoại mới lúc này. Bạn vẫn có thể xem lại lịch sử hội thoại.',
    };
  }
  if (!input.usesUnifiedEngine && input.composerIntentKind === 'create-roadmap') {
    if (!input.operatorCapabilitiesLoaded) {
      return {
        canSubmit: false,
        blockedReason: 'Đang kiểm tra trạng thái tính năng lập lộ trình...',
      };
    }
    if (!input.operatorCapabilitiesEnabled) {
      return {
        canSubmit: false,
        blockedReason: 'Tính năng lập lộ trình đang tạm thời chưa sẵn sàng. Vui lòng thử lại sau ít giây.',
      };
    }
  }
  return { canSubmit: true, blockedReason: null };
}
