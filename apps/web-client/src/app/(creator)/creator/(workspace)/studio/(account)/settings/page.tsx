'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import {
  ArrowDownToLine,
  BarChart3,
  Bell,
  CheckCircle2,
  Clock3,
  ChevronRight,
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
import { useAppSelector } from '@/lib/redux/hooks';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';
import {
  getCreatorEarningPayoutBreakdown,
  getCreatorEarningStatusLabel,
  getCreatorPayoutAmountIssue,
  getCreatorPayoutAmountMaximum,
  getCreatorPayoutHistoryDescription,
  getCreatorPayoutStatusLabel,
  getPayoutSimulationPresentation,
} from '@/lib/creator/creator-earnings';
import {
  creatorPayoutIntentStorageKey,
  parseCreatorPayoutIntent,
  serializeCreatorPayoutIntent,
  type CreatorPayoutIntent,
} from '@/lib/creator/creator-payout-intent';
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

function readStoredPayoutIntent(ownerId: string): CreatorPayoutIntent | null {
  try {
    const key = creatorPayoutIntentStorageKey(ownerId);
    return key ? parseCreatorPayoutIntent(window.sessionStorage.getItem(key)) : null;
  } catch {
    return null;
  }
}

function storePayoutIntent(ownerId: string, intent: CreatorPayoutIntent): void {
  try {
    const key = creatorPayoutIntentStorageKey(ownerId);
    if (key) window.sessionStorage.setItem(key, serializeCreatorPayoutIntent(intent));
  } catch {
    // Readback and the server idempotency key still protect this session if storage is unavailable.
  }
}

function clearStoredPayoutIntent(ownerId: string) {
  try {
    const key = creatorPayoutIntentStorageKey(ownerId);
    if (key) window.sessionStorage.removeItem(key);
  } catch {
    // Storage can be unavailable in restricted browser contexts.
  }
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
  const ownerId = useAppSelector((state) => state.auth.user?.id ?? '');
  const [summary, setSummary] = useState<InstructorEarningsSummary | null>(null);
  const [earnings, setEarnings] = useState<InstructorEarningDto[] | null>(null);
  const [payouts, setPayouts] = useState<InstructorPayoutDto[] | null>(null);
  const [payoutCapability, setPayoutCapability] = useState<{ enabled: boolean; minimumAmount: number; maximumAmount: number } | null>(null);
  const [payoutProfileLoaded, setPayoutProfileLoaded] = useState(false);
  const [profileVersion, setProfileVersion] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [requestingPayout, setRequestingPayout] = useState(false);
  const [payoutIntent, setPayoutIntent] = useState<CreatorPayoutIntent | null>(null);
  const [payoutIntentVerified, setPayoutIntentVerified] = useState(false);
  const payoutIntentRef = useRef<CreatorPayoutIntent | null>(null);
  const [profileFormDirty, setProfileFormDirty] = useState(false);
  const profileFormDirtyRef = useRef(profileFormDirty);
  profileFormDirtyRef.current = profileFormDirty;
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmationSnapshot, setConfirmationSnapshot] = useState<{ amount: number; profileVersion: string; bankAccountMasked: string } | null>(null);
  const loadGenerationRef = useRef(0);
  const activeOwnerIdRef = useRef(ownerId);
  activeOwnerIdRef.current = ownerId;
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [bankAccount, setBankAccount] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [bankAccountMasked, setBankAccountMasked] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('');

  function updatePayoutIntent(intent: CreatorPayoutIntent | null, verified: boolean) {
    payoutIntentRef.current = intent;
    setPayoutIntent(intent);
    setPayoutIntentVerified(verified);
    if (intent) storePayoutIntent(ownerId, intent);
    else clearStoredPayoutIntent(ownerId);
  }

  function markProfileFormDirty() {
    profileFormDirtyRef.current = true;
    setProfileFormDirty(true);
    setConfirmOpen(false);
    setConfirmationSnapshot(null);
  }

  async function loadData(): Promise<{ payouts: InstructorPayoutDto[] | null; summary: InstructorEarningsSummary | null; ready: boolean }> {
    const requestOwnerId = ownerId;
    const generation = ++loadGenerationRef.current;
    if (!requestOwnerId) {
      setLoading(false);
      return { payouts: null, summary: null, ready: false };
    }
    setLoading(true);
    setLoadError('');
    setConfirmOpen(false);
    setConfirmationSnapshot(null);
    setSummary(null);
    setEarnings(null);
    setPayouts(null);
    setPayoutCapability(null);
    setPayoutProfileLoaded(false);
    setProfileVersion(null);
    try {
      const [summaryRes, earningsRes, profileRes, payoutsRes, capabilityRes] = await Promise.all([
        getInstructorEarningsSummaryAction(),
        getInstructorEarningsAction(),
        getInstructorPayoutProfileAction(),
        getMyInstructorPayoutsAction(),
        getInstructorPayoutCapabilityAction(),
      ]);
      if (generation !== loadGenerationRef.current || activeOwnerIdRef.current !== requestOwnerId) {
        return { payouts: null, summary: null, ready: false };
      }
      const failures: string[] = [];
      const maximumPayoutAmount = capabilityRes.success && capabilityRes.data
        ? capabilityRes.data.maximumAmount
        : 10_000_000;

      if (summaryRes.success && summaryRes.data) {
        const summaryData = summaryRes.data;
        setSummary(summaryData);
        setPayoutAmount(current => {
          const intent = readStoredPayoutIntent(requestOwnerId) ?? payoutIntentRef.current;
          const maximumAmount = getCreatorPayoutAmountMaximum(summaryData.availableBalance, maximumPayoutAmount);
          return intent ? String(intent.amount) : current || (maximumAmount > 0 ? String(maximumAmount) : '');
        });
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
        setProfileVersion(profileRes.data?.profileVersion ?? null);
        if (profileRes.data) {
          if (!profileFormDirtyRef.current) {
            setBankName(profileRes.data.bankName);
            setAccountHolder(profileRes.data.accountHolder);
          }
          setBankAccountMasked(profileRes.data.bankAccountMasked);
        } else {
          setBankAccountMasked('');
        }
      } else {
        failures.push('Không thể tải hồ sơ ngân hàng.');
      }
      setLoadError(failures.join(' '));
      const payoutReadback = payoutsRes.success && payoutsRes.data ? payoutsRes.data : null;
      const summaryReadback = summaryRes.success && summaryRes.data ? summaryRes.data : null;
      const readbackReady = payoutReadback !== null && summaryReadback !== null && profileRes.success;
      const intent = readStoredPayoutIntent(requestOwnerId) ?? payoutIntentRef.current;
      if (intent) {
        if (readbackReady && payoutReadback && summaryReadback && profileRes.success) {
          const createdPayout = intent.payoutId
            ? payoutReadback.find((item) => item.id === intent.payoutId && item.amount === intent.amount)
            : null;
          if (createdPayout) {
            updatePayoutIntent(null, false);
            const maximumAmount = getCreatorPayoutAmountMaximum(summaryReadback.availableBalance, maximumPayoutAmount);
            setPayoutAmount(maximumAmount > 0 ? String(maximumAmount) : '');
            setStatusMessage({ type: 'success', message: 'Đã xác minh yêu cầu rút tiền trong lịch sử.' });
          } else if (payoutReadback.some((item) => ['PENDING', 'APPROVED'].includes(item.status))) {
            updatePayoutIntent(null, false);
            setStatusMessage({ type: 'error', message: 'Đã có yêu cầu đang xử lý. Hãy kiểm tra lịch sử trước khi gửi lại.' });
          } else if (!profileRes.data || intent.profileVersion !== profileRes.data.profileVersion) {
            updatePayoutIntent(null, false);
            setStatusMessage({ type: 'error', message: 'Thông tin nhận tiền đã thay đổi. Hãy kiểm tra tài khoản mới rồi xác nhận lại yêu cầu.' });
          } else {
            updatePayoutIntent(intent, true);
          }
        } else {
          updatePayoutIntent(intent, false);
        }
      }
      return { payouts: payoutReadback, summary: summaryReadback, ready: readbackReady };
    } catch {
      if (generation !== loadGenerationRef.current || activeOwnerIdRef.current !== requestOwnerId) {
        return { payouts: null, summary: null, ready: false };
      }
      setSummary(null);
      setEarnings(null);
      setPayouts(null);
      setPayoutCapability(null);
      setPayoutProfileLoaded(false);
      setProfileVersion(null);
      setLoadError('Không tải được dữ liệu thanh toán. Hãy kiểm tra kết nối rồi làm mới trang.');
      return { payouts: null, summary: null, ready: false };
    } finally {
      if (generation === loadGenerationRef.current && activeOwnerIdRef.current === requestOwnerId) setLoading(false);
    }
  }

  useEffect(() => {
    loadGenerationRef.current += 1;
    setConfirmOpen(false);
    setConfirmationSnapshot(null);
    setProfileFormDirty(false);
    profileFormDirtyRef.current = false;
    setBankAccount('');
    setBankName('');
    setAccountHolder('');
    setBankAccountMasked('');
    setProfileVersion(null);
    setPayoutAmount('');
    setSummary(null);
    setEarnings(null);
    setPayouts(null);
    const intent = readStoredPayoutIntent(ownerId);
    payoutIntentRef.current = intent;
    setPayoutIntent(intent);
    setPayoutIntentVerified(false);
    if (intent) setPayoutAmount(String(intent.amount));
    if (!ownerId) {
      setLoading(false);
      return;
    }
    let lastFocusRefreshAt = Date.now();
    const refreshOnReturn = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastFocusRefreshAt < 1000) return;
      lastFocusRefreshAt = Date.now();
      void loadData();
    };
    const cancelScheduledLoad = scheduleTask(() => void loadData());
    window.addEventListener('focus', refreshOnReturn);
    document.addEventListener('visibilitychange', refreshOnReturn);
    return () => {
      cancelScheduledLoad();
      window.removeEventListener('focus', refreshOnReturn);
      document.removeEventListener('visibilitychange', refreshOnReturn);
    };
  }, [ownerId]);

  const hasPendingPayout = useMemo(() => (payouts ?? []).some((item) => ['PENDING', 'APPROVED'].includes(item.status)), [payouts]);
  const parsedPayoutAmount = Number(payoutAmount || 0);
  const payoutAmountMaximum = getCreatorPayoutAmountMaximum(
    summary?.availableBalance ?? 0,
    payoutCapability?.maximumAmount ?? 10_000_000,
  );
  const payoutAmountIssue = getCreatorPayoutAmountIssue(
    parsedPayoutAmount,
    payoutCapability?.minimumAmount ?? 50_000,
    payoutCapability?.maximumAmount ?? 10_000_000,
    summary?.availableBalance ?? 0,
  );
  const recentEarnings = (earnings ?? []).slice(0, 5);
  const payoutBlockReason = useMemo(() => {
    if (!payoutCapability) return 'Chưa xác minh được khả năng rút tiền. Hãy thử tải lại trước khi gửi yêu cầu.';
    if (!payoutCapability.enabled) return 'Tính năng rút tiền hiện chưa khả dụng.';
    if (hasPendingPayout) return 'Bạn đang có yêu cầu rút tiền. Bạn có thể gửi yêu cầu mới sau khi yêu cầu này được chi trả hoặc bị từ chối.';
    if (!summary || summary.availableBalance <= 0) return 'Chưa có số dư khả dụng để rút.';
    if (!payoutProfileLoaded) return 'Không thể xác minh hồ sơ ngân hàng. Tải lại trước khi gửi yêu cầu.';
    if (!bankAccountMasked) return 'Vui lòng lưu thông tin ngân hàng trước khi rút tiền.';
    if (!profileVersion) return 'Không xác minh được phiên bản hồ sơ ngân hàng. Tải lại trước khi gửi yêu cầu.';
    if (profileFormDirty) return 'Hãy lưu thông tin ngân hàng đã thay đổi trước khi gửi yêu cầu rút tiền.';
    if (payouts === null) return 'Không thể xác minh yêu cầu rút tiền đang chờ. Tải lại trước khi gửi yêu cầu mới.';
    if (payoutIntent && (!payoutIntentVerified || payoutIntent.amount !== parsedPayoutAmount || payoutIntent.profileVersion !== profileVersion)) {
      return 'Đang xác minh yêu cầu rút tiền đã gửi. Hãy tải lại dữ liệu trước khi thử lại.';
    }
    if (saving) return 'Đang lưu hồ sơ ngân hàng. Hãy chờ lưu xong trước khi gửi yêu cầu.';
    if (payoutAmountIssue === 'INVALID') return 'Số tiền rút phải là số VND nguyên.';
    if (payoutAmountIssue === 'BELOW_MINIMUM') return `Số tiền rút tối thiểu là ${formatVnd(payoutCapability?.minimumAmount ?? 50_000)}.`;
    if (payoutAmountIssue === 'ABOVE_CAP') return `Số tiền rút tối đa là ${formatVnd(payoutCapability?.maximumAmount ?? 10_000_000)}.`;
    if (payoutAmountIssue === 'ABOVE_BALANCE') return 'Số tiền rút không được vượt quá số dư khả dụng.';
    return '';
  }, [bankAccountMasked, hasPendingPayout, parsedPayoutAmount, payoutAmountIssue, payoutCapability, payoutIntent, payoutIntentVerified, payoutProfileLoaded, payouts, profileFormDirty, profileVersion, saving, summary]);
  const canRequestPayout = payoutCapability?.enabled === true && !payoutBlockReason && !requestingPayout;

  async function savePayoutProfile() {
    setStatusMessage(null);
    if (payoutIntentRef.current) {
      setStatusMessage({ type: 'error', message: 'Đang xác minh yêu cầu rút tiền. Hãy làm mới dữ liệu trước khi thay đổi hồ sơ ngân hàng.' });
      return;
    }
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
      if (activeOwnerIdRef.current !== ownerId) return;
      if (result.success && result.data) {
        setStatusMessage({ type: 'success', message: 'Đã lưu thông tin nhận thanh toán.' });
        toast('success', 'Đã lưu thông tin nhận thanh toán');
        setBankAccount('');
        setBankAccountMasked(result.data.bankAccountMasked);
        setProfileVersion(result.data.profileVersion);
        setBankName(result.data.bankName);
        setAccountHolder(result.data.accountHolder);
        setProfileFormDirty(false);
        profileFormDirtyRef.current = false;
        setConfirmOpen(false);
        setConfirmationSnapshot(null);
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
    const confirmed = confirmationSnapshot;
    if (!confirmed || confirmed.amount !== parsedPayoutAmount || confirmed.profileVersion !== profileVersion || confirmed.bankAccountMasked !== bankAccountMasked) {
      setConfirmOpen(false);
      setConfirmationSnapshot(null);
      setStatusMessage({ type: 'error', message: 'Thông tin rút tiền đã thay đổi. Hãy kiểm tra lại rồi xác nhận lần nữa.' });
      return false;
    }
    if (!canRequestPayout) return false;
    setStatusMessage(null);
    setRequestingPayout(true);
    const intent = payoutIntentRef.current ?? {
      idempotencyKey: `creator-payout:${crypto.randomUUID()}`,
      amount: confirmed.amount,
      profileVersion: confirmed.profileVersion,
    };
    updatePayoutIntent(intent, false);
    try {
      const result = await createInstructorPayoutAction(intent.amount, intent.idempotencyKey, intent.profileVersion);
      if (activeOwnerIdRef.current !== ownerId) return false;
      if (result.success && result.data) {
        updatePayoutIntent({ ...intent, payoutId: result.data.id }, false);
        await loadData();
        return true;
      } else {
        const message = result.code === 400
          ? 'Thông tin yêu cầu chưa hợp lệ. Đang xác minh trạng thái trước khi cho phép chỉnh sửa.'
          : 'Chưa xác minh được kết quả. Đang đối chiếu yêu cầu trước khi cho phép thử lại.';
        setStatusMessage({ type: 'error', message });
        const readback = await loadData();
        if (result.code === 400 && readback.ready && readback.payouts
          && !readback.payouts.some((item) => ['PENDING', 'APPROVED'].includes(item.status))) {
          updatePayoutIntent(null, false);
          setStatusMessage({ type: 'error', message: 'Thông tin yêu cầu chưa hợp lệ. Hãy kiểm tra số tiền rồi thử lại.' });
        }
        return false;
      }
    } catch {
      if (activeOwnerIdRef.current !== ownerId) return false;
      const message = 'Chưa xác minh được kết quả. Đang đối chiếu yêu cầu trước khi cho phép thử lại.';
      setStatusMessage({ type: 'error', message });
      await loadData();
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
              label: 'Chờ ghi nhận',
              value: loading ? '...' : (summary ? formatVND(summary.pendingBalance) : '—'),
              hint: 'Các khoản chưa được ghi nhận vào số dư khả dụng.',
              icon: Clock3,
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
            description="Thu nhập của bạn được cộng vào số dư khả dụng ngay khi thanh toán được xác nhận."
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
              {payoutProfileLoaded && (bankAccountMasked || saving) ? (
                <div role="status" className={`rounded-xl border px-3 py-2.5 text-xs font-semibold leading-relaxed ${saving || profileFormDirty ? 'border-amber-300/70 bg-amber-50/65 text-amber-800' : 'border-emerald-300/70 bg-emerald-50/65 text-emerald-800'}`}>
                  {saving
                    ? 'Đang lưu thông tin nhận tiền…'
                    : profileFormDirty
                      ? 'Có thay đổi chưa lưu. Hãy cập nhật để áp dụng thông tin mới.'
                      : `Đã lưu: ${bankName} - ${bankAccountMasked} - ${accountHolder}`}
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
                    disabled={saving}
                    inputMode="numeric"
                    placeholder={bankAccountMasked ? 'Nhập lại số tài khoản để cập nhật' : 'VD: 1234567890'}
                    value={bankAccount}
                    onChange={(event) => { markProfileFormDirty(); setBankAccount(event.target.value.replace(/\D/g, '')); }}
                    className="h-10 rounded-xl bg-white/75 text-sm"
                  />
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {bankAccountMasked
                      ? 'Để lưu mọi thay đổi, hãy nhập lại đủ số tài khoản hiện tại hoặc mới. Số đã lưu được che.'
                      : '8-20 chữ số, không nhập dấu cách.'}
                  </p>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="bank-name" className="text-xs font-semibold text-foreground">Tên ngân hàng</label>
                  <Input id="bank-name" disabled={saving} placeholder="VD: Vietcombank" value={bankName} onChange={(event) => { markProfileFormDirty(); setBankName(event.target.value); }} className="h-10 rounded-xl bg-white/75 text-sm" />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="account-holder" className="text-xs font-semibold text-foreground">Tên chủ tài khoản</label>
                  <Input
                    id="account-holder"
                    disabled={saving}
                    placeholder="VD: NGUYEN VAN A"
                    value={accountHolder}
                    onChange={(event) => { markProfileFormDirty(); setAccountHolder(event.target.value); }}
                    className="h-10 rounded-xl bg-white/75 text-sm"
                  />
                </div>
              </div>
              <Button
                type="button"
                className="h-10 rounded-xl px-4 text-sm font-bold shadow-xs"
                onClick={savePayoutProfile}
                disabled={saving || Boolean(payoutIntent) || !payoutProfileLoaded || !bankAccount || !bankName.trim() || !accountHolder.trim()}
              >
                {saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : <CheckCircle2 className="mr-2 size-4" />}
                {bankAccountMasked ? 'Cập nhật thông tin ngân hàng' : 'Lưu thông tin ngân hàng'}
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
                      max={payoutAmountMaximum}
                      value={payoutAmount}
                      onChange={(event) => { setConfirmOpen(false); setConfirmationSnapshot(null); setPayoutAmount(event.target.value); }}
                      placeholder="Nhập số tiền"
                      className="h-10 rounded-xl bg-white/75 text-sm"
                    />
                  </div>
                  {payoutBlockReason && (
                    <div className="rounded-xl border border-amber-300/70 bg-amber-50/65 px-3 py-2.5 text-xs font-semibold leading-relaxed text-amber-800">
                      {payoutBlockReason}
                    </div>
                  )}
                  <Button
                    type="button"
                    className="h-10 w-full rounded-xl text-sm font-bold shadow-xs"
                    disabled={!canRequestPayout}
                    onClick={() => {
                      if (!profileVersion || !bankAccountMasked) return;
                      setConfirmationSnapshot({ amount: parsedPayoutAmount, profileVersion, bankAccountMasked });
                      setConfirmOpen(true);
                    }}
                  >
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
              description={getCreatorPayoutHistoryDescription(payouts?.length ?? null)}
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
                  <Table className="min-w-[520px]">
                    <TableHeader>
                      <TableRow className="border-b border-white/60 hover:bg-transparent">
                        <TableHead className="h-9 px-3 text-xs font-bold text-muted-foreground">Số tiền</TableHead>
                        <TableHead className="h-9 px-3 text-xs font-bold text-muted-foreground">Ngày tạo</TableHead>
                        <TableHead className="h-9 px-3 text-xs font-bold text-muted-foreground">Trạng thái</TableHead>
                        <TableHead className="h-9 px-3 text-xs font-bold text-muted-foreground">Mốc xử lý</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {payouts.map((item) => {
                        const simulationPresentation = getPayoutSimulationPresentation(item.status, item.simulation);
                        return (
                          <TableRow key={item.id} className="border-b border-white/50 hover:bg-white/40">
                            <TableCell className="px-3 py-2.5 align-top">
                              <p className="text-sm font-bold text-foreground">{formatVND(item.amount)}</p>
                              <p className="text-xs text-muted-foreground">{item.bankAccountMasked}</p>
                            </TableCell>
                            <TableCell className="px-3 py-2.5 align-top text-xs text-muted-foreground">{formatDateVi(item.createdAt)}</TableCell>
                            <TableCell className="px-3 py-2.5 align-top">
                              <StatusBadge
                                status={item.status}
                                customLabel={simulationPresentation?.statusLabel}
                                size="sm"
                              />
                              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                {simulationPresentation?.noTransferMessage
                                  ?? getCreatorPayoutStatusLabel(item.status, item.attempts?.[0]?.status, item.simulation)}
                              </p>
                            </TableCell>
                            <TableCell className="px-3 py-2.5 align-top text-xs leading-relaxed text-muted-foreground">
                              {item.transferStartedAt && <p>{item.simulation === true ? 'Bắt đầu mô phỏng:' : 'Bắt đầu chuyển:'} {formatDateVi(item.transferStartedAt)}</p>}
                              {item.settledAt && <p>{item.simulation === true ? 'Ngày ghi nhận mô phỏng:' : 'Ngày chi:'} {formatDateVi(item.settledAt)}</p>}
                              {!item.transferStartedAt && !item.settledAt && item.processedAt && <p>Ngày xử lý: {formatDateVi(item.processedAt)}</p>}
                              {!item.transferStartedAt && !item.settledAt && !item.processedAt && 'Đang chờ cập nhật'}
                            </TableCell>
                          </TableRow>
                        );
                      })}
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
                            ? 'border-muted bg-muted text-muted-foreground'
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
        message={confirmationSnapshot
          ? `Bạn sẽ gửi yêu cầu rút ${formatVND(confirmationSnapshot.amount)} về tài khoản ${confirmationSnapshot.bankAccountMasked}. Trong thời gian chờ xử lý, bạn không thể tạo thêm yêu cầu rút tiền mới.`
          : 'Hãy kiểm tra lại số tiền và tài khoản nhận tiền trước khi xác nhận.'}
        confirmLabel="Gửi yêu cầu"
        loadingLabel="Đang gửi..."
        loading={requestingPayout}
      />
    </div>
  );
}
