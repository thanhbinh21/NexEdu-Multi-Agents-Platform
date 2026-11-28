import { expect, it } from 'vitest';
import { researchBackupClaimSchema, researchStepIntentV2Schema } from '../src/learning-research.js';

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
