'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BookOpen, CheckCircle2, Clock3, Filter, MessageCircle, RefreshCw, Search } from 'lucide-react';
import type { CreatorQaInboxDto, CreatorQaInboxQuestionDto } from '@lms/types';
import { getCreatorQaInboxAction, type CreatorInboxStatus, type CreatorInboxSort, type CreatorModerationFilter } from '@/app/actions/qa';
import { QaConversationDetail } from '@/components/creator-content/qa-conversation-detail';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { QaContextFilters } from '@/components/creator-content/qa-context-filters';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { scheduleTask } from '@/lib/schedule-task';
import { cn } from '@/lib/utils';
import { formatQaResponseTime } from '@/lib/creator/qa-inbox-state';

const stateLabels = { PENDING: 'Cần xử lý', FOLLOW_UP: 'Hỏi tiếp', ANSWERED: 'Đã phản hồi', RESOLVED: 'Đã giải quyết', CLOSED: 'Đã đóng' };
const statuses: CreatorInboxStatus[] = ['all', 'unanswered', 'pending', 'follow_up', 'answered', 'resolved', 'closed'];
const sorts: CreatorInboxSort[] = ['activity', 'newest', 'oldest'];
const moderations: CreatorModerationFilter[] = ['all', 'locked', 'hidden'];
function filterValue<T extends string>(value: string | null, values: T[], fallback: T): T { return values.find((item) => item === value) ?? fallback; }

export default function CreatorQaInboxPage() {
  return <Suspense fallback={<QaInboxSkeleton />}><CreatorQaInbox /></Suspense>;
}

function QaInboxSkeleton() {
  return <div className="flex flex-col gap-5" role="status" aria-label="Đang tải hộp thư hỏi đáp"><Skeleton className="h-16" /><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((key) => <Skeleton key={key} className="h-24" />)}</div><Skeleton className="h-[60dvh]" /></div>;
}

function CreatorQaInbox() {
  const params = useSearchParams();
  const [courseId, setCourseId] = useState(() => params.get('courseId') || '');
  const [status, setStatus] = useState<CreatorInboxStatus>(() => filterValue(params.get('status'), statuses, 'all'));
  const [query, setQuery] = useState(() => params.get('q') || '');
  const [search, setSearch] = useState(query);
  const [date, setDate] = useState(() => params.get('date') || '');
  const [dateKind, setDateKind] = useState<'day' | 'month' | 'year'>(() => params.get('date')?.length === 4 ? 'year' : params.get('date')?.length === 7 ? 'month' : 'day');
  const [sort, setSort] = useState<CreatorInboxSort>(() => filterValue(params.get('sort'), sorts, 'activity'));
  const [unread, setUnread] = useState(() => params.get('unread') === 'true');
  const [moderation, setModeration] = useState<CreatorModerationFilter>(() => filterValue(params.get('moderation'), moderations, 'all'));
  const [context, setContext] = useState(() => ({ creatorPathId: params.get('creatorPathId') || '', courseVersionId: params.get('courseVersionId') || '', lessonId: params.get('lessonId') || '' }));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(() => params.get('questionId') || '');
  const [showMobileDetail, setShowMobileDetail] = useState(Boolean(selectedId));
  const [data, setData] = useState<CreatorQaInboxDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const requestSequence = useRef(0);
  const selectedIdRef = useRef(selectedId);
  useEffect(() => { selectedIdRef.current = selectedId; }, [selectedId]);

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(query.trim()); setPage(1); }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const loadInbox = useCallback(async () => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError(false);
    try {
      const response = await getCreatorQaInboxAction({ ...context, courseId: courseId || undefined, status, q: search || undefined, date: date || undefined, sort, unread: unread || undefined, moderation, page, questionId: selectedIdRef.current || undefined });
      if (sequence !== requestSequence.current) return;
      if (!response.success || !response.data) { setError(true); return; }
      setData(response.data);
      if (!selectedIdRef.current && response.data.questions.length && window.matchMedia('(min-width: 768px)').matches) setSelectedId(response.data.questions[0].id);
    } catch { if (sequence === requestSequence.current) setError(true); }
    finally { if (sequence === requestSequence.current) setLoading(false); }
  }, [context, courseId, status, search, date, sort, unread, moderation, page]);

  useEffect(() => scheduleTask(() => void loadInbox()), [loadInbox, revision]);
  useEffect(() => {
    const next = new URLSearchParams();
    Object.entries({ ...context, courseId, status: status === 'all' ? '' : status, q: search, date, sort: sort === 'activity' ? '' : sort, unread: unread ? 'true' : '', moderation: moderation === 'all' ? '' : moderation, questionId: selectedId }).forEach(([key, value]) => { if (value) next.set(key, value); });
    window.history.replaceState(null, '', `${window.location.pathname}${next.size ? `?${next}` : ''}`);
  }, [context, courseId, status, search, date, sort, unread, moderation, selectedId]);

  function chooseStatus(value: string) { setStatus(filterValue(value, statuses, 'all')); setPage(1); }
  function clearFilters() { setContext({ creatorPathId: '', courseVersionId: '', lessonId: '' }); setCourseId(''); setQuery(''); setSearch(''); setDate(''); setUnread(false); setModeration('all'); setSort('activity'); chooseStatus('all'); }
  const filtered = Boolean(context.creatorPathId || context.courseVersionId || context.lessonId || courseId || search || date || unread || moderation !== 'all' || status !== 'all');
  const selectedSummary = data?.questions.find((question) => question.id === selectedId) ?? (data?.pinnedQuestion?.id === selectedId ? data.pinnedQuestion : null);
  const statistics = data?.statistics;
  const metrics = [
    { label: 'Tổng câu hỏi', value: statistics?.total, Icon: MessageCircle, status: 'all' },
    { label: 'Cần phản hồi', value: statistics?.needsReply, Icon: Clock3, status: 'unanswered' },
    { label: 'Đã giải quyết', value: statistics?.resolved, Icon: CheckCircle2, status: 'resolved' },
    { label: 'Phản hồi trung bình', value: statistics ? formatQaResponseTime(statistics.averageResponseSeconds) : undefined, Icon: Clock3, status: undefined },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-3 md:h-[calc(100dvh-6rem)] md:min-h-0">
      <PageHeader className="py-0 md:py-0" title="Hỏi & Đáp" eyebrow="Creator Studio" description="Quản lý câu hỏi và hỗ trợ học viên trong các khóa học." variant="workspace" actions={<Button asChild variant="outline" className="gap-2"><Link href="/creator/studio/qa/faqs"><BookOpen className="size-4" />Kho FAQ</Link></Button>} />
      <div className="grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Thống kê hỏi đáp">
        {metrics.map(({ label, value, Icon, status: metricStatus }) => {
          const content = <><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5" aria-hidden="true" /></span><span className="min-w-0 text-left"><span className="block text-xs text-muted-foreground">{label}</span><span className="mt-1 block text-xl font-bold tabular-nums text-foreground sm:text-2xl">{value === undefined ? '—' : value}</span></span></>;
          const classes = 'glass-panel flex min-w-0 items-center gap-3 rounded-2xl border border-white/80 p-3 sm:p-4';
          return metricStatus ? <button key={label} type="button" className={cn(classes, 'transition-colors hover:bg-background/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary')} onClick={() => chooseStatus(metricStatus)}>{content}</button>
            : <div key={label} className={classes} title="Thời gian từ khi đặt câu hỏi đến phản hồi chính thức đầu tiên còn hợp lệ.">{content}</div>;
        })}
      </div>
      <section className="glass-panel flex min-h-0 min-w-0 flex-col overflow-hidden md:flex-1 rounded-2xl border border-white/80" aria-label="Hộp thư hỏi đáp">
        <div className="flex flex-wrap items-center gap-3 border-b border-border/50 p-4">
          <div className="mr-auto"><h2 className="text-base font-bold">Hộp thư hỏi đáp</h2><p className="text-xs text-muted-foreground">Quản lý hội thoại theo khóa học.</p></div>
          <div className="relative min-w-0 flex-1 basis-44 sm:max-w-72"><Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" /><Input aria-label="Tìm câu hỏi, học viên" placeholder="Tìm câu hỏi, học viên..." value={query} onChange={(event) => setQuery(event.target.value)} className="h-10 pl-9" maxLength={200} /></div>
          <SoftSelect aria-label="Lọc khóa học" className="w-full sm:w-48" size="sm" value={courseId} options={[{ value: '', label: 'Tất cả khóa học' }, ...(data?.courses ?? []).map((course) => ({ value: course.id, label: course.title }))]} onValueChange={(value) => { setCourseId(value); setSelectedId(''); setContext((current) => ({ ...current, courseVersionId: '', lessonId: '' })); setPage(1); }} />
          <Popover open={filtersOpen} onOpenChange={setFiltersOpen}><PopoverTrigger asChild><Button type="button" variant="outline" className="gap-1.5"><Filter className="size-4" />Lọc</Button></PopoverTrigger>
            <PopoverContent fitToAnchor align="end" aria-label="Bộ lọc hỏi đáp" onMouseDown={(event) => event.stopPropagation()} className="flex max-h-[65dvh] w-[min(20rem,calc(100vw-2rem))] flex-col gap-3 overflow-auto p-4">
              <QaContextFilters enabled={filtersOpen} courseId={courseId} {...context} onChange={(next) => { setContext(next); setPage(1); }} />
              <SoftSelect aria-label="Loại bộ lọc thời gian" size="sm" value={dateKind} onValueChange={(value) => { setDateKind(value === 'year' ? 'year' : value === 'month' ? 'month' : 'day'); setDate(''); setPage(1); }} options={[{ value: 'day', label: 'Theo ngày' }, { value: 'month', label: 'Theo tháng' }, { value: 'year', label: 'Theo năm' }]} />
              <label className="flex flex-col gap-1 text-xs font-semibold">Thời gian đặt câu hỏi<Input type={dateKind === 'year' ? 'number' : dateKind === 'month' ? 'month' : 'date'} min={dateKind === 'year' ? 1000 : undefined} max={dateKind === 'year' ? 9999 : undefined} value={date} onChange={(event) => { setDate(event.target.value); setPage(1); }} /></label>
              <SoftSelect aria-label="Sắp xếp câu hỏi" size="sm" value={sort} onValueChange={(value) => { setSort(filterValue(value, sorts, 'activity')); setPage(1); }} options={[{ value: 'activity', label: 'Hoạt động gần nhất' }, { value: 'newest', label: 'Mới nhất' }, { value: 'oldest', label: 'Cũ nhất' }]} />
              <SoftSelect aria-label="Trạng thái kiểm duyệt" size="sm" value={moderation} onValueChange={(value) => { setModeration(filterValue(value, moderations, 'all')); setPage(1); }} options={[{ value: 'all', label: 'Mọi trạng thái kiểm duyệt' }, { value: 'locked', label: 'Đã khóa' }, { value: 'hidden', label: 'Đã ẩn' }]} />
              <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={unread} onChange={(event) => { setUnread(event.target.checked); setPage(1); }} className="size-4 accent-primary" />Chỉ câu hỏi chưa đọc</label>
              <Button type="button" variant="outline" size="sm" onClick={clearFilters}>Xóa bộ lọc</Button>
            </PopoverContent>
          </Popover>
          <Button type="button" variant="ghost" size="icon" aria-label="Làm mới hộp thư" title="Làm mới hộp thư" onClick={() => setRevision((value) => value + 1)} disabled={loading}><RefreshCw className={cn('size-4', loading && 'animate-spin')} /></Button>
        </div>
        {error ? <div role="alert" className="p-3"><ErrorState compact title="Chưa tải được hộp thư" description="Vui lòng thử tải lại để xem dữ liệu mới nhất." onRetry={() => void loadInbox()} /></div> : null}
        <div className="grid min-h-[32rem] min-w-0 flex-1 md:min-h-0 md:grid-cols-[minmax(15rem,32%)_minmax(0,1fr)]">
          <div className={cn('flex min-h-0 min-w-0 flex-col border-border/50 md:border-r', showMobileDetail && 'hidden md:flex')}>
            <div className="flex flex-wrap items-center gap-1 border-b border-border/50 p-2" role="group" aria-label="Trạng thái câu hỏi">
              {[{ value: 'all', label: 'Tất cả', count: data?.counts.all }, { value: 'unanswered', label: 'Cần xử lý', count: data?.counts.unanswered }, { value: 'answered', label: 'Đã phản hồi', count: data?.counts.answered }].map((tab) => <Button key={tab.value} type="button" size="sm" variant={status === tab.value ? 'default' : 'ghost'} aria-pressed={status === tab.value} className="h-9 px-2 text-xs" onClick={() => chooseStatus(tab.value)}>{tab.label}{tab.count !== undefined ? ` (${tab.count})` : ''}</Button>)}
              <div className="min-w-28 flex-1"><SoftSelect aria-label="Trạng thái khác" size="sm" value={['all', 'unanswered', 'answered'].includes(status) ? 'all' : status} onValueChange={chooseStatus} options={[{ value: 'all', label: 'Tất cả' }, { value: 'pending', label: 'Chờ phản hồi' }, { value: 'follow_up', label: 'Học viên hỏi tiếp' }, { value: 'resolved', label: 'Đã giải quyết' }, { value: 'closed', label: 'Đã đóng' }]} /></div>
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2" aria-busy={loading}>
              {loading && !data ? [0, 1, 2, 3].map((key) => <Skeleton key={key} className="h-28 shrink-0" />) : null}
              {data?.questions.map((question) => <QuestionItem key={question.id} question={question} selected={question.id === selectedId} onSelect={() => { setSelectedId(question.id); setShowMobileDetail(true); }} />)}
              {!loading && !error && data?.questions.length === 0 ? <EmptyState compact icon={MessageCircle} title={filtered ? 'Không tìm thấy câu hỏi phù hợp với bộ lọc.' : 'Chưa có câu hỏi'} description={filtered ? undefined : 'Khi học viên đặt câu hỏi, các câu hỏi sẽ xuất hiện tại đây.'} action={filtered ? <Button size="sm" variant="outline" onClick={clearFilters}>Xóa bộ lọc</Button> : undefined} /> : null}
            </div>
            <div className="shrink-0 px-2 pb-3"><Pagination className="flex-wrap pt-1" page={data?.pagination.page ?? page} totalPages={data?.pagination.totalPages ?? 1} onPageChange={setPage} /></div>
          </div>
          <div className={cn('flex min-h-0 min-w-0 flex-col', !showMobileDetail && 'hidden md:flex')}>
            {selectedId ? <QaConversationDetail key={selectedId} questionId={selectedId} summary={selectedSummary} draft={drafts[selectedId] ?? ''} onDraftChange={(value) => setDrafts((current) => ({ ...current, [selectedId]: value }))} onBack={() => setShowMobileDetail(false)} onChanged={() => setRevision((value) => value + 1)} /> : <div className="m-auto p-8 text-center text-sm text-muted-foreground"><MessageCircle className="mx-auto mb-3 size-8" />Chọn một câu hỏi để xem chi tiết hội thoại.</div>}
          </div>
        </div>
      </section>
    </div>
  );
}

function QuestionItem({ question, selected, onSelect }: { question: CreatorQaInboxQuestionDto; selected: boolean; onSelect: () => void }) {
  return <button type="button" aria-current={selected ? 'true' : undefined} className={cn('flex shrink-0 flex-col gap-1 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', selected ? 'border-primary/40 bg-primary/10' : 'border-transparent bg-background/65 hover:border-border hover:bg-background')} onClick={onSelect}>
    <div className="flex items-center justify-between gap-2"><Badge variant={question.state === 'PENDING' || question.state === 'FOLLOW_UP' ? 'warning' : question.state === 'RESOLVED' ? 'success' : 'secondary'} className="text-[10px]">{stateLabels[question.state]}</Badge>{question.isUnread ? <span className="size-2 rounded-full bg-primary" aria-label="Chưa đọc" /> : null}{question.lockedAt ? <span className="text-[10px] text-muted-foreground">Đã khóa</span> : null}</div>
    <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{question.title}</h3>
    <p className="line-clamp-1 text-[11px] text-muted-foreground">{question.courseTitle}{question.lessonTitle ? ` · ${question.lessonTitle}` : ''}</p>
    <p className="flex w-full min-w-0 justify-between gap-2 text-[11px] text-muted-foreground"><span className="truncate">{question.userName || 'Học viên'}</span><span className="shrink-0">{question.answerCount} phản hồi</span></p>
  </button>;
}
