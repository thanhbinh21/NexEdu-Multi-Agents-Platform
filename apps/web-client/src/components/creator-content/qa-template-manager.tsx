'use client';

import { useRef, useState } from 'react';
import { createQaReplyTemplateAction, updateQaReplyTemplateAction, deleteQaReplyTemplateAction, listQaReplyTemplatesAction, type QaReplyTemplate } from '@/app/actions/qa';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/components/ui/toast';

export function QaTemplateManager({ open, onClose, templates, onChanged }: { open: boolean; onClose: () => void; templates: QaReplyTemplate[]; onChanged: (templates: QaReplyTemplate[]) => void }) {
  const [selected, setSelected] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const pending = useRef(false);
  async function mutate(remove = false) {
    if (pending.current || (!remove && (!title.trim() || !content.trim()))) return;
    pending.current = true;
    setBusy(true);
    setNotice('');
    try {
      const response = remove ? await deleteQaReplyTemplateAction(selected) : selected ? await updateQaReplyTemplateAction(selected, { title: title.trim(), content: content.trim() }) : await createQaReplyTemplateAction({ title: title.trim(), content: content.trim() });
      if (!response.success) { setNotice('Chưa lưu được thay đổi. Nội dung đang nhập vẫn được giữ.'); return; }
      const result = await listQaReplyTemplatesAction();
      if (result.success && result.data) onChanged(result.data.items);
      if (remove) { setSelected(''); setTitle(''); setContent(''); }
      else if (response.data && 'id' in response.data) setSelected(String(response.data.id));
      toast('success', remove ? 'Đã xóa mẫu trả lời.' : 'Đã lưu mẫu trả lời.');
    } catch { setNotice('Chưa lưu được thay đổi. Nội dung đang nhập vẫn được giữ.'); }
    finally { pending.current = false; setBusy(false); }
  }
  return <Dialog open={open} onOpenChange={(next) => { if (!next && !busy) onClose(); }} aria-labelledby="qa-templates-title"><DialogContent onClose={busy ? undefined : onClose} className="max-h-[85dvh] overflow-y-auto"><DialogTitle id="qa-templates-title">Mẫu trả lời nhanh</DialogTitle><p className="mt-1 text-xs text-muted-foreground">Mẫu chỉ được chèn vào bản nháp. Bạn xem lại trước khi gửi.</p>
    <div className="mt-4 flex flex-col gap-3"><label className="flex flex-col gap-1 text-sm font-medium">Chọn mẫu<select value={selected} disabled={busy} className="h-10 rounded-lg border border-border bg-background px-3" onChange={(event) => { const template = templates.find((item) => item.id === event.target.value); setSelected(template?.id ?? ''); setTitle(template?.title ?? ''); setContent(template?.content ?? ''); setNotice(''); }}><option value="">Tạo mẫu mới</option>{templates.map((template) => <option key={template.id} value={template.id}>{template.title}</option>)}</select></label>
      <label className="flex flex-col gap-1 text-sm font-medium">Tên mẫu<Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={100} disabled={busy} /></label><label className="flex flex-col gap-1 text-sm font-medium">Nội dung<Textarea value={content} onChange={(event) => setContent(event.target.value)} maxLength={5000} rows={6} disabled={busy} /></label>
      {notice ? <p role="alert" className="text-sm text-destructive">{notice}</p> : null}<div className="flex justify-end gap-2">{selected ? <Button variant="destructive" disabled={busy} onClick={() => void mutate(true)}>Xóa mẫu</Button> : null}<Button loading={busy} disabled={busy || !title.trim() || !content.trim()} onClick={() => void mutate()}>Lưu mẫu</Button></div>
    </div></DialogContent></Dialog>;
}
