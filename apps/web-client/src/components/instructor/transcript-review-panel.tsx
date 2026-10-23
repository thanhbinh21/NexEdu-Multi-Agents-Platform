'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, RefreshCw, Save, X } from 'lucide-react';
import {
  createManualTranscriptAction,
  getLessonTranscriptAction,
  retryTranscriptAction,
  reviewTranscriptAction,
} from '@/app/actions/instructor';
import type { TranscriptDto } from '@/app/actions/instructor/types';
import { Button } from '@/components/ui/button';
import { scheduleTask } from '@/lib/schedule-task';

export function TranscriptReviewPanel({ lessonId }: { lessonId: string }) {
  const [transcript, setTranscript] = useState<TranscriptDto | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const result = await getLessonTranscriptAction(lessonId);
    if (result.success && result.data) {
      setTranscript(result.data);
      setText(result.data.fullText || '');
      return;
    }
    setTranscript(null);
  }, [lessonId]);

  useEffect(() => scheduleTask(() => { void load(); }), [load]);

  const save = async () => {
    if (!text.trim()) return;
    setBusy(true);
    const result = await createManualTranscriptAction(lessonId, text.trim());
    setBusy(false);
    setMessage(result.message);
    await load();
  };

  const review = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!transcript) return;
    setBusy(true);
    const result = await reviewTranscriptAction(lessonId, transcript.id, decision);
    setBusy(false);
    setMessage(result.message);
    await load();
  };

  const retry = async () => {
    setBusy(true);
    const result = await retryTranscriptAction(lessonId);
    setBusy(false);
    setMessage(result.message);
    await load();
  };

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3" aria-label="Transcript review">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">Transcript / caption (tùy chọn)</p>
          <p className="text-xs text-muted-foreground">Không bắt buộc khi xuất bản. Chỉ bản đã duyệt mới hiển thị cho học viên.</p>
          <p className="text-xs text-muted-foreground">
            {transcript ? `${transcript.sourceType} · ${transcript.status} · ${transcript.reviewStatus || 'PENDING'}` : 'Chưa có transcript'}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void retry()} disabled={busy}>
          <RefreshCw className="mr-1 size-3.5" /> Tạo lại STT
        </Button>
      </div>
      <textarea
        aria-label="Nội dung transcript"
        className="min-h-28 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Nhập transcript nguyên văn để Creator duyệt"
        disabled={busy}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => void save()} disabled={busy || !text.trim()}>
          {busy ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : <Save className="mr-1 size-3.5" />} Lưu bản manual
        </Button>
        <Button type="button" size="sm" onClick={() => void review('APPROVED')} disabled={busy || !transcript || transcript.status !== 'READY'}>
          <Check className="mr-1 size-3.5" /> Duyệt cho học viên
        </Button>
        <Button type="button" variant="destructive" size="sm" onClick={() => void review('REJECTED')} disabled={busy || !transcript || transcript.status !== 'READY'}>
          <X className="mr-1 size-3.5" /> Từ chối
        </Button>
      </div>
      {message && <p role="status" className="text-xs text-slate-700">{message}</p>}
    </section>
  );
}
