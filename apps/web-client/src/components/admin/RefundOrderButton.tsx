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
    const result = await refundAdminOrderAction(orderId, { refundReason: reason.trim() });
    setMessage(result.success ? 'Đã hoàn tiền và gửi entitlement reversal.' : result.message);
    setBusy(false);
    if (result.success) onDone();
  };

  if (!open) return <Button type="button" size="sm" variant="outline" className="shrink-0 gap-1 text-xs" onClick={(event) => { event.preventDefault(); event.stopPropagation(); setOpen(true); }}><RefreshCw className="size-3" /> Hoàn tiền</Button>;
  return <form className="flex shrink-0 items-center gap-1" onSubmit={(event) => void submit(event)} onClick={(event) => event.stopPropagation()}>
    <input aria-label="Lý do hoàn tiền" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Lý do (≥5 ký tự)" className="h-8 w-36 rounded-md border border-slate-200 bg-white px-2 text-xs" autoFocus />
    <Button type="submit" size="sm" className="h-8 text-xs" disabled={busy || reason.trim().length < 5}>{busy ? <Loader2 className="size-3 animate-spin" /> : 'Xác nhận'}</Button>
    <Button type="button" size="sm" variant="ghost" className="h-8 text-xs" onClick={(event) => { event.preventDefault(); event.stopPropagation(); setOpen(false); }}>Huỷ</Button>
    {message && <span className="sr-only" role="status">{message}</span>}
  </form>;
}
