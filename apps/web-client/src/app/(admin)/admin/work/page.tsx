'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  RefreshCw,
} from 'lucide-react';
import type { AdminSkillSupportRequestPage } from '@lms/types';
import { getAdminCourseStats } from '@/app/actions/admin/courses';
import { listAdminCreatorPaths } from '@/app/actions/admin/creator-paths';
import {
  getAdminFailedEventStats,
  getAdminFailedLearningOutboxAction,
  getAdminFailedPaymentOutboxAction,
} from '@/app/actions/admin/dlq';
import { getAdminAiOverviewAction, getAdminQaQuestionsAction } from '@/app/actions/admin/learning';
import { getAdminPayoutsAction } from '@/app/actions/admin/payouts';
import { getAdminReconciliationFindingsAction } from '@/app/actions/admin/reconciliation';
import { getAdminCourseFaqReportsAction } from '@/app/actions/course-faq';
import { listInstructorRequestsAdminAction } from '@/app/actions/instructor';
import { getAdminSupportTicketsAction } from '@/app/actions/support/support';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminDataState, AdminMetricCard, AdminToolbar } from '@/components/admin/admin-primitives';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DEFAULT_ADMIN_TIME_ZONE } from '@/lib/admin-time';

type LaneFilter = 'all' | 'high' | 'finance' | 'support' | 'ops';
type WorkLane = 'finance' | 'support' | 'ops';

interface WorkQueueItem {
  owner: string;
  kind: string;
  objectId: string;
  title: string;
  category: string;
  lane: WorkLane;
  state: string;
  priority: 'HIGH' | 'NORMAL';
  occurredAt?: string;
  href: string;
  capturedAt: string;
}

interface SourceStatus {
  id: string;
  label: string;
  ok: boolean;
  total: number | null;
  loadedCount: number;
}

interface AiSignalSummary {
  activeOperatorTasks: number;
  unknownUsageAttempts: number;
}

const ICT_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: DEFAULT_ADMIN_TIME_ZONE,
  dateStyle: 'short',
  timeStyle: 'short',
});

const SUPPORT_AGED_HIGH_MS = 24 * 3_600_000;

async function fetchOpenSkillSupportRequests(): Promise<{
  success: boolean;
  data?: AdminSkillSupportRequestPage;
}> {
  const response = await fetch('/api/admin/skill-support-requests?status=OPEN&pageSize=10', {
    method: 'GET',
    cache: 'no-store',
  });
  if (!response.ok) return { success: false };
  const payload = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: AdminSkillSupportRequestPage;
  } | null;
  if (!payload?.success || !payload.data) return { success: false };
  return { success: true, data: payload.data };
}

export default function AdminWorkInboxPage() {
  const [items, setItems] = useState<WorkQueueItem[]>([]);
  const [sources, setSources] = useState<SourceStatus[]>([]);
  const [aiSignal, setAiSignal] = useState<AiSignalSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<LaneFilter>('all');
  const [search, setSearch] = useState('');
  const [capturedAt, setCapturedAt] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const loadInbox = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setLoading(true);
    try {
      const syncCapturedAt = new Date().toISOString();
      const [
        supOpen,
        supProg,
        payoutRes,
        reconRes,
        appRes,
        pathRes,
        skillSupportRes,
        qaReportedRes,
        faqReportsRes,
        courseRes,
        dlqStatsRes,
        paymentOutboxRes,
        learningOutboxRes,
        aiRes,
      ] = await Promise.allSettled([
        getAdminSupportTicketsAction({ page: 1, limit: 15, status: 'OPEN' }),
        getAdminSupportTicketsAction({ page: 1, limit: 10, status: 'IN_PROGRESS' }),
        getAdminPayoutsAction({ page: 1, limit: 15, status: 'PENDING' }),
        getAdminReconciliationFindingsAction(),
        listInstructorRequestsAdminAction({
          page: 1,
          limit: 15,
          status: 'pending',
        }),
        listAdminCreatorPaths({ page: 1, limit: 15, feedbackStatus: 'WAITING_ADMIN' }),
        fetchOpenSkillSupportRequests(),
        getAdminQaQuestionsAction({ reportedOnly: true, limit: 10 }),
        getAdminCourseFaqReportsAction(),
        getAdminCourseStats(),
        getAdminFailedEventStats(),
        getAdminFailedPaymentOutboxAction(),
        getAdminFailedLearningOutboxAction(),
        getAdminAiOverviewAction(),
      ]);

      const deduped = new Map<string, WorkQueueItem>();
      const pushItem = (item: WorkQueueItem) => {
        const key = `${item.owner}:${item.kind}:${item.objectId}`;
        if (!deduped.has(key)) deduped.set(key, item);
      };
      const nextSources: SourceStatus[] = [];

      // 1. Auth Support Tickets (OPEN / IN_PROGRESS)
      if (supOpen.status === 'fulfilled' && supOpen.value.success && supOpen.value.data) {
        const openList = supOpen.value.data.items ?? [];
        const progData = supProg.status === 'fulfilled' && supProg.value.success ? supProg.value.data : null;
        const progList = progData?.items ?? [];
        const combined = [...openList, ...progList].slice(0, 12);
        const totalSup = supOpen.value.data.pagination.total + (progData?.pagination.total ?? 0);

        for (const t of combined) {
          const createdMs = Date.parse(t.createdAt);
          const isAgedOpen = t.status === 'OPEN' && Number.isFinite(createdMs) && Date.now() - createdMs >= SUPPORT_AGED_HIGH_MS;
          pushItem({
            owner: 'auth-service',
            kind: 'support-ticket',
            objectId: t.id,
            title: t.subject || `Ticket ${t.id.slice(0, 8)}`,
            category: 'Hỗ trợ',
            lane: 'support',
            priority: t.priority === 'HIGH' || isAgedOpen ? 'HIGH' : 'NORMAL',
            state: t.status,
            occurredAt: t.createdAt,
            href: `/admin/support?ticketId=${encodeURIComponent(t.id)}`,
            capturedAt: syncCapturedAt,
          });
        }
        nextSources.push({ id: 'support', label: 'Hỗ trợ', ok: true, total: totalSup, loadedCount: combined.length });
      } else {
        nextSources.push({ id: 'support', label: 'Hỗ trợ', ok: false, total: null, loadedCount: 0 });
      }

      // 2. Pending Payouts (Finance anomaly / payout workflow -> HIGH)
      if (payoutRes.status === 'fulfilled' && payoutRes.value.success && payoutRes.value.data) {
        const loaded = payoutRes.value.data.items.slice(0, 10);
        for (const p of loaded) {
          pushItem({
            owner: 'payment-service',
            kind: 'payout',
            objectId: p.id,
            title: `Yêu cầu rút ${Number(p.amount).toLocaleString('vi-VN')} ₫ (${p.instructorName || p.instructorId})`,
            category: 'Rút tiền',
            lane: 'finance',
            priority: 'HIGH',
            state: p.status,
            occurredAt: p.createdAt,
            href: `/admin/payouts?payoutId=${encodeURIComponent(p.id)}`,
            capturedAt: syncCapturedAt,
          });
        }
        nextSources.push({
          id: 'payouts',
          label: 'Rút tiền',
          ok: true,
          total: payoutRes.value.data.pagination.total,
          loadedCount: loaded.length,
        });
      } else {
        nextSources.push({ id: 'payouts', label: 'Rút tiền', ok: false, total: null, loadedCount: 0 });
      }

      // 3. Reconciliation Findings (Finance anomaly -> HIGH)
      if (reconRes.status === 'fulfilled' && reconRes.value.success && Array.isArray(reconRes.value.data)) {
        const loaded = reconRes.value.data.slice(0, 10);
        for (const f of loaded) {
          pushItem({
            owner: f.ownerService || 'payment-service',
            kind: 'reconciliation-finding',
            objectId: f.id,
            title: `${f.invariantType} · ${f.invariantKey}`,
            category: 'Đối soát',
            lane: 'finance',
            priority: 'HIGH',
            state: f.status,
            occurredAt: f.lastSeenAt,
            href: '/admin/reconciliation',
            capturedAt: syncCapturedAt,
          });
        }
        nextSources.push({
          id: 'reconciliation',
          label: 'Đối soát',
          ok: true,
          total: null,
          loadedCount: loaded.length,
        });
      } else {
        nextSources.push({ id: 'reconciliation', label: 'Đối soát', ok: false, total: null, loadedCount: 0 });
      }

      // 4. Creator Applications PENDING (Blocked workflow -> HIGH)
      if (appRes.status === 'fulfilled' && appRes.value.success) {
        const loaded = appRes.value.requests.slice(0, 10);
        for (const a of loaded) {
          pushItem({
            owner: 'auth-service',
            kind: 'creator-application',
            objectId: a.id,
            title: `Hồ sơ Creator: ${a.fullName || a.email || a.id}`,
            category: 'Creator',
            lane: 'support',
            priority: 'HIGH',
            state: a.status,
            occurredAt: a.createdAt,
            href: `/admin/creator-applications/${encodeURIComponent(a.id)}`,
            capturedAt: syncCapturedAt,
          });
        }
        nextSources.push({
          id: 'creator-apps',
          label: 'Hồ sơ Creator',
          ok: true,
          total: appRes.value.total,
          loadedCount: loaded.length,
        });
      } else {
        nextSources.push({ id: 'creator-apps', label: 'Hồ sơ Creator', ok: false, total: null, loadedCount: 0 });
      }

      // 5. Creator Paths WAITING_ADMIN (Normal triage)
      if (pathRes.status === 'fulfilled' && pathRes.value.success && pathRes.value.data) {
        const loaded = pathRes.value.data.items.slice(0, 8);
        for (const cp of loaded) {
          pushItem({
            owner: 'catalog-service',
            kind: 'creator-path-feedback',
            objectId: cp.id,
            title: cp.title || cp.slug,
            category: 'Lộ trình Creator',
            lane: 'support',
            priority: 'NORMAL',
            state: 'WAITING_ADMIN',
            href: `/admin/courses/creator-paths/${encodeURIComponent(cp.id)}`,
            capturedAt: syncCapturedAt,
          });
        }
        nextSources.push({
          id: 'paths',
          label: 'Lộ trình Creator',
          ok: true,
          total: pathRes.value.data.pagination.total,
          loadedCount: loaded.length,
        });
      } else {
        nextSources.push({ id: 'paths', label: 'Lộ trình Creator', ok: false, total: null, loadedCount: 0 });
      }

      // 6. Skill Support Requests OPEN (Normal triage)
      if (skillSupportRes.status === 'fulfilled' && skillSupportRes.value.success && skillSupportRes.value.data) {
        const loaded = skillSupportRes.value.data.entries.slice(0, 10);
        for (const req of loaded) {
          pushItem({
            owner: 'learning-service',
            kind: 'skill-support-request',
            objectId: req.id,
            title: `Yêu cầu kỹ năng: ${req.label}`,
            category: 'Kỹ năng chuẩn',
            lane: 'support',
            priority: 'NORMAL',
            state: req.status,
            occurredAt: req.createdAt,
            href: '/admin/skill-support-requests',
            capturedAt: syncCapturedAt,
          });
        }
        nextSources.push({
          id: 'skill-support',
          label: 'Yêu cầu kỹ năng',
          ok: true,
          total: skillSupportRes.value.data.total,
          loadedCount: loaded.length,
        });
      } else {
        nextSources.push({ id: 'skill-support', label: 'Yêu cầu kỹ năng', ok: false, total: null, loadedCount: 0 });
      }

      // 7. Reported Q&A (Learning owner)
      if (qaReportedRes.status === 'fulfilled' && qaReportedRes.value.success && qaReportedRes.value.data) {
        const loaded = qaReportedRes.value.data.items.slice(0, 10);
        for (const q of loaded) {
          pushItem({
            owner: 'learning-service',
            kind: 'reported-qa',
            objectId: q.id,
            title: `Q&A bị báo cáo: ${q.title}`,
            category: 'Kiểm duyệt Q&A',
            lane: 'support',
            priority: q._count.reports >= 3 ? 'HIGH' : 'NORMAL',
            state: q.isHidden ? 'HIDDEN' : 'REPORTED',
            occurredAt: q.createdAt,
            href: '/admin/support?tab=moderation',
            capturedAt: syncCapturedAt,
          });
        }
        nextSources.push({
          id: 'reported-qa',
          label: 'Q&A bị báo cáo',
          ok: true,
          total: qaReportedRes.value.data.pagination.total,
          loadedCount: loaded.length,
        });
      } else {
        nextSources.push({ id: 'reported-qa', label: 'Q&A bị báo cáo', ok: false, total: null, loadedCount: 0 });
      }

      // 8. FAQ Reports OPEN (Learning owner)
      if (faqReportsRes.status === 'fulfilled' && faqReportsRes.value.success && Array.isArray(faqReportsRes.value.data)) {
        const loaded = faqReportsRes.value.data.slice(0, 10);
        for (const rep of loaded) {
          pushItem({
            owner: 'learning-service',
            kind: 'faq-report',
            objectId: rep.id,
            title: `Báo cáo FAQ: ${rep.faq.question}`,
            category: 'Báo cáo FAQ',
            lane: 'support',
            priority: 'NORMAL',
            state: rep.status,
            occurredAt: rep.createdAt,
            href: '/admin/support?tab=faq-reports',
            capturedAt: syncCapturedAt,
          });
        }
        nextSources.push({
          id: 'faq-reports',
          label: 'Báo cáo FAQ',
          ok: true,
          total: faqReportsRes.value.data.length,
          loadedCount: loaded.length,
        });
      } else {
        nextSources.push({ id: 'faq-reports', label: 'Báo cáo FAQ', ok: false, total: null, loadedCount: 0 });
      }

      // 9. Flagged Reviews (Catalog owner)
      if (courseRes.status === 'fulfilled' && courseRes.value.success && courseRes.value.data) {
        const flagged = courseRes.value.data.flaggedReviews;
        if (flagged > 0) {
          pushItem({
            owner: 'catalog-service',
            kind: 'flagged-reviews',
            objectId: 'flagged-summary',
            title: `${flagged} đánh giá khóa học đang bị gắn cờ / cần rà soát`,
            category: 'Kiểm duyệt Đánh giá',
            lane: 'support',
            priority: 'NORMAL',
            state: 'FLAGGED',
            href: '/admin/support?tab=reviews',
            capturedAt: syncCapturedAt,
          });
        }
        nextSources.push({
          id: 'reviews',
          label: 'Đánh giá',
          ok: true,
          total: flagged,
          loadedCount: flagged > 0 ? 1 : 0,
        });
      } else {
        nextSources.push({ id: 'reviews', label: 'Đánh giá', ok: false, total: null, loadedCount: 0 });
      }

      // 10. Kafka DLQ (Learning owner -> HIGH)
      if (dlqStatsRes.status === 'fulfilled' && dlqStatsRes.value.success && dlqStatsRes.value.data) {
        const byStatus = dlqStatsRes.value.data.byStatus ?? {};
        const pendingDlq =
          dlqStatsRes.value.data.pendingCount ??
          ((byStatus.PENDING ?? 0) + (byStatus.FAILED_AGAIN ?? 0));
        if (pendingDlq > 0) {
          pushItem({
            owner: 'learning-service',
            kind: 'kafka-dlq',
            objectId: 'pending-summary',
            title: `${pendingDlq} sự kiện Kafka DLQ đang chờ kiểm tra / phát lại`,
            category: 'DLQ',
            lane: 'ops',
            priority: 'HIGH',
            state: 'PENDING',
            href: '/admin/dlq',
            capturedAt: syncCapturedAt,
          });
        }
        nextSources.push({
          id: 'dlq',
          label: 'Kafka DLQ',
          ok: true,
          total: pendingDlq,
          loadedCount: pendingDlq > 0 ? 1 : 0,
        });
      } else {
        nextSources.push({ id: 'dlq', label: 'Kafka DLQ', ok: false, total: null, loadedCount: 0 });
      }

      // 11. Failed Payment Outbox (Payment owner -> HIGH)
      if (paymentOutboxRes.status === 'fulfilled' && paymentOutboxRes.value.success && Array.isArray(paymentOutboxRes.value.data)) {
        const loaded = paymentOutboxRes.value.data.slice(0, 10);
        for (const out of loaded) {
          pushItem({
            owner: 'payment-service',
            kind: 'payment-outbox',
            objectId: out.id,
            title: `Payment Outbox lỗi: ${out.topic}`,
            category: 'Payment Outbox',
            lane: 'finance',
            priority: 'HIGH',
            state: out.status,
            occurredAt: out.updatedAt || out.createdAt,
            href: `/admin/dlq?tab=payment-outbox&outboxId=${encodeURIComponent(out.id)}`,
            capturedAt: syncCapturedAt,
          });
        }
        nextSources.push({
          id: 'payment-outbox',
          label: 'Payment Outbox',
          ok: true,
          total: paymentOutboxRes.value.data.length < 100 ? paymentOutboxRes.value.data.length : null,
          loadedCount: loaded.length,
        });
      } else {
        nextSources.push({ id: 'payment-outbox', label: 'Payment Outbox', ok: false, total: null, loadedCount: 0 });
      }

      // 12. Failed Learning Outbox (Learning owner -> HIGH)
      if (learningOutboxRes.status === 'fulfilled' && learningOutboxRes.value.success && Array.isArray(learningOutboxRes.value.data)) {
        const loaded = learningOutboxRes.value.data.slice(0, 10);
        for (const out of loaded) {
          pushItem({
            owner: 'learning-service',
            kind: 'learning-outbox',
            objectId: out.id,
            title: `Learning Outbox lỗi: ${out.topic}`,
            category: 'Learning Outbox',
            lane: 'ops',
            priority: 'HIGH',
            state: out.status,
            occurredAt: out.updatedAt || out.createdAt,
            href: `/admin/dlq?tab=learning-outbox&outboxId=${encodeURIComponent(out.id)}`,
            capturedAt: syncCapturedAt,
          });
        }
        nextSources.push({
          id: 'learning-outbox',
          label: 'Learning Outbox',
          ok: true,
          total: learningOutboxRes.value.data.length < 100 ? learningOutboxRes.value.data.length : null,
          loadedCount: loaded.length,
        });
      } else {
        nextSources.push({ id: 'learning-outbox', label: 'Learning Outbox', ok: false, total: null, loadedCount: 0 });
      }

      // 13. AI Runtime signal (summary indicator ONLY; do NOT inflate pending count with historical UNKNOWN attempts)
      if (aiRes.status === 'fulfilled' && aiRes.value.success && aiRes.value.data) {
        setAiSignal({
          activeOperatorTasks: aiRes.value.data.activeOperatorTasks,
          unknownUsageAttempts: aiRes.value.data.unknownUsageAttempts,
        });
      } else {
        setAiSignal(null);
      }

      const priorityRank = (p: WorkQueueItem['priority']) => (p === 'HIGH' ? 0 : 1);
      const sorted = Array.from(deduped.values()).sort((a, b) => {
        const pDiff = priorityRank(a.priority) - priorityRank(b.priority);
        if (pDiff !== 0) return pDiff;
        const aTime = a.occurredAt ? Date.parse(a.occurredAt) : 0;
        const bTime = b.occurredAt ? Date.parse(b.occurredAt) : 0;
        return bTime - aTime;
      });

      setItems(sorted);
      setSources(nextSources);
      setCapturedAt(syncCapturedAt);
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  useEffect(() => {
    const handleFocus = () => {
      void loadInbox();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadInbox();
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [loadInbox]);

  const unavailableSources = useMemo(() => sources.filter((s) => !s.ok), [sources]);
  const totalReported = useMemo(
    () => sources.filter((s) => s.ok).reduce((sum, s) => sum + (s.total ?? 0), 0),
    [sources],
  );
  const loadedCount = items.length;
  const highCount = useMemo(() => items.filter((i) => i.priority === 'HIGH').length, [items]);

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'high' && item.priority !== 'HIGH') return false;
      if ((filter === 'finance' || filter === 'support' || filter === 'ops') && item.lane !== filter) return false;
      if (q && !`${item.title} ${item.category} ${item.owner} ${item.kind} ${item.objectId} ${item.state}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [items, filter, search]);

  return (
    <div className="space-y-5 pb-4">
      <AdminPageHeader
        eyebrow="Tổng quan · Tác nghiệp"
        title="Việc cần xử lý"
        description="Hàng đợi tổng hợp các đầu việc cụ thể cần Admin kiểm tra, phê duyệt hoặc xử lý từ các owner service."
        meta={
          capturedAt ? (
            <span>Cập nhật lúc {ICT_TIME.format(new Date(capturedAt))} (ICT) · tự làm mới khi quay lại tab</span>
          ) : undefined
        }
        actions={
          <Button type="button" variant="outline" size="sm" onClick={() => void loadInbox()} disabled={loading}>
            <RefreshCw className={`mr-1.5 size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Tải lại hàng đợi
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <AdminMetricCard
          label="Tổng đầu việc từ các nguồn sẵn sàng"
          value={sources.some((source) => source.ok && source.total === null)
            ? '—'
            : sources.some((source) => source.ok) ? totalReported : '—'}
          hint={`Đang nạp ${loadedCount} mục chi tiết · ${unavailableSources.length > 0 ? 'chưa gồm nguồn lỗi' : sources.some((source) => source.ok && source.total === null) ? 'có nguồn bị giới hạn mẫu, tổng chưa xác định' : 'đủ tất cả nguồn'}`}
          icon={<ClipboardList className="size-4" />}
          loading={loading}
        />
        <AdminMetricCard
          label="Mức ưu tiên cao đã nạp"
          value={highCount}
          hint="Tài chính, DLQ/Outbox, hồ sơ Creator, hỗ trợ quá hạn/khẩn"
          icon={<AlertTriangle className="size-4" />}
          loading={loading}
        />
        <AdminMetricCard
          label="Nguồn kết nối"
          value={`${sources.filter((s) => s.ok).length}/${sources.length}`}
          hint={
            unavailableSources.length > 0
              ? `${unavailableSources.length} nguồn đang gián đoạn`
              : 'Tất cả nguồn sẵn sàng'
          }
          icon={<CheckCircle2 className="size-4" />}
          loading={loading}
        />
      </div>

      {aiSignal && (aiSignal.activeOperatorTasks > 0 || aiSignal.unknownUsageAttempts > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-2.5 text-xs text-foreground">
          <span>
            Chỉ báo AI Runtime: <strong>{aiSignal.activeOperatorTasks}</strong> tác vụ đang chạy ·{' '}
            <strong>{aiSignal.unknownUsageAttempts}</strong> attempt lịch sử ở trạng thái UNKNOWN (chỉ theo dõi, không phát lại mù).
          </span>
          <Link href="/admin/ai" className="font-semibold text-primary hover:underline">
            Xem AI &amp; Agents
          </Link>
        </div>
      )}

      {unavailableSources.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span>
            Không thể tải dữ liệu từ {unavailableSources.length} nguồn ({unavailableSources.map((s) => s.label).join(', ')}).
            Tổng số ở trên không tính nguồn lỗi là 0; các đầu việc còn lại vẫn hiển thị bình thường.
          </span>
        </div>
      )}

      <AdminToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Tìm theo tiêu đề, phân hệ, owner service, mã đối tượng..."
        filters={
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: `Tất cả (${loadedCount})` },
                { id: 'high', label: `Ưu tiên cao (${highCount})` },
                { id: 'finance', label: 'Tài chính' },
                { id: 'support', label: 'Hỗ trợ & Kiểm duyệt' },
                { id: 'ops', label: 'Vận hành & DLQ' },
              ] as const
            ).map((btn) => (
              <Button
                key={btn.id}
                type="button"
                size="sm"
                variant={filter === btn.id ? 'default' : 'outline'}
                onClick={() => setFilter(btn.id)}
                className="h-9 text-xs"
              >
                {btn.label}
              </Button>
            ))}
          </div>
        }
      />

      <AdminDataState
        loading={loading}
        empty={visibleItems.length === 0}
        isFiltered={Boolean(search || filter !== 'all')}
        onClearFilters={() => {
          setSearch('');
          setFilter('all');
        }}
        emptyTitle="Không có công việc tồn đọng"
        emptyDescription="Hiện chưa có yêu cầu chờ duyệt hay cảnh báo nào phù hợp bộ lọc."
      >
        <Table aria-label="Danh sách việc cần xử lý">
          <TableHeader>
            <TableRow>
              <TableHead>Công việc</TableHead>
              <TableHead>Phân hệ</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead>Mức độ</TableHead>
              <TableHead>Trạng thái</TableHead>
              <TableHead>Phát sinh</TableHead>
              <TableHead className="text-right">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleItems.map((item) => (
              <TableRow key={`${item.owner}:${item.kind}:${item.objectId}`}>
                <TableCell className="max-w-md font-semibold">{item.title}</TableCell>
                <TableCell className="text-xs">{item.category}</TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">{item.owner}</TableCell>
                <TableCell>
                  <Badge variant={item.priority === 'HIGH' ? 'danger' : 'outline'}>
                    {item.priority === 'HIGH' ? 'Ưu tiên cao' : 'Bình thường'}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant="outline">{item.state}</Badge>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {item.occurredAt ? ICT_TIME.format(new Date(item.occurredAt)) : '—'}
                </TableCell>
                <TableCell className="text-right">
                  <Link href={item.href}>
                    <Button type="button" size="sm" variant="outline" className="gap-1">
                      Xử lý
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </Button>
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </AdminDataState>
    </div>
  );
}
