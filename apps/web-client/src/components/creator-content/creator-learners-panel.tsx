'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Bell, BookOpen, CalendarDays, Check, ChevronRight, CircleCheck, Hourglass, Loader2, Play, Search, Users } from 'lucide-react';
import type {
  CreatorLearnerDetailDto,
  CreatorLearnerListDto,
  CreatorLearnerPathContentDto,
  CreatorLearnerStatus,
  CreatorLearnerSummaryDto,
  CreatorLearningReminderOutcome,
} from '@lms/types';
import {
  getCreatorLearnerDetailAction,
  getCreatorLearnersAction,
  sendCreatorLearningReminderAction,
} from '@/app/actions/learning';
import { listCreatorLearningPathsAction } from '@/app/actions/creator-learning-path';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { SoftSelect } from '@/components/ui/soft-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { UserAvatar } from '@/components/ui/user-avatar';
import { cn } from '@/lib/utils';
import { scheduleTask } from '@/lib/schedule-task';
import { useAppSelector } from '@/lib/redux/hooks';

const PAGE_SIZE = 6;

export type CreatorLearnersOverview = {
  days: 7 | 30 | 90;
  startedLearners: number | null;
  completedLearners: number | null;
  loading: boolean;
  error: boolean;
};

type PathOption = { id: string; title: string; revision: number };
type ReminderNotice = { learnerName: string; contentTitle: string; outcome: CreatorLearningReminderOutcome };
type ReminderDraft = {
  learnerId: string;
  learnerName: string;
  courseId: string;
  contentTitle: string;
  title: string;
  body: string;
  idempotencyKey: string;
  locked: boolean;
};

const statusMeta: Record<CreatorLearnerStatus, { label: string; className: string; icon: typeof Play }> = {
  IN_PROGRESS: { label: 'Đang học', className: 'bg-sky-500/10 text-sky-800', icon: Play },
  STALLED: { label: 'Ít hoạt động', className: 'bg-amber-500/10 text-amber-800', icon: Hourglass },
  COMPLETED: { label: 'Hoàn thành', className: 'bg-emerald-500/10 text-emerald-800', icon: CircleCheck },
};

function LearnerMetricCard({ label, value, hint, icon, tone }: { label: string; value: string; hint: string; icon: React.ReactNode; tone: string }) {
  return (
    <Card className="glass-panel rounded-2xl border-white/70 shadow-glass">
      <CardContent className="flex items-center gap-3 p-3.5">
        <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', tone)} aria-hidden="true">{icon}</span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-muted-foreground">{label}</p>
          <p className="mt-0.5 break-words text-xl font-extrabold tracking-tight text-foreground tabular-nums">{value}</p>
          <p className="mt-0.5 text-[10px] font-medium text-muted-foreground">{hint}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function formatDate(value: string | null) {
  if (!value) return 'Chưa ghi nhận';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Chưa ghi nhận';
  return date.toLocaleDateString('vi-VN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatLessonPosition(seconds: number) {
  if (seconds <= 0) return '—';
  const totalSeconds = Math.floor(seconds);
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = String(totalSeconds % 60).padStart(2, '0');
  const hours = Math.floor(minutes / 60);
  return hours
    ? `${hours}:${String(minutes % 60).padStart(2, '0')}:${remainingSeconds}`
    : `${minutes}:${remainingSeconds}`;
}

function ProgressValue({ value }: { value: number | null }) {
  if (value === null) return <span className="text-sm text-muted-foreground">Chưa có dữ liệu</span>;
  const width = Math.min(100, Math.max(0, value));
  return (
    <div className="flex min-w-28 items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`Tiến độ ${value}%`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={width}>
        <div className="h-full rounded-full bg-primary" style={{ width: `${width}%` }} />
      </div>
      <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{value}%</span>
    </div>
  );
}

function StatusBadge({ status }: { status: CreatorLearnerStatus }) {
  const meta = statusMeta[status];
  const Icon = meta.icon;
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold ${meta.className}`}><Icon className="size-3" aria-hidden="true" />{meta.label}</span>;
}

function listErrorMessage(code: number) {
  if (code === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại rồi tải danh sách.';
  if (code === 403) return 'Tài khoản hiện không có quyền xem danh sách học viên.';
  if (code === 422) return 'Lộ trình có quá nhiều dữ liệu để tổng hợp. Hãy thu hẹp tìm kiếm rồi thử lại.';
  return 'Chưa tải được danh sách học viên. Hãy thử lại.';
}

function detailErrorMessage(code: number) {
  if (code === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại rồi mở chi tiết.';
  if (code === 403) return 'Tài khoản hiện không có quyền xem tiến độ này.';
  if (code === 404) return 'Không tìm thấy lượt học của học viên trong lộ trình đã chọn.';
  return 'Chưa tải được tiến độ học tập. Hãy thử lại.';
}

function reminderErrorMessage(code: number) {
  if (code === 400) return 'Tiêu đề hoặc nội dung lời nhắc chưa hợp lệ. Hãy kiểm tra độ dài rồi thử lại.';
  if (code === 401) return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại trước khi gửi.';
  if (code === 403) return 'Tài khoản hiện không thể gửi lời nhắc cho học viên này.';
  if (code === 404) return 'Không tìm thấy ghi danh phù hợp để gửi lời nhắc.';
  if (code === 422) return 'Không thể gửi lời nhắc cho Content đã hoàn thành.';
  if (code === 409) return 'Nội dung không khớp với lượt thử trước. Nội dung hiện tại được giữ để bạn xác nhận lại.';
  return 'Chưa xác nhận được trạng thái gửi. Nội dung được giữ lại; hãy thử lại để đối chiếu.';
}

function reminderOutcomeMessage(outcome: CreatorLearningReminderOutcome) {
  if (outcome === 'SENT') return 'Đã gửi lời nhắc trong ứng dụng.';
  if (outcome === 'OPTED_OUT') return 'Học viên không nhận lời nhắc.';
  return 'Lời nhắc chưa được gửi vì đã có một lời nhắc gần đây.';
}

function pathStatusLabel(status: CreatorLearnerPathContentDto['status']) {
  if (status === 'COMPLETED') return 'Hoàn thành';
  if (status === 'STALLED') return 'Ít hoạt động';
  if (status === 'IN_PROGRESS') return 'Đang học';
  if (status === 'UNAVAILABLE') return 'Không có dữ liệu';
  return 'Chưa bắt đầu';
}

export function CreatorLearnersPanel({ overview }: { overview?: CreatorLearnersOverview }) {
  const accountId = useAppSelector((state) => state.auth.user?.id ?? '');
  const [paths, setPaths] = useState<PathOption[]>([]);
  const [pathsLoading, setPathsLoading] = useState(true);
  const [pathsError, setPathsError] = useState('');
  const [pathId, setPathId] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<CreatorLearnerStatus | ''>('');
  const [page, setPage] = useState(1);
  const [pageData, setPageData] = useState<CreatorLearnerListDto | null>(null);
  const [loadedScope, setLoadedScope] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const requestGeneration = useRef(0);
  const pathRequestGeneration = useRef(0);
  const accountRef = useRef(accountId);

  const pathIds = useMemo(() => paths.map((path) => path.id), [paths]);
  const scope = useMemo(() => JSON.stringify([accountId, pathId, pathIds, search, status, page]), [accountId, pathId, pathIds, search, status, page]);

  useEffect(() => {
    if (accountRef.current === accountId) return;
    accountRef.current = accountId;
    requestGeneration.current += 1;
    pathRequestGeneration.current += 1;
    setPaths([]);
    setPathId('');
    setPageData(null);
    setLoadedScope('');
    setLoadError('');
    setLoading(true);
    setPathsLoading(true);
  }, [accountId]);

  const loadPaths = useCallback(async () => {
    const generation = ++pathRequestGeneration.current;
    setPathsLoading(true);
    setPathsError('');
    try {
      const result = await listCreatorLearningPathsAction();
      if (generation !== pathRequestGeneration.current) return;
      if (!result.success || !result.data) {
        setPaths([]);
        setPathId('');
        setPathsError(result.code === 401
          ? 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tải lộ trình.'
          : result.code === 403
            ? 'Tài khoản hiện không có quyền xem lộ trình Creator.'
            : 'Chưa tải được lộ trình Creator. Hãy thử lại.');
        return;
      }
      const options = result.data
        .filter((path) => {
          const entries = path.document.stages.flatMap((stage) => stage.entries);
          return path.status === 'PUBLISHED'
            && path.publicRevision !== null
            && path.document.schemaVersion === 2
            && entries.length > 0
            && entries.every((entry) => entry.kind === 'CONTENT');
        })
        .map((path) => ({ id: path.id, title: path.document.title, revision: path.publicRevision! }))
        .sort((left, right) => left.title.localeCompare(right.title, 'vi'));
      setPaths(options);
      setPathId((current) => options.some((path) => path.id === current) ? current : '');
    } catch {
      if (generation !== pathRequestGeneration.current) return;
      setPaths([]);
      setPathId('');
      setPathsError('Chưa kết nối được để tải lộ trình Creator. Hãy thử lại.');
    } finally {
      if (generation === pathRequestGeneration.current) setPathsLoading(false);
    }
  }, [accountId]);

  useEffect(() => {
    const cancel = scheduleTask(() => void loadPaths());
    return () => { pathRequestGeneration.current += 1; cancel(); };
  }, [loadPaths]);

  useEffect(() => {
    const cancel = scheduleTask(() => {
      setSearch(searchDraft.trim().slice(0, 120));
      setPage(1);
    }, 250);
    return cancel;
  }, [searchDraft]);

  const loadLearners = useCallback(async () => {
    if (pathIds.length === 0) {
      setPageData(null);
      setLoadedScope('');
      setLoadError('');
      setLoading(false);
      return;
    }
    const generation = ++requestGeneration.current;
    const requestScope = scope;
    const isCurrent = () => requestGeneration.current === generation;
    setLoading(true);
    setLoadError('');
    setLoadedScope('');
    try {
      const result = await getCreatorLearnersAction({
        courseId: pathId || undefined,
        pathIds: pathId ? undefined : pathIds,
        search: search || undefined,
        status: status || undefined,
        page,
        limit: PAGE_SIZE,
      });
      if (!isCurrent()) return;
      if (!result.success || !result.data) {
        setPageData(null);
        setLoadError(listErrorMessage(result.code));
        return;
      }
      setPageData(result.data);
      setLoadedScope(requestScope);
    } catch {
      if (isCurrent()) {
        setPageData(null);
        setLoadError('Chưa kết nối được để tải danh sách học viên. Hãy kiểm tra kết nối rồi thử lại.');
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [page, pathId, pathIds, scope, search, status]);

  useEffect(() => {
    if (pathIds.length === 0) {
      requestGeneration.current += 1;
      return;
    }
    const cancel = scheduleTask(() => void loadLearners());
    return () => {
      requestGeneration.current += 1;
      cancel();
    };
  }, [loadLearners, pathIds.length]);

  const [detailTarget, setDetailTarget] = useState<CreatorLearnerSummaryDto | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailPathId, setDetailPathId] = useState('');
  const [detailData, setDetailData] = useState<CreatorLearnerDetailDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailRefresh, setDetailRefresh] = useState(0);

  useEffect(() => {
    if (!detailOpen || !detailTarget) return;
    let active = true;
    const cancel = scheduleTask(() => {
      setDetailLoading(true);
      setDetailError('');
      setDetailData(null);
      void getCreatorLearnerDetailAction(detailTarget.learnerId, detailPathId || undefined, detailPathId ? undefined : pathIds)
        .then((result) => {
          if (!active) return;
          if (!result.success || !result.data) {
            setDetailError(detailErrorMessage(result.code));
            return;
          }
          setDetailData(result.data);
        })
        .catch(() => {
          if (active) setDetailError('Chưa kết nối được để tải tiến độ học tập. Hãy thử lại.');
        })
        .finally(() => {
          if (active) setDetailLoading(false);
        });
    });
    return () => {
      active = false;
      cancel();
    };
  }, [accountId, detailPathId, detailOpen, detailRefresh, detailTarget, pathIds]);

  const openDetail = (learner: CreatorLearnerSummaryDto) => {
    setDetailTarget(learner);
    setDetailPathId(pathId);
    setDetailData(null);
    setDetailOpen(true);
  };

  const [reminderOpen, setReminderOpen] = useState(false);
  const [reminderDraft, setReminderDraft] = useState<ReminderDraft | null>(null);
  const [reminderPending, setReminderPending] = useState(false);
  const [reminderError, setReminderError] = useState('');
  const [reminderNotice, setReminderNotice] = useState<ReminderNotice | null>(null);

  const openReminder = (learner: Pick<CreatorLearnerSummaryDto, 'learnerId' | 'displayName'>, content: Pick<CreatorLearnerPathContentDto, 'contentId' | 'title'>) => {
    setDetailOpen(false);
    setReminderError('');
    setReminderNotice(null);
    setReminderDraft((current) => {
      if (current?.learnerId === learner.learnerId && current.courseId === content.contentId) return current;
      const title = `Tiếp tục học: ${content.title}`.slice(0, 120);
      return {
        learnerId: learner.learnerId,
        learnerName: learner.displayName,
        courseId: content.contentId,
        contentTitle: content.title,
        title,
        body: `Bạn đang học “${content.title}”. Hãy quay lại NexEdu để tiếp tục bài học khi thuận tiện.`,
        idempotencyKey: globalThis.crypto.randomUUID(),
        locked: false,
      };
    });
    setReminderOpen(true);
  };

  const sendReminder = async () => {
    if (!reminderDraft || reminderPending) return;
    const title = reminderDraft.title.trim();
    const body = reminderDraft.body.trim();
    if (!title || title.length > 120 || !body || body.length > 1000) {
      setReminderError('Nhập tiêu đề từ 1–120 ký tự và nội dung từ 1–1000 ký tự.');
      return;
    }
    setReminderPending(true);
    setReminderError('');
    setReminderDraft((current) => current ? { ...current, locked: true } : current);
    try {
      const result = await sendCreatorLearningReminderAction(
        reminderDraft.learnerId,
        { courseId: reminderDraft.courseId, title, body },
        reminderDraft.idempotencyKey,
      );
      if (!result.success || !result.data) {
        setReminderError(reminderErrorMessage(result.code));
        if (result.code === 400 || result.code === 409) {
          setReminderDraft((current) => current ? { ...current, locked: false, idempotencyKey: globalThis.crypto.randomUUID() } : current);
        }
        return;
      }
      setReminderNotice({ learnerName: reminderDraft.learnerName, contentTitle: reminderDraft.contentTitle, outcome: result.data.outcome });
      setReminderOpen(false);
      setReminderDraft(null);
    } catch {
      setReminderError('Chưa xác nhận được trạng thái gửi. Nội dung được giữ lại; hãy thử lại để đối chiếu.');
    } finally {
      setReminderPending(false);
    }
  };

  const visibleData = loadedScope === scope ? pageData : null;
  const learnerSummary = visibleData?.summary;
  const analyticsValue = (value: number | null | undefined) => overview?.loading
    ? '…'
    : overview?.error || value == null
      ? '—'
      : value.toLocaleString('vi-VN');
  const completionValue = learnerSummary?.averageCompletionPercent == null
    ? '—'
    : `${learnerSummary.averageCompletionPercent.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`;
  return (
    <>
      <section aria-label="Tổng quan hoạt động học viên" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <LearnerMetricCard label="Lượt bắt đầu" value={analyticsValue(overview?.startedLearners)} hint={`Trong ${overview?.days ?? 30} ngày`} icon={<Play className="size-5" />} tone="bg-sky-100/80 text-sky-700" />
        <LearnerMetricCard label="Lượt hoàn thành" value={analyticsValue(overview?.completedLearners)} hint={`Trong ${overview?.days ?? 30} ngày`} icon={<Check className="size-5" />} tone="bg-emerald-100/80 text-emerald-700" />
        <LearnerMetricCard label="Học viên đang học" value={loading ? '…' : learnerSummary ? learnerSummary.inProgressLearners.toLocaleString('vi-VN') : '—'} hint="Theo bộ lọc hiện tại" icon={<Users className="size-5" />} tone="bg-violet-100/80 text-violet-700" />
        <LearnerMetricCard label="Tỷ lệ hoàn thành TB" value={loading ? '…' : completionValue} hint="Theo bộ lọc hiện tại" icon={<Activity className="size-5" />} tone="bg-primary/10 text-primary" />
      </section>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="gap-4 space-y-0 border-b border-white/60 p-4 md:p-5">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary" aria-hidden="true"><Users className="size-5" /></span>
            <div>
              <CardTitle className="text-base font-bold">Học viên của bạn</CardTitle>
              <CardDescription className="mt-1 text-xs">Tiến độ chi tiết theo lộ trình Creator đã xuất bản và các phiên bản Content được ghim cho học viên.</CardDescription>
            </div>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,0.9fr)]">
            <div className="relative">
              <label className="sr-only" htmlFor="creator-learner-search">Tìm học viên</label>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input id="creator-learner-search" value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} placeholder="Tìm theo tên học viên" maxLength={120} className="bg-white/80 pl-9" />
            </div>
            <div>
              <label className="sr-only" htmlFor="creator-learner-path-filter">Lọc theo lộ trình Creator</label>
              <SoftSelect id="creator-learner-path-filter" className="w-full" value={pathId} disabled={pathsLoading || paths.length === 0} onValueChange={(value) => { setPathId(value); setPage(1); }} options={[{ value: '', label: 'Tất cả lộ trình Creator' }, ...paths.map((path) => ({ value: path.id, label: `${path.title} · Bản ${path.revision}` }))]} />
            </div>
            <div>
              <label className="sr-only" htmlFor="creator-learner-status-filter">Lọc theo trạng thái</label>
              <SoftSelect id="creator-learner-status-filter" className="w-full" value={status} onValueChange={(value) => { setStatus(value as CreatorLearnerStatus | ''); setPage(1); }} options={[{ value: '', label: 'Mọi trạng thái' }, { value: 'IN_PROGRESS', label: 'Đang học' }, { value: 'STALLED', label: 'Ít hoạt động' }, { value: 'COMPLETED', label: 'Hoàn thành' }]} />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 p-4 md:p-5">
          {reminderNotice ? (
            <p role="status" className={`rounded-xl p-3 text-sm ${reminderNotice.outcome === 'SENT' ? 'bg-emerald-50 text-emerald-800' : 'bg-muted/60 text-foreground'}`}>
              <span className="font-semibold">{reminderNotice.learnerName} · {reminderNotice.contentTitle}:</span> {reminderOutcomeMessage(reminderNotice.outcome)}
            </p>
          ) : null}
          {pathsError ? <ErrorState title="Chưa tải được lộ trình" description={pathsError} action={<Button type="button" variant="outline" onClick={() => void loadPaths()}>Thử lại</Button>} /> : null}
          {!pathsError && pathsLoading ? <LoadingState title="Đang tải lộ trình Creator" description="Đang xác nhận các lộ trình đã xuất bản của bạn." /> : null}
          {!pathsError && !pathsLoading && paths.length === 0 ? (
            <EmptyState icon={BookOpen} title="Chưa có lộ trình Creator đã xuất bản" description="Khi một lộ trình Content-only được xuất bản và có học viên, tiến độ sẽ xuất hiện tại đây." actionLabel="Quản lý lộ trình" actionHref="/creator/studio/learning-paths" />
          ) : null}
          {!pathsError && paths.length > 0 && loadError ? <ErrorState title="Chưa tải được học viên" description={loadError} action={<Button type="button" variant="outline" onClick={() => void loadLearners()}>Thử lại</Button>} /> : null}
          {!pathsError && paths.length > 0 && !loadError && (loading || !visibleData) ? <LoadingState title="Đang tải danh sách học viên" description="Đang cập nhật theo lộ trình đã chọn." /> : null}
          {!pathsError && paths.length > 0 && !loading && !loadError && visibleData?.learners.length === 0 ? (
            <EmptyState icon={BookOpen} title="Chưa có học viên phù hợp" description={search || status ? 'Thử thay đổi từ khóa hoặc trạng thái để xem kết quả khác.' : 'Khi học viên tham gia lộ trình Creator này, tiến độ sẽ xuất hiện tại đây.'} />
          ) : null}
          {!pathsError && paths.length > 0 && !loading && !loadError && visibleData && visibleData.learners.length > 0 ? (
            <>
              <div className="overflow-x-auto rounded-xl border border-border/70 bg-white/70">
                <Table className="min-w-[760px] [&_th]:px-3 [&_td]:px-3 [&_td]:py-2.5 [&_td]:text-xs">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Học viên</TableHead>
                      <TableHead>Trạng thái</TableHead>
                      <TableHead>Hoàn thành TB</TableHead>
                      <TableHead className="text-right">Phiên bản hoàn tất</TableHead>
                      <TableHead>Hoạt động gần nhất</TableHead>
                      <TableHead className="text-right">Thao tác</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleData.learners.map((learner) => (
                      <TableRow key={learner.learnerId}>
                        <TableCell className="min-w-44">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar src={learner.avatarUrl} alt={`Ảnh đại diện ${learner.displayName}`} size="sm" />
                            <div className="min-w-0">
                              <div className="font-semibold">{learner.displayName}</div>
                              <div className="mt-0.5 text-[10px] text-muted-foreground">{learner.enrolledPathCount} phiên bản lộ trình đang hoặc đã học</div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell><StatusBadge status={learner.status} /></TableCell>
                        <TableCell><ProgressValue value={learner.averagePathCompletionPercent} /></TableCell>
                        <TableCell className="text-right tabular-nums">{learner.completedPathCount.toLocaleString('vi-VN')}</TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground"><span className="inline-flex items-center gap-1.5"><CalendarDays className="size-3.5" aria-hidden="true" />{formatDate(learner.lastActivityAt)}</span></TableCell>
                        <TableCell className="text-right">
                          <Button type="button" size="sm" variant="outline" onClick={() => openDetail(learner)} aria-label={`Xem tiến độ của ${learner.displayName}`}>
                            Chi tiết <ChevronRight className="ml-1 size-4" aria-hidden="true" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {visibleData.pagination.total === 0 ? 'Không có học viên' : `Hiển thị ${(visibleData.pagination.page - 1) * visibleData.pagination.limit + 1}–${Math.min(visibleData.pagination.page * visibleData.pagination.limit, visibleData.pagination.total)} trong ${visibleData.pagination.total} học viên`}
                </p>
                <Pagination className="pt-0" page={visibleData.pagination.page} totalPages={Math.max(1, visibleData.pagination.totalPages)} onPageChange={setPage} />
              </div>
            </>
          ) : null}
        </CardContent>
      </Card>

      <Dialog open={detailOpen} onOpenChange={(open) => setDetailOpen(open)} aria-labelledby="creator-learner-detail-title" aria-describedby="creator-learner-detail-description" contentClassName="max-w-3xl">
        <DialogContent onClose={() => setDetailOpen(false)} className="!bg-white/95 !backdrop-blur-none flex max-h-[90dvh] min-h-0 flex-col overflow-hidden">
          <DialogHeader className="shrink-0 pr-8">
            <DialogTitle id="creator-learner-detail-title">Tiến độ học tập</DialogTitle>
            <DialogDescription id="creator-learner-detail-description">Xem tiến độ theo phiên bản lộ trình Creator và các Content được ghim trong lần tham gia.</DialogDescription>
          </DialogHeader>
          <div
            role="region"
            aria-label="Nội dung tiến độ học tập"
            tabIndex={0}
            className="min-h-0 flex-1 overflow-y-scroll overscroll-contain [scrollbar-gutter:stable] [scrollbar-width:thin] [scrollbar-color:#0369a1_#e0f2fe] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-sky-100 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
          >
            <div className="space-y-4 py-4">
              {detailTarget ? <div><h3 className="font-semibold">{detailTarget.displayName}</h3><p className="mt-1 text-sm text-muted-foreground">{detailTarget.enrolledPathCount} phiên bản lộ trình · {statusMeta[detailTarget.status].label}</p></div> : null}
              {detailError ? <ErrorState title="Chưa tải được tiến độ" description={detailError} action={<Button type="button" variant="outline" onClick={() => setDetailRefresh((value) => value + 1)}>Thử lại</Button>} /> : null}
              {!detailError && detailLoading ? <LoadingState title="Đang tải tiến độ lộ trình" description="Đang đối chiếu phiên bản Content đã ghim và dữ liệu học tập." /> : null}
              {!detailLoading && !detailError && detailData?.paths.length === 0 ? <EmptyState icon={BookOpen} title="Không có lượt học phù hợp" description="Học viên hiện không có tiến độ khả dụng trong lộ trình đã chọn." /> : null}
              {!detailLoading && !detailError && detailData?.paths.map((path) => (
                <section key={`${path.pathId}:${path.pathRevision}:${path.enrolledAt}`} className="border-t border-border/70 pt-4 first:border-0 first:pt-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold">{path.pathTitle}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="rounded-full bg-primary/10 px-2.5 py-1 font-semibold text-primary">Bản {path.pathRevision}</span>
                        <span><StatusBadge status={path.status} /></span>
                        <span>{path.completedContentCount}/{path.totalContentCount} Content hoàn thành</span>
                        <span>Tham gia {formatDate(path.enrolledAt)}</span>
                        <span>Lần học gần nhất: {formatDate(path.lastActivityAt)}</span>
                      </div>
                    </div>
                  </div>
                  {path.progressPercent === null ? (
                    <p className="mt-3 rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">Một số Content không còn phiên bản truy cập phù hợp nên chưa thể xác nhận tiến độ của toàn lộ trình.</p>
                  ) : (
                    <div className="mt-3 max-w-sm"><ProgressValue value={path.progressPercent} /></div>
                  )}
                  <div className="mt-4 space-y-4">
                    {path.contents.map((content) => (
                      <article key={content.contentId} className="rounded-xl border border-border/70 bg-white/70 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h4 className="font-semibold">{content.title}</h4>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                              <span>{pathStatusLabel(content.status)}</span>
                              <span>{content.completedLessonCount === null || content.totalLessonCount === null ? 'Chưa xác minh tiến độ bài học' : `${content.completedLessonCount}/${content.totalLessonCount} bài hoàn thành`}</span>
                              <span>Lần học gần nhất: {formatDate(content.lastActivityAt)}</span>
                            </div>
                          </div>
                          {content.status === 'COMPLETED' || content.status === 'UNAVAILABLE' ? null : (
                            <Button type="button" size="sm" variant="outline" onClick={() => detailTarget && openReminder(detailTarget, content)}>
                              <Bell className="mr-2 size-4" aria-hidden="true" />Nhắc học
                            </Button>
                          )}
                        </div>
                        {content.progressPercent === null ? (
                          <p className="mt-3 rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">Chưa thể xác nhận tiến độ theo phiên bản Content được ghim.</p>
                        ) : (
                          <div className="mt-3 max-w-sm"><ProgressValue value={content.progressPercent} /></div>
                        )}
                        {content.lessons.length > 0 ? (
                          <div className="mt-3 overflow-x-auto rounded-lg border border-border/60">
                            <Table className="min-w-[540px]">
                              <TableHeader><TableRow><TableHead>Bài học</TableHead><TableHead>Trạng thái</TableHead><TableHead>Vị trí gần nhất</TableHead><TableHead>Hoàn thành</TableHead></TableRow></TableHeader>
                              <TableBody>
                                {content.lessons.map((lesson) => (
                                  <TableRow key={lesson.lessonId}>
                                    <TableCell className="min-w-48"><span className="mr-2 text-xs tabular-nums text-muted-foreground">{lesson.position + 1}.</span>{lesson.title}</TableCell>
                                    <TableCell>{lesson.status === 'COMPLETED' ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><Check className="size-3.5" aria-hidden="true" />Hoàn thành</span> : lesson.status === 'IN_PROGRESS' ? <span className="text-xs font-medium text-sky-800">Đang học</span> : <span className="text-xs text-muted-foreground">Chưa bắt đầu</span>}</TableCell>
                                    <TableCell className="whitespace-nowrap text-sm tabular-nums text-muted-foreground">{formatLessonPosition(lesson.progressSeconds)}</TableCell>
                                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{formatDate(lesson.completedAt)}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        ) : (
                          <p className="mt-3 text-sm text-muted-foreground">Chưa có dữ liệu bài học chi tiết cho Content này.</p>
                        )}
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </div>
          <DialogFooter className="shrink-0">
            <Button type="button" variant="outline" onClick={() => setDetailOpen(false)}>Đóng</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={reminderOpen} onOpenChange={(open) => { if (!reminderPending) setReminderOpen(open); }} aria-labelledby="creator-reminder-title" aria-describedby="creator-reminder-description" contentClassName="max-w-xl">
        <DialogContent onClose={!reminderPending ? () => setReminderOpen(false) : undefined} className="!bg-white/95 !backdrop-blur-none">
          <DialogHeader>
            <DialogTitle id="creator-reminder-title">Xác nhận lời nhắc học tập</DialogTitle>
            <DialogDescription id="creator-reminder-description">Lời nhắc giúp học viên tiếp tục Content trong lộ trình. Nội dung không kèm liên kết tùy chỉnh.</DialogDescription>
          </DialogHeader>
          {reminderDraft ? (
            <div className="space-y-4 py-4">
              <p className="text-sm text-muted-foreground"><span className="font-semibold text-foreground">{reminderDraft.learnerName}</span> · {reminderDraft.contentTitle}</p>
              <div className="space-y-1.5">
                <label htmlFor="creator-reminder-subject" className="text-sm font-semibold">Tiêu đề</label>
                <Input id="creator-reminder-subject" value={reminderDraft.title} onChange={(event) => setReminderDraft((current) => current ? { ...current, title: event.target.value } : current)} maxLength={120} disabled={reminderDraft.locked || reminderPending} />
                <p className="text-right text-xs text-muted-foreground">{reminderDraft.title.length}/120</p>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="creator-reminder-body" className="text-sm font-semibold">Nội dung</label>
                <Textarea id="creator-reminder-body" value={reminderDraft.body} onChange={(event) => setReminderDraft((current) => current ? { ...current, body: event.target.value } : current)} maxLength={1000} rows={5} disabled={reminderDraft.locked || reminderPending} />
                <p className="text-right text-xs text-muted-foreground">{reminderDraft.body.length}/1000</p>
              </div>
              {reminderError ? <p role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">{reminderError}</p> : null}
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReminderOpen(false)} disabled={reminderPending}>Hủy</Button>
            <Button type="button" onClick={() => void sendReminder()} disabled={!reminderDraft || reminderPending || !reminderDraft.title.trim() || !reminderDraft.body.trim()}>
              {reminderPending ? <><Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />Đang gửi...</> : <><Bell className="mr-2 size-4" aria-hidden="true" />Gửi lời nhắc</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
