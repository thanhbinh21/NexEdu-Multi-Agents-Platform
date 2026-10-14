'use client';

import { useEffect, useRef, useState } from 'react';
import type { PersonalProgressView, PersonalRoadmapCommandAck, PersonalRoadmapProgressInput, RoadmapProgressStatus } from '@lms/types';
import { Button } from '@/components/ui/button';
import { personalApi, newPersonalCommandId } from './personal-client';
import { usePersonalActorId } from './personal-draft-provider';

const statuses: RoadmapProgressStatus[] = ['NOT_STARTED', 'LEARNING', 'REVIEWED', 'COMPLETED'];

export function PersonalProgressControls({ planId, planRevision, progress, placementId, archived, onSaved }: { planId: string; planRevision: number; progress: PersonalProgressView; placementId: string; archived: boolean; onSaved: () => Promise<boolean> }) {
  const actorId = usePersonalActorId();
  return <PersonalProgressControlsForm key={`${actorId ?? 'guest'}:${planId}:${placementId}`} planId={planId} planRevision={planRevision} progress={progress} placementId={placementId} archived={archived} onSaved={onSaved} />;
}

function PersonalProgressControlsForm({ planId, planRevision, progress, placementId, archived, onSaved }: { planId: string; planRevision: number; progress: PersonalProgressView; placementId: string; archived: boolean; onSaved: () => Promise<boolean> }) {
  const actorId = usePersonalActorId();
  const actorRef = useRef(actorId);
  const activeRef = useRef(true);
  useEffect(() => { activeRef.current = true; actorRef.current = actorId; return () => { activeRef.current = false; }; }, [actorId]);
  const status = progress.statuses?.[placementId] ?? 'NOT_STARTED';
  const [nextStatus, setNextStatus] = useState<RoadmapProgressStatus>(status);
  const [note, setNote] = useState(progress.notes?.[placementId] ?? '');
  const [skipped, setSkipped] = useState(progress.skippedPlacementIds.includes(placementId));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [needsProgressRefresh, setNeedsProgressRefresh] = useState(false);
  const [pending, setPending] = useState<{ commandId: string; body: PersonalRoadmapProgressInput } | null>(null);

  async function save() {
    if (needsProgressRefresh) { setMessage('Tải trạng thái tiến độ mới nhất trước khi gửi bản sửa đang giữ.'); return; }
    const actor = actorId;
    if (!actor) { setMessage('Đăng nhập lại để lưu tiến độ.'); return; }
    const command = pending ?? (() => {
      const commandId = newPersonalCommandId();
      return { commandId, body: {
        commandId, expectedPlanRevision: planRevision, expectedProgressRevision: progress.progressRevision,
        cursorPlacementId: placementId,
        ...(nextStatus !== status ? { statusChange: { placementId, status: nextStatus } } : {}),
        ...(note !== (progress.notes?.[placementId] ?? '') || skipped !== progress.skippedPlacementIds.includes(placementId) ? { placementContext: { placementId, note, skipped } } : {}),
      } };
    })();
    setPending(command);
    setBusy(true); setMessage('');
    const result = await personalApi<PersonalRoadmapCommandAck>(`/api/my-roadmaps/${planId}/progress`, { method: 'PUT', body: JSON.stringify(command.body) }, actor);
    if (!activeRef.current || actorRef.current !== actor) return;
    if (result.success) {
      setPending(null);
      const refreshed = await onSaved();
      if (!activeRef.current || actorRef.current !== actor) return;
      setBusy(false);
      setNeedsProgressRefresh(!refreshed);
      setMessage(refreshed ? '' : 'Đã lưu tiến độ nhưng chưa tải được revision mới. Bản sửa được giữ; tải trạng thái trước lần cập nhật tiếp theo.');
    }
    else if (result.code === 409) {
      setPending(null);
      const refreshed = await onSaved();
      if (!activeRef.current || actorRef.current !== actor) return;
      setBusy(false);
      setNeedsProgressRefresh(!refreshed);
      setMessage(refreshed
        ? 'Tiến độ đã đổi ở nơi khác. Bản sửa của bạn vẫn được giữ; kiểm tra trạng thái mới rồi lưu lại để áp dụng.'
        : 'Tiến độ đã đổi ở nơi khác nhưng chưa tải được phiên bản mới. Bản sửa của bạn vẫn được giữ; thử tải lại trạng thái trước khi lưu.');
    } else {
      setBusy(false);
      if (result.code >= 400 && result.code < 500) setPending(null);
      setMessage(result.message);
    }
  }

  return <section aria-labelledby="personal-progress-heading" className="space-y-4 rounded-2xl border border-border bg-card/60 p-4">
    <div><h2 id="personal-progress-heading" className="font-semibold">Tiến độ của bạn</h2><p className="mt-1 text-sm text-muted-foreground">Trạng thái Item chuẩn dùng chung ở mọi roadmap. Bỏ qua và ghi chú chỉ thuộc lộ trình này. Đây là tự báo cáo, không phải đánh giá năng lực.</p></div>
    <label className="grid gap-1 text-sm font-medium" htmlFor="personal-progress-status">Trạng thái<select aria-label="Trạng thái" id="personal-progress-status" disabled={pending !== null || busy} className="min-h-11 rounded-xl border border-border bg-background px-3" value={nextStatus} onChange={(event) => setNextStatus(event.target.value as RoadmapProgressStatus)}>{statuses.map((value) => <option key={value} value={value}>{value === 'NOT_STARTED' ? 'Chưa bắt đầu' : value === 'LEARNING' ? 'Đang học' : value === 'REVIEWED' ? 'Đã ôn tập' : 'Hoàn thành'}</option>)}</select></label>
    <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" disabled={pending !== null || busy} checked={skipped} onChange={(event) => setSkipped(event.target.checked)} />Bỏ qua trong lộ trình này</label>
    <label className="grid gap-1 text-sm font-medium" htmlFor="personal-placement-note">Ghi chú riêng cho vị trí<textarea id="personal-placement-note" disabled={pending !== null || busy} className="min-h-20 rounded-xl border border-border bg-background p-3" value={note} onChange={(event) => setNote(event.target.value)} maxLength={5000} /></label>
    <Button type="button" onClick={() => void save()} disabled={busy || archived || needsProgressRefresh}>{busy ? 'Đang lưu…' : 'Lưu tiến độ'}</Button>
    {needsProgressRefresh && <Button type="button" variant="outline" disabled={busy} onClick={async () => { setBusy(true); const refreshed = await onSaved(); setBusy(false); setNeedsProgressRefresh(!refreshed); setMessage(refreshed ? 'Đã tải trạng thái mới. Bản sửa của bạn vẫn được giữ; kiểm tra rồi lưu lại để áp dụng.' : 'Chưa tải được trạng thái mới. Bản sửa của bạn vẫn được giữ; thử tải lại.'); }}>Tải tiến độ mới nhất</Button>}
    {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
  </section>;
}
