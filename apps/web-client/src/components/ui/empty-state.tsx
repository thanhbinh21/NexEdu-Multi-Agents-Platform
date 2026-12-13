import * as React from 'react';
import Link from 'next/link';
import { AlertTriangle, Inbox, Loader2, type LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface EmptyStateProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  icon?: LucideIcon;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  compact?: boolean;
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  actionLabel,
  actionHref,
  onAction,
  compact = false,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <Card
      className={cn(
        'rounded-2xl border border-dashed border-slate-300/90 bg-white/95 shadow-none',
        className
      )}
      {...props}
    >
      <CardContent
        className={cn(
          'flex flex-col items-center justify-center text-center',
          compact ? 'min-h-36 p-6 gap-2' : 'min-h-56 p-8 md:p-12 gap-3.5'
        )}
      >
        <div
          className={cn(
            'flex items-center justify-center rounded-2xl bg-primary/10 text-primary shadow-xs ring-1 ring-primary/20',
            compact ? 'size-10' : 'size-14'
          )}
        >
          <Icon className={compact ? 'size-5' : 'size-7'} />
        </div>

        <div className="space-y-1">
          <h3 className={cn('font-bold text-foreground', compact ? 'text-base' : 'text-lg md:text-xl')}>
            {title}
          </h3>
          {description && (
            <p className="max-w-md text-xs font-medium text-muted-foreground md:text-sm">
              {description}
            </p>
          )}
        </div>

        {(action || actionLabel) && (
          <div className="pt-2">
            {action ? (
              action
            ) : actionHref ? (
              <Button asChild className="rounded-xl px-6 font-semibold shadow-xs">
                <Link href={actionHref}>{actionLabel}</Link>
              </Button>
            ) : onAction ? (
              <Button onClick={onAction} className="rounded-xl px-6 font-semibold shadow-xs">
                {actionLabel}
              </Button>
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export interface ErrorStateProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  action?: React.ReactNode;
  icon?: LucideIcon;
  title?: React.ReactNode;
  description?: React.ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  compact?: boolean;
}

export function ErrorState({
  action,
  icon: Icon = AlertTriangle,
  title = 'Đã có lỗi xảy ra',
  description = 'Không thể tải dữ liệu vào lúc này. Vui lòng thử lại sau.',
  onRetry,
  retryLabel = 'Thử lại',
  compact = false,
  className,
  ...props
}: ErrorStateProps) {
  return (
    <Card
      className={cn(
        'rounded-2xl border border-rose-200 bg-rose-50/50 shadow-none',
        className
      )}
      {...props}
    >
      <CardContent
        className={cn(
          'flex flex-col items-center justify-center text-center',
          compact ? 'min-h-36 p-6 gap-2' : 'min-h-56 p-8 md:p-12 gap-3.5'
        )}
      >
        <div
          className={cn(
            'flex items-center justify-center rounded-2xl bg-rose-100 text-rose-700 shadow-xs ring-1 ring-rose-200',
            compact ? 'size-10' : 'size-14'
          )}
        >
          <Icon className={compact ? 'size-5' : 'size-7'} />
        </div>

        <div className="space-y-1">
          <h3 className={cn('font-bold text-foreground', compact ? 'text-base' : 'text-lg md:text-xl')}>
            {title}
          </h3>
          {description && (
            <p className="max-w-md text-xs font-medium text-muted-foreground md:text-sm">
              {description}
            </p>
          )}
        </div>

        {action ? <div className="pt-2">{action}</div> : onRetry && (
          <div className="pt-2">
            <Button
              variant="outline"
              onClick={onRetry}
              className="rounded-xl border-rose-200 bg-white/80 font-semibold text-rose-800 hover:bg-rose-50"
            >
              {retryLabel}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export interface LoadingStateProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: React.ReactNode;
  description?: React.ReactNode;
  compact?: boolean;
}

export function LoadingState({
  title = 'Đang tải dữ liệu...',
  description,
  compact = false,
  className,
  ...props
}: LoadingStateProps) {
  return (
    <Card
      className={cn(
        'rounded-2xl border border-dashed border-slate-300/90 bg-white/95 shadow-none',
        className
      )}
      {...props}
    >
      <CardContent
        className={cn(
          'flex flex-col items-center justify-center text-center',
          compact ? 'min-h-36 p-6 gap-2' : 'min-h-56 p-8 md:p-12 gap-3.5'
        )}
      >
        <div
          className={cn(
            'flex items-center justify-center rounded-2xl bg-primary/10 text-primary shadow-xs ring-1 ring-primary/20',
            compact ? 'size-10' : 'size-14'
          )}
        >
          <Loader2 className={cn('animate-spin', compact ? 'size-5' : 'size-7')} />
        </div>

        <div className="space-y-1">
          <h3 className={cn('font-bold text-foreground', compact ? 'text-base' : 'text-lg')}>
            {title}
          </h3>
          {description && (
            <p className="max-w-md text-xs font-medium text-muted-foreground">
              {description}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export type SkeletonProps = React.HTMLAttributes<HTMLDivElement>;

export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      className={cn('rounded-xl bg-slate-200/70 skeleton-shimmer', className)}
      {...props}
    />
  );
}
