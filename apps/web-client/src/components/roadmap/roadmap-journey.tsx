'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { roadmapNextItem, type RoadmapDetailView, type RoadmapProgressView } from '@lms/types';
import { saveRoadmapProgress } from '@/app/actions/roadmap';
import { Button } from '@/components/ui/button';
import { loadRoadmapProgress } from './progress-client';
export const progressLabels = { NOT_STARTED: 'Chưa bắt đầu', LEARNING: 'Đang học', REVIEWED: 'Đã ôn', COMPLETED: 'Đã hoàn thành' };
export function RoadmapJourney({ view }: { view: RoadmapDetailView }) {
  const [progress, setProgress] = useState<RoadmapProgressView | null>(null);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [guestChoices, setGuestChoices] = useState<Record<string, string>>({});
  const [progressState, setProgressState] = useState<'loading' | 'guest' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);
  useEffect(() => { let active = true; loadRoadmapProgress(view.roadmap.id, view.catalogRevision).then(r => { if (!active) return; if (r.success && r.data) { setProgress(r.data); setProgressState('ready'); } else if (r.code === 401) setProgressState('guest'); else { setProgressState('error'); setMessage(`Chưa tải được tiến độ: ${r.message}. Thử tải lại trước khi lưu lựa chọn.`); } }).catch(() => { if (active) { setProgressState('error'); setMessage('Chưa tải được tiến độ. Thử tải lại trước khi lưu lựa chọn.'); } }); return () => { active = false; }; }, [view.roadmap.id, view.catalogRevision, retry]);
  const href = (id: string) => `/roadmaps/${view.roadmap.slug}/items/${id}?catalogRevision=${view.catalogRevision}`;
  const choices = { ...(progress?.choices ?? {}), ...guestChoices };
  const next = roadmapNextItem(view.roadmap, progress?.statuses ?? {}, choices, progress?.cursorItemId);
  async function choose(group: string, choice: string) {
    if (!progress) { if (progressState !== 'guest') return; setGuestChoices(current => ({ ...current, [group]: choice })); setMessage('Đã chọn hướng học cho phiên này. Đăng nhập để lưu lựa chọn.'); return; }
    setGuestChoices(current => ({ ...current, [group]: choice }));
    setPending(true);
    try { const r = await saveRoadmapProgress(view.roadmap.id, { catalogRevision: view.catalogRevision, expectedRevision: progress.revision, choices: { ...choices, [group]: choice } }); if (r.success && r.data) { setProgress(r.data); setGuestChoices({}); setMessage('Đã lưu lựa chọn'); } else { setProgressState('error'); setMessage(`${r.message} Lựa chọn chưa lưu được giữ lại. Tải lại tiến độ, kiểm tra rồi lưu lại.`); } } catch { setProgressState('error'); setMessage('Chưa lưu được lựa chọn. Bản sửa được giữ lại; tải lại tiến độ trước khi thử lại.'); } finally { setPending(false); }
  }
  return <div className="space-y-6"><div className="flex flex-wrap gap-4"><Link href="/roadmaps">Khám phá roadmap khác</Link>{next && <Button asChild><Link href={href(next)}>Tiếp tục học</Link></Button>}</div>
    <p className="text-sm text-muted-foreground">Tiến độ tự khai báo; không chứng minh mức độ thành thạo. Điều kiện tiên quyết hướng dẫn thứ tự học, không khóa nội dung.</p>
    {view.roadmap.alternatives.map(a => <fieldset key={a.id} className="rounded-xl border p-4"><legend>{a.title}{a.required ? ' · chọn một hướng' : ' · tùy chọn'}</legend>{view.roadmap.branches.filter(b => b.alternativeGroup === a.id).map(b => <label key={b.id} className="mr-6 inline-flex gap-2"><input type="radio" name={a.id} checked={choices[a.id] === b.id} disabled={pending || progressState === 'loading' || progressState === 'error'} onChange={() => choose(a.id, b.id)} />{b.title}</label>)}{view.roadmap.placements.filter(p => p.alternativeGroup === a.id && !p.branchId).map(p => <label key={p.itemId} className="mr-6 inline-flex gap-2"><input type="radio" name={a.id} checked={choices[a.id] === p.itemId} disabled={pending || progressState === 'loading' || progressState === 'error'} onChange={() => choose(a.id, p.itemId)} />{view.items.find(i => i.id === p.itemId)?.title}</label>)}</fieldset>)}
    <p role="status">{message}</p>{progressState === 'error' && <Button variant="outline" onClick={() => { setProgressState('loading'); setMessage('Đang tải lại tiến độ…'); setRetry(value => value + 1); }}>Tải lại tiến độ</Button>}
    {progress && Object.keys(guestChoices).length > 0 && <Button disabled={pending || progressState !== 'ready'} onClick={() => { const [group, choice] = Object.entries(guestChoices)[0]; void choose(group, choice); }}>Lưu lựa chọn đang chỉnh</Button>}
    {[...view.roadmap.groups].sort((a,b) => a.order-b.order).map(g => <section key={g.id} className="space-y-3"><h2 className="text-h2">{g.title}</h2><ol className="divide-y rounded-xl border">{view.roadmap.placements.filter(p => p.groupId === g.id).sort((a,b) => a.order-b.order).map(p => { const item = view.items.find(i => i.id === p.itemId); return <li key={p.itemId} className="space-y-2 p-4"><Link className="font-semibold text-primary hover:underline" href={href(p.itemId)}>{item?.title ?? p.itemId}</Link><p>{item?.title ?? p.itemId} · {progressLabels[progress?.statuses[p.itemId] ?? 'NOT_STARTED']}</p><p className="text-sm text-muted-foreground">{p.context}</p><p className="text-sm">{p.importance === 'OPTIONAL' ? 'Tùy chọn' : p.importance === 'RECOMMENDED' ? 'Khuyến nghị' : 'Cốt lõi'}{p.branchId && ` · ${view.roadmap.branches.find(b => b.id === p.branchId)?.title}`}</p>{view.roadmap.relations.filter(r => r.toItemId === p.itemId).map(r => <p key={r.id} className="text-sm">{r.type === 'PREREQUISITE' ? 'Nền tảng trước' : r.type === 'BRANCH' ? 'Nhánh từ' : 'Khuyến nghị học trước'}: <Link className="underline" href={href(r.fromItemId)}>{view.items.find(i => i.id === r.fromItemId)?.title}</Link> — {r.reason}</p>)}</li>; })}</ol></section>)}
  </div>;
}
