'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { FocusTrap, type FocusTrapProps } from 'focus-trap-react';
import { X, AlertTriangle, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  focusTrapOptions?: FocusTrapProps['focusTrapOptions'];
  contentClassName?: string;
  overlayClassName?: string;
  workspaceTheme?: 'light' | 'dark';
  children: React.ReactNode;
}

export function Dialog({ open, onOpenChange, 'aria-labelledby': labelledBy, 'aria-describedby': describedBy, focusTrapOptions, contentClassName, overlayClassName, workspaceTheme, children }: DialogProps) {
  const dialogRef = React.useRef<HTMLDivElement>(null);
  const trapOptions = React.useMemo<FocusTrapProps['focusTrapOptions']>(() => {
    const userAllowOutsideClick = focusTrapOptions?.allowOutsideClick;
    return {
      escapeDeactivates: false,
      returnFocusOnDeactivate: true,
      fallbackFocus: () => dialogRef.current ?? document.body,
      ...focusTrapOptions,
      allowOutsideClick: (event) => {
        const target = event.target;
        if (target instanceof Element && target.closest('[role="listbox"]')) return true;
        if (typeof userAllowOutsideClick === 'function') return userAllowOutsideClick(event);
        return Boolean(userAllowOutsideClick);
      },
    };
  }, [focusTrapOptions]);

  React.useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onOpenChange]);

  if (!open) return null;

  return (
    <DialogPortal>
      <FocusTrap focusTrapOptions={trapOptions}>
        <div
          ref={dialogRef}
          data-ai-workspace-theme={workspaceTheme}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
          tabIndex={-1}
        >
          <div
            className={cn('fixed inset-0 bg-slate-900/20 backdrop-blur-[1px] transition-opacity', overlayClassName)}
            onClick={() => onOpenChange(false)}
          />
          <div className={cn("relative z-10 w-full max-w-lg", contentClassName)}>{children}</div>
        </div>
      </FocusTrap>
    </DialogPortal>
  );
}

const emptySubscribe = () => () => {};

export function DialogPortal({ children }: { children: React.ReactNode }) {
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (!mounted || typeof document === 'undefined') return null;
  return createPortal(children, document.body);
}

export interface DialogContentProps extends React.HTMLAttributes<HTMLDivElement> {
  onClose?: () => void;
}

export function DialogContent({ className, children, onClose, ...props }: DialogContentProps) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-border/70 bg-card text-card-foreground p-4 shadow-elevated transition-all sm:p-6 md:p-8',
        className
      )}
      onClick={(e) => e.stopPropagation()}
      {...props}
    >
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-xl p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Đóng"
        >
          <X className="size-4" />
        </button>
      )}
      {children}
    </div>
  );
}

export function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('space-y-1.5 pb-4 border-b border-border/70', className)} {...props} />;
}

export function DialogTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn('text-xl font-bold tracking-tight text-foreground', className)} {...props} />;
}

export function DialogDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-sm text-muted-foreground', className)} {...props} />;
}

export function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex flex-wrap items-center justify-end gap-3 pt-5 border-t border-border/70', className)}
      {...props}
    />
  );
}

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | boolean | Promise<void | boolean>;
  title: string;
  message: string;
  children?: React.ReactNode;
  cancelLabel?: string;
  confirmLabel?: string;
  confirmButtonClassName?: string;
  confirmDisabled?: boolean;
  loadingLabel?: string;
  loading?: boolean;
  cancelAutoFocus?: boolean;
  variant?: 'danger' | 'default';
  workspaceTheme?: 'light' | 'dark';
  confirmationReason?: {
    value: string;
    onChange: (value: string) => void;
    label?: string;
    minLength?: number;
    maxLength?: number;
  };
}

export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  children,
  cancelLabel = 'Hủy',
  confirmLabel = 'Xác nhận',
  confirmButtonClassName,
  confirmDisabled = false,
  loadingLabel = 'Đang xử lý...',
  loading = false,
  cancelAutoFocus = false,
  variant = 'default',
  workspaceTheme,
  confirmationReason,
}: ConfirmDialogProps) {
  const id = React.useId();
  const [pending, setPending] = React.useState(false);
  const pendingRef = React.useRef(false);
  const cancelButtonRef = React.useRef<HTMLButtonElement>(null);
  const [confirmationError, setConfirmationError] = React.useState<string | null>(null);
  const busy = loading || pending;
  const reasonMinLength = confirmationReason?.minLength ?? 5;
  const reasonMaxLength = confirmationReason?.maxLength ?? 1000;
  const close = () => {
    setConfirmationError(null);
    onClose();
  };
  const cancel = () => {
    if (!loading && !pendingRef.current) close();
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => { if (!open) cancel(); }}
      aria-labelledby={id + "-title"}
      aria-describedby={id + "-description"}
      focusTrapOptions={cancelAutoFocus ? { initialFocus: () => cancelButtonRef.current ?? undefined } : undefined}
      workspaceTheme={workspaceTheme}
    >
      <DialogContent onClose={busy ? undefined : cancel} className="max-h-[calc(100dvh-2rem)] max-w-md overflow-y-auto">
        <div className="flex items-start gap-4 pb-4">
          {variant === 'danger' && (
            <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-destructive/10 text-destructive shadow-xs ring-1 ring-destructive/20">
              <AlertTriangle className="size-5.5" />
            </div>
          )}
          <div className="min-w-0 space-y-1 pr-4">
            <DialogTitle id={id + "-title"}>{title}</DialogTitle>
            <p id={id + "-description"} className="wrap-anywhere text-sm font-medium leading-relaxed text-muted-foreground">{message}</p>
          </div>
        </div>

        {children && <div className="pb-4">{children}</div>}

        {confirmationReason && (
          <div className="my-4 space-y-2">
            <label htmlFor={id + "-reason"} className="text-sm font-semibold text-foreground">
              {confirmationReason.label || 'Lý do'}
            </label>
            <Input
              id={id + "-reason"}
              value={confirmationReason.value}
              onChange={(e) => confirmationReason.onChange(e.target.value)}
              disabled={busy}
              placeholder="Nhập lý do để lưu lịch sử kiểm duyệt"
              minLength={reasonMinLength}
              maxLength={reasonMaxLength}
            />
          </div>
        )}

        {confirmationError && (
          <p role="alert" className="mb-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {confirmationError}
          </p>
        )}

        <DialogFooter>
          <Button ref={cancelButtonRef} autoFocus={cancelAutoFocus} variant="outline" onClick={cancel} disabled={busy} className="rounded-xl">
            {cancelLabel}
          </Button>
          <Button
            variant={variant === 'danger' ? 'destructive' : 'default'}
            disabled={busy || confirmDisabled || Boolean(confirmationReason && confirmationReason.value.trim().length < reasonMinLength)}
            className={cn('rounded-xl shadow-xs', confirmButtonClassName)}
            onClick={async () => {
              if (loading || confirmDisabled || pendingRef.current) return;
              pendingRef.current = true;
              setPending(true);
              setConfirmationError(null);
              try {
                const result = await onConfirm();
                if (result !== false) close();
              } catch (err) {
                const msg = err instanceof Error && (err as { userSafe?: boolean }).userSafe
                  ? err.message
                  : 'Không thể xác nhận thao tác. Hãy kiểm tra trạng thái rồi thử lại.';
                setConfirmationError(msg);
              } finally {
                pendingRef.current = false;
                setPending(false);
              }
            }}
          >
            {busy ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                {loadingLabel}
              </>
            ) : (
              confirmLabel
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
