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
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { StatusBadge } from '@/components/ui/status-badge';
import { toast } from '@/components/ui/toast';
import {
  getAdminPayoutsAction,
  getAdminPayoutTransferDetailsAction,
  markAdminPayoutTransferUncertainAction,
  reconcileAdminPayoutNotSentAction,
  settleAdminPayoutAction,
  startAdminPayoutTransferAction,
  updateAdminPayoutAction,
  type AdminPayoutDto,
  type AdminPayoutTransferDetailsDto,
} from '@/app/actions/admin';
import type { PaginationDto } from '@/app/actions/admin/types';

type PayoutAction = 'APPROVED' | 'REJECTED';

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
  const [transferDialog, setTransferDialog] = useState<{
    payout: AdminPayoutDto;
    details: AdminPayoutTransferDetailsDto;
    attemptId: string | null;
    attemptStatus: string | null;
    settlementReference: string;
    reconciliationReason: string;
    startKey: string;
    settleKey: string;
  } | null>(null);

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
      setError('Không thể tải danh sách yêu cầu rút tiền. Hãy thử lại.');
    }
    setLoading(false);
  }

  useEffect(() => {
    return scheduleTask(() => void fetchPayouts());
  }, [page, statusFilter, instructorFilter]);

  useEffect(() => {
    const timer = window.setInterval(() => void fetchPayouts(), 30_000);
    return () => window.clearInterval(timer);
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

  async function openTransferDialog(payout: AdminPayoutDto) {
    setActionLoading(true);
    const result = await getAdminPayoutTransferDetailsAction(payout.id);
    setActionLoading(false);
    if (!result.success || !result.data) {
      toast('error', 'Chưa tải được thông tin nhận tiền', 'Hãy thử lại hoặc yêu cầu Creator xác nhận lại thông tin ngân hàng.');
      return;
    }
    setTransferDialog({
      payout,
      details: result.data,
      attemptId: payout.lastAttemptId ?? null,
      attemptStatus: payout.lastAttemptStatus ?? null,
      settlementReference: '',
      reconciliationReason: '',
      startKey: crypto.randomUUID(),
      settleKey: crypto.randomUUID(),
    });
  }

  async function startTransfer() {
    if (!transferDialog) return;
    setActionLoading(true);
    try {
      const result = await startAdminPayoutTransferAction(transferDialog.payout.id, transferDialog.startKey);
      if (!result.success || !result.data) {
        toast('error', 'Chưa ghi nhận được lần chuyển', 'Hãy kiểm tra trạng thái yêu cầu rồi thử lại.');
        return;
      }
      setTransferDialog((current) => current ? { ...current, attemptId: result.data!.attemptId, attemptStatus: result.data!.status } : current);
      toast('success', 'Đã ghi nhận lần chuyển', 'Bạn có thể chuyển khoản ngoài hệ thống theo thông tin đã chốt bên dưới.');
      await fetchPayouts();
    } finally {
      setActionLoading(false);
    }
  }

  async function settleTransfer() {
    if (!transferDialog?.attemptId || transferDialog.settlementReference.trim().length < 3) return;
    setActionLoading(true);
    try {
      const result = await settleAdminPayoutAction(
        transferDialog.payout.id,
        transferDialog.settleKey,
        transferDialog.settlementReference.trim(),
      );
      if (!result.success) {
        toast('error', 'Chưa xác nhận được chi trả', 'Kiểm tra mã giao dịch và trạng thái ngân hàng trước khi thử lại.');
        return;
      }
      toast('success', 'Đã xác nhận chi trả', 'Yêu cầu rút tiền đã được cập nhật và lưu nhật ký.');
      setTransferDialog(null);
      await fetchPayouts();
    } finally {
      setActionLoading(false);
    }
  }

  async function markTransferUncertain() {
    if (!transferDialog?.attemptId || transferDialog.reconciliationReason.trim().length < 5) return;
    setActionLoading(true);
    try {
      const result = await markAdminPayoutTransferUncertainAction(
        transferDialog.payout.id,
        transferDialog.attemptId,
        transferDialog.reconciliationReason.trim(),
      );
      if (!result.success) {
        toast('error', 'Chưa cập nhật được trạng thái', 'Hãy tải lại yêu cầu và kiểm tra trước khi thao tác tiếp.');
        return;
      }
      setTransferDialog((current) => current ? { ...current, attemptStatus: 'UNKNOWN' } : current);
      toast('success', 'Đã chuyển sang cần đối soát', 'Khoản tiền vẫn được giữ cho đến khi xác minh xong.');
      await fetchPayouts();
    } finally {
      setActionLoading(false);
    }
  }

  async function reconcileNotSent() {
    if (!transferDialog?.attemptId || transferDialog.reconciliationReason.trim().length < 5) return;
    setActionLoading(true);
    try {
      const result = await reconcileAdminPayoutNotSentAction(
        transferDialog.payout.id,
        transferDialog.attemptId,
        transferDialog.reconciliationReason.trim(),
      );
      if (!result.success) {
        toast('error', 'Chưa hoàn tất đối soát', 'Hãy tải lại yêu cầu và kiểm tra trạng thái trước khi tiếp tục.');
        return;
      }
      setTransferDialog((current) => current ? { ...current, attemptStatus: 'FAILED', attemptId: null, startKey: crypto.randomUUID() } : current);
      toast('success', 'Đã xác nhận chưa chuyển khoản', 'Có thể bắt đầu một lần chuyển mới.');
      await fetchPayouts();
    } finally {
      setActionLoading(false);
    }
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
        toast('error', 'Chưa cập nhật được yêu cầu', 'Hãy tải lại danh sách và thử lại.');
        return false;
      }

      const successTitle =
        confirmDialog.nextStatus === 'REJECTED'
          ? 'Đã từ chối yêu cầu rút tiền'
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
          hint="Yêu cầu đang chờ xử lý trên trang hiện tại"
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
              <Input placeholder="Lọc theo mã Creator" className="h-10 rounded-xl pl-9" value={instructorFilter} onChange={(event) => setInstructorFilter(event.target.value)} />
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
              <Input placeholder="Lý do từ chối yêu cầu" className="h-10 rounded-xl" value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} />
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
                            <Button size="sm" variant="outline" className="rounded-xl text-xs font-semibold bg-white/70 shadow-xs" disabled={actionLoading} onClick={() => void openTransferDialog(payout)}>
                              {payout.lastAttemptStatus === 'UNKNOWN' ? 'Đối soát chuyển khoản' : payout.lastAttemptStatus === 'IN_PROGRESS' ? 'Tiếp tục xử lý' : 'Chuyển khoản'}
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

      <Dialog open={Boolean(transferDialog)} onOpenChange={(open) => { if (!open && !actionLoading) setTransferDialog(null); }} aria-labelledby="payout-transfer-title" aria-describedby="payout-transfer-description">
        {transferDialog && (
          <DialogContent className="max-w-xl" onClose={() => setTransferDialog(null)}>
            <DialogHeader>
              <DialogTitle id="payout-transfer-title">Xử lý chuyển khoản thủ công</DialogTitle>
              <DialogDescription id="payout-transfer-description">
                Xác nhận đúng người nhận và số tiền. Việc chuyển tiền được thực hiện ngoài hệ thống.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4 text-sm">
              <div className="grid gap-3 rounded-xl border border-border/70 bg-muted/30 p-4 sm:grid-cols-2">
                <p><span className="text-muted-foreground">Số tiền:</span> <strong>{formatMoney(transferDialog.details.amount)}</strong></p>
                <p><span className="text-muted-foreground">Ngân hàng:</span> <strong>{transferDialog.details.bankName}</strong></p>
                <p><span className="text-muted-foreground">Số tài khoản:</span> <strong className="font-mono">{transferDialog.details.bankAccount}</strong></p>
                <p><span className="text-muted-foreground">Chủ tài khoản:</span> <strong>{transferDialog.details.accountHolder}</strong></p>
              </div>
              <p className="text-muted-foreground">Trạng thái lần chuyển: <strong className="text-foreground">{transferDialog.attemptStatus ?? 'Chưa bắt đầu'}</strong></p>
              {!transferDialog.attemptId && (
                <Button type="button" disabled={actionLoading} onClick={() => void startTransfer()}>
                  Ghi nhận và bắt đầu lần chuyển
                </Button>
              )}
              {transferDialog.attemptId && (
                <>
                  <div className="space-y-2">
                    <label htmlFor="payout-settlement-reference" className="font-semibold">Mã giao dịch ngân hàng</label>
                    <Input
                      id="payout-settlement-reference"
                      value={transferDialog.settlementReference}
                      onChange={(event) => setTransferDialog((current) => current ? { ...current, settlementReference: event.target.value } : current)}
                      placeholder="Nhập mã giao dịch sau khi ngân hàng xác nhận"
                      autoComplete="off"
                    />
                  </div>
                  <div className="space-y-2">
                    <label htmlFor="payout-reconciliation-reason" className="font-semibold">Ghi chú đối soát</label>
                    <Input
                      id="payout-reconciliation-reason"
                      value={transferDialog.reconciliationReason}
                      onChange={(event) => setTransferDialog((current) => current ? { ...current, reconciliationReason: event.target.value } : current)}
                      placeholder="Ghi ít nhất 5 ký tự khi cần đối soát"
                    />
                  </div>
                  {transferDialog.attemptStatus === 'IN_PROGRESS' && (
                    <Button type="button" variant="outline" disabled={actionLoading || transferDialog.reconciliationReason.trim().length < 5} onClick={() => void markTransferUncertain()}>
                      Kết quả chưa rõ, cần đối soát
                    </Button>
                  )}
                  {transferDialog.attemptStatus === 'UNKNOWN' && (
                    <Button type="button" variant="outline" disabled={actionLoading || transferDialog.reconciliationReason.trim().length < 5} onClick={() => void reconcileNotSent()}>
                      Đã xác minh chưa chuyển khoản
                    </Button>
                  )}
                </>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={actionLoading} onClick={() => setTransferDialog(null)}>Đóng</Button>
              {transferDialog.attemptId && (
                <Button
                  type="button"
                  disabled={actionLoading || transferDialog.settlementReference.trim().length < 3}
                  onClick={() => void settleTransfer()}
                >
                  Xác nhận đã chuyển
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
