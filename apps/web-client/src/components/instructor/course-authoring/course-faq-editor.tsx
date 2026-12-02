'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpenCheck, Loader2, Plus, Save } from 'lucide-react';
import { getCourseByIdAction } from '@/app/actions/instructor/courses';
import type { CourseDto } from '@/app/actions/instructor/types';
import { createCourseFaqAction, listCourseFaqsAction, updateCourseFaqAction, type CourseFaqDto } from '@/app/actions/course-faq';
import { getQuestionAction, listQuestionsAction, type QaAnswer, type QaQuestion } from '@/app/actions/qa';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState, LoadingState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/select';
import { scheduleTask } from '@/lib/schedule-task';

export function CourseFaqEditor({ courseId, initialDraft }: {
  courseId: string;
  initialDraft?: { courseVersionId: string; question: string; sourceQuestionId?: string; sourceAnswerId?: string };
}) {
  const [course, setCourse] = useState<CourseDto | null>(null);
  const [faqs, setFaqs] = useState<CourseFaqDto[]>([]);
  const [threads, setThreads] = useState<QaQuestion[]>([]);
  const [selectedVersionId, setSelectedVersionId] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [lessonId, setLessonId] = useState('');
  const [sourceQuestionId, setSourceQuestionId] = useState('');
  const [sourceAnswerId, setSourceAnswerId] = useState('');
  const [sourceAnswers, setSourceAnswers] = useState<QaAnswer[]>([]);
  const [sourceAnswersLoading, setSourceAnswersLoading] = useState(false);
  const [displayOrder, setDisplayOrder] = useState('0');
  const [isPublished, setIsPublished] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [faqQuery, setFaqQuery] = useState('');
  const [faqStatus, setFaqStatus] = useState('all');
  const createCommands = useRef(new Map<string, string>());
  const initialDraftApplied = useRef(false);

  const selectedFaq = useMemo(() => faqs.find((faq) => faq.id === selectedId) ?? null, [faqs, selectedId]);
  const filteredFaqs = faqs.filter((faq) => (!faqQuery.trim() || `${faq.question} ${faq.answer}`.toLocaleLowerCase('vi').includes(faqQuery.trim().toLocaleLowerCase('vi')))
    && (faqStatus === 'all' || (faqStatus === 'draft' ? !faq.isPublished : faq.isPublished)));
  const lessonOptions = useMemo(() => {
    const lessons = new Map<string, string>();
    threads.forEach((thread) => {
      if (thread.lessonId) lessons.set(thread.lessonId, thread.lessonTitle || `Bài học ${thread.lessonId.slice(0, 8)}`);
    });
    return Array.from(lessons, ([id, title]) => ({ id, title }));
  }, [threads]);

  const loadSourceAnswers = useCallback(async (questionId: string) => {
    if (!questionId) {
      setSourceAnswers([]);
      return;
    }
    setSourceAnswersLoading(true);
    try {
      const result = await getQuestionAction(questionId, undefined, { page: 1, limit: 50 });
      setSourceAnswers(result.success && result.data
        ? (result.data.answers ?? []).filter((reply) => reply.isOfficialAnswer)
        : []);
      if (!result.success) setMessage('Không thể tải phản hồi chính thức từ câu hỏi nguồn. Bản nháp FAQ vẫn được giữ.');
      return result.success ? (result.data?.answers ?? []).filter((reply) => reply.isOfficialAnswer) : [];
    } catch {
      setSourceAnswers([]);
      setMessage('Không thể tải phản hồi chính thức từ câu hỏi nguồn. Bản nháp FAQ vẫn được giữ.');
    } finally {
      setSourceAnswersLoading(false);
    }
  }, []);

  const loadVersionData = useCallback(async (versionId: string) => {
    setLoading(true);
    setFaqs([]);
    setThreads([]);
    try {
      const [faqResult, questionResult] = await Promise.all([
        listCourseFaqsAction(courseId, versionId),
        listQuestionsAction(courseId, undefined, false, { courseVersionId: versionId, page: 1, limit: 50, status: 'all' }),
      ]);
      setFaqs(faqResult.success ? faqResult.data ?? [] : []);
      setThreads(questionResult.success ? questionResult.data?.items ?? [] : []);
      setMessage(!faqResult.success
        ? 'Không thể tải FAQ của phiên bản này. Hãy thử lại.'
        : !questionResult.success ? 'Không thể tải câu hỏi nguồn. Hãy thử lại.' : '');
    } catch {
      setMessage('Không thể tải dữ liệu FAQ của phiên bản này. Hãy thử lại.');
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const courseResult = await getCourseByIdAction(courseId);
      const versions = courseResult.data?.publishedVersions ?? [];
      const requestedVersionId = initialDraft?.courseVersionId;
      const initialVersionId = requestedVersionId && versions.some((version) => version.id === requestedVersionId)
        ? requestedVersionId
        : courseResult.data?.activeVersionId || versions[0]?.id;
      if (!courseResult.success || !courseResult.data || !initialVersionId) {
        setCourse(courseResult.data ?? null);
        setFaqs([]);
        setThreads([]);
        setMessage('Chưa có phiên bản đã xuất bản để biên tập FAQ hoặc không thể tải nội dung.');
        return;
      }
      setCourse(courseResult.data);
      setSelectedVersionId(initialVersionId);
      await loadVersionData(initialVersionId);
      if (initialDraft && !initialDraftApplied.current) {
        setSelectedId(null);
        setQuestion(initialDraft.question);
        setAnswer('');
        setLessonId('');
        const sourceQuestionId = initialDraft.sourceQuestionId ?? '';
        setSourceQuestionId(sourceQuestionId);
        setSourceAnswerId(initialDraft.sourceAnswerId ?? '');
        if (sourceQuestionId) {
          const officialAnswers = await loadSourceAnswers(sourceQuestionId);
          const selectedAnswer = officialAnswers?.find((reply) => reply.id === initialDraft.sourceAnswerId);
          if (selectedAnswer) setAnswer(selectedAnswer.content);
        }
        setDisplayOrder('0');
        setIsPublished(false);
        setMessage('Đã chọn nguồn thảo luận. Hãy rà soát và biên tập nội dung trước khi lưu bản nháp FAQ.');
        initialDraftApplied.current = true;
      }
    } catch {
      setMessage('Không thể tải dữ liệu FAQ. Hãy thử lại.');
    } finally {
      setLoading(false);
    }
  }, [courseId, initialDraft, loadSourceAnswers, loadVersionData]);

  useEffect(() => scheduleTask(() => void load()), [load]);

  const startNew = () => {
    setSelectedId(null);
    setQuestion('');
    setAnswer('');
    setLessonId('');
    setSourceQuestionId('');
    setSourceAnswerId('');
    setSourceAnswers([]);
    setDisplayOrder(String(faqs.length ? Math.max(...faqs.map((faq) => faq.displayOrder)) + 1 : 0));
    setIsPublished(false);
    setMessage('Đang soạn FAQ mới. Nội dung sẽ được lưu thành bản nháp trước khi ghim.');
  };

  const selectFaq = (faq: CourseFaqDto) => {
    setSelectedId(faq.id);
    setQuestion(faq.question);
    setAnswer(faq.answer);
    setLessonId(faq.lessonId || '');
    const questionId = faq.sourceQuestionId ?? '';
    setSourceQuestionId(questionId);
    setSourceAnswerId(faq.sourceAnswerId ?? '');
    void loadSourceAnswers(questionId);
    setDisplayOrder(String(faq.displayOrder));
    setIsPublished(faq.isPublished);
    setMessage(faq.sourceAvailable === false ? 'Nguồn thảo luận đã ẩn hoặc không còn hợp lệ. FAQ này không xuất hiện với học viên cho đến khi bạn rà soát và lưu lại.' : '');
  };

  const save = async () => {
    if (!selectedVersionId || saving) return;
    const normalized = {
      courseVersionId: selectedVersionId,
      question: question.trim(),
      answer: answer.trim(),
      lessonId: lessonId || null,
      sourceQuestionId: sourceQuestionId || null,
      sourceAnswerId: sourceAnswerId || null,
    };
    setSaving(true);
    try {
      const result = selectedFaq
        ? await updateCourseFaqAction(courseId, selectedFaq.id, {
          expectedRevision: selectedFaq.revision,
          question: normalized.question,
          answer: normalized.answer,
          lessonId: normalized.lessonId,
          sourceQuestionId: normalized.sourceQuestionId,
          sourceAnswerId: normalized.sourceAnswerId,
          displayOrder: Number(displayOrder),
          isPublished,
        })
        : await createCourseFaqAction(courseId, {
          commandId: (() => {
            const fingerprint = JSON.stringify([normalized, displayOrder, isPublished]);
            const existing = createCommands.current.get(fingerprint);
            if (existing) return existing;
            const generated = crypto.randomUUID();
            createCommands.current.set(fingerprint, generated);
            return generated;
          })(),
          ...normalized,
        });
      if (!result.success || !result.data) {
        setMessage('Chưa lưu được FAQ. Nội dung đang soạn vẫn được giữ.');
        return;
      }
      const saved = result.data;
      setFaqs((current) => current.some((faq) => faq.id === saved.id)
        ? current.map((faq) => faq.id === saved.id ? saved : faq)
        : [...current, saved].sort((left, right) => left.displayOrder - right.displayOrder));
      setSelectedId(saved.id);
      setIsPublished(saved.isPublished);
      createCommands.current.clear();
      setMessage(saved.isPublished ? 'FAQ đã được ghim trong CourseVersion này.' : 'Bản nháp FAQ đã được lưu.');
    } catch {
      setMessage('Chưa xác minh được trạng thái lưu FAQ. Nội dung đang soạn vẫn được giữ; hãy tải lại trước khi thử lại.');
    } finally {
      setSaving(false);
    }
  };

  const reloadFaq = async () => {
    if (!selectedVersionId || !selectedFaq) return;
    if (!window.confirm('Tải bản máy chủ sẽ thay nội dung đang có trong biểu mẫu. Tiếp tục?')) return;
    const result = await listCourseFaqsAction(courseId, selectedVersionId);
    if (!result.success || !result.data) {
      setMessage(result.message || 'Không thể tải bản máy chủ mới nhất. Nội dung đang sửa vẫn được giữ.');
      return;
    }
    setFaqs(result.data);
    const latest = result.data.find((faq) => faq.id === selectedFaq.id);
    if (latest) selectFaq(latest);
    else setMessage('FAQ này không còn tồn tại. Nội dung đang sửa vẫn được giữ trong biểu mẫu.');
  };

  if (loading) return <div className="workspace-page-tight py-10"><LoadingState title="Đang tải FAQ" description="Đang kiểm tra CourseVersion và nội dung đã biên tập." /></div>;

  return (
    <main className="workspace-page max-w-6xl space-y-6 py-6 md:py-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Button type="button" variant="ghost" asChild className="mb-2 -ml-3"><Link href={`/creator/studio/courses/${courseId}`}><ArrowLeft className="mr-2 size-4" />Quay lại nội dung</Link></Button>
          <h1 className="text-h1">FAQ của khóa học</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Biên tập câu trả lời trước khi ghim. FAQ thuộc riêng từng CourseVersion và không tự sao chép sang phiên bản khác.</p>
        </div>
        <Button type="button" variant="outline" onClick={startNew}><Plus className="mr-2 size-4" />FAQ mới</Button>
      </header>

      {course?.publishedVersions?.length ? (
        <div className="flex flex-col gap-2 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-foreground">{course.title} · FAQ được lưu riêng theo từng CourseVersion.</p>
          <label className="flex items-center gap-2 text-sm font-semibold text-foreground"><span>Phiên bản</span><Select aria-label="CourseVersion FAQ" className="h-10 rounded-lg border border-input bg-white px-3" value={selectedVersionId} onChange={(event) => {
            const versionId = event.target.value;
            if (versionId === selectedVersionId) return;
            if ((selectedFaq || question.trim() || answer.trim()) && !window.confirm('Chuyển CourseVersion sẽ bỏ nội dung đang có trong biểu mẫu. Tiếp tục?')) return;
            setSelectedId(null); setQuestion(''); setAnswer(''); setLessonId(''); setSourceQuestionId(''); setSourceAnswerId(''); setSourceAnswers([]); setDisplayOrder('0'); setIsPublished(false);
            setSelectedVersionId(versionId); void loadVersionData(versionId);
          }}>{course.publishedVersions.map((version) => <option key={version.id} value={version.id}>v{version.versionNumber}{version.id === course.activeVersionId ? ' · đang hoạt động' : ' · lịch sử'} — {version.title}</option>)}</Select></label>
        </div>
      ) : null}
      {message && <p role="status" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">{message}</p>}

      {!selectedVersionId ? <EmptyState title="Chưa có phiên bản xuất bản" description="Xuất bản Course để gắn FAQ vào một CourseVersion cụ thể." /> : (
        <div className="grid gap-6 lg:grid-cols-[minmax(17rem,0.8fr)_minmax(0,1.4fr)]">
          <Card className="glass-panel rounded-2xl border-white/70">
            <CardHeader><CardTitle className="flex items-center gap-2 text-base"><BookOpenCheck className="size-4 text-primary" />FAQ đã biên tập</CardTitle><CardDescription>Thứ tự hiển thị theo số ghim. Bản nháp chỉ bạn và Admin xem.</CardDescription></CardHeader>
            <CardContent className="space-y-2">
              <Input aria-label="Tìm FAQ" placeholder="Tìm câu hỏi, câu trả lời..." value={faqQuery} onChange={(event) => setFaqQuery(event.target.value)} />
              <Select aria-label="Trạng thái FAQ" value={faqStatus} onChange={(event) => setFaqStatus(event.target.value)} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"><option value="all">Tất cả FAQ</option><option value="draft">Bản nháp</option><option value="published">Đã ghim</option></Select>
              {filteredFaqs.length === 0 ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-muted-foreground">{faqs.length ? 'Không tìm thấy FAQ phù hợp.' : 'Chưa có FAQ trong phiên bản này.'}</p> : filteredFaqs.map((faq) => (
                <button key={faq.id} type="button" onClick={() => selectFaq(faq)} aria-current={selectedId === faq.id ? 'true' : undefined} className={`w-full rounded-xl border p-3 text-left transition-colors ${selectedId === faq.id ? 'border-primary bg-primary/5' : 'border-slate-200 bg-white hover:border-primary/40'}`}>
                  <span className="flex items-start justify-between gap-2"><span className="line-clamp-2 text-sm font-semibold text-slate-800">{faq.question}</span><span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">#{faq.displayOrder}</span></span>
                  <span className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold">
                    <span className={faq.isPublished && !faq.isHidden ? 'text-emerald-700' : 'text-amber-700'}>{faq.isHidden ? 'Ẩn kiểm duyệt' : faq.isPublished ? 'Đã ghim' : 'Bản nháp'}</span>
                    {faq.sourceAvailable === false && <span className="text-rose-700">Nguồn cần rà soát</span>}
                  </span>
                </button>
              ))}
            </CardContent>
          </Card>

          <Card className="glass-panel rounded-2xl border-white/70">
            <CardHeader><CardTitle className="text-base">{selectedFaq ? 'Biên tập FAQ' : 'Soạn FAQ mới'}</CardTitle><CardDescription>Chọn nguồn thảo luận nếu hữu ích, sau đó tự viết câu hỏi và câu trả lời sẽ hiển thị cho học viên.</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2"><label htmlFor="faq-question" className="text-sm font-semibold">Câu hỏi *</label><Input id="faq-question" value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={2000} placeholder="Viết câu hỏi đã biên tập" /></div>
              <div className="space-y-2"><label htmlFor="faq-answer" className="text-sm font-semibold">Câu trả lời *</label><Textarea id="faq-answer" value={answer} onChange={(event) => setAnswer(event.target.value)} maxLength={10000} rows={7} placeholder="Tự viết câu trả lời rõ ràng, không tự sao chép nội dung thảo luận" /></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2"><label htmlFor="faq-lesson" className="text-sm font-semibold">Bài học (tùy chọn)</label><Select id="faq-lesson" className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" value={lessonId} onChange={(event) => setLessonId(event.target.value)}><option value="">Toàn khóa học</option>{lessonOptions.map((lesson) => <option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}</Select></div>
                <div className="space-y-2"><label htmlFor="faq-order" className="text-sm font-semibold">Thứ tự ghim</label><Input id="faq-order" type="number" min="0" max="100000" value={displayOrder} onChange={(event) => setDisplayOrder(event.target.value)} /></div>
              </div>
              <div className="space-y-2">
                <label htmlFor="faq-source-question" className="text-sm font-semibold">Câu hỏi nguồn (tùy chọn)</label>
                <Select id="faq-source-question" className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" value={sourceQuestionId} onChange={(event) => {
                  const questionId = event.target.value;
                  setSourceQuestionId(questionId);
                  setSourceAnswerId('');
                  void loadSourceAnswers(questionId);
                }}>
                  <option value="">Không gắn nguồn thảo luận</option>
                  {threads.map((thread) => <option key={thread.id} value={thread.id}>{thread.title}</option>)}
                </Select>
                <label htmlFor="faq-source-answer" className="sr-only">Phản hồi chính thức làm nguồn</label>
                <Select id="faq-source-answer" className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm" value={sourceAnswerId} disabled={!sourceQuestionId || sourceAnswersLoading || sourceAnswers.length === 0} onChange={(event) => setSourceAnswerId(event.target.value)}>
                  <option value="">{sourceAnswersLoading ? 'Đang tải phản hồi chính thức...' : 'Không gắn phản hồi nguồn'}</option>
                  {sourceAnswers.map((reply) => <option key={reply.id} value={reply.id}>{reply.content.slice(0, 140)}</option>)}
                </Select>
                <p className="text-xs text-muted-foreground">Chỉ tải phản hồi chính thức của câu hỏi đang chọn. Trường FAQ luôn do bạn tự biên tập.</p>
              </div>
              {selectedFaq?.isHidden && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">FAQ đang bị ẩn bởi Admin. Admin cần xem xét lại trước khi xuất bản.</p>}
              <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm"><input type="checkbox" className="mt-1 size-4 accent-primary" checked={isPublished} disabled={Boolean(selectedFaq?.isHidden)} onChange={(event) => setIsPublished(event.target.checked)} /><span><span className="font-semibold">Ghim cho học viên</span><span className="mt-1 block text-xs text-muted-foreground">Chỉ hiển thị với enrollment đang hoạt động được pin đúng CourseVersion.</span></span></label>
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => void save()} disabled={saving || !question.trim() || !answer.trim() || !selectedVersionId || Boolean(selectedFaq?.isHidden)}>{saving ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}{isPublished ? 'Lưu và ghim' : 'Lưu bản nháp'}</Button>
                {selectedFaq && <Button type="button" variant="outline" disabled={saving} onClick={() => void reloadFaq()}>Tải lại phiên bản máy chủ</Button>}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </main>
  );
}
