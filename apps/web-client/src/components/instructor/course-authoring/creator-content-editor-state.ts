import { CreatorContentDocumentSchema, CreatorContentPracticeSchema, type CreatorContentDocument, type CreatorContentPractice } from '@lms/types';
import type { CourseDto, LessonDto } from '@/app/actions/instructor/types';
import { getAllowlistedYoutubeVideoId } from '@/lib/learning/lesson-media-delivery';

export type ContentWizardStep = 1 | 2 | 3 | 4 | 5;

export interface ContentWizardStepDefinition {
  id: ContentWizardStep;
  key: 'basics' | 'main' | 'attachments' | 'practices' | 'transcript';
  title: string;
  shortTitle: string;
  required: boolean;
}

export const CONTENT_WIZARD_STEPS: readonly ContentWizardStepDefinition[] = [
  { id: 1, key: 'basics', title: 'Thông tin cơ bản', shortTitle: 'Thông tin', required: true },
  { id: 2, key: 'main', title: 'Nội dung chính', shortTitle: 'Nội dung chính', required: true },
  { id: 3, key: 'attachments', title: 'PDF đính kèm', shortTitle: 'PDF đính kèm', required: false },
  { id: 4, key: 'practices', title: 'Bài thực hành', shortTitle: 'Thực hành', required: false },
  { id: 5, key: 'transcript', title: 'Transcript / Script', shortTitle: 'Transcript / Script', required: false },
] as const;

export type ContentStepStatus = 'complete' | 'incomplete' | 'optional' | 'not_applicable';

export interface ContentVideoMetadata {
  mediaAssetId: string;
  filename: string;
  mimeType: string;
  size: number;
  status: 'UPLOADING' | 'CONFIRMING' | 'UPLOADED' | 'PROCESSING' | 'READY' | 'FAILED';
  progress?: number;
}

export interface ContentEditorValues {
  title: string;
  description: string;
  level: CourseDto['level'];
  language: string;
  format: 'VIDEO' | 'ARTICLE';
  articleSource: 'TEXT' | 'PDF';
  body: string;
  pdf: { mediaAssetId: string; filename: string } | null;
  videoKind: 'MEDIA' | 'YOUTUBE';
  mediaAssetId: string;
  youtubeUrl: string;
  attachments: CreatorContentDocument['attachments'];
}

export interface LocalContentDraftSnapshot {
  version: 1;
  baseRevision: number;
  creationKey?: string;
  practices?: CreatorContentPractice[];
  values: ContentEditorValues;
  savedAt: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const MULTILINE_CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const DUMMY_LESSON_ID = '00000000-0000-4000-8000-000000000001';

const VIDEO_FORMAT_LABELS: Record<string, string> = {
  'video/mp4': 'MP4',
  'video/webm': 'WebM',
  'video/quicktime': 'MOV',
  'video/x-msvideo': 'AVI',
};

export function normalizeContentWizardStep(value: unknown): ContentWizardStep {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return 1;
  const rounded = Math.trunc(numeric);
  if (rounded <= 1) return 1;
  if (rounded >= 5) return 5;
  return rounded as ContentWizardStep;
}

export function formatFileSizeVi(bytes?: number | null): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return 'Chưa rõ dung lượng';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const formatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
  if (bytes < 1024 * 1024) return `${formatter.format(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${formatter.format(bytes / (1024 * 1024))} MB`;
  return `${formatter.format(bytes / (1024 * 1024 * 1024))} GB`;
}

export function formatVideoFormatLabel(mimeType?: string | null, filename?: string | null): string {
  const normalizedMime = mimeType?.trim().toLowerCase() ?? '';
  const mapped = VIDEO_FORMAT_LABELS[normalizedMime];
  if (mapped) return `${mapped} (${normalizedMime})`;
  const ext = filename?.split('.').pop()?.trim().toUpperCase();
  if (ext && normalizedMime) return `${ext} (${normalizedMime})`;
  if (normalizedMime) return normalizedMime;
  if (ext) return ext;
  return 'Video';
}

export function contentEditorValues(course?: CourseDto, primary?: LessonDto): ContentEditorValues {
  const draft = course?.authoringDraft;
  if (draft?.creatorContentPartial) return draft.creatorContentPartial.values;
  const document = draft?.creatorContentDocument;
  const lesson = document?.lesson;
  return {
    title: draft?.metadata?.title ?? document?.title ?? course?.title ?? '',
    description: draft?.metadata?.description ?? document?.description ?? course?.description ?? '',
    level: draft?.metadata?.level ?? course?.level ?? 'BEGINNER',
    language: draft?.promise?.language ?? 'vi',
    format: draft?.creatorContentFormat ?? course?.contentFormat ?? (lesson?.format === 'ARTICLE' ? 'ARTICLE' : 'VIDEO'),
    articleSource: lesson?.format === 'ARTICLE' && lesson.source.kind === 'PDF' ? 'PDF' : 'TEXT',
    body: lesson?.format === 'ARTICLE' && lesson.source.kind === 'TEXT' ? lesson.source.body : primary?.content ?? '',
    pdf: lesson?.format === 'ARTICLE' && lesson.source.kind === 'PDF' ? lesson.source : null,
    videoKind: lesson?.format === 'VIDEO' ? lesson.source.kind : primary?.sourceType === 'YOUTUBE' ? 'YOUTUBE' : 'MEDIA',
    mediaAssetId: lesson?.format === 'VIDEO' && lesson.source.kind === 'MEDIA' ? lesson.source.mediaAssetId : primary?.mediaAssetId ?? '',
    youtubeUrl: lesson?.format === 'VIDEO' && lesson.source.kind === 'YOUTUBE' ? lesson.source.url : primary?.videoUrl ?? '',
    attachments: document?.attachments ?? [],
  };
}

export function practiceIsSaved(practice: CreatorContentPractice, saved: CreatorContentPractice[]) {
  const previous = saved.find((item) => item.key === practice.key);
  return Boolean(previous && practiceMatchesSnapshot(practice, previous));
}

export function practiceMatchesSnapshot(
  practice: CreatorContentPractice,
  snapshot: CreatorContentPractice,
): boolean {
  const practiceMaterials = practice.starterMaterials ?? [];
  const snapshotMaterials = snapshot.starterMaterials ?? [];

  return practice.key === snapshot.key
    && practice.title.trim() === snapshot.title.trim()
    && practice.prompt.trim() === snapshot.prompt.trim()
    && practice.successCriteria.length === snapshot.successCriteria.length
    && practice.successCriteria.every((criterion, index) => criterion.trim() === snapshot.successCriteria[index]?.trim())
    && (practice.hint ?? '').trim() === (snapshot.hint ?? '').trim()
    && (practice.solution ?? '').trim() === (snapshot.solution ?? '').trim()
    && practiceMaterials.length === snapshotMaterials.length
    && practiceMaterials.every((material, index) => material.title.trim() === snapshotMaterials[index]?.title.trim()
      && material.mediaAssetId === snapshotMaterials[index]?.mediaAssetId);
}

export function validateContentStep(
  step: ContentWizardStep,
  values: ContentEditorValues,
  practices: CreatorContentPractice[],
  savedPractices: CreatorContentPractice[],
  transcriptDirty = false,
): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};

  if (step === 1) {
    const title = values.title.trim();
    const description = values.description.trim();
    if (title.length < 3 || title.length > 150 || CONTROL_CHARS.test(title)) {
      errors.title = 'Tên Content cần từ 3 đến 150 ký tự hợp lệ.';
    }
    if (description.length < 10 || description.length > 4000 || MULTILINE_CONTROL_CHARS.test(description)) {
      errors.description = 'Mô tả cần từ 10 đến 4.000 ký tự hợp lệ.';
    }
  } else if (step === 2) {
    if (values.format === 'VIDEO') {
      if (values.videoKind === 'MEDIA') {
        if (!UUID_PATTERN.test(values.mediaAssetId)) {
          errors.video = 'Hãy tải video lên trước khi tiếp tục.';
        }
      } else {
        const trimmedUrl = values.youtubeUrl.trim();
        if (!trimmedUrl || !getAllowlistedYoutubeVideoId(trimmedUrl)) {
          errors.video = 'Hãy nhập đường dẫn YouTube HTTPS hợp lệ.';
        }
      }
    } else if (values.articleSource === 'TEXT') {
      const body = values.body.trim();
      if (body.length < 1 || body.length > 100_000 || MULTILINE_CONTROL_CHARS.test(body)) {
        errors.body = 'Bài đọc cần từ 1 đến 100.000 ký tự hợp lệ.';
      }
    } else if (!values.pdf || !UUID_PATTERN.test(values.pdf.mediaAssetId) || !values.pdf.filename.trim()) {
      errors.pdf = 'Hãy chọn một tệp PDF hợp lệ làm bài đọc.';
    }
  } else if (step === 3) {
    const attachmentIds = values.attachments.map((item) => item.mediaAssetId);
    const hasDuplicates = new Set(attachmentIds).size !== attachmentIds.length;
    const allValid = values.attachments.length <= 10
      && !hasDuplicates
      && values.attachments.every((item) =>
        UUID_PATTERN.test(item.mediaAssetId)
        && item.title.trim().length >= 2
        && item.filename.trim().length >= 1,
      );
    if (!allValid) {
      errors.attachments = 'Kiểm tra tên và tệp PDF đính kèm (tối đa 10 tệp, không trùng lặp).';
    }
  } else if (step === 4) {
    if (practices.length > 0) {
      const hasInvalid = practices.some((practice, order) => !CreatorContentPracticeSchema.safeParse({ ...practice, order }).success);
      if (hasInvalid) {
        errors.practice = 'Bài thực hành còn thông tin chưa hợp lệ. Hãy kiểm tra và lưu từng bài.';
      } else {
        const pendingIndex = practices.findIndex((practice) => !practiceIsSaved(practice, savedPractices));
        if (pendingIndex >= 0) {
          errors.practice = `Bài thực hành ${pendingIndex + 1} chưa lưu. Hãy lưu bài thực hành trước khi hoàn tất Content.`;
        }
      }
    }
  } else if (step === 5 && values.format === 'VIDEO' && transcriptDirty) {
    errors.transcript = 'Transcript còn chỉnh sửa chưa lưu. Hãy lưu hoặc hủy chỉnh sửa Transcript trước khi hoàn tất.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function getContentStepStatuses(
  values: ContentEditorValues,
  practices: CreatorContentPractice[],
  savedPractices: CreatorContentPractice[],
  transcriptDirty = false,
  hasSavedTranscript = false,
): Record<ContentWizardStep, ContentStepStatus> {
  const step1 = validateContentStep(1, values, practices, savedPractices, transcriptDirty).valid;
  const step2 = validateContentStep(2, values, practices, savedPractices, transcriptDirty).valid;
  const step3 = validateContentStep(3, values, practices, savedPractices, transcriptDirty).valid;
  const step4Valid = validateContentStep(4, values, practices, savedPractices, transcriptDirty).valid;

  return {
    1: step1 ? 'complete' : 'incomplete',
    2: step2 ? 'complete' : 'incomplete',
    3: !step3 ? 'incomplete' : values.attachments.length > 0 ? 'complete' : 'optional',
    4: practices.length === 0 ? 'optional' : step4Valid ? 'complete' : 'incomplete',
    5: values.format !== 'VIDEO'
      ? 'not_applicable'
      : transcriptDirty
        ? 'incomplete'
        : hasSavedTranscript
          ? 'complete'
          : 'optional',
  };
}

export function findFirstInvalidStep(
  values: ContentEditorValues,
  practices: CreatorContentPractice[],
  savedPractices: CreatorContentPractice[],
  transcriptDirty = false,
): ContentWizardStep | null {
  for (const { id } of CONTENT_WIZARD_STEPS) {
    if (!validateContentStep(id, values, practices, savedPractices, transcriptDirty).valid) {
      return id;
    }
  }
  return null;
}

export function buildContentDocument(values: ContentEditorValues, lessonId: string, practices: CreatorContentPractice[]): {
  document: CreatorContentDocument | null;
  errors: Record<string, string>;
} {
  const effectiveLessonId = UUID_PATTERN.test(lessonId) ? lessonId : DUMMY_LESSON_ID;
  const source = values.format === 'VIDEO'
    ? values.videoKind === 'MEDIA' ? { kind: 'MEDIA', mediaAssetId: values.mediaAssetId } : { kind: 'YOUTUBE', url: values.youtubeUrl.trim() }
    : values.articleSource === 'PDF' ? { kind: 'PDF', ...values.pdf } : { kind: 'TEXT', body: values.body };
  const parsed = CreatorContentDocumentSchema.safeParse({
    title: values.title, description: values.description,
    lesson: { stableLessonKey: `lesson:${effectiveLessonId}`, title: values.title, format: values.format, source },
    attachments: values.attachments,
    practice: practices.map((item, order) => ({ ...item, order })),
  });
  if (parsed.success) return { document: parsed.data, errors: {} };
  const errors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const field = String(issue.path[0]);
    if (field === 'title') errors.title = 'Tên Content cần từ 3 đến 150 ký tự hợp lệ.';
    else if (field === 'description') errors.description = 'Mô tả cần từ 10 đến 4.000 ký tự hợp lệ.';
    else if (field === 'lesson') {
      const target = values.format === 'VIDEO' ? 'video' : values.articleSource === 'TEXT' ? 'body' : 'pdf';
      errors[target] = target === 'video' ? 'Hãy tải video hoặc nhập đường dẫn YouTube HTTPS hợp lệ.'
        : target === 'body' ? 'Bài đọc cần từ 1 đến 100.000 ký tự hợp lệ.' : 'Hãy chọn một tệp PDF hợp lệ làm bài đọc.';
    } else if (field === 'practice') errors.practice = 'Bài thực hành còn thông tin chưa hợp lệ. Hãy kiểm tra và lưu từng bài.';
    else if (field === 'attachments') errors.attachments = 'Kiểm tra tên và tệp PDF đính kèm (tối đa 10 tệp, không trùng lặp).';
  }
  return { document: null, errors };
}

export function contentDraftStorageKey(accountId: string, courseId?: string): string {
  return `nexedu:creator:content-draft:v1:${accountId}:${courseId || 'new'}`;
}

export function readLocalContentDraft(key: string): LocalContentDraftSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalContentDraftSnapshot>;
    if (parsed?.version !== 1 || typeof parsed.baseRevision !== 'number' || !parsed.values || typeof parsed.values !== 'object') {
      return null;
    }
    return parsed as LocalContentDraftSnapshot;
  } catch {
    return null;
  }
}

export function writeLocalContentDraft(key: string, snapshot: LocalContentDraftSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors so editing remains unblocked.
  }
}

export function clearLocalContentDraft(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage cleanup errors.
  }
}
