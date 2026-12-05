'use client';
import { CourseQaConfiguration } from './course-qa-configuration';
import { safeCreatorActionError, safeCreatorPublishBlocker } from '@/lib/creator/safe-action-error';

import Image from 'next/image';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { normalizeCourseOutcomeMappings } from '@/lib/creator/course-outcome-mappings';
import { CONTENT_STATUS_LABELS } from '@/lib/creator/content-list';
import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft, Check, ChevronRight, Image as ImageIcon, UploadCloud,
  Plus, Pencil, Trash2, X, Loader2, AlertCircle, CheckCircle2,
  ExternalLink, BookOpen, Eye, Save,
  ChevronUp, ChevronDown,
} from 'lucide-react';
import { FocusTrap } from 'focus-trap-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SoftSelect } from '@/components/ui/soft-select';
import { StatusMessage } from '@/components/ui/status-message';
import { toast } from '@/components/ui/toast';
import { TranscriptReviewPanel } from '@/components/instructor/course-authoring/transcript-review-panel';
import { AssessmentAuthorPanel } from '@/components/instructor/course-authoring/assessment-author-panel';
import { CourseOutcomeMappingEditor } from '@/components/instructor/course-authoring/course-outcome-mapping';
import { getCourseSubmissionsAction, submitCourseForReviewAction, type CourseReviewSubmissionDto } from '@/app/actions/creator-course';
import { CreatorReviewPanel } from '@/components/instructor/course-authoring/creator-review-panel';
import { CreatorDirectPublishPanel } from '@/components/instructor/course-authoring/creator-direct-publish-panel';
import { CreatorItemMappingPanel } from '@/components/instructor/course-authoring/creator-item-mapping-panel';
import { CreatorSkillCompositionPanel } from '@/components/instructor/course-authoring/creator-skill-composition-panel';
import { CreatorMetadataAssistancePanel } from '@/components/instructor/course-authoring/creator-metadata-assistance-panel';
import { CreatorThumbnailPicker } from '@/components/instructor/course-authoring/creator-thumbnail-picker';
import { CreatorPracticeTextField } from '@/components/instructor/course-authoring/creator-practice-text-field';
import { PdfLessonViewer } from '@/components/learning/lesson/pdf-lesson-viewer';
import { groupCourseChapters, moveCourseChapterGroup } from '@/components/instructor/course-authoring/course-chapter-order';
import { useAppSelector } from '@/lib/redux/hooks';
import type { CreatorContentDocument, CreatorContentPractice, CourseOutcomeMapping, CourseSupportPromise } from '@lms/types';
import { getCreatorResourcePaths } from './creator-resource-paths';
import { classifyLocalDraftRecovery } from '@/lib/creator/creator-draft-recovery';
import { shouldWarnCreatorNavigation } from '@/lib/creator/creator-navigation-guard';
import {
  advanceContentWizardProgress,
  getHighestAccessibleContentStep,
  isWizardStepDisplayedAsComplete,
  normalizeContentWizardStep,
  restoreContentWizardProgress,
  type ContentWizardStep,
} from './creator-resource-step-state';
import {
  confirmMediaUploadAction,
  confirmLessonUploadAction,
  createCourseCategoryAction,
  createChapterAction,
  createLessonAction,
  deleteChapterAction,
  deleteLessonAction,
  getCourseByIdAction,
  getCourseCategoriesAction,
  getCourseCurriculumAction,
  getCoursePublishPreflightAction,
  publishCourseAction,
  registerYoutubeMediaAction,
  requestCourseThumbnailUploadAction,
  requestLessonUploadAction,
  requestMediaUploadAction,
  updateChapterAction,
  updateCourseCertificateTemplatesAction,
  getCourseCertificateTemplatesAction,
  updateCourseAction,
  updateCurriculumOrderAction,
  updateLessonOrderAction,
  updateLessonAction,
  createInstructorCertificateTemplateAction,
  type CourseDto,
  type CourseCurriculumDto,
  type CourseCategoryDto,
  type LessonDto,
  type CoursePublishInput,
  type CoursePublishPreflightDto,
} from '@/app/actions/instructor';

type WizardStep = 1 | 2 | 3 | 4 | 5;
type LevelValue = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
type PricingMode = 'FREE' | 'PAID';

interface StepDefinition {
  id: WizardStep;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
}

interface FlatLesson {
  chapterId: string;
  chapterTitle: string;
  chapterOrder: number;
  lesson: LessonDto;
}

interface CourseDraftFields {
  title: string;
  categoryId: string;
  level: LevelValue;
  language: string;
  description: string;
  thumbnail: string;
  price: string;
  pricingMode: PricingMode;
  // Learner promise (step 2 / publish)
  outcomesText: string;
  targetLearnersText: string;
  prerequisitesText: string;
  workload: string;
  guidedLearningMinutes: string;
  optionalPracticeMinutes: string;
  completionSummary: string;
  accessibilitySummary: string;
  hasDirectSupport: boolean;
  expectedResponseWindowHours: string;
  supportTermsSummary: string;
  instructorRelevanceStatement: string;
  // Assessment / completion policy
  requiredAssessmentKeys: string[];
  outcomeMappings: CourseOutcomeMapping[];
}

interface LocalCourseDraft extends CourseDraftFields {
  baseRevision: number;
  savedAt: string;
}

function draftFingerprint(fields: CourseDraftFields): string {
  return JSON.stringify({
    title: fields.title,
    categoryId: fields.categoryId,
    level: fields.level,
    language: fields.language,
    description: fields.description,
    thumbnail: fields.thumbnail,
    price: fields.price,
    pricingMode: fields.pricingMode,
    outcomesText: fields.outcomesText,
    targetLearnersText: fields.targetLearnersText,
    prerequisitesText: fields.prerequisitesText,
    workload: fields.workload,
    guidedLearningMinutes: fields.guidedLearningMinutes,
    optionalPracticeMinutes: fields.optionalPracticeMinutes,
    completionSummary: fields.completionSummary,
    accessibilitySummary: fields.accessibilitySummary,
    hasDirectSupport: fields.hasDirectSupport,
    expectedResponseWindowHours: fields.expectedResponseWindowHours,
    supportTermsSummary: fields.supportTermsSummary,
    instructorRelevanceStatement: fields.instructorRelevanceStatement,
    requiredAssessmentKeys: fields.requiredAssessmentKeys,
    outcomeMappings: normalizeCourseOutcomeMappings(fields.outcomeMappings),
  });
}

const STEP_DEFINITIONS: StepDefinition[] = [
  { id: 1, title: 'Cơ bản', subtitle: 'Tiêu đề, danh mục, thông tin khóa học', icon: <BookOpen className="size-4" /> },
  { id: 2, title: 'Chi tiết', subtitle: 'Mô tả, ảnh bìa, giá, chứng chỉ', icon: <Eye className="size-4" /> },
  { id: 3, title: 'Giáo trình', subtitle: 'Chương và bài học', icon: <BookOpen className="size-4" /> },
  { id: 4, title: 'Nội dung', subtitle: 'Video, YouTube, mô tả', icon: <UploadCloud className="size-4" /> },
  { id: 5, title: 'Xuất bản', subtitle: 'Kiểm tra và công khai', icon: <Check className="size-4" /> },
];

function parseStep(rawStep: string | null): WizardStep {
  const parsed = Number(rawStep || '1');
  if (parsed < 1) return 1;
  if (parsed > 5) return 5;
  return parsed as WizardStep;
}

function formatSavedAt(date: Date | null): string {
  if (!date) return '';
  return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function stripChapterPrefix(title: string): string {
  return title.replace(/^chương\s+\d+\s*:?\s*/i, '').trim();
}

interface CreateCategoryModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (category: CourseCategoryDto) => void;
}

function CreateCategoryModal({ open, onClose, onSuccess }: CreateCategoryModalProps) {
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    return scheduleTask(() => {
      setName('');
      setError('');
    });
  }, [open]);

  const handleCreate = async () => {
    if (name.trim().length < 2) {
      setError('Tên danh mục cần ít nhất 2 ký tự.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await createCourseCategoryAction({ name: name.trim() });
      if (result.success && result.data) {
        onSuccess(result.data);
        onClose();
      } else {
        setError(safeCreatorActionError(undefined, 'Không thể tạo danh mục.'));
      }
    } catch {
      setError('Đã có lỗi hệ thống.');
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/20 backdrop-blur-[1px]" role="presentation">
      <FocusTrap>
        <div role="dialog" aria-modal="true" aria-labelledby="modal-cat-title" className="w-full max-w-md rounded-2xl border border-white/20 bg-white p-6 shadow-2xl">
          <div className="mb-4 flex items-center justify-between">
            <h3 id="modal-cat-title" className="text-lg font-bold">Tạo danh mục mới</h3>
            <button onClick={onClose} aria-label="Đóng" className="text-muted-foreground transition-colors hover:text-foreground">
              <X className="size-5" />
            </button>
          </div>
          <div className="space-y-3">
            <div>
              <label htmlFor="cat-name" className="mb-1.5 block text-sm font-semibold">Tên danh mục</label>
              <Input id="cat-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Lập trình Web, Marketing..." onKeyDown={(e) => { if (e.key === 'Enter') void handleCreate(); }} autoFocus />
            </div>
            {error && <StatusMessage type="error" message={error} />}
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={onClose} className="rounded-xl font-bold">Hủy</Button>
              <Button onClick={() => void handleCreate()} disabled={loading} className="rounded-xl font-bold">
                {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                Tạo danh mục
              </Button>
            </div>
          </div>
        </div>
      </FocusTrap>
    </div>
  );
}

// Inline Certificate Template Creation Modal ──────────────────────────────────
export function CreatorResourceEditor({ resourceKind = 'COURSE' }: { resourceKind?: 'COURSE' | 'SKILL' | 'CONTENT' }) {
  const actorId = useAppSelector((state) => state.auth.user?.id);
  const actorRole = useAppSelector((state) => state.auth.user?.role);
  const params = useParams();
  const courseId = String(params.courseId);
  return <CourseWizardPageForActor key={`${actorId || 'unresolved'}:${courseId}`} actorId={actorId} actorRole={actorRole} resourceKind={resourceKind} />;
}

function CourseWizardPageForActor({ actorId, actorRole, resourceKind }: { actorId?: string; actorRole?: string; resourceKind: 'COURSE' | 'SKILL' | 'CONTENT' }) {
  const videoUploadInputIdPrefix = useId();
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams();
  const searchParams = useSearchParams();

  const courseId = String(params.courseId);
  const localDraftKey = `course-wizard-draft-${actorId || 'unresolved'}-${courseId}`;
  const contentProgressKey = actorId ? `${localDraftKey}-content-progress` : null;
  const submissionAttemptKey = `${localDraftKey}-submission-attempt`;
  const requestedStep = parseStep(searchParams.get('step'));

  const [loading, setLoading] = useState(true);
  const [contentProgressLoaded, setContentProgressLoaded] = useState(false);
  const [highestUnlockedContentStep, setHighestUnlockedContentStep] = useState<ContentWizardStep>(1);
  const [savingStep, setSavingStep] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [checkingPublishReadiness, setCheckingPublishReadiness] = useState(false);
  const [publishPreflight, setPublishPreflight] = useState<{ fingerprint: string; data: CoursePublishPreflightDto } | null>(null);
  const [isUploadingThumbnail, setIsUploadingThumbnail] = useState(false);
  const [uploadingLessonId, setUploadingLessonId] = useState('');
  const [uploadProgressByLesson, setUploadProgressByLesson] = useState<Record<string, number>>({});
  const [uploadAttemptByLesson, setUploadAttemptByLesson] = useState<Record<string, number>>({});
  const [savingLessonId, setSavingLessonId] = useState('');
  const [savingCurriculumOrder, setSavingCurriculumOrder] = useState(false);

  const [statusMessage, setStatusMessage] = useState('');
  const [statusType, setStatusType] = useState<'success' | 'error'>('success');
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [draftConflict, setDraftConflict] = useState('');
  const [recoveryDraft, setRecoveryDraft] = useState<LocalCourseDraft | null>(null);
  const lastServerFingerprintRef = useRef('');
  const [lastServerFingerprint, setLastServerFingerprint] = useState('');
  const lastServerDraftRef = useRef<CourseDraftFields | null>(null);
  const draftHydratedRef = useRef(false);
  const saveInFlightRef = useRef(false);
  const highestUnlockedContentStepRef = useRef<ContentWizardStep>(1);
  const contentStepAdvanceInFlightRef = useRef(false);

  const [course, setCourse] = useState<CourseDto | null>(null);
  const creatorComposition = course?.authoringDraft?.creatorComposition ?? course?.creatorComposition;
  const isSkill = course ? course.creatorResourceKind === 'SKILL' : resourceKind === 'SKILL';
  const isContent = course ? course.creatorResourceKind === 'CONTENT' : resourceKind === 'CONTENT';
  const currentStep = isContent ? normalizeContentWizardStep(requestedStep) : requestedStep;
  const resourceLabel = isContent ? 'nội dung' : isSkill ? 'Skill' : 'khóa học';
  const resourceTitle = isContent ? 'Nội dung' : isSkill ? 'Skill' : 'Khóa học';
  const resourcePaths = getCreatorResourcePaths(isContent ? 'CONTENT' : isSkill ? 'SKILL' : 'COURSE', courseId);
  const resourceListPath = resourcePaths.listPath;

  useEffect(() => scheduleTask(() => {
    let restoredProgress: ContentWizardStep = 1;
    if (isContent && contentProgressKey) {
      try {
        restoredProgress = restoreContentWizardProgress(window.localStorage.getItem(contentProgressKey));
      } catch {
        // Keep this session usable when browser storage is unavailable.
      }
    }
    highestUnlockedContentStepRef.current = restoredProgress;
    setHighestUnlockedContentStep(restoredProgress);
    setContentProgressLoaded(true);
  }), [isContent, contentProgressKey]);

  const stepDefinitions = isContent
    ? STEP_DEFINITIONS.filter((step) => step.id === 1 || step.id === 4).map((step) => step.id === 1
      ? { ...step, title: 'Thông tin cơ bản', subtitle: 'Tên, danh mục, trình độ và ngôn ngữ' }
      : { ...step, title: 'Nội dung', subtitle: 'Video, bài đọc hoặc PDF' })
    : STEP_DEFINITIONS;
  const resourceEditorPath = resourcePaths.editorPath;
  const [curriculum, setCurriculum] = useState<CourseCurriculumDto | null>(null);
  const [submissionWorkflow, setSubmissionWorkflow] = useState<{
    activeSubmission: CourseReviewSubmissionDto | null;
    submissions: CourseReviewSubmissionDto[];
    publishedVersion: { id: string; versionNumber: number; publishedAt: string; title: string } | null;
  } | null>(null);
  const [workflowUnavailable, setWorkflowUnavailable] = useState(true);
  const [pendingSubmissionAttempt, setPendingSubmissionAttempt] = useState<{
    commandId: string;
    expectedRevision: number;
    expectedSourceFingerprint: string;
    publishInput: CoursePublishInput;
  } | null>(null);
  const directCreatorPublication = actorRole === 'CREATOR'
    && ['COURSE', 'SKILL', 'CONTENT'].includes(course?.creatorResourceKind || '');
  const draftLocked = !directCreatorPublication && (workflowUnavailable
    || Boolean(pendingSubmissionAttempt)
    || ['SUBMITTED', 'APPROVED'].includes(submissionWorkflow?.activeSubmission?.status || ''));
  const [categories, setCategories] = useState<CourseCategoryDto[]>([]);

  // Modal states
  const [showCategoryModal, setShowCategoryModal] = useState(false);

  // Step 1 state
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [level, setLevel] = useState<LevelValue>('BEGINNER');
  const [language, setLanguage] = useState('vi');
  const [selectedTemplateIds, setSelectedTemplateIds] = useState<string[]>([]);
  const [savingTemplates, setSavingTemplates] = useState(false);

  // Step 2 state
  const [description, setDescription] = useState('');
  const [thumbnail, setThumbnail] = useState('');
  const [pricingMode, setPricingMode] = useState<PricingMode>('FREE');
  const [price, setPrice] = useState('0');

  // Versioned learner promise (published as an immutable CourseVersion snapshot)
  const [outcomesText, setOutcomesText] = useState('');
  const [targetLearnersText, setTargetLearnersText] = useState('');
  const [prerequisitesText, setPrerequisitesText] = useState('');
  const [workload, setWorkload] = useState('');
  const [guidedLearningMinutes, setGuidedLearningMinutes] = useState('');
  const [optionalPracticeMinutes, setOptionalPracticeMinutes] = useState('');
  const [completionSummary, setCompletionSummary] = useState('');
  const [accessibilitySummary, setAccessibilitySummary] = useState('');
  const [hasDirectSupport, setHasDirectSupport] = useState(false);
  const creatorCourseQnaRequired = actorRole === 'CREATOR' && !isSkill && !isContent && pricingMode === 'PAID';
  const qnaEnabled = hasDirectSupport || creatorCourseQnaRequired;
  const [expectedResponseWindowHours, setExpectedResponseWindowHours] = useState('');
  const [supportTermsSummary, setSupportTermsSummary] = useState('');
  const [instructorRelevanceStatement, setInstructorRelevanceStatement] = useState('');
  const [requiredAssessmentKeys, setRequiredAssessmentKeys] = useState<string[]>([]);
  const [outcomeMappings, setOutcomeMappings] = useState<CourseOutcomeMapping[]>([]);
  const [assessmentRevision, setAssessmentRevision] = useState(0);

  // Step 3 state
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [editingChapterId, setEditingChapterId] = useState('');
  const [editingChapterTitle, setEditingChapterTitle] = useState('');
  const [pendingDeleteChapterId, setPendingDeleteChapterId] = useState('');
  const [newLessonByChapter, setNewLessonByChapter] = useState<Record<string, string>>({});
  const [newLessonFreeByChapter, setNewLessonFreeByChapter] = useState<Record<string, boolean>>({});
  const [newLessonPriceByChapter, setNewLessonPriceByChapter] = useState<Record<string, string>>({});
  const [editingLessonId, setEditingLessonId] = useState('');
  const [editingLessonChapterId, setEditingLessonChapterId] = useState('');
  const [editingLessonTitle, setEditingLessonTitle] = useState('');
  const [editingLessonFree, setEditingLessonFree] = useState(true);
  const [editingLessonPrice, setEditingLessonPrice] = useState('');
  const [pendingDeleteLessonId, setPendingDeleteLessonId] = useState('');

  // Step 4 state
  const [youtubeUrlByLesson, setYoutubeUrlByLesson] = useState<Record<string, string>>({});
  const [contentByLesson, setContentByLesson] = useState<Record<string, string>>({});
  const [articleSource, setArticleSource] = useState<'TEXT' | 'PDF'>('TEXT');
  const [contentAttachments, setContentAttachments] = useState<CreatorContentDocument['attachments']>([]);
  const [savingAttachments, setSavingAttachments] = useState(false);
  const [practiceDrafts, setPracticeDrafts] = useState<CreatorContentPractice[]>([]);

  const setStatus = useCallback((type: 'success' | 'error', message: string) => {
    setStatusType(type);
    setStatusMessage(message);
    if (type === 'success') {
      toast('success', 'Thao tác thành công', message);
      return;
    }
    toast('error', 'Thao tác thất bại', message);
  }, [setStatusType, setStatusMessage]);

  const flatLessons = useMemo(() => {
    if (!curriculum) return [] as FlatLesson[];
    return curriculum.chapters.flatMap((chapter, chapterIndex) =>
      chapter.lessons.map((lesson) => ({
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        chapterOrder: chapterIndex + 1,
        lesson,
      })),
    );
  }, [curriculum]);

  const chapterOrder = useMemo(() => groupCourseChapters(
    curriculum?.chapters ?? [],
    creatorComposition,
  ), [curriculum, creatorComposition]);

  const currentDraftFields = useMemo<CourseDraftFields>(() => ({
    title,
    categoryId,
    level,
    language,
    description,
    thumbnail: isContent ? course?.thumbnail ?? '' : thumbnail,
    price,
    pricingMode,
    outcomesText,
    targetLearnersText,
    prerequisitesText,
    workload,
    guidedLearningMinutes,
    optionalPracticeMinutes,
    completionSummary,
    accessibilitySummary,
    hasDirectSupport: qnaEnabled,
    expectedResponseWindowHours,
    supportTermsSummary,
    instructorRelevanceStatement,
    requiredAssessmentKeys,
    outcomeMappings,
  }), [title, categoryId, level, language, description, thumbnail, course?.thumbnail, isContent, price, pricingMode,
    outcomesText, targetLearnersText, prerequisitesText, workload,
    guidedLearningMinutes, optionalPracticeMinutes, completionSummary,
    accessibilitySummary, qnaEnabled, expectedResponseWindowHours,
    supportTermsSummary, instructorRelevanceStatement, requiredAssessmentKeys, outcomeMappings]);
  const currentDraftFingerprint = useMemo(() => draftFingerprint(currentDraftFields), [currentDraftFields]);
  const hasUnsavedCourseEdits = currentDraftFingerprint !== lastServerFingerprint;
  const hasUnsavedCurriculumText = Boolean(
    newChapterTitle.trim()
    || editingChapterId
    || editingLessonId
    || Object.values(newLessonByChapter).some((value) => value.trim())
    || curriculum?.chapters.some((chapter) => chapter.lessons.some((lesson) => {
      const savedArticle = isContent ? course?.authoringDraft?.creatorContentDocument?.lesson : undefined;
      const savedBody = savedArticle?.stableLessonKey === `lesson:${lesson.id}` && savedArticle.format === 'ARTICLE' && savedArticle.source.kind === 'TEXT'
        ? savedArticle.source.body : lesson.content ?? '';
      return (contentByLesson[lesson.id] ?? savedBody) !== savedBody
        || (youtubeUrlByLesson[lesson.id] ?? lesson.videoUrl ?? '') !== (lesson.videoUrl ?? '');
    })),
  );
  useEffect(() => {
    if (!hasUnsavedCourseEdits && !hasUnsavedCurriculumText) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    const warnBeforeStudioLink = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest('a[href]');
      if (!link || link.hasAttribute('download') || link.getAttribute('target') === '_blank') return;
      if (!shouldWarnCreatorNavigation(true, window.location.href, (link as HTMLAnchorElement).href)) return;
      if (!window.confirm('Bạn có thay đổi chưa lưu. Rời trang có thể làm mất các chỉnh sửa này. Bạn vẫn muốn tiếp tục?')) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    document.addEventListener('click', warnBeforeStudioLink, true);
    return () => {
      window.removeEventListener('beforeunload', warnBeforeUnload);
      document.removeEventListener('click', warnBeforeStudioLink, true);
    };
  }, [hasUnsavedCourseEdits, hasUnsavedCurriculumText]);
  const metadataAssistanceBlocked = loading || savingStep || savingTemplates || publishing || checkingPublishReadiness
    || Boolean(draftConflict || recoveryDraft || draftLocked || isUploadingThumbnail || uploadingLessonId || savingLessonId)
    || hasUnsavedCourseEdits || hasUnsavedCurriculumText;
  const publishInput = useMemo<CoursePublishInput>(() => {
    const toLines = (value: string) => value.split('\n').map((item) => item.trim()).filter(Boolean);
    const outcomes = toLines(outcomesText);
    const primaryContentLessonId = isContent ? flatLessons[0]?.lesson.id : undefined;
    const versionOutcomeMappings = isContent
      ? primaryContentLessonId
        ? outcomes.map((outcome) => ({
          outcome,
          lessonKeys: [`lesson:${primaryContentLessonId}`],
          assessmentVersionIds: [],
          assessmentEvidence: [],
        }))
        : []
      : normalizeCourseOutcomeMappings(outcomeMappings.filter((mapping) => outcomes.includes(mapping.outcome)));
    return {
      completionMode: isContent || (Number(price) === 0 && !requiredAssessmentKeys.length && (!course?.activeVersionId || course?.completionPolicy?.completionMode === 'CONTENT_ONLY')) ? 'CONTENT_ONLY' : undefined,
      thumbnail: (isContent ? course?.thumbnail ?? '' : thumbnail).trim() || undefined,
      requiredAssessmentKeys: isContent ? [] : requiredAssessmentKeys,
      outcomeMappings: versionOutcomeMappings,
      promise: {
        outcomes,
        targetLearners: toLines(targetLearnersText),
        prerequisites: toLines(prerequisitesText),
        workload: workload.trim(),
        guidedLearningMinutes: guidedLearningMinutes.trim() ? Number(guidedLearningMinutes) : null,
        optionalPracticeMinutes: optionalPracticeMinutes.trim() ? Number(optionalPracticeMinutes) : null,
        language,
        completionSummary: completionSummary.trim(),
        accessibilitySummary: accessibilitySummary.trim() || undefined,
        supportPromise: qnaEnabled ? {
          hasDirectSupport: true,
          supportedTypes: ['QA_QUESTION'],
          expectedResponseWindowHours: expectedResponseWindowHours.trim() ? Number(expectedResponseWindowHours) : null,
          supportTermsSummary: supportTermsSummary.trim() || undefined,
        } : {
          hasDirectSupport: false,
          supportTermsSummary: supportTermsSummary.trim() || `${resourceLabel} tự học theo tiến độ (self-paced). Không bao gồm hỗ trợ trực tiếp hoặc mentoring 1-1 từ Creator.`,
        },
        instructorRelevanceStatement: instructorRelevanceStatement.trim() || undefined,
      },
    };
  }, [thumbnail, requiredAssessmentKeys, outcomeMappings, outcomesText, targetLearnersText, prerequisitesText,
    workload, guidedLearningMinutes, optionalPracticeMinutes, language, completionSummary, accessibilitySummary,
    qnaEnabled, expectedResponseWindowHours, supportTermsSummary, instructorRelevanceStatement, price, isContent, resourceLabel, flatLessons, course?.thumbnail, course?.activeVersionId, course?.completionPolicy?.completionMode]);
  const creatorContentFormat = course?.authoringDraft?.creatorContentFormat;
  const creatorContentDocument = course?.authoringDraft?.creatorContentDocument;
  const authoringDraft = useMemo<NonNullable<CourseDto['authoringDraft']>>(() => ({
    ...(isContent && creatorContentFormat ? { creatorContentFormat } : {}),
    ...(isContent && creatorContentDocument ? { creatorContentDocument } : {}),
    promise: publishInput.promise,
    completionPolicy: {
      requiredAssessmentKeys: publishInput.requiredAssessmentKeys ?? [],
      outcomeMappings: (publishInput.outcomeMappings ?? []).map((mapping) => ({
        ...mapping,
        assessmentEvidence: mapping.assessmentEvidence ?? [],
      })),
    },
  }), [publishInput, isContent, creatorContentFormat, creatorContentDocument]);
  const publishInputFingerprint = JSON.stringify(publishInput);
  const currentPublishPreflight = publishPreflight?.fingerprint === publishInputFingerprint
    && (!isContent || publishPreflight.data.draftRevision === course?.draftRevision)
    ? publishPreflight.data : null;
  const activeSubmission = submissionWorkflow?.activeSubmission ?? null;
  const publisherReadinessItems = currentPublishPreflight?.ready
    ? [{ id: 'publisher', label: 'Nội dung đã đủ điều kiện xuất bản', ready: true }]
    : currentPublishPreflight
    ? currentPublishPreflight.blockers.map((blocker, index) => ({ id: `${blocker.code}-${index}`, label: safeCreatorPublishBlocker(blocker.code), ready: false }))
    : [{ id: 'publisher', label: 'Chưa kiểm tra nội dung', ready: false, hint: 'Bạn có thể kiểm tra trước hoặc xuất bản để tự lưu và kiểm tra.' }];
  const reviewReadinessItems = workflowUnavailable
    ? [{ id: 'workflow', label: 'Trạng thái duyệt chưa tải được', ready: false, hint: 'Thử tải lại workflow trước khi gửi duyệt.' }]
    : publisherReadinessItems;
  const mappingCourseVersionId = ['SUBMITTED', 'APPROVED'].includes(activeSubmission?.status || '')
    ? activeSubmission?.courseVersionId || activeSubmission?.courseVersion?.id || ''
    : submissionWorkflow?.publishedVersion?.id || course?.activeVersionId || '';

  const syncLessonDraftInputs = useCallback((nextCurriculum: CourseCurriculumDto) => {
    setYoutubeUrlByLesson((prev) => {
      const next: Record<string, string> = {};
      for (const chapter of nextCurriculum.chapters) {
        for (const lesson of chapter.lessons) {
          if (prev[lesson.id] !== undefined) next[lesson.id] = prev[lesson.id];
        }
      }
      return next;
    });
    setContentByLesson((prev) => {
      const next: Record<string, string> = {};
      for (const chapter of nextCurriculum.chapters) {
        for (const lesson of chapter.lessons) {
          next[lesson.id] = prev[lesson.id] ?? lesson.content ?? '';
        }
      }
      return next;
    });
  }, [setYoutubeUrlByLesson, setContentByLesson]);

  const loadWizardData = useCallback(async (withExtras = false) => {
    const [courseResult, curriculumResult, workflowResult] = await Promise.all([
      getCourseByIdAction(courseId),
      getCourseCurriculumAction(courseId),
      getCourseSubmissionsAction(courseId),
    ]);

    if (!courseResult.success || !courseResult.data) {
      setStatus('error', safeCreatorActionError(courseResult.code, 'Không tải được nội dung.'));
      setLoading(false);
      return;
    }
    if (!curriculumResult.success || !curriculumResult.data) {
      setStatus('error', safeCreatorActionError(curriculumResult.code, 'Không tải được giáo trình.'));
      setLoading(false);
      return;
    }
    const c = courseResult.data;
    const workflow = workflowResult.success && workflowResult.data ? workflowResult.data : null;
    setWorkflowUnavailable(!workflow);
    let storedAttempt: {
      commandId: string;
      expectedRevision: number;
      expectedSourceFingerprint: string;
      publishInput: CoursePublishInput;
    } | null = null;
    try {
      storedAttempt = JSON.parse(window.localStorage.getItem(submissionAttemptKey) || 'null');
    } catch {
      window.localStorage.removeItem(submissionAttemptKey);
    }
    if (workflow) {
      setSubmissionWorkflow({
        activeSubmission: workflow.activeSubmission,
        submissions: workflow.submissions,
        publishedVersion: workflow.publishedVersion,
      });
      if (['SUBMITTED', 'APPROVED'].includes(workflow.activeSubmission?.status || '')) {
        window.localStorage.removeItem(submissionAttemptKey);
        setPendingSubmissionAttempt(null);
      } else if (storedAttempt?.commandId && storedAttempt.expectedSourceFingerprint) {
        setPendingSubmissionAttempt(storedAttempt);
      }
    } else if (storedAttempt?.commandId && storedAttempt.expectedSourceFingerprint) {
      setPendingSubmissionAttempt(storedAttempt);
    }
    setCourse(c);
    setCurriculum(curriculumResult.data);
    const savedPromise = c.authoringDraft?.promise ?? c.promise;
    const savedCompletionPolicy = c.authoringDraft?.completionPolicy ?? c.completionPolicy;
    const savedCreatorContent = c.authoringDraft?.creatorContent ?? c.creatorContent;
    const savedPolicySupport = savedCompletionPolicy as { supportPromise?: CourseSupportPromise | null; instructorRelevanceStatement?: string | null } | null | undefined;
    const savedSupportPromise = savedPromise?.supportPromise ?? savedPolicySupport?.supportPromise ?? null;
    const hasSavedSupportPromise = savedSupportPromise !== null && savedSupportPromise !== undefined;
    const savedRelevance = savedPromise?.instructorRelevanceStatement ?? savedPolicySupport?.instructorRelevanceStatement ?? '';
    const savedGuidedLearningMinutes = c.authoringDraft?.promise
      ? c.authoringDraft.promise.guidedLearningMinutes ?? null
      : c.promise?.workloadBreakdown?.guidedLearningMinutes ?? null;
    const savedOptionalPracticeMinutes = c.authoringDraft?.promise
      ? c.authoringDraft.promise.optionalPracticeMinutes ?? null
      : c.promise?.workloadBreakdown?.optionalPracticeMinutes ?? null;

    setTitle(c.title || '');
    setCategoryId(c.categoryId || '');
    setLevel((c.level as LevelValue) || 'BEGINNER');
    setDescription(c.description || '');
    setThumbnail(c.thumbnail || '');
    const currentPrice = Number(c.draftPrice ?? c.price ?? 0);
    setPrice(String(currentPrice));
    setPricingMode(currentPrice > 0 ? 'PAID' : 'FREE');
    const serverDraftFields: CourseDraftFields = {
      title: c.title || '',
      categoryId: c.categoryId || '',
      level: (c.level as LevelValue) || 'BEGINNER',
      language: savedPromise?.language || 'vi',
      description: c.description || '',
      thumbnail: c.thumbnail || '',
      price: String(currentPrice),
      pricingMode: currentPrice > 0 ? 'PAID' : 'FREE',
      outcomesText: savedPromise?.outcomes?.join('\n') || '',
      targetLearnersText: savedPromise?.targetLearners?.join('\n') || '',
      prerequisitesText: savedPromise?.prerequisites?.join('\n') || '',
      workload: savedPromise?.workload || '',
      guidedLearningMinutes: savedGuidedLearningMinutes?.toString() ?? '',
      optionalPracticeMinutes: savedOptionalPracticeMinutes?.toString() ?? '',
      completionSummary: savedPromise?.completionSummary || '',
      accessibilitySummary: savedPromise?.accessibilitySummary || '',
      hasDirectSupport: hasSavedSupportPromise
        ? savedSupportPromise.hasDirectSupport && savedSupportPromise.supportedTypes?.includes('QA_QUESTION') === true
        : savedCreatorContent?.support.mode === 'INCLUDED',
      expectedResponseWindowHours: savedSupportPromise?.expectedResponseWindowHours?.toString() ?? '',
      supportTermsSummary: savedSupportPromise?.supportTermsSummary ?? savedCreatorContent?.support.termsSummary ?? '',
      instructorRelevanceStatement: savedRelevance || '',
      requiredAssessmentKeys: savedCompletionPolicy?.requiredAssessmentKeys || [],
      outcomeMappings: savedCompletionPolicy?.outcomeMappings || [],
    };
    lastServerDraftRef.current = serverDraftFields;
    lastServerFingerprintRef.current = draftFingerprint(serverDraftFields);
    setLastServerFingerprint(lastServerFingerprintRef.current);
    draftHydratedRef.current = true;

    try {
      const parsedLocalDraft = JSON.parse(window.localStorage.getItem(localDraftKey) || 'null') as LocalCourseDraft | null;
      const localDraft = parsedLocalDraft ? { ...parsedLocalDraft, language: parsedLocalDraft.language ?? serverDraftFields.language } : null;
      if (workflow) {
        const recoveryDecision = classifyLocalDraftRecovery({
          localDraft,
          serverRevision: c.draftRevision || 0,
          localFingerprint: localDraft ? draftFingerprint(localDraft) : '',
          serverFingerprint: lastServerFingerprintRef.current,
          workflowStatus: workflow.activeSubmission?.status || 'DRAFT',
        });
        if (recoveryDecision === 'RECOVER' || recoveryDecision === 'CONFLICT') {
          setRecoveryDraft(localDraft);
          setDraftConflict(recoveryDecision === 'CONFLICT'
            ? `Máy chủ đã chuyển từ revision r${localDraft?.baseRevision} sang r${c.draftRevision || 0}. Bản local được giữ lại; hãy chọn khôi phục hoặc tải bản máy chủ.`
            : '');
        } else if (recoveryDecision === 'DISCARD') {
          window.localStorage.removeItem(localDraftKey);
          setRecoveryDraft(null);
          setDraftConflict('');
        } else if (recoveryDecision === 'DEFER') {
          setRecoveryDraft(localDraft);
          setDraftConflict('Bản local khác nội dung máy chủ đã được giữ lại. Chưa thể khôi phục trong lúc bản gửi đang được duyệt.');
        }
      }
    } catch {
      window.localStorage.removeItem(localDraftKey);
    }
    if (savedPromise) {
      setOutcomesText(savedPromise.outcomes.join('\n'));
      setTargetLearnersText(savedPromise.targetLearners.join('\n'));
      setPrerequisitesText(savedPromise.prerequisites.join('\n'));
      setWorkload(savedPromise.workload || '');
      setGuidedLearningMinutes(savedGuidedLearningMinutes?.toString() ?? '');
      setOptionalPracticeMinutes(savedOptionalPracticeMinutes?.toString() ?? '');
      setCompletionSummary(savedPromise.completionSummary || '');
      setAccessibilitySummary(savedPromise.accessibilitySummary || '');
      setHasDirectSupport(hasSavedSupportPromise
        ? savedSupportPromise.hasDirectSupport && savedSupportPromise.supportedTypes?.includes('QA_QUESTION') === true
        : savedCreatorContent?.support.mode === 'INCLUDED');
      setExpectedResponseWindowHours(savedSupportPromise?.expectedResponseWindowHours?.toString() ?? '');
      setSupportTermsSummary(savedSupportPromise?.supportTermsSummary ?? savedCreatorContent?.support.termsSummary ?? '');
      setInstructorRelevanceStatement(savedRelevance || '');
    }
    setLanguage(serverDraftFields.language);
    setRequiredAssessmentKeys(savedCompletionPolicy?.requiredAssessmentKeys || []);
    setOutcomeMappings(savedCompletionPolicy?.outcomeMappings || []);

    syncLessonDraftInputs(curriculumResult.data);
    const savedPrimaryLesson = c.authoringDraft?.creatorContentDocument?.lesson;
    setPracticeDrafts(c.authoringDraft?.creatorContentDocument?.practice ?? []);
    setContentAttachments(c.authoringDraft?.creatorContentDocument?.attachments ?? []);
    if (savedPrimaryLesson?.format === 'ARTICLE') {
      setArticleSource(savedPrimaryLesson.source.kind === 'PDF' ? 'PDF' : 'TEXT');
      if (savedPrimaryLesson.source.kind === 'TEXT') {
        const lessonId = savedPrimaryLesson.stableLessonKey.replace(/^lesson:/, '');
        const savedBody = savedPrimaryLesson.source.body;
        setContentByLesson((previous) => ({ ...previous, [lessonId]: savedBody }));
      }
    } else {
      setArticleSource('TEXT');
    }

    if (withExtras) {
      const [catResult, courseTemplatesResult] = await Promise.all([
        getCourseCategoriesAction(),
        getCourseCertificateTemplatesAction(courseId),
      ]);

      if (catResult.success && catResult.data) setCategories(catResult.data);
      if (courseTemplatesResult.success && courseTemplatesResult.data) {
        setSelectedTemplateIds(courseTemplatesResult.data);
      }
    }

    setLoading(false);
  }, [courseId, localDraftKey, submissionAttemptKey, syncLessonDraftInputs, setStatus, setLoading, setPendingSubmissionAttempt, setCourse, setTitle, setCategoryId, setLevel, setDescription, setThumbnail, setPrice, setPricingMode, setLastServerFingerprint, setRecoveryDraft, setDraftConflict, setOutcomesText, setTargetLearnersText, setPrerequisitesText, setWorkload, setGuidedLearningMinutes, setOptionalPracticeMinutes, setCompletionSummary, setAccessibilitySummary, setHasDirectSupport, setExpectedResponseWindowHours, setSupportTermsSummary, setInstructorRelevanceStatement, setLanguage, setRequiredAssessmentKeys, setOutcomeMappings, setPracticeDrafts, setContentAttachments, setArticleSource, setContentByLesson, setCategories]);

  useEffect(() => {
    return scheduleTask(() => {
      void loadWizardData(true);
    });
  }, [loadWizardData, courseId]);

  useEffect(() => {
    if (!course || pathname === resourceEditorPath) return;
    const query = searchParams.toString();
    router.replace(`${resourceEditorPath}${query ? `?${query}` : ''}`, { scroll: false });
  }, [course, pathname, resourceEditorPath, router, searchParams]);

  const currentVisibleStepIndex = stepDefinitions.findIndex((step) => step.id === currentStep);
  const stepProgressPercent = useMemo(
    () => (Math.max(0, currentVisibleStepIndex) / (stepDefinitions.length - 1)) * 100,
    [currentVisibleStepIndex, stepDefinitions.length],
  );

  const stepCompletion = useMemo(() => {
    const step1 = title.trim().length >= 3 && categoryId.trim().length > 0;
    const parsedPrice = Number(price);
    const step2 = description.trim().length >= 10 && (isContent || thumbnail.trim().length > 0)
      && (pricingMode === 'FREE' || (Number.isFinite(parsedPrice) && parsedPrice > 0));
    const step3 = flatLessons.length > 0;
    const step4 = true;
    const step5 = (course?.status || 'DRAFT') === 'PUBLISHED';
    return { step1, step2, step3, step4, step5 };
  }, [title, categoryId, description, thumbnail, isContent, pricingMode, price, flatLessons.length, course?.status]);

  const isStepUnlocked = useCallback((targetStep: WizardStep): boolean => {
    if (targetStep === 1) return true;
    if (isContent) {
      if (!contentProgressLoaded && course?.status !== 'PUBLISHED') return false;
      return targetStep <= getHighestAccessibleContentStep(
        highestUnlockedContentStep,
        course?.status === 'PUBLISHED',
        stepCompletion,
      );
    }
    if (targetStep === 2) return stepCompletion.step1;
    if (targetStep === 3) return stepCompletion.step1 && stepCompletion.step2;
    if (targetStep === 4) return stepCompletion.step1 && stepCompletion.step2 && stepCompletion.step3;
    return stepCompletion.step1 && stepCompletion.step2 && stepCompletion.step3;
  }, [isContent, contentProgressLoaded, highestUnlockedContentStep, course?.status, stepCompletion]);

  // ── Save Functions ─────────────────────────────────────────────────────────

  const saveStep1 = useCallback(async (silent = false): Promise<boolean> => {
    if (!course) return false;
    if (saveInFlightRef.current) return false;
    if (title.trim().length < 3) { setStatus('error', 'Tiêu đề cần ít nhất 3 ký tự.'); return false; }
    if (!categoryId.trim()) { setStatus('error', 'Vui lòng chọn danh mục.'); return false; }

    const savedFields = { ...(lastServerDraftRef.current ?? currentDraftFields), hasDirectSupport: qnaEnabled };
    const toLines = (value: string) => value.split('\n').map((item) => item.trim()).filter(Boolean);
    const originalCreatorContent = course.authoringDraft?.creatorContent ?? course.creatorContent;
    if (savedFields.hasDirectSupport && !savedFields.supportTermsSummary.trim()) {
      setStatus('error', 'Hãy mô tả phạm vi câu hỏi Q&A trước khi lưu policy hỗ trợ.');
      return false;
    }
    const creatorContent = originalCreatorContent?.format === 'SINGLE_VIDEO'
      ? {
          ...originalCreatorContent,
          support: savedFields.hasDirectSupport
            ? { mode: 'INCLUDED' as const, types: ['QA_QUESTION' as const], termsSummary: savedFields.supportTermsSummary.trim() }
            : { mode: 'NONE' as const },
        }
      : originalCreatorContent;
    const supportPromise: CourseSupportPromise = savedFields.hasDirectSupport
      ? {
          hasDirectSupport: true,
          supportedTypes: ['QA_QUESTION'],
          expectedResponseWindowHours: savedFields.expectedResponseWindowHours.trim() ? Number(savedFields.expectedResponseWindowHours) : null,
          supportTermsSummary: savedFields.supportTermsSummary.trim(),
        }
      : {
          hasDirectSupport: false,
          supportedTypes: [],
          supportTermsSummary: savedFields.supportTermsSummary.trim() || undefined,
        };
    const step1AuthoringDraft: NonNullable<CourseDto['authoringDraft']> = {
      ...(isContent && course.authoringDraft?.creatorContentFormat
        ? { creatorContentFormat: course.authoringDraft.creatorContentFormat }
        : {}),
      ...(creatorContent ? { creatorContent } : {}),
      promise: course.authoringDraft?.promise
        ? {
            ...course.authoringDraft.promise,
            guidedLearningMinutes: course.authoringDraft.promise.guidedLearningMinutes ?? (savedFields.guidedLearningMinutes.trim() ? Number(savedFields.guidedLearningMinutes) : null),
            optionalPracticeMinutes: course.authoringDraft.promise.optionalPracticeMinutes ?? (savedFields.optionalPracticeMinutes.trim() ? Number(savedFields.optionalPracticeMinutes) : null),
            language,
            supportPromise,
          }
        : {
            outcomes: toLines(savedFields.outcomesText),
            targetLearners: toLines(savedFields.targetLearnersText),
            prerequisites: toLines(savedFields.prerequisitesText),
            workload: savedFields.workload,
            guidedLearningMinutes: savedFields.guidedLearningMinutes.trim() ? Number(savedFields.guidedLearningMinutes) : null,
            optionalPracticeMinutes: savedFields.optionalPracticeMinutes.trim() ? Number(savedFields.optionalPracticeMinutes) : null,
            language,
            completionSummary: savedFields.completionSummary,
            accessibilitySummary: savedFields.accessibilitySummary || undefined,
            supportPromise,
            instructorRelevanceStatement: savedFields.instructorRelevanceStatement || undefined,
          },
      completionPolicy: {
        requiredAssessmentKeys: course.authoringDraft?.completionPolicy?.requiredAssessmentKeys ?? savedFields.requiredAssessmentKeys,
        outcomeMappings: (course.authoringDraft?.completionPolicy?.outcomeMappings ?? savedFields.outcomeMappings).map((mapping) => ({
          ...mapping,
          assessmentEvidence: mapping.assessmentEvidence ?? [],
        })),
      },
    };

    saveInFlightRef.current = true;
    setSavingStep(true);
    const result = await updateCourseAction(course.id, {
      title: title.trim(), categoryId, level, authoringDraft: step1AuthoringDraft, expectedRevision: course.draftRevision || 0,
    });
    setSavingStep(false);
    saveInFlightRef.current = false;

    if (!result.success || !result.data) {
      if (result.code === 409) setDraftConflict(safeCreatorActionError(result.code, 'Bản nháp đã thay đổi ở tab khác.'));
      setStatus('error', safeCreatorActionError(result.code, 'Không thể lưu bước 1.'));
      return false;
    }

    setCourse(result.data);
    const nextServerDraft = { ...(lastServerDraftRef.current || currentDraftFields), title: title.trim(), categoryId, level, language };
    lastServerDraftRef.current = nextServerDraft;
    lastServerFingerprintRef.current = draftFingerprint(nextServerDraft);
    setLastServerFingerprint(lastServerFingerprintRef.current);
    if (lastServerFingerprintRef.current === currentDraftFingerprint) window.localStorage.removeItem(localDraftKey);
    setDraftConflict('');
    setLastSavedAt(new Date());
    if (!silent) setStatus('success', 'Đã lưu thông tin cơ bản.');
    return true;
  }, [course, title, categoryId, level, language, currentDraftFields, currentDraftFingerprint, localDraftKey, qnaEnabled, isContent, setStatus, setSavingStep, setDraftConflict, setCourse, setLastServerFingerprint, setLastSavedAt]);


  const saveTemplateSelection = useCallback(async (): Promise<boolean> => {
    if (!course) return true;
    setSavingTemplates(true);
    const result = await updateCourseCertificateTemplatesAction(course.id, selectedTemplateIds);
    setSavingTemplates(false);
    if (!result.success) {
      setStatus('error', safeCreatorActionError(result.code, 'Không lưu được chứng chỉ.'));
      return false;
    }
    return true;
  }, [course, selectedTemplateIds, setStatus, setSavingTemplates]);

  const saveStep2 = useCallback(async (silent = false): Promise<boolean> => {
    if (!course) return false;
    if (saveInFlightRef.current) return false;
    const parsedPrice = Number(price);
    if (!isContent && pricingMode === 'PAID' && (!Number.isFinite(parsedPrice) || parsedPrice <= 0)) {
      setStatus('error', `${resourceTitle} trả phí yêu cầu giá lớn hơn 0.`);
      return false;
    }
    if (description.trim().length < 10) {
      setStatus('error', `Mô tả ${resourceLabel} cần tối thiểu 10 ký tự.`);
      return false;
    }
    if (!isContent && !thumbnail.trim()) {
      setStatus('error', 'Bắt buộc phải có ảnh bìa.');
      return false;
    }

    saveInFlightRef.current = true;
    setSavingStep(true);
    const result = await updateCourseAction(course.id, {
      description: description.trim(),
      ...(!isContent ? { thumbnail: thumbnail.trim() } : {}),
      ...(!isContent ? { price: pricingMode === 'PAID' ? parsedPrice : 0 } : {}),
      authoringDraft,
      expectedRevision: course.draftRevision || 0,
    });
    setSavingStep(false);
    saveInFlightRef.current = false;

    if (!result.success || !result.data) {
      if (result.code === 409) setDraftConflict(safeCreatorActionError(result.code, 'Bản nháp đã thay đổi ở tab khác.'));
      setStatus('error', safeCreatorActionError(result.code, 'Không thể lưu bước 2.'));
      return false;
    }

    setCourse(result.data);
    const normalizedPrice = String(pricingMode === 'PAID' ? parsedPrice : 0);
    setPrice(normalizedPrice);
    const nextServerDraft = {
      ...(lastServerDraftRef.current || currentDraftFields),
      description: description.trim(),
      ...(!isContent ? { thumbnail: thumbnail.trim() } : {}),
      price: normalizedPrice,
      pricingMode,
    };
    lastServerDraftRef.current = nextServerDraft;
    lastServerFingerprintRef.current = draftFingerprint(nextServerDraft);
    setLastServerFingerprint(lastServerFingerprintRef.current);
    if (lastServerFingerprintRef.current === currentDraftFingerprint) window.localStorage.removeItem(localDraftKey);
    setDraftConflict('');
    setLastSavedAt(new Date());
    if (!silent) {
      setStatus('success', `Đã lưu chi tiết ${resourceLabel}.`);
      await loadWizardData();
    }
    return true;
  }, [course, price, pricingMode, thumbnail, description, loadWizardData, currentDraftFields, currentDraftFingerprint, localDraftKey, authoringDraft, resourceLabel, resourceTitle, isContent, setStatus, setSavingStep, setDraftConflict, setCourse, setPrice, setLastServerFingerprint, setLastSavedAt]);

  const persistContentStepCompletion = useCallback((completedStep: ContentWizardStep) => {
    if (course?.status === 'PUBLISHED') return;
    const nextProgress = advanceContentWizardProgress(
      highestUnlockedContentStepRef.current,
      completedStep,
      true,
    );
    highestUnlockedContentStepRef.current = nextProgress;
    setHighestUnlockedContentStep(nextProgress);
    if (!contentProgressKey) return;
    try {
      window.localStorage.setItem(contentProgressKey, String(nextProgress));
    } catch {
      // Keep this session usable when browser storage is unavailable.
    }
  }, [contentProgressKey, course?.status]);

  const completeContentStep = useCallback(async (step: ContentWizardStep): Promise<boolean> => {
    if (!isContent || contentStepAdvanceInFlightRef.current) return false;
    contentStepAdvanceInFlightRef.current = true;
    try {
      if (step === 4 && !stepCompletion.step1) {
        setStatus('error', 'Vui lòng hoàn tất thông tin cơ bản trước khi đi tiếp.');
        return false;
      }
      if (step === 1) {
        if (!await saveStep1()) return false;
        if (!await saveTemplateSelection()) return false;
      }

      persistContentStepCompletion(step);
      return true;
    } finally {
      contentStepAdvanceInFlightRef.current = false;
    }
  }, [isContent, saveStep1, saveTemplateSelection, stepCompletion.step1, persistContentStepCompletion, setStatus]);

  const replaceStepInUrl = useCallback((step: WizardStep) => {
    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.set('step', String(step));
    router.replace(`${resourceEditorPath}?${nextParams.toString()}`);
  }, [searchParams, router, resourceEditorPath]);

  const saveAuthoringDraft = async (): Promise<boolean> => {
    if (!course || saveInFlightRef.current) return false;
    saveInFlightRef.current = true;
    setSavingStep(true);
    const result = await updateCourseAction(course.id, {
      authoringDraft,
      expectedRevision: course.draftRevision || 0,
    });
    setSavingStep(false);
    saveInFlightRef.current = false;

    if (!result.success || !result.data) {
      if (result.code === 409) setDraftConflict(safeCreatorActionError(result.code, 'Bản nháp đã thay đổi ở tab khác.'));
      setStatus('error', safeCreatorActionError(result.code, 'Không thể lưu cam kết và mapping của bản nháp.'));
      return false;
    }

    setCourse(result.data);
    lastServerDraftRef.current = { ...currentDraftFields };
    lastServerFingerprintRef.current = draftFingerprint(currentDraftFields);
    setLastServerFingerprint(lastServerFingerprintRef.current);
    setDraftConflict('');
    setLastSavedAt(new Date());
    setStatus('success', 'Đã lưu cam kết và mapping vào bản nháp.');
    return true;
  };

  const handleSaveStep1 = async () => {
    if (isContent) {
      const ok = await completeContentStep(1);
      if (ok) replaceStepInUrl(4);
      return;
    }
    const ok = await saveStep1();
    if (ok) await saveTemplateSelection();
  };

  useEffect(() => {
    if (!draftHydratedRef.current || !course || loading || publishing || draftConflict || recoveryDraft || draftLocked) return;
    if (currentDraftFingerprint === lastServerFingerprintRef.current) {
      window.localStorage.removeItem(localDraftKey);
      return;
    }

    const localDraft: LocalCourseDraft = {
      ...currentDraftFields,
      baseRevision: course.draftRevision || 0,
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(localDraftKey, JSON.stringify(localDraft));

    const serverDraft = lastServerDraftRef.current;
    const step1Dirty = !serverDraft
      || title !== serverDraft.title || categoryId !== serverDraft.categoryId || level !== serverDraft.level || language !== serverDraft.language;
    const step2Dirty = !serverDraft
      || description !== serverDraft.description || (!isContent && thumbnail !== serverDraft.thumbnail)
      || price !== serverDraft.price || pricingMode !== serverDraft.pricingMode;

    const timer = window.setTimeout(() => {
      if (currentStep === 1 && step1Dirty && title.trim().length >= 3 && categoryId.trim()) void saveStep1(true);
      if (
        currentStep === 2
        && step2Dirty
        && description.trim().length >= 10
        && (isContent || thumbnail.trim())
        && (pricingMode === 'FREE' || (Number.isFinite(Number(price)) && Number(price) > 0))
      ) void saveStep2(true);
    }, 1_500);

    return () => window.clearTimeout(timer);
  }, [course, courseId, localDraftKey, loading, publishing, draftConflict, recoveryDraft, draftLocked, currentDraftFields, currentDraftFingerprint, currentStep, title, categoryId, level, language, description, thumbnail, isContent, pricingMode, price, saveStep1, saveStep2]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== localDraftKey || !event.newValue || !course || draftLocked) return;
      try {
        const incoming = JSON.parse(event.newValue) as LocalCourseDraft;
        if (draftFingerprint(incoming) !== currentDraftFingerprint) {
          setRecoveryDraft(incoming);
          if (incoming.baseRevision !== (course.draftRevision || 0)) {
            setDraftConflict(`Một tab khác có thay đổi dựa trên revision r${incoming.baseRevision}. Bản local được giữ lại để đối chiếu với r${course.draftRevision || 0}.`);
          }
        }
      } catch { /* Ignore invalid local recovery records. */ }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [course, localDraftKey, currentDraftFingerprint, draftLocked]);

  const restoreLocalDraft = () => {
    if (!recoveryDraft || draftLocked) return;
    setTitle(recoveryDraft.title);
    setCategoryId(recoveryDraft.categoryId);
    setLevel(recoveryDraft.level);
    if (recoveryDraft.language !== undefined) setLanguage(recoveryDraft.language);
    setDescription(recoveryDraft.description);
    setThumbnail(recoveryDraft.thumbnail);
    setPrice(recoveryDraft.price);
    setPricingMode(recoveryDraft.pricingMode);
    if (recoveryDraft.outcomesText !== undefined) setOutcomesText(recoveryDraft.outcomesText);
    if (recoveryDraft.targetLearnersText !== undefined) setTargetLearnersText(recoveryDraft.targetLearnersText);
    if (recoveryDraft.prerequisitesText !== undefined) setPrerequisitesText(recoveryDraft.prerequisitesText);
    if (recoveryDraft.workload !== undefined) setWorkload(recoveryDraft.workload);
    if (recoveryDraft.guidedLearningMinutes !== undefined) setGuidedLearningMinutes(recoveryDraft.guidedLearningMinutes);
    if (recoveryDraft.optionalPracticeMinutes !== undefined) setOptionalPracticeMinutes(recoveryDraft.optionalPracticeMinutes);
    if (recoveryDraft.completionSummary !== undefined) setCompletionSummary(recoveryDraft.completionSummary);
    if (recoveryDraft.accessibilitySummary !== undefined) setAccessibilitySummary(recoveryDraft.accessibilitySummary);
    if (recoveryDraft.hasDirectSupport !== undefined) setHasDirectSupport(recoveryDraft.hasDirectSupport);
    if (recoveryDraft.expectedResponseWindowHours !== undefined) setExpectedResponseWindowHours(recoveryDraft.expectedResponseWindowHours);
    if (recoveryDraft.supportTermsSummary !== undefined) setSupportTermsSummary(recoveryDraft.supportTermsSummary);
    if (recoveryDraft.instructorRelevanceStatement !== undefined) setInstructorRelevanceStatement(recoveryDraft.instructorRelevanceStatement);
    if (recoveryDraft.requiredAssessmentKeys !== undefined) setRequiredAssessmentKeys(recoveryDraft.requiredAssessmentKeys);
    if (recoveryDraft.outcomeMappings !== undefined) setOutcomeMappings(recoveryDraft.outcomeMappings);
    setRecoveryDraft(null);
    setDraftConflict('');
  };

  const reloadLatestDraft = async () => {
    window.localStorage.removeItem(localDraftKey);
    setRecoveryDraft(null);
    setDraftConflict('');
    setLoading(true);
    await loadWizardData();
  };

  const navigateStep = useCallback(async (nextStep: WizardStep) => {
    if (nextStep === currentStep || (isContent && nextStep === 5)) return;

    const isTargetCurrentlyUnlocked = (targetStep: WizardStep) => isContent
      ? targetStep <= getHighestAccessibleContentStep(
        highestUnlockedContentStepRef.current,
        course?.status === 'PUBLISHED',
        stepCompletion,
      )
      : isStepUnlocked(targetStep);

    if (nextStep > currentStep) {
      if (isContent) {
        const targetAlreadyUnlocked = isTargetCurrentlyUnlocked(nextStep);
        const isSequentialForward = currentStep === 1 && nextStep === 4;
        if (!targetAlreadyUnlocked && !isSequentialForward) {
          setStatus('error', 'Vui lòng hoàn tất các bước lần lượt trước khi đi tiếp.');
          return;
        }
        const completed = await completeContentStep(currentStep as ContentWizardStep);
        if (!completed) return;
      } else {
        if (currentStep === 1) {
          const ok = await saveStep1();
          if (!ok) return;
          await saveTemplateSelection();
        }
        if (currentStep === 2) {
          const ok = await saveStep2();
          if (!ok) return;
        }
      }
      if (!isTargetCurrentlyUnlocked(nextStep)) {
        setStatus('error', 'Vui lòng hoàn tất các bước bắt buộc trước khi đi tiếp.');
        return;
      }
    }

    replaceStepInUrl(nextStep);
    if (nextStep === 5) await loadWizardData();
  }, [currentStep, isContent, completeContentStep, saveStep1, saveStep2, saveTemplateSelection, isStepUnlocked, course?.status, stepCompletion, setStatus, replaceStepInUrl, loadWizardData]);

  const handleNext = async () => {
    const currentIndex = stepDefinitions.findIndex((step) => step.id === currentStep);
    const target = stepDefinitions[currentIndex + 1]?.id;
    if (!target) return;
    await navigateStep(target);
  };

  const handlePrevious = async () => {
    const currentIndex = stepDefinitions.findIndex((step) => step.id === currentStep);
    const target = stepDefinitions[currentIndex - 1]?.id;
    if (!target) return;
    await navigateStep(target);
  };

  useEffect(() => {
    if (!isContent || !course || loading || !contentProgressLoaded) return;
    const highestAllowedStep = getHighestAccessibleContentStep(
      highestUnlockedContentStepRef.current,
      course.status === 'PUBLISHED',
      stepCompletion,
    );
    const targetStep = currentStep > highestAllowedStep ? highestAllowedStep : currentStep;
    if (requestedStep !== targetStep) replaceStepInUrl(targetStep);
  }, [isContent, course, loading, contentProgressLoaded, highestUnlockedContentStep, requestedStep, currentStep, stepCompletion, replaceStepInUrl]);

  // ── Upload helpers ─────────────────────────────────────────────────────────

  const uploadWithPresigned = async (
    presignedUrl: string,
    file: File,
    uploadFields?: Record<string, string>,
    onProgress?: (percent: number) => void,
  ) => new Promise<boolean>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open(uploadFields ? 'POST' : 'PUT', presignedUrl);
    if (!uploadFields) xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => resolve(false);
    if (uploadFields) {
      const formData = new FormData();
      Object.entries(uploadFields).forEach(([key, value]) => formData.append(key, value));
      formData.append('file', file);
      xhr.send(formData);
    } else {
      xhr.send(file);
    }
  });

  const handleUploadThumbnail = async (file?: File | null) => {
    if (!file || !course) return false;
    setIsUploadingThumbnail(true);
    try {
      const presigned = await requestCourseThumbnailUploadAction({ filename: file.name, mimeType: file.type || 'image/jpeg', size: file.size, courseId: course.id });
      if (!presigned.success || !presigned.data) { setStatus('error', safeCreatorActionError(presigned.code, 'Không tạo được phiên upload ảnh bìa.')); return false; }
      const uploaded = await uploadWithPresigned(presigned.data.presignedUrl, file, presigned.data.uploadMethod === 'POST_FORM' ? presigned.data.uploadFields : undefined);
      if (!uploaded) { setStatus('error', 'Upload ảnh bìa thất bại.'); return false; }
      const confirmed = await confirmLessonUploadAction(presigned.data.mediaId);
      if (!confirmed.success || !confirmed.data?.url) { setStatus('error', safeCreatorActionError(confirmed.code, 'Không xác nhận được ảnh bìa.')); return false; }
      const nextThumbnail = confirmed.data.url;
      const saved = await updateCourseAction(course.id, { thumbnail: nextThumbnail, expectedRevision: course.draftRevision || 0 });
      if (!saved.success || !saved.data) {
        if (saved.code === 409) setDraftConflict('Bản nháp đã thay đổi. Hãy đồng bộ phiên bản mới rồi thử lại.');
        setStatus('error', saved.code === 409
          ? 'Bản nháp đã thay đổi. Vùng cắt được giữ để bạn đồng bộ rồi thử lại.'
          : 'Chưa xác nhận được kết quả lưu ảnh. Vùng cắt vẫn được giữ để bạn thử lại.');
        return false;
      }
      setCourse(saved.data);
      setThumbnail(nextThumbnail);
      if (lastServerDraftRef.current) {
        lastServerDraftRef.current = { ...lastServerDraftRef.current, thumbnail: nextThumbnail };
        lastServerFingerprintRef.current = draftFingerprint(lastServerDraftRef.current);
        setLastServerFingerprint(lastServerFingerprintRef.current);
      }
      setLastSavedAt(new Date());
      setStatus('success', 'Đã lưu ảnh bìa đã chọn vào bản nháp.');
      return true;
    } catch {
      setStatus('error', 'Không thể hoàn tất upload ảnh bìa. Hãy kiểm tra kết nối rồi thử lại.');
      return false;
    } finally {
      setIsUploadingThumbnail(false);
    }
  };

  const buildNumberedChapterTitle = useCallback((chapterIndex: number, rawTitle: string): string => {
    const cleanTitle = stripChapterPrefix(rawTitle || '').trim();
    if (!cleanTitle) return `Chương ${chapterIndex}`;
    return `Chương ${chapterIndex}: ${cleanTitle}`;
  }, []);

  // ── Curriculum handlers ─────────────────────────────────────────────────────

  const handleCreateChapter = async () => {
    if (!course || !curriculum) return;
    const nextChapterIndex = curriculum.chapters.length + 1;
    const chapterTitle = buildNumberedChapterTitle(nextChapterIndex, newChapterTitle);
    const result = await createChapterAction(course.id, chapterTitle);
    if (!result.success) { setStatus('error', safeCreatorActionError(undefined, 'Không tạo được chương.')); return; }
    setNewChapterTitle('');
    await loadWizardData();
    setLastSavedAt(new Date());
    setStatus('success', 'Đã thêm chương mới.');
  };

  const handleRenameChapter = async (chapterId: string) => {
    if (!course || !curriculum) return;
    const chapterIndex = curriculum.chapters.findIndex((ch) => ch.id === chapterId) + 1;
    if (chapterIndex <= 0) { setStatus('error', 'Không tìm thấy chương cần cập nhật.'); return; }
    const finalTitle = buildNumberedChapterTitle(chapterIndex, editingChapterTitle);
    const result = await updateChapterAction(course.id, chapterId, { title: finalTitle });
    if (!result.success) { setStatus('error', safeCreatorActionError(undefined, 'Không đổi tên được chương.')); return; }
    setEditingChapterId('');
    setEditingChapterTitle('');
    await loadWizardData();
    setLastSavedAt(new Date());
    setStatus('success', 'Đã đổi tên chương.');
  };

  const handleDeleteChapter = async (chapterId: string) => {
    if (!course) return;
    const result = await deleteChapterAction(course.id, chapterId, course.draftRevision ?? 0);
    if (!result.success) { setStatus('error', safeCreatorActionError(undefined, 'Không xóa được chương.')); return; }
    setPendingDeleteChapterId('');
    await loadWizardData();
    setLastSavedAt(new Date());
    setStatus('success', 'Đã xóa chương.');
  };

  const syncCoursePriceForPaidLesson = useCallback(async (lessonPriceText: string): Promise<boolean> => {
    if (!course) return false;
    const parsed = Number(lessonPriceText);
    if (!Number.isFinite(parsed) || parsed <= 0) { setStatus('error', 'Lesson trả phí bắt buộc nhập giá hợp lệ.'); return false; }
    const courseUpdated = await updateCourseAction(course.id, { price: parsed });
    if (!courseUpdated.success || !courseUpdated.data) { setStatus('error', safeCreatorActionError(courseUpdated.code, 'Không cập nhật được giá.')); return false; }
    setCourse(courseUpdated.data);
    setPricingMode('PAID');
    setPrice(String(parsed));
    return true;
  }, [course, setStatus, setCourse, setPricingMode, setPrice]);

  const handleCreateLesson = async (chapterId: string) => {
    if (!course) return;
    const nextTitle = (newLessonByChapter[chapterId] || '').trim();
    if (nextTitle.length < 2) { setStatus('error', 'Tên bài học cần ít nhất 2 ký tự.'); return; }
    const isFree = newLessonFreeByChapter[chapterId] ?? true;
    const lessonPriceText = (newLessonPriceByChapter[chapterId] || '').trim();
    if (!isFree) { const okPrice = await syncCoursePriceForPaidLesson(lessonPriceText); if (!okPrice) return; }
    const result = await createLessonAction(course.id, chapterId, nextTitle, isFree);
    if (!result.success) { setStatus('error', safeCreatorActionError(undefined, 'Không tạo được bài học.')); return; }
    setNewLessonByChapter((prev) => ({ ...prev, [chapterId]: '' }));
    setNewLessonFreeByChapter((prev) => ({ ...prev, [chapterId]: true }));
    setNewLessonPriceByChapter((prev) => ({ ...prev, [chapterId]: '' }));
    await loadWizardData();
    setLastSavedAt(new Date());
    setStatus('success', 'Đã thêm bài học mới.');
  };

  const startLessonEdit = (chapterId: string, lesson: LessonDto) => {
    setEditingLessonId(lesson.id);
    setEditingLessonChapterId(chapterId);
    setEditingLessonTitle(lesson.title);
    setEditingLessonFree(lesson.isFree);
    const currentOfferPrice = Number(course?.draftPrice ?? course?.price ?? 0);
    setEditingLessonPrice(currentOfferPrice > 0 ? String(currentOfferPrice) : '');
  };

  const handleSaveLessonEdit = async () => {
    if (!course || !editingLessonId || !editingLessonChapterId) return;
    if (editingLessonTitle.trim().length < 2) { setStatus('error', 'Tên bài học cần ít nhất 2 ký tự.'); return; }
    if (!editingLessonFree) { const okPrice = await syncCoursePriceForPaidLesson(editingLessonPrice); if (!okPrice) return; }
    const result = await updateLessonAction(course.id, editingLessonChapterId, editingLessonId, { title: editingLessonTitle.trim(), isFree: editingLessonFree });
    if (!result.success) { setStatus('error', safeCreatorActionError(undefined, 'Không chỉnh sửa được bài học.')); return; }
    setEditingLessonId(''); setEditingLessonChapterId(''); setEditingLessonTitle(''); setEditingLessonPrice(''); setEditingLessonFree(true);
    await loadWizardData();
    setLastSavedAt(new Date());
    setStatus('success', 'Đã cập nhật bài học.');
  };

  const handleDeleteLesson = async (chapterId: string, lessonId: string) => {
    if (!course) return;
    const result = await deleteLessonAction(course.id, chapterId, lessonId);
    if (!result.success) { setStatus('error', safeCreatorActionError(undefined, 'Không xóa được bài học.')); return; }
    setPendingDeleteLessonId('');
    await loadWizardData();
    setLastSavedAt(new Date());
    setStatus('success', 'Đã xóa bài học.');
  };

  const handleUploadLessonVideo = async (payload: FlatLesson, file?: File | null) => {
    if (!file || !course) return;
    const supportedMimeByExtension: Record<string, string> = {
      mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', avi: 'video/x-msvideo',
    };
    const extension = file.name.split('.').pop()?.toLowerCase();
    const mimeType = file.type || (extension ? supportedMimeByExtension[extension] : undefined);
    if (!extension || !supportedMimeByExtension[extension] || mimeType !== supportedMimeByExtension[extension]
      || file.size < 1 || file.size > 100 * 1024 * 1024) {
      setStatus('error', 'Không hỗ trợ định dạng video này hoặc tệp vượt quá 100 MiB. Chọn MP4, WebM, MOV hoặc AVI.');
      return;
    }
    setUploadingLessonId(payload.lesson.id);
    try {
      const presigned = await requestLessonUploadAction({ filename: file.name, mimeType, size: file.size, courseId: course.id, lessonId: payload.lesson.id });
      if (!presigned.success || !presigned.data) { setStatus('error', safeCreatorActionError(presigned.code, 'Không chuẩn bị được upload. Vui lòng thử lại.')); return; }
      let bytesPersisted = false;
      for (let attempt = 1; attempt <= 3; attempt++) {
        setUploadAttemptByLesson((current) => ({ ...current, [payload.lesson.id]: attempt }));
        setUploadProgressByLesson((current) => ({ ...current, [payload.lesson.id]: 0 }));
        const uploaded = bytesPersisted || await uploadWithPresigned(
          presigned.data.presignedUrl,
          file,
          presigned.data.uploadMethod === 'POST_FORM' ? presigned.data.uploadFields : undefined,
          (percent) => setUploadProgressByLesson((current) => ({ ...current, [payload.lesson.id]: percent })),
        );
        if (!uploaded) continue;
        bytesPersisted = true;
        const confirmed = await confirmLessonUploadAction(presigned.data.mediaId);
        if (!confirmed.success || !confirmed.data?.id) continue;
        const updated = await updateLessonAction(course.id, payload.chapterId, payload.lesson.id, {
          videoUrl: null,
          mediaAssetId: confirmed.data.id,
          sourceType: 'UPLOAD',
        });
        if (!updated.success) { setStatus('error', safeCreatorActionError(undefined, 'Không cập nhật được lesson.')); return; }
        await loadWizardData();
        setLastSavedAt(new Date());
        setStatus('success', `Đã upload video cho "${payload.lesson.title}".`);
        return;
      }
      setStatus('error', 'Upload video thất bại sau 3 lần thử. Vui lòng kiểm tra kết nối rồi thử lại.');
    } catch {
      setStatus('error', 'Không thể hoàn tất upload video. Bản nháp vẫn được giữ; hãy kiểm tra kết nối rồi thử lại.');
    } finally {
      setUploadingLessonId('');
      setUploadProgressByLesson((current) => ({ ...current, [payload.lesson.id]: 0 }));
      setUploadAttemptByLesson((current) => ({ ...current, [payload.lesson.id]: 0 }));
    }
  };

  const handleMoveChapter = async (chapterIndex: number, direction: -1 | 1) => {
    if (!course || !curriculum || savingCurriculumOrder) return;
    if (!chapterOrder.isConsistent) {
      setStatus('error', 'Thông tin Skill trong giáo trình không khớp với các chương hiện có. Hãy tải lại bản nháp trước khi sắp xếp.');
      return;
    }
    const chapter = curriculum.chapters[chapterIndex];
    const group = chapter && chapterOrder.groupByChapterId.get(chapter.id);
    if (!group) return;
    const groupIndex = chapterOrder.groups.indexOf(group);
    const orderedIds = moveCourseChapterGroup(chapterOrder.groups, groupIndex, direction);
    if (!orderedIds) return;

    setSavingCurriculumOrder(true);
    try {
      const result = await updateCurriculumOrderAction(course.id, orderedIds, course.draftRevision ?? 0);
      if (!result.success) { setStatus('error', safeCreatorActionError(undefined, 'Không thể đổi thứ tự giáo trình.')); return; }
      await loadWizardData();
      setLastSavedAt(new Date());
      setStatus('success', group.sourceSkillId
        ? 'Đã di chuyển toàn bộ Skill "' + group.sourceSkillTitle + '" trong giáo trình.'
        : 'Đã cập nhật thứ tự giáo trình.');
    } catch {
      setStatus('error', 'Chưa thể lưu thứ tự giáo trình do lỗi kết nối. Bản nháp vẫn được giữ; hãy tải lại rồi thử lại.');
    } finally {
      setSavingCurriculumOrder(false);
    }
  };

  const handleMoveLesson = async (chapter: CourseCurriculumDto['chapters'][number], lessonIndex: number, direction: -1 | 1) => {
    if (!course) return;
    const target = lessonIndex + direction;
    if (target < 0 || target >= chapter.lessons.length) return;
    const orderedIds = chapter.lessons.map((lesson) => lesson.id);
    [orderedIds[lessonIndex], orderedIds[target]] = [orderedIds[target], orderedIds[lessonIndex]];
    const result = await updateLessonOrderAction(course.id, chapter.id, orderedIds);
      if (!result.success) { setStatus('error', safeCreatorActionError(undefined, 'Không thể đổi thứ tự bài học.')); return; }
    await loadWizardData();
    setLastSavedAt(new Date());
  };

  const handleAttachYoutube = async (payload: FlatLesson) => {
    if (!course) return;
    const youtubeUrl = (youtubeUrlByLesson[payload.lesson.id] || '').trim();
    if (!youtubeUrl) { setStatus('error', 'Vui lòng nhập URL YouTube.'); return; }
    setSavingLessonId(payload.lesson.id);
    const updated = await updateLessonAction(course.id, payload.chapterId, payload.lesson.id, { sourceType: 'YOUTUBE', videoUrl: youtubeUrl });
    if (!updated.success) { setSavingLessonId(''); setStatus('error', safeCreatorActionError(undefined, 'Không cập nhật được.')); return; }
    await registerYoutubeMediaAction({ title: payload.lesson.title, youtubeUrl, courseId: course.id, lessonId: payload.lesson.id });
    await loadWizardData();
    setSavingLessonId('');
    setLastSavedAt(new Date());
    setStatus('success', `Đã gắn YouTube cho "${payload.lesson.title}".`);
  };

  const handleClearLessonMedia = async (payload: FlatLesson) => {
    if (!course) return;
    setSavingLessonId(payload.lesson.id);
    const updated = await updateLessonAction(course.id, payload.chapterId, payload.lesson.id, { sourceType: 'UPLOAD', videoUrl: null, mediaAssetId: null });
    if (!updated.success) { setSavingLessonId(''); setStatus('error', safeCreatorActionError(undefined, 'Không thể bỏ media.')); return; }
    await loadWizardData();
    setSavingLessonId('');
    setLastSavedAt(new Date());
    setStatus('success', `Bài "${payload.lesson.title}" đang ở dạng chỉ có nội dung văn bản.`);
  };

  const handleSaveLessonContent = async (payload: FlatLesson) => {
    if (!course) return;
    const rawContent = contentByLesson[payload.lesson.id] ?? payload.lesson.content ?? '';
    const nextContent = rawContent.trim();
    if (isContent && course.authoringDraft?.creatorContentFormat === 'ARTICLE') {
      if (!nextContent) { setStatus('error', 'Bài đọc cần có nội dung trước khi lưu.'); return; }
      const document: CreatorContentDocument = {
        title: course.title,
        description: course.description?.trim() || `Bài học ${course.title}`,
        priceVnd: Number(course.draftPrice ?? course.price),
        attachments: course.authoringDraft?.creatorContentDocument?.attachments ?? contentAttachments,
        lesson: {
          stableLessonKey: `lesson:${payload.lesson.id}`,
          title: payload.lesson.title,
          format: 'ARTICLE',
          source: { kind: 'TEXT', body: nextContent },
        },
        practice: course.authoringDraft?.creatorContentDocument?.practice ?? [],
      };
      setSavingLessonId(payload.lesson.id);
      const saved = await updateCourseAction(course.id, {
        authoringDraft: { ...authoringDraft, creatorContentDocument: document },
        expectedRevision: course.draftRevision ?? 0,
      });
      setSavingLessonId('');
      if (!saved.success || !saved.data) {
        if (saved.code === 409) setDraftConflict('Bản nháp đã thay đổi. Hãy đồng bộ phiên bản mới rồi thử lại.');
        setStatus('error', saved.code === 409
          ? 'Bản nháp đã thay đổi. Hãy đồng bộ rồi thử lưu nội dung lại.'
          : 'Chưa lưu được nội dung. Bản nháp vẫn được giữ để thử lại.');
        return;
      }
      setCourse(saved.data);
      setArticleSource('TEXT');
      setLastSavedAt(new Date());
      setStatus('success', `Đã lưu bài đọc cho "${payload.lesson.title}".`);
      return;
    }
    setSavingLessonId(payload.lesson.id);
    const updated = await updateLessonAction(course.id, payload.chapterId, payload.lesson.id, { content: nextContent.length > 0 ? nextContent : null });
    setSavingLessonId('');
    if (!updated.success) { setStatus('error', safeCreatorActionError(undefined, 'Không lưu được mô tả.')); return; }
    await loadWizardData();
    setLastSavedAt(new Date());
    setStatus('success', `Đã lưu mô tả cho "${payload.lesson.title}".`);
  };

  const handleUploadContentPdf = async (payload: FlatLesson, file?: File | null) => {
    if (!file || !course) return;
    if (!file.name.toLowerCase().endsWith('.pdf') || (file.type && file.type !== 'application/pdf') || file.size > 100 * 1024 * 1024) {
      setStatus('error', 'Chọn tệp PDF hợp lệ, dung lượng tối đa 100 MiB.');
      return;
    }
    setUploadingLessonId(payload.lesson.id);
    try {
      const presigned = await requestMediaUploadAction({
        filename: file.name, mimeType: 'application/pdf', size: file.size,
        type: 'DOCUMENT', courseId: course.id,
      });
      if (!presigned.success || !presigned.data) { setStatus('error', safeCreatorActionError(presigned.code, 'Không tạo được phiên tải PDF.')); return; }
      const uploaded = await uploadWithPresigned(presigned.data.presignedUrl, file,
        presigned.data.uploadMethod === 'POST_FORM' ? presigned.data.uploadFields : undefined);
      if (!uploaded) { setStatus('error', 'Tải PDF thất bại. Bản nháp hiện tại vẫn được giữ.'); return; }
      const confirmed = await confirmMediaUploadAction(presigned.data.mediaId);
      if (!confirmed.success || !confirmed.data?.id) { setStatus('error', safeCreatorActionError(confirmed.code, 'Không xác nhận được tệp PDF.')); return; }
      const document: CreatorContentDocument = {
        title: course.title,
        description: course.description?.trim() || `Bài học ${course.title}`,
        priceVnd: Number(course.draftPrice ?? course.price),
        attachments: course.authoringDraft?.creatorContentDocument?.attachments ?? contentAttachments,
        lesson: {
          stableLessonKey: `lesson:${payload.lesson.id}`,
          title: payload.lesson.title,
          format: 'ARTICLE',
          source: { kind: 'PDF', mediaAssetId: confirmed.data.id, filename: file.name },
        },
        practice: course.authoringDraft?.creatorContentDocument?.practice ?? [],
      };
      const saved = await updateCourseAction(course.id, {
        authoringDraft: { ...authoringDraft, creatorContentDocument: document },
        expectedRevision: course.draftRevision ?? 0,
      });
      if (!saved.success || !saved.data) {
        if (saved.code === 409) setDraftConflict('Bản nháp đã thay đổi. Hãy đồng bộ phiên bản mới rồi thử lại.');
        setStatus('error', saved.code === 409
          ? 'Bản nháp đã thay đổi. PDF vẫn được giữ để bạn đồng bộ rồi gắn lại.'
          : 'PDF đã tải lên nhưng chưa gắn vào bản nháp. Nội dung đang nhập được giữ để thử lại.');
        return;
      }
      setCourse(saved.data);
      setArticleSource('PDF');
      setLastSavedAt(new Date());
      setStatus('success', `Đã gắn PDF "${file.name}" làm bài đọc chính.`);
    } catch {
      setStatus('error', 'Không thể hoàn tất tải PDF. Bản nháp hiện tại vẫn được giữ.');
    } finally {
      setUploadingLessonId('');
    }
  };

  const buildContentDocumentWithPractice = (practice: CreatorContentPractice[]): CreatorContentDocument | null => {
    if (!course || !flatLessons[0] || course.authoringDraft?.creatorContentFormat === undefined) return null;
    const primary = flatLessons[0].lesson;
    const savedLesson = course.authoringDraft?.creatorContentDocument?.lesson;
    let lesson: CreatorContentDocument['lesson'];
    if (course.authoringDraft.creatorContentFormat === 'VIDEO') {
      if (primary.mediaAssetId) {
        lesson = { stableLessonKey: `lesson:${primary.id}`, title: primary.title, format: 'VIDEO', source: { kind: 'MEDIA', mediaAssetId: primary.mediaAssetId } };
      } else if (primary.sourceType === 'YOUTUBE' && primary.videoUrl) {
        lesson = { stableLessonKey: `lesson:${primary.id}`, title: primary.title, format: 'VIDEO', source: { kind: 'YOUTUBE', url: primary.videoUrl } };
      } else {
        setStatus('error', 'Hãy tải video hoặc gắn YouTube trước khi lưu thực hành.');
        return null;
      }
    } else if (articleSource === 'PDF' && savedLesson?.format === 'ARTICLE' && savedLesson.source.kind === 'PDF') {
      lesson = { ...savedLesson, stableLessonKey: `lesson:${primary.id}`, title: primary.title };
    } else {
      const body = (contentByLesson[primary.id] ?? primary.content ?? '').trim();
      if (!body) {
        setStatus('error', 'Hãy lưu bài đọc hoặc tải PDF trước khi lưu thực hành.');
        return null;
      }
      lesson = { stableLessonKey: `lesson:${primary.id}`, title: primary.title, format: 'ARTICLE', source: { kind: 'TEXT', body } };
    }
    return {
      title: course.title,
      description: course.description?.trim() || `Bài học ${course.title}`,
      priceVnd: Number(course.draftPrice ?? course.price),
      lesson,
      attachments: course.authoringDraft?.creatorContentDocument?.attachments ?? contentAttachments,
      practice: practice.map((item, index) => ({ ...item, order: index })),
    };
  };

  const saveContentAttachments = async (attachments: CreatorContentDocument['attachments']) => {
    if (!course) return false;
    const document = buildContentDocumentWithPractice(course.authoringDraft?.creatorContentDocument?.practice ?? []);
    if (!document) return false;
    const nextDocument = { ...document, attachments };
    setSavingAttachments(true);
    try {
      const saved = await updateCourseAction(course.id, {
        authoringDraft: { ...authoringDraft, creatorContentDocument: nextDocument },
        expectedRevision: course.draftRevision ?? 0,
      });
      if (!saved.success || !saved.data) {
        if (saved.code === 409) setDraftConflict(safeCreatorActionError(saved.code, 'Bản nháp đã thay đổi ở tab khác.'));
        setStatus('error', 'Chưa lưu được danh sách tài liệu. Bản nháp vẫn được giữ; hãy tải lại rồi thử lại.');
        return false;
      }
      setCourse(saved.data);
      setContentAttachments(nextDocument.attachments);
      setLastSavedAt(new Date());
      return true;
    } catch {
      setStatus('error', 'Chưa lưu được danh sách tài liệu. Bản nháp vẫn được giữ; hãy thử lại.');
      return false;
    } finally {
      setSavingAttachments(false);
    }
  };

  const handleUploadContentAttachment = async (file?: File | null) => {
    if (!file || !course) return;
    if (!file.name.toLowerCase().endsWith('.pdf') || (file.type && file.type !== 'application/pdf') || file.size > 100 * 1024 * 1024) {
      setStatus('error', 'Chọn tệp PDF hợp lệ, dung lượng tối đa 100 MiB.');
      return;
    }
    if (contentAttachments.length >= 10) {
      setStatus('error', 'Content có thể đính kèm tối đa 10 tệp PDF.');
      return;
    }
    setUploadingLessonId('content-attachment');
    try {
      const presigned = await requestMediaUploadAction({
        filename: file.name, mimeType: 'application/pdf', size: file.size, type: 'DOCUMENT', courseId: course.id,
      });
      if (!presigned.success || !presigned.data) { setStatus('error', 'Không thể chuẩn bị tệp PDF. Vui lòng thử lại.'); return; }
      const uploaded = await uploadWithPresigned(presigned.data.presignedUrl, file,
        presigned.data.uploadMethod === 'POST_FORM' ? presigned.data.uploadFields : undefined);
      if (!uploaded) { setStatus('error', 'Tải PDF thất bại. Bản nháp hiện tại vẫn được giữ.'); return; }
      const confirmed = await confirmMediaUploadAction(presigned.data.mediaId);
      if (!confirmed.success || !confirmed.data?.id) { setStatus('error', 'Không xác nhận được tệp PDF. Vui lòng thử lại.'); return; }
      const attachment = { title: file.name.replace(/\.pdf$/iu, '').slice(0, 200) || 'Tài liệu PDF', filename: file.name, mediaAssetId: confirmed.data.id };
      const nextAttachments = [...contentAttachments, attachment];
      if (!await saveContentAttachments(nextAttachments)) return;
      setStatus('success', `Đã lưu PDF "${file.name}" vào bản nháp. Xuất bản lại lộ trình để học viên xem tài liệu mới.`);
    } catch {
      setStatus('error', 'Không thể hoàn tất tải PDF. Bản nháp hiện tại vẫn được giữ.');
    } finally {
      setUploadingLessonId('');
    }
  };

  const handleRemoveContentAttachment = async (mediaAssetId: string) => {
    const nextAttachments = contentAttachments.filter((attachment) => attachment.mediaAssetId !== mediaAssetId);
    if (await saveContentAttachments(nextAttachments)) setStatus('success', 'Đã gỡ PDF khỏi bản nháp Content.');
  };

  const savePracticeDrafts = async () => {
    if (!course) return;
    if (practiceDrafts.some((item) => item.title.trim().length < 3 || item.prompt.trim().length < 5 || item.successCriteria.some((criterion) => criterion.trim().length < 3))
      || practiceDrafts.some((item) => item.successCriteria.length === 0)) {
      setStatus('error', 'Mỗi bài thực hành cần tiêu đề, đề bài và ít nhất một tiêu chí tham khảo.');
      return;
    }
    const document = buildContentDocumentWithPractice(practiceDrafts);
    if (!document) return;
    setSavingStep(true);
    const saved = await updateCourseAction(course.id, {
      authoringDraft: { ...authoringDraft, creatorContentDocument: document },
      expectedRevision: course.draftRevision ?? 0,
    });
    setSavingStep(false);
    if (!saved.success || !saved.data) {
      if (saved.code === 409) setDraftConflict(safeCreatorActionError(saved.code, 'Bản nháp đã thay đổi ở tab khác.'));
      setStatus('error', safeCreatorActionError(saved.code, 'Chưa lưu được thực hành. Nội dung đang nhập vẫn được giữ.'));
      return;
    }
    setCourse(saved.data);
    setPracticeDrafts(document.practice);
    setLastSavedAt(new Date());
    setStatus('success', 'Đã lưu thực hành cùng bản nháp Content. Xuất bản lộ trình để học viên nhận bài.');
  };

  const uploadPracticeMaterial = async (practiceIndex: number, file?: File | null) => {
    if (!file || !course) return;
    const extension = file.name.split('.').pop()?.toLowerCase();
    const supportedMimeByExtension: Record<string, string> = {
      pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };
    const mimeType = file.type || (extension ? supportedMimeByExtension[extension] : undefined);
    if (!extension || !supportedMimeByExtension[extension] || mimeType !== supportedMimeByExtension[extension] || file.size > 100 * 1024 * 1024) {
      setStatus('error', 'Tài liệu thực hành cần là PDF, DOC hoặc DOCX và không quá 100 MiB.');
      return;
    }
    const busyKey = `practice-${practiceIndex}`;
    setUploadingLessonId(busyKey);
    try {
      const presigned = await requestMediaUploadAction({ filename: file.name, mimeType, size: file.size, type: 'DOCUMENT', courseId: course.id });
      if (!presigned.success || !presigned.data) { setStatus('error', safeCreatorActionError(presigned.code, 'Không tạo được phiên tải tài liệu.')); return; }
      const uploaded = await uploadWithPresigned(presigned.data.presignedUrl, file, presigned.data.uploadMethod === 'POST_FORM' ? presigned.data.uploadFields : undefined);
      if (!uploaded) { setStatus('error', 'Tải tài liệu thực hành thất bại.'); return; }
      const confirmed = await confirmMediaUploadAction(presigned.data.mediaId);
      if (!confirmed.success || !confirmed.data?.id) { setStatus('error', safeCreatorActionError(confirmed.code, 'Không xác nhận được tài liệu thực hành.')); return; }
      setPracticeDrafts((items) => items.map((item, index) => index === practiceIndex
        ? { ...item, starterMaterials: [...item.starterMaterials, { title: file.name, mediaAssetId: confirmed.data!.id }] }
        : item));
      setStatus('success', `Đã tải "${file.name}". Lưu thực hành để gắn tài liệu vào Content.`);
    } catch {
      setStatus('error', 'Không thể tải tài liệu thực hành.');
    } finally {
      setUploadingLessonId('');
    }
  };

  const saveContentDraft = async (): Promise<boolean> => {
    if (!course || saveInFlightRef.current || draftLocked || uploadingLessonId || savingLessonId || savingAttachments) return false;
    if (practiceDrafts.some((item) => item.title.trim().length < 3 || item.prompt.trim().length < 5
      || !item.successCriteria.length || item.successCriteria.some((criterion) => criterion.trim().length < 3))) {
      setStatus('error', 'Mỗi bài thực hành cần tiêu đề, đề bài và ít nhất một tiêu chí tham khảo.');
      return false;
    }
    const primary = flatLessons[0]?.lesson;
    if (primary && (youtubeUrlByLesson[primary.id] ?? primary.videoUrl ?? '').trim() !== (primary.videoUrl ?? '').trim()) {
      setStatus('error', 'Hãy bấm Lưu YouTube để gắn đường dẫn video trước khi lưu bản nháp.');
      return false;
    }
    const hasSource = primary && (primary.mediaAssetId || primary.videoUrl
      || (articleSource === 'PDF' && creatorContentDocument?.lesson.format === 'ARTICLE' && creatorContentDocument.lesson.source.kind === 'PDF')
      || (contentByLesson[primary.id] ?? primary.content ?? '').trim());
    const document = hasSource || practiceDrafts.length ? buildContentDocumentWithPractice(practiceDrafts) : null;
    if ((hasSource || practiceDrafts.length) && !document) return false;
    saveInFlightRef.current = true;
    setSavingStep(true);
    try {
      const result = await updateCourseAction(course.id, {
        description: description.trim(),
        authoringDraft: { ...authoringDraft, ...(document ? { creatorContentDocument: document } : {}) },
        expectedRevision: course.draftRevision ?? 0,
      });
      if (!result.success || !result.data) {
        if (result.code === 409) setDraftConflict(safeCreatorActionError(result.code, 'Bản nháp đã thay đổi ở tab khác.'));
        setStatus('error', safeCreatorActionError(result.code, 'Chưa lưu được bản nháp. Nội dung đang nhập vẫn được giữ.'));
        return false;
      }
      setCourse(result.data);
      if (document) setPracticeDrafts(document.practice);
      const previousDraft = lastServerDraftRef.current;
      if (previousDraft) {
        const savedDraft = {
          ...currentDraftFields,
          title: previousDraft.title,
          categoryId: previousDraft.categoryId,
          level: previousDraft.level,
          thumbnail: previousDraft.thumbnail,
          price: previousDraft.price,
          pricingMode: previousDraft.pricingMode,
          description: description.trim(),
        };
        lastServerDraftRef.current = savedDraft;
        lastServerFingerprintRef.current = draftFingerprint(savedDraft);
        setLastServerFingerprint(lastServerFingerprintRef.current);
        if (lastServerFingerprintRef.current === currentDraftFingerprint) window.localStorage.removeItem(localDraftKey);
      }
      setPublishPreflight(null);
      setLastSavedAt(new Date());
      setStatus('success', 'Đã lưu Content vào thư viện riêng. Xuất bản lại lộ trình để cập nhật tài liệu cho học viên.');
      return true;
    } catch {
      setStatus('error', 'Chưa xác nhận được kết quả lưu. Hãy tải lại trạng thái trước khi thử lại.');
      return false;
    } finally {
      saveInFlightRef.current = false;
      setSavingStep(false);
    }
  };

  const handleCheckPublisherReadiness = async (): Promise<CoursePublishPreflightDto | null> => {
    if (!course) return null;
    const step2Saved = isContent ? await saveContentDraft() : await saveStep2();
    if (!step2Saved) return null;
    setCheckingPublishReadiness(true);
    try {
      const result = await getCoursePublishPreflightAction(course.id, publishInput);
      if (!result.success || !result.data) {
        setPublishPreflight(null);
        setStatus('error', safeCreatorActionError(result.code, 'Không thể kiểm tra readiness với Publisher.'));
        return null;
      }
      setPublishPreflight({ fingerprint: publishInputFingerprint, data: result.data });
      if (!result.data.ready) {
        setStatus('error', 'Nội dung chưa đủ điều kiện xuất bản. Hãy kiểm tra lại các mục bắt buộc trong biểu mẫu.');
        return null;
      }
      setStatus('success', 'Publisher xác nhận nội dung đã sẵn sàng; bước kiểm tra này chưa xuất bản.');
      return result.data;
    } catch {
      setPublishPreflight(null);
      setStatus('error', 'Chưa thể kiểm tra điều kiện xuất bản. Hãy thử lại sau.');
      return null;
    } finally {
      setCheckingPublishReadiness(false);
    }
  };

  const handleSubmitForReview = async (): Promise<boolean> => {
    if (isContent) {
      setStatus('error', 'Content được lưu trong thư viện riêng. Hãy thêm Content vào lộ trình và xuất bản lộ trình.');
      return false;
    }
    if (directCreatorPublication) {
      if (!course) return false;
      const readiness = !isContent && currentPublishPreflight?.ready && currentPublishPreflight.sourceFingerprint
        ? currentPublishPreflight
        : await handleCheckPublisherReadiness();
      if (!readiness?.ready || !readiness.sourceFingerprint) return false;

      setPublishing(true);
      try {
        const result = await publishCourseAction(course.id, {
          ...publishInput,
          expectedSourceFingerprint: readiness.sourceFingerprint,
          expectedDraftRevision: readiness.draftRevision,
        });
        if (!result.success) {
          setStatus('error', safeCreatorActionError(undefined, 'Không thể xuất bản nội dung Creator.'));
          await loadWizardData();
          return false;
        }
        if (isContent) {
          toast('success', 'Đã xuất bản Content', course.title);
          router.replace(resourceListPath);
          return true;
        }
        setStatus('success', `Đã xuất bản ${isSkill ? 'Skill' : 'khóa học'} thành công.`);
        const publishedSlug = result.data?.slug || course.slug;
        router.push(`/courses/${encodeURIComponent(publishedSlug)}`);
        return true;
      } catch {
        await loadWizardData();
        setStatus('error', 'Kết quả xuất bản chưa xác nhận. Hãy tải lại trạng thái trước khi thử lại.');
        return false;
      } finally {
        setPublishing(false);
      }
    }

    if (!course || (workflowUnavailable && !pendingSubmissionAttempt)) return false;
    let attempt = pendingSubmissionAttempt;
    if (!attempt) {
      if (draftLocked) return false;
      const readiness = await handleCheckPublisherReadiness();
      if (!readiness?.ready || !readiness.sourceFingerprint) return false;
      attempt = {
        commandId: crypto.randomUUID(),
        expectedRevision: readiness.draftRevision ?? course.draftRevision ?? 0,
        expectedSourceFingerprint: readiness.sourceFingerprint,
        publishInput,
      };
      window.localStorage.setItem(submissionAttemptKey, JSON.stringify(attempt));
      setPendingSubmissionAttempt(attempt);
    }
    setPublishing(true);
    try {
      const result = await submitCourseForReviewAction(course.id, attempt);
      if (!result.success) {
        if (result.code >= 400 && result.code < 500) {
          window.localStorage.removeItem(submissionAttemptKey);
          setPendingSubmissionAttempt(null);
        }
        setStatus('error', safeCreatorActionError(result.code, `Không thể gửi duyệt ${resourceLabel}.`));
        await loadWizardData();
        return false;
      }
      window.localStorage.removeItem(submissionAttemptKey);
      setPendingSubmissionAttempt(null);
      await loadWizardData();
      setLastSavedAt(new Date());
      setStatus('success', `Đã gửi duyệt ${resourceLabel} thành công cho Ban biên tập (Admin).`);
      return true;
    } catch {
      setStatus('error', 'Submission outcome is unconfirmed. Retry the same command to avoid creating a new submission.');
      await loadWizardData();
      return false;
    } finally {
      setPublishing(false);
    }
  };

  // ── Category/Cert handlers ──────────────────────────────────────────────────

  const handleCategoryCreated = (category: CourseCategoryDto) => {
    setCategories((prev) => [...prev, category]);
    setCategoryId(category.id);
  };




  if (loading) {
    return <div className="p-8 text-center text-muted-foreground"><Loader2 className="mx-auto size-8 animate-spin" /></div>;
  }

  if (!course || !curriculum) {
    return <div className="p-8 text-muted-foreground">Không tìm thấy {resourceLabel}.</div>;
  }

  if (isContent) {
    const highestAllowedStep = getHighestAccessibleContentStep(
      highestUnlockedContentStep,
      course.status === 'PUBLISHED',
      stepCompletion,
    );
    if ((!contentProgressLoaded && course.status !== 'PUBLISHED') || currentStep > highestAllowedStep) {
      return <div className="p-8 text-center text-muted-foreground"><Loader2 className="mx-auto size-8 animate-spin" /></div>;
    }
  }

  return (
    <div className="min-h-screen">
      {/* ── Header ── */}
      <div className="sticky top-0 z-10 border-b border-white/60 bg-white/80 backdrop-blur-md shadow-xs">
        <div className="mx-auto max-w-6xl px-4 py-4 sm:px-8">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link href={resourceListPath} className="flex items-center text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground">
                <ArrowLeft className="mr-1.5 size-4" /> {isSkill ? 'Danh sách Skills' : 'Quay lại'}
              </Link>
              <div className="h-5 w-px bg-slate-200" />
              <h1 className="text-xl font-bold tracking-tight">{course.title || `${resourceTitle} mới`}</h1>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${course.status === 'PUBLISHED' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                {isContent ? CONTENT_STATUS_LABELS[course.status as keyof typeof CONTENT_STATUS_LABELS] ?? CONTENT_STATUS_LABELS.DRAFT : course.status || 'DRAFT'}
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              {savingStep ? (
                <span className="flex items-center gap-1.5 text-amber-600"><Loader2 className="size-3.5 animate-spin" /> Đang lưu...</span>
              ) : lastSavedAt ? (
                <span className="flex items-center gap-1.5"><CheckCircle2 className="size-3.5 text-emerald-500" /> Lưu lúc {formatSavedAt(lastSavedAt)}</span>
              ) : (
                <span className="flex items-center gap-1.5"><AlertCircle className="size-3.5 text-slate-400" /> Chưa lưu</span>
              )}
            </div>
          </div>

          {/* Step tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {stepDefinitions.map((stepDef, stepIndex) => {
              const visibleStepNumber = stepIndex + 1;
              const isComplete =
                (stepDef.id === 1 && stepCompletion.step1) ||
                (stepDef.id === 2 && stepCompletion.step2) ||
                (stepDef.id === 3 && stepCompletion.step3) ||
                (stepDef.id === 4 && stepCompletion.step4) ||
                (stepDef.id === 5 && stepCompletion.step5);
              const isActive = currentStep === stepDef.id;
              const isUnlocked = isStepUnlocked(stepDef.id);
              const stepDone = isWizardStepDisplayedAsComplete({
                stepId: stepDef.id,
                currentStep,
                isComplete,
                isUnlocked,
              });

              return (
                <button
                  key={stepDef.id}
                  aria-label={`Bước ${visibleStepNumber}: ${stepDef.title}`}
                  aria-current={isActive ? 'step' : undefined}
                  onClick={() => { if (isUnlocked) void navigateStep(stepDef.id); }}
                  disabled={!isUnlocked}
                  className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-primary text-white shadow-xs'
                      : isUnlocked
                      ? 'bg-white/70 text-slate-700 border border-white/80 hover:border-primary/40 hover:bg-primary/5'
                      : 'bg-slate-100/60 text-slate-400 cursor-not-allowed border border-transparent'
                  }`}
                >
                  <span className={`flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                    isActive ? 'bg-white/20 text-white' : stepDone ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-500'
                  }`}>
                    {stepDone && !isActive ? <Check className="size-3" /> : visibleStepNumber}
                  </span>
                  <span className="hidden sm:inline">{stepDef.title}</span>
                </button>
              );
            })}
          </div>

          {/* Progress bar */}
          <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-200/80">
            <div className="h-1.5 rounded-full bg-primary transition-all duration-500" style={{ width: `${stepProgressPercent}%` }} />
          </div>
        </div>
      </div>

      {/* ── Content ── */}
      <div className="mx-auto max-w-6xl px-8 py-6">
        {statusMessage && (
          <div className="mb-4"><StatusMessage type={statusType} message={statusMessage} /></div>
        )}

        {(draftConflict || recoveryDraft) && (
          <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950" role="alert">
            <p className="font-bold">
              {draftConflict || 'Tìm thấy thay đổi chưa lưu từ lần làm việc trước hoặc một tab khác.'}
            </p>
            <p className="mt-1 text-amber-800">
              {draftLocked
                ? 'Bản local được giữ trên thiết bị. Sau khi rút bản gửi hoặc được yêu cầu sửa, tải lại trạng thái để khôi phục.'
                : 'Hệ thống không tự ghi đè. Chọn khôi phục bản local hoặc tải lại revision mới nhất từ server.'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {recoveryDraft && (
                <Button size="sm" onClick={restoreLocalDraft} disabled={draftLocked}>Khôi phục bản local</Button>
              )}
              <Button size="sm" variant="outline" onClick={() => void reloadLatestDraft()}>Tải bản server mới nhất</Button>
            </div>
          </div>
        )}

      {workflowUnavailable && !directCreatorPublication && (
        <div role="alert" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          Không tải được trạng thái duyệt. Nội dung chỉnh sửa đang khóa để tránh thay đổi bản gửi; hãy tải lại trạng thái workflow.
          <Button size="sm" variant="outline" className="ml-3" onClick={() => void loadWizardData()}>Thử tải lại</Button>
        </div>
      )}
      {pendingSubmissionAttempt && !directCreatorPublication && (
        <div role="status" className="mb-4 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm text-foreground">
          Kết quả gửi duyệt chưa được xác nhận. Nội dung đang khóa; gửi lại sẽ dùng cùng mã lệnh và dữ liệu.
          <Button size="sm" variant="outline" className="ml-3" disabled={publishing} onClick={() => void handleSubmitForReview()}>
            {publishing && <Loader2 className="mr-2 size-4 animate-spin" />}Thử gửi lại
          </Button>
        </div>
      )}

        {/* ── STEP 1: Basic ── */}
        <fieldset disabled={draftLocked || (isContent && (savingStep || publishing || checkingPublishReadiness))} className="contents">
        {currentStep === 1 && (
          <div className="space-y-6">
            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader className="border-b border-white/50 pb-4">
                <CardTitle className="flex items-center gap-2 text-base font-bold text-foreground">
                  <BookOpen className="size-5 text-primary" />
                  Thông tin cơ bản
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground">Tiêu đề, danh mục, trình độ và ngôn ngữ là bắt buộc để tiếp tục.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-5">
                <div>
                  <label htmlFor="course-title" className="mb-1.5 block text-sm font-semibold text-foreground">{isContent ? 'Tên Content' : isSkill ? 'Tên Skill' : 'Tiêu đề khóa học'}</label>
                  <Input id="course-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={isContent ? 'Ví dụ: Thiết kế retry an toàn cho API' : 'VD: React.js Thực chiến Doanh nghiệp'} className="h-12 rounded-xl text-base bg-background/80" />
                </div>
                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-sm font-semibold text-foreground">
                      <label htmlFor="course-category">Danh mục</label>
                      <button onClick={() => setShowCategoryModal(true)} className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                        <Plus className="size-3" /> Tạo mới
                      </button>
                    </div>
                    <SoftSelect
                      key={draftLocked ? 'locked' : 'editable'}
                      id="course-category"
                      value={categoryId}
                      onValueChange={setCategoryId}
                      disabled={draftLocked}
                      options={[
                        { value: '', label: 'Chọn danh mục' },
                        ...categories.map((cat) => ({ value: cat.id, label: cat.name })),
                      ]}
                    />
                  </div>
                  <div>
                    <label htmlFor="course-level" className="mb-1.5 block text-sm font-semibold text-foreground">Trình độ</label>
                    <SoftSelect
                      key={draftLocked ? 'locked' : 'editable'}
                      id="course-level"
                      value={level}
                      onValueChange={(value) => setLevel(value as LevelValue)}
                      disabled={draftLocked}
                      options={[
                        { value: 'BEGINNER', label: 'Người mới bắt đầu' },
                        { value: 'INTERMEDIATE', label: 'Trung cấp' },
                        { value: 'ADVANCED', label: 'Nâng cao' },
                      ]}
                    />
                  </div>
                  <div>
                    <label htmlFor="course-language" className="mb-1.5 block text-sm font-semibold text-foreground">Ngôn ngữ</label>
                    <SoftSelect
                      key={draftLocked ? 'locked' : 'editable'}
                      id="course-language"
                      value={language}
                      onValueChange={setLanguage}
                      disabled={draftLocked}
                      options={[
                        { value: 'vi', label: 'Tiếng Việt' },
                        { value: 'en', label: 'English' },
                        { value: 'ja', label: 'Japanese' },
                      ]}
                    />
                  </div>
                </div>
                <div className="flex justify-end pt-2">
                  <Button onClick={() => void handleSaveStep1()} disabled={savingStep || savingTemplates} className="rounded-xl font-bold gap-2 shadow-xs">
                    {savingStep ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                    Lưu thông tin cơ bản
                  </Button>
                </div>
              </CardContent>
            </Card>
            {/* Navigation */}
            <div className="flex justify-end">
              {isContent ? <Button asChild><Link href={resourceListPath}>Về thư viện</Link></Button> : (
                <Button onClick={() => void handleNext()} className="rounded-xl font-bold gap-2 shadow-xs px-8">
                  Tiếp tục <ChevronRight className="size-4" />
                </Button>
              )}
            </div>
          </div>
        )}

        {/* ── STEP 2: Details ── */}
        {!isContent && currentStep === 2 && (
          <div className="space-y-6">
            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader className="border-b border-white/50 pb-4">
                <CardTitle className="flex items-center gap-2 text-base font-bold text-foreground">
                  <Eye className="size-5 text-primary" />
                  Chi tiết {resourceLabel}
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  {isContent ? 'Mô tả giúp bạn nhận ra bài học khi chọn từ thư viện.' : 'Mô tả, ảnh bìa và định giá là bắt buộc để có thể xuất bản.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5 pt-5">
                <div>
                  <label htmlFor="course-description" className="mb-1.5 block text-sm font-semibold text-foreground">Mô tả {resourceLabel}</label>
                  <textarea id="course-description" className="min-h-32 w-full rounded-xl border border-input bg-background/80 p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={`Nhập mô tả chi tiết về ${resourceLabel}...`} />
                </div>

                {!isContent && <div>
                  <label className="mb-1.5 block text-sm font-semibold text-foreground">Ảnh bìa</label>
                  <div className="flex aspect-video max-w-sm items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300/80 bg-white/50">
                    {thumbnail ? (
                      <Image src={thumbnail} alt="thumbnail" width={640} height={360} unoptimized className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex flex-col items-center text-sm font-semibold text-slate-500">
                        <ImageIcon className="mb-2 size-10 text-slate-300" />
                        Chưa có ảnh bìa
                      </div>
                    )}
                  </div>
                  <div className="mt-3">
                    <CreatorThumbnailPicker disabled={isUploadingThumbnail || savingStep || Boolean(draftConflict || draftLocked)} onConfirm={handleUploadThumbnail} />
                  </div>
                  <div className="mt-3 max-w-xl space-y-1.5">
                    <label htmlFor="course-thumbnail-url" className="text-sm font-semibold text-foreground">URL ảnh bìa</label>
                    <Input
                      id="course-thumbnail-url"
                      value={thumbnail}
                      onChange={(event) => setThumbnail(event.target.value)}
                      placeholder="https://example.com/anh-bia.jpg"
                      inputMode="url"
                      className="h-11 rounded-xl bg-background/80"
                    />
                    <p className="text-xs text-muted-foreground">Nhập URL ảnh đầy đủ hoặc tải ảnh lên từ khu vực phía trên.</p>
                  </div>
                </div>}

                {!isContent && <div>
                  <label className="mb-1.5 block text-sm font-semibold text-foreground">Định giá</label>
                  <div className="flex gap-3 mb-3">
                    <Button type="button" variant={pricingMode === 'FREE' ? 'default' : 'outline'} onClick={() => { setPricingMode('FREE'); setPrice('0'); }} className="rounded-xl font-semibold gap-1.5">
                      Miễn phí
                    </Button>
                    <Button type="button" variant={pricingMode === 'PAID' ? 'default' : 'outline'} onClick={() => setPricingMode('PAID')} className="rounded-xl font-semibold gap-1.5">
                      Trả phí
                    </Button>
                  </div>
                  <Input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} disabled={pricingMode === 'FREE'}
                    placeholder="Giá (VND)" className="max-w-xs rounded-xl h-12 text-base bg-background/80" />
                  <p className="mt-2 max-w-2xl text-xs text-muted-foreground">
                    Giá mới áp dụng sau khi xuất bản. Các đơn đã tạo giữ nguyên giá đã ghi nhận.
                  </p>
                </div>}
                <div className="flex justify-end pt-2">
                  <Button onClick={() => void saveStep2()} disabled={savingStep || isUploadingThumbnail} className="rounded-xl font-bold gap-2 shadow-xs">
                    {savingStep ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                    Lưu chi tiết
                  </Button>
                </div>
              </CardContent>
            </Card>


            <div className="flex justify-between">
              <Button variant="outline" onClick={() => void handlePrevious()} className="rounded-xl font-bold gap-2">
                <ArrowLeft className="size-4" /> Quay lại
              </Button>
              <Button onClick={() => void handleNext()} className="rounded-xl font-bold gap-2 shadow-md px-8">
                Tiếp tục <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        )}

        {/* ── STEP 3: Curriculum ── */}
        {currentStep === 3 && (
          <div className="space-y-6">
            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader className="border-b border-white/50 pb-4">
                <CardTitle className="flex items-center gap-2 text-base font-bold text-foreground">
                  <BookOpen className="size-5 text-primary" />
                  {isContent ? 'Bài học chính' : course?.creatorResourceKind === 'SKILL' ? 'Soạn nội dung Skill' : 'Xây dựng giáo trình'}
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  {isContent
                    ? 'Content có một bài học chính. Bạn có thể bổ sung bài thực hành tùy chọn bên dưới.'
                    : course?.creatorResourceKind === 'SKILL'
                    ? 'Tạo các chương và bài học chuyên sâu cho Skill độc lập.'
                    : 'Tạo chương, bài học riêng hoặc ghép snapshot Skill đã xuất bản. Hệ thống tự đánh số chương.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6 pt-5">
                {course?.creatorResourceKind === 'COURSE' && (creatorComposition?.imports.length ?? 0) > 0 && (
                  <p className="rounded-xl border border-primary/15 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">
                    Dùng mũi tên ở chương đầu của Skill để di chuyển cả khối. Thứ tự chương và bài học bên trong Skill được giữ nguyên.
                  </p>
                )}
                {course && course.creatorResourceKind !== 'SKILL' && !isContent && (
                  <CreatorSkillCompositionPanel
                    courseId={course.id}
                    draftRevision={course.draftRevision ?? 0}
                    composition={creatorComposition}
                    onImported={() => loadWizardData()}
                  />
                )}
                {!isContent && <div className="flex gap-3">
                  <Input value={newChapterTitle} onChange={(e) => setNewChapterTitle(e.target.value)}
                    placeholder="Tên chương (hệ thống tự đánh số Chương 1, 2...)"
                    className="h-12 rounded-xl text-base bg-background/80" onKeyDown={(e) => { if (e.key === 'Enter') void handleCreateChapter(); }} />
                  <Button onClick={() => void handleCreateChapter()} className="h-12 rounded-xl font-bold gap-1.5 shadow-xs" disabled={!newChapterTitle.trim()}>
                    <Plus className="size-4" /> Thêm chương
                  </Button>
                </div>}

                {curriculum.chapters.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300/80 bg-white/40 p-12 text-center text-slate-500">
                    <BookOpen className="mx-auto mb-3 size-10 text-slate-300" />
                    <p className="font-semibold text-foreground">{isContent ? 'Chưa có bài học chính' : 'Chưa có chương nào'}</p>
                    <p className="text-sm mt-1 text-muted-foreground">{isContent ? 'Tải lại bản nháp để khôi phục bài học chính.' : 'Bắt đầu bằng cách thêm chương đầu tiên ở trên.'}</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {!chapterOrder.isConsistent && course?.creatorResourceKind === 'COURSE' && (
                      <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                        Skill trong giáo trình không khớp với các chương hiện có. Hãy tải lại bản nháp; thao tác sắp xếp đang tạm khóa để tránh tách Skill.
                      </p>
                    )}
                    {curriculum.chapters.map((chapter, chapterIndex) => {
                      const chapterGroup = chapterOrder.groupByChapterId.get(chapter.id);
                      const chapterGroupIndex = chapterGroup ? chapterOrder.groups.indexOf(chapterGroup) : -1;
                      const isSkillChapter = Boolean(chapterGroup?.sourceSkillId);
                      const isSkillBlockStart = !isSkillChapter || chapterGroup?.chapterIds[0] === chapter.id;
                      const skillChapterIndex = chapterGroup?.chapterIds.indexOf(chapter.id) ?? -1;
                      return (
                      <div key={chapter.id} className="rounded-2xl border border-white/70 bg-white/70 shadow-xs overflow-hidden">
                        {/* Chapter header */}
                        <div className="flex items-center justify-between gap-3 bg-white/60 px-5 py-4 border-b border-white/50">
                          {editingChapterId === chapter.id ? (
                            <div className="flex flex-1 items-center gap-2">
                              <Input value={editingChapterTitle} onChange={(e) => setEditingChapterTitle(e.target.value)}
                                className="h-9 rounded-xl text-sm flex-1 bg-background/80" onKeyDown={(e) => { if (e.key === 'Enter') void handleRenameChapter(chapter.id); }} autoFocus />
                              <Button size="sm" onClick={() => void handleRenameChapter(chapter.id)} className="rounded-xl font-bold h-9">Lưu</Button>
                              <Button size="sm" variant="outline" onClick={() => { setEditingChapterId(''); setEditingChapterTitle(''); }} className="rounded-xl h-9">Hủy</Button>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center gap-3">
                                <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">{chapterIndex + 1}</span>
                                <div>
                                  <p className="font-bold text-foreground">{isContent ? 'Nội dung chính' : stripChapterPrefix(chapter.title)}</p>
                                  <p className="text-xs text-muted-foreground">
                                    {chapter.lessons.length} bài học
                                    {isSkillChapter && chapterGroup?.sourceSkillTitle
                                      ? ' · Skill ' + chapterGroup.sourceSkillTitle + ' · chương ' + (skillChapterIndex + 1) + '/' + chapterGroup.chapterIds.length
                                      : ''}
                                  </p>
                                </div>
                              </div>
                              {!isContent && <div className="flex items-center gap-1.5">
                                {isSkillBlockStart && (
                                  <>
                                    <Button size="icon" variant="ghost"
                                      aria-label={isSkillChapter ? 'Đưa Skill ' + chapterGroup?.sourceSkillTitle + ' lên' : 'Đưa chương lên'}
                                      disabled={savingCurriculumOrder || !chapterOrder.isConsistent || chapterGroupIndex === 0}
                                      onClick={() => void handleMoveChapter(chapterIndex, -1)} className="size-9 rounded-xl">
                                      <ChevronUp className="size-4" />
                                    </Button>
                                    <Button size="icon" variant="ghost"
                                      aria-label={isSkillChapter ? 'Đưa Skill ' + chapterGroup?.sourceSkillTitle + ' xuống' : 'Đưa chương xuống'}
                                      disabled={savingCurriculumOrder || !chapterOrder.isConsistent || chapterGroupIndex === chapterOrder.groups.length - 1}
                                      onClick={() => void handleMoveChapter(chapterIndex, 1)} className="size-9 rounded-xl">
                                      <ChevronDown className="size-4" />
                                    </Button>
                                  </>
                                )}
                                <Button size="sm" variant="ghost" onClick={() => { setEditingChapterId(chapter.id); setEditingChapterTitle(stripChapterPrefix(chapter.title)); setPendingDeleteChapterId(''); }} className="rounded-xl h-9 gap-1.5 text-muted-foreground hover:text-foreground">
                                  <Pencil className="size-3.5" /> Đổi tên
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => setPendingDeleteChapterId((prev) => (prev === chapter.id ? '' : chapter.id))}
                                  className={`rounded-xl h-9 gap-1.5 ${pendingDeleteChapterId === chapter.id ? 'text-destructive bg-destructive/10' : 'text-muted-foreground hover:text-destructive'}`}>
                                  <Trash2 className="size-3.5" /> Xóa
                                </Button>
                              </div>}
                            </>
                          )}
                        </div>

                        {/* Delete confirm */}
                        {pendingDeleteChapterId === chapter.id && (
                          <div className="flex items-center justify-between bg-destructive/10 px-5 py-3 border-b border-destructive/20">
                            <p className="text-sm font-semibold text-destructive">Xác nhận xóa chương này và toàn bộ bài học?</p>
                            <div className="flex gap-2">
                              <Button size="sm" variant="destructive" onClick={() => void handleDeleteChapter(chapter.id)} className="rounded-xl font-bold h-9">Xác nhận xóa</Button>
                              <Button size="sm" variant="outline" onClick={() => setPendingDeleteChapterId('')} className="rounded-xl h-9">Hủy</Button>
                            </div>
                          </div>
                        )}

                        {/* Lessons */}
                        <div className="px-5 py-4 space-y-3">
                          {chapter.lessons.length === 0 && (
                            <p className="text-sm text-muted-foreground py-2">Chưa có bài học nào trong chương này.</p>
                          )}
                          {chapter.lessons.map((lesson, lessonIndex) => (
                            <div key={lesson.id} className="rounded-xl border border-white/70 bg-white/60 p-4 shadow-xs">
                              {editingLessonId === lesson.id ? (
                                <div className="space-y-3">
                                  <Input value={editingLessonTitle} onChange={(e) => setEditingLessonTitle(e.target.value)}
                                    placeholder="Tên bài học" className="h-10 rounded-xl text-sm bg-background/80"
                                    onKeyDown={(e) => { if (e.key === 'Enter') void handleSaveLessonEdit(); }} />
                                  <label className="inline-flex items-center gap-2 rounded-xl border border-input bg-background/80 px-3 py-2 text-sm">
                                    <input type="checkbox" checked={editingLessonFree} onChange={(e) => setEditingLessonFree(e.target.checked)} className="size-4 rounded" />
                                    Bài học miễn phí
                                  </label>
                                  {!editingLessonFree && (
                                    <Input type="number" min={0} value={editingLessonPrice} onChange={(e) => setEditingLessonPrice(e.target.value)}
                                      placeholder="Giá lesson trả phí (VND)" className="h-10 rounded-xl text-sm bg-background/80" />
                                  )}
                                  <div className="flex gap-2">
                                    <Button size="sm" onClick={() => void handleSaveLessonEdit()} className="rounded-xl font-bold h-9">Lưu</Button>
                                    <Button size="sm" variant="outline" onClick={() => { setEditingLessonId(''); setEditingLessonChapterId(''); setEditingLessonTitle(''); setEditingLessonFree(true); setEditingLessonPrice(''); }} className="rounded-xl h-9">Hủy</Button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-3">
                                      <span className="flex size-6 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">{lessonIndex + 1}</span>
                                      <div>
                                        <p className="text-sm font-semibold text-foreground">{lesson.title}</p>
                                        <p className="text-xs text-muted-foreground">
                                          {lesson.isFree ? 'Miễn phí' : 'Trả phí'} &bull; {(lesson.videoUrl || lesson.mediaAssetId) ? (lesson.sourceType === 'YOUTUBE' ? 'YouTube' : 'Video') : 'Chưa có media'}
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1">
                                      <Button size="icon" variant="ghost" aria-label="Đưa bài học lên" disabled={lessonIndex === 0} onClick={() => void handleMoveLesson(chapter, lessonIndex, -1)} className="size-8 rounded-xl">
                                        <ChevronUp className="size-3.5" />
                                      </Button>
                                      <Button size="icon" variant="ghost" aria-label="Đưa bài học xuống" disabled={lessonIndex === chapter.lessons.length - 1} onClick={() => void handleMoveLesson(chapter, lessonIndex, 1)} className="size-8 rounded-xl">
                                        <ChevronDown className="size-3.5" />
                                      </Button>
                                      <Button size="sm" variant="ghost" onClick={() => { startLessonEdit(chapter.id, lesson); setPendingDeleteLessonId(''); }} className="rounded-xl h-8 gap-1.5 text-muted-foreground hover:text-foreground">
                                        <Pencil className="size-3" /> Sửa
                                      </Button>
                                      <Button size="sm" variant="ghost" onClick={() => setPendingDeleteLessonId((prev) => (prev === lesson.id ? '' : lesson.id))}
                                        className={`rounded-xl h-8 gap-1.5 ${pendingDeleteLessonId === lesson.id ? 'text-destructive bg-destructive/10' : 'text-muted-foreground hover:text-destructive'}`}>
                                        <Trash2 className="size-3" /> Xóa
                                      </Button>
                                    </div>
                                  </div>
                                  {pendingDeleteLessonId === lesson.id && (
                                    <div className="mt-3 flex items-center gap-2 rounded-xl border border-destructive/20 bg-destructive/10 p-3">
                                      <p className="flex-1 text-sm font-semibold text-destructive">Xóa bài học này?</p>
                                      <Button size="sm" variant="destructive" onClick={() => void handleDeleteLesson(chapter.id, lesson.id)} className="rounded-xl h-8 font-bold">Xóa</Button>
                                      <Button size="sm" variant="outline" onClick={() => setPendingDeleteLessonId('')} className="rounded-xl h-8">Hủy</Button>
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          ))}

                          {/* Add lesson */}
                          {!isContent && <div className="flex items-end gap-2 pt-1">
                            <div className="flex-1 space-y-1">
                              <Input value={newLessonByChapter[chapter.id] || ''}
                                onChange={(e) => setNewLessonByChapter((prev) => ({ ...prev, [chapter.id]: e.target.value }))}
                                placeholder="Tên bài học mới" className="h-10 rounded-xl text-sm bg-background/80"
                                onKeyDown={(e) => { if (e.key === 'Enter') void handleCreateLesson(chapter.id); }} />
                            </div>
                            <label className="flex h-10 items-center gap-1.5 rounded-xl border border-input bg-background/80 px-3 text-sm font-semibold text-muted-foreground">
                              <input type="checkbox" checked={Boolean(newLessonFreeByChapter[chapter.id] ?? true)}
                                onChange={(e) => setNewLessonFreeByChapter((prev) => ({ ...prev, [chapter.id]: e.target.checked }))} className="size-4 rounded" />
                              Free
                            </label>
                            <Button onClick={() => void handleCreateLesson(chapter.id)} className="h-10 rounded-xl font-bold gap-1.5 shadow-xs">
                              <Plus className="size-4" /> Thêm bài
                            </Button>
                          </div>}
                        </div>
                      </div>
                    ); })}
                  </div>
                )}
              </CardContent>
            </Card>

            {course && actorRole === 'CREATOR' && curriculum && !isContent && (
              <CreatorMetadataAssistancePanel
                courseId={course.id}
                draftRevision={course.draftRevision ?? 0}
                courseTitle={course.title}
                courseDescription={course.description ?? ''}
                chapters={curriculum.chapters.map(({ id, title }) => ({ id, title }))}
                blocked={metadataAssistanceBlocked}
                onApplied={async () => { await loadWizardData(); }}
              />
            )}

            {!isContent && (
              <div className="flex justify-between">
                <Button variant="outline" onClick={() => void handlePrevious()} className="rounded-xl font-bold gap-2">
                  <ArrowLeft className="size-4" /> Quay lại
                </Button>
                <Button onClick={() => void handleNext()} disabled={!stepCompletion.step3} className="rounded-xl font-bold gap-2 shadow-xs px-8">
                  Tiếp tục <ChevronRight className="size-4" />
                </Button>
              </div>
            )}
          </div>
        )}

        {/* ── STEP 4: Content ── */}
        {(currentStep === 4 || (isContent && currentStep === 5)) && (
          <div className="space-y-6">
            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader className="border-b border-white/50 pb-4">
                <CardTitle className="flex items-center gap-2 text-base font-bold text-foreground">
                  <UploadCloud className="size-5 text-primary" />
                  Nội dung bài học
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground">{isContent ? (course.authoringDraft?.creatorContentFormat === 'ARTICLE' ? 'Soạn nội dung bài đọc chính.' : 'Tải video chính lên và kiểm tra transcript nếu cần.') : 'Upload video, gắn YouTube hoặc nhập mô tả cho từng bài học.'}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5 pt-5">
                {curriculum.chapters.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300/80 bg-white/40 p-12 text-center text-slate-500">
                    <BookOpen className="mx-auto mb-3 size-10 text-slate-300" />
                    <p className="font-semibold text-foreground">{isContent ? 'Chưa có bài học chính' : 'Chưa có chương nào'}</p>
                    <p className="text-sm mt-1 text-muted-foreground">{isContent ? 'Tải lại bản nháp để khôi phục bài học chính.' : 'Hãy thêm chương và bài học ở bước Giáo trình trước.'}</p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {curriculum.chapters.map((chapter, chapterIndex) => (
                      <div key={chapter.id} className="rounded-2xl border border-white/70 bg-white/70 overflow-hidden shadow-xs">
                        <div className="bg-white/60 px-5 py-3 border-b border-white/50">
                          <p className="font-bold text-foreground flex items-center gap-2">
                            <span className="flex size-7 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{chapterIndex + 1}</span>
                            {isContent ? 'Nội dung chính' : stripChapterPrefix(chapter.title)}
                          </p>
                        </div>
                        <div className="divide-y divide-white/50">
                          {chapter.lessons.length === 0 ? (
                            <div className="px-5 py-6 text-sm text-muted-foreground">Chưa có bài học.</div>
                          ) : (
                            chapter.lessons.map((lesson) => {
                              const flatPayload = flatLessons.find((item) => item.lesson.id === lesson.id && item.chapterId === chapter.id);
                              if (!flatPayload) return null;
                              const videoUploadInputId = `${videoUploadInputIdPrefix}-${lesson.id}`;
                              const youtubeInput = youtubeUrlByLesson[lesson.id] ?? '';
                              const contentInput = contentByLesson[lesson.id] ?? lesson.content ?? '';
                              const isBusy = uploadingLessonId === lesson.id || savingLessonId === lesson.id;
                              const savedContentLesson = course.authoringDraft?.creatorContentDocument?.lesson;
                              const savedPdf = savedContentLesson?.stableLessonKey === `lesson:${lesson.id}`
                                && savedContentLesson.format === 'ARTICLE' && savedContentLesson.source.kind === 'PDF'
                                ? savedContentLesson.source
                                : null;

                              return (
                                <div key={lesson.id} className="p-5 space-y-4">
                                  <div className="flex items-center justify-between gap-2">
                                    <div>
                                      <p className="font-semibold text-foreground">{lesson.title}</p>
                                      <p className="text-xs text-muted-foreground">
                                        {(lesson.videoUrl || lesson.mediaAssetId)
                                          ? (lesson.sourceType === 'YOUTUBE' ? 'YouTube' : 'Video')
                                          : savedPdf ? `PDF chính · ${savedPdf.filename}` : 'Chỉ nội dung văn bản'}
                                      </p>
                                    </div>
                                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${lesson.isFree ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                      {lesson.isFree ? 'Miễn phí' : 'Trả phí'}
                                    </span>
                                  </div>

                                  {/* Video sources are hidden for article Content. */}
                                  {(!isContent || course.authoringDraft?.creatorContentFormat === 'VIDEO') && <div className="grid gap-3 md:grid-cols-[auto_1fr_auto]">
                                    <input
                                      id={videoUploadInputId}
                                      type="file"
                                      accept="video/mp4,video/webm,video/quicktime,video/x-msvideo"
                                      className="sr-only"
                                      aria-hidden="true"
                                      tabIndex={-1}
                                      disabled={isBusy}
                                      onChange={(event) => { const file = event.target.files?.[0]; void handleUploadLessonVideo(flatPayload, file); event.currentTarget.value = ''; }}
                                    />
                                    <label
                                      htmlFor={videoUploadInputId}
                                      role="button"
                                      tabIndex={isBusy ? -1 : 0}
                                      aria-disabled={isBusy}
                                      aria-label={`Upload video cho bài học ${lesson.title}`}
                                      onKeyDown={(event) => {
                                        if (event.key === 'Enter' || event.key === ' ') {
                                          event.preventDefault();
                                          if (!isBusy) document.getElementById(videoUploadInputId)?.click();
                                        }
                                      }}
                                      className={`inline-flex h-10 items-center rounded-xl border border-dashed bg-white/70 px-3 text-sm font-semibold text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${isBusy ? 'pointer-events-none cursor-not-allowed opacity-60' : 'cursor-pointer border-slate-300/80 hover:border-primary hover:text-primary'}`}
                                    >
                                      <UploadCloud className="mr-2 size-4" />
                                      {uploadingLessonId === lesson.id
                                        ? `Đang upload ${uploadProgressByLesson[lesson.id] || 0}% · lần ${uploadAttemptByLesson[lesson.id] || 1}/3`
                                        : 'Upload video'}
                                    </label>
                                    <Input value={youtubeInput}
                                      onChange={(e) => setYoutubeUrlByLesson((prev) => ({ ...prev, [lesson.id]: e.target.value }))}
                                      placeholder="https://www.youtube.com/watch?v=..." className="h-10 rounded-xl text-sm bg-background/80" disabled={isBusy} />
                                    <Button variant="outline" onClick={() => void handleAttachYoutube(flatPayload)} disabled={isBusy || !youtubeInput}
                                      className="h-10 rounded-xl font-semibold gap-1.5 bg-white/70 shadow-xs">
                                      Lưu YouTube
                                    </Button>
                                  </div>}

                                  {(!isContent || course.authoringDraft?.creatorContentFormat === 'VIDEO') && (lesson.videoUrl || lesson.mediaAssetId || youtubeInput) && (
                                    <div className="flex justify-start">
                                      <Button variant="ghost" size="sm" onClick={() => void handleClearLessonMedia(flatPayload)} disabled={isBusy}
                                        className="rounded-xl h-9 gap-1.5 text-muted-foreground hover:text-destructive">
                                        <X className="size-3.5" /> Bỏ media
                                      </Button>
                                    </div>
                                  )}

                                  {isContent && course.authoringDraft?.creatorContentFormat === 'ARTICLE' && (
                                    <div className="space-y-3">
                                      <div className="inline-flex rounded-xl border border-slate-200 bg-white/80 p-1">
                                        <Button type="button" size="sm" variant={articleSource === 'TEXT' ? 'default' : 'ghost'} onClick={() => setArticleSource('TEXT')} disabled={isBusy} className="rounded-lg">Soạn văn bản</Button>
                                        <Button type="button" size="sm" variant={articleSource === 'PDF' ? 'default' : 'ghost'} onClick={() => setArticleSource('PDF')} disabled={isBusy} className="rounded-lg">Dùng PDF</Button>
                                      </div>
                                      {articleSource === 'PDF' && (
                                        <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-4">
                                          <p className="text-sm font-semibold text-foreground">PDF là nội dung bài đọc chính</p>
                                          <p className="mt-1 text-xs text-muted-foreground">Tệp được giữ riêng tư, dung lượng tối đa 100 MiB.</p>
                                          {savedPdf ? <p className="mt-3 truncate text-sm text-slate-700">Đang dùng: {savedPdf.filename}</p> : null}
                                          <label className={`mt-3 inline-flex h-10 cursor-pointer items-center rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:border-primary hover:text-primary ${isBusy ? 'pointer-events-none opacity-60' : ''}`}>
                                            <UploadCloud className="mr-2 size-4" />{uploadingLessonId === lesson.id ? 'Đang tải PDF…' : savedPdf ? 'Thay PDF' : 'Tải PDF'}
                                            <input type="file" accept="application/pdf,.pdf" className="sr-only" aria-label="Tải PDF làm bài đọc chính" disabled={isBusy} onChange={(event) => { void handleUploadContentPdf(flatPayload, event.target.files?.[0]); event.currentTarget.value = ''; }} />
                                          </label>
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {/* Article Content uses the existing rich text body. */}
                                  {(!isContent || (course.authoringDraft?.creatorContentFormat === 'ARTICLE' && articleSource === 'TEXT')) && <div className="space-y-1.5">
                                    <label className="text-sm font-semibold text-foreground">{isContent ? 'Nội dung bài học' : 'Mô tả bài học'}</label>
                                    <textarea className={`${isContent ? 'field-sizing-content min-h-48 resize-none' : 'min-h-20'} w-full rounded-xl border border-input bg-background/80 p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
                                      value={contentInput}
                                      onChange={(e) => setContentByLesson((prev) => ({ ...prev, [lesson.id]: e.target.value }))}
                                      placeholder={isContent ? 'Soạn bài đọc chính tại đây.' : 'Nhập nội dung/mô tả (không bắt buộc)'} disabled={isBusy} />
                                    <div className="flex justify-end">
                                      <Button variant="outline" size="sm" onClick={() => void handleSaveLessonContent(flatPayload)} disabled={isBusy}
                                        className="rounded-xl font-semibold gap-1.5 bg-white/70 shadow-xs">
                                        {savingLessonId === lesson.id ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                                        {isContent ? 'Lưu bài đọc' : 'Lưu mô tả'}
                                      </Button>
                                    </div>
                                  </div>}
                                  {isContent && (
                                    <section className="space-y-3 rounded-xl border border-slate-200 bg-white/70 p-4" aria-labelledby="creator-content-attachments-title">
                                      <div>
                                        <h3 id="creator-content-attachments-title" className="text-sm font-semibold text-foreground">PDF đính kèm</h3>
                                        <p className="mt-1 text-xs text-muted-foreground">Có thể thêm tối đa 10 tệp PDF, mỗi tệp không quá 100 MiB.</p>
                                        <p className="mt-1 text-xs text-muted-foreground">PDF được lưu vào bản nháp. Xuất bản lại lộ trình để cập nhật tài liệu cho cả học viên đã ghi danh.</p>
                                      </div>
                                      <label className={`inline-flex h-10 cursor-pointer items-center rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:border-primary hover:text-primary ${savingAttachments || uploadingLessonId === 'content-attachment' || contentAttachments.length >= 10 ? 'pointer-events-none opacity-60' : ''}`}>
                                        <UploadCloud className="mr-2 size-4" />
                                        {uploadingLessonId === 'content-attachment' ? 'Đang tải PDF…' : 'Thêm PDF'}
                                        <input type="file" accept="application/pdf,.pdf" className="sr-only" aria-label="Thêm PDF đính kèm cho Content" disabled={savingAttachments || uploadingLessonId === 'content-attachment' || contentAttachments.length >= 10} onChange={(event) => { void handleUploadContentAttachment(event.target.files?.[0]); event.currentTarget.value = ''; }} />
                                      </label>
                                      {contentAttachments.length > 0 ? (
                                        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100 bg-white px-3">
                                          {contentAttachments.map((attachment) => (
                                            <li key={attachment.mediaAssetId} className="flex items-center justify-between gap-3 py-2.5">
                                              <span className="min-w-0 truncate text-sm text-slate-700">{attachment.title} · {attachment.filename}</span>
                                              <Button type="button" size="sm" variant="ghost" disabled={savingAttachments || uploadingLessonId === 'content-attachment'} onClick={() => void handleRemoveContentAttachment(attachment.mediaAssetId)}>Gỡ</Button>
                                            </li>
                                          ))}
                                        </ul>
                                      ) : <p className="text-sm text-muted-foreground">Chưa có PDF đính kèm.</p>}
                                    </section>
                                  )}
                                  {isContent && (
                                    <section className="space-y-4 rounded-2xl border border-primary/15 bg-primary/[0.025] p-4" aria-labelledby="creator-practice-title">
                                      <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                          <h3 id="creator-practice-title" className="text-sm font-bold text-foreground">Bài thực hành</h3>
                                          <p className="mt-1 text-xs text-muted-foreground">Sau khi xuất bản, học viên có thể nộp bài để nhận phản hồi đạt hoặc cần làm lại, kèm ghi chú. Không có điểm số tự động.</p>
                                        </div>
                                        <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => setPracticeDrafts((items) => [...items, {
                                          key: `practice-${crypto.randomUUID()}`, title: '', prompt: '', successCriteria: [''], starterMaterials: [], hint: '', solution: '', order: items.length,
                                        }])} disabled={isBusy}>
                                          <Plus className="mr-1.5 size-4" /> Thêm thực hành
                                        </Button>
                                      </div>
                                      {practiceDrafts.length === 0 ? (
                                        <p className="rounded-xl border border-dashed border-slate-300 bg-white/70 px-4 py-3 text-sm text-muted-foreground">Content chưa có bài thực hành.</p>
                                      ) : (
                                        <div className="space-y-4">
                                          {practiceDrafts.map((practice, practiceIndex) => (
                                            <article key={practice.key} className="space-y-3 rounded-xl border border-slate-200 bg-white/90 p-4">
                                              <div className="flex items-center gap-2">
                                                <Input aria-label={`Tên thực hành ${practiceIndex + 1}`} value={practice.title} onChange={(event) => setPracticeDrafts((items) => items.map((item, index) => index === practiceIndex ? { ...item, title: event.target.value } : item))} placeholder="Tên bài thực hành" />
                                                <Button type="button" variant="ghost" size="icon" aria-label={`Xóa thực hành ${practiceIndex + 1}`} onClick={() => setPracticeDrafts((items) => items.filter((_, index) => index !== practiceIndex).map((item, index) => ({ ...item, order: index })))}>
                                                  <Trash2 className="size-4 text-destructive" />
                                                </Button>
                                              </div>
                                              <CreatorPracticeTextField
                                                label={`Đề bài thực hành ${practiceIndex + 1}`}
                                                value={practice.prompt}
                                                onChange={(value) => setPracticeDrafts((items) => items.map((item, index) => index === practiceIndex ? { ...item, prompt: value } : item))}
                                                placeholder="Mô tả việc learner cần thực hiện"
                                                maxLength={10_000}
                                              />
                                              <CreatorPracticeTextField
                                                label={`Tiêu chí tham khảo ${practiceIndex + 1}`}
                                                value={practice.successCriteria.join('\n')}
                                                onChange={(value) => setPracticeDrafts((items) => items.map((item, index) => index === practiceIndex ? { ...item, successCriteria: value.split('\n') } : item))}
                                                placeholder="Mỗi dòng là một tiêu chí tham khảo"
                                                description="Mỗi dòng được lưu thành một tiêu chí riêng."
                                                maxLength={12_011}
                                                rows={3}
                                              />
                                              <div className="grid gap-3 md:grid-cols-2">
                                                <CreatorPracticeTextField
                                                  label={`Gợi ý thực hành ${practiceIndex + 1}`}
                                                  value={practice.hint ?? ''}
                                                  onChange={(value) => setPracticeDrafts((items) => items.map((item, index) => index === practiceIndex ? { ...item, hint: value } : item))}
                                                  placeholder="Gợi ý (không bắt buộc)"
                                                  maxLength={10_000}
                                                  rows={3}
                                                />
                                                <CreatorPracticeTextField
                                                  label={`Lời giải tham khảo ${practiceIndex + 1}`}
                                                  value={practice.solution ?? ''}
                                                  onChange={(value) => setPracticeDrafts((items) => items.map((item, index) => index === practiceIndex ? { ...item, solution: value } : item))}
                                                  placeholder="Lời giải tham khảo (chỉ hiển thị khi học viên chủ động yêu cầu)"
                                                  maxLength={20_000}
                                                />
                                              </div>
                                              <div className="flex flex-wrap items-center gap-2">
                                                <label className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-primary hover:text-primary">
                                                  <UploadCloud className="mr-1.5 size-3.5" /> Tài liệu khởi đầu
                                                  <input type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="sr-only" aria-label={`Tải tài liệu cho thực hành ${practiceIndex + 1}`} disabled={uploadingLessonId === `practice-${practiceIndex}`} onChange={(event) => { void uploadPracticeMaterial(practiceIndex, event.target.files?.[0]); event.currentTarget.value = ''; }} />
                                                </label>
                                                {practice.starterMaterials.map((material) => (
                                                  <span key={material.mediaAssetId} className="inline-flex max-w-full items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs text-slate-700">
                                                    <span className="max-w-48 truncate">{material.title}</span>
                                                    <button type="button" className="rounded p-0.5 hover:bg-slate-200" aria-label={`Gỡ tài liệu ${material.title}`} onClick={() => setPracticeDrafts((items) => items.map((item, index) => index === practiceIndex ? { ...item, starterMaterials: item.starterMaterials.filter((entry) => entry.mediaAssetId !== material.mediaAssetId) } : item))}><X className="size-3.5" /></button>
                                                  </span>
                                                ))}
                                              </div>
                                            </article>
                                          ))}
                                          <div className="flex justify-end">
                                            <Button type="button" variant="outline" className="rounded-xl" onClick={() => void savePracticeDrafts()} disabled={savingStep || isBusy}>
                                              {savingStep ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />} Lưu thực hành
                                            </Button>
                                          </div>
                                        </div>
                                      )}
                                    </section>
                                  )}
                                  {(lesson.videoUrl || lesson.mediaAssetId) && <TranscriptReviewPanel key={`${lesson.id}:${lesson.mediaAssetId || lesson.videoUrl || ""}`} courseId={course.id} lessonId={lesson.id} mediaAssetId={lesson.mediaAssetId} privateContent={isContent} draftRevision={course.draftRevision ?? 0} onRevisionChange={revision => setCourse(current => current ? { ...current, draftRevision: revision } : current)} />}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {(!isContent || creatorContentFormat === 'VIDEO') && <div className="rounded-xl border border-white/70 bg-white/60 p-4 shadow-xs">
                  <p className="text-sm font-semibold text-foreground">Tổng quan</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Đã gắn media: {flatLessons.filter(({ lesson }) => {
                      const contentLesson = course?.authoringDraft?.creatorContentDocument?.lesson;
                      const hasPrimaryPdf = isContent
                        && contentLesson?.stableLessonKey === `lesson:${lesson.id}`
                        && contentLesson.format === 'ARTICLE'
                        && contentLesson.source.kind === 'PDF';
                      return Boolean(lesson.videoUrl || lesson.mediaAssetId || hasPrimaryPdf);
                    }).length}/{flatLessons.length} bài học
                  </p>
                </div>}
              </CardContent>
            </Card>

            {(!isContent || !directCreatorPublication) && <div className="flex flex-wrap justify-between gap-3">
              <Button variant="outline" onClick={() => void handlePrevious()} className="rounded-xl font-bold gap-2">
                <ArrowLeft className="size-4" /> Quay lại
              </Button>
              {isContent ? (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" asChild><Link href={resourceListPath}>Về thư viện</Link></Button>
                  <Button type="button" disabled={draftLocked || savingStep || publishing || checkingPublishReadiness || Boolean(uploadingLessonId || savingLessonId || savingAttachments)} onClick={() => void saveContentDraft()}>
                    {savingStep ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}
                    Lưu bản nháp
                  </Button>
                </div>
              ) : (
                <Button onClick={() => void handleNext()} className="rounded-xl font-bold gap-2 shadow-xs px-8">
                  Tiếp tục <ChevronRight className="size-4" />
                </Button>
              )}
            </div>}
          </div>
        )}

        {/* ── STEP 5: Publish ── */}
        </fieldset>

        {isContent && currentStep === 4 && directCreatorPublication && (
          <fieldset className="mt-6 min-w-0" disabled={draftLocked || savingStep || Boolean(uploadingLessonId || savingLessonId || savingAttachments)}>
            <Card className="overflow-hidden rounded-2xl border-border/70 bg-background/95 shadow-sm">
              <CardHeader className="p-5 sm:p-6">
                <CardTitle className="text-lg font-bold">Lưu vào thư viện</CardTitle>
                <CardDescription>Content chỉ hiển thị trong thư viện riêng của bạn.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5 px-5 pb-5 sm:px-6 sm:pb-6">
                <p className="text-sm leading-relaxed text-muted-foreground">Sau khi lưu, chọn Content này khi biên soạn lộ trình. Học viên chỉ xem được nội dung thông qua lộ trình họ đã mua và được cấp quyền.</p>
                <p className="text-sm leading-relaxed text-muted-foreground">Khi sửa bài đã có trong lộ trình, hãy xuất bản lại lộ trình để học viên nhận tài liệu PDF cập nhật. Video và tiến độ của học viên đang học được giữ nguyên.</p>
                <div className="flex flex-col gap-3 border-t border-border/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-muted-foreground">Lưu Content không tự công khai hoặc bán riêng nội dung.</p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button type="button" variant="outline" disabled={savingStep || publishing || checkingPublishReadiness} title="Lưu nội dung hiện tại và mở bản xem trước" onClick={async () => {
                      if (await saveContentDraft()) router.push(resourcePaths.previewPath);
                    }}>
                      <Eye className="size-4" /> Xem trước
                    </Button>
                    <Button type="button" disabled={savingStep || publishing || checkingPublishReadiness} onClick={() => void saveContentDraft()}>
                      {savingStep ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                      {savingStep ? 'Đang lưu…' : 'Lưu vào thư viện'}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <Button type="button" variant="ghost" onClick={() => void handlePrevious()}><ArrowLeft className="size-4" /> Quay lại</Button>
              <Button variant="ghost" asChild><Link href={resourceListPath}>Về thư viện</Link></Button>
            </div>
          </fieldset>
        )}

        {!isContent && currentStep === 5 && <CourseQaConfiguration key={course.id} courseId={course.id} initialEnabled={course.qaEnabled ?? null} initialRevision={course.qaConfigurationRevision ?? 0} contentCount={course.creatorComposition?.imports?.filter(entry => entry.sourceKind === 'CONTENT').length ?? 0} />}
        {!isContent && currentStep === 5 && (
          <div className="space-y-6">
            <Card className="glass-panel rounded-2xl border-white/70">
              <CardHeader className="border-b border-white/50 pb-4">
                <CardTitle className="flex items-center gap-2 text-base font-bold text-foreground">
                  <Check className="size-5 text-primary" />
                  Xuất bản {resourceLabel}
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground">Kiểm tra điều kiện trước khi công khai {resourceLabel} cho học viên.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5 pt-5">
                {isContent ? (
                  <div className="rounded-xl border border-primary/15 bg-primary/5 p-4 text-sm text-muted-foreground">
                    Content chỉ có một bài học chính. Học viên có thể nộp bài thực hành để nhận phản hồi đạt hoặc cần làm lại; không có điểm số tự động.
                  </div>
                ) : (
                  <>
                    <fieldset disabled={draftLocked} className="contents">
                      <AssessmentAuthorPanel
                        courseId={course.id}
                        onPublished={() => setAssessmentRevision((current) => current + 1)}
                      />
                    </fieldset>
                    <p className="text-xs text-muted-foreground">
                      Chọn assessment và map câu hỏi ở phần liên kết kết quả, lưu mapping rồi xuất bản CourseVersion mới. Bài đánh giá tổng kết xuất hiện sau bài học cuối; người học đang học tiếp tục theo phiên bản đã ghim.
                    </p>
                    {requiredAssessmentKeys.length > 0 && (
                      <p role="status" className="text-xs font-semibold text-emerald-700">Đã bind {requiredAssessmentKeys.length} assessment version vào lần publish này.</p>
                    )}
                  </>
                )}
                <fieldset disabled={draftLocked} className="contents">
                <div className="rounded-xl border border-white/70 bg-white/70 p-4 space-y-4 shadow-xs">
                  <div>
                    <p className="font-semibold text-foreground">{isContent ? 'Mục tiêu và hoàn thành Content' : 'Cam kết học tập của phiên bản'}</p>
                    <p className="text-xs text-muted-foreground">{isContent
                      ? 'Mỗi mục tiêu được lưu cùng phiên bản Content đã xuất bản.'
                      : 'Mỗi dòng là một mục. Nội dung này được đóng băng cùng CourseVersion khi xuất bản.'}</p>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <label htmlFor="course-outcomes" className="mb-1.5 block text-sm font-semibold text-foreground">{isContent ? 'Mục tiêu Content *' : 'Kết quả học tập *'}</label>
                      <textarea id="course-outcomes" className="min-h-24 w-full rounded-xl border border-input bg-background/80 p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={outcomesText} onChange={(event) => setOutcomesText(event.target.value)} placeholder="Xây dựng được một ứng dụng hoàn chỉnh" />
                    </div>
                    <div>
                      <label htmlFor="target-learners" className="mb-1.5 block text-sm font-semibold text-foreground">Đối tượng học viên *</label>
                      <textarea id="target-learners" className="min-h-24 w-full rounded-xl border border-input bg-background/80 p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={targetLearnersText} onChange={(event) => setTargetLearnersText(event.target.value)} placeholder="Người mới bắt đầu" />
                    </div>
                    <div>
                      <label htmlFor="course-prerequisites" className="mb-1.5 block text-sm font-semibold text-foreground">Điều kiện đầu vào</label>
                      <textarea id="course-prerequisites" className="min-h-20 w-full rounded-xl border border-input bg-background/80 p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={prerequisitesText} onChange={(event) => setPrerequisitesText(event.target.value)} placeholder="Kiến thức cơ bản về..." />
                    </div>
                    <div>
                      <label htmlFor="course-workload" className="mb-1.5 block text-sm font-semibold text-foreground">Mô tả thời lượng {resourceLabel} *</label>
                      <input id="course-workload" className="h-11 w-full rounded-xl border border-input bg-background/80 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={workload} onChange={(event) => setWorkload(event.target.value)} placeholder="4 tuần, 3 giờ mỗi tuần" />
                      <p className="mt-1.5 text-xs text-muted-foreground">{isContent
                        ? 'Thời lượng video lấy từ nội dung khi có; thời lượng học và thực hành ước tính được lưu riêng bên dưới.'
                        : 'Media duration lấy từ CourseVersion video lessons. Guided learning và practice estimates được lưu riêng bên dưới.'}</p>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div>
                        <label htmlFor="guided-learning-minutes" className="mb-1.5 block text-sm font-semibold text-foreground">Guided learning estimate (phút)</label>
                        <input id="guided-learning-minutes" type="number" min="0" step="1" className="h-11 w-full rounded-xl border border-input bg-background/80 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={guidedLearningMinutes} onChange={(event) => setGuidedLearningMinutes(event.target.value)} placeholder="Để trống nếu chưa ước tính" />
                        <p className="mt-1 text-xs text-muted-foreground">Có số thì provenance là Creator estimate; để trống thì hiển thị Unknown.</p>
                      </div>
                      <div>
                        <label htmlFor="optional-practice-minutes" className="mb-1.5 block text-sm font-semibold text-foreground">Optional practice estimate (phút)</label>
                        <input id="optional-practice-minutes" type="number" min="0" step="1" className="h-11 w-full rounded-xl border border-input bg-background/80 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={optionalPracticeMinutes} onChange={(event) => setOptionalPracticeMinutes(event.target.value)} placeholder="Để trống nếu chưa ước tính" />
                        <p className="mt-1 text-xs text-muted-foreground">Không cộng phần thực hành tự chọn vào guided learning.</p>
                      </div>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="completion-summary" className="mb-1.5 block text-sm font-semibold text-foreground">Điều kiện hoàn thành *</label>
                      <textarea id="completion-summary" className="min-h-20 w-full rounded-xl border border-input bg-background/80 p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={completionSummary} onChange={(event) => setCompletionSummary(event.target.value)} placeholder={isContent ? 'Xem hoặc đọc bài học chính.' : 'Hoàn thành toàn bộ bài bắt buộc và bài đánh giá được chỉ định.'} />
                  </div>
                  <div>
                    <label htmlFor="accessibility-summary" className="mb-1.5 block text-sm font-semibold text-foreground">Hỗ trợ tiếp cận</label>
                    <textarea id="accessibility-summary" className="min-h-20 w-full rounded-xl border border-input bg-background/80 p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={accessibilitySummary} onChange={(event) => setAccessibilitySummary(event.target.value)} placeholder="Mô tả hỗ trợ thực tế: bàn phím, transcript/caption nếu có." />
                  </div>
                  <div className="rounded-xl border border-white/60 bg-white/60 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm text-foreground">Cam kết hỗ trợ từ Creator (Support Promise)</p>
                        <p id="creator-qa-policy" className="text-xs text-muted-foreground">
                          {creatorCourseQnaRequired
                            ? 'Khóa học Creator trả phí bắt buộc có Q&A trong CourseVersion này. Không đặt thời hạn phản hồi mặc định.'
                            : actorRole === 'CREATOR' && !isSkill
                              ? 'Khóa học Creator miễn phí có thể bật hoặc tắt Q&A theo CourseVersion. Không đặt thời hạn phản hồi mặc định.'
                              : 'Q&A là tùy chọn theo CourseVersion. Không đặt thời hạn phản hồi mặc định.'}
                        </p>
                      </div>
                      <label className={`flex items-center gap-2 text-sm font-semibold text-foreground ${creatorCourseQnaRequired ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                        <input
                          type="checkbox"
                          id="has-direct-support"
                          checked={qnaEnabled}
                          disabled={creatorCourseQnaRequired}
                          aria-describedby="creator-qa-policy"
                          onChange={(e) => setHasDirectSupport(e.target.checked)}
                          className="size-4 rounded border-slate-300 text-primary focus:ring-primary"
                        />
                        {creatorCourseQnaRequired ? 'Q&A bắt buộc cho khóa trả phí' : 'Cho phép học viên đặt câu hỏi Q&A'}
                      </label>
                    </div>
                    {qnaEnabled && (
                      <div className="grid gap-3 pt-2 sm:grid-cols-2">
                        <div>
                          <label htmlFor="response-window-hours" className="mb-1 block text-xs font-semibold text-foreground">Thời gian phản hồi dự kiến (giờ, tùy chọn)</label>
                          <input
                            id="response-window-hours"
                            type="number"
                            min="1"
                            max="168"
                            className="h-10 w-full rounded-xl border border-input bg-background/80 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            value={expectedResponseWindowHours}
                            onChange={(e) => setExpectedResponseWindowHours(e.target.value)}
                            placeholder="Để trống nếu không cam kết thời hạn"
                          />
                        </div>
                        <div>
                          <label htmlFor="support-terms-summary" className="mb-1 block text-xs font-semibold text-foreground">Phạm vi câu hỏi *</label>
                          <input
                            id="support-terms-summary"
                            className="h-10 w-full rounded-xl border border-input bg-background/80 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            value={supportTermsSummary}
                            onChange={(e) => setSupportTermsSummary(e.target.value)}
                            placeholder={`Ví dụ: câu hỏi về nội dung và bài tập trong ${resourceLabel}`}
                          />
                        </div>
                      </div>
                    )}
                    {!qnaEnabled && (
                      <p className="text-xs text-slate-500 italic">
                        {resourceTitle} được đánh dấu là tự học (self-paced), không cam kết giải đáp 1-1.
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="instructor-relevance-statement" className="mb-1.5 block text-sm font-semibold text-foreground">Giải trình chuyên môn của Creator đối với {resourceLabel} này</label>
                      <textarea
                      id="instructor-relevance-statement"
                      className="min-h-20 w-full rounded-xl border border-input bg-background/80 p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      value={instructorRelevanceStatement}
                      onChange={(event) => setInstructorRelevanceStatement(event.target.value)}
                      placeholder={`Mô tả kinh nghiệm thực tế, dự án đã làm hoặc chuyên môn trực tiếp chứng minh năng lực giảng dạy nội dung ${resourceLabel} này...`}
                    />
                    <p className="mt-1 text-xs text-muted-foreground">Thông tin này được công khai trên trang chi tiết {resourceLabel} để học viên đối chiếu với {isContent ? 'mục tiêu' : 'outcomes'}.</p>
                  </div>
                  {!isContent && (
                    <CourseOutcomeMappingEditor
                      contentOnly={publishInput.completionMode === 'CONTENT_ONLY'}
                      courseId={course.id}
                      outcomes={outcomesText.split('\n').map((item) => item.trim()).filter(Boolean)}
                      lessons={flatLessons.map(({ lesson }) => ({ id: lesson.id, title: lesson.title }))}
                      value={outcomeMappings}
                      revision={assessmentRevision}
                      onChange={(mappings) => {
                        setOutcomeMappings(mappings);
                        setRequiredAssessmentKeys([...new Set(mappings.flatMap((mapping) => mapping.assessmentVersionIds))]);
                      }}
                    />
                  )}
                </div>
                </fieldset>
                {currentPublishPreflight && (
                  <div role="status" aria-live="polite" className={`rounded-xl border p-4 text-sm shadow-xs ${currentPublishPreflight.ready ? 'border-emerald-300/80 bg-emerald-50/70 text-emerald-900' : 'border-amber-300/80 bg-amber-50/70 text-amber-950'}`}>
                    <p className="font-semibold">{currentPublishPreflight.ready ? 'Publisher xác nhận đã sẵn sàng' : 'Publisher yêu cầu chỉnh sửa trước khi xuất bản'}</p>
                    {currentPublishPreflight.ready
                      ? <p className="mt-1 text-xs">{isContent
                        ? 'Đã kiểm tra bài học chính. Kiểm tra readiness chưa tạo phiên bản Content.'
                        : `Đã kiểm tra ${currentPublishPreflight.lessonCount ?? 0} bài học và ${currentPublishPreflight.assessmentCount ?? 0} assessment. Kiểm tra readiness chưa tạo Course version.`}</p>
                      : <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">{currentPublishPreflight.blockers.map((blocker, index) => <li key={`${blocker.code}-${index}`}>{safeCreatorPublishBlocker(blocker.code)}</li>)}</ul>}
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" className="rounded-xl font-semibold bg-white/70 shadow-xs" onClick={() => void handleCheckPublisherReadiness()} disabled={checkingPublishReadiness || publishing}>
                    {checkingPublishReadiness ? <Loader2 className="mr-2 size-4 animate-spin" /> : <CheckCircle2 className="mr-2 size-4 text-primary" />}
                    Kiểm tra readiness theo Publisher
                  </Button>
                  <Button type="button" variant="outline" className="rounded-xl font-semibold bg-white/70 shadow-xs" onClick={() => void saveAuthoringDraft()} disabled={draftLocked || savingStep || publishing || checkingPublishReadiness}>
                    {savingStep ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}
                    {isContent ? 'Lưu thông tin xuất bản' : 'Lưu bản nháp cam kết và mapping'}
                  </Button>
                </div>
                <div className="rounded-xl border border-white/70 bg-white/70 p-4 text-sm shadow-xs">
                  <p className="font-semibold text-foreground">Chi tiết</p>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                    <span>Tổng bài học: {flatLessons.length}</span>
                    <span>Bài trả phí: {flatLessons.filter(({ lesson }) => !lesson.isFree).length}</span>
                    <span>Trạng thái hiện tại: {course.status || 'DRAFT'}</span>
                    <span>Giá dự kiến sau lần phát hành này: {Number(price || 0).toLocaleString('vi-VN')} đ</span>
                    {course.status === 'PUBLISHED' && Number(price || 0) !== Number(course.price || 0) && (
                      <span>Giá đang công khai: {Number(course.price || 0).toLocaleString('vi-VN')} đ; giá mới chờ publish thành công.</span>
                    )}
                  </div>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-white/50 pt-4">
                  <Button variant="outline" asChild className="rounded-xl font-semibold gap-1.5 h-12 bg-white/70 shadow-xs">
                    <Link href={`${resourceEditorPath}/detail`} target="_blank">
                      <Eye className="size-4" /> Xem trang Preview {resourceLabel}
                    </Link>
                  </Button>

                  {!isContent && course.status === 'PUBLISHED' && (
                    <Button variant="outline" asChild className="rounded-xl font-semibold gap-1.5 h-12 bg-white/70 shadow-xs">
                      <Link href={`/courses/${course.slug}`} target="_blank">
                        <ExternalLink className="size-4" /> Xem trang công khai
                      </Link>
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            {directCreatorPublication ? (
              <CreatorDirectPublishPanel
                resourceKind={course.creatorResourceKind === 'SKILL' ? 'SKILL' : course.creatorResourceKind === 'CONTENT' ? 'CONTENT' : 'COURSE'}
                resourceTitle={course.title}
                draftRevision={course.draftRevision || 0}
                isPublished={course.status === 'PUBLISHED'}
                readinessItems={publisherReadinessItems}
                checkingReadiness={checkingPublishReadiness}
                onCheckReadiness={handleCheckPublisherReadiness}
                onPublish={handleSubmitForReview}
              />
            ) : (
              <CreatorReviewPanel
                courseId={course.id}
                courseTitle={course.title}
                draftRevision={course.draftRevision || 0}
                activeSubmission={activeSubmission}
                submissions={submissionWorkflow?.submissions || []}
                readinessItems={reviewReadinessItems}
                promiseInput={publishInput.promise}
                thumbnail={publishInput.thumbnail}
                onRefresh={async () => { await loadWizardData(); }}
                onSubmit={handleSubmitForReview}
                completionMode={publishInput.completionMode}
                requiredAssessmentKeys={publishInput.requiredAssessmentKeys}
                outcomeMappings={publishInput.outcomeMappings}
              />
            )}

            {mappingCourseVersionId && (
              <CreatorItemMappingPanel
                courseId={course.id}
                courseTitle={course.title}
                courseVersionId={mappingCourseVersionId}
                resourceLabel={resourceLabel}
              />
            )}

            <div className="flex justify-between">
              <Button variant="outline" onClick={() => void handlePrevious()} className="rounded-xl font-bold gap-2">
                <ArrowLeft className="size-4" /> Quay lại
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* ── Modals ── */}
      <CreateCategoryModal open={showCategoryModal} onClose={() => setShowCategoryModal(false)} onSuccess={handleCategoryCreated} />
    </div>
  );
}
