'use client';

import { useEffect, useMemo, useState } from 'react';
import { Activity, Coins, Cpu, RefreshCw, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AdminDataState, AdminMetricCard, AdminPaginationBar, AdminToolbar, type AdminFilterChip } from './admin-primitives';
import { AdminPageHeader } from './AdminPageHeader';
import { AdminReauthDialog } from './AdminReauthDialog';
import { AdminAiRuntimePanel } from './ai-runtime-panel';
import { getAdminAiRuntimeStatusAction, type AdminAiRuntimeStatusDto } from '@/app/actions/admin/ops';
import {
  getAiGovernanceAction,
  getAiUsageOverviewAction,
  updateAiGovernanceAction,
  type AiGovernanceView,
  type AiHistoricalUsageOverview,
  type AiUsageOverview,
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
};

export function formatUnifiedPurpose(purpose: string | undefined) {
  if (purpose === 'MAIN') return 'Hỏi đáp';
  if (purpose === 'STUDY') return 'Ôn tập';
  if (purpose === 'ANALYSIS') return 'Phân tích';
  return 'Lịch sử / chưa phân loại';
}

const PAGE_SIZE = 15;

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

export function formatEstimatedUsdMicros(micros: number | null | undefined) {
  if (micros == null) return 'Chưa có đơn giá';
  const usd = micros / 1_000_000;
  return `~$${usd.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;
}

export function formatHistoricalAiCost(micros: number | null | undefined, missing: number) {
  const cost = micros == null ? 'Chưa có chi phí được ghi nhận'
    : `$${(micros / 1_000_000).toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`;
  return missing > 0 ? `${cost} · ${missing.toLocaleString('vi-VN')} lượt thiếu dữ liệu` : cost;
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

export function shouldForceAiUsageRefresh(current: { from: string; to: string; capability: string; model: string },
  next: { from: string; to: string; capability: string; model: string }) {
  return current.from === next.from && current.to === next.to && current.capability === next.capability && current.model === next.model;
}

export function aiUsageGroupKey(group: { day: string; userKey: string | null; capability: string; purpose?: string;
  logicalModel: string | null; model: string | null }, index: number) {
  return JSON.stringify([group.day, group.userKey, group.capability, group.purpose ?? 'UNATTRIBUTED', group.logicalModel, group.model, index]);
}

export function featureTogglePatch(key: FeatureGroupKey, enabled: boolean) {
  return { features: { [key]: { enabled } } };
}

export function resolveAiDashboardLoad(
  governance: { success: boolean; data?: AiGovernanceView | null } | null,
  usage: { success: boolean; data?: AiUsageOverview | null } | null,
  runtime: { success: boolean; data?: AdminAiRuntimeStatusDto | null } | null = null,
) {
  const hasGovernance = Boolean(governance?.success && governance.data);
  const hasUsage = Boolean(usage?.success && usage.data);
  const hasRuntime = Boolean(runtime?.success && runtime.data);
  return {
    config: hasGovernance ? governance!.data! : null,
    governanceError: hasGovernance ? '' : 'Chưa thể tải trạng thái tính năng AI. Hãy thử tải lại.',
    usage: hasUsage ? usage!.data! : null,
    usageError: hasUsage ? '' : 'Chưa thể tải số liệu sử dụng AI. Hãy thử tải lại.',
    runtime: hasRuntime ? runtime!.data! : null,
    runtimeError: hasRuntime ? '' : 'Chưa thể tải trạng thái vận hành AI. Hãy thử tải lại.',
  };
}

export function AiGovernancePanel() {
  const today = todayInICT();
  const earliestUsageDate = daysBefore(today, 89);

  const [config, setConfig] = useState<AiGovernanceView | null>(null);
  const [usage, setUsage] = useState<AiUsageOverview | null>(null);
  const [runtimeStatus, setRuntimeStatus] = useState<AdminAiRuntimeStatusDto | null>(null);
  const [governanceError, setGovernanceError] = useState('');
  const [usageError, setUsageError] = useState('');
  const [runtimeError, setRuntimeError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [pending, setPending] = useState<Pending | null>(null);

  const [to, setTo] = useState(() => todayInICT());
  const [from, setFrom] = useState(() => daysBefore(todayInICT(), 6));
  const [capability, setCapability] = useState('');
  const [model, setModel] = useState('');
  const [debouncedModel, setDebouncedModel] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const trimmed = model.trim();
    if (trimmed === debouncedModel) return;
    const timer = setTimeout(() => {
      setLoading(true);
      setDebouncedModel(trimmed);
    }, 300);
    return () => clearTimeout(timer);
  }, [model, debouncedModel]);

  useEffect(() => {
    let active = true;
    const range = resolveAiUsageDateRange(from, to);
    Promise.allSettled([
      getAiGovernanceAction(),
      range ? getAiUsageOverviewAction({ ...range, capability, model: debouncedModel })
        : Promise.resolve({ success: false, code: 400, data: null }),
    ]).then(([governanceResult, usageResult]) => {
      if (!active) return;
      const result = resolveAiDashboardLoad(
        governanceResult.status === 'fulfilled' ? governanceResult.value : null,
        usageResult.status === 'fulfilled' ? usageResult.value : null,
      );
      setConfig(result.config);
      setGovernanceError(result.governanceError);
      setUsage(result.usage);
      setUsageError(result.usageError);
      setPage(1);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [refresh, from, to, capability, debouncedModel]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => getAdminAiRuntimeStatusAction()).then((result) => {
      if (!active) return;
      const projection = resolveAiDashboardLoad(null, null, result);
      setRuntimeStatus(projection.runtime);
      setRuntimeError(projection.runtimeError);
    }).catch(() => {
      if (active) { setRuntimeStatus(null); setRuntimeError('Chưa thể tải trạng thái vận hành AI. Hãy thử tải lại.'); }
    });
    return () => { active = false; };
  }, [refresh]);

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
  const knownInput = usage ? (usage.knownInputTokens ?? usage.inputTokens ?? 0) : null;
  const knownOutput = usage ? (usage.knownOutputTokens ?? usage.outputTokens ?? 0) : null;
  const knownTotalTokens = usage
    ? (usage.knownTotalTokens ?? ((knownInput ?? 0) + (knownOutput ?? 0)))
    : null;
  const missingTokenCount = usage
    ? (usage.usageUnknownAttempts ?? 0) + (usage.unmeteredRequests ?? 0)
    : 0;
  const hasPartialTokens = Boolean(usage && (usage.incomplete || missingTokenCount > 0));

  const groups = usage?.groups ?? [];
  const totalPages = Math.max(1, Math.ceil(groups.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedGroups = useMemo(
    () => groups.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [currentPage, groups],
  );

  const activeChips: AdminFilterChip[] = [];
  if (capability) {
    activeChips.push({
      key: 'capability',
      label: `Chức năng: ${capabilityNames[capability] ?? capability}`,
      onRemove: () => { setLoading(true); setCapability(''); },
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
    const nextFrom = daysBefore(nextTo, days - 1) < earliestUsageDate ? earliestUsageDate : daysBefore(nextTo, days - 1);
    const current = { from, to, capability, model: debouncedModel };
    const next = { from: nextFrom, to: nextTo, capability, model: debouncedModel };
    setLoading(true);
    setError('');
    if (shouldForceAiUsageRefresh(current, next)) setRefresh((value) => value + 1);
    setFrom(nextFrom);
    setTo(nextTo);
  };

  const resetFilters = () => {
    const nextTo = todayInICT();
    const next = { from: daysBefore(nextTo, 6), to: nextTo, capability: '', model: '' };
    const current = { from, to, capability, model: debouncedModel };
    setLoading(true);
    setError('');
    if (shouldForceAiUsageRefresh(current, next)) setRefresh((value) => value + 1);
    setFrom(next.from);
    setTo(nextTo);
    setCapability('');
    setModel('');
    setDebouncedModel('');
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="AI & Agents"
        title="Quản lý AI"
        description="Điều khiển trạng thái bật/tắt ba nhóm AI và theo dõi lượt sử dụng, token đã ghi nhận cùng ước tính chi phí."
        actions={(
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => { setLoading(true); setError(''); setRefresh((v) => v + 1); }}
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

      {/* KPI tổng quan */}
      <section aria-label="Chỉ số tổng quan AI" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <p className="col-span-full text-xs text-muted-foreground">
          Khoảng đã chọn: {from} – {to} (ICT) cho số liệu lượt dùng, token và chi phí.
        </p>
        <AdminMetricCard
          label="Nhóm cấu hình AI đang bật"
          value={config ? `${activeGroupCount} / ${featureGroups.length}` : null}
          hint={config ? `Phiên bản cấu hình #${config.revision}` : undefined}
          icon={<Sparkles className="size-4" />}
          loading={loading && !config}
          error={Boolean(governanceError && !config)}
          onRetry={() => { setLoading(true); setRefresh((v) => v + 1); }}
        />
        <AdminMetricCard
          label="Tổng lượt sử dụng AI"
          value={usage ? usage.logicalRequests : null}
          hint={usage
            ? `Kết quả suy luận từ nhà cung cấp: ${(usage.succeeded ?? 0).toLocaleString('vi-VN')} hoàn tất · ${(usage.failed ?? 0).toLocaleString('vi-VN')} lỗi${(usage.unknown ?? 0) > 0 ? ` · ${usage.unknown} chưa rõ` : ''}`
            : undefined}
          icon={<Activity className="size-4" />}
          loading={loading && !usage}
          error={Boolean(usageError && !usage)}
          onRetry={() => { setLoading(true); setRefresh((v) => v + 1); }}
        />
        <AdminMetricCard
          label="Tổng token đã ghi nhận"
          value={knownTotalTokens}
          hint={usage
            ? `Input ${(knownInput ?? 0).toLocaleString('vi-VN')} · Output ${(knownOutput ?? 0).toLocaleString('vi-VN')}${hasPartialTokens ? ` (thiếu dữ liệu ở ${missingTokenCount} lượt)` : ''}`
            : undefined}
          icon={<Cpu className="size-4" />}
          loading={loading && !usage}
          error={Boolean(usageError && !usage)}
          onRetry={() => { setLoading(true); setRefresh((v) => v + 1); }}
        />
        <AdminMetricCard
          label="Chi phí ước tính"
          value={usage ? formatEstimatedUsdMicros(usage.estimatedCostUsdMicros) : null}
          hint={usage
            ? (usage.pricedAttempts ?? 0) > 0
              ? `Ước tính từ ${usage.pricedAttempts}/${usage.knownPhysicalGenerateAttempts ?? usage.pricedAttempts} lượt có đơn giá (không phải hóa đơn thực trả)`
              : 'Model hiện tại chưa cấu hình đơn giá ước tính'
            : undefined}
          icon={<Coins className="size-4" />}
          loading={loading && !usage}
          error={Boolean(usageError && !usage)}
          onRetry={() => { setLoading(true); setRefresh((v) => v + 1); }}
        />
      </section>

      <HistoricalAiUsageSection history={usage?.historical} />

      <AdminAiRuntimePanel status={runtimeStatus} error={runtimeError && !runtimeStatus ? runtimeError : undefined} />

      {/* Điều khiển 3 nhóm tính năng AI */}
      <section aria-labelledby="ai-feature-heading" className="space-y-3">
        <div>
          <h2 id="ai-feature-heading" className="text-base font-bold text-foreground">Tính năng AI</h2>
          <p className="text-xs text-muted-foreground">NexEdu AI dùng một công tắc chung cho Hỏi đáp, Ôn tập và Phân tích. Career AI và luồng nghiên cứu lịch sử giữ công tắc riêng. Thay đổi chỉ áp dụng cho yêu cầu mới.</p>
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

      {/* Bảng thống kê sử dụng AI */}
      <section aria-labelledby="ai-usage-heading" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="ai-usage-heading" className="text-base font-bold text-foreground">Sử dụng AI</h2>
            <p className="text-xs text-muted-foreground">
              Kết quả suy luận từ nhà cung cấp là số request lineage; physical GENERATE UNKNOWN được đếm riêng. Thống kê dùng múi giờ ICT và mã người dùng ẩn danh.
            </p>
            <p className="text-xs text-muted-foreground">Physical GENERATE attempts đang UNKNOWN (theo bộ lọc ngày/năng lực): <strong>{formatAiUsageMetric(usage?.physicalUnknownAttempts)}</strong></p>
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
                  onChange={(e) => { setLoading(true); setError(''); setFrom(e.target.value); }}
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
                  onChange={(e) => { setLoading(true); setError(''); setTo(e.target.value); }}
                  className="h-10 w-auto text-xs"
                />
              </div>
              <Select
                id="ai-usage-feature"
                aria-label="Lọc theo chức năng"
                value={capability}
                onChange={(e) => { setLoading(true); setError(''); setCapability(e.target.value); }}
                className="h-10 min-w-[180px] text-xs"
              >
                <option value="">Tất cả chức năng</option>
                {Object.entries(capabilityNames).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </Select>
            </div>
          )}
        />

        {hasPartialTokens && (
          <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs font-medium text-amber-900">
            Lưu ý phạm vi dữ liệu: có <strong>{missingTokenCount}</strong> lượt lịch sử chưa ghi nhận đủ input/output tokens. Các chỉ số token đang hiển thị phần đã ghi nhận được.
          </div>
        )}

        <AdminDataState
          loading={loading && !usage}
          loadingLabel="Đang tải thống kê sử dụng AI"
          error={usageError || null}
          onRetry={() => { setLoading(true); setRefresh((v) => v + 1); }}
          empty={Boolean(usage && groups.length === 0)}
          isFiltered={Boolean(capability || model.trim())}
          onClearFilters={resetFilters}
          emptyTitle="Không có lượt sử dụng AI trong khoảng thời gian này"
          emptyDescription="Thử mở rộng khoảng ngày hoặc xóa bộ lọc chức năng/mô hình."
        >
          {usage && groups.length > 0 && (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-2xl border border-white/80 bg-card/90 shadow-xs">
                <Table className="min-w-[820px]">
                  <caption className="sr-only">Số lượt gọi, input và output tokens theo người dùng, chức năng, mô hình và ngày</caption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ngày (ICT)</TableHead>
                      <TableHead>Người dùng</TableHead>
                      <TableHead>Chức năng</TableHead>
                      <TableHead>Mô hình</TableHead>
                      <TableHead className="text-right">Lượt gọi</TableHead>
                      <TableHead className="text-right">Input</TableHead>
                      <TableHead className="text-right">Output</TableHead>
                      <TableHead className="text-right">Tổng token</TableHead>
                      <TableHead className="text-right">Ước tính chi phí</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pagedGroups.map((group, index) => {
                      const rowInput = group.knownInputTokens ?? group.inputTokens;
                      const rowOutput = group.knownOutputTokens ?? group.outputTokens;
                      const rowTotal = group.knownTotalTokens ?? (rowInput != null && rowOutput != null ? rowInput + rowOutput : null);
                      return (
                        <TableRow key={aiUsageGroupKey(group, index)}>
                          <TableCell className="whitespace-nowrap font-medium">{group.day}</TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">{group.userKey ?? 'Ẩn danh'}</TableCell>
                          <TableCell>{capabilityNames[group.capability] ?? group.capability} · {formatUnifiedPurpose(group.purpose)}</TableCell>
                          <TableCell className="font-medium">{group.logicalModel ?? group.model ?? 'Chưa xác định'}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatAiUsageMetric(group.logicalRequests)}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatAiUsageMetric(rowInput)}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatAiUsageMetric(rowOutput)}</TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {formatAiUsageMetric(rowTotal)}
                            {group.incomplete ? <span className="ml-1 text-[10px] font-normal text-amber-700" title="Một phần lượt thiếu token">*</span> : null}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-xs text-muted-foreground">
                            {(group.pricedAttempts ?? 0) > 0 ? formatEstimatedUsdMicros(group.estimatedCostUsdMicros) : '—'}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              <AdminPaginationBar
                page={currentPage}
                totalPages={totalPages}
                total={groups.length}
                itemLabel="nhóm thống kê"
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

function formatHistoricalSourceLabel(source?: string | null) {
  if (source === 'SYNTHETIC_DEMO_REPORT_ONLY') return 'Dữ liệu demo synthetic';
  if (source === 'NEON_AI_REPORT_ONLY') return 'Lịch sử Neon (đối soát)';
  if (source === 'MIXED_REPORT_ONLY') return 'Lịch sử Neon & Dữ liệu demo synthetic';
  return 'Báo cáo lịch sử / Demo';
}

export function HistoricalAiUsageSection({ history }: { history?: AiHistoricalUsageOverview }) {
  if (!history) return null;
  const rows = [...history.groups].sort((left, right) => right.day.localeCompare(left.day)
    || (left.provider ?? '').localeCompare(right.provider ?? '') || (left.model ?? '').localeCompare(right.model ?? ''));
  const sourceBadge = formatHistoricalSourceLabel(history.source);
  return (
    <section aria-label="Báo cáo sử dụng AI lịch sử và demo" className="space-y-3 rounded-2xl border border-sky-200/70 bg-sky-50/50 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-foreground">Báo cáo sử dụng AI lịch sử &amp; Demo</h2>
          <p className="text-xs text-muted-foreground">Nguồn: {sourceBadge} · Chỉ phục vụ báo cáo, tách biệt khỏi quota, Redis HOLD và accounting thực tế. Khoảng ngày dùng múi giờ ICT.</p>
        </div>
        <StatusBadge status="ACTIVE" customLabel={sourceBadge} size="sm" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <AdminMetricCard label="Requests báo cáo" value={history.logicalRequests} hint={`${history.providerRequests.toLocaleString('vi-VN')} bản ghi provider`} icon={<Activity className="size-4" />} />
        <AdminMetricCard label="Token đã biết" value={history.knownTotalTokens ?? null} hint={`Input ${(history.knownInputTokens ?? 0).toLocaleString('vi-VN')} · Output ${(history.knownOutputTokens ?? 0).toLocaleString('vi-VN')} · ${history.usageUnknownAttempts ?? 0} lượt thiếu token`} icon={<Cpu className="size-4" />} />
        <AdminMetricCard label="Chi phí đã ghi nhận" value={history.observedCostUsdMicros == null ? 'Chưa có dữ liệu' : formatHistoricalAiCost(history.observedCostUsdMicros, 0)} hint={formatHistoricalAiCost(history.observedCostUsdMicros, history.costMissingAttempts)} icon={<Coins className="size-4" />} />
        <AdminMetricCard label="Kết quả request" value={`${history.succeeded ?? 0} hoàn tất · ${history.failed ?? 0} lỗi`} hint={`${history.unknown ?? 0} chưa rõ · ${history.reportedLatencyCount ? `latency TB ${history.averageLatencyMs?.toFixed(0) ?? '—'} ms` : 'nguồn không lưu latency'}`} icon={<Activity className="size-4" />} />
      </div>
      {rows.length === 0 ? (
        <EmptyState
          compact
          title="Chưa có dữ liệu báo cáo trong bộ lọc này"
          description="Thử mở rộng khoảng ngày hoặc xóa bộ lọc chức năng/mô hình."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-white/80 bg-card/90">
          <Table className="min-w-[820px]">
            <caption className="sr-only">Thống kê AI lịch sử và demo theo ngày, nguồn, provider và model</caption>
            <TableHeader><TableRow>
              <TableHead>Ngày (ICT)</TableHead><TableHead>Nguồn</TableHead><TableHead>Provider / model</TableHead><TableHead>Chức năng</TableHead>
              <TableHead className="text-right">Requests</TableHead><TableHead className="text-right">Input / Output</TableHead>
              <TableHead className="text-right">Chi phí đã biết</TableHead>
            </TableRow></TableHeader>
            <TableBody>{rows.map((row, index) => (
              <TableRow key={`${row.day}:${row.source ?? ''}:${row.provider}:${row.model}:${row.capability}:${index}`}>
                <TableCell>{row.day}</TableCell>
                <TableCell className="text-xs font-medium">{formatHistoricalSourceLabel(row.source ?? history.source)}</TableCell>
                <TableCell>{row.provider ?? 'Chưa xác định'} · {row.model ?? 'Chưa xác định'}</TableCell>
                <TableCell>{capabilityNames[row.capability] ?? row.capability}</TableCell>
                <TableCell className="text-right">{row.logicalRequests.toLocaleString('vi-VN')} · {row.succeeded ?? 0} OK / {row.failed ?? 0} lỗi / {row.unknown ?? 0} chưa rõ</TableCell>
                <TableCell className="text-right">{(row.knownInputTokens ?? 0).toLocaleString('vi-VN')} / {(row.knownOutputTokens ?? 0).toLocaleString('vi-VN')}</TableCell>
                <TableCell className="text-right">{formatHistoricalAiCost(row.observedCostUsdMicros, row.costMissingAttempts)}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}
