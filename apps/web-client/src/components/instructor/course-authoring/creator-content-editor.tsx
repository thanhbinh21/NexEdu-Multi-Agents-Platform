'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, FileText, Save, UploadCloud, Video, X } from 'lucide-react';
import type { CreatorContentDocument, CreatorContentPractice } from '@lms/types';
import {
  createCourseAction, getCourseByIdAction, getCourseCurriculumAction, updateCourseAction,
} from '@/app/actions/instructor/courses';
import { confirmMediaUploadAction, requestMediaUploadAction } from '@/app/actions/instructor/media';
import { updateLessonAction } from '@/app/actions/instructor/curriculum';
import type { CourseDto, LessonDto } from '@/app/actions/instructor/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { PageHeader } from '@/components/ui/page-header';
import { StatusMessage } from '@/components/ui/status-message';
import { ErrorState, LoadingState } from '@/components/ui/empty-state';
import { toast } from '@/components/ui/toast';
import { useAppSelector } from '@/lib/redux/hooks';
import { shouldWarnCreatorNavigation } from '@/lib/creator/creator-navigation-guard';
import { safeCreatorActionError } from '@/lib/creator/safe-action-error';
import { CreatorContentPractices } from './creator-content-practices';
import { TranscriptReviewPanel } from './transcript-review-panel';
import { buildContentDocument, contentEditorValues, practiceIsSaved, type ContentEditorValues } from './creator-content-editor-state';

const LIST_PATH = '/creator/studio/contents';
type PrimaryLesson = { chapterId: string; lesson: LessonDto };
type Notice = { type: 'error' | 'success' | 'info'; message: string } | null;

function uploadFile(url: string, file: File, mimeType: string, fields?: Record<string, string>, progress?: (value: number) => void) {
  return new Promise<boolean>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open(fields ? 'POST' : 'PUT', url);
    if (!fields) xhr.setRequestHeader('Content-Type', mimeType);
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) progress?.(Math.round(event.loaded / event.total * 100)); };
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => resolve(false);
    xhr.ontimeout = () => resolve(false);
    xhr.timeout = 10 * 60 * 1000;
    if (fields) {
      const body = new FormData();
      Object.entries(fields).forEach(([key, value]) => body.append(key, value));
      body.append('file', file);
      xhr.send(body);
    } else xhr.send(file);
  });
}

export function CreatorContentEditor({ courseId }: { courseId?: string }) {
  const router = useRouter();
  const accountId = useAppSelector((state) => state.auth.user?.id);
  const [course, setCourse] = useState<CourseDto | null>(null);
  const courseRef = useRef<CourseDto | null>(null);
  const primaryRef = useRef<PrimaryLesson | null>(null);
  const creationKey = useRef<string | null>(null);
  const [primary, setPrimary] = useState<PrimaryLesson | null>(null);
  const [values, setValues] = useState(contentEditorValues);
  const [practices, setPractices] = useState<CreatorContentPractice[]>([]);
  const [savedPractices, setSavedPractices] = useState<CreatorContentPractice[]>([]);
  const [savedFingerprint, setSavedFingerprint] = useState('');
  const [loading, setLoading] = useState(Boolean(courseId));
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [operation, setOperation] = useState('');
  const inFlight = useRef(false);
  const navigating = useRef(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState(0);
  const [conflict, setConflict] = useState(false);
  const [transcriptDirty, setTranscriptDirty] = useState(false);
  const locked = Boolean(course?.reviewStatus === 'SUBMITTED' || course?.reviewStatus === 'APPROVED');
  const busy = Boolean(operation);
  const fingerprint = JSON.stringify({ values, practices });
  const dirty = savedFingerprint ? fingerprint !== savedFingerprint || transcriptDirty
    : Boolean(values.title || values.description || values.body || practices.length || values.attachments.length || values.mediaAssetId || values.youtubeUrl);

  const rememberCourse = useCallback((next: CourseDto) => {
    courseRef.current = next;
    setCourse(next);
  }, []);

  useEffect(() => {
    if (!courseId) return;
    let active = true;
    void Promise.all([getCourseByIdAction(courseId), getCourseCurriculumAction(courseId)]).then(([result, curriculum]) => {
      if (!active) return;
      if (!result.success || !result.data || result.data.creatorResourceKind !== 'CONTENT' || !curriculum.success || !curriculum.data) {
        setLoadError(true); return;
      }
      const nextPrimary = curriculum.data.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => ({ chapterId: chapter.id, lesson })))[0];
      if (!nextPrimary) { setLoadError(true); return; }
      rememberCourse(result.data);
      primaryRef.current = nextPrimary;
      setPrimary(nextPrimary);
      const nextValues = contentEditorValues(result.data, nextPrimary.lesson);
      const nextPractices = result.data.authoringDraft?.creatorContentDocument?.practice ?? [];
      setValues(nextValues); setPractices(nextPractices); setSavedPractices(nextPractices);
      setSavedFingerprint(JSON.stringify({ values: nextValues, practices: nextPractices }));
      setLoadError(false);
    }).catch(() => { if (active) setLoadError(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [courseId, retry, rememberCourse]);

  useEffect(() => {
    const unload = (event: BeforeUnloadEvent) => {
      if ((dirty || inFlight.current) && !navigating.current) { event.preventDefault(); event.returnValue = ''; }
    };
    const click = (event: MouseEvent) => {
      if (navigating.current || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') as HTMLAnchorElement | null : null;
      if (!link || link.target === '_blank' || !shouldWarnCreatorNavigation(dirty || inFlight.current, window.location.href, link.href)) return;
      if (inFlight.current || !window.confirm('Bạn còn thay đổi chưa lưu. Rời trang và bỏ những thay đổi này?')) {
        event.preventDefault(); event.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', click, true);
    return () => { window.removeEventListener('beforeunload', unload); document.removeEventListener('click', click, true); };
  }, [dirty]);

  function change<K extends keyof ContentEditorValues>(key: K, value: ContentEditorValues[K]) {
    if (transcriptDirty && ['format', 'videoKind', 'mediaAssetId', 'youtubeUrl'].includes(key)) {
      fail('Hãy lưu hoặc hủy chỉnh sửa Transcript trước khi thay đổi video hay dạng bài học.');
      return;
    }
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => { const next = { ...current }; delete next[key]; return next; });
    setNotice(null);
  }

  function fail(message: string) { setNotice({ type: 'error', message }); }

  async function ensureDraft(): Promise<{ course: CourseDto; primary: PrimaryLesson } | null> {
    if (courseRef.current && primaryRef.current) return { course: courseRef.current, primary: primaryRef.current };
    if (!accountId) { fail('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'); return null; }
    if (values.title.trim().length < 3 || values.title.trim().length > 150 || values.description.trim().length < 10 || values.description.trim().length > 4000) {
      fail('Hãy nhập tên và mô tả hợp lệ trong Thông tin cơ bản trước khi tải tệp hoặc lưu bài thực hành.');
      document.getElementById('content-title')?.focus(); return null;
    }
    // Retain the same creation command across a lost response and retry; never create a replacement draft.
    if (!creationKey.current) {
      creationKey.current = crypto.randomUUID();
    }
    // Read the command's resource first: a previous create response may have been interrupted.
    const previous = await getCourseByIdAction(creationKey.current);
    let id = previous.success && previous.data?.creatorResourceKind === 'CONTENT' ? previous.data.id : null;
    if (!id) {
      if (previous.code !== 404) { fail('Chưa xác nhận được trạng thái bản nháp. Hãy thử lại khi kết nối ổn định.'); return null; }
      const created = await createCourseAction(values.title.trim(), values.description.trim(), 'CONTENT', creationKey.current, undefined, values.format);
      if (!created.success || !created.courseId) { fail('Chưa tạo được bản nháp. Dữ liệu đã nhập vẫn được giữ; hãy thử lại.'); return null; }
      id = created.courseId;
    }
    const [result, curriculum] = await Promise.all([getCourseByIdAction(id), getCourseCurriculumAction(id)]);
    const nextPrimary = curriculum.data?.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => ({ chapterId: chapter.id, lesson })))[0];
    if (!result.success || !result.data || !curriculum.success || !nextPrimary) { fail('Chưa tải được bản nháp vừa tạo. Hãy thử lại; dữ liệu đang nhập vẫn được giữ.'); return null; }
    rememberCourse(result.data); primaryRef.current = nextPrimary; setPrimary(nextPrimary);
    return { course: result.data, primary: nextPrimary };
  }

  async function persist(document: CreatorContentDocument, target: CourseDto) {
    const draft = target.authoringDraft;
    const result = await updateCourseAction(target.id, {
      title: document.title, description: document.description, level: values.level,
      expectedRevision: target.draftRevision ?? 0,
      authoringDraft: {
        ...draft,
        creatorContentFormat: values.format, creatorContentDocument: document,
        promise: {
          ...(draft?.promise ?? { outcomes: [], targetLearners: ['Người học quan tâm đến chủ đề này'], prerequisites: [], workload: 'Một bài học', completionSummary: 'Xem hoặc đọc bài học chính.' }),
          language: values.language,
          guidedLearningMinutes: draft?.promise?.guidedLearningMinutes ?? null,
          optionalPracticeMinutes: draft?.promise?.optionalPracticeMinutes ?? null,
        },
        completionPolicy: {
          requiredAssessmentKeys: draft?.completionPolicy.requiredAssessmentKeys ?? [],
          outcomeMappings: (draft?.completionPolicy.outcomeMappings ?? []).map((mapping) => ({ ...mapping, assessmentEvidence: mapping.assessmentEvidence ?? [] })),
        },
      },
    });
    if (!result.success || !result.data) {
      if (result.code === 409) setConflict(true);
      fail(safeCreatorActionError(result.code, 'Chưa lưu được Content. Dữ liệu đang nhập vẫn được giữ; hãy thử lại.'));
      return false;
    }
    rememberCourse(result.data);
    setSavedPractices(document.practice);
    const previous = primaryRef.current;
    if (previous) {
      const lesson = document.lesson;
      const next = { ...previous, lesson: {
        ...previous.lesson,
        title: lesson.title,
        sourceType: lesson.format === 'VIDEO' && lesson.source.kind === 'YOUTUBE' ? 'YOUTUBE' as const : 'UPLOAD' as const,
        mediaAssetId: lesson.format === 'VIDEO' && lesson.source.kind === 'MEDIA' ? lesson.source.mediaAssetId : null,
        videoUrl: lesson.format === 'VIDEO' && lesson.source.kind === 'YOUTUBE' ? lesson.source.url : null,
        content: lesson.format === 'ARTICLE' && lesson.source.kind === 'TEXT' ? lesson.source.body : null,
      } };
      primaryRef.current = next;
      setPrimary(next);
    }
    return true;
  }

  async function savePractice(key: string) {
    if (inFlight.current || locked || conflict) return false;
    const candidate = practices.flatMap((practice) => {
      if (practice.key === key) return [practice];
      const saved = savedPractices.find((item) => item.key === practice.key);
      return saved ? [saved] : [];
    });
    const checked = buildContentDocument(values, primaryRef.current?.lesson.id ?? '00000000-0000-4000-8000-000000000001', candidate);
    if (!checked.document) { setErrors(checked.errors); fail('Hãy hoàn tất thông tin cơ bản, nội dung chính và thông tin bài thực hành trước khi lưu.'); return false; }
    inFlight.current = true; setOperation(`practice:${key}`); setNotice(null);
    try {
      const target = await ensureDraft();
      if (!target) return false;
      const document = buildContentDocument(values, target.primary.lesson.id, candidate).document!;
      if (!await persist(document, target.course)) return false;
      const nextPractices = practices.map((practice, order) => ({ ...(practice.key === key ? document.practice.find((item) => item.key === key)! : practice), order }));
      setPractices(nextPractices);
      if (nextPractices.every((practice) => practiceIsSaved(practice, document.practice))) setSavedFingerprint(JSON.stringify({ values, practices: nextPractices }));
      return true;
    } catch { fail('Chưa xác nhận được kết quả lưu bài thực hành. Dữ liệu đang nhập vẫn được giữ.'); return false; }
    finally { inFlight.current = false; setOperation(''); }
  }

  async function finish() {
    if (inFlight.current || locked || conflict) return;
    const checked = buildContentDocument(values, primaryRef.current?.lesson.id ?? '00000000-0000-4000-8000-000000000001', practices);
    setErrors(checked.errors);
    if (!checked.document) {
      fail('Content còn thông tin chưa hợp lệ. Hãy kiểm tra các trường được đánh dấu.');
      document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); return;
    }
    const pending = practices.findIndex((practice) => !practiceIsSaved(practice, savedPractices));
    if (pending >= 0) { fail(`Bài thực hành ${pending + 1} chưa lưu. Hãy lưu bài thực hành trước khi lưu hoàn tất Content.`); document.getElementById('content-practices')?.scrollIntoView({ block: 'start' }); return; }
    if (transcriptDirty) { fail('Transcript còn chỉnh sửa chưa lưu. Hãy lưu hoặc hủy chỉnh sửa Transcript trước khi hoàn tất.'); return; }
    inFlight.current = true; setOperation('finish'); setNotice(null);
    try {
      const target = await ensureDraft();
      if (!target) return;
      const document = buildContentDocument(values, target.primary.lesson.id, practices).document!;
      if (!await persist(document, target.course)) return;
      setSavedFingerprint(fingerprint);
      navigating.current = true;
      toast('success', 'Đã lưu Content thành công.');
      router.push(LIST_PATH);
    } catch { fail('Chưa xác nhận được kết quả lưu Content. Dữ liệu đang nhập vẫn được giữ; hãy kiểm tra kết nối và thử lại.'); }
    finally { inFlight.current = false; setOperation(''); }
  }

  async function upload(kind: 'video' | 'pdf' | 'attachment', file?: File) {
    if (!file || inFlight.current || locked || conflict) return;
    if (kind === 'video' && transcriptDirty) { fail('Hãy lưu hoặc hủy chỉnh sửa Transcript trước khi thay video.'); return; }
    const videoTypes: Record<string, string> = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', avi: 'video/x-msvideo' };
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    const mimeType = kind === 'video' ? videoTypes[extension] : extension === 'pdf' ? 'application/pdf' : undefined;
    if (!mimeType || (file.type && file.type !== mimeType) || file.size < 1 || file.size > 100 * 1024 * 1024 || file.name.length > 200) {
      fail(kind === 'video' ? 'Chọn video MP4, WebM, MOV hoặc AVI, tối đa 100 MiB; tên tệp tối đa 200 ký tự.' : 'Chọn tệp PDF hợp lệ, tối đa 100 MiB; tên tệp tối đa 200 ký tự.'); return;
    }
    if (kind === 'attachment' && values.attachments.length >= 10) { fail('Mỗi Content có tối đa 10 PDF đính kèm.'); return; }
    inFlight.current = true; setOperation(`upload:${kind}`); setProgress(0); setNotice(null);
    try {
      const target = await ensureDraft();
      if (!target) return;
      const requested = await requestMediaUploadAction({ filename: file.name, mimeType, size: file.size, type: kind === 'video' ? 'VIDEO' : 'DOCUMENT', courseId: target.course.id, ...(kind === 'video' ? { lessonId: target.primary.lesson.id } : {}) });
      if (!requested.success || !requested.data) { fail('Chưa chuẩn bị được lượt tải tệp. Hãy thử lại.'); return; }
      const upload = requested.data;
      if (!await uploadFile(upload.presignedUrl, file, mimeType, upload.uploadMethod === 'POST_FORM' ? upload.uploadFields : undefined, setProgress)) { fail('Tải tệp thất bại. Dữ liệu đang nhập vẫn được giữ; hãy thử lại.'); return; }
      const confirmed = await confirmMediaUploadAction(upload.mediaId);
      if (!confirmed.success || !confirmed.data?.id) { fail('Chưa xác nhận được tệp đã tải. Hãy kiểm tra kết nối và thử lại.'); return; }
      const id = confirmed.data.id;
      if (kind === 'video') {
        // Bind media through the existing lesson owner flow so transcript review can run immediately.
        change('mediaAssetId', id); change('videoKind', 'MEDIA');
        const updated = await updateLessonAction(target.course.id, target.primary.chapterId, target.primary.lesson.id, { mediaAssetId: id, videoUrl: null, sourceType: 'UPLOAD' });
        const fresh = await getCourseByIdAction(target.course.id);
        if (!updated.success || !fresh.success || !fresh.data) { fail('Video đã tải nhưng chưa xác nhận được liên kết với bài học. Dữ liệu vẫn được giữ để lưu lại.'); return; }
        rememberCourse(fresh.data);
        const next = { ...target.primary, lesson: { ...target.primary.lesson, mediaAssetId: id, videoUrl: null, sourceType: 'UPLOAD' as const } };
        primaryRef.current = next; setPrimary(next);
      } else if (kind === 'pdf') change('pdf', { mediaAssetId: id, filename: file.name });
      else {
        const basename = file.name.replace(/\.pdf$/iu, '').slice(0, 200).trim();
        change('attachments', [...values.attachments, { title: basename.length >= 2 ? basename : 'Tài liệu PDF', filename: file.name, mediaAssetId: id }]);
      }
      setNotice({ type: 'info', message: 'Tệp đã tải lên. Bấm Lưu hoàn tất để lưu cùng Content.' });
    } catch { fail('Không thể hoàn tất tải tệp. Dữ liệu đang nhập vẫn được giữ; hãy thử lại.'); }
    finally { inFlight.current = false; setOperation(''); }
  }

  if (loading) return <LoadingState title="Đang tải Content…" />;
  if (loadError) return <ErrorState title="Chưa tải được Content" description="Dữ liệu chưa được thay đổi. Hãy thử tải lại." onRetry={() => { setLoading(true); setRetry((value) => value + 1); }} />;

  const transcriptSourceMatches = primary && (values.videoKind === 'MEDIA'
    ? Boolean(values.mediaAssetId) && primary.lesson.mediaAssetId === values.mediaAssetId && primary.lesson.sourceType !== 'YOUTUBE'
    : Boolean(values.youtubeUrl.trim()) && primary.lesson.videoUrl === values.youtubeUrl.trim() && primary.lesson.sourceType === 'YOUTUBE');

  const fieldError = (key: string) => errors[key] ? <p id={`content-${key}-error`} className="text-sm text-destructive">{errors[key]}</p> : null;
  const uploadControl = (kind: 'video' | 'pdf' | 'attachment', label: string) => <div className="flex flex-wrap items-center gap-3">
    <Button type="button" variant="outline" onClick={() => document.getElementById(`content-upload-${kind}`)?.click()} disabled={busy || (kind === 'attachment' && values.attachments.length >= 10)}><UploadCloud />{operation === `upload:${kind}` ? `Đang tải ${progress}%…` : label}</Button>
    <input id={`content-upload-${kind}`} type="file" accept={kind === 'video' ? '.mp4,.webm,.mov,.avi,video/mp4,video/webm,video/quicktime,video/x-msvideo' : '.pdf,application/pdf'} className="sr-only" tabIndex={-1} aria-hidden="true" disabled={busy} onChange={(event) => { void upload(kind, event.target.files?.[0]); event.currentTarget.value = ''; }} />
    <span className="text-xs text-muted-foreground">Tối đa 100 MiB / tệp</span>
  </div>;

  return <div className="flex flex-col gap-6 pb-6">
    <PageHeader variant="workspace" title={courseId ? 'Biên tập Content' : 'Tạo Content'} description="Soạn bài học, thêm tài liệu và bài thực hành trong cùng một trang." breadcrumb={<Link href={LIST_PATH} className="inline-flex items-center gap-2 hover:text-primary"><ArrowLeft className="size-4" />Danh sách Content</Link>} actions={<div className="flex flex-wrap items-center gap-3">
      <span role="status" className="text-sm text-muted-foreground">{busy ? operation === 'finish' ? 'Đang lưu Content…' : operation.startsWith('practice:') ? 'Đang lưu bài thực hành…' : `Đang tải tệp ${progress}%…` : notice?.type === 'error' ? 'Chưa lưu thành công' : dirty ? 'Có thay đổi chưa lưu' : course ? 'Đã lưu' : 'Chưa lưu'}</span>
      <Button type="button" onClick={() => void finish()} disabled={busy || locked || conflict} loading={operation === 'finish'}><Save />Lưu hoàn tất</Button>
    </div>} />

    {notice && (notice.type === 'info' ? <p role="status" className="rounded-xl border border-border bg-muted/50 p-4 text-sm">{notice.message}</p> : <StatusMessage type={notice.type} message={notice.message} />)}
    {locked && <p role="status" className="rounded-xl border border-border bg-muted/50 p-4 text-sm">Content đang được xét duyệt và tạm khóa chỉnh sửa. Bạn có thể xem thông tin hiện tại.</p>}
    {conflict && <div role="alert" className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm"><p>Content đã thay đổi ở phiên khác. Dữ liệu đang nhập vẫn được giữ. Mở bản hiện tại để đối chiếu trước khi tiếp tục.</p><Button type="button" variant="link" asChild><a href={`${LIST_PATH}/${course?.id}`} target="_blank" rel="noreferrer">Mở bản hiện tại</a></Button></div>}

    <div className="grid min-w-0 gap-8 xl:grid-cols-[minmax(0,1fr)_200px] 2xl:grid-cols-[minmax(0,1fr)_240px]">
      <fieldset disabled={busy || locked || conflict} className="min-w-0 rounded-2xl border border-border/60 bg-white/80">
        <legend className="sr-only">Nội dung Content</legend>
        <section id="content-basics" aria-labelledby="content-basics-heading" className="scroll-mt-6 p-5 sm:p-8">
          <h2 id="content-basics-heading" className="text-lg font-semibold">Thông tin cơ bản</h2>
          <p className="mt-1 text-sm text-muted-foreground">Giới thiệu ngắn gọn bài học và điều người học sẽ nhận được. Các trường có * là bắt buộc.</p>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div className="flex flex-col gap-2 md:col-span-2"><label htmlFor="content-title" className="text-sm font-semibold">Tên Content *</label><Input id="content-title" value={values.title} maxLength={150} required aria-invalid={Boolean(errors.title)} aria-describedby={errors.title ? 'content-title-error' : undefined} onChange={(event) => change('title', event.target.value)} placeholder="Ví dụ: Thiết kế retry an toàn cho API" />{fieldError('title')}</div>
            <div className="flex flex-col gap-2 md:col-span-2"><label htmlFor="content-description" className="text-sm font-semibold">Mô tả Content *</label><Textarea id="content-description" value={values.description} maxLength={4000} rows={3} required aria-invalid={Boolean(errors.description)} aria-describedby={errors.description ? 'content-description-error' : undefined} onChange={(event) => change('description', event.target.value)} placeholder="Người học sẽ hiểu hoặc làm được gì sau bài học này?" />{fieldError('description')}</div>
            <div className="flex flex-col gap-2"><label htmlFor="content-level" className="text-sm font-semibold">Trình độ</label><Select id="content-level" value={values.level} onChange={(event) => change('level', event.target.value as CourseDto['level'])}><option value="BEGINNER">Cơ bản</option><option value="INTERMEDIATE">Trung cấp</option><option value="ADVANCED">Nâng cao</option></Select></div>
            <div className="flex flex-col gap-2"><label htmlFor="content-language" className="text-sm font-semibold">Ngôn ngữ bài học</label><Select id="content-language" value={values.language} onChange={(event) => change('language', event.target.value)}><option value="vi">Tiếng Việt</option><option value="en">Tiếng Anh</option>{!['vi', 'en'].includes(values.language) && <option value={values.language}>{values.language}</option>}</Select></div>
          </div>
        </section>

        <section id="content-main" aria-labelledby="content-main-heading" className="scroll-mt-6 border-t border-border/60 p-5 sm:p-8">
          <h2 id="content-main-heading" className="text-lg font-semibold">Nội dung chính</h2>
          <fieldset className="mt-5 flex flex-wrap gap-3"><legend className="mb-2 text-sm font-semibold">Dạng bài học *</legend>{(['VIDEO', 'ARTICLE'] as const).map((format) => <label key={format} className="flex cursor-pointer items-center gap-2 rounded-xl border border-input px-4 py-3 has-checked:border-primary has-checked:bg-primary/5"><input type="radio" name="content-format" value={format} checked={values.format === format} onChange={() => change('format', format)} className="size-4 accent-primary" />{format === 'VIDEO' ? <Video className="size-4" /> : <FileText className="size-4" />}<span className="text-sm font-semibold">{format === 'VIDEO' ? 'Video' : 'Bài đọc'}</span></label>)}</fieldset>
          {values.format === 'VIDEO' ? <div className="mt-5 flex flex-col gap-4">
            <fieldset className="flex flex-wrap gap-5"><legend className="sr-only">Nguồn video</legend>{(['MEDIA', 'YOUTUBE'] as const).map((kind) => <label key={kind} className="flex items-center gap-2 text-sm"><input type="radio" name="video-kind" checked={values.videoKind === kind} onChange={() => change('videoKind', kind)} className="accent-primary" />{kind === 'MEDIA' ? 'Tải video lên' : 'YouTube'}</label>)}</fieldset>
            {values.videoKind === 'MEDIA' ? <div className="flex flex-col gap-3 rounded-xl border border-dashed border-input p-5">{values.mediaAssetId && <p className="flex items-center gap-2 text-sm"><CheckCircle2 className="size-4 text-success" />Đã có video cho bài học</p>}{uploadControl('video', values.mediaAssetId ? 'Thay video' : 'Chọn video')}<p className="text-xs text-muted-foreground">MP4, WebM, MOV hoặc AVI.</p></div> : <div className="flex flex-col gap-2"><label htmlFor="content-video" className="text-sm font-semibold">Đường dẫn YouTube *</label><Input id="content-video" type="url" value={values.youtubeUrl} aria-invalid={Boolean(errors.video)} aria-describedby={errors.video ? 'content-video-error' : undefined} onChange={(event) => change('youtubeUrl', event.target.value)} placeholder="https://www.youtube.com/watch?v=…" /><p className="text-xs text-muted-foreground">Đường dẫn được gắn khi bạn lưu Content.</p></div>}
            {fieldError('video')}
          </div> : <div className="mt-5 flex flex-col gap-4">
            <fieldset className="flex flex-wrap gap-5"><legend className="sr-only">Nguồn bài đọc</legend>{(['TEXT', 'PDF'] as const).map((source) => <label key={source} className="flex items-center gap-2 text-sm"><input type="radio" name="article-source" checked={values.articleSource === source} onChange={() => change('articleSource', source)} className="accent-primary" />{source === 'TEXT' ? 'Soạn văn bản' : 'Dùng PDF'}</label>)}</fieldset>
            {values.articleSource === 'TEXT' ? <div className="flex flex-col gap-2"><label htmlFor="content-body" className="text-sm font-semibold">Nội dung bài đọc *</label><Textarea id="content-body" value={values.body} maxLength={100000} rows={14} required aria-invalid={Boolean(errors.body)} aria-describedby={errors.body ? 'content-body-error' : 'content-body-help'} onChange={(event) => change('body', event.target.value)} placeholder="Soạn bài đọc tại đây…" className="leading-7" /><p id="content-body-help" className="text-xs text-muted-foreground">Hỗ trợ Markdown để định dạng nội dung, danh sách và khối mã.</p>{fieldError('body')}</div> : <div className="flex flex-col gap-3 rounded-xl border border-dashed border-input p-5">{values.pdf && <p className="break-all text-sm">{values.pdf.filename}</p>}{uploadControl('pdf', values.pdf ? 'Thay PDF bài đọc' : 'Chọn PDF bài đọc')}{fieldError('pdf')}</div>}
          </div>}
        </section>

        <section id="content-attachments" aria-labelledby="content-attachments-heading" className="scroll-mt-6 border-t border-border/60 p-5 sm:p-8">
          <h2 id="content-attachments-heading" className="text-lg font-semibold">PDF đính kèm</h2>
          <p className="mb-5 mt-1 text-sm text-muted-foreground">Tài liệu bổ sung cho bài học. Tối đa 10 PDF, không bắt buộc.</p>
          {uploadControl('attachment', 'Thêm PDF đính kèm')}
          {values.attachments.length > 0 ? <ul className="mt-4 divide-y divide-border/60">{values.attachments.map((attachment) => <li key={attachment.mediaAssetId} className="flex min-w-0 items-center gap-3 py-3"><FileText className="size-5 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 break-all text-sm">{attachment.filename}</span><Button type="button" size="icon" variant="ghost" aria-label={`Gỡ PDF ${attachment.filename}`} onClick={() => change('attachments', values.attachments.filter((item) => item.mediaAssetId !== attachment.mediaAssetId))}><X /></Button></li>)}</ul> : <p className="mt-4 text-sm text-muted-foreground">Chưa có PDF đính kèm.</p>}
          {fieldError('attachments')}
        </section>

        <section id="content-practices" aria-labelledby="content-practices-heading" className="scroll-mt-6 border-t border-border/60 p-5 sm:p-8">
          <h2 id="content-practices-heading" className="mb-1 text-lg font-semibold">Bài thực hành</h2>
          <p className="mb-5 text-sm text-muted-foreground">Lưu từng bài khi hoàn tất. Sau khi xuất bản lộ trình, học viên có thể nộp bài để nhận phản hồi.</p>
          <CreatorContentPractices hideHeading practices={practices} savedPractices={savedPractices} onChange={(next) => { setPractices(next); setNotice(null); }} onSave={savePractice} disabled={busy || locked || conflict} savingKey={operation.startsWith('practice:') ? operation.slice(9) : undefined} />
          {fieldError('practice')}
        </section>

        {values.format === 'VIDEO' && <section id="content-transcript" aria-labelledby="content-transcript-heading" className="scroll-mt-6 border-t border-border/60 p-5 sm:p-8">
          <h2 id="content-transcript-heading" className="text-lg font-semibold">Transcript</h2>
          <p className="mb-5 mt-1 text-sm text-muted-foreground">Transcript gắn với video đã lưu. Kiểm tra, lưu và duyệt trước khi sử dụng cho học viên.</p>
          {course && primary && transcriptSourceMatches ? <TranscriptReviewPanel key={`${primary.lesson.id}:${primary.lesson.mediaAssetId ?? primary.lesson.videoUrl}`} courseId={course.id} lessonId={primary.lesson.id} mediaAssetId={primary.lesson.mediaAssetId} privateContent draftRevision={course.draftRevision ?? 0} onRevisionChange={(revision) => rememberCourse({ ...courseRef.current!, draftRevision: revision })} onDirtyChange={setTranscriptDirty} /> : <p className="rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">Tải video lên hoặc lưu Content có YouTube để biên tập transcript.</p>}
        </section>}
      </fieldset>

      <aside className="hidden xl:block"><nav aria-label="Các phần của Content" className="sticky top-6 flex flex-col gap-1"><p className="mb-3 text-sm font-semibold">Trong trang này</p>{[['content-basics', 'Thông tin cơ bản'], ['content-main', 'Nội dung chính'], ['content-attachments', 'PDF đính kèm'], ['content-practices', `Bài thực hành${practices.length ? ` (${practices.length})` : ''}`], ...(values.format === 'VIDEO' ? [['content-transcript', 'Transcript']] : [])].map(([id, label]) => <a key={id} href={`#${id}`} className="rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-primary/5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{label}</a>)}<p className="mt-5 text-xs leading-5 text-muted-foreground">Content được lưu vào thư viện riêng. Xuất bản lại lộ trình để cập nhật nội dung cho học viên.</p></nav></aside>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-5"><Button type="button" variant="ghost" asChild><Link href={LIST_PATH}>Quay lại danh sách</Link></Button><Button type="button" disabled={busy || locked || conflict} loading={operation === 'finish'} onClick={() => void finish()}><Save />Lưu hoàn tất</Button></div>
  </div>;
}
