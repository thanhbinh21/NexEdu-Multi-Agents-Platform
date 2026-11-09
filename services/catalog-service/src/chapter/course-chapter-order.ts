import { ConflictException } from '@nestjs/common';
import { CreatorSkillCompositionSchema, type CreatorSkillComposition } from '@lms/types';

type ChapterOrderRow = { id: string; order: number };

export function planCourseChapterReorder(input: {
  chapters: ChapterOrderRow[];
  orderedChapterIds: string[];
  composition: unknown;
}): { chapterOrder: ChapterOrderRow[]; composition: CreatorSkillComposition } {
  const parsedComposition = CreatorSkillCompositionSchema.safeParse(
    input.composition === undefined ? { schemaVersion: 1, imports: [] } : input.composition,
  );
  if (!parsedComposition.success) {
    throw new ConflictException('Course Skill composition metadata is invalid; reload the latest draft before reordering chapters.');
  }

  const currentChapters = [...input.chapters].sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
  const currentIds = new Set(currentChapters.map((chapter) => chapter.id));
  const requestedIds = input.orderedChapterIds;
  if (requestedIds.length !== currentChapters.length
    || new Set(requestedIds).size !== requestedIds.length
    || requestedIds.some((id) => !currentIds.has(id))) {
    throw new ConflictException('Course chapters changed; reload the latest draft before reordering chapters.');
  }

  const importedSectionIds = new Map<string, { sourceSkillId: string; sectionIds: string[] }>();
  for (const entry of parsedComposition.data.imports) {
    const sectionIds = entry.targetSectionKeys.map((key) => {
      if (!key.startsWith('section:')) {
        throw new ConflictException('Course Skill composition contains an invalid section reference.');
      }
      return key.slice('section:'.length);
    });
    if (new Set(sectionIds).size !== sectionIds.length
      || sectionIds.some((id) => !currentIds.has(id) || importedSectionIds.has(id))) {
      throw new ConflictException('Course Skill composition no longer matches its chapters; reload the latest draft before reordering.');
    }
    for (const id of sectionIds) importedSectionIds.set(id, { sourceSkillId: entry.sourceSkillId, sectionIds });
  }

  const blocks: Array<{ id: string; chapterIds: string[]; sourceSkillId?: string }> = [];
  const addedSkills = new Set<string>();
  for (const chapter of currentChapters) {
    const imported = importedSectionIds.get(chapter.id);
    if (!imported) {
      blocks.push({ id: `chapter:${chapter.id}`, chapterIds: [chapter.id] });
      continue;
    }
    if (addedSkills.has(imported.sourceSkillId)) continue;
    addedSkills.add(imported.sourceSkillId);
    blocks.push({ id: `skill:${imported.sourceSkillId}`, chapterIds: imported.sectionIds, sourceSkillId: imported.sourceSkillId });
  }

  const blockByChapterId = new Map<string, (typeof blocks)[number]>();
  for (const block of blocks) for (const id of block.chapterIds) blockByChapterId.set(id, block);
  const visitedBlocks = new Set<string>();
  for (let offset = 0; offset < requestedIds.length;) {
    const block = blockByChapterId.get(requestedIds[offset]);
    if (!block || visitedBlocks.has(block.id)
      || requestedIds.slice(offset, offset + block.chapterIds.length).some((id, index) => id !== block.chapterIds[index])) {
      throw new ConflictException('A Skill must stay together with its chapters in the Course curriculum. Reload the latest draft and move the whole Skill block.');
    }
    visitedBlocks.add(block.id);
    offset += block.chapterIds.length;
  }

  const positionByChapterId = new Map(requestedIds.map((id, index) => [id, index]));
  const imports = [...parsedComposition.data.imports].sort((left, right) => {
    const leftPosition = positionByChapterId.get(left.targetSectionKeys[0].slice('section:'.length)) ?? Number.MAX_SAFE_INTEGER;
    const rightPosition = positionByChapterId.get(right.targetSectionKeys[0].slice('section:'.length)) ?? Number.MAX_SAFE_INTEGER;
    return leftPosition - rightPosition;
  });

  return {
    chapterOrder: requestedIds.map((id, order) => ({ id, order })),
    composition: { schemaVersion: 1, imports },
  };
}
