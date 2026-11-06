'use client';

import { useEffect, useState } from 'react';
import { FileText, Loader2 } from 'lucide-react';
import { getLearnerTranscriptsAction, type LearnerTranscriptDto } from '@/app/actions/learning';
import { scheduleTask } from '@/lib/schedule-task';

function timestamp(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

function transcriptLanguageLabel(language: string) {
  const normalized = language.toLowerCase();
  if (normalized.startsWith('vi')) return 'Tiếng Việt';
  if (normalized.startsWith('en')) return 'English';
  if (normalized === 'und' || normalized === 'auto') return 'Chưa xác định';
  return language.toUpperCase();
}

export function LearnerTranscriptPanel({
  lessonId,
  lessonVersionId,
  currentTimeSec,
  onTranscriptChange,
}: {
  lessonId: string;
  lessonVersionId?: string;
  currentTimeSec?: number;
  onTranscriptChange?: (transcript: LearnerTranscriptDto | null) => void;
}) {
  const [transcripts, setTranscripts] = useState<LearnerTranscriptDto[]>([]);
  const [selectedLanguage, setSelectedLanguage] = useState('');
  const [loading, setLoading] = useState(Boolean(lessonVersionId));
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    if (!lessonVersionId) return;
    let active = true;
    const cancel = scheduleTask(() => {
      setLoading(true);
      setLoadError(false);
      void getLearnerTranscriptsAction(lessonId, lessonVersionId).then((result) => {
        if (active) {
          if (!result.success) {
            setTranscripts([]);
            setSelectedLanguage('');
            setLoadError(true);
            return;
          }
          const nextTranscripts = result.data ?? [];
          const preferred = nextTranscripts.find((transcript) => transcript.language.toLowerCase().startsWith('vi'))
            ?? nextTranscripts[0];
          setTranscripts(nextTranscripts);
          setSelectedLanguage(preferred?.language ?? '');
        }
      }).catch(() => {
        if (active) {
          setTranscripts([]);
          setSelectedLanguage('');
          setLoadError(true);
        }
      }).finally(() => {
        if (active) setLoading(false);
      });
    });
    return () => { active = false; cancel(); };
  }, [lessonId, lessonVersionId, loadAttempt]);

  const transcript = transcripts.find((item) => item.language === selectedLanguage) ?? null;

  useEffect(() => {
    onTranscriptChange?.(transcript);
  }, [onTranscriptChange, transcript]);

  const activeSegment = (() => {
    if (currentTimeSec === undefined || !transcript?.segments) return -1;
    return transcript.segments.findIndex((segment) => currentTimeSec >= segment.start && currentTimeSec < segment.end);
  })();

  if (!lessonVersionId || (!loading && !loadError && transcripts.length === 0)) return null;

  return (
    <details className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 font-semibold text-slate-800">
        <FileText className="size-4 text-primary" />
        Phụ đề và bản chép lời đã duyệt
        {loading && <Loader2 className="ml-auto size-4 animate-spin" aria-label="Đang tải transcript" />}
      </summary>
      {!loading && loadError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4 text-sm text-rose-700">
          <span>Không tải được phụ đề. Thử lại để kiểm tra kết nối.</span>
          <button
            type="button"
            onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            className="rounded-lg border border-rose-200 bg-white px-3 py-2 font-semibold text-rose-700 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Thử lại
          </button>
        </div>
      )}
      {!loading && transcript && (
        <div className="border-t border-slate-100 px-5 py-4 text-sm leading-relaxed text-slate-700">
          {transcripts.length > 1 && (
            <label className="mb-4 flex flex-wrap items-center gap-2 font-semibold text-slate-600">
              Ngôn ngữ phụ đề
              <select
                aria-label="Ngôn ngữ phụ đề"
                value={selectedLanguage}
                onChange={(event) => setSelectedLanguage(event.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {transcripts.map((item) => (
                  <option key={item.language} value={item.language}>
                    {transcriptLanguageLabel(item.language)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {transcript && ['und', 'auto'].includes(transcript.language.toLowerCase()) && (
            <p role="note" className="mb-3 text-xs text-slate-500">
              Transcript đã duyệt này chưa có nhãn ngôn ngữ; hiện chưa có bản dịch riêng để chọn.
            </p>
          )}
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
