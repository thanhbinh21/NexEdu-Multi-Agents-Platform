'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  Bot,
  Cpu,
  FileSearch,
  Layers,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  getAdminAiIncidentsAction,
  getAdminAiProvidersAction,
  getAdminAiResearchAction,
  getAdminAiRuntimeStatusAction,
  getAdminAiTasksAction,
  getAdminAiUsageAction,
  type AdminAiRuntimeStatusDto,
} from '@/app/actions/admin/ops';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminDataState, AdminDrawer, AdminMetricCard } from '@/components/admin/admin-primitives';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DEFAULT_ADMIN_TIME_ZONE } from '@/lib/admin-time';
import { AdminAiRuntimePanel } from '../system-config/ai-runtime-panel';

type AiTab = 'runtime' | 'providers' | 'usage' | 'tasks' | 'research' | 'incidents';

const ICT_DATE_TIME = new Intl.DateTimeFormat('vi-VN', {
  timeZone: DEFAULT_ADMIN_TIME_ZONE,
  dateStyle: 'short',
  timeStyle: 'short',
});

function formatUsdMicros(raw: string | number | null | undefined): string {
  const micros = Number(raw);
  if (!Number.isFinite(micros)) return '—';
  const usd = micros / 1_000_000;
  return `$${usd.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 6 })}`;
}

export default function AdminAiHubPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: AiTab =
    rawTab === 'providers' || rawTab === 'usage' || rawTab === 'tasks' || rawTab === 'research' || rawTab === 'incidents'
      ? rawTab
      : 'runtime';

  const [runtime, setRuntime] = useState<AdminAiRuntimeStatusDto | null>(null);
  const [providers, setProviders] = useState<Awaited<ReturnType<typeof getAdminAiProvidersAction>>['data']>(null);
  const [usage, setUsage] = useState<Awaited<ReturnType<typeof getAdminAiUsageAction>>['data']>(null);
  const [tasks, setTasks] = useState<Awaited<ReturnType<typeof getAdminAiTasksAction>>['data']>(null);
  const [research, setResearch] = useState<Awaited<ReturnType<typeof getAdminAiResearchAction>>['data']>(null);
  const [incidents, setIncidents] = useState<Awaited<ReturnType<typeof getAdminAiIncidentsAction>>['data']>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tabErrors, setTabErrors] = useState<Partial<Record<AiTab, string>>>({});
  const [drawerItem, setDrawerItem] = useState<{ title: string; subtitle?: string; data: unknown } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    setTabErrors({});
    const [rRes, pRes, uRes, tRes, resRes, incRes] = await Promise.allSettled([
      getAdminAiRuntimeStatusAction(),
      getAdminAiProvidersAction(),
      getAdminAiUsageAction({ limit: 25 }),
      getAdminAiTasksAction({ limit: 25 }),
      getAdminAiResearchAction(25),
      getAdminAiIncidentsAction(),
    ]);

    const nextTabErrors: Partial<Record<AiTab, string>> = {};
    if (rRes.status === 'fulfilled' && rRes.value.success && rRes.value.data) {
      setRuntime(rRes.value.data);
    } else {
      const msg = rRes.status === 'fulfilled' ? rRes.value.message : '';
      setError(msg || 'Chưa đọc được trạng thái vận hành AI.');
    }
    if (pRes.status === 'fulfilled' && pRes.value.success) setProviders(pRes.value.data);
    else nextTabErrors.providers = 'Chưa tải được dữ liệu nhà cung cấp và hạn mức AI.';
    if (uRes.status === 'fulfilled' && uRes.value.success) setUsage(uRes.value.data);
    else nextTabErrors.usage = 'Chưa tải được nhật ký sử dụng AI.';
    if (tRes.status === 'fulfilled' && tRes.value.success) setTasks(tRes.value.data);
    else nextTabErrors.tasks = 'Chưa tải được danh sách tác vụ Agent.';
    if (resRes.status === 'fulfilled' && resRes.value.success) setResearch(resRes.value.data);
    else nextTabErrors.research = 'Chưa tải được danh sách phiên Research Advisor.';
    if (incRes.status === 'fulfilled' && incRes.value.success) setIncidents(incRes.value.data);
    else nextTabErrors.incidents = 'Chưa tải được danh sách sự cố AI.';

    setTabErrors(nextTabErrors);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function switchTab(nextTab: AiTab) {
    const next = new URLSearchParams(searchParams.toString());
    if (nextTab === 'runtime') next.delete('tab');
    else next.set('tab', nextTab);
    const qs = next.toString();
    router.replace(`/admin/ai${qs ? `?${qs}` : ''}`, { scroll: false });
  }

  const incidentCount =
    (incidents?.unknownAttempts.length ?? 0) +
    (incidents?.failedRequests.length ?? 0) +
    (incidents?.deadJobs.length ?? 0);

  return (
    <div className="space-y-5 pb-4">
      <AdminPageHeader
        eyebrow="AI & Agents"
        title="Giám sát AI, Nhà cung cấp & Agents"
        description="Quan sát trạng thái vận hành, hạn mức nhà cung cấp, nhật ký sử dụng, tác vụ Agent và Research Advisor."
        meta={runtime?.asOf ? <span>Đồng bộ: {ICT_DATE_TIME.format(new Date(runtime.asOf))}</span> : undefined}
        actions={
          <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => void loadAll()}>
            <RefreshCw className={`mr-1.5 size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Tải lại
          </Button>
        }
      />

      <div role="status" className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-primary/20 bg-primary/5 p-3.5 text-xs">
        <ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden="true" />
        <p className="text-muted-foreground">
          <strong className="text-foreground">Chính sách Always-Enabled:</strong> Toàn bộ năng lực AI đã được phê duyệt luôn giữ trạng thái bật cấu hình. Màn hình này chỉ giám sát sức khỏe vận hành, hạn mức và sự cố.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <AdminMetricCard
          label="Trạng thái điều phối AI"
          value={runtime?.authority?.state ?? (runtime?.providerDispatchEnabled ? 'Đang bật' : 'Tạm dừng')}
          hint={runtime?.authority ? `Thế hệ ${runtime.authority.generation} · Phiên ${runtime.authority.epoch}` : 'Dịch vụ AI'}
          icon={<Cpu className="size-4" />}
          loading={loading}
        />
        <AdminMetricCard
          label="Tác vụ Agent đang chạy"
          value={runtime?.activeTasks ?? 0}
          hint={`${tasks?.total ?? 0} tác vụ đã ghi nhận`}
          icon={<Bot className="size-4" />}
          loading={loading}
        />
        <AdminMetricCard
          label="Tổng lượt gọi AI"
          value={usage?.totalRequests ?? 0}
          hint={`${usage?.unknownAttemptCount ?? 0} lượt chưa rõ trạng thái`}
          icon={<Activity className="size-4" />}
          loading={loading}
        />
        <AdminMetricCard
          label="Sự cố / Tác vụ lỗi"
          value={incidentCount}
          hint={`${research?.total ?? 0} phiên Research`}
          icon={<AlertTriangle className="size-4" />}
          loading={loading}
        />
      </div>

      <nav aria-label="Phân mục AI & Agents" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-white/80 bg-card/85 p-1 shadow-xs">
        {(
          [
            { id: 'runtime', label: 'Vận hành', icon: Cpu },
            { id: 'providers', label: 'Nhà cung cấp & Hạn mức', icon: Layers },
            { id: 'usage', label: 'Nhật ký sử dụng', icon: Activity },
            { id: 'tasks', label: 'Tác vụ Agent', icon: Bot },
            { id: 'research', label: 'Research Advisor', icon: FileSearch },
            { id: 'incidents', label: `Sự cố (${incidentCount})`, icon: AlertTriangle },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-primary/5 hover:text-primary'
              }`}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {activeTab === 'runtime' && (
        <div className="space-y-4">
          <AdminAiRuntimePanel status={runtime} error={error || ''} />
          {runtime?.authority && (
            <Card className="rounded-2xl border-white/80 bg-card/90 shadow-xs">
              <CardHeader>
                <CardTitle className="text-sm font-bold">Thông số điều phối AI</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 text-xs sm:grid-cols-4">
                <div><p className="text-muted-foreground">Trạng thái</p><p className="font-bold">{runtime.authority.state}</p></div>
                <div><p className="text-muted-foreground">Thế hệ / Phiên</p><p className="font-mono font-bold">{runtime.authority.generation} / {runtime.authority.epoch}</p></div>
                <div><p className="text-muted-foreground">Luồng nền</p><p className="font-mono">{runtime.authority.backgroundTransportLane}</p></div>
                <div><p className="text-muted-foreground">Cập nhật</p><p>{ICT_DATE_TIME.format(new Date(runtime.authority.updatedAt))}</p></div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {activeTab === 'providers' && (
        <AdminDataState loading={loading} error={tabErrors.providers} onRetry={() => void loadAll()} empty={!providers?.dailyUsage.length}>
          {providers && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Phạm vi</TableHead>
                  <TableHead>Ngày</TableHead>
                  <TableHead>Chi phí dự trữ (USD)</TableHead>
                  <TableHead>Chi phí thực tế (USD)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {providers.dailyUsage.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-xs">{row.scopeKey}</TableCell>
                    <TableCell className="text-xs">{row.day}</TableCell>
                    <TableCell className="font-mono text-xs tabular-nums">{formatUsdMicros(row.reservedUsdMicros)}</TableCell>
                    <TableCell className="font-mono text-xs font-bold tabular-nums">{formatUsdMicros(row.actualUsdMicros)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </AdminDataState>
      )}

      {activeTab === 'usage' && (
        <AdminDataState loading={loading} error={tabErrors.usage} onRetry={() => void loadAll()} empty={!usage?.items.length}>
          {usage && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Năng lực</TableHead>
                  <TableHead>Nhà cung cấp / Mô hình</TableHead>
                  <TableHead>Dịch vụ gọi</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Số lần thử</TableHead>
                  <TableHead className="text-right">Chi tiết</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {usage.items.map((req) => (
                  <TableRow key={req.id}>
                    <TableCell className="text-xs font-semibold">
                      <p>{req.capability}</p>
                      <p className="font-mono text-[11px] font-normal text-muted-foreground">{req.purpose}</p>
                    </TableCell>
                    <TableCell className="text-xs">{req.provider || '—'} · {req.model || '—'}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{req.callerService}</TableCell>
                    <TableCell><StatusBadge status={req.status} size="sm" /></TableCell>
                    <TableCell className="text-xs">{req.attempts.length}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => setDrawerItem({ title: req.capability, subtitle: req.requestId, data: req })}>
                        Xem chi tiết
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </AdminDataState>
      )}

      {activeTab === 'tasks' && (
        <AdminDataState loading={loading} error={tabErrors.tasks} onRetry={() => void loadAll()} empty={!tasks?.items.length}>
          {tasks && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Loại tác vụ</TableHead>
                  <TableHead>Người dùng</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Phiên bản</TableHead>
                  <TableHead>Cập nhật</TableHead>
                  <TableHead className="text-right">Chi tiết</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tasks.items.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="text-xs font-semibold">
                      <p>{t.kind}</p>
                      <p className="font-mono text-[11px] font-normal text-muted-foreground">{t.executionMode}</p>
                    </TableCell>
                    <TableCell className="text-xs">
                      <Link href={`/admin/users/${encodeURIComponent(t.ownerId)}`} className="font-medium text-primary hover:underline">
                        Xem tài khoản
                      </Link>
                    </TableCell>
                    <TableCell><StatusBadge status={t.status} size="sm" /></TableCell>
                    <TableCell className="text-xs">r{t.taskRevision}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{ICT_DATE_TIME.format(new Date(t.updatedAt))}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => setDrawerItem({ title: t.kind, subtitle: t.id, data: t })}>
                        Chi tiết
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </AdminDataState>
      )}

      {activeTab === 'research' && (
        <AdminDataState loading={loading} error={tabErrors.research} onRetry={() => void loadAll()} empty={!research?.items.length}>
          {research && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mã phiên</TableHead>
                  <TableHead>Giai đoạn</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead>Bàn giao</TableHead>
                  <TableHead className="text-right">Chi tiết</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {research.items.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs">{r.requestId.slice(0, 12)}…</TableCell>
                    <TableCell className="text-xs">{r.phase} (r{r.revision})</TableCell>
                    <TableCell><StatusBadge status={r.status} size="sm" /></TableCell>
                    <TableCell><Badge variant="outline">{r.handoffStatus}</Badge></TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => setDrawerItem({ title: `Phiên Research`, subtitle: r.id, data: r })}>
                        Chi tiết
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </AdminDataState>
      )}

      {activeTab === 'incidents' && (
        <AdminDataState loading={loading} error={tabErrors.incidents} onRetry={() => void loadAll()} empty={incidentCount === 0} emptyTitle="Không có sự cố AI" emptyDescription="Không có lượt gọi bất định, lỗi hoặc tác vụ nền thất bại.">
          {incidents && (
            <div className="space-y-4">
              {incidents.unknownAttempts.length > 0 && (
                <Card className="rounded-2xl border-amber-300 bg-amber-50/70">
                  <CardHeader><CardTitle className="text-sm font-bold">Lượt gọi bất định trạng thái ({incidents.unknownAttempts.length})</CardTitle></CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    {incidents.unknownAttempts.map((a) => (
                      <div key={a.id} className="flex items-center justify-between rounded-xl bg-white p-2.5">
                        <span className="font-mono">{a.attemptId} · {a.request.capability}</span>
                        <Button size="sm" variant="outline" onClick={() => setDrawerItem({ title: a.attemptId, data: a })}>Xem</Button>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
              {incidents.failedRequests.length > 0 && (
                <Card className="rounded-2xl border-white/80 bg-card/90">
                  <CardHeader><CardTitle className="text-sm font-bold">Yêu cầu lỗi / tạm giữ / quá thời gian ({incidents.failedRequests.length})</CardTitle></CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    {incidents.failedRequests.map((r) => (
                      <div key={r.id} className="flex items-center justify-between rounded-xl border p-2.5">
                        <span><strong>{r.capability}</strong> · {r.status} · {r.requestId.slice(0, 12)}…</span>
                        <Button size="sm" variant="outline" onClick={() => setDrawerItem({ title: r.capability, subtitle: r.requestId, data: r })}>Xem</Button>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
              {incidents.deadJobs.length > 0 && (
                <Card className="rounded-2xl border-destructive/30 bg-card/90">
                  <CardHeader><CardTitle className="text-sm font-bold">Tác vụ nền lỗi ({incidents.deadJobs.length})</CardTitle></CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    {incidents.deadJobs.map((j) => (
                      <div key={j.id} className="flex items-center justify-between rounded-xl border p-2.5">
                        <span className="font-mono">{j.dedupeKey} · {j.lastErrorCode || j.status}</span>
                        <Button size="sm" variant="outline" onClick={() => setDrawerItem({ title: j.dedupeKey, data: j })}>Xem</Button>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </AdminDataState>
      )}

      <AdminDrawer
        open={Boolean(drawerItem)}
        onOpenChange={(open) => {
          if (!open) setDrawerItem(null);
        }}
        title={drawerItem?.title ?? 'Chi tiết AI'}
        subtitle={drawerItem?.subtitle}
      >
        <div className="space-y-3 text-xs">
          {drawerItem?.data && typeof drawerItem.data === 'object' && !Array.isArray(drawerItem.data) ? (
            <dl className="grid gap-2 rounded-xl border border-border/70 bg-muted/25 p-3 sm:grid-cols-2">
              {Object.entries(drawerItem.data as Record<string, unknown>)
                .filter(([, v]) => typeof v !== 'object' || v === null)
                .slice(0, 8)
                .map(([k, v]) => (
                  <div key={k} className="min-w-0">
                    <dt className="font-semibold text-muted-foreground">{k}</dt>
                    <dd className="break-all font-mono text-foreground">{v === null ? '—' : String(v)}</dd>
                  </div>
                ))}
            </dl>
          ) : null}
          <details className="rounded-xl border border-border/70 p-3">
            <summary className="cursor-pointer font-semibold text-muted-foreground">Xem dữ liệu kỹ thuật (JSON)</summary>
            <pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-5 text-slate-100">
              {JSON.stringify(drawerItem?.data ?? {}, null, 2)}
            </pre>
          </details>
        </div>
      </AdminDrawer>
    </div>
  );
}
