'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Download,
  FileJson,
  FileEdit,
  GitBranch,
  GitCompare,
  Layers,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  validateRoadmapDataset,
  type RoadmapAdminState,
  type RoadmapDataset,
} from '@lms/types';
import {
  getRoadmapAdminState,
  publishRoadmapDraft,
  reviewRoadmapDraft,
  saveRoadmapDraft,
} from '@/app/actions/roadmap';
import { AdminDataState, AdminMetricCard } from '@/components/admin/admin-primitives';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import {
  createDraftItem,
  createDraftRoadmap,
  diffRoadmapDrafts,
  getItemRoadmapUsage,
  isSavedRoadmapRecordId,
  parseErrorTarget,
  prepareRoadmapItemDeletion,
  retireRoadmapDraft,
  updateRoadmapDraftValue,
} from './roadmap-editor-helpers';
import { RoadmapEditorRecordFields } from './roadmap-editor-form';
import { RoadmapEditorPreview } from './roadmap-editor-preview';
import {
  applyRoadmapConflictResolutions,
  computeRoadmapThreeWayMerge,
  type RoadmapMergeConflict,
  type RoadmapThreeWayMergeResult,
} from './roadmap-json-merge';

type BrowserScope =
  | 'role_roadmaps'
  | 'skill_roadmaps'
  | 'items'
  | 'sources'
  | 'resources'
  | 'itemResourceMappings'
  | 'full_catalog';

type EditorTab = 'form' | 'json' | 'tree' | 'diff' | 'publish';

const SCOPE_LABELS: Record<BrowserScope, string> = {
  role_roadmaps: 'Role Roadmap',
  skill_roadmaps: 'Skill Roadmap',
  items: 'Canonical Items',
  sources: 'Nguồn tham khảo',
  resources: 'Tài nguyên học',
  itemResourceMappings: 'Ánh xạ Item ↔ Tài nguyên',
  full_catalog: 'Toàn bộ Catalog JSON',
};

const WORKFLOW_BADGE: Record<RoadmapAdminState['status'], string> = {
  DRAFT: 'Đang soạn nháp',
  REVIEW: 'Chờ xuất bản',
  PUBLISHED: 'Đã xuất bản',
};

function renderHighlightedJson(raw: string): ReactNode {
  const tokenRegex =
    /("(?:\\u[\da-fA-F]{4}|\\[^u]|[^\\"])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = tokenRegex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      parts.push(raw.slice(lastIndex, match.index));
    }
    const token = match[0];
    let cls = 'text-amber-700';
    if (token.startsWith('"')) {
      cls = token.endsWith(':') ? 'font-semibold text-sky-700' : 'text-emerald-700';
    } else if (token === 'true' || token === 'false') {
      cls = 'font-semibold text-violet-700';
    } else if (token === 'null') {
      cls = 'italic text-slate-500';
    }
    parts.push(
      <span key={keyCounter++} className={cls}>
        {token}
      </span>,
    );
    lastIndex = match.index + token.length;
  }

  if (lastIndex < raw.length) {
    parts.push(raw.slice(lastIndex));
  }
  return parts;
}

function getCollectionKey(scope: BrowserScope): keyof Pick<
  RoadmapDataset,
  'roadmaps' | 'items' | 'sources' | 'resources' | 'itemResourceMappings'
> {
  if (scope === 'role_roadmaps' || scope === 'skill_roadmaps') return 'roadmaps';
  if (scope === 'full_catalog') return 'roadmaps';
  return scope;
}

function getRecordId(collection: string, record: unknown, idx: number): string {
  if (!record || typeof record !== 'object') return String(idx);
  const obj = record as Record<string, unknown>;
  if (collection === 'itemResourceMappings') {
    return `${String(obj.itemId ?? '')}::${String(obj.resourceId ?? '')}`;
  }
  return String(obj.id ?? idx);
}

function getExactRecordScope(dataset: RoadmapDataset, query: string): BrowserScope | null {
  const needle = query.trim().toLowerCase();
  if (!needle) return null;

  const roadmap = dataset.roadmaps.find((record) => record.id.toLowerCase() === needle);
  if (roadmap) return roadmap.kind === 'ROLE_BASED' ? 'role_roadmaps' : 'skill_roadmaps';
  if (dataset.items.some((record) => record.id.toLowerCase() === needle)) return 'items';
  if (dataset.sources.some((record) => record.id.toLowerCase() === needle)) return 'sources';
  if (dataset.resources.some((record) => record.id.toLowerCase() === needle)) return 'resources';
  if (dataset.itemResourceMappings.some((record, index) => getRecordId('itemResourceMappings', record, index).toLowerCase() === needle)) {
    return 'itemResourceMappings';
  }
  return null;
}

function getInitialScope(dataset: RoadmapDataset, query: string): BrowserScope {
  const exactScope = getExactRecordScope(dataset, query);
  if (exactScope) return exactScope;
  const needle = query.trim().toLowerCase();
  if (!needle) return 'role_roadmaps';
  if (dataset.roadmaps.some((roadmap) => roadmap.kind === 'ROLE_BASED' && JSON.stringify(roadmap).toLowerCase().includes(needle))) return 'role_roadmaps';
  if (dataset.roadmaps.some((roadmap) => roadmap.kind === 'SKILL_BASED' && JSON.stringify(roadmap).toLowerCase().includes(needle))) return 'skill_roadmaps';
  if (dataset.items.some((item) => JSON.stringify(item).toLowerCase().includes(needle))) return 'items';
  if (dataset.sources.some((source) => JSON.stringify(source).toLowerCase().includes(needle))) return 'sources';
  if (dataset.resources.some((resource) => JSON.stringify(resource).toLowerCase().includes(needle))) return 'resources';
  return 'role_roadmaps';
}

function getInitialRecordKey(dataset: RoadmapDataset, scope: BrowserScope, query: string): string {
  if (scope === 'full_catalog') return '__FULL__';
  const collection = getCollectionKey(scope);
  const needle = query.trim().toLowerCase();
  const records = dataset[collection] as unknown as Array<Record<string, unknown>>;
  const inScope = records.filter((record) => scope === 'role_roadmaps' ? record.kind === 'ROLE_BASED' : scope === 'skill_roadmaps' ? record.kind === 'SKILL_BASED' : true);
  const selected = inScope.find((record) => getRecordId(collection, record, records.indexOf(record)).toLowerCase() === needle)
    ?? inScope.find((record) => !needle || JSON.stringify(record).toLowerCase().includes(needle))
    ?? inScope[0];
  return selected ? getRecordId(collection, selected, records.indexOf(selected)) : '';
}

export function RoadmapJsonEditor({
  initial,
  actorId,
}: {
  initial: RoadmapAdminState;
  actorId: string;
}) {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const initialScope = getInitialScope(initial.dataset, initialQuery);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [state, setState] = useState<RoadmapAdminState>(initial);
  const [dataset, setDataset] = useState<RoadmapDataset>(() => structuredClone(initial.dataset));
  const [scope, setScope] = useState<BrowserScope>(initialScope);
  const [selectedKey, setSelectedKey] = useState<string>(() => getInitialRecordKey(initial.dataset, initialScope, initialQuery));
  const [search, setSearch] = useState(initialQuery);
  const [activeTab, setActiveTab] = useState<EditorTab>('form');
  const [jsonText, setJsonText] = useState('');
  const [jsonParseError, setJsonParseError] = useState<string | null>(null);
  const [jsonDirty, setJsonDirty] = useState(false);
  const [reviewNote, setReviewNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ kind: 'info' | 'error' | 'success'; text: string } | null>(null);
  const [conflictState, setConflictState] = useState<{
    remoteState: RoadmapAdminState;
    merge: RoadmapThreeWayMergeResult;
    choices: Record<string, 'local' | 'remote'>;
  } | null>(null);

  const dirty = useMemo(
    () => JSON.stringify(dataset) !== JSON.stringify(state.dataset) || jsonDirty,
    [dataset, state.dataset, jsonDirty],
  );
  const validationErrors = useMemo(() => validateRoadmapDataset(dataset), [dataset]);
  const diffs = useMemo(() => diffRoadmapDrafts(state.dataset, dataset), [state.dataset, dataset]);

  const roleRoadmapsCount = useMemo(
    () => dataset.roadmaps.filter((r) => r.kind === 'ROLE_BASED').length,
    [dataset.roadmaps],
  );
  const skillRoadmapsCount = useMemo(
    () => dataset.roadmaps.filter((r) => r.kind === 'SKILL_BASED').length,
    [dataset.roadmaps],
  );

  const browserEntries = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (scope === 'full_catalog') return [];

    const col = getCollectionKey(scope);
    const list = dataset[col] as unknown as Array<Record<string, unknown>>;
    return list
      .map((record, idx) => ({ record, idx, key: getRecordId(col, record, idx) }))
      .filter(({ record }) => {
        if (scope === 'role_roadmaps' && record.kind !== 'ROLE_BASED') return false;
        if (scope === 'skill_roadmaps' && record.kind !== 'SKILL_BASED') return false;
        if (!needle) return true;
        return JSON.stringify(record).toLowerCase().includes(needle);
      });
  }, [dataset, scope, search]);

  const selectedEntity = useMemo(() => {
    if (scope === 'full_catalog') return dataset;
    const col = getCollectionKey(scope);
    const list = dataset[col] as unknown as Array<Record<string, unknown>>;
    const found = list.find((rec, idx) => getRecordId(col, rec, idx) === selectedKey);
    if (found) return found;
    return browserEntries[0]?.record ?? null;
  }, [dataset, scope, selectedKey, browserEntries]);

  const selectedRecordIndex = useMemo(() => {
    if (scope === 'full_catalog' || !selectedEntity) return -1;
    const collection = getCollectionKey(scope);
    const key = getRecordId(collection, selectedEntity, 0);
    return (dataset[collection] as unknown as Array<Record<string, unknown>>)
      .findIndex((record, index) => getRecordId(collection, record, index) === key);
  }, [dataset, scope, selectedEntity]);

  useEffect(() => {
    if (scope === 'full_catalog') {
      setJsonText(JSON.stringify(dataset, null, 2));
      setJsonParseError(null);
      setJsonDirty(false);
      return;
    }
    if (!selectedEntity) {
      setJsonText('');
      setJsonParseError(null);
      setJsonDirty(false);
      return;
    }
    setJsonText(JSON.stringify(selectedEntity, null, 2));
    setJsonParseError(null);
    setJsonDirty(false);
  }, [scope, selectedKey, selectedEntity, dataset]);

  const selectedUsage = useMemo(() => {
    if (scope !== 'items' || !selectedEntity || typeof (selectedEntity as { id?: string }).id !== 'string') {
      return [];
    }
    return getItemRoadmapUsage(dataset, String((selectedEntity as { id: string }).id));
  }, [scope, selectedEntity, dataset]);

  const canReview = !dirty && state.status === 'DRAFT' && !state.editedBy.includes(actorId);
  const canPublish =
    !dirty &&
    state.status === 'REVIEW' &&
    Boolean(state.reviewedBy) &&
    !state.editedBy.includes(state.reviewedBy ?? '');

  function selectScope(nextScope: BrowserScope, preferredKey?: string) {
    setScope(nextScope);
    setActiveTab(nextScope === 'full_catalog' ? 'json' : 'form');
    setStatusMessage(null);
    if (nextScope === 'full_catalog') {
      setSelectedKey('__FULL__');
      return;
    }
    if (preferredKey) {
      setSelectedKey(preferredKey);
      return;
    }
    const col = getCollectionKey(nextScope);
    const list = dataset[col] as unknown as Array<Record<string, unknown>>;
    const first =
      nextScope === 'role_roadmaps'
        ? list.find((r) => r.kind === 'ROLE_BASED')
        : nextScope === 'skill_roadmaps'
          ? list.find((r) => r.kind === 'SKILL_BASED')
          : list[0];
    setSelectedKey(first ? getRecordId(col, first, 0) : '');
  }

  function applyJsonText(): RoadmapDataset | null {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch (err) {
      setJsonParseError(err instanceof Error ? `Lỗi cú pháp JSON: ${err.message}` : 'Cú pháp JSON không hợp lệ.');
      return null;
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setJsonParseError('Giá trị JSON phải là một đối tượng hợp lệ.');
      return null;
    }

    let nextDataset: RoadmapDataset;
    if (scope === 'full_catalog') {
      nextDataset = parsed as RoadmapDataset;
    } else {
      const col = getCollectionKey(scope);
      const activeKey = selectedEntity ? getRecordId(col, selectedEntity, 0) : selectedKey;
      const cloned = structuredClone(dataset);
      const targetList = cloned[col] as unknown as Array<Record<string, unknown>>;
      const pos = targetList.findIndex((r, idx) => getRecordId(col, r, idx) === activeKey);
      if (pos < 0) {
        setJsonParseError('Không tìm thấy bản ghi đang chọn để cập nhật.');
        return null;
      }
      targetList[pos] = parsed as Record<string, unknown>;
      nextDataset = cloned;
      setSelectedKey(getRecordId(col, parsed, pos));
    }

    setJsonParseError(null);
    setJsonDirty(false);
    setDataset(nextDataset);
    const nextErrors = validateRoadmapDataset(nextDataset);
    if (nextErrors.length) {
      setStatusMessage({
        kind: 'info',
        text: `Đã áp dụng JSON vào bản nháp cục bộ nhưng còn ${nextErrors.length} lỗi ràng buộc schema cần sửa trước khi lưu.`,
      });
    } else {
      setStatusMessage({ kind: 'success', text: 'JSON hợp lệ và đã cập nhật vào bản nháp.' });
    }
    return nextDataset;
  }

  function formatJson() {
    try {
      const parsed = JSON.parse(jsonText);
      setJsonText(JSON.stringify(parsed, null, 2));
      setJsonParseError(null);
    } catch (err) {
      setJsonParseError(err instanceof Error ? `Không thể format JSON: ${err.message}` : 'JSON chưa đúng cú pháp.');
    }
  }

  function createNewRecord() {
    const next = structuredClone(dataset);
    const shortId = crypto.randomUUID().slice(0, 8);
    if (scope === 'role_roadmaps' || scope === 'skill_roadmaps') {
      const roadmap = createDraftRoadmap(`roadmap-${shortId}`);
      roadmap.kind = scope === 'role_roadmaps' ? 'ROLE_BASED' : 'SKILL_BASED';
      roadmap.title = scope === 'role_roadmaps' ? 'Role Roadmap mới' : 'Skill Roadmap mới';
      next.roadmaps.push(roadmap);
      setDataset(next);
      setSelectedKey(roadmap.id);
      setActiveTab('form');
      setStatusMessage({ kind: 'info', text: `Đã tạo khung ${roadmap.kind} (${roadmap.id}).` });
      return;
    }
    if (scope === 'items') {
      const item = createDraftItem(`item-${shortId}`, actorId);
      item.title = 'Kiến thức mới';
      next.items.push(item);
      setDataset(next);
      setSelectedKey(item.id);
      setActiveTab('form');
      setStatusMessage({ kind: 'info', text: `Đã tạo Canonical Item mới (${item.id}).` });
      return;
    }
    if (scope === 'sources') {
      const src = {
        id: `source-${shortId}`,
        title: 'Nguồn tham khảo mới',
        publisher: '',
        url: 'https://example.com',
        version: '1.0',
        accessedAt: new Date().toISOString().slice(0, 10),
        useBasis: '',
        language: 'en' as const,
      };
      next.sources.push(src);
      setDataset(next);
      setSelectedKey(src.id);
      setActiveTab('form');
      return;
    }
    if (scope === 'resources') {
      const res = {
        id: `resource-${shortId}`,
        sourceId: next.sources[0]?.id ?? '',
        title: 'Tài nguyên học mới',
        origin: 'EXTERNAL' as const,
        access: 'FREE' as const,
        kind: 'DOCUMENTATION' as const,
        language: 'en' as const,
        level: 'BEGINNER',
        reviewStatus: 'PENDING' as const,
      };
      next.resources.push(res);
      setDataset(next);
      setSelectedKey(res.id);
      setActiveTab('form');
      return;
    }
    if (scope === 'itemResourceMappings') {
      const mapping = {
        itemId: next.items[0]?.id ?? `item-${shortId}`,
        resourceId: next.resources[0]?.id ?? `resource-${shortId}`,
        outcomeIds: [],
        status: 'PENDING' as const,
        supports: 'Tài liệu bổ trợ',
      };
      next.itemResourceMappings.push(mapping);
      setDataset(next);
      setSelectedKey(`${mapping.itemId}::${mapping.resourceId}`);
      setActiveTab('form');
    }
  }

  function deleteSelectedRecord() {
    if (scope === 'full_catalog' || !selectedEntity) return;
    const col = getCollectionKey(scope);
    const activeKey = getRecordId(col, selectedEntity, 0);

    if (scope === 'role_roadmaps' || scope === 'skill_roadmaps') {
      const retired = (selectedEntity as { status?: string }).status === 'RETIRED';
      if (!window.confirm(retired
        ? 'Khôi phục lộ trình về PREVIEW trong bản nháp? Bản công khai chỉ đổi sau review và publish.'
        : 'Lưu trữ lộ trình trong bản nháp? Bản công khai chỉ đổi sau review và publish.')) return;
      const next = retireRoadmapDraft(dataset, activeKey, !retired);
      if (!next) return;
      setDataset(next);
      setStatusMessage({ kind: 'info', text: retired
        ? 'Đã khôi phục lộ trình về PREVIEW trong bản nháp; cần review và publish để công khai lại.'
        : 'Đã chuyển lộ trình sang RETIRED trong bản nháp; cần review và publish để lưu trữ công khai.' });
      return;
    }

    if (scope === 'items') {
      const res = prepareRoadmapItemDeletion(dataset, activeKey);
      if (!res.dataset) {
        setStatusMessage({
          kind: 'error',
          text: `Không thể xóa Item đang được tham chiếu tại: ${res.blockedBy.slice(0, 4).join(', ')}`,
        });
        return;
      }
      if (!window.confirm('Gỡ Item khỏi bản nháp? Bản công khai chỉ thay đổi sau review và publish. Item đang được dùng sẽ bị chặn.')) return;
      setDataset(res.dataset);
      setSelectedKey(res.dataset.items[0]?.id ?? '');
      setStatusMessage({ kind: 'info', text: `Đã gỡ Item ${activeKey} khỏi bản nháp.` });
      return;
    }

    if (!window.confirm('Gỡ bản ghi khỏi bản nháp? Bản công khai chỉ thay đổi sau review và publish.')) return;

    const next = structuredClone(dataset);
    const remaining = (next[col] as unknown[]).filter(
      (rec, idx) => getRecordId(col, rec, idx) !== activeKey,
    );
    (next as unknown as Record<string, unknown[]>)[col] = remaining;
    setDataset(next);
    setSelectedKey(remaining[0] ? getRecordId(col, remaining[0], 0) : '');
    setStatusMessage({ kind: 'info', text: `Đã gỡ bản ghi ${activeKey} khỏi bản nháp.` });
  }

  function exportJson() {
    const content = jsonText || JSON.stringify(dataset, null, 2);
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      scope === 'full_catalog'
        ? `nexedu-roadmap-catalog-v${state.revision}.json`
        : `${scope}-${selectedKey || 'record'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') {
          setStatusMessage({ kind: 'error', text: 'File JSON không chứa đối tượng hợp lệ.' });
          return;
        }
        setJsonText(JSON.stringify(parsed, null, 2));
        setJsonDirty(true);
        setJsonParseError(null);
        setStatusMessage({
          kind: 'info',
          text: `Đã nạp nội dung từ ${file.name}. Nhấn "Áp dụng vào bản nháp" để kiểm tra schema trước khi lưu.`,
        });
      } catch {
        setStatusMessage({ kind: 'error', text: 'Không thể đọc file JSON (cú pháp không hợp lệ).' });
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  async function handleSaveDraft() {
    let workingDataset = dataset;
    if (jsonDirty) {
      const applied = applyJsonText();
      if (!applied) return;
      workingDataset = applied;
    }

    const errors = validateRoadmapDataset(workingDataset);
    if (errors.length) {
      setStatusMessage({
        kind: 'error',
        text: `Không thể lưu do còn ${errors.length} lỗi validation (${errors[0]}).`,
      });
      return;
    }

    setBusy(true);
    setStatusMessage(null);
    try {
      const result = await saveRoadmapDraft(workingDataset, state.revision);
      if (result.success && result.data) {
        setState(result.data);
        setDataset(structuredClone(result.data.dataset));
        setJsonDirty(false);
        setConflictState(null);
        setStatusMessage({
          kind: 'success',
          text: `Đã lưu bản nháp revision v${result.data.revision}. Một Admin khác cần review trước khi publish.`,
        });
      } else if (result.code === 409) {
        const latest = await getRoadmapAdminState(actorId);
        if (latest.success && latest.data) {
          const merge = computeRoadmapThreeWayMerge(
            state.dataset,
            workingDataset,
            latest.data.dataset,
          );
          const defaultChoices: Record<string, 'local' | 'remote'> = {};
          for (const c of merge.conflicts) defaultChoices[c.id] = 'remote';
          setConflictState({ remoteState: latest.data, merge, choices: defaultChoices });
          setStatusMessage({
            kind: 'error',
            text: `Phát hiện xung đột CAS (máy chủ đang ở v${latest.data.revision}). Đã kích hoạt gộp 3 chiều theo phạm vi bên dưới.`,
          });
        } else {
          setStatusMessage({ kind: 'error', text: result.message });
        }
      } else {
        setStatusMessage({ kind: 'error', text: result.message });
      }
    } finally {
      setBusy(false);
    }
  }

  function applyThreeWayMergeResolution() {
    if (!conflictState) return;
    const resolved = applyRoadmapConflictResolutions(
      conflictState.merge.merged,
      conflictState.merge.conflicts,
      conflictState.choices,
    );
    setState(conflictState.remoteState);
    setDataset(resolved);
    setJsonDirty(false);
    setConflictState(null);
    setStatusMessage({
      kind: 'success',
      text: `Đã gộp thay đổi lên nền revision v${conflictState.remoteState.revision}. Kiểm tra validation rồi nhấn Lưu bản nháp.`,
    });
  }

  async function handleReload() {
    setBusy(true);
    try {
      const latest = await getRoadmapAdminState(actorId);
      if (latest.success && latest.data) {
        setState(latest.data);
        setDataset(structuredClone(latest.data.dataset));
        setJsonDirty(false);
        setConflictState(null);
        setStatusMessage({ kind: 'info', text: `Đã đồng bộ lại dữ liệu máy chủ (v${latest.data.revision}).` });
      } else {
        setStatusMessage({ kind: 'error', text: latest.message });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleLifecycle(action: 'review' | 'publish') {
    setBusy(true);
    try {
      const res =
        action === 'review'
          ? await reviewRoadmapDraft(state.revision, reviewNote.trim() || 'Đã rà soát nội dung và schema canonical.')
          : await publishRoadmapDraft(state.revision);
      if (res.success && res.data) {
        setState(res.data);
        setDataset(structuredClone(res.data.dataset));
        setStatusMessage({
          kind: 'success',
          text:
            action === 'review'
              ? `Đã hoàn tất review độc lập ở v${res.data.revision}.`
              : `Đã publish snapshot mới (v${res.data.revision}) lên Catalog công khai.`,
        });
      } else {
        setStatusMessage({ kind: 'error', text: res.message });
      }
    } finally {
      setBusy(false);
    }
  }

  const editorTabs: Array<{ id: EditorTab; label: string; icon: typeof Code2 }> = scope === 'full_catalog'
    ? [
        { id: 'json', label: 'Chỉnh sửa Catalog JSON', icon: Code2 },
        { id: 'tree', label: 'Cây cấu trúc & Preview', icon: GitBranch },
        { id: 'diff', label: `Diff (${diffs.length})`, icon: GitCompare },
        { id: 'publish', label: 'Review & Xuất bản', icon: Send },
      ]
    : [
        { id: 'form', label: 'Biểu mẫu biên tập', icon: FileEdit },
        { id: 'json', label: 'JSON & Chẩn đoán', icon: Code2 },
        { id: 'tree', label: 'Cây cấu trúc & Preview', icon: GitBranch },
        { id: 'diff', label: `Diff (${diffs.length})`, icon: GitCompare },
        { id: 'publish', label: 'Review & Xuất bản', icon: Send },
      ];

  function jumpToValidationError(errText: string) {
    const target = parseErrorTarget(errText, dataset);
    if (!target) return;
    if (target.collection === 'roadmaps') {
      const rm = dataset.roadmaps[target.index];
      if (rm) selectScope(rm.kind === 'ROLE_BASED' ? 'role_roadmaps' : 'skill_roadmaps', rm.id);
    } else {
      const rec = (dataset[target.collection] as unknown as Array<Record<string, unknown>>)[target.index];
      if (rec) selectScope(target.collection, getRecordId(target.collection, rec, target.index));
    }
    setActiveTab('form');
  }

  return (
    <div className="space-y-5">
      {/* Top Metric Summary */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <AdminMetricCard
          label="Role Roadmap"
          value={roleRoadmapsCount}
          hint="Lộ trình nghề nghiệp"
          icon={<GitBranch className="size-4" />}
        />
        <AdminMetricCard
          label="Skill Roadmap"
          value={skillRoadmapsCount}
          hint="Lộ trình chuyên sâu theo kỹ năng"
          icon={<Layers className="size-4" />}
        />
        <AdminMetricCard
          label="Canonical Items"
          value={dataset.items.length}
          hint={`${dataset.sources.length} nguồn · ${dataset.resources.length} tài nguyên`}
          icon={<Sparkles className="size-4" />}
        />
        <AdminMetricCard
          label="Trạng thái & Kiểm tra"
          value={`v${state.revision} · ${WORKFLOW_BADGE[state.status]}`}
          hint={
            validationErrors.length === 0
              ? 'Schema hợp lệ hoàn toàn'
              : `${validationErrors.length} lỗi cần xử lý`
          }
          icon={<ShieldCheck className="size-4" />}
        />
      </div>

      {/* Action Toolbar */}
      <Card className="rounded-2xl border-white/80 bg-card/90 p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant={state.status === 'PUBLISHED' ? 'success' : state.status === 'REVIEW' ? 'warning' : 'outline'}>
              {WORKFLOW_BADGE[state.status]} · CAS v{state.revision}
            </Badge>
            {dirty && <Badge variant="warning">Có thay đổi chưa lưu</Badge>}
            {validationErrors.length > 0 ? (
              <Badge variant="danger">{validationErrors.length} lỗi schema</Badge>
            ) : (
              <Badge variant="success">0 lỗi schema</Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void handleReload()}>
              <RefreshCw className="mr-1.5 size-3.5" aria-hidden="true" />
              Đồng bộ máy chủ
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={busy || Boolean(jsonParseError)}
              onClick={() => void handleSaveDraft()}
            >
              <Save className="mr-1.5 size-3.5" aria-hidden="true" />
              {busy ? 'Đang lưu...' : 'Lưu bản nháp CAS'}
            </Button>
          </div>
        </div>
      </Card>

      {statusMessage && (
        <div
          role={statusMessage.kind === 'error' ? 'alert' : 'status'}
          className={cn(
            'flex items-start gap-2 rounded-2xl border px-4 py-3 text-xs font-medium',
            statusMessage.kind === 'error' && 'border-destructive/30 bg-destructive/10 text-destructive',
            statusMessage.kind === 'success' && 'border-emerald-300 bg-emerald-50 text-emerald-900',
            statusMessage.kind === 'info' && 'border-primary/25 bg-primary/5 text-foreground',
          )}
        >
          {statusMessage.kind === 'error' ? (
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {validationErrors.length > 0 && (
        <section role="alert" aria-label="Lỗi validation schema" className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-xs space-y-2">
          <div className="flex items-center gap-2 font-bold text-destructive">
            <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
            <span>Cần sửa {validationErrors.length} lỗi schema trước khi lưu</span>
          </div>
          <ul className="space-y-1 text-destructive/90">
            {validationErrors.slice(0, 8).map((err, i) => (
              <li key={`${err}-${i}`}>
                <button
                  type="button"
                  onClick={() => jumpToValidationError(err)}
                  className="text-left font-mono text-[11px] hover:underline"
                >
                  • {err}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* CAS 3-Way Scope Conflict Resolution */}
      {conflictState && (
        <Card className="rounded-2xl border-amber-300 bg-amber-50/90 shadow-xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-amber-950">
              Gộp xung đột 3 chiều (Server v{conflictState.remoteState.revision})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs text-amber-950">
            <p>
              Tự động giữ <strong>{conflictState.merge.autoKeptLocalCount}</strong> bản ghi bạn sửa độc lập và tiếp nhận{' '}
              <strong>{conflictState.merge.autoAdoptedRemoteCount}</strong> bản ghi từ máy chủ. Có{' '}
              <strong>{conflictState.merge.conflicts.length}</strong> bản ghi xung đột trực tiếp:
            </p>
            {conflictState.merge.conflicts.map((conflict: RoadmapMergeConflict) => (
              <div key={conflict.id} className="rounded-xl border border-amber-200 bg-white p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    [{conflict.collection}] {conflict.label} ({conflict.recordKey})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant={conflictState.choices[conflict.id] === 'local' ? 'default' : 'outline'}
                      onClick={() =>
                        setConflictState((prev) =>
                          prev ? { ...prev, choices: { ...prev.choices, [conflict.id]: 'local' } } : prev,
                        )
                      }
                    >
                      Giữ bản của tôi
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={conflictState.choices[conflict.id] === 'remote' ? 'default' : 'outline'}
                      onClick={() =>
                        setConflictState((prev) =>
                          prev ? { ...prev, choices: { ...prev.choices, [conflict.id]: 'remote' } } : prev,
                        )
                      }
                    >
                      Dùng bản máy chủ
                    </Button>
                  </div>
                </div>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={applyThreeWayMergeResolution}>
                Áp dụng kết quả gộp
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setConflictState(null)}>
                Đóng
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main Split Workspace: Collection Browser + JSON-first Workbench */}
      <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* Left Browser */}
        <Card className="flex flex-col rounded-2xl border-white/80 bg-card/90 shadow-xs">
          <div className="border-b border-border/70 p-3 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(SCOPE_LABELS) as BrowserScope[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => selectScope(key)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors',
                    scope === key
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  {SCOPE_LABELS[key]}
                </button>
              ))}
            </div>

            {scope !== 'full_catalog' && (
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Lọc theo ID, slug, tiêu đề..."
                    className="h-9 pl-8 text-xs"
                  />
                </div>
                <Button type="button" size="sm" variant="outline" onClick={createNewRecord} title="Thêm bản ghi mới">
                  <Plus className="size-3.5" aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>

          <div className="max-h-[560px] flex-1 overflow-y-auto p-2 space-y-1">
            {scope === 'full_catalog' ? (
              <p className="p-3 text-xs text-muted-foreground">
                Đang mở JSON toàn bộ Catalog canonical (`roadmaps`, `items`, `sources`, `resources`, `itemResourceMappings`).
              </p>
            ) : browserEntries.length === 0 ? (
              <p className="p-3 text-xs text-muted-foreground">Không có bản ghi phù hợp bộ lọc.</p>
            ) : (
              browserEntries.map(({ record, key }) => {
                const active = key === selectedKey || (!selectedKey && browserEntries[0]?.key === key);
                const label = String(record.title ?? record.supports ?? record.id ?? key);
                const sub =
                  scope === 'items'
                    ? `${getItemRoadmapUsage(dataset, String(record.id ?? '')).length} lộ trình`
                    : String(record.status ?? record.reviewStatus ?? key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedKey(key)}
                    className={cn(
                      'w-full rounded-xl px-3 py-2 text-left transition-colors',
                      active
                        ? 'bg-primary/10 text-primary ring-1 ring-primary/30'
                        : 'hover:bg-muted/60 text-foreground',
                    )}
                  >
                    <p className="truncate text-xs font-semibold">{label}</p>
                    <p className="truncate font-mono text-[11px] text-muted-foreground">
                      {key} · {sub}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Right JSON-first Workbench */}
        <Card className="min-w-0 rounded-2xl border-white/80 bg-card/90 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-4 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {editorTabs.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={activeTab === id}
                  disabled={id === 'form' && jsonDirty}
                  onClick={() => setActiveTab(id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors',
                    activeTab === id
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={handleImportFile}
              />
              <Button type="button" size="sm" variant="outline" onClick={() => fileInputRef.current?.click()}>
                <Upload className="mr-1 size-3.5" aria-hidden="true" />
                Nhập JSON
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={exportJson}>
                <Download className="mr-1 size-3.5" aria-hidden="true" />
                Xuất JSON
              </Button>
              {scope !== 'full_catalog' && selectedEntity && (
                <Button type="button" size="sm" variant="outline" onClick={deleteSelectedRecord}>
                  {scope === 'role_roadmaps' || scope === 'skill_roadmaps'
                    ? (selectedEntity as { status?: string }).status === 'RETIRED'
                      ? <RefreshCw className="mr-1 size-3.5" aria-hidden="true" />
                      : <Trash2 className="mr-1 size-3.5 text-destructive" aria-hidden="true" />
                    : <Trash2 className="mr-1 size-3.5 text-destructive" aria-hidden="true" />}
                  {scope === 'role_roadmaps' || scope === 'skill_roadmaps'
                    ? (selectedEntity as { status?: string }).status === 'RETIRED' ? 'Khôi phục lộ trình' : 'Lưu trữ lộ trình'
                    : 'Gỡ khỏi bản nháp'}
                </Button>
              )}
            </div>
          </div>

          <div className="p-4 space-y-4">
            {activeTab === 'json' && (
              <div className="space-y-4">
                {!selectedEntity && scope !== 'full_catalog' ? (
                  <AdminDataState
                    empty
                    emptyTitle="Chưa chọn bản ghi"
                    emptyDescription="Chọn một Roadmap, Item, Nguồn hoặc Tài nguyên ở cột bên trái để chỉnh sửa JSON."
                  />
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-muted-foreground">
                        Chỉnh sửa trực tiếp trên cấu trúc canonical JSON. Mọi thay đổi đều đi qua{' '}
                        <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">validateRoadmapDataset</code>{' '}
                        trước khi lưu lên catalog-service.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button type="button" size="sm" variant="outline" onClick={formatJson}>
                          <FileJson className="mr-1 size-3.5" aria-hidden="true" />
                          Format JSON
                        </Button>
                        <Button type="button" size="sm" onClick={() => void applyJsonText()}>
                          Áp dụng vào bản nháp
                        </Button>
                      </div>
                    </div>

                    {jsonParseError && (
                      <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                        {jsonParseError}
                      </p>
                    )}

                    <div className="grid gap-4 xl:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="roadmap-json-textarea" className="text-xs font-semibold">
                          JSON Editor ({jsonText.split('\n').length} dòng)
                        </Label>
                        <Textarea
                          id="roadmap-json-textarea"
                          value={jsonText}
                          onChange={(e) => {
                            setJsonText(e.target.value);
                            setJsonDirty(true);
                            setJsonParseError(null);
                          }}
                          spellCheck={false}
                          className="h-[460px] resize-y rounded-xl border-border/80 bg-slate-950/[0.02] font-mono text-xs leading-5"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">Syntax Highlight & Schema Validation</Label>
                        <pre className="h-[340px] overflow-auto rounded-xl border border-border/80 bg-slate-50/90 p-3 font-mono text-xs leading-5">
                          {renderHighlightedJson(jsonText)}
                        </pre>
                        <div className="max-h-[112px] overflow-y-auto rounded-xl border border-border/70 bg-card p-2.5 text-xs">
                          {validationErrors.length === 0 ? (
                            <p className="font-medium text-emerald-700">Toàn bộ schema canonical hợp lệ.</p>
                          ) : (
                            <ul className="space-y-1 text-destructive">
                              {validationErrors.slice(0, 10).map((err, i) => (
                                <li key={`${err}-${i}`} className="font-mono text-[11px]">
                                  • {err}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {activeTab === 'form' && (
              <div className="space-y-4">
                {scope === 'full_catalog' || !selectedEntity || selectedRecordIndex < 0 ? (
                  <AdminDataState
                    empty
                    emptyTitle="Chưa chọn bản ghi"
                    emptyDescription="Chọn một Roadmap, Item, Nguồn hoặc Tài nguyên ở cột bên trái để biên tập bằng biểu mẫu."
                  />
                ) : (
                  <>
                    <p className="text-xs text-muted-foreground">Các thay đổi được giữ trong bản nháp, kiểm tra bằng validator và chỉ công khai sau khi Admin khác review rồi publish.</p>
                    <RoadmapEditorRecordFields
                      collection={getCollectionKey(scope)}
                      index={selectedRecordIndex}
                      row={selectedEntity as Record<string, unknown>}
                      dataset={dataset}
                      readOnlyId={(path, id) => isSavedRoadmapRecordId(state.dataset, dataset, path, id)}
                      onChange={(path, value) => setDataset((current) => updateRoadmapDraftValue(
                        current,
                        [getCollectionKey(scope), String(selectedRecordIndex), ...path],
                        value,
                      ) as RoadmapDataset)}
                    />
                  </>
                )}
              </div>
            )}

            {activeTab === 'tree' && (
              <div className="space-y-4 text-xs">
                {(scope === 'role_roadmaps' || scope === 'skill_roadmaps') && selectedEntity ? (
                  (() => {
                    const rm = selectedEntity as unknown as RoadmapDataset['roadmaps'][number];
                    return (
                      <div className="space-y-3">
                        <div className="rounded-xl border border-border/70 bg-muted/30 p-3">
                          <h3 className="text-sm font-bold">{rm.title}</h3>
                          <p className="mt-1 text-muted-foreground">{rm.description}</p>
                        </div>
                        <div className="space-y-2">
                          <p className="font-semibold">
                            Nhóm & Placements ({rm.placements.length}) · Nhánh ({rm.branches.length}) · ChoiceSets ({rm.choiceSets.length})
                          </p>
                          {[...rm.placements]
                            .sort((a, b) => a.order - b.order)
                            .map((p) => {
                              const item = dataset.items.find((it) => it.id === p.itemId);
                              return (
                                <div
                                  key={p.id}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-white px-3 py-2"
                                >
                                  <div>
                                    <span className="font-semibold">
                                      #{p.order + 1} {item?.title ?? p.itemId}
                                    </span>
                                    <span className="ml-2 text-muted-foreground">
                                      {p.importance}
                                      {p.branchId ? ` · nhánh ${p.branchId}` : ''}
                                    </span>
                                  </div>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => {
                                      selectScope('items', p.itemId);
                                      setActiveTab('form');
                                    }}
                                  >
                                    Mở Item biên tập
                                  </Button>
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    );
                  })()
                ) : scope === 'items' && selectedEntity ? (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <p className="font-semibold">Đang xuất hiện trong {selectedUsage.length} lộ trình:</p>
                      {selectedUsage.map((u) => (
                        <div key={u.placementId} className="flex items-center justify-between rounded-xl border border-border/70 bg-white px-3 py-2">
                          <span>
                            <strong>{u.roadmapTitle}</strong> · {u.groupTitle} ({u.importance})
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              const rm = dataset.roadmaps.find((r) => r.id === u.roadmapId);
                              selectScope(rm?.kind === 'ROLE_BASED' ? 'role_roadmaps' : 'skill_roadmaps', u.roadmapId);
                              setActiveTab('form');
                            }}
                          >
                            Mở Roadmap biên tập
                          </Button>
                        </div>
                      ))}
                    </div>
                    <RoadmapEditorPreview collection="items" row={selectedEntity as object} dataset={dataset} />
                  </div>
                ) : scope !== 'full_catalog' && selectedEntity ? (
                  <RoadmapEditorPreview collection={getCollectionKey(scope)} row={selectedEntity as object} dataset={dataset} />
                ) : (
                  <pre className="max-h-[420px] overflow-auto rounded-xl border border-border/80 bg-muted/20 p-3 font-mono text-xs">
                    {JSON.stringify(selectedEntity ?? {}, null, 2)}
                  </pre>
                )}
              </div>
            )}

            {activeTab === 'diff' && (
              <div className="space-y-2 text-xs">
                {diffs.length === 0 ? (
                  <AdminDataState
                    empty
                    emptyTitle="Không có khác biệt"
                    emptyDescription="Bản nháp cục bộ hiện khớp hoàn toàn với snapshot trên máy chủ."
                  />
                ) : (
                  diffs.slice(0, 60).map((d, i) => (
                    <div key={`${d.path}-${i}`} className="rounded-xl border border-border/70 bg-white p-3 space-y-1">
                      <p className="font-mono font-semibold text-primary">{d.path}</p>
                      <p className="break-all text-destructive/85">− {d.before}</p>
                      <p className="break-all text-emerald-700">+ {d.after}</p>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'publish' && (
              <div className="space-y-4 text-xs">
                <div className="rounded-2xl border border-border/70 bg-muted/25 p-4 space-y-1.5">
                  <p>
                    <strong>Revision hiện tại:</strong> v{state.revision} · Trạng thái: {WORKFLOW_BADGE[state.status]}
                  </p>
                  <p>
                    <strong>Người chỉnh sửa bản nháp:</strong> {state.editedBy.length ? state.editedBy.join(', ') : 'Chưa có'}
                  </p>
                  <p>
                    <strong>Người review độc lập:</strong> {state.reviewedBy ?? 'Chưa review'}
                  </p>
                </div>

                {!canReview && state.status === 'DRAFT' && state.editedBy.includes(actorId) && (
                  <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 font-medium text-amber-950">
                    Nguyên tắc tách người đề xuất / người duyệt: tài khoản hiện tại ({actorId}) đã chỉnh sửa bản nháp này nên Admin thứ 2 phải thực hiện Review trước khi Publish.
                  </p>
                )}

                <div className="space-y-2">
                  <Label htmlFor="roadmap-review-note" className="text-xs font-semibold">
                    Ghi chú rà soát độc lập
                  </Label>
                  <Textarea
                    id="roadmap-review-note"
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder="Ghi rõ phạm vi nội dung, liên kết nguồn và kiểm tra schema đã rà soát..."
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    disabled={busy || !canReview}
                    onClick={() => void handleLifecycle('review')}
                  >
                    Xác nhận Review độc lập
                  </Button>
                  <Button
                    type="button"
                    variant="default"
                    disabled={busy || !canPublish}
                    onClick={() => void handleLifecycle('publish')}
                  >
                    Publish Snapshot công khai
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
