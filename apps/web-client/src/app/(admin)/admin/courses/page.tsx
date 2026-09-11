'use client';

import { useCallback, useEffect, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { toast } from '@/components/ui/toast';
import { getAdminCourseModerationHistory, getAdminCourses, updateAdminCourseStatus } from '@/app/actions/admin';
import type { AdminCourseDto, PaginationDto } from '@/app/actions/admin/types';

export default function AdminCoursesPage() {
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
  const [historyCourse, setHistoryCourse] = useState<{ id: string; title: string } | null>(null);
  const [moderationHistory, setModerationHistory] = useState<Array<{ id: string; actorId: string; actorRole: string; fromStatus: string; toStatus: string; reason: string; createdAt: string }>>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState('');
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    variant: 'danger' | 'default';
    confirmLabel?: string;
  }>({ isOpen: false, title: '', message: '', onConfirm: () => {}, variant: 'default' });

  const clearSelection = () => setSelectedCourseIds([]);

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
    return scheduleTask(() => void fetchCourses());
  }, [fetchCourses]);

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
    const meta = { title: 'Ẩn khóa học khỏi marketplace', verb: 'ẩn', variant: 'danger' as const, confirmLabel: 'Ẩn nội dung' };

    setConfirmDialog({
      isOpen: true,
      title: meta.title,
      message: `Bạn có chắc muốn ${meta.verb} khóa học "${courseTitle}"?`,
      variant: meta.variant,
      confirmLabel: meta.confirmLabel,
          onConfirm: async () => {
        if (moderationReason.trim().length < 5) return;
        setActionLoading(true);
        const result = await updateAdminCourseStatus(courseId, 'ARCHIVED', moderationReason.trim());
        setActionLoading(false);
        if (result.success) {
          toast('success', 'Đã ẩn nội dung', 'Nội dung đã được đưa khỏi marketplace theo policy.');
          void fetchCourses();
          return;
        }
        toast('error', 'Cập nhật khóa học thất bại', result.message || 'Vui lòng thử lại.');
      },
    });
    setModerationReason('');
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
        if (moderationReason.trim().length < 5) return;
        setBulkLoading(true);
        try {
          const results = await Promise.all(selectedCourseIds.map((courseId) => updateAdminCourseStatus(courseId, 'ARCHIVED', moderationReason.trim())));
          const failed = results.filter((result) => !result.success);
          if (failed.length > 0) {
            toast('error', 'Một số khóa học chưa được cập nhật', `${failed.length} thao tác thất bại.`);
          } else {
            toast('success', 'Đã cập nhật các khóa học đã chọn');
          }
          clearSelection();
          await fetchCourses();
        } finally {
          setBulkLoading(false);
        }
      },
    });
    setModerationReason('');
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
    <div className="workspace-page">
      <div className="workspace-page-header">
          <h1 className="workspace-page-title">Vận hành nội dung</h1>
        <p className="workspace-page-description">
          Theo dõi nội dung do Creator publish; Admin chỉ can thiệp khi cần ẩn hoặc archive theo policy.
        </p>
      </div>

      {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">{error}</div>}

      <Card className="rounded-2xl border-white/60 bg-white/50 backdrop-blur-md">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <CardTitle className="text-lg">Danh sách khóa học</CardTitle>
            {selectedCourseIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-muted-foreground">Đã chọn {selectedCourseIds.length}</span>
                <Button size="sm" variant="destructive" className="text-xs" disabled={bulkLoading} onClick={handleBulkArchive}>
                  Ẩn đã chọn
                </Button>
                <Button size="sm" variant="ghost" className="text-xs" onClick={clearSelection}>
                  Bỏ chọn
                </Button>
              </div>
            )}
          </div>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Tìm theo tên khóa học..." className="pl-9" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            <select className="rounded-md border border-input bg-background px-3 py-2 text-sm" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="">Tất cả trạng thái</option>
              <option value="DRAFT">Bản nháp</option>
              <option value="PUBLISHED">Đã xuất bản</option>
              <option value="ARCHIVED">Đã lưu trữ</option>
            </select>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, index) => (
                <div key={index} className="h-12 animate-pulse rounded-lg bg-zinc-100" />
              ))}
            </div>
          ) : courses.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Không tìm thấy khóa học nào.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <th className="pb-3 pr-4">
                      <input
                        type="checkbox"
                        checked={courses.length > 0 && selectedCourseIds.length === courses.length}
                        onChange={toggleSelectAll}
                        aria-label="Chọn tất cả khóa học"
                      />
                    </th>
                    <th className="pb-3 pr-4">Tiêu đề</th>
                    <th className="pb-3 pr-4">Danh mục</th>
                    <th className="pb-3 pr-4">Trạng thái</th>
                    <th className="pb-3 pr-4">Giá</th>
                    <th className="pb-3 pr-4">Ghi danh</th>
                    <th className="pb-3 pr-4">Ngày tạo</th>
                    <th className="pb-3">Hành động</th>
                  </tr>
                </thead>
                <tbody>
                  {courses.map((course) => (
                    <tr key={course.id} className="border-b border-zinc-100 transition-colors hover:bg-zinc-50/50">
                      <td className="py-3 pr-4 align-top">
                        <input
                          type="checkbox"
                          checked={selectedCourseIds.includes(course.id)}
                          onChange={() => toggleCourseSelection(course.id)}
                          aria-label={`Chọn khóa học ${course.title}`}
                        />
                      </td>
                      <td className="max-w-50 truncate py-3 pr-4 font-medium">{course.title}</td>
                      <td className="py-3 pr-4 text-muted-foreground">{typeof course.category === 'string' ? course.category : course.category?.name ?? '-'}</td>
                      <td className="py-3 pr-4"><StatusBadge status={course.status || 'DRAFT'} /></td>
                      <td className="py-3 pr-4 text-muted-foreground">{formatPrice(course.price)}</td>
                      <td className="py-3 pr-4 text-muted-foreground">{course._count?.enrollments ?? course.enrollmentCount ?? 0}</td>
                      <td className="py-3 pr-4 text-muted-foreground">{new Date(course.createdAt).toLocaleDateString('vi-VN')}</td>
                      <td className="py-3">
                        <div className="flex items-center gap-2">
                          {course.status !== 'ARCHIVED' && (
                            <Button variant="destructive" size="sm" className="text-xs" disabled={actionLoading} onClick={() => handleArchive(course.id, course.title)}>
                              Ẩn nội dung
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" className="text-xs" onClick={() => void viewModerationHistory(course)}>
                            Lịch sử
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {pagination && pagination.totalPages > 1 && (
            <div className="mt-6 flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Trang {pagination.page} / {pagination.totalPages} ({pagination.total} kết quả)
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>
                  <ChevronLeft className="size-4" /> Trước
                </Button>
                <Button variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((current) => current + 1)}>
                  Sau <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {historyCourse && (
        <Card className="rounded-2xl border-white/60 bg-white/50 backdrop-blur-md">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div>
              <CardTitle className="text-base">Lịch sử vận hành: {historyCourse.title}</CardTitle>
              <p className="text-xs text-muted-foreground">Lịch sử archive/hide từ course-service, có actor và trace để đối soát.</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setHistoryCourse(null)}>Đóng</Button>
          </CardHeader>
          <CardContent>
            {historyLoading ? <p className="text-sm text-muted-foreground">Đang tải lịch sử…</p> : moderationHistory.length === 0 ? <p className="text-sm text-muted-foreground">Chưa có action vận hành.</p> : (
              <div className="space-y-3">
                {moderationHistory.map((action) => (
                  <div key={action.id} className="rounded-xl border border-border/60 bg-white/60 p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold">{action.fromStatus} → {action.toStatus}</span>
                      <span className="text-xs text-muted-foreground">{new Date(action.createdAt).toLocaleString('vi-VN')}</span>
                    </div>
                    <p className="mt-1 text-muted-foreground">{action.reason}</p>
                    <p className="mt-2 text-[11px] text-muted-foreground">Actor: {action.actorId} · {action.actorRole}</p>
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
        onConfirm={async () => {
          await confirmDialog.onConfirm();
        }}
        title={confirmDialog.title}
        message={confirmDialog.message}
        variant={confirmDialog.variant}
        confirmLabel={confirmDialog.confirmLabel}
        loading={actionLoading}
        confirmationReason={{ value: moderationReason, onChange: setModerationReason, label: 'Lý do ẩn nội dung (bắt buộc)' }}
      />
    </div>
  );
}


