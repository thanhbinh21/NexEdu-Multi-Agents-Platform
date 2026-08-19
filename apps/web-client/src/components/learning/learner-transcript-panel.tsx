'use client';

import { useEffect, useState } from 'react';
import { FileText, Loader2 } from 'lucide-react';
import { getLearnerTranscriptAction, type LearnerTranscriptDto } from '@/app/actions/learning';
import { scheduleTask } from '@/lib/schedule-task';

function timestamp(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

export function LearnerTranscriptPanel({
  lessonId,
  lessonVersionId,
  currentTimeSec,
}: {
  lessonId: string;
  lessonVersionId?: string;
  currentTimeSec?: number;
}) {
  const [transcript, setTranscript] = useState<LearnerTranscriptDto | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!lessonVersionId) return;
    let active = true;
    const cancel = scheduleTask(() => {
      setLoading(true);
      void getLearnerTranscriptAction(lessonId, lessonVersionId).then((result) => {
        if (active) setTranscript(result.success && result.data ? result.data : null);
      }).finally(() => {
        if (active) setLoading(false);
      });
    });
    return () => { active = false; cancel(); };
  }, [lessonId, lessonVersionId]);

  const activeSegment = (() => {
    if (currentTimeSec === undefined || !transcript?.segments) return -1;
    return transcript.segments.findIndex((segment) => currentTimeSec >= segment.start && currentTimeSec < segment.end);
  })();

  if (!lessonVersionId || (!loading && !transcript)) return null;

  return (
    <details className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 font-semibold text-slate-800">
        <FileText className="size-4 text-primary" />
        Transcript đã duyệt
        {loading && <Loader2 className="ml-auto size-4 animate-spin" aria-label="Đang tải transcript" />}
      </summary>
      {transcript && (
        <div className="border-t border-slate-100 px-5 py-4 text-sm leading-relaxed text-slate-700">
          {transcript.segments?.length ? (
            <ol className="space-y-2" aria-label="Transcript theo thời gian">
              {transcript.segments.map((segment, index) => (
                <li key={`${segment.start}-${index}`} className={index === activeSegment ? 'rounded-lg bg-primary/10 p-2' : 'p-2'}>
                  <span className="mr-2 font-mono text-xs text-slate-500">{timestamp(segment.start)}</span>
                  {segment.text}
                </li>
              ))}
            </ol>
          ) : (
            <p className="whitespace-pre-wrap">{transcript.fullText}</p>
          )}
        </div>
      )}
    </details>
  );
}
