'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Loader2, Plus, X } from 'lucide-react';
import {
  companionContextResolutionSchema,
  type CompanionContextRef,
  type CompanionContextResolution,
  type PersonalRoadmapListResult,
  type ResolvedCompanionContext,
  type RoadmapCatalogSnapshot,
} from '@lms/types';
import { getRoadmapCatalog } from '@/app/actions/roadmap';
import { Button } from '@/components/ui/button';
import { personalApi } from '../personal-client';
import { isOperatorAuthContextChanged } from './learning-operator-state';

type ContextKind = CompanionContextRef['kind'];
type Option = { id: string; label: string };

const contextKindLabels: Record<ContextKind, string> = {
  ITEM: 'Mục học công khai',
  SKILL_ROADMAP: 'Lộ trình kỹ năng công khai',
  MY_ROADMAP: 'Lộ trình của tôi',
  LESSON: 'Bài học đã chọn',
};

function preselectedId(ref: CompanionContextRef | undefined): string {
  return !ref ? '' : ref.kind === 'LESSON' ? ref.lessonId : ref.id;
}

function toContextRef(kind: ContextKind, id: string, preselect?: CompanionContextRef): CompanionContextRef | null {
  if (kind === 'LESSON') return preselect?.kind === 'LESSON' ? preselect : null;
  if (!id) return null;
  if (kind === 'MY_ROADMAP') return { kind, id };
  return { kind, id };
}

function itemOptions(catalog: RoadmapCatalogSnapshot | null): Option[] {
  if (!catalog) return [];
  const publicItems = new Set(catalog.dataset.roadmaps.filter((roadmap) => ['PREVIEW', 'SUPPORTED'].includes(roadmap.status))
    .flatMap((roadmap) => roadmap.placements.map((placement) => placement.itemId)));
  return catalog.dataset.items.filter((item) => publicItems.has(item.id)).map((item) => ({ id: item.id, label: item.title }));
}

function skillOptions(catalog: RoadmapCatalogSnapshot | null): Option[] {
  return catalog?.dataset.roadmaps.filter((roadmap) => roadmap.kind === 'SKILL_BASED' && ['PREVIEW', 'SUPPORTED'].includes(roadmap.status))
    .map((roadmap) => ({ id: roadmap.id, label: roadmap.title })) ?? [];
}

function roadmapOptions(result: PersonalRoadmapListResult | null): Option[] {
  return result?.entries.filter((entry) => entry.status === 'ACTIVE').map((entry) => ({ id: entry.id, label: entry.title })) ?? [];
}

function rejectedMessage(result: CompanionContextResolution): string {
  const reason = result.rejected[0]?.reason;
  if (reason === 'SOURCE_UNAVAILABLE') return 'Nguồn NexEdu tạm thời chưa khả dụng. Hãy thử lại.';
  if (reason === 'PROVIDER_POLICY_REQUIRED') return 'Ngữ cảnh này chỉ dùng trong NexEdu; hiện chưa được gửi tới AI.';
  return 'Không thể xác minh ngữ cảnh này. Hãy chọn lại từ danh sách.';
}

export function CompanionContextPicker({
  actorId,
  disabled,
  preselect,
  defaultOpen,
  onChange,
}: {
  actorId: string | null;
  disabled: boolean;
  preselect?: CompanionContextRef;
  defaultOpen?: boolean;
  onChange: (resolved: ResolvedCompanionContext[]) => void;
}) {
  return <CompanionContextPickerState key={`${actorId ?? 'guest'}:${JSON.stringify(preselect ?? null)}`} actorId={actorId} disabled={disabled} preselect={preselect} defaultOpen={defaultOpen} onChange={onChange} />;
}

function CompanionContextPickerState({
  actorId,
  disabled,
  preselect,
  defaultOpen,
  onChange,
}: {
  actorId: string | null;
  disabled: boolean;
  preselect?: CompanionContextRef;
  defaultOpen?: boolean;
  onChange: (resolved: ResolvedCompanionContext[]) => void;
}) {
  const [open, setOpen] = useState(defaultOpen ?? false);
  const [kind, setKind] = useState<ContextKind>(preselect?.kind ?? 'ITEM');
  const [selectedId, setSelectedId] = useState(() => preselectedId(preselect));
  const [catalog, setCatalog] = useState<RoadmapCatalogSnapshot | null>(null);
  const [ownedRoadmaps, setOwnedRoadmaps] = useState<PersonalRoadmapListResult | null>(null);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [loadingMoreRoadmaps, setLoadingMoreRoadmaps] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [authContextChanged, setAuthContextChanged] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<ResolvedCompanionContext | null>(null);
  const [selected, setSelected] = useState<ResolvedCompanionContext[]>([]);
  const requestVersion = useRef(0);
  const roadmapRequest = useRef<AbortController | null>(null);
  const loadingMoreRoadmapsRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const canPreview = Boolean(toContextRef(kind, selectedId, preselect));

  const publicItems = useMemo(() => itemOptions(catalog), [catalog]);
  const skills = useMemo(() => skillOptions(catalog), [catalog]);
  const roadmaps = useMemo(() => roadmapOptions(ownedRoadmaps), [ownedRoadmaps]);
  const options = kind === 'ITEM' ? publicItems : kind === 'SKILL_ROADMAP' ? skills : kind === 'MY_ROADMAP' ? roadmaps : [];

  const invalidateActorContext = useCallback(() => {
    requestVersion.current += 1;
    roadmapRequest.current?.abort();
    setAuthContextChanged(true);
    setOwnedRoadmaps(null);
    setSelected([]);
    setPreview(null);
    setLoadingOptions(false);
    setLoadingMoreRoadmaps(false);
    loadingMoreRoadmapsRef.current = false;
    setLoadingPreview(false);
    setError('Tài khoản đã thay đổi. Hãy tải lại trang để tiếp tục.');
    onChangeRef.current([]);
  }, []);

  useEffect(() => () => { requestVersion.current += 1; }, []);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  useEffect(() => {
    if (!open || !actorId) return;
    let active = true;
    const controller = new AbortController();
    roadmapRequest.current = controller;
    void Promise.all([getRoadmapCatalog(), personalApi<PersonalRoadmapListResult>(
      '/api/my-roadmaps?status=ACTIVE&page=1&pageSize=50', { signal: controller.signal }, actorId,
    )]).then(([catalogResult, roadmapResult]) => {
      if (!active) return;
      if (!roadmapResult.success && isOperatorAuthContextChanged(roadmapResult)) {
        invalidateActorContext();
        return;
      }
      setCatalog(catalogResult.success ? catalogResult.data : null);
      setOwnedRoadmaps(roadmapResult.success ? roadmapResult.data : null);
      if (!catalogResult.success || !roadmapResult.success) setError('Chưa tải được một số danh sách. Đóng rồi thử lại.');
    }).catch(() => {
      if (active) setError('Chưa tải được danh sách. Đóng rồi thử lại.');
    }).finally(() => { if (active) setLoadingOptions(false); });
    return () => { active = false; roadmapRequest.current?.abort(); };
  }, [actorId, invalidateActorContext, open]);

  async function loadMoreRoadmaps() {
    if (!actorId || !ownedRoadmaps || loadingMoreRoadmapsRef.current || ownedRoadmaps.entries.length >= ownedRoadmaps.total) return;
    loadingMoreRoadmapsRef.current = true;
    const page = ownedRoadmaps.page + 1;
    const controller = new AbortController();
    roadmapRequest.current?.abort();
    roadmapRequest.current = controller;
    setLoadingMoreRoadmaps(true);
    setError('');
    try {
      const result = await personalApi<PersonalRoadmapListResult>(
        `/api/my-roadmaps?status=ACTIVE&page=${page}&pageSize=50`, { signal: controller.signal }, actorId,
      );
      if (isOperatorAuthContextChanged(result)) {
        invalidateActorContext();
        return;
      }
      if (!result.success || !result.data || controller.signal.aborted) {
        if (!controller.signal.aborted) setError('Chưa tải thêm được lộ trình. Hãy thử lại.');
        return;
      }
      setOwnedRoadmaps(current => {
        if (!current || current.page >= result.data!.page) return current;
        const entries = new Map(current.entries.map(entry => [entry.id, entry]));
        for (const entry of result.data!.entries) entries.set(entry.id, entry);
        return { ...result.data!, entries: [...entries.values()] };
      });
    } catch {
      if (!controller.signal.aborted) setError('Chưa tải thêm được lộ trình. Hãy thử lại.');
    } finally {
      loadingMoreRoadmapsRef.current = false;
      setLoadingMoreRoadmaps(false);
    }
  }

  function changeKind(value: ContextKind) {
    requestVersion.current += 1;
    setKind(value);
    setSelectedId(value === preselect?.kind ? preselectedId(preselect) : '');
    setPreview(null);
    setError('');
  }

  async function previewContext() {
    const ref = toContextRef(kind, selectedId, preselect);
    if (!ref || !actorId || disabled || selected.length >= 3) return;
    const request = ++requestVersion.current;
    setLoadingPreview(true);
    setError('');
    setPreview(null);
    try {
      const response = await personalApi<CompanionContextResolution>('/api/learning-companion/contexts/resolve', {
        method: 'POST', body: JSON.stringify({ refs: [ref] }),
      }, actorId);
      if (request !== requestVersion.current) return;
      if (!response.success && isOperatorAuthContextChanged(response)) {
        invalidateActorContext();
        return;
      }
      if (!response.success || !response.data) {
        setError('Không thể kiểm tra ngữ cảnh. Hãy thử lại hoặc chọn nguồn NexEdu khác.');
        return;
      }
      const parsed = companionContextResolutionSchema.safeParse(response.data);
      if (!parsed.success || parsed.data.contexts.length !== 1 || parsed.data.rejected.length) {
        setError(parsed.success ? rejectedMessage(parsed.data) : 'Phản hồi ngữ cảnh không hợp lệ. Hãy thử lại.');
        return;
      }
      setPreview(parsed.data.contexts[0]!);
    } catch {
      if (request === requestVersion.current) setError('Kết nối bị gián đoạn. Hãy thử lại.');
    } finally {
      if (request === requestVersion.current) setLoadingPreview(false);
    }
  }

  function usePreview() {
    if (!preview || disabled || selected.length >= 3) return;
    const next = [...selected.filter((entry) => JSON.stringify(entry.ref) !== JSON.stringify(preview.ref)), preview];
    setSelected(next);
    onChange(next);
    setPreview(null);
    setError('');
  }

  function removeContext(ref: CompanionContextRef) {
    const next = selected.filter((entry) => JSON.stringify(entry.ref) !== JSON.stringify(ref));
    setSelected(next);
    onChange(next);
    if (preview && JSON.stringify(preview.ref) === JSON.stringify(ref)) setPreview(null);
  }

  if (disabled) return null;

  if (!open && selected.length === 0) {
    return (
      <div className="flex items-center justify-between py-1">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 text-xs text-muted-foreground hover:text-foreground gap-1.5 rounded-lg border-dashed"
          disabled={!actorId || authContextChanged}
          onClick={() => {
            if (!authContextChanged) { setLoadingOptions(true); setError(''); }
            setOpen(true);
          }}
        >
          <Plus aria-hidden="true" className="size-3.5" /> Gắn ngữ cảnh NexEdu (tùy chọn)
        </Button>
      </div>
    );
  }

  return (
    <section className="space-y-3 rounded-xl border border-border/70 bg-card/70 p-3" aria-labelledby="companion-context-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 id="companion-context-title" className="text-sm font-semibold text-foreground">Ngữ cảnh NexEdu</h2>
          <p className="text-xs text-muted-foreground">Chỉ chọn sau khi xem trước. Chưa gửi nội dung tới AI.</p>
        </div>
        <Button type="button" size="sm" variant="outline" disabled={!actorId || authContextChanged} onClick={() => {
          if (!open && !authContextChanged) { setLoadingOptions(true); setError(''); }
          setOpen((value) => !value);
        }}>
          <Plus aria-hidden="true" className="size-4" />
          {open ? 'Đóng chọn ngữ cảnh' : selected.length ? 'Thêm ngữ cảnh' : 'Chọn ngữ cảnh'}
        </Button>
      </div>

      {selected.length > 0 ? (
        <ul className="space-y-2" aria-label="Ngữ cảnh đã chọn">
          {selected.map((context) => (
            <li key={JSON.stringify(context.ref)} className="flex min-w-0 items-start justify-between gap-3 rounded-lg border border-border/60 bg-background/80 p-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{context.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{context.scope}</p>
                <p className="mt-1 text-xs text-amber-800">Chỉ dùng trong NexEdu; chưa gửi tới AI.</p>
              </div>
              <Button type="button" size="icon" variant="ghost" aria-label={`Bỏ ${context.title}`} onClick={() => removeContext(context.ref)}>
                <X aria-hidden="true" className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      {authContextChanged ? <div role="alert" className="text-xs text-destructive">
        {error} <Button type="button" size="sm" variant="outline" className="ml-2" onClick={() => window.location.reload()}>Tải lại trang</Button>
      </div> : null}

      {open && !authContextChanged ? (
        <div className="space-y-3 border-t border-border/60 pt-3">
          {selected.length >= 3 ? <p role="status" className="text-xs text-muted-foreground">Đã chọn tối đa 3 ngữ cảnh. Bỏ một ngữ cảnh để chọn thêm.</p> : null}
          <label className="block space-y-1 text-xs font-medium text-foreground" htmlFor="companion-context-kind">
            <span>Loại ngữ cảnh</span>
            <select id="companion-context-kind" name="companionContextKind" value={kind} onChange={(event) => changeKind(event.target.value as ContextKind)}
              disabled={loadingOptions || loadingPreview} autoComplete="off"
              className="min-h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {(Object.keys(contextKindLabels) as ContextKind[]).map((value) => <option key={value} value={value}>{contextKindLabels[value]}</option>)}
            </select>
          </label>

          {kind === 'LESSON' ? (
            <p className="text-sm text-muted-foreground">{preselect?.kind === 'LESSON' ? 'Bài học này sẽ được kiểm tra lại theo quyền truy cập và phiên bản đã ghim.' : 'Mở chọn ngữ cảnh từ một bài học đã ghi danh.'}</p>
          ) : (
            <label className="block space-y-1 text-xs font-medium text-foreground" htmlFor="companion-context-ref">
              <span>{contextKindLabels[kind]}</span>
              <select id="companion-context-ref" name="companionContextRef" value={selectedId} onChange={(event) => { requestVersion.current += 1; setSelectedId(event.target.value); setPreview(null); setError(''); }}
                disabled={loadingOptions || loadingPreview || options.length === 0} autoComplete="off"
                className="min-h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="">Chọn từ danh sách</option>
                {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
              </select>
            </label>
          )}

          {loadingOptions ? <p role="status" aria-live="polite" className="text-xs text-muted-foreground">Đang tải danh sách…</p> : null}
          {!loadingOptions && kind !== 'LESSON' && options.length === 0 ? <p className="text-xs text-muted-foreground">Chưa có lựa chọn khả dụng.</p> : null}
          {kind === 'MY_ROADMAP' && ownedRoadmaps && ownedRoadmaps.entries.length < ownedRoadmaps.total ? (
            <Button type="button" size="sm" variant="outline" onClick={() => void loadMoreRoadmaps()} disabled={loadingMoreRoadmaps}>
              {loadingMoreRoadmaps ? 'Đang tải thêm…' : 'Tải thêm lộ trình'}
            </Button>
          ) : null}
          {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
          {preview ? (
            <div className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-3">
              <div className="flex items-start gap-2">
                <BookOpen aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-foreground">{preview.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{preview.scope}</p>
                  <p className="mt-2 text-xs text-amber-800">{preview.omittedFields.length ? `Không đưa vào xem trước: ${preview.omittedFields.join(', ')}.` : 'Ngữ cảnh chỉ hiển thị metadata công khai.'} Chưa gửi tới AI.</p>
                </div>
              </div>
              <Button type="button" size="sm" onClick={usePreview} disabled={selected.length >= 3}>Dùng ngữ cảnh</Button>
            </div>
          ) : (
            <Button type="button" size="sm" variant="outline" onClick={() => void previewContext()}
              disabled={loadingOptions || loadingPreview || !actorId || selected.length >= 3 || !canPreview}>
              {loadingPreview ? <Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /> : null}
              {loadingPreview ? 'Đang xem trước…' : 'Xem trước ngữ cảnh'}
            </Button>
          )}
        </div>
      ) : null}
    </section>
  );
}
