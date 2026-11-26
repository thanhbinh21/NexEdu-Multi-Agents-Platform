import { COMPANION_BOUNDS } from '@lms/types';

// Owner-side admission identity; provider execution policy belongs to AI Service.
export const AI_POLICY = {
  operator: {
    approvalVersion: 'operator-gemini-development-v1',
    publicGoalCatalog: {
      approvalVersion: 'operator-public-goal-catalog-gemini-3.5-flash-lite-development-v1',
      policyVersion: 'operator-public-goal-catalog-v1',
      purpose: 'PUBLIC_GOAL_CATALOG',
      profileVersion: 'part3-gemini35-free-v1',
    },
    version: 'part2-development-fixture-v1',
    manifestVersion: 'part2-public-skills-v2',
    profileVersion: 'part2-gemini-free-v1',
    taskTtlMs: 86_400_000,
  },
  companion: {
    approvalVersion: 'companion-general-v1',
    profileVersion: 'companion-general-live-dev-v1',
    termsVersion: 'companion-free-general-20261024-v1',
    policyVersion: 'student-public-general-free-v1',
    sourceUse: 'AUTHORIZED_CONTEXT',
    contextPolicy: {
      maxRefs: 3,
      lanes: { public: true, ownedRoadmap: true, enrolledLesson: true },
      policyVersion: 'companion-context-authorized-v1',
    },
    practicePolicy: {
      maxQuestions: 5,
      modes: ['MCQ', 'SHORT_ANSWER'],
      generalEnabled: false,
      contextualEnabled: false,
      policyVersion: 'companion-practice-off-v1',
    },
    imagePolicy: {
      enabled: false,
      termsVersion: 'companion-image-purpose-off-v1',
      profileVersion: 'companion-image-profile-off-v1',
    },
    payloadRetentionDays: COMPANION_BOUNDS.payloadRetentionDays,
    metadataRetentionDays: COMPANION_BOUNDS.metadataRetentionDays,
  },
} as const;
