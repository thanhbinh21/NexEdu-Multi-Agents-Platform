'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Coins, Cpu, Layers, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { StatusBadge, type StatusType } from '@/components/ui/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AdminDataState, AdminMetricCard, AdminPaginationBar, AdminToolbar, type AdminFilterChip } from './admin-primitives';
import { AdminPageHeader } from './AdminPageHeader';
import { AdminReauthDialog } from './AdminReauthDialog';
import {
  getAiGovernanceAction,
  getAiOperationsUsageAction,
  updateAiGovernanceAction,
  type AiGovernanceView,
  type AiOperationRequestStatus,
  type AiOperationsOverview,
} from '@/app/actions/admin/ai-governance';

const featureGroups = [
  { key: 'learning-assistant', label: 'NexEdu AI', description: 'Công tắc dùng chung cho Hỏi đáp, Ôn tập và Phân tích trong NexEdu AI.' },
  { key: 'career-intelligence', label: 'Career AI', description: 'Phân tích CV/JD và tạo đề xuất lộ trình nghề nghiệp.' },
  { key: 'research-advisor', label: 'Nghiên cứu lịch sử', description: 'Công tắc cho luồng Research Advisor cũ; không điều khiển Phân tích trong NexEdu AI.' },
] as const;

type FeatureGroupKey = typeof featureGroups[number]['key'];

const capabilityNames: Record<string, string> = {
  'companion-text': 'NexEdu AI',
  'operator-decision': 'Operator (lịch sử)',
  'career-intelligence': 'Career AI · Phân tích CV/JD',
  'career-roadmap-generation': 'Career AI · Tạo lộ trình',
  'research-text': 'Nghiên cứu lịch sử',
  'transcription': 'Chuyển âm thanh thành văn bản',
};

const statusOptions: ReadonlyArray<{ value: AiOperationRequestStatus; label: string }> = [
  { value: 'SUCCEEDED', label: 'Thành công' },
  { value: 'FAILED', label: 'Thất bại' },
  { value: 'UNKNOWN', label: 'Chưa xác định' },
  { value: 'PENDING', label: 'Đang xử lý' },
];

export function formatUnifiedPurpose(purpose: string | null | undefined) {
  if (purpose === 'MAIN') return 'Hỏi đáp';
  if (purpose === 'STUDY') return 'Ôn tập';
  if (purpose === 'ANALYSIS') return 'Phân tích';
  return 'Chưa phân loại';
}

export function formatAiRequestStatusLabel(status: AiOperationRequestStatus | string) {
  if (status === 'SUCCEEDED') return 'Thành công';
  if (status === 'FAILED') return 'Thất bại';
  if (status === 'UNKNOWN') return 'Chưa xác định';
  return 'Đang xử lý';
}

function statusBadgeType(status: AiOperationRequestStatus): StatusType {
  if (status === 'SUCCEEDED') return 'COMPLETED';
  if (status === 'FAILED') return 'REJECTED';
  if (status === 'UNKNOWN') return 'SUSPENDED';
  return 'IN_PROGRESS';
}

export function formatOperationsRequestTime(iso: string) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '—';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return `${pick('day')}/${pick('month')} ${pick('hour')}:${pick('minute')}:${pick('second')}`;
}

const PAGE_SIZE = 20;
const AUTO_POLL_MS = 10_000;

type Pending = { key: FeatureGroupKey; enabled: boolean; expectedRevision: number; idempotencyKey: string };

function todayInICT() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
}

function daysBefore(date: string, count: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() - count);
  return value.toISOString().slice(0, 10);
}

export function formatAiUsageMetric(value: number | null | undefined) {
  return value == null ? 'Chưa đủ dữ liệu' : value.toLocaleString('vi-VN');
}

export function formatEstimatedUsdMicros(micros: number | null | undefined, zeroAsExact = false) {
  if (micros == null) return 'Chưa có đơn giá';
  const usd = micros / 1_000_000;
  const formatted = usd.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  if (zeroAsExact && micros === 0) return `$${formatted}`;
  return `~$${formatted}`;
}

export function resolveAiUsageDateRange(from: string, to: string) {
  if (!from || !to) return null;
  const start = new Date(`${from}T00:00:00+07:00`);
  const end = new Date(`${to}T00:00:00+07:00`);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start > end) return null;
  end.setTime(end.getTime() + 86_400_000);
  if (end.getTime() - start.getTime() > 90 * 86_400_000) return null;
  return { from: start.toISOString(), to: end.toISOString() };
}

export function shouldForceAiUsageRefresh(
  current: { from: string; to: string; capability: string; model: string; status: string },
  next: { from: string; to: string; capability: string; model: string; status: string },
) {
  return current.from === next.from
    && current.to === next.to
    && current.capability === next.capability
    && current.model === next.model
    && current.status === next.status;
}

export function featureTogglePatch(key: FeatureGroupKey, enabled: boolean) {
  return { features: { [key]: { enabled } } };
}

export function resolveAiDashboardLoad(
  governance: { success: boolean; data?: AiGovernanceView | null } | null,
  usage: { success: boolean; data?: AiOperationsOverview | null } | null,
) {
  const hasGovernance = Boolean(governance?.success && governance.data);
  const hasUsage = Boolean(usage?.success && usage.data);
  return {
    config: hasGovernance ? governance!.data! : null,
    governanceError: hasGovernance ? '' : 'Chưa thể tải trạng thái tính năng AI. Hãy thử tải lại.',
    usage: hasUsage ? usage!.data! : null,
    usageError: hasUsage ? '' : 'Chưa thể tải số liệu vận hành AI. Hãy thử tải lại.',
  };
}

export function mergeDashboardRefreshState(
  previous: { config: AiGovernanceView | null; usage: AiOperationsOverview | null },
  incoming: ReturnType<typeof resolveAiDashboardLoad>,
  preserveExistingOnError: boolean,
) {
  const nextConfig = incoming.config ?? (preserveExistingOnError ? previous.config : null);
  const nextUsage = incoming.usage ?? (preserveExistingOnError ? previous.usage : null);
  return {
    config: nextConfig,
    governanceError: incoming.governanceError,
    usage: nextUsage,
    usageError: incoming.usageError,
  };
}

export function AiGovernancePanel() {
  const [today, setToday] = useState(() => todayInICT());
  const earliestUsageDate = daysBefore(today, 89);

  const [config, setConfig] = useState<AiGovernanceView | null>(null);
  const [usage, setUsage] = useState<AiOperationsOverview | null>(null);
  const [governanceError, setGovernanceError] = useState('');
  const [usageError, setUsageError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [silentRefresh, setSilentRefresh] = useState(0);
  const [pending, setPending] = useState<Pending | null>(null);
  const preserveOnErrorRef = useRef(false);

  const [to, setTo] = useState(() => todayInICT());
  const [from, setFrom] = useState(() => daysBefore(todayInICT(), 6));
  const [capability, setCapability] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [model, setModel] = useState('');
  const [debouncedModel, setDebouncedModel] = useState('');
  const [page, setPage] = useState(1);
  const [dateRangeInvalid, setDateRangeInvalid] = useState(false);

  useEffect(() => {
    const trimmed = model.trim();
    if (trimmed === debouncedModel) return;
    const timer = setTimeout(() => {
      preserveOnErrorRef.current = false;
      setLoading(true);
      setDebouncedModel(trimmed);
    }, 300);
    return () => clearTimeout(timer);
  }, [model, debouncedModel]);

  useEffect(() => {
    let active = true;
    const preserveExisting = preserveOnErrorRef.current;
    preserveOnErrorRef.current = false;
    const range = resolveAiUsageDateRange(from, to);
    setDateRangeInvalid(range === null);
    Promise.allSettled([
      getAiGovernanceAction(),
      range
        ? getAiOperationsUsageAction({
          ...range,
          capability,
          model: debouncedModel,
          status: statusFilter,
          limit: 100,
        })
        : Promise.resolve(null),
    ]).then(([governanceResult, usageResult]) => {
      if (!active) return;
      const incoming = resolveAiDashboardLoad(
        governanceResult.status === 'fulfilled' ? governanceResult.value : null,
        usageResult.status === 'fulfilled' ? usageResult.value : null,
      );
      if (range === null) {
        setConfig((prev) => incoming.config ?? (preserveExisting ? prev : null));
        setGovernanceError(incoming.governanceError);
        setUsageError('Khoảng ngày chưa hợp lệ hoặc vượt quá 90 ngày. Hãy chọn Từ ngày <= Đến ngày.');
        return;
      }
      setConfig((prev) => mergeDashboardRefreshState({ config: prev, usage: null }, incoming, preserveExisting).config);
      setGovernanceError(incoming.governanceError);
      setUsage((prev) => mergeDashboardRefreshState({ config: null, usage: prev }, incoming, preserveExisting).usage);
      setUsageError(incoming.usageError);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [refresh, silentRefresh, from, to, capability, statusFilter, debouncedModel]);

  // Reset pagination whenever explicit filter criteria change (keep page intact during background polling).
  useEffect(() => {
    setPage(1);
  }, [from, to, capability, statusFilter, debouncedModel]);

  // Keep operational stats & recent request table fresh automatically via polling & focus refresh.
  useEffect(() => {
    const triggerSilentSync = () => {
      const currentDay = todayInICT();
      if (currentDay !== today) {
        setToday(currentDay);
        if (to === today) setTo(currentDay);
      }
      preserveOnErrorRef.current = true;
      setSilentRefresh((v) => v + 1);
    };
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        triggerSilentSync();
      }
    }, AUTO_POLL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') triggerSilentSync();
    };
    window.addEventListener('focus', triggerSilentSync);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', triggerSilentSync);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [today, to]);

  function requestToggle(key: FeatureGroupKey, enabled: boolean) {
    if (!config) return;
    setError('');
    setNotice('');
    setPending({ key, enabled, expectedRevision: config.revision, idempotencyKey: crypto.randomUUID() });
  }

  const mutationWithReason = (reason: string) => pending && ({
    expectedRevision: pending.expectedRevision,
    idempotencyKey: pending.idempotencyKey,
    reason,
    ...featureTogglePatch(pending.key, pending.enabled),
  });

  const activeGroupCount = featureGroups.filter(({ key }) => config?.config.features[key]?.enabled === true).length;
  const summary = usage?.summary;
  const items = usage?.items ?? [];
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedItems = useMemo(
    () => items.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [currentPage, items],
  );

  const activeChips: AdminFilterChip[] = [];
  if (capability) {
    activeChips.push({
      key: 'capability',
      label: `Chức năng: ${capabilityNames[capability] ?? capability}`,
      onRemove: () => { setLoading(true); setCapability(''); },
    });
  }
  if (statusFilter) {
    activeChips.push({
      key: 'status',
      label: `Trạng thái: ${formatAiRequestStatusLabel(statusFilter)}`,
      onRemove: () => { setLoading(true); setStatusFilter(''); },
    });
  }
  if (model.trim()) {
    activeChips.push({
      key: 'model',
      label: `Mô hình: ${model.trim()}`,
      onRemove: () => {
        if (debouncedModel !== '') setLoading(true);
        setModel('');
        setDebouncedModel('');
      },
    });
  }

  const applyPreset = (days: number) => {
    const nextTo = todayInICT();
    setToday(nextTo);
    const earliest = daysBefore(nextTo, 89);
    const nextFrom = daysBefore(nextTo, days - 1) < earliest ? earliest : daysBefore(nextTo, days - 1);
    const current = { from, to, capability, model: debouncedModel, status: statusFilter };
    const next = { from: nextFrom, to: nextTo, capability, model: debouncedModel, status: statusFilter };
    preserveOnErrorRef.current = false;
    setLoading(true);
    setError('');
    if (shouldForceAiUsageRefresh(current, next)) setRefresh((value) => value + 1);
    setFrom(nextFrom);
    setTo(nextTo);
  };

  const resetFilters = () => {
    const nextTo = todayInICT();
    setToday(nextTo);
    const next = { from: daysBefore(nextTo, 6), to: nextTo, capability: '', model: '', status: '' };
    const current = { from, to, capability, model: debouncedModel, status: statusFilter };
    preserveOnErrorRef.current = false;
    setLoading(true);
    setError('');
    if (shouldForceAiUsageRefresh(current, next)) setRefresh((value) => value + 1);
    setFrom(next.from);
    setTo(nextTo);
    setCapability('');
    setStatusFilter('');
    setModel('');
    setDebouncedModel('');
  };

  const costBasisLabel = summary?.costBasis === 'PROVIDER_REPORTED'
    ? 'Theo số liệu từ provider (tính trên lượt có đơn giá)'
    : summary?.costBasis === 'MIXED'
      ? `Kết hợp số liệu provider & đơn giá cấu hình ước tính (${summary.pricedRequests} lượt)`
      : summary?.costBasis === 'ESTIMATED_CONFIGURED'
        ? `Ước tính theo token & đơn giá cấu hình (${summary.pricedRequests} lượt) · không phải hóa đơn thực trả`
        : 'Chưa cấu hình đơn giá ước tính cho mô hình đang dùng';

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="AI & Agents"
        title="Quản lý AI"
        description="Điều khiển trạng thái bật/tắt các nhóm AI và theo dõi request thực tế, token usage cùng chi phí USD ước tính."
        actions={(
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const currentDay = todayInICT();
              if (currentDay !== today) {
                setToday(currentDay);
                if (to === today) setTo(currentDay);
              }
              preserveOnErrorRef.current = false;
              setLoading(true);
              setError('');
              setRefresh((v) => v + 1);
            }}
            disabled={loading}
            className="gap-1.5"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Tải lại
          </Button>
        )}
      />

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => { setLoading(true); setError(''); setRefresh((v) => v + 1); }}>
            Thử lại
          </Button>
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-sm font-medium text-emerald-800">
          {notice}
        </div>
      )}

      {/* KPI vận hành thực tế */}
      <section aria-label="Chỉ số vận hành AI" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <p className="col-span-full text-xs text-muted-foreground">
          Khoảng đã chọn: {from} – {to} (ICT) · Tự động cập nhật mỗi 10 giây khi tab đang mở{usage?.asOf ? ` · Cập nhật lúc ${formatOperationsRequestTime(usage.asOf)}` : ''}.
        </p>
        <AdminMetricCard
          label="Tổng Provider Requests"
          value={summary ? summary.totalRequests : null}
          hint={config ? `${activeGroupCount}/${featureGroups.length} nhóm AI đang bật (cấu hình #${config.revision})` : undefined}
          icon={<Layers className="size-4" />}
          loading={loading && !usage}
          error={Boolean(usageError && !usage)}
          onRetry={() => { setLoading(true); setRefresh((v) => v + 1); }}
        />
        <AdminMetricCard
          label="Kết quả Request"
          value={summary ? `${summary.succeeded.toLocaleString('vi-VN')} thành công · ${summary.failed.toLocaleString('vi-VN')} thất bại` : null}
          hint={summary
            ? `Chưa xác định: ${summary.unknown.toLocaleString('vi-VN')}${summary.pending > 0 ? ` · Đang xử lý: ${summary.pending.toLocaleString('vi-VN')}` : ''}`
            : undefined}
          icon={<Activity className="size-4" />}
          loading={loading && !usage}
          error={Boolean(usageError && !usage)}
          onRetry={() => { setLoading(true); setRefresh((v) => v + 1); }}
        />
        <AdminMetricCard
          label="Tổng Token Usage"
          value={summary ? summary.totalTokens : null}
          hint={summary
            ? `Input ${formatAiUsageMetric(summary.inputTokens)} · Output ${formatAiUsageMetric(summary.outputTokens)}${summary.missingUsageRequests > 0 ? ` · ${summary.missingUsageRequests.toLocaleString('vi-VN')} lượt thiếu usage` : ''}`
            : undefined}
          icon={<Cpu className="size-4" />}
          loading={loading && !usage}
          error={Boolean(usageError && !usage)}
          onRetry={() => { setLoading(true); setRefresh((v) => v + 1); }}
        />
        <AdminMetricCard
          label="Chi phí USD Ước tính"
          value={summary ? formatEstimatedUsdMicros(summary.estimatedCostUsdMicros) : null}
          hint={summary ? costBasisLabel : undefined}
          icon={<Coins className="size-4" />}
          loading={loading && !usage}
          error={Boolean(usageError && !usage)}
          onRetry={() => { setLoading(true); setRefresh((v) => v + 1); }}
        />
      </section>

      {/* Điều khiển 3 nhóm tính năng AI */}
      <section aria-labelledby="ai-feature-heading" className="space-y-3">
        <div>
          <h2 id="ai-feature-heading" className="text-base font-bold text-foreground">Điều khiển tính năng AI</h2>
          <p className="text-xs text-muted-foreground">Bật hoặc tạm dừng từng nhóm AI; thay đổi được lưu bền vững và chỉ áp dụng cho request mới.</p>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {featureGroups.map(({ key, label, description }) => {
            const feature = config?.config.features[key];
            const enabled = feature?.enabled === true;
            const available = Boolean(feature);
            const stateLabel = loading && !config
              ? 'Đang tải…'
              : available
                ? enabled ? 'Đang bật' : 'Đang tạm dừng'
                : governanceError ? 'Lỗi tải trạng thái' : 'Chưa có cấu hình';

            return (
              <Card key={key} className="flex flex-col justify-between rounded-2xl border-white/80 bg-card/85 shadow-xs">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-base font-bold">{label}</CardTitle>
                    <StatusBadge
                      status={!available ? 'ARCHIVED' : enabled ? 'ACTIVE' : 'SUSPENDED'}
                      customLabel={stateLabel}
                      size="sm"
                    />
                  </div>
                  <CardDescription className="text-xs leading-relaxed">{description}</CardDescription>
                </CardHeader>
                <CardContent className="pt-0">
                  <Button
                    type="button"
                    size="sm"
                    variant={enabled ? 'outline' : 'default'}
                    className="w-full"
                    disabled={!available || loading || Boolean(pending)}
                    role="switch"
                    aria-checked={available ? enabled : undefined}
                    aria-label={available ? `${enabled ? 'Tạm dừng' : 'Bật'} ${label}` : `${label}: ${stateLabel}`}
                    onClick={() => requestToggle(key, !enabled)}
                  >
                    {available ? (enabled ? 'Tạm dừng nhóm này' : 'Bật lại nhóm này') : 'Không khả dụng'}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {governanceError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            <span>{governanceError}</span>
            <Button variant="outline" size="sm" onClick={() => { setLoading(true); setRefresh((v) => v + 1); }}>
              Thử lại
            </Button>
          </div>
        )}
      </section>

      {/* Bảng duy nhất cho các requests AI gần đây */}
      <section aria-labelledby="ai-usage-heading" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="ai-usage-heading" className="text-base font-bold text-foreground">Các requests AI gần đây</h2>
            <p className="text-xs text-muted-foreground">
              Sắp xếp mới nhất trước (múi giờ ICT), chỉ tính dữ liệu thực thi thực tế từ provider. Số liệu chi phí là ước tính tham khảo theo token và đơn giá cấu hình.
              {summary && summary.totalRequests > items.length
                ? ` Đang hiển thị ${items.length.toLocaleString('vi-VN')}/${summary.totalRequests.toLocaleString('vi-VN')} requests mới nhất (tổng KPI phía trên tính toàn bộ khoảng đã chọn).`
                : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: 'Hôm nay', days: 1 },
              { label: '7 ngày', days: 7 },
              { label: '30 ngày', days: 30 },
              { label: '90 ngày', days: 90 },
            ].map((preset) => (
              <Button
                key={preset.days}
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-lg px-2.5 text-xs"
                onClick={() => applyPreset(preset.days)}
              >
                {preset.label}
              </Button>
            ))}
          </div>
        </div>

        <AdminToolbar
          searchValue={model}
          onSearchChange={(val) => { setError(''); setModel(val); }}
          searchPlaceholder="Lọc theo mô hình (vd: deepseek, gpt-oss)..."
          searchLabel="Lọc theo mô hình"
          activeChips={activeChips}
          onReset={resetFilters}
          filters={(
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <label className="text-xs font-medium text-muted-foreground whitespace-nowrap" htmlFor="ai-usage-from">Từ</label>
                <Input
                  id="ai-usage-from"
                  type="date"
                  value={from}
                  min={earliestUsageDate}
                  max={to}
                  onChange={(e) => { preserveOnErrorRef.current = false; setLoading(true); setError(''); setFrom(e.target.value); }}
                  className="h-10 w-auto text-xs"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <label className="text-xs font-medium text-muted-foreground whitespace-nowrap" htmlFor="ai-usage-to">Đến</label>
                <Input
                  id="ai-usage-to"
                  type="date"
                  value={to}
                  min={from}
                  max={today}
                  onChange={(e) => { preserveOnErrorRef.current = false; setLoading(true); setError(''); setTo(e.target.value); }}
                  className="h-10 w-auto text-xs"
                />
              </div>
              <Select
                id="ai-usage-feature"
                aria-label="Lọc theo chức năng"
                value={capability}
                onChange={(e) => { preserveOnErrorRef.current = false; setLoading(true); setError(''); setCapability(e.target.value); }}
                className="h-10 min-w-[170px] text-xs"
              >
                <option value="">Tất cả chức năng</option>
                {Object.entries(capabilityNames).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </Select>
              <Select
                id="ai-usage-status"
                aria-label="Lọc theo trạng thái"
                value={statusFilter}
                onChange={(e) => { preserveOnErrorRef.current = false; setLoading(true); setError(''); setStatusFilter(e.target.value); }}
                className="h-10 min-w-[140px] text-xs"
              >
                <option value="">Tất cả trạng thái</option>
                {statusOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </Select>
            </div>
          )}
        />

        {dateRangeInvalid && (
          <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-2.5 text-xs font-medium text-amber-900">
            Khoảng ngày chưa hợp lệ hoặc vượt quá 90 ngày. Đang giữ lại số liệu hợp lệ trước đó.
          </div>
        )}
        {usageError && usage && !dateRangeInvalid && (
          <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-2.5 text-xs font-medium text-amber-900">
            Không thể làm mới số liệu nền lúc này; đang giữ lại dữ liệu đã tải gần nhất.
          </div>
        )}

        <AdminDataState
          loading={loading && !usage}
          loadingLabel="Đang tải danh sách requests AI"
          error={usageError && !usage ? usageError : null}
          onRetry={() => { preserveOnErrorRef.current = false; setLoading(true); setRefresh((v) => v + 1); }}
          empty={Boolean(usage && items.length === 0)}
          isFiltered={Boolean(capability || statusFilter || model.trim())}
          onClearFilters={resetFilters}
          emptyTitle="Không có request AI nào trong khoảng thời gian này"
          emptyDescription="Thử mở rộng khoảng ngày hoặc xóa bộ lọc chức năng, trạng thái hoặc mô hình."
        >
          {usage && items.length > 0 && (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-2xl border border-white/80 bg-card/90 shadow-xs">
                <Table className="min-w-[880px]">
                  <caption className="sr-only">Danh sách các provider requests AI gần đây, sắp xếp mới nhất trước</caption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Thời gian (ICT)</TableHead>
                      <TableHead>Chức năng</TableHead>
                      <TableHead>Model</TableHead>
                      <TableHead className="text-right">Token usage</TableHead>
                      <TableHead className="text-right">Chi phí ước tính</TableHead>
                      <TableHead>Trạng thái</TableHead>
                      <TableHead>Ghi chú / Lỗi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pagedItems.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="whitespace-nowrap font-mono text-xs" title={item.createdAt}>
                          {formatOperationsRequestTime(item.createdAt)}
                        </TableCell>
                        <TableCell className="text-sm">
                          <span className="font-medium text-foreground">{capabilityNames[item.capability] ?? item.capability}</span>
                          {item.purpose ? <span className="text-muted-foreground"> · {formatUnifiedPurpose(item.purpose)}</span> : null}
                        </TableCell>
                        <TableCell className="text-sm">
                          <span className="font-medium">{item.logicalModel ?? item.model ?? 'Chưa xác định'}</span>
                          {item.attemptCount > 1 ? <span className="ml-1.5 text-xs text-muted-foreground">({item.attemptCount} lần thử)</span> : null}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-xs">
                          {item.totalTokens !== null ? (
                            <div>
                              <span className="font-semibold text-foreground">{item.totalTokens.toLocaleString('vi-VN')}</span>
                              <span className="block text-[11px] text-muted-foreground">
                                In {item.inputTokens?.toLocaleString('vi-VN') ?? '—'} · Out {item.outputTokens?.toLocaleString('vi-VN') ?? '—'}
                              </span>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">Chưa ghi nhận</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-xs text-muted-foreground">
                          {item.estimatedCostUsdMicros !== null
                            ? formatEstimatedUsdMicros(item.estimatedCostUsdMicros, item.costBasis === 'PROVIDER_REPORTED' && item.estimatedCostUsdMicros === 0)
                            : '—'}
                        </TableCell>
                        <TableCell>
                          <StatusBadge
                            status={statusBadgeType(item.status)}
                            customLabel={formatAiRequestStatusLabel(item.status)}
                            size="sm"
                          />
                        </TableCell>
                        <TableCell className="max-w-[240px] text-xs text-muted-foreground">
                          {item.errorSummary ?? '—'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <AdminPaginationBar
                page={currentPage}
                totalPages={totalPages}
                total={items.length}
                itemLabel="requests gần đây"
                loading={loading}
                onPageChange={setPage}
              />
            </div>
          )}
        </AdminDataState>
      </section>

      <AdminReauthDialog
        open={Boolean(pending)}
        onOpenChange={(open) => { if (!open) setPending(null); }}
        requireReason
        actionTitle="Xác nhận thay đổi tính năng AI"
        operation="ai.features.update"
        targetId="ai"
        actionDescription="Thay đổi được lưu bền vững và ghi nhật ký. Tạm dừng chỉ chặn yêu cầu mới; yêu cầu đã gửi vẫn được ghi nhận kết quả."
        getPayload={({ reason }) => mutationWithReason(reason)}
        onVerified={async ({ reason, reauthToken }) => {
          if (!pending) return false;
          try {
            const result = await updateAiGovernanceAction(mutationWithReason(reason)!, reauthToken);
            if (!result.success) {
              setError(result.code === 409 ? 'Cấu hình đã thay đổi. Hãy tải lại trước khi thử tiếp.' : 'Chưa lưu được thay đổi. Hãy kiểm tra quyền và xác thực lại.');
              return false;
            }
            setError('');
            setNotice('Đã lưu thay đổi và ghi nhận nhật ký.');
            setRefresh((v) => v + 1);
            return true;
          } catch {
            setError('Chưa lưu được thay đổi. Vui lòng thử lại.');
            return false;
          }
        }}
      />
    </div>
  );
}
