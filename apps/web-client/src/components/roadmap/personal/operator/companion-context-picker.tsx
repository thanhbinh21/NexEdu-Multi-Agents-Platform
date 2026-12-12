'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Check, Loader2 } from 'lucide-react';
import {
  companionContextResolutionSchema,
  searchCareerCatalog,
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
import { contextResolutionMatchesRefs, sameRef } from './companion-workspace-helpers';

type PublicContextOption = {
  ref: CompanionContextRef;
  title: string;
  label: 'ROLE_BASED' | 'SKILL_BASED' | 'ITEM';
};

export function searchPublicContextOptions(catalog: RoadmapCatalogSnapshot, search: string): PublicContextOption[] {
  const roadmapsById = new globalThis.Map(catalog.dataset.roadmaps.map((roadmap) => [roadmap.id, roadmap]));
  const itemsById = new globalThis.Map(catalog.dataset.items.map((item) => [item.id, item]));
  return searchCareerCatalog(catalog.dataset, search, 8, {
    roadmapKinds: ['ROLE_BASED', 'SKILL_BASED'],
    includeItems: true,
  }).flatMap((result): PublicContextOption[] => {
    if (result.kind === 'ITEM') {
      const item = itemsById.get(result.id);
      return item ? [{ ref: { kind: 'ITEM', id: item.id }, title: item.title, label: 'ITEM' }] : [];
    }
    const roadmap = roadmapsById.get(result.id);
    if (!roadmap || (roadmap.status !== 'PREVIEW' && roadmap.status !== 'SUPPORTED')) return [];
    return [{
      ref: roadmap.kind === 'ROLE_BASED'
        ? { kind: 'PUBLIC_ROADMAP', id: roadmap.id }
        : { kind: 'SKILL_ROADMAP', id: roadmap.id },
      title: roadmap.title,
      label: roadmap.kind,
    }];
  });
}

function privateRoadmaps(result: PersonalRoadmapListResult | null) {
  return result?.entries.filter((entry) => entry.status === 'ACTIVE') ?? [];
}

function rejectedMessage(result: CompanionContextResolution): string {
  const reason = result.rejected[0]?.reason;
  if (reason === 'SOURCE_UNAVAILABLE') return 'Nguồn NexEdu tạm thời chưa khả dụng. Hãy thử lại.';
  if (reason === 'PROVIDER_POLICY_REQUIRED') return 'Ngữ cảnh này chỉ dùng trong NexEdu; hiện chưa được gửi tới AI.';
  return 'Không thể xác minh ngữ cảnh này. Hãy chọn lại từ danh sách.';
}

export function formatContextType(ref: CompanionContextRef): string {
  switch (ref.kind) {
    case 'MY_ROADMAP': return 'My Roadmap riêng tư';
    case 'PUBLIC_ROADMAP': return 'Roadmap công khai';
    case 'SKILL_ROADMAP': return 'Skill công khai';
    case 'ITEM': return ref.roadmapId ? 'Mục học riêng tư' : 'Mục học công khai';
    case 'LESSON': return 'Bài học';
  }
}

export function formatContextScope(kind: string, scope: string): string {
  if (kind === 'MY_ROADMAP') {
    const match = scope.match(/(\d+)\s+canonical/i);
    const count = match ? match[1] : '0';
    return `Lộ trình cá nhân gồm ${count} môn học; thông tin riêng tư được bảo vệ.`;
  }
  if (scope.includes('Published NexEdu metadata')) {
    return 'Dữ liệu lộ trình chuẩn trên NexEdu.';
  }
  return 'Thông tin đã được kiểm tra.';
}

export function contextProviderDisclosure(context: Pick<ResolvedCompanionContext, 'providerDisposition' | 'learnerFacts' | 'ref' | 'scope'>): string {
  if (context.providerDisposition === 'LOCAL_ONLY') {
    if (context.ref.kind === 'MY_ROADMAP') return 'AI chỉ dùng phần lộ trình mà bạn và NexEdu cho phép.';
    return context.learnerFacts
      ? 'Nội dung riêng được giữ trong NexEdu; dữ liệu học chỉ được gửi nếu hồ sơ quyền AI của bạn cho phép.'
      : 'Chỉ dùng trong NexEdu; chưa gửi tới AI.';
  }
  return formatContextScope(context.ref.kind, context.scope);
}

export function CompanionContextPicker({
  actorId,
  disabled,
  preselect,
  defaultOpen,
  selectedContexts,
  initialCatalog,
  cachedOwned,
  onOwnedLoaded,
  onChange,
}: {
  actorId: string | null;
  disabled: boolean;
  preselect?: CompanionContextRef;
  defaultOpen?: boolean;
  selectedContexts: ResolvedCompanionContext[];
  initialCatalog?: RoadmapCatalogSnapshot | null;
  cachedOwned?: PersonalRoadmapListResult | null;
  onOwnedLoaded?: (owned: PersonalRoadmapListResult) => void;
  onChange: (resolved: ResolvedCompanionContext[]) => void;
}) {
  const open = defaultOpen ?? true;
  const [search, setSearch] = useState('');
  const [ownedSearch, setOwnedSearch] = useState('');
  const [tab, setTab] = useState<'PUBLIC' | 'OWNED'>('PUBLIC');
  const [catalog, setCatalog] = useState<RoadmapCatalogSnapshot | null>(initialCatalog ?? null);
  const [owned, setOwned] = useState<PersonalRoadmapListResult | null>(cachedOwned ?? null);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [loadingOwned, setLoadingOwned] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [authContextChanged, setAuthContextChanged] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<ResolvedCompanionContext | null>(null);
  const requestVersion = useRef(0);
  const roadmapRequest = useRef<AbortController | null>(null);
  const loadingRoadmapsRef = useRef(false);

  const options = useMemo(() => {
    if (!catalog || search.trim().length < 2) return [];
    return searchPublicContextOptions(catalog, search);
  }, [catalog, search]);
  const filteredOwned = useMemo(() => {
    const query = ownedSearch.trim().toLocaleLowerCase();
    return privateRoadmaps(owned).filter((roadmap) => !query || roadmap.title.toLocaleLowerCase().includes(query));
  }, [owned, ownedSearch]);

  useEffect(() => {
    if ((!open && !preselect) || catalog) return;
    let active = true;
    const load = async () => {
      setLoadingCatalog(true);
      try {
        const result = await getRoadmapCatalog();
        if (!active) return;
        if (!result.success || !result.data) {
          setError('Chưa tải được danh mục Roadmap. Đóng rồi mở lại để thử lại.');
          return;
        }
        setCatalog(result.data);
      } catch {
        if (active) {
          setError('Chưa tải được danh mục Roadmap. Đóng rồi mở lại để thử lại.');
        }
      } finally {
        if (active) setLoadingCatalog(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [catalog, open, preselect]);

  useEffect(() => () => {
    requestVersion.current += 1;
    roadmapRequest.current?.abort();
  }, []);

  function invalidateActorContext() {
    requestVersion.current += 1;
    roadmapRequest.current?.abort();
    setAuthContextChanged(true);
    setOwned(null);
    setLoadingOwned(false);
    setLoadingMore(false);
    loadingRoadmapsRef.current = false;
    setLoadingPreview(false);
    setPreview(null);
    setError('Tài khoản đã thay đổi. Hãy tải lại trang để tiếp tục.');
    onChange([]);
  }

  async function loadOwnedRoadmaps(page = 1) {
    if (!actorId || authContextChanged || loadingRoadmapsRef.current) return;
    if (page > 1 && (!owned || owned.entries.length >= owned.total)) return;
    loadingRoadmapsRef.current = true;
    if (page === 1) setLoadingOwned(true);
    else setLoadingMore(true);
    setError('');
    const controller = new AbortController();
    roadmapRequest.current?.abort();
    roadmapRequest.current = controller;
    try {
      const result = await personalApi<PersonalRoadmapListResult>(
        `/api/my-roadmaps?status=ACTIVE&page=${page}&pageSize=50`,
        { signal: controller.signal },
        actorId,
      );
      if (isOperatorAuthContextChanged(result)) {
        invalidateActorContext();
        return;
      }
      if (!result.success || !result.data || controller.signal.aborted) {
        if (!controller.signal.aborted) setError(page === 1
          ? 'Chưa tải được My Roadmap của bạn. Hãy thử lại.'
          : 'Chưa tải thêm được My Roadmap. Hãy thử lại.');
        return;
      }
      if (page === 1) {
        setOwned(result.data);
        onOwnedLoaded?.(result.data);
      } else setOwned((current) => {
        if (!current || current.page >= result.data!.page) return current;
        const entries = new globalThis.Map(current.entries.map((entry) => [entry.id, entry]));
        for (const entry of result.data!.entries) entries.set(entry.id, entry);
        const merged = { ...result.data!, entries: [...entries.values()] };
        onOwnedLoaded?.(merged);
        return merged;
      });
    } catch {
      if (!controller.signal.aborted) setError(page === 1
        ? 'Chưa tải được My Roadmap của bạn. Hãy thử lại.'
        : 'Chưa tải thêm được My Roadmap. Hãy thử lại.');
    } finally {
      loadingRoadmapsRef.current = false;
      setLoadingOwned(false);
      setLoadingMore(false);
    }
  }

  async function previewContext(ref: CompanionContextRef) {
    if (!actorId || disabled || authContextChanged) return;
    if (!selectedContexts.some((context) => sameRef(context.ref, ref)) && selectedContexts.length >= 5) {
      setError('Bạn có thể chọn tối đa 5 nguồn học. Hãy bỏ một nguồn trước khi thêm nguồn khác.');
      return;
    }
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
      if (!parsed.success || !contextResolutionMatchesRefs(parsed.data, [ref])) {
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
    if (!preview || disabled) return;
    const alreadySelected = selectedContexts.some((context) => sameRef(context.ref, preview.ref));
    onChange(alreadySelected
      ? selectedContexts.filter((context) => !sameRef(context.ref, preview.ref))
      : [...selectedContexts, preview]);
    setPreview(null);
    setSearch('');
  }

  if (disabled) return null;

  return (
    <section className="space-y-4" aria-labelledby="companion-context-title">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id="companion-context-title" className="text-sm font-semibold text-foreground">Thêm nguồn học ({selectedContexts.length}/5)</h2>
          <p className="mt-1 text-xs text-muted-foreground">Xem trước từng nguồn. Quyền riêng tư và phân loại nguồn luôn được giữ nguyên.</p>
        </div>
      </div>

      {authContextChanged ? <p role="alert" className="text-xs text-destructive">{error} Hãy tải lại trang.</p> : null}

      {!authContextChanged ? (
        <div className="space-y-3">
          {preselect ? (
            <div className="space-y-2 rounded-lg border border-border/60 bg-background/70 p-3">
              <p className="text-xs font-medium text-foreground">Nguồn đã mở từ liên kết</p>
              <Button type="button" size="sm" variant="outline" disabled={loadingPreview || !actorId}
                onClick={() => void previewContext(preselect)}>
                {loadingPreview ? <Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /> : null}
                Xem trước nguồn đã chọn
              </Button>
            </div>
          ) : null}

          <div role="tablist" aria-label="Loại nguồn học" className="grid grid-cols-2 rounded-xl bg-muted/70 p-1">
            <button type="button" role="tab" aria-selected={tab === 'PUBLIC'} onClick={() => setTab('PUBLIC')}
              className={`min-h-9 rounded-lg px-2 text-xs font-medium sm:px-3 sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${tab === 'PUBLIC' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}`}>
              Công khai
            </button>
            <button type="button" role="tab" aria-selected={tab === 'OWNED'} onClick={() => {
              setTab('OWNED');
              if (!owned && !loadingOwned) void loadOwnedRoadmaps();
            }}
              className={`min-h-9 rounded-lg px-2 text-xs font-medium sm:px-3 sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${tab === 'OWNED' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}`}>
              My Roadmap của tôi
            </button>
          </div>

          {tab === 'PUBLIC' ? <div className="space-y-1">
            <label htmlFor="companion-context-search" className="text-xs font-medium text-foreground">Tìm Roadmap, Skill hoặc chủ đề</label>
            <input
              id="companion-context-search"
              type="search"
              value={search}
              maxLength={120}
              onChange={(event) => {
                requestVersion.current += 1;
                setSearch(event.target.value);
                setPreview(null);
                setError('');
              }}
              placeholder="Ví dụ: Backend, React, SQL joins"
              autoComplete="off"
              className="min-h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div> : <div className="space-y-1">
            <label htmlFor="companion-owned-search" className="text-xs font-medium text-foreground">Tìm My Roadmap của bạn</label>
            <input id="companion-owned-search" type="search" value={ownedSearch} maxLength={120}
              onChange={(event) => setOwnedSearch(event.target.value)} placeholder="Tìm theo tên lộ trình" autoComplete="off"
              className="min-h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </div>}

          {tab === 'PUBLIC' && loadingCatalog ? <p role="status" aria-live="polite" className="text-xs text-muted-foreground">Đang tải danh mục Roadmap…</p> : null}
          {tab === 'PUBLIC' && !loadingCatalog && search.trim().length < 2 ? <p className="text-xs text-muted-foreground">Nhập ít nhất 2 ký tự để tìm trong danh mục công khai.</p> : null}
          {tab === 'PUBLIC' && search.trim().length >= 2 && options.length === 0 && !loadingCatalog ? (
            <p role="status" className="text-xs text-muted-foreground">Không tìm thấy nội dung công khai phù hợp.</p>
          ) : null}
          {tab === 'PUBLIC' && options.length > 0 ? (
            <ul className="max-h-56 space-y-1 overflow-y-auto" aria-label="Kết quả Roadmap, Skill và chủ đề công khai">
              {options.map((option) => {
                const isSelected = selectedContexts.some((context) => sameRef(context.ref, option.ref));
                return (
                  <li key={JSON.stringify(option.ref)}>
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      disabled={loadingPreview || !actorId || (!isSelected && selectedContexts.length >= 5)}
                      onClick={() => void previewContext(option.ref)}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-foreground">{option.title}</span>
                        <span className="block text-xs text-muted-foreground">
                          {option.label === 'ROLE_BASED' ? 'Roadmap' : option.label === 'SKILL_BASED' ? 'Skill' : 'Chủ đề'} · Công khai
                        </span>
                      </span>
                      {isSelected ? <Check aria-hidden="true" className="size-4 shrink-0 text-primary" /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}

          {tab === 'OWNED' ? (
              <div className="space-y-2 px-1 pt-2">
                {loadingOwned ? <p role="status" className="text-xs text-muted-foreground">Đang tải My Roadmap của bạn…</p> : null}
                {owned && filteredOwned.length === 0 ? <p role="status" className="text-xs text-muted-foreground">Không tìm thấy My Roadmap phù hợp.</p> : null}
                {owned && filteredOwned.length > 0 ? (
                  <ul className="max-h-48 space-y-1 overflow-y-auto" aria-label="My Roadmap riêng tư">
                    {filteredOwned.map((roadmap) => {
                      const ref: CompanionContextRef = { kind: 'MY_ROADMAP', id: roadmap.id };
                      const isSelected = selectedContexts.some((context) => sameRef(context.ref, ref));
                      return (
                        <li key={roadmap.id}>
                          <button type="button" aria-pressed={isSelected} disabled={loadingPreview || (!isSelected && selectedContexts.length >= 5)}
                            onClick={() => void previewContext(ref)}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
                            <span className="min-w-0 flex-1 truncate font-medium text-foreground">{roadmap.title}</span>
                            {isSelected ? <Check aria-hidden="true" className="size-4 shrink-0 text-primary" /> : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
                {!owned && !loadingOwned ? (
                  <Button type="button" size="sm" variant="outline" disabled={!actorId} onClick={() => void loadOwnedRoadmaps()}>
                    Tải My Roadmap của tôi
                  </Button>
                ) : null}
                {owned && owned.entries.length < owned.total ? (
                  <Button type="button" size="sm" variant="outline" disabled={loadingMore}
                    onClick={() => void loadOwnedRoadmaps(owned.page + 1)}>
                    {loadingMore ? 'Đang tải thêm…' : 'Tải thêm My Roadmap'}
                  </Button>
                ) : null}
              </div>
          ) : null}

          {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
          {preview ? (
            <div className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-3">
              <div className="flex items-start gap-2">
                <BookOpen aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-foreground">{preview.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatContextType(preview.ref)}
                  </p>
                </div>
              </div>
              <Button type="button" size="sm" onClick={usePreview}>
                {selectedContexts.some((context) => sameRef(context.ref, preview.ref)) ? 'Bỏ nguồn này' : 'Thêm nguồn'}
              </Button>
            </div>
          ) : loadingPreview ? (
            <p role="status" aria-live="polite" className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /> Đang kiểm tra ngữ cảnh…
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
