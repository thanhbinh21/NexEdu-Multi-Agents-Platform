'use client';

import { useEffect, useMemo, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { CheckCircle2, ChevronLeft, ChevronRight, Clock, DollarSign, Search, Wallet, XCircle } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { StatusBadge } from '@/components/ui/status-badge';
import { toast } from '@/components/ui/toast';
import { getAdminPayoutsAction, updateAdminPayoutAction, type AdminPayoutDto } from '@/app/actions/admin';
import type { PaginationDto } from '@/app/actions/admin/types';

type PayoutAction = 'APPROVED' | 'REJECTED' | 'PAID';

export default function AdminPayoutsPage() {
  const [items, setItems] = useState<AdminPayoutDto[]>([]);
  const [pagination, setPagination] = useState<PaginationDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [instructorFilter, setInstructorFilter] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    payout: AdminPayoutDto | null;
    nextStatus: PayoutAction | null;
  }>({ isOpen: false, payout: null, nextStatus: null });

  async function fetchPayouts() {
    setLoading(true);
    setError('');
    const result = await getAdminPayoutsAction({
      page,
      limit: 10,
      status: statusFilter || undefined,
      instructorId: instructorFilter.trim() || undefined,
    });
    if (result.success && result.data) {
      setItems(result.data.items);
      setPagination(result.data.pagination);
    } else {
      setError(result.message || 'Không thể tải danh sách yêu cầu rút tiền.');
    }
    setLoading(false);
  }

  useEffect(() => {
    return scheduleTask(() => void fetchPayouts());
  }, [page, statusFilter, instructorFilter]);

  useEffect(() => {
    return scheduleTask(() => setPage(1));
  }, [statusFilter, instructorFilter]);

  const summary = useMemo(() => {
    const pending = items.filter((item) => item.status === 'PENDING').length;
    const approved = items.filter((item) => item.status === 'APPROVED').length;
    const amount = items.reduce((sum, item) => (item.status === 'PENDING' ? sum + item.amount : sum), 0);
    return { pending, approved, amount };
  }, [items]);

  function openUpdateConfirm(payout: AdminPayoutDto, nextStatus: PayoutAction) {
    if (nextStatus === 'REJECTED' && rejectReason.trim().length < 10) {
      toast('error', 'Thiếu lý do từ chối', 'Lý do từ chối cần ít nhất 10 ký tự để Creator hiểu cách xử lý tiếp.');
      return;
    }
    setConfirmDialog({ isOpen: true, payout, nextStatus });
  }

  async function submitUpdate() {
    if (!confirmDialog.payout || !confirmDialog.nextStatus) return false;
    setActionLoading(true);
    try {
      const result = await updateAdminPayoutAction(
        confirmDialog.payout.id,
        confirmDialog.nextStatus,
        confirmDialog.nextStatus === 'REJECTED' ? rejectReason.trim() : undefined,
      );

      if (!result.success) {
        toast('error', 'Cập nhật payout thất bại', result.message || 'Vui lòng thử lại.');
        return false;
      }

      const successTitle =
        confirmDialog.nextStatus === 'REJECTED'
          ? 'Đã từ chối yêu cầu rút tiền'
          : confirmDialog.nextStatus === 'PAID'
            ? 'Đã đánh dấu chi trả'
            : 'Đã duyệt yêu cầu rút tiền';
      toast('success', successTitle, 'Thao tác đã được ghi audit log.');
      setRejectReason('');
      await fetchPayouts();
      return true;
    } finally {
      setActionLoading(false);
    }
  }

  const formatMoney = (value: number) => `${value.toLocaleString('vi-VN')} đ`;
  const dialogTitle =
    confirmDialog.nextStatus === 'REJECTED'
      ? 'Từ chối yêu cầu rút tiền'
      : confirmDialog.nextStatus === 'PAID'
        ? 'Xác nhận đã chi trả'
        : 'Duyệt yêu cầu rút tiền';

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Tài chính"
        title="Quản lý rút tiền"
        description="Duyệt, từ chối hoặc xác nhận đã chi trả các yêu cầu rút tiền của Creator. Từ chối phải có lý do rõ ràng."
        variant="workspace"
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Đang chờ duyệt"
          value={loading ? '...' : String(summary.pending)}
          hint="Trong trang hiện tại"
          icon={<Clock className="size-5" />}
          tone={summary.pending > 0 ? 'warning' : 'default'}
        />
        <MetricCard
          label="Đã duyệt chờ chi"
          value={loading ? '...' : String(summary.approved)}
          hint="Cần đối soát ngân hàng"
          icon={<CheckCircle2 className="size-5" />}
          tone="primary"
        />
        <MetricCard
          label="Số tiền chờ duyệt"
          value={loading ? '...' : formatMoney(summary.amount)}
          hint="Tổng PENDING đang hiển thị"
          icon={<DollarSign className="size-5" />}
          tone="default"
        />
        <MetricCard
          label="Tổng kết quả"
          value={pagination?.total ?? items.length}
          hint="Theo bộ lọc hiện tại"
          icon={<Wallet className="size-5" />}
          tone="default"
        />
      </div>

      {error && <div className="rounded-xl border border-destructive/50 bg-destructive/10 p-4 text-sm font-semibold text-destructive">{error}</div>}

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader className="border-b border-white/50 pb-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle className="text-base font-bold text-foreground">Danh sách yêu cầu rút tiền</CardTitle>
              <CardDescription className="text-xs text-muted-foreground">Ưu tiên xử lý PENDING, sau đó đối soát các yêu cầu đã duyệt.</CardDescription>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input placeholder="Lọc theo instructorId" className="h-10 rounded-xl pl-9" value={instructorFilter} onChange={(event) => setInstructorFilter(event.target.value)} />
              </div>
              <Select
                aria-label="Lọc theo trạng thái"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                options={[
                  { label: 'Tất cả trạng thái', value: '' },
                  { label: 'Chờ xử lý', value: 'PENDING' },
                  { label: 'Đã duyệt', value: 'APPROVED' },
                  { label: 'Từ chối', value: 'REJECTED' },
                  { label: 'Đã chi trả', value: 'PAID' },
                ]}
              />
              <Input placeholder="Lý do từ chối payout" className="h-10 rounded-xl" value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} />
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-5">
          {loading ? (
            <LoadingState title="Đang tải yêu cầu rút tiền..." />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="Không có yêu cầu rút tiền"
              description="Không tìm thấy yêu cầu rút tiền phù hợp với bộ lọc hiện tại."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/70">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-white/50 hover:bg-transparent">
                    <TableHead className="font-bold text-muted-foreground">Creator</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Số tiền</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Tài khoản</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Trạng thái</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Xử lý</TableHead>
                    <TableHead className="font-bold text-muted-foreground">Ngày tạo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((payout) => (
                    <TableRow key={payout.id} className="border-b border-white/40 hover:bg-white/50">
                      <TableCell className="align-top">
                        <div className="space-y-0.5">
                          <p className="font-bold text-foreground">{payout.instructorName || payout.instructorId}</p>
                          <p className="text-xs text-muted-foreground">{payout.instructorEmail || payout.instructorId}</p>
                        </div>
                      </TableCell>
                      <TableCell className="align-top font-bold text-foreground">{formatMoney(payout.amount)}</TableCell>
                      <TableCell className="align-top font-mono text-xs text-muted-foreground">{payout.bankAccountMasked}</TableCell>
                      <TableCell className="align-top"><StatusBadge status={payout.status} size="sm" /></TableCell>
                      <TableCell className="align-top">
                        <div className="flex flex-wrap items-center gap-2">
                          {payout.status === 'PENDING' && (
                            <>
                              <Button size="sm" className="rounded-xl gap-1 text-xs font-bold shadow-xs" disabled={actionLoading} onClick={() => openUpdateConfirm(payout, 'APPROVED')}>
                                <CheckCircle2 className="size-3.5" />
                                Duyệt
                              </Button>
                              <Button size="sm" variant="destructive" className="rounded-xl gap-1 text-xs font-bold shadow-xs" disabled={actionLoading} onClick={() => openUpdateConfirm(payout, 'REJECTED')}>
                                <XCircle className="size-3.5" />
                                Từ chối
                              </Button>
                            </>
                          )}
                          {payout.status === 'APPROVED' && (
                            <Button size="sm" variant="outline" className="rounded-xl text-xs font-semibold bg-white/70 shadow-xs" disabled={actionLoading} onClick={() => openUpdateConfirm(payout, 'PAID')}>
                              Đã chi trả
                            </Button>
                          )}
                          {!['PENDING', 'APPROVED'].includes(payout.status) && (
                            <span className="text-xs text-muted-foreground">Không còn thao tác</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="align-top whitespace-nowrap text-xs text-muted-foreground">{new Date(payout.createdAt).toLocaleString('vi-VN')}</TableCell>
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
                <Button variant="outline" size="sm" className="rounded-xl text-xs bg-white/70 shadow-xs" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>
                  <ChevronLeft className="size-4 mr-1" /> Trước
                </Button>
                <Button variant="outline" size="sm" className="rounded-xl text-xs bg-white/70 shadow-xs" disabled={page >= pagination.totalPages} onClick={() => setPage((current) => current + 1)}>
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
        onConfirm={submitUpdate}
        title={dialogTitle}
        message={`Bạn có chắc muốn chuyển yêu cầu này sang trạng thái ${confirmDialog.nextStatus ?? ''}? Thao tác sẽ được ghi audit log và gửi thông báo liên quan nếu backend cấu hình.`}
        variant={confirmDialog.nextStatus === 'REJECTED' ? 'danger' : 'default'}
        confirmLabel={confirmDialog.nextStatus === 'REJECTED' ? 'Từ chối' : 'Xác nhận'}
        loading={actionLoading}
      />
    </div>
  );
}
