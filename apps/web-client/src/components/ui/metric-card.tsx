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
    card: 'border-white/70 bg-white/70 hover:border-white/90',
    icon: 'bg-primary/10 text-primary',
  },
  primary: {
    card: 'border-primary/20 bg-primary/5 hover:border-primary/30',
    icon: 'bg-primary text-primary-foreground',
  },
  warning: {
    card: 'border-amber-300/40 bg-amber-50/50 hover:border-amber-400/50',
    icon: 'bg-amber-100 text-amber-800',
  },
  danger: {
    card: 'border-rose-300/40 bg-rose-50/50 hover:border-rose-400/50',
    icon: 'bg-rose-100 text-rose-800',
  },
  success: {
    card: 'border-emerald-300/40 bg-emerald-50/50 hover:border-emerald-400/50',
    icon: 'bg-emerald-100 text-emerald-800',
  },
  info: {
    card: 'border-blue-300/40 bg-blue-50/50 hover:border-blue-400/50',
    icon: 'bg-blue-100 text-blue-800',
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
        'glass-panel rounded-2xl p-5 transition-all duration-normal ease-spring hover:-translate-y-0.5 hover:shadow-glass',
        styles.card,
        className
      )}
      {...props}
    >
      <CardHeader className="flex flex-row items-center justify-between gap-3 p-0 pb-3">
        <span className="text-overline text-muted-foreground">{label}</span>
        {icon && (
          <div
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-xl shadow-xs transition-transform duration-fast',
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
            <div className="h-8 w-24 rounded-lg bg-slate-200/70 skeleton-shimmer" />
            <div className="h-3.5 w-32 rounded-sm bg-slate-200/50 skeleton-shimmer" />
          </div>
        ) : (
          <>
            <div className="flex items-baseline gap-2">
              <span className="text-h2 font-extrabold tracking-tight text-foreground">{value}</span>
              {trend && (
                <span
                  className={cn(
                    'inline-flex items-center gap-0.5 text-xs font-bold',
                    trend.direction === 'up' && 'text-emerald-700',
                    trend.direction === 'down' && 'text-rose-700',
                    trend.direction === 'neutral' && 'text-muted-foreground'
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
              <p className="mt-1 text-xs font-medium text-muted-foreground">
                {hint || trend?.label}
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
