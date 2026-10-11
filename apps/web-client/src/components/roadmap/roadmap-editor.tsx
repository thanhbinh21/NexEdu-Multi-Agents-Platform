'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileEdit,
  GitBranch,
  Layers,
  Plus,
  RefreshCw,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { validateRoadmapDataset, type RoadmapDataset, type RoadmapAdminState } from '@lms/types';
import { getRoadmapAdminState, saveRoadmapDraft, reviewRoadmapDraft, publishRoadmapDraft } from '@/app/actions/roadmap';
import { Button } from '@/components/ui/button';
import { RoadmapEditorField, makeRoadmapEditorRow } from './roadmap-editor-form';
import { createDraftItem, createDraftRoadmap, diffRoadmapDrafts, prepareRoadmapItemDeletion } from './roadmap-editor-helpers';
import { RoadmapEditorPreview } from './roadmap-editor-preview';

type Collection = 'roadmaps' | 'items' | 'sources' | 'resources' | 'itemResourceMappings';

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

export function RoadmapEditor({ initial, actorId }: { initial: RoadmapAdminState; actorId: string }) {
  const [state, setState] = useState(initial);
  const [dataset, setDataset] = useState(() => structuredClone(initial.dataset));
  const [collection, setCollection] = useState<Collection>('roadmaps');
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [note, setNote] = useState('');
  const [remote, setRemote] = useState<RoadmapAdminState | null>(null);
  const [importText, setImportText] = useState('');

  const dirty = JSON.stringify(dataset) !== JSON.stringify(state.dataset);
  const errors = useMemo(() => validateRoadmapDataset(dataset), [dataset]);
  const diff = useMemo(() => diffRoadmapDrafts(state.dataset, dataset), [state.dataset, dataset]);
  const rows = dataset[collection];
  const row = rows[index] as unknown as Record<string, unknown> | undefined;

  const canReview = !dirty && state.status === 'DRAFT' && !state.editedBy.includes(actorId);
  const canPublish = !dirty && state.status === 'REVIEW' && !!state.reviewedBy && !state.editedBy.includes(state.reviewedBy);

  function change(path: string[], value: unknown) {
    setDataset((current) => update(current, [collection, String(index), ...path], value) as RoadmapDataset);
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
      <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl border-white/70 p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <GitBranch className="size-4" />
            </span>
            <h2 className="text-lg font-bold text-foreground">Bản thảo biên tập Roadmap</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-primary">{state.status}</span>
            <span>CAS: {state.revision}</span>
            <span>·</span>
            <span className={dirty ? 'text-amber-600 font-bold' : 'text-emerald-600 font-bold'}>
              {dirty ? 'Có bản sửa chưa lưu' : 'Đã đồng bộ với máy chủ'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="rounded-xl font-bold bg-white/70 shadow-xs" onClick={reload} disabled={busy}>
            <RefreshCw className="mr-1.5 size-3.5" /> So sánh bản hiện tại
          </Button>
          <Button variant="outline" size="sm" className="rounded-xl font-bold bg-white/70 shadow-xs" onClick={exportLocal}>
            <Download className="mr-1.5 size-3.5" /> Tải bản sửa cục bộ
          </Button>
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

      <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)_minmax(18rem,0.65fr)]">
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
                  onClick={() => {
                    setCollection(key);
                    setIndex(0);
                  }}
                >
                  <span className="truncate">{labels[key]}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${active ? 'bg-white/20 text-white' : 'bg-muted text-muted-foreground'}`}>
                    {dataset[key].length}
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="flex gap-2">
            <Button size="sm" className="flex-1 rounded-xl font-bold shadow-xs" onClick={add} disabled={busy}>
              <Plus className="mr-1 size-3.5" /> Thêm bản ghi
            </Button>
            <Button size="sm" variant="ghost" className="rounded-xl font-bold text-destructive hover:bg-destructive/10" onClick={remove} disabled={busy || !row}>
              <Trash2 className="size-3.5" />
            </Button>
          </div>

          <div className="glass-panel max-h-[30rem] overflow-auto rounded-2xl border-white/70 p-1.5 [scrollbar-width:thin]">
            {rows.map((value, i) => {
              const selected = i === index;
              return (
                <button
                  type="button"
                  key={i}
                  aria-current={selected ? 'true' : undefined}
                  className={`block w-full rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${
                    selected ? 'bg-primary/10 text-primary ring-1 ring-primary/20' : 'text-foreground hover:bg-white/60'
                  }`}
                  onClick={() => setIndex(i)}
                >
                  <span className="line-clamp-2">
                    {String('title' in value ? value.title : 'id' in value ? value.id : `${value.itemId} → ${value.resourceId}`)}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        <div className="glass-panel rounded-2xl border-white/70 p-5 md:p-6">
          <fieldset disabled={busy} className="min-w-0 space-y-4">
            <legend className="sr-only">Trường biên tập</legend>
            {row ? (
              Object.entries(row).map(([name, value]) => (
                <RoadmapEditorField
                  key={`${collection}-${index}-${name}`}
                  name={name}
                  value={value}
                  path={[collection, String(index), name]}
                  dataset={dataset}
                  onChange={(v) => change([name], v)}
                />
              ))
            ) : (
              <p className="text-sm text-muted-foreground">Chưa có bản ghi. Thêm bản ghi để bắt đầu.</p>
            )}
          </fieldset>
        </div>

        {row && (
          <div className="glass-panel rounded-2xl border-white/70 p-5">
            <RoadmapEditorPreview collection={collection} row={row} dataset={dataset} />
          </div>
        )}
      </div>

      {errors.length > 0 && (
        <section role="alert" className="glass-panel space-y-2 rounded-2xl border-destructive/20 bg-destructive/5 p-5">
          <div className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="size-4" />
            <h3 className="font-bold text-sm">Lỗi validation ({errors.length})</h3>
          </div>
          <ul className="list-disc pl-5 text-xs text-muted-foreground space-y-1">
            {errors.slice(0, 20).map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </section>
      )}

      <details className="glass-panel rounded-2xl border-white/70 p-4">
        <summary className="cursor-pointer text-xs font-bold text-muted-foreground hover:text-foreground">
          Bản ghi khác biệt Diff ({diff.length})
        </summary>
        <pre className="mt-3 max-h-64 overflow-auto rounded-xl bg-slate-900/5 p-3 font-mono text-xs whitespace-pre-wrap [scrollbar-width:thin]">
          {JSON.stringify(diff, null, 2)}
        </pre>
      </details>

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
    </div>
  );
}
