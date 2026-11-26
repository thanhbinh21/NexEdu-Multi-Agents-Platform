import { describe, expect, it } from 'vitest';
import type { ResearchViewV1 } from '@lms/types';
import { isCurrentResearchCancelTarget } from './research-cancel-target';

const task = { id: 'task-1', revision: 3, canCancel: true } as ResearchViewV1;

describe('research cancel target', () => {
  it('only confirms cancellation for the same cancellable task revision', () => {
    const target = { id: task.id, revision: task.revision };
    expect(isCurrentResearchCancelTarget(target, task)).toBe(true);
    expect(isCurrentResearchCancelTarget(target, { ...task, revision: 4 })).toBe(false);
    expect(isCurrentResearchCancelTarget(target, { ...task, canCancel: false })).toBe(false);
    expect(isCurrentResearchCancelTarget(target, { ...task, id: 'task-2' })).toBe(false);
  });
});
