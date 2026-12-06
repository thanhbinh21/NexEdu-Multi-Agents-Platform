'use client';

import { useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { refundAdminOrderAction } from '@/app/actions/admin/orders';
import { Button } from '@/components/ui/button';

export function RefundOrderButton({ orderId, onDone }: { orderId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (reason.trim().length < 5 || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await refundAdminOrderAction(orderId, { refundReason: reason.trim() });
      setMessage(result.success ? 'Đã tạo yêu cầu hoàn tiền (chờ xác nhận thực hiện).' : result.message || 'Chưa thể xử lý yêu cầu hoàn tiền. Hãy tải lại danh sách rồi thử lại.');
      if (result.success) onDone();
    } catch {
      setMessage('Chưa xác nhận được kết quả hoàn tiền. Hãy tải lại danh sách để kiểm tra trước khi thử lại.');
    } finally {
      setBusy(false);
    }
  };

  if (!open) return <Button type="button" size="sm" variant="outline" className="shrink-0 gap-1 text-xs" onClick={(event) => { event.preventDefault(); event.stopPropagation(); setOpen(true); }}><RefreshCw className="size-3" /> Hoàn tiền</Button>;
  return <form className="flex max-w-sm shrink-0 flex-wrap items-center justify-end gap-2" onSubmit={(event) => void submit(event)} onClick={(event) => event.stopPropagation()}>
    <input aria-label="Lý do hoàn tiền" value={reason} disabled={busy} onChange={(event) => setReason(event.target.value)} placeholder="Lý do (≥5 ký tự)" className="h-9 w-36 rounded-lg border border-input bg-background px-2 text-xs focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50" autoFocus />
    <Button type="submit" size="sm" className="h-8 text-xs" disabled={busy || reason.trim().length < 5}>{busy ? <Loader2 className="size-3 animate-spin" /> : 'Xác nhận'}</Button>
    <Button type="button" size="sm" variant="ghost" className="h-8 text-xs" disabled={busy} onClick={(event) => { event.preventDefault(); event.stopPropagation(); setOpen(false); }}>Huỷ</Button>
    {message && <span className="w-full rounded-lg border border-border bg-muted/50 p-2 text-left text-xs leading-relaxed text-foreground" role="alert">{message}</span>}
  </form>;
}
