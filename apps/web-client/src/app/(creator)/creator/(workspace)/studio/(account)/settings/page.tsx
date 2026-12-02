'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import {
  ArrowDownToLine,
  BarChart3,
  Bell,
  CheckCircle2,
  ChevronRight,
  Clock,
  Coins,
  CreditCard,
  Loader2,
  RefreshCw,
  ShoppingCart,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/dialog';
import { StatusMessage } from '@/components/ui/status-message';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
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
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';
import { formatDateVi, formatVnd } from '@/lib/format';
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
  return formatVnd(value);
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

function PanelHeader({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Wallet;
  title: string;
  description: string;
}) {
  return (
    <CardHeader className="flex-row items-start gap-3 space-y-0 px-4 pb-0 pt-4">
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/80 bg-primary/10 text-primary">
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <div className="min-w-0 space-y-0.5">
        <h2 className="text-sm font-bold leading-5 text-foreground">{title}</h2>
        <CardDescription className="text-xs leading-5 text-muted-foreground">{description}</CardDescription>
      </div>
    </CardHeader>
  );
}

export default function InstructorChannelSettingsPage() {
  const [summary, setSummary] = useState<InstructorEarningsSummary | null>(null);
  const [earnings, setEarnings] = useState<InstructorEarningDto[] | null>(null);
  const [payouts, setPayouts] = useState<InstructorPayoutDto[] | null>(null);
  const [payoutCapability, setPayoutCapability] = useState<{ enabled: boolean; minimumAmount: number; maximumAmount: number } | null>(null);
  const [payoutProfileLoaded, setPayoutProfileLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [requestingPayout, setRequestingPayout] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const payoutIdempotencyKey = useRef<string | null>(null);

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
        failures.push('Không thể tải tổng thu nhập.');
      }
      if (earningsRes.success && earningsRes.data) setEarnings(earningsRes.data);
      else failures.push('Không thể tải danh sách doanh thu.');
      if (payoutsRes.success && payoutsRes.data) setPayouts(payoutsRes.data);
      else failures.push('Không thể tải lịch sử yêu cầu rút tiền.');
      if (capabilityRes.success && capabilityRes.data) setPayoutCapability(capabilityRes.data);
      else failures.push('Không thể xác minh khả năng rút tiền.');
      if (profileRes.success) {
        setPayoutProfileLoaded(true);
        if (profileRes.data) {
          setBankName(profileRes.data.bankName);
          setAccountHolder(profileRes.data.accountHolder);
          setBankAccountMasked(profileRes.data.bankAccountMasked);
        }
      } else {
        failures.push('Không thể tải hồ sơ ngân hàng.');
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

  const hasPendingPayout = useMemo(() => (payouts ?? []).some((item) => ['PENDING', 'APPROVED'].includes(item.status)), [payouts]);
  const parsedPayoutAmount = Number(payoutAmount || 0);
  const recentEarnings = (earnings ?? []).slice(0, 5);
  const payoutBlockReason = useMemo(() => {
    if (!payoutCapability) return 'Chưa xác minh được khả năng rút tiền. Hãy thử tải lại trước khi gửi yêu cầu.';
    if (!payoutCapability.enabled) return 'Tính năng rút tiền hiện chưa khả dụng.';
    if (!summary || summary.availableBalance <= 0) return 'Chưa có số dư khả dụng để rút.';
    if (!payoutProfileLoaded) return 'Không thể xác minh hồ sơ ngân hàng. Tải lại trước khi gửi yêu cầu.';
    if (!bankAccountMasked) return 'Vui lòng lưu thông tin ngân hàng trước khi rút tiền.';
    if (payouts === null) return 'Không thể xác minh yêu cầu rút tiền đang chờ. Tải lại trước khi gửi yêu cầu mới.';
    if (hasPendingPayout) return 'Bạn đang có một yêu cầu rút tiền chờ xử lý.';
    if (!Number.isFinite(parsedPayoutAmount) || !Number.isInteger(parsedPayoutAmount)) return 'Số tiền rút phải là số VND nguyên.';
    if (parsedPayoutAmount < (payoutCapability?.minimumAmount ?? 50_000)) return `Số tiền rút tối thiểu là ${formatVnd(payoutCapability?.minimumAmount ?? 50_000)}.`;
    if (parsedPayoutAmount > (payoutCapability?.maximumAmount ?? 10_000_000)) return `Số tiền rút tối đa là ${formatVnd(payoutCapability?.maximumAmount ?? 10_000_000)}.`;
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
        const message = result.code === 400
          ? 'Thông tin nhận thanh toán chưa hợp lệ. Hãy kiểm tra lại số tài khoản, tên ngân hàng và tên chủ tài khoản.'
          : safeCreatorActionError(result.code, 'Chưa lưu được thông tin nhận thanh toán. Hãy thử lại.');
        setStatusMessage({ type: 'error', message });
        toast('error', 'Lưu thông tin thất bại', message);
      }
    } catch {
      const message = 'Không thể lưu thông tin nhận thanh toán. Hãy kiểm tra kết nối và thử lại.';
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
      payoutIdempotencyKey.current ??= crypto.randomUUID();
      const result = await createInstructorPayoutAction(parsedPayoutAmount, payoutIdempotencyKey.current);
      if (result.success) {
        payoutIdempotencyKey.current = null;
        setStatusMessage({ type: 'success', message: 'Đã tạo yêu cầu rút tiền. Admin sẽ xử lý và cập nhật trạng thái tại đây.' });
        toast('success', 'Đã tạo yêu cầu rút tiền');
        await loadData();
        return true;
      } else {
        const message = 'Không thể tạo yêu cầu rút tiền. Kiểm tra số dư và trạng thái rồi thử lại.';
        setStatusMessage({ type: 'error', message });
        toast('error', 'Tạo yêu cầu rút tiền thất bại', message);
        return false;
      }
    } catch {
      const message = 'Không thể tạo yêu cầu rút tiền. Kiểm tra số dư và trạng thái rồi thử lại.';
      setStatusMessage({ type: 'error', message });
      toast('error', 'Tạo yêu cầu rút tiền thất bại', message);
      return false;
    } finally {
      setRequestingPayout(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1480px] space-y-4">
      <PageHeader
        className="space-y-2 py-1 md:py-2"
        eyebrow="Doanh thu & thanh toán"
        title="Kênh thanh toán"
        description={<span className="text-xs md:text-sm">Theo dõi số dư, tài khoản nhận tiền và lịch sử thanh toán của bạn.</span>}
        variant="workspace"
        actions={
          <Button
            type="button"
            variant="outline"
            className="h-9 rounded-xl bg-white/70 px-3 text-sm font-semibold shadow-xs"
            onClick={() => void loadData()}
            disabled={loading}
          >
            {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <RefreshCw className="mr-2 size-4" />}
            Làm mới
          </Button>
        }
      />

      <div className="space-y-4">
        {statusMessage && <StatusMessage type={statusMessage.type} message={statusMessage.message} />}
        {loadError && <StatusMessage type="error" message={loadError} />}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[
            {
              label: 'Số dư khả dụng',
              value: loading ? '...' : (summary ? formatVND(summary.availableBalance) : '—'),
              hint: payoutCapability?.enabled === true
                ? 'Có thể gửi yêu cầu khi hồ sơ và số dư đáp ứng điều kiện.'
                : payoutCapability === null
                  ? 'Chưa xác minh được khả năng rút tiền.'
                  : 'Tính năng rút tiền hiện chưa khả dụng.',
              icon: Wallet,
              iconClass: 'bg-emerald-100/80 text-emerald-700',
            },
            {
              label: 'Đang giữ',
              value: loading ? '...' : (summary ? formatVND(summary.heldBalance) : '—'),
              hint: 'Doanh thu mới sẽ khả dụng sau 7 ngày.',
              icon: Clock,
              iconClass: 'bg-amber-100/80 text-amber-700',
            },
            {
              label: 'Đang rút',
              value: loading ? '...' : (summary ? formatVND(summary.allocatedBalance) : '—'),
              hint: 'Đã giữ cho yêu cầu đang xử lý.',
              icon: ArrowDownToLine,
              iconClass: 'bg-violet-100/80 text-violet-700',
            },
            {
              label: 'Đã rút',
              value: loading ? '...' : (summary ? formatVND(summary.withdrawnBalance) : '—'),
              hint: 'Tổng số tiền đã được chi trả.',
              icon: CheckCircle2,
              iconClass: 'bg-sky-100/80 text-sky-700',
            },
            {
              label: 'Tổng thu nhập',
              value: loading ? '...' : (summary ? formatVND(summary.totalEarned) : '—'),
              hint: 'Doanh thu thuần sau phí nền tảng.',
              icon: BarChart3,
              iconClass: 'bg-blue-100/80 text-blue-700',
            },
            {
              label: 'Đơn hàng',
              value: loading ? '...' : (summary ? summary.totalOrders.toLocaleString('vi-VN') : '—'),
              hint: 'Số đơn được ghi nhận doanh thu.',
              icon: ShoppingCart,
              iconClass: 'bg-pink-100/80 text-pink-700',
            },
          ].map(({ label, value, hint, icon: Icon, iconClass }) => (
            <Card key={label} className="glass-panel relative isolate min-h-[116px] rounded-2xl border-white/75 !bg-white/55 p-3.5 !shadow-[0_6px_22px_rgba(39,95,161,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] sm:p-4">
              <div aria-hidden="true" className="pointer-events-none absolute -bottom-12 -right-9 size-28 rounded-full border border-white/65 bg-white/10" />
              <div aria-hidden="true" className="pointer-events-none absolute -bottom-10 -right-1 size-20 rounded-full border border-white/55" />
              <div className="relative z-10 flex items-start gap-3">
                <span className={`mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl ${iconClass}`}>
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <CardTitle className="text-[13px] font-semibold leading-5 text-muted-foreground">{label}</CardTitle>
                  <p className="mt-1 break-words text-[22px] font-bold leading-tight tracking-tight text-foreground sm:text-2xl">
                    {value}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{hint}</p>
                </div>
              </div>
            </Card>
          ))}
        </div>

        <Card className="glass-panel rounded-2xl border-white/75 !bg-white/55 !shadow-[0_6px_22px_rgba(39,95,161,0.12),inset_0_1px_0_rgba(255,255,255,0.9)]">
          <PanelHeader
            icon={ShieldCheck}
            title="Luồng thu nhập"
            description="Doanh thu mới được giữ 7 ngày từ lúc thanh toán, sau đó chuyển sang khả dụng nếu đơn chưa hoàn tiền."
          />
          <CardContent className="px-4 pb-4 pt-3">
            <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { title: 'Đơn hàng hoàn tất', description: 'Học viên thanh toán thành công.', icon: CreditCard },
                { title: 'Ghi nhận doanh thu', description: 'Phí được lưu theo từng đơn hàng.', icon: CheckCircle2 },
                { title: 'Số dư khả dụng', description: 'Khoản đủ điều kiện cộng vào số dư.', icon: Wallet },
                { title: 'Yêu cầu rút tiền', description: 'Quản trị viên cập nhật kết quả xử lý.', icon: ArrowDownToLine },
              ].map(({ title, description, icon: Icon }, index, steps) => (
                <li key={title} className="relative min-w-0">
                  <div className="flex min-h-[86px] items-start gap-2.5 rounded-xl border border-white/75 bg-white/35 p-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Icon aria-hidden="true" className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold leading-5 text-foreground">
                        <span className="mr-1.5 inline-flex size-5 items-center justify-center rounded-full bg-white/75 text-[11px] font-bold text-primary">
                          {index + 1}
                        </span>
                        {title}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
                    </div>
                  </div>
                  {index < steps.length - 1 && (
                    <ChevronRight aria-hidden="true" className="absolute -right-3 top-1/2 z-20 hidden size-5 -translate-y-1/2 text-primary/60 xl:block" />
                  )}
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="glass-panel rounded-2xl border-white/75 !bg-white/55 !shadow-[0_6px_22px_rgba(39,95,161,0.12),inset_0_1px_0_rgba(255,255,255,0.9)]">
            <PanelHeader
              icon={CreditCard}
              title="Thông tin nhận thanh toán"
              description="Dùng để xử lý yêu cầu rút tiền. Số tài khoản trong lịch sử sẽ được che."
            />
            <CardContent className="space-y-3 px-4 pb-4 pt-3">
              {bankAccountMasked ? (
                <div className="rounded-xl border border-emerald-300/70 bg-emerald-50/65 px-3 py-2.5 text-xs font-semibold leading-relaxed text-emerald-800">
                  Đang lưu: {bankName} - {bankAccountMasked} - {accountHolder}
                </div>
              ) : !payoutProfileLoaded ? (
                <div role="status" className="rounded-xl border border-amber-300/70 bg-amber-50/65 px-3 py-2.5 text-xs font-semibold leading-relaxed text-amber-800">
                  {loading ? 'Đang tải hồ sơ ngân hàng...' : 'Không xác minh được hồ sơ ngân hàng. Làm mới dữ liệu trước khi lưu thay đổi.'}
                </div>
              ) : (
                <div className="rounded-xl border border-amber-300/70 bg-amber-50/65 px-3 py-2.5 text-xs font-semibold leading-relaxed text-amber-800">
                  Bạn cần lưu thông tin ngân hàng trước khi rút tiền.
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="bank-account" className="text-xs font-semibold text-foreground">Số tài khoản</label>
                  <Input
                    id="bank-account"
                    inputMode="numeric"
                    placeholder="VD: 1234567890"
                    value={bankAccount}
                    onChange={(event) => setBankAccount(event.target.value.replace(/\D/g, ''))}
                    className="h-10 rounded-xl bg-white/75 text-sm"
                  />
                  <p className="text-xs leading-relaxed text-muted-foreground">8-20 chữ số, không nhập dấu cách.</p>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="bank-name" className="text-xs font-semibold text-foreground">Tên ngân hàng</label>
                  <Input id="bank-name" placeholder="VD: Vietcombank" value={bankName} onChange={(event) => setBankName(event.target.value)} className="h-10 rounded-xl bg-white/75 text-sm" />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="account-holder" className="text-xs font-semibold text-foreground">Tên chủ tài khoản</label>
                  <Input
                    id="account-holder"
                    placeholder="VD: NGUYEN VAN A"
                    value={accountHolder}
                    onChange={(event) => setAccountHolder(event.target.value)}
                    className="h-10 rounded-xl bg-white/75 text-sm"
                  />
                </div>
              </div>
              <Button
                type="button"
                className="h-10 rounded-xl px-4 text-sm font-bold shadow-xs"
                onClick={savePayoutProfile}
                disabled={saving || !payoutProfileLoaded || !bankAccount || !bankName.trim() || !accountHolder.trim()}
              >
                {saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : <CheckCircle2 className="mr-2 size-4" />}
                Lưu thông tin ngân hàng
              </Button>
            </CardContent>
          </Card>

          <Card className="glass-panel rounded-2xl border-white/75 !bg-white/55 !shadow-[0_6px_22px_rgba(39,95,161,0.12),inset_0_1px_0_rgba(255,255,255,0.9)]">
            <PanelHeader
              icon={ArrowDownToLine}
              title="Yêu cầu rút tiền"
              description={`Mỗi yêu cầu từ ${formatVnd(payoutCapability?.minimumAmount ?? 50_000)} đến ${formatVnd(payoutCapability?.maximumAmount ?? 10_000_000)}. Có thể rút một phần số dư khả dụng.`}
            />
            <CardContent className="space-y-3 px-4 pb-4 pt-3">
              {payoutCapability?.enabled !== true ? (
                <div className="rounded-xl border border-amber-300/70 bg-amber-50/65 p-3.5 text-sm text-amber-900">
                  <p className="font-bold">
                    {loading ? 'Đang kiểm tra khả năng rút tiền' : payoutCapability === null ? 'Không kiểm tra được khả năng rút tiền' : 'Rút tiền hiện chưa khả dụng'}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed">
                    {payoutCapability === null
                      ? 'Trạng thái rút tiền chưa được xác minh. Hãy thử tải lại trước khi gửi yêu cầu.'
                      : 'Doanh thu vẫn được ghi nhận. Hiện chưa thể gửi yêu cầu rút tiền.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="relative overflow-hidden rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-3">
                    <div className="relative z-10 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-emerald-800">Số dư khả dụng</p>
                        <p className="mt-1 text-2xl font-bold leading-none tracking-tight text-emerald-700">
                          {summary ? formatVND(summary.availableBalance) : '...'}
                        </p>
                      </div>
                      <Coins aria-hidden="true" className="size-9 shrink-0 text-emerald-600/60" />
                    </div>
                    <div aria-hidden="true" className="pointer-events-none absolute -right-4 -top-8 size-20 rounded-full border border-emerald-200/60" />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="payout-amount" className="text-xs font-semibold text-foreground">Số tiền muốn rút</label>
                    <Input
                      id="payout-amount"
                      type="number"
                      min={payoutCapability?.minimumAmount ?? 50_000}
                      step={1}
                      inputMode="numeric"
                      max={summary?.availableBalance ?? 0}
                      value={payoutAmount}
                      onChange={(event) => setPayoutAmount(event.target.value)}
                      placeholder="Nhập số tiền"
                      className="h-10 rounded-xl bg-white/75 text-sm"
                    />
                  </div>
                  {payoutBlockReason && (
                    <div className="rounded-xl border border-amber-300/70 bg-amber-50/65 px-3 py-2.5 text-xs font-semibold leading-relaxed text-amber-800">
                      {payoutBlockReason}
                    </div>
                  )}
                  <Button type="button" className="h-10 w-full rounded-xl text-sm font-bold shadow-xs" disabled={!canRequestPayout} onClick={() => setConfirmOpen(true)}>
                    {requestingPayout ? <Loader2 className="mr-2 size-4 animate-spin" /> : <ArrowDownToLine className="mr-2 size-4" />}
                    Gửi yêu cầu rút tiền
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="glass-panel rounded-2xl border-white/75 !bg-white/55 !shadow-[0_6px_22px_rgba(39,95,161,0.12),inset_0_1px_0_rgba(255,255,255,0.9)]">
            <PanelHeader
              icon={Wallet}
              title="Lịch sử rút tiền"
              description="Nếu yêu cầu bị từ chối, ghi chú của quản trị viên sẽ hiển thị dưới giao dịch."
            />
            <CardContent className="px-4 pb-4 pt-3">
              {loading ? (
                <LoadingState title="Đang tải lịch sử yêu cầu rút tiền..." />
              ) : payouts === null ? (
                <p role="status" className="text-sm text-muted-foreground">Không tải được lịch sử yêu cầu rút tiền. Làm mới trang để thử lại.</p>
              ) : payouts.length === 0 ? (
                <EmptyState
                  icon={Wallet}
                  compact
                  title="Chưa có yêu cầu rút tiền"
                  description="Khi có số dư khả dụng, hãy gửi yêu cầu rút tiền để quản trị viên xử lý."
                />
              ) : (
                <div className="max-w-full overflow-x-auto rounded-xl border border-white/75 bg-white/20">
                  <Table className="min-w-[420px]">
                    <TableHeader>
                      <TableRow className="border-b border-white/60 hover:bg-transparent">
                        <TableHead className="h-9 px-3 text-xs font-bold text-muted-foreground">Số tiền</TableHead>
                        <TableHead className="h-9 px-3 text-xs font-bold text-muted-foreground">Ngày gửi</TableHead>
                        <TableHead className="h-9 px-3 text-xs font-bold text-muted-foreground">Trạng thái</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {payouts.map((item) => (
                        <TableRow key={item.id} className="border-b border-white/50 hover:bg-white/40">
                          <TableCell className="px-3 py-2.5 align-top">
                            <p className="text-sm font-bold text-foreground">{formatVND(item.amount)}</p>
                            <p className="text-xs text-muted-foreground">{item.bankAccountMasked}</p>
                            {item.adminNote && <p className="mt-1 text-xs font-medium leading-relaxed text-rose-600">Lý do/Ghi chú: {item.adminNote}</p>}
                          </TableCell>
                          <TableCell className="px-3 py-2.5 align-top text-xs text-muted-foreground">{formatDateVi(item.createdAt)}</TableCell>
                          <TableCell className="px-3 py-2.5 align-top">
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

          <Card className="glass-panel rounded-2xl border-white/75 !bg-white/55 !shadow-[0_6px_22px_rgba(39,95,161,0.12),inset_0_1px_0_rgba(255,255,255,0.9)]">
            <PanelHeader
              icon={BarChart3}
              title="Khoản thu gần đây"
              description="Các khoản doanh thu thuần từ đơn hàng đã hoàn tất."
            />
            <CardContent className="space-y-2.5 px-4 pb-4 pt-3">
              {loading ? (
                <LoadingState title="Đang tải khoản thu..." />
              ) : earnings === null ? (
                <p role="status" className="text-sm text-muted-foreground">Không tải được khoản thu. Làm mới trang để thử lại.</p>
              ) : recentEarnings.length === 0 ? (
                <EmptyState
                  icon={ShieldCheck}
                  compact
                  title="Chưa có khoản thu nào"
                  description="Khi học viên thanh toán khóa học của bạn, khoản thu sẽ xuất hiện tại đây."
                />
              ) : (
                recentEarnings.map((earning) => (
                  <div key={earning.id} className="rounded-xl border border-white/75 bg-white/35 p-3 transition-colors hover:bg-white/50">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-bold text-foreground">{formatVND(earning.netAmount)}</p>
                      <StatusBadge
                        status={earning.status}
                        size="sm"
                        className={earning.status === 'AVAILABLE'
                          ? 'border-emerald-200/80 bg-emerald-100/90 text-emerald-800'
                          : earning.status === 'HELD'
                            ? 'border-amber-200/80 bg-amber-100/90 text-amber-800'
                            : undefined}
                      />
                    </div>
                    {earning.courseTitle && <p className="mt-1 line-clamp-1 text-xs font-semibold text-foreground">{earning.courseTitle}</p>}
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      Đơn hàng #{earning.orderId.slice(0, 8).toUpperCase()} · Phí nền tảng {formatVND(earning.platformFee)} ({Math.round(earning.platformFeePct * 100)}%)
                    </p>
                    {earning.orderStatus === 'REFUNDED' && earning.status === 'WITHDRAWN' && (
                      <p role="status" className="mt-2 text-xs font-semibold leading-relaxed text-amber-800">
                        Đơn đã được hoàn tiền sau khi đã chi trả. Số tiền đã chuyển chưa được tự trừ và cần được kiểm tra riêng.
                      </p>
                    )}
                    {earning.status === 'HELD' && earning.availableAt && (
                      <p className="mt-2 text-xs font-semibold text-amber-800">
                        Khoản thu đang được giữ đến {formatDateVi(earning.availableAt)}.
                      </p>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="glass-panel rounded-2xl border-white/75 !shadow-[0_6px_22px_rgba(39,95,161,0.12),inset_0_1px_0_rgba(255,255,255,0.9)]">
          <PanelHeader
            icon={Bell}
            title="Thông báo rút tiền"
            description="Khi quản trị viên cập nhật yêu cầu, thông báo sẽ xuất hiện trong chuông; trạng thái tại đây được làm mới cùng dữ liệu thanh toán."
          />
          <CardContent className="px-4 pb-4 pt-3" />
        </Card>
      </div>

      <ConfirmDialog
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={requestPayout}
        title="Gửi yêu cầu rút tiền?"
        message={`Bạn sẽ gửi yêu cầu rút ${formatVND(parsedPayoutAmount)} về tài khoản ${bankAccountMasked}. Trong thời gian chờ xử lý, bạn không thể tạo thêm yêu cầu rút tiền mới.`}
        confirmLabel="Gửi yêu cầu"
        loadingLabel="Đang gửi..."
        loading={requestingPayout}
      />
    </div>
  );
}
