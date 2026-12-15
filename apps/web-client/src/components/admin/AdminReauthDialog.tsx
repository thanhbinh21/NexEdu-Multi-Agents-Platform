'use client';

import { useId, useState, type FormEvent } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { verifyAdminReauthAction } from '@/app/actions/admin/users';

export interface AdminReauthDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actionTitle: string;
  actionDescription?: string;
  operation: string;
  targetId: string;
  payload?: unknown;
  getPayload?: (ctx: { reason: string }) => unknown;
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  confirmLabel?: string;
  onVerified: (result: { reauthToken: string; reason: string }) => Promise<boolean | void> | boolean | void;
}

export function AdminReauthDialog({
  open,
  onOpenChange,
  actionTitle,
  actionDescription = 'Thao tác nhạy cảm yêu cầu xác nhận lại mật khẩu Admin (hiệu lực 5 phút, dùng một lần).',
  operation,
  targetId,
  payload,
  getPayload,
  requireReason = false,
  reasonLabel = 'Lý do thực hiện (bắt buộc tối thiểu 6 ký tự)',
  reasonPlaceholder = 'Nhập lý do nghiệp vụ để ghi nhận vào nhật ký kiểm toán...',
  confirmLabel = 'Xác thực & tiếp tục',
  onVerified,
}: AdminReauthDialogProps) {
  const id = useId();
  const [password, setPassword] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleClose(next: boolean) {
    if (submitting) return;
    if (!next) {
      setPassword('');
      setReason('');
      setError(null);
    }
    onOpenChange(next);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!password.trim()) {
      setError('Vui lòng nhập mật khẩu quản trị.');
      return;
    }
    const cleanReason = reason.trim();
    if (requireReason && cleanReason.length < 6) {
      setError('Vui lòng nhập lý do tối thiểu 6 ký tự.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const resolvedPayload = getPayload ? getPayload({ reason: cleanReason }) : payload ?? {};
      const auth = await verifyAdminReauthAction({
        password,
        operation,
        targetId,
        payload: resolvedPayload,
      });
      if (!auth.success || !auth.data?.reauthToken) {
        setError(auth.message || 'Xác thực lại mật khẩu thất bại.');
        return;
      }

      const ok = await onVerified({ reauthToken: auth.data.reauthToken, reason: cleanReason });
      if (ok !== false) {
        setPassword('');
        setReason('');
        setError(null);
        onOpenChange(false);
      }
    } catch {
      setError('Chưa thể hoàn tất xác thực. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose} aria-labelledby={id + "-title"} aria-describedby={id + "-description"} contentClassName="max-w-md">
      <DialogContent className="p-6">
        <DialogHeader className="space-y-2">
          <div className="flex items-center gap-2 text-primary">
            <span className="flex size-8 items-center justify-center rounded-xl bg-primary/10">
              <ShieldCheck className="size-4" aria-hidden="true" />
            </span>
            <DialogTitle id={id + "-title"} className="text-base font-bold">{actionTitle}</DialogTitle>
          </div>
          <DialogDescription id={id + "-description"} className="text-xs leading-relaxed text-muted-foreground">
            {actionDescription}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {requireReason && (
            <div className="space-y-1.5">
              <Label htmlFor="admin-reauth-reason" className="text-xs font-semibold">
                {reasonLabel}
              </Label>
              <Input
                id="admin-reauth-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={reasonPlaceholder}
                minLength={6}
                required
                disabled={submitting}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="admin-reauth-password" className="text-xs font-semibold">
              Mật khẩu tài khoản Admin
            </Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                id="admin-reauth-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu Admin hiện tại"
                className="pl-9"
                required
                disabled={submitting}
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
              {error}
            </p>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" disabled={submitting} onClick={() => handleClose(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Đang xác thực...' : confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
