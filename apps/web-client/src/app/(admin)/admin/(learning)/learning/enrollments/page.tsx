'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  GitBranch,
  GraduationCap,
  ShieldCheck,
} from 'lucide-react';
import {
  getAdminAssessmentAttemptsAction,
  getAdminEnrollmentDetailAction,
  getAdminLearningEnrollmentsAction,
  getAdminLearningLearnerDetailAction,
  getAdminLearningLearnersAction,
  getAdminPersonalRoadmapsAction,
  type AdminAssessmentAttemptItemDto,
  type AdminEnrollmentDetailDto,
  type AdminEnrollmentItemDto,
  type AdminLearningLearnerDetailDto,
  type AdminLearningLearnerItemDto,
  type AdminPersonalRoadmapItemDto,
} from '@/app/actions/admin/learning';
import type { PaginationDto } from '@/app/actions/admin/types';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminDataState, AdminDrawer, AdminToolbar } from '@/components/admin/admin-primitives';
import { toast } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { SoftSelect } from '@/components/ui/soft-select';
import { StatusBadge } from '@/components/ui/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DEFAULT_ADMIN_TIME_ZONE } from '@/lib/admin-time';

type LearningTab = 'learners' | 'enrollments' | 'roadmaps' | 'assessments';

const ICT_DATE_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: DEFAULT_ADMIN_TIME_ZONE,
  dateStyle: 'short',
  timeStyle: 'short',
});

export default function AdminLearningEnrollmentsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: LearningTab =
    rawTab === 'enrollments' || rawTab === 'roadmaps' || rawTab === 'assessments'
      ? rawTab
      : 'learners';

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<PaginationDto | null>(null);

  const [enrollments, setEnrollments] = useState<AdminEnrollmentItemDto[]>([]);
  const [learners, setLearners] = useState<AdminLearningLearnerItemDto[]>([]);
  const [roadmaps, setRoadmaps] = useState<AdminPersonalRoadmapItemDto[]>([]);
  const [assessments, setAssessments] = useState<AdminAssessmentAttemptItemDto[]>([]);
  const [learnerDetailOpen, setLearnerDetailOpen] = useState(false);
  const [learnerDetailLoading, setLearnerDetailLoading] = useState(false);
  const [learnerDetailError, setLearnerDetailError] = useState<string | null>(null);
  const [learnerDetailId, setLearnerDetailId] = useState<string | null>(null);
  const [learnerDetail, setLearnerDetail] = useState<AdminLearningLearnerDetailDto | null>(null);
  const [enrollmentDetailOpen, setEnrollmentDetailOpen] = useState(false);
  const [enrollmentDetailLoading, setEnrollmentDetailLoading] = useState(false);
  const [enrollmentDetailError, setEnrollmentDetailError] = useState<string | null>(null);
  const [enrollmentDetailId, setEnrollmentDetailId] = useState<string | null>(null);
  const [enrollmentDetail, setEnrollmentDetail] = useState<AdminEnrollmentDetailDto | null>(null);

  async function openLearnerDetail(userId: string) {
    setLearnerDetailId(userId);
    setLearnerDetailOpen(true);
    setLearnerDetail(null);
    setLearnerDetailError(null);
    setLearnerDetailLoading(true);
    const res = await getAdminLearningLearnerDetailAction(userId);
    setLearnerDetailLoading(false);
    if (res.success && res.data) setLearnerDetail(res.data);
    else setLearnerDetailError(res.message || 'Chưa thể tải hồ sơ tiến độ người học.');
  }

  async function openEnrollmentDetail(enrollmentId: string) {
    setEnrollmentDetailId(enrollmentId);
    setEnrollmentDetailOpen(true);
    setEnrollmentDetail(null);
    setEnrollmentDetailError(null);
    setEnrollmentDetailLoading(true);
    const res = await getAdminEnrollmentDetailAction(enrollmentId);
    setEnrollmentDetailLoading(false);
    if (res.success && res.data) {
      setEnrollmentDetail(res.data);
    } else {
      setEnrollmentDetailError(res.message || 'Không tải được chi tiết ghi danh.');
    }
  }

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (activeTab === 'learners') {
        const res = await getAdminLearningLearnersAction({ page, limit: 20, search: search.trim() || undefined });
        if (res.success && res.data) {
          setLearners(res.data.items);
          setPagination(res.data.pagination);
        } else setError(res.message || 'Chưa thể tải danh sách người học.');
      } else if (activeTab === 'enrollments') {
        const res = await getAdminLearningEnrollmentsAction({
          page,
          limit: 20,
          status: statusFilter || undefined,
          search: search.trim() || undefined,
        });
        if (res.success && res.data) {
          setEnrollments(res.data.items);
          setPagination(res.data.pagination);
        } else setError(res.message || 'Chưa thể tải danh sách ghi danh.');
      } else if (activeTab === 'roadmaps') {
        const res = await getAdminPersonalRoadmapsAction({
          page,
          limit: 20,
          status: statusFilter || undefined,
          search: search.trim() || undefined,
        });
        if (res.success && res.data) {
          setRoadmaps(res.data.items);
          setPagination(res.data.pagination);
        } else setError(res.message || 'Chưa thể tải danh sách My Roadmap.');
      } else if (activeTab === 'assessments') {
        const res = await getAdminAssessmentAttemptsAction({
          page,
          limit: 20,
          passed: statusFilter || undefined,
          search: search.trim() || undefined,
        });
        if (res.success && res.data) {
          setAssessments(res.data.items);
          setPagination(res.data.pagination);
        } else setError(res.message || 'Chưa thể tải danh sách đánh giá.');
      }
    } catch {
      setError('Chưa thể tải dữ liệu học tập. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, page, search, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function switchTab(nextTab: LearningTab) {
    setPage(1);
    setStatusFilter('');
    setSearch('');
    const next = new URLSearchParams(searchParams.toString());
    if (nextTab === 'learners') next.delete('tab');
    else next.set('tab', nextTab);
    const qs = next.toString();
    router.replace(`/admin/learning/enrollments${qs ? `?${qs}` : ''}`, { scroll: false });
  }

  const currentItemsLength =
    activeTab === 'learners'
      ? learners.length
      : activeTab === 'enrollments'
        ? enrollments.length
      : activeTab === 'roadmaps'
        ? roadmaps.length
        : assessments.length;

  const isFiltered = Boolean(search.trim() || statusFilter);

  return (
    <div className="space-y-5 pb-4">
      <AdminPageHeader
        eyebrow="Học tập"
        title="Hoạt động theo người học"
        description="Xem quyền ghi danh, My Roadmap, tiến độ kỹ năng và số lượng ghi chú riêng tư dưới dạng metadata; nội dung ghi chú không hiển thị."
      />

      <nav
        aria-label="Phân mục dữ liệu học tập"
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-white/80 bg-card/85 p-1 shadow-xs"
      >
        {[
          { id: 'learners' as const, label: 'Người học', icon: GraduationCap },
          { id: 'enrollments' as const, label: 'Ghi danh', icon: GraduationCap },
          { id: 'roadmaps' as const, label: 'My Roadmap (Chỉ đọc)', icon: GitBranch },
          { id: 'assessments' as const, label: 'Assessment', icon: ClipboardCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-primary/5 hover:text-primary'
              }`}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {activeTab === 'roadmaps' && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-xs text-foreground"
        >
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <p>
            <strong>Chế độ chỉ đọc:</strong> Admin chỉ quan sát cấu trúc tổng quan và liên kết canonical của My Roadmap cá nhân, không chỉnh sửa lộ trình riêng của người học.
          </p>
        </div>
      )}

      <AdminToolbar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Tìm theo mã người dùng, khóa học hoặc ID..."
        filters={
          activeTab === 'enrollments' ? (
            <SoftSelect
              aria-label="Lọc trạng thái ghi danh"
              size="sm"
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={[
                { label: 'Tất cả trạng thái', value: '' },
                { label: 'Đang hiệu lực', value: 'ACTIVE' },
                { label: 'Đã thu hồi', value: 'REVOKED' },
              ]}
            />
          ) : activeTab === 'roadmaps' ? (
            <SoftSelect
              aria-label="Lọc trạng thái My Roadmap"
              size="sm"
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={[
                { label: 'Tất cả trạng thái', value: '' },
                { label: 'Đang hoạt động', value: 'ACTIVE' },
                { label: 'Đã lưu trữ', value: 'ARCHIVED' },
              ]}
            />
          ) : activeTab === 'assessments' ? (
            <SoftSelect
              aria-label="Lọc kết quả đánh giá"
              size="sm"
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={[
                { label: 'Tất cả kết quả', value: '' },
                { label: 'Đạt chuẩn', value: 'true' },
                { label: 'Chưa đạt', value: 'false' },
              ]}
            />
          ) : (
            <SoftSelect
              aria-label="Lọc trạng thái chứng chỉ"
              size="sm"
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              options={[
                { label: 'Tất cả trạng thái', value: '' },
                { label: 'Đã cấp (ISSUED)', value: 'ISSUED' },
                { label: 'Đã thu hồi (REVOKED)', value: 'REVOKED' },
              ]}
            />
          )
        }
        activeChips={[
          ...(search.trim()
            ? [{ key: 'search', label: `Từ khóa: ${search.trim()}`, onRemove: () => setSearch('') }]
            : []),
          ...(statusFilter
            ? [{ key: 'status', label: `Lọc: ${statusFilter}`, onRemove: () => setStatusFilter('') }]
            : []),
        ]}
        onReset={() => {
          setSearch('');
          setStatusFilter('');
          setPage(1);
        }}
      />

      <AdminDataState
        loading={loading}
        error={error}
        onRetry={() => void loadData()}
        empty={!loading && !error && currentItemsLength === 0}
        isFiltered={isFiltered}
        onClearFilters={() => {
          setSearch('');
          setStatusFilter('');
          setPage(1);
        }}
      >
        <Card className="rounded-2xl border-white/80 bg-card/85 shadow-xs">
          <CardContent className="p-0">
            {activeTab === 'learners' && (
              <Table className="min-w-[920px]" aria-label="Hoạt động học tập theo người học">
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Người học</TableHead>
                    <TableHead className="text-xs">Ghi danh</TableHead>
                    <TableHead className="text-xs">My Roadmap</TableHead>
                    <TableHead className="text-xs">Tiến độ kỹ năng</TableHead>
                    <TableHead className="text-xs">Ghi chú riêng</TableHead>
                    <TableHead className="text-xs">Hoạt động gần nhất</TableHead>
                    <TableHead className="text-right text-xs">Chi tiết</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {learners.map((learner) => (
                    <TableRow key={learner.userId}>
                      <TableCell className="text-xs">
                        <Link href={`/admin/users/${learner.userId}`} className="font-semibold text-primary hover:underline">
                          {learner.userId.slice(0, 16)}…
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">
                        {learner.activeEnrollmentsCount} đang hiệu lực · {learner.totalEnrollmentsCount} tổng
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">
                        {learner.activePersonalRoadmapsCount} đang hoạt động · {learner.personalRoadmapsCount} tổng
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">
                        {learner.completedRoadmapItemsCount} hoàn tất · {learner.inProgressRoadmapItemsCount} đang học
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">{learner.personalNotesCount} ghi chú</TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {ICT_DATE_TIME.format(new Date(learner.lastActivityAt))}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button type="button" size="sm" variant="outline" onClick={() => void openLearnerDetail(learner.userId)}>
                          Xem chi tiết
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}

            {activeTab === 'enrollments' && (
              <Table className="min-w-[820px]" aria-label="Danh sách ghi danh">
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Mã ghi danh</TableHead>
                    <TableHead className="text-xs">Người học</TableHead>
                    <TableHead className="text-xs">Khóa học / Phiên bản</TableHead>
                    <TableHead className="text-xs">Hoạt động</TableHead>
                    <TableHead className="text-xs">Trạng thái</TableHead>
                    <TableHead className="text-xs">Ngày ghi danh</TableHead>
                    <TableHead className="text-right text-xs">Chi tiết</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {enrollments.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-mono text-xs">{item.id.slice(0, 8)}…</TableCell>
                      <TableCell className="text-xs">
                        <Link href={`/admin/users/${item.userId}`} className="font-semibold text-primary hover:underline">
                          {item.userId.slice(0, 12)}…
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs">
                        <p className="font-mono">{item.courseId.slice(0, 12)}…</p>
                        <p className="text-[11px] text-muted-foreground">
                          Ver: {item.courseVersionId ? `${item.courseVersionId.slice(0, 8)}…` : 'Mặc định'}
                        </p>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {item._count.lessonProgresses} bài học đã ghi nhận
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={item.revokedAt ? 'REVOKED' : 'ACTIVE'} size="sm" />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {ICT_DATE_TIME.format(new Date(item.enrolledAt))}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button type="button" size="sm" variant="outline" onClick={() => void openEnrollmentDetail(item.id)}>
                          Xem chi tiết
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}

            {activeTab === 'roadmaps' && (
              <Table className="min-w-[780px]" aria-label="Danh sách My Roadmap">
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Tiêu đề lộ trình</TableHead>
                    <TableHead className="text-xs">Chủ sở hữu</TableHead>
                    <TableHead className="text-xs">Canonical nguồn</TableHead>
                    <TableHead className="text-xs">Revision</TableHead>
                    <TableHead className="text-xs">Trạng thái</TableHead>
                    <TableHead className="text-xs">Cập nhật</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {roadmaps.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="text-xs font-semibold">{item.title}</TableCell>
                      <TableCell className="text-xs">
                        <Link href={`/admin/users/${item.ownerId}`} className="font-semibold text-primary hover:underline">
                          {item.ownerId.slice(0, 12)}…
                        </Link>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {item.sourceRoadmapId || 'Tự tạo'}
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">r{item.revision}</TableCell>
                      <TableCell>
                        <StatusBadge status={item.status} size="sm" />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {ICT_DATE_TIME.format(new Date(item.updatedAt))}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}

            {activeTab === 'assessments' && (
              <Table className="min-w-[820px]" aria-label="Danh sách lượt đánh giá">
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Lượt thi</TableHead>
                    <TableHead className="text-xs">Người học</TableHead>
                    <TableHead className="text-xs">Điểm số</TableHead>
                    <TableHead className="text-xs">Trạng thái</TableHead>
                    <TableHead className="text-xs">Kết quả</TableHead>
                    <TableHead className="text-xs">Thời gian</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assessments.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="text-xs">
                        <span className="font-mono">{item.id.slice(0, 8)}…</span>
                        <span className="ml-1.5 text-muted-foreground">(#{item.attemptNumber})</span>
                      </TableCell>
                      <TableCell className="text-xs">
                        <Link
                          href={`/admin/users/${item.enrollment.userId}`}
                          className="font-semibold text-primary hover:underline"
                        >
                          {item.enrollment.userId.slice(0, 12)}…
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs font-semibold tabular-nums">
                        {item.scoreEarned !== null && item.totalPoints !== null
                          ? `${item.scoreEarned}/${item.totalPoints} (${item.percentage ?? 0}%)`
                          : '—'}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={item.status} size="sm" />
                      </TableCell>
                      <TableCell className="text-xs">
                        {item.isPassed === true ? (
                          <span className="font-semibold text-success">Đạt</span>
                        ) : item.isPassed === false ? (
                          <span className="font-semibold text-destructive">Chưa đạt</span>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {ICT_DATE_TIME.format(new Date(item.submittedAt || item.startedAt))}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}

          </CardContent>

          {pagination && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 px-5 py-3.5">
              <p className="text-xs text-muted-foreground">
                Trang {pagination.page} / {pagination.totalPages} · {pagination.total.toLocaleString('vi-VN')} bản ghi
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  Trước
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Sau
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      </AdminDataState>

      <AdminDrawer
        open={enrollmentDetailOpen}
        onOpenChange={setEnrollmentDetailOpen}
        title="Chi tiết ghi danh & tiến độ bài học"
        subtitle={enrollmentDetail ? 'Thông tin ghi danh và trạng thái các bài học đã ghi nhận' : undefined}
        entityId={enrollmentDetail?.id}
      >
        <AdminDataState
          loading={enrollmentDetailLoading}
          error={enrollmentDetailError}
          onRetry={enrollmentDetailId ? () => void openEnrollmentDetail(enrollmentDetailId) : undefined}
        >
          {enrollmentDetail && (
            <div className="space-y-4 text-xs">
              <div className="grid gap-2 rounded-xl border border-border/70 bg-muted/25 p-3 sm:grid-cols-2">
                <div><p className="text-muted-foreground">Order ID</p><p className="font-mono">{enrollmentDetail.orderId || '—'}</p></div>
                <div><p className="text-muted-foreground">Course Version</p><p className="font-mono">{enrollmentDetail.courseVersionId || 'Mặc định'}</p></div>
              </div>
              <div className="space-y-1.5">
                <p className="font-semibold">Tiến độ bài học gần nhất ({enrollmentDetail.lessonProgresses.length})</p>
                {enrollmentDetail.lessonProgresses.slice(0, 15).map((lp) => (
                  <div key={lp.id} className="flex items-center justify-between rounded-lg border px-2.5 py-1.5">
                    <span className="font-mono">{lp.lessonId}</span>
                    <StatusBadge status={lp.isCompleted ? 'COMPLETED' : 'IN_PROGRESS'} size="sm" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </AdminDataState>
      </AdminDrawer>

      <AdminDrawer
        open={learnerDetailOpen}
        onOpenChange={setLearnerDetailOpen}
        title="Hoạt động của người học"
        subtitle={learnerDetail ? `Người học · ${learnerDetail.userId}` : undefined}
        entityId={learnerDetail?.userId}
      >
        <AdminDataState
          loading={learnerDetailLoading}
          error={learnerDetailError}
          onRetry={learnerDetailId ? () => void openLearnerDetail(learnerDetailId) : undefined}
        >
          {learnerDetail && (
            <div className="space-y-4 text-xs">
              <div className="grid gap-2 rounded-xl border border-border/70 bg-muted/25 p-3 sm:grid-cols-2">
                <div><p className="text-muted-foreground">Mục kỹ năng hoàn tất</p><p className="font-semibold tabular-nums">{learnerDetail.roadmapItemProgressSummary.completedCount}</p></div>
                <div><p className="text-muted-foreground">Mục kỹ năng đang học</p><p className="font-semibold tabular-nums">{learnerDetail.roadmapItemProgressSummary.inProgressCount}</p></div>
                <div><p className="text-muted-foreground">Mục kỹ năng đang học (learning)</p><p className="font-semibold tabular-nums">{learnerDetail.roadmapItemProgressSummary.learningCount}</p></div>
                <div><p className="text-muted-foreground">Mục kỹ năng đã ôn tập</p><p className="font-semibold tabular-nums">{learnerDetail.roadmapItemProgressSummary.reviewedCount}</p></div>
              </div>

              <section className="space-y-2" aria-labelledby="learner-roadmaps-heading">
                <h3 id="learner-roadmaps-heading" className="font-semibold">My Roadmap ({learnerDetail.personalRoadmaps.length})</h3>
                {learnerDetail.personalRoadmaps.map((roadmap) => (
                  <div key={roadmap.id} className="space-y-2 rounded-xl border border-border/70 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold">{roadmap.title}</p>
                      <StatusBadge status={roadmap.status} size="sm" />
                    </div>
                    <p className="text-muted-foreground">Revision {roadmap.revision} · Nguồn: {roadmap.sourceRoadmapId || 'Tự tạo'}</p>
                    <p className="text-muted-foreground">
                      {roadmap.itemProgressSummary.completedCount} hoàn tất · {roadmap.itemProgressSummary.inProgressCount} đang học · {roadmap.itemProgressSummary.totalItems} mục
                    </p>
                    <p className="text-muted-foreground">Ghi chú cá nhân: {roadmap.notesCount} mục metadata; nội dung được ẩn.</p>
                  </div>
                ))}
              </section>

              <section className="space-y-2" aria-labelledby="learner-enrollments-heading">
                <h3 id="learner-enrollments-heading" className="font-semibold">Ghi danh ({learnerDetail.enrollments.length})</h3>
                {learnerDetail.enrollments.map((enrollment) => (
                  <div key={enrollment.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2">
                    <span className="font-mono">{enrollment.courseId.slice(0, 16)}… · {enrollment.lessonProgressesCount} bài học</span>
                    <StatusBadge status={enrollment.revokedAt ? 'REVOKED' : 'ACTIVE'} size="sm" />
                  </div>
                ))}
              </section>
            </div>
          )}
        </AdminDataState>
      </AdminDrawer>
    </div>
  );
}
