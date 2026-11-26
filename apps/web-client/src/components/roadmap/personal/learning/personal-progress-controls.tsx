'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Save,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import type { PersonalProgressView, PersonalRoadmapCommandAck, PersonalRoadmapProgressInput, RoadmapProgressStatus } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { personalApi, newPersonalCommandId } from '../personal-client';
import { usePersonalActorId } from '../editor/personal-draft-provider';
import { learningStatusLabels } from './personal-learning';
import { Select } from '@/components/ui/select';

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
      setMessage('Chưa lưu được tiến độ. Hãy kiểm tra rồi thử lại.');
    }
  }

  const conflictLabels: Record<PersonalProgressFormField, string> = { status: 'trạng thái', note: 'ghi chú', skipped: 'lựa chọn bỏ qua' };
  function useLatestConflictingValues() {
    if (conflicts.includes('status')) setNextStatus(conflictLatest.status);
    if (conflicts.includes('note')) setNote(conflictLatest.note);
    if (conflicts.includes('skipped')) setSkipped(conflictLatest.skipped);
    setConflicts([]); setMessage('');
  }

  return (
    <section
      aria-labelledby="personal-progress-heading"
      className="space-y-4 rounded-2xl border border-white/80 bg-white/80 p-5 shadow-xs backdrop-blur-md md:p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id="personal-progress-heading" className="text-base font-bold tracking-tight text-foreground">
          Vị trí đọc &amp; Ghi chú cá nhân
        </h2>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Lưu trạng thái đọc hoặc ghi chú riêng cho mục này trong lộ trình của bạn.
        </p>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-border/70 bg-card/85 p-4 shadow-2xs">
        <div className="flex w-full flex-col gap-1.5 sm:w-56">
          <label className="text-xs font-bold text-foreground" htmlFor="personal-progress-status">
            Trạng thái
          </label>
          <Select
            aria-label="Trạng thái"
            id="personal-progress-status"
            disabled={pending !== null || busy}
            className="min-h-10 rounded-xl border border-border/80 bg-background px-3 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            value={nextStatus}
            onChange={(event) => setNextStatus(event.target.value as RoadmapProgressStatus)}
          >
            {statuses.map((value) => (
              <option key={value} value={value}>
                {learningStatusLabels[value]}
              </option>
            ))}
          </Select>
        </div>

        <label className="flex min-h-10 cursor-pointer select-none items-center gap-2 rounded-xl px-1 text-xs font-medium text-muted-foreground hover:text-foreground">
          <input
            type="checkbox"
            disabled={pending !== null || busy}
            checked={skipped}
            onChange={(event) => setSkipped(event.target.checked)}
            className="size-4 rounded border-border text-primary focus:ring-primary"
          />
          <span>Bỏ qua trong lộ trình này</span>
        </label>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-bold text-foreground" htmlFor="personal-placement-note">
          Ghi chú cá nhân
        </label>
        <Textarea
          id="personal-placement-note"
          disabled={pending !== null || busy}
          placeholder="Ghi lại kiến thức cốt lõi, thắc mắc cần tra cứu hoặc link bài tập của bạn..."
          className="rounded-xl text-xs resize-none"
          rows={3}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={5000}
        />
        <p className="text-[11px] text-muted-foreground">
          Chỉ tài khoản của bạn đọc được · {note.length}/5000 ký tự
        </p>
      </div>

      {conflicts.length > 0 && (
        <div role="alert" className="space-y-3 rounded-xl border border-amber-300/80 bg-amber-50/90 p-4 text-sm text-amber-950 shadow-2xs">
          <div className="flex items-center gap-2 font-bold text-amber-900">
            <AlertTriangle className="size-4 text-amber-600" aria-hidden="true" />
            <span>Phát hiện thay đổi đồng thời</span>
          </div>
          <p className="text-xs sm:text-sm leading-relaxed">
            {conflicts.map((field) => conflictLabels[field]).join(', ')} đã thay đổi ở nơi khác. Dùng giá trị mới nhất hoặc xác nhận áp dụng lại thay đổi đang giữ.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button type="button" variant="outline" size="sm" disabled={busy || pending !== null} onClick={useLatestConflictingValues} className="rounded-xl font-semibold bg-background">
              Dùng giá trị mới nhất
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={busy || pending !== null} onClick={() => setConflicts([])} className="rounded-xl font-semibold bg-background">
              Áp dụng lại thay đổi của tôi
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Button
          type="button"
          size="sm"
          onClick={() => void save()}
          disabled={busy || archived || needsProgressRefresh || conflicts.length > 0 && !pending}
          className="shadow-2xs font-semibold"
        >
          {busy ? (
            <>
              <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />
              Đang lưu…
            </>
          ) : pending ? (
            <>
              <RefreshCw className="mr-1.5 size-3.5" aria-hidden="true" />
              Thử lại cùng yêu cầu
            </>
          ) : (
            <>
              <Save className="mr-1.5 size-3.5" aria-hidden="true" />
              Lưu tiến độ
            </>
          )}
        </Button>

        {needsProgressRefresh && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const refreshed = await onSaved();
              setBusy(false);
              setNeedsProgressRefresh(!refreshed);
              setMessage(refreshed ? 'Đã tải trạng thái mới. Bản sửa của bạn vẫn được giữ; kiểm tra rồi lưu lại để áp dụng.' : 'Chưa tải được trạng thái mới. Bản sửa của bạn vẫn được giữ; thử tải lại.');
            }}
            className="font-semibold"
          >
            <RefreshCw className="mr-1.5 size-3.5" aria-hidden="true" />
            Tải tiến độ mới nhất
          </Button>
        )}
      </div>

      {message && (
        <p role="alert" className="text-xs font-medium text-destructive bg-destructive/10 border border-destructive/20 p-3 rounded-xl">
          {message}
        </p>
      )}
    </section>
  );
}
