'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  Brain,
  CircleDollarSign,
  Code2,
  Cloud,
  Compass,
  Database,
  LayoutGrid,
  List,
  Monitor,
  Play,
  Search,
  Server,
  SlidersHorizontal,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { CreatorLearningPathPublicDto } from '@lms/types';
import { getMyCoursesAction } from '@/app/actions/learning';
import { CreatorLearningPathCards } from '@/components/creator-path/creator-learning-path-cards';
import { PublicState, RetryButton } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { useHydrated } from '@/hooks/use-hydrated';
import { useAppSelector } from '@/lib/redux/hooks';
import {
  DEFAULT_CREATOR_PATH_DISCOVERY_FILTERS,
  filterCreatorPaths,
  getCreatorPathEnrollmentStatus,
  getCreatorPathTopicCounts,
  getVisibleCreatorPathTopics,
  paginateCreatorPaths,
  resolveLearnerEnrollmentLookupState,
  type CreatorPathDiscoveryFilters,
  type CreatorPathDurationFilter,
  type CreatorPathEnrollmentStatus,
  type CreatorPathPriceFilter,
  type CreatorPathSort,
  type CreatorPathTopic,
  type LearnerContentEnrollmentRecord,
  type LearnerEnrollmentLookupState,
} from '@/lib/creator/creator-path-discovery';
import { SearchBar } from './SearchBar';

type ViewMode = 'grid' | 'list';
type CreatorOption = { id: string; name: string; count: number };
type ChoiceOption<T extends string> = { id: T; label: string; count: number };
const EMPTY_PATHS: CreatorLearningPathPublicDto[] = [];

const topicIcons: Record<CreatorPathTopic, LucideIcon> = {
  ALL: LayoutGrid,
  WEB: Code2,
  BACKEND: Server,
  FRONTEND: Monitor,
  DATABASE: Database,
  DEVOPS: Cloud,
  AI_DATA: Brain,
};

const featureRows = [
  { title: 'Mục tiêu rõ ràng', description: 'Biết lộ trình hướng tới kết quả nào.', Icon: Compass },
  { title: 'Các chặng gợi ý', description: 'Xem nội dung được sắp xếp theo từng bước.', Icon: BookOpen },
  { title: 'Giá minh bạch', description: 'Xem giá trọn gói trước khi chọn học.', Icon: CircleDollarSign },
];

function FilterChoice<T extends string>({
  type,
  name,
  id,
  label,
  count,
  checked,
  onChange,
}: {
  type: 'radio' | 'checkbox';
  name: string;
  id: T;
  label: string;
  count: number;
  checked: boolean;
  onChange: (id: T, checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1.5 text-sm text-foreground/80 transition-colors hover:bg-primary/5">
      <input
        type={type}
        name={name}
        checked={checked}
        onChange={(event) => onChange(id, event.currentTarget.checked)}
        className="size-4 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      />
      <span className="min-w-0 flex-1">{label}</span>
      <span className="tabular-nums text-xs text-muted-foreground">{count}</span>
    </label>
  );
}

function DiscoveryFilterPanel({
  instance,
  showTitle = true,
  creatorScoped,
  filters,
  priceOptions,
  durationOptions,
  creators,
  creatorQuery,
  showAllCreators,
  hasFilters,
  onPriceChange,
  onDurationChange,
  onCreatorToggle,
  onCreatorQueryChange,
  onShowAllCreators,
  onClear,
}: {
  instance: 'desktop' | 'mobile';
  showTitle?: boolean;
  creatorScoped: boolean;
  filters: CreatorPathDiscoveryFilters;
  priceOptions: ChoiceOption<CreatorPathPriceFilter>[];
  durationOptions: ChoiceOption<CreatorPathDurationFilter>[];
  creators: CreatorOption[];
  creatorQuery: string;
  showAllCreators: boolean;
  hasFilters: boolean;
  onPriceChange: (value: CreatorPathPriceFilter) => void;
  onDurationChange: (value: CreatorPathDurationFilter) => void;
  onCreatorToggle: (id: string, checked: boolean) => void;
  onCreatorQueryChange: (value: string) => void;
  onShowAllCreators: () => void;
  onClear: () => void;
}) {
  const normalizedQuery = creatorQuery.trim().toLocaleLowerCase('vi');
  const matchingCreators = creators.filter((creator) => creator.name.toLocaleLowerCase('vi').includes(normalizedQuery));
  const visibleCreators = showAllCreators ? matchingCreators : matchingCreators.slice(0, 5);
  const radioSuffix = instance === 'mobile' ? '-mobile' : '-desktop';

  return (
    <div className="space-y-5 rounded-2xl border border-white/80 bg-white/75 p-4 shadow-sm shadow-slate-900/[0.03] backdrop-blur-sm">
      <div className="flex items-center justify-between gap-2">
        {showTitle ? <h3 className="text-base font-bold">Bộ lọc</h3> : <span className="sr-only">Bộ lọc lộ trình</span>}
        <Button type="button" variant="ghost" size="sm" className="h-8 px-2 text-xs text-primary" disabled={!hasFilters} onClick={onClear}>
          Xóa bộ lọc
        </Button>
      </div>

      <fieldset className="min-w-0 space-y-1 border-t border-border/70 pt-4">
        <legend className="mb-2 text-sm font-semibold">Mức giá</legend>
        {priceOptions.map((option) => (
          <FilterChoice
            key={option.id}
            type="radio"
            name={'creator-path-price' + radioSuffix}
            id={option.id}
            label={option.label}
            count={option.count}
            checked={filters.price === option.id}
            onChange={(id) => onPriceChange(id)}
          />
        ))}
      </fieldset>

      <fieldset className="min-w-0 space-y-1 border-t border-border/70 pt-4">
        <legend className="mb-2 text-sm font-semibold">Thời lượng</legend>
        {durationOptions.map((option) => (
          <FilterChoice
            key={option.id}
            type="radio"
            name={'creator-path-duration' + radioSuffix}
            id={option.id}
            label={option.label}
            count={option.count}
            checked={filters.duration === option.id}
            onChange={(id) => onDurationChange(id)}
          />
        ))}
      </fieldset>

      {!creatorScoped && (
        <fieldset className="min-w-0 space-y-2 border-t border-border/70 pt-4">
          <legend className="mb-2 text-sm font-semibold">Creator</legend>
          <label className="flex min-w-0 items-center gap-2 rounded-lg border border-border/70 bg-white/80 px-2.5 py-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <input
              type="search"
              value={creatorQuery}
              onChange={(event) => onCreatorQueryChange(event.currentTarget.value)}
              placeholder="Tìm Creator..."
              aria-label="Tìm trong danh sách Creator"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
            {creatorQuery && (
              <button type="button" className="rounded p-0.5 text-muted-foreground hover:text-foreground" aria-label="Xóa tìm Creator" onClick={() => onCreatorQueryChange('')}>
                <X className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </label>
          <div className="space-y-0.5">
            {visibleCreators.map((creator) => (
              <FilterChoice
                key={creator.id}
                type="checkbox"
                name="creator-path-creators"
                id={creator.id}
                label={creator.name}
                count={creator.count}
                checked={filters.creatorIds.includes(creator.id)}
                onChange={onCreatorToggle}
              />
            ))}
            {matchingCreators.length === 0 && <p className="px-1 py-2 text-xs text-muted-foreground">Không tìm thấy Creator phù hợp.</p>}
          </div>
          {matchingCreators.length > 5 && (
            <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline" onClick={onShowAllCreators}>
              {showAllCreators ? 'Thu gọn' : 'Xem thêm'}
            </button>
          )}
        </fieldset>
      )}
    </div>
  );
}

function DiscoveryIllustration() {
  return (
    <div className="relative mx-auto flex h-52 w-full max-w-[22rem] items-center justify-center sm:h-56" aria-hidden="true">
      <div className="absolute inset-x-8 top-5 h-36 overflow-hidden rounded-t-[1.25rem] border-[5px] border-slate-800/90 bg-gradient-to-br from-blue-100 via-white to-sky-100 shadow-xl shadow-primary/15 sm:inset-x-10 sm:h-40">
        <span className="absolute left-0 top-0 h-2 w-full bg-slate-800/90" />
        <span className="absolute left-3 top-4 size-2 rounded-full bg-sky-400" />
        <span className="absolute left-7 top-4 size-2 rounded-full bg-blue-300" />
        <div className="absolute left-4 top-10 grid size-10 place-items-center rounded-xl bg-primary text-white shadow-md shadow-primary/25">
          <Code2 className="size-5" />
        </div>
        <span className="absolute left-[4.25rem] top-11 h-2.5 w-20 rounded-full bg-primary/25" />
        <span className="absolute left-[4.25rem] top-[3.5rem] h-2.5 w-28 rounded-full bg-sky-300/70" />
        <span className="absolute left-[4.25rem] top-[4.25rem] h-2.5 w-16 rounded-full bg-blue-200" />
        <span className="absolute bottom-4 left-1/2 grid size-10 -translate-x-1/2 place-items-center rounded-full bg-white text-primary shadow-lg ring-1 ring-primary/10">
          <Play className="ml-0.5 size-4 fill-current" />
        </span>
        <span className="absolute bottom-4 right-4 grid size-9 place-items-center rounded-xl bg-white/90 text-primary shadow-md">
          <BarChart3 className="size-4" />
        </span>
      </div>
      <span className="absolute inset-x-5 top-[9rem] h-3 rounded-b-2xl bg-gradient-to-b from-slate-300 to-slate-100 shadow-md sm:top-[9.5rem]" />
      <span className="absolute right-2 top-2 grid size-11 place-items-center rounded-xl border border-white bg-white/90 text-primary shadow-lg shadow-primary/10 sm:right-4">
        <BarChart3 className="size-5" />
      </span>
      <span className="absolute bottom-3 left-1 grid size-10 place-items-center rounded-xl border border-white bg-white/90 text-primary shadow-lg shadow-primary/10 sm:left-3">
        <BookOpen className="size-5" />
      </span>
    </div>
  );
}

function getCreatorOptions(paths: CreatorLearningPathPublicDto[]): CreatorOption[] {
  const creators = new Map<string, CreatorOption>();
  for (const path of paths) {
    const current = creators.get(path.creatorId);
    if (current) current.count += 1;
    else creators.set(path.creatorId, { id: path.creatorId, name: path.creatorName?.trim() || 'Creator NexEdu', count: 1 });
  }
  return [...creators.values()].sort((left, right) => left.name.localeCompare(right.name, 'vi'));
}

export function DiscoveryLayout({ paths, creatorScoped = false }: { paths: CreatorLearningPathPublicDto[] | null; creatorScoped?: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const routeQuery = searchParams.toString();
  const searchQuery = searchParams.get('q')?.trim() ?? '';
  const [filters, setFilters] = useState<CreatorPathDiscoveryFilters>(() => ({ ...DEFAULT_CREATOR_PATH_DISCOVERY_FILTERS }));
  const [creatorQuery, setCreatorQuery] = useState('');
  const [showAllCreators, setShowAllCreators] = useState(false);
  const [paginationState, setPaginationState] = useState(() => ({ page: 1, routeQuery, paths }));
  const page = paginationState.routeQuery === routeQuery && paginationState.paths === paths ? paginationState.page : 1;
  const setPage = (nextPage: number) => setPaginationState({ page: nextPage, routeQuery, paths });
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const hydrated = useHydrated();
  const isAuthenticated = useAppSelector((state) => Boolean(state.auth?.isAuthenticated));
  const authLoading = useAppSelector((state) => Boolean(state.auth?.isLoading));
  const userId = useAppSelector((state) => state.auth?.user?.id ?? null);
  const authGeneration = useAppSelector((state) => state.auth?.authGeneration ?? 0);
  const [enrollmentCache, setEnrollmentCache] = useState<{
    userId: string;
    authGeneration: number;
    state: LearnerEnrollmentLookupState;
  } | null>(null);
  const availablePaths = paths ?? EMPTY_PATHS;

  useEffect(() => {
    if (!hydrated || authLoading || !isAuthenticated || !userId || paths === null) return;

    let cancelled = false;
    const expectedUserId = userId;
    const expectedGeneration = authGeneration;

    void getMyCoursesAction(expectedUserId)
      .then((response) => {
        if (cancelled) return;
        if (!response.success || !Array.isArray(response.data)) {
          setEnrollmentCache({
            userId: expectedUserId,
            authGeneration: expectedGeneration,
            state: { status: 'error' },
          });
          return;
        }
        const byContentId = new Map<string, LearnerContentEnrollmentRecord>();
        for (const item of response.data) {
          if (!item || typeof item.id !== 'string' || !item.id.trim()) continue;
          const existing = byContentId.get(item.id);
          if (!existing || item.accessStatus === 'ACTIVE') {
            byContentId.set(item.id, {
              id: item.id,
              accessStatus: item.accessStatus,
              courseVersionId: item.courseVersionId,
            });
          }
        }
        setEnrollmentCache({
          userId: expectedUserId,
          authGeneration: expectedGeneration,
          state: { status: 'ready', enrollmentsByContentId: byContentId },
        });
      })
      .catch(() => {
        if (cancelled) return;
        setEnrollmentCache({
          userId: expectedUserId,
          authGeneration: expectedGeneration,
          state: { status: 'error' },
        });
      });

    return () => {
      cancelled = true;
    };
  }, [authGeneration, authLoading, hydrated, isAuthenticated, paths, userId]);

  const learnerState: LearnerEnrollmentLookupState = useMemo(
    () => resolveLearnerEnrollmentLookupState({
      hydrated,
      authLoading,
      isAuthenticated,
      userId,
      authGeneration,
      cache: enrollmentCache,
    }),
    [authGeneration, authLoading, enrollmentCache, hydrated, isAuthenticated, userId],
  );

  const topicCounts = useMemo(() => getCreatorPathTopicCounts(availablePaths), [availablePaths]);
  const visibleTopics = useMemo(
    () => getVisibleCreatorPathTopics(topicCounts, filters.topic),
    [filters.topic, topicCounts],
  );
  const filteredPaths = useMemo(() => filterCreatorPaths(availablePaths, filters), [availablePaths, filters]);
  const pagination = useMemo(() => paginateCreatorPaths(filteredPaths, page), [filteredPaths, page]);
  const enrollmentStatuses = useMemo(() => {
    const map = new Map<string, CreatorPathEnrollmentStatus>();
    if (learnerState.status === 'guest' || learnerState.status === 'loading') return map;
    for (const item of pagination.items) {
      const status = getCreatorPathEnrollmentStatus(item, learnerState);
      if (status) map.set(item.id, status);
    }
    return map;
  }, [learnerState, pagination.items]);
  const priceFacetPaths = useMemo(
    () => filterCreatorPaths(availablePaths, { ...filters, price: 'ALL' }),
    [availablePaths, filters],
  );
  const durationFacetPaths = useMemo(
    () => filterCreatorPaths(availablePaths, { ...filters, duration: 'ALL' }),
    [availablePaths, filters],
  );
  const creatorFacetPaths = useMemo(
    () => filterCreatorPaths(availablePaths, { ...filters, creatorIds: [] }),
    [availablePaths, filters],
  );
  const creatorOptions = useMemo(() => getCreatorOptions(creatorFacetPaths), [creatorFacetPaths]);
  const priceOptions: ChoiceOption<CreatorPathPriceFilter>[] = [
    { id: 'ALL', label: 'Tất cả', count: priceFacetPaths.length },
    { id: 'FREE', label: 'Miễn phí', count: priceFacetPaths.filter((path) => filterCreatorPaths([path], { ...filters, price: 'FREE' }).length > 0).length },
    { id: 'PAID', label: 'Có phí', count: priceFacetPaths.filter((path) => filterCreatorPaths([path], { ...filters, price: 'PAID' }).length > 0).length },
  ];
  const durationOptions: ChoiceOption<CreatorPathDurationFilter>[] = [
    { id: 'ALL', label: 'Tất cả', count: durationFacetPaths.length },
    { id: 'UNDER_1_HOUR', label: 'Dưới 1 giờ', count: durationFacetPaths.filter((path) => filterCreatorPaths([path], { ...filters, duration: 'UNDER_1_HOUR' }).length > 0).length },
    { id: 'ONE_TO_THREE_HOURS', label: '1–3 giờ', count: durationFacetPaths.filter((path) => filterCreatorPaths([path], { ...filters, duration: 'ONE_TO_THREE_HOURS' }).length > 0).length },
    { id: 'OVER_3_HOURS', label: 'Trên 3 giờ', count: durationFacetPaths.filter((path) => filterCreatorPaths([path], { ...filters, duration: 'OVER_3_HOURS' }).length > 0).length },
  ];
  const hasFilters = filters.topic !== 'ALL' || filters.price !== 'ALL' || filters.duration !== 'ALL'
    || filters.creatorIds.length > 0 || filters.sort !== 'NEWEST';

  const updateFilters = (next: Partial<CreatorPathDiscoveryFilters>) => {
    setFilters((current) => ({ ...current, ...next }));
    setPage(1);
  };
  const clearFilters = () => {
    setFilters({ ...DEFAULT_CREATOR_PATH_DISCOVERY_FILTERS });
    setCreatorQuery('');
    setShowAllCreators(false);
    setPage(1);
  };
  const clearSearch = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('q');
    params.delete('page');
    const queryString = params.toString();
    router.push(queryString ? '/creator-paths?' + queryString : '/creator-paths');
  };
  const toggleCreator = (id: string, checked: boolean) => {
    updateFilters({ creatorIds: checked ? [...filters.creatorIds, id] : filters.creatorIds.filter((creatorId) => creatorId !== id) });
  };
  const clearPanelProps = {
    creatorScoped,
    filters,
    priceOptions,
    durationOptions,
    creators: creatorOptions,
    creatorQuery,
    showAllCreators,
    hasFilters,
    onPriceChange: (price: CreatorPathPriceFilter) => updateFilters({ price }),
    onDurationChange: (duration: CreatorPathDurationFilter) => updateFilters({ duration }),
    onCreatorToggle: toggleCreator,
    onCreatorQueryChange: setCreatorQuery,
    onShowAllCreators: () => setShowAllCreators((current) => !current),
    onClear: clearFilters,
  };

  return (
    <div className="space-y-6 md:space-y-8">
      <section className="relative isolate grid grid-cols-1 items-center gap-x-6 gap-y-4 overflow-hidden rounded-3xl border border-white/80 bg-gradient-to-br from-white/85 via-blue-50/75 to-sky-100/55 p-5 shadow-sm shadow-primary/5 sm:p-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(15rem,0.85fr)] xl:grid-cols-[minmax(0,1.15fr)_minmax(14rem,0.75fr)_minmax(16rem,0.85fr)]">
        <div className="relative z-10 min-w-0 space-y-4 lg:row-span-2 xl:row-span-1">
          <div className="space-y-2">
            <h1 className="text-3xl font-extrabold leading-[1.12] tracking-tight text-foreground sm:text-4xl lg:text-[2.75rem]">
              Chọn mục tiêu. <span className="text-primary">Học cùng Creator.</span>
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Khám phá lộ trình do Creator biên soạn, xem từng chặng, nội dung và giá trước khi bắt đầu.
            </p>
          </div>
          <SearchBar />
        </div>

        <div className="hidden lg:block">
          <DiscoveryIllustration />
        </div>

        <div className="hidden gap-2.5 md:grid md:grid-cols-3 lg:col-span-2 xl:col-span-1 xl:grid-cols-1">
          {featureRows.map(({ title, description, Icon }) => (
            <div key={title} className="flex items-center gap-3 rounded-xl border border-white/90 bg-white/80 px-3.5 py-3 shadow-sm shadow-slate-900/[0.025]">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <Icon className="size-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold leading-5">{title}</h2>
                <p className="mt-0.5 text-xs leading-4 text-muted-foreground">{description}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="creator-path-topics-title" className="space-y-3">
        <h2 id="creator-path-topics-title" className="text-lg font-bold tracking-tight sm:text-xl">Khám phá theo chủ đề</h2>
        <div className="flex flex-wrap gap-2">
          {visibleTopics.map((topic) => {
            const Icon = topicIcons[topic.id];
            const count = topicCounts[topic.id];
            const selected = filters.topic === topic.id;
            return (
              <button
                key={topic.id}
                type="button"
                aria-pressed={selected}
                onClick={() => updateFilters({ topic: topic.id })}
                className={'inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-2 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:gap-2.5 sm:px-3.5 ' + (selected ? 'border-primary/60 bg-primary/10 text-primary shadow-sm' : 'border-white/90 bg-white/80 text-foreground hover:border-primary/30 hover:bg-white')}
              >
                <Icon className="size-4.5 shrink-0" aria-hidden="true" />
                <span className="text-sm font-semibold whitespace-nowrap">{topic.label}</span>
                <span className={'rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ' + (selected ? 'bg-primary/15 text-blue-800' : 'bg-slate-100 text-slate-700')}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section id="creator-path-catalog" aria-labelledby="creator-path-catalog-title" className="scroll-mt-24 space-y-4">
        {paths !== null && paths.length > 0 && (
          <details className="rounded-2xl border border-white/80 bg-white/75 p-3 shadow-sm lg:hidden">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-2 py-1 font-semibold [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-2"><SlidersHorizontal className="size-4 text-primary" aria-hidden="true" />Bộ lọc</span>
              <span className="text-xs font-medium text-muted-foreground">Giá, thời lượng{creatorScoped ? '' : ' và Creator'}</span>
            </summary>
            <div className="pt-3">
              <DiscoveryFilterPanel instance="mobile" showTitle={false} {...clearPanelProps} />
            </div>
          </details>
        )}

        <div className={paths !== null && paths.length > 0 ? 'grid items-start gap-6 lg:grid-cols-[224px_minmax(0,1fr)]' : 'grid items-start gap-6'}>
          {paths !== null && paths.length > 0 && (
            <aside className="sticky top-24 hidden lg:block" aria-label="Bộ lọc lộ trình">
              <DiscoveryFilterPanel instance="desktop" {...clearPanelProps} />
            </aside>
          )}

          <div className="min-w-0 space-y-4">
            <div className="flex flex-col gap-3 border-b border-border/70 pb-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <h2 id="creator-path-catalog-title" className="text-xl font-bold tracking-tight sm:text-2xl">
                  {creatorScoped ? 'Lộ trình của Creator này' : 'Lộ trình dành cho mục tiêu của bạn'}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground" role="status" aria-live="polite">
                  {paths === null ? 'Tìm lộ trình được Creator biên soạn.' : filteredPaths.length + ' lộ trình phù hợp'}
                </p>
              </div>

              {paths !== null && paths.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="creator-path-sort" className="text-xs font-semibold text-muted-foreground">Sắp xếp</label>
                  <div className="w-44 shrink-0">
                    <Select
                      id="creator-path-sort"
                      aria-label="Sắp xếp lộ trình"
                      value={filters.sort}
                      onChange={(event) => updateFilters({ sort: event.target.value as CreatorPathSort })}
                      options={[
                        { value: 'NEWEST', label: 'Mới nhất' },
                        { value: 'OLDEST', label: 'Cũ nhất' },
                        { value: 'PRICE_ASC', label: 'Giá thấp đến cao' },
                        { value: 'PRICE_DESC', label: 'Giá cao đến thấp' },
                      ]}
                      className="h-10 rounded-xl border-white/80 bg-white/85"
                    />
                  </div>
                  <div role="group" aria-label="Kiểu hiển thị lộ trình" className="inline-flex h-10 items-center rounded-xl border border-white/80 bg-white/85 p-1 shadow-xs">
                    <Button
                      type="button"
                      variant={viewMode === 'grid' ? 'default' : 'ghost'}
                      size="icon-sm"
                      aria-label="Hiển thị dạng lưới"
                      aria-pressed={viewMode === 'grid'}
                      onClick={() => setViewMode('grid')}
                    >
                      <LayoutGrid className="size-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant={viewMode === 'list' ? 'default' : 'ghost'}
                      size="icon-sm"
                      aria-label="Hiển thị dạng danh sách"
                      aria-pressed={viewMode === 'list'}
                      onClick={() => setViewMode('list')}
                    >
                      <List className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {paths === null ? (
              <PublicState
                variant="error"
                title="Chưa tải được lộ trình Creator"
                description="Vui lòng thử lại để xem các lộ trình đã xuất bản."
                action={<RetryButton onClick={() => router.refresh()} label="Thử tải lại" />}
              />
            ) : paths.length === 0 ? (
              <PublicState
                title={searchQuery ? 'Không tìm thấy lộ trình' : 'Lộ trình mới đang được chuẩn bị'}
                description={searchQuery ? 'Thử từ khóa khác hoặc xóa từ khóa tìm kiếm để xem thêm lộ trình.' : 'Creator đang biên soạn các hành trình học mới. Hãy thử tìm theo chủ đề khác.'}
                action={searchQuery ? <Button type="button" variant="outline" onClick={clearSearch}>Xóa từ khóa tìm kiếm</Button> : undefined}
                icon={BookOpen}
              />
            ) : filteredPaths.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-white/55 px-6 py-12 text-center">
                <h3 className="text-lg font-semibold">Chưa có lộ trình phù hợp</h3>
                <p className="mt-2 text-sm text-muted-foreground">Thử đổi chủ đề hoặc xóa bộ lọc để xem thêm lộ trình.</p>
                <Button className="mt-4" variant="outline" onClick={clearFilters}>Xóa bộ lọc</Button>
              </div>
            ) : (
              <>
                <div className={viewMode === 'grid' ? 'grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3' : 'flex min-w-0 flex-col gap-3'}>
                  <CreatorLearningPathCards
                    paths={pagination.items}
                    headingLevel={3}
                    viewMode={viewMode}
                    enrollmentStatuses={enrollmentStatuses}
                  />
                </div>
                {pagination.totalPages > 1 && (
                  <nav aria-label="Phân trang lộ trình" className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
                    <Button type="button" variant="outline" size="icon-sm" aria-label="Trang trước" disabled={pagination.page === 1} onClick={() => setPage(pagination.page - 1)}>
                      <ArrowLeft className="size-4" aria-hidden="true" />
                    </Button>
                    {Array.from({ length: pagination.totalPages }, (_, index) => index + 1).map((pageNumber) => (
                      <Button
                        key={pageNumber}
                        type="button"
                        variant={pagination.page === pageNumber ? 'default' : 'outline'}
                        size="icon-sm"
                        aria-label={'Trang ' + pageNumber}
                        aria-current={pagination.page === pageNumber ? 'page' : undefined}
                        onClick={() => setPage(pageNumber)}
                      >
                        {pageNumber}
                      </Button>
                    ))}
                    <Button type="button" variant="outline" size="icon-sm" aria-label="Trang tiếp theo" disabled={pagination.page === pagination.totalPages} onClick={() => setPage(pagination.page + 1)}>
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Button>
                  </nav>
                )}
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
