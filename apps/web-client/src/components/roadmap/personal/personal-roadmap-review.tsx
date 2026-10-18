'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Eye, EyeOff } from 'lucide-react';
import type { PersonalRoadmapView, RoadmapItem } from '@lms/types';
import { Button } from '@/components/ui/button';
import { PublicState } from '@/components/shared/public-page';
import { personalItemHref, personalReviewItems, personalReviewScope, personalSelectedPlacements } from './personal-learning';
import { orderedRoadmapGroups } from '../roadmap-group-order';

export function PersonalRoadmapReview({ view, items, mode, initialNode, onScopeChange, contentLoading = false }: { view: PersonalRoadmapView; items: RoadmapItem[]; mode: 'questions' | 'knowledge'; initialNode?: string; onScopeChange?: (value: string) => void; contentLoading?: boolean }) {
  const [scopeValue, setScopeValue] = useState(initialNode ? `node:${initialNode}` : 'current');
  const [topic, setTopic] = useState('all');
  const scope = personalReviewScope(scopeValue);
  const rows = personalReviewItems(view, items, scope);
  const itemTopics = (item: RoadmapItem) => item.tags?.length ? item.tags : item.provenance.topic ? [item.provenance.topic] : [];
  const topics = [...new Set(rows.flatMap(row => itemTopics(row.item)))].sort();
  const filtered = topic === 'all' ? rows : rows.filter(row => itemTopics(row.item).includes(topic));
  const currentOnRoute = personalSelectedPlacements(view).some(p => p.id === view.progress.cursorPlacementId);
  const labels = new Map(items.map(item => [item.id, item.title]));
  const questions = (() => {
    const seen = new Set<string>();
    return filtered.flatMap(row => (row.item.content.reviewQuestions ?? []).flatMap(question => {
      const key = `${row.item.id}:${question.id}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ ...row, question, key }];
    }));
  })();
  return <section className="space-y-6" aria-label={mode === 'questions' ? 'Ôn tập câu hỏi' : 'Kiến thức trọng tâm'}>
    <div className="space-y-4 rounded-2xl border border-border/80 bg-card/80 p-4 md:p-5">
      <div><h2 className="text-lg font-semibold">{mode === 'questions' ? 'Ôn tập câu hỏi & phỏng vấn' : 'Kiến thức trọng tâm'}</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">{mode === 'questions' ? 'Tự suy nghĩ trước khi mở đáp án. Câu hỏi giữ nguyên từ Item gốc.' : 'Đọc lại ý chính và ví dụ từ các Item đã publish.'} Tự ôn không lưu lượt tự ôn hay đánh giá năng lực; tiến độ học không tự thay đổi.</p></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-2 text-sm font-medium">Phạm vi ôn tập<select aria-label="Phạm vi ôn tập" value={scopeValue} onChange={event => { setScopeValue(event.target.value); setTopic('all'); onScopeChange?.(event.target.value); }} className="min-h-11 min-w-0 rounded-xl border border-border bg-background px-3">
          <option value="current">Từ đầu đến vị trí đã lưu</option><option value="all">Toàn bộ tuyến đã chọn</option>
          <optgroup label="Theo giai đoạn">{orderedRoadmapGroups(view.document.groups).map(group => <option key={group.id} value={`stage:${group.id}`}>{group.title}</option>)}</optgroup>
          <optgroup label="Theo Node">{view.document.placements.map(p => <option key={p.id} value={`node:${p.id}`}>{p.ref.kind === 'CANONICAL' ? labels.get(p.ref.itemId) ?? p.context : view.document.privateItems.find(item => item.id === (p.ref.kind === 'PRIVATE' ? p.ref.privateItemId : ''))?.title ?? p.context}</option>)}</optgroup>
        </select></label>
        <label className="grid gap-2 text-sm font-medium">Chủ đề<select aria-label="Chủ đề" value={topic} onChange={event => setTopic(event.target.value)} className="min-h-11 min-w-0 rounded-xl border border-border bg-background px-3"><option value="all">Tất cả chủ đề</option>{topics.map(tag => <option key={tag} value={tag}>{tag}</option>)}</select></label>
      </div>
      <p className="text-xs leading-5 text-muted-foreground">Phạm vi dùng tuyến và vị trí đã lưu, không có nghĩa mọi Node trước đó đã hoàn thành. Mục riêng và Item không còn publish được giữ trong lộ trình nhưng không đưa vào bản ôn tập chuẩn.</p>
    </div>
    {contentLoading && (mode === 'questions' ? questions.length === 0 : !filtered.some(row => row.item.content.coreIdeas.length || row.item.content.examples?.length)) ? <PublicState variant="loading" title="Đang tải Item trong phạm vi ôn tập" /> : scope.kind === 'CURRENT' && !currentOnRoute ? <PublicState title="Chưa có vị trí học trên tuyến đã chọn" description="Mở một Item và lưu tiến độ để đặt vị trí hiện tại, hoặc chọn một Node / giai đoạn để ôn tập." /> : mode === 'questions' ? questions.length ? <QuestionDeck key={`${scopeValue}:${topic}:${view.progress.progressRevision}:${questions.length}`} questions={questions} planId={view.id} /> : <PublicState title="Chưa có câu hỏi trong phạm vi này" description="Chọn Node hoặc giai đoạn khác. Chỉ câu hỏi đã publish được hiển thị." /> : filtered.some(row => row.item.content.coreIdeas.length || row.item.content.examples?.length) ? <div className="space-y-8">{filtered.map(row => <article key={row.item.id} className="space-y-4 rounded-2xl border border-border/80 bg-card/80 p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-medium text-muted-foreground">{row.stage}</p><h3 className="mt-1 text-lg font-bold">{row.item.title}</h3></div><Button asChild variant="outline" size="sm"><Link prefetch={false} href={personalItemHref(view.id, row.placement.id)}><BookOpen aria-hidden="true" />Học chi tiết</Link></Button></div>
      {row.item.content.coreIdeas.map(idea => <section key={idea.id} className="space-y-2"><h4 className="font-semibold">{idea.title}</h4><p className="whitespace-pre-wrap break-words text-sm leading-7">{idea.explanation}</p></section>)}
      {!!row.item.content.examples?.length && <details className="rounded-xl border border-border/70 bg-background/70 p-4"><summary className="cursor-pointer font-medium">Ví dụ ({row.item.content.examples.length})</summary><div className="mt-4 space-y-5">{row.item.content.examples.map((example, index) => <section key={index} className="space-y-2"><h4 className="font-semibold">{example.title}</h4><p className="whitespace-pre-wrap break-words text-sm leading-7">{example.explanation}</p>{example.code && <pre tabIndex={0} aria-label={`Mã nguồn: ${example.title}`} className="max-w-full overflow-x-auto rounded-lg bg-muted p-3 text-xs focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary/50"><code>{example.code}</code></pre>}{example.expectedResult && <p className="whitespace-pre-wrap break-words text-sm"><strong>Kết quả:</strong> {example.expectedResult}</p>}</section>)}</div></details>}
    </article>)}</div> : <PublicState title="Chưa có kiến thức trong phạm vi này" description="Chọn Node hoặc giai đoạn khác để đọc nội dung đã publish." />}
  </section>;
}

type QuestionRow = ReturnType<typeof personalReviewItems>[number] & { question: NonNullable<RoadmapItem['content']['reviewQuestions']>[number]; key: string };
function QuestionDeck({ questions, planId }: { questions: QuestionRow[]; planId: string }) {
  const [index, setIndex] = useState(0);
  const [reveal, setReveal] = useState(false);
  const row = questions[Math.min(index, questions.length - 1)];
  const move = (next: number) => { setIndex(next); setReveal(false); };
  return <article className="space-y-5 rounded-2xl border border-primary/20 bg-card/90 p-5 md:p-7">
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">{row.stage} · <Link prefetch={false} href={personalItemHref(planId, row.placement.id)} className="font-semibold text-primary underline underline-offset-4">{row.item.title}</Link></p><p aria-live="polite" className="text-sm font-medium tabular-nums">Câu {index + 1} / {questions.length}</p></div>
    <h3 className="whitespace-pre-wrap break-words text-lg font-semibold leading-8">{row.question.prompt}</h3>
    {!!row.question.options?.length && <ol className="list-inside list-[upper-alpha] space-y-2 text-sm">{row.question.options.map((option, i) => <li key={i}>{option}</li>)}</ol>}
    <Button type="button" variant="outline" aria-expanded={reveal} aria-controls="review-answer" onClick={() => setReveal(value => !value)}>{reveal ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}{reveal ? 'Ẩn đáp án' : 'Mở đáp án'}</Button>
    <div id="review-answer" hidden={!reveal} className="space-y-3 rounded-xl bg-primary/5 p-4"><h4 className="font-semibold">Đáp án</h4><p className="whitespace-pre-wrap break-words text-sm leading-7">{row.question.answer}</p>{row.question.explanation && <p className="whitespace-pre-wrap break-words text-sm leading-7 text-muted-foreground">{row.question.explanation}</p>}</div>
    <nav aria-label="Điều hướng câu hỏi" className="flex items-center justify-between gap-3 border-t border-border/70 pt-4"><Button type="button" variant="outline" disabled={index === 0} onClick={() => move(index - 1)}><ArrowLeft aria-hidden="true" />Câu trước</Button><Button type="button" variant="outline" disabled={index >= questions.length - 1} onClick={() => move(index + 1)}>Câu sau<ArrowRight aria-hidden="true" /></Button></nav>
  </article>;
}
