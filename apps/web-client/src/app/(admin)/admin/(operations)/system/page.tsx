'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  Gauge,
  RefreshCw,
  ServerCrash,
  ShieldAlert,
} from 'lucide-react';
import { getAdminCourseStats } from '@/app/actions/admin/courses';
import {
  getAdminFailedEventStats,
  getAdminFailedLearningOutboxAction,
  getAdminFailedPaymentOutboxAction,
} from '@/app/actions/admin/dlq';
import {
  getAdminLearningSummaryAction,
  getAdminMediaAssetsAction,
} from '@/app/actions/admin/learning';
import {
  getAdminAiRuntimeStatusAction,
  getAdminCommercialPolicyAction,
  getAdminNotificationHistoryAction,
} from '@/app/actions/admin/ops';
import { getAdminReconciliationFindingsAction } from '@/app/actions/admin/reconciliation';
import { getAdminTechnicalMonitoringAction } from '@/app/actions/admin/technical-monitoring';
import type { AdminTechnicalMonitoringDto } from '@/app/actions/admin/types';
import { getAdminUserStats } from '@/app/actions/admin/users';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminDataState, AdminMetricCard } from '@/components/admin/admin-primitives';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DEFAULT_ADMIN_TIME_ZONE } from '@/lib/admin-time';

type LaneHealth = 'HEALTHY' | 'DEGRADED' | 'UNKNOWN/STALE' | 'DOWN';

interface SystemLaneStatus {
  id: string;
  name: string;
  owner: string;
  kind: 'service' | 'worker';
  health: LaneHealth;
  summary: string;
  actionCount: number | null;
  freshnessAt: string | null;
  href: string;
  hrefLabel: string;
}

const ICT_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: DEFAULT_ADMIN_TIME_ZONE,
  dateStyle: 'short',
  timeStyle: 'short',
});

const STALE_THRESHOLD_MS = 15 * 60 * 1000;

function isTimestampStale(iso: string | null | undefined): boolean {
  if (!iso) return false;
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return true;
  return Date.now() - parsed > STALE_THRESHOLD_MS;
}

function laneBadgeVariant(health: LaneHealth): 'success' | 'warning' | 'danger' | 'outline' {
  if (health === 'HEALTHY') return 'success';
  if (health === 'DEGRADED') return 'warning';
  if (health === 'DOWN') return 'danger';
  return 'outline';
}

function monitoringBadgeVariant(status: AdminTechnicalMonitoringDto['status']): 'success' | 'warning' | 'danger' | 'outline' {
  if (status === 'OPERATIONAL') return 'success';
  if (status === 'DEGRADED') return 'warning';
  return 'outline';
}

function formatMonitoringFreshness(monitoring: AdminTechnicalMonitoringDto): string {
  if (monitoring.mode === 'disabled') return 'Giám sát kỹ thuật đang tắt theo cấu hình';
  if (monitoring.mode === 'development') return 'Chế độ Development mặc định — không truy vấn giám sát';
  if (!monitoring.freshnessAt) return 'Chưa có dấu thời gian thu thập mới';
  const updatedText = ICT_TIME.format(new Date(monitoring.freshnessAt));
  const staleText = monitoring.staleSeconds !== null ? `dữ liệu trễ ${monitoring.staleSeconds} giây` : 'chưa rõ độ trễ';
  return `Cập nhật lúc ${updatedText} · ${staleText}`;
}

export default function AdminSystemOverviewPage() {
  const [lanes, setLanes] = useState<SystemLaneStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [monitoring, setMonitoring] = useState<AdminTechnicalMonitoringDto | null>(null);
  const [monitoringLoading, setMonitoringLoading] = useState(true);
  const [monitoringError, setMonitoringError] = useState<string | null>(null);

  const monitoringPending = useRef(false);
  const loadMonitoring = useCallback(async (forceRefresh = false, background = false) => {
    if (monitoringPending.current) return;
    monitoringPending.current = true;
    if (!background) setMonitoringLoading(true);
    setMonitoringError(null);
    try {
      const response = await getAdminTechnicalMonitoringAction({ forceRefresh });
      if (response.success && response.data) {
        setMonitoring(response.data);
      } else {
        setMonitoring(null);
        setMonitoringError(response.message || 'Không thể tải trạng thái giám sát kỹ thuật.');
      }
    } catch {
      setMonitoring(null);
      setMonitoringError('Không thể tải trạng thái giám sát kỹ thuật.');
    } finally {
      monitoringPending.current = false;
      setMonitoringLoading(false);
    }
  }, []);

  const loadSystemOverview = useCallback(async () => {
    setLoading(true);
    try {
      const nowIso = new Date().toISOString();
      const [
        authRes,
        catalogRes,
        learningRes,
        paymentRes,
        mediaRes,
        notifRes,
        aiRes,
        dlqRes,
        paymentOutboxRes,
        learningOutboxRes,
        reconRes,
      ] = await Promise.allSettled([
        getAdminUserStats(),
        getAdminCourseStats(),
        getAdminLearningSummaryAction(),
        getAdminCommercialPolicyAction(),
        getAdminMediaAssetsAction({ page: 1, limit: 1 }),
        getAdminNotificationHistoryAction({ page: 1, limit: 1 }),
        getAdminAiRuntimeStatusAction(),
        getAdminFailedEventStats(),
        getAdminFailedPaymentOutboxAction(),
        getAdminFailedLearningOutboxAction(),
        getAdminReconciliationFindingsAction({ status: 'OPEN', limit: 20 }),
      ]);

      const nextLanes: SystemLaneStatus[] = [];

      // 1. Auth
      if (authRes.status === 'fulfilled' && authRes.value.success && authRes.value.data) {
        nextLanes.push({
          id: 'auth',
          name: 'Auth Service',
          owner: 'auth-service',
          kind: 'service',
          health: 'HEALTHY',
          summary: `${authRes.value.data.totalUsers.toLocaleString('vi-VN')} tài khoản · ${authRes.value.data.activeUsers.toLocaleString('vi-VN')} đang hoạt động`,
          actionCount: 0,
          freshnessAt: nowIso,
          href: '/admin/users',
          hrefLabel: 'Người dùng & Quyền',
        });
      } else {
        nextLanes.push({
          id: 'auth',
          name: 'Auth Service',
          owner: 'auth-service',
          kind: 'service',
          health: 'DOWN',
          summary: 'Không phản hồi thống kê từ Auth owner.',
          actionCount: null,
          freshnessAt: null,
          href: '/admin/users',
          hrefLabel: 'Kiểm tra Auth',
        });
      }

      // 2. Catalog
      if (catalogRes.status === 'fulfilled' && catalogRes.value.success && catalogRes.value.data) {
        nextLanes.push({
          id: 'catalog',
          name: 'Catalog Service',
          owner: 'catalog-service',
          kind: 'service',
          health: 'HEALTHY',
          summary: `${catalogRes.value.data.publishedCourses.toLocaleString('vi-VN')} khóa học xuất bản · ${catalogRes.value.data.flaggedReviews} đánh giá gắn cờ`,
          actionCount: catalogRes.value.data.flaggedReviews,
          freshnessAt: nowIso,
          href: '/admin/courses',
          hrefLabel: 'Nội dung Creator',
        });
      } else {
        nextLanes.push({
          id: 'catalog',
          name: 'Catalog Service',
          owner: 'catalog-service',
          kind: 'service',
          health: 'DOWN',
          summary: 'Không phản hồi thống kê từ Catalog owner.',
          actionCount: null,
          freshnessAt: null,
          href: '/admin/courses',
          hrefLabel: 'Kiểm tra Catalog',
        });
      }

      // 3. Learning
      if (learningRes.status === 'fulfilled' && learningRes.value.success && learningRes.value.data) {
        const capAt = learningRes.value.data.capturedAt ?? nowIso;
        nextLanes.push({
          id: 'learning',
          name: 'Learning Service',
          owner: 'learning-service',
          kind: 'service',
          health: isTimestampStale(capAt) ? 'UNKNOWN/STALE' : 'HEALTHY',
          summary: `${learningRes.value.data.activeEnrollments.toLocaleString('vi-VN')} ghi danh hoạt động · ${learningRes.value.data.issuedCertificates.toLocaleString('vi-VN')} chứng chỉ`,
          actionCount: 0,
          freshnessAt: capAt,
          href: '/admin/learning',
          hrefLabel: 'Hoạt động học',
        });
      } else {
        nextLanes.push({
          id: 'learning',
          name: 'Learning Service',
          owner: 'learning-service',
          kind: 'service',
          health: 'DOWN',
          summary: 'Không phản hồi tổng quan từ Learning owner.',
          actionCount: null,
          freshnessAt: null,
          href: '/admin/learning',
          hrefLabel: 'Kiểm tra Learning',
        });
      }

      // 4. Payment
      if (paymentRes.status === 'fulfilled' && paymentRes.value.success) {
        nextLanes.push({
          id: 'payment',
          name: 'Payment Service',
          owner: 'payment-service',
          kind: 'service',
          health: paymentRes.value.data ? 'HEALTHY' : 'UNKNOWN/STALE',
          summary: paymentRes.value.data
            ? `Chính sách ${paymentRes.value.data.version} đang hoạt động`
            : 'Chưa nhận được chính sách thương mại hiện hành.',
          actionCount: 0,
          freshnessAt: nowIso,
          href: '/admin/settings?tab=commercial',
          hrefLabel: 'Cấu hình thương mại',
        });
      } else {
        nextLanes.push({
          id: 'payment',
          name: 'Payment Service',
          owner: 'payment-service',
          kind: 'service',
          health: 'DOWN',
          summary: 'Không phản hồi từ Payment owner.',
          actionCount: null,
          freshnessAt: null,
          href: '/admin/settings',
          hrefLabel: 'Kiểm tra Cấu hình',
        });
      }

      // 5. Platform (Media + Notification)
      const mediaOk = mediaRes.status === 'fulfilled' && mediaRes.value.success;
      const notifOk = notifRes.status === 'fulfilled' && notifRes.value.success;
      nextLanes.push({
        id: 'platform',
        name: 'Platform Service (Media & Notification)',
        owner: 'platform-service',
        kind: 'service',
        health: mediaOk && notifOk ? 'HEALTHY' : mediaOk || notifOk ? 'DEGRADED' : 'DOWN',
        summary: `Media: ${mediaOk ? 'sẵn sàng' : 'gián đoạn'} · Thông báo: ${notifOk ? 'sẵn sàng' : 'gián đoạn'}`,
        actionCount: null,
        freshnessAt: mediaOk || notifOk ? nowIso : null,
        href: '/admin/notifications',
        hrefLabel: 'Thông báo & Media',
      });

      // 6. AI Runtime
      if (aiRes.status === 'fulfilled' && aiRes.value.success && aiRes.value.data) {
        const ai = aiRes.value.data;
        const asOf = ai.asOf ?? ai.unified?.asOf ?? null;
        const hasUnavailable = (ai.capabilities ?? []).some(
          (c) => c.health === 'UNAVAILABLE' || c.capacity === 'UNAVAILABLE',
        );
        const hasDegraded = (ai.capabilities ?? []).some(
          (c) => c.health === 'DEGRADED' || c.capacity === 'DEGRADED',
        );
        const isUnknown =
          ai.providerDispatchEnabled === null ||
          Boolean(ai.unified?.partial) ||
          isTimestampStale(asOf);
        const aiHealth: LaneHealth = hasUnavailable || hasDegraded
          ? 'DEGRADED'
          : isUnknown
            ? 'UNKNOWN/STALE'
            : 'HEALTHY';
        nextLanes.push({
          id: 'ai-runtime',
          name: 'AI Runtime',
          owner: 'ai-service',
          kind: 'service',
          health: aiHealth,
          summary: `Dispatch: ${ai.providerDispatchEnabled == null ? 'CHƯA XÁC ĐỊNH' : ai.providerDispatchEnabled ? 'ĐANG BẬT' : 'ĐANG TẮT'} · Tác vụ chạy: ${ai.activeTasks ?? '—'} · UNKNOWN giữ lại: ${ai.heldUnknownAttempts ?? '—'}`,
          actionCount: ai.heldUnknownAttempts ?? null,
          freshnessAt: asOf ?? nowIso,
          href: '/admin/ai',
          hrefLabel: 'Mở AI & Agents',
        });
      } else {
        nextLanes.push({
          id: 'ai-runtime',
          name: 'AI Runtime',
          owner: 'ai-service',
          kind: 'service',
          health: 'DOWN',
          summary: 'Không đọc được trạng thái vận hành từ AI owner.',
          actionCount: null,
          freshnessAt: null,
          href: '/admin/ai',
          hrefLabel: 'Kiểm tra AI',
        });
      }

      // 7. Kafka DLQ
      if (dlqRes.status === 'fulfilled' && dlqRes.value.success && dlqRes.value.data) {
        const byStatus = dlqRes.value.data.byStatus ?? {};
        const pendingDlq =
          dlqRes.value.data.pendingCount ??
          ((byStatus.PENDING ?? 0) + (byStatus.FAILED_AGAIN ?? 0));
        nextLanes.push({
          id: 'kafka-dlq',
          name: 'Kafka DLQ',
          owner: 'learning-service',
          kind: 'worker',
          health: pendingDlq > 0 ? 'DEGRADED' : 'HEALTHY',
          summary: pendingDlq > 0 ? `${pendingDlq} sự kiện đang chờ kiểm tra / phát lại` : 'Không có sự kiện lỗi tồn đọng',
          actionCount: pendingDlq,
          freshnessAt: nowIso,
          href: '/admin/dlq',
          hrefLabel: 'Xử lý DLQ',
        });
      } else {
        nextLanes.push({
          id: 'kafka-dlq',
          name: 'Kafka DLQ',
          owner: 'learning-service',
          kind: 'worker',
          health: 'DOWN',
          summary: 'Không tải được thống kê Kafka DLQ.',
          actionCount: null,
          freshnessAt: null,
          href: '/admin/dlq',
          hrefLabel: 'Mở DLQ',
        });
      }

      // 8. Payment Outbox
      if (paymentOutboxRes.status === 'fulfilled' && paymentOutboxRes.value.success && Array.isArray(paymentOutboxRes.value.data)) {
        const count = paymentOutboxRes.value.data.length;
        const capped = count >= 100;
        nextLanes.push({
          id: 'payment-outbox',
          name: 'Payment Outbox',
          owner: 'payment-service',
          kind: 'worker',
          health: count > 0 ? 'DEGRADED' : 'HEALTHY',
          summary: count === 0 ? 'Hàng đợi thanh toán thông suốt' : capped
            ? 'Ít nhất 100 sự kiện thanh toán cần đưa lại hàng đợi (danh sách bị giới hạn)'
            : `${count} sự kiện thanh toán cần đưa lại hàng đợi`,
          actionCount: capped ? null : count,
          freshnessAt: nowIso,
          href: '/admin/dlq?tab=payment-outbox',
          hrefLabel: 'Xem Payment Outbox',
        });
      } else {
        nextLanes.push({
          id: 'payment-outbox',
          name: 'Payment Outbox',
          owner: 'payment-service',
          kind: 'worker',
          health: 'DOWN',
          summary: 'Không đọc được hàng đợi Payment Outbox.',
          actionCount: null,
          freshnessAt: null,
          href: '/admin/dlq?tab=payment-outbox',
          hrefLabel: 'Kiểm tra Outbox',
        });
      }

      // 9. Learning Outbox
      if (learningOutboxRes.status === 'fulfilled' && learningOutboxRes.value.success && Array.isArray(learningOutboxRes.value.data)) {
        const count = learningOutboxRes.value.data.length;
        const capped = count >= 100;
        nextLanes.push({
          id: 'learning-outbox',
          name: 'Learning Outbox',
          owner: 'learning-service',
          kind: 'worker',
          health: count > 0 ? 'DEGRADED' : 'HEALTHY',
          summary: count === 0 ? 'Hàng đợi học tập thông suốt' : capped
            ? 'Ít nhất 100 sự kiện học tập cần đưa lại hàng đợi (danh sách bị giới hạn)'
            : `${count} sự kiện học tập cần đưa lại hàng đợi`,
          actionCount: capped ? null : count,
          freshnessAt: nowIso,
          href: '/admin/dlq?tab=learning-outbox',
          hrefLabel: 'Xem Learning Outbox',
        });
      } else {
        nextLanes.push({
          id: 'learning-outbox',
          name: 'Learning Outbox',
          owner: 'learning-service',
          kind: 'worker',
          health: 'DOWN',
          summary: 'Không đọc được hàng đợi Learning Outbox.',
          actionCount: null,
          freshnessAt: null,
          href: '/admin/dlq?tab=learning-outbox',
          hrefLabel: 'Kiểm tra Outbox',
        });
      }

      // 10. Reconciliation
      if (reconRes.status === 'fulfilled' && reconRes.value.success && Array.isArray(reconRes.value.data)) {
        const count = reconRes.value.data.length;
        const capped = count >= 20;
        nextLanes.push({
          id: 'reconciliation',
          name: 'Reconciliation',
          owner: 'payment-service',
          kind: 'worker',
          health: count > 0 ? 'DEGRADED' : 'HEALTHY',
          summary: count === 0 ? 'Không ghi nhận sai lệch OPEN' : capped
            ? 'Ít nhất 20 sai lệch đối soát OPEN cần xử lý (danh sách bị giới hạn)'
            : `${count} sai lệch đối soát OPEN cần xử lý`,
          actionCount: capped ? null : count,
          freshnessAt: nowIso,
          href: '/admin/reconciliation',
          hrefLabel: 'Mở Đối soát',
        });
      } else {
        nextLanes.push({
          id: 'reconciliation',
          name: 'Reconciliation',
          owner: 'payment-service',
          kind: 'worker',
          health: 'DOWN',
          summary: 'Không tải được trạng thái đối soát tài chính.',
          actionCount: null,
          freshnessAt: null,
          href: '/admin/reconciliation',
          hrefLabel: 'Kiểm tra Đối soát',
        });
      }

      setLanes(nextLanes);
      setCheckedAt(nowIso);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    return scheduleTask(() => {
      void loadSystemOverview();
      void loadMonitoring(false);
    });
  }, [loadSystemOverview, loadMonitoring]);

  useEffect(() => {
    if (monitoring?.mode === 'disabled' || monitoring?.mode === 'development') return;
    const refresh = () => {
      if (!document.hidden) void loadMonitoring(false, true);
    };
    const timer = window.setInterval(refresh, 16_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [loadMonitoring, monitoring?.mode]);

  const counts = useMemo(() => {
    const healthy = lanes.filter((l) => l.health === 'HEALTHY').length;
    const degraded = lanes.filter((l) => l.health === 'DEGRADED' || l.health === 'UNKNOWN/STALE').length;
    const down = lanes.filter((l) => l.health === 'DOWN').length;
    return { healthy, degraded, down };
  }, [lanes]);

  return (
    <div className="space-y-5 pb-4">
      <AdminPageHeader
        eyebrow="Vận hành · Tổng quan"
        title="Trạng thái hệ thống & Lane vận hành"
        description="Kiểm tra khả dụng và độ tươi dữ liệu của các service, worker outbox, Kafka DLQ và đối soát tài chính."
        meta={checkedAt ? <span>Kiểm tra lúc {ICT_TIME.format(new Date(checkedAt))} (ICT)</span> : undefined}
        actions={
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              void loadSystemOverview();
              void loadMonitoring(true);
            }}
            disabled={loading || monitoringLoading}
          >
            <RefreshCw className={`mr-1.5 size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Kiểm tra lại
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <AdminMetricCard
          label="Lane ổn định (HEALTHY)"
          value={loading ? null : `${counts.healthy}/${lanes.length}`}
          hint="Phản hồi bình thường và không có tồn đọng chặn"
          icon={<CheckCircle2 className="size-4" />}
          loading={loading}
        />
        <AdminMetricCard
          label="Cảnh báo / Chưa rõ (DEGRADED · UNKNOWN)"
          value={loading ? null : counts.degraded}
          hint="Có hàng đợi lỗi, sai lệch hoặc dữ liệu cũ"
          icon={<AlertTriangle className="size-4" />}
          loading={loading}
        />
        <AdminMetricCard
          label="Mất kết nối (DOWN)"
          value={loading ? null : counts.down}
          hint="Owner endpoint không phản hồi trong lần kiểm tra"
          icon={<ServerCrash className="size-4" />}
          loading={loading}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { href: '/admin/dlq', title: 'Sự kiện lỗi (DLQ & Outbox)', desc: 'Replay DLQ, Payment Outbox, Learning Outbox' },
          { href: '/admin/reconciliation', title: 'Đối soát tài chính', desc: 'Quét và khắc phục sai lệch sổ cái' },
          { href: '/admin/ai', title: 'AI & Agents', desc: 'Tuyến model, usage và tác vụ UNKNOWN' },
          { href: '/admin/settings', title: 'Cấu hình & Chính sách', desc: 'Feature flags và chính sách thương mại' },
        ].map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="group rounded-2xl border border-white/80 bg-card/85 p-4 shadow-xs transition-colors hover:bg-primary/5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-foreground">{link.title}</p>
              <ArrowUpRight className="size-3.5 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{link.desc}</p>
          </Link>
        ))}
      </div>

      <AdminDataState loading={loading} empty={lanes.length === 0}>
        <div className="grid gap-3 md:grid-cols-2">
          {lanes.map((lane) => (
            <Card key={lane.id} className="rounded-2xl border-white/80 bg-card/85 shadow-xs">
              <CardHeader className="flex flex-row items-start justify-between gap-3 pb-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    {lane.kind === 'service' ? (
                      <Activity className="size-4 text-primary" aria-hidden="true" />
                    ) : (
                      <ShieldAlert className="size-4 text-primary" aria-hidden="true" />
                    )}
                    <CardTitle className="text-sm font-bold">{lane.name}</CardTitle>
                  </div>
                  <CardDescription className="font-mono text-[11px]">{lane.owner}</CardDescription>
                </div>
                <Badge variant={laneBadgeVariant(lane.health)}>{lane.health}</Badge>
              </CardHeader>
              <CardContent className="space-y-3 pt-1 text-xs">
                <p className="leading-relaxed text-muted-foreground">{lane.summary}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                  <span className="text-[11px] text-muted-foreground">
                    {lane.freshnessAt ? `Cập nhật: ${ICT_TIME.format(new Date(lane.freshnessAt))}` : 'Chưa có dấu thời gian'}
                  </span>
                  <Link href={lane.href} className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                    {lane.hrefLabel}
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </AdminDataState>

      <section aria-labelledby="admin-technical-monitoring-heading">
        <Card className="rounded-2xl border-white/80 bg-card/85 shadow-xs">
          <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Gauge className="size-4 text-primary" aria-hidden="true" />
                <CardTitle id="admin-technical-monitoring-heading" className="text-base font-bold">
                  Giám sát kỹ thuật
                </CardTitle>
                {!monitoringLoading && monitoring && (
                  <Badge variant={monitoringBadgeVariant(monitoring.status)}>
                    {monitoring.statusLabel}
                  </Badge>
                )}
              </div>
              <CardDescription className="text-xs leading-relaxed">
                {monitoringLoading
                  ? 'Đang kiểm tra trạng thái giám sát kỹ thuật...'
                  : monitoringError
                    ? monitoringError
                    : monitoring?.summary ?? 'Chưa có thông tin giám sát kỹ thuật.'}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void loadMonitoring(true)}
                disabled={monitoringLoading}
              >
                <RefreshCw className={`mr-1.5 size-3.5 ${monitoringLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                Làm mới
              </Button>
              {monitoring?.mode === 'observability' && monitoring.grafanaHref && (
                <Button asChild size="sm">
                  <a
                    href={monitoring.grafanaHref}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Mở giám sát kỹ thuật
                    <ExternalLink className="ml-1.5 size-3.5" aria-hidden="true" />
                  </a>
                </Button>
              )}
            </div>
          </CardHeader>

          {monitoring && monitoring.mode === 'observability' && (
            <CardContent className="space-y-3 pt-1">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-border/60 bg-background/60 p-3">
                  <p className="text-[11px] font-medium text-muted-foreground">Lượt truy cập/phút</p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
                    {monitoring.requestsPerMinute !== null
                      ? monitoring.requestsPerMinute.toLocaleString('vi-VN')
                      : 'Chưa có dữ liệu'}
                  </p>
                </div>
                <div className="rounded-xl border border-border/60 bg-background/60 p-3">
                  <p className="text-[11px] font-medium text-muted-foreground">Thời gian phản hồi 95%</p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
                    {monitoring.p95LatencyMs !== null
                      ? `${monitoring.p95LatencyMs.toLocaleString('vi-VN')} ms`
                      : 'Chưa có dữ liệu'}
                  </p>
                </div>
                <div className="rounded-xl border border-border/60 bg-background/60 p-3">
                  <p className="text-[11px] font-medium text-muted-foreground">Tỷ lệ lỗi</p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-foreground">
                    {monitoring.errorRatePct !== null
                      ? `${monitoring.errorRatePct.toLocaleString('vi-VN')}%`
                      : 'Chưa có dữ liệu'}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {formatMonitoringFreshness(monitoring)}
                {monitoring.activeServices !== null ? ` · ${monitoring.activeServices} tiến trình đang gửi telemetry` : ''}
              </p>
            </CardContent>
          )}
        </Card>
      </section>
    </div>
  );
}
