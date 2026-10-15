'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { scheduleTask } from '@/lib/schedule-task';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  GitCompare,
  Layers,
  RefreshCw,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/status-badge';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { Pagination } from '@/components/ui/pagination';
import { toast } from '@/components/ui/toast';
import { getAdminCourseModerationHistory, getAdminCourses, updateAdminCourseStatus } from '@/app/actions/admin';
import {
  listAdminCourseSubmissionsAction,
  type CourseReviewSubmissionDto,
} from '@/app/actions/creator-course';
import { CreatorResourceMappingReview } from '@/components/admin/creator-resource-mapping-review';
import type { AdminCourseDto, PaginationDto } from '@/app/actions/admin/types';

export default function AdminCoursesPage() {
  const [activeTab, setActiveTab] = useState<'submissions' | 'mappings' | 'catalog'>('submissions');

  // Submissions Queue State
  const [submissions, setSubmissions] = useState<CourseReviewSubmissionDto[]>([]);
  const [submissionPage, setSubmissionPage] = useState(1);
  const [submissionPagination, setSubmissionPagination] = useState<{ page: number; limit: number; total: number; totalPages: number } | null>(null);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);
  const [submissionStatusFilter, setSubmissionStatusFilter] = useState('SUBMITTED');
  const [submissionsError, setSubmissionsError] = useState('');

  // Catalog / Existing Published Courses State
  const [courses, setCourses] = useState<AdminCourseDto[]>([]);
  const [pagination, setPagination] = useState<PaginationDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [moderationReason, setModerationReason] = useState('');
  const moderationReasonRef = useRef('');
  const [historyCourse, setHistoryCourse] = useState<{ id: string; title: string } | null>(null);
  const [moderationHistory, setModerationHistory] = useState<
    Array<{ id: string; actorId: string; actorRole: string; fromStatus: string; toStatus: string; reason: string; createdAt: string }>
  >([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState('');
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void | boolean | Promise<void | boolean>;
    variant: 'danger' | 'default';
    confirmLabel?: string;
  }>({ isOpen: false, title: '', message: '', onConfirm: () => {}, variant: 'default' });

  const clearSelection = () => setSelectedCourseIds([]);
  const updateModerationReason = (reason: string) => {
    moderationReasonRef.current = reason;
    setModerationReason(reason);
  };

  // Fetch Submissions Queue
  const fetchSubmissions = useCallback(async () => {
    setSubmissionsLoading(true);
    setSubmissionsError('');
    try {
      const result = await listAdminCourseSubmissionsAction({
        page: submissionPage,
        status: submissionStatusFilter || undefined,
        limit: 50,
      });
      if (result.success && result.data) {
        const lastPage = result.data.pagination.totalPages;
        if (submissionPage > Math.max(1, lastPage)) {
          setSubmissionPage(Math.max(1, lastPage));
          return;
        }
        setSubmissions(result.data.submissions || []);
        setSubmissionPagination(result.data.pagination);
      } else {
        setSubmissionsError(result.message || 'Không thể tải danh sách bản gửi kiểm duyệt.');
      }
    } catch {
      setSubmissionsError('Lỗi kết nối khi tải danh sách bản gửi.');
    } finally {
      setSubmissionsLoading(false);
    }
  }, [submissionPage, submissionStatusFilter]);

  useEffect(() => {
    if (activeTab === 'submissions') {
      return scheduleTask(() => void fetchSubmissions());
    }
  }, [activeTab, fetchSubmissions]);

  // Fetch Catalog Courses
  const fetchCourses = useCallback(async () => {
    setLoading(true);
    setError('');
    const result = await getAdminCourses({
      page,
      limit: 10,
      search: search || undefined,
      status: statusFilter || undefined,
    });
    if (result.success && result.data) {
      setCourses(result.data.courses);
      setPagination(result.data.pagination);
    } else {
      setError(result.message || 'Không thể tải danh sách khóa học.');
    }
    setLoading(false);
  }, [page, search, statusFilter]);

  useEffect(() => {
    if (activeTab === 'catalog') {
      return scheduleTask(() => void fetchCourses());
    }
  }, [activeTab, fetchCourses]);

  useEffect(() => {
    return scheduleTask(() => setPage(1));
  }, [search, statusFilter]);

  useEffect(() => {
    return scheduleTask(clearSelection);
  }, [page, search, statusFilter]);

  function toggleCourseSelection(courseId: string) {
    setSelectedCourseIds((current) =>
      current.includes(courseId) ? current.filter((id) => id !== courseId) : [...current, courseId],
    );
  }

  function toggleSelectAll() {
    if (selectedCourseIds.length === courses.length) {
      clearSelection();
      return;
    }
    setSelectedCourseIds(courses.map((course) => course.id));
  }

  function handleArchive(courseId: string, courseTitle: string) {
    const meta = {
      title: 'Ẩn khóa học khỏi marketplace',
      verb: 'ẩn',
      variant: 'danger' as const,
      confirmLabel: 'Ẩn nội dung',
    };

    setConfirmDialog({
      isOpen: true,
      title: meta.title,
      message: `Bạn có chắc muốn ${meta.verb} khóa học "${courseTitle}"?`,
      variant: meta.variant,
      confirmLabel: meta.confirmLabel,
      onConfirm: async () => {
        const reason = moderationReasonRef.current.trim();
        if (reason.length < 5) return false;
        setActionLoading(true);
        try {
          const result = await updateAdminCourseStatus(courseId, 'ARCHIVED', reason);
          if (result.success) {
            toast('success', 'Đã ẩn nội dung', 'Nội dung đã được đưa khỏi marketplace theo policy.');
            await fetchCourses();
            return true;
          }
          toast('error', 'Cập nhật khóa học thất bại', result.message || 'Vui lòng thử lại.');
          return false;
        } finally {
          setActionLoading(false);
        }
      },
    });
    updateModerationReason('');
  }

  async function archiveCourses(courseIds: string[], reason: string): Promise<boolean> {
    setBulkLoading(true);
    try {
      const results = await Promise.all(
        courseIds.map((courseId) => updateAdminCourseStatus(courseId, 'ARCHIVED', reason)),
      );
      const failedIds = courseIds.filter((_, index) => !results[index].success);
      await fetchCourses();
      if (failedIds.length > 0) {
        toast(
          'error',
          'Một số khóa học chưa được cập nhật',
          `${failedIds.length} thao tác thất bại. Chỉ các mục chưa xác nhận còn được chọn.`,
        );
        setSelectedCourseIds(failedIds);
        setConfirmDialog((current) => ({
          ...current,
          title: 'Thử lại các khóa học chưa xác nhận',
          message: `Chỉ ${failedIds.length} thao tác chưa được xác nhận sẽ được gửi lại.`,
          onConfirm: () => {
            const retryReason = moderationReasonRef.current.trim();
            if (retryReason.length < 5) return false;
            return archiveCourses(failedIds, retryReason);
          },
        }));
        return false;
      }
      toast('success', 'Đã cập nhật các khóa học đã chọn');
      clearSelection();
      return true;
    } finally {
      setBulkLoading(false);
    }
  }

  function handleBulkArchive() {
    if (selectedCourseIds.length === 0) return;
    setConfirmDialog({
      isOpen: true,
      title: 'Ẩn nhiều khóa học',
      message: `Bạn có chắc muốn ẩn ${selectedCourseIds.length} khóa học đã chọn khỏi marketplace?`,
      variant: 'danger',
      confirmLabel: 'Ẩn nội dung',
      onConfirm: async () => {
        const reason = moderationReasonRef.current.trim();
        if (reason.length < 5) return false;
        return archiveCourses([...selectedCourseIds], reason);
      },
    });
    updateModerationReason('');
  }

  function formatPrice(price: number | null | undefined) {
    if (!price || price === 0) return 'Miễn phí';
    return `${price.toLocaleString('vi-VN')} đ`;
  }

  async function viewModerationHistory(course: AdminCourseDto) {
    setHistoryCourse({ id: course.id, title: course.title });
    setHistoryLoading(true);
    const result = await getAdminCourseModerationHistory(course.id);
    setModerationHistory(result.success && result.data ? result.data : []);
    setHistoryLoading(false);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Kiểm duyệt & Quản trị"
        title="Vận hành nội dung Creator"
        description="Kiểm duyệt bản gửi khóa học mới, xét duyệt đề xuất liên kết Roadmap Item và quản lý nội dung công khai."
        variant="workspace"
      />

      {/* Navigation Tabs */}
      <div role="group" aria-label="Chế độ quản trị nội dung" className="flex flex-wrap gap-2 border-b border-border/80 pb-2">
        <Button
          type="button"
          variant={activeTab === 'submissions' ? 'default' : 'ghost'}
          size="sm"
          className="rounded-xl text-xs font-bold"
          onClick={() => setActiveTab('submissions')}
          aria-pressed={activeTab === 'submissions'}
        >
          <Clock className="mr-1.5 size-3.5" />
          Hàng đợi kiểm duyệt (Submissions)
        </Button>
        <Button
          type="button"
          variant={activeTab === 'mappings' ? 'default' : 'ghost'}
          size="sm"
          className="rounded-xl text-xs font-bold"
          onClick={() => setActiveTab('mappings')}
          aria-pressed={activeTab === 'mappings'}
        >
          <Layers className="mr-1.5 size-3.5" />
          Duyệt liên kết Roadmap
        </Button>
        <Button
          type="button"
          variant={activeTab === 'catalog' ? 'default' : 'ghost'}
          size="sm"
          className="rounded-xl text-xs font-bold"
          onClick={() => setActiveTab('catalog')}
          aria-pressed={activeTab === 'catalog'}
        >
          <BookOpen className="mr-1.5 size-3.5" />
          Danh mục nội dung (Catalog)
        </Button>
      </div>

      {/* TAB 1: Submissions Queue */}
      {activeTab === 'submissions' && (
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base font-bold text-foreground">
                  Hàng đợi bản gửi kiểm duyệt
                </CardTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Các bản nháp do Creator gửi duyệt để công khai lên nền tảng.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-full sm:w-56">
                  <Select
                    aria-label="Lọc trạng thái bản gửi"
                    value={submissionStatusFilter}
                    onChange={(e) => { setSubmissionPage(1); setSubmissionStatusFilter(e.target.value); }}
                    options={[
                      { label: 'Chờ duyệt (SUBMITTED)', value: 'SUBMITTED' },
                      { label: 'Đã duyệt (APPROVED)', value: 'APPROVED' },
                      { label: 'Yêu cầu sửa (CHANGES_REQUESTED)', value: 'CHANGES_REQUESTED' },
                      { label: 'Đã từ chối (REJECTED)', value: 'REJECTED' },
                      { label: 'Tất cả trạng thái', value: '' },
                    ]}
                  />
                </div>
                <Button type="button" variant="outline" size="sm" className="text-xs font-semibold" onClick={() => void fetchSubmissions()}>
                  <RefreshCw className="mr-1.5 size-3.5" /> Làm mới
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="pt-5">
            {submissionsError && (
              <div className="mb-4 rounded-xl border border-destructive/50 bg-destructive/10 p-3 text-xs font-semibold text-destructive">
                {submissionsError}
              </div>
            )}

            {submissionsLoading ? (
              <LoadingState title="Đang tải danh sách bản gửi…" />
            ) : submissions.length === 0 ? (
              <EmptyState
                icon={Clock}
                title="Không có bản gửi nào"
                description="Hiện không có bản gửi nào trong trạng thái đã chọn."
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-white/70">
                <Table>
                  <TableHeader>
                    <TableRow className="border-b border-white/50 hover:bg-transparent">
                      <TableHead className="font-bold text-muted-foreground">Khóa học</TableHead>
                      <TableHead className="font-bold text-muted-foreground">Revision</TableHead>
                      <TableHead className="font-bold text-muted-foreground">Người gửi</TableHead>
                      <TableHead className="font-bold text-muted-foreground">Trạng thái</TableHead>
                      <TableHead className="font-bold text-muted-foreground">Ngày gửi</TableHead>
                      <TableHead className="font-bold text-muted-foreground text-right">
                        Hành động
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {submissions.map((sub) => (
                      <TableRow key={sub.id} className="border-b border-white/40 hover:bg-white/50">
                        <TableCell className="max-w-60 truncate font-bold text-foreground">
                          {sub.course?.title || sub.courseId}
                        </TableCell>
                        <TableCell className="text-xs font-mono text-muted-foreground">
                          r{sub.revision}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {sub.submittedBy}
                        </TableCell>
                        <TableCell>
                          <StatusBadge
                            status={sub.status}
                            customLabel={
                              sub.status === 'SUBMITTED'
                                ? 'Chờ duyệt'
                                : sub.status === 'APPROVED'
                                ? 'Đã duyệt'
                                : sub.status === 'CHANGES_REQUESTED'
                                ? 'Yêu cầu sửa'
                                : sub.status === 'REJECTED'
                                ? 'Từ chối'
                                : sub.status
                            }
                          />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {new Date(sub.createdAt).toLocaleDateString('vi-VN')}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            asChild
                            size="sm"
                            variant="outline"
                            className="rounded-xl bg-white/70 text-xs font-bold shadow-xs"
                          >
                            <Link href={`/admin/courses/submissions/${sub.id}`}>
                              <GitCompare className="mr-1.5 size-3.5" />
                              Kiểm duyệt
                            </Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            {!submissionsLoading && !submissionsError && submissionPagination && submissionPagination.totalPages > 1 && (
              <div className="mt-4 flex flex-col gap-2 border-t border-border/60 pt-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-muted-foreground">Trang {submissionPagination.page} / {submissionPagination.totalPages} ({submissionPagination.total} bản gửi)</p>
                <Pagination page={submissionPagination.page} totalPages={submissionPagination.totalPages} onPageChange={setSubmissionPage} />
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 2: Roadmap Resource Mapping Review */}
      {activeTab === 'mappings' && (
        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <CardTitle className="text-base font-bold text-foreground">
              Xét duyệt đề xuất liên kết Roadmap Item
            </CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Duyệt các bài học hoặc tài nguyên do Creator đề xuất gắn vào lộ trình học chuẩn của NexEdu.
            </p>
          </CardHeader>
          <CardContent className="pt-5">
            <CreatorResourceMappingReview />
          </CardContent>
        </Card>
      )}

      {/* TAB 3: Catalog (Original Courses Operations) */}
      {activeTab === 'catalog' && (
        <>
          {error && (
            <div className="rounded-xl border border-destructive/50 bg-destructive/10 p-4 text-sm font-semibold text-destructive">
              {error}
            </div>
          )}

          <Card className="glass-panel rounded-2xl border-white/70">
            <CardHeader className="border-b border-white/50 pb-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <CardTitle className="text-base font-bold text-foreground">
                  Danh mục khóa học công khai
                </CardTitle>
                {selectedCourseIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">
                      Đã chọn {selectedCourseIds.length}
                    </span>
                    <Button
                      size="sm"
                      variant="destructive"
                      className="rounded-xl text-xs font-bold shadow-xs"
                      disabled={bulkLoading}
                      onClick={handleBulkArchive}
                    >
                      Ẩn đã chọn
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-xl text-xs font-semibold"
                      onClick={clearSelection}
                    >
                      Bỏ chọn
                    </Button>
                  </div>
                )}
              </div>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Tìm theo tên khóa học..."
                    className="h-10 rounded-xl pl-9"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
                <div className="w-full sm:w-56">
                  <Select
                    aria-label="Lọc theo trạng thái"
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                    options={[
                      { label: 'Tất cả trạng thái', value: '' },
                      { label: 'Bản nháp', value: 'DRAFT' },
                      { label: 'Đã xuất bản', value: 'PUBLISHED' },
                      { label: 'Đã lưu trữ', value: 'ARCHIVED' },
                    ]}
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-5">
              {loading ? (
                <LoadingState title="Đang tải danh sách khóa học..." />
              ) : courses.length === 0 ? (
                <EmptyState
                  icon={BookOpen}
                  title="Không tìm thấy khóa học nào"
                  description="Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái."
                />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-white/70">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-b border-white/50 hover:bg-transparent">
                        <TableHead className="w-10">
                          <input
                            type="checkbox"
                            checked={courses.length > 0 && selectedCourseIds.length === courses.length}
                            onChange={toggleSelectAll}
                            aria-label="Chọn tất cả khóa học"
                            className="rounded border-zinc-300"
                          />
                        </TableHead>
                        <TableHead className="font-bold text-muted-foreground">Tiêu đề</TableHead>
                        <TableHead className="font-bold text-muted-foreground">Danh mục</TableHead>
                        <TableHead className="font-bold text-muted-foreground">Trạng thái</TableHead>
                        <TableHead className="font-bold text-muted-foreground">Giá</TableHead>
                        <TableHead className="font-bold text-muted-foreground">Ghi danh</TableHead>
                        <TableHead className="font-bold text-muted-foreground">Ngày tạo</TableHead>
                        <TableHead className="font-bold text-muted-foreground text-right">
                          Hành động
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {courses.map((course) => (
                        <TableRow key={course.id} className="border-b border-white/40 hover:bg-white/50">
                          <TableCell className="align-middle">
                            <input
                              type="checkbox"
                              checked={selectedCourseIds.includes(course.id)}
                              onChange={() => toggleCourseSelection(course.id)}
                              aria-label={`Chọn khóa học ${course.title}`}
                              className="rounded border-zinc-300"
                            />
                          </TableCell>
                          <TableCell className="max-w-60 truncate font-bold text-foreground">
                            {course.title}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {typeof course.category === 'string'
                              ? course.category
                              : course.category?.name ?? '-'}
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={course.status || 'DRAFT'} size="sm" />
                          </TableCell>
                          <TableCell className="text-xs font-semibold text-foreground">
                            {formatPrice(course.price)}
                          </TableCell>
                          <TableCell className="text-xs font-bold text-foreground">
                            {course._count?.enrollments ?? course.enrollmentCount ?? 0}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {new Date(course.createdAt).toLocaleDateString('vi-VN')}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-2">
                              {course.status !== 'ARCHIVED' && (
                                <Button
                                  variant="destructive"
                                  size="sm"
                                  className="rounded-xl text-xs font-bold shadow-xs"
                                  disabled={actionLoading}
                                  onClick={() => handleArchive(course.id, course.title)}
                                >
                                  Ẩn
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                className="rounded-xl bg-white/70 text-xs font-semibold shadow-xs"
                                onClick={() => void viewModerationHistory(course)}
                              >
                                Lịch sử
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              {pagination && pagination.totalPages > 1 && (
                <div className="mt-6 flex items-center justify-between border-t border-white/50 pt-4">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Trang {pagination.page} / {pagination.totalPages} ({pagination.total} kết quả)
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-xl bg-white/70 text-xs shadow-xs"
                      disabled={page <= 1}
                      onClick={() => setPage((current) => current - 1)}
                    >
                      <ChevronLeft className="mr-1 size-4" /> Trước
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-xl bg-white/70 text-xs shadow-xs"
                      disabled={page >= pagination.totalPages}
                      onClick={() => setPage((current) => current + 1)}
                    >
                      Sau <ChevronRight className="ml-1 size-4" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {historyCourse && (
            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader className="flex flex-row items-start justify-between gap-3 border-b border-white/50 pb-4">
                <div>
                  <CardTitle className="text-base font-bold text-foreground">
                    Lịch sử vận hành: {historyCourse.title}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Lịch sử archive/hide từ course-service, có actor và trace để đối soát.
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="rounded-xl"
                  onClick={() => setHistoryCourse(null)}
                >
                  Đóng
                </Button>
              </CardHeader>
              <CardContent className="pt-5">
                {historyLoading ? (
                  <LoadingState title="Đang tải lịch sử…" />
                ) : moderationHistory.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Chưa có action vận hành.</p>
                ) : (
                  <div className="space-y-3">
                    {moderationHistory.map((action) => (
                      <div
                        key={action.id}
                        className="rounded-xl border border-white/70 bg-white/70 p-3.5 text-sm shadow-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-foreground">
                            {action.fromStatus} → {action.toStatus}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {new Date(action.createdAt).toLocaleString('vi-VN')}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">{action.reason}</p>
                        <p className="mt-2 text-[11px] text-muted-foreground">
                          Actor: {action.actorId} · {action.actorRole}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <ConfirmDialog
            isOpen={confirmDialog.isOpen}
            onClose={() => setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
            onConfirm={() => confirmDialog.onConfirm()}
            title={confirmDialog.title}
            message={confirmDialog.message}
            variant={confirmDialog.variant}
            confirmLabel={confirmDialog.confirmLabel}
            loading={actionLoading}
            confirmationReason={{
              value: moderationReason,
              onChange: updateModerationReason,
              label: 'Lý do ẩn nội dung (bắt buộc)',
            }}
          />
        </>
      )}
    </div>
  );
}
