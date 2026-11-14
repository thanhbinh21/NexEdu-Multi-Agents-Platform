'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Check, ChevronDown, Loader2 } from 'lucide-react';
import Link from 'next/link';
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

type PublicRoadmapRef = Extract<CompanionContextRef, { kind: 'PUBLIC_ROADMAP' | 'SKILL_ROADMAP' }>;
type PublicRoadmapOption = {
  ref: PublicRoadmapRef;
  title: string;
  kind: 'ROLE_BASED' | 'SKILL_BASED';
  status: 'PREVIEW' | 'SUPPORTED';
};

function sameRef(a: CompanionContextRef, b: CompanionContextRef): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function findPublicRoadmap(catalog: RoadmapCatalogSnapshot | null, ref: CompanionContextRef | undefined) {
  if (!catalog || !ref) return undefined;
  if (ref.kind === 'PUBLIC_ROADMAP' || ref.kind === 'SKILL_ROADMAP') {
    return catalog.dataset.roadmaps.find((roadmap) => roadmap.id === ref.id);
  }
  if (ref.kind === 'ITEM') {
    return catalog.dataset.roadmaps.find((roadmap) =>
      roadmap.placements.some((placement) => placement.itemId === ref.id));
  }
  return undefined;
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

const OMITTED_FIELD_VIETNAMESE: Record<string, string> = {
  'private placements': 'mục riêng tư',
  'external URLs': 'liên kết ngoài',
  notes: 'ghi chú cá nhân',
  URLs: 'địa chỉ web',
  progress: 'tiến độ học',
  'enrollment details': 'thông tin ghi danh',
  'lesson content': 'nội dung bài giảng chi tiết',
  transcript: 'bản ghi âm/lời thoại',
};

function formatOmittedFields(fields: string[]): string {
  if (!fields.length) return 'Chỉ hiển thị thông tin đã kiểm tra.';
  const localized = fields.map(f => OMITTED_FIELD_VIETNAMESE[f] ?? f);
  return `Không đưa vào ngữ cảnh: ${localized.join(', ')}.`;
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

export function CompanionContextPicker({
  actorId,
  disabled,
  preselect,
  defaultOpen,
  selectedContext,
  initialCatalog,
  onChange,
}: {
  actorId: string | null;
  disabled: boolean;
  preselect?: CompanionContextRef;
  defaultOpen?: boolean;
  selectedContext: ResolvedCompanionContext | null;
  initialCatalog?: RoadmapCatalogSnapshot | null;
  onChange: (resolved: ResolvedCompanionContext | null) => void;
}) {
  const [open, setOpen] = useState(defaultOpen ?? false);
  const [search, setSearch] = useState('');
  const [catalog, setCatalog] = useState<RoadmapCatalogSnapshot | null>(initialCatalog ?? null);
  const [owned, setOwned] = useState<PersonalRoadmapListResult | null>(null);
  const [ownedOpen, setOwnedOpen] = useState(false);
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
    const roadmapsById = new globalThis.Map(catalog.dataset.roadmaps.map((roadmap) => [roadmap.id, roadmap]));
    return searchCareerCatalog(catalog.dataset, search, 8, {
      roadmapKinds: ['ROLE_BASED', 'SKILL_BASED'],
      includeItems: false,
    }).flatMap((result): PublicRoadmapOption[] => {
      const roadmap = roadmapsById.get(result.id);
      if (!roadmap || (roadmap.status !== 'PREVIEW' && roadmap.status !== 'SUPPORTED')) return [];
      return [{
        ref: roadmap.kind === 'ROLE_BASED'
          ? { kind: 'PUBLIC_ROADMAP', id: roadmap.id }
          : { kind: 'SKILL_ROADMAP', id: roadmap.id },
        title: roadmap.title,
        kind: roadmap.kind,
        status: roadmap.status,
      }];
    });
  }, [catalog, search]);
  const selectedPublicRoadmap = findPublicRoadmap(catalog, selectedContext?.ref);
  const previewPublicRoadmap = findPublicRoadmap(catalog, preview?.ref);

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
    onChange(null);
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
      if (page === 1) setOwned(result.data);
      else setOwned((current) => {
        if (!current || current.page >= result.data!.page) return current;
        const entries = new globalThis.Map(current.entries.map((entry) => [entry.id, entry]));
        for (const entry of result.data!.entries) entries.set(entry.id, entry);
        return { ...result.data!, entries: [...entries.values()] };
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
    if (!preview || disabled) return;
    onChange(preview);
    setPreview(null);
    setSearch('');
    setOpen(false);
  }

  if (disabled) return null;

  return (
    <section className="space-y-3 rounded-xl border border-border/70 bg-card/70 p-3" aria-labelledby="companion-context-title">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id="companion-context-title" className="text-sm font-semibold text-foreground">Chọn Roadmap hoặc Skill để hỏi</h2>
          <p className="mt-1 text-xs text-muted-foreground">Xem trước nguồn trước khi chọn. Nội dung nguồn chưa được gửi tới AI.</p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen((value) => !value)}>
          {open ? 'Đóng danh sách' : 'Mở danh sách'}
        </Button>
      </div>

      {authContextChanged ? <p role="alert" className="text-xs text-destructive">{error} Hãy tải lại trang.</p> : null}

      {selectedPublicRoadmap ? (
        <Link className="inline-flex min-h-9 items-center text-xs font-medium text-primary underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          href={`/roadmaps/${encodeURIComponent(selectedPublicRoadmap.slug)}`}>
          Mở Roadmap hoặc Skill đã chọn
        </Link>
      ) : null}

      {open && !authContextChanged ? (
        <div className="space-y-3 border-t border-border/60 pt-3">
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

          <div className="space-y-1">
            <label htmlFor="companion-context-search" className="text-xs font-medium text-foreground">Tìm Roadmap hoặc Skill</label>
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
              placeholder="Ví dụ: Backend, React, SQL"
              autoComplete="off"
              className="min-h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          {loadingCatalog ? <p role="status" aria-live="polite" className="text-xs text-muted-foreground">Đang tải danh mục Roadmap…</p> : null}
          {!loadingCatalog && search.trim().length < 2 ? <p className="text-xs text-muted-foreground">Nhập ít nhất 2 ký tự để tìm trong danh mục công khai.</p> : null}
          {search.trim().length >= 2 && options.length === 0 && !loadingCatalog ? (
            <p role="status" className="text-xs text-muted-foreground">Không tìm thấy Roadmap hoặc Skill phù hợp.</p>
          ) : null}
          {options.length > 0 ? (
            <ul className="max-h-56 space-y-1 overflow-y-auto" aria-label="Kết quả Roadmap và Skill công khai">
              {options.map((option) => {
                const isSelected = !!selectedContext && sameRef(selectedContext.ref, option.ref);
                return (
                  <li key={JSON.stringify(option.ref)}>
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      disabled={loadingPreview || !actorId}
                      onClick={() => void previewContext(option.ref)}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-foreground">{option.title}</span>
                        <span className="block text-xs text-muted-foreground">
                          {option.kind === 'ROLE_BASED' ? 'Roadmap' : 'Skill'} · {option.status === 'PREVIEW' ? 'Bản xem trước' : 'Được hỗ trợ'} · Công khai
                        </span>
                      </span>
                      {isSelected ? <Check aria-hidden="true" className="size-4 shrink-0 text-primary" /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}

          <div className="border-t border-border/60 pt-2">
            <button
              type="button"
              aria-expanded={ownedOpen}
              className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-sm font-medium text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => {
                const next = !ownedOpen;
                setOwnedOpen(next);
                if (next && !owned) void loadOwnedRoadmaps();
              }}
            >
              <span>My Roadmap của tôi · Riêng tư</span>
              <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${ownedOpen ? 'rotate-180' : ''}`} />
            </button>
            {ownedOpen ? (
              <div className="space-y-2 px-1 pt-2">
                {loadingOwned ? <p role="status" className="text-xs text-muted-foreground">Đang tải My Roadmap của bạn…</p> : null}
                {owned && privateRoadmaps(owned).length === 0 ? <p role="status" className="text-xs text-muted-foreground">Chưa có My Roadmap đang hoạt động.</p> : null}
                {owned && privateRoadmaps(owned).length > 0 ? (
                  <ul className="max-h-48 space-y-1 overflow-y-auto" aria-label="My Roadmap riêng tư">
                    {privateRoadmaps(owned).map((roadmap) => {
                      const ref: CompanionContextRef = { kind: 'MY_ROADMAP', id: roadmap.id };
                      const isSelected = !!selectedContext && sameRef(selectedContext.ref, ref);
                      return (
                        <li key={roadmap.id}>
                          <button type="button" aria-pressed={isSelected} disabled={loadingPreview}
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
          </div>

          {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
          {preview ? (
            <div className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-3">
              <div className="flex items-start gap-2">
                <BookOpen aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-foreground">{preview.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {preview.ref.kind === 'MY_ROADMAP' ? 'My Roadmap · Riêng tư' : preview.ref.kind === 'SKILL_ROADMAP' ? 'Skill · Công khai' : preview.ref.kind === 'PUBLIC_ROADMAP' ? 'Roadmap · Công khai' : preview.ref.kind === 'LESSON' ? 'Bài học · Theo quyền ghi danh' : 'Mục học · Công khai'} · {formatContextScope(preview.ref.kind, preview.scope)}
                  </p>
                  <p className="mt-2 text-xs text-amber-800 dark:text-amber-300">
                    {formatOmittedFields(preview.omittedFields)} Nội dung nguồn chưa được gửi tới AI.
                  </p>
                </div>
              </div>
              {previewPublicRoadmap ? (
                <Link className="inline-flex min-h-9 items-center text-xs font-medium text-primary underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  href={`/roadmaps/${encodeURIComponent(previewPublicRoadmap.slug)}`}>
                  Mở Roadmap hoặc Skill này
                </Link>
              ) : null}
              <Button type="button" size="sm" onClick={usePreview}>Dùng lựa chọn này</Button>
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
