'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileEdit,
  GitBranch,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { validateRoadmapDataset, type RoadmapDataset, type RoadmapAdminState } from '@lms/types';
import { getRoadmapAdminState, saveRoadmapDraft, reviewRoadmapDraft, publishRoadmapDraft } from '@/app/actions/roadmap';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { RoadmapEditorRecordFields, makeRoadmapEditorRow, type RoadmapEditorCollection } from './roadmap-editor-form';
import {
  addExistingItemToRoadmap,
  createDraftItem,
  createDraftRoadmap,
  diffRoadmapDrafts,
  getCatalogOverviewCounts,
  getItemRoadmapUsage,
  isSavedRoadmapRecordId,
  parseErrorTarget,
  prepareRoadmapItemDeletion,
  searchRoadmapItems,
} from './roadmap-editor-helpers';
import { RoadmapEditorPreview } from './roadmap-editor-preview';

type Collection = RoadmapEditorCollection;

const labels: Record<Collection, string> = {
  roadmaps: 'Roadmaps',
  items: 'Items & Core Content',
  sources: 'Sources',
  resources: 'Resources',
  itemResourceMappings: 'Resource Mappings',
};

function update(root: unknown, path: string[], value: unknown): unknown {
  if (!path.length) return value;
  const [head, ...tail] = path;
  if (Array.isArray(root)) return root.map((v, i) => (i === Number(head) ? update(v, tail, value) : v));
  return { ...(root as object), [head]: update((root as Record<string, unknown>)[head], tail, value) };
}

export function RoadmapEditor({
  initial,
  actorId,
  initialCollection = 'roadmaps',
}: {
  initial: RoadmapAdminState;
  actorId: string;
  initialCollection?: Collection;
}) {
  const [state, setState] = useState(initial);
  const [dataset, setDataset] = useState(() => structuredClone(initial.dataset));
  const [collection, setCollection] = useState<Collection>(initialCollection);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [note, setNote] = useState('');
  const [remote, setRemote] = useState<RoadmapAdminState | null>(null);
  const [importText, setImportText] = useState('');

  // WP4 state
  const [showPreview, setShowPreview] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [itemReuseOpen, setItemReuseOpen] = useState(false);
  const [itemReuseSearch, setItemReuseSearch] = useState('');
  const [itemReuseGroupId, setItemReuseGroupId] = useState('');
  const [itemTopicFilter, setItemTopicFilter] = useState('ALL');
  const [itemValidationFilter, setItemValidationFilter] = useState<'ALL' | 'ISSUES' | 'CLEAN'>('ALL');
  const [itemUsageFilter, setItemUsageFilter] = useState<'ALL' | 'USED' | 'UNPLACED'>('ALL');
  const [focusPlacementId, setFocusPlacementId] = useState<string | null>(null);

  const dirty = JSON.stringify(dataset) !== JSON.stringify(state.dataset);
  const errors = useMemo(() => validateRoadmapDataset(dataset), [dataset]);
  const diff = useMemo(() => diffRoadmapDrafts(state.dataset, dataset), [state.dataset, dataset]);
  const overviewCounts = useMemo(() => getCatalogOverviewCounts(dataset), [dataset]);

  const rows = dataset[collection];
  const row = rows[index] as unknown as Record<string, unknown> | undefined;
  const readOnlyId = (path: string[], id: string) => isSavedRoadmapRecordId(state.dataset, dataset, path, id);
  const itemTopics = useMemo(() => [...new Set(dataset.items.map(item => item.provenance.topic.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [dataset.items]);
  const itemSearchMatches = useMemo(() => collection === 'items'
    ? new Set(searchRoadmapItems(dataset, searchQuery, { topic: itemTopicFilter, validation: itemValidationFilter, usage: itemUsageFilter }, errors).map(item => item.id))
    : null,
  [collection, dataset, searchQuery, itemTopicFilter, itemValidationFilter, itemUsageFilter, errors]);

  useEffect(() => {
    if (collection !== 'roadmaps' || !focusPlacementId) return;
    document.getElementById(`roadmap-placement-${focusPlacementId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [collection, index, focusPlacementId]);

  // Filtered rows for left sidebar
  const filteredRowsWithIndices = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return (rows as unknown as Array<Record<string, unknown>>)
      .map((r, originalIndex) => ({ r, originalIndex }))
      .filter(({ r }) => {
        if (collection === 'items' && itemSearchMatches && !itemSearchMatches.has(String(r.id))) return false;
        if (collection === 'items') return true;
        if (statusFilter !== 'ALL') {
          if (collection === 'roadmaps' && r.status !== statusFilter) return false;
          if (collection === 'resources' && r.reviewStatus !== statusFilter) return false;
          if (collection === 'itemResourceMappings' && r.status !== statusFilter) return false;
        }
        if (!query) return true;
        const title = String(r.title ?? '').toLowerCase();
        const id = String(r.id ?? '').toLowerCase();
        const summary = String(r.summary ?? r.description ?? '').toLowerCase();
        const slug = String(r.slug ?? '').toLowerCase();
        const itemId = String(r.itemId ?? '').toLowerCase();
        const resourceId = String(r.resourceId ?? '').toLowerCase();
        const searchableRecord = JSON.stringify(r).toLowerCase();
        return (
          title.includes(query) ||
          id.includes(query) ||
          summary.includes(query) ||
          slug.includes(query) ||
          itemId.includes(query) ||
          resourceId.includes(query) ||
          searchableRecord.includes(query)
        );
      });
  }, [rows, searchQuery, statusFilter, collection, itemSearchMatches]);

  // Backlink usage for current Item
  const itemUsage = useMemo(() => {
    if (collection === 'items' && row?.id) {
      return getItemRoadmapUsage(dataset, String(row.id));
    }
    return [];
  }, [collection, row, dataset]);

  // Available items for reuse in currently selected Roadmap
  const availableItemsForReuse = useMemo(() => {
    if (collection !== 'roadmaps' || !row) return [];
    const q = itemReuseSearch.trim().toLowerCase();
    const currentPlacements = new Set(
      Array.isArray(row.placements)
        ? (row.placements as Array<{ itemId: string }>).map((p) => p.itemId)
        : []
    );
    const matches = new Set(searchRoadmapItems(dataset, itemReuseSearch, { topic: 'ALL', validation: 'ALL', usage: 'ALL' }, errors).map(item => item.id));
    return dataset.items
      .map((item) => ({
        item,
        usageCount: getItemRoadmapUsage(dataset, item.id).length,
        alreadyInRoadmap: currentPlacements.has(item.id),
      }))
      .filter(({ item }) => !q || matches.has(item.id));
  }, [collection, row, dataset, itemReuseSearch, errors]);

  const canReview = !dirty && state.status === 'DRAFT' && !state.editedBy.includes(actorId);
  const canPublish = !dirty && state.status === 'REVIEW' && !!state.reviewedBy && !state.editedBy.includes(state.reviewedBy);

  function change(path: string[], value: unknown) {
    setDataset((current) => update(current, [collection, String(index), ...path], value) as RoadmapDataset);
  }

  function handleSelectCollection(key: Collection) {
    setCollection(key);
    setIndex(0);
    setSearchQuery('');
    setStatusFilter('ALL');
    setItemTopicFilter('ALL');
    setItemValidationFilter('ALL');
    setItemUsageFilter('ALL');
    setFocusPlacementId(null);
  }

  function add() {
    const next = structuredClone(dataset);
    const id = `${collection === 'items' ? 'item' : 'roadmap'}-${crypto.randomUUID().slice(0, 8)}`;
    const value = collection === 'items'
      ? createDraftItem(id, actorId)
      : collection === 'roadmaps'
      ? createDraftRoadmap(id)
      : collection === 'sources'
      ? {
        id: `source-${crypto.randomUUID().slice(0, 8)}`,
        title: '',
        publisher: '',
        url: '',
        version: '',
        accessedAt: new Date().toISOString().slice(0, 10),
        useBasis: '',
        language: 'en',
      }
      : collection === 'resources'
      ? {
        id: `resource-${crypto.randomUUID().slice(0, 8)}`,
        sourceId: '',
        title: '',
        origin: 'EXTERNAL',
        access: 'FREE',
        kind: 'DOCUMENTATION',
        language: 'en',
        level: '',
        reviewStatus: 'PENDING',
      }
      : makeRoadmapEditorRow(collection, [collection], dataset);

    (next[collection] as unknown[]).push(value);
    setSearchQuery('');
    setStatusFilter('ALL');
    setItemTopicFilter('ALL');
    setItemValidationFilter('ALL');
    setItemUsageFilter('ALL');
    setIndex(next[collection].length - 1);
    setDataset(next);
  }

  function remove() {
    if (!row) return;
    let next = structuredClone(dataset);
    if (collection === 'items') {
      const result = prepareRoadmapItemDeletion(dataset, String(row.id));
      if (!result.dataset) {
        setMessage(`Không thể xóa; còn tham chiếu: ${result.blockedBy.join(', ')}`);
        return;
      }
      next = result.dataset;
    } else {
      (next[collection] as unknown[]).splice(index, 1);
    }
    if (!window.confirm('Xóa bản ghi khỏi bản nháp? Bản published chỉ đổi sau review và publish.')) return;
    setDataset(next);
    setIndex(0);
  }

  function handleAddExistingItem(itemId: string) {
    if (!row?.id) return;
    const roadmapId = String(row.id);
    const roadmapGroups = (row.groups as Array<{ id: string }>) || [];
    const targetGroupId = itemReuseGroupId || roadmapGroups[0]?.id || 'group-foundation';

    const { dataset: nextDataset, placementId } = addExistingItemToRoadmap(
      dataset,
      roadmapId,
      itemId,
      targetGroupId
    );
    setDataset(nextDataset);
    setItemReuseOpen(false);

    const it = dataset.items.find((i) => i.id === itemId);
    setMessage(`Đã thêm kiến thức "${it?.title || itemId}" vào lộ trình (placement: ${placementId}). Tổng số Item trong catalog không đổi (${dataset.items.length}).`);
  }

  function jumpToError(errText: string) {
    const target = parseErrorTarget(errText, dataset);
    if (target) {
      setCollection(target.collection);
      setIndex(target.index);
      setMessage(`Đã chuyển tới bản ghi liên quan: ${labels[target.collection]} [${target.index}]`);
    }
  }

  function adopt(value: RoadmapAdminState) {
    setState(value);
    setDataset(structuredClone(value.dataset));
    setRemote(null);
  }

  async function save() {
    if (errors.length) {
      setMessage('Chưa lưu. Sửa lỗi validation bên dưới.');
      return;
    }
    setBusy(true);
    try {
      const result = await saveRoadmapDraft(dataset, state.revision);
      if (result.success && result.data) {
        adopt(result.data);
        setMessage('Đã lưu bản nháp. Cần Admin khác review trước khi publish.');
      } else {
        setMessage(`${result.message} Bản sửa cục bộ vẫn được giữ.`);
        if (result.code === 409) {
          const latest = await getRoadmapAdminState(actorId);
          if (latest.success && latest.data) setRemote(latest.data);
        }
      }
    } catch {
      setMessage('Kết nối thất bại. Bản sửa được giữ; thử lưu lại.');
    } finally {
      setBusy(false);
    }
  }

  async function reload() {
    setBusy(true);
    try {
      const result = await getRoadmapAdminState(actorId);
      if (result.success && result.data) {
        if (dirty) setRemote(result.data);
        else adopt(result.data);
        setMessage(dirty ? 'Bản sửa vẫn được giữ. Đối chiếu bản hiện tại trước khi chọn tiếp tục.' : 'Đã tải bản hiện tại.');
      } else {
        setMessage(result.message);
      }
    } catch {
      setMessage('Chưa tải được bản hiện tại. Bản sửa vẫn được giữ.');
    } finally {
      setBusy(false);
    }
  }

  async function lifecycle(action: 'review' | 'publish') {
    setBusy(true);
    try {
      const result = action === 'review' ? await reviewRoadmapDraft(state.revision, note) : await publishRoadmapDraft(state.revision);
      if (result.success && result.data) {
        adopt(result.data);
        setMessage(action === 'review' ? 'Đã review độc lập.' : 'Đã publish catalog.');
      } else {
        setMessage(result.message);
      }
    } catch {
      setMessage('Kết nối thất bại. Tải trạng thái hiện tại trước khi thử lại.');
    } finally {
      setBusy(false);
    }
  }

  function exportLocal() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(dataset, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'nexedu-roadmap-draft.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Workspace Overview Header */}
      <div className="glass-panel space-y-4 rounded-2xl border-white/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <GitBranch className="size-4" />
              </span>
              <h2 className="text-lg font-bold text-foreground">Bản thảo biên tập Roadmap</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
              <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-primary">
                Trạng thái bản biên tập catalog: {state.status}
              </span>
              <span>CAS: {state.revision}</span>
              <span>·</span>
              <span className={dirty ? 'text-amber-600 font-bold' : 'text-emerald-600 font-bold'}>
                {dirty ? 'Có bản sửa chưa lưu' : 'Đã đồng bộ với máy chủ'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              className="rounded-xl font-bold bg-white/70 shadow-xs"
              onClick={() => setShowPreview(!showPreview)}
              aria-pressed={showPreview}
            >
              {showPreview ? (
                <>
                  <EyeOff className="mr-1.5 size-3.5" /> Ẩn xem trước
                </>
              ) : (
                <>
                  <Eye className="mr-1.5 size-3.5" /> Bản xem trước
                </>
              )}
            </Button>
            <Button variant="outline" size="sm" className="rounded-xl font-bold bg-white/70 shadow-xs" onClick={reload} disabled={busy}>
              <RefreshCw className="mr-1.5 size-3.5" /> So sánh bản hiện tại
            </Button>
            <Button variant="outline" size="sm" className="rounded-xl font-bold bg-white/70 shadow-xs" onClick={exportLocal}>
              <Download className="mr-1.5 size-3.5" /> Tải bản sửa cục bộ
            </Button>
          </div>
        </div>

        {/* Real counts & quick navigation filters */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60 text-xs">
          <button
            type="button"
            onClick={() => handleSelectCollection('roadmaps')}
            className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
              collection === 'roadmaps' && statusFilter === 'ALL'
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/70 text-foreground hover:bg-muted'
            }`}
          >
            Lộ trình: {overviewCounts.roadmapsTotal}
          </button>
          <button
            type="button"
            onClick={() => {
              setCollection('roadmaps');
              setStatusFilter('DRAFT');
              setIndex(0);
            }}
            className="rounded-lg bg-amber-500/10 px-2 py-1 font-semibold text-amber-700 hover:bg-amber-500/20"
          >
            DRAFT: {overviewCounts.roadmapsDraft}
          </button>
          <button
            type="button"
            onClick={() => {
              setCollection('roadmaps');
              setStatusFilter('PREVIEW');
              setIndex(0);
            }}
            className="rounded-lg bg-blue-500/10 px-2 py-1 font-semibold text-blue-700 hover:bg-blue-500/20"
          >
            PREVIEW: {overviewCounts.roadmapsPreview}
          </button>
          <button
            type="button"
            onClick={() => {
              setCollection('roadmaps');
              setStatusFilter('SUPPORTED');
              setIndex(0);
            }}
            className="rounded-lg bg-emerald-500/10 px-2 py-1 font-semibold text-emerald-700 hover:bg-emerald-500/20"
          >
            SUPPORTED: {overviewCounts.roadmapsSupported}
          </button>
          <span className="text-muted-foreground/60">|</span>
          <button
            type="button"
            onClick={() => handleSelectCollection('items')}
            className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
              collection === 'items'
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/70 text-foreground hover:bg-muted'
            }`}
          >
            Items chuẩn: {overviewCounts.itemsTotal}
          </button>
          <span className="rounded-lg bg-purple-500/10 px-2 py-1 font-semibold text-purple-700">
            Tái sử dụng: {overviewCounts.itemsReused}
          </span>
          <span className="text-muted-foreground/60">|</span>
          <button
            type="button"
            onClick={() => {
              setCollection('resources');
              setStatusFilter('PENDING');
              setIndex(0);
            }}
            className="rounded-lg bg-orange-500/10 px-2 py-1 font-semibold text-orange-700 hover:bg-orange-500/20"
          >
            Resources chờ review: {overviewCounts.resourcesPending}
          </button>
          <button
            type="button"
            onClick={() => {
              setCollection('itemResourceMappings');
              setStatusFilter('PENDING');
              setIndex(0);
            }}
            className="rounded-lg bg-rose-500/10 px-2 py-1 font-semibold text-rose-700 hover:bg-rose-500/20"
          >
            Mappings chờ review: {overviewCounts.mappingsPending}
          </button>
        </div>
      </div>

      {remote && (
        <section className="glass-panel space-y-3 rounded-2xl border-amber-300/80 bg-amber-50/50 p-5" aria-label="Xung đột bản nháp">
          <div className="flex items-center gap-2 text-amber-800">
            <AlertTriangle className="size-5" />
            <h3 className="font-bold">Bản hiện tại đã thay đổi</h3>
          </div>
          <p className="text-xs text-amber-900 leading-relaxed">
            Bản sửa cục bộ được giữ. Chọn bỏ bản sửa hoặc tiếp tục sửa dựa trên CAS mới sau khi đối chiếu.
          </p>
          <pre className="max-h-60 overflow-auto rounded-xl border border-amber-200 bg-white/80 p-3 font-mono text-xs [scrollbar-width:thin]">
            {JSON.stringify(diffRoadmapDrafts(remote.dataset, dataset), null, 2)}
          </pre>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button variant="outline" size="sm" className="rounded-xl font-bold" onClick={() => { if (window.confirm('Bỏ bản sửa cục bộ?')) adopt(remote); }}>
              Dùng bản hiện tại
            </Button>
            <Button size="sm" className="rounded-xl font-bold" onClick={() => { setState(remote); setRemote(null); setMessage('Giữ bản sửa cục bộ với CAS mới. Kiểm tra diff và lưu lại.'); }}>
              Giữ bản sửa sau đối chiếu
            </Button>
          </div>
        </section>
      )}

      {/* Main 2-or-3 column workspace */}
      <div className={`grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)] ${showPreview && row ? 'xl:grid-cols-[16rem_minmax(0,1fr)_minmax(18rem,0.65fr)]' : ''}`}>
        {/* Left Sidebar */}
        <aside className="space-y-4">
          <nav aria-label="Nhóm dữ liệu biên tập" className="grid gap-1">
            {(Object.keys(labels) as Collection[]).map((key) => {
              const active = key === collection;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  disabled={busy}
                  className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition-colors ${
                    active
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:bg-primary/10 hover:text-primary'
                  }`}
                  onClick={() => handleSelectCollection(key)}
                >
                  <span className="truncate">{labels[key]}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${active ? 'bg-primary-foreground text-primary' : 'bg-muted text-foreground'}`}>
                    {dataset[key].length}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Search & Filter */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
              <input
                type="text"
                placeholder={`Tìm ${labels[collection]}…`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-input bg-background/80 py-1.5 pl-8 pr-7 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-2 text-muted-foreground hover:text-foreground"
                  aria-label="Xóa tìm kiếm"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            {collection === 'roadmaps' && (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full rounded-xl border border-input bg-background/80 px-2 py-1.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Lọc theo trạng thái lộ trình"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="DRAFT">DRAFT</option>
                <option value="PREVIEW">PREVIEW</option>
                <option value="SUPPORTED">SUPPORTED</option>
              </select>
            )}

            {(collection === 'resources' || collection === 'itemResourceMappings') && (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full rounded-xl border border-input bg-background/80 px-2 py-1.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Lọc theo trạng thái review"
              >
                <option value="ALL">Tất cả trạng thái review</option>
                <option value="PENDING">PENDING (Chờ duyệt)</option>
                <option value="REVIEWED">REVIEWED (Đã duyệt)</option>
                <option value="REJECTED">REJECTED (Từ chối)</option>
              </select>
            )}

            {collection === 'items' && (
              <>
                <select value={itemTopicFilter} onChange={event => setItemTopicFilter(event.target.value)} className="w-full rounded-xl border border-input bg-background/80 px-2 py-1.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Lọc theo chủ đề Item">
                  <option value="ALL">Tất cả chủ đề</option>
                  {itemTopics.map(topic => <option key={topic} value={topic}>{topic}</option>)}
                </select>
                <select value={itemValidationFilter} onChange={event => setItemValidationFilter(event.target.value as typeof itemValidationFilter)} className="w-full rounded-xl border border-input bg-background/80 px-2 py-1.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Lọc theo lỗi validation bản nháp">
                  <option value="ALL">Mọi trạng thái validation</option>
                  <option value="ISSUES">Có lỗi validation theo Item</option>
                  <option value="CLEAN">Không có lỗi Item theo validator</option>
                </select>
                <select value={itemUsageFilter} onChange={event => setItemUsageFilter(event.target.value as typeof itemUsageFilter)} className="w-full rounded-xl border border-input bg-background/80 px-2 py-1.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Lọc theo nơi sử dụng Item">
                  <option value="ALL">Có dùng và chưa dùng</option>
                  <option value="USED">Đang dùng trong lộ trình</option>
                  <option value="UNPLACED">Chưa được đặt vào lộ trình</option>
                </select>
              </>
            )}

            <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground px-1">
              <span>Hiển thị {filteredRowsWithIndices.length} / {rows.length}</span>
              {(searchQuery || statusFilter !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('ALL');
                  }}
                  className="text-primary hover:underline"
                >
                  Đặt lại
                </button>
              )}
            </div>
          </div>

          <div className="flex gap-2">
            <Button size="sm" className="flex-1 rounded-xl font-bold shadow-xs" onClick={add} disabled={busy}>
              <Plus className="mr-1 size-3.5" /> Thêm bản ghi
            </Button>
            <Button size="sm" variant="ghost" className="rounded-xl font-bold text-destructive hover:bg-destructive/10" onClick={remove} disabled={busy || !row} aria-label="Xóa bản ghi đang chọn">
              <Trash2 className="size-3.5" />
            </Button>
          </div>

          <div className="glass-panel max-h-[30rem] overflow-auto rounded-2xl border-white/70 p-1.5 [scrollbar-width:thin]">
            {filteredRowsWithIndices.length === 0 ? (
              <p className="p-3 text-center text-xs text-muted-foreground">Không có bản ghi phù hợp bộ lọc.</p>
            ) : (
              filteredRowsWithIndices.map(({ r: value, originalIndex }) => {
                const selected = originalIndex === index;
                return (
                  <button
                    type="button"
                    key={originalIndex}
                    aria-current={selected ? 'true' : undefined}
                    className={`block w-full rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      selected ? 'bg-primary/10 text-primary ring-1 ring-primary/20' : 'text-foreground hover:bg-white/60'
                    }`}
                    onClick={() => setIndex(originalIndex)}
                  >
                    <span className="line-clamp-2">
                      {String('title' in value ? value.title : 'id' in value ? value.id : `${value.itemId} → ${value.resourceId}`)}
                    </span>
                    {('status' in value || 'reviewStatus' in value) && (
                      <span className="mt-1 inline-block font-mono text-[10px] text-muted-foreground">
                        {String(value.status || value.reviewStatus)}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Center Editor */}
        <div className="glass-panel min-w-0 rounded-2xl border-white/70 p-5 md:p-6 space-y-5">
          {/* Item Backlink Section */}
          {collection === 'items' && row && (
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <GitBranch className="size-4 text-primary" />
                  <h3 className="text-sm font-bold text-foreground">
                    Được dùng ở đâu ({itemUsage.length} lộ trình)
                  </h3>
                </div>
                {itemUsage.length > 1 && (
                  <span className="rounded-full bg-purple-500/10 px-2.5 py-0.5 text-[11px] font-bold text-purple-700">
                    Tái sử dụng cao
                  </span>
                )}
              </div>
              {itemUsage.length > 0 ? (
                <>
                  <p className="text-xs text-amber-800 leading-relaxed font-medium">
                    Cảnh báo tác động: Chỉnh sửa Item này sẽ cập nhật nội dung cho toàn bộ {itemUsage.length} lộ trình bên dưới.
                  </p>
                  <div className="max-h-48 overflow-auto rounded-xl border border-border/60 bg-white/80 divide-y divide-border/60 text-xs">
                    {itemUsage.map((u) => (
                      <div key={`${u.roadmapId}-${u.placementId}`} className="flex flex-wrap items-start justify-between gap-3 p-2.5 hover:bg-muted/40">
                        <div className="min-w-0 flex-1 space-y-1">
                          <span className="font-bold text-foreground">{u.roadmapTitle}</span>
                          <span className="ml-2 font-mono text-[10px] text-muted-foreground">({u.roadmapSlug})</span>
                          {u.branchTitle && (
                            <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] text-foreground">
                              Nhánh: {u.branchTitle}
                            </span>
                          )}
                          <p className="text-[11px] text-foreground">Placement: <span className="font-mono">{u.placementId}</span> · Nhóm: {u.groupTitle} · {u.importance}</p>
                          {u.context && <p className="text-[11px] text-muted-foreground">Vai trò: {u.context}</p>}
                          {u.choiceTitle && <p className="text-[11px] text-muted-foreground">Lựa chọn: {u.choiceTitle} · {u.candidateTitle}</p>}
                          {u.coverageOutcomes.length > 0 && <ul className="list-disc pl-4 text-[11px] text-foreground">
                            {u.coverageOutcomes.map((outcome, outcomeIndex) => <li key={`${outcome.topic}-${outcome.description}-${outcomeIndex}`}>
                              Độ phủ{outcome.branchTitle ? ` · ${outcome.branchTitle}` : ''}: {outcome.topic} — {outcome.description} ({outcome.status})
                            </li>)}
                          </ul>}
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs font-semibold text-primary"
                          onClick={() => {
                            const targetIdx = dataset.roadmaps.findIndex((r) => r.id === u.roadmapId);
                            if (targetIdx >= 0) {
                              setCollection('roadmaps');
                              setIndex(targetIdx);
                              setFocusPlacementId(u.placementId);
                              setMessage(`Đã mở vị trí ${u.placementId} trong nhóm ${u.groupTitle}.`);
                            }
                          }}
                        >
                          Mở vị trí <ExternalLink className="ml-1 size-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Item này chưa được đưa vào lộ trình nào (Unplaced Item).
                </p>
              )}
            </div>
          )}

          {/* Roadmap Action: Add Existing Item */}
          {collection === 'roadmaps' && row && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-white/60 p-3.5">
              <div>
                <h3 className="text-xs font-bold text-foreground">Tái sử dụng kiến thức</h3>
                <p className="text-[11px] text-muted-foreground">
                  Gán Item chuẩn có sẵn trong catalog vào lộ trình này mà không tạo Item trùng lặp.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-xl font-bold bg-white/90 shadow-xs"
                onClick={() => setItemReuseOpen(true)}
              >
                <Plus className="mr-1.5 size-3.5" /> Thêm kiến thức có sẵn
              </Button>
            </div>
          )}

          {/* Form Fields */}
          <fieldset disabled={busy} className="min-w-0 space-y-4">
            <legend className="sr-only">Trường biên tập</legend>
            {row ? (
              <RoadmapEditorRecordFields collection={collection} index={index} row={row} dataset={dataset} readOnlyId={readOnlyId} focusPlacementId={focusPlacementId} onChange={change} />
            ) : (
              <p className="text-sm text-muted-foreground">Chưa có bản ghi. Thêm bản ghi để bắt đầu.</p>
            )}
          </fieldset>
        </div>

        {/* Right Preview Column (Toggleable) */}
        {showPreview && row && (
          <div className="glass-panel rounded-2xl border-white/70 p-5 lg:col-span-2 xl:col-span-1">
            <RoadmapEditorPreview collection={collection} row={row} dataset={dataset} />
          </div>
        )}
      </div>

      {/* Validation Errors with Jump Navigation */}
      {errors.length > 0 && (
        <section role="alert" className="glass-panel space-y-2 rounded-2xl border-destructive/20 bg-destructive/5 p-5">
          <div className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="size-4" />
            <h3 className="font-bold text-sm">Lỗi validation ({errors.length})</h3>
          </div>
          <p className="text-xs text-muted-foreground">Nhấp vào một lỗi để chuyển nhanh tới bản ghi liên quan:</p>
          <ul className="list-disc pl-5 text-xs text-muted-foreground space-y-1">
            {errors.slice(0, 20).map((e, errIdx) => (
              <li key={errIdx}>
                <button
                  type="button"
                  onClick={() => jumpToError(e)}
                  className="text-left hover:text-destructive hover:underline font-mono"
                >
                  {e}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Diff Inspector */}
      <details className="glass-panel rounded-2xl border-white/70 p-4">
        <summary className="cursor-pointer text-xs font-bold text-muted-foreground hover:text-foreground">
          Bản ghi khác biệt Diff ({diff.length})
        </summary>
        <pre className="mt-3 max-h-64 overflow-auto rounded-xl bg-slate-900/5 p-3 font-mono text-xs whitespace-pre-wrap [scrollbar-width:thin]">
          {JSON.stringify(diff, null, 2)}
        </pre>
      </details>

      {/* Bottom Sticky Action Bar */}
      <section className="glass-panel flex flex-wrap items-end gap-3 rounded-2xl border-white/70 p-5">
        <Button onClick={save} disabled={busy || !dirty || !!remote} className="rounded-xl font-bold shadow-xs">
          <Save className="mr-1.5 size-4" /> Lưu bản nháp
        </Button>
        <label className="grid gap-1 text-xs font-bold text-foreground min-w-[240px]">
          Ghi chú review
          <input
            className="rounded-xl border border-input bg-background/80 px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú kết quả kiểm duyệt…"
          />
        </label>
        <Button
          variant="outline"
          onClick={() => lifecycle('review')}
          disabled={busy || !canReview || note.trim().length < 5}
          className="rounded-xl font-bold bg-white/70 shadow-xs"
        >
          <FileEdit className="mr-1.5 size-4" /> Review độc lập
        </Button>
        <Button onClick={() => lifecycle('publish')} disabled={busy || !canPublish} className="rounded-xl font-bold shadow-xs">
          <Send className="mr-1.5 size-4" /> Publish
        </Button>
      </section>

      {message && (
        <p role="status" aria-label="Editorial status" className="rounded-xl bg-primary/10 p-4 text-xs font-semibold text-primary whitespace-pre-line">
          {message}
        </p>
      )}

      {/* JSON Diagnostics / Import */}
      <details className="glass-panel rounded-2xl border-white/70 p-4">
        <summary className="cursor-pointer text-xs font-bold text-muted-foreground hover:text-foreground">
          JSON diagnostics / Import
        </summary>
        <textarea
          aria-label="JSON import"
          className="mt-3 min-h-40 w-full rounded-xl border border-input bg-background/80 p-3 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          placeholder="Dán JSON dataset vào đây để nạp…"
        />
        <Button
          variant="outline"
          size="sm"
          className="mt-3 rounded-xl font-bold bg-white/70 shadow-xs"
          onClick={() => {
            try {
              const parsed = JSON.parse(importText);
              const failures = validateRoadmapDataset(parsed);
              if (failures.length) {
                setMessage(failures.slice(0, 10).join('; '));
                return;
              }
              setDataset(parsed);
              setMessage('Đã nạp JSON vào bản sửa cục bộ; kiểm tra diff rồi lưu.');
            } catch {
              setMessage('JSON không hợp lệ; bản sửa vẫn được giữ.');
            }
          }}
        >
          Nạp JSON vào bản nháp
        </Button>
      </details>

      {/* Dialog: Thêm kiến thức có sẵn vào lộ trình */}
      <Dialog open={itemReuseOpen} onOpenChange={setItemReuseOpen} aria-labelledby="roadmap-item-reuse-title" aria-describedby="roadmap-item-reuse-description">
        <DialogContent className="max-w-xl max-h-[85vh] flex flex-col p-6">
          <DialogHeader>
            <DialogTitle id="roadmap-item-reuse-title">Thêm kiến thức có sẵn vào lộ trình</DialogTitle>
            <DialogDescription id="roadmap-item-reuse-description">
              Tái sử dụng Item chuẩn từ catalog cho lộ trình “{String(row?.title || row?.id)}”. Thao tác này chỉ thêm placement, không tạo mới Item trong catalog.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-3 flex-1 overflow-hidden flex flex-col">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="grid gap-1 text-xs font-bold text-foreground">
                Nhóm đích trong lộ trình
                <select
                  value={itemReuseGroupId}
                  onChange={(e) => setItemReuseGroupId(e.target.value)}
                  className="rounded-xl border border-input bg-background px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {((row?.groups as Array<{ id: string; title: string }>) || []).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title || g.id}
                    </option>
                  ))}
                  {(!row?.groups || (row.groups as Array<unknown>).length === 0) && (
                    <option value="group-foundation">Nội dung cốt lõi (Mặc định)</option>
                  )}
                </select>
              </label>

              <label className="grid gap-1 text-xs font-bold text-foreground">
                Tìm kiếm kiến thức
                <input
                  type="text"
                  placeholder="Tên, bí danh, chủ đề, phạm vi, nguồn hoặc nơi sử dụng…"
                  value={itemReuseSearch}
                  onChange={(e) => setItemReuseSearch(e.target.value)}
                  className="rounded-xl border border-input bg-background px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </label>
            </div>

            <div className="flex-1 overflow-auto rounded-xl border border-border/70 bg-white/70 divide-y divide-border/60 [scrollbar-width:thin]">
              {availableItemsForReuse.length === 0 ? (
                <p className="p-4 text-center text-xs text-muted-foreground">
                  Không tìm thấy kiến thức phù hợp trong catalog.
                </p>
              ) : (
                availableItemsForReuse.map(({ item, usageCount, alreadyInRoadmap }) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-3 hover:bg-muted/30 transition-colors gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-foreground truncate">{item.title}</span>
                        <span className="font-mono text-[10px] text-muted-foreground">({item.id})</span>
                        {alreadyInRoadmap && (
                          <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                            Đã có trong lộ trình
                          </span>
                        )}
                      </div>
                      {item.summary && (
                        <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">{item.summary}</p>
                      )}
                      <span className="text-[10px] text-muted-foreground">
                        Đang dùng ở {usageCount} lộ trình khác
                      </span>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleAddExistingItem(item.id)}
                      disabled={alreadyInRoadmap}
                      className="rounded-xl font-bold shrink-0 text-xs h-8"
                    >
                      <Plus className="mr-1 size-3.5" /> Thêm
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-xl font-bold"
              onClick={() => setItemReuseOpen(false)}
            >
              Đóng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
