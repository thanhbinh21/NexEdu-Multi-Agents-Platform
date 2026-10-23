import type { CreatorSkillComposition } from '@lms/types';
import type { ChapterDto } from '@/app/actions/instructor';

export interface CourseChapterGroup {
  id: string;
  chapterIds: string[];
  movable: boolean;
  sourceSkillId?: string;
  sourceSkillTitle?: string;
}

export function groupCourseChapters(
  chapters: Pick<ChapterDto, 'id' | 'title'>[],
  composition?: CreatorSkillComposition | null,
): {
  groups: CourseChapterGroup[];
  groupByChapterId: Map<string, CourseChapterGroup>;
  isConsistent: boolean;
} {
  const chapterIds = new Set(chapters.map((chapter) => chapter.id));
  const importBySectionId = new Map<string, CreatorSkillComposition['imports'][number]>();
  let isConsistent = true;

  for (const entry of composition?.imports ?? []) {
    const sectionIds = entry.targetSectionKeys.map((key) => key.startsWith('section:') ? key.slice('section:'.length) : '');
    if (sectionIds.some((id) => !id || !chapterIds.has(id) || importBySectionId.has(id))) {
      isConsistent = false;
      break;
    }
    for (const id of sectionIds) importBySectionId.set(id, entry);
  }

  const groups: CourseChapterGroup[] = [];
  if (isConsistent) {
    const visitedSkills = new Set<string>();
    for (const chapter of chapters) {
      const entry = importBySectionId.get(chapter.id);
      if (!entry) {
        groups.push({ id: `chapter:${chapter.id}`, chapterIds: [chapter.id], movable: true });
      } else if (!visitedSkills.has(entry.sourceSkillId)) {
        visitedSkills.add(entry.sourceSkillId);
        groups.push({
          id: `skill:${entry.sourceSkillId}`,
          chapterIds: entry.targetSectionKeys.map((key) => key.slice('section:'.length)),
          movable: true,
          sourceSkillId: entry.sourceSkillId,
          sourceSkillTitle: entry.sourceSkillTitle,
        });
      }
    }
  } else {
    for (const chapter of chapters) groups.push({ id: `chapter:${chapter.id}`, chapterIds: [chapter.id], movable: false });
  }

  const groupByChapterId = new Map<string, CourseChapterGroup>();
  for (const group of groups) for (const id of group.chapterIds) groupByChapterId.set(id, group);
  return { groups, groupByChapterId, isConsistent };
}

export function moveCourseChapterGroup(
  groups: CourseChapterGroup[],
  groupIndex: number,
  direction: -1 | 1,
): string[] | null {
  const targetIndex = groupIndex + direction;
  if (groups.some((group) => !group.movable) || groupIndex < 0 || groupIndex >= groups.length
    || targetIndex < 0 || targetIndex >= groups.length) return null;

  const reordered = [...groups];
  [reordered[groupIndex], reordered[targetIndex]] = [reordered[targetIndex], reordered[groupIndex]];
  return reordered.flatMap((group) => group.chapterIds);
}
