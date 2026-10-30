import { describe, expect, it } from 'vitest';
import { deriveAgentTaskId } from '../../src/ai/agent-task-id';

const requestId = 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a21';
const actorOne = 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a23';
const actorTwo = 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a24';

describe('deriveAgentTaskId', () => {
  it('is stable for one actor/request pair and distinct across owners', () => {
    const first = deriveAgentTaskId(actorOne, requestId);
    expect(first).toBe(deriveAgentTaskId(actorOne, requestId));
    expect(first).not.toBe(deriveAgentTaskId(actorTwo, requestId));
    expect(first).not.toBe(deriveAgentTaskId(actorOne, 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a22'));
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
  });

  it('rejects unvalidated actor or request identifiers', () => {
    expect(() => deriveAgentTaskId('learner-1', requestId)).toThrow(/INVALID_AGENT_TASK_ID_INPUT/u);
    expect(() => deriveAgentTaskId(actorOne, 'request-1')).toThrow(/INVALID_AGENT_TASK_ID_INPUT/u);
  });
});
