'use client';

import type { ReactNode } from 'react';
import { CheckCircle2, ShieldAlert, UserCheck, Users } from 'lucide-react';
import { Card } from '@/components/ui/card';
import type { AdminUserAnalyticsDto } from '@/app/actions/admin/users';

interface SummaryMetricProps {
  label: string;
  value: number | undefined;
  total: number | undefined;
  hint: string;
  icon: ReactNode;
  color: 'primary' | 'success' | 'info' | 'destructive';
  loading: boolean;
}

function SummaryMetric({ label, value, total, hint, icon, color, loading }: SummaryMetricProps) {
  const percent = value !== undefined && total !== undefined && total > 0 ? value / total * 100 : null;
  const accents = {
    primary: 'border-t-primary text-primary bg-primary/10',
    success: 'border-t-success text-success bg-success/10',
    info: 'border-t-info text-info bg-info/10',
    destructive: 'border-t-destructive text-destructive bg-destructive/10',
  };
  return (
    <Card aria-busy={loading} className={`min-w-0 rounded-2xl border-white/80 border-t-2 bg-card/85 p-5 shadow-sm ${accents[color].split(' ')[0]}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xs font-medium text-muted-foreground">{label}</h2>
          {loading ? <div className="mt-3 h-8 w-20 animate-pulse rounded-md bg-muted" /> : <div className="mt-2 flex flex-wrap items-center gap-2"><span className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">{value === undefined ? '—' : value.toLocaleString('vi-VN')}</span>{percent !== null && <span className="rounded-full bg-muted px-2 py-1 text-xs font-semibold tabular-nums text-foreground">{percent.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%</span>}</div>}
        </div>
        <span aria-hidden="true" className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${accents[color].split(' ').slice(1).join(' ')}`}>{icon}</span>
      </div>
      <p className="mt-4 min-h-8 text-xs leading-relaxed text-muted-foreground">{hint}</p>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div className="h-full rounded-full" style={{ width: `${percent === null ? 0 : Math.min(100, percent)}%`, backgroundColor: `hsl(var(--${color}))` }} /></div>
    </Card>
  );
}

export function AdminUsersSummary({ total, analytics, loading }: { total: number | undefined; analytics: AdminUserAnalyticsDto | null; loading: boolean }) {
  return (
    <section aria-label="Thống kê người dùng theo bộ lọc" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <SummaryMetric label="Tổng kết quả" value={total} total={total} hint="Toàn bộ tài khoản phù hợp với bộ lọc hiện tại" icon={<Users className="size-4" />} color="primary" loading={loading} />
      <SummaryMetric label="Đang hoạt động" value={analytics?.activeUsers} total={total} hint="Trạng thái tài khoản trong toàn bộ kết quả" icon={<CheckCircle2 className="size-4" />} color="success" loading={loading} />
      <SummaryMetric label="Creator" value={analytics?.creators} total={total} hint="Vai trò Creator trong toàn bộ kết quả" icon={<UserCheck className="size-4" />} color="info" loading={loading} />
      <SummaryMetric label="Bị cấm" value={analytics?.bannedUsers} total={total} hint="Trạng thái tài khoản trong toàn bộ kết quả" icon={<ShieldAlert className="size-4" />} color="destructive" loading={loading} />
    </section>
  );
}
