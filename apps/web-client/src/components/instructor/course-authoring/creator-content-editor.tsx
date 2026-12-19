'use client';

import { creatorFileMimeType, uploadFile, videoTypes } from './creator-media-upload';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  FileText,
  Film,
  Loader2,
  UploadCloud,
  Video,
  X,
} from 'lucide-react';
import type { CreatorContentPractice } from '@lms/types';
import {
  createCourseAction, getCourseByIdAction, getCourseCurriculumAction, saveContentDraftAction,
} from '@/app/actions/instructor/courses';
import { confirmMediaUploadAction, getMediaAssetAction, requestMediaUploadAction } from '@/app/actions/instructor/media';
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
import { scheduleTask } from '@/lib/schedule-task';
import { getAllowlistedYoutubeVideoId } from '@/lib/learning/lesson-media-delivery';
import { cn } from '@/lib/utils';
import { CreatorContentPractices } from './creator-content-practices';
import { CreatorVideoPreview, type CreatorVideoPreviewStatus } from './creator-video-preview';
import { TranscriptReviewPanel } from './transcript-review-panel';
import {
  buildContentDocument,
  clearLocalContentDraft,
  CONTENT_WIZARD_STEPS,
  contentDraftStorageKey,
  contentEditorValues,
  findFirstInvalidStep,
  formatFileSizeVi,
  formatVideoFormatLabel,
  getContentStepStatuses,
  normalizeContentWizardStep,
  readLocalContentDraft,
  validateContentStep,
  writeLocalContentDraft,
  type ContentEditorValues,
  type ContentVideoMetadata,
  type ContentWizardStep,
} from './creator-content-editor-state';

const LIST_PATH = '/creator/studio/contents';
type PrimaryLesson = { chapterId: string; lesson: LessonDto };
type Notice = { type: 'error' | 'success' | 'info'; message: string } | null;
type AreaErrorKey = 'video' | 'pdf' | 'attachment' | 'practice' | 'transcript';
type AreaErrors = Partial<Record<AreaErrorKey, string>>;

function videoUploadStatusLabel(
  meta: ContentVideoMetadata | null,
  previewStatus: CreatorVideoPreviewStatus,
): { label: string; toneClass: string } {
  if (meta?.status === 'UPLOADING') {
    return { label: `Đang tải lên ${meta.progress ?? 0}%`, toneClass: 'border-primary/25 bg-primary/10 text-primary' };
  }
  if (meta?.status === 'CONFIRMING') {
    return { label: 'Đang xác nhận tệp…', toneClass: 'border-primary/25 bg-primary/10 text-primary' };
  }
  if (meta?.status === 'FAILED') {
    return { label: 'Tải lên thất bại', toneClass: 'border-destructive/30 bg-destructive/10 text-destructive' };
  }
  if (previewStatus === 'ready') {
    return { label: 'Sẵn sàng xem trước', toneClass: 'border-emerald-200 bg-emerald-50 text-emerald-800' };
  }
  if (previewStatus === 'processing') {
    return { label: 'Đang xử lý phát trực tiếp', toneClass: 'border-amber-200 bg-amber-50 text-amber-900' };
  }
  if (meta?.status === 'UPLOADED') {
    return { label: 'Đã tải lên', toneClass: 'border-emerald-200 bg-emerald-50 text-emerald-800' };
  }
  return { label: 'Đang kiểm tra tệp…', toneClass: 'border-border bg-muted text-muted-foreground' };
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
  const [areaErrors, setAreaErrors] = useState<AreaErrors>({});
  const [progress, setProgress] = useState(0);
  const [conflictId, setConflictId] = useState<string | null>(null);
  const conflict = conflictId !== null;
  const [transcriptDirty, setTranscriptDirty] = useState(false);
  const [currentStep, setCurrentStep] = useState<ContentWizardStep>(1);
  const [videoMeta, setVideoMeta] = useState<ContentVideoMetadata | null>(null);
  const [pdfMeta, setPdfMeta] = useState<{ filename: string; mimeType: string; size: number } | null>(null);
  const [step2PreviewStatus, setStep2PreviewStatus] = useState<CreatorVideoPreviewStatus>('loading');
  const [saveFailed, setSaveFailed] = useState(false);
  const command = useRef<{ payload: string; id: string } | null>(null);
  const stepRef = useRef<ContentWizardStep>(1);
  const localRestoredRef = useRef(false);

  const locked = Boolean(course?.reviewStatus === 'SUBMITTED' || course?.reviewStatus === 'APPROVED');
  const busy = Boolean(operation) && operation !== 'autosave';
  const fingerprint = JSON.stringify({ values, practices });
  const changed = savedFingerprint ? fingerprint !== savedFingerprint
    : fingerprint !== JSON.stringify({ values: contentEditorValues(), practices: [] });
  const dirty = changed || transcriptDirty;

  const storageKey = useMemo(
    () => (accountId ? contentDraftStorageKey(accountId, course?.id ?? courseId) : null),
    [accountId, course?.id, courseId],
  );

  const stepStatuses = useMemo(
    () => getContentStepStatuses(values, practices, savedPractices, transcriptDirty, false),
    [values, practices, savedPractices, transcriptDirty],
  );

  const rememberCourse = useCallback((next: CourseDto) => {
    courseRef.current = next;
    setCourse(next);
  }, []);

  const syncWizardUrl = useCallback((targetStep: ContentWizardStep, resolvedCourseId?: string) => {
    if (typeof window === 'undefined') return;
    const id = resolvedCourseId ?? courseRef.current?.id ?? courseId;
    const pathname = id ? `${LIST_PATH}/${encodeURIComponent(id)}` : `${LIST_PATH}/create`;
    const url = new URL(window.location.href);
    url.pathname = pathname;
    url.searchParams.set('step', String(targetStep));
    window.history.replaceState(null, '', `${url.pathname}${url.search}`);
  }, [courseId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const param = new URLSearchParams(window.location.search).get('step');
    if (param === null) return;
    return scheduleTask(() => {
      stepRef.current = normalizeContentWizardStep(param);
      setCurrentStep(stepRef.current);
    });
  }, []);

  // Restore partial local edits on /contents/create before a server draft exists.
  useEffect(() => {
    if (courseId || courseRef.current || !storageKey || localRestoredRef.current) return;
    const snapshot = readLocalContentDraft(storageKey);
    if (!snapshot) return;
    return scheduleTask(() => {
      localRestoredRef.current = true;
      creationKey.current = snapshot.creationKey ?? null;
      if (snapshot.practices) setPractices(snapshot.practices);
      setValues((current) => {
        const hasTyped = Boolean(current.title || current.description || current.body || current.mediaAssetId || current.youtubeUrl);
        return hasTyped ? current : snapshot.values;
      });
    });
  }, [courseId, storageKey]);

  // Persist partial edits locally so accidental refresh never loses Step 1-3 input.
  useEffect(() => {
    if (!storageKey || loading || loadError || locked) return;
    if (!dirty) {
      if (courseId || courseRef.current || localRestoredRef.current) clearLocalContentDraft(storageKey);
      return;
    }
    const timer = setTimeout(() => {
      writeLocalContentDraft(storageKey, {
        version: 1,
        creationKey: creationKey.current ?? undefined,
        practices,
        baseRevision: courseRef.current?.draftRevision ?? 0,
        values,
        savedAt: new Date().toISOString(),
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [storageKey, values, practices, dirty, loading, loadError, locked, courseId]);

  // Load existing Content draft and curriculum on open/reopen.
  useEffect(() => {
    if (!courseId || !accountId) return;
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
      const nextPractices = result.data.authoringDraft?.creatorContentPartial?.practices ?? result.data.authoringDraft?.creatorContentDocument?.practice ?? [];
      const snapshot = accountId ? readLocalContentDraft(contentDraftStorageKey(accountId, courseId)) : null;
      const recover = snapshot && snapshot.baseRevision === result.data.draftRevision;
      setValues(recover ? snapshot.values : nextValues);
      setPractices(recover ? snapshot.practices ?? nextPractices : nextPractices);
      setSavedPractices(nextPractices);
      setSavedFingerprint(JSON.stringify({ values: nextValues, practices: nextPractices }));
      setLoadError(false);
    }).catch(() => { if (active) setLoadError(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [courseId, retry, rememberCourse, accountId]);

  // Restore Media asset metadata (filename, format, size, status) when reopening a draft with uploaded video/PDF.
  useEffect(() => {
    if (!values.mediaAssetId || values.format !== 'VIDEO' || values.videoKind !== 'MEDIA') return;
    if (videoMeta?.mediaAssetId === values.mediaAssetId && videoMeta.filename) return;
    let active = true;
    void getMediaAssetAction(values.mediaAssetId).then((result) => {
      if (!active || !result.success || !result.data) return;
      const asset = result.data;
      setVideoMeta({
        mediaAssetId: asset.id,
        filename: asset.filename,
        mimeType: asset.mimeType,
        size: asset.size,
        status: asset.status === 'FAILED' ? 'FAILED' : 'UPLOADED',
      });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [values.mediaAssetId, values.format, values.videoKind, videoMeta?.mediaAssetId, videoMeta?.filename]);

  useEffect(() => {
    if (!values.pdf?.mediaAssetId || values.format !== 'ARTICLE' || values.articleSource !== 'PDF') return;
    let active = true;
    void getMediaAssetAction(values.pdf.mediaAssetId).then((result) => {
      if (!active || !result.success || !result.data) return;
      setPdfMeta({
        filename: result.data.filename,
        mimeType: result.data.mimeType,
        size: result.data.size,
      });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [values.pdf?.mediaAssetId, values.format, values.articleSource]);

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

  function clearAreaError(key: AreaErrorKey) {
    setAreaErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function change<K extends keyof ContentEditorValues>(key: K, value: ContentEditorValues[K]) {
    if (transcriptDirty && ['format', 'videoKind', 'mediaAssetId', 'youtubeUrl'].includes(key)) {
      setAreaErrors((current) => ({
        ...current,
        transcript: 'Hãy lưu hoặc hủy chỉnh sửa Transcript trước khi thay đổi video hay dạng bài học.',
      }));
      setNotice({ type: 'error', message: 'Hãy lưu hoặc hủy chỉnh sửa Transcript trước khi thay đổi video hay dạng bài học.' });
      return;
    }
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[key];
      if (key === 'videoKind' || key === 'mediaAssetId' || key === 'youtubeUrl' || key === 'format') delete next.video;
      if (key === 'articleSource' || key === 'pdf' || key === 'format') delete next.pdf;
      if (key === 'articleSource' || key === 'body' || key === 'format') delete next.body;
      return next;
    });
    if (key === 'videoKind' || key === 'mediaAssetId' || key === 'youtubeUrl' || key === 'format') clearAreaError('video');
    if (key === 'articleSource' || key === 'pdf' || key === 'format') clearAreaError('pdf');
    if (key === 'attachments') clearAreaError('attachment');
    setNotice(null);
  }

  function fail(message: string) { setNotice({ type: 'error', message }); }

  const ensureDraft = useCallback(async (draftValues: ContentEditorValues): Promise<{ course: CourseDto; primary: PrimaryLesson } | null> => {
    if (courseRef.current && primaryRef.current) return { course: courseRef.current, primary: primaryRef.current };
    if (!accountId) { fail('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'); return null; }
    if (!creationKey.current) {
      creationKey.current = crypto.randomUUID();
      writeLocalContentDraft(contentDraftStorageKey(accountId), {
        version: 1, creationKey: creationKey.current, baseRevision: 0, values: draftValues,
        practices, savedAt: new Date().toISOString(),
      });
    }
    const previous = await getCourseByIdAction(creationKey.current);
    if (previous.success && previous.data && (previous.data.draftRevision ?? 0) > 0) {
      syncWizardUrl(stepRef.current, previous.data.id);
      setConflictId(previous.data.id);
      return null;
    }
    let id = previous.success && previous.data?.creatorResourceKind === 'CONTENT' ? previous.data.id : null;
    if (!id) {
      if (previous.code !== 404) { fail('Chưa xác nhận được trạng thái bản nháp. Hãy thử lại khi kết nối ổn định.'); return null; }
      const created = await createCourseAction(draftValues.title.trim().length >= 3 ? draftValues.title.trim() : 'Bản nháp chưa đặt tên', draftValues.description.trim(), 'CONTENT', creationKey.current, undefined, draftValues.format);
      if (!created.success || !created.courseId) { fail('Chưa tạo được bản nháp. Dữ liệu đã nhập vẫn được giữ; hãy thử lại.'); return null; }
      id = created.courseId;
    }
    const [result, curriculum] = await Promise.all([getCourseByIdAction(id), getCourseCurriculumAction(id)]);
    const nextPrimary = curriculum.data?.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => ({ chapterId: chapter.id, lesson })))[0];
    if (!result.success || !result.data || !curriculum.success || !nextPrimary) { fail('Chưa tải được bản nháp vừa tạo. Hãy thử lại; dữ liệu đang nhập vẫn được giữ.'); return null; }
    if (result.data.draftRevision !== 0) {
      setConflictId(result.data.id);
      return null;
    }
    rememberCourse(result.data); primaryRef.current = nextPrimary; setPrimary(nextPrimary);
    clearLocalContentDraft(contentDraftStorageKey(accountId));
    syncWizardUrl(stepRef.current, result.data.id);
    return { course: result.data, primary: nextPrimary };
  }, [accountId, practices, rememberCourse, syncWizardUrl]);

  const persist = useCallback(async (target: CourseDto, input: ContentEditorValues, items: CreatorContentPractice[]) => {
    const source = primaryRef.current;
    const promise = target.authoringDraft?.promise ?? {
      outcomes: [], targetLearners: [], prerequisites: [], workload: 'Một bài học',
      guidedLearningMinutes: null, optionalPracticeMinutes: null, completionSummary: 'Hoàn thành bài học.',
    };
    if (!source) return false;
    const { document } = buildContentDocument(input, source.lesson.id, items);
    const request = {
      expectedRevision: target.draftRevision ?? 0,
      metadata: {
        title: input.title.trim().length >= 3 ? input.title.trim() : 'Bản nháp chưa đặt tên',
        description: input.description.trim(), level: input.level,
      },
      authoringDraft: {
        creatorContentFormat: input.format,
        ...(document ? { creatorContentDocument: document } : { creatorContentPartial: { values: input, practices: items } }),
        promise: { ...promise, language: input.language },
      },
    };
    const payload = JSON.stringify(request);
    if (command.current?.payload !== payload) command.current = { payload, id: crypto.randomUUID() };
    const result = await saveContentDraftAction(target.id, { ...request, commandId: command.current.id });
    if (!result.success || result.data?.courseId !== target.id || result.data.draftRevision !== request.expectedRevision + 1) {
      if (result.code === 409) setConflictId(target.id);
      return false;
    }
    rememberCourse({ ...target, ...result.data });
    if (document || (input.format === 'VIDEO' && input.videoKind === 'MEDIA' && input.mediaAssetId)) {
      const youtube = input.format === 'VIDEO' && input.videoKind === 'YOUTUBE';
      const next: PrimaryLesson = { ...source, lesson: {
        ...source.lesson, title: request.metadata.title, sourceType: youtube ? 'YOUTUBE' : 'UPLOAD',
        mediaAssetId: input.format === 'VIDEO' && !youtube ? input.mediaAssetId : null,
        videoUrl: youtube ? input.youtubeUrl.trim() : null,
        content: input.format === 'ARTICLE' && input.articleSource === 'TEXT' ? input.body : null,
      } };
      primaryRef.current = next;
      setPrimary(next);
    }
    setSavedPractices(items);
    setSavedFingerprint(JSON.stringify({ values: input, practices: items }));
    setSaveFailed(false);
    setNotice(null);
    if (accountId && !courseId) clearLocalContentDraft(contentDraftStorageKey(accountId));
    return true;
  }, [accountId, courseId, rememberCourse]);

  const save = useCallback(async () => {
    if (inFlight.current || locked || conflict || !changed) return false;
    inFlight.current = true;
    setOperation('autosave');
    let saved = false;
    try {
      const target = await ensureDraft(values);
      saved = !!target && await persist(target.course, values, practices);
      return saved;
    } catch {
      return false;
    } finally {
      setSaveFailed(!saved);
      inFlight.current = false;
      setOperation('');
    }
  }, [changed, locked, conflict, ensureDraft, persist, values, practices]);

  useEffect(() => {
    if (loading || loadError || locked || conflict || !changed || operation || saveFailed || !accountId) return;
    const timer = setTimeout(() => void save(), 850);
    return () => clearTimeout(timer);
  }, [loading, loadError, locked, conflict, changed, operation, saveFailed, accountId, save]);

  function focusFirstStepError(step: ContentWizardStep, stepErrors: Record<string, string>) {
    requestAnimationFrame(() => {
      if (step === 1) {
        if (stepErrors.title) document.getElementById('content-title')?.focus();
        else if (stepErrors.description) document.getElementById('content-description')?.focus();
      } else if (step === 2) {
        if (stepErrors.body) document.getElementById('content-body')?.focus();
        else if (stepErrors.video) (document.getElementById('content-video') ?? document.getElementById('content-video-trigger'))?.focus();
        else if (stepErrors.pdf) document.getElementById('content-pdf-trigger')?.focus();
      } else if (step === 4) {
        document.getElementById('content-practices')?.scrollIntoView({ block: 'start' });
      }
    });
  }

  function goToStep(targetStep: ContentWizardStep) {
    if (targetStep === currentStep || busy) return;
    if (transcriptDirty) {
      fail('Hãy lưu hoặc hủy chỉnh sửa transcript trước khi chuyển bước.');
      return;
    }
    stepRef.current = targetStep;
    setCurrentStep(targetStep);
    syncWizardUrl(targetStep);
    requestAnimationFrame(() => document.querySelector<HTMLElement>('fieldset section h2')?.focus());
  }

  async function finish() {
    if (inFlight.current || locked || conflict) return;
    const fullCheck = buildContentDocument(values, primaryRef.current?.lesson.id ?? '00000000-0000-4000-8000-000000000001', practices);
    const invalidStep = findFirstInvalidStep(values, practices, practices, transcriptDirty)
      ?? (fullCheck.document ? null : fullCheck.errors.practice ? 4 : fullCheck.errors.attachments ? 3 : 2);
    if (invalidStep !== null) {
      const stepValidation = validateContentStep(invalidStep, values, practices, practices, transcriptDirty);
      const mergedErrors = { ...fullCheck.errors, ...stepValidation.errors };
      setErrors(mergedErrors);
      if (invalidStep === 2 && mergedErrors.video) setAreaErrors((current) => ({ ...current, video: mergedErrors.video }));
      if (invalidStep === 2 && mergedErrors.pdf) setAreaErrors((current) => ({ ...current, pdf: mergedErrors.pdf }));
      if (invalidStep === 3 && mergedErrors.attachments) setAreaErrors((current) => ({ ...current, attachment: mergedErrors.attachments }));
      if (invalidStep === 4 && mergedErrors.practice) setAreaErrors((current) => ({ ...current, practice: mergedErrors.practice }));
      if (invalidStep === 5 && mergedErrors.transcript) setAreaErrors((current) => ({ ...current, transcript: mergedErrors.transcript }));
      stepRef.current = invalidStep;
      setCurrentStep(invalidStep);
      syncWizardUrl(invalidStep);
      focusFirstStepError(invalidStep, mergedErrors);
      return;
    }

    inFlight.current = true; setOperation('finish'); setNotice(null);
    try {
      const target = await ensureDraft(values);
      if (!target) return;
      if (changed && !await persist(target.course, values, practices)) { setSaveFailed(true); return; }
      navigating.current = true;
      toast('success', 'Đã lưu Content thành công.');
      router.push(`/creator/studio/learning-paths?contentId=${encodeURIComponent(target.course.id)}`);
    } catch { setSaveFailed(true); fail('Chưa xác nhận được kết quả lưu Content. Dữ liệu đang nhập vẫn được giữ; hãy kiểm tra kết nối và thử lại.'); }
    finally { inFlight.current = false; setOperation(''); }
  }

  async function upload(kind: 'video' | 'pdf' | 'attachment', file?: File) {
    if (!file || inFlight.current || locked || conflict) return;
    const areaKey: AreaErrorKey = kind;
    clearAreaError(areaKey);

    if (kind === 'video' && transcriptDirty) {
      setAreaErrors((current) => ({ ...current, video: 'Hãy lưu hoặc hủy chỉnh sửa Transcript trước khi thay video.' }));
      return;
    }
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    const mimeType = kind === 'video' ? creatorFileMimeType(file, videoTypes) : extension === 'pdf' ? 'application/pdf' : undefined;
    if (!mimeType || (file.type && file.type !== mimeType) || file.size < 1 || file.size > 100 * 1024 * 1024 || file.name.length > 200) {
      const message = kind === 'video'
        ? 'Chọn video MP4, WebM, MOV hoặc AVI, tối đa 100 MiB; tên tệp tối đa 200 ký tự.'
        : 'Chọn tệp PDF hợp lệ, tối đa 100 MiB; tên tệp tối đa 200 ký tự.';
      setAreaErrors((current) => ({ ...current, [areaKey]: message }));
      return;
    }
    if (kind === 'attachment' && values.attachments.length >= 10) {
      setAreaErrors((current) => ({ ...current, attachment: 'Mỗi Content có tối đa 10 PDF đính kèm.' }));
      return;
    }

    inFlight.current = true; setOperation(`upload:${kind}`); setProgress(0); setNotice(null);
    if (kind === 'video') {
      setStep2PreviewStatus('loading');
      setVideoMeta({
        mediaAssetId: '',
        filename: file.name,
        mimeType,
        size: file.size,
        status: 'UPLOADING',
        progress: 0,
      });
    }

    try {
      const target = await ensureDraft(values);
      if (!target) {
        if (kind === 'video') setVideoMeta((current) => current ? { ...current, status: 'FAILED' } : null);
        return;
      }
      const requested = await requestMediaUploadAction({
        filename: file.name,
        mimeType,
        size: file.size,
        type: kind === 'video' ? 'VIDEO' : 'DOCUMENT',
        courseId: target.course.id,
        ...(kind === 'video' ? { lessonId: target.primary.lesson.id } : {}),
      });
      if (!requested.success || !requested.data) {
        const message = safeCreatorActionError(requested.code, 'Chưa chuẩn bị được lượt tải tệp. Hãy thử lại.');
        setAreaErrors((current) => ({ ...current, [areaKey]: message }));
        if (kind === 'video') setVideoMeta((current) => current ? { ...current, status: 'FAILED' } : null);
        return;
      }
      const uploadTarget = requested.data;
      const uploadedOk = await uploadFile(
        uploadTarget.presignedUrl,
        file,
        mimeType,
        uploadTarget.uploadMethod === 'POST_FORM' ? uploadTarget.uploadFields : undefined,
        (nextProgress) => {
          setProgress(nextProgress);
          if (kind === 'video') {
            setVideoMeta((current) => current ? { ...current, progress: nextProgress } : null);
          }
        },
      );
      if (!uploadedOk) {
        setAreaErrors((current) => ({ ...current, [areaKey]: 'Tải tệp thất bại. Dữ liệu đang nhập vẫn được giữ; hãy thử lại.' }));
        if (kind === 'video') setVideoMeta((current) => current ? { ...current, status: 'FAILED' } : null);
        return;
      }
      if (kind === 'video') {
        setVideoMeta((current) => current ? { ...current, status: 'CONFIRMING', progress: 100 } : null);
      }
      const confirmed = await confirmMediaUploadAction(uploadTarget.mediaId);
      if (!confirmed.success || !confirmed.data?.id) {
        const message = safeCreatorActionError(confirmed.code, 'Chưa xác nhận được tệp đã tải. Hãy kiểm tra kết nối và thử lại.');
        setAreaErrors((current) => ({ ...current, [areaKey]: message }));
        if (kind === 'video') setVideoMeta((current) => current ? { ...current, status: 'FAILED' } : null);
        return;
      }
      const id = confirmed.data.id;
      let nextValues = values;


      if (kind === 'video') {
        nextValues = { ...values, mediaAssetId: id, videoKind: 'MEDIA' };
        change('mediaAssetId', id);
        change('videoKind', 'MEDIA');
        setVideoMeta({
          mediaAssetId: id,
          filename: file.name,
          mimeType,
          size: file.size,
          status: 'UPLOADED',
          progress: 100,
        });
      } else if (kind === 'pdf') {
        const nextPdf = { mediaAssetId: id, filename: file.name };
        nextValues = { ...values, pdf: nextPdf };
        change('pdf', nextPdf);
        setPdfMeta({ filename: file.name, mimeType, size: file.size });
      } else {
        const basename = file.name.replace(/\.pdf$/iu, '').slice(0, 200).trim();
        const nextAttachments = [...values.attachments, { title: basename.length >= 2 ? basename : 'Tài liệu PDF', filename: file.name, mediaAssetId: id }];
        nextValues = { ...values, attachments: nextAttachments };
        change('attachments', nextAttachments);
      }

      try {
        if (!await persist(target.course, nextValues, practices)) setSaveFailed(true);
      } catch {
        setSaveFailed(true);
      }
    } catch {
      setAreaErrors((current) => ({ ...current, [areaKey]: 'Không thể hoàn tất tải tệp. Dữ liệu đang nhập vẫn được giữ; hãy thử lại.' }));
      if (kind === 'video') setVideoMeta((current) => current ? { ...current, status: 'FAILED' } : null);
    }
    finally { inFlight.current = false; setOperation(''); }
  }

  if (loading) return <LoadingState title="Đang tải Content…" />;
  if (loadError) return <ErrorState title="Chưa tải được Content" description="Dữ liệu chưa được thay đổi. Hãy thử tải lại." onRetry={() => { setLoading(true); setRetry((value) => value + 1); }} />;

  const transcriptSourceMatches = primary && (values.videoKind === 'MEDIA'
    ? Boolean(values.mediaAssetId) && primary.lesson.mediaAssetId === values.mediaAssetId && primary.lesson.sourceType !== 'YOUTUBE'
    : Boolean(values.youtubeUrl.trim()) && primary.lesson.videoUrl === values.youtubeUrl.trim() && primary.lesson.sourceType === 'YOUTUBE');

  const youtubePreviewId = values.format === 'VIDEO' && values.videoKind === 'YOUTUBE'
    ? getAllowlistedYoutubeVideoId(values.youtubeUrl.trim())
    : null;
  const videoStatusBadge = videoUploadStatusLabel(videoMeta, step2PreviewStatus);

  const fieldError = (key: string) => errors[key] ? <p id={`content-${key}-error`} role="alert" className="text-sm text-destructive">{errors[key]}</p> : null;
  const uploadControl = (kind: 'video' | 'pdf' | 'attachment', label: string) => <div className="flex flex-wrap items-center gap-3">
    <Button id={`content-${kind}-trigger`} type="button" variant="outline" onClick={() => document.getElementById(`content-upload-${kind}`)?.click()} disabled={Boolean(operation) || (kind === 'attachment' && values.attachments.length >= 10)}>
      <UploadCloud aria-hidden="true" />{operation === `upload:${kind}` ? `Đang tải ${progress}%…` : label}
    </Button>
    <input id={`content-upload-${kind}`} type="file" accept={kind === 'video' ? '.mp4,.webm,.mov,.avi,video/mp4,video/webm,video/quicktime,video/x-msvideo' : '.pdf,application/pdf'} className="sr-only" tabIndex={-1} aria-hidden="true" disabled={busy} onChange={(event) => { void upload(kind, event.target.files?.[0]); event.currentTarget.value = ''; }} />
    <span className="text-xs text-muted-foreground">Tối đa 100 MiB / tệp</span>
  </div>;

  const statusText = operation.startsWith('upload:') ? `Đang tải tệp ${progress}%…`
    : operation ? 'Đang lưu…' : conflict ? 'Xung đột phiên bản'
      : saveFailed ? 'Lưu thất bại' : dirty ? 'Có thay đổi chưa lưu' : course ? 'Đã lưu' : 'Chưa có thay đổi';

  return <div className="flex flex-col gap-6 pb-8">
    <PageHeader
      variant="workspace"
      title={courseId || course ? 'Biên tập Content' : 'Tạo Content'}
      description="Soạn thảo Content theo từng bước: thông tin, nội dung chính, tài liệu, bài thực hành và Transcript / Script."
      breadcrumb={<Link href={LIST_PATH} className="inline-flex items-center gap-2 hover:text-primary"><ArrowLeft className="size-4" />Danh sách Content</Link>}
      actions={<div className="flex flex-wrap items-center gap-3">
        <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary">{course?.status === 'PUBLISHED' ? 'Bản nháp chỉnh sửa' : 'Bản nháp'}</span>
        <span role="status" className="text-sm text-muted-foreground">{statusText}
          {saveFailed && !operation && !conflict && <> — <Button type="button" variant="link" onClick={() => void save()}>Thử lại</Button></>}
        </span>
      </div>}
    />

    {notice && (notice.type === 'info' ? <p role="status" className="rounded-xl border border-border bg-muted/50 p-4 text-sm">{notice.message}</p> : <StatusMessage type={notice.type} message={notice.message} />)}
    {locked && <p role="status" className="rounded-xl border border-border bg-muted/50 p-4 text-sm">Content đang được xét duyệt và tạm khóa chỉnh sửa. Bạn có thể xem thông tin hiện tại.</p>}
    {conflict && <div role="alert" className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm"><p>Content đã thay đổi ở phiên khác. Dữ liệu đang nhập vẫn được giữ. Mở bản hiện tại để đối chiếu trước khi tiếp tục.</p><Button type="button" variant="link" asChild><a href={`${LIST_PATH}/${conflictId}`} target="_blank" rel="noreferrer">Mở bản hiện tại</a></Button></div>}

    <nav aria-label="Các bước tạo Content" className="rounded-2xl border border-border/60 bg-white/80 p-3 shadow-xs">
      <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {CONTENT_WIZARD_STEPS.map((step) => {
          const active = currentStep === step.id;
          const stepStatus = stepStatuses[step.id];
          const metaLabel = step.id === 3 && values.attachments.length > 0
            ? `${values.attachments.length} tệp`
            : step.id === 4 && practices.length > 0
              ? `${practices.length} bài`
              : stepStatus === 'complete'
                ? 'Hoàn tất'
                : stepStatus === 'not_applicable'
                  ? 'Chỉ cho Video'
                  : step.required
                    ? 'Bắt buộc'
                    : 'Tùy chọn';
          return (
            <li key={step.id} className="min-w-0">
              <button
                type="button"
                aria-current={active ? 'step' : undefined}
                onClick={() => goToStep(step.id)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active
                    ? 'border-primary bg-primary/8 text-foreground'
                    : stepStatus === 'complete'
                      ? 'border-emerald-200/80 bg-emerald-50/40 text-foreground hover:bg-emerald-50/80'
                      : 'border-transparent bg-slate-50/70 text-muted-foreground hover:border-border/70 hover:bg-white hover:text-foreground',
                )}
              >
                <span className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-lg text-xs font-semibold tabular-nums',
                  active
                    ? 'bg-primary text-primary-foreground'
                    : stepStatus === 'complete'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white text-foreground ring-1 ring-border/80',
                )} aria-hidden="true">
                  {stepStatus === 'complete' && !active ? <Check className="size-3.5" /> : step.id}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{step.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{metaLabel}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>

    <fieldset disabled={busy || locked || conflict} className="min-w-0 rounded-2xl border border-border/60 bg-white/85 shadow-xs">
      <legend className="sr-only">Nội dung Content</legend>

      {currentStep === 1 && (
        <section id="content-basics" aria-labelledby="content-basics-heading" className="p-5 sm:p-8">
          <h2 tabIndex={-1} id="content-basics-heading" className="text-lg font-semibold">1. Thông tin cơ bản</h2>
          <p className="mt-1 text-sm text-muted-foreground">Giới thiệu ngắn gọn bài học và điều người học sẽ nhận được. Các trường có * cần hoàn tất trước khi xuất bản.</p>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div className="flex flex-col gap-2 md:col-span-2">
              <label htmlFor="content-title" className="text-sm font-semibold">Tên Content *</label>
              <Input
                id="content-title"
                value={values.title}
                maxLength={150}
                required
                aria-invalid={Boolean(errors.title)}
                aria-describedby={errors.title ? 'content-title-error' : undefined}
                onChange={(event) => change('title', event.target.value)}
                placeholder="Ví dụ: Thiết kế retry an toàn cho API"
              />
              {fieldError('title')}
            </div>
            <div className="flex flex-col gap-2 md:col-span-2">
              <label htmlFor="content-description" className="text-sm font-semibold">Mô tả Content *</label>
              <Textarea
                id="content-description"
                value={values.description}
                maxLength={4000}
                rows={4}
                required
                aria-invalid={Boolean(errors.description)}
                aria-describedby={errors.description ? 'content-description-error' : undefined}
                onChange={(event) => change('description', event.target.value)}
                placeholder="Người học sẽ hiểu hoặc làm được gì sau bài học này?"
              />
              {fieldError('description')}
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="content-level" className="text-sm font-semibold">Trình độ</label>
              <Select id="content-level" value={values.level} onChange={(event) => change('level', event.target.value as CourseDto['level'])}>
                <option value="BEGINNER">Cơ bản</option>
                <option value="INTERMEDIATE">Trung cấp</option>
                <option value="ADVANCED">Nâng cao</option>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="content-language" className="text-sm font-semibold">Ngôn ngữ bài học</label>
              <Select id="content-language" value={values.language} onChange={(event) => change('language', event.target.value)}>
                <option value="vi">Tiếng Việt</option>
                <option value="en">Tiếng Anh</option>
                {!['vi', 'en'].includes(values.language) && <option value={values.language}>{values.language}</option>}
              </Select>
            </div>
          </div>
        </section>
      )}

      {currentStep === 2 && (
        <section id="content-main" aria-labelledby="content-main-heading" className="p-5 sm:p-8">
          <h2 tabIndex={-1} id="content-main-heading" className="text-lg font-semibold">2. Nội dung chính</h2>
          <p className="mt-1 text-sm text-muted-foreground">Chọn định dạng bài học và tải lên hoặc nhập nội dung chính cho học viên.</p>
          <fieldset className="mt-5 flex flex-wrap gap-3">
            <legend className="mb-2 text-sm font-semibold">Dạng bài học *</legend>
            {(['VIDEO', 'ARTICLE'] as const).map((format) => (
              <label key={format} className="flex cursor-pointer items-center gap-2 rounded-xl border border-input px-4 py-3 has-checked:border-primary has-checked:bg-primary/5">
                <input type="radio" name="content-format" value={format} checked={values.format === format} onChange={() => change('format', format)} className="size-4 accent-primary" />
                {format === 'VIDEO' ? <Video className="size-4" /> : <FileText className="size-4" />}
                <span className="text-sm font-semibold">{format === 'VIDEO' ? 'Video' : 'Bài đọc'}</span>
              </label>
            ))}
          </fieldset>

          {values.format === 'VIDEO' ? (
            <div className="mt-5 flex flex-col gap-5">
              <fieldset className="flex flex-wrap gap-5">
                <legend className="sr-only">Nguồn video</legend>
                {(['MEDIA', 'YOUTUBE'] as const).map((kind) => (
                  <label key={kind} className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                    <input type="radio" name="video-kind" checked={values.videoKind === kind} onChange={() => change('videoKind', kind)} className="accent-primary" />
                    {kind === 'MEDIA' ? 'Tải video lên' : 'YouTube'}
                  </label>
                ))}
              </fieldset>

              {values.videoKind === 'MEDIA' ? (
                <div className="flex flex-col gap-4 rounded-xl border border-dashed border-input bg-slate-50/50 p-5">
                  <div className="flex flex-col gap-2">
                    {uploadControl('video', values.mediaAssetId ? 'Thay video' : 'Chọn video')}
                    <p className="text-xs text-muted-foreground">Hỗ trợ MP4, WebM, MOV hoặc AVI.</p>
                  </div>

                  {operation === 'upload:video' && (
                    <div role="status" className="space-y-1.5 rounded-lg border border-primary/20 bg-white p-3">
                      <div className="flex items-center justify-between text-xs font-medium text-foreground">
                        <span className="inline-flex items-center gap-2">
                          <Loader2 className="size-3.5 animate-spin text-primary" aria-hidden="true" />
                          {videoMeta?.status === 'CONFIRMING' ? 'Đang xác nhận video và chuẩn bị xem trước…' : `Đang tải video lên (${progress}%)…`}
                        </span>
                        <span className="tabular-nums">{progress}%</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div className="h-full bg-primary transition-[width] duration-200" style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
                      </div>
                    </div>
                  )}

                  {(areaErrors.video || errors.video) && (
                    <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">
                      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      <span>{areaErrors.video || errors.video}</span>
                    </div>
                  )}

                  {(videoMeta || values.mediaAssetId) && (
                    <div className="flex flex-col gap-4 rounded-xl border border-border bg-white p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary" aria-hidden="true">
                            <Film className="size-5" />
                          </span>
                          <div className="min-w-0 space-y-1">
                            <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                              {values.mediaAssetId ? <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-hidden="true" /> : null}
                              <span className="break-all">{videoMeta?.filename || 'Đã có video cho bài học'}</span>
                            </p>
                            <dl className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                              <div className="flex items-center gap-1">
                                <dt className="sr-only">Định dạng</dt>
                                <dd>{formatVideoFormatLabel(videoMeta?.mimeType, videoMeta?.filename)}</dd>
                              </div>
                              <div className="flex items-center gap-1">
                                <dt className="sr-only">Dung lượng</dt>
                                <dd className="tabular-nums">{formatFileSizeVi(videoMeta?.size)}</dd>
                              </div>
                            </dl>
                          </div>
                        </div>
                        <span role="status" className={cn('inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-xs font-medium', videoStatusBadge.toneClass)}>
                          {videoStatusBadge.label}
                        </span>
                      </div>

                      {values.mediaAssetId && (
                        <div className="space-y-2">
                          <p className="text-xs font-medium text-muted-foreground">Xem trước video</p>
                          <CreatorVideoPreview
                            key={values.mediaAssetId}
                            mediaAssetId={values.mediaAssetId}
                            title={values.title.trim() || videoMeta?.filename || 'Xem trước video bài học'}
                            onStatusChange={setStep2PreviewStatus}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-2">
                    <label htmlFor="content-video" className="text-sm font-semibold">Đường dẫn YouTube *</label>
                    <Input
                      id="content-video"
                      type="url"
                      value={values.youtubeUrl}
                      aria-invalid={Boolean(errors.video || areaErrors.video)}
                      aria-describedby={errors.video ? 'content-video-error' : undefined}
                      onChange={(event) => change('youtubeUrl', event.target.value)}
                      placeholder="https://www.youtube.com/watch?v=…"
                    />
                    <p className="text-xs text-muted-foreground">Đường dẫn YouTube hợp lệ sẽ được tự động lưu vào bản nháp.</p>
                    {(areaErrors.video || errors.video) && (
                      <p id="content-video-error" role="alert" className="text-sm text-destructive">{areaErrors.video || errors.video}</p>
                    )}
                  </div>
                  {youtubePreviewId && (
                    <div className="overflow-hidden rounded-xl border border-border bg-black">
                      <iframe
                        title="Xem trước video YouTube"
                        src={`https://www.youtube-nocookie.com/embed/${youtubePreviewId}`}
                        className="aspect-video w-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="mt-5 flex flex-col gap-4">
              <fieldset className="flex flex-wrap gap-5">
                <legend className="sr-only">Nguồn bài đọc</legend>
                {(['TEXT', 'PDF'] as const).map((source) => (
                  <label key={source} className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                    <input type="radio" name="article-source" checked={values.articleSource === source} onChange={() => change('articleSource', source)} className="accent-primary" />
                    {source === 'TEXT' ? 'Soạn văn bản' : 'Dùng PDF'}
                  </label>
                ))}
              </fieldset>
              {values.articleSource === 'TEXT' ? (
                <div className="flex flex-col gap-2">
                  <label htmlFor="content-body" className="text-sm font-semibold">Nội dung bài đọc *</label>
                  <Textarea
                    id="content-body"
                    value={values.body}
                    maxLength={100000}
                    rows={12}
                    required
                    aria-invalid={Boolean(errors.body)}
                    aria-describedby={errors.body ? 'content-body-error' : 'content-body-help'}
                    onChange={(event) => change('body', event.target.value)}
                    placeholder="Soạn bài đọc tại đây…"
                    className="leading-7"
                  />
                  <p id="content-body-help" className="text-xs text-muted-foreground">Hỗ trợ Markdown để định dạng nội dung, danh sách và khối mã.</p>
                  {fieldError('body')}
                </div>
              ) : (
                <div className="flex flex-col gap-3 rounded-xl border border-dashed border-input bg-slate-50/50 p-5">
                  {values.pdf && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm">
                      <span className="flex min-w-0 items-center gap-2 font-medium">
                        <FileText className="size-4 shrink-0 text-primary" aria-hidden="true" />
                        <span className="break-all">{values.pdf.filename}</span>
                      </span>
                      {pdfMeta && <span className="text-xs text-muted-foreground tabular-nums">{formatFileSizeVi(pdfMeta.size)}</span>}
                    </div>
                  )}
                  {uploadControl('pdf', values.pdf ? 'Thay PDF bài đọc' : 'Chọn PDF bài đọc')}
                  {(areaErrors.pdf || errors.pdf) && (
                    <p id="content-pdf-error" role="alert" className="text-sm text-destructive">{areaErrors.pdf || errors.pdf}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {currentStep === 3 && (
        <section id="content-attachments" aria-labelledby="content-attachments-heading" className="p-5 sm:p-8">
          <h2 tabIndex={-1} id="content-attachments-heading" className="text-lg font-semibold">3. PDF đính kèm</h2>
          <p className="mb-5 mt-1 text-sm text-muted-foreground">Tài liệu bổ sung cho bài học. Tối đa 10 PDF, không bắt buộc.</p>
          {uploadControl('attachment', 'Thêm PDF đính kèm')}
          {(areaErrors.attachment || errors.attachments) && (
            <p id="content-attachments-error" role="alert" className="mt-3 text-sm text-destructive">{areaErrors.attachment || errors.attachments}</p>
          )}
          {values.attachments.length > 0 ? (
            <ul className="mt-4 divide-y divide-border/60 rounded-xl border border-border/70 bg-white px-4">
              {values.attachments.map((attachment) => (
                <li key={attachment.mediaAssetId} className="flex min-w-0 items-center gap-3 py-3">
                  <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="min-w-0 flex-1 break-all text-sm font-medium">{attachment.filename}</span>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Gỡ PDF ${attachment.filename}`}
                    onClick={() => change('attachments', values.attachments.filter((item) => item.mediaAssetId !== attachment.mediaAssetId))}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed border-border/70 bg-slate-50/50 p-4 text-sm text-muted-foreground">Chưa có PDF đính kèm.</p>
          )}
        </section>
      )}

      {currentStep === 4 && (
        <section id="content-practices" aria-labelledby="content-practices-heading" className="p-5 sm:p-8">
          <h2 tabIndex={-1} id="content-practices-heading" className="mb-1 text-lg font-semibold">4. Bài thực hành</h2>
          <p className="mb-5 text-sm text-muted-foreground">Bài thực hành được lưu tự động. Sau khi xuất bản lộ trình, học viên có thể nộp bài để nhận phản hồi.</p>
          <CreatorContentPractices
            hideHeading
            practices={practices}
            savedPractices={savedPractices}
            onChange={(next) => { setPractices(next); setNotice(null); clearAreaError('practice'); }}
            onSave={save}
            disabled={busy || locked || conflict}
            savingKey={operation.startsWith('practice:') ? operation.slice(9) : undefined}
          />
          {(areaErrors.practice || errors.practice) && (
            <p id="content-practice-error" role="alert" className="mt-4 text-sm text-destructive">{areaErrors.practice || errors.practice}</p>
          )}
        </section>
      )}

      {currentStep === 5 && (
        <section id="content-transcript" aria-labelledby="content-transcript-heading" className="p-5 sm:p-8">
          <h2 tabIndex={-1} id="content-transcript-heading" className="text-lg font-semibold">5. Transcript / Script</h2>
          <p className="mb-5 mt-1 text-sm text-muted-foreground">Transcript / Script gắn với video đã lưu. Tạo, nghe lại từng đoạn, lưu và duyệt trước khi sử dụng cho học viên.</p>
          {areaErrors.transcript && (
            <p role="alert" className="mb-4 text-sm text-destructive">{areaErrors.transcript}</p>
          )}
          {values.format !== 'VIDEO' ? (
            <div className="flex flex-col items-start gap-3 rounded-xl border border-border/70 bg-slate-50/60 p-5 text-sm text-muted-foreground">
              <p>Transcript / Script chỉ áp dụng cho Content dạng Video. Content hiện tại đang ở dạng Bài đọc.</p>
              <Button type="button" variant="outline" size="sm" onClick={() => goToStep(2)}>Quay lại Bước 2 để đổi dạng bài học</Button>
            </div>
          ) : course && primary && transcriptSourceMatches ? (
            <TranscriptReviewPanel
              key={`${primary.lesson.id}:${primary.lesson.mediaAssetId ?? primary.lesson.videoUrl}`}
              courseId={course.id}
              lessonId={primary.lesson.id}
              mediaAssetId={primary.lesson.mediaAssetId}
              privateContent
              draftRevision={course.draftRevision ?? 0}
              onRevisionChange={(revision) => {
                if (courseRef.current && revision > (courseRef.current.draftRevision ?? 0)) {
                  rememberCourse({ ...courseRef.current, draftRevision: revision });
                }
              }}
              onDirtyChange={setTranscriptDirty}
            />
          ) : (
            <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-input bg-slate-50/60 p-5 text-sm text-muted-foreground">
              <p>Tải video lên hoặc lưu nguồn YouTube ở Bước 2 để biên tập Transcript / Script.</p>
              <Button type="button" variant="outline" size="sm" onClick={() => goToStep(2)}>Quay lại Bước 2</Button>
            </div>
          )}
        </section>
      )}
    </fieldset>

    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/60 bg-white/80 px-4 py-3.5 shadow-xs">
      <div className="flex items-center gap-2">
        {currentStep === 1 ? (
          <Button type="button" variant="ghost" asChild><Link href={LIST_PATH}>Quay lại danh sách</Link></Button>
        ) : (
          <Button type="button" variant="outline" onClick={() => goToStep((currentStep - 1) as ContentWizardStep)} disabled={busy}>
            <ArrowLeft className="size-4" aria-hidden="true" />Quay lại
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        {currentStep < 5 ? (
          <Button type="button" onClick={() => goToStep((currentStep + 1) as ContentWizardStep)} disabled={busy}>
            Tiếp theo<ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        ) : (
          <Button type="button" disabled={Boolean(operation) || locked || conflict} loading={operation === 'finish'} onClick={() => void finish()}>
            Đưa vào khóa học<ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  </div>;
}
