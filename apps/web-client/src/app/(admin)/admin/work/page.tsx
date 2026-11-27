'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  RefreshCw,
} from 'lucide-react';
import { getAdminCourseStats } from '@/app/actions/admin/courses';
import { listAdminCreatorPaths } from '@/app/actions/admin/creator-paths';
import { getAdminAiOverviewAction } from '@/app/actions/admin/learning';
import { getAdminPayoutsAction } from '@/app/actions/admin/payouts';
import { getAdminReconciliationFindingsAction } from '@/app/actions/admin/reconciliation';
import { getAdminSupportTicketsAction } from '@/app/actions/support/support';
import { listInstructorRequestsAdminAction } from '@/app/actions/instructor';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminDataState, AdminMetricCard, AdminToolbar } from '@/components/admin/admin-primitives';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DEFAULT_ADMIN_TIME_ZONE } from '@/lib/admin-time';

type LaneFilter = 'all' | 'pending' | 'high' | 'error';

interface WorkQueueItem {
  id: string;
  title: string;
  category: string;
  owner: string;
  priority: 'HIGH' | 'NORMAL';
  statusLabel: string;
  createdAt?: string;
  href: string;
}

interface SourceStatus {
  id: string;
  label: string;
  ok: boolean;
  count: number | null;
}

const ICT_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: DEFAULT_ADMIN_TIME_ZONE,
  dateStyle: 'short',
  timeStyle: 'short',
});

export default function AdminWorkInboxPage() {
  const [items, setItems] = useState<WorkQueueItem[]>([]);
  const [sources, setSources] = useState<SourceStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<LaneFilter>('all');
  const [search, setSearch] = useState('');
  const [capturedAt, setCapturedAt] = useState<string | null>(null);

  const loadInbox = useCallback(async () => {
    setLoading(true);
    const results = await Promise.allSettled([
      getAdminSupportTicketsAction({ page: 1, limit: 15, status: 'OPEN' }),
      getAdminSupportTicketsAction({ page: 1, limit: 10, status: 'IN_PROGRESS' }),
      getAdminPayoutsAction({ page: 1, limit: 15, status: 'PENDING' }),
      getAdminReconciliationFindingsAction(),
      listInstructorRequestsAdminAction({ from: new Date(Date.now() - 90 * 86400_000).toISOString(), to: new Date().toISOString(), page: 1, limit: 15 }),
      listAdminCreatorPaths({ page: 1, limit: 15, feedbackStatus: 'WAITING_ADMIN' }),
      getAdminCourseStats(),
      getAdminAiOverviewAction(),
    ]);

    const nextItems: WorkQueueItem[] = [];
    const nextSources: SourceStatus[] = [];

    // 1. Open & In-Progress Support Tickets
    const supOpen = results[0];
    const supProg = results[1];
    if (supOpen.status === 'fulfilled' && supOpen.value.success && supOpen.value.data) {
      const openList = supOpen.value.data.items ?? [];
      const progList = supProg.status === 'fulfilled' && supProg.value.success && supProg.value.data ? supProg.value.data.items ?? [] : [];
      const combined = [...openList, ...progList];
      const totalSup = supOpen.value.data.pagination.total + (supProg.status === 'fulfilled' && supProg.value.data ? supProg.value.data.pagination.total : 0);
      nextSources.push({ id: 'support', label: 'Hỗ trợ', ok: true, count: totalSup });
      for (const t of combined.slice(0, 12)) {
        nextItems.push({
          id: `support-${t.id}`,
          title: t.subject || `Ticket ${t.id.slice(0, 8)}`,
          category: 'Hỗ trợ',
          owner: 'auth-service',
          priority: t.status === 'OPEN' ? 'HIGH' : 'NORMAL',
          statusLabel: t.status,
          createdAt: t.createdAt,
          href: `/admin/support?ticketId=${encodeURIComponent(t.id)}`,
        });
      }
    } else {
      nextSources.push({ id: 'support', label: 'Hỗ trợ', ok: false, count: null });
    }

    // 2. Pending Payouts
    const payoutRes = results[2];
    if (payoutRes.status === 'fulfilled' && payoutRes.value.success && payoutRes.value.data) {
      const pTotal = payoutRes.value.data.pagination.total;
      nextSources.push({ id: 'payouts', label: 'Rút tiền', ok: true, count: pTotal });
      for (const p of payoutRes.value.data.items.slice(0, 10)) {
        nextItems.push({
          id: `payout-${p.id}`,
          title: `Yêu cầu rút ${Number(p.amount).toLocaleString('vi-VN')} ₫ (${p.instructorName || p.instructorId})`,
          category: 'Rút tiền',
          owner: 'payment-service',
          priority: 'HIGH',
          statusLabel: p.status,
          createdAt: p.createdAt,
          href: `/admin/payouts?payoutId=${encodeURIComponent(p.id)}`,
        });
      }
    } else {
      nextSources.push({ id: 'payouts', label: 'Rút tiền', ok: false, count: null });
    }

    // 3. Reconciliation Findings
    const reconRes = results[3];
    if (reconRes.status === 'fulfilled' && reconRes.value.success && Array.isArray(reconRes.value.data)) {
      nextSources.push({ id: 'recon', label: 'Đối soát', ok: true, count: reconRes.value.data.length });
      for (const f of reconRes.value.data.slice(0, 10)) {
        nextItems.push({
          id: `recon-${f.id}`,
          title: `${f.invariantType} · ${f.invariantKey}`,
          category: 'Đối soát',
          owner: f.ownerService || 'payment-service',
          priority: f.severity === 'HIGH' || f.severity === 'CRITICAL' ? 'HIGH' : 'NORMAL',
          statusLabel: f.status,
          createdAt: f.lastSeenAt,
          href: '/admin/reconciliation',
        });
      }
    } else {
      nextSources.push({ id: 'recon', label: 'Đối soát', ok: false, count: null });
    }

    // 4. Creator Applications
    const appRes = results[4];
    if (appRes.status === 'fulfilled' && appRes.value.success) {
      const pendingApps = appRes.value.requests.filter((r) => r.status === 'PENDING');
      nextSources.push({ id: 'creator-apps', label: 'Hồ sơ Creator', ok: true, count: pendingApps.length });
      for (const a of pendingApps.slice(0, 10)) {
        nextItems.push({
          id: `app-${a.id}`,
          title: `Hồ sơ Creator: ${a.fullName || a.email || a.id}`,
          category: 'Creator',
          owner: 'auth-service',
          priority: 'HIGH',
          statusLabel: a.status,
          createdAt: a.createdAt,
          href: `/admin/creator-applications/${encodeURIComponent(a.id)}`,
        });
      }
    } else {
      nextSources.push({ id: 'creator-apps', label: 'Hồ sơ Creator', ok: false, count: null });
    }

    // 5. Creator Paths Waiting Admin
    const pathRes = results[5];
    if (pathRes.status === 'fulfilled' && pathRes.value.success && pathRes.value.data) {
      nextSources.push({ id: 'paths', label: 'Lộ trình Creator', ok: true, count: pathRes.value.data.pagination.total });
      for (const cp of pathRes.value.data.items.slice(0, 8)) {
        nextItems.push({
          id: `path-${cp.id}`,
          title: cp.title || cp.slug,
          category: 'Lộ trình Creator',
          owner: 'catalog-service',
          priority: 'NORMAL',
          statusLabel: 'WAITING_ADMIN',
          href: `/admin/courses/creator-paths/${encodeURIComponent(cp.id)}`,
        });
      }
    } else {
      nextSources.push({ id: 'paths', label: 'Lộ trình Creator', ok: false, count: null });
    }

    // 6. Course Reviews + AI Unknown signals
    const courseRes = results[6];
    if (courseRes.status === 'fulfilled' && courseRes.value.success && courseRes.value.data) {
      const flagged = courseRes.value.data.flaggedReviews;
      nextSources.push({ id: 'reviews', label: 'Đánh giá', ok: true, count: flagged });
      if (flagged > 0) {
        nextItems.push({
          id: 'reviews-flagged',
          title: `${flagged} đánh giá khóa học đang bị gắn cờ / cần rà soát`,
          category: 'Kiểm duyệt',
          owner: 'catalog-service',
          priority: 'NORMAL',
          statusLabel: 'FLAGGED',
          href: '/admin/reviews',
        });
      }
    } else {
      nextSources.push({ id: 'reviews', label: 'Đánh giá', ok: false, count: null });
    }

    const aiRes = results[7];
    if (aiRes.status === 'fulfilled' && aiRes.value.success && aiRes.value.data) {
      const unk = aiRes.value.data.unknownUsageAttempts;
      nextSources.push({ id: 'ai', label: 'AI Runtime', ok: true, count: unk });
      if (unk > 0) {
        nextItems.push({
          id: 'ai-unknown',
          title: `${unk} AI usage attempt đang ở trạng thái UNKNOWN`,
          category: 'AI & Agents',
          owner: 'ai-service',
          priority: 'HIGH',
          statusLabel: 'UNKNOWN',
          href: '/admin/ai?tab=usage',
        });
      }
    } else {
      nextSources.push({ id: 'ai', label: 'AI Runtime', ok: false, count: null });
    }

    setItems(nextItems);
    setSources(nextSources);
    setCapturedAt(new Date().toISOString());
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  const errorSources = useMemo(() => sources.filter((s) => !s.ok), [sources]);
  const totalPending = useMemo(
    () => sources.filter((s) => s.ok).reduce((sum, s) => sum + (s.count ?? 0), 0),
    [sources],
  );
  const highCount = useMemo(() => items.filter((i) => i.priority === 'HIGH').length, [items]);

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'high' && item.priority !== 'HIGH') return false;
      if (q && !`${item.title} ${item.category} ${item.owner} ${item.statusLabel}`.toLowerCase().includes(q)) {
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
        description="Danh sách đầu việc cụ thể cần Admin kiểm tra, phê duyệt hoặc xử lý theo thời gian thực từ các owner service."
        meta={capturedAt ? <span>Cập nhật lúc {ICT_TIME.format(new Date(capturedAt))} (ICT)</span> : undefined}
        actions={
          <Button type="button" variant="outline" size="sm" onClick={() => void loadInbox()} disabled={loading}>
            <RefreshCw className="mr-1.5 size-3.5" aria-hidden="true" />
            Tải lại hàng đợi
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <AdminMetricCard
          label="Tổng đầu việc chờ"
          value={totalPending}
          hint={`${items.length} mục chi tiết đang nạp`}
          icon={<ClipboardList className="size-4" />}
          loading={loading}
        />
        <AdminMetricCard
          label="Mức ưu tiên cao"
          value={highCount}
          hint="Hỗ trợ mới, rút tiền, đối soát, hồ sơ Creator"
          icon={<AlertTriangle className="size-4" />}
          loading={loading}
        />
        <AdminMetricCard
          label="Nguồn kết nối"
          value={`${sources.filter((s) => s.ok).length}/${sources.length}`}
          hint={errorSources.length > 0 ? `${errorSources.length} nguồn đang gián đoạn` : 'Tất cả nguồn sẵn sàng'}
          icon={<CheckCircle2 className="size-4" />}
          loading={loading}
        />
      </div>

      {errorSources.length > 0 && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span>
            Một số phân hệ tạm thời không phản hồi ({errorSources.map((s) => s.label).join(', ')}). Các đầu việc còn lại vẫn hiển thị bình thường.
          </span>
        </div>
      )}

      <AdminToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Tìm theo tiêu đề, phân hệ, owner service..."
        filters={
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'Tất cả đầu việc' },
                { id: 'high', label: 'Ưu tiên cao' },
                { id: 'error', label: `Nguồn lỗi (${errorSources.length})` },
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

      {filter === 'error' ? (
        <AdminDataState
          empty={errorSources.length === 0}
          emptyTitle="Tất cả owner service đều đang phản hồi"
          emptyDescription="Không ghi nhận nguồn dữ liệu lỗi trong lần đồng bộ gần nhất."
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nguồn dữ liệu</TableHead>
                <TableHead>Trạng thái</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {errorSources.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-semibold">{s.label}</TableCell>
                  <TableCell>
                    <Badge variant="danger">Không phản hồi</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </AdminDataState>
      ) : (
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
          <Table>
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
                <TableRow key={item.id}>
                  <TableCell className="max-w-md font-semibold">{item.title}</TableCell>
                  <TableCell className="text-xs">{item.category}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">{item.owner}</TableCell>
                  <TableCell>
                    <Badge variant={item.priority === 'HIGH' ? 'danger' : 'outline'}>
                      {item.priority === 'HIGH' ? 'Ưu tiên cao' : 'Bình thường'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{item.statusLabel}</Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {item.createdAt ? ICT_TIME.format(new Date(item.createdAt)) : '—'}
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
      )}
    </div>
  );
}
