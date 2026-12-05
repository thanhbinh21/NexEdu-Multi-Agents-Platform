'use client';

import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { AdminAiRuntimeStatusDto } from '@/app/actions/admin/ops';

type Props = { status: AdminAiRuntimeStatusDto | null; error?: string };

export function AdminAiRuntimePanel({ status, error }: Props) {
  return (
    <Card className="glass-panel rounded-2xl border-white/70">
      <CardHeader className="border-b border-white/50 pb-4">
        <CardTitle className="text-base font-bold">Trạng thái AI</CardTitle>
        <CardDescription className="text-xs">Cấu hình được hiển thị riêng với sức khỏe và khả năng phục vụ thực tế.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-5">
        {error ? (
          <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Không tải được trạng thái vận hành AI. Hãy thử tải lại.
          </p>
        ) : status ? (
          <>
            <p className="text-sm text-muted-foreground">
              Hệ thống thực thi AI: <strong className="text-foreground">{status.providerDispatchEnabled == null ? 'CHƯA XÁC ĐỊNH' : status.providerDispatchEnabled ? 'ĐANG BẬT' : 'ĐANG TẮT'}</strong>
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>Operator tasks đang chờ/chạy: {status.activeTasks ?? 'Chưa xác định'} · Physical attempts đang HOLD toàn hệ thống (UNKNOWN): {status.heldUnknownAttempts ?? 'Chưa xác định'}</span>
              <Link href="/admin/system-config" className="font-semibold text-primary underline">Chi tiết trạng thái</Link>
            </div>
            <section aria-label="NexEdu AI workload" className="space-y-3 rounded-xl border border-white/70 bg-white/60 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-semibold">NexEdu AI · 7 ngày gần đây</h3>
                <p className="text-xs text-muted-foreground">Hội thoại: {status.unified?.conversationCount ?? 'Chưa xác định'}</p>
              </div>
              {(status.unified?.partial || status.capabilities == null || status.unifiedRoutes == null || status.activeTasks == null || status.heldUnknownAttempts == null) &&
                <p role="status" className="text-xs text-amber-900">Một số chỉ số chưa đọc được; trường tương ứng đang để chưa xác định.</p>}
              <div className="grid gap-3 sm:grid-cols-3">
                {(['MAIN', 'STUDY', 'ANALYSIS'] as const).map((purpose) => {
                  const role = status.unified?.roles[purpose];
                  const runLabel = purpose === 'MAIN' ? 'Lượt điều phối (Main)' : purpose === 'STUDY' ? 'Lượt Coach (Runs)' : 'Lượt Analyst (Runs)';
                  const workLabel = purpose === 'STUDY' ? 'Phiên Coach' : 'Tác vụ KNOWLEDGE_ANALYST';
                  const studyChildren = purpose === 'STUDY' ? status.unified?.roles.STUDY.childTasks : undefined;
                  const value = (counts: { statuses: Record<string, number> | null; total: number | null } | null | undefined) => {
                    if (!counts || counts.total == null || counts.statuses == null) return 'Chưa xác định';
                    if (counts.total === 0) return '0';
                    const statuses = Object.entries(counts.statuses).map(([name, count]) => `${name}: ${count}`).join(' · ');
                    return `${counts.total.toLocaleString('vi-VN')} (${statuses})`;
                  };
                  return (
                    <div key={purpose} className="rounded-lg border border-white/70 bg-white/70 p-3">
                      <h4 className="font-mono text-xs font-bold">{purpose}</h4>
                      <p className="mt-2 text-xs text-muted-foreground">{runLabel}: <strong className="text-foreground">{value(role?.runs)}</strong></p>
                      {role?.work && <p className="mt-1 text-xs text-muted-foreground">{workLabel}: <strong className="text-foreground">{value(role.work)}</strong></p>}
                      {studyChildren && <p className="mt-1 text-xs text-muted-foreground">Tác vụ con Coach: <strong className="text-foreground">{value(studyChildren)}</strong></p>}
                    </div>
                  );
                })}
              </div>
              <div>
                <h4 className="mb-2 text-xs font-semibold">Tuyến AI đang cấu hình</h4>
                {status.unifiedRoutes == null ? <p className="text-xs text-muted-foreground">Chưa xác định</p>
                  : status.unifiedRoutes.length === 0 ? <p className="text-xs text-muted-foreground">Chưa có tuyến khả dụng trong registry.</p>
                    : <div className="grid gap-2 sm:grid-cols-2">{status.unifiedRoutes.map((route) => (
                      <div key={route.slot} className="rounded-lg border border-white/70 bg-white/70 p-3">
                        <div className="flex flex-wrap justify-between gap-2"><strong className="text-xs">{route.slot}</strong><span className="font-mono text-xs">{route.provider} · {route.model}</span></div>
                        <dl className="mt-2 grid grid-cols-2 gap-1 text-xs">
                          <dt className="text-muted-foreground">Cấu hình / bật</dt><dd className="text-right">{route.configured ? 'Đã cấu hình' : 'Chưa cấu hình'} · {route.enabled ? 'Bật' : 'Tắt'}</dd>
                          <dt className="text-muted-foreground">Sức khỏe</dt><dd className="text-right">{route.health}</dd>
                          <dt className="text-muted-foreground">Dung lượng</dt><dd className="text-right">{route.capacity}</dd>
                        </dl>
                      </div>
                    ))}</div>}
              </div>
            </section>
            {status.capabilities && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {status.capabilities.map((capability) => {
                const health = capability.health ?? 'UNKNOWN';
                const capacity = capability.capacity ?? 'UNKNOWN';
                const unavailable = health === 'UNAVAILABLE' || capacity === 'UNAVAILABLE';
                return (
                  <div key={capability.capability} className="rounded-xl border border-white/70 bg-white/60 p-4">
                    <h3 className="font-mono text-xs font-bold text-foreground">{capability.capability}</h3>
                    <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                      <dt className="text-muted-foreground">Cấu hình</dt>
                      <dd className="text-right font-semibold">{capability.configured ? 'Đã khai báo' : 'Chưa khai báo'}</dd>
                      <dt className="text-muted-foreground">Trạng thái cấu hình</dt>
                      <dd className="text-right font-semibold">{capability.enabled ? 'Đang bật' : 'Đang tắt'}</dd>
                      <dt className="text-muted-foreground">Sức khỏe</dt>
                      <dd className="text-right font-semibold">{health}</dd>
                      <dt className="text-muted-foreground">Dung lượng khả dụng</dt>
                      <dd className="text-right font-semibold">{capacity}</dd>
                    </dl>
                    {unavailable && (
                      <p className="mt-3 text-xs text-amber-900">Năng lực {capability.capability} hiện tạm thời không khả dụng. Vui lòng thử lại sau.</p>
                    )}
                  </div>
                );
              })}
            </div>}
            {status.capabilities?.length === 0 && <p className="text-sm text-muted-foreground">Chưa có dữ liệu trạng thái cho capability.</p>}
            {status.capabilities == null && <p className="text-sm text-muted-foreground">Trạng thái capability: chưa xác định.</p>}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Chưa có dữ liệu trạng thái AI.</p>
        )}
      </CardContent>
    </Card>
  );
}
