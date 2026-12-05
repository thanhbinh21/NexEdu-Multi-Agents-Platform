import { parseCreatorContentDocument, type CreatorContentDocument } from '@lms/types';
import { getCourseById, getCourseVersionById, type CourseBasicInfo, type CourseVersionInfo } from '../../infrastructure/clients/course-client.js';

export type CreatorPracticeSource = {
  document: CreatorContentDocument;
  courseVersionId: string;
  lessonVersionId: string;
};

/** A practice update grants no access to the newer primary lesson. */
export function matchPracticeSource(pinned: CourseVersionInfo, source: CourseVersionInfo): CreatorPracticeSource | null {
  if (source.courseId !== pinned.courseId || !['PUBLISHED', 'RETIRED'].includes(source.status)) return null;
  try {
    const pinnedDocument = parseCreatorContentDocument(pinned.creatorContentDocument);
    const document = parseCreatorContentDocument(source.creatorContentDocument);
    if (document.lesson.stableLessonKey !== pinnedDocument.lesson.stableLessonKey) return null;
    const pinnedLesson = pinned.sections.flatMap(section => section.lessons).find(lesson => lesson.stableLessonKey === document.lesson.stableLessonKey);
    const sourceLesson = source.sections.flatMap(section => section.lessons).find(lesson => lesson.stableLessonKey === document.lesson.stableLessonKey);
    return pinnedLesson && sourceLesson ? { document, courseVersionId: source.id, lessonVersionId: sourceLesson.id } : null;
  } catch { return null; }
}

export async function latestPublishedPracticeSource(course: CourseBasicInfo, pinned: CourseVersionInfo): Promise<CreatorPracticeSource | null> {
  if (course.creatorResourceKind !== 'CONTENT' || course.status !== 'PUBLISHED' || course.servingStatus !== 'AVAILABLE'
    || !course.activeVersionId || course.activeVersionId === pinned.id) return null;
  const latest = await getCourseVersionById(course.activeVersionId).catch(() => null);
  if (!latest || latest.id !== course.activeVersionId || latest.status !== 'PUBLISHED') return null;
  return matchPracticeSource(pinned, latest);
}

export async function authorizedPracticeSource(courseId: string, pinnedVersionId: string, sourceVersionId: string, sourceLessonId: string) {
  const [course, pinned, source] = await Promise.all([
    getCourseById(courseId, { throwOnUnavailable: true }),
    getCourseVersionById(pinnedVersionId, { throwOnUnavailable: true }),
    getCourseVersionById(sourceVersionId, { throwOnUnavailable: true }),
  ]);
  if (!course || course.id !== courseId || course.creatorResourceKind !== 'CONTENT' || course.servingStatus !== 'AVAILABLE'
    || !pinned || pinned.id !== pinnedVersionId || pinned.courseId !== courseId
    || !source || source.id !== sourceVersionId || source.courseId !== courseId) return null;
  const resolved = matchPracticeSource(pinned, source);
  if (!resolved || resolved.lessonVersionId !== sourceLessonId) return null;
  return { ...resolved, course };
}
