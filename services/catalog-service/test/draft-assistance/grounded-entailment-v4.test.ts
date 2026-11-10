import { describe, expect, it, vi } from 'vitest';
import { serviceBodyHash } from '@lms/nestjs-common';
import { verifyGroundedClaims } from '../../src/modules/creator-assistance/draft-assistance/grounded-entailment-v4.js';

const source = {
  sourceId: 'a'.repeat(64), title: 'Synthetic', uri: 'https://example.com/http', version: 'v1', locator: 'p1',
  excerpt: 'A timeout does not establish that the server rejected the write.', excerptHash: 'b'.repeat(64),
};
const claim = { claimId: 'c1', text: 'A timeout proves rejection.', supports: [{
  sourceId: source.sourceId, version: 'v1', locator: 'p1', quote: source.excerpt,
}] };
const requestId = '96d73db1-1c8d-4e91-8d77-b8f77a11c9d0';
const profile = {
  capability: 'draft-assistance' as const, configured: true, enabled: true, provider: 'gemini', model: 'gemini-3.5-flash-lite',
  routeVersion: 'draft-route-v1', profileVersion: 'draft-profile-v1', termsVersion: 'draft-terms-v1',
  disclosure: 'Draft text is sent for verification.', maxOutputTokens: 2_000,
};
const args = { claims: [claim], sources: [source], requestId, profile, deadlineAt: new Date(Date.now() + 15_000) };

function fakeAi(text: string) {
  const generateCapability = vi.fn(async (request: { requestId: string }) => ({
    requestId: request.requestId,
    status: 'SETTLED' as const,
    usage: { inputTokens: 12, outputTokens: 4 },
    result: { text, model: profile.model, providerCalls: 1 },
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  }));
  return { generateCapability };
}

const verdicts = (status: string, ids = ['c1']) => JSON.stringify({ verdicts: ids.map(claimId => ({ claimId, status })) });

describe('owner entailment gate through the keyless capability client', () => {
  it('rejects unsupported and uncertain semantics despite exact quote membership', async () => {
    for (const status of ['UNSUPPORTED', 'UNCERTAIN']) {
      const ai = fakeAi(verdicts(status));
      await expect(verifyGroundedClaims({ ...args, ai: ai as never })).rejects.toMatchObject({
        code: 'GROUNDING_FAIL', attemptCount: 1,
        diagnostic: { stage: 'SEMANTIC_SUPPORT', reason: status === 'UNSUPPORTED' ? 'VERIFIER_UNSUPPORTED' : 'VERIFIER_UNCERTAIN' },
      });
    }
  });

  it('rejects a changed source version before making a capability request', async () => {
    const ai = fakeAi(verdicts('SUPPORTED'));
    await expect(verifyGroundedClaims({
      ...args, ai: ai as never, claims: [{ ...claim, supports: [{ ...claim.supports[0]!, version: 'v2' }] }],
    })).rejects.toMatchObject({ code: 'GROUNDING_FAIL', attemptCount: 0, diagnostic: { stage: 'CITATION_VALIDATION', reason: 'SOURCE_VERSION_MISMATCH' } });
    expect(ai.generateCapability).not.toHaveBeenCalled();
  });

  it('rejects missing, duplicate and foreign verdict IDs without accepting partial support', async () => {
    for (const ids of [[], ['c1', 'c1'], ['other']]) {
      const ai = fakeAi(verdicts('SUPPORTED', ids));
      await expect(verifyGroundedClaims({ ...args, ai: ai as never })).rejects.toMatchObject({ code: 'GROUNDING_FAIL' });
    }
  });

  it('uses a stable central request identity and the fixed draft schema without provider details', async () => {
    const ai = fakeAi(verdicts('SUPPORTED'));
    await expect(verifyGroundedClaims({ ...args, ai: ai as never })).resolves.toMatchObject({
      model: profile.model, providerCalls: 1, usage: { inputTokens: 12, outputTokens: 4 },
    });
    const request = ai.generateCapability.mock.calls[0]![0];
    expect(request).toMatchObject({
      purpose: 'draft-assistance', resource: { kind: 'DRAFT_PROPOSAL', id: requestId },
      provenance: { source: 'COURSE_FACADE' }, inputSchema: 'draft.assistance.v1', dataPolicy: 'GENERAL',
      options: { maxOutputTokens: 1_000 },
    });
    expect(request.requestId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
    expect(request.requestId).toBe((await verifyGroundedClaims({ ...args, ai: fakeAi(verdicts('SUPPORTED')) as never })).requestId);
    expect(request.inputHash).toBe(serviceBodyHash(request.input));
    expect(request.input.prompt).toContain('Check factual entailment');
  });

  it('fails closed for the disabled draft profile and sanitizes malformed verifier output', async () => {
    const ai = fakeAi('not json');
    await expect(verifyGroundedClaims({ ...args, ai: ai as never, profile: { ...profile, enabled: false, maxOutputTokens: 0 } }))
      .rejects.toMatchObject({ code: 'GROUNDING_FAIL', attemptCount: 0, diagnostic: { reason: 'VERIFIER_UNCERTAIN' } });
    expect(ai.generateCapability).not.toHaveBeenCalled();
    await expect(verifyGroundedClaims({ ...args, ai: ai as never }))
      .rejects.toMatchObject({ code: 'GROUNDING_FAIL', attemptCount: 1, diagnostic: { reason: 'VERIFIER_OUTPUT_INVALID' } });
  });
});
