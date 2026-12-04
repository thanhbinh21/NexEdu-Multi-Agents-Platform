import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/** Creator acceptance uses normal runtime and synthetic accounts; retain no credential-bearing artifacts. */
export default defineConfig({
  ...base,
  testMatch: [
    'admin-creator-application-decision.spec.ts',
    'creator-course-authoring-draft.spec.ts',
    'creator-course-library.spec.ts',
    'creator-practice-submissions.spec.ts',
    'creator-curriculum-assessment.spec.ts',
    'creator-course-isolation.spec.ts',
    'creator-version-access.spec.ts',
    'creator-public-catalog.spec.ts',
    'creator-video-upload-recovery.spec.ts',
    'creator-ai-transcription.spec.ts',
    'creator-learning-path-workflow.spec.ts',
    'creator-path-full-ui.spec.ts',
    'creator-qa-faq-workflow.spec.ts',
    'creator-content-learning-analytics.spec.ts',
    'creator-onboarding-lifecycle-acceptance.spec.ts',
    'creator-revenue-safety.spec.ts',
    'creator-metadata-assistance.spec.ts',
    'creator-thumbnail-editing.spec.ts',
  ],
  preserveOutput: 'never',
  use: { ...base.use, trace: 'off', video: 'off', screenshot: 'off' },
});
