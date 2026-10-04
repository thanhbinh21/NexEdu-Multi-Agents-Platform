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
  children: React.ReactNode;
}

export function Dialog({ open, onOpenChange, 'aria-labelledby': labelledBy, 'aria-describedby': describedBy, focusTrapOptions, children }: DialogProps) {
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
      <FocusTrap focusTrapOptions={focusTrapOptions ?? { escapeDeactivates: false, returnFocusOnDeactivate: true }}>
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
          tabIndex={-1}
        >
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
            onClick={() => onOpenChange(false)}
          />
          <div className="relative z-10 w-full max-w-lg">{children}</div>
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
        'glass-panel rounded-2xl border-white/80 bg-white/95 p-6 shadow-elevated transition-all md:p-8',
        className
      )}
      onClick={(e) => e.stopPropagation()}
      {...props}
    >
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-xl p-1.5 text-muted-foreground transition-colors hover:bg-slate-100 hover:text-foreground"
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
  return <div className={cn('space-y-1.5 pb-4 border-b border-slate-100', className)} {...props} />;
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
      className={cn('flex flex-wrap items-center justify-end gap-3 pt-5 border-t border-slate-100', className)}
      {...props}
    />
  );
}

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  message: string;
  confirmLabel?: string;
  loadingLabel?: string;
  loading?: boolean;
  variant?: 'danger' | 'default';
  confirmationReason?: {
    value: string;
    onChange: (value: string) => void;
    label?: string;
  };
}

export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Xác nhận',
  loadingLabel = 'Đang xử lý...',
  loading = false,
  variant = 'default',
  confirmationReason,
}: ConfirmDialogProps) {
  const [pending, setPending] = React.useState(false);
  const busy = loading || pending;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !busy && !open && onClose()}
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-description"
    >
      <DialogContent onClose={!busy ? onClose : undefined} className="max-w-md">
        <div className="flex items-start gap-4 pb-4">
          {variant === 'danger' && (
            <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-700 shadow-xs ring-1 ring-rose-200">
              <AlertTriangle className="size-5.5" />
            </div>
          )}
          <div className="space-y-1">
            <DialogTitle id="confirm-dialog-title">{title}</DialogTitle>
            <p id="confirm-dialog-description" className="text-sm font-medium leading-relaxed text-muted-foreground">{message}</p>
          </div>
        </div>

        {confirmationReason && (
          <div className="my-4 space-y-2">
            <label htmlFor="confirm-reason" className="text-sm font-semibold text-foreground">
              {confirmationReason.label || 'Lý do'}
            </label>
            <Input
              id="confirm-reason"
              value={confirmationReason.value}
              onChange={(e) => confirmationReason.onChange(e.target.value)}
              placeholder="Nhập lý do để lưu lịch sử kiểm duyệt"
              maxLength={1000}
            />
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy} className="rounded-xl">
            Hủy
          </Button>
          <Button
            variant={variant === 'danger' ? 'destructive' : 'default'}
            disabled={busy || Boolean(confirmationReason && confirmationReason.value.trim().length < 5)}
            className="rounded-xl shadow-xs"
            onClick={async () => {
              setPending(true);
              try {
                await onConfirm();
                onClose();
              } finally {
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
