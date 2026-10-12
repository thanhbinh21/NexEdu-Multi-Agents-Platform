'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Archive, ArrowRight, Plus, RotateCcw, Route } from 'lucide-react';
import type { PersonalRoadmapListEntry, PersonalRoadmapListResult } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { personalApi } from './personal-client';
import { usePersonalActorId, usePersonalDraft } from './personal-draft-provider';
import { useAppSelector } from '@/lib/redux/hooks';
import { personalSnapshotDirty } from './personal-draft-state';
import { useHydrated } from '@/hooks/use-hydrated';

export function PersonalRoadmapList() {
  const actorId = usePersonalActorId();
  return <PersonalRoadmapListPage key={actorId ?? 'guest'} actorId={actorId} />;
}

function PersonalRoadmapListPage({ actorId }: { actorId: string | null }) {
  const hydrated = useHydrated();
  const authLoading = useAppSelector((state) => state.auth.isLoading);
  const draft = usePersonalDraft();
  const pendingCreate = draft.state.pendingCreate !== null;
  const hasHeldDraft = pendingCreate || !!draft.state.planId && (draft.state.pending !== null || personalSnapshotDirty(draft.state));
  const [status, setStatus] = useState<'ACTIVE' | 'ARCHIVED'>('ACTIVE');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [entries, setEntries] = useState<PersonalRoadmapListEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<Record<string, { action: 'archive' | 'restore'; body: { commandId: string; expectedRevision: number } }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(async (isActive: () => boolean = () => true) => {
    if (!actorId) { setLoading(false); return; }
    setLoading(true);
    const result = await personalApi<PersonalRoadmapListResult>(`/api/my-roadmaps?status=${status}&page=${page}&pageSize=50`, undefined, actorId);
    if (!isActive()) return;
    if (result.success && result.data) { setEntries(result.data.entries); setTotal(result.data.total); setError(''); }
    else { setEntries([]); setTotal(0); setError(result.message); }
    setLoading(false);
  }, [actorId, page, status]);
  useEffect(() => { let active = true; const timer = window.setTimeout(() => void refresh(() => active), 0); return () => { active = false; window.clearTimeout(timer); }; }, [refresh]);

  async function lifecycle(entry: PersonalRoadmapListEntry, action: 'archive' | 'restore') {
    if (!actorId || busyId) return;
    const command = pending[entry.id] ?? { action, body: { commandId: crypto.randomUUID(), expectedRevision: entry.revision } };
    if (command.action !== action) return;
    setPending((current) => ({ ...current, [entry.id]: command }));
    setBusyId(entry.id); setError('');
    const result = await personalApi(`/api/my-roadmaps/${entry.id}/${command.action}`, { method: 'POST', body: JSON.stringify(command.body) }, actorId);
    setBusyId(null);
    if (!result.success) { if (result.code >= 400 && result.code < 500) setPending((current) => { const next = { ...current }; delete next[entry.id]; return next; }); setError(result.message); return; }
    setPending((current) => { const next = { ...current }; delete next[entry.id]; return next; });
    await refresh();
  }

  if (!hydrated || authLoading) return <PublicPageShell mainClassName="py-6"><PublicState variant="loading" title="Đang kiểm tra phiên đăng nhập" /></PublicPageShell>;
  if (!actorId) return <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8"><PublicPageHeader title="Lộ trình của tôi" description="Đăng nhập để xem, lưu và tiếp tục các lộ trình riêng." /><PublicState title="Đăng nhập để tiếp tục" description="Lộ trình cá nhân chỉ hiển thị cho tài khoản của bạn." action={<Button asChild><Link href={`/login?returnTo=${encodeURIComponent('/my-roadmaps')}`}>Đăng nhập</Link></Button>} /></PublicPageShell>;

  return <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8">
    <PublicPageHeader title="Lộ trình của tôi" description="Sắp xếp chủ đề theo cách học của bạn. Tiến độ Item dùng chung với roadmap chuẩn." actions={hasHeldDraft ? <Button type="button" disabled><Plus aria-hidden="true" />Xử lý yêu cầu đang chờ</Button> : <Button asChild><Link prefetch={false} href="/my-roadmaps/new"><Plus aria-hidden="true" />Tạo lộ trình</Link></Button>} />
    {hasHeldDraft && <aside id="personal-draft-navigation-status" role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/70 bg-amber-50 p-4 text-sm text-amber-950"><span>{pendingCreate ? 'Một yêu cầu tạo chưa được xác nhận; hãy thử lại cùng yêu cầu trước khi tạo lộ trình khác.' : 'Bạn còn bản nháp hoặc yêu cầu lưu đang chờ ở một lộ trình. Hãy xử lý trước khi mở lộ trình khác.'}</span><Button asChild variant="outline"><Link prefetch={false} href={pendingCreate ? '/my-roadmaps/new' : `/my-roadmaps/${encodeURIComponent(draft.state.planId!)}`}>{pendingCreate ? 'Mở yêu cầu tạo đang chờ' : 'Mở lộ trình đang giữ bản nháp'}</Link></Button></aside>}
    <div className="flex flex-wrap gap-2" aria-label="Lọc lộ trình">
      <Button type="button" variant={status === 'ACTIVE' ? 'default' : 'outline'} aria-pressed={status === 'ACTIVE'} onClick={() => { setStatus('ACTIVE'); setPage(1); }}>Đang học</Button>
      <Button type="button" variant={status === 'ARCHIVED' ? 'default' : 'outline'} aria-pressed={status === 'ARCHIVED'} onClick={() => { setStatus('ARCHIVED'); setPage(1); }}><Archive aria-hidden="true" />Đã lưu trữ</Button>
    </div>
    {loading ? <PublicState variant="loading" title="Đang tải lộ trình" /> : error ? <PublicState variant="error" title="Không tải được lộ trình" description={error} action={<Button onClick={() => void refresh()}>Thử lại</Button>} /> : entries.length === 0 ? <PublicState icon={Route} title={status === 'ACTIVE' ? 'Bắt đầu với lộ trình của riêng bạn' : 'Chưa có lộ trình lưu trữ'} description={status === 'ACTIVE' ? 'Tạo lộ trình trống hoặc chọn một roadmap chuẩn để tùy chỉnh.' : 'Lộ trình đã lưu trữ sẽ xuất hiện ở đây.'} action={status === 'ACTIVE' ? <div className="flex flex-wrap justify-center gap-3"><Button asChild><Link prefetch={false} href="/my-roadmaps/new"><Plus aria-hidden="true" />Tạo lộ trình trống</Link></Button><Button asChild variant="outline"><Link href="/roadmaps">Chọn roadmap chuẩn<ArrowRight aria-hidden="true" /></Link></Button></div> : undefined} /> : <div className="grid gap-4 sm:grid-cols-2">
      {entries.map((entry) => <Card key={entry.id} className="glass-panel">
        <CardContent className="flex h-full flex-col gap-4 p-5">
          <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-bold">{entry.title}</h2><p className="mt-1 text-sm text-muted-foreground">Cập nhật {new Date(entry.updatedAt).toLocaleDateString('vi-VN')}</p></div><Badge variant={entry.status === 'ACTIVE' ? 'secondary' : 'outline'}>{entry.status === 'ACTIVE' ? 'Đang học' : 'Đã lưu trữ'}</Badge></div>
          <div className="mt-auto flex flex-wrap gap-2">{hasHeldDraft && draft.state.planId !== entry.id ? <Button type="button" disabled aria-describedby="personal-draft-navigation-status">Xử lý bản nháp trước</Button> : <Button asChild><Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(entry.id)}`}>{entry.status === 'ACTIVE' ? 'Mở lộ trình' : 'Xem lộ trình'}<ArrowRight aria-hidden="true" /></Link></Button>}{entry.status === 'ACTIVE' ? <Button type="button" variant="outline" disabled={busyId === entry.id} onClick={() => void lifecycle(entry, 'archive')}><Archive aria-hidden="true" />Lưu trữ</Button> : <Button type="button" variant="outline" disabled={busyId === entry.id} onClick={() => void lifecycle(entry, 'restore')}><RotateCcw aria-hidden="true" />Khôi phục</Button>}</div>
        </CardContent>
      </Card>)}
    </div>}
    {!loading && total > 50 && <nav aria-label="Trang lộ trình" className="flex items-center justify-between gap-3"><Button type="button" variant="outline" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Trang trước</Button><p className="text-sm text-muted-foreground">Trang {page} / {Math.ceil(total / 50)}</p><Button type="button" variant="outline" disabled={page >= Math.ceil(total / 50)} onClick={() => setPage((current) => current + 1)}>Trang sau</Button></nav>}
  </PublicPageShell>;
}
