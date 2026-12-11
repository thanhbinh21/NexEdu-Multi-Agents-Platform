import type { ReactNode } from 'react';
import { AlertCircle, Loader2, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeader } from '@/components/ui/page-header';
import { cn } from '@/lib/utils';

export interface PublicPageShellProps {
  children: ReactNode;
  withFooter?: boolean;
  publicPresentation?: 'default' | 'discovery';
  fullBleed?: boolean;
  className?: string;
  mainClassName?: string;
}

export function PublicPageShell({
  children,
  withFooter = true,
  publicPresentation = 'default',
  fullBleed = false,
  className,
  mainClassName,
}: PublicPageShellProps) {
  return (
    <AppShell
      variant="public"
      withFooter={withFooter}
      publicPresentation={publicPresentation}
      fullBleed={fullBleed}
      className={className}
      mainClassName={mainClassName}
    >
      {children}
    </AppShell>
  );
}

export interface PublicPageHeaderProps {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  centered?: boolean;
  className?: string;
}

export function PublicPageHeader({
  eyebrow,
  title,
  description,
  actions,
  centered = false,
  className,
}: PublicPageHeaderProps) {
  return (
    <PageHeader
      eyebrow={eyebrow}
      title={title}
      description={description}
      actions={actions}
      centered={centered}
      variant="public"
      className={className}
    />
  );
}

export interface PublicStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  variant?: 'empty' | 'error' | 'loading';
  className?: string;
}

export function PublicState({
  icon: Icon,
  title,
  description,
  action,
  variant = 'empty',
  className,
}: PublicStateProps) {
  const StateIcon = Icon ?? (variant === 'loading' ? Loader2 : AlertCircle);

  return (
    <Card className={cn('glass-panel border-dashed border-white/70', className)}>
      <CardContent className="flex min-h-48 flex-col items-center justify-center gap-3 p-8 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary shadow-xs ring-1 ring-primary/20">
          <StateIcon className={cn('size-6', variant === 'loading' && 'animate-spin')} />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-foreground">{title}</h2>
          {description ? <p className="max-w-md text-sm font-medium text-muted-foreground">{description}</p> : null}
        </div>
        {action ? <div className="pt-2">{action}</div> : null}
      </CardContent>
    </Card>
  );
}

export function RetryButton({ onClick, label = 'Thử lại' }: { onClick: () => void; label?: string }) {
  return (
    <Button type="button" variant="outline" className="rounded-xl border-primary/30 bg-white/70 font-semibold" onClick={onClick}>
      {label}
    </Button>
  );
}
