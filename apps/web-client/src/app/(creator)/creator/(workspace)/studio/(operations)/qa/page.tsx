'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BookOpen, MessageCircle, RefreshCw, Search } from 'lucide-react';
import type { CreatorQaInboxDto, CreatorQaInboxQuestionDto } from '@lms/types';
import { getCreatorQaInboxAction, type CreatorInboxStatus } from '@/app/actions/qa';
import { QaConversationDetail } from '@/components/creator-content/qa-conversation-detail';
import { QaContextFilters } from '@/components/creator-content/qa-context-filters';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { UserAvatar } from '@/components/ui/user-avatar';
import { scheduleTask } from '@/lib/schedule-task';
import { formatDateTimeVi } from '@/lib/format';

const stateLabels = { PENDING: 'Chờ phản hồi', FOLLOW_UP: 'Học viên hỏi tiếp', ANSWERED: 'Đã trả lời', RESOLVED: 'Đã giải quyết', CLOSED: 'Đã đóng' };
const statuses: CreatorInboxStatus[] = ['all', 'answered', 'resolved', 'closed', 'follow_up', 'pending'];
const emptyContext = { creatorPathId: '', courseVersionId: '', lessonId: '' };

export default function CreatorQaInboxPage() {
  return <Suspense fallback={<QaInboxSkeleton />}><CreatorQaInbox /></Suspense>;
}

function QaInboxSkeleton() {
  return <div className="flex flex-col gap-6" role="status" aria-label="Đang tải hỏi đáp"><Skeleton className="h-16" /><Skeleton className="h-64" /><Skeleton className="h-64" /></div>;
}

function CreatorQaInbox() {
  const params = useSearchParams();
  const [courseId, setCourseId] = useState(() => params.get('courseId') || '');
  const [context, setContext] = useState(() => ({ creatorPathId: params.get('creatorPathId') || '', courseVersionId: params.get('courseVersionId') || '', lessonId: params.get('lessonId') || '' }));
  const [status, setStatus] = useState<CreatorInboxStatus>(() => statuses.find(value => value === params.get('status')) ?? 'all');
  const [query, setQuery] = useState(() => params.get('q') || '');
  const [learner, setLearner] = useState(() => params.get('learner') || '');
  const [search, setSearch] = useState({ q: query, learner });
  const [date, setDate] = useState(() => params.get('date') || '');
  const [dateKind, setDateKind] = useState<'day' | 'month' | 'year'>(() => params.get('date')?.length === 4 ? 'year' : params.get('date')?.length === 7 ? 'month' : 'day');
  const [pendingPage, setPendingPage] = useState(1);
  const [answeredPage, setAnsweredPage] = useState(1);
  const [selectedId, setSelectedId] = useState(() => params.get('questionId') || '');
  const [data, setData] = useState<{ pending: CreatorQaInboxDto; answered: CreatorQaInboxDto } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const sequence = useRef(0);
  const selectedRef = useRef(selectedId);
  const invalidateRequests = useCallback(() => { sequence.current++; }, []);
  useEffect(() => { selectedRef.current = selectedId; }, [selectedId]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = { q: query.trim(), learner: learner.trim() };
      setSearch(current => current.q === next.q && current.learner === next.learner ? current : next);
      setAnsweredPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query, learner]);

  const load = useCallback(async (background = false) => {
    const request = ++sequence.current;
    if (!background) setLoading(true);
    try {
      const [pending, answered] = await Promise.all([
        getCreatorQaInboxAction({ bucket: 'needs_reply', sort: 'oldest', page: pendingPage, limit: 10, questionId: selectedRef.current || undefined }),
        getCreatorQaInboxAction({ ...context, courseId: courseId || undefined, bucket: 'replied', sort: 'last_reply', status, q: search.q || undefined, learner: search.learner || undefined, date: date || undefined, page: answeredPage, limit: 10, questionId: selectedRef.current || undefined }),
      ]);
      if (request !== sequence.current) return;
      if (!pending.success || !pending.data || !answered.success || !answered.data) { setError(true); return; }
      setData({ pending: pending.data, answered: answered.data });
      setError(false);
      const pendingLast = Math.max(1, pending.data.pagination.totalPages);
      const answeredLast = Math.max(1, answered.data.pagination.totalPages);
      if (pendingPage > pendingLast) setPendingPage(pendingLast);
      if (answeredPage > answeredLast) setAnsweredPage(answeredLast);
    } catch { if (request === sequence.current) setError(true); }
    finally { if (request === sequence.current) setLoading(false); }
  }, [context, courseId, status, search, date, pendingPage, answeredPage]);

  useEffect(() => {
    const cancel = scheduleTask(() => void load());
    return () => { cancel(); invalidateRequests(); };
  }, [load, invalidateRequests]);
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') void load(true); };
    const timer = window.setInterval(refresh, 15_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [load]);
  useEffect(() => {
    const query = new URLSearchParams();
    Object.entries({ ...context, courseId, status: status === 'all' ? '' : status, q: search.q, learner: search.learner, date, questionId: selectedId }).forEach(([key, value]) => { if (value) query.set(key, value); });
    window.history.replaceState(null, '', `${window.location.pathname}${query.size ? `?${query}` : ''}`);
  }, [context, courseId, status, search, date, selectedId]);

  const pendingIds = new Set(data?.pending.questions.map(question => question.id));
  const answeredQuestions = data?.answered.questions.filter(question => !pendingIds.has(question.id)) ?? [];
  const summary = [...(data?.pending.questions ?? []), ...(data?.answered.questions ?? []), data?.pending.pinnedQuestion, data?.answered.pinnedQuestion].find(question => question?.id === selectedId) ?? null;
  const filtered = Boolean(context.creatorPathId || context.courseVersionId || context.lessonId || courseId || query || learner || date || status !== 'all');
  function clearFilters() { setContext(emptyContext); setCourseId(''); setQuery(''); setLearner(''); setSearch({ q: '', learner: '' }); setDate(''); setStatus('all'); setAnsweredPage(1); }

  return <div className="flex min-w-0 flex-col gap-8">
    <PageHeader title="Hỏi & Đáp" description="Ưu tiên câu hỏi đang chờ phản hồi và theo dõi lịch sử hỗ trợ học viên." variant="workspace" actions={<div className="flex flex-wrap gap-2"><Button type="button" variant="outline" loading={loading} onClick={() => void load()}><RefreshCw className="size-4" aria-hidden="true" />Làm mới</Button><Button asChild variant="outline"><Link href="/creator/studio/qa/faqs"><BookOpen className="size-4" aria-hidden="true" />Kho FAQ</Link></Button></div>} />
    {error && <div role="alert"><ErrorState compact title="Chưa cập nhật được danh sách câu hỏi" description="Danh sách đang hiển thị có thể chưa có phản hồi mới nhất. Hãy thử lại." onRetry={() => void load()} /></div>}
    <section aria-labelledby="qa-pending-heading" className="min-w-0 overflow-hidden rounded-2xl border border-border/60 bg-white/80">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 p-5 sm:p-6"><div><h2 id="qa-pending-heading" className="text-lg font-semibold">Câu hỏi cần giải quyết <span className="ml-2 text-primary tabular-nums">{data?.pending.pagination.total ?? '—'}</span></h2><p className="mt-1 text-sm text-muted-foreground">Câu hỏi chờ lâu nhất được hiển thị trước. Học viên hỏi tiếp sẽ quay lại danh sách này.</p></div></header>
      <QuestionsTable label="Câu hỏi cần giải quyết" questions={data?.pending.questions ?? []} loading={loading} ready={Boolean(data)} pending onSelect={setSelectedId} />
      {data && <div className="border-t border-border/60 px-5 pb-5"><Pagination page={pendingPage} totalPages={Math.max(1, data.pending.pagination.totalPages)} onPageChange={setPendingPage} /></div>}
    </section>
    <section aria-labelledby="qa-answered-heading" className="min-w-0 overflow-hidden rounded-2xl border border-border/60 bg-white/80">
      <header className="border-b border-border/60 p-5 sm:p-6"><h2 id="qa-answered-heading" className="text-lg font-semibold">Câu hỏi đã trả lời <span className="ml-2 tabular-nums text-muted-foreground">{data?.answered.pagination.total ?? '—'}</span></h2><p className="mt-1 text-sm text-muted-foreground">Sắp xếp theo phản hồi chính thức gần nhất. Mở hội thoại để xem toàn bộ trao đổi.</p></header>
      <div className="flex flex-col gap-4 border-b border-border/60 p-5 sm:p-6" role="search" aria-label="Tìm và lọc câu hỏi đã trả lời">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex min-w-0 flex-col gap-2 text-sm font-medium">Tìm câu hỏi<div className="relative"><Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" aria-hidden="true" /><Input value={query} maxLength={120} onChange={event => setQuery(event.target.value)} placeholder="Nội dung hoặc tiêu đề câu hỏi" className="pl-9" /></div></label>
          <label className="flex min-w-0 flex-col gap-2 text-sm font-medium">Learner<Input value={learner} maxLength={120} onChange={event => setLearner(event.target.value)} placeholder="Tên học viên" /></label>
          <div className="flex min-w-0 flex-col gap-2"><span className="text-sm font-medium">Thời gian gửi</span><div className="flex min-w-0 gap-2"><div className="w-28 shrink-0"><SoftSelect aria-label="Loại bộ lọc thời gian" value={dateKind} options={[{ value: 'day', label: 'Theo ngày' }, { value: 'month', label: 'Theo tháng' }, { value: 'year', label: 'Theo năm' }]} onValueChange={value => { setDateKind(value as 'day' | 'month' | 'year'); setDate(''); setAnsweredPage(1); }} /></div><Input aria-label="Thời gian gửi" type={dateKind === 'year' ? 'number' : dateKind === 'month' ? 'month' : 'date'} min={dateKind === 'year' ? 1000 : undefined} max={dateKind === 'year' ? 9999 : undefined} value={date} onChange={event => { setDate(event.target.value); setAnsweredPage(1); }} /></div></div>
          <div className="flex min-w-0 flex-col gap-2"><span className="text-sm font-medium">Content</span><SoftSelect aria-label="Lọc Content" value={courseId} options={[{ value: '', label: 'Tất cả Content' }, ...(data?.answered.courses ?? []).map(course => ({ value: course.id, label: course.title }))]} onValueChange={value => { setCourseId(value); setContext(current => ({ ...current, courseVersionId: '', lessonId: '' })); setAnsweredPage(1); }} /></div>
          <div className="flex min-w-0 flex-col gap-2"><span className="text-sm font-medium">Trạng thái</span><SoftSelect aria-label="Trạng thái câu hỏi đã trả lời" value={status} options={statuses.map(value => ({ value, label: value === 'all' ? 'Tất cả trạng thái' : stateLabels[value.toUpperCase() as keyof typeof stateLabels] }))} onValueChange={value => { setStatus(value as CreatorInboxStatus); setAnsweredPage(1); }} /></div>
        </div>
        <details className="rounded-xl border border-border/60 p-4"><summary className="cursor-pointer text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Lộ trình, phiên bản và bài học</summary><div className="mt-4"><QaContextFilters enabled courseId={courseId} {...context} onChange={value => { setContext(value); setAnsweredPage(1); }} /></div></details>
        {filtered && <Button type="button" variant="ghost" className="self-end" onClick={clearFilters}>Xóa bộ lọc</Button>}
      </div>
      <QuestionsTable label="Câu hỏi đã trả lời" questions={answeredQuestions} loading={loading} ready={Boolean(data)} pending={false} onSelect={setSelectedId} />
      {data && <div className="border-t border-border/60 px-5 pb-5"><Pagination page={answeredPage} totalPages={Math.max(1, data.answered.pagination.totalPages)} onPageChange={setAnsweredPage} /></div>}
    </section>
    <Dialog open={Boolean(selectedId)} onOpenChange={open => { if (!open) setSelectedId(''); }} aria-labelledby="qa-conversation-dialog-title">
      <DialogContent onClose={() => setSelectedId('')} className="flex h-[min(88dvh,960px)] min-w-0 max-w-5xl flex-col overflow-hidden p-0">
        <DialogTitle id="qa-conversation-dialog-title" className="sr-only">Hội thoại hỏi đáp</DialogTitle>
        {selectedId && <QaConversationDetail key={selectedId} questionId={selectedId} summary={summary} draft={drafts[selectedId] ?? ''} onDraftChange={value => setDrafts(current => ({ ...current, [selectedId]: value }))} onBack={() => setSelectedId('')} onChanged={() => void load(true)} />}
      </DialogContent>
    </Dialog>
  </div>;
}

function QuestionsTable({ label, questions, loading, ready, pending, onSelect }: {
  label: string; questions: CreatorQaInboxQuestionDto[]; loading: boolean; ready: boolean; pending: boolean; onSelect: (id: string) => void;
}) {
  if (!ready && !loading) return <p className="p-6 text-sm text-muted-foreground">Chưa tải được danh sách. Hãy thử lại.</p>;
  if (!ready) return <div role="status" aria-label={`Đang tải ${label.toLowerCase()}`} className="flex flex-col gap-3 p-6">{[0, 1, 2].map(key => <Skeleton key={key} className="h-16" />)}</div>;
  if (!questions.length) return <div className="p-6"><EmptyState compact icon={MessageCircle} title={pending ? 'Không có câu hỏi đang chờ phản hồi' : 'Chưa có câu hỏi đã trả lời phù hợp'} description={pending ? 'Các câu hỏi mới hoặc học viên hỏi tiếp sẽ xuất hiện tại đây.' : 'Câu hỏi sẽ được chuyển đến đây sau khi bạn gửi phản hồi chính thức.'} /></div>;
  return <div className="max-w-full overflow-x-auto" aria-busy={loading}>
    <table aria-label={label} className="w-full min-w-[760px] text-left text-sm">
      <thead className="border-b border-border/60 bg-muted/30 text-xs text-muted-foreground"><tr><th scope="col" className="p-4 font-medium">Learner</th><th scope="col" className="p-4 font-medium">Câu hỏi</th><th scope="col" className="p-4 font-medium">Lộ trình · bài học</th><th scope="col" className="p-4 font-medium">{pending ? 'Thời gian gửi' : 'Phản hồi gần nhất'}</th><th scope="col" className="p-4 text-right font-medium">Thao tác</th></tr></thead>
      <tbody className="divide-y divide-border/60">{questions.map(question => <tr key={question.id} className="align-top transition-colors hover:bg-muted/20">
        <td className="max-w-44 p-4"><div className="flex items-center gap-2"><UserAvatar alt={question.userName || 'Học viên'} size="xs" /><span className="break-words font-medium">{question.userName || 'Học viên'}</span></div></td>
        <td className="w-[34%] min-w-52 p-4"><p className="line-clamp-2 break-words font-medium">{question.title}</p><p className="mt-1 line-clamp-2 break-words text-xs leading-5 text-muted-foreground">{question.content}</p><Badge variant={pending ? 'warning' : question.state === 'RESOLVED' ? 'success' : 'secondary'} className="mt-2">{stateLabels[question.state]}</Badge></td>
        <td className="max-w-60 p-4"><p className="line-clamp-2 break-words">{question.creatorPathTitle || (question.creatorPathId ? 'Lộ trình đã liên kết' : 'Ngoài lộ trình')}</p><p className="mt-1 line-clamp-2 break-words text-xs leading-5 text-muted-foreground">{question.courseTitle}{question.lessonTitle ? ` · ${question.lessonTitle}` : ''}</p></td>
        <td className="whitespace-nowrap p-4 text-xs text-muted-foreground"><time dateTime={pending ? question.createdAt : question.lastOfficialAnswerAt ?? question.lastActivityAt}>{formatDateTimeVi(pending ? question.createdAt : question.lastOfficialAnswerAt ?? question.lastActivityAt)}</time></td>
        <td className="p-4 text-right"><Button type="button" variant={pending ? 'default' : 'outline'} size="sm" onClick={() => onSelect(question.id)}>{pending ? 'Trả lời' : 'Xem hội thoại'}</Button></td>
      </tr>)}</tbody>
    </table>
  </div>;
}
