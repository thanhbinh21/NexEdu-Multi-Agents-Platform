import * as React from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

export interface MetricCardProps extends React.HTMLAttributes<HTMLDivElement> {
  label: React.ReactNode;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: 'default' | 'primary' | 'warning' | 'danger' | 'success' | 'info';
  trend?: {
    value: string | number;
    direction?: 'up' | 'down' | 'neutral';
    label?: string;
  };
  loading?: boolean;
}

const toneStyles = {
  default: {
    card: 'border-slate-200/85 bg-white',
    icon: 'bg-slate-100 text-slate-700',
  },
  primary: {
    card: 'border-slate-200/85 bg-white',
    icon: 'bg-primary/10 text-primary',
  },
  warning: {
    card: 'border-slate-200/85 bg-white',
    icon: 'bg-amber-50 text-amber-700',
  },
  danger: {
    card: 'border-slate-200/85 bg-white',
    icon: 'bg-rose-50 text-rose-700',
  },
  success: {
    card: 'border-slate-200/85 bg-white',
    icon: 'bg-emerald-50 text-emerald-700',
  },
  info: {
    card: 'border-slate-200/85 bg-white',
    icon: 'bg-sky-50 text-sky-700',
  },
};

export function MetricCard({
  label,
  value,
  hint,
  icon,
  tone = 'default',
  trend,
  loading = false,
  className,
  ...props
}: MetricCardProps) {
  const styles = toneStyles[tone] || toneStyles.default;

  return (
    <Card
      className={cn(
        'rounded-xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors',
        styles.card,
        className
      )}
      {...props}
    >
      <CardHeader className="flex flex-row items-center justify-between gap-3 p-0 pb-2.5">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        {icon && (
          <div
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-lg',
              styles.icon
            )}
          >
            {icon}
          </div>
        )}
      </CardHeader>
      <CardContent className="p-0">
        {loading ? (
          <div className="space-y-2 py-1">
            <div className="h-7 w-24 rounded-md bg-slate-200/70 skeleton-shimmer" />
            <div className="h-3.5 w-32 rounded-sm bg-slate-200/50 skeleton-shimmer" />
          </div>
        ) : (
          <>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight tabular-nums text-slate-900">{value}</span>
              {trend && (
                <span
                  className={cn(
                    'inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums',
                    trend.direction === 'up' && 'text-emerald-700',
                    trend.direction === 'down' && 'text-rose-700',
                    trend.direction === 'neutral' && 'text-slate-500'
                  )}
                >
                  {trend.direction === 'up' && <TrendingUp className="size-3.5" />}
                  {trend.direction === 'down' && <TrendingDown className="size-3.5" />}
                  {trend.direction === 'neutral' && <Minus className="size-3.5" />}
                  {trend.value}
                </span>
              )}
            </div>
            {(hint || trend?.label) && (
              <p className="mt-1 text-xs text-slate-500">
                {hint || trend?.label}
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
