'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Route } from 'lucide-react';
import type { PersonalRoadmapCommandAck, PersonalRoadmapLegacySource, PersonalRoadmapPreview, RoadmapDataset } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { usePersonalActorId } from './personal-draft-provider';
import { usePersonalDraft } from './personal-draft-provider';
import type { PersonalPendingCommand } from './personal-draft-state';
import { newPersonalCommandId, personalApi } from './personal-client';

export function PersonalRoadmapCreate(props: { dataset: RoadmapDataset | null; sourceId?: string }) {
  const actorId = usePersonalActorId();
  return <PersonalRoadmapCreatePage key={actorId ?? 'guest'} actorId={actorId} {...props} />;
}

function PersonalRoadmapCreatePage({ dataset, sourceId, actorId }: { dataset: RoadmapDataset | null; sourceId?: string; actorId: string | null }) {
  const router = useRouter();
  const draft = usePersonalDraft();
  const [mode, setMode] = useState<'BLANK' | 'CLONE' | 'LEGACY'>(sourceId ? 'CLONE' : 'BLANK');
  const [title, setTitle] = useState('');
  const [preview, setPreview] = useState<PersonalRoadmapPreview | null>(null);
  const [legacySources, setLegacySources] = useState<PersonalRoadmapLegacySource[]>([]);
  const [legacySource, setLegacySource] = useState<PersonalRoadmapLegacySource | null>(null);
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [includeHistoricalLinks, setIncludeHistoricalLinks] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const pendingCreate = draft.state.actorId === actorId ? draft.state.pendingCreate : null;
  const anotherPendingCommand = !!draft.state.pending;
  const actorRef = useRef(actorId);
  const activeRef = useRef(true);
  const previewGeneration = useRef(0);
  useEffect(() => { activeRef.current = true; actorRef.current = actorId; return () => { activeRef.current = false; }; }, [actorId]);
  useEffect(() => { previewGeneration.current += 1; }, [mode, sourceId, legacySource?.id]);
  const templates = useMemo(() => dataset?.roadmaps.filter((roadmap) => roadmap.status === 'PREVIEW' || roadmap.status === 'SUPPORTED') ?? [], [dataset]);
  const items = dataset?.items ?? [];
  const selectedTemplate = templates.find((item) => item.id === sourceId || item.slug === sourceId);
  const effectiveTitle = title || (selectedTemplate ? `${selectedTemplate.title} của tôi` : '');

  useEffect(() => {
    if (mode !== 'LEGACY' || !actorId) return;
    let active = true;
    void personalApi<PersonalRoadmapLegacySource[]>('/api/my-roadmaps/legacy-sources', undefined, actorId).then((result) => {
      if (!active || actorRef.current !== actorId) return;
      if (result.success && result.data) setLegacySources(result.data);
      else setMessage(result.message);
    });
    return () => { active = false; };
  }, [actorId, mode]);

  async function makePreview() {
    if (!actorId) { setMessage('Đăng nhập để tạo lộ trình cá nhân.'); return; }
    const generation = previewGeneration.current;
    setBusy(true); setMessage(''); setPreview(null);
    const selected = selectedTemplate;
    const result = await personalApi<PersonalRoadmapPreview>('/api/my-roadmaps/preview', {
      method: 'POST', body: JSON.stringify(mode === 'BLANK' ? { mode } : mode === 'CLONE' ? { mode, sourceRoadmapId: selected?.id ?? sourceId } : { mode, source: legacySource ? { kind: legacySource.kind, id: legacySource.id } : { kind: 'KNOWLEDGE_PATH', id: '' } }),
    }, actorId);
    if (!activeRef.current || actorRef.current !== actorId) return;
    if (previewGeneration.current !== generation) { setBusy(false); return; }
    if (!result.success || !result.data) setMessage(result.message);
    else {
      setPreview(result.data);
      setTitle((current) => current.trim() || result.data!.title);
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
    if (anotherPendingCommand) { setMessage('Hãy xử lý yêu cầu đang chờ trong lộ trình trước khi tạo một lộ trình khác.'); return; }
    if (pendingCreate) { await runCreate(pendingCreate); return; }
    if (!preview) return;
    const commandId = newPersonalCommandId();
    const create: Record<string, unknown> = { commandId, title: effectiveTitle.trim(), mode };
    if (mode === 'CLONE') { create.sourceRoadmapId = preview.sourceRoadmapId; create.sourceFingerprint = preview.sourceFingerprint; }
    if (mode === 'LEGACY' && legacySource && preview.sourceFingerprint) {
      create.legacy = { source: { kind: legacySource.kind, id: legacySource.id }, mappings: Object.entries(mappings).filter(([, canonicalItemId]) => canonicalItemId).map(([legacyRefKey, canonicalItemId]) => ({ legacyRefKey, canonicalItemId })), includeHistoricalLinks };
      create.sourceFingerprint = preview.sourceFingerprint;
    }
    const command: PersonalPendingCommand = { commandId, method: 'POST', path: '/api/my-roadmaps', body: create };
    draft.setPendingCreate(command);
    await runCreate(command);
  }

  return <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8">
    <PublicPageHeader title="Tạo lộ trình cá nhân" description="Bản xem trước chưa lưu dữ liệu. Bạn xác nhận thì lộ trình mới được tạo riêng cho tài khoản này." actions={<Button asChild variant="outline"><Link prefetch={false} href="/my-roadmaps"><ArrowLeft aria-hidden="true" />Lộ trình của tôi</Link></Button>} />
    {!actorId ? <PublicState variant="error" title="Cần đăng nhập" description="Đăng nhập để tạo và lưu lộ trình riêng." action={<Button asChild><Link href={`/login?returnTo=${encodeURIComponent('/my-roadmaps/new')}`}>Đăng nhập</Link></Button>} /> : <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.8fr)]">
      <Card className="glass-panel"><CardContent className="space-y-5 p-5">
        <fieldset className="space-y-3"><legend className="text-sm font-semibold">Cách bắt đầu</legend>
          {(['BLANK', 'CLONE', 'LEGACY'] as const).map((value) => <label key={value} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-border p-3"><input type="radio" name="mode" value={value} checked={mode === value} disabled={busy || !!pendingCreate || anotherPendingCommand} onChange={() => { previewGeneration.current += 1; setBusy(false); setMode(value); setPreview(null); setMappings({}); setIncludeHistoricalLinks([]); setLegacySource(null); }} /><span className="font-medium">{value === 'BLANK' ? 'Tạo lộ trình trống' : value === 'CLONE' ? 'Tùy chỉnh roadmap chuẩn' : 'Chuyển lộ trình cũ tự nguyện'}</span></label>)}
        </fieldset>
        {mode === 'CLONE' && <label className="grid gap-2 text-sm font-medium" htmlFor="personal-template">Roadmap chuẩn<select id="personal-template" disabled={busy || !!pendingCreate || anotherPendingCommand} className="min-h-11 rounded-xl border border-border bg-background px-3" value={sourceId ?? ''} onChange={(event) => { const roadmap = templates.find((item) => item.id === event.target.value); if (roadmap) router.replace(`/my-roadmaps/new?source=${encodeURIComponent(roadmap.id)}`); else router.replace('/my-roadmaps/new'); previewGeneration.current += 1; setBusy(false); setPreview(null); setMappings({}); setIncludeHistoricalLinks([]); }}><option value="">Chọn roadmap</option>{templates.map((roadmap) => <option key={roadmap.id} value={roadmap.id}>{roadmap.title} · {roadmap.status === 'SUPPORTED' ? 'Được hỗ trợ' : 'Bản xem trước'}</option>)}</select></label>}
        {mode === 'LEGACY' && <label className="grid gap-2 text-sm font-medium" htmlFor="legacy-source">Nguồn lộ trình cũ<select id="legacy-source" disabled={busy || !!pendingCreate || anotherPendingCommand} className="min-h-11 rounded-xl border border-border bg-background px-3" value={legacySource?.id ?? ''} onChange={(event) => { const selected = legacySources.find((item) => item.id === event.target.value); previewGeneration.current += 1; setBusy(false); setLegacySource(selected ?? null); setPreview(null); setMappings({}); setIncludeHistoricalLinks([]); }}><option value="">Chọn nguồn thuộc tài khoản của bạn</option>{legacySources.map((source) => <option key={`${source.kind}:${source.id}`} value={source.id}>{source.title} · {source.kind === 'KNOWLEDGE_PATH' ? 'Knowledge Path' : 'Goal plan'}</option>)}</select></label>}
        <label className="grid gap-2 text-sm font-medium" htmlFor="personal-title">Tên lộ trình<Input id="personal-title" disabled={busy || !!pendingCreate || anotherPendingCommand} value={effectiveTitle} onChange={(event) => setTitle(event.target.value)} maxLength={200} /></label>
        <Button type="button" variant="outline" disabled={busy || mode === 'CLONE' && !sourceId || mode === 'LEGACY' && !legacySource} onClick={() => void makePreview()}><Route aria-hidden="true" />Xem trước</Button>
      </CardContent></Card>
      <Card className="glass-panel"><CardContent className="space-y-4 p-5">
        <h2 className="font-semibold">Trước khi tạo</h2>
        {!preview ? <p className="text-sm text-muted-foreground">Chọn một cách bắt đầu để xem nội dung sẽ được lưu.</p> : <>
          <p className="text-sm"><strong>{preview.title}</strong> · {preview.document.placements.length} vị trí học</p>
          {preview.warnings.map((warning, index) => <p key={`${warning.reason}:${index}`} className="rounded-lg bg-muted p-3 text-sm">{warning.reason}</p>)}
          {mode === 'LEGACY' && <div className="space-y-4 border-t border-border pt-4"><h3 className="font-semibold">Đối chiếu rõ từng mục</h3><p className="text-sm text-muted-foreground">Mục chưa ánh xạ sẽ không được đoán theo tên. Ghi chú và nguồn lịch sử không đổi.</p>{(preview.unmapped ?? []).map((row) => <div key={row.legacyRefKey} className="space-y-2 rounded-xl border border-border p-3"><p className="text-sm font-medium">{row.title}</p><label className="grid gap-1 text-sm" htmlFor={`map-${row.legacyRefKey}`}>Ánh xạ Item chuẩn<select id={`map-${row.legacyRefKey}`} disabled={busy || !!pendingCreate || anotherPendingCommand} className="min-h-11 rounded-lg border border-border bg-background px-2" value={mappings[row.legacyRefKey] ?? ''} onChange={(event) => setMappings((current) => ({ ...current, [row.legacyRefKey]: event.target.value }))}><option value="">Không ánh xạ</option>{items.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>{row.legacyPath && <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={includeHistoricalLinks.includes(row.legacyRefKey)} onChange={(event) => setIncludeHistoricalLinks((current) => event.target.checked ? [...current, row.legacyRefKey] : current.filter((key) => key !== row.legacyRefKey))} />Giữ liên kết lịch sử {row.legacyPath}</label>}</div>)}</div>}
          <Button type="button" disabled={busy || anotherPendingCommand || !effectiveTitle.trim() || mode === 'LEGACY' && !preview.sourceFingerprint} onClick={() => void confirmCreate()}><Check aria-hidden="true" />{pendingCreate ? 'Thử lại cùng yêu cầu tạo' : 'Xác nhận tạo riêng tư'}</Button>
        </>}
        {pendingCreate && !preview && <div role="status" className="space-y-2 rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-sm text-amber-950"><p>Một yêu cầu tạo trước chưa được xác nhận. Thử lại cùng yêu cầu để kiểm tra kết quả.</p><Button type="button" disabled={busy} onClick={() => void confirmCreate()}>{busy ? 'Đang thử lại…' : 'Thử lại cùng yêu cầu tạo'}</Button></div>}
        {message && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">{message}</p>}
      </CardContent></Card>
    </div>}
  </PublicPageShell>;
}
