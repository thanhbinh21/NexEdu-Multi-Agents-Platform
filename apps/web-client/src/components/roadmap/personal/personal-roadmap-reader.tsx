'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import type { PersonalProgressView, PersonalRoadmapItemView, PersonalRoadmapView } from '@lms/types';
import { Button } from '@/components/ui/button';
import { PublicPageHeader, PublicPageShell, PublicState } from '@/components/shared/public-page';
import { RoadmapItemContent } from '@/components/roadmap/roadmap-item-content';
import { PersonalProgressControls } from './personal-progress-controls';
import { personalApi } from './personal-client';
import { usePersonalActorId, usePersonalDraft } from './personal-draft-provider';

export function PersonalRoadmapReader({ planId, placementId }: { planId: string; placementId: string }) {
  const actorId = usePersonalActorId();
  return <PersonalRoadmapReaderPage key={`${actorId ?? 'guest'}:${planId}:${placementId}`} planId={planId} placementId={placementId} />;
}

function PersonalRoadmapReaderPage({ planId, placementId }: { planId: string; placementId: string }) {
  const actorId = usePersonalActorId();
  const loadDraft = usePersonalDraft().load;
  const actorRef = useRef(actorId);
  const activeRef = useRef(true);
  const loadedRef = useRef(false);
  useEffect(() => { activeRef.current = true; actorRef.current = actorId; return () => { activeRef.current = false; }; }, [actorId]);
  const [plan, setPlan] = useState<PersonalRoadmapView | null>(null);
  const [itemView, setItemView] = useState<PersonalRoadmapItemView | null>(null);
  const [progress, setProgress] = useState<PersonalProgressView | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async (preserveLoadedContent = false) => {
    if (!actorId) { setError('Đăng nhập để mở mục trong lộ trình riêng.'); setLoading(false); return false; }
    const alreadyLoaded = loadedRef.current;
    setError('');
    if (!alreadyLoaded) setLoading(true);
    const [planResult, itemResult, progressResult] = await Promise.all([
      personalApi<PersonalRoadmapView>(`/api/my-roadmaps/${encodeURIComponent(planId)}`, undefined, actorId),
      personalApi<PersonalRoadmapItemView>(`/api/my-roadmaps/${encodeURIComponent(planId)}/items/${encodeURIComponent(placementId)}`, undefined, actorId),
      personalApi<PersonalProgressView>(`/api/my-roadmaps/${encodeURIComponent(planId)}/progress`, undefined, actorId),
    ]);
    if (!activeRef.current || actorRef.current !== actorId) return false;
    const failure = [planResult, itemResult, progressResult].find((result) => !result.success || !result.data);
    if (failure) { if (!preserveLoadedContent || !alreadyLoaded) setError(failure.message); setLoading(false); return false; }
    setPlan(planResult.data!); loadDraft(planResult.data!);
    setItemView(itemResult.data!);
    setProgress(progressResult.data!);
    loadedRef.current = true;
    setError('');
    setLoading(false);
    return true;
  }, [actorId, loadDraft, planId, placementId]);
  useEffect(() => { const timer = window.setTimeout(() => void refresh(), 0); return () => window.clearTimeout(timer); }, [refresh]);

  if (loading) return <PublicPageShell mainClassName="py-6"><PublicState variant="loading" title="Đang mở mục học" /></PublicPageShell>;
  if (!plan || !itemView || !progress) return <PublicPageShell mainClassName="py-6"><PublicState variant="error" title="Không mở được mục học" description={error || 'Mục không khả dụng.'} action={<Button onClick={() => void refresh()}>Thử lại</Button>} /></PublicPageShell>;
  const placement = plan.document.placements.find((item) => item.id === placementId);
  const privateItem = itemView.kind === 'PRIVATE' ? itemView.item : null;
  const title = itemView.kind === 'CANONICAL' ? itemView.view.item.title : privateItem?.title ?? placement?.context ?? 'Chủ đề không khả dụng';
  const personalNote = progress.notes?.[placementId] ?? '';
  return <PublicPageShell mainClassName="flex flex-col gap-6 py-5 md:py-8">
    <PublicPageHeader title={title} description={itemView.kind === 'PRIVATE' ? 'Mục riêng tư chỉ hiển thị trong lộ trình này.' : 'Nội dung chuẩn được giữ nguyên. Tiến độ học dùng chung với các roadmap khác.'} actions={<Button asChild variant="outline"><Link prefetch={false} href={`/my-roadmaps/${planId}`}><ArrowLeft aria-hidden="true" />Về lộ trình</Link></Button>} />
    {error && <p role="status" className="rounded-lg border border-amber-300/70 bg-amber-50 p-3 text-sm text-amber-950">Chưa tải được trạng thái mới nhất. Bản sửa đang nhập vẫn được giữ. <Button type="button" variant="outline" size="sm" onClick={() => void refresh(true)}>Thử tải lại</Button></p>}
    {itemView.kind === 'CANONICAL' ? <RoadmapItemContent view={itemView.view} /> : itemView.kind === 'PRIVATE' ? <article className="space-y-5 rounded-2xl border border-border bg-card p-5"><p className="whitespace-pre-wrap break-words leading-7">{privateItem?.description || 'Chưa có mô tả.'}</p>{privateItem?.link?.kind === 'EXTERNAL' && <a href={privateItem.link.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 font-medium text-primary underline"><ExternalLink aria-hidden="true" />Mở liên kết riêng</a>}{privateItem?.link?.kind === 'HISTORICAL' && <Link href={privateItem.link.path} className="inline-flex min-h-11 items-center gap-2 font-medium text-primary underline">Liên kết lịch sử: {privateItem.link.path}</Link>}</article> : <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">Chủ đề này hiện không còn trong catalog. ID và tiến độ lịch sử được giữ lại. Bạn có thể bỏ mục hoặc chọn một chủ đề khác.</div>}
    {personalNote && <aside className="rounded-xl border border-border p-4"><h2 className="font-semibold">Ghi chú riêng</h2><p className="mt-2 whitespace-pre-wrap break-words text-sm">{personalNote}</p></aside>}
    {placement && <PersonalProgressControls planId={plan.id} planRevision={plan.revision} progress={progress} placementId={placementId} archived={plan.status === 'ARCHIVED'} onSaved={() => refresh(true)} />}
  </PublicPageShell>;
}
