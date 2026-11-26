'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Route } from 'lucide-react';
import type { PersonalRoadmapCommandAck, PersonalRoadmapListEntry, PersonalRoadmapListResult, PersonalRoadmapPreview, RoadmapDataset } from '@lms/types';
import { normalizePersonalRoadmapTitle } from '@lms/types';
import { Button } from '@/components/ui/button';
import { CareerRoadmapAvatar } from '@/components/ai/agent-identities';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { PersonalRoadmapWarnings } from '../learning/personal-learning-summary';
import { SoftSelect } from '@/components/ui/soft-select';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { usePersonalActorId } from './personal-draft-provider';
import { usePersonalDraft } from './personal-draft-provider';
import type { PersonalPendingCommand } from './personal-draft-state';
import { newPersonalCommandId, personalApi } from '../personal-client';
import { classifyPersonalRoadmapFailure, personalRoadmapConflictSuggestion, personalRoadmapCreateErrorMessage, suggestOwnerPersonalRoadmapTitle } from '../personal-roadmap-title-suggestion';
import { buildPersonalFollowLoginHref, readPersonalFollowChoices, sameSourcePersonalRoadmaps, withPersonalFollowChoices } from '../personal-follow';
import { useHydrated } from '@/hooks/use-hydrated';
import { useAppSelector } from '@/lib/redux/hooks';
import { personalSnapshotDirty } from './personal-draft-state';

export function PersonalRoadmapCreate(props: { dataset: RoadmapDataset | null; sourceId?: string; choiceParams?: Record<string, string> }) {
  const actorId = usePersonalActorId();
  return <PersonalRoadmapCreatePage key={actorId ?? 'guest'} actorId={actorId} {...props} />;
}

function PersonalRoadmapCreatePage({ dataset, sourceId, choiceParams = {}, actorId }: { dataset: RoadmapDataset | null; sourceId?: string; choiceParams?: Record<string, string>; actorId: string | null }) {
  const router = useRouter();
  const draft = usePersonalDraft();
  const hydrated = useHydrated();
  const authLoading = useAppSelector((state) => state.auth.isLoading);
  const [preview, setPreview] = useState<PersonalRoadmapPreview | null>(null);
  const [previewChoices, setPreviewChoices] = useState<Record<string, string>>({});
  const [customTitle, setCustomTitle] = useState('');
  const [existingPlans, setExistingPlans] = useState<PersonalRoadmapListEntry[]>([]);
  const [existingPlansLoading, setExistingPlansLoading] = useState(false);
  const [existingPlansMayContinue, setExistingPlansMayContinue] = useState(false);
  const [existingPlansError, setExistingPlansError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [titleConflictSuggestion, setTitleConflictSuggestion] = useState<string | null>(null);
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
  const followChoices = useMemo(() => readPersonalFollowChoices(new URLSearchParams(choiceParams), selectedTemplate?.choiceSets ?? []), [choiceParams, selectedTemplate]);
  const loginHref = buildPersonalFollowLoginHref(sourceId, choiceParams);
  const choiceLabels = selectedTemplate?.choiceSets.flatMap((choice) => {
    const candidate = choice.candidates.find(({ id }) => id === previewChoices[choice.id]);
    const title = candidate?.kind === 'BRANCH' ? selectedTemplate.branches.find(({ id }) => id === candidate.branchId)?.title
      : candidate?.kind === 'ITEM' ? dataset?.items.find(({ id }) => id === candidate.itemId)?.title : undefined;
    return title ? [title] : [];
  }) ?? [];

  useEffect(() => {
    const roadmapId = selectedTemplate?.id;
    const actor = actorId;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setExistingPlans([]); setExistingPlansMayContinue(false); setExistingPlansError('');
      if (!actor || !roadmapId) { setExistingPlansLoading(false); return; }
      setExistingPlansLoading(true);
      const load = async (status: 'ACTIVE' | 'ARCHIVED') => personalApi<PersonalRoadmapListResult>(`/api/my-roadmaps?status=${status}&page=1&pageSize=50`, undefined, actor);
      void Promise.all([load('ACTIVE'), load('ARCHIVED')]).then(([activeResult, archivedResult]) => {
        if (!active || actorRef.current !== actor) return;
        const results = [activeResult, archivedResult];
        const entries = results.flatMap((result) => result.success && result.data ? result.data.entries : []);
        setExistingPlans(sameSourcePersonalRoadmaps(roadmapId, entries));
        setExistingPlansMayContinue(results.some((result) => result.success && result.data && result.data.total > result.data.entries.length));
        if (results.some((result) => !result.success || !result.data)) setExistingPlansError('Chưa tải được đầy đủ các lộ trình hiện có. Bạn có thể mở danh sách để kiểm tra trước khi tạo thêm.');
        setExistingPlansLoading(false);
      }).catch(() => {
        if (!active || actorRef.current !== actor) return;
        setExistingPlansError('Chưa tải được các lộ trình hiện có. Bạn có thể mở danh sách để kiểm tra trước khi tạo thêm.');
        setExistingPlansLoading(false);
      });
    });
    return () => { active = false; };
  }, [actorId, selectedTemplate?.id]);

  async function makePreview() {
    if (!actorId) { setMessage('Đăng nhập để theo dõi roadmap.'); return; }
    if (!selectedTemplate) { setMessage('Chọn một roadmap chuẩn trước khi xem nội dung.'); return; }
    if (followChoices.invalidChoiceIds.length) {
      setMessage('Lựa chọn nhánh đã thay đổi hoặc không còn khả dụng. Mở lại roadmap để chọn nhánh hiện tại rồi thử lại.');
      setPreview(null); setPreviewChoices({});
      return;
    }
    const generation = previewGeneration.current;
    setBusy(true); setMessage(''); setPreview(null);
    setPreviewChoices({});
    const result = await personalApi<PersonalRoadmapPreview>('/api/my-roadmaps/preview', {
      method: 'POST', body: JSON.stringify({ mode: 'CLONE', sourceRoadmapId: selectedTemplate.id, ...withPersonalFollowChoices(followChoices.selectedChoices) }),
    }, actorId);
    if (!activeRef.current || actorRef.current !== actorId) return;
    if (previewGeneration.current !== generation) { setBusy(false); return; }
    if (!result.success || !result.data) setMessage('Không tải được bản xem trước. Hãy thử lại sau.');
    else {
      const data = result.data;
      setPreview(data);
      setPreviewChoices(followChoices.selectedChoices);
      const suggestedTitle = await suggestOwnerPersonalRoadmapTitle(data.title, actorId);
      if (!activeRef.current || actorRef.current !== actorId) return;
      if (previewGeneration.current !== generation) { setBusy(false); return; }
      setCustomTitle(suggestedTitle);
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
      setMessage(personalRoadmapCreateErrorMessage(result));
      setTitleConflictSuggestion(personalRoadmapConflictSuggestion(result));
      const failure = classifyPersonalRoadmapFailure(result);
      if (failure.kind === 'PROPOSAL_STALE' || failure.kind === 'SOURCE_CHANGED') {
        setPreview(null); setPreviewChoices({});
      }
      if (result.code >= 400 && result.code < 500) draft.setPendingCreate(null);
    }
    setBusy(false);
  }

  async function confirmCreate() {
    if (!actorId) return;
    if (pendingCreate) { await runCreate(pendingCreate); return; }
    if (anotherPendingCommand) { setMessage('Hãy xử lý yêu cầu đang chờ trong lộ trình trước khi theo dõi roadmap khác.'); return; }
    if (!preview) return;
    if (preview.mode === 'CLONE' && !preview.proposalId) {
      setMessage('Chưa xác minh được quyền xác nhận bản xem trước. Hãy tải lại để chuẩn bị lại.');
      return;
    }
    setTitleConflictSuggestion(null);
    const finalTitle = customTitle.trim() || preview.title;
    const commandId = newPersonalCommandId();
    const create: Record<string, unknown> = { commandId, title: finalTitle, mode: 'CLONE', sourceRoadmapId: preview.sourceRoadmapId, sourceFingerprint: preview.sourceFingerprint, proposalId: preview.proposalId, ...withPersonalFollowChoices(previewChoices) };
    const command: PersonalPendingCommand = { commandId, method: 'POST', path: '/api/my-roadmaps', body: create };
    draft.setPendingCreate(command);
    await runCreate(command);
  }

  return <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8">
    <PublicPageHeader title="Theo dõi roadmap" description="Chọn roadmap chuẩn để thêm vào danh sách học của bạn. Tiến độ cá nhân được lưu riêng và tiếp tục dùng cùng Item chuẩn." actions={<><Button asChild variant="outline"><Link prefetch={false} href="/my-roadmaps/intelligence"><CareerRoadmapAvatar className="size-5" />Tạo từ CV/JD</Link></Button><Button asChild variant="outline"><Link prefetch={false} href="/my-roadmaps"><ArrowLeft aria-hidden="true" />Roadmap đang theo dõi</Link></Button></>} />
    {dirtyDraft && !pendingCreate && <aside id="personal-draft-navigation-status" role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/70 bg-amber-50 p-4 text-sm text-amber-950"><span>Bạn còn thay đổi đang chờ lưu ở một roadmap. Hãy xử lý trước khi theo dõi roadmap khác.</span><Button asChild variant="outline"><Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(draft.state.planId!)}`}>Mở roadmap đang giữ bản nháp</Link></Button></aside>}
    {!hydrated || authLoading ? <PublicState variant="loading" title="Đang kiểm tra phiên đăng nhập" /> : !actorId ? <PublicState variant="error" title="Cần đăng nhập" description="Đăng nhập để theo dõi roadmap và lưu tiến độ cá nhân." action={<Button asChild><Link href={loginHref}>Đăng nhập</Link></Button>} /> : <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.8fr)]">
      <Card className="glass-panel"><CardContent className="space-y-5 p-5">
        <label className="grid gap-2 text-sm font-medium" htmlFor="personal-template">Roadmap chuẩn<SoftSelect id="personal-template" placeholder="Chọn roadmap" value={selectedTemplate?.id ?? ''} disabled={busy || !!pendingCreate || anotherPendingCommand} onValueChange={(value) => { const roadmap = templates.find((item) => item.id === value); if (roadmap) router.replace(`/my-roadmaps/new?source=${encodeURIComponent(roadmap.id)}`); else router.replace('/my-roadmaps/new'); previewGeneration.current += 1; setBusy(false); setPreview(null); }} options={[{ value: '', label: 'Chọn roadmap' }, ...templates.map((roadmap) => ({ value: roadmap.id, label: `${roadmap.title}${roadmap.status === 'SUPPORTED' ? ' · Được hỗ trợ' : ''}` }))]} /></label>
        <p className="text-sm text-muted-foreground">Roadmap theo trạng thái hiện tại của catalog. Khi theo dõi, hệ thống tạo bản cá nhân từ đúng revision xem trước và các nhánh đã chọn.</p>
        {followChoices.invalidChoiceIds.length > 0 && selectedTemplate && <p role="alert" className="rounded-lg border border-amber-300/70 bg-amber-50 p-3 text-sm text-amber-950">Lựa chọn nhánh đã thay đổi hoặc không còn khả dụng. <Link className="font-semibold underline" href={`/roadmaps/${encodeURIComponent(selectedTemplate.slug)}`}>Mở lại roadmap để chọn nhánh hiện tại.</Link></p>}
        <Button type="button" variant="outline" disabled={busy || existingPlansLoading || !selectedTemplate || followChoices.invalidChoiceIds.length > 0 || !!pendingCreate || anotherPendingCommand || !dataset} onClick={() => void makePreview()}><Route aria-hidden="true" />Xem nội dung</Button>
        {!dataset && <p role="alert" className="text-sm text-destructive">Không tải được danh mục roadmap. <Button type="button" variant="link" onClick={() => router.refresh()}>Tải lại danh mục</Button></p>}
      </CardContent></Card>
      <Card className="glass-panel"><CardContent className="space-y-4 p-5">
        <h2 className="font-semibold">Trước khi theo dõi</h2>
        {selectedTemplate && <section aria-labelledby="personal-existing-source-heading" className="space-y-3 rounded-xl border border-border p-4">
          <div><h3 id="personal-existing-source-heading" className="font-semibold">Lộ trình từ roadmap này</h3><p className="mt-1 text-sm text-muted-foreground">Bạn có thể mở bản đã tạo hoặc tạo thêm một bản cá nhân.</p></div>
          {existingPlansLoading ? <p role="status" className="text-sm text-muted-foreground">Đang kiểm tra lộ trình hiện có…</p> : existingPlans.length > 0 ? <ul className="space-y-2">{existingPlans.map((entry) => <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/60 p-3"><span className="min-w-0"><strong className="block break-words text-sm">{entry.title}</strong><span className="text-xs text-muted-foreground">{entry.status === 'ARCHIVED' ? 'Đã lưu trữ' : 'Đang hoạt động'}</span></span><Button asChild variant="outline" size="sm"><Link prefetch={false} href={`/my-roadmaps/${encodeURIComponent(entry.id)}`}>Mở lộ trình</Link></Button></li>)}</ul> : !existingPlansError && <p className="text-sm text-muted-foreground">{existingPlansMayContinue ? 'Chưa tìm thấy trong 50 lộ trình gần đây.' : 'Chưa có lộ trình cá nhân từ roadmap này.'}</p>}
          {existingPlansMayContinue && <p role="status" className="text-xs text-muted-foreground">Có thêm lộ trình trong tài khoản; danh sách này kiểm tra 50 bản gần đây cho mỗi trạng thái.</p>}
          {existingPlansError && <p role="alert" className="text-xs text-destructive">{existingPlansError} <Link className="font-semibold underline" href="/my-roadmaps">Mở danh sách lộ trình</Link></p>}
        </section>}
        {!preview ? <p className="text-sm text-muted-foreground">Chọn roadmap để xem số mục học và các lưu ý trước khi theo dõi.</p> : <>
          <p className="text-sm"><strong>{preview.title}</strong> · {preview.document.placements.length} mục học</p>
          {choiceLabels.length > 0 && <p className="text-sm text-muted-foreground">Nhánh đã chọn: {choiceLabels.join(', ')}</p>}
          <PersonalRoadmapWarnings document={preview.document} warnings={preview.warnings} items={dataset?.items ?? []} />
          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="personal-create-title">Tên lộ trình của bạn</label>
            <Input
              id="personal-create-title"
              value={customTitle}
              maxLength={200}
              disabled={busy || !!pendingCreate || anotherPendingCommand}
              onChange={(e) => { setCustomTitle(e.target.value); setTitleConflictSuggestion(null); }}
              placeholder={preview.title}
            />
            {existingPlans.some((p) => p.status === 'ACTIVE' && normalizePersonalRoadmapTitle(p.title) === normalizePersonalRoadmapTitle(customTitle)) && (
              <div className="flex items-center justify-between text-xs text-amber-800 bg-amber-50 rounded-lg p-2 border border-amber-200">
                <span>Tên này trùng với lộ trình bạn đang học.</span>
                <button
                  type="button"
                  className="font-semibold underline hover:text-amber-950 ml-2"
                  onClick={() => { if (actorId) void suggestOwnerPersonalRoadmapTitle(preview.title, actorId).then(setCustomTitle); }}
                >
                  Dùng tên gợi ý
                </button>
              </div>
            )}
          </div>
          <Button type="button" disabled={busy || anotherPendingCommand && !pendingCreate} onClick={() => setConfirmOpen(true)}><Check aria-hidden="true" />{pendingCreate ? 'Thử lại cùng yêu cầu đang chờ' : existingPlans.length > 0 ? 'Tạo thêm một bản cá nhân' : 'Theo dõi roadmap này'}</Button>
        </>}
        {pendingCreate && !preview && <div role="status" className="space-y-2 rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-sm text-amber-950"><p>Một yêu cầu tạo trước chưa được xác nhận. Thử lại cùng yêu cầu để kiểm tra kết quả.</p><Button type="button" disabled={busy} onClick={() => setConfirmOpen(true)}>{busy ? 'Đang thử lại…' : 'Thử lại cùng yêu cầu tạo'}</Button></div>}
        {message && (
          <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm space-y-2">
            <p>{message}</p>
            {titleConflictSuggestion && <Button type="button" size="sm" variant="outline" onClick={() => { setCustomTitle(titleConflictSuggestion); setMessage(''); setTitleConflictSuggestion(null); }}>Dùng tên gợi ý: {titleConflictSuggestion}</Button>}
          </div>
        )}
      </CardContent></Card>
    </div>}
    <ConfirmDialog isOpen={confirmOpen} onClose={() => setConfirmOpen(false)}
      title={pendingCreate ? 'Kiểm tra yêu cầu đang chờ?' : 'Thêm vào Lộ trình của tôi?'}
      message={pendingCreate ? 'NexEdu sẽ gửi lại đúng yêu cầu trước để kiểm tra kết quả và tránh tạo trùng.'
        : `NexEdu sẽ tạo bản cá nhân “${customTitle.trim() || preview?.title || 'Lộ trình mới'}” để bạn theo dõi và chỉnh sửa.`}
      confirmLabel={pendingCreate ? 'Gửi lại yêu cầu' : 'Xác nhận theo dõi'} onConfirm={confirmCreate} />
  </PublicPageShell>;
}
