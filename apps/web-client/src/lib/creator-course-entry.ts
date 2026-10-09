import type { CreatorContentSnapshot } from '@lms/types';

type CreatorCourseEntryInput = {
  courseVersionId?: string | null;
  requestedCreatorVersionId?: string | null;
  requestedCreatorResourceKey?: string | null;
  creatorContent?: CreatorContentSnapshot | null;
};

type CreatorCourseEntry =
  | { status: 'continue' }
  | { status: 'invalid' }
  | { status: 'redirect'; lessonId: string };

export function resolveCreatorCourseEntry(input: CreatorCourseEntryInput): CreatorCourseEntry {
  const { courseVersionId, requestedCreatorVersionId, requestedCreatorResourceKey, creatorContent } = input;
  if (!requestedCreatorVersionId && !requestedCreatorResourceKey) return { status: 'continue' };

  if (!requestedCreatorVersionId || courseVersionId !== requestedCreatorVersionId || creatorContent?.format !== 'SINGLE_VIDEO') {
    return { status: 'invalid' };
  }

  if (requestedCreatorResourceKey && !creatorContent.resources.some((resource) => resource.key === requestedCreatorResourceKey)) {
    return { status: 'invalid' };
  }

  if (!requestedCreatorResourceKey) return { status: 'continue' };

  const primaryLessonId = creatorContent.primaryLessonKey.startsWith('lesson:')
    ? creatorContent.primaryLessonKey.slice('lesson:'.length)
    : '';
  return primaryLessonId ? { status: 'redirect', lessonId: primaryLessonId } : { status: 'invalid' };
}
