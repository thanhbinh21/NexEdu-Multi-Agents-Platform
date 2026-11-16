import { describe, expect, it } from 'vitest';
import { AI_POLICY, invalidAiEnvironmentKeys } from '../../src/modules/agent-owner/policies/ai-policy.js';

describe('Learning AI policy', () => {
  it('keeps authorized context lanes available and practice provider purposes off', () => {
    expect(AI_POLICY.companion.sourceUse).toBe('AUTHORIZED_CONTEXT');
    expect(AI_POLICY.companion.contextPolicy.lanes).toEqual({ public: true, ownedRoadmap: true, enrolledLesson: true });
    expect(AI_POLICY.companion.practicePolicy).toMatchObject({ generalEnabled: false, contextualEnabled: false });
  });

  it('does not validate provider-owned Companion configuration in Learning', () => {
    expect(invalidAiEnvironmentKeys({
      NEXEDU_COMPANION_CONTEXT_PUBLIC_ENABLED: 'true',
      NEXEDU_COMPANION_PROVIDER: 'gemini',
    })).toEqual([]);
  });

  it('accepts only the separately approved public Goal/Catalog Operator profile ID', () => {
    expect(invalidAiEnvironmentKeys({
      NEXEDU_OPERATOR_APPROVED_POLICY: 'operator-public-goal-catalog-gemini-3.5-flash-lite-development-v1',
    })).not.toContain('NEXEDU_OPERATOR_APPROVED_POLICY');
    expect(invalidAiEnvironmentKeys({ NEXEDU_OPERATOR_APPROVED_POLICY: 'unapproved-profile' }))
      .toContain('NEXEDU_OPERATOR_APPROVED_POLICY');
  });
});
