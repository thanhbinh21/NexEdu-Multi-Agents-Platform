import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';

export function AdminFinanceMetric({ label, value, hint, icon, loading }: {
  label: string; value: string | number | undefined; hint: string; icon: ReactNode; loading: boolean;
}) {
  return <Card aria-busy={loading} className="flex h-full min-w-0 flex-col rounded-2xl border-white/80 bg-card/85 p-5 shadow-sm">
    <div className="flex items-start justify-between gap-3"><h2 className="min-w-0 text-xs font-medium text-muted-foreground">{label}</h2><span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">{icon}</span></div>
    {loading ? <div className="mt-2 h-8 w-24 animate-pulse rounded-md bg-muted" /> : <p className="mt-2 w-full text-2xl font-extrabold leading-tight tracking-tight tabular-nums text-foreground [overflow-wrap:anywhere]">{value ?? '—'}</p>}
    <p className="mt-auto min-h-12 pt-4 text-xs leading-relaxed text-muted-foreground">{hint}</p>
  </Card>;
}

export function AdminFinanceLoading({ label }: { label: string }) {
  return <div role="status" aria-label={label} className="min-w-0 space-y-5 pb-2 pt-12 md:pt-0"><div className="h-8 w-full max-w-64 animate-pulse rounded-xl bg-card/70" /><div className="h-4 w-full max-w-96 animate-pulse rounded-lg bg-card/70" /><div className="h-36 w-full animate-pulse rounded-2xl bg-card/70" /><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((index) => <div key={index} className="h-36 min-w-0 animate-pulse rounded-2xl bg-card/70" />)}</div><div className="h-80 w-full animate-pulse rounded-2xl bg-card/70" /></div>;
}
