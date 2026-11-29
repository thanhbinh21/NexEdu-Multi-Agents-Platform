import { expect, it } from 'vitest';
import { researchBackupClaimSchema, researchStepIntentV2Schema, startResearchInputV1Schema, researchPlanV2Schema } from '../src/learning-research.js';

it('accepts a natural research request and preserves mixed report requirements without a mode', () => {
  const input = startResearchInputV1Schema.parse({ requestId: '11111111-1111-4111-8111-111111111111',
    goal: 'Compare storage, design the application and recommend learning skills', additionalContext: 'Two developers, six weeks',
    consent: { accepted: true, profileVersion: 'research-v1', termsVersion: 'research-v1' } });
  expect(input.researchMode).toBeUndefined();
  expect(input.additionalContext).toBe('Two developers, six weeks');
  const plan = researchPlanV2Schema.parse({ version: 2, researchMode: 'GENERAL_RESEARCH',
    outputProfile: { includeArchitectureBlueprint: true, includeComparisonMatrix: true, includeSkillLinks: true },
    subQuestions: [{ questionId: 'q1', question: 'Which database?', desiredEvidenceKind: 'COMPARISON' }],
    queries: ['storage comparison'], publisherFamilies: ['postgresql-docs'] });
  expect(plan.outputProfile).toEqual({ includeArchitectureBlueprint: true, includeComparisonMatrix: true, includeSkillLinks: true });
  expect(startResearchInputV1Schema.safeParse({ ...input, additionalContext: 'x'.repeat(2001) }).success).toBe(false);
});

it('persists a portable DeepSeek research intent while rejecting unknown providers', () => {
  const intent = { requestId: '11111111-1111-4111-8111-111111111111', stepId: 'plan-1', phase: 'PLAN', logicalRevision: 1,
    attemptOrdinal: 1, basisHash: 'a'.repeat(64), taskWorkflowEpoch: 1, resourceRevision: 1,
    asOf: '2026-11-28T00:00:00Z', effectiveDeadlineAt: '2026-11-28T00:01:00Z', inputHash: 'b'.repeat(64),
    sourcePolicyVersion: 'research-v2', providerPin: 'deepseek' };
  expect(researchStepIntentV2Schema.parse(intent).providerPin).toBe('deepseek');
  expect(researchStepIntentV2Schema.safeParse({ ...intent, providerPin: 'unknown-gateway' }).success).toBe(false);
});

it('preserves portable DeepSeek backup provenance and historical claims', () => {
  const claim = { version: 1, fromInferenceEpoch: 1, toInferenceEpoch: 2,
    sourceRequestId: '11111111-1111-4111-8111-111111111111', backupRootRequestId: '22222222-2222-4222-8222-222222222222',
    provider: 'deepseek', reasonCode: 'PROVIDER_UNAVAILABLE', state: 'CLAIMED', claimedAt: '2026-11-28T00:00:00Z' };
  for (const provider of ['deepseek', 'groq', 'openrouter']) {
    expect(researchBackupClaimSchema.parse({ ...claim, provider }).provider).toBe(provider);
  }
  expect(researchBackupClaimSchema.safeParse({ ...claim, provider: 'unknown-gateway' }).success).toBe(false);
});
