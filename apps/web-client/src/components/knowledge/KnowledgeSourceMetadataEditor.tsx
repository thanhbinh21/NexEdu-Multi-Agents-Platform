'use client';

import { KNOWLEDGE_SOURCE_TYPES, type KnowledgeSource } from '@lms/types';
import { Select } from '@/components/ui/select';

export function KnowledgeSourceMetadataEditor({ source, onChange }: { source: KnowledgeSource; onChange: (source: KnowledgeSource) => void }) {
  const fieldClass = 'h-9 w-full rounded-md border bg-background px-3 text-sm';
  return <div className="grid gap-2 sm:col-span-2 sm:grid-cols-2">
    <label className="space-y-1 text-sm"><span>Loại tài liệu</span><Select aria-label={`Loại tài liệu ${source.id}`} className={fieldClass} value={source.type ?? ''} onChange={event => onChange({ ...source, type: event.target.value ? event.target.value as KnowledgeSource['type'] : undefined, ...(event.target.value !== 'VIDEO' ? { durationSeconds: undefined } : {}) })}><option value="">Chưa phân loại</option>{KNOWLEDGE_SOURCE_TYPES.map(type => <option key={type}>{type}</option>)}</Select></label>
    <label className="space-y-1 text-sm"><span>Ngôn ngữ tài liệu</span><input aria-label={`Ngôn ngữ tài liệu ${source.id}`} className={fieldClass} placeholder="vi / en" value={source.language ?? ''} onChange={event => onChange({ ...source, language: event.target.value || undefined })} /></label>
    <label className="space-y-1 text-sm"><span>Mục đích nguồn</span><Select aria-label={`Mục đích nguồn ${source.id}`} className={fieldClass} value={source.category ?? 'KNOWLEDGE'} onChange={event => onChange({ ...source, category: event.target.value as KnowledgeSource['category'] })}><option value="KNOWLEDGE">Tài liệu kiến thức</option><option value="FRAMEWORK">Khung năng lực / taxonomy</option></Select></label>
    {source.type === 'VIDEO' ? <label className="space-y-1 text-sm"><span>Thời lượng video (giây, nếu đã xác minh)</span><input type="number" min={1} aria-label={`Thời lượng video ${source.id}`} className={fieldClass} value={source.durationSeconds ?? ''} onChange={event => onChange({ ...source, durationSeconds: event.target.value === '' ? undefined : Number(event.target.value) })} /></label> : null}
  </div>;
}
