'use client';

import Link from 'next/link';
import { BookOpen, CheckCircle2, LockKeyhole, MessageCircle, Send } from 'lucide-react';
import type { QaQuestion } from '@/app/actions/qa';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { formatDateTimeVi } from '@/lib/format';
import { getLearnerQaComposerCopy, learnerQaStates } from '@/lib/learning/learner-qa-presentation';

export function LearnerQaConversation({ question, draft, busy, permissionsFresh, onDraftChange, onSubmit, onLoadMore }: {
  question: QaQuestion;
  draft: string;
  busy: boolean;
  permissionsFresh: boolean;
  onDraftChange: (value: string) => void;
  onSubmit: () => void;
  onLoadMore: () => void;
}) {
  const state = learnerQaStates[question.state];
  const copy = getLearnerQaComposerCopy(question.permissions.canFollowUp);
  const canWrite = question.permissions.canReply && permissionsFresh && !question.lockedAt && question.effectiveQaEnabled && question.state !== 'CLOSED';
  const creatorView = question.permissions.canManagePrivateNotes;
  const lessonParams = new URLSearchParams();
  if (question.courseVersionId) lessonParams.set('creatorVersionId', question.courseVersionId);
  if (question.creatorPathId) lessonParams.set('creatorPathId', question.creatorPathId);
  if (question.creatorPathRevision != null) lessonParams.set('creatorPathRevision', String(question.creatorPathRevision));
  const lessonHref = question.lessonId ? `/learn/${encodeURIComponent(question.courseId)}/lesson/${encodeURIComponent(question.lessonId)}?${lessonParams}` : null;
  return <section aria-label="Hội thoại riêng với Creator" className="min-w-0 overflow-hidden rounded-2xl border border-border/70 bg-white/95 shadow-sm">
    <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border/60 p-5 sm:p-6">
      <div className="min-w-0 space-y-2">
        <Badge variant={question.state === 'ANSWERED' || question.state === 'RESOLVED' ? 'success' : 'secondary'}>{state.label}</Badge>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">{state.hint}</p>
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><LockKeyhole className="size-3.5 shrink-0" aria-hidden="true" />Chỉ bạn và Creator phụ trách được trao đổi trong hội thoại này.</p>
      </div>
      {lessonHref && <Button asChild variant="outline" size="sm"><Link href={lessonHref}><BookOpen className="size-4" aria-hidden="true" />Quay lại bài học</Link></Button>}
    </header>
    <div className="space-y-5 p-5 sm:p-6">
      <article aria-label="Câu hỏi ban đầu" className="ml-auto max-w-3xl rounded-xl border border-primary/15 bg-primary/5 p-4 sm:p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs"><h2 className="font-semibold text-foreground">{creatorView ? question.userName || 'Học viên' : 'Bạn'} · Câu hỏi ban đầu</h2><time className="text-muted-foreground" dateTime={question.createdAt}>{formatDateTimeVi(question.createdAt)}</time></div>
        <p className="whitespace-pre-wrap break-words text-sm leading-7">{question.content}</p>
      </article>
      {(question.answers ?? []).length ? <section aria-label="Các phản hồi" className="space-y-4">{question.answers?.map(item => <article key={item.id} className={`max-w-3xl rounded-xl border p-4 sm:p-5 ${item.isOfficialAnswer ? 'mr-auto border-border/70 bg-white' : 'ml-auto border-primary/15 bg-primary/5'}`}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <h3 className="flex items-center gap-1.5 font-semibold">{item.isOfficialAnswer && <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />}{item.isOfficialAnswer ? `${item.userName || 'Creator'} · Creator` : creatorView ? item.userName || 'Học viên' : 'Bạn'}</h3>
          <time className="text-muted-foreground" dateTime={item.createdAt}>{formatDateTimeVi(item.createdAt)}</time>
        </div><p className="whitespace-pre-wrap break-words text-sm leading-7">{item.content}</p>
      </article>)}</section> : <div role="status" className="flex items-start gap-3 py-2 text-sm text-muted-foreground"><MessageCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><p>Creator chưa phản hồi. Bạn không cần gửi lại câu hỏi; phản hồi mới sẽ tự cập nhật tại đây.</p></div>}
      {question.answersPagination && question.answersPagination.page < question.answersPagination.totalPages && <Button variant="outline" size="sm" disabled={busy} onClick={onLoadMore}>Xem thêm phản hồi</Button>}
    </div>
    {creatorView ? <div className="border-t border-border/60 p-5 sm:p-6"><Button asChild><Link href={`/creator/studio/qa?questionId=${encodeURIComponent(question.id)}`}>Trả lời trong Creator Studio</Link></Button></div> : question.lockedAt || !question.effectiveQaEnabled || question.state === 'CLOSED' || !question.permissions.canReply ? <p role="status" className="border-t border-border/60 bg-muted/30 p-5 text-sm text-muted-foreground sm:px-6">{question.lockedAt ? 'Hội thoại đã bị khóa. Bạn có thể xem lại lịch sử trao đổi.' : !question.effectiveQaEnabled ? 'Creator đang tắt Q&A. Bạn có thể xem lại lịch sử trao đổi.' : 'Hội thoại hiện chỉ cho phép xem.'}</p> : <form className="space-y-3 border-t border-border/60 bg-muted/20 p-5 sm:p-6" onSubmit={event => { event.preventDefault(); onSubmit(); }}>
      <label htmlFor="qa-follow-up" className="block text-sm font-semibold">{copy.label}</label>
      <Textarea id="qa-follow-up" className="min-h-28 bg-white" value={draft} onChange={event => onDraftChange(event.target.value)} maxLength={5000} disabled={busy || !canWrite} placeholder={copy.placeholder} aria-describedby="qa-composer-help" />
      <div className="flex flex-wrap items-center justify-between gap-3"><p id="qa-composer-help" className="text-xs text-muted-foreground">{permissionsFresh ? `${draft.length}/5000 ký tự · Nội dung được gửi riêng đến Creator.` : 'Cần cập nhật quyền trao đổi trước khi gửi.'}</p><Button type="submit" loading={busy} disabled={!canWrite || busy || !draft.trim()}><Send className="size-4" aria-hidden="true" />{copy.submitLabel}</Button></div>
    </form>}
  </section>;
}
