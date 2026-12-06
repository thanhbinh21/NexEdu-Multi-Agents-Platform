'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { scheduleTask } from '@/lib/schedule-task';
import {
  ArrowUpRight,
  Database,
  Percent,
  RotateCcw,
  Settings2,
  ShieldCheck,
  ToggleLeft,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { MetricCard } from '@/components/ui/metric-card';
import { LoadingState } from '@/components/ui/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/status-badge';
import { toast } from '@/components/ui/toast';
import { AdminReauthDialog } from '@/components/admin/AdminReauthDialog';
import {
  approveAdminCommercialPolicyAction,
  getAdminAiRuntimeStatusAction,
  getAdminCommercialPolicyAction,
  getAdminCommercialPolicyHistoryAction,
  getAdminSystemConfigsAction,
  proposeAdminCommercialPolicyAction,
  rejectAdminCommercialPolicyAction,
  upsertAdminSystemConfigAction,
  type AdminAiRuntimeStatusDto,
  type AdminCommercialPolicyDto,
} from '@/app/actions/admin/ops';
import { AdminAiRuntimePanel } from './ai-runtime-panel';
import type { AdminSystemConfigDto } from '@/app/actions/admin';

type SettingsTab = 'flags' | 'commercial' | 'reference';

type FeatureFlagDefinition = {
  key: string;
  label: string;
  owner: string;
  description: string;
  defaultValue: boolean;
};

const FEATURE_FLAGS_ALLOWLIST: FeatureFlagDefinition[] = [
  {
    key: 'sepay_enabled',
    label: 'Cổng thanh toán SePay',
    owner: 'Payment / Auth Config',
    description: 'Bật hoặc tắt hiển thị luồng thanh toán chuyển khoản SePay cho đơn hàng mới.',
    defaultValue: true,
  },
  {
    key: 'payout_auto_approve_enabled',
    label: 'Tự động duyệt yêu cầu rút tiền',
    owner: 'Payment / Auth Config',
    description: 'Khi tắt, mọi yêu cầu rút tiền của Creator đều phải qua Admin duyệt thủ công.',
    defaultValue: false,
  },
  {
    key: 'email_notifications_enabled',
    label: 'Gửi email thông báo hệ thống',
    owner: 'Notification / Auth Config',
    description: 'Kiểm soát việc gửi email thông báo tự động khi có sự kiện hệ thống.',
    defaultValue: true,
  },
  {
    key: 'feature_skill_support_intake',
    label: 'Tiếp nhận yêu cầu kỹ năng từ Learner',
    owner: 'Learning / Auth Config',
    description: 'Cho phép học viên gửi yêu cầu bổ sung kỹ năng/roadmap mới vào hàng đợi Admin.',
    defaultValue: true,
  },
  {
    key: 'feature_creator_self_publish_notices',
    label: 'Thông báo hậu kiểm Creator tự xuất bản',
    owner: 'Catalog / Auth Config',
    description: 'Gửi thông báo hậu kiểm cho Admin khi Creator xuất bản lộ trình mới.',
    defaultValue: true,
  },
];

type StoredSetting = { key: string; label: string };
type StoredGroup = { id: string; title: string; settings: StoredSetting[] };

const STORED_GROUPS: StoredGroup[] = [
  { id: 'payout', title: 'Bản ghi payout trong Auth SystemConfig', settings: [
    { key: 'payout_min_amount_vnd', label: 'Số tiền rút tối thiểu' },
    { key: 'payout_processing_days', label: 'Thời gian xử lý payout' },
    { key: 'payout_auto_approve_enabled', label: 'Tự động duyệt payout' },
  ] },
  { id: 'payment', title: 'Bản ghi thanh toán trong Auth SystemConfig', settings: [
    { key: 'payment_provider', label: 'Cổng thanh toán mặc định' },
    { key: 'sepay_enabled', label: 'Bật SePay' },
    { key: 'order_pending_minutes', label: 'Thời hạn đơn chờ thanh toán' },
  ] },
  { id: 'notification', title: 'Bản ghi thông báo trong Auth SystemConfig', settings: [
    { key: 'email_notifications_enabled', label: 'Gửi email hệ thống' },
    { key: 'admin_alert_email', label: 'Email nhận cảnh báo admin' },
  ] },
  { id: 'security', title: 'Bản ghi bảo mật trong Auth SystemConfig', settings: [
    { key: 'max_login_attempts', label: 'Số lần đăng nhập sai tối đa' },
    { key: 'session_max_age_days', label: 'Thời hạn phiên đăng nhập' },
    { key: 'admin_ip_allowlist', label: 'Danh sách IP admin' },
  ] },
];

function formatStoredValue(value: unknown): string {
  if (value === null || value === undefined) return 'Không có giá trị';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

function resolveBooleanFlag(stored: AdminSystemConfigDto | undefined, fallback: boolean): boolean {
  if (!stored) return fallback;
  if (typeof stored.value === 'boolean') return stored.value;
  if (typeof stored.value === 'string') return stored.value.toLowerCase() === 'true';
  return fallback;
}

export default function AdminSystemConfigPage() {
  const pathname = usePathname() || '/admin/settings';
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: SettingsTab =
    rawTab === 'commercial' || rawTab === 'reference' ? rawTab : 'flags';

  const [configs, setConfigs] = useState<AdminSystemConfigDto[]>([]);
  const [commercialPolicy, setCommercialPolicy] = useState<AdminCommercialPolicyDto | null>(null);
  const [policyHistory, setPolicyHistory] = useState<AdminCommercialPolicyDto[]>([]);
  const [approveTarget, setApproveTarget] = useState<AdminCommercialPolicyDto | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdminCommercialPolicyDto | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [aiRuntime, setAiRuntime] = useState<AdminAiRuntimeStatusDto | null>(null);
  const [aiRuntimeError, setAiRuntimeError] = useState('');
  const [loading, setLoading] = useState(true);
  const [configError, setConfigError] = useState('');
  const [policyError, setPolicyError] = useState('');
  const [policySaving, setPolicySaving] = useState(false);
  const [policyDraft, setPolicyDraft] = useState({
    version: `creator-payout-${new Date().toISOString().slice(0, 10)}`,
    creatorSharePct: 70,
    earningHoldHours: 168,
    payoutMinimum: 50_000,
    payoutMaximum: 10_000_000,
    reason: '',
  });

  const [pendingFlag, setPendingFlag] = useState<{
    flag: FeatureFlagDefinition;
    nextValue: boolean;
  } | null>(null);
  const [flagSaving, setFlagSaving] = useState(false);

  const loadConfigs = useCallback(async () => {
    setLoading(true);
    setConfigError('');
    setPolicyError('');
    setConfigs([]);
    setCommercialPolicy(null);
    setPolicyHistory([]);
    setAiRuntime(null);
    setAiRuntimeError('');
    try {
      const [configResult, policyResult, historyResult, aiResult] = await Promise.all([
        getAdminSystemConfigsAction(),
        getAdminCommercialPolicyAction(),
        getAdminCommercialPolicyHistoryAction(),
        getAdminAiRuntimeStatusAction(),
      ]);
      if (configResult.success && configResult.data) setConfigs(configResult.data);
      else setConfigError('Không thể tải các bản ghi cấu hình đã lưu. Hãy thử tải lại.');
      if (policyResult.success) setCommercialPolicy(policyResult.data ?? null);
      else setPolicyError('Không thể tải chính sách doanh thu Creator. Hãy thử lại.');
      if (historyResult.success && historyResult.data) {
        setPolicyHistory(Array.isArray(historyResult.data.history) ? historyResult.data.history : []);
      }
      if (aiResult.success && aiResult.data) setAiRuntime(aiResult.data);
      else setAiRuntimeError('unavailable');
    } catch {
      setConfigError('Không thể kết nối để tải trạng thái cấu hình.');
      setPolicyError('Không thể kết nối tới Payment owner.');
    } finally {
      setLoading(false);
    }
  }, []);

  async function saveCommercialPolicyProposal() {
    const draft = { ...policyDraft, version: policyDraft.version.trim(), reason: policyDraft.reason.trim() };
    if (!draft.version || draft.reason.length < 10 || draft.creatorSharePct <= 0 || draft.creatorSharePct >= 100
      || !Number.isInteger(draft.earningHoldHours) || draft.earningHoldHours < 0
      || !Number.isInteger(draft.payoutMinimum) || !Number.isInteger(draft.payoutMaximum)
      || draft.payoutMinimum < 1 || draft.payoutMaximum < draft.payoutMinimum) {
      setPolicyError('Kiểm tra phiên bản, tỷ lệ chia sẻ, thời gian giữ tiền, giới hạn rút và lý do thay đổi (>= 10 ký tự).');
      return;
    }
    setPolicySaving(true);
    setPolicyError('');
    try {
      const result = await proposeAdminCommercialPolicyAction({
        ...draft,
        basePolicyId: commercialPolicy?.id ?? null,
      });
      if (!result.success) {
        setPolicyError(result.message || 'Chưa tạo được đề xuất chính sách mới.');
        return;
      }
      setPolicyDraft((current) => ({ ...current, version: `creator-payout-${Date.now()}`, reason: '' }));
      toast('success', 'Đã tạo đề xuất chính sách (PENDING_APPROVAL)', 'Cần Admin độc lập khác phê duyệt và xác thực lại mật khẩu để áp dụng.');
      await loadConfigs();
    } finally {
      setPolicySaving(false);
    }
  }

  async function confirmToggleFlag() {
    if (!pendingFlag || flagSaving) return false;
    setFlagSaving(true);
    try {
      const result = await upsertAdminSystemConfigAction({
        key: pendingFlag.flag.key,
        value: pendingFlag.nextValue,
        description: pendingFlag.flag.description,
      });
      if (!result.success) {
        toast('error', 'Cập nhật Feature Flag thất bại', 'Vui lòng thử lại sau.');
        return false;
      }
      toast(
        'success',
        `Đã ${pendingFlag.nextValue ? 'bật' : 'tắt'} ${pendingFlag.flag.label}`,
        'Thay đổi đã được lưu vào nhật ký cấu hình.',
      );
      await loadConfigs();
      return true;
    } finally {
      setFlagSaving(false);
    }
  }

  useEffect(() => scheduleTask(() => void loadConfigs()), [loadConfigs]);

  function switchTab(nextTab: SettingsTab) {
    const next = new URLSearchParams(searchParams.toString());
    if (nextTab === 'flags') next.delete('tab');
    else next.set('tab', nextTab);
    const qs = next.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false });
  }

  const configMap = useMemo(() => new Map(configs.map((item) => [item.key, item])), [configs]);
  const knownStoredCount = STORED_GROUPS.flatMap((group) => group.settings).filter((setting) => configMap.has(setting.key)).length;
  const knownSettingCount = STORED_GROUPS.reduce((total, group) => total + group.settings.length, 0);

  return (
    <div className="space-y-6 pb-4">
      <PageHeader
        eyebrow="Hệ thống"
        title="Cấu hình & Feature Flags"
        description="Quản lý các công tắc tính năng (allowlist), chính sách thương mại theo phiên bản và đối chiếu cấu hình hệ thống."
        variant="workspace"
        className="py-1 md:py-2"
        actions={
          <Button variant="outline" className="gap-2 rounded-xl bg-white/70 font-semibold shadow-xs" onClick={() => void loadConfigs()} disabled={loading}>
            <RotateCcw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
            Tải lại
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard label="Feature Flags (Allowlist)" value={FEATURE_FLAGS_ALLOWLIST.length} hint="Các công tắc tính năng được phép điều chỉnh" icon={<ToggleLeft className="size-5" />} tone="primary" />
        <MetricCard label="Chính sách Payment" value={loading ? '...' : commercialPolicy ? commercialPolicy.version : 'Chưa có'} hint="Nguồn chuẩn do Payment owner quản lý" icon={<Percent className="size-5" />} tone="default" />
        <MetricCard label="Bản ghi Auth đã lưu" value={loading ? '...' : `${knownStoredCount}/${knownSettingCount}`} hint="Lưu trữ lịch sử trong Auth SystemConfig" icon={<Database className="size-5" />} tone="default" />
      </div>

      <nav
        aria-label="Phân mục cấu hình"
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-white/80 bg-card/85 p-1 shadow-xs"
      >
        {[
          { id: 'flags' as const, label: 'Feature Flags & Capabilities', icon: ToggleLeft },
          { id: 'commercial' as const, label: 'Thương mại', icon: Percent },
          { id: 'reference' as const, label: 'Tham chiếu & Runtime', icon: Settings2 },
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

      {loading ? <LoadingState title="Đang tải trạng thái cấu hình..." /> : (
        <>
          {configError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{configError}</p>}

          {activeTab === 'flags' && (
            <div className="space-y-4">
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4 text-xs text-foreground"
              >
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                  <p className="leading-relaxed text-muted-foreground">
                    <strong className="text-foreground">Quản lý AI:</strong> Theo dõi mức sử dụng và bật/tắt các nhóm tính năng tại trang AI. Cấu hình có hiệu lực cho các yêu cầu mới.
                  </p>
                </div>
                <Link href="/admin/ai" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                  Xem AI & Agents
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {FEATURE_FLAGS_ALLOWLIST.map((flag) => {
                  const stored = configMap.get(flag.key);
                  const currentValue = resolveBooleanFlag(stored, flag.defaultValue);
                  return (
                    <Card key={flag.key} className="rounded-2xl border-white/80 bg-card/85 shadow-xs">
                      <CardHeader className="flex flex-row items-start justify-between gap-3 pb-2">
                        <div className="min-w-0 space-y-1">
                          <CardTitle className="text-sm font-bold">{flag.label}</CardTitle>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {flag.key} · {flag.owner}
                          </p>
                        </div>
                        <StatusBadge status={currentValue ? 'ENABLED' : 'DISABLED'} size="sm" />
                      </CardHeader>
                      <CardContent className="space-y-3 pt-1">
                        <p className="text-xs leading-relaxed text-muted-foreground">{flag.description}</p>
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                          <span className="text-[11px] text-muted-foreground">
                            {stored ? `Cập nhật: ${new Date(stored.updatedAt).toLocaleString('vi-VN')}` : 'Đang dùng giá trị mặc định'}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant={currentValue ? 'outline' : 'default'}
                            onClick={() => setPendingFlag({ flag, nextValue: !currentValue })}
                            className="h-8 px-3 text-xs"
                          >
                            {currentValue ? 'Tắt tính năng' : 'Bật tính năng'}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'commercial' && (
            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader className="border-b border-white/50 pb-4">
                <CardTitle className="text-base font-bold">Chính sách thương mại đang hoạt động</CardTitle>
                <CardDescription className="text-xs">Chính sách mới được version hóa tại Payment owner. Đơn mới chụp snapshot; yêu cầu rút giữ giới hạn tại thời điểm tạo.</CardDescription>
              </CardHeader>
              <CardContent className="pt-5">
                {policyError ? (
                  <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{policyError}</p>
                ) : commercialPolicy ? (
                  <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="rounded-xl border border-white/70 bg-white/60 p-4"><dt className="text-xs text-muted-foreground">Phiên bản</dt><dd className="mt-1 font-bold">{commercialPolicy.version}</dd></div>
                    <div className="rounded-xl border border-white/70 bg-white/60 p-4"><dt className="text-xs text-muted-foreground">Phí nền tảng</dt><dd className="mt-1 font-bold">{(Number(commercialPolicy.platformFeePct) * 100).toFixed(2)}%</dd></div>
                    <div className="rounded-xl border border-white/70 bg-white/60 p-4"><dt className="text-xs text-muted-foreground">Creator nhận</dt><dd className="mt-1 font-bold">{(Number(commercialPolicy.revenueSharePct) * 100).toFixed(2)}%</dd></div>
                    <div className="rounded-xl border border-white/70 bg-white/60 p-4"><dt className="text-xs text-muted-foreground">Thời gian giữ doanh thu</dt><dd className="mt-1 font-bold">{commercialPolicy.earningHoldHours} giờ</dd></div>
                    <div className="rounded-xl border border-white/70 bg-white/60 p-4"><dt className="text-xs text-muted-foreground">Giới hạn rút mỗi yêu cầu</dt><dd className="mt-1 font-bold">{Number(commercialPolicy.payoutMinimum).toLocaleString('vi-VN')} ₫ – {Number(commercialPolicy.payoutMaximum).toLocaleString('vi-VN')} ₫</dd></div>
                    <div className="rounded-xl border border-white/70 bg-white/60 p-4"><dt className="text-xs text-muted-foreground">Hiệu lực từ</dt><dd className="mt-1 font-bold">{new Date(commercialPolicy.effectiveFrom).toLocaleString('vi-VN')}</dd></div>
                  </dl>
                ) : <p className="text-sm text-muted-foreground">Payment owner chưa trả về chính sách đang hoạt động.</p>}
                <div className="mt-6 border-t border-white/60 pt-5">
                  <h3 className="text-sm font-bold">Đề xuất phiên bản chính sách mới (Dual-Control)</h3>
                  <p className="mt-1 text-xs text-muted-foreground">Đề xuất sẽ ở trạng thái PENDING_APPROVAL và bắt buộc Admin độc lập thứ 2 xác thực lại mật khẩu để kích hoạt.</p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <Input aria-label="Phiên bản chính sách" value={policyDraft.version} onChange={(event) => setPolicyDraft((current) => ({ ...current, version: event.target.value }))} placeholder="Phiên bản" />
                    <Input aria-label="Tỷ lệ Creator phần trăm" type="number" min="1" max="99.99" step="0.01" value={policyDraft.creatorSharePct} onChange={(event) => setPolicyDraft((current) => ({ ...current, creatorSharePct: Number(event.target.value) }))} />
                    <Input aria-label="Thời gian giữ doanh thu theo giờ" type="number" min="0" max="8760" step="1" value={policyDraft.earningHoldHours} onChange={(event) => setPolicyDraft((current) => ({ ...current, earningHoldHours: Number(event.target.value) }))} />
                    <Input aria-label="Số tiền rút tối thiểu" type="number" min="1" step="1" value={policyDraft.payoutMinimum} onChange={(event) => setPolicyDraft((current) => ({ ...current, payoutMinimum: Number(event.target.value) }))} />
                    <Input aria-label="Số tiền rút tối đa" type="number" min="1" step="1" value={policyDraft.payoutMaximum} onChange={(event) => setPolicyDraft((current) => ({ ...current, payoutMaximum: Number(event.target.value) }))} />
                    <Input aria-label="Lý do thay đổi chính sách" value={policyDraft.reason} onChange={(event) => setPolicyDraft((current) => ({ ...current, reason: event.target.value }))} placeholder="Lý do đề xuất (ít nhất 10 ký tự)" />
                  </div>
                  <div className="mt-4 flex justify-end">
                    <Button type="button" disabled={policySaving} onClick={() => void saveCommercialPolicyProposal()}>
                      {policySaving ? 'Đang gửi đề xuất...' : 'Gửi đề xuất chính sách'}
                    </Button>
                  </div>
                </div>

                <div className="mt-6 border-t border-white/60 pt-5 space-y-3">
                  <h3 className="text-sm font-bold">Lịch sử & Đề xuất chờ duyệt ({policyHistory.length})</h3>
                  {policyHistory.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Chưa có lịch sử phiên bản.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {policyHistory.map((item) => (
                        <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/80 bg-white/75 p-3.5 text-xs">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold">{item.version}</span>
                              <Badge variant={item.status === 'ACTIVE' ? 'success' : item.status === 'PENDING_APPROVAL' ? 'warning' : item.status === 'REJECTED' ? 'danger' : 'outline'}>
                                {item.status === 'ACTIVE'
                                  ? 'Đang áp dụng'
                                  : item.status === 'PENDING_APPROVAL'
                                    ? 'Chờ phê duyệt'
                                    : item.status === 'REJECTED'
                                      ? 'Đã từ chối'
                                      : item.status === 'SUPERSEDED'
                                        ? 'Đã thay thế'
                                        : item.status}
                              </Badge>
                            </div>
                            <p className="text-muted-foreground">
                              Creator {(Number(item.revenueSharePct) * 100).toFixed(2)}% · Giữ doanh thu {item.earningHoldHours} giờ · Rút {Number(item.payoutMinimum).toLocaleString('vi-VN')} ₫ – {Number(item.payoutMaximum).toLocaleString('vi-VN')} ₫
                            </p>
                            <p className="text-muted-foreground">
                              Đề xuất: {item.proposedBy || 'system'} {item.approvedBy ? `· Duyệt: ${item.approvedBy}` : ''} {item.rejectedReason ? `· Từ chối: ${item.rejectedReason}` : ''}
                            </p>
                          </div>
                          {item.status === 'PENDING_APPROVAL' && (
                            <div className="flex flex-wrap gap-2">
                              <Button type="button" size="sm" onClick={() => setApproveTarget(item)}>
                                Phê duyệt (Admin 2)
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                onClick={() => {
                                  setRejectReason('');
                                  setRejectTarget(item);
                                }}
                              >
                                Từ chối
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {activeTab === 'reference' && (
            <div className="space-y-6">
              <AdminAiRuntimePanel status={aiRuntime} error={aiRuntimeError} />

              <Card className="glass-panel rounded-2xl border-white/70">
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 border-b border-white/50 pb-4">
                  <div>
                    <CardTitle className="text-base font-bold">Trạng thái cổng thanh toán SePay (Chỉ đọc)</CardTitle>
                    <CardDescription className="text-xs">
                      Tổng hợp từ cấu hình thanh toán công khai và khả năng kết nối Payment owner; không hiển thị khóa bí mật hay biến môi trường.
                    </CardDescription>
                  </div>
                  <StatusBadge
                    status={
                      policyError
                        ? 'DEGRADED'
                        : resolveBooleanFlag(configMap.get('sepay_enabled'), true)
                          ? 'ENABLED'
                          : 'DISABLED'
                    }
                    size="sm"
                  />
                </CardHeader>
                <CardContent className="grid gap-3 pt-5 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border border-white/70 bg-white/60 p-3.5">
                    <p className="text-xs text-muted-foreground">Cổng mặc định</p>
                    <p className="mt-1 font-mono text-sm font-bold text-foreground">
                      {formatStoredValue(configMap.get('payment_provider')?.value ?? 'SEPAY')}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/70 bg-white/60 p-3.5">
                    <p className="text-xs text-muted-foreground">Hiển thị checkout SePay</p>
                    <p className="mt-1 text-sm font-bold text-foreground">
                      {resolveBooleanFlag(configMap.get('sepay_enabled'), true) ? 'Đang bật' : 'Đang tắt'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/70 bg-white/60 p-3.5">
                    <p className="text-xs text-muted-foreground">Thời hạn đơn chờ</p>
                    <p className="mt-1 text-sm font-bold text-foreground">
                      {configMap.get('order_pending_minutes')?.value !== undefined
                        ? `${formatStoredValue(configMap.get('order_pending_minutes')?.value)} phút`
                        : 'Mặc định hệ thống'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/70 bg-white/60 p-3.5">
                    <p className="text-xs text-muted-foreground">Payment owner</p>
                    <p className="mt-1 text-sm font-bold text-foreground">
                      {policyError ? 'Gián đoạn kết nối' : commercialPolicy ? 'Sẵn sàng' : 'Chưa có chính sách'}
                    </p>
                  </div>
                </CardContent>
              </Card>

              {STORED_GROUPS.map((group) => (
                <Card key={group.id} className="glass-panel rounded-2xl border-white/70">
                  <CardHeader className="border-b border-white/50 pb-4">
                    <CardTitle className="text-base font-bold">{group.title}</CardTitle>
                    <CardDescription className="text-xs">Đang đọc từ Auth SystemConfig để đối chiếu lịch sử và kiểm toán.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-5">
                    {group.settings.map((setting) => {
                      const stored = configMap.get(setting.key);
                      return (
                        <div key={setting.key} className="grid gap-2 rounded-xl border border-white/70 bg-white/50 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(180px,320px)] sm:items-center">
                          <div>
                            <h3 className="text-sm font-bold">{setting.label}</h3>
                            <p className="mt-1 font-mono text-[11px] text-muted-foreground">{setting.key}</p>
                          </div>
                          <p className="break-words text-sm font-semibold text-muted-foreground">{stored ? formatStoredValue(stored.value) : 'Chưa có bản ghi'}</p>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingFlag)}
        onClose={() => {
          if (!flagSaving) setPendingFlag(null);
        }}
        onConfirm={confirmToggleFlag}
        title={pendingFlag ? `${pendingFlag.nextValue ? 'Bật' : 'Tắt'} ${pendingFlag.flag.label}` : 'Xác nhận Feature Flag'}
        message={
          pendingFlag
            ? `Thay đổi trạng thái ${pendingFlag.flag.key} thành ${pendingFlag.nextValue ? 'ENABLED' : 'DISABLED'}. Thay đổi sẽ được ghi vào nhật ký cấu hình.`
            : ''
        }
        variant={pendingFlag && !pendingFlag.nextValue ? 'danger' : 'default'}
        confirmLabel={pendingFlag?.nextValue ? 'Bật tính năng' : 'Tắt tính năng'}
        loading={flagSaving}
      />

      <ConfirmDialog
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        onConfirm={async () => {
          if (!rejectTarget) return false;
          const res = await rejectAdminCommercialPolicyAction(rejectTarget.id, rejectReason.trim());
          if (!res.success) {
            toast('error', 'Không thể từ chối đề xuất', res.message || 'Kiểm tra lại.');
            return false;
          }
          toast('success', `Đã từ chối đề xuất ${rejectTarget.version}`);
          void loadConfigs();
          return true;
        }}
        title={rejectTarget ? `Từ chối đề xuất ${rejectTarget.version}` : 'Từ chối đề xuất'}
        message="Nhập lý do từ chối tối thiểu 5 ký tự để ghi nhận kiểm toán."
        variant="danger"
        confirmLabel="Xác nhận từ chối"
        confirmationReason={{ value: rejectReason, onChange: setRejectReason, minLength: 5 }}
      />

      <AdminReauthDialog
        open={Boolean(approveTarget)}
        onOpenChange={(open) => {
          if (!open) setApproveTarget(null);
        }}
        actionTitle={approveTarget ? `Phê duyệt chính sách ${approveTarget.version}` : 'Phê duyệt chính sách'}
        actionDescription="Yêu cầu xác thực lại mật khẩu Admin độc lập khác người đề xuất."
        operation="COMMERCIAL_POLICY_APPROVE"
        targetId={approveTarget?.id ?? ''}
        payload={{ version: approveTarget?.version ?? '', basePolicyId: approveTarget?.basePolicyId ?? null }}
        confirmLabel="Phê duyệt & kích hoạt"
        onVerified={async ({ reauthToken }) => {
          if (!approveTarget) return false;
          const res = await approveAdminCommercialPolicyAction(approveTarget.id, reauthToken);
          if (!res.success) {
            toast('error', 'Phê duyệt thất bại', res.message || 'Không thể tự phê duyệt chính sách do chính bạn đề xuất.');
            return false;
          }
          toast('success', `Đã kích hoạt chính sách ${approveTarget.version}`);
          await loadConfigs();
          return true;
        }}
      />
    </div>
  );
}
