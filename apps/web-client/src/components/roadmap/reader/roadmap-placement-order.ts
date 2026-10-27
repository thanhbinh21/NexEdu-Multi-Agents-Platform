import type { Roadmap, RoadmapPlacement } from '@lms/types';
import { orderedRoadmapGroups } from '../roadmap-group-order';

type PlacementRoadmap = Pick<Roadmap, 'groups' | 'branches' | 'placements'>;

export function orderedRoadmapPlacements(roadmap: PlacementRoadmap): RoadmapPlacement[] {
  return orderedRoadmapGroups(roadmap.groups).flatMap(group => {
    const placements = roadmap.placements.filter(placement => placement.groupId === group.id);
    return [
      ...placements.filter(placement => !placement.branchId).sort((a, b) => a.order - b.order),
      ...roadmap.branches.flatMap(branch =>
        placements.filter(placement => placement.branchId === branch.id).sort((a, b) => a.order - b.order),
      ),
    ];
  });
}
