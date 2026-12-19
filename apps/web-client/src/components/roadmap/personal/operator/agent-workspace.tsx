'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { BookOpen, ChevronDown, GraduationCap, Monitor, Moon, MoreHorizontal, PencilLine, Plus, SlidersHorizontal, Sparkles, Sun } from 'lucide-react';
import type { AiLearnerPreferenceValueV1, AiProfileBatchUpdateItemV2, AiProfileFieldKeyV2, AiProfileFieldViewV2, AiProfileViewV2, CompanionContextRef, OwnerRoadmapActionOperation, OwnerStructureEditChangeV3, PersonalRoadmapListResult, PersonalRoadmapView, ResolvedCompanionContext, RoadmapCatalogSnapshot } from '@lms/types';
import { hasTechnologyTopic, COMPANION_BOUNDS, aiProfileViewV2Schema, aiStudySessionViewV1Schema, companionContextRefSchema, companionConversationViewSchema, resolveStudyCount, withReturnIntent } from '@lms/types';
import { Agent1Avatar } from '@/components/ai/agent-identities';
import { AiWorkspaceAuthLoading, AiWorkspaceFrame } from '@/components/ai/ai-workspace-shell';
import {
  AI_WORKSPACE_THEME_LABELS,
  useAiWorkspaceTheme,
} from '@/components/research/ai-workspace-theme';
import { ResearchActivityDrawer } from '@/components/research/research-activity-drawer';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useHydrated } from '@/hooks/use-hydrated';
import { useAppSelector } from '@/lib/redux/hooks';
import { cn } from '@/lib/utils';
import { newPersonalCommandId, personalApi } from '../personal-client';
import { usePersonalActorId } from '../editor/personal-draft-provider';
import { AgentChatComposer } from './agent-chat-composer';
import { AgentChatTimeline } from './agent-chat-timeline';
import { AgentWorkspaceDraftStatus } from './agent-workspace-draft-status';
import { AgentWorkspaceSidebar } from './agent-workspace-sidebar';
import { StudyMemoryManager } from './study-memory-manager';
import {
  normalizeWorkspaceUrlParams,
  parseUnifiedWorkspaceUrl,
  isWorkspaceSubmitReady,
  canNavigateFromCompanionConversation,
  parseWorkspaceCommand,
  resolveComposerSubmitState,
  resolveWorkspaceHeaderTitle,
  shouldRenderStandaloneOperatorTask,
  clampWorkspaceSplitRatio,
  resolveUnifiedWorkspaceEntryEffect,
  parseStudyQuestionCountInput,
  ownedEditMenuOperations,
  verifyWorkflowLinkage,
  workspaceLinkUnavailable,
  type ComposerIntent,
  type UnifiedWorkspaceUrl,
} from './agent-workspace-state';
import { CompanionContextPicker } from './companion-context-picker';
import { isTaintedCompanionTurn } from './companion-turn-privacy';
import { canEditOwnedRoadmap, isOperatorTaskId } from './learning-operator-state';
import { safeFocusErrorMessage, UnifiedWorkspaceFocusPanel } from './unified-workspace-focus';
import { UnifiedWorkspaceHistory, UnifiedWorkspaceTaskList, useUnifiedWorkspaceHistory } from './unified-workspace-projections';
import { RoadmapWorkflowCard } from './roadmap-workflow-card';
import { useCompanionSession } from './use-companion-session';
import { useOperatorWorkflow } from './use-operator-workflow';

type WorkspaceParsedUrl = UnifiedWorkspaceUrl & {
  editMode?: boolean;
  editOperation?: string | null;
  editAssisted?: boolean;
  focusRoadmap?: boolean;
};

type WorkspacePath = '/ai' | '/my-roadmaps/operator';
type NavigateWorkspace = (params: URLSearchParams, push?: boolean, preserveSelection?: boolean) => void;
const ROADMAP_WORKFLOW_STAGE_LABELS: Record<string, string> = {
  BRIEF: 'Thu thập thông tin',
  DISCOVERY: 'Đang tạo bản xem trước',
  DRAFT: 'Bản xem trước sẵn sàng',
  WAITING_INPUT: 'Cần làm rõ thông tin',
  WAITING_CONFIRMATION: 'Sẵn sàng lưu lộ trình',
  VERIFYING: 'Đang lưu lộ trình',
  SAVED: 'Đã lưu lộ trình',
  UNKNOWN: 'Cần kiểm tra trạng thái',
};

const unifiedRoadmapPrompt = 'Giúp tôi lập lộ trình học cho mục tiêu sau: ';
const ownedEditOperationLabels: Record<OwnerRoadmapActionOperation, string> = {
  REMOVE_PLACEMENTS: 'Xóa mục đã chọn',
  RENAME_TITLE: 'Đổi tên lộ trình',
  REORDER_PLACEMENTS: 'Sắp xếp mục trong nhóm',
  ITEM_ADD: 'Thêm mục từ lộ trình công khai',
  ITEM_REMOVE: 'Xóa tối đa 20 mục đã chọn',
  ITEM_UPDATE: 'Cập nhật một mục',
  ITEM_REORDER: 'Sắp xếp tối đa 20 mục trong nhóm',
  EDIT_COMPOSED_STRUCTURE: 'Tổ chức lại giai đoạn & mục',
};

export function openItemEditDecisionInWorkspace(
  openOwnedEditForTarget: (
    planId: string,
    mode: OwnerRoadmapActionOperation,
    summary?: string,
    turnBinding?: { conversationId: string; turnId: string; conversationRevision: number },
    structureChanges?: OwnerStructureEditChangeV3[],
  ) => void,
  setOwnedEditStructureChanges: (changes: OwnerStructureEditChangeV3[]) => void,
  decision: {
    target: { planId: string };
    operation: OwnerRoadmapActionOperation;
    summary: string;
    changes?: OwnerStructureEditChangeV3[];
  },
  turnBinding?: { conversationId: string; turnId: string; conversationRevision: number },
) {
  openOwnedEditForTarget(decision.target.planId, decision.operation, decision.summary, turnBinding, decision.changes);
  // Opening the generic editor loads the roadmap and clears its draft state; restore this trusted decision afterward.
  setOwnedEditStructureChanges(decision.changes ?? []);
}

export function workspaceDialogFocusTrapOptions(menuTriggerRef: { current: HTMLElement | null }) {
  return { setReturnFocus: () => menuTriggerRef.current ?? false };
}

function ComposedStructureEditFields({
  plan,
  changes,
  onChange,
  placementLabel,
}: {
  plan: PersonalRoadmapView;
  changes: OwnerStructureEditChangeV3[];
  onChange: (next: OwnerStructureEditChangeV3[]) => void;
  placementLabel: (placementId: string) => string;
}) {
  const [kind, setKind] = useState<'GROUP_ADD' | 'GROUP_RENAME' | 'PLACEMENT_MOVE' | 'GROUP_REMOVE_EMPTY'>('GROUP_ADD');
  const [groupTitle, setGroupTitle] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState(plan.document.groups[0]?.id ?? '');
  const [afterGroupId, setAfterGroupId] = useState<string>('END');
  const [selectedPlacementId, setSelectedPlacementId] = useState(plan.document.placements[0]?.id ?? '');
  const [targetGroupId, setTargetGroupId] = useState(plan.document.groups[0]?.id ?? '');

  const groupTitleById = useCallback(
    (id: string) => plan.document.groups.find((group) => group.id === id)?.title ?? 'Giai đoạn đã chọn',
    [plan.document.groups],
  );

  const emptyGroups = useMemo(
    () => plan.document.groups.filter((group) => !plan.document.placements.some((p) => p.groupId === group.id)),
    [plan.document.groups, plan.document.placements],
  );

  const describeChange = (change: OwnerStructureEditChangeV3) => {
    if (change.kind === 'GROUP_ADD') return `Thêm giai đoạn "${change.title}"`;
    if (change.kind === 'GROUP_RENAME') return `Đổi tên "${groupTitleById(change.groupId)}" → "${change.title}"`;
    if (change.kind === 'GROUP_MOVE') return `Di chuyển giai đoạn "${groupTitleById(change.groupId)}"`;
    if (change.kind === 'GROUP_REMOVE_EMPTY') return `Xóa giai đoạn trống "${groupTitleById(change.groupId)}"`;
    const destLabel = change.groupRef.kind === 'EXISTING' ? groupTitleById(change.groupRef.id) : change.groupRef.id;
    return `Chuyển "${placementLabel(change.placementId)}" → "${destLabel}"`;
  };

  const addChange = () => {
    if (changes.length >= 28) return;
    if (kind === 'GROUP_ADD') {
      const trimmed = groupTitle.trim();
      if (!trimmed) return;
      const existingKeys = new Set(changes.filter((c): c is Extract<OwnerStructureEditChangeV3, { kind: 'GROUP_ADD' }> => c.kind === 'GROUP_ADD').map((c) => c.key));
      let idx = changes.length + 1;
      while (existingKeys.has(`stage-${idx}`)) idx += 1;
      onChange([
        ...changes,
        {
          kind: 'GROUP_ADD',
          key: `stage-${idx}`,
          title: trimmed,
          ...(afterGroupId === 'START' ? { afterGroupId: null } : afterGroupId !== 'END' ? { afterGroupId } : {}),
        },
      ]);
      setGroupTitle('');
      return;
    }
    if (kind === 'GROUP_RENAME') {
      const trimmed = groupTitle.trim();
      if (!selectedGroupId || !trimmed) return;
      onChange([...changes, { kind: 'GROUP_RENAME', groupId: selectedGroupId, title: trimmed }]);
      setGroupTitle('');
      return;
    }
    if (kind === 'PLACEMENT_MOVE') {
      if (!selectedPlacementId || !targetGroupId) return;
      onChange([...changes, { kind: 'PLACEMENT_MOVE', placementId: selectedPlacementId, groupRef: { kind: 'EXISTING', id: targetGroupId } }]);
      return;
    }
    if (kind === 'GROUP_REMOVE_EMPTY' && emptyGroups.some((g) => g.id === selectedGroupId)) {
      onChange([...changes, { kind: 'GROUP_REMOVE_EMPTY', groupId: selectedGroupId }]);
    }
  };

  return (
    <div className="grid gap-3 rounded-lg border border-border/70 p-3 text-xs">
      <div className="grid gap-2 sm:grid-cols-2">
        <label htmlFor="owned-edit-struct-kind" className="grid gap-1 font-medium">
          Loại thay đổi
          <select
            id="owned-edit-struct-kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as typeof kind)}
            className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
          >
            <option value="GROUP_ADD">Thêm giai đoạn mới</option>
            <option value="GROUP_RENAME">Đổi tên giai đoạn</option>
            <option value="PLACEMENT_MOVE">Chuyển mục sang giai đoạn khác</option>
            <option value="GROUP_REMOVE_EMPTY">Xóa giai đoạn trống</option>
          </select>
        </label>

        {kind === 'GROUP_ADD' && (
          <>
            <label htmlFor="owned-edit-struct-after" className="grid gap-1 font-medium">
              Vị trí giai đoạn
              <select
                id="owned-edit-struct-after"
                value={afterGroupId}
                onChange={(e) => setAfterGroupId(e.target.value)}
                className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
              >
                <option value="END">Cuối lộ trình</option>
                <option value="START">Đầu lộ trình</option>
                {plan.document.groups.map((group) => (
                  <option key={group.id} value={group.id}>Sau: {group.title}</option>
                ))}
              </select>
            </label>
            <label htmlFor="owned-edit-struct-title" className="grid gap-1 font-medium sm:col-span-2">
              Tên giai đoạn mới
              <Input
                id="owned-edit-struct-title"
                maxLength={200}
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                placeholder="Ví dụ: Giai đoạn thực hành dự án"
              />
            </label>
          </>
        )}

        {kind === 'GROUP_RENAME' && (
          <>
            <label htmlFor="owned-edit-struct-group" className="grid gap-1 font-medium">
              Giai đoạn cần đổi tên
              <select
                id="owned-edit-struct-group"
                value={selectedGroupId}
                onChange={(e) => setSelectedGroupId(e.target.value)}
                className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
              >
                {plan.document.groups.map((group) => (
                  <option key={group.id} value={group.id}>{group.title}</option>
                ))}
              </select>
            </label>
            <label htmlFor="owned-edit-struct-rename" className="grid gap-1 font-medium sm:col-span-2">
              Tên mới cho giai đoạn
              <Input
                id="owned-edit-struct-rename"
                maxLength={200}
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                placeholder="Nhập tên giai đoạn mới"
              />
            </label>
          </>
        )}

        {kind === 'PLACEMENT_MOVE' && (
          <>
            <label htmlFor="owned-edit-struct-placement" className="grid gap-1 font-medium">
              Mục học cần chuyển
              <select
                id="owned-edit-struct-placement"
                value={selectedPlacementId}
                onChange={(e) => setSelectedPlacementId(e.target.value)}
                className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
              >
                {plan.document.placements.map((placement) => (
                  <option key={placement.id} value={placement.id}>{placementLabel(placement.id)}</option>
                ))}
              </select>
            </label>
            <label htmlFor="owned-edit-struct-dest" className="grid gap-1 font-medium sm:col-span-2">
              Chuyển đến giai đoạn
              <select
                id="owned-edit-struct-dest"
                value={targetGroupId}
                onChange={(e) => setTargetGroupId(e.target.value)}
                className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
              >
                {plan.document.groups.map((group) => (
                  <option key={group.id} value={group.id}>{group.title}</option>
                ))}
              </select>
            </label>
          </>
        )}

        {kind === 'GROUP_REMOVE_EMPTY' && (
          <label htmlFor="owned-edit-struct-empty" className="grid gap-1 font-medium">
            Giai đoạn trống cần xóa
            <select
              id="owned-edit-struct-empty"
              value={selectedGroupId}
              onChange={(e) => setSelectedGroupId(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
            >
              {!emptyGroups.length && <option value="">Không có giai đoạn trống</option>}
              {emptyGroups.map((group) => (
                <option key={group.id} value={group.id}>{group.title}</option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex justify-end">
        <Button type="button" size="sm" variant="outline" onClick={addChange}>
          Thêm thao tác vào danh sách ({changes.length}/28)
        </Button>
      </div>

      {changes.length > 0 && (
        <ul aria-label="Danh sách thay đổi cấu trúc" className="grid gap-1.5 border-t border-border/50 pt-2">
          {changes.map((change, idx) => (
            <li key={`${change.kind}-${idx}`} className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-2.5 py-1.5">
              <span>{idx + 1}. {describeChange(change)}</span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => onChange(changes.filter((_, index) => index !== idx))}
              >
                Xóa
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function preferenceEditValues(preference: AiLearnerPreferenceValueV1) {
  return {
    kind: preference.kind,
    goal: preference.kind === 'GOAL' ? preference.value : '',
    availability: preference.kind === 'AVAILABILITY' ? String(preference.value) : '20',
    style: preference.kind === 'STYLE' ? preference.value : 'STEP_BY_STEP' as const,
  };
}

export function emptyPreferenceEditValues() {
  return { kind: 'GOAL' as const, goal: '', availability: '20', style: 'STEP_BY_STEP' as const };
}

export interface AgentWorkspaceProps {
  catalog: RoadmapCatalogSnapshot | null;
  returnTo?: string;
  initialTaskId?: string;
  initialConversationId?: string;
  preselect?: CompanionContextRef;
  workspacePath?: WorkspacePath;
}

function AgentWorkspaceForActor({
  actorId,
  catalog,
  returnTo,
  urlParams,
  workspacePath,
  navigateWorkspace,
}: {
  actorId: string | null;
  catalog: RoadmapCatalogSnapshot | null;
  returnTo?: string;
  urlParams: WorkspaceParsedUrl;
  workspacePath: WorkspacePath;
  navigateWorkspace: NavigateWorkspace;
}) {
  const unified = workspacePath === '/ai';
  const router = useRouter();
  const { preference: themePreference, resolvedTheme, cyclePreference } = useAiWorkspaceTheme();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [workspaceExpanded, setWorkspaceExpanded] = useState(false);
  const [workspaceSplitRatio, setWorkspaceSplitRatio] = useState(0.5);
  const [workspaceContainerWidth, setWorkspaceContainerWidth] = useState(0);
  const workspaceSplitRef = useRef<HTMLDivElement>(null);
  const splitPointerId = useRef<number | null>(null);
  const sidebarToggleRef = useRef<HTMLButtonElement>(null);
  const [intentKind, setIntentKind] = useState<ComposerIntent['kind']>(urlParams.focusRoadmap && !urlParams.taskId ? 'create-roadmap' : 'chat');
  const [commandMenuOpen, setCommandMenuOpen] = useState(false);
  const [commandMenuIndex, setCommandMenuIndex] = useState(0);
  const [activeOverlay, setActiveOverlay] = useState<
    'NONE' | 'SIDEBAR' | 'SOURCES' | 'CONTEXT' | 'RESEARCH_ACTIVITY'
  >('NONE');
  const contextDrawerOpen = activeOverlay === 'CONTEXT';
  const researchActivityOpen = activeOverlay === 'RESEARCH_ACTIVITY';
  const [contextSelectionDraft, setContextSelectionDraft] = useState<ResolvedCompanionContext[]>([]);
  const [privacyDialogOpen, setPrivacyDialogOpen] = useState(false);
  const [combinedConsentOpen, setCombinedConsentOpen] = useState(false);
  const [pendingConsentAction, setPendingConsentAction] = useState<'CHAT' | 'CREATE_ROADMAP' | null>(null);
  const [consentProfileAtOpen, setConsentProfileAtOpen] = useState<string | null>(null);
  const [privacyExpanded, setPrivacyExpanded] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState('');
  const [operatorConsentCheckedProfile, setOperatorConsentCheckedProfile] = useState('');
  const [activeTurnCancelTarget, setActiveTurnCancelTarget] = useState<{ actorId: string; conversationId: string; turnId: string; revision: number } | null>(null);
  const [activeTurnCancelChanged, setActiveTurnCancelChanged] = useState(false);
  const [studyDialogOpen, setStudyDialogOpen] = useState(false);
  const [studyGoal, setStudyGoal] = useState('');
  const [studyQuestionCount, setStudyQuestionCount] = useState('');
  const [studyDepth, setStudyDepth] = useState<'SIMPLE' | 'STANDARD' | 'DETAILED'>('STANDARD');
  const [studyBusy, setStudyBusy] = useState(false);
  const [studyError, setStudyError] = useState('');
  const studyQuestionCountInput = parseStudyQuestionCountInput(studyQuestionCount);
  const studyCountPreview = studyQuestionCountInput.error ? null : resolveStudyCount(studyGoal, {
    ...(studyQuestionCountInput.questionCount !== undefined ? { questionCount: studyQuestionCountInput.questionCount } : {}),
    depth: studyDepth,
  });
  const [prefsDialogOpen, setPrefsDialogOpen] = useState(false);
  const [studyMemoryManagerOpen, setStudyMemoryManagerOpen] = useState(false);
  const [profileView, setProfileView] = useState<AiProfileViewV2 | null>(null);
  const profileViewRef = useRef<AiProfileViewV2 | null>(null);
  profileViewRef.current = profileView;
  const [ownedRoadmapsCache, setOwnedRoadmapsCache] = useState<PersonalRoadmapListResult | null>(null);
  const [profileDraft, setProfileDraft] = useState<Record<AiProfileFieldKeyV2, string>>({
    GOAL: '',
    BACKGROUND: '',
    SELF_ASSESSED_LEVEL: '',
    INTERESTS: '',
    RESPONSE_DETAIL: 'BALANCED',
    EXPLANATION_STYLE: 'CONCEPT_FIRST',
    STUDY_DEPTH: 'STANDARD',
    AVAILABILITY: '',
    ADDITIONAL_INSTRUCTIONS: '',
  });
  const [prefsLoading, setPrefsLoading] = useState(false);
  const [prefsBusy, setPrefsBusy] = useState(false);
  const [prefsError, setPrefsError] = useState('');
  const [prefsNotice, setPrefsNotice] = useState('');
  const [prefConfirmed, setPrefConfirmed] = useState(false);
  const prefsLoadGeneration = useRef(0);
  const prefsActorIdRef = useRef(actorId);
  prefsActorIdRef.current = actorId;
  const syncProfileDraftFromView = useCallback((view: AiProfileViewV2) => {
    const mapField = (key: AiProfileFieldKeyV2) => view.fields.find((f) => f.key === key);
    const valStr = (key: AiProfileFieldKeyV2, fallback = '') => {
      const f = mapField(key);
      if (!f || (f.state !== 'ACTIVE' && f.origin !== 'DEFAULT')) return fallback;
      if (Array.isArray(f.value)) return f.value.join(', ');
      if (typeof f.value === 'number') return String(f.value);
      return typeof f.value === 'string' ? f.value : fallback;
    };
    setProfileDraft({
      GOAL: valStr('GOAL'),
      BACKGROUND: valStr('BACKGROUND'),
      SELF_ASSESSED_LEVEL: valStr('SELF_ASSESSED_LEVEL'),
      INTERESTS: valStr('INTERESTS'),
      RESPONSE_DETAIL: valStr('RESPONSE_DETAIL', 'BALANCED'),
      EXPLANATION_STYLE: valStr('EXPLANATION_STYLE', 'CONCEPT_FIRST'),
      STUDY_DEPTH: valStr('STUDY_DEPTH', 'STANDARD'),
      AVAILABILITY: valStr('AVAILABILITY'),
      ADDITIONAL_INSTRUCTIONS: valStr('ADDITIONAL_INSTRUCTIONS'),
    });
  }, []);
  const clearPreferenceDraft = useCallback(() => {
    setPrefsError('');
    setPrefsNotice('');
    setPrefConfirmed(false);
    if (profileViewRef.current) syncProfileDraftFromView(profileViewRef.current);
  }, [syncProfileDraftFromView]);

  const composerRef = useRef<HTMLTextAreaElement>(null);
  const focusReturnRequested = useRef(false);
  const projectedSelection = useRef(0);
  const confirmedApplyTaskRef = useRef<string | null>(null);
  const autoPreparedTurnIdsRef = useRef<Set<string>>(new Set());
  const retriedCapabilityTurnIdsRef = useRef<Set<string>>(new Set());
  const [autoPreparingTurnId, setAutoPreparingTurnId] = useState<string | null>(null);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const headerMenuRef = useRef<HTMLDivElement>(null);
  const headerMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const dialogReturnFocusRef = useRef<HTMLElement | null>(null);
  const captureDialogReturnFocus = useCallback((target?: EventTarget | null) => {
    dialogReturnFocusRef.current = target instanceof HTMLElement ? target : (composerRef.current ?? null);
  }, []);
  const menuDialogFocusTrapOptions = useMemo(() => ({
    setReturnFocus: () => {
      const target = dialogReturnFocusRef.current;
      return target && target.isConnected ? target : (composerRef.current ?? false);
    },
  }), []);
  useEffect(() => () => { projectedSelection.current += 1; }, []);
  useEffect(() => {
    if (!headerMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setHeaderMenuOpen(false);
        headerMenuTriggerRef.current?.focus();
      }
    };
    const onMouseDown = (event: MouseEvent) => {
      if (headerMenuRef.current && event.target instanceof Node && !headerMenuRef.current.contains(event.target)) {
        setHeaderMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [headerMenuOpen]);

  const openContextPicker = () => {
    setContextSelectionDraft(companion.selectedContexts);
    setActiveOverlay('CONTEXT');
  };

  const cancelContextPicker = () => {
    setActiveOverlay((prev) => (prev === 'CONTEXT' ? 'NONE' : prev));
  };

  const confirmContextPicker = () => {
    companion.setSelectedContexts(contextSelectionDraft);
    setActiveOverlay((prev) => (prev === 'CONTEXT' ? 'NONE' : prev));
  };

  const openResearchActivity = useCallback(() => {
    setPrivacyDialogOpen(false);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
    setActiveOverlay('RESEARCH_ACTIVITY');
  }, []);

  const syncWorkspaceView = useCallback((view?: UnifiedWorkspaceUrl['view'], push = false) => {
    if (!unified) return;
    const query = new URLSearchParams(window.location.search);
    if (view) query.set('view', view);
    else query.delete('view');
    navigateWorkspace(query, push);
  }, [navigateWorkspace, unified]);

  const openActivityDrawer = useCallback(() => {
    syncWorkspaceView('tasks', true);
    openResearchActivity();
  }, [openResearchActivity, syncWorkspaceView]);

  const closeResearchActivity = useCallback(() => {
    setActiveOverlay((prev) => (prev === 'RESEARCH_ACTIVITY' ? 'NONE' : prev));
    if (urlParams.view === 'tasks') syncWorkspaceView();
  }, [syncWorkspaceView, urlParams.view]);

  const loadPreferences = useCallback(async () => {
    if (!actorId) return;
    const requestActorId = actorId;
    const requestGeneration = ++prefsLoadGeneration.current;
    if (!profileViewRef.current) setPrefsLoading(true);
    setPrefsError('');
    const result = await personalApi<unknown>('/api/learning-companion/preferences?schemaVersion=2', { method: 'GET' }, requestActorId);
    if (requestGeneration !== prefsLoadGeneration.current || prefsActorIdRef.current !== requestActorId) return;
    setPrefsLoading(false);
    const parsed = result.success ? aiProfileViewV2Schema.safeParse(result.data) : null;
    if (!parsed?.success) {
      setPrefsError(!result.success
        ? safeFocusErrorMessage({ code: result.code, message: '' })
        : 'Chưa thể tải Hồ sơ AI lúc này.');
      return;
    }
    const changed = JSON.stringify(profileViewRef.current) !== JSON.stringify(parsed.data);
    setProfileView(parsed.data);
    if (changed) syncProfileDraftFromView(parsed.data);
  }, [actorId, syncProfileDraftFromView]);

  const openPreferencesDialog = useCallback(() => {
    clearPreferenceDraft();
    setStudyMemoryManagerOpen(false);
    setPrefsDialogOpen(true);
    void loadPreferences();
  }, [clearPreferenceDraft, loadPreferences]);

  const closePreferencesDialog = useCallback(() => {
    setPrefsDialogOpen(false);
    setStudyMemoryManagerOpen(false);
    prefsLoadGeneration.current += 1;
    setPrefsLoading(false);
    clearPreferenceDraft();
    if (urlParams.view === 'preferences') syncWorkspaceView();
  }, [clearPreferenceDraft, syncWorkspaceView, urlParams.view]);

  const prevUrlViewRef = useRef<UnifiedWorkspaceUrl['view'] | undefined>(undefined);
  useEffect(() => {
    if (!unified) return;
    const prevView = prevUrlViewRef.current;
    prevUrlViewRef.current = urlParams.view;
    if (prevView === urlParams.view) return;
    if (urlParams.view === 'tasks') openResearchActivity();
    else {
      setActiveOverlay((prev) => prev === 'RESEARCH_ACTIVITY' ? 'NONE' : prev);
      if (urlParams.view === 'history') setSidebarOpen(true);
      if (urlParams.view === 'preferences') {
        captureDialogReturnFocus(null);
        openPreferencesDialog();
      }
    }
  }, [openPreferencesDialog, openResearchActivity, unified, urlParams.view]);

  const syncUrlConversation = useCallback((conversationId: string | null, pushUrl?: boolean) => {
    const query = new URLSearchParams();
    if (conversationId) query.set('conversation', conversationId);
    if (returnTo) query.set('returnTo', returnTo);
    navigateWorkspace(query, pushUrl);
  }, [navigateWorkspace, returnTo]);

  const syncUrlTask = useCallback((taskId: string | null, pushUrl?: boolean) => {
    const query = new URLSearchParams();
    if (taskId) query.set('task', taskId);
    if (returnTo) query.set('returnTo', returnTo);
    navigateWorkspace(query, pushUrl);
  }, [navigateWorkspace, returnTo]);

  const workflowFocusId = urlParams.focus?.kind === 'workflow' ? urlParams.focus.id : undefined;
  const readbackFocus = urlParams.focus?.kind !== 'workflow' ? urlParams.focus : undefined;
  const focusConversationId = urlParams.conversationId;

  useEffect(() => {
    if (!readbackFocus && focusReturnRequested.current) {
      focusReturnRequested.current = false;
      composerRef.current?.focus();
    }
  }, [readbackFocus]);

  const selectFocus = (focus?: UnifiedWorkspaceUrl['focus']) => {
    if (!focusConversationId) return;
    const query = new URLSearchParams({ conversation: focusConversationId });
    if (focus) query.set(focus.kind, focus.id);
    if (returnTo) query.set('returnTo', returnTo);
    navigateWorkspace(query, true);
  };

  const operatorWorkflow = useOperatorWorkflow({
    actorId,
    initialTaskId: urlParams.taskId ?? workflowFocusId,
    suppressDraftTaskRestore: !urlParams.taskId,
    requestRecoveryId: urlParams.requestRecoveryId,
    editModeRequested: urlParams.editMode,
    editOperationParam: urlParams.editOperation,
    assistedEditRequested: urlParams.editAssisted,
    enableOwnerItemActions: unified,
    dataset: catalog?.dataset ?? null,
    onSyncUrlTask: syncUrlTask,
    onPrepareConversationItemEdit: async ({ conversationId, goal, request }): Promise<boolean> => {
      if (companion.conversationId !== conversationId) return false;
      operatorWorkflow.setEditFormOpen(false);
      return companion.prepareRoadmapInConversation({ goalText: goal, unifiedTurnId: request.unifiedTurnId,
        itemEdit: request, operatorConsentAccepted: true });
    },
  });

  const selectInlineWorkflowTask = useCallback((taskId: string) => {
    if (operatorWorkflow.taskId !== taskId) operatorWorkflow.selectTask(taskId, false, false);
  }, [operatorWorkflow.selectTask, operatorWorkflow.taskId]);

  const companion = useCompanionSession({
    actorId,
    initialConversationId: urlParams.conversationId,
    suppressDraftConversationRestore: !urlParams.conversationId,
    allowImageTurnReplay: !unified,
    newConversationEngine: unified ? 'UNIFIED_V1' : undefined,
    preselect: urlParams.preselect,
    returnTo,
    catalog,
    operatorCapabilities: operatorWorkflow.capabilities,
    onSyncUrlConversation: syncUrlConversation,
    onNavigateToTask: (taskId) => {
      operatorWorkflow.selectTask(taskId);
    },
  });

  const canUseUnifiedFocusAction = Boolean(
    unified && companion.usesUnifiedEngine && focusConversationId && companion.conversationId === focusConversationId,
  );
  const showFocusSplit = Boolean(readbackFocus && readbackFocus.kind !== 'workflow' && focusConversationId && actorId);

  useEffect(() => {
    const container = workspaceSplitRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const updateWidth = () => setWorkspaceContainerWidth(container.getBoundingClientRect().width);
    const observer = new ResizeObserver(updateWidth);
    observer.observe(container);
    updateWidth();
    return () => observer.disconnect();
  }, [actorId, focusConversationId, readbackFocus?.id, readbackFocus?.kind, showFocusSplit]);

  const splitMinimum = clampWorkspaceSplitRatio(0, workspaceContainerWidth);
  const splitMaximum = clampWorkspaceSplitRatio(1, workspaceContainerWidth);
  const clampedSplitRatio = clampWorkspaceSplitRatio(workspaceSplitRatio, workspaceContainerWidth) ?? workspaceSplitRatio;
  const canSplitFocus = showFocusSplit && splitMinimum !== null && splitMaximum !== null;
  useEffect(() => {
    if (!showFocusSplit) setWorkspaceExpanded(false);
  }, [showFocusSplit]);
  const setSplitRatio = (ratio: number) => {
    const clamped = clampWorkspaceSplitRatio(ratio, workspaceContainerWidth);
    if (clamped !== null) setWorkspaceSplitRatio(clamped);
  };
  const handleSplitPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    splitPointerId.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  const handleSplitPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (splitPointerId.current !== event.pointerId) return;
    const rect = workspaceSplitRef.current?.getBoundingClientRect();
    if (rect) setSplitRatio((event.clientX - rect.left - 6) / (rect.width - 12));
  };
  const handleSplitPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (splitPointerId.current === event.pointerId) splitPointerId.current = null;
  };
  const handleSplitKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      setSplitRatio(workspaceSplitRatio + (event.key === 'ArrowRight' ? 0.05 : -0.05));
    } else if (event.key === 'Home' && splitMinimum !== null) {
      event.preventDefault();
      setSplitRatio(splitMinimum);
    } else if (event.key === 'End' && splitMaximum !== null) {
      event.preventDefault();
      setSplitRatio(splitMaximum);
    }
  };

  const unifiedHistory = useUnifiedWorkspaceHistory(unified ? actorId : null,
    `${companion.historyList[0]?.id ?? ''}:${companion.historyList.length}`);

  const activeAgentActivityCount = useMemo(
    () => (companion.conversation?.turns ?? []).filter(
      (t) => t.agentActivity && (t.agentActivity.overallStatus === 'RUNNING' || t.agentActivity.overallStatus === 'HANDING_OFF'),
    ).length,
    [companion.conversation?.turns],
  );
  const prevActiveAgentCountRef = useRef(0);
  useEffect(() => {
    const prev = prevActiveAgentCountRef.current;
    prevActiveAgentCountRef.current = activeAgentActivityCount;
    if (unified && prev > 0 && activeAgentActivityCount < prev) {
      void unifiedHistory.loadPage();
    }
  }, [activeAgentActivityCount, unified, unifiedHistory.loadPage]);

  const handleCloseSidebar = useCallback(() => setSidebarOpen(false), []);
  const handleOpenSidebar = useCallback(() => setSidebarOpen(true), []);

  const workflowLinked = Boolean(workflowFocusId && focusConversationId && operatorWorkflow.task?.taskId === workflowFocusId
    && companion.conversation?.conversationId === focusConversationId && verifyWorkflowLinkage({
      requestedConversationId: focusConversationId,
      requestedWorkflowTaskId: workflowFocusId,
      loadedConversationTurns: companion.conversation.turns.filter((turn) => !isTaintedCompanionTurn(turn)),
      loadedTaskOrigin: operatorWorkflow.task.pendingAction?.origin,
    }).linked);
  const activeWorkflowTask = workflowFocusId && !workflowLinked ? null : operatorWorkflow.task;
  const workflowReadPending = companion.loading || operatorWorkflow.loading
    || (!operatorWorkflow.task && !operatorWorkflow.error && !operatorWorkflow.taskLookupTerminal);
  const operatorTaskLinkedInConversation = Boolean(
    activeWorkflowTask && companion.conversation?.turns.some(
      (turn) => turn.actionRef?.kind === 'ROADMAP' && turn.actionRef.taskId === activeWorkflowTask.taskId,
    ),
  );
  const showStandaloneOperator = shouldRenderStandaloneOperatorTask({
    operatorTask: activeWorkflowTask,
    conversationId: companion.conversationId,
    linkedInConversation: operatorTaskLinkedInConversation,
  });

  const {
    restoredFromDraft: operatorRestoredFromDraft,
    startAnotherTask: clearOperatorWorkflowTask,
    taskId: operatorTaskId,
  } = operatorWorkflow;

  const standaloneOrigin = urlParams.taskId === activeWorkflowTask?.taskId
    ? activeWorkflowTask?.pendingAction?.origin?.conversationId
    : undefined;
  useEffect(() => {
    if (!unified || !actorId || !urlParams.taskId || !isOperatorTaskId(standaloneOrigin)) return;
    const controller = new AbortController();
    const workflowId = urlParams.taskId;
    void personalApi<unknown>(`/api/learning-companion/conversations/${standaloneOrigin}?limit=1`, {
      signal: controller.signal,
    }, actorId).then((result) => {
      if (controller.signal.aborted || !result.success) return;
      const parent = companionConversationViewSchema.safeParse(result.data);
      if (!parent.success || parent.data.conversationId !== standaloneOrigin) return;
      const query = new URLSearchParams({ conversation: standaloneOrigin, workflow: workflowId });
      if (returnTo) query.set('returnTo', returnTo);
      navigateWorkspace(query, false, false);
    });
    return () => controller.abort();
  }, [actorId, navigateWorkspace, returnTo, standaloneOrigin, unified, urlParams.taskId]);

  useEffect(() => {
    if (!companion.conversationId || urlParams.taskId || urlParams.requestRecoveryId || !operatorRestoredFromDraft) {
      return;
    }
    const taskOriginConv = activeWorkflowTask?.pendingAction?.origin?.conversationId;
    if (activeWorkflowTask && taskOriginConv === companion.conversationId) return;
    if (activeWorkflowTask || !operatorTaskId) {
      clearOperatorWorkflowTask({ syncUrl: false });
    }
  }, [
    activeWorkflowTask,
    clearOperatorWorkflowTask,
    companion.conversationId,
    operatorRestoredFromDraft,
    operatorTaskId,
    urlParams.requestRecoveryId,
    urlParams.taskId,
  ]);

  const requestStopActiveTurn = () => {
    const conversation = companion.conversation;
    const turn = companion.activeTurn;
    if (!actorId || !conversation || !turn || !companion.activeTurnPending) return;
    setActiveTurnCancelChanged(false);
    setActiveTurnCancelTarget({ actorId, conversationId: conversation.conversationId, turnId: turn.turnId, revision: conversation.revision });
  };
  const confirmStopActiveTurn = () => {
    const target = activeTurnCancelTarget;
    const conversation = companion.conversation;
    const turn = companion.activeTurn;
    if (!target || !actorId || target.actorId !== actorId || target.conversationId !== conversation?.conversationId
      || target.turnId !== turn?.turnId || target.revision !== conversation?.revision || !companion.activeTurnPending) {
      setActiveTurnCancelTarget(null);
      setActiveTurnCancelChanged(true);
      return;
    }
    setActiveTurnCancelTarget(null);
    setActiveTurnCancelChanged(false);
    void companion.stopActiveTurn();
  };
  const workflowBusy = Boolean(
    activeWorkflowTask && ['QUEUED', 'RUNNING', 'APPLY_QUEUED', 'VERIFYING'].includes(activeWorkflowTask.status),
  );
  const workflowUnknown = Boolean(
    activeWorkflowTask && (activeWorkflowTask.status === 'UNKNOWN' || activeWorkflowTask.harness?.state === 'UNKNOWN'),
  );
  const inWorkflowReply = Boolean(
    (showStandaloneOperator || (unified && workflowLinked))
    && activeWorkflowTask && activeWorkflowTask.kind === 'GOAL_TO_SKILLS'
    && ['WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(activeWorkflowTask.status),
  );
  const activeValue = inWorkflowReply ? operatorWorkflow.composer : companion.draft;
  const unifiedStartUnavailable = unified && Boolean(companion.capabilities) && !companion.newConversationEnabled
    && !companion.conversationId && !urlParams.taskId && !urlParams.requestRecoveryId;
  const composerSubmitReady = isWorkspaceSubmitReady({
    conversationId: inWorkflowReply ? '' : companion.conversationId,
    loadedConversationId: inWorkflowReply ? undefined : companion.conversation?.conversationId,
    draftReady: inWorkflowReply
      ? operatorWorkflow.workspaceDraft.loaded && !['loading', 'error', 'conflict'].includes(operatorWorkflow.workspaceDraft.status)
      : companion.workspaceDraft.loaded && !['loading', 'error', 'conflict'].includes(companion.workspaceDraftStatus),
  });

  const startRoadmapPrompt = (goal: string) => {
    if (companion.usesUnifiedEngine) {
      const cleanedGoal = goal.startsWith(unifiedRoadmapPrompt)
        ? goal.slice(unifiedRoadmapPrompt.length).trim()
        : goal.trim();
      companion.startRoadmapWorkflow({ goal: cleanedGoal || undefined });
      setIntentKind('create-roadmap');
    } else {
      setIntentKind('create-roadmap');
      companion.setDraft(goal);
    }
    composerRef.current?.focus();
  };

  const isUnifiedRoadmapMode = Boolean(
    unified && companion.usesUnifiedEngine && (
      companion.conversation?.workflowMode === 'ROADMAP' || Boolean(companion.pendingRoadmapConfig)
    ),
  );
  const composerIntentKind: ComposerIntent['kind'] = companion.usesUnifiedEngine
    ? (isUnifiedRoadmapMode ? 'create-roadmap' : 'chat')
    : intentKind;
  const composerSubmitState = resolveComposerSubmitState({
    actorId,
    usesUnifiedEngine: companion.usesUnifiedEngine,
    inWorkflowReply,
    composerIntentKind,
    composerSubmitReady,
    workflowBusy,
    workflowUnknown,
    operatorProposalEdited: operatorWorkflow.proposalEdited,
    companionCapabilitiesLoaded: Boolean(companion.capabilities),
    companionCapabilitiesLoading: companion.loading,
    companionCapabilitiesEnabled: Boolean(companion.capabilities?.enabled),
    operatorCapabilitiesLoaded: Boolean(operatorWorkflow.capabilities),
    operatorCapabilitiesEnabled: Boolean(operatorWorkflow.capabilities?.enabled),
    hasConversationOrFeedback: Boolean(companion.conversationId || companion.feedbackTask),
    newConversationEnabled: companion.newConversationEnabled,
  });

  const prepareRoadmapFromFocus = (kind: 'session' | 'artifact', id: string, label: string, summary: string) => {
    if (!unified || !companion.usesUnifiedEngine || !focusConversationId || companion.conversationId !== focusConversationId) return;
    companion.selectFocusSource(focusConversationId, kind, id, label);
    focusReturnRequested.current = true;
    selectFocus();
    startRoadmapPrompt(summary);
  };

  const openStudySessionDialog = (goal?: string) => {
    setStudyError('');
    if (goal !== undefined) {
      setStudyGoal(goal);
      setStudyQuestionCount('');
    }
    if (profileDraft.STUDY_DEPTH === 'SIMPLE' || profileDraft.STUDY_DEPTH === 'STANDARD' || profileDraft.STUDY_DEPTH === 'DETAILED') {
      setStudyDepth(profileDraft.STUDY_DEPTH);
    }
    setStudyDialogOpen(true);
  };

  const studyReady = Boolean(actorId && companion.conversation
    && (!focusConversationId || companion.conversation.conversationId === focusConversationId));
  const handleStartStudySession = async () => {
    if (!studyReady || !companion.conversation || studyBusy) return;
    const trimmedGoal = studyGoal.trim();
    if (!trimmedGoal) {
      setStudyError('Hãy nhập mục tiêu hoặc nội dung bạn muốn ôn tập.');
      return;
    }
    const questionCount = parseStudyQuestionCountInput(studyQuestionCount);
    if (questionCount.error) {
      setStudyError(questionCount.error);
      return;
    }
    const countResolution = resolveStudyCount(trimmedGoal, {
      ...(questionCount.questionCount !== undefined ? { questionCount: questionCount.questionCount } : {}),
      depth: studyDepth,
    });
    if (countResolution.status !== 'RESOLVED') {
      setStudyError(countResolution.status === 'CLARIFY'
        ? 'Mục tiêu có nhiều số câu chưa thống nhất. Hãy sửa mục tiêu hoặc nhập một số câu cụ thể.'
        : countResolution.status === 'STOP'
          ? 'Mục tiêu này yêu cầu dừng phiên ôn tập. Hãy nhập nội dung khác để bắt đầu.'
          : 'Chưa xác định được số câu. Hãy kiểm tra lại mục tiêu ôn tập.');
      return;
    }
    const sourceRefs = companion.selectedContexts
      .map((ctx) => ctx.ref)
      .filter((ref) => (ref.kind === 'ITEM' && !ref.roadmapId) || ref.kind === 'PUBLIC_ROADMAP' || ref.kind === 'SKILL_ROADMAP')
      .slice(0, 5);
    // Use the existing chat decision for unfamiliar topics before creating a study
    // session. Never send a separate draft, attachment or selected context with it.
    if (!hasTechnologyTopic(trimmedGoal) && !companion.draft && !companion.selectedImage
      && !companion.selectedContexts.length && !isUnifiedRoadmapMode && !inWorkflowReply
      && !companion.feedbackTask && !readbackFocus) {
      const request = `Tạo phiên ôn tập ${countResolution.questionTarget} câu về ${trimmedGoal}`;
      setStudyBusy(true);
      const accepted = await companion.sendTurn(request, companion.consentAcceptedForConversation, false);
      setStudyBusy(false);
      if (!accepted) {
        setStudyError('Chưa gửi được yêu cầu. Hãy kiểm tra trạng thái hội thoại trước khi tiếp tục.');
        return;
      }
      setStudyDialogOpen(false);
      setStudyGoal('');
      setStudyQuestionCount('');
      return;
    }
    setStudyBusy(true);
    setStudyError('');
    const result = await personalApi<unknown>(
      `/api/learning-companion/conversations/${encodeURIComponent(companion.conversation.conversationId)}/sessions`,
      {
        method: 'POST',
        body: JSON.stringify({
          schemaVersion: 2,
          requestId: newPersonalCommandId(),
          expectedRevision: companion.conversation.revision,
          goal: trimmedGoal,
          depth: studyDepth,
          ...(questionCount.questionCount !== undefined ? { questionCount: questionCount.questionCount } : {}),
          ...(sourceRefs.length ? { sourceRefs } : {}),
        }),
      },
      actorId,
    );
    setStudyBusy(false);
    const parsed = result.success ? aiStudySessionViewV1Schema.safeParse(result.data) : null;
    if (!parsed?.success) {
      setStudyError(!result.success
        ? safeFocusErrorMessage(result)
        : 'Chưa thể bắt đầu phiên ôn tập lúc này. Hãy kiểm tra nguồn học hoặc thử lại.');
      return;
    }
    setStudyDialogOpen(false);
    setStudyGoal('');
    setStudyQuestionCount('');
    void companion.refreshConversation(true);
    void unifiedHistory.loadPage();
    selectFocus({ kind: 'session', id: parsed.data.id });
  };

  const handleSaveProfileV2 = async () => {
    if (!actorId || prefsBusy || !prefConfirmed || !profileView) return;
    setPrefsError('');
    setPrefsNotice('');
    const updates: AiProfileBatchUpdateItemV2[] = [];
    const currentByKey = new Map(profileView.fields.map((f) => [f.key, f]));

    const pushIfChanged = (key: AiProfileFieldKeyV2, nextValue: unknown) => {
      const field = currentByKey.get(key);
      if (!field) return;
      const isCurrentlyActive = field.state === 'ACTIVE';
      const currentComparable = isCurrentlyActive ? field.value : (field.origin === 'DEFAULT' ? field.value : undefined);
      if (nextValue === undefined || nextValue === '') {
        return;
      }
      if (JSON.stringify(currentComparable) === JSON.stringify(nextValue) && isCurrentlyActive) {
        return;
      }
      // Do not send untouched default enums unless user changed them from default
      if (!isCurrentlyActive && field.origin === 'DEFAULT' && JSON.stringify(field.value) === JSON.stringify(nextValue)) {
        return;
      }
      updates.push({
        key,
        expectedRevision: field.revision,
        operation: 'SET',
        value: nextValue,
        ...(field.legacyDependency ? { expectedLegacyStyleRevision: field.legacyDependency.revision } : {}),
      });
    };

    const pushForgetIfCleared = (key: AiProfileFieldKeyV2) => {
      const field = currentByKey.get(key);
      if (!field || field.state !== 'ACTIVE') return;
      updates.push({
        key,
        expectedRevision: field.revision,
        operation: 'FORGET',
        ...(field.legacyDependency ? { expectedLegacyStyleRevision: field.legacyDependency.revision } : {}),
      });
    };

    const goalText = profileDraft.GOAL.trim();
    if (goalText) {
      if (goalText.length > 500) { setPrefsError('Mục tiêu học tập tối đa 500 ký tự.'); return; }
      pushIfChanged('GOAL', goalText);
    } else {
      pushForgetIfCleared('GOAL');
    }
    const bgText = profileDraft.BACKGROUND.trim();
    if (bgText) {
      if (bgText.length > 500) { setPrefsError('Nền tảng hiện tại tối đa 500 ký tự.'); return; }
      pushIfChanged('BACKGROUND', bgText);
    } else {
      pushForgetIfCleared('BACKGROUND');
    }
    if (profileDraft.SELF_ASSESSED_LEVEL) {
      pushIfChanged('SELF_ASSESSED_LEVEL', profileDraft.SELF_ASSESSED_LEVEL);
    } else {
      pushForgetIfCleared('SELF_ASSESSED_LEVEL');
    }
    const interestsRaw = profileDraft.INTERESTS.split(',').map((s) => s.trim()).filter(Boolean);
    if (interestsRaw.length > 0) {
      if (interestsRaw.length > 8 || interestsRaw.some((t) => t.length > 80)) {
        setPrefsError('Tối đa 8 chủ đề quan tâm, mỗi nhãn tối đa 80 ký tự.');
        return;
      }
      const deduped = [...new Map(interestsRaw.map((t) => [t.toLocaleLowerCase('en'), t])).values()];
      pushIfChanged('INTERESTS', deduped);
    } else {
      pushForgetIfCleared('INTERESTS');
    }
    pushIfChanged('RESPONSE_DETAIL', profileDraft.RESPONSE_DETAIL || 'BALANCED');
    pushIfChanged('EXPLANATION_STYLE', profileDraft.EXPLANATION_STYLE || 'CONCEPT_FIRST');
    pushIfChanged('STUDY_DEPTH', profileDraft.STUDY_DEPTH || 'STANDARD');
    if (profileDraft.AVAILABILITY.trim()) {
      const minutes = Number(profileDraft.AVAILABILITY.trim());
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
        setPrefsError('Thời gian học mỗi ngày phải từ 1 đến 1440 phút.');
        return;
      }
      pushIfChanged('AVAILABILITY', minutes);
    } else {
      pushForgetIfCleared('AVAILABILITY');
    }
    const addInst = profileDraft.ADDITIONAL_INSTRUCTIONS.trim();
    if (addInst) {
      if (addInst.length > 1000) { setPrefsError('Hướng dẫn bổ sung tối đa 1000 ký tự.'); return; }
      pushIfChanged('ADDITIONAL_INSTRUCTIONS', addInst);
    } else {
      pushForgetIfCleared('ADDITIONAL_INSTRUCTIONS');
    }

    if (updates.length === 0) {
      setPrefsNotice('Chưa có thay đổi nào cần lưu.');
      return;
    }
    const goalField = currentByKey.get('GOAL');
    const willHaveGoal = updates.some((u) => u.key === 'GOAL' && u.operation === 'SET')
      || (goalField?.state === 'ACTIVE' && goalField.origin === 'LEARNER_CONFIRMED');
    if (!profileView.setupComplete && goalField?.state === 'NEVER_SET' && !willHaveGoal) {
      setPrefsError('Vui lòng nhập Mục tiêu học tập khi thiết lập Hồ sơ AI lần đầu.');
      return;
    }

    setPrefsBusy(true);
    const result = await personalApi<unknown>(
      '/api/learning-companion/preferences',
      {
        method: 'POST',
        body: JSON.stringify({
          schemaVersion: 2,
          requestId: newPersonalCommandId(),
          confirmed: true,
          updates,
        }),
      },
      actorId,
    );
    setPrefsBusy(false);
    const parsed = result.success ? aiProfileViewV2Schema.safeParse(result.data) : null;
    if (!parsed?.success) {
      setPrefsError(!result.success
        ? safeFocusErrorMessage({ code: result.code, message: '' })
        : 'Chưa thể lưu Hồ sơ AI lúc này. Nội dung đã nhập vẫn được giữ lại.');
      return;
    }
    setProfileView(parsed.data);
    syncProfileDraftFromView(parsed.data);
    setPrefConfirmed(false);
    setPrefsNotice('Đã lưu Hồ sơ AI.');
  };

  const handleForgetProfileField = async (field: AiProfileFieldViewV2) => {
    if (!actorId || prefsBusy) return;
    if (field.state !== 'ACTIVE') return;
    setPrefsBusy(true);
    setPrefsError('');
    setPrefsNotice('');
    const result = await personalApi<unknown>(
      '/api/learning-companion/preferences',
      {
        method: 'POST',
        body: JSON.stringify({
          schemaVersion: 2,
          requestId: newPersonalCommandId(),
          confirmed: true,
          updates: [{
            key: field.key,
            expectedRevision: field.revision,
            operation: 'FORGET',
            ...(field.legacyDependency ? { expectedLegacyStyleRevision: field.legacyDependency.revision } : {}),
          }],
        }),
      },
      actorId,
    );
    setPrefsBusy(false);
    const parsed = result.success ? aiProfileViewV2Schema.safeParse(result.data) : null;
    if (!parsed?.success) {
      setPrefsError(!result.success
        ? safeFocusErrorMessage({ code: result.code, message: '' })
        : 'Chưa thể quên mục này lúc này.');
      return;
    }
    setProfileView(parsed.data);
    syncProfileDraftFromView(parsed.data);
    setPrefsNotice('Đã xóa mục khỏi Hồ sơ AI.');
  };

  const setActiveValue = (next: string) => {
    if (commandMenuOpen) setCommandMenuOpen(false);
    if (inWorkflowReply) {
      operatorWorkflow.setComposer(next);
    } else {
      companion.setDraft(next);
    }
  };

  const handleSelectSlashCommand = (cmdId: 'ask') => {
    setCommandMenuOpen(false);
    if (cmdId === 'ask') {
      const stripped = activeValue.replace(/^\/\S*\s*/, '');
      setIntentKind('chat');
      companion.setDraft(stripped);
    }
    composerRef.current?.focus();
  };

  const operatorProfile = operatorWorkflow.capabilities?.termsVersion && operatorWorkflow.capabilities.profileVersion
    ? JSON.stringify([operatorWorkflow.capabilities.profileVersion, operatorWorkflow.capabilities.termsVersion]) : '';
  const operatorConsentChecked = Boolean(operatorProfile && operatorConsentCheckedProfile === operatorProfile);
  const consentProfile = (action: 'CHAT' | 'CREATE_ROADMAP' | null = pendingConsentAction) => {
    return JSON.stringify([
      companion.capabilities?.profileVersion,
      companion.capabilities?.termsVersion,
      action === 'CREATE_ROADMAP' ? (operatorProfile || null) : null,
    ]);
  };

  const executeSubmit = async (consentFromSheet = false) => {
    if (workflowBusy || workflowUnknown) return;
    if (inWorkflowReply) {
      if (!activeValue.trim()) return;
      const sent = activeWorkflowTask?.status === 'WAITING_INPUT'
        ? operatorWorkflow.sendInput(activeValue)
        : operatorWorkflow.sendMessage(activeValue);
      if (!sent && operatorWorkflow.proposalEdited) {
        companion.setError('Hãy cập nhật bản xem trước hoặc bỏ thay đổi trước khi nhắn tiếp.');
      }
      return;
    }

    if (!companion.conversationId && !companion.feedbackTask && !companion.newConversationEnabled) return;

    const parsedCmd = parseWorkspaceCommand(companion.draft);
    const effectiveCreate = !companion.usesUnifiedEngine && (intentKind === 'create-roadmap' || parsedCmd.kind === 'create-roadmap');
    const cleanText = effectiveCreate && parsedCmd.kind === 'create-roadmap' ? parsedCmd.goal : companion.draft;
    if (!cleanText.trim()) return;
    if (consentFromSheet && pendingConsentAction !== (effectiveCreate ? 'CREATE_ROADMAP' : 'CHAT')) return;

    const needsConversationConsent = effectiveCreate
      ? !companion.roadmapConsentAcceptedForConversation
      : !companion.consentAcceptedForConversation;
    if (needsConversationConsent && !consentFromSheet) {
      const action = effectiveCreate ? 'CREATE_ROADMAP' : 'CHAT';
      setPendingConsentAction(action);
      setConsentProfileAtOpen(consentProfile(action));
      setCombinedConsentOpen(true);
      return;
    }
    if (consentFromSheet && !await companion.acceptConversationConsent()) return;

    if (effectiveCreate) {
      if (!operatorProfile) return;
      await companion.prepareRoadmapInConversation({
        goalText: cleanText,
        skillRoadmapIds: companion.selectedSkillRoadmapIds,
        operatorConsentAccepted: consentFromSheet || companion.roadmapConsentAcceptedForConversation,
        operatorBackupAccepted: false,
        companionConsentAccepted: consentFromSheet || companion.consentAcceptedForConversation,
      });
      setIntentKind('chat');
    } else {
      await companion.sendTurn(cleanText, consentFromSheet || companion.consentAcceptedForConversation, false);
    }
  };

  const handleSelectImageFile = (file: File) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) { companion.setError('Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.'); return; }
    if (!companion.imagePolicy || file.size < 1 || file.size > companion.imagePolicy.maxBytes) {
      companion.setError('Ảnh phải lớn hơn 0 byte và không vượt quá 5MB.');
      return;
    }
    companion.setError('');
    companion.clearSelectedImage();
    companion.setSelectedContexts([]);
    companion.setDraft('');
    companion.setSelectedImage({
      file,
      previewUrl: URL.createObjectURL(file),
      filename: file.name,
      size: file.size,
      mimeType: file.type,
      requestId: newPersonalCommandId(),
    });
  };

  const operatorSharedHandlers = activeWorkflowTask ? {
    busy: operatorWorkflow.busy,
    pending: Boolean(operatorWorkflow.pending),
    taskLookupTerminal: operatorWorkflow.taskLookupTerminal,
    recoveryExhausted: operatorWorkflow.recoveryExhausted,
    proposalTitle: operatorWorkflow.title,
    selectedSkills: operatorWorkflow.selectedSkills,
    proposalEdited: operatorWorkflow.proposalEdited,
    previewLabels: operatorWorkflow.previewLabels,
    previewGroupLabels: operatorWorkflow.previewGroupLabels,
    previewEditIdentityReady: operatorWorkflow.previewEditIdentityReady,
    previewResolutions: operatorWorkflow.previewResolutions,
    previewCatalogComplete: operatorWorkflow.previewCatalogComplete,
    outcomeMessage: operatorWorkflow.outcomeMessage,
    commandError: operatorWorkflow.commandError,
    onEditProposal: operatorWorkflow.editProposal,
    onReviseProposal: operatorWorkflow.reviseProposal,
    onConfirm: () => {
      confirmedApplyTaskRef.current = activeWorkflowTask.taskId;
      operatorWorkflow.confirmProposal();
    },
    onCancel: operatorWorkflow.cancelTask,
    onRecover: operatorWorkflow.recoverTask,
    onRefresh: () => void operatorWorkflow.refreshTask(),
    onSubmitInput: operatorWorkflow.sendInput,
    onArchive: operatorWorkflow.archiveCreatedPlan,
  } : undefined;

  useEffect(() => {
    if (!unified || !companion.usesUnifiedEngine || !companion.conversation) return;
    if (companion.busy || companion.actionPending || companion.hasPending || companion.activeTurnPending) return;
    const turns = companion.conversation.turns;
    const latestTurn = turns[turns.length - 1];
    if (!latestTurn || latestTurn.status !== 'COMPLETED' || isTaintedCompanionTurn(latestTurn)) return;
    const actionDecision = latestTurn.result?.actionDecision;
    if (!actionDecision || actionDecision.kind !== 'PREPARE_CREATE') return;
    if (!operatorWorkflow.capabilities?.enabled || !operatorProfile) {
      if (!retriedCapabilityTurnIdsRef.current.has(latestTurn.turnId)) {
        retriedCapabilityTurnIdsRef.current.add(latestTurn.turnId);
        void operatorWorkflow.retryCapabilities();
      }
      return;
    }
    if (!companion.wasTurnSubmittedInSession(latestTurn.turnId) || autoPreparedTurnIdsRef.current.has(latestTurn.turnId)) return;
    autoPreparedTurnIdsRef.current.add(latestTurn.turnId);
    setAutoPreparingTurnId(latestTurn.turnId);
    void companion.prepareRoadmapInConversation({
      goalText: actionDecision.goal || companion.draft || 'Lộ trình học tập',
      unifiedTurnId: latestTurn.turnId,
      ...(actionDecision.compositionDraft ? { compositionDraft: actionDecision.compositionDraft } : {}),
      operatorConsentAccepted: true,
    }).finally(() => {
      setAutoPreparingTurnId((curr) => (curr === latestTurn.turnId ? null : curr));
    });
  }, [
    companion.actionPending,
    companion.activeTurnPending,
    companion.busy,
    companion.conversation,
    companion.draft,
    companion.hasPending,
    companion.prepareRoadmapInConversation,
    companion.usesUnifiedEngine,
    companion.wasTurnSubmittedInSession,
    operatorProfile,
    operatorWorkflow.capabilities?.enabled,
    operatorWorkflow.retryCapabilities,
    unified,
  ]);

  useEffect(() => {
    const confirmedTaskId = confirmedApplyTaskRef.current;
    const currentTask = operatorWorkflow.task;
    if (!confirmedTaskId || !currentTask || currentTask.taskId !== confirmedTaskId) return;
    if (currentTask.status !== 'COMPLETED') {
      if (['FAILED', 'CANCELLED', 'EXPIRED', 'UNKNOWN'].includes(currentTask.status)) {
        confirmedApplyTaskRef.current = null;
      }
      return;
    }
    const outcome = currentTask.outcome;
    const outcomeKind = outcome && 'kind' in outcome && typeof outcome.kind === 'string' ? outcome.kind : '';
    const planId = outcome && 'planId' in outcome && typeof outcome.planId === 'string' ? outcome.planId : undefined;
    confirmedApplyTaskRef.current = null;
    setOwnedRoadmapsCache(null);
    if (unified) void unifiedHistory.loadPage();
    if (outcomeKind === 'COMPLETE' && planId && currentTask.kind !== 'ARCHIVE_CREATED_PLAN') {
      router.push(`/my-roadmaps/${encodeURIComponent(planId)}`);
    }
  }, [operatorWorkflow.task, router, unified, unifiedHistory.loadPage]);

  if (operatorWorkflow.sessionChanged) {
    return (
      <AppShell constrainedViewport withFooter={false}>
        <div className="m-auto max-w-md rounded-2xl border border-destructive/30 bg-card p-6 text-center shadow-sm">
          <h2 className="text-base font-bold text-foreground">Phiên đăng nhập đã thay đổi</h2>
          <p className="mt-2 text-xs text-muted-foreground">
            Đã ẩn dữ liệu của phiên trước. Hãy tải lại trang để tiếp tục với tài khoản hiện tại.
          </p>
          <Button type="button" className="mt-4" onClick={() => window.location.reload()}>
            Tải lại trang
          </Button>
        </div>
      </AppShell>
    );
  }

  const handleNewChat = () => {
    void companion.beforeSwitch().then((ok) => {
      if (!ok) return;
      setIntentKind('chat');
      operatorWorkflow.startAnotherTask({ syncUrl: false });
      companion.resetConversation({ syncUrl: true, pushUrl: unified, clearPersistedDraft: !unified });
      composerRef.current?.focus();
    });
  };

  const handleSelectConversation = (id: string) => {
    void companion.beforeSwitch().then((ok) => {
      if (!ok) return;
      setIntentKind('chat');
      operatorWorkflow.startAnotherTask({ syncUrl: false });
      companion.selectConversation(id, true, unified);
    });
  };

  const handleOpenProjectedHref = async (href: string) => {
    const selection = ++projectedSelection.current;
    const source = window.location.href;
    const draftReady = await companion.beforeSwitch() && await operatorWorkflow.beforeSwitch();
    if (!draftReady || selection !== projectedSelection.current || source !== window.location.href) return;
    const destination = new URL(href, window.location.origin);
    setActiveOverlay('NONE');
    if (window.innerWidth < 768) setSidebarOpen(false);
    if (destination.pathname === '/ai') {
      if (returnTo) destination.searchParams.set('returnTo', returnTo);
      navigateWorkspace(destination.searchParams, true, false);
    } else router.push(href);
  };

  return (
    <>
    <AiWorkspaceFrame
      sidebarOpen={sidebarOpen}
      onOpenSidebar={handleOpenSidebar}
      onCloseSidebar={handleCloseSidebar}
      sidebarId="agent-workspace-sidebar"
      sidebarLabel="Thanh điều hướng trợ lý học tập"
      sidebarToggleRef={sidebarToggleRef}
      sidebarContent={
        <AgentWorkspaceSidebar
          embedded
          workspaceTitle={unified ? 'NexEdu AI' : undefined}
          historyContent={unified && !unifiedHistory.error ? (
            <UnifiedWorkspaceHistory
              history={unifiedHistory}
              conversations={companion.historyList}
              currentConversationId={companion.conversationId}
              canDelete={!(companion.busy || companion.activeTurnPending || companion.hasPending || companion.actionPending || companion.hasPendingFeedback)}
              onOpen={(item, href) => {
                if (item.kind === 'CONVERSATION') {
                  handleSelectConversation(item.id);
                  if (window.innerWidth < 768) setSidebarOpen(false);
                } else void handleOpenProjectedHref(href);
              }}
              onDelete={setDeleteTargetId}
            />
          ) : undefined}
          historyNotice={unified && unifiedHistory.error ? (
            <div role="alert" className="space-y-1 px-2 text-xs text-muted-foreground">
              <p>Không tải được toàn bộ lịch sử NexEdu AI.</p>
              <Button type="button" size="sm" variant="link" className="h-auto px-0" onClick={() => void unifiedHistory.loadPage()}>
                Tải lại lịch sử AI
              </Button>
            </div>
          ) : undefined}
          open={sidebarOpen}
          onClose={handleCloseSidebar}
          onNewChat={handleNewChat}
          onStartCreateRoadmap={() => {
            void companion.beforeSwitch().then((ok) => {
              if (!ok) return;
              operatorWorkflow.startAnotherTask({ syncUrl: false });
              if (companion.usesUnifiedEngine) startRoadmapPrompt('');
              else {
                setIntentKind('create-roadmap');
                composerRef.current?.focus();
              }
            });
          }}
          newChatDisabled={!canNavigateFromCompanionConversation({
            busy: companion.busy,
            activeTurnPending: companion.activeTurnPending,
            hasPending: companion.hasPending,
            actionPending: companion.actionPending,
            hasPendingFeedback: companion.hasPendingFeedback,
          })}
          conversations={companion.historyList}
          activeConversationId={companion.conversationId}
          historyLoaded={companion.historyLoaded}
          historyLoading={companion.historyLoading}
          historyError={companion.historyError}
          historyCursor={companion.historyCursor}
          onReloadHistory={() => void companion.loadHistory(companion.historyCursor)}
          onSelectConversation={handleSelectConversation}
          onDeleteConversation={(id) => setDeleteTargetId(id)}
          activeTasks={operatorWorkflow.activeTasks}
          activeTasksLoading={operatorWorkflow.activeTasksLoading}
          activeTasksCursor={operatorWorkflow.activeTasksNextCursor}
          activeTaskId={operatorWorkflow.taskId}
          onSelectTask={(id) => {
            void operatorWorkflow.beforeSwitch().then((ok) => {
              if (!ok) return;
              setIntentKind('chat');
              companion.resetConversation({ syncUrl: false, clearPersistedDraft: !unified });
              operatorWorkflow.selectTask(id, unified);
            });
          }}
          onLoadMoreTasks={() => {
            if (operatorWorkflow.activeTasksNextCursor) void operatorWorkflow.loadActiveTasks(operatorWorkflow.activeTasksNextCursor);
          }}
          companionDraftContent={companion.workspaceDraft.view?.content ?? null}
          operatorDraftContent={operatorWorkflow.workspaceDraft.view?.content ?? null}
          onResumeDraftSlot={(slot) => {
            if (slot === 'COMPANION') {
              void operatorWorkflow.beforeSwitch().then(ok => {
                if (!ok) return;
                operatorWorkflow.startAnotherTask({ syncUrl: false });
                setIntentKind('chat');
                companion.resumeSavedDraft();
              });
            } else {
              void companion.beforeSwitch().then(ok => {
                if (!ok) return;
                const draft = operatorWorkflow.workspaceDraft.view?.content;
                if (draft?.mode !== 'OPERATOR') return;
                if (draft.taskId) {
                  companion.resetConversation({ syncUrl: false, clearPersistedDraft: !unified });
                  operatorWorkflow.selectTask(draft.taskId, unified);
                  operatorWorkflow.setComposer(draft.text);
                } else if (draft.pendingSubmit) {
                  companion.resetConversation({ syncUrl: false, clearPersistedDraft: !unified });
                  const query = new URLSearchParams({ requestId: draft.pendingSubmit.requestId });
                  if (returnTo) query.set('returnTo', returnTo);
                  navigateWorkspace(query, unified, false);
                } else {
                  setIntentKind('create-roadmap');
                  companion.setDraft(draft.text);
                  companion.setSelectedSkillRoadmapIds(draft.selectedSkillRoadmapIds ?? []);
                }
              });
            }
          }}
          onClearDraftSlot={(slot) => {
            if (slot === 'COMPANION') void companion.workspaceDraft.clear(null);
            else void operatorWorkflow.workspaceDraft.clear(null);
          }}
          onOpenPrivacy={() => setPrivacyDialogOpen(true)}
        />
      }
      headerAvatar={<Agent1Avatar className="size-8" />}
      headerTitle={resolveWorkspaceHeaderTitle({
        operatorTask: activeWorkflowTask,
        showStandaloneOperator,
        workspaceTitle: unified
          ? unifiedHistory.items.find((item) => item.kind === 'CONVERSATION' && item.id === companion.conversationId)?.title?.trim() || 'NexEdu AI'
          : undefined,
      })}
      headerSubtitle={
        companion.selectedContexts.length
          ? `${companion.selectedContexts.length} nguồn học đã chọn`
          : companion.conversation?.turns.length
            ? `${companion.conversation.turns.length} lượt trao đổi`
            : unified ? 'Hỏi đáp, ôn tập & lộ trình' : 'Hỏi đáp kiến thức & lập My Roadmap'
      }
      headerActions={
        <>
          {unified && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="workspace-research-activity-trigger"
              aria-label="Mở danh sách tác vụ AI"
              className="inline-flex h-8 gap-1.5 px-2.5 text-xs"
              title="Xem các tác vụ AI"
              aria-expanded={researchActivityOpen}
              onClick={openActivityDrawer}
            >
              <Sparkles className="size-3.5 shrink-0 text-info" aria-hidden="true" />
              <span className="hidden sm:inline">Tác vụ</span>
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            aria-label={`Quản lý nguồn học đã chọn (${companion.selectedContexts.length}/5)`}
            className="inline-flex h-8 gap-1.5 px-2 text-xs"
            title="Quản lý nguồn học đã chọn"
            onClick={openContextPicker}
          >
            <BookOpen className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span className="hidden sm:inline">Nguồn học ({companion.selectedContexts.length}/5)</span>
          </Button>
          {unified && companion.conversation && companion.usesUnifiedEngine && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="workspace-study-trigger"
              aria-label="Bắt đầu phiên ôn tập"
              className="hidden sm:inline-flex h-8 gap-1.5 px-2 text-xs"
              title="Bắt đầu phiên ôn tập"
              onClick={(event) => {
                captureDialogReturnFocus(event.currentTarget);
                openStudySessionDialog();
              }}
            >
              <GraduationCap className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span>Bắt đầu ôn tập</span>
            </Button>
          )}
          {unified && actorId && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="workspace-preferences-trigger"
              aria-label="Mở Hồ sơ AI"
              className="hidden md:inline-flex h-8 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
              title="Mở Hồ sơ AI"
              onClick={(event) => {
                captureDialogReturnFocus(event.currentTarget);
                openPreferencesDialog();
              }}
            >
              <SlidersHorizontal className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Hồ sơ AI</span>
            </Button>
          )}
          {returnTo && (
            <Link href={returnTo} className={cn('text-xs font-medium text-primary underline', !unified && 'hidden sm:inline-flex')}>
              Quay lại
            </Link>
          )}
          {!sidebarOpen && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Hội thoại mới"
              title="Hội thoại mới"
              className="size-8"
              onClick={handleNewChat}
            >
              <Plus className="size-4" aria-hidden="true" />
            </Button>
          )}
          <div ref={headerMenuRef} className="relative">
            <Button
              ref={headerMenuTriggerRef}
              type="button"
              variant="ghost"
              size="icon-sm"
              data-testid="workspace-more-actions"
              aria-label="Tùy chọn trợ lý"
              aria-haspopup="menu"
              aria-expanded={headerMenuOpen}
              className="size-8 text-muted-foreground hover:text-foreground"
              onClick={() => setHeaderMenuOpen((open) => !open)}
            >
              <MoreHorizontal className="size-4" aria-hidden="true" />
            </Button>
            {headerMenuOpen && (
              <div
                role="menu"
                aria-label="Tùy chọn bổ sung"
                className="absolute right-0 top-full z-40 mt-1.5 min-w-52 rounded-xl border border-border bg-popover p-1.5 text-xs shadow-lg"
              >
                {unified && companion.conversation && companion.usesUnifiedEngine && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      dialogReturnFocusRef.current = headerMenuTriggerRef.current;
                      setHeaderMenuOpen(false);
                      openStudySessionDialog();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-foreground hover:bg-muted sm:hidden"
                  >
                    <GraduationCap className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                    <span>Bắt đầu ôn tập</span>
                  </button>
                )}
                {unified && actorId && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      dialogReturnFocusRef.current = headerMenuTriggerRef.current;
                      setHeaderMenuOpen(false);
                      openPreferencesDialog();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-foreground hover:bg-muted md:hidden"
                  >
                    <SlidersHorizontal className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                    <span>Hồ sơ AI</span>
                  </button>
                )}
                {canEditOwnedRoadmap(operatorWorkflow.capabilities) && (!unified || companion.newConversationEnabled) && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      dialogReturnFocusRef.current = headerMenuTriggerRef.current;
                      setHeaderMenuOpen(false);
                      operatorWorkflow.setEditFormOpen(true);
                      if (!operatorWorkflow.ownedEditPlansLoaded) void operatorWorkflow.loadOwnedEditPlans();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-foreground hover:bg-muted"
                  >
                    <PencilLine className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                    <span>Sửa My Roadmap</span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  data-testid="workspace-theme-toggle"
                  aria-label={`Giao diện: ${AI_WORKSPACE_THEME_LABELS[themePreference]}. Bấm để đổi giao diện`}
                  onClick={() => {
                    cyclePreference();
                    setHeaderMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-foreground hover:bg-muted"
                >
                  {themePreference === 'dark' ? (
                    <Moon className="size-3.5 shrink-0" aria-hidden="true" />
                  ) : themePreference === 'system' ? (
                    <Monitor className="size-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Sun className="size-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>Giao diện: {AI_WORKSPACE_THEME_LABELS[themePreference]}</span>
                </button>
                {companion.consentAcceptedForConversation && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="workspace-revoke-consent"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      void companion.revokeAccountConsent();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-foreground hover:bg-muted"
                  >
                    <span>Thu hồi đồng ý AI</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      }
    >
      {(() => {
        return (
          <div ref={workspaceSplitRef} data-workspace-layout={workspaceExpanded ? 'expanded' : 'split'} className={cn('flex min-h-0 min-w-0 flex-1', showFocusSplit ? 'flex-row' : 'flex-col')}>
            <div
              className={cn('flex min-h-0 min-w-0 flex-col', !showFocusSplit && 'flex-1', showFocusSplit && canSplitFocus && !workspaceExpanded && 'flex-none', showFocusSplit && (!canSplitFocus || workspaceExpanded) && 'hidden')}
              style={showFocusSplit && canSplitFocus && !workspaceExpanded
                ? { flex: `0 0 calc(${clampedSplitRatio * 100}% - ${12 * clampedSplitRatio}px)`, minWidth: 320 }
                : undefined}
            >
              {workflowFocusId && unified ? (
                <section aria-label="Yêu cầu lộ trình" className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
                  <div className="mx-auto flex max-w-4xl flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-h2">Yêu cầu lộ trình</h2>
                      <Button type="button" size="sm" variant="outline" onClick={() => selectFocus()}>Quay lại hội thoại</Button>
                    </div>
                    {workflowLinked && activeWorkflowTask && operatorSharedHandlers ? (
                      <RoadmapWorkflowCard
                        task={activeWorkflowTask}
                        actorId={actorId}
                        capabilities={operatorWorkflow.capabilities}
                        catalog={catalog}
                        {...operatorSharedHandlers}
                      />
                    ) : (
                      <p role={workflowReadPending ? 'status' : 'alert'} className="text-sm text-muted-foreground">
                        {workflowReadPending ? 'Đang tải yêu cầu lộ trình…' : workspaceLinkUnavailable}
                      </p>
                    )}
                  </div>
                </section>
              ) : (
          <AgentChatTimeline
            actorId={actorId}
            authReady
            loading={companion.loading || operatorWorkflow.loading}
            conversation={companion.conversation}
            conversationId={companion.conversationId}
            catalog={catalog}
            companionEnabled={companion.capabilities?.enabled}
            companionActionsEnabled={companion.capabilities?.features.actions === true}
            developmentPreview={companion.capabilities?.developmentPreview}
            operatorCapabilities={operatorWorkflow.capabilities}
            cloneFlows={companion.cloneFlows}
            busy={companion.busy || operatorWorkflow.busy}
            actionPending={companion.actionPending}
            activeTurnPending={companion.activeTurnPending}
            activeTurnId={companion.activeTurn?.turnId}
            hasPending={companion.hasPending}
            optimisticTurn={companion.optimisticTurn}
            hasPendingFeedback={companion.hasPendingFeedback}
            unavailableImages={companion.unavailableImages}
            turnCursor={companion.turnCursor}
            turnsLoading={companion.turnsLoading}
            actionRead={companion.actionRead}
            error={showStandaloneOperator ? (companion.error || operatorWorkflow.error) : companion.error}
            operatorTask={showStandaloneOperator || operatorTaskLinkedInConversation ? operatorWorkflow.task : null}
            operatorWorkflowHandlers={showStandaloneOperator || operatorTaskLinkedInConversation ? operatorSharedHandlers : undefined}
            onArchive={operatorWorkflow.busy || operatorWorkflow.pending ? undefined : operatorWorkflow.archiveCreatedPlan}
            onSelectSharedTask={selectInlineWorkflowTask}
            operatorCommandError={showStandaloneOperator || operatorTaskLinkedInConversation ? operatorWorkflow.commandError : ''}
            operatorRecoveryNotFound={operatorWorkflow.recoveryNotFound}
            roadmapWorkflowStage={
              activeWorkflowTask?.status === 'COMPLETED'
                ? 'SAVED'
                : activeWorkflowTask?.status === 'WAITING_CONFIRMATION'
                  ? 'WAITING_CONFIRMATION'
                  : activeWorkflowTask?.status === 'APPLY_QUEUED' || activeWorkflowTask?.status === 'VERIFYING'
                    ? 'VERIFYING'
                    : activeWorkflowTask?.status === 'WAITING_INPUT'
                      ? 'WAITING_INPUT'
                      : companion.conversation?.roadmapWorkflow?.stage
            }
            autoPreparingTurnId={autoPreparingTurnId}
            onQuestionReply={companion.replyToQuestion}
            onClarificationReply={(answer) => {
              void companion.sendTurn(answer, companion.consentAcceptedForConversation, false);
            }}
            requestRecoveryId={urlParams.requestRecoveryId}
            onRetryRecoveryLookup={operatorWorkflow.retryRecoveryLookup}
            onLoadOlderTurns={() => void companion.loadOlderTurns()}
            onStartAction={(action) => {
              const effect = resolveUnifiedWorkspaceEntryEffect(action, Boolean(unified && companion.conversation && companion.usesUnifiedEngine));
              if (effect === 'ROADMAP_REQUEST') return startRoadmapPrompt(companion.draft);
              if (effect === 'STUDY_SESSION') return openStudySessionDialog();
              if (isUnifiedRoadmapMode) companion.switchToChatMode();
              setIntentKind('chat');
              if (effect === 'ANALYSIS_SOURCE') {
                if (!companion.draft.trim()) companion.setDraft('Phân tích giúp tôi ');
                openContextPicker();
                return;
              }
              if (effect === 'STUDY_REQUEST' && !companion.draft.trim()) companion.setDraft('Tạo cho tôi một phiên ôn tập về ');
              composerRef.current?.focus();
            }}
            onQuickPrompt={(text, createMode) => {
              const parsed = parseWorkspaceCommand(text);
              if (createMode || parsed.kind === 'create-roadmap') {
                startRoadmapPrompt(parsed.kind === 'create-roadmap' ? parsed.goal : text);
              } else {
                setIntentKind('chat');
                companion.setDraft(text);
              }
              composerRef.current?.focus();
            }}
            onRetryTurn={() => {
              if (companion.optimisticTurn) void companion.sendTurn(companion.optimisticTurn.text, companion.consentAcceptedForConversation);
            }}
            onSetUnavailableImage={(attId, add) => companion.setUnavailableImages((prev) => {
              const next = new Set(prev);
              if (add) next.add(attId); else next.delete(attId);
              return next;
            })}
            onSaveCloneFlow={companion.saveCloneFlow}
            onConfirmClone={(cid, tid, flow) => void companion.handleConfirmClone(cid, tid, flow)}
            onCancelClone={(cid, tid, flow) => void companion.handleCancelClone(cid, tid, flow)}
            onCheckClone={(cid, tid, flow) => void companion.handleCheckClone(cid, tid, flow)}
            onPrepareClone={(cid, tid, rid, title) => void companion.handlePrepareClone(cid, tid, rid, title)}
            onSelectComposedClone={(turn, cid) => void companion.handleSelectComposedClone(turn, cid)}
            onOpenComposedOperatorSelection={(turn, candidateId, operation) => {
              if (!companion.conversation) return;
              const candidateTitle = turn.result?.readView?.candidates.find((c) => c.id === candidateId)?.title ?? 'Lộ trình công khai';
              companion.setComposedOperatorSelection({ turnId: turn.turnId, candidateId, sourceTitle: candidateTitle, operation });
              setOperatorConsentCheckedProfile('');
              companion.setRoadmapDialogOpen(true);
              if (operation === 'APPEND') void companion.loadComposedAppendTargets();
            }}
            onPrepareRoadmapRecovery={(recovery, needsModal) => {
              if (!needsModal) {
                void companion.prepareRoadmapInConversation({ goalText: '', operatorConsentAccepted: true, recovery });
                return;
              }
              companion.setRecoveryAction(recovery);
              companion.setDraft(recovery.recovery.reviewedGoal);
              setOperatorConsentCheckedProfile('');
              companion.setRoadmapDialogOpen(true);
            }}
            onOpenRoadmapDecision={(turn, decision, cloneTitle) => {
              if (decision.destination.kind === 'CLONE') {
                void companion.handlePrepareClone(companion.conversationId, turn.turnId, decision.destination.sourceRoadmapId, cloneTitle ?? 'Lộ trình');
                return;
              }
              if (companion.usesUnifiedEngine && decision.destination.kind === 'CREATE' && operatorProfile) {
                const decisionGoal = 'goal' in decision ? decision.goal : '';
                const decisionDraft = 'compositionDraft' in decision ? decision.compositionDraft : undefined;
                const unifiedTurnId = 'unifiedTurnId' in decision ? decision.unifiedTurnId : turn.turnId;
                void companion.prepareRoadmapInConversation({
                  goalText: decisionGoal || companion.draft || 'Lộ trình học tập',
                  unifiedTurnId,
                  ...(decisionDraft ? { compositionDraft: decisionDraft } : {}),
                  operatorConsentAccepted: true,
                });
                return;
              }
              companion.setCompanionRoadmapAction({ conversationId: companion.conversationId, turnId: turn.turnId, decision });
              setOperatorConsentCheckedProfile('');
              companion.setRoadmapDialogOpen(true);
            }}
            onOpenItemEditDecision={(turn, decision) => {
              captureDialogReturnFocus(typeof document !== 'undefined' ? document.activeElement : null);
              openItemEditDecisionInWorkspace(
                operatorWorkflow.openOwnedEditForTarget,
                operatorWorkflow.setOwnedEditStructureChanges,
                decision,
                companion.conversation
                  ? { conversationId: companion.conversation.conversationId, turnId: turn.turnId, conversationRevision: companion.conversation.revision }
                  : undefined,
              );
            }}
            onSelectFeedbackTask={(t) => {
              companion.setSelectedContexts([]);
              operatorWorkflow.selectTask(t.taskId);
              if (t.status === 'WAITING_CONFIRMATION') companion.setFeedbackTask(t);
              composerRef.current?.focus();
            }}
            onPracticeReveal={(tid, qid, stg) => void companion.handlePracticeReveal(tid, qid, stg)}
            onOpenResearchActivity={openActivityDrawer}
            onOpenArtifact={(artifactId) => selectFocus({ kind: 'artifact', id: artifactId })}
            onOpenStudySession={(sessionId) => selectFocus({ kind: 'session', id: sessionId })}
          />
          )}

          {/* Bottom Composer */}
          {unifiedStartUnavailable && (
            <p role="status" className="px-4 pb-2 text-sm text-muted-foreground sm:px-6">
              Chưa thể mở hội thoại mới lúc này. Bạn vẫn có thể xem lại lịch sử hội thoại.
            </p>
          )}
          {isUnifiedRoadmapMode && !inWorkflowReply && !companion.feedbackTask && (
            <div
              data-testid="roadmap-workflow-strip"
              className="mx-auto mb-1.5 flex w-full max-w-4xl flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs"
            >
              {companion.conversation?.roadmapWorkflow ? (() => {
                const latestTurnStatus = companion.conversation.turns[companion.conversation.turns.length - 1]?.status;
                const staleWorkflowAfterFailure = !activeWorkflowTask
                  && (latestTurnStatus === 'FAILED' || latestTurnStatus === 'UNKNOWN' || latestTurnStatus === 'CANCELLED');
                const effectiveStage = activeWorkflowTask?.status === 'COMPLETED'
                  ? 'SAVED'
                  : activeWorkflowTask?.status === 'WAITING_CONFIRMATION'
                    ? 'WAITING_CONFIRMATION'
                    : activeWorkflowTask?.status === 'APPLY_QUEUED' || activeWorkflowTask?.status === 'VERIFYING'
                      ? 'VERIFYING'
                      : activeWorkflowTask?.status === 'WAITING_INPUT'
                        ? 'WAITING_INPUT'
                        : activeWorkflowTask?.status === 'UNKNOWN' || activeWorkflowTask?.status === 'FAILED' || staleWorkflowAfterFailure
                          ? 'UNKNOWN'
                          : companion.conversation.roadmapWorkflow.stage;
                return (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-primary">
                    {ROADMAP_WORKFLOW_STAGE_LABELS[effectiveStage] ?? 'Đang xử lý'}
                  </span>
                  <span className="text-foreground">
                    Mục tiêu: {companion.conversation.roadmapWorkflow.activeGoal}
                  </span>
                  {companion.conversation.roadmapWorkflow.assumptions.length > 0 && (
                    <span className="rounded-full bg-background/80 px-2 py-0.5 text-[11px] text-muted-foreground">
                      {companion.conversation.roadmapWorkflow.assumptions[0]}
                    </span>
                  )}
                </div>
                );
              })() : companion.pendingRoadmapConfig ? (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-primary">Tạo &amp; Sửa Roadmap</span>
                    <button
                      type="button"
                      onClick={() => companion.setPendingRoadmapConfig((prev) => prev
                        ? { ...prev, sourcePreference: prev.sourcePreference === 'SUGGESTED' ? 'SELECTED' : 'SUGGESTED' }
                        : prev)}
                      className={cn(
                        'rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors',
                        companion.pendingRoadmapConfig.sourcePreference === 'SUGGESTED'
                          ? 'border-primary/40 bg-primary/15 text-primary'
                          : 'border-border bg-background text-muted-foreground',
                      )}
                    >
                      {companion.pendingRoadmapConfig.sourcePreference === 'SUGGESTED' ? 'Bạn tự đề xuất' : 'Dùng nguồn đã chọn'}
                    </button>
                    <select
                      aria-label="Mức độ chi tiết lộ trình"
                      value={companion.pendingRoadmapConfig.targetDepth}
                      onChange={(e) => {
                        const depth = e.target.value as 'SIMPLE' | 'STANDARD' | 'DETAILED';
                        companion.setPendingRoadmapConfig((prev) => prev ? { ...prev, targetDepth: depth } : prev);
                      }}
                      className="rounded-md border border-border bg-background px-1.5 py-0.5 text-[11px] text-foreground"
                    >
                      <option value="SIMPLE">Đơn giản</option>
                      <option value="STANDARD">Trung bình</option>
                      <option value="DETAILED">Chi tiết</option>
                    </select>
                  </div>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto px-0 text-[11px]"
                    onClick={(event) => {
                      captureDialogReturnFocus(event.currentTarget);
                      openPreferencesDialog();
                    }}
                  >
                    Cập nhật Hồ sơ AI
                  </Button>
                </>
              ) : null}
            </div>
          )}
          {(!workflowFocusId || !unified || inWorkflowReply) && <AgentChatComposer
            textareaRef={composerRef}
            value={activeValue}
            intentKind={composerIntentKind}
            actorId={actorId}
            busy={companion.busy || operatorWorkflow.busy}
            hasPending={companion.hasPending || Boolean(operatorWorkflow.pending)}
            activeTurn={companion.activeTurn}
            activeTurnPending={companion.activeTurnPending}
            canSubmit={composerSubmitState.canSubmit}
            submitBlockedMessage={composerSubmitState.blockedReason}
            showLegacySkillPicker={!companion.usesUnifiedEngine}
            selectedImage={companion.selectedImage}
            imageConsentAccepted={companion.imageConsentAccepted}
            imagePolicy={companion.imagePolicy}
            canAttachImages={Boolean(companion.capabilities?.features.images)}
            selectedContexts={companion.selectedContexts}
            selectedFocusSources={unified ? companion.selectedFocusSources : null}
            selectedSkillIds={companion.selectedSkillRoadmapIds}
            catalog={catalog}
            feedbackTask={companion.feedbackTask}
            activeWorkflowTask={activeWorkflowTask}
            commandMenuOpen={commandMenuOpen}
            commandMenuIndex={commandMenuIndex}
            draftStatusNode={actorId ? (
              <AgentWorkspaceDraftStatus
                content={companion.workspaceContent}
                status={companion.workspaceDraftStatus}
                remoteView={companion.workspaceDraft.remoteView}
                onRetry={() => void companion.workspaceDraft.retrySave(companion.workspaceContent)}
                onUseRemote={companion.workspaceDraft.useRemote}
                onOverwrite={companion.workspaceDraft.overwriteRemote}
                onClear={() => void companion.workspaceDraft.clear()}
              />
            ) : null}
            onChangeValue={setActiveValue}
            onSelectCommand={handleSelectSlashCommand}
            onCloseCommandMenu={() => setCommandMenuOpen(false)}
            onMoveCommandMenu={setCommandMenuIndex}
            onToggleIntent={(kind) => {
              if (companion.usesUnifiedEngine) {
                if (kind === 'create-roadmap') {
                  startRoadmapPrompt('');
                } else {
                  companion.switchToChatMode();
                  setIntentKind('chat');
                  composerRef.current?.focus();
                }
                return;
              }
              setIntentKind(kind);
              composerRef.current?.focus();
            }}
            onToggleSkillId={(skillId) => companion.setSelectedSkillRoadmapIds((prev) =>
              prev.includes(skillId) ? prev.filter((id) => id !== skillId) : prev.length >= 3 ? prev : [...prev, skillId],
            )}
            onOpenContextPicker={openContextPicker}
            onClearContext={(context) => companion.setSelectedContexts(companion.selectedContexts.filter((item) => JSON.stringify(item.ref) !== JSON.stringify(context.ref)))}
            onClearFocusSource={companion.clearFocusSource}
            onSelectImageFile={handleSelectImageFile}
            onClearImage={() => companion.clearSelectedImage()}
            onToggleImageConsent={(acc) => companion.setImageConsentVersion(acc ? companion.imagePolicyVersion : '')}
            onClearFeedbackTask={() => {
              companion.setFeedbackTask(null);
              companion.setDraft('');
            }}
            onCancelActiveTurn={requestStopActiveTurn}
            onSubmit={() => {
              if (companion.actionPending) {
                void companion.retryPendingRoadmapAction();
                return;
              }
              if (operatorWorkflow.pending) {
                operatorWorkflow.retryPendingCommand();
                return;
              }
              void executeSubmit(false);
            }}
          />}
            </div>
            {showFocusSplit && canSplitFocus && !workspaceExpanded && (
              <div
                role="separator"
                aria-label="Điều chỉnh kích thước khung chat"
                aria-orientation="vertical"
                aria-valuemin={Math.round(splitMinimum! * 100)}
                aria-valuemax={Math.round(splitMaximum! * 100)}
                aria-valuenow={Math.round(clampedSplitRatio * 100)}
                tabIndex={0}
                className="relative flex w-3 shrink-0 cursor-col-resize touch-none items-center justify-center outline-none before:absolute before:inset-y-0 before:left-1/2 before:w-px before:bg-border focus-visible:before:bg-primary focus-visible:after:absolute focus-visible:after:inset-y-1/3 focus-visible:after:left-1/2 focus-visible:after:w-1 focus-visible:after:-translate-x-1/2 focus-visible:after:rounded-full focus-visible:after:bg-ring/30"
                onKeyDown={handleSplitKeyDown}
                onPointerDown={handleSplitPointerDown}
                onPointerMove={handleSplitPointerMove}
                onPointerUp={handleSplitPointerEnd}
                onPointerCancel={handleSplitPointerEnd}
                onLostPointerCapture={handleSplitPointerEnd}
              />
            )}
            {showFocusSplit && readbackFocus && readbackFocus.kind !== 'workflow' && focusConversationId && actorId && (
              <div
                className={cn('flex min-h-0 min-w-0 flex-col', canSplitFocus && !workspaceExpanded && 'flex-none', canSplitFocus && !workspaceExpanded && 'border-l border-border/60')}
                style={canSplitFocus && !workspaceExpanded
                  ? { flex: `0 0 calc(${(1 - clampedSplitRatio) * 100}% - ${12 * (1 - clampedSplitRatio)}px)`, minWidth: 360 }
                  : { flex: '1 1 0%', minWidth: 0 }}
              >
                <UnifiedWorkspaceFocusPanel
                  key={JSON.stringify([actorId, focusConversationId, readbackFocus.kind, readbackFocus.id])}
                  actorId={actorId}
                  conversationId={focusConversationId}
                  kind={readbackFocus.kind}
                  id={readbackFocus.id}
                  expanded={workspaceExpanded}
                  canExpand={canSplitFocus}
                  onToggleExpanded={() => setWorkspaceExpanded((expanded) => !expanded)}
                  onClose={() => {
                    focusReturnRequested.current = true;
                    selectFocus();
                  }}
                  onSelectArtifact={(id) => selectFocus({ kind: 'artifact', id })}
                  onUseStudySummary={canUseUnifiedFocusAction
                    ? (summary, id, label) => prepareRoadmapFromFocus('session', id, label, summary)
                    : undefined}
                  onContinueStudy={canUseUnifiedFocusAction ? (goal) => openStudySessionDialog(goal) : undefined}
                  onPrepareRoadmapFromArtifact={canUseUnifiedFocusAction
                    ? (summary, id, label) => prepareRoadmapFromFocus('artifact', id, label, summary)
                    : undefined}
                  onArtifactDeleted={() => void unifiedHistory.loadPage()}
                />
              </div>
            )}
          </div>
        );
      })()}
    </AiWorkspaceFrame>

        <Dialog
          open={contextDrawerOpen}
          onOpenChange={(open) => { if (open) openContextPicker(); else cancelContextPicker(); }}
          aria-labelledby="companion-context-dialog-title"
          contentClassName="max-w-2xl"
          workspaceTheme={resolvedTheme}
        >
          <DialogContent onClose={cancelContextPicker} className="max-h-[calc(100dvh-2rem)] max-w-2xl overflow-y-auto">
            <div className="space-y-1 pr-8">
              <DialogTitle id="companion-context-dialog-title">Nguồn cho câu hỏi</DialogTitle>
              <DialogDescription>Chọn tối đa 5 nguồn học, xem trước từng nguồn và bỏ nguồn bất cứ lúc nào.</DialogDescription>
            </div>
            <div className="mt-5 max-h-[65dvh] overflow-y-auto">
              {actorId && (
                <CompanionContextPicker
                  actorId={actorId}
                  preselect={companion.selectedImage ? undefined : urlParams.preselect}
                  defaultOpen
                  disabled={companion.busy || companion.activeTurnPending || companion.hasPending || companion.actionPending || Boolean(companion.selectedImage)}
                  selectedContexts={contextSelectionDraft}
                  initialCatalog={catalog}
                  cachedOwned={ownedRoadmapsCache}
                  onOwnedLoaded={setOwnedRoadmapsCache}
                  onChange={setContextSelectionDraft}
                />
              )}
            </div>
            <div className="mt-4 flex justify-end border-t border-border/70 pt-3">
              <Button type="button" onClick={confirmContextPicker}>Hoàn tất</Button>
            </div>
          </DialogContent>
        </Dialog>

      <ConfirmDialog
        isOpen={combinedConsentOpen}
        onClose={() => setCombinedConsentOpen(false)}
        workspaceTheme={resolvedTheme}
        title="Đồng ý sử dụng NexEdu AI"
        message={companion.consentSummary ?? 'NexEdu AI sử dụng câu hỏi và thông tin học tập bạn cho phép chia sẻ để hỗ trợ học tập. AI có thể mắc lỗi. Bạn có thể xem và quản lý dữ liệu đã lưu.'}
        cancelLabel="Không đồng ý"
        confirmLabel="Đồng ý và tiếp tục"
        confirmDisabled={consentProfileAtOpen !== consentProfile()
          || pendingConsentAction === 'CREATE_ROADMAP' && !operatorProfile}
        onConfirm={() => {
          if (consentProfileAtOpen !== consentProfile()) return false;
          setCombinedConsentOpen(false);
          void executeSubmit(true).catch(() => companion.setError('Không thể gửi yêu cầu lúc này. Nội dung vẫn được giữ để bạn thử lại.'));
        }}
      >
        <details className="rounded-xl border border-border/70 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
          <summary className="cursor-pointer select-none font-semibold text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded">
            Chi tiết xử lý dữ liệu
          </summary>
          <div className="mt-2 space-y-2 leading-relaxed">
            {companion.consentDisclosureSections && companion.consentDisclosureSections.length > 0 ? (
              companion.consentDisclosureSections.map((section, idx) => (
                <div key={`${section.slot}-${section.providerId}-${idx}`} className="rounded-lg border border-border/50 bg-background/70 p-2">
                  <p className="font-semibold text-foreground">
                    {section.providerId} ({section.modelId}) · {section.slot}
                  </p>
                  <p className="mt-0.5">{section.disclosure}</p>
                  <p className="mt-0.5 text-[11px] opacity-90">
                    Khu vực xử lý: {section.region} · Lưu giữ: {section.retention}
                  </p>
                </div>
              ))
            ) : (
              <p className="whitespace-pre-line">{companion.consentDisclosure ?? 'Dữ liệu học tập chỉ được gửi theo phạm vi bạn cho phép.'}</p>
            )}
            <p className="text-[11px] text-muted-foreground">
              Bạn có thể sửa hoặc xóa từng mục đã lưu trong Hồ sơ AI bất kỳ lúc nào.
            </p>
          </div>
        </details>
      </ConfirmDialog>

      <ConfirmDialog
        isOpen={!!activeTurnCancelTarget}
        onClose={() => setActiveTurnCancelTarget(null)}
        workspaceTheme={resolvedTheme}
        title="Dừng câu trả lời đang tạo?"
        message="NexEdu sẽ gửi yêu cầu dừng cho câu trả lời đang hiển thị. Nếu cuộc trò chuyện hoặc lượt trả lời đã đổi, yêu cầu sẽ không được gửi."
        confirmLabel="Dừng câu trả lời"
        onConfirm={confirmStopActiveTurn}
      />
      {activeTurnCancelChanged && <p role="alert" className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">Lượt trả lời đã thay đổi. Hãy kiểm tra trạng thái trước khi thử lại.</p>}

      {/* Secondary / Composed / Append Roadmap Preparation Dialog */}
      <Dialog
        open={companion.roadmapDialogOpen}
        workspaceTheme={resolvedTheme}
        onOpenChange={(open) => {
          if (!open && companion.busy) return;
          companion.setRoadmapDialogOpen(open);
          if (!open) {
            companion.setRecoveryAction(null);
            companion.setCompanionRoadmapAction(null);
            companion.setComposedOperatorSelection(null);
          }
        }}
        aria-labelledby="composed-roadmap-title"
      >
        <DialogContent onClose={companion.busy ? undefined : () => companion.setRoadmapDialogOpen(false)} className="max-w-md">
          <DialogTitle id="composed-roadmap-title">
            {companion.recoveryAction ? 'Khôi phục chuẩn bị My Roadmap'
              : companion.composedOperatorSelection?.operation === 'APPEND' ? 'Thêm Skill vào My Roadmap'
                : 'Chuẩn bị đề xuất My Roadmap'}
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed text-muted-foreground">
            {companion.recoveryAction
              ? 'Hệ thống dùng lại đúng mã yêu cầu và mục tiêu đã lưu trước đó.'
              : 'Bạn sẽ kiểm tra bản xem trước và tự xác nhận trước khi bất kỳ thay đổi nào được lưu.'}
          </DialogDescription>
          {companion.composedOperatorSelection?.operation === 'APPEND' && (
            <div className="my-2 grid gap-2 text-xs">
              <label htmlFor="composed-append-target" className="font-medium">Chọn My Roadmap đích</label>
              <select
                id="composed-append-target"
                value={companion.composedAppendPlanId}
                onChange={(e) => companion.setComposedAppendPlanId(e.target.value)}
                className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm"
              >
                <option value="">Chọn My Roadmap</option>
                {companion.composedAppendPlans?.entries.map((p) => (
                  <option key={p.id} value={p.id}>{p.title} · phiên bản {p.revision}</option>
                ))}
              </select>
              {companion.composedAppendPlansLoading && <p className="text-muted-foreground">Đang tải danh sách...</p>}
              {companion.composedAppendPlansError && <p className="text-destructive">{companion.composedAppendPlansError}</p>}
            </div>
          )}
          <label className="my-2 flex items-start gap-2 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={operatorConsentChecked}
              onChange={(e) => setOperatorConsentCheckedProfile(e.target.checked ? operatorProfile : '')}
              className="mt-0.5 accent-primary"
            />
            <span>Tôi đồng ý chuẩn bị bản xem trước và sẽ kiểm tra lại trước khi lưu vào My Roadmap.</span>
          </label>
          {operatorWorkflow.capabilities?.disclosure &&
            <p className="mb-2 text-xs text-muted-foreground">{operatorWorkflow.capabilities.disclosure}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" disabled={companion.busy} onClick={() => companion.setRoadmapDialogOpen(false)}>Hủy</Button>
            <Button
              type="button"
              size="sm"
              disabled={!operatorConsentChecked || companion.busy}
              loading={companion.busy}
              onClick={() => {
                if (companion.composedOperatorSelection) {
                  void companion.handleSelectComposedOperatorAction(operatorConsentChecked);
                } else if (companion.companionRoadmapAction?.decision.destination.kind === 'APPEND') {
                  void companion.handlePrepareAppend(operatorConsentChecked);
                } else {
                  const decisionGoal = companion.companionRoadmapAction?.decision && 'goal' in companion.companionRoadmapAction.decision
                    ? companion.companionRoadmapAction.decision.goal
                    : '';
                  const decisionDraft = companion.companionRoadmapAction?.decision
                    && 'compositionDraft' in companion.companionRoadmapAction.decision
                    ? companion.companionRoadmapAction.decision.compositionDraft
                    : undefined;
                  void companion.prepareRoadmapInConversation({
                    goalText: decisionGoal || companion.draft,
                    unifiedTurnId: companion.companionRoadmapAction?.decision.unifiedTurnId,
                    operatorConsentAccepted: operatorConsentChecked,
                    recovery: companion.recoveryAction ?? undefined,
                    compositionDraft: decisionDraft,
                  });
                }
              }}
            >
              Tiếp tục
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Privacy & Data Dialog */}
      <Dialog open={privacyDialogOpen} onOpenChange={setPrivacyDialogOpen} workspaceTheme={resolvedTheme} aria-labelledby="privacy-info-title">
        <DialogContent onClose={() => setPrivacyDialogOpen(false)} className="max-w-md">
          <DialogTitle id="privacy-info-title">Quyền riêng tư &amp; dữ liệu</DialogTitle>
          <div className="my-2 space-y-2.5 text-xs leading-relaxed text-muted-foreground">
            <p>• Nội dung câu hỏi được dùng để trả lời và tra cứu Skill công khai trong catalog NexEdu.</p>
            <p>• Hội thoại được lưu tối đa {COMPANION_BOUNDS.payloadRetentionDays} ngày; bạn có thể xóa bất kỳ lúc nào.</p>
            <p>• Những thông tin học tập hữu ích được chọn lọc có thể được ghi nhớ để hỗ trợ bạn ở các hội thoại sau. Đây có thể là thông tin tự khai hoặc nhận xét ôn tập, không phải kết luận về năng lực.</p>
            <p>• Xóa hội thoại sẽ ngừng sử dụng và xóa nội dung ghi nhớ có nguồn từ hội thoại đó. Bạn có thể sửa hoặc quên thông tin đã xác nhận trong Hồ sơ AI.</p>
            <p>• Tài liệu cá nhân của bạn chỉ dùng theo quyền truy cập đã xác minh; ảnh gửi lên lưu tối đa 24 giờ.</p>
            <p>• Không nhập mật khẩu, khóa bảo mật hoặc thông tin cá nhân nhạy cảm vào khung chat.</p>
            <button
              type="button"
              onClick={() => setPrivacyExpanded((v) => !v)}
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              <span>Xem thêm lưu ý</span>
              <ChevronDown className={cn('size-3.5 transition-transform', privacyExpanded && 'rotate-180')} />
            </button>
            {privacyExpanded && (
              <p className="rounded-lg bg-muted/50 p-2.5">
                Mọi thao tác ghi hoặc sửa đổi My Roadmap đều tách biệt và chỉ thực thi khi bạn xác nhận bản xem trước cuối cùng.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" size="sm" onClick={() => setPrivacyDialogOpen(false)}>Đóng</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Owned Roadmap Edit Modal (preserves full EDIT_OWNED_ROADMAP feature parity) */}
      <Dialog
        open={operatorWorkflow.editFormOpen}
        onOpenChange={(open) => {
          if (!open && operatorWorkflow.busy) return;
          operatorWorkflow.setEditFormOpen(open);
        }}
        workspaceTheme={resolvedTheme}
        focusTrapOptions={menuDialogFocusTrapOptions}
        aria-labelledby="owned-edit-title"
      >
        <DialogContent onClose={operatorWorkflow.busy ? undefined : () => operatorWorkflow.setEditFormOpen(false)} className="max-h-[88dvh] max-w-2xl overflow-y-auto">
          <DialogTitle id="owned-edit-title">Chỉnh sửa My Roadmap hiện có</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Chọn My Roadmap đang hoạt động và thao tác cụ thể. Mọi thay đổi đều phải qua bản xem trước trước khi lưu.
          </DialogDescription>
          <div className="my-2 grid gap-4 text-sm">
            {operatorWorkflow.ownedEditLoading && !operatorWorkflow.ownedEditPlan && (
              <p role="status" className="text-xs text-muted-foreground">Đang tải danh sách My Roadmap...</p>
            )}
            {operatorWorkflow.ownedEditPlans.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label htmlFor="owned-edit-plan" className="grid gap-1.5 text-xs font-medium">
                  My Roadmap cần sửa
                  <select
                    id="owned-edit-plan"
                    value={operatorWorkflow.ownedEditPlanId}
                    onChange={(e) => void operatorWorkflow.loadOwnedEditPlan(e.target.value)}
                    className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
                  >
                    <option value="">Chọn My Roadmap</option>
                    {operatorWorkflow.ownedEditPlans.map((plan) => (
                      <option key={plan.id} value={plan.id}>{plan.title} · phiên bản {plan.revision}</option>
                    ))}
                  </select>
                </label>
                <label htmlFor="owned-edit-op" className="grid gap-1.5 text-xs font-medium">
                  Thao tác
                  <select
                    id="owned-edit-op"
                    value={operatorWorkflow.ownedEditMode ?? ''}
                    disabled={!operatorWorkflow.ownedEditPlan}
                    onChange={(e) => {
                      const mode = e.target.value ? e.target.value as OwnerRoadmapActionOperation : null;
                      operatorWorkflow.setOwnedEditMode(mode);
                      operatorWorkflow.setOwnedEditPlacementIds([]);
                    }}
                    className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
                  >
                    <option value="">Chọn thao tác</option>
                    {ownedEditMenuOperations(unified).map((operation) => (
                      <option key={operation} value={operation}>{ownedEditOperationLabels[operation]}</option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {unified && operatorWorkflow.ownedEditPlan && !operatorWorkflow.ownedEditAssisted && operatorWorkflow.ownedEditMode === 'ITEM_ADD' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label htmlFor="owned-edit-source-roadmap" className="grid gap-1.5 text-xs font-medium">
                  Lộ trình nguồn
                  <select
                    id="owned-edit-source-roadmap"
                    value={operatorWorkflow.ownedEditSourceRoadmapId}
                    onChange={(e) => {
                      operatorWorkflow.setOwnedEditSourceRoadmapId(e.target.value);
                      operatorWorkflow.setOwnedEditSourcePlacementId('');
                    }}
                    className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
                  >
                    <option value="">Chọn lộ trình nguồn</option>
                    {operatorWorkflow.ownedEditSourceRoadmaps.map((roadmap) => (
                      <option key={roadmap.id} value={roadmap.id}>{roadmap.title}</option>
                    ))}
                  </select>
                </label>
                <label htmlFor="owned-edit-source-placement" className="grid gap-1.5 text-xs font-medium">
                  Mục cần thêm
                  <select
                    id="owned-edit-source-placement"
                    value={operatorWorkflow.ownedEditSourcePlacementId}
                    disabled={!operatorWorkflow.ownedEditSourceRoadmapId}
                    onChange={(e) => operatorWorkflow.setOwnedEditSourcePlacementId(e.target.value)}
                    className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
                  >
                    <option value="">Chọn mục nguồn</option>
                    {operatorWorkflow.ownedEditSourcePlacements.map((placement) => {
                      const source = operatorWorkflow.ownedEditSourceRoadmaps.find((roadmap) => roadmap.id === operatorWorkflow.ownedEditSourceRoadmapId);
                      const item = catalog?.dataset.items.find((candidate) => candidate.id === placement.itemId);
                      const group = source?.groups.find((candidate) => candidate.id === placement.groupId);
                      return <option key={placement.id} value={placement.id}>{item?.title ?? 'Mục kiến thức'} · {group?.title ?? 'Nhóm'} · {placement.order + 1}</option>;
                    })}
                  </select>
                  {operatorWorkflow.ownedEditSourceRoadmapId && !operatorWorkflow.ownedEditSourcePlacements.length && (
                    <span className="font-normal text-muted-foreground">Không còn mục nguồn phù hợp để thêm vào lộ trình này.</span>
                  )}
                </label>
                <label htmlFor="owned-edit-target-group" className="grid gap-1.5 text-xs font-medium">
                  Nhóm đích
                  <select
                    id="owned-edit-target-group"
                    value={operatorWorkflow.ownedEditGroupId}
                    onChange={(e) => operatorWorkflow.selectOwnedEditGroup(e.target.value)}
                    className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
                  >
                    <option value="">Chọn nhóm đích</option>
                    {operatorWorkflow.ownedEditGroups.map((group) => <option key={group.id} value={group.id}>{group.title}</option>)}
                  </select>
                </label>
                <label htmlFor="owned-edit-item-importance" className="grid gap-1.5 text-xs font-medium">
                  Độ ưu tiên
                  <select
                    id="owned-edit-item-importance"
                    value={operatorWorkflow.ownedEditImportance}
                    onChange={(e) => operatorWorkflow.setOwnedEditImportance(e.target.value as 'REQUIRED' | 'RECOMMENDED' | 'OPTIONAL')}
                    className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
                  >
                    <option value="REQUIRED">Bắt buộc</option>
                    <option value="RECOMMENDED">Nên học</option>
                    <option value="OPTIONAL">Tùy chọn</option>
                  </select>
                </label>
                <label htmlFor="owned-edit-item-context" className="grid gap-1.5 text-xs font-medium sm:col-span-2">
                  Bối cảnh riêng (không bắt buộc)
                  <Textarea id="owned-edit-item-context" maxLength={5000} value={operatorWorkflow.ownedEditItemContext}
                    onChange={(e) => operatorWorkflow.setOwnedEditItemContext(e.target.value)} />
                </label>
              </div>
            )}

            {operatorWorkflow.ownedEditPlan && !operatorWorkflow.ownedEditAssisted && operatorWorkflow.ownedEditMode === 'RENAME_TITLE' && (
              <label htmlFor="owned-edit-title-input" className="grid gap-1.5 text-xs font-medium">
                Tên mới
                <Input
                  id="owned-edit-title-input"
                  value={operatorWorkflow.ownedEditTitle}
                  onChange={(e) => operatorWorkflow.setOwnedEditTitle(e.target.value)}
                />
              </label>
            )}

            {operatorWorkflow.ownedEditPlan && !operatorWorkflow.ownedEditAssisted
              && (operatorWorkflow.ownedEditMode === 'REMOVE_PLACEMENTS' || unified && operatorWorkflow.ownedEditMode === 'ITEM_REMOVE') && (
              <div className="grid max-h-52 gap-1.5 overflow-y-auto rounded-lg border p-2.5 text-xs">
                {unified && operatorWorkflow.ownedEditMode === 'ITEM_REMOVE' && <p className="text-muted-foreground">Chọn tối đa 20 mục.</p>}
                {operatorWorkflow.ownedEditPlan.document.placements.map((placement, idx) => {
                  const checked = operatorWorkflow.ownedEditPlacementIds.includes(placement.id);
                  return (
                    <label key={placement.id} className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={unified && operatorWorkflow.ownedEditMode === 'ITEM_REMOVE' && !checked && operatorWorkflow.ownedEditPlacementIds.length >= 20}
                        onChange={() => operatorWorkflow.setOwnedEditPlacementIds((cur) =>
                          checked ? cur.filter((id) => id !== placement.id)
                            : unified && operatorWorkflow.ownedEditMode === 'ITEM_REMOVE' && cur.length >= 20 ? cur : [...cur, placement.id],
                        )}
                      />
                      <span>{operatorWorkflow.ownedEditPlacementLabel(placement.id, idx)}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {unified && operatorWorkflow.ownedEditPlan && !operatorWorkflow.ownedEditAssisted && operatorWorkflow.ownedEditMode === 'ITEM_UPDATE' && (
              <div className="grid gap-3">
                <label htmlFor="owned-edit-update-placement" className="grid gap-1.5 text-xs font-medium">
                  Mục cần cập nhật
                  <select id="owned-edit-update-placement" value={operatorWorkflow.ownedEditUpdatePlacementId}
                    onChange={(e) => operatorWorkflow.selectOwnedEditUpdatePlacement(e.target.value)}
                    className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal">
                    <option value="">Chọn mục</option>
                    {operatorWorkflow.ownedEditPlan.document.placements.map((placement, idx) => (
                      <option key={placement.id} value={placement.id}>{operatorWorkflow.ownedEditPlacementLabel(placement.id, idx)}</option>
                    ))}
                  </select>
                </label>
                {operatorWorkflow.ownedEditUpdatePlacement && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label htmlFor="owned-edit-update-importance" className="grid gap-1.5 text-xs font-medium">
                      Độ ưu tiên
                      <select id="owned-edit-update-importance" value={operatorWorkflow.ownedEditImportance}
                        onChange={(e) => operatorWorkflow.setOwnedEditImportance(e.target.value as 'REQUIRED' | 'RECOMMENDED' | 'OPTIONAL')}
                        className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal">
                        <option value="REQUIRED">Bắt buộc</option>
                        <option value="RECOMMENDED">Nên học</option>
                        <option value="OPTIONAL">Tùy chọn</option>
                      </select>
                    </label>
                    <label htmlFor="owned-edit-update-context" className="grid gap-1.5 text-xs font-medium sm:col-span-2">
                      Bối cảnh riêng
                      <Textarea id="owned-edit-update-context" maxLength={5000} value={operatorWorkflow.ownedEditItemContext}
                        onChange={(e) => operatorWorkflow.setOwnedEditItemContext(e.target.value)} />
                    </label>
                    {operatorWorkflow.ownedEditUpdatePlacement.ref.kind === 'PRIVATE' && (
                      <>
                        <label htmlFor="owned-edit-private-title" className="grid gap-1.5 text-xs font-medium">
                          Tiêu đề mục cá nhân
                          <Input id="owned-edit-private-title" maxLength={200} value={operatorWorkflow.ownedEditPrivateTitle}
                            onChange={(e) => operatorWorkflow.setOwnedEditPrivateTitle(e.target.value)} />
                        </label>
                        <label htmlFor="owned-edit-private-description" className="grid gap-1.5 text-xs font-medium sm:col-span-2">
                          Mô tả mục cá nhân
                          <Textarea id="owned-edit-private-description" maxLength={5000} value={operatorWorkflow.ownedEditPrivateDescription}
                            onChange={(e) => operatorWorkflow.setOwnedEditPrivateDescription(e.target.value)} />
                        </label>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {operatorWorkflow.ownedEditPlan && !operatorWorkflow.ownedEditAssisted
              && (operatorWorkflow.ownedEditMode === 'REORDER_PLACEMENTS' || unified && operatorWorkflow.ownedEditMode === 'ITEM_REORDER') && (
              <>
                {operatorWorkflow.ownedEditMode === 'ITEM_REORDER' && (
                  <label htmlFor="owned-edit-reorder-group" className="grid gap-1.5 text-xs font-medium">
                    Nhóm cần sắp xếp
                    <select id="owned-edit-reorder-group" value={operatorWorkflow.ownedEditGroupId}
                      onChange={(e) => operatorWorkflow.selectOwnedEditGroup(e.target.value)}
                      className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal">
                      <option value="">Chọn nhóm</option>
                      {operatorWorkflow.ownedEditGroups.map((group) => <option key={group.id} value={group.id}>{group.title}</option>)}
                    </select>
                    <span className="font-normal text-muted-foreground">Chỉ các nhóm có tối đa 20 mục được hỗ trợ.</span>
                  </label>
                )}
                {operatorWorkflow.ownedEditMode === 'ITEM_REORDER' && !operatorWorkflow.ownedEditGroups.length && (
                  <p role="status" className="text-xs text-muted-foreground">Không có nhóm phù hợp để sắp xếp tối đa 20 mục.</p>
                )}
                <ol className="grid gap-1.5 text-xs">
                  {operatorWorkflow.ownedEditOrder.map((placementId, idx) => (
                    <li key={placementId} className="flex items-center justify-between gap-2 rounded-lg border p-2">
                      <span>{idx + 1}. {operatorWorkflow.ownedEditPlacementLabel(placementId, idx)}</span>
                      <span className="flex gap-1">
                        <Button type="button" size="sm" variant="outline" disabled={idx === 0} onClick={() => operatorWorkflow.moveOwnedEditPlacement(idx, -1)}>Lên</Button>
                        <Button type="button" size="sm" variant="outline" disabled={idx === operatorWorkflow.ownedEditOrder.length - 1} onClick={() => operatorWorkflow.moveOwnedEditPlacement(idx, 1)}>Xuống</Button>
                      </span>
                    </li>
                  ))}
                </ol>
              </>
            )}

            {unified && operatorWorkflow.ownedEditPlan && !operatorWorkflow.ownedEditAssisted && operatorWorkflow.ownedEditMode === 'EDIT_COMPOSED_STRUCTURE' && (
              <ComposedStructureEditFields
                plan={operatorWorkflow.ownedEditPlan}
                changes={operatorWorkflow.ownedEditStructureChanges}
                onChange={operatorWorkflow.setOwnedEditStructureChanges}
                placementLabel={operatorWorkflow.ownedEditPlacementLabel}
              />
            )}

            {operatorWorkflow.ownedEditPlan && (
              <>
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={operatorWorkflow.ownedEditAssisted}
                    onChange={(e) => operatorWorkflow.setOwnedEditAssisted(e.target.checked)}
                  />
                  <span>Nhờ trợ lý chuẩn bị từ mô tả của tôi</span>
                </label>
                {operatorWorkflow.ownedEditAssisted && (
                  <label htmlFor="owned-edit-assisted-goal" className="grid gap-1.5 text-xs font-medium">
                    Mô tả thay đổi mong muốn
                    <Textarea
                      id="owned-edit-assisted-goal"
                      value={operatorWorkflow.ownedEditGoal}
                      onChange={(e) => operatorWorkflow.setOwnedEditGoal(e.target.value)}
                      placeholder="Mô tả thay đổi mong muốn..."
                    />
                  </label>
                )}
                <label className="flex items-start gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={operatorWorkflow.ownedEditConsent}
                    onChange={(e) => operatorWorkflow.setOwnedEditConsent(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>Tôi đồng ý xem trước thao tác cho My Roadmap đã chọn trước khi xác nhận lưu.</span>
                </label>
              </>
            )}

            {operatorWorkflow.ownedEditError && <p role="alert" className="text-xs text-destructive">{operatorWorkflow.ownedEditError}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => operatorWorkflow.setEditFormOpen(false)}>Đóng</Button>
            <Button
              type="button"
              size="sm"
              disabled={!operatorWorkflow.ownedEditPlan || !operatorWorkflow.ownedEditMode || !operatorWorkflow.ownedEditConsent || operatorWorkflow.busy}
              loading={operatorWorkflow.busy}
              onClick={() => void operatorWorkflow.startOwnedRoadmapEdit()}
            >
              Chuẩn bị bản xem trước
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Conversation */}
      <ConfirmDialog
        isOpen={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId('')}
        title="Xóa hội thoại này?"
        message="Lịch sử hỏi đáp trong hội thoại này sẽ bị xóa. Các My Roadmap đã lưu vẫn được giữ an toàn."
        variant="danger"
        confirmLabel="Xóa hội thoại"
        workspaceTheme={resolvedTheme}
        onConfirm={async () => {
          const targetId = deleteTargetId;
          const deleted = await companion.deleteConversation(targetId);
          if (deleted) {
            if (unified) {
              unifiedHistory.removeByConversation(targetId);
              void unifiedHistory.loadPage();
            }
            if (focusConversationId === targetId) {
              syncUrlConversation(null, false);
            }
          }
          return deleted;
        }}
      />

      {/* Unified AI Task Drawer */}
      <ResearchActivityDrawer
        open={researchActivityOpen}
        onClose={closeResearchActivity}
        unifiedTaskList={unified && actorId ? (
          <UnifiedWorkspaceTaskList actorId={actorId} onOpen={(href) => void handleOpenProjectedHref(href)} />
        ) : undefined}
      />

      {/* Unified Study Session Starter Dialog */}
      <Dialog
        open={studyDialogOpen}
        onOpenChange={(open) => {
          if (!open && studyBusy) return;
          setStudyDialogOpen(open);
          if (!open) setStudyError('');
        }}
        workspaceTheme={resolvedTheme}
        focusTrapOptions={menuDialogFocusTrapOptions}
        aria-labelledby="unified-study-dialog-title"
      >
        <DialogContent onClose={studyBusy ? undefined : () => setStudyDialogOpen(false)} className="max-w-md">
          <DialogTitle id="unified-study-dialog-title">Bắt đầu phiên ôn tập</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Study Coach sẽ tạo bộ câu hỏi trắc nghiệm theo ngữ cảnh bài học để bạn bấm chọn A/B/C/D trực tiếp và nhận giải thích tức thì.
          </DialogDescription>
          <div className="my-2 grid gap-3 text-xs">
            <label htmlFor="unified-study-goal" className="grid gap-1 font-medium">
              Chủ đề hoặc điểm dễ nhầm cần ôn
              <Textarea
                id="unified-study-goal"
                value={studyGoal}
                onChange={(e) => setStudyGoal(e.target.value)}
                placeholder="Ví dụ: Phân biệt authentication và authorization..."
                rows={3}
              />
            </label>
            <label htmlFor="unified-study-depth" className="grid gap-1 font-medium">
              Mức độ ôn tập
              <select
                id="unified-study-depth"
                value={studyDepth}
                onChange={(e) => setStudyDepth(e.target.value as 'SIMPLE' | 'STANDARD' | 'DETAILED')}
                className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm font-normal"
              >
                <option value="SIMPLE">Đơn giản</option>
                <option value="STANDARD">Trung bình</option>
                <option value="DETAILED">Chi tiết</option>
              </select>
            </label>
            <div className="grid gap-1">
              <label htmlFor="unified-study-count" className="font-medium">Số câu tùy chỉnh (1–20)</label>
              <Input
                id="unified-study-count"
                type="number"
                min={1}
                max={20}
                step={1}
                inputMode="numeric"
                value={studyQuestionCount}
                onChange={(event) => setStudyQuestionCount(event.target.value)}
                aria-invalid={Boolean(studyQuestionCountInput.error)}
                aria-describedby="unified-study-count-help"
                placeholder="Để trống để tự chọn"
              />
              <p id="unified-study-count-help" className="text-[11px] text-muted-foreground">
                Nếu mục tiêu có ghi số câu, số đó sẽ được ưu tiên khi để trống.
              </p>
              {studyQuestionCountInput.error && <p role="alert" className="text-destructive">{studyQuestionCountInput.error}</p>}
            </div>
            {studyGoal.trim() && !studyQuestionCountInput.error && studyCountPreview?.status === 'RESOLVED' && (
              <p role="status" className="text-muted-foreground">
                Dự kiến {studyCountPreview.questionTarget} câu.{studyCountPreview.limitNotice ? ` ${studyCountPreview.limitNotice}` : ''}
              </p>
            )}
            {studyGoal.trim() && studyCountPreview?.status === 'CLARIFY' && (
              <p role="alert" className="text-destructive">Mục tiêu có nhiều số câu chưa thống nhất. Hãy sửa mục tiêu hoặc nhập một số câu cụ thể.</p>
            )}
            {studyGoal.trim() && studyCountPreview?.status === 'STOP' && (
              <p role="status" className="text-muted-foreground">Mục tiêu này yêu cầu dừng phiên ôn tập.</p>
            )}
            <p className="text-muted-foreground">
              Nguồn đang chọn: {companion.selectedContexts.filter((c) => (c.ref.kind === 'ITEM' && !c.ref.roadmapId) || c.ref.kind === 'PUBLIC_ROADMAP' || c.ref.kind === 'SKILL_ROADMAP').length}/5 nguồn công khai (nếu bỏ trống hệ thống tự tìm mục phù hợp).
            </p>
            {!studyReady && <p role="status" className="text-sm text-muted-foreground">
              {companion.error ? 'Chưa tải được hội thoại. Hãy đóng hộp thoại và tải lại trang.' : 'Đang tải hội thoại…'}
            </p>}
            {studyError && <p role="alert" className="text-destructive">{studyError}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" disabled={studyBusy} onClick={() => setStudyDialogOpen(false)}>Hủy</Button>
            <Button type="button" size="sm" disabled={studyBusy || !studyReady} loading={studyBusy} onClick={() => void handleStartStudySession()}>
              Bắt đầu ôn tập
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Unified AI Profile Dialog */}
      <Dialog
        open={prefsDialogOpen}
        onOpenChange={(open) => {
          if (!open && prefsBusy) return;
          if (open) setPrefsDialogOpen(true);
          else closePreferencesDialog();
        }}
        workspaceTheme={resolvedTheme}
        contentClassName="max-w-xl"
        focusTrapOptions={menuDialogFocusTrapOptions}
        aria-labelledby="unified-prefs-dialog-title"
      >
        <DialogContent onClose={prefsBusy ? undefined : closePreferencesDialog} className="max-h-[85dvh] max-w-xl overflow-y-auto">
          <DialogTitle id="unified-prefs-dialog-title">Hồ sơ AI</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Chỉ lưu thông tin bạn chủ động xác nhận (hiệu lực 365 ngày, có thể sửa hoặc quên từng trường). Yêu cầu hiện tại trong hội thoại luôn ưu tiên hơn Hồ sơ AI.
          </DialogDescription>
          {unified && actorId && (
            <div className="mt-3 space-y-3">
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-expanded={studyMemoryManagerOpen}
                aria-controls="study-memory-manager"
                onClick={() => setStudyMemoryManagerOpen((open) => !open)}
              >
                {studyMemoryManagerOpen ? 'Ẩn ghi nhớ học tập' : 'Quản lý ghi nhớ học tập'}
              </Button>
              <div id="study-memory-manager" hidden={!studyMemoryManagerOpen}>
                {studyMemoryManagerOpen && (
                  <StudyMemoryManager key={actorId} actorId={actorId} />
                )}
              </div>
            </div>
          )}
          <div className="my-2 space-y-3 text-xs">
            {prefsLoading && <p role="status" className="text-muted-foreground">Đang tải Hồ sơ AI…</p>}
            {profileView && (() => {
              const fieldMeta = (key: AiProfileFieldKeyV2) => profileView.fields.find((f) => f.key === key);
              const renderForget = (key: AiProfileFieldKeyV2, label: string) => {
                const field = fieldMeta(key);
                if (!field || field.state !== 'ACTIVE') return null;
                return (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                    {field.expiresAt && <span>Hết hạn: {new Date(field.expiresAt).toLocaleDateString('vi-VN')}</span>}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-[11px]"
                      disabled={prefsBusy}
                      aria-label={`Quên ${label}`}
                      onClick={() => void handleForgetProfileField(field)}
                    >
                      Quên
                    </Button>
                  </div>
                );
              };
              return (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor="profile-v2-goal" className="font-medium">
                        Mục tiêu học tập {!profileView.setupComplete && <span className="text-destructive">*</span>}
                      </label>
                      {renderForget('GOAL', 'Mục tiêu học tập')}
                    </div>
                    <Input
                      id="profile-v2-goal"
                      maxLength={500}
                      value={profileDraft.GOAL}
                      onChange={(e) => setProfileDraft((prev) => ({ ...prev, GOAL: e.target.value }))}
                      placeholder="Ví dụ: Trở thành Backend Developer trong 3 tháng"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor="profile-v2-bg" className="font-medium">Nền tảng & kinh nghiệm hiện tại</label>
                      {renderForget('BACKGROUND', 'Nền tảng hiện tại')}
                    </div>
                    <Textarea
                      id="profile-v2-bg"
                      rows={2}
                      maxLength={500}
                      value={profileDraft.BACKGROUND}
                      onChange={(e) => setProfileDraft((prev) => ({ ...prev, BACKGROUND: e.target.value }))}
                      placeholder="Ví dụ: Đã biết JS cơ bản, chưa quen SQL và Docker"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor="profile-v2-level" className="font-medium">Mức tự đánh giá</label>
                        {renderForget('SELF_ASSESSED_LEVEL', 'Mức tự đánh giá')}
                      </div>
                      <select
                        id="profile-v2-level"
                        value={profileDraft.SELF_ASSESSED_LEVEL}
                        onChange={(e) => setProfileDraft((prev) => ({ ...prev, SELF_ASSESSED_LEVEL: e.target.value }))}
                        className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm"
                      >
                        <option value="">Chưa chọn</option>
                        <option value="BEGINNER">Mới bắt đầu (tự đánh giá)</option>
                        <option value="FAMILIAR">Đã làm quen (tự đánh giá)</option>
                        <option value="EXPERIENCED">Có kinh nghiệm (tự đánh giá)</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor="profile-v2-avail" className="font-medium">Thời gian học mỗi ngày (phút)</label>
                        {renderForget('AVAILABILITY', 'Thời gian học mỗi ngày')}
                      </div>
                      <Input
                        id="profile-v2-avail"
                        type="number"
                        min={1}
                        max={1440}
                        value={profileDraft.AVAILABILITY}
                        onChange={(e) => setProfileDraft((prev) => ({ ...prev, AVAILABILITY: e.target.value }))}
                        placeholder="Ví dụ: 45"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor="profile-v2-interests" className="font-medium">Chủ đề / công nghệ quan tâm (tối đa 8, ngăn cách bằng dấu phẩy)</label>
                      {renderForget('INTERESTS', 'Chủ đề quan tâm')}
                    </div>
                    <Input
                      id="profile-v2-interests"
                      value={profileDraft.INTERESTS}
                      onChange={(e) => setProfileDraft((prev) => ({ ...prev, INTERESTS: e.target.value }))}
                      placeholder="Ví dụ: PostgreSQL, Spring Boot, Docker"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <label htmlFor="profile-v2-detail" className="font-medium">Độ chi tiết</label>
                        {renderForget('RESPONSE_DETAIL', 'Độ chi tiết')}
                      </div>
                      <select
                        id="profile-v2-detail"
                        value={profileDraft.RESPONSE_DETAIL}
                        onChange={(e) => setProfileDraft((prev) => ({ ...prev, RESPONSE_DETAIL: e.target.value }))}
                        className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm"
                      >
                        <option value="BRIEF">Ngắn gọn</option>
                        <option value="BALANCED">Cân bằng</option>
                        <option value="DETAILED">Chi tiết</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <label htmlFor="profile-v2-style" className="font-medium">Cách giải thích</label>
                        {renderForget('EXPLANATION_STYLE', 'Cách giải thích')}
                      </div>
                      <select
                        id="profile-v2-style"
                        value={profileDraft.EXPLANATION_STYLE}
                        onChange={(e) => setProfileDraft((prev) => ({ ...prev, EXPLANATION_STYLE: e.target.value }))}
                        className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm"
                      >
                        <option value="CONCEPT_FIRST">Khái niệm trước</option>
                        <option value="STEP_BY_STEP">Từng bước</option>
                        <option value="PRACTICE_FIRST">Thực hành trước</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <label htmlFor="profile-v2-depth" className="font-medium">Mức ôn tập</label>
                        {renderForget('STUDY_DEPTH', 'Mức ôn tập')}
                      </div>
                      <select
                        id="profile-v2-depth"
                        value={profileDraft.STUDY_DEPTH}
                        onChange={(e) => setProfileDraft((prev) => ({ ...prev, STUDY_DEPTH: e.target.value }))}
                        className="h-9 w-full rounded-lg border border-input bg-background px-2 text-sm"
                      >
                        <option value="SIMPLE">Đơn giản</option>
                        <option value="STANDARD">Trung bình</option>
                        <option value="DETAILED">Chi tiết</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor="profile-v2-instructions" className="font-medium">Hướng dẫn trình bày bổ sung</label>
                      {renderForget('ADDITIONAL_INSTRUCTIONS', 'Hướng dẫn bổ sung')}
                    </div>
                    <Textarea
                      id="profile-v2-instructions"
                      rows={2}
                      maxLength={1000}
                      value={profileDraft.ADDITIONAL_INSTRUCTIONS}
                      onChange={(e) => setProfileDraft((prev) => ({ ...prev, ADDITIONAL_INSTRUCTIONS: e.target.value }))}
                      placeholder="Ví dụ: Ưu tiên giải thích thuật ngữ bằng tiếng Việt kèm ví dụ ngắn"
                    />
                    <p className="text-[11px] text-muted-foreground">Chỉ dùng cho sở thích trình bày; không thể thay đổi quyền hoặc bỏ qua bước xác nhận hệ thống.</p>
                  </div>

                  <label className="flex items-start gap-2 pt-1 text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={prefConfirmed}
                      onChange={(e) => setPrefConfirmed(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>Tôi xác nhận lưu các thay đổi trong Hồ sơ AI (tối đa 90 ngày).</span>
                  </label>
                  {prefsError && <p role="alert" className="text-destructive">{prefsError}</p>}
                  {prefsNotice && <p role="status" className="text-emerald-700 dark:text-emerald-400">{prefsNotice}</p>}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" size="sm" disabled={!prefConfirmed || prefsBusy} loading={prefsBusy} onClick={() => void handleSaveProfileV2()}>
                      Lưu Hồ sơ AI
                    </Button>
                  </div>
                </div>
              );
            })()}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={closePreferencesDialog}>Đóng</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function AgentWorkspace({
  catalog,
  returnTo: initialReturnTo,
  initialTaskId,
  initialConversationId,
  preselect: initialPreselect,
  workspacePath = '/my-roadmaps/operator',
}: AgentWorkspaceProps) {
  const actorId = usePersonalActorId();
  const hydrated = useHydrated();
  const authLoading = useAppSelector((state) => state.auth.isLoading);
  const searchParams = useSearchParams();
  const router = useRouter();
  const authReady = hydrated && !authLoading;
  const unified = workspacePath === '/ai';

  const urlParams = useMemo<WorkspaceParsedUrl>(() => {
    if (unified) return parseUnifiedWorkspaceUrl(searchParams);

    const preselectResult = companionContextRefSchema.safeParse(
      searchParams.get('contextKind') === 'LESSON'
        ? { kind: 'LESSON', courseId: searchParams.get('courseId'), lessonId: searchParams.get('lessonId') }
        : { kind: searchParams.get('contextKind'), id: searchParams.get('id') },
    );
    const normalized = normalizeWorkspaceUrlParams({
      task: searchParams.get('task') ?? initialTaskId,
      conversation: searchParams.get('conversation') ?? initialConversationId,
      workflow: searchParams.get('workflow') ?? undefined,
      mode: searchParams.get('mode') ?? undefined,
      view: searchParams.get('view') ?? undefined,
    });
    const mode = searchParams.get('mode');
    return {
      taskId: normalized.kind === 'task' ? normalized.taskId : undefined,
      conversationId: normalized.kind === 'conversation' ? normalized.conversationId : undefined,
      focus: normalized.kind === 'conversation' && normalized.workflowTaskId ? { kind: 'workflow', id: normalized.workflowTaskId } : undefined,
      invalidMessage: normalized.kind === 'invalid' ? normalized.message : undefined,
      requestRecoveryId: searchParams.get('requestId') ?? undefined,
      editMode: searchParams.get('edit') === '1',
      editOperation: searchParams.get('operation'),
      editAssisted: searchParams.get('assisted') === '1',
      focusRoadmap: mode === 'OPERATOR',
      preselect: preselectResult.success ? preselectResult.data as CompanionContextRef : initialPreselect,
      returnTo: initialReturnTo,
    };
  }, [initialConversationId, initialPreselect, initialReturnTo, initialTaskId, searchParams, unified]);

  const navigateWorkspace = useCallback<NavigateWorkspace>((params, push = false) => {
    const query = params.toString();
    const href = query ? `${workspacePath}?${query}` : workspacePath;
    if (!unified) {
      router.replace(href, { scroll: false });
      return;
    }
    const next = parseUnifiedWorkspaceUrl(params);
    if (next.invalidMessage || href === `${window.location.pathname}${window.location.search}`) return;
    if (push) window.history.pushState(null, '', href);
    else window.history.replaceState(null, '', href);
  }, [router, unified, workspacePath]);

  if (!authReady) {
    return <AiWorkspaceAuthLoading />;
  }

  if (urlParams.invalidMessage || (unified && !actorId)) {
    const query = searchParams.toString();
    const requestedHref = query ? `${workspacePath}?${query}` : workspacePath;
    return (
      <AppShell constrainedViewport withFooter={false}>
        <div className="m-auto max-w-md rounded-2xl border border-border/70 bg-card p-6 text-center shadow-sm">
          {unified && <h1 className="text-h1">NexEdu AI</h1>}
          {urlParams.invalidMessage ? (
            <>
              <p role="alert" className="mt-2 text-sm font-medium text-foreground">{urlParams.invalidMessage}</p>
              <Button asChild className="mt-4" size="sm">
                <Link href={workspacePath}>{unified ? 'Về lịch sử hội thoại' : 'Mở trợ lý mới'}</Link>
              </Button>
            </>
          ) : (
            <Button asChild className="mt-4" size="sm">
              <Link href={withReturnIntent('/login', requestedHref)}>Đăng nhập để tiếp tục</Link>
            </Button>
          )}
        </div>
      </AppShell>
    );
  }

  return (
    <AgentWorkspaceForActor
      key={actorId ?? 'guest'}
      actorId={actorId}
      catalog={catalog}
      returnTo={urlParams.returnTo}
      urlParams={urlParams}
      workspacePath={workspacePath}
      navigateWorkspace={navigateWorkspace}
    />
  );
}
