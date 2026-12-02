'use client';

import { useRef, useState } from 'react';
import { ChevronDown, MessageSquareText, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from '@/components/ui/toast';

export function QaReplyComposer({ questionId, value, onChange, onSubmit, busy, disabledReason, templates, onManageTemplates }: {
  questionId: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  busy: boolean;
  disabledReason?: string;
  templates: Array<{ id: string; name: string; content: string }>;
  onManageTemplates: () => void;
}) {
  const editor = useRef<HTMLTextAreaElement>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const disabled = busy || Boolean(disabledReason);

  return (
    <form className="shrink-0 border-t border-border/60 bg-background/90 p-2" onSubmit={(event) => { event.preventDefault(); if (!disabled && value.trim()) onSubmit(); }}>
      {disabledReason ? <p role="status" className="mb-2 text-sm text-muted-foreground">{disabledReason}</p> : null}
      <div className="overflow-hidden rounded-xl border border-border/70 bg-background">
        <div className="flex flex-wrap items-center gap-2 border-b border-border/50 px-3 py-2">
          <Popover open={templatesOpen} onOpenChange={setTemplatesOpen}>
            <PopoverTrigger asChild><Button type="button" size="sm" variant="outline" className="h-9 gap-2 px-3 text-sm"><MessageSquareText className="size-4" aria-hidden="true" />Mẫu trả lời nhanh<ChevronDown className="size-4" aria-hidden="true" /></Button></PopoverTrigger>
            <PopoverContent side="top" align="start" aria-label="Mẫu trả lời nhanh" className="flex max-h-[min(24rem,60dvh)] w-[min(24rem,calc(100vw-2rem))] flex-col gap-2 overflow-y-auto p-3">
              <div className="px-1 pb-1"><h3 className="text-sm font-semibold">Chọn mẫu trả lời</h3><p className="mt-1 text-xs text-muted-foreground">Chọn một mẫu để chèn vào bản nháp.</p></div>
              {templates.map((template) => <Button key={template.id} type="button" variant="ghost" disabled={disabled} title={template.content} className="h-auto min-h-16 w-full flex-col items-start justify-start gap-1 rounded-lg border border-border/60 bg-muted/30 px-3 py-2.5 whitespace-normal text-left" onClick={() => {
                const combined = [value, template.content].filter(Boolean).join('\n\n');
                if (combined.length > 5000) { toast('error', 'Bản nháp và mẫu vượt quá 5.000 ký tự. Hãy rút gọn trước khi chèn.'); return; }
                onChange(combined);
                setTemplatesOpen(false);
                editor.current?.focus();
              }}><span className="w-full break-words text-sm font-semibold">{template.name}</span><span className="line-clamp-2 w-full break-words text-xs font-normal leading-5 text-muted-foreground">{template.content}</span></Button>)}
              {!templates.length ? <p className="px-2 py-3 text-sm text-muted-foreground">Chưa có mẫu trả lời. Bạn có thể tạo mẫu trong phần quản lý.</p> : null}
              <div className="border-t border-border/60 pt-2"><Button type="button" variant="outline" className="h-10 w-full text-sm" onClick={() => {setTemplatesOpen(false);onManageTemplates();}}>Quản lý mẫu trả lời</Button></div>
            </PopoverContent>
          </Popover>
        </div>
        <label htmlFor={`creator-reply-${questionId}`} className="sr-only">Phản hồi cho học viên</label>
        <Textarea ref={editor} id={`creator-reply-${questionId}`} value={value} onChange={(event) => onChange(event.target.value)} maxLength={5000} rows={2} disabled={disabled} placeholder="Nhập nội dung phản hồi cho học viên..." className="min-h-12 max-h-48 resize-y py-2 border-0 bg-transparent shadow-none focus-visible:ring-inset" onKeyDown={(event) => {
          if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (!disabled && value.trim()) onSubmit();
          }
        }} />
        <div className="flex items-center justify-end gap-2 px-3 pb-1">
          <Button type="submit" size="sm" disabled={disabled || !value.trim()} loading={busy} className="h-7 gap-1.5 px-2 text-xs"><Send className="size-3.5" />Gửi phản hồi</Button>
        </div>
      </div>
    </form>
  );
}
