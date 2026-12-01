import type {
  CreatorContentDocument,
  CreatorSkillCompositionEntry,
  CreatorSkillImportResult,
} from '@lms/types';

type SourceLesson = {
  id: string;
  stableLessonKey: string;
  title: string;
  order: number;
  type: 'VIDEO' | 'ARTICLE';
  videoSource: 'UPLOAD' | 'YOUTUBE' | null;
  mediaAssetId: string | null;
  videoUrl: string | null;
  content: string | null;
  duration: number;
  isFree: boolean;
  completionRule?: unknown;
};

type SourceSkillVersion = {
  course: {
    id: string;
    title: string;
    instructorId: string;
    creatorResourceKind: string;
    status: string;
  };
  version: {
    id: string;
    versionNumber: number;
    status: string;
    sourceFingerprint: string;
    price: number | string;
    sections: Array<{
      id: string;
      title: string;
      order: number;
      lessons: SourceLesson[];
    }>;
  };
};

type ImportedSkill = Pick<CreatorSkillCompositionEntry, 'sourceSkillId' | 'sourceVersionId' | 'targetSectionKeys'>;

export class CreatorSkillImportError extends Error {
  constructor(readonly code: string, message: string, readonly statusCode = 409) {
    super(message);
    this.name = 'CreatorSkillImportError';
  }
}

export function planCreatorSkillImport(input: {
  source: SourceSkillVersion;
  target: {
    courseId: string;
    instructorId: string;
    creatorResourceKind: string;
    price: number | string;
    draftPrice: number | string | null;
    importedSkills: ImportedSkill[];
  };
  replaceExisting: boolean;
  startingSectionOrder?: number;
  createId: () => string;
}): {
  sections: CreatorSkillImportResult['sections'];
  compositionEntry: CreatorSkillCompositionEntry;
  replacedSectionKeys: string[];
} {
  const { source, target } = input;
  if (source.course.creatorResourceKind !== 'SKILL') {
    throw new CreatorSkillImportError('SOURCE_NOT_SKILL', 'Chỉ có thể thêm Skill đã xuất bản vào Course.', 422);
  }
  if (source.course.instructorId !== target.instructorId) {
    throw new CreatorSkillImportError('SKILL_OWNER_MISMATCH', 'Chỉ có thể thêm Skill của cùng Creator.', 404);
  }
  if (source.course.status !== 'PUBLISHED' || !['PUBLISHED', 'RETIRED'].includes(source.version.status)) {
    throw new CreatorSkillImportError('SKILL_VERSION_UNAVAILABLE', 'Chỉ có thể thêm phiên bản Skill đã được xuất bản.', 409);
  }
  if (target.creatorResourceKind !== 'COURSE') {
    throw new CreatorSkillImportError('TARGET_NOT_COURSE', 'Skill chỉ có thể được thêm vào một Course.', 422);
  }
  const targetPrice = Number(target.draftPrice ?? target.price);
  if (Number(source.version.price) > 0 && targetPrice <= 0) {
    throw new CreatorSkillImportError('PREMIUM_SKILL_REQUIRES_PREMIUM_COURSE', 'Skill trả phí chỉ có thể được thêm vào Course có trả phí.', 422);
  }
  if (!source.version.sourceFingerprint) {
    throw new CreatorSkillImportError('SKILL_FINGERPRINT_MISSING', 'Không xác minh được phiên bản Skill nguồn.', 409);
  }

  const existing = target.importedSkills.find((entry) => entry.sourceSkillId === source.course.id);
  if (existing && !input.replaceExisting) {
    throw new CreatorSkillImportError('SKILL_ALREADY_INCLUDED', 'Skill này đã có trong Course. Chọn cập nhật snapshot để dùng phiên bản khác.', 409);
  }
  if (!existing && input.replaceExisting) {
    throw new CreatorSkillImportError('SKILL_IMPORT_NOT_FOUND', 'Không tìm thấy snapshot Skill cần cập nhật.', 409);
  }
  if (existing?.sourceVersionId === source.version.id) {
    throw new CreatorSkillImportError('SKILL_VERSION_ALREADY_INCLUDED', 'Course đã dùng đúng phiên bản Skill này.', 409);
  }

  const sourceSections = [...source.version.sections].sort((left, right) => left.order - right.order);
  if (sourceSections.length === 0 || sourceSections.some((section) => section.lessons.length === 0)) {
    throw new CreatorSkillImportError('SKILL_HAS_NO_LESSONS', 'Skill cần có ít nhất một bài học hợp lệ trước khi đưa vào Course.', 422);
  }

  let nextSectionOrder = input.startingSectionOrder ?? 0;
  const targetSectionKeys: string[] = [];
  const targetLessonKeys: string[] = [];
  const sections = sourceSections.map((sourceSection) => {
    const sectionId = input.createId();
    targetSectionKeys.push(`section:${sectionId}`);
    const lessons = [...sourceSection.lessons]
      .sort((left, right) => left.order - right.order)
      .map((lesson, index) => {
        if (!lesson.stableLessonKey || (lesson.type === 'ARTICLE' && !lesson.content?.trim())) {
          throw new CreatorSkillImportError('SKILL_LESSON_INVALID', 'Skill có bài học chưa đủ nội dung để nhập.', 422);
        }
        if (lesson.type === 'VIDEO' && lesson.videoSource === 'UPLOAD' && !lesson.mediaAssetId) {
          throw new CreatorSkillImportError('SKILL_VIDEO_NOT_BOUND', 'Video tải lên chưa có media asset hợp lệ.', 422);
        }
        if (lesson.type === 'VIDEO' && lesson.videoSource === 'YOUTUBE' && !lesson.videoUrl) {
          throw new CreatorSkillImportError('SKILL_VIDEO_NOT_BOUND', 'Video YouTube chưa có địa chỉ nguồn hợp lệ.', 422);
        }
        if (lesson.type === 'VIDEO' && !lesson.videoSource) {
          throw new CreatorSkillImportError('SKILL_VIDEO_NOT_BOUND', 'Không xác minh được nguồn video của Skill.', 422);
        }
        const lessonId = input.createId();
        targetLessonKeys.push(`lesson:${lessonId}`);
        return {
          id: lessonId,
          title: lesson.title,
          order: index,
          duration: lesson.duration,
          sourceType: lesson.type === 'VIDEO' ? lesson.videoSource! : 'UPLOAD',
          videoUrl: lesson.type === 'VIDEO' && lesson.videoSource === 'YOUTUBE' ? lesson.videoUrl : null,
          mediaAssetId: lesson.type === 'VIDEO' && lesson.videoSource === 'UPLOAD' ? lesson.mediaAssetId : null,
          content: lesson.content,
          isFree: lesson.isFree,
        } satisfies CreatorSkillImportResult['sections'][number]['lessons'][number];
      });
    const result = {
      id: sectionId,
      title: `${source.course.title} — ${sourceSection.title}`,
      order: nextSectionOrder++,
      lessons,
    };
    return result;
  });

  return {
    sections,
    compositionEntry: {
      sourceSkillId: source.course.id,
      sourceSkillTitle: source.course.title,
      sourceVersionId: source.version.id,
      sourceVersionNumber: source.version.versionNumber,
      sourceFingerprint: source.version.sourceFingerprint,
      targetSectionKeys,
      targetLessonKeys,
    },
    replacedSectionKeys: existing?.targetSectionKeys ?? [],
  };
}

export function planCreatorContentImport(input: {
  source: { id: string; title: string; instructorId: string; draftRevision: number; sourceFingerprint: string; document: CreatorContentDocument };
  target: { instructorId: string; creatorResourceKind: string; price: number | string; draftPrice: number | string | null; importedSkills: ImportedSkill[] };
  replaceExisting: boolean;
  startingSectionOrder?: number;
  createId: () => string;
}) {
  const { source, target } = input;
  if (source.instructorId !== target.instructorId) throw new CreatorSkillImportError('CONTENT_OWNER_MISMATCH', 'Chỉ có thể dùng nội dung của chính bạn.', 404);
  if (target.creatorResourceKind !== 'COURSE') throw new CreatorSkillImportError('TARGET_NOT_COURSE', 'Noi dung chi duoc them vao khoa hoc.', 422);
  if (!source.sourceFingerprint) throw new CreatorSkillImportError('CONTENT_FINGERPRINT_MISSING', 'Chưa xác minh được nội dung đã lưu. Hãy tải lại rồi thử lại.', 409);
  const existing = target.importedSkills.find((entry) => entry.sourceSkillId === source.id);
  if (existing && !input.replaceExisting) throw new CreatorSkillImportError('CONTENT_ALREADY_INCLUDED', 'Nội dung này đã có trong khóa học.', 409);
  if (!existing && input.replaceExisting) throw new CreatorSkillImportError('CONTENT_IMPORT_NOT_FOUND', 'Không tìm thấy nội dung cần cập nhật.', 409);

  const sectionId = input.createId();
  const lessonId = input.createId();
  const lesson = source.document.lesson;
  const sourceType = lesson.format === 'VIDEO'
    ? lesson.source.kind === 'YOUTUBE' ? 'YOUTUBE' : 'UPLOAD'
    : 'UPLOAD';
  const section = {
    id: sectionId, title: source.title, order: input.startingSectionOrder ?? 0,
    lessons: [{
      id: lessonId, title: lesson.title, order: 0, duration: 0, sourceType,
      videoUrl: lesson.format === 'VIDEO' && lesson.source.kind === 'YOUTUBE' ? lesson.source.url : null,
      mediaAssetId: lesson.format === 'VIDEO' && lesson.source.kind === 'MEDIA' ? lesson.source.mediaAssetId : null,
      content: lesson.format === 'ARTICLE' && lesson.source.kind === 'TEXT' ? lesson.source.body : null,
      isFree: Number(target.draftPrice ?? target.price) === 0,
    } satisfies CreatorSkillImportResult['sections'][number]['lessons'][number]],
  };
  return {
    sections: [section],
    compositionEntry: {
      sourceKind: 'CONTENT' as const,
      sourceSkillId: source.id,
      sourceSkillTitle: source.title,
      sourceVersionId: source.id,
      sourceVersionNumber: source.draftRevision + 1,
      sourceDraftRevision: source.draftRevision,
      sourceFingerprint: source.sourceFingerprint,
      sourceContentDocument: source.document,
      targetSectionKeys: [`section:${sectionId}`],
      targetLessonKeys: [`lesson:${lessonId}`],
    },
    replacedSectionKeys: existing?.targetSectionKeys ?? [],
  };
}
