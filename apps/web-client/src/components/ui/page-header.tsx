import * as React from 'react';
import { cn } from '@/lib/utils';

export interface PageHeaderProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  breadcrumb?: React.ReactNode;
  status?: React.ReactNode;
  actions?: React.ReactNode;
  centered?: boolean;
  variant?: 'default' | 'public' | 'workspace';
}

export function PageHeader({
  eyebrow,
  title,
  description,
  breadcrumb,
  status,
  actions,
  centered = false,
  variant = 'default',
  className,
  ...props
}: PageHeaderProps) {
  const isPublic = variant === 'public';

  return (
    <div
      className={cn(
        'relative w-full space-y-4 py-4 md:py-6',
        centered ? 'mx-auto max-w-3xl text-center' : 'w-full',
        className
      )}
      {...props}
    >
      {breadcrumb && <div className="mb-2 text-xs font-semibold text-muted-foreground">{breadcrumb}</div>}

      <div
        className={cn(
          'flex flex-col gap-4',
          !centered && 'lg:flex-row lg:items-start lg:justify-between'
        )}
      >
        <div className="min-w-0 space-y-1.5">
          {eyebrow && (
            <div className="text-overline text-primary">
              {eyebrow}
            </div>
          )}

          <div className={cn('flex flex-wrap items-center gap-3', centered && 'justify-center')}>
            <h1
              className={cn(
                'font-extrabold tracking-tight text-foreground',
                isPublic ? 'text-3xl md:text-5xl leading-tight' : 'text-2xl md:text-3xl'
              )}
            >
              {title}
            </h1>
            {status && <div className="inline-flex shrink-0">{status}</div>}
          </div>

          {description && (
            <p
              className={cn(
                'text-sm font-medium leading-relaxed text-muted-foreground md:text-base',
                centered ? 'mx-auto max-w-2xl' : 'max-w-3xl'
              )}
            >
              {description}
            </p>
          )}
        </div>

        {actions && (
          <div
            className={cn(
              'flex shrink-0 flex-wrap items-center gap-2.5 pt-1',
              centered && 'justify-center'
            )}
          >
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}

export interface SectionHeaderProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  badge,
  actions,
  className,
  ...props
}: SectionHeaderProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 pb-3 sm:flex-row sm:items-end sm:justify-between',
        className
      )}
      {...props}
    >
      <div className="space-y-1">
        {eyebrow && <div className="text-overline text-primary">{eyebrow}</div>}
        <div className="flex items-center gap-2.5">
          <h2 className="text-h3 font-bold tracking-tight text-foreground">{title}</h2>
          {badge && <span className="inline-flex items-center">{badge}</span>}
        </div>
        {description && <p className="text-xs font-medium text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}
