import { describe, expect, it } from 'vitest';
import { AI_POLICY } from '../../src/modules/agent-owner/policies/ai-policy.js';

describe('Learning AI policy', () => {
  it('keeps authorized context lanes available and practice provider purposes off', () => {
    expect(AI_POLICY.companion.sourceUse).toBe('AUTHORIZED_CONTEXT');
    expect(AI_POLICY.companion.contextPolicy.lanes).toEqual({ public: true, ownedRoadmap: true, enrolledLesson: true });
    expect(AI_POLICY.companion.practicePolicy).toMatchObject({ generalEnabled: false, contextualEnabled: false });
  });
});
