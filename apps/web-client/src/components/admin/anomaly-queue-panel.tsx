'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Eye, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusMessage } from '@/components/ui/status-message';
import { createAdminRepairPreviewAction, getAdminAnomaliesAction, getAdminAnomalyTimelineAction, type AnomalyQueueItem, type AnomalyTimeline, type RepairPreview } from '@/app/actions/admin/anomalies';

export function AnomalyQueuePanel() {
  const [items, setItems] = useState<AnomalyQueueItem[]>([]);
  const [selected, setSelected] = useState<AnomalyQueueItem | null>(null);
  const [timeline, setTimeline] = useState<AnomalyTimeline | null>(null);
  const [preview, setPreview] = useState<RepairPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  async function load() {
    setLoading(true);
    const result = await getAdminAnomaliesAction();
    setLoading(false);
    if (!result.success || !result.data) return setMessage({ type: 'error', text: result.message || 'Không tải được anomaly queue.' });
    setItems(result.data.anomalies);
    if (result.data.anomalies.length === 0) setPreview(null);
    setSelected((current) => result.data?.anomalies.find((item) => item.id === current?.id) ?? result.data?.anomalies[0] ?? null);
  }
  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!selected) return;
    void (async () => {
      const result = await getAdminAnomalyTimelineAction(selected.id);
      if (result.success && result.data) setTimeline(result.data); else setMessage({ type: 'error', text: result.message || 'Không tải được timeline.' });
      setPreview(null);
    })();
  }, [selected]);
  async function previewRepair() {
    if (!selected) return;
    const result = await createAdminRepairPreviewAction(selected.id);
    if (!result.success || !result.data) return setMessage({ type: 'error', text: result.message || 'Không tạo được repair preview.' });
    setPreview(result.data);
    setMessage({ type: 'success', text: `Đã tạo preview audit. Trace: ${result.trace_id || 'n/a'}` });
  }
  return <Card className="rounded-2xl border-white/60 bg-white/50 backdrop-blur-md">
    <CardHeader><div className="flex items-start justify-between gap-3"><div><CardTitle className="flex gap-2 text-lg"><AlertTriangle className="size-5 text-amber-600" />Reconciliation anomalies</CardTitle><CardDescription>Evidence đã sanitize, timeline và preview audit. Không có execute command tại đây.</CardDescription></div><Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-2 size-4" />Làm mới</Button></div></CardHeader>
    <CardContent className="space-y-4">{message && <StatusMessage type={message.type} message={message.text} />}{loading ? <p aria-busy="true" className="py-10 text-center text-sm text-muted-foreground"><Loader2 className="mr-2 inline size-4 animate-spin" />Đang tải queue…</p> : items.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">Không có anomaly đang mở.</p> : <div className="grid gap-4 xl:grid-cols-[330px_1fr]"><div className="space-y-2" aria-label="Anomaly queue">{items.map((item) => <button key={item.id} type="button" onClick={() => setSelected(item)} className={`w-full rounded-xl border p-3 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${selected?.id === item.id ? 'border-primary bg-primary/10' : 'bg-white/70 hover:bg-white'}`}><p className="font-semibold">{item.code}</p><p className="mt-1 break-all font-mono text-xs text-muted-foreground">{item.businessKey}</p><p className="mt-2 text-xs">{item.evidenceQuality} · {new Date(item.lastSeenAt).toLocaleString('vi-VN')}</p></button>)}</div><section className="rounded-xl border bg-white/70 p-4" aria-live="polite"><h2 className="font-semibold">{selected?.code}</h2><p className="mt-1 break-all font-mono text-xs text-muted-foreground">{selected?.businessKey}</p><Button className="mt-4" size="sm" variant="outline" onClick={() => void previewRepair()} disabled={!selected}><Eye className="mr-2 size-4" />Tạo repair preview</Button>{preview && <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm"><p className="font-semibold">{preview.status} · {preview.operation || 'Không allowlist'}</p><p className="mt-1">Execute bị tắt. {preview.blockedReasons.join(', ') || 'Đủ điều kiện preview.'}</p></div>}<ol className="mt-5 space-y-3">{timeline?.evidence.map((event) => <li key={event.id} className="border-l-2 border-primary/25 pl-3 text-sm"><p className="font-semibold">{event.evidenceType}</p><p className="text-xs text-muted-foreground">{new Date(event.occurredAt).toLocaleString('vi-VN')} · {event.sourceService}</p></li>)}</ol></section></div>}</CardContent>
  </Card>;
}
