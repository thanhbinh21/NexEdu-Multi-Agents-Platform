import type {
  RoadmapItem,
  RoadmapItemCoreIdea,
  RoadmapItemExample,
  RoadmapItemPractice,
  RoadmapItemReviewQuestion,
  RoadmapLearningReference,
} from '../../../packages/types/src/roadmap.js';

export interface Wave1ItemEnrichment {
  itemId: string;
  extraSources?: string[];
  extraCoreIdeas?: RoadmapItemCoreIdea[];
  extraLearningReferences?: RoadmapLearningReference[];
  extraExamples?: RoadmapItemExample[];
  extraReviewQuestions: RoadmapItemReviewQuestion[];
  extraPractice: RoadmapItemPractice[];
}

const DEFAULT_RATIONALE =
  'Câu hỏi yêu cầu giải thích cơ chế, áp dụng vào tình huống thực tế, nhận diện failure mode, cân nhắc trade-off và đề xuất kiểm chứng; đáp án gắn trực tiếp với core idea.';

function mergeUniqueStrings(existing: string[], extra?: string[]): string[] {
  if (!extra?.length) return existing;
  return [...new Set([...existing, ...extra])];
}

export function applyWave1ItemEnrichments(
  items: RoadmapItem[],
  patches: Wave1ItemEnrichment[],
): RoadmapItem[] {
  const byId = new Map(patches.map(p => [p.itemId, p]));
  return items.map(item => {
    const patch = byId.get(item.id);
    if (!patch) return item;
    const nextSourceIds = mergeUniqueStrings(item.content.sourceIds, patch.extraSources);
    const provSourceIds = mergeUniqueStrings(item.provenance.sourceIds, patch.extraSources);
    const existingRefs = item.content.learningReferences ?? [];
    const seenRefSources = new Set(existingRefs.map(r => r.sourceId));
    const mergedRefs = [
      ...existingRefs,
      ...(patch.extraLearningReferences ?? []).filter(r => !seenRefSources.has(r.sourceId)),
    ];
    return {
      ...item,
      content: {
        ...item.content,
        sourceIds: nextSourceIds,
        coreIdeas: [...item.content.coreIdeas, ...(patch.extraCoreIdeas ?? [])],
        learningReferences: mergedRefs.length ? mergedRefs : item.content.learningReferences,
        examples: [...(item.content.examples ?? []), ...(patch.extraExamples ?? [])],
        reviewQuestionRationale: item.content.reviewQuestionRationale ?? DEFAULT_RATIONALE,
        reviewQuestions: [...(item.content.reviewQuestions ?? []), ...patch.extraReviewQuestions],
        practice: [...(item.content.practice ?? []), ...patch.extraPractice],
      },
      provenance: {
        ...item.provenance,
        sourceIds: provSourceIds,
        accessedAt: patch.extraSources?.length ? '2026-12-10' : item.provenance.accessedAt,
      },
    };
  });
}
