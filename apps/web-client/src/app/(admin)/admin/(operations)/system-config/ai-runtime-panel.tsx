'use client';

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
            AI hiện tạm thời không khả dụng. Vui lòng thử lại sau.
          </p>
        ) : status ? (
          <>
            <p className="text-sm text-muted-foreground">
              Hệ thống thực thi AI: <strong className="text-foreground">{status.providerDispatchEnabled ? 'ĐANG BẬT' : 'ĐANG TẮT'}</strong>
            </p>
            {status.backup && (() => {
              const health = status.backup.health ?? 'UNKNOWN';
              const capacity = status.backup.capacity ?? 'UNKNOWN';
              const unavailable = health === 'UNAVAILABLE' || capacity === 'UNAVAILABLE';
              return (
                <div className="rounded-xl border border-primary/20 bg-white/70 p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-semibold">Groq backup</h3>
                    <span className="font-mono text-xs text-muted-foreground">{status.backup.model}</span>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs sm:grid-cols-4">
                    <dt className="text-muted-foreground">Cấu hình</dt>
                    <dd className="text-right font-semibold">{status.backup.configured ? 'Đã khai báo' : 'Chưa khai báo'}</dd>
                    <dt className="text-muted-foreground">Trạng thái cấu hình</dt>
                    <dd className="text-right font-semibold">{status.backup.enabled ? 'Đang bật' : 'Đang tắt'}</dd>
                    <dt className="text-muted-foreground">Sức khỏe</dt>
                    <dd className="text-right font-semibold">{health}</dd>
                    <dt className="text-muted-foreground">Dung lượng khả dụng</dt>
                    <dd className="text-right font-semibold">{capacity}</dd>
                  </dl>
                  {unavailable && <p className="mt-3 text-xs text-amber-900">AI hiện tạm thời không khả dụng. Vui lòng thử lại sau.</p>}
                </div>
              );
            })()}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
                      <p className="mt-3 text-xs text-amber-900">AI hiện tạm thời không khả dụng. Vui lòng thử lại sau.</p>
                    )}
                  </div>
                );
              })}
            </div>
            {status.capabilities.length === 0 && <p className="text-sm text-muted-foreground">Chưa có dữ liệu trạng thái cho capability.</p>}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Chưa có dữ liệu trạng thái AI.</p>
        )}
      </CardContent>
    </Card>
  );
}
