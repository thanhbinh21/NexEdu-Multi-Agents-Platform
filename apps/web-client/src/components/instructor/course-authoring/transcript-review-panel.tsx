'use client';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { MuxPlayerRefAttributes } from '@mux/mux-player-react';
import type { CreatorTranscriptList, CreatorTranscriptSegment, CreatorTranscriptionCapability } from '@lms/types';
import { createManualTranscriptAction } from '@/app/actions/instructor/transcript';
import { createTranscriptionJob, getTranscriptionCapability, listCreatorTranscripts, mutateCreatorTranscript } from '@/app/actions/instructor/transcription';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { SoftSelect } from '@/components/ui/soft-select';
import { Textarea } from '@/components/ui/textarea';
import { scheduleTask } from '@/lib/schedule-task';
import { formatDateTimeVi } from '@/lib/format';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';
import { CreatorVideoPreview, type CreatorVideoPreviewStatus } from './creator-video-preview';

const phases: Record<string, string> = { QUEUED: 'Đang chờ xử lý', READING_MEDIA: 'Đang đọc video', EXTRACTING_AUDIO: 'Đang tách audio', TRANSCRIBING: 'Đang chép lời', COMPLETED: 'Đã tạo bản nháp', FAILED: 'Xử lý thất bại', STALE: 'Video nguồn đã thay đổi' };
const errors: Record<string, string> = { VIDEO_TOO_LONG: 'Video dài hơn 30 phút. Bạn vẫn có thể nhập transcript thủ công.', NO_AUDIO_TRACK: 'Video không có audio.',
  DAILY_AUDIO_QUOTA_EXCEEDED: 'Đã hết thời lượng tạo transcript hôm nay. Hãy thử lại sau hoặc nhập transcript thủ công.', STALE_MEDIA: 'Video đã thay đổi. Hãy tạo transcript cho video mới.',
  AUDIO_TOO_LARGE: 'Phần âm thanh tách từ video quá lớn để tạo transcript tự động. Bạn có thể nhập transcript thủ công bên dưới hoặc dùng video ngắn hơn.',
  SOURCE_NOT_READY: 'Video chưa sẵn sàng hoặc chưa có hash nội dung. Hãy kiểm tra upload.', DISPATCH_OUTCOME_UNKNOWN: 'Job bị gián đoạn sau khi gửi provider. Không tự gửi lại.',
  MEDIA_SOURCE_UNAVAILABLE: 'Không đọc được video từ Media. Lượt này chưa gửi audio đến hệ thống AI và chưa tính quota; hãy kiểm tra video rồi thử lại.',
  NO_SPEECH_OR_TIMESTAMPS: 'Lượt này không có transcript hoặc timestamp hợp lệ. Bạn có thể chủ động tạo lượt mới hoặc nhập thủ công.', TRANSCRIPTION_DISABLED: 'AI transcript đã được tắt.',
  PROVIDER_HTTP_429: 'Tạm thời chưa thể tạo transcript tự động. Hãy thử lại sau hoặc nhập transcript thủ công.',
  PROVIDER_HTTP_503: 'Hệ thống AI tạm thời không khả dụng (503). Bạn có thể chủ động thử lại.',
  INVALID_PROVIDER_TIMESTAMPS: 'Timestamp hệ thống AI trả về không hợp lệ. Hãy thử lại hoặc nhập transcript thủ công; các bản đã lưu vẫn được giữ.',
  NO_TRANSCRIPT_TEXT: 'Không đọc được khối văn bản trong phản hồi AI. Job không tự chạy lại; bạn có thể tạo lượt mới hoặc nhập thủ công.',
  UNRECOGNIZED_PROVIDER_RESPONSE: 'Phản hồi hệ thống AI không có cấu trúc transcript được hỗ trợ. Đã ghi thông tin chẩn đoán; transcript chưa được tạo.',
  PROVIDER_EMPTY_OUTPUT: 'Hệ thống AI hoàn tất nhưng không trả nội dung transcript. Bạn có thể nhập thủ công hoặc chủ động tạo lượt mới.',
  NO_SPEECH_DETECTED: 'Hệ thống AI không nhận diện được lời nói rõ ràng trong audio. Bạn có thể nhập transcript thủ công.',
  PROVIDER_OUTPUT_INCOMPLETE: 'Hệ thống AI trả kết quả chưa hoàn chỉnh. Hệ thống chưa lưu transcript bị cắt ngắn.',
  PROVIDER_BLOCKED: 'Hệ thống AI từ chối xử lý audio này. Bạn có thể nhập transcript thủ công.',
  INVALID_PROVIDER_TRANSCRIPT: 'Hệ thống AI trả kết quả không đúng định dạng transcript. Bạn có thể nhập thủ công hoặc chủ động thử lại.',
  JOB_ABORTED_OUTCOME_UNKNOWN: 'Job bị hủy hoặc hết thời gian. Nếu đã gửi provider, kết quả chưa rõ; hệ thống không tự gửi lại.' };
const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
type GenerateCommand = { commandId: string; expectedRevision: number; language: 'auto' | 'vi' | 'en'; targetLanguage?: 'vi' | 'en'; providerConsent: true };

export type SegmentPlaybackResult =
  | { ok: true }
  | { ok: false; reason: 'NOT_READY' | 'PLAYBACK_FAILED' };

function waitForMetadata(player: MuxPlayerRefAttributes, timeoutMs = 3_000): Promise<void> {
  if (typeof player.readyState === 'number' && player.readyState >= 1) return Promise.resolve();
  if (typeof player.addEventListener !== 'function') return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      player.removeEventListener?.('loadedmetadata', done);
      resolve();
    };
    const timer = setTimeout(done, timeoutMs);
    player.addEventListener('loadedmetadata', done, { once: true });
  });
}

export async function seekAndPlayTranscriptSegment(
  player: MuxPlayerRefAttributes | null | undefined,
  startSeconds: number,
): Promise<SegmentPlaybackResult> {
  if (!player || typeof player.play !== 'function') {
    return { ok: false, reason: 'NOT_READY' };
  }

  const rawTarget = Number.isFinite(startSeconds) && startSeconds > 0 ? startSeconds : 0;
  const duration = typeof player.duration === 'number' && Number.isFinite(player.duration) && player.duration > 0
    ? player.duration
    : null;
  const target = duration !== null ? Math.min(rawTarget, Math.max(0, duration - 0.05)) : rawTarget;

  try {
    player.currentTime = target;
    if (typeof player.readyState === 'number' && player.readyState < 1) {
      await waitForMetadata(player);
      player.currentTime = target;
    }
    const playResult = player.play();
    if (playResult && typeof (playResult as Promise<unknown>).then === 'function') {
      await playResult;
    }
    return { ok: true };
  } catch (error) {
    if (error && typeof error === 'object' && 'name' in error && error.name === 'AbortError') {
      return { ok: true };
    }
    return { ok: false, reason: 'PLAYBACK_FAILED' };
  }
}

export function TranscriptReviewPanel({ courseId, lessonId, mediaAssetId, draftRevision, onRevisionChange, privateContent = false, onDirtyChange }: {
  courseId: string; lessonId: string; mediaAssetId?: string | null; draftRevision: number; onRevisionChange: (revision: number) => void; privateContent?: boolean; onDirtyChange?: (dirty: boolean) => void;
}) {
  const uid = useId(), video = useRef<MuxPlayerRefAttributes>(null), pendingCommand = useRef<GenerateCommand | null>(null);
  const onRevisionChangeRef = useRef(onRevisionChange);
  useEffect(() => { onRevisionChangeRef.current = onRevisionChange; }, [onRevisionChange]);
  const [capability, setCapability] = useState<CreatorTranscriptionCapability | null>(null);
  const [data, setData] = useState<CreatorTranscriptList | null>(null);
  const [artifactId, setArtifactId] = useState(''), [segments, setSegments] = useState<CreatorTranscriptSegment[]>([]);
  const [manual, setManual] = useState(''), [dirty, setDirty] = useState(false);
  const [language, setLanguage] = useState<'vi' | 'en'>('vi');
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [loadError, setLoadError] = useState('');
  const [pollGeneration, setPollGeneration] = useState(0);
  const [previewStatus, setPreviewStatus] = useState<CreatorVideoPreviewStatus>(mediaAssetId ? 'loading' : 'ready');
  const [activeSegmentIndex, setActiveSegmentIndex] = useState<number | null>(null);
  const [playbackError, setPlaybackError] = useState('');
  const [previewNonce, setPreviewNonce] = useState(0);
  useEffect(() => { onDirtyChange?.(dirty || Boolean(manual.trim()) || busy); }, [dirty, manual, busy, onDirtyChange]);
  const canTranslate = capability?.provider === 'cloudflare' || capability?.mode === 'mock';
  const artifact = data?.transcripts.find(row => row.id === artifactId)
    || data?.transcripts.find(row => row.id === data.job?.transcriptId)
    || data?.transcripts.find(row => row.selected) || data?.transcripts[0];
  const visibleSegments = dirty ? segments : artifact?.segments || [];
  const active = Boolean(data?.job && ['QUEUED', 'PROCESSING'].includes(data.job.status));
  const refresh = useCallback(async (openCompleted = false) => {
    try {
      const result = await listCreatorTranscripts(courseId, lessonId);
      if (result.success && result.data) {
        setData(result.data); setLoadError(''); setPollGeneration(value => value + 1);
        if (typeof result.data.revision === 'number') onRevisionChangeRef.current(result.data.revision);
        if (openCompleted && !dirty && result.data.job?.status === 'COMPLETED') {
          const completed = result.data.transcripts.find(row => row.id === result.data?.job?.transcriptId);
          if (completed) { setArtifactId(completed.id); setSegments(completed.segments); }
        }
        return result.data;
      }
      setLoadError(safeCreatorActionError(result.code, 'Không tải được transcript. Hãy thử tải lại.'));
    } catch { setLoadError('Mất kết nối khi tải transcript.'); }
    return null;
  }, [courseId, lessonId, dirty]);
  useEffect(() => {
    let cancelled = false;
    const cancel = scheduleTask(() => {
      void Promise.all([listCreatorTranscripts(courseId, lessonId), getTranscriptionCapability(courseId, lessonId)]).then(([list, cap]) => {
        if (cancelled) return;
        if (cap.success && cap.data) setCapability(cap.data);
        if (list.success && list.data) {
          setData(list.data);
          if (typeof list.data.revision === 'number') onRevisionChangeRef.current(list.data.revision);
          const initial = list.data.transcripts.find(row => row.selected) || list.data.transcripts[0];
          if (initial) { setArtifactId(initial.id); setSegments(initial.segments); }
        } else setLoadError(safeCreatorActionError(list.code, 'Không tải được transcript. Hãy thử tải lại.'));
      }).catch(() => { if (!cancelled) setLoadError('Không tải được transcript.'); });
    });
    return () => { cancelled = true; cancel(); };
  }, [courseId, lessonId]);
  useEffect(() => {
    if (!active) return;
    let cancelled = false; let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const result = await listCreatorTranscripts(courseId, lessonId).catch(() => null);
      if (cancelled) return;
      if (result?.success && result.data) {
        setData(result.data); setLoadError('');
        if (typeof result.data.revision === 'number') onRevisionChangeRef.current(result.data.revision);
        if (!dirty && result.data.job?.status === 'COMPLETED') {
          const completed = result.data.transcripts.find(row => row.id === result.data?.job?.transcriptId);
          if (completed) { setArtifactId(completed.id); setSegments(completed.segments); }
        }
        if (!result.data.job || !['QUEUED', 'PROCESSING'].includes(result.data.job.status)) return;
      } else { setLoadError('Mất kết nối theo dõi job. Bấm tải lại để tiếp tục.'); return; }
      timer = setTimeout(() => void poll(), 2500);
    };
    timer = setTimeout(() => void poll(), 2500);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [active, courseId, lessonId, pollGeneration, dirty]);
  const choose = (id: string) => {
    const row = data?.transcripts.find(item => item.id === id);
    setArtifactId(id); setSegments(row?.segments || []); setDirty(false); setActiveSegmentIndex(null); setPlaybackError('');
  };
  const mutate = async (operation: 'save' | 'review', decision?: 'APPROVED' | 'REJECTED') => {
    if (!artifact) return;
    setBusy(true); setMessage('');
    try {
      const result = await mutateCreatorTranscript(courseId, lessonId, artifact.id, operation, { commandId: crypto.randomUUID(), expectedRevision: draftRevision,
        ...(operation === 'save' ? { segments } : {}), ...(decision ? { decision } : {}) });
      if (!result.success || !result.data) { setMessage(safeCreatorActionError(result.code, 'Chưa lưu được thay đổi transcript. Nội dung đang nhập vẫn được giữ.')); return; }
      onRevisionChange(result.data.revision);
      const next = await refresh();
      if (operation === 'save') {
        setArtifactId(result.data.transcriptId); setSegments(next?.transcripts.find(row => row.id === result.data!.transcriptId)?.segments || segments); setDirty(false);
      }
      const reselectingApproved = decision === 'APPROVED' && artifact.reviewStatus === 'APPROVED' && !artifact.selected;
      setMessage(operation === 'save' ? 'Đã lưu bản chỉnh sửa. Cần duyệt lại trước khi học viên xem.'
        : decision === 'APPROVED'
          ? reselectingApproved
            ? privateContent ? 'Đã chọn lại transcript cho Content trong thư viện riêng.' : 'Đã chọn lại transcript cho bản nháp. Cần xuất bản phiên bản mới để cung cấp cho học viên.'
            : privateContent ? 'Đã duyệt transcript. Học viên chỉ xem qua lộ trình đã được cấp quyền.' : 'Đã duyệt. Cần xuất bản phiên bản mới để cung cấp cho học viên.'
          : 'Đã từ chối transcript.');
    } catch { setMessage('Mất kết nối. Nội dung chỉnh sửa được giữ lại; tải trạng thái mới trước khi thao tác tiếp.'); }
    finally { setBusy(false); }
  };
  const generate = async () => {
    if (!capability?.enabled || busy || active || dirty) return;
    setBusy(true); setMessage('');
    pendingCommand.current ||= { commandId: crypto.randomUUID(), expectedRevision: draftRevision,
      language: canTranslate ? 'auto' : language, ...(canTranslate ? { targetLanguage: language } : {}), providerConsent: true };
    try {
      const result = await createTranscriptionJob(courseId, lessonId, pendingCommand.current);
      if (result.success) {
        pendingCommand.current = null;
        await refresh(true);
      }
      else { if (result.code < 500) pendingCommand.current = null; setMessage(safeCreatorActionError(result.code, 'Chưa tạo được transcript. Hãy kiểm tra video và thử lại.')); }
    } catch { setMessage('Chưa rõ kết quả tạo job. Bấm lại để kiểm tra cùng yêu cầu, không tạo job trùng.'); }
    finally { setBusy(false); }
  };
  const saveManual = async () => {
    setBusy(true);
    try {
      const result = await createManualTranscriptAction(lessonId, manual.trim(), { commandId: crypto.randomUUID(), expectedRevision: draftRevision });
      setMessage(result.success ? 'Đã lưu transcript thủ công. Hãy kiểm tra và duyệt trước khi sử dụng cho học viên.' : safeCreatorActionError(result.code, 'Chưa lưu được transcript thủ công. Nội dung đang nhập vẫn được giữ.'));
      if (result.success) {
        const next = await refresh(); if (next) onRevisionChange(next.revision);
        const row = next?.transcripts.find(item => item.id === result.data?.id); if (row) { setArtifactId(row.id); setSegments(row.segments); }
        setManual('');
      }
    } catch { setMessage('Không lưu được bản manual. Nội dung vẫn được giữ lại.'); }
    finally { setBusy(false); }
  };
  const updateSegment = (index: number, patch: Partial<CreatorTranscriptSegment>) => {
    setSegments(previous => (dirty ? previous : artifact?.segments || []).map((segment, i) => i === index ? { ...segment, ...patch } : segment)); setDirty(true);
  };
  const playSegment = async (index: number, startSeconds: number) => {
    setPlaybackError('');
    setActiveSegmentIndex(index);
    const result = await seekAndPlayTranscriptSegment(video.current, startSeconds);
    if (!result.ok) {
      setActiveSegmentIndex(null);
      setPlaybackError(result.reason === 'NOT_READY'
        ? 'Video chưa sẵn sàng để phát đoạn này. Hãy đợi trình phát tải xong hoặc tải lại trình phát.'
        : 'Không phát được âm thanh video tại mốc này. Hãy kiểm tra trình phát hoặc thử phát lại.');
    }
  };
  return <section className="flex flex-col gap-4 rounded-xl border border-border bg-background/80 p-4" aria-label="Transcript review">
    <div><p className="text-sm font-semibold">Transcript / Script (tùy chọn)</p><p className="text-xs text-muted-foreground">Không bắt buộc khi xuất bản. Chỉ bản đã chọn và duyệt mới hiển thị cho học viên theo phiên bản.</p></div>
    {loadError && <div role="alert" className="text-sm text-destructive">{loadError} <Button type="button" variant="outline" size="sm" onClick={() => void refresh()}>Tải lại</Button></div>}
    <div className="flex flex-col gap-3">
      {(!capability?.enabled || capability.mode === 'mock') && <p className="text-xs text-muted-foreground">{capability ? 'Tạo transcript tự động chưa sẵn sàng. Bạn vẫn có thể nhập thủ công.' : 'Đang kiểm tra tính năng transcript…'}</p>}
      {capability?.enabled && <>
        <label className="flex flex-col gap-1 text-sm" htmlFor={`${uid}-language`}>{canTranslate ? 'Ngôn ngữ transcript' : 'Ngôn ngữ audio'}
          <Select id={`${uid}-language`} className="rounded-lg border border-input bg-background p-2" value={language} onChange={e => setLanguage(e.target.value as 'vi' | 'en')} disabled={busy || active}>
            <option value="vi">Tiếng Việt</option><option value="en">Tiếng Anh</option>
          </Select>
        </label>
        {canTranslate && <p className="text-xs text-muted-foreground">AI tự nhận diện ngôn ngữ video. Chọn cùng ngôn ngữ để chép lời nguyên văn; chọn ngôn ngữ khác để dịch theo timestamp.</p>}
      </>}
      <Button type="button" variant="outline" size="sm" loading={busy} disabled={!capability?.enabled || active || dirty} onClick={() => void generate()}>Tạo transcript bằng AI</Button>
      {active && <p className="text-xs text-muted-foreground">Bạn có thể tiếp tục soạn bài và quay lại sau.</p>}
      {data?.job && (data.job.errorCode || data.job.status === 'FAILED' ? (
        <p role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {errors[data.job.errorCode ?? ''] || 'Chưa thể tạo transcript. Hãy thử lại sau hoặc nhập transcript thủ công.'}
        </p>
      ) : (
        <p role="status" className="text-xs text-muted-foreground">{phases[data.job.phase] || 'Đang xử lý transcript…'}</p>
      ))}
    </div>
    {data && data.transcripts.length > 0 && <div className="flex flex-col gap-3">
      <label htmlFor={`${uid}-version`} className="flex flex-col gap-1 text-sm">Bản transcript
        <SoftSelect
          id={`${uid}-version`}
          size="sm"
          className="min-w-0"
          value={artifact?.id || ''}
          onValueChange={choose}
          disabled={busy || dirty}
          placeholder="Chọn bản để xem"
          options={[
            { value: '', label: 'Chọn bản để xem' },
            ...data.transcripts.map((row) => {
              const sourceLabel = row.sourceType === 'MANUAL' ? 'Thủ công' : 'Tự động';
              const reviewLabel = row.reviewStatus === 'APPROVED' ? 'Đã duyệt' : row.reviewStatus === 'REJECTED' ? 'Từ chối' : row.reviewStatus === 'REVIEWED' ? 'Đã rà soát' : 'Bản nháp';
              return {
                value: row.id,
                label: `${sourceLabel}${row.contentKind === 'TRANSLATED_TRANSCRIPT' ? ' · Bản dịch' : ''} · ${row.language} · ${reviewLabel}${row.segments.length ? ' · Có timestamp' : ' · Văn bản'}${row.selected ? ' · Đang chọn' : ''}${row.stale ? ' · Nguồn cũ' : ''} · ${formatDateTimeVi(row.createdAt)}`,
              };
            }),
          ]}
        />
      </label>
      {artifact && <>
        {artifact.contentKind === 'TRANSLATED_TRANSCRIPT' && <p className="text-xs text-muted-foreground">Bản dịch {artifact.sourceLanguage === 'en' ? 'tiếng Anh' : 'tiếng Việt'} → {artifact.language === 'en' ? 'tiếng Anh' : 'tiếng Việt'}. Hãy nghe và rà soát ý nghĩa trước khi duyệt.</p>}
        {dirty && <p className="text-xs text-muted-foreground">Có chỉnh sửa chưa lưu</p>}
        {artifact.sourceType === 'AUTO_STT' && !artifact.segments.length && <p className="text-xs text-muted-foreground">Transcript thuần, không có caption đồng bộ theo thời gian.</p>}
        <div className="grid min-w-0 gap-4 lg:grid-cols-2">
          {mediaAssetId && <div className="flex flex-col gap-2">
            <CreatorVideoPreview
              title="Video kiểm tra transcript"
              key={`${mediaAssetId}:${previewNonce}`}
              mediaAssetId={mediaAssetId}
              playerRef={video}
              onStatusChange={(nextStatus) => {
                setPreviewStatus(nextStatus);
                if (nextStatus === 'ready') setPlaybackError('');
              }}
            />
            {playbackError && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              <span>{playbackError}</span>
              <Button type="button" variant="outline" size="sm" onClick={() => { setPlaybackError(''); setPreviewStatus('loading'); setPreviewNonce((value) => value + 1); }}>Tải lại trình phát</Button>
            </div>}
          </div>}
          <div className="flex max-h-[28rem] min-w-0 flex-col gap-3 overflow-y-auto">
            {visibleSegments.length ? visibleSegments.map((segment, index) => <fieldset key={index} className={`flex min-w-0 flex-col gap-2 rounded-lg border p-3 ${activeSegmentIndex === index ? 'border-primary bg-primary/5' : 'border-border'}`} disabled={busy || artifact.stale}>
              <legend className="px-1 text-xs">Đoạn {index + 1}</legend>
              <div className="flex flex-wrap items-end gap-2">
                <Button
                  type="button"
                  variant={activeSegmentIndex === index ? 'secondary' : 'ghost'}
                  size="sm"
                  disabled={!mediaAssetId || previewStatus !== 'ready'}
                  onClick={() => void playSegment(index, segment.start)}
                >
                  Nghe {time(segment.start)}
                </Button>
                <label className="flex w-24 flex-col gap-1 text-xs">Bắt đầu (giây)<Input type="number" min="0" step="0.01" value={segment.start} onChange={e => updateSegment(index, { start: Number(e.target.value) })} /></label>
                <label className="flex w-24 flex-col gap-1 text-xs">Kết thúc (giây)<Input type="number" min="0" step="0.01" value={segment.end} onChange={e => updateSegment(index, { end: Number(e.target.value) })} /></label>
              </div>
              <label className="flex flex-col gap-1 text-xs">Lời nói đoạn {index + 1}<Textarea value={segment.text} onChange={e => updateSegment(index, { text: e.target.value })} /></label>
            </fieldset>) : <p className="whitespace-pre-wrap text-sm">{artifact.fullText}</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={busy || !dirty || artifact.stale} onClick={() => void mutate('save')}>Lưu chỉnh sửa</Button>
          <Button type="button" size="sm" variant="ghost" disabled={busy || !dirty} onClick={() => { setSegments(artifact.segments); setDirty(false); }}>Hủy chỉnh sửa</Button>
          <Button type="button" size="sm" disabled={busy || dirty || artifact.stale || artifact.status !== 'READY' || (artifact.reviewStatus === 'APPROVED' && artifact.selected)} onClick={() => void mutate('review', 'APPROVED')}>Duyệt</Button>
          <Button type="button" size="sm" variant="destructive" disabled={busy || dirty || artifact.stale || artifact.status !== 'READY'} onClick={() => void mutate('review', 'REJECTED')}>Từ chối</Button>
        </div>
      </>}
    </div>}
    <details><summary className="cursor-pointer text-sm font-medium">Nhập transcript thủ công</summary>
      <div className="mt-3 flex flex-col gap-2"><label htmlFor={`${uid}-manual`} className="text-xs">Nội dung transcript nguyên văn</label><Textarea id={`${uid}-manual`} value={manual} onChange={e => setManual(e.target.value)} disabled={busy} placeholder="Nhập transcript nguyên văn để Creator duyệt" />
        <Button type="button" size="sm" variant="outline" disabled={busy || !manual.trim() || dirty} onClick={() => void saveManual()}>Lưu bản manual</Button></div>
    </details>
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
