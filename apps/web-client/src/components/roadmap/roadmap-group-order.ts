import type { RoadmapGroup } from '@lms/types';

/** Group order is scoped to siblings. Keep each parent's block next to its descendants. */
export function orderedRoadmapGroups(groups: RoadmapGroup[]): RoadmapGroup[] {
  const sorted = [...groups].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const seen = new Set<string>();
  const result: RoadmapGroup[] = [];
  function visit(group: RoadmapGroup) {
    if (seen.has(group.id)) return;
    seen.add(group.id); result.push(group);
    sorted.filter(child => child.parentId === group.id).forEach(visit);
  }
  sorted.filter(group => !group.parentId || !groups.some(parent => parent.id === group.parentId)).forEach(visit);
  sorted.forEach(visit);
  return result;
}
