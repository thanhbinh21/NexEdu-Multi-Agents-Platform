'use client';

import { useEffect, useRef, useState } from 'react';
import type { PersonalProgressView, PersonalRoadmapCommandAck, PersonalRoadmapProgressInput, RoadmapProgressStatus } from '@lms/types';
import { Button } from '@/components/ui/button';
import { personalApi, newPersonalCommandId } from './personal-client';
import { usePersonalActorId } from './personal-draft-provider';
import { learningStatusLabels } from './personal-learning';

const statuses: RoadmapProgressStatus[] = ['NOT_STARTED', 'LEARNING', 'REVIEWED', 'COMPLETED'];

export interface PersonalProgressFormValues {
  status: RoadmapProgressStatus;
  note: string;
  skipped: boolean;
}

export type PersonalProgressFormField = keyof PersonalProgressFormValues;

export function mergePersonalProgressForm(
  local: PersonalProgressFormValues,
  baseline: PersonalProgressFormValues,
  remote: PersonalProgressFormValues,
): { values: PersonalProgressFormValues; dirty: boolean; conflicts: PersonalProgressFormField[] } {
  const fields: PersonalProgressFormField[] = ['status', 'note', 'skipped'];
  const values: PersonalProgressFormValues = {
    status: local.status === baseline.status ? remote.status : local.status,
    note: local.note === baseline.note ? remote.note : local.note,
    skipped: local.skipped === baseline.skipped ? remote.skipped : local.skipped,
  };
  const conflicts = fields.filter((field) => local[field] !== baseline[field] && remote[field] !== baseline[field] && local[field] !== remote[field]);
  return { values, dirty: fields.some((field) => values[field] !== remote[field]), conflicts };
}

export function buildPersonalProgressChanges(
  values: PersonalProgressFormValues,
  remote: PersonalProgressFormValues,
  placementId: string,
): Pick<PersonalRoadmapProgressInput, 'statusChange' | 'placementContext'> {
  return {
    ...(values.status !== remote.status ? { statusChange: { placementId, status: values.status } } : {}),
    ...(values.note !== remote.note || values.skipped !== remote.skipped ? { placementContext: { placementId, note: values.note, skipped: values.skipped } } : {}),
  };
}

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
  const remoteFormValues = {
    status,
    note: progress.notes?.[placementId] ?? '',
    skipped: progress.skippedPlacementIds.includes(placementId),
  };
  const [nextStatus, setNextStatus] = useState<RoadmapProgressStatus>(remoteFormValues.status);
  const [note, setNote] = useState(remoteFormValues.note);
  const [skipped, setSkipped] = useState(remoteFormValues.skipped);
  const formBaseline = useRef(remoteFormValues);
  const localFormValues = useRef(remoteFormValues);
  localFormValues.current = { status: nextStatus, note, skipped };
  const [conflicts, setConflicts] = useState<PersonalProgressFormField[]>([]);
  const [conflictLatest, setConflictLatest] = useState(remoteFormValues);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [needsProgressRefresh, setNeedsProgressRefresh] = useState(false);
  const [pending, setPending] = useState<{ commandId: string; body: PersonalRoadmapProgressInput } | null>(null);

  useEffect(() => {
    const merged = mergePersonalProgressForm(localFormValues.current, formBaseline.current, remoteFormValues);
    formBaseline.current = remoteFormValues;
    setConflictLatest(remoteFormValues);
    if (merged.conflicts.length) setConflicts((current) => [...new Set([...current, ...merged.conflicts])]);
    setNextStatus(merged.values.status);
    setNote(merged.values.note);
    setSkipped(merged.values.skipped);
  }, [remoteFormValues.status, remoteFormValues.note, remoteFormValues.skipped]);

  async function save() {
    if (needsProgressRefresh) { setMessage('Tải trạng thái tiến độ mới nhất trước khi gửi bản sửa đang giữ.'); return; }
    const merged = mergePersonalProgressForm({ status: nextStatus, note, skipped }, formBaseline.current, remoteFormValues);
    if (!pending && (conflicts.length || merged.conflicts.length)) {
      setConflicts((current) => [...new Set([...current, ...merged.conflicts])]);
      setConflictLatest(remoteFormValues);
      return;
    }
    const actor = actorId;
    if (!actor) { setMessage('Đăng nhập lại để lưu tiến độ.'); return; }
    const command = pending ?? (() => {
      const commandId = newPersonalCommandId();
      return { commandId, body: {
        commandId, expectedPlanRevision: planRevision, expectedProgressRevision: progress.progressRevision,
        cursorPlacementId: placementId,
        ...buildPersonalProgressChanges(merged.values, remoteFormValues, placementId),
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

  const conflictLabels: Record<PersonalProgressFormField, string> = { status: 'trạng thái', note: 'ghi chú', skipped: 'lựa chọn bỏ qua' };
  function useLatestConflictingValues() {
    if (conflicts.includes('status')) setNextStatus(conflictLatest.status);
    if (conflicts.includes('note')) setNote(conflictLatest.note);
    if (conflicts.includes('skipped')) setSkipped(conflictLatest.skipped);
    setConflicts([]); setMessage('');
  }

  return <section aria-labelledby="personal-progress-heading" className="space-y-4 rounded-2xl border border-border bg-card/60 p-4">
    <div><h2 id="personal-progress-heading" className="font-semibold">Tiến độ của bạn</h2><p className="mt-1 text-sm text-muted-foreground">Trạng thái Item chuẩn dùng chung ở mọi roadmap. Bỏ qua và ghi chú chỉ thuộc lộ trình này. Đây là tự báo cáo, không phải đánh giá năng lực.</p></div>
    <label className="grid gap-1 text-sm font-medium" htmlFor="personal-progress-status">Trạng thái<select aria-label="Trạng thái" id="personal-progress-status" disabled={pending !== null || busy} className="min-h-11 rounded-xl border border-border bg-background px-3" value={nextStatus} onChange={(event) => setNextStatus(event.target.value as RoadmapProgressStatus)}>{statuses.map((value) => <option key={value} value={value}>{learningStatusLabels[value]}</option>)}</select></label>
    <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" disabled={pending !== null || busy} checked={skipped} onChange={(event) => setSkipped(event.target.checked)} />Bỏ qua trong lộ trình này</label>
    <label className="grid gap-1 text-sm font-medium" htmlFor="personal-placement-note">Ghi chú riêng cho vị trí<textarea id="personal-placement-note" disabled={pending !== null || busy} className="min-h-20 rounded-xl border border-border bg-background p-3" value={note} onChange={(event) => setNote(event.target.value)} maxLength={5000} /></label>
    {conflicts.length > 0 && <div role="alert" className="space-y-2 rounded-lg border border-amber-300/70 bg-amber-50 p-3 text-sm text-amber-950"><p>{conflicts.map((field) => conflictLabels[field]).join(', ')} đã thay đổi ở nơi khác. Dùng giá trị mới nhất hoặc xác nhận áp dụng lại thay đổi đang giữ.</p><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={busy || pending !== null} onClick={useLatestConflictingValues}>Dùng giá trị mới nhất</Button><Button type="button" variant="outline" disabled={busy || pending !== null} onClick={() => setConflicts([])}>Áp dụng lại thay đổi của tôi</Button></div></div>}
    <Button type="button" onClick={() => void save()} disabled={busy || archived || needsProgressRefresh || conflicts.length > 0 && !pending}>{busy ? 'Đang lưu…' : pending ? 'Thử lại cùng yêu cầu' : 'Lưu tiến độ'}</Button>
    {needsProgressRefresh && <Button type="button" variant="outline" disabled={busy} onClick={async () => { setBusy(true); const refreshed = await onSaved(); setBusy(false); setNeedsProgressRefresh(!refreshed); setMessage(refreshed ? 'Đã tải trạng thái mới. Bản sửa của bạn vẫn được giữ; kiểm tra rồi lưu lại để áp dụng.' : 'Chưa tải được trạng thái mới. Bản sửa của bạn vẫn được giữ; thử tải lại.'); }}>Tải tiến độ mới nhất</Button>}
    {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
  </section>;
}
