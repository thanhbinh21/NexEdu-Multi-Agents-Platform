import { CreatorContentDocumentSchema, type CreatorContentDocument, type CreatorContentPractice } from '@lms/types';
import type { CourseDto, LessonDto } from '@/app/actions/instructor/types';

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

export function contentEditorValues(course?: CourseDto, primary?: LessonDto): ContentEditorValues {
  const draft = course?.authoringDraft;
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

export function buildContentDocument(values: ContentEditorValues, lessonId: string, practices: CreatorContentPractice[]): {
  document: CreatorContentDocument | null;
  errors: Record<string, string>;
} {
  const source = values.format === 'VIDEO'
    ? values.videoKind === 'MEDIA' ? { kind: 'MEDIA', mediaAssetId: values.mediaAssetId } : { kind: 'YOUTUBE', url: values.youtubeUrl.trim() }
    : values.articleSource === 'PDF' ? { kind: 'PDF', ...values.pdf } : { kind: 'TEXT', body: values.body };
  const parsed = CreatorContentDocumentSchema.safeParse({
    title: values.title, description: values.description,
    lesson: { stableLessonKey: `lesson:${lessonId}`, title: values.title, format: values.format, source },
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
