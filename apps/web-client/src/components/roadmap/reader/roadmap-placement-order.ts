import type { Roadmap, RoadmapPlacement } from '@lms/types';
import { orderedRoadmapGroups } from '../roadmap-group-order';

type PlacementRoadmap = Pick<Roadmap, 'groups' | 'placements'>;

export function orderedRoadmapPlacements(roadmap: PlacementRoadmap): RoadmapPlacement[] {
  return orderedRoadmapGroups(roadmap.groups).flatMap(group =>
    roadmap.placements
      .filter(placement => placement.groupId === group.id)
      .sort((a, b) => a.order - b.order),
  );
}
