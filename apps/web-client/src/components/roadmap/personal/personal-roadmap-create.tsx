'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Route, Sparkles } from 'lucide-react';
import type { PersonalRoadmapCommandAck, PersonalRoadmapPreview, RoadmapDataset } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { usePersonalActorId } from './personal-draft-provider';
import { usePersonalDraft } from './personal-draft-provider';
import type { PersonalPendingCommand } from './personal-draft-state';
import { newPersonalCommandId, personalApi } from './personal-client';
import { useHydrated } from '@/hooks/use-hydrated';
import { useAppSelector } from '@/lib/redux/hooks';
import { personalSnapshotDirty } from './personal-draft-state';

export function PersonalRoadmapCreate(props: { dataset: RoadmapDataset | null; sourceId?: string }) {
  const actorId = usePersonalActorId();
  return <PersonalRoadmapCreatePage key={actorId ?? 'guest'} actorId={actorId} {...props} />;
}

function PersonalRoadmapCreatePage({ dataset, sourceId, actorId }: { dataset: RoadmapDataset | null; sourceId?: string; actorId: string | null }) {
  const router = useRouter();
  const draft = usePersonalDraft();
  const hydrated = useHydrated();
  const authLoading = useAppSelector((state) => state.auth.isLoading);
  const [preview, setPreview] = useState<PersonalRoadmapPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const pendingCreate = draft.state.actorId === actorId ? draft.state.pendingCreate : null;
  const dirtyDraft = draft.state.actorId === actorId && !!draft.state.planId
    && (draft.state.pending !== null || personalSnapshotDirty(draft.state));
  const anotherPendingCommand = !!draft.state.pending || dirtyDraft;
  const actorRef = useRef(actorId);
  const activeRef = useRef(true);
  const previewGeneration = useRef(0);
  useEffect(() => { activeRef.current = true; actorRef.current = actorId; return () => { activeRef.current = false; }; }, [actorId]);
  useEffect(() => { previewGeneration.current += 1; }, [sourceId]);
  const templates = useMemo(() => dataset?.roadmaps.filter((roadmap) => roadmap.status === 'PREVIEW' || roadmap.status === 'SUPPORTED') ?? [], [dataset]);
  const selectedTemplate = templates.find((item) => item.id === sourceId || item.slug === sourceId);

  async function makePreview() {
    if (!actorId) { setMessage('Đăng nhập để theo dõi roadmap.'); return; }
    if (!selectedTemplate) { setMessage('Chọn một roadmap chuẩn trước khi xem nội dung.'); return; }
    const generation = previewGeneration.current;
    setBusy(true); setMessage(''); setPreview(null);
    const result = await personalApi<PersonalRoadmapPreview>('/api/my-roadmaps/preview', {
      method: 'POST', body: JSON.stringify({ mode: 'CLONE', sourceRoadmapId: selectedTemplate.id }),
    }, actorId);
    if (!activeRef.current || actorRef.current !== actorId) return;
    if (previewGeneration.current !== generation) { setBusy(false); return; }
    if (!result.success || !result.data) setMessage(result.message);
    else {
      setPreview(result.data);
    }
    setBusy(false);
  }

  async function runCreate(command: PersonalPendingCommand) {
    if (!actorId) return;
    const actor = actorId;
    setBusy(true); setMessage('');
    const result = await personalApi<PersonalRoadmapCommandAck>(command.path, { method: command.method, body: JSON.stringify(command.body) }, actor);
    if (!activeRef.current || actorRef.current !== actor) return;
    if (result.success && result.data?.planId) { draft.setPendingCreate(null); router.replace(`/my-roadmaps/${result.data.planId}`); }
    else {
      setMessage(result.message);
      if (result.code >= 400 && result.code < 500) draft.setPendingCreate(null);
    }
    setBusy(false);
  }

  async function confirmCreate() {
    if (!actorId) return;
    if (pendingCreate) { await runCreate(pendingCreate); return; }
    if (anotherPendingCommand) { setMessage('Hãy xử lý yêu cầu đang chờ trong lộ trình trước khi theo dõi roadmap khác.'); return; }
    if (!preview) return;
    const commandId = newPersonalCommandId();
    const create: Record<string, unknown> = { commandId, title: preview.title, mode: 'CLONE', sourceRoadmapId: preview.sourceRoadmapId, sourceFingerprint: preview.sourceFingerprint };
    const command: PersonalPendingCommand = { commandId, method: 'POST', path: '/api/my-roadmaps', body: create };
    draft.setPendingCreate(command);
    await runCreate(command);
  }

  return <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8">
    <PublicPageHeader title="Theo dõi roadmap" description="Chọn roadmap chuẩn để thêm vào danh sách học của bạn. Tiến độ cá nhân được lưu riêng và tiếp tục dùng cùng Item chuẩn." actions={<><Button asChild variant="outline"><Link prefetch={false} href="/my-roadmaps/intelligence"><Sparkles aria-hidden="true" />Tạo từ CV/JD</Link></Button><Button asChild variant="outline"><Link prefetch={false} href="/my-roadmaps"><ArrowLeft aria-hidden="true" />Roadmap đang theo dõi</Link></Button></>} />
    {dirtyDraft && !pendingCreate && <aside id="personal-draft-navigation-status" role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/70 bg-amber-50 p-4 text-sm text-amber-950"><span>Bạn còn thay đổi đang chờ lưu ở một roadmap. Hãy xử lý trước khi theo dõi roadmap khác.</span><Button asChild variant="outline"><Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(draft.state.planId!)}`}>Mở roadmap đang giữ bản nháp</Link></Button></aside>}
    {!hydrated || authLoading ? <PublicState variant="loading" title="Đang kiểm tra phiên đăng nhập" /> : !actorId ? <PublicState variant="error" title="Cần đăng nhập" description="Đăng nhập để theo dõi roadmap và lưu tiến độ cá nhân." action={<Button asChild><Link href={`/login?returnTo=${encodeURIComponent(sourceId ? `/my-roadmaps/new?source=${encodeURIComponent(sourceId)}` : '/my-roadmaps/new')}`}>Đăng nhập</Link></Button>} /> : <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.8fr)]">
      <Card className="glass-panel"><CardContent className="space-y-5 p-5">
        <label className="grid gap-2 text-sm font-medium" htmlFor="personal-template">Roadmap chuẩn<select id="personal-template" disabled={busy || !!pendingCreate || anotherPendingCommand} className="min-h-11 rounded-xl border border-border bg-background px-3" value={selectedTemplate?.id ?? ''} onChange={(event) => { const roadmap = templates.find((item) => item.id === event.target.value); if (roadmap) router.replace(`/my-roadmaps/new?source=${encodeURIComponent(roadmap.id)}`); else router.replace('/my-roadmaps/new'); previewGeneration.current += 1; setBusy(false); setPreview(null); }}><option value="">Chọn roadmap</option>{templates.map((roadmap) => <option key={roadmap.id} value={roadmap.id}>{roadmap.title} · {roadmap.status === 'SUPPORTED' ? 'Được hỗ trợ' : 'Bản xem trước'}</option>)}</select></label>
        <p className="text-sm text-muted-foreground">Roadmap theo trạng thái hiện tại của catalog. Khi theo dõi, hệ thống tạo bản cá nhân từ đúng revision xem trước.</p>
        <Button type="button" variant="outline" disabled={busy || !selectedTemplate || !!pendingCreate || anotherPendingCommand || !dataset} onClick={() => void makePreview()}><Route aria-hidden="true" />Xem nội dung</Button>
        {!dataset && <p role="alert" className="text-sm text-destructive">Không tải được danh mục roadmap. <Button type="button" variant="link" onClick={() => router.refresh()}>Tải lại danh mục</Button></p>}
      </CardContent></Card>
      <Card className="glass-panel"><CardContent className="space-y-4 p-5">
        <h2 className="font-semibold">Trước khi theo dõi</h2>
        {!preview ? <p className="text-sm text-muted-foreground">Chọn roadmap để xem số mục học và các lưu ý trước khi theo dõi.</p> : <>
          <p className="text-sm"><strong>{preview.title}</strong> · {preview.document.placements.length} mục học</p>
          {preview.warnings.map((warning, index) => <p key={`${warning.reason}:${index}`} className="rounded-lg bg-muted p-3 text-sm">{warning.reason}</p>)}
          <Button type="button" disabled={busy || anotherPendingCommand && !pendingCreate} onClick={() => void confirmCreate()}><Check aria-hidden="true" />{pendingCreate ? 'Thử lại cùng yêu cầu đang chờ' : 'Theo dõi roadmap này'}</Button>
        </>}
        {pendingCreate && !preview && <div role="status" className="space-y-2 rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-sm text-amber-950"><p>Một yêu cầu tạo trước chưa được xác nhận. Thử lại cùng yêu cầu để kiểm tra kết quả.</p><Button type="button" disabled={busy} onClick={() => void confirmCreate()}>{busy ? 'Đang thử lại…' : 'Thử lại cùng yêu cầu tạo'}</Button></div>}
        {message && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">{message}</p>}
      </CardContent></Card>
    </div>}
  </PublicPageShell>;
}
