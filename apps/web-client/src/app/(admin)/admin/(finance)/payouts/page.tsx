'use client';

import { useEffect, useMemo, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { CheckCircle2, ChevronLeft, ChevronRight, Clock, DollarSign, Search, Wallet, XCircle } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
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
  approveManualAdminPayoutAction,
  updateAdminPayoutAction,
  type AdminPayoutDto,
  type AdminPayoutTransferDetailsDto,
} from '@/app/actions/admin';
import type { PaginationDto } from '@/app/actions/admin/types';

type PayoutAction = 'PAID' | 'REJECTED';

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
  const [bankDetails, setBankDetails] = useState<AdminPayoutTransferDetailsDto | null>(null);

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

  async function openBankDetails(payout: AdminPayoutDto) {
    setActionLoading(true);
    const result = await getAdminPayoutTransferDetailsAction(payout.id).catch(() => null);
    setActionLoading(false);
    if (!result?.success || !result.data) {
      toast('error', 'Chưa tải được thông tin nhận tiền', result?.code === 409
        ? 'Yêu cầu Creator xác nhận lại thông tin ngân hàng.'
        : 'Hãy thử mở lại thông tin ngân hàng.');
      return;
    }
    setBankDetails(result.data);
  }

  async function submitUpdate() {
    if (!confirmDialog.payout || !confirmDialog.nextStatus) return false;
    setActionLoading(true);
    try {
      const result = confirmDialog.nextStatus === 'PAID'
        ? await approveManualAdminPayoutAction(confirmDialog.payout.id)
        : await updateAdminPayoutAction(confirmDialog.payout.id, 'REJECTED', rejectReason.trim());

      if (!result.success) {
        toast('error', 'Chưa cập nhật được yêu cầu', result.code === 503
          ? 'Hiện chưa thể hoàn tất yêu cầu. Hãy thử lại sau.'
          : 'Hãy kiểm tra trạng thái yêu cầu rồi thử lại.');
        return false;
      }

      const successTitle =
        confirmDialog.nextStatus === 'REJECTED'
          ? 'Đã từ chối yêu cầu rút tiền'
          : 'Đã hoàn tất chi trả';
      toast('success', successTitle, 'Creator sẽ nhận được thông báo.');
      setRejectReason('');
      await fetchPayouts();
      return true;
    } catch {
      toast('error', 'Chưa xác nhận được kết quả', 'Hãy tải lại danh sách để kiểm tra trước khi thử lại.');
      return false;
    } finally {
      setActionLoading(false);
    }
  }

  const formatMoney = (value: number) => `${value.toLocaleString('vi-VN')} đ`;
  const dialogTitle =
    confirmDialog.nextStatus === 'REJECTED'
      ? 'Từ chối yêu cầu rút tiền'
      : 'Duyệt và hoàn tất chi trả';

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Tài chính"
        title="Quản lý rút tiền"
        description="Xem thông tin ngân hàng, chuyển khoản bên ngoài và duyệt để hoàn tất yêu cầu rút tiền."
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
          label="Chờ hoàn tất"
          value={loading ? '...' : String(summary.approved)}
          hint="Yêu cầu đã duyệt trước đây"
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
              <CardDescription className="text-xs text-muted-foreground">Xem tài khoản nhận tiền và chỉ duyệt sau khi đã chuyển khoản.</CardDescription>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Lọc theo mã Creator" className="h-10 rounded-xl pl-9" value={instructorFilter} onChange={(event) => setInstructorFilter(event.target.value)} />
              </div>
              <SoftSelect
                aria-label="Lọc theo trạng thái"
                size="sm"
                value={statusFilter}
                onValueChange={setStatusFilter}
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
                          {['PENDING', 'APPROVED'].includes(payout.status) && (
                            <>
                              <Button size="sm" variant="outline" className="rounded-xl text-xs font-semibold" disabled={actionLoading} onClick={() => void openBankDetails(payout)}>
                                Xem thông tin ngân hàng
                              </Button>
                              <Button size="sm" className="rounded-xl gap-1 text-xs font-bold shadow-xs" disabled={actionLoading} onClick={() => openUpdateConfirm(payout, 'PAID')}>
                                <CheckCircle2 className="size-3.5" />
                                {payout.status === 'APPROVED' ? 'Duyệt hoàn tất' : 'Duyệt'}
                              </Button>
                            </>
                          )}
                          {payout.status === 'PENDING' && (
                            <Button size="sm" variant="destructive" className="rounded-xl gap-1 text-xs font-bold shadow-xs" disabled={actionLoading} onClick={() => openUpdateConfirm(payout, 'REJECTED')}>
                              <XCircle className="size-3.5" />
                              Từ chối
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
        message={confirmDialog.nextStatus === 'REJECTED'
          ? 'Creator sẽ nhận được lý do từ chối và số tiền giữ cho yêu cầu này sẽ được hoàn lại vào số dư.'
          : `Chỉ duyệt nếu bạn đã chuyển đúng ${formatMoney(confirmDialog.payout?.amount ?? 0)} đến tài khoản đã lưu. Creator sẽ được thông báo khi yêu cầu hoàn tất.`}
        variant={confirmDialog.nextStatus === 'REJECTED' ? 'danger' : 'default'}
        confirmLabel={confirmDialog.nextStatus === 'REJECTED' ? 'Từ chối' : 'Duyệt và hoàn tất'}
        loading={actionLoading}
      />

      <Dialog open={Boolean(bankDetails)} onOpenChange={(open) => { if (!open) setBankDetails(null); }} aria-labelledby="payout-bank-title" aria-describedby="payout-bank-description">
        {bankDetails && (
          <DialogContent className="max-w-xl" onClose={() => setBankDetails(null)}>
            <DialogHeader>
              <DialogTitle id="payout-bank-title">Thông tin ngân hàng</DialogTitle>
              <DialogDescription id="payout-bank-description">
                Thông tin người nhận được lưu tại thời điểm Creator gửi yêu cầu rút tiền.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 rounded-xl border border-border/70 bg-muted/30 p-4 text-sm sm:grid-cols-2">
              <p><span className="text-muted-foreground">Số tiền:</span> <strong>{formatMoney(bankDetails.amount)}</strong></p>
              <p><span className="text-muted-foreground">Ngân hàng:</span> <strong>{bankDetails.bankName}</strong></p>
              <p><span className="text-muted-foreground">Số tài khoản:</span> <strong className="font-mono">{bankDetails.bankAccount}</strong></p>
              <p><span className="text-muted-foreground">Chủ tài khoản:</span> <strong>{bankDetails.accountHolder}</strong></p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBankDetails(null)}>Đóng</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
