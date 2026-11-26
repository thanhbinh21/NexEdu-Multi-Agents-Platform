'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useHydrated } from '@/hooks/use-hydrated';
import { scheduleTask } from '@/lib/schedule-task';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BookOpen, ChevronDown, Clock, HelpCircle, Mail, MessageSquare, Send, ShieldQuestion } from 'lucide-react';
import { withReturnIntent } from '@/lib/return-intent';
import { createSupportTicketAction } from '@/app/actions/support/support';
import { createSupportTicketWithContextAction, resolveSupportLearningContextAction } from '@/app/actions/support/support-context';
import { PublicPageHeader, PublicPageShell } from '@/components/shared/public-page';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useAppSelector } from '@/lib/redux/hooks';
import { formatVerifiedSupportContext, normalizeSupportSourceRoute, parseSupportLearningContext, type VerifiedSupportLearningContext } from '@/lib/support/support-context';

const faqs = [
  {
    icon: BookOpen,
    question: 'Làm sao để đăng ký khóa học?',
    answer: 'Đăng nhập, mở trang chi tiết khóa học và chọn đăng ký hoặc thanh toán. Khóa miễn phí có thể bắt đầu học ngay.',
  },
  {
    icon: MessageSquare,
    question: 'Khi nào tôi có thể hỏi Creator?',
    answer: 'Nếu khóa học công bố hỗ trợ Hỏi đáp và tài khoản của bạn có quyền truy cập, mở mục Hỏi đáp trên trang học. Theo dõi câu hỏi tại Dashboard > Hỏi đáp.',
  },
  {
    icon: Mail,
    question: 'Theo dõi phản hồi hỗ trợ ở đâu?',
    answer: 'Thông báo qua email hiện chưa được bật. Bạn có thể theo dõi phản hồi trực tiếp trong ticket tại Dashboard hỗ trợ.',
  },
  {
    icon: ShieldQuestion,
    question: 'Làm sao để trở thành Creator?',
    answer: 'Gửi hồ sơ tại trang Trở thành Creator. Admin sẽ xem xét hồ sơ và gửi cập nhật qua thông báo trong ứng dụng.',
  },
];

export default function SupportPage() {
  const searchParams = useSearchParams();
  const { user, isAuthenticated } = useAppSelector((state) => state.auth);
  const currentOwnerId = useRef(user?.id);
  const ownerGeneration = useRef(0);
  const pendingOwnerId = useRef<string | null>(null);
  useLayoutEffect(() => { currentOwnerId.current = user?.id; pendingOwnerId.current = null; ownerGeneration.current += 1; }, [user?.id]);
  const searchParamsText = searchParams.toString();
  const parsedContext = useMemo(() => parseSupportLearningContext(new URLSearchParams(searchParamsText)), [searchParamsText]);
  const [form, setForm] = useState({ subject: '', message: '' });
  const [fieldError, setFieldError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => scheduleTask(() => { setSubmitted(false); setSubmitting(false); setFieldError(''); }), [user?.id]);
  const mounted = useHydrated();
  const [contextReloadKey, setContextReloadKey] = useState(0);
  const [omitLearningContext, setOmitLearningContext] = useState(false);
  const [contextState, setContextState] = useState<
    | { status: 'idle' | 'loading' }
    | { status: 'verified'; userId: string; data: VerifiedSupportLearningContext }
    | { status: 'unavailable'; message: string }
  >({ status: 'idle' });
  const verifiedContext = contextState.status === 'verified' && contextState.userId === user?.id && !omitLearningContext
    ? contextState.data
    : null;
  const messageLimit = verifiedContext
    ? Math.max(0, 5000 - formatVerifiedSupportContext(verifiedContext).length - 2)
    : 5000;

  useEffect(() => {
    return scheduleTask(() => setOmitLearningContext(false));
  }, [searchParamsText]);

  useEffect(() => {
    const subject = searchParams.get('subject');
    const message = searchParams.get('message');
    return scheduleTask(() => {
      if (subject || message) setForm((current) => ({ subject: subject ?? current.subject, message: message ?? current.message }));
    });
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    const cancel = scheduleTask(() => {
      if (omitLearningContext || parsedContext.status === 'none') {
        setContextState({ status: 'idle' });
        return;
      }
      if (parsedContext.status === 'invalid') {
        setContextState({ status: 'unavailable', message: parsedContext.message });
        return;
      }
      if (!isAuthenticated || !user?.id) {
        setContextState({ status: 'unavailable', message: 'Đăng nhập để xác minh ngữ cảnh trong dữ liệu của tài khoản.' });
        return;
      }

      setContextState({ status: 'loading' });
      void resolveSupportLearningContextAction(parsedContext.request, user.id).then((result) => {
        if (!active) return;
        if (result.success) setContextState({ status: 'verified', userId: user.id, data: result.data });
        else setContextState({ status: 'unavailable', message: result.message });
      }).catch(() => {
        if (active) setContextState({ status: 'unavailable', message: 'Không kết nối được owner để xác minh ngữ cảnh. Nội dung đã nhập vẫn được giữ lại.' });
      });

    });
    return () => { active = false; cancel(); };
  }, [contextReloadKey, isAuthenticated, omitLearningContext, parsedContext, user?.id]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const requestOwnerId = user?.id;
    const generation = ownerGeneration.current;
    const isCurrent = () => currentOwnerId.current === requestOwnerId && ownerGeneration.current === generation;
    if (requestOwnerId && pendingOwnerId.current === requestOwnerId) return;
    setFieldError('');

    if (!isAuthenticated) {
      toast('info', 'Cần đăng nhập', 'Vui lòng đăng nhập để gửi và theo dõi ticket hỗ trợ.');
      return;
    }
    if (form.subject.trim().length < 6) {
      setFieldError('Chủ đề cần có ít nhất 6 ký tự.');
      return;
    }
    if (form.message.trim().length < 10) {
      setFieldError('Nội dung cần mô tả rõ hơn, tối thiểu 10 ký tự.');
      return;
    }

    if (!omitLearningContext && parsedContext.status === 'invalid') {
      setFieldError(`${parsedContext.message} Bỏ ngữ cảnh hoặc sửa đường dẫn rồi thử lại.`);
      return;
    }
    const contextRequest = !omitLearningContext && parsedContext.status === 'request' ? parsedContext.request : null;
    if (contextRequest && (contextState.status !== 'verified' || contextState.userId !== user?.id)) {
      setFieldError(contextState.status === 'unavailable' ? contextState.message : 'Đang xác minh ngữ cảnh. Vui lòng chờ kết quả trước khi gửi.');
      return;
    }

    setSubmitting(true);
    pendingOwnerId.current = requestOwnerId ?? null;
    let result: Awaited<ReturnType<typeof createSupportTicketAction>>;
    try {
      const ticket = {
        subject: form.subject.trim(),
        description: form.message.trim(),
        category: 'OTHER' as const,
        priority: 'NORMAL' as const,
      };
      result = contextRequest
        ? await createSupportTicketWithContextAction({ ticket, contextRequest, expectedUserId: requestOwnerId ?? '' })
        : await createSupportTicketAction({ ...ticket, sourceRoute: normalizeSupportSourceRoute(searchParams.get('sourceRoute')) }, requestOwnerId);
      if (!isCurrent()) return;
      if (contextRequest && !result.success) {
        setContextState({ status: 'unavailable', message: result.message || 'Ngữ cảnh thay đổi trước khi gửi; ticket chưa được tạo.' });
      }
    } catch {
      if (!isCurrent()) return;
      setFieldError('Không thể gửi yêu cầu lúc này. Nội dung vẫn được giữ lại; hãy thử lại sau.');
      setSubmitting(false);
      return;
    } finally {
      if (isCurrent()) { pendingOwnerId.current = null; setSubmitting(false); }
    }

    if (result.success) {
      setSubmitted(true);
      setForm({ subject: '', message: '' });
      toast('success', 'Đã gửi yêu cầu', 'Bạn có thể xem trạng thái ticket trong Dashboard hỗ trợ.');
      return;
    }

    toast('error', 'Không gửi được yêu cầu', result.message || 'Vui lòng thử lại sau.');
  };

  return (
    <PublicPageShell mainClassName="max-w-5xl space-y-10 py-10">
      <PublicPageHeader
        centered
        title="Trung tâm trợ giúp NEXEDU"
        description="Tìm hướng dẫn về tài khoản và quyền truy cập, hoặc gửi ticket hỗ trợ nền tảng tới Ban quản trị. Để hỏi về kiến thức bài học, hãy dùng Hỏi đáp trực tiếp với Creator."
      />
      {mounted && isAuthenticated && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 px-5 py-3.5 text-sm">
          <span className="font-medium text-foreground">Bạn đang đăng nhập — theo dõi đầy đủ danh sách và chọn nhóm vấn đề tại Không gian học tập.</span>
          <Button asChild size="sm" variant="outline" className="rounded-xl bg-white/80 font-semibold">
            <Link href="/dashboard/support">Mở Hỗ trợ nền tảng</Link>
          </Button>
        </div>
      )}

      <section aria-label="Câu hỏi thường gặp" className="divide-y divide-border/60 border-y border-border/60">
        {faqs.map((faq) => (
          <details key={faq.question} className="group py-4">
            <summary className="flex cursor-pointer list-none items-start gap-3 rounded-md text-base font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
              <faq.icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
              <span>{faq.question}</span>
              <ChevronDown aria-hidden="true" className="ml-auto mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <p className="ml-8 mt-3 max-w-prose text-sm leading-relaxed text-muted-foreground">{faq.answer}</p>
          </details>
        ))}
      </section>

      <Card className="glass-panel rounded-2xl border-white/70">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl font-bold">
            <HelpCircle className="size-5 text-primary" />
            Gửi ticket hỗ trợ
          </CardTitle>
          <p className="text-sm font-medium text-muted-foreground">
            Đăng nhập để gửi ticket gắn với tài khoản và theo dõi trạng thái trong Dashboard hỗ trợ.
          </p>
        </CardHeader>
        <CardContent>
          {submitted ? (
            <div className="flex flex-col items-center gap-4 py-10 text-center">
              <div className="flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <Send className="size-7" />
              </div>
              <div>
                <h2 className="text-lg font-bold">Ticket đã được ghi nhận</h2>
                <p className="mt-1 text-sm font-medium text-muted-foreground">Bạn có thể theo dõi trạng thái tại Dashboard hỗ trợ.</p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild className="rounded-xl font-semibold">
                  <Link href="/dashboard/support">Xem ticket của tôi</Link>
                </Button>
                <Button variant="outline" className="rounded-xl bg-white/70 font-semibold" onClick={() => setSubmitted(false)}>
                  Gửi ticket khác
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {mounted && !omitLearningContext && parsedContext.status !== 'none' ? (
                <div className={`rounded-xl border p-4 text-sm ${contextState.status === 'verified' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : contextState.status === 'loading' ? 'border-slate-200 bg-slate-50 text-slate-700' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
                  {contextState.status === 'loading' ? <p role="status">Đang xác minh ngữ cảnh bằng dữ liệu owner của tài khoản...</p> : null}
                  {contextState.status === 'verified' && contextState.userId === user?.id ? (
                    <>
                      <p className="font-semibold">Ngữ cảnh đã xác minh. Ticket sẽ đính kèm các ID dưới đây; nội dung câu trả lời self-check không được gửi.</p>
                      <pre className="mt-3 whitespace-pre-wrap break-words font-sans text-xs leading-relaxed">{formatVerifiedSupportContext(contextState.data)}</pre>
                    </>
                  ) : null}
                  {contextState.status === 'unavailable' ? <p role="status">{contextState.message} Ticket chưa được gắn nhãn xác minh.</p> : null}
                  {contextState.status === 'unavailable' && isAuthenticated ? <Button type="button" variant="outline" className="mt-2" onClick={() => setContextReloadKey((key) => key + 1)}>Thử xác minh lại ngữ cảnh</Button> : null}
                  {contextState.status !== 'loading' ? (
                    <Button type="button" variant="link" className="mt-2 h-auto p-0 text-sm font-bold" onClick={() => setOmitLearningContext(true)}>
                      Tiếp tục mà không đính kèm ngữ cảnh này
                    </Button>
                  ) : null}
                </div>
              ) : null}
              <div className="space-y-2">
                <label htmlFor="subject" className="text-sm font-semibold">Chủ đề</label>
                <Input
                  id="subject"
                  value={form.subject}
                  aria-invalid={Boolean(fieldError)}
                  aria-describedby={fieldError ? 'support-form-error' : undefined}
                  onChange={(event) => setForm((prev) => ({ ...prev, subject: event.target.value }))}
                  placeholder="Ví dụ: Không truy cập được bài học đã mua"
                  className="h-11 rounded-xl bg-white/70"
                  disabled={submitting}
                  maxLength={160}
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="message" className="text-sm font-semibold">Nội dung</label>
                <Textarea
                  id="message"
                  value={form.message}
                  aria-invalid={Boolean(fieldError)}
                  aria-describedby={fieldError ? 'support-form-error' : undefined}
                  onChange={(event) => setForm((prev) => ({ ...prev, message: event.target.value }))}
                  placeholder="Mô tả vấn đề, khóa học liên quan và thao tác bạn đã thử..."
                  rows={6}
                  className="resize-none rounded-xl bg-white/70"
                  disabled={submitting}
                  maxLength={messageLimit}
                />
              </div>
              {fieldError ? <p id="support-form-error" role="alert" className="text-sm font-semibold text-destructive">{fieldError}</p> : null}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <Button type="submit" disabled={submitting || !mounted || !isAuthenticated} className="gap-2 rounded-xl font-semibold">
                  {submitting ? <span className="size-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Send className="size-4" />}
                  Gửi yêu cầu
                </Button>
                {mounted && !isAuthenticated ? (
                  <p className="text-sm font-medium text-muted-foreground">
                    Bạn cần <Link href={withReturnIntent('/login', `/support?${searchParams.toString()}`)} className="font-bold text-primary hover:underline">đăng nhập</Link> trước khi gửi ticket.
                  </p>
                ) : null}
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-col items-center gap-3 text-center text-sm font-medium text-muted-foreground">
        <span className="inline-flex items-center gap-2"><Clock className="size-4" /> Kênh hỗ trợ hiện có: gửi và theo dõi ticket trong NexEdu.</span>
      </div>
    </PublicPageShell>
  );
}
