'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, MessageCircle, Search, Send } from 'lucide-react';
import { answerQuestionAction, createQuestionAction, listQuestionsAction, type QaQuestion } from '@/app/actions/qa';
import { listCourseFaqsAction, reportCourseFaqAction, type CourseFaqDto } from '@/app/actions/course-faq';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { Textarea } from '@/components/ui/textarea';
import { scheduleTask } from '@/lib/schedule-task';

type QaScope = 'LESSON' | 'COURSE';

export function QaPanel({ courseId, lessonId, supportEnabled, contentMode = false }: { courseId: string; lessonId: string; supportEnabled: boolean; contentMode?: boolean }) {
  const [questions, setQuestions] = useState<QaQuestion[]>([]);
  const [faqs, setFaqs] = useState<CourseFaqDto[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<QaScope>('LESSON');
  const [reportReasons, setReportReasons] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [faqLoading, setFaqLoading] = useState(true);
  const [faqLoadError, setFaqLoadError] = useState('');
  const requestKeys = useRef(new Map<string, string>());

  const loadFaqs = useCallback(async () => {
    setFaqLoading(true);
    setFaqLoadError('');
    try {
      const result = await listCourseFaqsAction(courseId);
      if (result.success && result.data) setFaqs(result.data);
      else {
        const error = result.message || 'Không thể tải FAQ. Hãy thử lại.';
        setFaqLoadError(error);
        setMessage(error);
      }
    } catch {
      const error = 'Không thể tải FAQ. Hãy thử lại.';
      setFaqLoadError(error);
      setMessage(error);
    } finally {
      setFaqLoading(false);
    }
  }, [courseId]);

  const loadQuestions = useCallback(async (query = '') => {
    const result = await listQuestionsAction(courseId, scope === 'LESSON' ? lessonId : undefined, false, { query });
    if (result.success && result.data) setQuestions(result.data);
    else setMessage(result.message || 'Không thể tải câu hỏi. Hãy thử lại.');
  }, [courseId, lessonId, scope]);

  useEffect(() => scheduleTask(() => {
    void loadFaqs();
    if (supportEnabled) void loadQuestions('');
  }), [loadFaqs, loadQuestions, supportEnabled]);

  const ask = async () => {
    const requestFingerprint = JSON.stringify(['question', courseId, lessonId, title.trim(), content.trim()]);
    const key = requestKeys.current.get(requestFingerprint) || crypto.randomUUID();
    requestKeys.current.set(requestFingerprint, key);
    setBusy(true);
    const result = await createQuestionAction(courseId, { title, content, lessonId, idempotencyKey: key });
    setBusy(false);
    setMessage(result.message || (result.success ? 'Đã gửi câu hỏi.' : 'Chưa gửi được câu hỏi.'));
    if (result.success) {
      requestKeys.current.delete(requestFingerprint);
      setTitle('');
      setContent('');
      await loadQuestions(search);
    }
  };

  const answer = async (questionId: string) => {
    const value = answers[questionId]?.trim();
    if (!value) return;
    const requestFingerprint = JSON.stringify(['answer', courseId, questionId, value]);
    const key = requestKeys.current.get(requestFingerprint) || crypto.randomUUID();
    requestKeys.current.set(requestFingerprint, key);
    setBusy(true);
    const result = await answerQuestionAction(courseId, questionId, value, key);
    setBusy(false);
    setMessage(result.message || (result.success ? 'Đã gửi trả lời.' : 'Chưa gửi được trả lời.'));
    if (result.success) {
      requestKeys.current.delete(requestFingerprint);
      setAnswers((current) => ({ ...current, [questionId]: '' }));
      await loadQuestions(search);
    }
  };

  const reportFaq = async (faqId: string) => {
    const reason = reportReasons[faqId]?.trim();
    if (!reason) return;
    const result = await reportCourseFaqAction(courseId, faqId, { reason, idempotencyKey: crypto.randomUUID() });
    setMessage(result.message || (result.success ? 'Đã gửi báo cáo FAQ.' : 'Chưa gửi được báo cáo.'));
    if (result.success) setReportReasons((current) => ({ ...current, [faqId]: '' }));
  };

  if (contentMode && !supportEnabled && faqLoading) return null;
  if (contentMode && !supportEnabled && faqs.length === 0) {
    return faqLoadError ? (
      <p role="status" className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 text-sm text-muted-foreground">
        {faqLoadError}
        <Button type="button" size="sm" variant="outline" onClick={() => void loadFaqs()}>Thử lại</Button>
      </p>
    ) : null;
  }

  const panel = (
    <section className="space-y-5 rounded-2xl border border-slate-200 bg-white px-4 py-5 shadow-sm sm:px-6" aria-labelledby="course-learning-support-title">
      <header>
        <h2 id="course-learning-support-title" className="flex items-center gap-2 text-base font-bold text-slate-800"><MessageCircle className="size-5 text-primary" /> {contentMode ? 'Hỏi đáp và FAQ' : 'Hỏi đáp và câu trả lời thường gặp'}</h2>
        <p className="mt-1 text-xs text-muted-foreground">FAQ và thảo luận chỉ hiển thị cho học viên đang có quyền truy cập {contentMode ? 'Content này' : 'khóa học này'}.</p>
      </header>

      {(!contentMode || faqs.length > 0) ? <div className="space-y-3" aria-labelledby="course-faq-heading">
        <div className="flex items-center justify-between gap-3">
          <h3 id="course-faq-heading" className="font-semibold text-slate-800">FAQ của {contentMode ? 'Content' : 'khóa học'}</h3>
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">{faqs.length}</span>
        </div>
        {faqs.length === 0 ? <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-muted-foreground">Creator chưa ghim câu trả lời thường gặp cho phiên bản này.</p> : (
          <div className="space-y-3">
            {faqs.map((faq) => (
              <article key={faq.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <h4 className="font-semibold text-slate-800">{faq.question}</h4>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{faq.answer}</p>
                <details className="mt-3 border-t border-slate-200 pt-3">
                  <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">Báo cáo câu trả lời</summary>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <Input aria-label={`Lý do báo cáo FAQ ${faq.question}`} value={reportReasons[faq.id] || ''} onChange={(event) => setReportReasons((current) => ({ ...current, [faq.id]: event.target.value }))} maxLength={2000} placeholder="Mô tả vấn đề cần xem xét" />
                    <Button type="button" size="sm" variant="outline" disabled={!reportReasons[faq.id]?.trim()} onClick={() => void reportFaq(faq.id)}>Gửi báo cáo</Button>
                  </div>
                </details>
              </article>
            ))}
          </div>
        )}
      </div> : null}

      {!contentMode && !supportEnabled && (
        <div role="status" aria-label="Trạng thái hỏi đáp" className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          <p className="font-semibold">Phiên bản khóa học này chưa bao gồm Q&A cùng Creator.</p>
          <p className="mt-1 text-muted-foreground">Bạn vẫn có thể đọc FAQ ở trên. Câu hỏi mới chỉ mở trên phiên bản mà Creator đã bật Q&A.</p>
        </div>
      )}

      {supportEnabled && (
        <div className="space-y-4 border-t border-slate-200 pt-5">
          <div>
            <h3 className="font-semibold text-slate-800">Hỏi đáp cùng Creator</h3>
            <p className="mt-1 text-xs text-muted-foreground">Tìm câu hỏi đã có trước khi tạo câu hỏi mới. Câu hỏi và trả lời được giới hạn trong {contentMode ? 'phiên bản Content' : 'CourseVersion'} bạn đã ghi danh.</p>
          </div>
          <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(event) => { event.preventDefault(); void loadQuestions(search); }}>
            <Input aria-label={`Tìm câu hỏi trong ${contentMode ? 'Content' : 'khóa học'}`} value={search} onChange={(event) => setSearch(event.target.value)} maxLength={120} placeholder="Tìm trong tiêu đề và nội dung" />
            <label className="sr-only" htmlFor="qa-search-scope">Phạm vi tìm kiếm</label>
            <SoftSelect
              id="qa-search-scope"
              aria-label="Phạm vi tìm kiếm"
              size="sm"
              value={scope}
              onValueChange={(value) => setScope(value as QaScope)}
              options={[
                { value: 'LESSON', label: 'Bài học này' },
                { value: 'COURSE', label: contentMode ? 'Toàn Content' : 'Toàn khóa học' },
              ]}
            />
            <Button type="submit" variant="outline"><Search className="mr-2 size-4" />Tìm</Button>
          </form>

          <div className="grid gap-2">
            <Input aria-label="Tiêu đề câu hỏi" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Tiêu đề câu hỏi" maxLength={200} />
            <Textarea aria-label="Nội dung câu hỏi" value={content} onChange={(event) => setContent(event.target.value)} placeholder="Mô tả điều bạn chưa rõ" maxLength={5000} rows={3} />
            <Button type="button" className="w-full sm:w-fit" disabled={busy || !title.trim() || !content.trim()} onClick={() => void ask()}>{busy && <Loader2 className="mr-1 size-4 animate-spin" />} Đặt câu hỏi</Button>
          </div>

          <div className="space-y-3">
            {questions.length === 0 && <p className="text-sm text-muted-foreground">Chưa tìm thấy câu hỏi phù hợp trong phạm vi này.</p>}
            {questions.map((question) => (
              <article key={question.id} className="rounded-xl border border-slate-200 p-4">
                <h4 className="font-semibold text-slate-800">{question.title}</h4>
                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{question.content}</p>
                <div className="mt-3 space-y-2">{question.answers.map((reply) => <div key={reply.id} className="rounded-lg bg-slate-50 p-3 text-sm"><span className="font-semibold">{(reply.isCreator ?? reply.isInstructor) ? 'Creator' : 'Học viên'}:</span> {reply.content}</div>)}</div>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <Input aria-label={`Trả lời ${question.title}`} value={answers[question.id] || ''} onChange={(event) => setAnswers((current) => ({ ...current, [question.id]: event.target.value }))} maxLength={5000} placeholder="Trả lời câu hỏi" />
                  <Button type="button" size="sm" className="w-full sm:w-auto" disabled={busy || !answers[question.id]?.trim()} onClick={() => void answer(question.id)}><Send className="mr-2 size-4" />Gửi trả lời</Button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
      {message && <p role="status" className="text-xs text-slate-700">{message}</p>}
    </section>
  );

  if (!contentMode) return panel;

  return (
    <details className="mx-auto w-full max-w-5xl px-4">
      <summary className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        Hỏi đáp{faqs.length > 0 ? ` · ${faqs.length} FAQ` : ''}{supportEnabled ? ' · Q&A' : ''}
      </summary>
      <div className="pt-3">{panel}</div>
    </details>
  );
}
