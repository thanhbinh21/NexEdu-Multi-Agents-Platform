'use client';

import { useId, useState } from 'react';
import { Plus } from 'lucide-react';
import type { PersonalPrivateItem, PersonalRoadmapDocument } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { personalPrivateItemFormSchema } from '@/lib/schemas/personal-roadmap';

export function PersonalItemForm({ document, onAdd, item: existingItem, onCancel }: { document: PersonalRoadmapDocument; onAdd: (item: PersonalPrivateItem) => void; item?: PersonalPrivateItem; onCancel?: () => void }) {
  const formId = useId();
  const [title, setTitle] = useState(existingItem?.title ?? '');
  const [description, setDescription] = useState(existingItem?.description ?? '');
  const [url, setUrl] = useState(existingItem?.link?.kind === 'EXTERNAL' ? existingItem.link.url : '');
  const [error, setError] = useState('');
  const historicalLink = existingItem?.link?.kind === 'HISTORICAL' ? existingItem.link : undefined;
  const activePrivateCount = new Set(document.placements.flatMap(placement => placement.ref.kind === 'PRIVATE' ? [placement.ref.privateItemId] : [])).size;
  function submit(event: React.FormEvent) {
    event.preventDefault();
    const normalized = url.trim();
    const parsed = personalPrivateItemFormSchema.safeParse({ title, description, url: normalized });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Kiểm tra lại thông tin.'); return; }
    const item: PersonalPrivateItem = { id: existingItem?.id ?? crypto.randomUUID(), title: parsed.data.title, description: parsed.data.description, ...(historicalLink ? { link: historicalLink } : parsed.data.url ? { link: { kind: 'EXTERNAL' as const, url: parsed.data.url } } : {}) };
    onAdd(item);
    if (!existingItem) { setTitle(''); setDescription(''); setUrl(''); }
    setError('');
  }
  return <form className="space-y-3 rounded-xl border border-border p-4" onSubmit={submit}>
    <h3 className="font-semibold">{existingItem ? 'Chỉnh sửa mục riêng tư' : 'Tạo mục riêng tư'}</h3>
    <p className="text-sm text-muted-foreground">Ghi chú hoặc tài nguyên cá nhân này chỉ thuộc lộ trình của bạn; nội dung không thay đổi catalog NexEdu.</p>
    <label className="grid gap-1 text-sm font-medium" htmlFor={`${formId}-title`}>Tên<Input id={`${formId}-title`} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} required aria-invalid={!!error} aria-describedby={error ? `${formId}-error` : undefined} /></label>
    <label className="grid gap-1 text-sm font-medium" htmlFor={`${formId}-description`}>Mô tả<textarea id={`${formId}-description`} className="min-h-20 rounded-xl border border-border bg-background p-3" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={5000} /></label>
    {historicalLink ? <p className="break-all text-sm text-muted-foreground">Liên kết lịch sử đã xác minh được giữ nguyên: {historicalLink.path}</p> : <label className="grid gap-1 text-sm font-medium" htmlFor={`${formId}-link`}>Liên kết HTTPS tùy chọn<Input id={`${formId}-link`} type="url" value={url} onChange={(event) => setUrl(event.target.value)} maxLength={2048} placeholder="https://…" aria-invalid={!!error} aria-describedby={error ? `${formId}-error` : undefined} /></label>}
    {error && <p id={`${formId}-error`} role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex flex-wrap gap-2"><Button type="submit" disabled={!existingItem && activePrivateCount >= 500}>{!existingItem && <Plus aria-hidden="true" />}{existingItem ? 'Áp dụng vào bản nháp' : 'Thêm vào lộ trình'}</Button>{onCancel && <Button type="button" variant="outline" onClick={onCancel}>Hủy</Button>}</div>
  </form>;
}
