'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { RoadmapProgressStatus, RoadmapProgressView } from '@lms/types';
import { saveRoadmapProgress } from '@/app/actions/roadmap';
import { Button } from '@/components/ui/button';
import { loadRoadmapProgress } from './progress-client';
import { progressLabels } from './roadmap-journey';
export function ItemProgress({ roadmapId, itemId, catalogRevision, returnTo }: { roadmapId: string; itemId: string; catalogRevision: number; returnTo: string }) {
  const [progress, setProgress] = useState<RoadmapProgressView | null>(null);
  const [status, setStatus] = useState<RoadmapProgressStatus>('NOT_STARTED');
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [guest, setGuest] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => { let active = true; loadRoadmapProgress(roadmapId, catalogRevision).then(r => { if (!active) return; setLoaded(true); if (r.success && r.data) { setProgress(r.data); setStatus(r.data.statuses[itemId] ?? 'NOT_STARTED'); setMessage(''); } else if (r.code === 401) setGuest(true); else setMessage(`Chưa tải được tiến độ: ${r.message}`); }).catch(() => { if (active) { setLoaded(true); setMessage('Chưa tải được tiến độ. Thử tải lại.'); } }); return () => { active = false; }; }, [roadmapId, itemId, catalogRevision, retry]);
  async function save() {
    if (!progress) return;
    setPending(true);
    try { const r = await saveRoadmapProgress(roadmapId, { catalogRevision, expectedRevision: progress.revision, itemId, status, cursorItemId: itemId }); if (r.success && r.data) { setProgress(r.data); setMessage('Đã lưu tiến độ'); } else setMessage(`${r.message} Tải lại trang để lấy tiến độ mới nhất.`); } catch { setMessage('Chưa lưu được tiến độ. Tải lại trang để kiểm tra trước khi thử lại.'); } finally { setPending(false); }
  }
  return <section className="space-y-3 border-t pt-5"><h2 className="text-h2">Tiến độ của bạn</h2><p>Tiến độ tự khai báo không thay đổi bằng chứng học tập hoặc mức độ thành thạo.</p>{progress ? <div className="flex flex-wrap items-end gap-4"><label>Tiến độ học<select className="ml-3 rounded-lg border bg-background p-2" value={status} onChange={e => setStatus(e.target.value as RoadmapProgressStatus)} disabled={pending}>{Object.entries(progressLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><Button onClick={save} disabled={pending}>Lưu tiến độ</Button></div> : loaded ? guest ? <Link className="text-primary underline" href={`/login?returnTo=${encodeURIComponent(returnTo)}`}>Đăng nhập để lưu tiến độ</Link> : <Button variant="outline" onClick={() => { setLoaded(false); setRetry(value => value + 1); }}>Tải lại tiến độ</Button> : <p>Đang tải tiến độ…</p>}<p role="status" aria-label="Tiến độ Item">{message}</p></section>;
}
