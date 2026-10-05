import { describe, expect, it, vi, beforeEach } from 'vitest';
const mock = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock('../../src/draft-assistance/text-provider-v4.js', () => ({ DraftTextProviderAdapterV4: class { generate = mock.generate; } }));
import { verifyGroundedClaims } from '../../src/draft-assistance/grounded-entailment-v4.js';
const source = { sourceId: 'a'.repeat(64), title: 'Synthetic', uri: 'https://example.com/http', version: 'v1', locator: 'p1', excerpt: 'A timeout does not establish that the server rejected the write.', excerptHash: 'b'.repeat(64) };
const claim = { claimId: 'c1', text: 'A timeout proves rejection.', supports: [{ sourceId: source.sourceId, version: 'v1', locator: 'p1', quote: source.excerpt }] };
const args = { claims: [claim], sources: [source], dataClassification: 'SYNTHETIC' as const, candidate: { provider: 'gemini' as const, model: 'test-model', apiKey: 'fake-test-key' }, timeoutMs: 5000 };
const result = (status: string, ids = ['c1']) => ({ text: JSON.stringify({ verdicts: ids.map(claimId => ({ claimId, status })) }), provider: 'gemini', model: 'test-model', usage: {}, rateLimits: {}, attemptCount: 1, attempts: [{ provider: 'gemini', model: 'test-model', code: 'OK', status: 200, latencyMs: 1 }] });
beforeEach(() => mock.generate.mockReset());
describe('bounded owner entailment gate v4', () => {
  it('rejects unsupported and uncertain semantics despite exact quote membership', async () => {
    for (const status of ['UNSUPPORTED', 'UNCERTAIN']) {
      mock.generate.mockResolvedValue(result(status));
      await expect(verifyGroundedClaims(args)).rejects.toMatchObject({
        code: 'GROUNDING_FAIL', attemptCount: 1,
        diagnostic: { stage: 'SEMANTIC_SUPPORT', reason: status === 'UNSUPPORTED' ? 'VERIFIER_UNSUPPORTED' : 'VERIFIER_UNCERTAIN' },
      });
    }
  });
  it('rejects changed source/version/locator before any provider request', async () => {
    await expect(verifyGroundedClaims({ ...args, claims: [{ ...claim, supports: [{ ...claim.supports[0], version: 'v2' }] }] })).rejects.toMatchObject({
      code: 'GROUNDING_FAIL', attemptCount: 0,
      diagnostic: { stage: 'CITATION_VALIDATION', reason: 'SOURCE_VERSION_MISMATCH' },
    });
    expect(mock.generate).not.toHaveBeenCalled();
  });
  it('rejects missing, duplicate and foreign verdict IDs without accepting partial support', async () => {
    for (const ids of [[], ['c1', 'c1'], ['other']]) {
      mock.generate.mockResolvedValue(result('SUPPORTED', ids));
      await expect(verifyGroundedClaims(args)).rejects.toMatchObject({ code: 'GROUNDING_FAIL' });
    }
  });
  it('pins verification to the generating provider without retry or cross-provider rescue', async () => {
    mock.generate.mockResolvedValue(result('SUPPORTED'));
    await expect(verifyGroundedClaims(args)).resolves.toMatchObject({ attemptCount: 1 });
    expect(mock.generate).toHaveBeenCalledWith(expect.objectContaining({ candidates: [args.candidate], retry503: false, responseMode: 'JSON_OBJECT' }));
  });
  it('classifies malformed verifier JSON without exposing provider output', async () => {
    mock.generate.mockResolvedValue({ ...result('SUPPORTED'), text: '{"verdicts":[]}' });
    await expect(verifyGroundedClaims(args)).rejects.toMatchObject({
      code: 'GROUNDING_FAIL', attemptCount: 1,
      diagnostic: { stage: 'SEMANTIC_SUPPORT', reason: 'VERIFIER_OUTPUT_INVALID' },
    });
  });
});
