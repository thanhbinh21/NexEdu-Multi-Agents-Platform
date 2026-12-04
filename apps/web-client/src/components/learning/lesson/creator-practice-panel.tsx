'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, Eye, EyeOff, Loader2, RotateCcw } from 'lucide-react';
import type { CreatorContentPracticeLearningView } from '@lms/types';
import { getCreatorPracticeSolutionAction, updateCreatorPracticeSelfCheckAction } from '@/app/actions/learning';
import { Button } from '@/components/ui/button';
import { CreatorPracticeSubmissionForm } from './creator-practice-submission-form';

interface CreatorPracticePanelProps {
  courseId: string;
  courseVersionId: string;
  lessonVersionId: string;
  practices: CreatorContentPracticeLearningView[];
  canSelfCheck: boolean;
  supportsSubmissions: boolean;
}

function PracticeCard({ courseId, courseVersionId, lessonVersionId, practice, canSelfCheck, supportsSubmissions }: CreatorPracticePanelProps & { practice: CreatorContentPracticeLearningView }) {
  const [selfChecked, setSelfChecked] = useState(practice.selfChecked);
  const [solution, setSolution] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadingSolution, setLoadingSolution] = useState(false);
  const [error, setError] = useState('');

  const updateSelfCheck = async () => {
    if (!canSelfCheck || saving) return;
    setSaving(true);
    setError('');
    try {
      const result = await updateCreatorPracticeSelfCheckAction({
        courseId, courseVersionId, lessonVersionId, practiceKey: practice.key, selfChecked: !selfChecked,
      });
      if (!result.success || !result.data) {
        setError('Chưa lưu được trạng thái tự kiểm tra. Hãy thử lại.');
        return;
      }
      setSelfChecked(result.data.selfChecked);
    } catch {
      setError('Mất kết nối khi lưu tự kiểm tra. Hãy thử lại.');
    } finally {
      setSaving(false);
    }
  };

  const revealSolution = async () => {
    if (!canSelfCheck || loadingSolution || solution !== null) return;
    setLoadingSolution(true);
    setError('');
    try {
      const result = await getCreatorPracticeSolutionAction({ courseId, courseVersionId, lessonVersionId, practiceKey: practice.key });
      if (!result.success || !result.data) {
        setError('Chưa tải được lời giải. Hãy thử lại.');
        return;
      }
      setSolution(result.data.solution);
    } catch {
      setError('Mất kết nối khi tải lời giải. Hãy thử lại.');
    } finally {
      setLoadingSolution(false);
    }
  };

  return (
    <article className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">Thực hành</p>
        <h3 className="mt-1 text-base font-bold text-slate-900">{practice.title}</h3>
        <p className="mt-2 break-words whitespace-pre-wrap text-sm leading-6 text-slate-700 [overflow-wrap:anywhere]">{practice.prompt}</p>
      </div>

      <div className="space-y-2 rounded-xl bg-slate-50 p-3">
        <h4 className="text-sm font-semibold text-slate-800">Tiêu chí tham khảo</h4>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          {practice.successCriteria.map((criterion) => <li className="break-words [overflow-wrap:anywhere]" key={criterion}>{criterion}</li>)}
        </ul>
      </div>

      {practice.starterMaterials.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-semibold text-slate-800">Tài liệu khởi đầu</h4>
          <ul className="space-y-1.5">
            {practice.starterMaterials.map((material) => (
              <li key={material.mediaAssetId}>
                <a className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={`/api/media/${encodeURIComponent(material.mediaAssetId)}/content`} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-4" aria-hidden="true" /> {material.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {practice.hint ? (
        <details className="rounded-xl border border-slate-200 px-3 py-2">
          <summary className="cursor-pointer py-1 text-sm font-semibold text-slate-700">Mở gợi ý</summary>
          <p className="break-words whitespace-pre-wrap pb-2 pt-1 text-sm leading-6 text-slate-600 [overflow-wrap:anywhere]">{practice.hint}</p>
        </details>
      ) : null}

      {supportsSubmissions ? <CreatorPracticeSubmissionForm
          key={`${courseVersionId}:${lessonVersionId}:${practice.key}`}
          courseId={courseId}
          courseVersionId={courseVersionId}
          lessonVersionId={lessonVersionId}
          practiceKey={practice.key}
          practiceTitle={practice.title}
          canSubmit={canSelfCheck}
        /> : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant={selfChecked ? 'secondary' : 'outline'} className="rounded-xl" onClick={() => void updateSelfCheck()} disabled={!canSelfCheck || saving} aria-pressed={selfChecked}>
            {saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : selfChecked ? <RotateCcw className="mr-2 size-4" /> : <Eye className="mr-2 size-4" />}
            {selfChecked ? 'Đã tự kiểm tra · Bỏ đánh dấu' : 'Tôi đã tự kiểm tra'}
          </Button>
          {practice.solutionAvailable && !solution && (
            <Button type="button" variant="ghost" className="rounded-xl" onClick={() => void revealSolution()} disabled={!canSelfCheck || loadingSolution}>
              {loadingSolution ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Eye className="mr-2 size-4" />}
              Xem lời giải tham khảo
            </Button>
          )}
          {solution !== null && (
            <Button type="button" variant="ghost" className="rounded-xl" onClick={() => setSolution(null)}>
              <EyeOff className="mr-2 size-4" /> Ẩn lời giải
            </Button>
          )}
        </div>
        <span className="text-xs text-slate-500">{supportsSubmissions ? 'Tự kiểm tra là tùy chọn; Creator phản hồi bài nộp, không có điểm số.' : 'Tự đánh dấu, không tính điểm.'}</span>
      </div>
      {solution !== null ? <div className="rounded-xl border border-amber-200 bg-amber-50 p-4" aria-live="polite"><h4 className="text-sm font-bold text-amber-900">Lời giải tham khảo</h4><p className="mt-2 break-words whitespace-pre-wrap text-sm leading-6 text-amber-950 [overflow-wrap:anywhere]">{solution}</p></div> : null}
      {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
      {!canSelfCheck ? <p className="text-xs text-muted-foreground">Tự kiểm tra và lời giải tham khảo dành cho học viên đã ghi danh.</p> : null}
    </article>
  );
}

export function CreatorPracticePanel(props: CreatorPracticePanelProps) {
  const [open, setOpen] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  if (props.practices.length === 0) return null;
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <Button type="button" variant="ghost" className="flex h-auto w-full justify-between rounded-none px-4 py-4 text-left sm:px-5" aria-expanded={open} onClick={() => {
        const nextValue = !open;
        setOpen(nextValue);
        if (nextValue) setHasOpened(true);
      }}>
        <span><span className="block text-sm font-bold text-slate-900">{props.supportsSubmissions ? 'Bài thực hành' : 'Thực hành tự kiểm tra'}</span><span className="mt-0.5 block text-xs font-normal text-slate-500">{props.supportsSubmissions ? `${props.practices.length} bài · gửi bài để nhận phản hồi, không có điểm số` : `${props.practices.length} bài · tự đánh dấu, không chấm điểm`}</span></span>
        {open ? <ChevronUp className="size-4 shrink-0" /> : <ChevronDown className="size-4 shrink-0" />}
      </Button>
      {hasOpened ? <div hidden={!open} className="space-y-4 border-t border-slate-100 bg-slate-50/70 p-3 sm:p-5">
        {props.practices.map((practice) => <PracticeCard key={`${props.courseVersionId}:${props.lessonVersionId}:${practice.key}`} {...props} practice={practice} />)}
      </div> : null}
    </section>
  );
}
