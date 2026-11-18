'use client';

import { useEffect, useRef, useState } from 'react';
import {
  BookmarkCheck,
  CheckCircle2,
  Circle,
  Loader2,
  PlayCircle,
  Save,
  SkipForward,
  StickyNote,
  AlertTriangle,
  Target,
  RefreshCw,
} from 'lucide-react';
import type { PersonalProgressView, PersonalRoadmapCommandAck, PersonalRoadmapProgressInput, RoadmapProgressStatus } from '@lms/types';
import { Button } from '@/components/ui/button';
import { personalApi, newPersonalCommandId } from '../personal-client';
import { usePersonalActorId } from '../editor/personal-draft-provider';
import { learningStatusLabels } from './personal-learning';
import { Select } from '@/components/ui/select';

const statuses: RoadmapProgressStatus[] = ['NOT_STARTED', 'LEARNING', 'REVIEWED', 'COMPLETED'];

const statusConfig: Record<RoadmapProgressStatus, {
  label: string;
  desc: string;
  icon: typeof Circle;
  activeColor: string;
  badgeBg: string;
}> = {
  NOT_STARTED: {
    label: learningStatusLabels.NOT_STARTED,
    desc: 'Chưa bắt đầu học',
    icon: Circle,
    activeColor: 'border-muted-foreground/50 bg-muted/40 text-foreground',
    badgeBg: 'bg-muted text-muted-foreground',
  },
  LEARNING: {
    label: learningStatusLabels.LEARNING,
    desc: 'Đang tiếp tục học',
    icon: PlayCircle,
    activeColor: 'border-primary bg-primary/[0.08] text-primary shadow-xs ring-1 ring-primary/30',
    badgeBg: 'bg-primary/15 text-primary',
  },
  REVIEWED: {
    label: learningStatusLabels.REVIEWED,
    desc: 'Đã hoàn thành ôn tập',
    icon: BookmarkCheck,
    activeColor: 'border-amber-500 bg-amber-500/[0.08] text-amber-700 dark:text-amber-400 shadow-xs ring-1 ring-amber-500/30',
    badgeBg: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  },
  COMPLETED: {
    label: learningStatusLabels.COMPLETED,
    desc: 'Đã hoàn thành nội dung',
    icon: CheckCircle2,
    activeColor: 'border-emerald-500 bg-emerald-500/[0.08] text-emerald-700 dark:text-emerald-400 shadow-xs ring-1 ring-emerald-500/30',
    badgeBg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  },
};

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

  return (
    <section
      aria-labelledby="personal-progress-heading"
      className="space-y-6 rounded-2xl border border-primary/25 bg-gradient-to-br from-card via-card to-primary/[0.03] p-5 sm:p-7 shadow-xs backdrop-blur-xs"
    >
      {/* Header */}
      <div className="flex flex-col gap-1.5 border-b border-border/60 pb-4">
        <div className="flex items-center gap-2">
          <div className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Target className="size-4" aria-hidden="true" />
          </div>
          <span className="text-xs font-bold uppercase tracking-wider text-primary">Trạm học tập</span>
        </div>
        <h2 id="personal-progress-heading" className="text-lg sm:text-xl font-bold tracking-tight text-foreground">
          Tiến độ của bạn
        </h2>
        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
          Trạng thái Item chuẩn dùng chung ở mọi roadmap. Bỏ qua và ghi chú chỉ thuộc lộ trình này. Đây là tự báo cáo, không phải đánh giá năng lực.
        </p>
      </div>

      {/* Visual Status Selector Grid */}
      <div className="space-y-3">
        <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between" htmlFor="personal-progress-status">
          <span>Trạng thái học tập</span>
          <span className="text-[11px] font-normal normal-case text-muted-foreground/80">Chọn trạng thái để cập nhật</span>
        </label>

        {/* 4 Clickable Status Cards */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {statuses.map((s) => {
            const config = statusConfig[s];
            const StatusIcon = config.icon;
            const isSelected = nextStatus === s;
            return (
              <button
                key={s}
                type="button"
                disabled={pending !== null || busy}
                onClick={() => setNextStatus(s)}
                className={`flex flex-col items-start gap-2 rounded-xl border p-3 sm:p-3.5 text-left transition-all duration-200 cursor-pointer ${
                  isSelected
                    ? config.activeColor
                    : 'border-border/60 bg-background/60 text-muted-foreground hover:border-border hover:bg-card/90'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className={`flex size-7 items-center justify-center rounded-lg ${config.badgeBg}`}>
                    <StatusIcon className="size-4" />
                  </span>
                  {isSelected && (
                    <span className="size-2 rounded-full bg-primary animate-pulse" />
                  )}
                </div>
                <div>
                  <span className="block text-xs sm:text-sm font-bold text-foreground">
                    {config.label}
                  </span>
                  <span className="block text-[11px] text-muted-foreground mt-0.5">
                    {config.desc}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Accessible Fallback Select (hidden or subtle) */}
        <div className="pt-1">
          <label className="sr-only" htmlFor="personal-progress-status">Trạng thái</label>
          <Select
            aria-label="Trạng thái"
            id="personal-progress-status"
            disabled={pending !== null || busy}
            className="w-full min-h-10 rounded-xl border border-border/60 bg-background px-3 text-xs sm:text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shadow-2xs"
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
      </div>

      {/* Skip Checkbox Card */}
      <div className="rounded-xl border border-border/60 bg-background/60 p-4 transition-all hover:bg-background/80">
        <label className="flex items-start gap-3 text-sm cursor-pointer select-none">
          <input
            type="checkbox"
            disabled={pending !== null || busy}
            checked={skipped}
            onChange={(event) => setSkipped(event.target.checked)}
            className="size-4 mt-0.5 rounded border-border text-primary focus:ring-primary"
          />
          <div className="space-y-0.5">
            <span className="font-semibold text-foreground flex items-center gap-1.5">
              <SkipForward className="size-3.5 text-muted-foreground" aria-hidden="true" />
              Bỏ qua trong lộ trình này
            </span>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Mục này sẽ được đánh dấu bỏ qua và không tính vào tiến độ bắt buộc của riêng lộ trình này.
            </p>
          </div>
        </label>
      </div>

      {/* Personal Note Textarea */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5" htmlFor="personal-placement-note">
            <StickyNote className="size-3.5 text-primary" aria-hidden="true" />
            <span>Ghi chú riêng cho vị trí</span>
          </label>
          <span className="text-[11px] font-mono text-muted-foreground">
            {note.length}/5000 ký tự
          </span>
        </div>
        <textarea
          id="personal-placement-note"
          disabled={pending !== null || busy}
          placeholder="Thêm ghi chú cá nhân, link thực hành hoặc câu hỏi cần đào sâu cho riêng chủ đề này..."
          className="w-full min-h-24 rounded-xl border border-border/70 bg-background p-3.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shadow-2xs resize-y"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={5000}
        />
      </div>

      {/* Conflict Alert */}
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

      {/* Save Button & Actions */}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Button
          type="button"
          size="lg"
          onClick={() => void save()}
          disabled={busy || archived || needsProgressRefresh || conflicts.length > 0 && !pending}
          className="rounded-xl px-6 font-bold shadow-xs transition-all duration-200"
        >
          {busy ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
              Đang lưu…
            </>
          ) : pending ? (
            <>
              <RefreshCw className="mr-2 size-4" aria-hidden="true" />
              Thử lại cùng yêu cầu
            </>
          ) : (
            <>
              <Save className="mr-2 size-4" aria-hidden="true" />
              Lưu tiến độ
            </>
          )}
        </Button>

        {needsProgressRefresh && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const refreshed = await onSaved();
              setBusy(false);
              setNeedsProgressRefresh(!refreshed);
              setMessage(refreshed ? 'Đã tải trạng thái mới. Bản sửa của bạn vẫn được giữ; kiểm tra rồi lưu lại để áp dụng.' : 'Chưa tải được trạng thái mới. Bản sửa của bạn vẫn được giữ; thử tải lại.');
            }}
            className="rounded-xl font-semibold"
          >
            <RefreshCw className="mr-2 size-4" aria-hidden="true" />
            Tải tiến độ mới nhất
          </Button>
        )}
      </div>

      {message && (
        <p role="alert" className="text-sm font-medium text-destructive bg-destructive/10 border border-destructive/20 p-3 rounded-xl">
          {message}
        </p>
      )}
    </section>
  );
}
