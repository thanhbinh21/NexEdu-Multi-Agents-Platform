'use client';

import { useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { refreshTechnologySourcesAction, updateTechnologySourceAction, type TechnologySourceDto } from '@/app/actions/technology';
import { Button } from '@/components/ui/button';
import { formatDateTimeVi } from '@/lib/format';

export function TechnologySourceControls({ initialSources }: { initialSources: TechnologySourceDto[] }) {
  const [sources, setSources] = useState(initialSources);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const toggle = async (source: TechnologySourceDto) => {
    setBusy(source.key);
    setMessage('');
    const result = await updateTechnologySourceAction(source.key, !source.enabled);
    setBusy(null);
    if (!result.success || !result.data) {
      setMessage(result.message || 'Không thể cập nhật nguồn.');
      return;
    }
    setSources((current) => current.map((item) => item.key === source.key ? result.data! : item));
  };

  const refresh = async () => {
    setBusy('refresh');
    setMessage('');
    try {
      const result = await refreshTechnologySourcesAction();
      if (!result.success || !result.data) {
        setMessage(result.message || 'Không thể chạy ingestion.');
        return;
      }
      const { sources: checked, items, failedSources, skipped } = result.data;
      setMessage(skipped ? 'Ingestion đang chạy ở tiến trình khác. Hãy thử lại sau.' : failedSources.length ? `Đã kiểm tra ${checked} nguồn, cập nhật ${items} item; lỗi: ${failedSources.join(', ')}.` : `Đã kiểm tra ${checked} nguồn, cập nhật ${items} item.`);
    } catch {
      setMessage('Không thể chạy ingestion.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-border/70 bg-white/60 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold">Nguồn Tech News</h2><p className="text-sm text-muted-foreground">Bật/tắt nguồn và xem lần fetch hoặc lỗi gần nhất.</p></div><Button type="button" variant="outline" onClick={() => void refresh()} disabled={busy !== null} className="gap-2"><RefreshCw className="size-4" />Chạy ingestion</Button></div>
      {message ? <p className="rounded-xl bg-primary/5 px-3 py-2 text-sm text-muted-foreground">{message}</p> : null}
      <div className="grid gap-3 md:grid-cols-2">{sources.map((source) => <div key={source.key} className="rounded-xl border border-border/60 bg-white/60 p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{source.name}</p><p className="mt-1 text-xs text-muted-foreground">{source.kind === 'RSS' ? 'Nguồn RSS' : source.kind === 'GITHUB_RELEASE' ? 'Phát hành GitHub' : 'Nguồn tin'} · {source.enabled ? 'Đang bật' : 'Đã tắt'}</p></div><Button type="button" size="sm" variant={source.enabled ? 'outline' : 'default'} onClick={() => void toggle(source)} disabled={busy !== null}>{busy === source.key ? <Loader2 className="size-4 animate-spin" /> : source.enabled ? 'Tắt' : 'Bật'}</Button></div>{source.lastError ? <p className="mt-3 text-xs text-rose-700">Lỗi gần nhất: {source.lastError}</p> : <p className="mt-3 text-xs text-muted-foreground">{source.lastSuccessAt ? `Cập nhật ${formatDateTimeVi(source.lastSuccessAt)}` : 'Chưa đồng bộ trong môi trường này.'}</p>}</div>)}</div>
    </section>
  );
}
