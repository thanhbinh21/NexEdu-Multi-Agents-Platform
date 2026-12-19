'use client';

import { useEffect, useRef, useState } from 'react';
import type { CompanionClarificationView, CreateCompanionClarificationReplyRequest as Reply } from '@lms/types';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { newPersonalCommandId } from '../personal-client';
import { clarificationDraftStorageKey, clarificationPendingStorageKey, parseStoredClarificationReply } from './companion-clarification-client';

export type QuestionReply = (id: string, command: Reply, lookupOnly: boolean) => Promise<boolean | 'not-found'>;

const statusText = {
  OPEN: '', RESPONDED: 'Đã trả lời', PROCESSING: 'Đang tiếp tục yêu cầu', RESOLVED: 'Đã hoàn tất',
  FAILED: 'Chưa hoàn tất. Bạn có thể gửi yêu cầu mới.', CANCELLED: 'Đã hủy',
  UNKNOWN: 'Chưa xác định kết quả. Hãy tải lại hội thoại.', SUPERSEDED: 'Đã chuyển sang yêu cầu khác',
  EXPIRED: 'Câu hỏi đã hết hạn. Hãy gửi yêu cầu mới.',
};

export function ClarificationCard({ card, goal, actorId, conversationId, revision, disabled, onReply }: {
  card: CompanionClarificationView; goal?: string | null; actorId: string; conversationId: string; revision: number;
  disabled: boolean; onReply: QuestionReply;
}) {
  const keys = [actorId, conversationId, card.questionTurnId, card.revision] as const;
  const draftKey = clarificationDraftStorageKey(...keys);
  const pendingKey = clarificationPendingStorageKey(...keys);
  const [text, setText] = useState('');
  const [pending, setPending] = useState<Reply | null>(null);
  const [error, setError] = useState(false);
  const [sending, setSending] = useState(false);
  const lock = useRef(false);
  const alert = useRef<HTMLParagraphElement>(null);
  const open = card.status === 'OPEN';
  useEffect(() => {
    try {
      if (open) {
        setText(sessionStorage.getItem(draftKey) ?? '');
        const saved = parseStoredClarificationReply(sessionStorage.getItem(pendingKey));
        if (saved?.clarificationReply.questionTurnId === card.questionTurnId
          && saved.clarificationReply.rootTurnId === card.rootTurnId && saved.clarificationReply.revision === card.revision) setPending(saved);
      } else {
        sessionStorage.removeItem(draftKey);
        sessionStorage.removeItem(pendingKey);
      }
    } catch { /* Storage may be unavailable in a private tab. */ }
  }, [card.questionTurnId, card.rootTurnId, card.revision, draftKey, pendingKey, open]);
  useEffect(() => { if (error) alert.current?.focus(); }, [error]);

  async function submit(answer?: Reply['clarificationReply']['answer']) {
    if (!open || disabled || lock.current || (!pending && !answer)) return;
    const command = pending ?? { requestId: newPersonalCommandId(), expectedRevision: revision,
      clarificationReply: { rootTurnId: card.rootTurnId, questionTurnId: card.questionTurnId, revision: card.revision, answer: answer! } };
    lock.current = true;
    setSending(true);
    setError(false);
    setPending(command);
    try {
      try { sessionStorage.setItem(pendingKey, JSON.stringify(command)); } catch { /* Keep the in-memory command. */ }
      const accepted = await onReply(conversationId, command, Boolean(pending));
      if (accepted === 'not-found') {
        setPending(null);
        setError(true);
        try { sessionStorage.removeItem(pendingKey); } catch { /* Keep the local draft. */ }
      } else if (!accepted) setError(true);
      else {
        try { sessionStorage.removeItem(pendingKey); sessionStorage.removeItem(draftKey); } catch { /* Storage unavailable. */ }
      }
    } catch {
      setError(true);
    } finally {
      lock.current = false;
      setSending(false);
    }
  }

  return (
    <section className="mr-auto grid w-full min-w-0 max-w-xl gap-3 rounded-2xl border border-primary/25 bg-card p-4 text-sm [overflow-wrap:anywhere]"
      aria-label="Làm rõ yêu cầu" aria-busy={sending}>
      {goal && <p className="line-clamp-2 text-xs text-muted-foreground">{goal.slice(0, 140)}</p>}
      <p className="font-medium">{card.question}</p>
      {!open ? <p role="status">{statusText[card.status]}</p> : pending ? (
        <>
          <p role={error ? 'alert' : 'status'} tabIndex={-1} ref={alert}>
            {sending ? 'Đang kiểm tra câu trả lời…' : 'Cần kiểm tra trạng thái câu trả lời trước khi tiếp tục.'}
          </p>
          <Button type="button" variant="outline" disabled={sending || disabled} onClick={() => void submit()}>Tải lại trạng thái</Button>
        </>
      ) : (
        <>
          {error && <p role="alert" tabIndex={-1} ref={alert}>Chưa nhận được câu trả lời. Bạn có thể gửi lại.</p>}
          {card.options.map(option => (
            <Button type="button" key={option.id} variant="outline" disabled={disabled}
              className="h-auto min-h-10 whitespace-normal py-2 text-left"
              onClick={() => void submit({ kind: 'OPTION', optionId: option.id })}>{option.label}</Button>
          ))}
          <form className="grid gap-2" onSubmit={event => {
            event.preventDefault();
            if (text.trim()) void submit({ kind: 'TEXT', text: text.trim() });
          }}>
            <Textarea aria-label="Câu trả lời của bạn" placeholder="Nhập câu trả lời của bạn" maxLength={1000} rows={2}
              value={text} disabled={disabled} onChange={event => {
                setText(event.target.value);
                try { sessionStorage.setItem(draftKey, event.target.value); } catch { /* Draft remains in React. */ }
              }} onKeyDown={event => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }} />
            <Button className="justify-self-end" type="submit" disabled={disabled || !text.trim()}>Gửi trả lời</Button>
          </form>
        </>
      )}
    </section>
  );
}
