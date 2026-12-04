'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { RoadmapRichText } from './roadmap-rich-text';

export interface RoadmapQuestionEntry {
  key: string;
  prompt: string;
  answer: string;
  explanation?: string;
  options?: string[];
  stage?: string;
  itemTitle?: string;
  itemHref?: string;
}

export type RoadmapQuestionMode = 'individual' | 'all' | 'random';

export function shuffleQuestionRows<T>(rows: T[], random: () => number = Math.random): T[] {
  const shuffled = [...rows];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const randomIndex = Math.min(index, Math.max(0, Math.floor(random() * (index + 1))));
    [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex]!, shuffled[index]!];
  }
  return shuffled;
}

const modes: Array<{ value: RoadmapQuestionMode; label: string }> = [
  { value: 'individual', label: 'Từng câu' },
  { value: 'all', label: 'Tất cả' },
  { value: 'random', label: 'Ngẫu nhiên' },
];

function QuestionCard({ row, number }: { row: RoadmapQuestionEntry; number: number }) {
  return <article className="min-w-0 space-y-4 rounded-2xl border border-border/70 bg-card/80 p-4 sm:p-5">
    {row.itemTitle && <p className="text-sm font-medium text-muted-foreground">{row.stage ? `${row.stage} · ` : ''}{row.itemHref ? <Link prefetch={false} href={row.itemHref} className="font-bold text-primary underline underline-offset-4 hover:text-primary/80">{row.itemTitle}</Link> : <span className="font-bold text-foreground">{row.itemTitle}</span>}</p>}
    <div className="space-y-2"><span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Câu hỏi {number}</span><RoadmapRichText text={row.prompt} /></div>
    {!!row.options?.length && <ol className="list-[upper-alpha] space-y-2 pl-6 text-sm">{row.options.map((option, index) => <li key={index} className="rounded-lg border border-border/60 bg-background/70 px-3 py-2.5"><RoadmapRichText text={option} /></li>)}</ol>}
    <details className="group rounded-xl border border-emerald-500/25 bg-emerald-500/[0.04]">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Eye className="size-4 group-open:hidden" aria-hidden="true" /><EyeOff className="hidden size-4 group-open:block" aria-hidden="true" />
        <span className="group-open:hidden">Mở đáp án</span><span className="hidden group-open:inline">Ẩn đáp án</span>
      </summary>
      <div className="space-y-3 border-t border-emerald-500/15 p-4"><RoadmapRichText text={row.answer} />{row.explanation && <div className="border-t border-emerald-500/15 pt-3 text-sm text-muted-foreground"><RoadmapRichText text={row.explanation} /></div>}</div>
    </details>
  </article>;
}

export function RoadmapQuestionBank({ questions, initialMode = 'all' }: { questions: RoadmapQuestionEntry[]; initialMode?: RoadmapQuestionMode }) {
  const [mode, setMode] = useState(initialMode);
  const [randomRows, setRandomRows] = useState(() => initialMode === 'random' ? shuffleQuestionRows(questions) : [] as RoadmapQuestionEntry[]);
  const [index, setIndex] = useState(0);
  const [randomOffset, setRandomOffset] = useState(0);
  const [randomGroupNumber, setRandomGroupNumber] = useState(1);
  const [groupSize, setGroupSize] = useState(5);
  const randomGroup = randomRows.slice(randomOffset, randomOffset + groupSize);
  const row = questions[index];
  const selectRandomMode = () => {
    if (!randomRows.length) startRandomRound();
    setMode('random');
  };
  const selectGroupSize = (size: number) => {
    setGroupSize(size);
    setRandomOffset(0);
    setRandomGroupNumber(1);
  };
  const startRandomRound = () => { setRandomRows(shuffleQuestionRows(questions)); setRandomOffset(0); setRandomGroupNumber(1); };
  const startNewRandomRound = () => { startRandomRound(); setMode('random'); };

  return <div className="space-y-4">
    <div role="group" aria-label="Chế độ câu hỏi" className="flex flex-wrap gap-2">
      {modes.map(option => <Button key={option.value} type="button" variant={mode === option.value ? 'default' : 'outline'} aria-pressed={mode === option.value} disabled={option.value === 'random' && mode === 'random'} onClick={() => option.value === 'random' ? selectRandomMode() : setMode(option.value)}>{option.label}</Button>)}
    </div>
    {mode === 'all' ? <div className="space-y-3">{questions.map((question, questionIndex) => <QuestionCard key={question.key} row={question} number={questionIndex + 1} />)}</div> : mode === 'individual' && row ? <>
      <QuestionCard key={row.key} row={row} number={index + 1} />
      <nav aria-label="Điều hướng câu hỏi" className="flex items-center justify-between gap-3 border-t border-border/70 pt-4">
        <Button type="button" variant="outline" disabled={index === 0} onClick={() => setIndex(index - 1)}><ArrowLeft aria-hidden="true" className="mr-1.5 size-4" />Câu trước</Button>
        <span aria-live="polite" className="text-xs font-bold tabular-nums text-muted-foreground">Câu {index + 1} / {questions.length}</span>
        <Button type="button" variant="outline" disabled={index >= questions.length - 1} onClick={() => setIndex(index + 1)}>Câu sau<ArrowRight aria-hidden="true" className="ml-1.5 size-4" /></Button>
      </nav>
    </> : null}
    {mode === 'random' && <div className="space-y-4">
      <div role="group" aria-label="Số câu trong nhóm" className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium text-muted-foreground">Số câu mỗi nhóm:</span>
        {[5, 10].map(size => <Button key={size} type="button" size="sm" variant={groupSize === size ? 'default' : 'outline'} aria-pressed={groupSize === size} onClick={() => selectGroupSize(size)}>{size} câu</Button>)}
        {randomRows.length > 0 && <Button type="button" size="sm" variant="ghost" onClick={startNewRandomRound}>Trộn lại</Button>}
      </div>
      {!randomRows.length && <Button type="button" onClick={startRandomRound}>Bắt đầu lượt ngẫu nhiên</Button>}
      {randomGroup.length > 0 && <div className="space-y-3" aria-label={`Nhóm ${randomGroup.length} câu hỏi`}>{randomGroup.map((question, questionIndex) => <QuestionCard key={question.key} row={question} number={randomOffset + questionIndex + 1} />)}</div>}
      <nav aria-label="Điều hướng nhóm câu hỏi ngẫu nhiên" className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
        {randomRows.length > 0 && <><span aria-live="polite" className="text-xs font-bold tabular-nums text-muted-foreground">Nhóm {randomGroupNumber} · {randomGroup.length} câu trong nhóm</span>
        {randomOffset + randomGroup.length < randomRows.length ? <Button type="button" variant="outline" onClick={() => { setRandomOffset(offset => offset + randomGroup.length); setRandomGroupNumber(number => number + 1); }}>Nhóm câu tiếp theo<ArrowRight aria-hidden="true" className="ml-1.5 size-4" /></Button> : <div role="status" className="flex flex-wrap items-center gap-3"><span className="text-sm font-medium text-emerald-700">Đã xem hết câu hỏi trong lượt ngẫu nhiên này.</span><Button type="button" variant="outline" onClick={startNewRandomRound}>Bắt đầu lượt mới</Button></div>}</>}
      </nav>
    </div>}
    {mode !== 'all' && !questions.length && <p role="status" className="text-sm text-muted-foreground">Chưa có câu hỏi trong phạm vi này.</p>}
  </div>;
}
