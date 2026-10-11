'use client';

import { useEffect, useMemo, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import {
  ArrowDownToLine,
  Bell,
  CheckCircle2,
  CreditCard,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';
import { StatusMessage } from '@/components/ui/status-message';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import {
  createInstructorPayoutAction,
  getInstructorEarningsAction,
  getInstructorEarningsSummaryAction,
  getInstructorPayoutCapabilityAction,
  getInstructorPayoutProfileAction,
  getMyInstructorPayoutsAction,
  saveInstructorPayoutProfileAction,
  type InstructorEarningDto,
  type InstructorEarningsSummary,
  type InstructorPayoutDto,
} from '@/app/actions/instructor';

function formatVND(value: number) {
  return `${Math.round(value).toLocaleString('vi-VN')} đ`;
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Có lỗi xảy ra. Vui lòng thử lại.';
}

function validateBankProfile(params: { bankAccount: string; bankName: string; accountHolder: string }) {
  const bankAccount = params.bankAccount.trim();
  if (!/^[0-9]{8,20}$/.test(bankAccount)) {
    return 'Số tài khoản chỉ gồm 8-20 chữ số.';
  }
  if (params.bankName.trim().length < 2) {
    return 'Tên ngân hàng phải có ít nhất 2 ký tự.';
  }
  if (params.accountHolder.trim().length < 2) {
    return 'Tên chủ tài khoản phải có ít nhất 2 ký tự.';
  }
  return '';
}

export default function InstructorChannelSettingsPage() {
  const [summary, setSummary] = useState<InstructorEarningsSummary | null>(null);
  const [earnings, setEarnings] = useState<InstructorEarningDto[] | null>(null);
  const [payouts, setPayouts] = useState<InstructorPayoutDto[] | null>(null);
  const [payoutCapability, setPayoutCapability] = useState<{ enabled: boolean } | null>(null);
  const [payoutProfileLoaded, setPayoutProfileLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [requestingPayout, setRequestingPayout] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [bankAccount, setBankAccount] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [bankAccountMasked, setBankAccountMasked] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('');

  async function loadData() {
    setLoading(true);
    setLoadError('');
    setSummary(null);
    setEarnings(null);
    setPayouts(null);
    setPayoutCapability(null);
    setPayoutProfileLoaded(false);
    setBankName('');
    setAccountHolder('');
    setBankAccountMasked('');
    try {
      const [summaryRes, earningsRes, profileRes, payoutsRes, capabilityRes] = await Promise.all([
        getInstructorEarningsSummaryAction(),
        getInstructorEarningsAction(),
        getInstructorPayoutProfileAction(),
        getMyInstructorPayoutsAction(),
        getInstructorPayoutCapabilityAction(),
      ]);
      const failures: string[] = [];

      if (summaryRes.success && summaryRes.data) {
        setSummary(summaryRes.data);
        setPayoutAmount(summaryRes.data.availableBalance > 0 ? String(Math.floor(summaryRes.data.availableBalance)) : '');
      } else {
        failures.push(summaryRes.message || 'Không thể tải tổng thu nhập.');
      }
      if (earningsRes.success && earningsRes.data) setEarnings(earningsRes.data);
      else failures.push(earningsRes.message || 'Không thể tải danh sách earning.');
      if (payoutsRes.success && payoutsRes.data) setPayouts(payoutsRes.data);
      else failures.push(payoutsRes.message || 'Không thể tải lịch sử payout.');
      if (capabilityRes.success && capabilityRes.data) setPayoutCapability(capabilityRes.data);
      else failures.push(capabilityRes.message || 'Không thể xác minh payout capability.');
      if (profileRes.success) {
        setPayoutProfileLoaded(true);
        if (profileRes.data) {
          setBankName(profileRes.data.bankName);
          setAccountHolder(profileRes.data.accountHolder);
          setBankAccountMasked(profileRes.data.bankAccountMasked);
        }
      } else {
        failures.push(profileRes.message || 'Không thể tải hồ sơ ngân hàng.');
      }
      setLoadError(failures.join(' '));
    } catch {
      setSummary(null);
      setEarnings(null);
      setPayouts(null);
      setPayoutCapability(null);
      setPayoutProfileLoaded(false);
      setLoadError('Không tải được dữ liệu thanh toán. Hãy kiểm tra kết nối rồi làm mới trang.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    return scheduleTask(() => void loadData());
  }, []);

  const hasPendingPayout = useMemo(() => (payouts ?? []).some((item) => item.status === 'PENDING'), [payouts]);
  const parsedPayoutAmount = Number(payoutAmount || 0);
  const recentEarnings = (earnings ?? []).slice(0, 5);
  const payoutBlockReason = useMemo(() => {
    if (!payoutCapability) return 'Chưa xác minh được khả năng rút tiền. Hãy thử tải lại trước khi gửi yêu cầu.';
    if (!payoutCapability.enabled) return 'Tính năng tạo payout hiện chưa được bật trong pilot settlement.';
    if (!summary || summary.availableBalance <= 0) return 'Chưa có số dư khả dụng để rút.';
    if (!payoutProfileLoaded) return 'Không thể xác minh hồ sơ ngân hàng. Tải lại trước khi gửi yêu cầu.';
    if (!bankAccountMasked) return 'Vui lòng lưu thông tin ngân hàng trước khi rút tiền.';
    if (payouts === null) return 'Không thể xác minh yêu cầu payout đang chờ. Tải lại trước khi gửi yêu cầu mới.';
    if (hasPendingPayout) return 'Bạn đang có một yêu cầu rút tiền chờ xử lý.';
    if (!Number.isFinite(parsedPayoutAmount) || parsedPayoutAmount <= 0) return 'Nhập số tiền muốn rút lớn hơn 0.';
    if (parsedPayoutAmount > summary.availableBalance) return 'Số tiền rút không được vượt quá số dư khả dụng.';
    return '';
  }, [bankAccountMasked, hasPendingPayout, parsedPayoutAmount, payoutCapability, payoutProfileLoaded, payouts, summary]);
  const canRequestPayout = payoutCapability?.enabled === true && !payoutBlockReason && !requestingPayout;

  async function savePayoutProfile() {
    setStatusMessage(null);
    if (!payoutProfileLoaded) {
      setStatusMessage({ type: 'error', message: 'Chưa xác minh được hồ sơ ngân hàng. Làm mới dữ liệu trước khi lưu.' });
      return;
    }
    const validationMessage = validateBankProfile({ bankAccount, bankName, accountHolder });
    if (validationMessage) {
      setStatusMessage({ type: 'error', message: validationMessage });
      toast('error', 'Thông tin ngân hàng chưa hợp lệ', validationMessage);
      return;
    }

    setSaving(true);
    try {
      const result = await saveInstructorPayoutProfileAction({
        bankAccount: bankAccount.trim(),
        bankName: bankName.trim(),
        accountHolder: accountHolder.trim(),
      });
      if (result.success && result.data) {
        setStatusMessage({ type: 'success', message: 'Đã lưu thông tin nhận thanh toán.' });
        toast('success', 'Đã lưu thông tin nhận thanh toán');
        setBankAccount('');
        setBankAccountMasked(result.data.bankAccountMasked);
      } else {
        const message = result.message || 'Không thể lưu thông tin nhận thanh toán.';
        setStatusMessage({ type: 'error', message });
        toast('error', 'Lưu thông tin thất bại', message);
      }
    } catch (error) {
      const message = getErrorMessage(error);
      setStatusMessage({ type: 'error', message });
      toast('error', 'Lưu thông tin thất bại', message);
    } finally {
      setSaving(false);
    }
  }

  async function requestPayout() {
    if (!canRequestPayout) return false;
    setStatusMessage(null);
    setRequestingPayout(true);
    try {
      const result = await createInstructorPayoutAction(parsedPayoutAmount);
      if (result.success) {
        setStatusMessage({ type: 'success', message: 'Đã tạo yêu cầu rút tiền. Admin sẽ xử lý và cập nhật trạng thái tại đây.' });
        toast('success', 'Đã tạo yêu cầu rút tiền');
        await loadData();
        return true;
      } else {
        const message = result.message || 'Không thể tạo yêu cầu rút tiền.';
        setStatusMessage({ type: 'error', message });
        toast('error', 'Tạo yêu cầu rút tiền thất bại', message);
        return false;
      }
    } catch (error) {
      const message = getErrorMessage(error);
      setStatusMessage({ type: 'error', message });
      toast('error', 'Tạo yêu cầu rút tiền thất bại', message);
      return false;
    } finally {
      setRequestingPayout(false);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Doanh thu & thanh toán"
        title="Kênh thanh toán"
        description="Theo dõi thu nhập từ đơn hàng, quản lý tài khoản nhận tiền và gửi yêu cầu rút số dư khả dụng."
        variant="workspace"
        actions={
          <Button
            type="button"
            variant="outline"
            className="rounded-xl font-semibold bg-white/70 shadow-xs"
            onClick={() => void loadData()}
            disabled={loading}
          >
            {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <RefreshCw className="mr-2 size-4" />}
            Làm mới
          </Button>
        }
      />

      <div className="space-y-6">
        {statusMessage && <StatusMessage type={statusMessage.type} message={statusMessage.message} />}
        {loadError && <StatusMessage type="error" message={loadError} />}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Số dư khả dụng"
            value={loading ? '...' : (summary ? formatVND(summary.availableBalance) : '—')}
            hint={payoutCapability?.enabled === true
              ? 'Payout đang bật; yêu cầu còn phụ thuộc số dư, hồ sơ và xử lý của admin.'
              : payoutCapability === null
                ? 'Chưa xác minh được khả năng rút tiền.'
                : 'Payout chưa được bật; số dư chưa thể rút qua sản phẩm.'}
            icon={<Wallet className="size-5" />}
            tone="success"
          />
          <MetricCard
            label="Đã rút"
            value={loading ? '...' : (summary ? formatVND(summary.withdrawnBalance) : '—')}
            hint="Payout đã chi trả"
            icon={<ArrowDownToLine className="size-5" />}
            tone="default"
          />
          <MetricCard
            label="Tổng thu nhập"
            value={loading ? '...' : (summary ? formatVND(summary.totalEarned) : '—')}
            hint="Net earning sau phí"
            icon={<ShieldCheck className="size-5" />}
            tone="primary"
          />
          <MetricCard
            label="Đơn hàng"
            value={loading ? '...' : (summary ? summary.totalOrders.toLocaleString('vi-VN') : '—')}
            hint="Đơn có earning chưa được đánh dấu hoàn tiền"
            icon={<CreditCard className="size-5" />}
            tone="default"
          />
        </div>

        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" />
              <CardTitle className="text-base font-bold text-foreground">Luồng thu nhập</CardTitle>
            </div>
            <CardDescription className="text-xs text-muted-foreground">
              Mỗi đơn hàng hoàn tất sẽ tạo earning. Khi earning ở trạng thái khả dụng, bạn có thể gửi yêu cầu payout.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 pt-5 md:grid-cols-4">
            {[
              ['1', 'Đơn hàng hoàn tất', 'Học viên thanh toán thành công.'],
              ['2', 'Ghi nhận earning', 'Tỷ lệ phí được lưu theo từng đơn và hiển thị trong chi tiết earning.'],
              ['3', 'Số dư khả dụng', 'Khoản đủ điều kiện sẽ cộng vào balance.'],
              ['4', 'Yêu cầu rút tiền', 'Admin duyệt, từ chối hoặc đánh dấu đã chi trả.'],
            ].map(([step, title, description]) => (
              <div key={step} className="glass-panel rounded-xl border-white/70 p-3.5">
                <div className="mb-2 flex size-7 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{step}</div>
                <p className="text-sm font-bold text-foreground">{title}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
          <Card className="glass-panel rounded-2xl border-white/70">
            <CardHeader className="border-b border-white/50 pb-4">
              <div className="flex items-center gap-2">
                <CreditCard className="size-4 text-primary" />
                <CardTitle className="text-base font-bold text-foreground">Thông tin nhận thanh toán</CardTitle>
              </div>
              <CardDescription className="text-xs text-muted-foreground">
                Tài khoản ngân hàng được dùng khi admin xử lý payout. Số tài khoản đầy đủ chỉ gửi qua API khi bạn lưu.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 pt-5">
              {bankAccountMasked ? (
                <div className="rounded-xl border border-emerald-300/70 bg-emerald-50/60 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                  Đang lưu: {bankName} - {bankAccountMasked} - {accountHolder}
                </div>
              ) : !payoutProfileLoaded ? (
                <div role="status" className="rounded-xl border border-amber-300/70 bg-amber-50/60 px-3.5 py-2.5 text-xs font-semibold text-amber-800">
                  {loading ? 'Đang tải hồ sơ ngân hàng...' : 'Không xác minh được hồ sơ ngân hàng. Làm mới dữ liệu trước khi lưu thay đổi.'}
                </div>
              ) : (
                <div className="rounded-xl border border-amber-300/70 bg-amber-50/60 px-3.5 py-2.5 text-xs font-semibold text-amber-800">
                  Bạn cần lưu thông tin ngân hàng trước khi rút tiền.
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label htmlFor="bank-account" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Số tài khoản</label>
                  <Input
                    id="bank-account"
                    inputMode="numeric"
                    placeholder="VD: 1234567890"
                    value={bankAccount}
                    onChange={(event) => setBankAccount(event.target.value.replace(/\D/g, ''))}
                    className="rounded-xl"
                  />
                  <p className="text-[11px] text-muted-foreground">8-20 chữ số, không nhập dấu cách.</p>
                </div>
                <div className="space-y-2">
                  <label htmlFor="bank-name" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Tên ngân hàng</label>
                  <Input id="bank-name" placeholder="VD: Vietcombank" value={bankName} onChange={(event) => setBankName(event.target.value)} className="rounded-xl" />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <label htmlFor="account-holder" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Tên chủ tài khoản</label>
                  <Input
                    id="account-holder"
                    placeholder="VD: NGUYEN VAN A"
                    value={accountHolder}
                    onChange={(event) => setAccountHolder(event.target.value)}
                    className="rounded-xl"
                  />
                </div>
              </div>
              <Button
                type="button"
                className="rounded-xl font-bold shadow-xs"
                onClick={savePayoutProfile}
                disabled={saving || !payoutProfileLoaded || !bankAccount || !bankName.trim() || !accountHolder.trim()}
              >
                {saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : <CheckCircle2 className="mr-2 size-4" />}
                Lưu thông tin ngân hàng
              </Button>
            </CardContent>
          </Card>

          <Card className="glass-panel rounded-2xl border-white/70">
            <CardHeader className="border-b border-white/50 pb-4">
              <div className="flex items-center gap-2">
                <ArrowDownToLine className="size-4 text-primary" />
                <CardTitle className="text-base font-bold text-foreground">Payout capability</CardTitle>
              </div>
              <CardDescription className="text-xs text-muted-foreground">
                Earnings trong pilot là read-only; payout chỉ khả dụng khi capability được bật.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 pt-5">
              {payoutCapability?.enabled !== true ? (
                <div className="rounded-xl border border-amber-300/70 bg-amber-50/60 p-4 text-sm text-amber-900">
                  <p className="font-bold">
                    {loading ? 'Đang kiểm tra payout capability' : payoutCapability === null ? 'Không kiểm tra được payout capability' : 'Payout chưa khả dụng trong pilot'}
                  </p>
                  <p className="mt-1 text-xs">
                    {payoutCapability === null
                      ? 'Trạng thái rút tiền chưa được xác minh. Hãy thử tải lại trước khi dựa vào số dư.'
                      : 'Earnings vẫn được ghi nhận. Tính năng tạo payout chỉ khả dụng sau khi capability được bật.'}
                  </p>
                </div>
              ) : (
                <>
              <div className="glass-panel rounded-xl border-white/70 p-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Tối đa có thể rút</p>
                <p className="text-2xl font-bold text-emerald-600">{summary ? formatVND(summary.availableBalance) : '...'}</p>
              </div>
              <div className="space-y-2">
                <label htmlFor="payout-amount" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Số tiền muốn rút</label>
                <Input
                  id="payout-amount"
                  type="number"
                  min={0}
                  max={summary?.availableBalance ?? 0}
                  value={payoutAmount}
                  onChange={(event) => setPayoutAmount(event.target.value)}
                  placeholder="Nhập số tiền"
                  className="rounded-xl"
                />
              </div>
              {payoutBlockReason && (
                <div className="rounded-xl border border-amber-300/70 bg-amber-50/60 px-3.5 py-2.5 text-xs font-semibold text-amber-800">
                  {payoutBlockReason}
                </div>
              )}
              <Button type="button" className="w-full rounded-xl font-bold shadow-xs" disabled={!canRequestPayout} onClick={() => setConfirmOpen(true)}>
                {requestingPayout ? <Loader2 className="mr-2 size-4 animate-spin" /> : <ArrowDownToLine className="mr-2 size-4" />}
                Gửi yêu cầu rút tiền
              </Button>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <Card className="glass-panel rounded-2xl border-white/70">
            <CardHeader className="border-b border-white/50 pb-4">
              <div className="flex items-center gap-2">
                <Wallet className="size-4 text-primary" />
                <CardTitle className="text-base font-bold text-foreground">Lịch sử rút tiền</CardTitle>
              </div>
              <CardDescription className="text-xs text-muted-foreground">Nếu yêu cầu bị từ chối, lý do từ admin sẽ hiển thị ngay dưới giao dịch.</CardDescription>
            </CardHeader>
            <CardContent className="pt-5">
              {loading ? (
                <LoadingState title="Đang tải lịch sử payout..." />
              ) : payouts === null ? (
                <p role="status" className="text-sm text-muted-foreground">Không tải được lịch sử payout. Làm mới trang để thử lại.</p>
              ) : payouts.length === 0 ? (
                <EmptyState
                  icon={Wallet}
                  compact
                  title="Chưa có yêu cầu rút tiền"
                  description="Khi có số dư khả dụng, hãy gửi payout để admin xử lý."
                />
              ) : (
                <div className="overflow-hidden rounded-xl border border-white/70">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-b border-white/50 hover:bg-transparent">
                        <TableHead className="font-bold text-muted-foreground">Số tiền</TableHead>
                        <TableHead className="font-bold text-muted-foreground">Ngày gửi</TableHead>
                        <TableHead className="font-bold text-muted-foreground">Trạng thái</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {payouts.map((item) => (
                        <TableRow key={item.id} className="border-b border-white/40 hover:bg-white/50">
                          <TableCell className="align-top">
                            <p className="font-bold text-foreground">{formatVND(item.amount)}</p>
                            <p className="text-[11px] text-muted-foreground">{item.bankAccountMasked}</p>
                            {item.adminNote && <p className="mt-1 text-[11px] font-medium text-rose-600">Lý do/Ghi chú: {item.adminNote}</p>}
                          </TableCell>
                          <TableCell className="align-top text-xs text-muted-foreground">{new Date(item.createdAt).toLocaleDateString('vi-VN')}</TableCell>
                          <TableCell className="align-top">
                            <StatusBadge status={item.status} size="sm" />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="glass-panel rounded-2xl border-white/70">
            <CardHeader className="border-b border-white/50 pb-4">
              <CardTitle className="text-base font-bold text-foreground">Earning gần đây</CardTitle>
              <CardDescription className="text-xs text-muted-foreground">Danh sách khoản thu net từ các đơn hàng đã hoàn tất.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 pt-5">
              {loading ? (
                <LoadingState title="Đang tải earning..." />
              ) : earnings === null ? (
                <p role="status" className="text-sm text-muted-foreground">Không tải được earning. Làm mới trang để thử lại.</p>
              ) : recentEarnings.length === 0 ? (
                <EmptyState
                  icon={ShieldCheck}
                  compact
                  title="Chưa có earning nào"
                  description="Khi học viên thanh toán khóa học của bạn, khoản thu sẽ xuất hiện tại đây."
                />
              ) : (
                recentEarnings.map((earning) => (
                  <div key={earning.id} className="glass-panel rounded-xl border-white/70 p-3.5 transition-all duration-normal hover:-translate-y-0.5 hover:shadow-glass">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-bold text-foreground">{formatVND(earning.netAmount)}</p>
                      <StatusBadge status={earning.status} size="sm" />
                    </div>
                    <p className="mt-1 text-xs font-semibold text-muted-foreground">
                      Đơn {earning.orderId.slice(0, 8)} · Phí nền tảng {formatVND(earning.platformFee)} ({Math.round(earning.platformFeePct * 100)}%)
                    </p>
                    {earning.orderStatus === 'REFUNDED' && earning.status === 'WITHDRAWN' && (
                      <p role="status" className="mt-2 text-xs font-semibold text-amber-800">
                        Đơn đã hoàn tiền sau payout. Số tiền đã trả chưa được tự trừ và cần đối soát riêng.
                      </p>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Bell className="size-4 text-primary" />
              <CardTitle className="text-base font-bold text-foreground">Thông báo payout</CardTitle>
            </div>
            <CardDescription className="text-xs text-muted-foreground">
              Khi admin duyệt, từ chối hoặc đánh dấu đã chi trả payout, thông báo sẽ xuất hiện trong chuông thông báo và trạng thái trên trang này sẽ cập nhật sau khi làm mới.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>

      <ConfirmDialog
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={requestPayout}
        title="Gửi yêu cầu rút tiền?"
        message={`Bạn sẽ gửi yêu cầu rút ${formatVND(parsedPayoutAmount)} về tài khoản ${bankAccountMasked}. Trong thời gian chờ xử lý, bạn không thể tạo thêm yêu cầu payout mới.`}
        confirmLabel="Gửi yêu cầu"
        loadingLabel="Đang gửi..."
        loading={requestingPayout}
      />
    </div>
  );
}
