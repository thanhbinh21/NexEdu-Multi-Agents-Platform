'use client';

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { FocusTrap } from 'focus-trap-react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Inbox,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DialogPortal } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface AdminFilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

export interface AdminToolbarProps {
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  searchLabel?: string;
  filters?: ReactNode;
  actions?: ReactNode;
  activeChips?: AdminFilterChip[];
  onReset?: () => void;
  className?: string;
}

export function AdminToolbar({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Tìm kiếm...',
  searchLabel = 'Tìm kiếm',
  filters,
  actions,
  activeChips = [],
  onReset,
  className,
}: AdminToolbarProps) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-white/80 bg-card/85 p-3.5 shadow-xs space-y-3',
        className,
      )}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          {onSearchChange !== undefined && (
            <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={searchValue ?? ''}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchLabel}
                className="h-10 pl-9"
              />
            </div>
          )}
          {filters}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>

      {(activeChips.length > 0 || onReset) && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-2.5 text-xs">
          {activeChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 font-medium text-primary"
            >
              <span>{chip.label}</span>
              <button
                type="button"
                onClick={chip.onRemove}
                aria-label={`Bỏ bộ lọc ${chip.label}`}
                className="rounded-full p-0.5 hover:bg-primary/20 focus-visible:outline-2 focus-visible:outline-primary"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </span>
          ))}
          {onReset && activeChips.length > 0 && (
            <Button type="button" variant="ghost" size="sm" onClick={onReset} className="h-7 px-2 text-xs">
              Xóa bộ lọc
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export interface AdminDetailHeaderProps {
  backHref: string;
  backLabel?: string;
  title: string;
  subtitle?: string;
  status?: ReactNode;
  entityId?: string;
  actions?: ReactNode;
}

export function AdminDetailHeader({
  backHref,
  backLabel = 'Quay lại danh sách',
  title,
  subtitle,
  status,
  entityId,
  actions,
}: AdminDetailHeaderProps) {
  const [copied, setCopied] = useState(false);

  async function copyId() {
    if (!entityId || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(entityId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked in restricted contexts; fail silently
    }
  }

  return (
    <div className="space-y-3 border-b border-border/70 pb-4">
      <Link
        href={backHref}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-primary"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        {backLabel}
      </Link>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
            {status}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {subtitle && <span>{subtitle}</span>}
            {entityId && (
              <button
                type="button"
                onClick={() => void copyId()}
                className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-muted/60 px-2 py-0.5 font-mono text-[11px] text-foreground transition-colors hover:bg-muted"
                title="Sao chép mã đối tượng"
              >
                <span>{entityId}</span>
                {copied ? (
                  <Check className="size-3 text-success" aria-hidden="true" />
                ) : (
                  <Copy className="size-3 text-muted-foreground" aria-hidden="true" />
                )}
                <span className="sr-only">{copied ? 'Đã sao chép' : 'Sao chép mã'}</span>
              </button>
            )}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export interface AdminDataStateProps {
  loading?: boolean;
  loadingLabel?: string;
  error?: string | null;
  traceId?: string;
  onRetry?: () => void;
  empty?: boolean;
  isFiltered?: boolean;
  onClearFilters?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  skeletonRows?: number;
  children?: ReactNode;
}

export function AdminDataState({
  loading = false,
  loadingLabel = 'Đang tải dữ liệu',
  error = null,
  traceId,
  onRetry,
  empty = false,
  isFiltered = false,
  onClearFilters,
  emptyTitle,
  emptyDescription,
  skeletonRows = 4,
  children,
}: AdminDataStateProps) {
  if (loading) {
    return (
      <div aria-busy="true" aria-label={loadingLabel} className="space-y-3 rounded-2xl border border-white/80 bg-card/85 p-5">
        {Array.from({ length: skeletonRows }, (_, i) => (
          <div key={i} className="h-10 animate-pulse rounded-lg bg-muted/70" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <Card role="alert" className="rounded-2xl border-destructive/30 bg-card/90 p-6 text-center space-y-3">
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertCircle className="size-5" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-foreground">{error}</p>
          {traceId && (
            <p className="font-mono text-xs text-muted-foreground">Mã tra cứu: {traceId}</p>
          )}
        </div>
        {onRetry && (
          <Button type="button" variant="outline" size="sm" onClick={onRetry} className="gap-1.5">
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Thử lại
          </Button>
        )}
      </Card>
    );
  }

  if (empty) {
    const title = emptyTitle ?? (isFiltered ? 'Không có kết quả phù hợp bộ lọc' : 'Chưa có dữ liệu');
    const description =
      emptyDescription ??
      (isFiltered
        ? 'Thử điều chỉnh từ khóa hoặc xóa bộ lọc để xem toàn bộ danh sách.'
        : 'Khi có dữ liệu phát sinh từ hệ thống, thông tin sẽ hiển thị tại đây.');

    return (
      <Card className="rounded-2xl border-white/80 bg-card/85 p-8 text-center space-y-3">
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Inbox className="size-5" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="mx-auto max-w-md text-xs leading-relaxed text-muted-foreground">{description}</p>
        </div>
        {isFiltered && onClearFilters && (
          <Button type="button" variant="outline" size="sm" onClick={onClearFilters}>
            Xóa bộ lọc
          </Button>
        )}
      </Card>
    );
  }

  return <>{children}</>;
}

export interface AdminMetricCardProps {
  label: string;
  value: string | number | null | undefined;
  hint?: string;
  delta?: string;
  asOf?: string;
  href?: string;
  icon?: ReactNode;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
}

export function AdminMetricCard({
  label,
  value,
  hint,
  delta,
  asOf,
  href,
  icon,
  loading = false,
  error = false,
  onRetry,
}: AdminMetricCardProps) {
  const formatted =
    value === null || value === undefined
      ? '—'
      : typeof value === 'number'
        ? value.toLocaleString('vi-VN')
        : value;

  return (
    <Card aria-busy={loading} className="flex h-full min-w-0 flex-col rounded-2xl border-white/80 bg-card/85 p-4 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          {loading ? (
            <div className="mt-2.5 h-8 w-24 animate-pulse rounded-md bg-muted" />
          ) : (
            <p className="mt-1.5 text-2xl font-extrabold tracking-tight tabular-nums text-foreground">
              {formatted}
            </p>
          )}
        </div>
        {icon && (
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
          >
            {icon}
          </span>
        )}
      </div>

      <div className="mt-auto pt-3 space-y-1">
        {error ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Chưa tải được.</span>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="font-semibold text-primary hover:underline"
              >
                Thử lại
              </button>
            )}
          </div>
        ) : (
          <>
            {(delta || hint) && (
              <p className="text-xs leading-relaxed text-muted-foreground">
                {delta && <span className="mr-1.5 font-semibold text-foreground">{delta}</span>}
                {hint}
              </p>
            )}
            <div className="flex items-center justify-between gap-2 pt-1">
              {asOf ? <span className="text-[11px] text-muted-foreground">{asOf}</span> : <span />}
              {href && (
                <Link
                  href={href}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  Chi tiết
                  <ArrowUpRight className="size-3" aria-hidden="true" />
                </Link>
              )}
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

export interface AdminDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  entityId?: string;
  headerActions?: ReactNode;
  footer?: ReactNode;
  widthClassName?: string;
  children: ReactNode;
}

export function AdminDrawer({
  open,
  onOpenChange,
  title,
  subtitle,
  entityId,
  headerActions,
  footer,
  widthClassName = 'max-w-2xl',
  children,
}: AdminDrawerProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const trapOptions = useMemo(
    () => ({
      escapeDeactivates: false,
      returnFocusOnDeactivate: true,
      fallbackFocus: () => panelRef.current ?? document.body,
      allowOutsideClick: (event: MouseEvent | TouchEvent) => {
        const target = event.target;
        return target instanceof Element && Boolean(target.closest('[role="listbox"], [role="dialog"]'));
      },
    }),
    [],
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  if (!open) return null;

  return (
    <DialogPortal>
      <FocusTrap focusTrapOptions={trapOptions}>
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="fixed inset-0 z-50 flex justify-end"
        >
          <div
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-[2px] transition-opacity"
            onClick={() => onOpenChange(false)}
            aria-hidden="true"
          />
          <aside
            className={cn(
              'relative z-10 flex h-dvh w-full flex-col border-l border-white/80 bg-white/95 shadow-2xl backdrop-blur-xl',
              widthClassName,
            )}
          >
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border/70 px-5 py-4">
              <div className="min-w-0 space-y-1">
                <h2 id={titleId} className="truncate text-lg font-bold tracking-tight text-foreground">
                  {title}
                </h2>
                {(subtitle || entityId) && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {subtitle && <span>{subtitle}</span>}
                    {entityId && (
                      <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                        {entityId}
                      </code>
                    )}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {headerActions}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Đóng ngăn chi tiết"
                  onClick={() => onOpenChange(false)}
                  className="size-9 rounded-xl"
                >
                  <X className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {children}
            </div>

            {footer && (
              <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border/70 bg-muted/20 px-5 py-3.5">
                {footer}
              </div>
            )}
          </aside>
        </div>
      </FocusTrap>
    </DialogPortal>
  );
}

export interface AdminPaginationBarProps {
  page: number;
  totalPages: number;
  total: number;
  itemLabel?: string;
  loading?: boolean;
  onPageChange: (nextPage: number) => void;
}

export function AdminPaginationBar({
  page,
  totalPages,
  total,
  itemLabel = 'bản ghi',
  loading = false,
  onPageChange,
}: AdminPaginationBarProps) {
  const safeTotalPages = Math.max(1, totalPages);
  if (total <= 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/80 bg-card/85 px-4 py-2.5 text-xs text-muted-foreground shadow-xs">
      <span>
        Tổng <strong className="font-semibold text-foreground tabular-nums">{total.toLocaleString('vi-VN')}</strong> {itemLabel} · Trang{' '}
        <strong className="font-semibold text-foreground tabular-nums">{page}</strong> / {safeTotalPages}
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading || page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          className="h-8 gap-1 px-2.5 text-xs"
        >
          <ChevronLeft className="size-3.5" aria-hidden="true" />
          Trước
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading || page >= safeTotalPages}
          onClick={() => onPageChange(Math.min(safeTotalPages, page + 1))}
          className="h-8 gap-1 px-2.5 text-xs"
        >
          Sau
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

export function AdminSortButton({
  label,
  active,
  direction,
  onClick,
}: {
  label: string;
  active: boolean;
  direction: 'asc' | 'desc';
  onClick: () => void;
}) {
  const Icon = !active ? ArrowUpDown : direction === 'asc' ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1 font-semibold transition-colors hover:text-primary',
        active ? 'text-primary' : 'text-muted-foreground',
      )}
    >
      <span>{label}</span>
      <Icon className="size-3" aria-hidden="true" />
    </button>
  );
}
