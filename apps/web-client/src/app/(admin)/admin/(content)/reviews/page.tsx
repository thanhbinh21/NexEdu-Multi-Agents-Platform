'use client';

import { useEffect, useState, useCallback } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { ChevronLeft, ChevronRight, Flag, MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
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
import { ConfirmDialog } from '@/components/ui/dialog';
import { toast } from '@/components/ui/toast';
import { getAdminReviews, flagAdminReview } from '@/app/actions/admin';
import type { AdminReviewDto, PaginationDto } from '@/app/actions/admin/types';

function StarRating({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-amber-500">
      {Array.from({ length: 5 }).map((_, i) => (
        <span key={i} className={i < rating ? 'opacity-100' : 'opacity-25'}>
          ★
        </span>
      ))}
    </span>
  );
}

export default function AdminReviewsPage() {
  const [reviews, setReviews] = useState<AdminReviewDto[]>([]);
  const [pagination, setPagination] = useState<PaginationDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [flagFilter, setFlagFilter] = useState('');
  const [moderationReason, setModerationReason] = useState('');
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void | boolean | Promise<void | boolean>;
    variant: 'danger' | 'default';
  }>({ isOpen: false, title: '', message: '', onConfirm: () => {}, variant: 'default' });

  const fetchReviews = useCallback(async () => {
    setLoading(true);
    setError('');
    const res = await getAdminReviews({
      page,
      limit: 10,
      isFlagged: flagFilter === 'true' ? true : flagFilter === 'false' ? false : undefined,
    });
    if (res.success && res.data) {
      setReviews(res.data.reviews);
      setPagination(res.data.pagination);
    } else {
      setError(res.message || 'Không thể tải danh sách đánh giá.');
    }
    setLoading(false);
  }, [page, flagFilter]);

  useEffect(() => {
    return scheduleTask(() => void fetchReviews());
  }, [fetchReviews]);

  useEffect(() => {
    return scheduleTask(() => setPage(1));
  }, [flagFilter]);

  const handleToggleFlag = (reviewId: string, currentFlagged: boolean) => {
    const nextFlagged = !currentFlagged;
    const reason = moderationReason.trim();
    if (reason.length < 5) {
      toast('error', 'Thiếu lý do moderation', 'Nhập lý do tối thiểu 5 ký tự trước khi thay đổi trạng thái review.');
      return;
    }
    setConfirmDialog({
      isOpen: true,
      title: nextFlagged ? 'Gắn cờ đánh giá' : 'Bỏ cờ đánh giá',
      message: nextFlagged
        ? 'Bạn có chắc muốn gắn cờ đánh giá này để đưa vào luồng kiểm duyệt?'
        : 'Bạn có chắc muốn bỏ cờ đánh giá này?',
      variant: nextFlagged ? 'danger' : 'default',
      onConfirm: async () => {
        setActionLoading(true);
        try {
          const res = await flagAdminReview(reviewId, nextFlagged, reason, `admin-review:${reviewId}:${nextFlagged ? 'HIDE' : 'REINSTATE'}:${Date.now()}`);
          if (res.success) {
            toast('success', nextFlagged ? 'Đã gắn cờ đánh giá' : 'Đã bỏ cờ đánh giá');
            fetchReviews();
            return true;
          }
          toast('error', 'Cập nhật đánh giá thất bại', res.message || 'Vui lòng thử lại.');
          return false;
        } finally {
          setActionLoading(false);
        }
      },
    });
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Kiểm duyệt"
        title="Quản lý đánh giá"
        description="Kiểm duyệt, ẩn và khôi phục các đánh giá theo chính sách nền tảng."
        variant="workspace"
      />

      {error && <div className="rounded-xl border border-destructive/50 bg-destructive/10 p-4 text-sm font-semibold text-destructive">{error}</div>}

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="text-base font-bold text-foreground">Danh sách đánh giá</CardTitle>
            <div className="w-full sm:w-56">
              <Select
                aria-label="Lọc đánh giá gắn cờ"
                value={flagFilter}
                onChange={(e) => setFlagFilter(e.target.value)}
                options={[
                  { label: 'Tất cả đánh giá', value: '' },
                  { label: 'Đã gắn cờ', value: 'true' },
                  { label: 'Chưa gắn cờ', value: 'false' },
                ]}
              />
            </div>
            <div className="w-full sm:w-80">
              <Input
                aria-label="Lý do moderation"
                placeholder="Lý do moderation (bắt buộc)"
                value={moderationReason}
                onChange={(event) => setModerationReason(event.target.value)}
                maxLength={1000}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-5">
          {loading ? (
            <LoadingState title="Đang tải danh sách đánh giá..." />
          ) : error && reviews.length === 0 ? (
            <ErrorState title="Chưa thể tải danh sách đánh giá" description={error} onRetry={() => void fetchReviews()} />
          ) : reviews.length === 0 ? (
            <EmptyState
              icon={MessageSquare}
              title="Không tìm thấy đánh giá nào"
              description="Hiện tại không có đánh giá nào phù hợp với bộ lọc."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/70">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-white/50 hover:bg-transparent">
                    <TableHead className="font-bold text-muted-foreground">Khóa học</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Người đánh giá</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Điểm</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Nội dung</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Trạng thái</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Ngày</TableHead>
                    <TableHead className="font-bold text-muted-foreground text-right">Hành động</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reviews.map((r) => {
                    const isHidden = r.moderationStatus === 'HIDDEN' || (r.moderationStatus === undefined && r.isFlagged);
                    return (
                    <TableRow key={r.id} className="border-b border-white/40 hover:bg-white/50">
                      <TableCell className="max-w-44 truncate font-bold text-foreground">
                        {r.course?.title || r.courseTitle || 'Khóa học'}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {r.user?.name || r.userName || 'Học viên'}
                      </TableCell>
                      <TableCell>
                        <StarRating rating={r.rating} />
                      </TableCell>
                      <TableCell className="max-w-64 truncate text-xs text-foreground font-medium">
                        {r.comment || 'Không có bình luận'}
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          status={isHidden ? 'HIDDEN' : 'VISIBLE'}
                          customLabel={isHidden ? 'HIDDEN' : 'VISIBLE'}
                          size="sm"
                        />
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {new Date(r.createdAt).toLocaleDateString('vi-VN')}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant={isHidden ? 'outline' : 'secondary'}
                            size="sm"
                            className="rounded-xl text-xs font-semibold gap-1 bg-white/70 shadow-xs"
                            onClick={() => handleToggleFlag(r.id, isHidden)}
                          >
                            <Flag className="size-3" />
                            {isHidden ? 'Khôi phục' : 'Ẩn review'}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                    );
                  })}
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
                  className="rounded-xl text-xs bg-white/70 shadow-xs"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <ChevronLeft className="size-4 mr-1" /> Trước
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-xl text-xs bg-white/70 shadow-xs"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Sau <ChevronRight className="size-4 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        onClose={() => setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.message}
        variant={confirmDialog.variant}
        loading={actionLoading}
      />
    </div>
  );
}


