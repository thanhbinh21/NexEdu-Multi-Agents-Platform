'use client';

import type { ReactNode } from 'react';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export const dashboardNumber = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
export const dashboardTime = (value: string) => new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

export function DashboardRetry({ onRetry, label = 'Chưa tải được số liệu.' }: { onRetry: () => void; label?: string }) {
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <span>{label}</span>
      <Button type="button" variant="ghost" size="sm" onClick={onRetry} className="h-9 px-2 text-primary">
        <RefreshCw aria-hidden="true" className="size-3.5" /> Thử lại
      </Button>
    </div>
  );
}

export function DashboardPanel({ title, description, icon, children, className }: {
  title: string; description?: string; icon?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <Card className={cn('min-w-0 rounded-2xl border-white/80 bg-card/85 p-5 shadow-sm', className)}>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-bold tracking-tight text-foreground">{title}</h2>
          {description && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>}
        </div>
        {icon && <span aria-hidden="true" className="shrink-0 text-primary/70">{icon}</span>}
      </div>
      {children}
    </Card>
  );
}

export function DashboardMetric({ label, value, hint, icon, loading, error, onRetry, children }: {
  label: string; value: number | undefined; hint: string; icon: ReactNode; loading: boolean;
  error: boolean; onRetry: () => void; children?: ReactNode;
}) {
  return (
    <Card aria-busy={loading} className="flex h-full min-w-0 flex-col rounded-2xl border-white/80 bg-card/85 p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xs font-medium text-muted-foreground">{label}</h2>
          {loading ? <div className="mt-3 h-8 w-20 animate-pulse rounded-md bg-muted" /> : <p className="mt-2 text-3xl font-extrabold tracking-tight tabular-nums">{value === undefined ? '—' : dashboardNumber(value)}</p>}
        </div>
        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">{icon}</span>
      </div>
      <div className="mt-auto pt-4">
        {error ? <DashboardRetry onRetry={onRetry} /> : <><p className="min-h-8 text-xs leading-relaxed text-muted-foreground">{hint}</p>{!loading && children}</>}
      </div>
    </Card>
  );
}

export function DashboardAction({ title, value, description, href, icon, tone = 'primary', loading, error, onRetry }: {
  title: string; value: number | undefined; description: string; href: string; icon: ReactNode;
  tone?: 'primary' | 'warning' | 'success'; loading: boolean; error: boolean; onRetry: () => void;
}) {
  const tones = { primary: 'bg-primary/10 text-primary', warning: 'bg-warning/15 text-foreground', success: 'bg-success/10 text-success' };
  return (
    <Card aria-busy={loading} className="min-w-0 rounded-2xl border-white/80 bg-card/85 p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{title}</p>
          <p className="mt-2 text-2xl font-bold tabular-nums">{loading ? '…' : value === undefined ? '—' : dashboardNumber(value)}</p>
        </div>
        <span aria-hidden="true" className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', tones[tone])}>{icon}</span>
      </div>
      <p className="mt-1 min-h-8 text-xs leading-relaxed text-muted-foreground">{description}</p>
      <div className="mt-3 border-t border-border/70 pt-2">
        {error ? <DashboardRetry onRetry={onRetry} /> : <Link href={href} className="inline-flex min-h-9 items-center gap-2 text-xs font-semibold text-primary underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-primary">Kiểm tra <ArrowUpRight aria-hidden="true" className="size-3.5" /><span className="sr-only">{title}</span></Link>}
      </div>
    </Card>
  );
}

export interface DashboardSegment { label: string; value: number; color: string }

export function DashboardMiniChart({ segments, label }: { segments: DashboardSegment[]; label: string }) {
  const maximum = Math.max(0, ...segments.map((segment) => segment.value));
  const bandWidth = segments.length > 0 ? 240 / segments.length : 240;
  return (
    <div className="mt-3 border-t border-border/60 pt-3">
      <p className="mb-2 min-h-10 text-xs font-medium leading-relaxed text-muted-foreground">{label}</p>
      <svg viewBox="0 0 240 44" className="h-11 w-full" role="img" aria-label={`${label}. ${segments.map((segment) => `${segment.label}: ${dashboardNumber(segment.value)}`).join('. ')}`}>
        <line x1="0" x2="240" y1="40" y2="40" stroke="hsl(var(--border))" />
        {segments.map((segment, index) => {
          const height = maximum > 0 ? segment.value / maximum * 36 : 0;
          return <rect key={segment.label} x={index * bandWidth + bandWidth * 0.2} y={40 - height} width={bandWidth * 0.6} height={height} rx="3" fill={segment.color} tabIndex={0} aria-label={`${segment.label}: ${dashboardNumber(segment.value)}`} className="cursor-help focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"><title>{segment.label}: {dashboardNumber(segment.value)}</title></rect>;
        })}
      </svg>
      <ul className="mt-2 grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.max(1, segments.length)}, minmax(0, 1fr))` }}>
        {segments.map((segment) => <li key={segment.label} className="min-w-0 text-center text-xs leading-relaxed"><span className="font-semibold tabular-nums text-foreground">{dashboardNumber(segment.value)}</span><span className="block min-h-10 break-words text-muted-foreground">{segment.label}</span></li>)}
      </ul>
      {maximum === 0 && <p className="mt-2 text-xs text-muted-foreground">Chưa có dữ liệu để vẽ biểu đồ.</p>}
    </div>
  );
}

export function DashboardDonut({ segments, label }: { segments: DashboardSegment[]; label: string }) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  return (
    <div>
      <div className="relative mx-auto size-44">
        <svg viewBox="0 0 160 160" className="size-full -rotate-90" role="img" aria-label={`${label}: ${dashboardNumber(total)}. ${segments.map((segment) => `${segment.label}: ${dashboardNumber(segment.value)}`).join('. ')}`}>
          <circle cx="80" cy="80" r={radius} fill="none" stroke="hsl(var(--muted))" strokeWidth="18" />
          {segments.map((segment, index) => {
            if (segment.value === 0) return null;
            const portion = segment.value / total * circumference;
            const offset = segments.slice(0, index).reduce((sum, preceding) => sum + preceding.value, 0) / total * circumference;
            return <circle key={segment.label} cx="80" cy="80" r={radius} fill="none" stroke={segment.color} strokeWidth="18" strokeDasharray={`${portion} ${circumference - portion}`} strokeDashoffset={-offset} />;
          })}
        </svg>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-9 text-center">
          <span className="max-w-full break-all text-2xl font-extrabold tabular-nums">{dashboardNumber(total)}</span>
          <span className="mt-1 text-xs text-muted-foreground">{label}</span>
        </div>
      </div>
      <ul className="mt-4 space-y-3 border-t border-border/70 pt-4">
        {segments.map((segment) => <li key={segment.label} className="flex items-center gap-2 text-xs"><span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: segment.color }} /><span className="min-w-0 flex-1 text-muted-foreground">{segment.label}</span><span className="font-semibold tabular-nums">{dashboardNumber(segment.value)}</span><span className="w-12 text-right tabular-nums text-muted-foreground">{total > 0 ? dashboardNumber(segment.value / total * 100) : '0'}%</span></li>)}
      </ul>
      {total === 0 && <p className="mt-4 text-xs text-muted-foreground">Chưa có dữ liệu trong phân bổ này.</p>}
    </div>
  );
}
