'use client';

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { KnowledgeLearningReference, KnowledgeSource, KnowledgeUnitContent } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';

export function UnitLearningReferencesEditor({ content, sources, onChange }: {
  content: KnowledgeUnitContent;
  sources: KnowledgeSource[];
  onChange: (content: KnowledgeUnitContent) => void;
}) {
  const references = content.learningReferences ?? [];
  const update = (next: KnowledgeLearningReference[]) => onChange({ ...content, learningReferences: next });
  const patch = (index: number, next: Partial<KnowledgeLearningReference>) => update(references.map((ref, i) => i === index ? { ...ref, ...next } : ref));
  const move = (index: number, offset: number) => {
    const next = [...references];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    update(next);
  };
  const fieldClass = 'w-full rounded-md border bg-background px-3 py-2 text-sm';
  return <section className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold">Tài liệu giúp hiểu Unit ({references.length})</h3><p className="text-xs text-muted-foreground">Sắp theo giá trị giải thích. Nguồn cần loại và ngôn ngữ trong danh mục nguồn.</p></div><Button type="button" size="sm" variant="outline" onClick={() => update([...references, { sourceId: '', supports: '', coreIdeaIds: [] }])}><Plus className="size-4" />Thêm tài liệu học</Button></div>
    {references.map((ref, index) => <article key={index} className="space-y-3 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2"><h4 className="text-sm font-semibold">Tài liệu học {index + 1}</h4><div className="flex gap-1">
        <Button type="button" size="icon-sm" variant="ghost" aria-label={`Đưa tài liệu ${index + 1} lên`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp /></Button>
        <Button type="button" size="icon-sm" variant="ghost" aria-label={`Đưa tài liệu ${index + 1} xuống`} disabled={index === references.length - 1} onClick={() => move(index, 1)}><ArrowDown /></Button>
        <Button type="button" size="icon-sm" variant="ghost" aria-label={`Xóa tài liệu học ${index + 1}`} onClick={() => update(references.filter((_, i) => i !== index))}><Trash2 /></Button>
      </div></div>
      <label className="block space-y-1 text-sm font-medium"><span>Nguồn học</span><Select aria-label={`Nguồn học ${index + 1}`} className={fieldClass} value={ref.sourceId} onChange={event => {
        const source = sources.find(item => item.id === event.target.value);
        patch(index, { sourceId: event.target.value, ...(source?.type !== 'VIDEO' ? { startSeconds: undefined, endSeconds: undefined } : {}) });
      }}><option value="">Chọn nguồn đã đăng ký</option>{sources.filter(source => source.category !== 'FRAMEWORK').map(source => <option key={source.id} value={source.id}>{source.title} · {source.type ?? 'chưa phân loại'}</option>)}</Select></label>
      <label className="block space-y-1 text-sm font-medium"><span>Giúp hiểu phần nào</span><textarea aria-label={`Nội dung hỗ trợ ${index + 1}`} rows={2} className={fieldClass} value={ref.supports} onChange={event => patch(index, { supports: event.target.value })} /></label>
      <fieldset className="space-y-1"><legend className="text-sm font-medium">Ý kiến thức được hỗ trợ</legend>{content.coreIdeas.map(idea => <label key={idea.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ref.coreIdeaIds.includes(idea.id)} onChange={event => patch(index, { coreIdeaIds: event.target.checked ? [...ref.coreIdeaIds, idea.id] : ref.coreIdeaIds.filter(id => id !== idea.id) })} />{idea.title}</label>)}</fieldset>
      <label className="block space-y-1 text-sm font-medium"><span>Chương/phần nên học (tùy chọn)</span><input aria-label={`Phần nên học ${index + 1}`} className={fieldClass} value={ref.section ?? ''} onChange={event => patch(index, { section: event.target.value || undefined })} /></label>
      {sources.find(source => source.id === ref.sourceId)?.type === 'VIDEO' ? <div className="grid gap-3 sm:grid-cols-2">{(['startSeconds', 'endSeconds'] as const).map(key => <label key={key} className="block space-y-1 text-sm font-medium"><span>{key === 'startSeconds' ? 'Bắt đầu (giây)' : 'Kết thúc (giây, tùy chọn)'}</span><input type="number" min={0} aria-label={`${key === 'startSeconds' ? 'Bắt đầu' : 'Kết thúc'} video ${index + 1}`} className={fieldClass} value={ref[key] ?? ''} onChange={event => patch(index, { [key]: event.target.value === '' ? undefined : Number(event.target.value) })} /></label>)}</div> : null}
    </article>)}
  </section>;
}
