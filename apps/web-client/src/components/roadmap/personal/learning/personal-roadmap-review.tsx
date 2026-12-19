'use client';

import Link from 'next/link';
import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import type { PersonalRoadmapView, RoadmapItem } from '@lms/types';
import { Button } from '@/components/ui/button';
import { SoftSelect } from '@/components/ui/soft-select';
import { PublicState } from '@/components/shared/public-page';
import { RoadmapQuestionBank } from '@/components/roadmap/reader/roadmap-question-bank';
import { RoadmapRichText } from '@/components/roadmap/reader/roadmap-rich-text';
import { personalItemHref, personalReviewItems, personalReviewScope, personalSelectedPlacements } from './personal-learning';
import { orderedRoadmapGroups } from '../../roadmap-group-order';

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
  const scopeOptions = [
    { value: 'current', label: 'Từ đầu đến vị trí đã lưu' },
    { value: 'all', label: 'Toàn bộ tuyến đã chọn' },
    ...orderedRoadmapGroups(view.document.groups).map(group => ({ value: `stage:${group.id}`, label: group.title, group: 'Theo giai đoạn' })),
    ...view.document.placements.map(p => ({
      value: `node:${p.id}`,
      label: p.ref.kind === 'CANONICAL'
        ? labels.get(p.ref.itemId) ?? p.context
        : view.document.privateItems.find(item => item.id === (p.ref.kind === 'PRIVATE' ? p.ref.privateItemId : ''))?.title ?? p.context,
      group: 'Theo Node',
    })),
  ];
  const topicOptions = [{ value: 'all', label: 'Tất cả chủ đề' }, ...topics.map(tag => ({ value: tag, label: tag }))];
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
    <div className="space-y-4 rounded-2xl border border-border/80 bg-card/90 p-5 md:p-6 shadow-2xs backdrop-blur-xs">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-foreground">{mode === 'questions' ? 'Ôn tập câu hỏi & phỏng vấn' : 'Kiến thức trọng tâm'}</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{mode === 'questions' ? 'Tự suy nghĩ trước khi mở đáp án. Câu hỏi giữ nguyên từ Item gốc.' : 'Đọc lại ý chính và ví dụ từ các Item đã publish.'} Tự ôn không lưu lượt tự ôn hay đánh giá năng lực; tiến độ học không tự thay đổi.</p>
      </div>
      <div className="grid gap-3.5 sm:grid-cols-2 pt-1">
        <label className="grid gap-2 text-sm font-semibold text-foreground">Phạm vi ôn tập
          <SoftSelect
            aria-label="Phạm vi ôn tập"
            value={scopeValue}
            onValueChange={value => { setScopeValue(value); setTopic('all'); onScopeChange?.(value); }}
            options={scopeOptions}
          />
        </label>
        <label className="grid gap-2 text-sm font-semibold text-foreground">Chủ đề
          <SoftSelect aria-label="Chủ đề" value={topic} onValueChange={setTopic} options={topicOptions} />
        </label>
      </div>
      <p className="text-xs leading-5 text-muted-foreground/80">Phạm vi dùng tuyến và vị trí đã lưu, không có nghĩa mọi Node trước đó đã hoàn thành. Mục riêng và Item không còn publish được giữ trong lộ trình nhưng không đưa vào bản ôn tập chuẩn.</p>
    </div>
    {contentLoading && (mode === 'questions' ? questions.length === 0 : !filtered.some(row => row.item.content.coreIdeas.length || row.item.content.examples?.length)) ? <PublicState variant="loading" title="Đang tải Item trong phạm vi ôn tập" /> : scope.kind === 'CURRENT' && !currentOnRoute ? <PublicState title="Chưa có vị trí học trên tuyến đã chọn" description="Mở một Item và lưu tiến độ để đặt vị trí hiện tại, hoặc chọn một Node / giai đoạn để ôn tập." /> : mode === 'questions' ? questions.length ? <RoadmapQuestionBank key={`${scopeValue}:${topic}:${view.progress.progressRevision}:${questions.map(question => question.key).join('|')}`} initialMode="individual" questions={questions.map(row => ({ key: row.key, prompt: row.question.prompt, answer: row.question.answer, explanation: row.question.explanation, options: row.question.options, correctOption: row.question.correctOption, stage: row.stage, itemTitle: row.item.title, itemHref: personalItemHref(view.id, row.placement.id) }))} /> : <PublicState title="Chưa có câu hỏi trong phạm vi này" description="Chọn Node hoặc giai đoạn khác. Chỉ câu hỏi đã publish được hiển thị." /> : filtered.some(row => row.item.content.coreIdeas.length || row.item.content.examples?.length) ? <div className="space-y-6">{filtered.map(row => <article key={row.item.id} className="space-y-4 rounded-2xl border border-border/80 bg-card/90 p-5 md:p-6 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/50 pb-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-primary">{row.stage}</p><h3 className="mt-1 text-lg font-bold text-foreground">{row.item.title}</h3></div><Button asChild variant="outline" size="sm" className="rounded-xl font-medium"><Link prefetch={false} href={personalItemHref(view.id, row.placement.id)}><BookOpen aria-hidden="true" className="mr-1.5 size-4" />Học chi tiết</Link></Button></div>
      {row.item.content.coreIdeas.map(idea => <section key={idea.id} className="space-y-1.5 rounded-xl bg-background/50 border border-border/40 p-4"><h4 className="font-bold text-foreground text-sm sm:text-base">{idea.title}</h4><RoadmapRichText text={idea.explanation} /></section>)}
      {!!row.item.content.examples?.length && <div className="space-y-3">{row.item.content.examples.map((example, index) => <section key={index} className="space-y-3 rounded-xl border border-border/70 bg-background/70 p-4"><h4 className="font-semibold text-sm text-foreground">{example.title}</h4><RoadmapRichText text={example.explanation} />{(example.code || example.expectedResult) && <details className="rounded-lg border border-border/60 bg-card/60"><summary className="flex min-h-11 cursor-pointer items-center px-3 py-2 text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{example.code ? 'Mở lời giải' : 'Mở kết quả mong đợi'}</summary><div className="space-y-3 border-t border-border/50 p-3.5">{example.code && <pre tabIndex={0} aria-label={`Mã nguồn: ${example.title}`} className="max-w-full overflow-x-auto rounded-xl bg-slate-950 p-3.5 text-xs font-mono text-slate-100 shadow-inner focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-primary/50"><code>{example.code}</code></pre>}{example.expectedResult && <div className="rounded-lg border border-border/40 bg-muted/40 p-2.5 text-xs text-muted-foreground"><strong className="text-foreground">Kết quả:</strong> <RoadmapRichText text={example.expectedResult} /></div>}</div></details>}</section>)}</div>}
    </article>)}</div> : <PublicState title="Chưa có kiến thức trong phạm vi này" description="Chọn Node hoặc giai đoạn khác để đọc nội dung đã publish." />}
  </section>;
}

