import type { ResearchViewV1 } from '@lms/types';

export type ResearchCancelTarget = Pick<ResearchViewV1, 'id' | 'revision'>;

export function isCurrentResearchCancelTarget(target: ResearchCancelTarget, task: ResearchViewV1): boolean {
  return task.canCancel && task.id === target.id && task.revision === target.revision;
}
