'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Clock3, Loader2, Plus, Trash2 } from 'lucide-react';
import { scheduleTask } from '@/lib/schedule-task';
import type { CreatorResourceManifest, LearningPathCatalogDto, PersonalPathInputItem, PersonalPathItem, PersonalPathSnapshot, SavePersonalPathInput } from '@lms/types';
import {
  getCreatorCandidateAction,
  getPersonalPathAction,
  getPersonalPathHistoryAction,
  getPublicLearningPathCatalogAction,
  savePersonalPathAction,
  type PersonalPathProjectionDto,
} from '@/app/actions/learning';
import { getPublicCourseDetailAction, getPublicCoursesAction } from '@/app/actions/instructor/courses';
import type { CourseDto } from '@/app/actions/instructor/types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { learningLifecycleLabel } from '@/lib/learning/learning-labels';
import { buildLearningUnitHref } from '@/lib/learning/goal-journey';
import { getMissingModuleCandidates, groupContiguousPathItems, insertCreatorPathItem, movePathItem, movePathModule, normalizeAttachedCreatorOrder, removePathModule, type PathModuleIdentity } from '@/lib/learning/personal-path-modules';
import { withCreatorResourceReturnIntent } from '@/lib/return-intent';
import { Select } from '@/components/ui/select';

type Candidate = Extract<PersonalPathItem, { kind: 'KNOWLEDGE' }> & { title: string; sourceTitle: string; sourceModuleTitle: string };
type ModuleCandidate = PathModuleIdentity & { title: string; sourceTitle: string; candidates: Candidate[] };
type CreatorCourseCandidate = { courseId: string; courseVersionId: string; manifest: CreatorResourceManifest; access: 'AVAILABLE' | 'LOCKED'; accessReason: string | null };
type DraftItem = PersonalPathProjectionDto['items'][number];
type PersonalPathHistory = NonNullable<Awaited<ReturnType<typeof getPersonalPathHistoryAction>>['data']>;

interface PendingConfirmation {
  title: string;
  message: string;
  confirmLabel?: string;
  variant?: 'danger' | 'default';
  onConfirm: () => void;
}

const PERSONAL_PATH_REASON_COPY: Record<string, string> = {
  'An active enrollment pinned to this exact Course version is required.': 'Để mở tài nguyên, hãy ghi danh vào đúng phiên bản Course này. Ghi danh cần còn hiệu lực.',
  'Creator resource status could not be checked. Retry to confirm this saved reference.': 'Chưa kiểm tra được trạng thái tài nguyên Creator. Hãy thử lại để xác nhận mục đã lưu.',
  'This exact Course version does not publish supported Creator resources; the saved reference is retained.': 'Phiên bản Course này không cung cấp loại tài nguyên Creator được hỗ trợ. Mục đã lưu vẫn được giữ.',
  'This exact Creator version is unavailable; the saved reference is retained.': 'Phiên bản Creator đã lưu hiện không khả dụng. Mục đã lưu vẫn được giữ.',
  'This exact resource is no longer present; the saved reference is retained.': 'Tài nguyên này không còn trong Course. Mục đã lưu vẫn được giữ.',
  'This Course version is no longer serving Creator resources; the saved reference is retained.': 'Phiên bản Course này không còn cung cấp tài nguyên Creator. Mục đã lưu vẫn được giữ.',
  'Exact knowledge version is unavailable; saved history is retained.': 'Phiên bản kiến thức đã lưu hiện không khả dụng. Lịch sử lộ trình vẫn được giữ.',
};

function personalPathReasonCopy(reason: string | null | undefined): string | null {
  if (!reason) return null;
  return Object.hasOwn(PERSONAL_PATH_REASON_COPY, reason) ? PERSONAL_PATH_REASON_COPY[reason]! : reason;
}

function exactKey(item: PersonalPathItem): string {
  return item.kind === 'KNOWLEDGE'
    ? `KNOWLEDGE\u0000${item.packVersionId}\u0000${item.unitId}\u0000${item.unitKey}`
    : `CREATOR\u0000${item.courseId}\u0000${item.courseVersionId}\u0000${item.resourceKey ?? ''}`;
}

function moduleCandidateIdentityKey(module: PathModuleIdentity): string {
  return `${module.sourceCatalogVersionId}\u0000${module.sourceModuleKey}`;
}

function makeCandidates(paths: LearningPathCatalogDto[]): Candidate[] {
  const byReference = new Map<string, Candidate>();
  for (const path of paths) {
    if (path.version.status !== 'PUBLISHED') continue;
    const sourceTitle = path.version.titleVi || path.version.title;
    for (const section of path.version.sections) {
      for (const mod of section.modules) {
        if (!mod.canStart) continue;
        for (const reference of mod.references) {
          if (reference.status !== 'PUBLISHED') continue;
          const item: Candidate = {
            itemId: '', kind: 'KNOWLEDGE', packVersionId: reference.packVersionId,
            unitId: reference.unitId, unitKey: reference.unitKey, title: reference.unitTitle, sourceTitle,
            sourceCatalogVersionId: path.version.id, sourceModuleKey: mod.key, sourceModuleTitle: mod.title,
          };
          const key = exactKey(item);
          if (!byReference.has(key)) byReference.set(key, item);
        }
      }
    }
  }
  return [...byReference.values()];
}

function makeModuleCandidates(paths: LearningPathCatalogDto[]): ModuleCandidate[] {
  const candidates: ModuleCandidate[] = [];
  for (const path of paths) {
    if (path.version.status !== 'PUBLISHED') continue;
    const sourceTitle = path.version.titleVi || path.version.title;
    for (const section of path.version.sections) {
      for (const mod of section.modules) {
        if (!mod.canStart) continue;
        const refs = mod.references.filter((reference) => reference.status === 'PUBLISHED').map((reference): Candidate => ({
          itemId: '', kind: 'KNOWLEDGE', packVersionId: reference.packVersionId,
          unitId: reference.unitId, unitKey: reference.unitKey, title: reference.unitTitle, sourceTitle,
          sourceCatalogVersionId: path.version.id, sourceModuleKey: mod.key, sourceModuleTitle: mod.title,
        }));
        if (refs.length > 0) candidates.push({
          sourceCatalogVersionId: path.version.id, sourceModuleKey: mod.key,
          title: mod.title, sourceTitle, candidates: refs,
        });
      }
    }
  }
  return candidates;
}

function draftFromProjection(projection: PersonalPathProjectionDto): DraftItem[] {
  const items = projection.items.map((item) => item.kind === 'KNOWLEDGE' && item.sourceModuleKey && !item.sourceCatalogVersionId
    ? { ...item, sourceCatalogVersionId: projection.originalTemplate.catalogVersionId }
    : item);
  return normalizeAttachedCreatorOrder(items);
}

function draftFromSnapshot(snapshot: PersonalPathSnapshot, current: DraftItem[], originalCatalogVersionId: string): DraftItem[] {
  const currentByReference = new Map(current.map((item) => [exactKey(item), item]));
  const items = snapshot.items.map((item) => {
    const found = currentByReference.get(exactKey(item));
    const display = snapshot.display[item.itemId];
    if (found) return { ...found, ...item, itemId: item.itemId } as DraftItem;
    const moduleVersion = item.kind === 'KNOWLEDGE' && item.sourceModuleKey && !item.sourceCatalogVersionId
      ? originalCatalogVersionId : undefined;
    return {
      ...item,
      ...(moduleVersion ? { sourceCatalogVersionId: moduleVersion } : {}),
      title: display?.title || 'Nội dung đã lưu',
      ...(display?.sourceTitle ? { sourceTitle: display.sourceTitle } : {}),
      availability: 'UNKNOWN',
      reason: 'Chưa kiểm tra phiên bản nguồn trong bản nháp.',
      ...(item.kind === 'KNOWLEDGE' ? { selfPractice: null } : { access: 'UNKNOWN', selfPractice: null }),
    } as DraftItem;
  });
  return normalizeAttachedCreatorOrder(items);
}

function saveItems(items: DraftItem[]): PersonalPathInputItem[] {
  return items.map((item) => item.kind === 'KNOWLEDGE'
    ? { itemId: item.itemId, kind: 'KNOWLEDGE' as const, packVersionId: item.packVersionId, unitId: item.unitId, unitKey: item.unitKey,
      ...(item.sourceCatalogVersionId && item.sourceModuleKey ? { sourceCatalogVersionId: item.sourceCatalogVersionId, sourceModuleKey: item.sourceModuleKey } : {}) }
    : { itemId: item.itemId, kind: 'CREATOR' as const, courseId: item.courseId, courseVersionId: item.courseVersionId, ...(item.resourceKey ? { resourceKey: item.resourceKey } : {}), ...(item.attachedToItemId ? { attachedToItemId: item.attachedToItemId } : {}) });
}

function snapshotItems(snapshot: PersonalPathSnapshot): PersonalPathInputItem[] {
  return snapshot.items.map((item) => item.kind === 'KNOWLEDGE'
    ? { itemId: item.itemId, kind: 'KNOWLEDGE' as const, packVersionId: item.packVersionId, unitId: item.unitId, unitKey: item.unitKey,
      ...(item.sourceCatalogVersionId && item.sourceModuleKey ? { sourceCatalogVersionId: item.sourceCatalogVersionId, sourceModuleKey: item.sourceModuleKey } : {}) }
    : { itemId: item.itemId, kind: 'CREATOR' as const, courseId: item.courseId, courseVersionId: item.courseVersionId, ...(item.resourceKey ? { resourceKey: item.resourceKey } : {}), ...(item.attachedToItemId ? { attachedToItemId: item.attachedToItemId } : {}) });
}

function sameSnapshotAsInput(snapshot: PersonalPathSnapshot, title: string, items: PersonalPathInputItem[]): boolean {
  return snapshot.title === title && JSON.stringify(snapshotItems(snapshot)) === JSON.stringify(items);
}

export function PersonalPathEditor({
  planId,
  userId,
  onDirtyChange,
  onSavingChange,
  onSaved,
}: {
  planId: string;
  userId: string;
  onDirtyChange?: (dirty: boolean) => void;
  onSavingChange?: (saving: boolean) => void;
  onSaved?: (saved: { planId: string; revision: number; snapshot: PersonalPathSnapshot }) => void;
}) {
  const [projection, setProjection] = useState<PersonalPathProjectionDto | null>(null);
  const [conflictProjection, setConflictProjection] = useState<PersonalPathProjectionDto | null>(null);
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [title, setTitle] = useState('');
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [moduleCandidates, setModuleCandidates] = useState<ModuleCandidate[]>([]);
  const [selectedModuleCandidateKey, setSelectedModuleCandidateKey] = useState('');
  const [creatorCourses, setCreatorCourses] = useState<CourseDto[]>([]);
  const [creatorSearch, setCreatorSearch] = useState('');
  const [creatorCourseTotal, setCreatorCourseTotal] = useState(0);
  const [creatorCourseId, setCreatorCourseId] = useState('');
  const [creatorCandidate, setCreatorCandidate] = useState<CreatorCourseCandidate | null>(null);
  const [creatorItemKey, setCreatorItemKey] = useState('');
  const [creatorAnchorItemId, setCreatorAnchorItemId] = useState('');
  const [history, setHistory] = useState<PersonalPathHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [loadingCreatorCandidate, setLoadingCreatorCandidate] = useState(false);
  const [searchingCreatorCourses, setSearchingCreatorCourses] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uncertainCommand, setUncertainCommand] = useState(false);
  const [candidateError, setCandidateError] = useState<string | null>(null);
  const [creatorCandidateError, setCreatorCandidateError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<PendingConfirmation | null>(null);
  const [candidateKey, setCandidateKey] = useState('');
  const requestToken = useRef(0);
  const historyToken = useRef(0);
  const candidateToken = useRef(0);
  const creatorListToken = useRef(0);
  const creatorSearchToken = useRef(0);
  const creatorInspectToken = useRef(0);
  const saveInFlight = useRef(false);
  const draftReferences = useRef<Set<string>>(new Set());
  const pendingCommand = useRef<{ signature: string; commandId: string; input: SavePersonalPathInput } | null>(null);
  const dirtyRef = useRef(false);

  const isDirty = Boolean(projection && (title !== projection.snapshot.title
    || JSON.stringify(saveItems(draftItems)) !== JSON.stringify(saveItems(draftFromProjection(projection)))));

  useEffect(() => {
    dirtyRef.current = isDirty || uncertainCommand;
  }, [isDirty, uncertainCommand]);

  useEffect(() => {
    draftReferences.current = new Set(draftItems.map(exactKey));
  }, [draftItems]);

  const loadHistory = useCallback(async () => {
    const token = ++historyToken.current;
    setLoadingHistory(true);
    setHistory(null);
    setHistoryError(null);
    try {
      const result = await getPersonalPathHistoryAction(planId, 1, 20, userId);
      if (token !== historyToken.current) return;
      if (result.success && result.data) setHistory(result.data);
      else setHistoryError(result.message || 'Chưa tải được lịch sử chỉnh sửa.');
    } catch {
      if (token === historyToken.current) setHistoryError('Chưa tải được lịch sử chỉnh sửa. Thử lại khi kết nối ổn định.');
    } finally {
      if (token === historyToken.current) setLoadingHistory(false);
    }
  }, [planId, userId]);

  const loadCandidates = useCallback(async () => {
    const token = ++candidateToken.current;
    const creatorToken = ++creatorListToken.current;
    creatorInspectToken.current += 1;
    setLoadingCandidates(true);
    setCreatorCandidate(null);
    setSearchingCreatorCourses(false);
    setLoadingCreatorCandidate(false);
    try {
      const [result, coursesResult] = await Promise.all([getPublicLearningPathCatalogAction(), getPublicCoursesAction(1, 50)]);
      if (token === candidateToken.current) {
        if (result.success && result.data) {
          setCandidates(makeCandidates(result.data));
          setModuleCandidates(makeModuleCandidates(result.data));
          setCandidateError(null);
        } else {
          setCandidates([]);
          setModuleCandidates([]);
          setCandidateError(result.message || 'Chưa tải được nội dung có thể thêm. Nội dung đã lưu vẫn dùng được.');
        }
      }
      if (creatorToken === creatorListToken.current) {
        if (coursesResult.success && coursesResult.data) {
          setCreatorCourses(coursesResult.data.courses);
          setCreatorCourseTotal(coursesResult.data.total);
          setCreatorCandidateError(null);
        } else setCreatorCandidateError(coursesResult.message || 'Chưa tải được danh sách Course công khai.');
      }
    } catch {
      if (token === candidateToken.current) {
        setCandidates([]);
        setModuleCandidates([]);
        setCandidateError('Chưa tải được nội dung có thể thêm. Nội dung đã lưu vẫn dùng được.');
      }
      if (creatorToken === creatorListToken.current) setCreatorCandidateError('Chưa tải được danh sách Course công khai.');
    } finally {
      if (token === candidateToken.current) setLoadingCandidates(false);
    }
  }, []);

  const loadCreatorCandidate = useCallback(async () => {
    const selectedCourse = creatorCourses.find((course) => course.id === creatorCourseId);
    if (!selectedCourse) return;
    const token = ++creatorInspectToken.current;
    setCreatorCandidate(null);
    setCreatorItemKey('');
    setCreatorCandidateError(null);
    setLoadingCreatorCandidate(true);
    try {
      const detail = await getPublicCourseDetailAction(selectedCourse.slug);
      if (token !== creatorInspectToken.current) return;
      if (!detail.success || !detail.data?.activeVersionId || detail.data.creatorContent?.format !== 'SINGLE_VIDEO') {
        setCreatorCandidateError(detail.message || 'Course này chưa có phiên bản Creator hiện hành để thêm.');
        return;
      }
      const result = await getCreatorCandidateAction(planId, detail.data.id, detail.data.activeVersionId, userId);
      if (token !== creatorInspectToken.current) return;
      if (!result.success || !result.data?.manifest) {
        setCreatorCandidateError(result.message || (result.data?.status === 'UNSUPPORTED' ? 'Course version này không hỗ trợ tài nguyên Creator.' : 'Chưa tải được manifest tài nguyên Creator.'));
        return;
      }
      if (!result.data.selectable) {
        setCreatorCandidateError('Phiên bản này hiện không nhận mục mới. Có thể mở trang Course công khai để xem trạng thái hiện tại.');
        return;
      }
      setCreatorCandidate({
        courseId: detail.data.id,
        courseVersionId: detail.data.activeVersionId,
        manifest: result.data.manifest,
        access: result.data.access ?? 'LOCKED',
        accessReason: result.data.accessReason ?? null,
      });
      setCreatorCandidateError(null);
    } catch {
      if (token === creatorInspectToken.current) setCreatorCandidateError('Chưa kiểm tra được phiên bản Creator. Nội dung đã lưu vẫn được giữ; hãy thử lại.');
    } finally {
      if (token === creatorInspectToken.current) setLoadingCreatorCandidate(false);
    }
  }, [creatorCourseId, creatorCourses, planId, userId]);

  const searchCreatorCourses = useCallback(async () => {
    const token = ++creatorListToken.current;
    creatorSearchToken.current = token;
    creatorInspectToken.current += 1;
    setSearchingCreatorCourses(true);
    setLoadingCreatorCandidate(false);
    setCreatorCandidate(null);
    setCreatorCourseId('');
    setCreatorCandidateError(null);
    try {
      const result = await getPublicCoursesAction(1, 50, creatorSearch);
      if (token !== creatorListToken.current || token !== creatorSearchToken.current) return;
      if (!result.success || !result.data) {
        setCreatorCandidateError(result.message || 'Chưa tải được danh sách Course công khai.');
        return;
      }
      setCreatorCourses(result.data.courses);
      setCreatorCourseTotal(result.data.total);
    } catch {
      if (token === creatorListToken.current && token === creatorSearchToken.current) setCreatorCandidateError('Chưa tải được danh sách Course công khai. Hãy thử lại.');
    } finally {
      if (token === creatorListToken.current && token === creatorSearchToken.current) setSearchingCreatorCourses(false);
    }
  }, [creatorSearch]);

  const loadCurrent = useCallback(async (replaceDraft: boolean) => {
    if (!replaceDraft && dirtyRef.current) {
      setError('Bản nháp đang có thay đổi. Chọn tải lại và bỏ bản nháp nếu muốn thay bằng dữ liệu mới nhất.');
      return null;
    }
    const token = ++requestToken.current;
    setLoading(true);
    setError(null);
    void loadHistory();
    void loadCandidates();
    const pathResult = await Promise.allSettled([getPersonalPathAction(planId, userId)]).then(([result]) => result);
    if (token !== requestToken.current) return null;
    if (pathResult.status === 'fulfilled' && pathResult.value.success && pathResult.value.data) {
      const next = pathResult.value.data;
      if (next.planId !== planId) {
        setError('Lộ trình vừa tải không khớp với mục đang chọn. Tải lại để tiếp tục.');
        setLoading(false);
        return null;
      }
      setProjection(next);
      setConflictProjection(null);
      if (replaceDraft || !dirtyRef.current) {
        setDraftItems(draftFromProjection(next));
        setTitle(next.snapshot.title);
        pendingCommand.current = null;
        setUncertainCommand(false);
      }
      setLoading(false);
      return next;
    }
    const detail = pathResult.status === 'fulfilled' ? pathResult.value.message : null;
    setError(detail || 'Chưa tải được lộ trình. Giữ nguyên bản nháp và thử lại.');
    setLoading(false);
    return null;
  }, [loadCandidates, loadHistory, planId, userId]);

  useEffect(() => {
    const cancel = scheduleTask(() => {
      void loadCurrent(true);
    });
    return () => {
      cancel();
      requestToken.current += 1;
      historyToken.current += 1;
      candidateToken.current += 1;
    };
  }, [loadCurrent]);

  useEffect(() => {
    onDirtyChange?.(isDirty || uncertainCommand);
  }, [isDirty, onDirtyChange, uncertainCommand]);

  useEffect(() => {
    onSavingChange?.(saving);
  }, [saving, onSavingChange]);

  useEffect(() => {
    if (!dirtyRef.current) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [isDirty, uncertainCommand]);

  const selectedReferences = useMemo(() => new Set(draftItems.map(exactKey)), [draftItems]);
  const availableCandidates = candidates.filter((candidate) => !selectedReferences.has(exactKey(candidate)));
  const availableModuleCandidates = moduleCandidates.map((module) => ({
    ...module,
    missing: getMissingModuleCandidates(draftItems, module.candidates, module),
  })).filter((module) => module.missing.length > 0);
  const editable = Boolean(projection?.status === 'ACTIVE' && !saving && !loading && !uncertainCommand && !conflictProjection);
  const canSave = Boolean(projection && projection.status === 'ACTIVE' && !saving && !loading && !conflictProjection
    && (uncertainCommand || isDirty || !projection.isSaved) && title.trim().length > 0);

  const addSelected = () => {
    const candidate = candidates.find((item) => exactKey(item) === candidateKey);
    if (!candidate || draftReferences.current.has(exactKey(candidate)) || !editable || draftItems.length >= 200) return;
    const { itemId: _candidateId, ...reference } = candidate;
    draftReferences.current.add(exactKey(candidate));
    setDraftItems((items) => [...items, { ...reference, itemId: crypto.randomUUID(), availability: 'AVAILABLE', reason: null, selfPractice: { attempted: 0, total: null, needsRevisit: false, completed: false, historyCount: 0 } }]);
    setCandidateKey('');
    setMessage(null);
  };

  const addCreatorSelected = () => {
    if (!creatorCandidate || !creatorItemKey || !editable || draftItems.length >= 200) return;
    const { manifest } = creatorCandidate;
    const resource = creatorItemKey === '__course__' ? null : manifest.resources.find((item) => item.resourceKey === creatorItemKey);
    if (creatorItemKey !== '__course__' && !resource) return;
    const item: DraftItem = {
      itemId: crypto.randomUUID(),
      kind: 'CREATOR',
      courseId: creatorCandidate.courseId,
      courseVersionId: creatorCandidate.courseVersionId,
      ...(resource ? { resourceKey: resource.resourceKey } : {}),
      ...(creatorAnchorItemId ? { attachedToItemId: creatorAnchorItemId } : {}),
      title: resource?.title ?? manifest.title,
      sourceTitle: manifest.title,
      availability: manifest.servingStatus === 'AVAILABLE' && manifest.retainedDeliverable ? 'AVAILABLE' : 'UNAVAILABLE',
      access: creatorCandidate.access,
      reason: creatorCandidate.accessReason,
      creator: {
        courseSlug: manifest.slug, courseTitle: manifest.title, courseVersionNumber: manifest.versionNumber,
        price: manifest.price, accessRequirement: manifest.access,
        ...(resource ? { resourceKind: resource.kind, resourceSummary: resource.summary } : {}),
      },
      selfPractice: null,
    };
    if (draftReferences.current.has(exactKey(item))) {
      setCreatorCandidateError('Mục này đã có trong lộ trình.');
      return;
    }
    draftReferences.current.add(exactKey(item));
    setDraftItems((items) => insertCreatorPathItem(items, item, creatorAnchorItemId || undefined));
    setCreatorItemKey('');
    setMessage(null);
  };

  const addModuleSelected = () => {
    const selectedModule = moduleCandidates.find((candidate) => moduleCandidateIdentityKey(candidate) === selectedModuleCandidateKey);
    if (!selectedModule || !editable) return;
    const missing = getMissingModuleCandidates(draftItems, selectedModule.candidates, selectedModule);
    if (draftItems.length + missing.length > 200) {
      setMessage('Khối này vượt giới hạn 200 mục; không có mục nào được thêm.');
      return;
    }
    if (missing.length === 0) {
      setMessage('Mọi bài học trong khối này đã có trong lộ trình.');
      return;
    }
    const nextItems = missing.map((candidate): DraftItem => ({
      ...candidate,
      itemId: crypto.randomUUID(),
      sourceModuleTitle: selectedModule.title,
      availability: 'AVAILABLE',
      reason: null,
      selfPractice: { attempted: 0, total: null, needsRevisit: false, completed: false, historyCount: 0 },
    }));
    for (const item of nextItems) draftReferences.current.add(exactKey(item));
    setDraftItems((items) => [...items, ...nextItems]);
    setSelectedModuleCandidateKey('');
    setMessage(`Đã thêm ${nextItems.length} bài học còn thiếu từ khối “${selectedModule.title}”.`);
  };

  const removeItem = (item: DraftItem) => {
    if (!editable) return;
    const children = item.kind === 'KNOWLEDGE'
      ? draftItems.filter((candidate) => candidate.kind === 'CREATOR' && candidate.attachedToItemId === item.itemId)
      : [];
    const remove = () => {
      draftReferences.current.delete(exactKey(item));
      setDraftItems((items) => items.filter((candidate) => candidate.itemId !== item.itemId)
        .map((candidate) => candidate.kind === 'CREATOR' && candidate.attachedToItemId === item.itemId
          ? { ...candidate, attachedToItemId: undefined }
          : candidate));
      setMessage(null);
    };
    if (children.length > 0) {
      setConfirmation({
        title: 'Xóa bài học khỏi bản nháp?',
        message: `Xóa “${item.title}” khỏi lộ trình? ${children.length} tài nguyên Creator sẽ chuyển thành mục độc lập.`,
        confirmLabel: 'Xóa bài học',
        variant: 'danger',
        onConfirm: remove,
      });
      return;
    }
    remove();
  };

  const removeModule = (module: PathModuleIdentity & { title: string }) => {
    if (!editable) return;
    const removedItems = draftItems.filter((item) => item.kind === 'KNOWLEDGE'
      && item.sourceCatalogVersionId === module.sourceCatalogVersionId && item.sourceModuleKey === module.sourceModuleKey);
    if (removedItems.length === 0) return;
    const removedIds = new Set(removedItems.map((item) => item.itemId));
    const children = draftItems.filter((item) => item.kind === 'CREATOR' && item.attachedToItemId && removedIds.has(item.attachedToItemId));
    const prompt = `Xóa khối “${module.title}” và ${removedItems.length} bài học khỏi lộ trình?${children.length ? ` ${children.length} tài nguyên Creator sẽ chuyển thành mục độc lập.` : ''}`;
    setConfirmation({
      title: 'Xóa khối khỏi bản nháp?',
      message: prompt,
      confirmLabel: 'Xóa khối',
      variant: 'danger',
      onConfirm: () => {
        for (const item of removedItems) draftReferences.current.delete(exactKey(item));
        setDraftItems((items) => removePathModule(items, module));
        setMessage(null);
      },
    });
  };

  const moveModule = (module: PathModuleIdentity, offset: -1 | 1) => {
    if (!editable) return;
    const moduleItemIds = new Set(draftItems.filter((item) => item.kind === 'KNOWLEDGE'
      && item.sourceCatalogVersionId === module.sourceCatalogVersionId && item.sourceModuleKey === module.sourceModuleKey).map((item) => item.itemId));
    const attachedCount = draftItems.filter((item) => item.kind === 'CREATOR' && item.attachedToItemId && moduleItemIds.has(item.attachedToItemId)).length;
    const move = () => {
      setDraftItems((items) => movePathModule(items, module, offset));
      setMessage(null);
    };
    if (attachedCount > 0) {
      setConfirmation({
        title: 'Di chuyển khối kiến thức?',
        message: `Di chuyển khối kiến thức “${module.sourceModuleKey}” cùng ${attachedCount} tài nguyên Creator đang gắn với các bài trong khối?`,
        onConfirm: move,
      });
      return;
    }
    move();
  };

  const move = (item: DraftItem, offset: -1 | 1) => {
    if (!editable) return;
    const result = movePathItem(draftItems, item.itemId, offset);
    if (result.confirmation === 'DETACH_CREATOR') {
      const parent = item.kind === 'CREATOR' ? draftItems.find((candidate) => candidate.itemId === item.attachedToItemId) : null;
      setConfirmation({
        title: 'Tách tài nguyên Creator?',
        message: `Di chuyển “${item.title}” khỏi vị trí gắn với ${parent?.title ?? 'bài học này'} và chuyển thành tài nguyên Creator độc lập?`,
        onConfirm: () => {
          const confirmed = movePathItem(draftItems, item.itemId, offset, true);
          setDraftItems(confirmed.items);
          setMessage(null);
        },
      });
      return;
    } else if (result.confirmation === 'MOVE_WITH_CREATOR_RESOURCES') {
      const count = draftItems.filter((candidate) => candidate.kind === 'CREATOR' && candidate.attachedToItemId === item.itemId).length;
      setConfirmation({
        title: 'Di chuyển bài học kèm tài nguyên?',
        message: `Di chuyển “${item.title}” cùng ${count} tài nguyên Creator đang gắn với bài này?`,
        onConfirm: () => {
          const confirmed = movePathItem(draftItems, item.itemId, offset, true);
          setDraftItems(confirmed.items);
          setMessage(null);
        },
      });
      return;
    }
    setDraftItems(result.items);
    setMessage(null);
  };

  const verifyReadback = async (command: SavePersonalPathInput, committedRevision: number, token: number) => {
    try {
      const result = await getPersonalPathAction(planId, userId);
      if (token !== requestToken.current) return false;
      if (!result.success || !result.data || result.data.planId !== planId || result.data.revision !== committedRevision
        || !sameSnapshotAsInput(result.data.snapshot, command.title, command.items)) return false;
      const confirmed = result.data;
      setProjection(confirmed);
      setDraftItems(draftFromProjection(confirmed));
      setTitle(confirmed.snapshot.title);
      pendingCommand.current = null;
      setConflictProjection(null);
      setUncertainCommand(false);
      setError(null);
      setMessage(`Đã lưu thay đổi cho “${confirmed.snapshot.title}”.`);
      onSaved?.({ planId, revision: confirmed.revision, snapshot: confirmed.snapshot });
      void loadHistory();
      return true;
    } catch {
      return false;
    }
  };

  const save = async () => {
    if (!projection || !canSave || saveInFlight.current) return;
    saveInFlight.current = true;
    const payloadItems = saveItems(draftItems);
    const signature = JSON.stringify({ planId, expectedRevision: projection.revision, title: title.trim(), items: payloadItems });
    if (!uncertainCommand || !pendingCommand.current) {
      const command: SavePersonalPathInput = {
        commandId: crypto.randomUUID(),
        expectedActivePlanId: planId,
        expectedRevision: projection.revision,
        title: title.trim(),
        items: payloadItems,
      };
      pendingCommand.current = { signature, commandId: command.commandId, input: command };
    }
    const command = pendingCommand.current.input;
    const token = ++requestToken.current;
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const result = await savePersonalPathAction(planId, command, userId);
      if (token !== requestToken.current) return;
      if (result.success && result.data) {
        const verified = await verifyReadback(command, result.data.revision, token);
        if (token !== requestToken.current) return;
        if (!verified) {
          setUncertainCommand(true);
          setError('Đã nhận xác nhận lưu nhưng chưa đọc lại được phiên bản mới. Thử lưu lại cùng thay đổi để đối chiếu, không nhập thêm sửa đổi.');
        }
      } else if (result.code === 409) {
        pendingCommand.current = null;
        setUncertainCommand(false);
        const latest = await getPersonalPathAction(planId, userId);
        if (token !== requestToken.current) return;
        if (latest.success && latest.data?.planId === planId) {
          setConflictProjection(latest.data);
          setError('Lộ trình đã đổi ở nơi khác. Bản nháp của bạn vẫn được giữ; hãy gộp vào phiên bản mới nhất hoặc bỏ bản nháp.');
        } else setError('Lộ trình đã đổi. Bản nháp được giữ. Hãy tải phiên bản mới nhất.');
        void loadHistory();
      } else if (result.code === 503) {
        setUncertainCommand(true);
        setError('Chưa xác nhận được kết quả lưu. Thử lại đúng thay đổi đang chờ; mã yêu cầu sẽ được giữ để tránh ghi trùng.');
      } else {
        pendingCommand.current = null;
        setUncertainCommand(false);
        setError('Chưa lưu được thay đổi. Hãy kiểm tra bản nháp rồi thử lại.');
      }
    } catch {
      if (token !== requestToken.current) return;
      setUncertainCommand(true);
      setError('Chưa xác nhận được kết quả lưu. Thử lại đúng thay đổi đang chờ; mã yêu cầu sẽ được giữ để tránh ghi trùng.');
    } finally {
      saveInFlight.current = false;
      if (token === requestToken.current) setSaving(false);
    }
  };

  const rebaseDraft = () => {
    if (!conflictProjection || saving) return;
    setProjection(conflictProjection);
    setConflictProjection(null);
    pendingCommand.current = null;
    setMessage('Đã giữ bản nháp và đặt trên phiên bản mới nhất. Lưu sẽ tạo một phiên bản chỉnh sửa mới.');
    setError(null);
  };

  const discardDraft = () => {
    if (saving) return;
    const latest = conflictProjection;
    const reload = () => {
      if (!latest) {
        void loadCurrent(true);
        return;
      }
      setProjection(latest);
      setDraftItems(draftFromProjection(latest));
      setTitle(latest.snapshot.title);
      setConflictProjection(null);
      pendingCommand.current = null;
      setUncertainCommand(false);
      setError(null);
      setMessage('Đã tải phiên bản mới nhất; bản nháp cũ đã được bỏ.');
    };
    if (isDirty) {
      setConfirmation({
        title: 'Bỏ bản nháp và tải lại?',
        message: 'Các thay đổi chưa lưu sẽ bị bỏ để tải lại lộ trình.',
        confirmLabel: 'Bỏ bản nháp',
        variant: 'danger',
        onConfirm: reload,
      });
      return;
    }
    reload();
  };

  const restoreRevision = (snapshot: PersonalPathSnapshot, revision: number) => {
    if (!editable) return;
    const restore = () => {
      setTitle(snapshot.title);
      setDraftItems(draftFromSnapshot(snapshot, draftItems, projection?.originalTemplate.catalogVersionId ?? ''));
      setMessage(`Đã nạp bản đã lưu ${revision} vào bản nháp. Lưu sẽ tạo phiên bản mới.`);
      setError(null);
    };
    if (isDirty) {
      setConfirmation({
        title: 'Thay bản nháp bằng phiên bản đã lưu?',
        message: 'Thay đổi nháp hiện tại sẽ bị thay thế. Lưu sau đó sẽ tạo một phiên bản mới.',
        confirmLabel: 'Thay bản nháp',
        variant: 'danger',
        onConfirm: restore,
      });
      return;
    }
    restore();
  };

  if (loading && !projection) return <section className="rounded-2xl border border-slate-200 bg-white p-5" aria-labelledby="personal-path-heading"><p id="personal-path-heading" className="font-semibold">Lộ trình riêng</p><p role="status" className="mt-3 flex items-center gap-2 text-sm text-slate-600"><Loader2 className="size-4 animate-spin" />Đang tải nội dung đã lưu…</p></section>;
  if (!projection) return <section className="rounded-2xl border border-slate-200 bg-white p-5" aria-labelledby="personal-path-heading"><h2 id="personal-path-heading" className="font-semibold">Lộ trình riêng</h2><p role="alert" className="mt-2 text-sm text-rose-700">{error || 'Chưa tải được lộ trình.'}</p><Button className="mt-3" variant="outline" onClick={() => void loadCurrent(true)}>Tải lại</Button></section>;

  const selectedNext = projection.items.find((item) => item.itemId === projection.nextAction.itemId);
  const nextHref = selectedNext?.kind === 'KNOWLEDGE'
    ? buildLearningUnitHref(selectedNext.unitId, '/dashboard?resume=goal', planId, projection.revision)
    : null;
  const mutationsDisabled = saving || loading || uncertainCommand || Boolean(conflictProjection);
  const itemGroups = groupContiguousPathItems(draftItems, (item) => {
    if (item.kind === 'CREATOR' && item.attachedToItemId) return null;
    if (item.kind === 'KNOWLEDGE' && item.sourceCatalogVersionId && item.sourceModuleKey) {
      return `MODULE:${item.sourceCatalogVersionId}:${item.sourceModuleKey}`;
    }
    return item.kind === 'KNOWLEDGE' ? 'MODULE:GENERAL' : 'CREATOR:STANDALONE';
  }).map((run) => {
    const first = run.items[0]?.item;
    const groupModule = first?.kind === 'KNOWLEDGE' && first.sourceCatalogVersionId && first.sourceModuleKey
      ? {
        sourceCatalogVersionId: first.sourceCatalogVersionId,
        sourceModuleKey: first.sourceModuleKey,
        title: first.sourceModuleTitle || first.sourceTitle || 'Khối kiến thức',
        sourceTitle: first.sourceTitle,
      }
      : null;
    return {
      key: run.key,
      module: groupModule,
      title: groupModule?.title ?? (run.identity === 'MODULE:GENERAL' ? 'Kiến thức độc lập' : 'Tài nguyên Creator độc lập'),
      ...(groupModule?.sourceTitle ? { sourceTitle: groupModule.sourceTitle } : {}),
      items: run.items,
    };
  });
  const renderPathItem = (item: DraftItem, index: number) => {
    const parent = item.kind === 'CREATOR' && item.attachedToItemId
      ? draftItems.find((candidate) => candidate.itemId === item.attachedToItemId)
      : null;
    const href = item.kind === 'CREATOR' ? withCreatorResourceReturnIntent(item.resourceHref || item.publicCourseHref, '/learning-packs') : null;
    const reason = personalPathReasonCopy(item.reason);
    return <li key={item.itemId} className={`flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 ${parent ? 'ml-5 border-l-4 border-l-primary/30 sm:ml-8' : ''}`}>
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600">{index + 1}</span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-slate-800">{item.title}</p>
        <p className="text-xs text-slate-500">{item.kind === 'KNOWLEDGE'
          ? `${item.sourceTitle || 'Bài học'} · ${item.availability === 'AVAILABLE' ? 'Có thể mở' : item.availability === 'UNKNOWN' ? 'Chưa kiểm tra được' : 'Chưa khả dụng'}`
          : `Tài nguyên Creator${parent ? ` · gắn với ${parent.title}` : ' · mục độc lập'} · ${item.availability === 'UNKNOWN' ? 'chưa kiểm tra được' : item.availability === 'AVAILABLE' ? item.access === 'LOCKED' ? 'cần ghi danh đúng phiên bản' : 'có thể mở' : 'chưa khả dụng'}`}</p>
        {reason && (item.availability !== 'AVAILABLE' || (item.kind === 'CREATOR' && item.access === 'LOCKED')) && <p className="mt-1 text-xs text-amber-800">{reason}</p>}
        {item.kind === 'KNOWLEDGE' && item.selfPractice && <p className="mt-1 text-xs text-slate-500">{item.selfPractice.historyCount} lượt tự kiểm tra trong lộ trình này{item.selfPractice.needsRevisit ? ' · nên xem lại' : ''}</p>}
        {item.kind === 'CREATOR' && item.creator && <p className="mt-1 text-xs text-slate-500">{item.creator.courseTitle} · phiên bản {item.creator.courseVersionNumber}{item.creator.resourceSummary ? ` · ${item.creator.resourceSummary}` : ''}</p>}
        {href && <Link href={href} className="mt-1 inline-flex text-sm font-semibold text-primary underline-offset-4 hover:underline">{item.kind === 'CREATOR' && item.access === 'LOCKED' ? 'Xem Course công khai' : 'Mở tài nguyên'}</Link>}
      </div>
      <div className="flex items-center gap-1">
        <Button type="button" size="icon" variant="ghost" aria-label={`Di chuyển ${item.title} lên`} onClick={() => move(item, -1)} disabled={!editable || index === 0} className="size-8"><ArrowUp data-icon="inline-start" /></Button>
        <Button type="button" size="icon" variant="ghost" aria-label={`Di chuyển ${item.title} xuống`} onClick={() => move(item, 1)} disabled={!editable || index === draftItems.length - 1} className="size-8"><ArrowDown data-icon="inline-start" /></Button>
        <Button type="button" size="icon" variant="ghost" aria-label={`Xóa ${item.title} khỏi lộ trình`} onClick={() => removeItem(item)} disabled={!editable} className="size-8 text-destructive"><Trash2 data-icon="inline-start" /></Button>
      </div>
      {item.kind === 'KNOWLEDGE' && draftItems.some((candidate) => candidate.kind === 'CREATOR' && candidate.attachedToItemId === item.itemId) && <ol className="flex w-full flex-col gap-2 border-l-2 border-primary/20 pl-3" aria-label={`Tài nguyên gắn với ${item.title}`}>
        {draftItems.flatMap((candidate, childIndex) => candidate.kind === 'CREATOR' && candidate.attachedToItemId === item.itemId ? [renderPathItem(candidate, childIndex)] : [])}
      </ol>}
    </li>;
  };

  return <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5" aria-labelledby="personal-path-heading">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-xs font-bold uppercase tracking-wide text-primary">Lộ trình đã lưu{projection.isSaved ? ` · bản ${projection.revision}` : ''}</p><h2 id="personal-path-heading" className="mt-1 text-lg font-bold text-slate-900">{projection.isSaved ? projection.snapshot.title : 'Tạo bản riêng từ lộ trình này'}</h2><p className="mt-1 text-sm text-slate-600">Mẫu gốc: {projection.originalTemplate.title}{projection.originalTemplate.status && projection.originalTemplate.status !== 'PUBLISHED' ? ` · ${learningLifecycleLabel(projection.originalTemplate.status)}` : ''}</p></div>
      {nextHref && <Button asChild><Link href={nextHref}><Clock3 data-icon="inline-start" />Tiếp tục bài học</Link></Button>}
    </header>
    {projection.originalTemplate.notice && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{projection.originalTemplate.notice}</p>}
    <p className="text-sm text-slate-600">Bạn có thể điều chỉnh thứ tự và nội dung. Lượt tự kiểm tra vẫn gắn với bài học đã lưu; câu trả lời tự báo cáo không phải xác nhận kết quả học tập.</p>
    {projection.status !== 'ACTIVE' && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Tiếp tục lộ trình này trước khi chỉnh sửa.</p>}
    <label className="block text-sm font-semibold text-slate-800">Tên lộ trình
      <input value={title} maxLength={200} disabled={mutationsDisabled || projection.status !== 'ACTIVE'} onChange={(event) => { setTitle(event.target.value); setMessage(null); }} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
    </label>
    <div className="flex flex-wrap items-end gap-2">
      <label className="min-w-0 flex-1 text-sm font-semibold text-slate-800">Thêm bài học
        <Select aria-label="Thêm bài học" value={candidateKey} onChange={(event) => setCandidateKey(event.target.value)} disabled={!editable || availableCandidates.length === 0 || draftItems.length >= 200} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <option value="">Chọn bài học đã phát hành</option>{availableCandidates.map((candidate) => <option key={exactKey(candidate)} value={exactKey(candidate)}>{candidate.title} · {candidate.sourceTitle}</option>)}
        </Select>
      </label>
      <Button type="button" variant="outline" onClick={addSelected} disabled={!editable || !candidateKey || availableCandidates.length === 0 || draftItems.length >= 200}><Plus data-icon="inline-start" />Thêm bài học</Button>
      {loadingCandidates && <span role="status" className="text-xs text-muted-foreground">Đang tải danh sách…</span>}
      {candidateError && <Button type="button" size="sm" variant="outline" disabled={loadingCandidates} onClick={() => void loadCandidates()}>Thử tải danh sách</Button>}
    </div>
    {candidateError && <p role="status" className="text-xs text-amber-800">{candidateError} Nội dung đã lưu vẫn giữ nguyên.</p>}
    <div className="flex flex-wrap items-end gap-2">
      <label className="min-w-0 flex-1 text-sm font-semibold text-slate-800">Thêm cả khối kiến thức
        <Select aria-label="Thêm cả khối kiến thức" value={selectedModuleCandidateKey} onChange={(event) => setSelectedModuleCandidateKey(event.target.value)} disabled={!editable || loadingCandidates || availableModuleCandidates.length === 0 || draftItems.length >= 200} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <option value="">Chọn khối từ lộ trình đã phát hành</option>{availableModuleCandidates.map((module) => <option key={moduleCandidateIdentityKey(module)} value={moduleCandidateIdentityKey(module)}>{module.title} · {module.sourceTitle} · {module.missing.length} bài học còn thiếu</option>)}
        </Select>
      </label>
      <Button type="button" variant="outline" onClick={addModuleSelected} disabled={!editable || !selectedModuleCandidateKey || draftItems.length >= 200}>Thêm khối</Button>
    </div>
    <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <label className="min-w-0 flex-1 text-sm font-semibold text-slate-800">Tìm Course công khai
        <input value={creatorSearch} maxLength={160} onChange={(event) => setCreatorSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void searchCreatorCourses(); } }} disabled={!editable || searchingCreatorCourses || loadingCreatorCandidate} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" placeholder="Tên Course" />
      </label>
      <Button type="button" variant="outline" onClick={() => void searchCreatorCourses()} disabled={!editable || searchingCreatorCourses || loadingCreatorCandidate}>Tìm</Button>
      <label className="min-w-0 flex-1 text-sm font-semibold text-slate-800">Thêm Course Creator công khai
        <Select aria-label="Thêm Course Creator công khai" value={creatorCourseId} onChange={(event) => { creatorInspectToken.current += 1; setLoadingCreatorCandidate(false); setCreatorCourseId(event.target.value); setCreatorCandidate(null); setCreatorCandidateError(null); }} disabled={!editable || creatorCourses.length === 0 || searchingCreatorCourses} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <option value="">Chọn Course công khai</option>{creatorCourses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
        </Select>
      </label>
      <Button type="button" variant="outline" onClick={() => void loadCreatorCandidate()} disabled={!editable || !creatorCourseId || loadingCreatorCandidate || searchingCreatorCourses}>Kiểm tra phiên bản</Button>
      {loadingCreatorCandidate && <span role="status" className="text-xs text-muted-foreground">Đang kiểm tra…</span>}
      {creatorCandidateError && <p role="status" className="w-full text-xs text-amber-800">{creatorCandidateError}</p>}
      {creatorCandidate && <>
        <label className="min-w-0 flex-1 text-sm font-semibold text-slate-800">Nội dung cần thêm
          <Select aria-label="Nội dung cần thêm" value={creatorItemKey} onChange={(event) => setCreatorItemKey(event.target.value)} disabled={!editable || draftItems.length >= 200} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <option value="">Chọn Course hoặc tài nguyên</option>
            <option value="__course__">Toàn bộ Course · {creatorCandidate.manifest.title}</option>
            {creatorCandidate.manifest.resources.map((resource) => <option key={resource.resourceKey} value={resource.resourceKey}>{resource.title} · {resource.kind}</option>)}
          </Select>
        </label>
        <label className="min-w-0 flex-1 text-sm font-semibold text-slate-800">Vị trí
          <Select aria-label="Vị trí" value={creatorAnchorItemId} onChange={(event) => setCreatorAnchorItemId(event.target.value)} disabled={!editable} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <option value="">Mục độc lập</option>{draftItems.filter((item): item is Extract<DraftItem, { kind: 'KNOWLEDGE' }> => item.kind === 'KNOWLEDGE').map((item) => <option key={item.itemId} value={item.itemId}>Sau: {item.title}</option>)}
          </Select>
        </label>
        <Button type="button" variant="outline" onClick={addCreatorSelected} disabled={!editable || !creatorItemKey || draftItems.length >= 200}><Plus data-icon="inline-start" />Thêm Creator</Button>
        <p className="w-full text-xs text-slate-600">{creatorCandidate.access === 'AVAILABLE' ? 'Đã có quyền với đúng phiên bản Course.' : `Mục có thể lưu khi khóa; ${personalPathReasonCopy(creatorCandidate.accessReason) || 'hãy ghi danh để mở nội dung.'}`}</p>
      </>}
      {creatorCourses.length > 0 && <p className="w-full text-xs text-slate-500">Hiển thị {creatorCourses.length} trong {creatorCourseTotal} Course công khai phù hợp.</p>}
    </div>
    <ol className="flex flex-col gap-3" aria-label="Thứ tự nội dung trong lộ trình">
      {draftItems.length === 0 ? <li className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">Lộ trình đang trống. Thêm bài học để tiếp tục; trạng thái trống không có nghĩa là đã hoàn thành mục tiêu.</li> : itemGroups.map((group, groupIndex) => <li key={group.key} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{group.module ? 'Khối kiến thức' : group.title}</p><p className="font-semibold text-slate-800">{group.title}{group.sourceTitle ? <span className="font-normal text-slate-500"> · {group.sourceTitle}</span> : null}</p></div>
          {group.module && <div className="flex items-center gap-1"><Button type="button" size="icon" variant="ghost" aria-label={`Di chuyển khối ${group.title} lên`} onClick={() => moveModule(group.module!, -1)} disabled={!editable || groupIndex === 0}><ArrowUp data-icon="inline-start" /></Button><Button type="button" size="icon" variant="ghost" aria-label={`Di chuyển khối ${group.title} xuống`} onClick={() => moveModule(group.module!, 1)} disabled={!editable || groupIndex === itemGroups.length - 1}><ArrowDown data-icon="inline-start" /></Button><Button type="button" variant="outline" onClick={() => removeModule(group.module!)} disabled={!editable}><Trash2 data-icon="inline-start" />Xóa khối</Button></div>}
        </div>
        <ol className="flex flex-col gap-2">{group.items.map(({ item, index }) => renderPathItem(item, index))}</ol>
      </li>)}
    </ol>
    {conflictProjection && <section role="alert" className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
      <p>Phiên bản mới nhất là bản {conflictProjection.revision} · “{conflictProjection.snapshot.title}”. Bản nháp hiện tại vẫn được giữ.</p>
      <div className="flex flex-wrap gap-2"><Button type="button" size="sm" onClick={rebaseDraft}>Giữ bản nháp trên bản mới</Button><Button type="button" size="sm" variant="outline" onClick={discardDraft}>Bỏ bản nháp và tải bản mới</Button></div>
    </section>}
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" onClick={() => setConfirmation({
        title: uncertainCommand ? 'Kiểm tra lần lưu trước?' : 'Lưu lộ trình riêng?',
        message: uncertainCommand ? 'NexEdu sẽ gửi lại đúng yêu cầu đang chờ để tránh lưu trùng.'
          : 'Nội dung và thứ tự trong bản nháp sẽ được lưu vào lộ trình của bạn.',
        confirmLabel: uncertainCommand ? 'Gửi lại yêu cầu' : 'Xác nhận lưu',
        onConfirm: save,
      })} disabled={!canSave}>{saving ? 'Đang xác nhận…' : uncertainCommand ? 'Thử lại thay đổi đang chờ' : projection.isSaved ? 'Lưu thay đổi' : 'Lưu lộ trình riêng'}</Button>
      {isDirty && <Button type="button" variant="outline" disabled={mutationsDisabled} onClick={() => { setDraftItems(draftFromProjection(projection)); setTitle(projection.snapshot.title); setMessage('Đã hoàn tác thay đổi chưa lưu.'); setError(null); }}>Hoàn tác</Button>}
      {(isDirty || conflictProjection) && <Button type="button" variant="outline" disabled={saving || uncertainCommand} onClick={discardDraft}>Tải lại và bỏ bản nháp</Button>}
      <p className="text-sm text-muted-foreground" role="status" aria-live="polite">{saving ? 'Đang lưu và xác nhận nội dung…' : message || ''}</p>
    </div>
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    {historyError && <div className="flex flex-wrap items-center gap-2 text-xs text-amber-800" role="status"><span>{historyError}</span><Button type="button" size="sm" variant="outline" disabled={loadingHistory} onClick={() => void loadHistory()}>Thử tải lịch sử</Button></div>}
    {history && history.items.length > 0 && <details className="rounded-xl border border-slate-200 p-3">
      <summary className="cursor-pointer text-sm font-semibold">Các bản đã lưu ({history.items.length})</summary>
      <ol className="mt-3 flex flex-col gap-2">{history.items.map((entry) => <li key={entry.eventId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3 text-sm"><span>Bản {entry.revision} · {entry.snapshot.title} · {new Date(entry.occurredAt).toLocaleDateString('vi-VN')}</span><Button type="button" variant="outline" size="sm" disabled={!editable} onClick={() => restoreRevision(entry.snapshot, entry.revision)}>Nạp vào bản nháp</Button></li>)}</ol>
    </details>}
    <ConfirmDialog
      isOpen={Boolean(confirmation)}
      onClose={() => setConfirmation(null)}
      onConfirm={() => confirmation?.onConfirm()}
      title={confirmation?.title ?? ''}
      message={confirmation?.message ?? ''}
      confirmLabel={confirmation?.confirmLabel ?? 'Xác nhận'}
      variant={confirmation?.variant ?? 'default'}
    />
  </section>;
}
