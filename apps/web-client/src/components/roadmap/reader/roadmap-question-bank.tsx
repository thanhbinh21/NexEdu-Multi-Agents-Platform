'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useReaderPanels } from './reader-panels';
import { RoadmapRichText } from './roadmap-rich-text';

export interface RoadmapQuestionEntry {
  key: string;
  prompt: string;
  answer: string;
  explanation?: string;
  options?: string[];
  correctOption?: number;
  stage?: string;
  itemTitle?: string;
  itemHref?: string;
}

export type RoadmapQuestionMode = 'individual' | 'random';

export function shuffleQuestionRows<T>(rows: T[], random: () => number = Math.random): T[] {
  const shuffled = [...rows];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const randomIndex = Math.min(index, Math.max(0, Math.floor(random() * (index + 1))));
    [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex]!, shuffled[index]!];
  }
  return shuffled;
}

type Response = { choice?: number; text?: string; checked?: boolean; hidden?: boolean };

export function RoadmapQuestionBank({ questions, initialMode = 'individual' }: {
  questions: RoadmapQuestionEntry[];
  initialMode?: RoadmapQuestionMode;
}) {
  const [random, setRandom] = useState(() => initialMode === 'random' ? shuffleQuestionRows(questions) : null);
  const [size, setSize] = useState(5);
  const [index, setIndex] = useState(0);
  const [responses, setResponses] = useState<Record<string, Response>>({});
  const [finished, setFinished] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const rows = random ?? questions;
  const setReview = useReaderPanels()?.setReview;
  const position = finished ? 'Kết quả tự ôn' : `Câu ${index + 1}/${rows.length}`;
  useEffect(() => { setReview?.(position); }, [position, setReview]);
  const row = rows[index];
  if (!row) return <p role="status">Chưa có câu hỏi ôn tập.</p>;

  const response = responses[row.key] ?? {};
  const update = (patch: Response) => setResponses(prev => ({
    ...prev, [row.key]: { ...prev[row.key], ...patch },
  }));
  const move = (next: number) => {
    setIndex(next);
    setFinished(false);
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  };
  const reviewed = rows.filter(q => responses[q.key]?.checked).length;
  const pending = rows.findIndex(q => !responses[q.key]?.checked);
  const visible = response.checked && !response.hidden;
  const multiple = !!row.options?.length;
  const last = index === rows.length - 1;
  const groupEnd = random && (index + 1) % size === 0;
  const correct = reviewed > 0 ? rows.filter(q => q.correctOption !== undefined && responses[q.key]?.checked && responses[q.key]?.choice === q.correctOption).length : 0;
  const attempted = rows.filter(q => q.correctOption !== undefined && responses[q.key]?.checked).length;
  const feedback = response.choice === undefined || row.correctOption === undefined
    ? 'Đáp án tham khảo' : response.choice === row.correctOption ? 'Chính xác' : 'Chưa đúng';

  return <div className="min-w-0 space-y-4">
    <div role="group" aria-label="Chế độ câu hỏi" className="flex flex-wrap items-center gap-2">
      <Button type="button" variant={random ? 'outline' : 'secondary'} aria-pressed={!random} onClick={() => {
        if (random) { setIndex(questions.findIndex(q => q.key === row.key)); setRandom(null); }
      }}>Từng câu</Button>
      <Button type="button" variant={random ? 'secondary' : 'outline'} aria-pressed={!!random} onClick={() => {
        if (!random) { setRandom(shuffleQuestionRows(questions)); setIndex(0); }
      }}>Ngẫu nhiên</Button>
      {random && <>
        {[5, 10].map(n => <Button type="button" key={n} variant={size === n ? 'secondary' : 'outline'} aria-pressed={size === n} onClick={() => setSize(n)}>{n} câu</Button>)}
        <Button type="button" variant="ghost" onClick={() => { setRandom(shuffleQuestionRows(questions)); move(0); }}>Trộn lại</Button>
        <span className="text-sm">Nhóm {Math.floor(index / size) + 1}/{Math.ceil(rows.length / size)}</span>
      </>}
      <select aria-label="Tất cả câu hỏi" value={index} onChange={event => move(Number(event.target.value))}
        className="min-h-10 max-w-full rounded-lg border border-border bg-card px-3 text-sm sm:ml-auto">
        {rows.map((q, i) => {
          const entry = responses[q.key];
          const status = entry?.checked ? 'Đã xem đáp án' : entry?.choice !== undefined || entry?.text?.trim() ? 'Đã trả lời' : 'Chưa làm';
          return <option key={q.key} value={i}>Câu {i + 1} · {status}</option>;
        })}
      </select>
    </div>
    <div className="rounded-xl border border-border p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 ref={heading} tabIndex={-1} className="scroll-mt-24 text-lg font-bold text-primary">
          {position}
        </h3>
        <span role="status" className="text-sm">Đã xem đáp án {reviewed}/{rows.length}</span>
      </div>
      <progress aria-label="Tiến trình xem đáp án" max={rows.length} value={reviewed} className="mb-4 h-1.5 w-full accent-primary" />
      {finished ? <div className="flex flex-wrap items-center gap-3">
        {attempted > 0 && <p className="w-full">Trắc nghiệm đã kiểm tra · Đúng {correct}/{attempted} câu</p>}
        {pending >= 0 && <Button type="button" onClick={() => move(pending)}>Ôn câu chưa xem đáp án</Button>}
        <Button type="button" variant="outline" onClick={() => move(0)}>Xem lại từ đầu</Button>
        <Button type="button" variant="outline" onClick={() => { setResponses({}); if (random) setRandom(shuffleQuestionRows(questions)); move(0); }}>Làm lại</Button>
      </div> : <article key={row.key} className="min-w-0 space-y-4">
        {row.itemTitle && <p className="text-sm">{row.stage && row.stage + ' · '}{row.itemHref
          ? <Link prefetch={false} href={row.itemHref} className="text-primary underline">{row.itemTitle}</Link>
          : row.itemTitle}</p>}
        <div id={id} className="font-medium"><RoadmapRichText text={row.prompt} /></div>
        {multiple ? <div role="radiogroup" aria-labelledby={id} className="space-y-2">
          {row.options?.map((option, i) => <div key={i} className="relative flex min-w-0 items-start gap-3 rounded-lg border border-border p-3 has-checked:border-primary has-checked:bg-primary/5 focus-within:ring-2 focus-within:ring-ring">
            <input id={id + "-choice-" + i} type="radio" name={id} aria-labelledby={id + i} checked={response.choice === i}
              onChange={() => update({ choice: i, checked: false })} className="relative z-10 mt-2 size-4 shrink-0 accent-primary" />
            <label htmlFor={id + "-choice-" + i} className="absolute inset-0 cursor-pointer"><span className="sr-only">Phương án {i + 1}</span></label>
            <div id={id + i} className="min-w-0"><RoadmapRichText text={option} /></div>
          </div>)}
        </div> : <textarea aria-label="Câu trả lời của bạn" placeholder="Ghi câu trả lời để tự đối chiếu (tuỳ chọn)" rows={3}
          className="w-full rounded-lg border border-border bg-background p-3" value={response.text ?? ''}
          onChange={event => update({ text: event.target.value, checked: false })} />}
        {visible && <div role="status" className="space-y-2 rounded-lg bg-muted/60 p-4">
          <strong>{feedback}</strong>
          <RoadmapRichText text={row.answer} />
          {row.explanation && <div className="border-t border-border pt-3"><strong>Giải thích</strong><RoadmapRichText text={row.explanation} /></div>}
        </div>}
        <nav aria-label="Điều hướng câu hỏi" className="flex flex-wrap items-center justify-between gap-2 [&>button:nth-child(2)]:max-sm:order-first [&>button:nth-child(2)]:max-sm:w-full">
          <Button type="button" variant="outline" disabled={!index} onClick={() => move(index - 1)}>Câu trước</Button>
          <Button type="button" variant={visible ? 'ghost' : 'default'} disabled={multiple && response.choice === undefined}
            onClick={() => update({ checked: true, hidden: visible })}>
            {visible ? 'Ẩn đáp án' : multiple ? 'Kiểm tra đáp án' : 'Mở đáp án'}
          </Button>
          <Button type="button" variant={visible ? 'default' : 'outline'} onClick={() => {
            if (!last) return move(index + 1);
            setFinished(true);
            requestAnimationFrame(() => heading.current?.focus());
          }}>{last ? 'Kết thúc lượt ôn' : groupEnd ? 'Nhóm câu tiếp theo' : 'Câu tiếp theo'}</Button>
        </nav>
      </article>}
    </div>
  </div>;
}
