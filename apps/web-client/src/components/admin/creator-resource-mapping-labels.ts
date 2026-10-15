import type { RoadmapDataset } from '@lms/types';

export function getRoadmapMappingLabels(
  dataset: RoadmapDataset | undefined,
  targetItemId: string,
  outcomeIds: string[] = [],
) {
  const targetItem = dataset?.items.find((item) => item.id === targetItemId);

  return {
    itemTitle: targetItem?.title || 'Item không còn trong Roadmap hiện tại',
    outcomeLabels: outcomeIds.map(
      (outcomeId) => targetItem?.content.outcomes.find((outcome) => outcome.id === outcomeId)?.description
        || 'Kết quả không còn trong Roadmap hiện tại',
    ),
  };
}
