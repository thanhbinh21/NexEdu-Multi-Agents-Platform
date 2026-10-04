'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Eye, EyeOff, FilePlus2, Loader2, LockKeyhole, RefreshCw, Rocket, Save, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { PageHeader } from '@/components/ui/page-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { StatusMessage } from '@/components/ui/status-message';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import {
  createCreatorGoalPackDraftAction,
  getDraftAssistanceConfigAction,
  getCreatorAssessmentReferencesAction,
  getCreatorGoalPackDraftAction,
  getCreatorGoalPackPreflightAction,
  getCreatorGoalPacksAction,
  getCreatorPracticalReferencesAction,
  getCreatorRetrievalDefinitionsAction,
  getInstructorCoursesAction,
  publishCreatorGoalPackAction,
  restoreCreatorGoalPackVersionAction,
  withdrawCreatorGoalPackVersionAction,
  updateCreatorGoalPackDraftAction,
  type CreatorAssessmentReferenceDto,
  type CreatorGoalId,
  type CreatorGoalPackDraftDto,
  type CreatorGoalPackDto,
  type CreatorGoalPackPreflightDto,
  type CreatorPracticalReferenceDto,
  type CreatorRetrievalDefinitionDto,
  type DraftAssistanceConfigDto,
  type CourseDto,
  type CreatorGoalPackLifecycleCommandInput,
} from '@/app/actions/instructor';
import { draftToEditorState, editorStateToInput, GoalPackStructuredEditor, type GoalPackEditorState } from '@/components/instructor/goal-pack-structured-editor';
import { DraftAssistancePanel } from '@/components/instructor/draft-assistance-panel';
import { useAppSelector } from '@/lib/redux/hooks';

const GOAL_OPTIONS: Array<{ value: CreatorGoalId; label: string }> = [
  { value: 'FOUNDATION', label: 'Xây nền tảng' },
  { value: 'INTERVIEW', label: 'Chuẩn bị phỏng vấn' },
  { value: 'TECHNOLOGY_UPDATE', label: 'Cập nhật công nghệ' },
];

function createPackKey(title: string) {
  const base = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'NOTE';
  return `KNOWLEDGE_${base}_${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });
}

function statusLabel(status: string) {
  if (status === 'PUBLISHED') return 'Đã publish';
  if (status === 'RETIRED') return 'Đã retire';
  if (status === 'WITHDRAWN') return 'Đã rút khỏi phục vụ';
  return 'Bản nháp';
}

type LifecycleAction = 'WITHDRAW' | 'RESTORE';
type LifecycleStage = 'CONFIRM' | 'SENDING' | 'UNCERTAIN' | 'RELOADING' | 'RETRY_READY' | 'STALE';

interface CreatorLifecycleIntent extends CreatorGoalPackLifecycleCommandInput {
  action: LifecycleAction;
  versionId: string;
  sourceVersion: number;
  userId: string;
  userRole: string;
  stage: LifecycleStage;
  message?: string;
}

function lifecycleIntentStorageKey(userId: string, versionId: string) {
  return `nexedu.creator-pack-lifecycle:${encodeURIComponent(userId)}:${encodeURIComponent(versionId)}`;
}

function readLifecycleIntent(raw: string | null, userId: string, userRole: string, versionId: string): Omit<CreatorLifecycleIntent, 'stage' | 'message'> | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return null;
    const intent = value as Partial<CreatorLifecycleIntent>;
    if (intent.userId !== userId || intent.userRole !== userRole || intent.versionId !== versionId
      || !['WITHDRAW', 'RESTORE'].includes(intent.action ?? '')
      || typeof intent.expectedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(intent.expectedUpdatedAt))
      || typeof intent.reason !== 'string' || intent.reason.trim().length < 10
      || typeof intent.commandId !== 'string' || intent.commandId.length < 8
      || typeof intent.sourceVersion !== 'number') return null;
    return {
      action: intent.action as LifecycleAction,
      versionId: intent.versionId,
      sourceVersion: intent.sourceVersion,
      userId: intent.userId,
      userRole: intent.userRole,
      expectedUpdatedAt: intent.expectedUpdatedAt,
      reason: intent.reason,
      commandId: intent.commandId,
    };
  } catch {
    return null;
  }
}

function persistLifecycleIntent(intent: CreatorLifecycleIntent): boolean {
  try {
    window.sessionStorage.setItem(lifecycleIntentStorageKey(intent.userId, intent.versionId), JSON.stringify({
      action: intent.action,
      versionId: intent.versionId,
      sourceVersion: intent.sourceVersion,
      userId: intent.userId,
      userRole: intent.userRole,
      expectedUpdatedAt: intent.expectedUpdatedAt,
      reason: intent.reason,
      commandId: intent.commandId,
    }));
    return true;
  } catch { return false; }
}

function clearLifecycleIntentStorage(intent: Pick<CreatorLifecycleIntent, 'userId' | 'versionId'>) {
  try { window.sessionStorage.removeItem(lifecycleIntentStorageKey(intent.userId, intent.versionId)); }
  catch { /* Storage failure must not change server state or the displayed result. */ }
}

function readLifecycleIntentStorage(userId: string, userRole: string, versionId: string) {
  try {
    return readLifecycleIntent(window.sessionStorage.getItem(lifecycleIntentStorageKey(userId, versionId)), userId, userRole, versionId);
  } catch {
    return null;
  }
}

export default function CreatorLearningPacksPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const versionId = searchParams.get('versionId');
  const user = useAppSelector((state) => state.auth.user);
  const actorIdentity = user ? `${user.id}:${user.role}` : null;
  const [packs, setPacks] = useState<CreatorGoalPackDto[]>([]);
  const [draft, setDraft] = useState<CreatorGoalPackDraftDto | null>(null);
  const [editor, setEditor] = useState<GoalPackEditorState>(() => draftToEditorState(undefined, 'CREATOR'));
  const [contributionMetadataPersisted, setContributionMetadataPersisted] = useState(false);
  const [courses, setCourses] = useState<CourseDto[]>([]);
  const [assessmentReferences, setAssessmentReferences] = useState<Record<string, CreatorAssessmentReferenceDto[]>>({});
  const [practicalReferences, setPracticalReferences] = useState<CreatorPracticalReferenceDto[]>([]);
  const [retrievalDefinitions, setRetrievalDefinitions] = useState<CreatorRetrievalDefinitionDto[]>([]);
  const [draftAssistanceConfig, setDraftAssistanceConfig] = useState<DraftAssistanceConfigDto | null>(null);
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState('');
  const [creatingNewVersion, setCreatingNewVersion] = useState(false);
  const [newVersionSourceTitle, setNewVersionSourceTitle] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [draftLoadErrorVersionId, setDraftLoadErrorVersionId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [lifecycleIntent, setLifecycleIntent] = useState<CreatorLifecycleIntent | null>(null);
  const [lifecycleActionToConfirm, setLifecycleActionToConfirm] = useState<LifecycleAction | null>(null);
  const [lifecycleReason, setLifecycleReason] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [preflight, setPreflight] = useState<CreatorGoalPackPreflightDto | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const lifecycleReasonRef = useRef<HTMLTextAreaElement | null>(null);
  const assessmentLoading = useRef(new Set<string>());
  const draftLoadGeneration = useRef(0);
  const editorEditRevision = useRef(0);
  const currentVersionIdRef = useRef(versionId);
  const currentActorIdentityRef = useRef(actorIdentity);

  useLayoutEffect(() => {
    const routeChanged = currentVersionIdRef.current !== versionId;
    const actorChanged = currentActorIdentityRef.current !== actorIdentity;
    currentVersionIdRef.current = versionId;
    currentActorIdentityRef.current = actorIdentity;
    if (routeChanged || actorChanged) {
      draftLoadGeneration.current += 1;
      setSaving(false);
      setPublishing(false);
      setLifecycleActionToConfirm(null);
      setLifecycleReason('');
      setLifecycleIntent((current) => current?.versionId === versionId && current.userId === user?.id
        && current.userRole === user?.role ? current : null);
    }
  }, [actorIdentity, user?.id, user?.role, versionId]);

  const invalidateDraftLoad = () => {
    draftLoadGeneration.current += 1;
  };

  const isVersionRouteCurrent = (expectedVersionId: string | null, expectedGeneration: number, expectedActorIdentity: string | null) =>
    currentVersionIdRef.current === expectedVersionId
    && currentActorIdentityRef.current === expectedActorIdentity
    && draftLoadGeneration.current === expectedGeneration;

  const updateEditor = (updater: (current: GoalPackEditorState) => GoalPackEditorState) => {
    editorEditRevision.current += 1;
    setPreflight(null);
    setEditor(updater);
  };

  const updateStructuredEditor = (next: GoalPackEditorState) => {
    editorEditRevision.current += 1;
    setPreflight(null);
    setEditor(next);
  };

  const refreshList = useCallback(async (canCommit: () => boolean = () => true, expectedUserId = user?.id) => {
    const expectedVersionId = versionId;
    const requestGeneration = draftLoadGeneration.current;
    const requestActorIdentity = actorIdentity;
    const result = await getCreatorGoalPacksAction(expectedUserId);
    if (!isVersionRouteCurrent(expectedVersionId, requestGeneration, requestActorIdentity) || !canCommit()) return;
    if (result.success && result.data) {
      setPacks(result.data);
      setErrorMessage('');
    } else {
      setErrorMessage(result.message || 'Không tải được danh sách goal pack.');
    }
    setLoadingList(false);
  }, [actorIdentity, user?.id]);

  useEffect(() => {
    let active = true;
    const loadInitialData = async () => {
      const expectedVersionId = versionId;
      const requestGeneration = draftLoadGeneration.current;
      const requestActorIdentity = actorIdentity;
      const expectedUserId = user?.id;
      const [packResult, courseResult, practicalResult, retrievalResult, assistanceConfigResult] = await Promise.all([
        getCreatorGoalPacksAction(expectedUserId),
        getInstructorCoursesAction(),
        getCreatorPracticalReferencesAction(),
        getCreatorRetrievalDefinitionsAction(),
        getDraftAssistanceConfigAction(),
      ]);
      if (!active || !isVersionRouteCurrent(expectedVersionId, requestGeneration, requestActorIdentity)) return;
      if (packResult.success && packResult.data) setPacks(packResult.data);
      else setErrorMessage(packResult.message || 'Không tải được danh sách goal pack.');
      setLoadingList(false);
      if (courseResult.success && courseResult.data) setCourses(courseResult.data);
      if (practicalResult.success && practicalResult.data) setPracticalReferences(practicalResult.data);
      if (retrievalResult.success && retrievalResult.data) setRetrievalDefinitions(retrievalResult.data);
      if (assistanceConfigResult.success && assistanceConfigResult.data) setDraftAssistanceConfig(assistanceConfigResult.data);
    };
    void loadInitialData();
    return () => { active = false; };
  }, [actorIdentity, refreshList, user?.id, versionId]);

  useEffect(() => {
    if (!versionId) return;

    const requestGeneration = ++draftLoadGeneration.current;
    const editRevisionAtStart = editorEditRevision.current;
    let active = true;
    const requestActorIdentity = actorIdentity;
    const expectedUserId = user?.id;
    const isCurrentRequest = () => active
      && isVersionRouteCurrent(versionId, requestGeneration, requestActorIdentity);

    const loadDraft = async () => {
      try {
        const result = await getCreatorGoalPackDraftAction(versionId, expectedUserId);
        if (!isCurrentRequest() || editorEditRevision.current !== editRevisionAtStart) return;

        if (!result.success || !result.data) {
          setErrorMessage(result.message || 'Không tải được bản nháp.');
          setDraftLoadErrorVersionId(versionId);
          return;
        }

        setDraft(result.data);
        setEditor(draftToEditorState(result.data));
        setContributionMetadataPersisted(Boolean(result.data.contributionMetadata));
        setExpectedUpdatedAt(result.data.updatedAt);
        setDraftLoadErrorVersionId(null);
        setCreatingNewVersion(false);
        setNewVersionSourceTitle('');
        setErrorMessage('');
        setSuccessMessage('');
        setPreflight(null);
        setPreviewOpen(false);

        const savedIntent = expectedUserId && user?.role
          ? readLifecycleIntentStorage(expectedUserId, user.role, versionId)
          : null;
        if (!savedIntent) {
          setLifecycleIntent((current) => current?.versionId === versionId ? null : current);
          return;
        }

        const lifecycleIntentForSource: CreatorLifecycleIntent = { ...savedIntent, stage: 'RELOADING' };
        if (result.data.ownerId !== savedIntent.userId || result.data.version !== savedIntent.sourceVersion) {
          clearLifecycleIntentStorage(savedIntent);
          setLifecycleIntent({ ...lifecycleIntentForSource, stage: 'STALE', message: 'Không thể xác minh đúng Creator source version. Không gửi lại command này.' });
          return;
        }
        if (savedIntent.action === 'WITHDRAW' && result.data.status === 'WITHDRAWN') {
          clearLifecycleIntentStorage(savedIntent);
          setLifecycleIntent(null);
          setSuccessMessage('Version source đã ở trạng thái rút. Command không được gửi lại.');
          return;
        }
        const expectedRevisionMatches = savedIntent.action === 'RESTORE'
          || Date.parse(result.data.updatedAt) === Date.parse(savedIntent.expectedUpdatedAt);
        const restorableOrWithdrawable = savedIntent.action === 'WITHDRAW'
          ? ['PUBLISHED', 'RETIRED'].includes(result.data.status)
          : ['WITHDRAWN', 'RETIRED'].includes(result.data.status);
        if (!expectedRevisionMatches || !restorableOrWithdrawable) {
          clearLifecycleIntentStorage(savedIntent);
          setLifecycleIntent({ ...lifecycleIntentForSource, stage: 'STALE', message: 'Source version đã sang trạng thái khác. Không gửi lại command; hãy kiểm tra version mới nhất.' });
          return;
        }
        setLifecycleIntent({ ...lifecycleIntentForSource, stage: 'RETRY_READY', message: 'Source version đã được tải lại và vẫn khớp revision ban đầu. Bạn có thể gửi lại cùng command ID.' });
      } catch {
        if (!isCurrentRequest() || editorEditRevision.current !== editRevisionAtStart) return;
        setErrorMessage('Không thể tải bản nháp. Hãy thử tải lại.');
        setDraftLoadErrorVersionId(versionId);
      }
    };

    void loadDraft();

    return () => {
      active = false;
      if (draftLoadGeneration.current === requestGeneration) draftLoadGeneration.current += 1;
    };
  }, [actorIdentity, user?.id, user?.role, versionId]);

  const courseIds = useMemo(() => [...new Set(editor.units.map((unit) => unit.courseId).filter(Boolean))], [editor.units]);
  const courseIdsKey = courseIds.join('|');

  useEffect(() => {
    const expectedVersionId = versionId;
    const requestGeneration = draftLoadGeneration.current;
    const requestActorIdentity = actorIdentity;
    const isCurrentRequest = () => isVersionRouteCurrent(expectedVersionId, requestGeneration, requestActorIdentity);
    const loadAssessmentReferences = async () => {
      for (const courseId of courseIds) {
        if (assessmentReferences[courseId] || assessmentLoading.current.has(courseId)) continue;
        assessmentLoading.current.add(courseId);
        try {
          const result = await getCreatorAssessmentReferencesAction(courseId, user?.id);
          if (isCurrentRequest() && result.success && result.data) setAssessmentReferences((current) => ({ ...current, [courseId]: result.data ?? [] }));
        } finally {
        assessmentLoading.current.delete(courseId);
        }
      }
    };
    void loadAssessmentReferences();
  }, [actorIdentity, courseIdsKey, assessmentReferences, courseIds, user?.id, versionId]);

  const selectedDraftMatchesRoute = !versionId || draft?.id === versionId;
  const selectedDraftLoadFailed = Boolean(versionId && !selectedDraftMatchesRoute && draftLoadErrorVersionId === versionId);
  const selectedDraftLoading = Boolean(versionId && !selectedDraftMatchesRoute && !selectedDraftLoadFailed);
  const unresolvedLifecycleForDraft = Boolean(lifecycleIntent && lifecycleIntent.versionId === draft?.id && lifecycleIntent.stage !== 'STALE');
  const editable = selectedDraftMatchesRoute && (!draft || draft.status === 'DRAFT') && !saving && !publishing && !unresolvedLifecycleForDraft;
  const editorTitle = useMemo(() => draft
    ? `${draft.title} · v${draft.version}`
    : newVersionSourceTitle ? `${newVersionSourceTitle} · version mới` : 'Chia sẻ kiến thức',
  [draft, newVersionSourceTitle]);
  const existingPackDraft = useMemo(() => {
    if (!draft || draft.status === 'DRAFT') return null;
    return packs.find((pack) => pack.key === draft.key)?.versions
      .filter((version) => version.status === 'DRAFT')
      .sort((left, right) => right.version - left.version)[0] ?? null;
  }, [draft, packs]);

  const openDraft = (id: string) => router.push(`/instructor/learning-packs?versionId=${encodeURIComponent(id)}`);

  const startNewDraft = () => {
    invalidateDraftLoad();
    setDraft(null);
    setEditor(draftToEditorState(undefined, 'CREATOR'));
    setContributionMetadataPersisted(false);
    setExpectedUpdatedAt('');
    setDraftLoadErrorVersionId(null);
    setCreatingNewVersion(false);
    setNewVersionSourceTitle('');
    setErrorMessage('');
    setSuccessMessage('');
    setPreflight(null);
    setPreviewOpen(false);
    router.push('/instructor/learning-packs');
  };

  const startNewVersion = () => {
    if (!draft || draft.status === 'DRAFT') return;
    if (loadingList) {
      setErrorMessage('Đang tải các phiên bản hiện có. Hãy thử lại sau khi danh sách tải xong.');
      return;
    }
    const pack = packs.find((item) => item.key === draft.key);
    if (!pack) {
      setErrorMessage('Không xác minh được phiên bản của nội dung này. Tải lại danh sách trước khi tạo version mới.');
      return;
    }
    const currentDraft = pack.versions
      .filter((version) => version.status === 'DRAFT')
      .sort((left, right) => right.version - left.version)[0];
    if (currentDraft) {
      router.push(`/instructor/learning-packs?versionId=${encodeURIComponent(currentDraft.id)}`);
      return;
    }

    invalidateDraftLoad();
    setEditor(draftToEditorState(draft));
    setNewVersionSourceTitle(draft.title);
    setDraft(null);
    setContributionMetadataPersisted(Boolean(draft.contributionMetadata));
    setExpectedUpdatedAt('');
    setDraftLoadErrorVersionId(null);
    setCreatingNewVersion(true);
    setErrorMessage('');
    setSuccessMessage('Nội dung đã được sao chép. Lưu để tạo version mới; bản đang public vẫn giữ nguyên.');
    setPreflight(null);
    setPreviewOpen(false);
    router.replace('/instructor/learning-packs');
  };

  const runPreflight = async () => {
    if (!versionId || creatingNewVersion || !selectedDraftMatchesRoute) return;
    const requestedVersionId = versionId;
    const requestGeneration = draftLoadGeneration.current;
    const requestActorIdentity = actorIdentity;
    const expectedUserId = user?.id;
    setErrorMessage('');
    const result = await getCreatorGoalPackPreflightAction(requestedVersionId, expectedUserId);
    if (!isVersionRouteCurrent(requestedVersionId, requestGeneration, requestActorIdentity)) return;
    if (!result.success || !result.data) {
      setErrorMessage(result.message || 'Không chạy được publish preflight.');
      return;
    }
    setPreflight(result.data);
  };

  const handleSave = async () => {
    if (!user?.id || !selectedDraftMatchesRoute || saving || publishing) return;
    const requestedVersionId = versionId;
    const requestGeneration = draftLoadGeneration.current;
    const requestActorIdentity = actorIdentity;
    const expectedUserId = user.id;
    const canCommitSave = () => isVersionRouteCurrent(requestedVersionId, requestGeneration, requestActorIdentity);
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');
    setPreflight(null);
    const key = editor.key || createPackKey(editor.title);
    const input = editorStateToInput({ ...editor, key }, { includeContributionMetadata: true, contributionAuthorKind: 'CREATOR' });
    const shouldCreateNewVersion = creatingNewVersion;
    const result = !shouldCreateNewVersion && requestedVersionId && expectedUpdatedAt
      ? await updateCreatorGoalPackDraftAction(requestedVersionId, { ...input, expectedUpdatedAt }, expectedUserId)
      : await createCreatorGoalPackDraftAction(input, expectedUserId);

    if (!canCommitSave()) return;

    if (!result.success || !result.data) {
      setErrorMessage(result.message || 'Không lưu được bản nháp.');
      setSaving(false);
      return;
    }

    let savedDraftSnapshot: CreatorGoalPackDraftDto | null = null;
    if (result.data.contributionMetadata === undefined || (result.data.contributionMetadata && !input.contributionMetadata)) {
      try {
        const refreshed = await getCreatorGoalPackDraftAction(result.data.id, expectedUserId);
        if (!canCommitSave()) return;
        if (refreshed.success && refreshed.data) savedDraftSnapshot = refreshed.data;
      } catch {
        if (!canCommitSave()) return;
      }
    }
    if (savedDraftSnapshot) {
      setDraft(savedDraftSnapshot);
      setEditor(draftToEditorState(savedDraftSnapshot));
      setContributionMetadataPersisted(Boolean(savedDraftSnapshot.contributionMetadata));
      setExpectedUpdatedAt(savedDraftSnapshot.updatedAt);
    } else if (result.data.contributionMetadata !== undefined) {
      setContributionMetadataPersisted(Boolean(result.data.contributionMetadata));
    } else {
      setContributionMetadataPersisted((current) => current || Boolean(input.contributionMetadata) || shouldCreateNewVersion);
    }
    if (!editor.key) setEditor((current) => ({ ...current, key }));
    if (!savedDraftSnapshot) setExpectedUpdatedAt(result.data.updatedAt);
    setSuccessMessage(shouldCreateNewVersion
      ? 'Đã tạo version mới ở trạng thái draft. Chạy preflight trước khi publish.'
      : 'Đã lưu draft. Hãy chạy preflight trước khi publish.');
    await refreshList(canCommitSave, expectedUserId);
    if (!canCommitSave()) return;
    if (!requestedVersionId || shouldCreateNewVersion) {
      setCreatingNewVersion(false);
      setNewVersionSourceTitle('');
      router.replace(`/instructor/learning-packs?versionId=${encodeURIComponent(result.data.id)}`);
    }
    setSaving(false);
  };

  const handlePublish = async () => {
    if (!user?.id || !versionId || creatingNewVersion || !selectedDraftMatchesRoute || !expectedUpdatedAt) return;
    const requestedVersionId = versionId;
    const requestGeneration = draftLoadGeneration.current;
    const requestActorIdentity = actorIdentity;
    const expectedUserId = user.id;
    const canCommitPublish = () => isVersionRouteCurrent(requestedVersionId, requestGeneration, requestActorIdentity);
    setPublishing(true);
    setErrorMessage('');
    setSuccessMessage('');
    const result = await publishCreatorGoalPackAction(requestedVersionId, expectedUpdatedAt, expectedUserId);
    if (!canCommitPublish()) return;
    if (!result.success || !result.data) {
      setErrorMessage(result.message || 'Không publish được goal pack.');
      setPublishing(false);
      return;
    }
    setSuccessMessage('Đã publish goal pack. Snapshot này đã khóa; hãy tạo version mới nếu cần chỉnh sửa.');
    await refreshList(canCommitPublish, expectedUserId);
    if (!canCommitPublish()) return;
    const refreshed = await getCreatorGoalPackDraftAction(requestedVersionId, expectedUserId);
    if (!canCommitPublish()) return;
    if (refreshed.success && refreshed.data) {
      setDraft(refreshed.data);
      setEditor(draftToEditorState(refreshed.data));
      setExpectedUpdatedAt(refreshed.data.updatedAt);
    }
    setPublishing(false);
  };

  const handleDraftAssistanceApplied = async () => {
    if (!versionId) return;
    const requestedVersionId = versionId;
    const requestGeneration = draftLoadGeneration.current;
    const requestActorIdentity = actorIdentity;
    const expectedUserId = user?.id;
    const refreshed = await getCreatorGoalPackDraftAction(requestedVersionId, expectedUserId);
    if (!isVersionRouteCurrent(requestedVersionId, requestGeneration, requestActorIdentity)) return;
    if (refreshed.success && refreshed.data) {
      setDraft(refreshed.data);
      setEditor(draftToEditorState(refreshed.data));
      setExpectedUpdatedAt(refreshed.data.updatedAt);
      setPreflight(null);
    }
  };

  const canStartLifecycleAction = (action: LifecycleAction) => {
    if (!draft || !user?.id || !['CREATOR', 'INSTRUCTOR'].includes(user.role) || !selectedDraftMatchesRoute || draft.ownerId !== user.id || !expectedUpdatedAt || expectedUpdatedAt !== draft.updatedAt) return false;
    if (lifecycleIntent && lifecycleIntent.versionId === draft.id && lifecycleIntent.stage !== 'STALE') return false;
    return action === 'WITHDRAW'
      ? ['PUBLISHED', 'RETIRED'].includes(draft.status)
      : ['WITHDRAWN', 'RETIRED'].includes(draft.status);
  };

  const openLifecycleConfirmation = (action: LifecycleAction) => {
    if (!canStartLifecycleAction(action)) return;
    setErrorMessage('');
    setLifecycleIntent(null);
    setLifecycleReason('');
    setLifecycleActionToConfirm(action);
  };

  const closeLifecycleDialog = () => {
    if (lifecycleIntent && ['SENDING', 'RELOADING'].includes(lifecycleIntent.stage)) return;
    setLifecycleActionToConfirm(null);
    setLifecycleReason('');
  };

  const reloadLifecycleSource = async () => {
    if (!lifecycleIntent || !user?.id || lifecycleIntent.stage === 'SENDING' || lifecycleIntent.stage === 'RELOADING') return;
    const intent = lifecycleIntent;
    const requestGeneration = draftLoadGeneration.current;
    const requestActorIdentity = actorIdentity;
    const canCommit = () => isVersionRouteCurrent(intent.versionId, requestGeneration, requestActorIdentity)
      && user?.id === intent.userId && user.role === intent.userRole;
    setLifecycleIntent({ ...intent, stage: 'RELOADING', message: 'Đang tải lại chính xác source version trước khi cho phép retry.' });
    try {
      const result = await getCreatorGoalPackDraftAction(intent.versionId, intent.userId);
      if (!canCommit()) return;
      if (!result.success || !result.data) {
        setLifecycleIntent({ ...intent, stage: 'UNCERTAIN', message: result.message || 'Không tải được source. Hãy tải lại source trước khi retry.' });
        return;
      }
      if (result.data.id !== intent.versionId || result.data.version !== intent.sourceVersion || result.data.ownerId !== intent.userId) {
        clearLifecycleIntentStorage(intent);
        setLifecycleIntent({ ...intent, stage: 'STALE', message: 'Không thể xác minh đúng Creator source version. Không gửi lại command này.' });
        return;
      }
      if (intent.action === 'WITHDRAW' && result.data.status === 'WITHDRAWN') {
        clearLifecycleIntentStorage(intent);
        setDraft(result.data);
        setEditor(draftToEditorState(result.data));
        setExpectedUpdatedAt(result.data.updatedAt);
        setLifecycleIntent(null);
        setSuccessMessage('Version source đã ở trạng thái rút. Command không được gửi lại.');
        return;
      }
      const expectedRevisionMatches = intent.action === 'RESTORE'
        || Date.parse(result.data.updatedAt) === Date.parse(intent.expectedUpdatedAt);
      const statusStillSupportsCommand = intent.action === 'WITHDRAW'
        ? ['PUBLISHED', 'RETIRED'].includes(result.data.status)
        : ['WITHDRAWN', 'RETIRED'].includes(result.data.status);
      if (!expectedRevisionMatches || !statusStillSupportsCommand) {
        clearLifecycleIntentStorage(intent);
        setLifecycleIntent({ ...intent, stage: 'STALE', message: 'Source version đã sang trạng thái khác. Không gửi lại command; hãy kiểm tra version mới nhất.' });
        return;
      }
      setDraft(result.data);
      setEditor(draftToEditorState(result.data));
      setContributionMetadataPersisted(Boolean(result.data.contributionMetadata));
      setExpectedUpdatedAt(result.data.updatedAt);
      setDraftLoadErrorVersionId(null);
      setPreflight(null);
      setLifecycleIntent({ ...intent, stage: 'RETRY_READY', message: 'Đã tải lại đúng source version. Retry sẽ dùng nguyên command ID, lý do và revision ban đầu.' });
    } catch {
      if (!canCommit()) return;
      setLifecycleIntent({ ...intent, stage: 'UNCERTAIN', message: 'Không tải được source. Hãy thử tải lại source trước khi retry.' });
    }
  };

  const sendLifecycleCommand = async (retry: boolean) => {
    if (!user?.id || saving || publishing) return;
    const existingIntent = retry ? lifecycleIntent : null;
    if (retry && (!existingIntent || existingIntent.stage !== 'RETRY_READY')) return;
    const action = existingIntent?.action ?? lifecycleActionToConfirm;
    if (!action || !canStartLifecycleAction(action) && !retry) return;
    if (!retry && lifecycleReason.trim().length < 10) return;

    const requestedVersionId = existingIntent?.versionId ?? versionId;
    const source = draft;
    if (!requestedVersionId || !source || source.id !== requestedVersionId || source.ownerId !== user.id || !expectedUpdatedAt) return;
    const requestGeneration = draftLoadGeneration.current;
    const requestActorIdentity = actorIdentity;
    const canCommit = () => isVersionRouteCurrent(requestedVersionId, requestGeneration, requestActorIdentity)
      && user?.id === (existingIntent?.userId ?? user.id)
      && user.role === (existingIntent?.userRole ?? user.role);
    const intent: CreatorLifecycleIntent = existingIntent ?? {
      action,
      versionId: requestedVersionId,
      sourceVersion: source.version,
      userId: user.id,
      userRole: user.role,
      expectedUpdatedAt: source.updatedAt,
      reason: lifecycleReason.trim(),
      commandId: `creator-lifecycle-${crypto.randomUUID()}`,
      stage: 'SENDING',
    };
    const sendingIntent = { ...intent, stage: 'SENDING' as const, message: undefined };
    if (!persistLifecycleIntent(sendingIntent)) {
      setLifecycleIntent({ ...intent, stage: 'CONFIRM', message: 'Không lưu được lệnh đang chờ vào sessionStorage. Chưa gửi yêu cầu; hãy bật session storage rồi xác nhận lại.' });
      return;
    }
    setLifecycleIntent(sendingIntent);

    const command: CreatorGoalPackLifecycleCommandInput = {
      expectedUpdatedAt: intent.expectedUpdatedAt,
      reason: intent.reason,
      commandId: intent.commandId,
    };
    const setUncertain = (message: string) => {
      if (!canCommit()) return;
      const uncertainIntent = { ...intent, stage: 'UNCERTAIN' as const, message };
      persistLifecycleIntent(uncertainIntent);
      setLifecycleIntent(uncertainIntent);
      setLifecycleActionToConfirm(null);
      setLifecycleReason('');
    };

    try {
      const result = action === 'WITHDRAW'
        ? await withdrawCreatorGoalPackVersionAction(requestedVersionId, command, intent.userId)
        : await restoreCreatorGoalPackVersionAction(requestedVersionId, command, intent.userId);
      if (!canCommit()) return;
      if (!result.success || !result.data) {
        if (result.code >= 500) {
          setUncertain(result.message || 'Kết quả chưa rõ. Tải lại source version trước khi gửi lại cùng command.');
          return;
        }
        clearLifecycleIntentStorage(intent);
        setLifecycleIntent(null);
        setLifecycleActionToConfirm(null);
        const failureMessage = result.message || 'Creator lifecycle command không thành công.';
        const [sourceResult] = await Promise.all([
          getCreatorGoalPackDraftAction(requestedVersionId, intent.userId),
          refreshList(canCommit, intent.userId),
        ]);
        if (!canCommit()) return;
        if (sourceResult.success && sourceResult.data && sourceResult.data.id === requestedVersionId) {
          setDraft(sourceResult.data);
          setEditor(draftToEditorState(sourceResult.data));
          setExpectedUpdatedAt(sourceResult.data.updatedAt);
        } else {
          setDraft(null);
          setDraftLoadErrorVersionId(requestedVersionId);
        }
        setErrorMessage(failureMessage);
        return;
      }

      if (action === 'WITHDRAW') {
        if (result.data.id !== requestedVersionId || result.data.status !== 'WITHDRAWN') {
          setUncertain('Server response did not confirm this exact withdrawal. Reload the source before retrying.');
          return;
        }
        clearLifecycleIntentStorage(intent);
        setLifecycleIntent(null);
        setLifecycleActionToConfirm(null);
        const [sourceResult] = await Promise.all([
          getCreatorGoalPackDraftAction(requestedVersionId, intent.userId),
          refreshList(canCommit, intent.userId),
        ]);
        if (!canCommit()) return;
        if (sourceResult.success && sourceResult.data && sourceResult.data.id === requestedVersionId) {
          setDraft(sourceResult.data);
          setEditor(draftToEditorState(sourceResult.data));
          setExpectedUpdatedAt(sourceResult.data.updatedAt);
          setSuccessMessage('Version đã được rút khỏi phục vụ. Lịch sử learner vẫn được giữ.');
        } else {
          setDraft(null);
          setDraftLoadErrorVersionId(requestedVersionId);
          setErrorMessage('Đã ghi nhận withdrawal. Tải lại trang để xem source version mới nhất.');
        }
        return;
      }

      if (result.data.status !== 'DRAFT' || !result.data.id || result.data.packId !== source.packId) {
        setUncertain('Server response did not confirm a new draft from this source. Reload the source before retrying.');
        return;
      }
      clearLifecycleIntentStorage(intent);
      setLifecycleIntent(null);
      setLifecycleActionToConfirm(null);
      setSuccessMessage(`Đã tạo draft v${result.data.version} từ version source; source vẫn bất biến.`);
      await refreshList(canCommit, intent.userId);
      if (!canCommit()) return;
      router.replace(`/instructor/learning-packs?versionId=${encodeURIComponent(result.data.id)}`);
    } catch {
      setUncertain('Kết quả chưa rõ. Tải lại source version trước khi gửi lại cùng command.');
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Public knowledge"
        title="Chia sẻ kiến thức"
        description="Đóng góp cách giải thích, ví dụ hoặc practice miễn phí để bổ sung cho Foundation. Không cần Course; đóng góp không tạo claim, mastery hay evidence. Foundation claims và assessment formal thuộc NexEdu; field lịch sử vẫn giữ trong draft."
        variant="workspace"
        actions={
          <Button type="button" variant="outline" className="rounded-xl font-bold bg-white/70 shadow-xs" onClick={startNewDraft}>
            <FilePlus2 className="mr-2 size-4" /> Draft mới
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(16rem,0.75fr)_minmax(0,1.5fr)]">
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="flex flex-row items-start justify-between gap-3 border-b border-white/50 pb-4">
            <div>
              <CardTitle className="text-base font-bold text-foreground">Nội dung của bạn</CardTitle>
              <CardDescription className="text-xs text-muted-foreground">Mở lại một phiên bản để tiếp tục chỉnh sửa.</CardDescription>
            </div>
            <Button type="button" variant="ghost" size="icon" aria-label="Tải lại danh sách draft" onClick={() => void refreshList()} disabled={loadingList}>
              <RefreshCw className={`size-4 ${loadingList ? 'animate-spin' : ''}`} />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3 pt-5">
            {loadingList && <p className="rounded-xl border border-dashed border-white/60 p-4 text-xs text-muted-foreground">Đang tải draft...</p>}
            {!loadingList && packs.length === 0 && <p className="rounded-xl border border-dashed border-white/60 p-4 text-xs text-muted-foreground">Chưa có nội dung nào.</p>}
            {packs.map((pack) => (
              <div key={pack.id} className="glass-panel rounded-xl border-white/70 p-3.5">
                <p className="truncate text-sm font-bold text-foreground">{pack.title}</p>
                <div className="mt-3 space-y-1.5">
                  {pack.versions.map((version) => (
                    <button
                      key={version.id}
                      type="button"
                      onClick={() => openDraft(version.id)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-all ${
                        versionId === version.id
                          ? 'border-primary/40 bg-primary/10 text-primary shadow-xs'
                          : 'border-white/60 bg-white/60 text-muted-foreground hover:bg-white hover:text-foreground'
                      }`}
                    >
                      <span>v{version.version} · {statusLabel(version.status)}</span>
                      <span className="text-muted-foreground">{version.unitCount} unit</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="text-base font-bold text-foreground">{editorTitle}</CardTitle>
                <CardDescription className="text-xs text-muted-foreground">Lưu bản nháp bất cứ lúc nào. Preflight kiểm tra nội dung, nguồn và evidence nếu bạn đã khai báo.</CardDescription>
              </div>
              {draft && (
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {draft.status !== 'DRAFT' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={startNewVersion}
                      disabled={loadingList}
                      className="rounded-xl bg-white/70 font-semibold shadow-xs"
                    >
                      {existingPackDraft ? `Mở bản nháp v${existingPackDraft.version}` : 'Tạo version mới'}
                    </Button>
                  )}
                  <StatusBadge status={draft.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED'} customLabel={statusLabel(draft.status)} size="sm" />
                  {user && ['CREATOR', 'INSTRUCTOR'].includes(user.role) && ['PUBLISHED', 'RETIRED'].includes(draft.status) && (
                    <Button type="button" variant="outline" size="sm" onClick={() => openLifecycleConfirmation('WITHDRAW')} disabled={!canStartLifecycleAction('WITHDRAW')} className="rounded-xl bg-white/70 font-semibold shadow-xs">Rút khỏi phục vụ</Button>
                  )}
                  {user && ['CREATOR', 'INSTRUCTOR'].includes(user.role) && ['WITHDRAWN', 'RETIRED'].includes(draft.status) && (
                    <Button type="button" variant="outline" size="sm" onClick={() => openLifecycleConfirmation('RESTORE')} disabled={!canStartLifecycleAction('RESTORE')} className="rounded-xl bg-white/70 font-semibold shadow-xs">Khôi phục thành draft</Button>
                  )}
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-5 pt-5">
            {errorMessage && <StatusMessage type="error" message={errorMessage} />}
            {successMessage && <StatusMessage type="success" message={successMessage} />}
            {lifecycleIntent && lifecycleIntent.versionId === draft?.id && lifecycleIntent.userId === user?.id && lifecycleIntent.userRole === user?.role && (
              <div className={`space-y-3 rounded-xl border p-4 text-sm ${lifecycleIntent.stage === 'STALE' ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-blue-200 bg-blue-50/80 text-blue-950'}`} role="status" aria-live="polite">
                <div>
                  <p className="font-semibold">{lifecycleIntent.action === 'WITHDRAW' ? 'Lệnh rút khỏi phục vụ' : 'Lệnh khôi phục thành draft'}</p>
                  <p className="mt-1 text-xs leading-relaxed">{lifecycleIntent.message || (lifecycleIntent.stage === 'SENDING' ? 'Đang gửi lệnh. Không tự gửi lại.' : 'Kết quả chưa rõ.')}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {lifecycleIntent.stage === 'UNCERTAIN' && (
                    <Button type="button" variant="outline" onClick={() => void reloadLifecycleSource()} className="rounded-xl bg-white/80" disabled={saving || publishing}>
                      <RefreshCw className="mr-2 size-4" /> Tải lại source version
                    </Button>
                  )}
                  {lifecycleIntent.stage === 'RELOADING' && <span className="inline-flex items-center gap-2 text-xs font-semibold"><Loader2 className="size-4 animate-spin" /> Đang tải lại source...</span>}
                  {lifecycleIntent.stage === 'RETRY_READY' && (
                    <Button type="button" onClick={() => void sendLifecycleCommand(true)} disabled={saving || publishing} className="rounded-xl">
                      <RefreshCw className="mr-2 size-4" /> Gửi lại cùng command
                    </Button>
                  )}
                </div>
              </div>
            )}
            {successMessage && draft?.status === 'PUBLISHED' && <Link href={`/learning-packs/${encodeURIComponent(draft.key)}`} className="inline-flex text-sm font-semibold text-primary underline-offset-4 hover:underline">Mở nội dung public như learner</Link>}
            {selectedDraftLoading ? (
              <div className="rounded-xl border border-dashed border-white/60 p-8 text-center text-sm font-medium text-muted-foreground">Đang tải bản nháp...</div>
            ) : selectedDraftLoadFailed ? (
              <div className="flex flex-col items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive" role="alert">
                <p>Không thể tải version đang chọn. Hãy tải lại trang để thử lại.</p>
                <Button type="button" variant="outline" onClick={() => window.location.reload()}>Tải lại version</Button>
              </div>
            ) : (
              <>
                {!editable && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-300/60 bg-amber-50/60 p-3 text-xs font-semibold text-amber-900">
                    <LockKeyhole className="mt-0.5 size-4 shrink-0 text-amber-700" /> Version đã publish/retire là snapshot bất biến. Hãy tạo draft version mới để chỉnh sửa.
                  </div>
                )}
                {editor.contributionMetadata && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs leading-relaxed text-blue-950" role="status">
                    Contribution chỉ xuất bản như nội dung bổ sung; Foundation và Goal core vẫn miễn phí. Nó không tạo Foundation coverage, mastery hoặc evidence. Để trống target claim, requirement và assessment claim/rubric của mọi Unit; các field formal hoặc lịch sử này được giữ trong draft nhưng sẽ chặn publish Contribution.
                  </div>
                )}
                <div className="space-y-2">
                    <Label htmlFor="goal-pack-goal" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Mục tiêu học phù hợp nhất</Label>
                    <Select
                      id="goal-pack-goal"
                      value={editor.goalId}
                      disabled={!editable}
                      onChange={(event) => updateEditor((current) => ({ ...current, goalId: event.target.value as CreatorGoalId }))}
                      options={GOAL_OPTIONS}
                    />
                    <p className="text-[11px] text-muted-foreground">Mục tiêu này phân loại ý định học của gói. Tech News chỉ là nguồn khám phá tùy chọn; việc đọc tin không tự tạo tiến độ, mastery hoặc evidence.</p>
                  </div>
                <div className="space-y-2">
                  <Label htmlFor="goal-pack-title" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Tiêu đề</Label>
                  <Input id="goal-pack-title" value={editor.title} disabled={!editable} onChange={(event) => updateEditor((current) => ({ ...current, title: event.target.value }))} placeholder="Ví dụ: Hiểu và xử lý lỗi HTTP" className="rounded-xl" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="goal-pack-description" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Mô tả</Label>
                  <Textarea id="goal-pack-description" value={editor.description} disabled={!editable} onChange={(event) => updateEditor((current) => ({ ...current, description: event.target.value }))} placeholder="Nêu chủ đề, phạm vi và người đọc có thể hiểu thêm điều gì." className="min-h-24" />
                </div>
                <details className="rounded-xl border border-border/60 bg-white/50 p-3">
                  <summary className="cursor-pointer text-xs font-semibold">Trường outcome/producer formal hoặc lịch sử</summary>
                  <p className="mt-2 text-[11px] text-muted-foreground">Contribution Creator mới phải để trống target claim, requirement và assessment producer. Các field vẫn hiển thị để xem/chỉnh draft lịch sử, nhưng không thể dùng để xuất bản contribution; Pack đã xuất bản giữ nguyên revision và evidence cũ.</p>
                  <div className="mt-3 space-y-2">
                    <Label htmlFor="goal-pack-claims" className="text-xs font-bold text-muted-foreground">Outcome key, mỗi dòng một mục</Label>
                    <Textarea id="goal-pack-claims" value={editor.targetClaims.join('\n')} disabled={!editable} onChange={(event) => updateEditor((current) => ({ ...current, targetClaims: event.target.value.split('\n') }))} placeholder={'reason-about-retries\nchoose-idempotency-boundary'} className="min-h-24 font-mono text-sm" />
                  </div>
                </details>
                <GoalPackStructuredEditor value={editor} onChange={updateStructuredEditor} courses={courses} assessmentReferences={assessmentReferences} practicalReferences={practicalReferences} retrievalDefinitions={retrievalDefinitions} editable={editable} showContributionControls contributionAuthorKind="CREATOR" contributionMetadataPersisted={contributionMetadataPersisted} />
                {draft && draftAssistanceConfig && <DraftAssistancePanel versionId={versionId} draftUpdatedAt={expectedUpdatedAt || draft.updatedAt} editor={editor} config={draftAssistanceConfig} editable={editable} onApplied={handleDraftAssistanceApplied} />}
                {preflight && (
                  <div className={`rounded-xl border p-4 text-xs font-medium ${preflight.status === 'READY' ? 'border-emerald-300/70 bg-emerald-50/70 text-emerald-900' : 'border-amber-300/70 bg-amber-50/70 text-amber-900'}`}>
                    <p className="font-bold text-sm">Preflight: {preflight.status === 'READY' ? editor.contributionMetadata ? 'Producer kỹ thuật đã sẵn sàng' : 'Sẵn sàng xuất bản' : 'Còn điều kiện chưa đạt'}</p>
                    {preflight.blockers.length > 0 ? (
                      <ul className="mt-2 list-disc space-y-1 pl-4">
                        {preflight.blockers.map((blocker, index) => <li key={`${blocker.source}-${blocker.referenceId || 'local'}-${index}`}>{blocker.source}: {blocker.reason}</li>)}
                      </ul>
                    ) : (
                      <p className="mt-1">{editor.contributionMetadata
                        ? 'Preflight producer không phê duyệt contribution. Contribution mới phải claimless, Course-free và qua cổng editorial review riêng; nội dung không tạo mastery/evidence.'
                        : preflight.producer.status === 'NOT_REQUESTED'
                          ? 'Nội dung này xuất bản để đọc public, không phát sinh mastery hoặc assessment evidence.'
                          : 'Evidence producer đã sẵn sàng và nội dung đáp ứng publish contract.'}</p>
                    )}
                  </div>
                )}
                {previewOpen && (
                  <Card className="rounded-2xl border-primary/20 bg-white/70">
                    <CardHeader className="border-b border-border/50 pb-4">
                      <CardTitle className="text-base">Bản xem trước public</CardTitle>
                      <CardDescription>Chỉ bạn thấy bản nháp này. Nội dung chưa được xuất bản và chưa tạo quyền truy cập.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6 pt-5">
                      <div className="space-y-2">
                        <h2 className="text-xl font-bold">{editor.title || 'Chưa có tiêu đề'}</h2>
                        {editor.description && <p className="text-sm text-muted-foreground">{editor.description}</p>}
                        {editor.targetClaims.length > 0 && <p className="text-xs text-muted-foreground">Có outcome/evidence được cấu hình; nội dung đọc không tự ghi nhận mastery.</p>}
                      </div>
                      {editor.units.length === 0 ? <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Thêm ít nhất một Unit để xem trước nội dung.</p> : editor.units.map((unit, index) => (
                        <article key={`${unit.key}-${index}`} className="space-y-4 border-t border-border/50 pt-5">
                          <div><h3 className="font-semibold">{unit.title || `Unit ${index + 1}`}</h3><p className="mt-1 text-xs text-muted-foreground">Khoảng {unit.estimatedMinutes} phút đọc</p></div>
                          {unit.summary && <p className="whitespace-pre-wrap text-sm leading-6">{unit.summary}</p>}
                          {unit.mentalModel && <div className="rounded-lg bg-muted/50 p-3"><p className="mb-1 text-xs font-semibold">Cách hiểu cốt lõi</p><p className="whitespace-pre-wrap text-sm">{unit.mentalModel}</p></div>}
                          {unit.examples.length > 0 && <div><p className="mb-1 text-xs font-semibold">Ví dụ</p><ul className="list-disc space-y-1 pl-5 text-sm">{unit.examples.filter(Boolean).map((item, itemIndex) => <li key={itemIndex}>{item}</li>)}</ul></div>}
                          {unit.counterexamples.length > 0 && <div><p className="mb-1 text-xs font-semibold">Phản ví dụ</p><ul className="list-disc space-y-1 pl-5 text-sm">{unit.counterexamples.filter(Boolean).map((item, itemIndex) => <li key={itemIndex}>{item}</li>)}</ul></div>}
                          {unit.misconceptions.length > 0 && <div><p className="mb-1 text-xs font-semibold">Hiểu lầm thường gặp</p><ul className="list-disc space-y-1 pl-5 text-sm">{unit.misconceptions.filter(Boolean).map((item, itemIndex) => <li key={itemIndex}>{item}</li>)}</ul></div>}
                          {unit.tradeoffs.length > 0 && <div><p className="mb-1 text-xs font-semibold">Đánh đổi</p><ul className="list-disc space-y-1 pl-5 text-sm">{unit.tradeoffs.filter(Boolean).map((item, itemIndex) => <li key={itemIndex}>{item}</li>)}</ul></div>}
                          {unit.sourceReferences.length > 0 && <div className="space-y-1"><p className="text-xs font-semibold">Nguồn</p>{unit.sourceReferences.map((reference, referenceIndex) => <p key={referenceIndex} className="text-xs text-muted-foreground">{reference.title || reference.uri} · {reference.version || 'chưa ghi phiên bản'}</p>)}</div>}
                        </article>
                      ))}
                    </CardContent>
                  </Card>
                )}
                <div className="flex flex-col gap-3 border-t border-white/50 pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                    <ArrowLeft className="size-3.5" />
                    <Link href="/instructor" className="hover:text-primary transition-colors">Về Creator overview</Link>
                    {draft && <span>· Cập nhật {formatDate(draft.updatedAt)}</span>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" onClick={() => setPreviewOpen((open) => !open)} disabled={selectedDraftLoading || saving || publishing} className="rounded-xl font-bold bg-white/70 shadow-xs">
                      {previewOpen ? <EyeOff className="mr-2 size-4" /> : <Eye className="mr-2 size-4" />}{previewOpen ? 'Đóng xem trước' : 'Xem trước public'}
                    </Button>
                    <Button type="button" variant="outline" onClick={() => void runPreflight()} disabled={!versionId || !selectedDraftMatchesRoute || creatingNewVersion || selectedDraftLoading || saving || publishing} className="rounded-xl font-bold bg-white/70 shadow-xs">
                      <ShieldCheck className="mr-2 size-4" /> Preflight
                    </Button>
                    <Button type="button" variant="outline" onClick={() => void handlePublish()} disabled={!versionId || creatingNewVersion || !editable || !expectedUpdatedAt || preflight?.status !== 'READY' || saving || publishing} className="rounded-xl font-bold bg-white/70 shadow-xs">
                      <Rocket className="mr-2 size-4" /> {publishing ? 'Đang xuất bản...' : 'Xuất bản'}
                    </Button>
                    <Button type="button" onClick={() => void handleSave()} disabled={saving || !editable} className="rounded-xl font-bold shadow-xs">
                      <Save className="mr-2 size-4" /> {saving ? 'Đang lưu...' : draft ? 'Lưu draft' : 'Tạo & lưu draft'}
                    </Button>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
      <Dialog
        open={lifecycleActionToConfirm !== null}
        onOpenChange={(open) => { if (!open) closeLifecycleDialog(); }}
        aria-labelledby="creator-lifecycle-title"
        aria-describedby="creator-lifecycle-description"
        focusTrapOptions={{
          escapeDeactivates: false,
          returnFocusOnDeactivate: true,
          initialFocus: () => lifecycleReasonRef.current,
        }}
      >
        <DialogContent onClose={lifecycleIntent?.stage === 'SENDING' ? undefined : closeLifecycleDialog} className="max-w-lg">
              <DialogTitle id="creator-lifecycle-title">
                {lifecycleActionToConfirm === 'WITHDRAW' ? 'Rút version khỏi phục vụ?' : 'Tạo draft từ version source?'}
              </DialogTitle>
              <DialogDescription id="creator-lifecycle-description" className="mt-2">
                {lifecycleActionToConfirm === 'WITHDRAW'
                  ? 'Nội dung sẽ không còn được phục vụ mới. Lịch sử Goal và learner đã dùng nội dung vẫn được giữ.'
                  : 'NexEdu tạo một draft version mới để kiểm tra và chỉnh sửa. Source version hiện tại vẫn bất biến.'}
              </DialogDescription>
              <div className="mt-5 space-y-2">
                <Label htmlFor="creator-lifecycle-reason">Lý do (tối thiểu 10 ký tự)</Label>
                <Textarea
                  id="creator-lifecycle-reason"
                  ref={lifecycleReasonRef}
                  value={lifecycleReason}
                  onChange={(event) => setLifecycleReason(event.target.value)}
                  maxLength={1000}
                  disabled={lifecycleIntent?.stage === 'SENDING'}
                  placeholder="Ghi lý do cần rút nội dung hoặc tạo draft kiểm tra..."
                  className="min-h-24"
                  autoFocus
                />
              </div>
              {lifecycleIntent?.stage === 'CONFIRM' && lifecycleIntent.message && <StatusMessage type="error" message={lifecycleIntent.message} />}
              <DialogFooter className="mt-5">
                <Button type="button" variant="outline" onClick={closeLifecycleDialog} disabled={lifecycleIntent?.stage === 'SENDING'}>Hủy</Button>
                <Button
                  type="button"
                  variant={lifecycleActionToConfirm === 'WITHDRAW' ? 'destructive' : 'default'}
                  onClick={() => void sendLifecycleCommand(false)}
                  disabled={lifecycleIntent?.stage === 'SENDING' || lifecycleReason.trim().length < 10 || !lifecycleActionToConfirm || !canStartLifecycleAction(lifecycleActionToConfirm)}
                >
                  {lifecycleIntent?.stage === 'SENDING'
                    ? <><Loader2 className="mr-2 size-4 animate-spin" /> Đang gửi...</>
                    : lifecycleActionToConfirm === 'WITHDRAW' ? 'Xác nhận rút' : 'Tạo draft mới'}
                </Button>
              </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
