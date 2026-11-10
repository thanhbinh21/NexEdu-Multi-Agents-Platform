import crypto from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveApprovedSources, SourcePolicyError } from '../../src/modules/creator-assistance/draft-assistance/source-policy.js';

const ownerId = 'creator-owner';
const excerpt = 'Synthetic reviewed excerpt: clients retry only after checking the request result.';
const reference = {
  title: 'Retry reference',
  uri: 'https://example.test/retry',
  version: 'v1',
  locator: '§2.1',
  reviewedAt: '2026-10-01T00:00:00.000Z',
  useBasis: 'ORIGINAL_PLATFORM_CONTENT',
  attribution: 'NexEdu synthetic source',
};
const referenceId = 'b57b4a5fcdd53d1fff7ee19612b0675997cecb5db9316dc1bfed6e6b7fa8bb37';
const excerptHash = 'f87a5a7ad40e52b430da90dfd64a53348c2611d89cb009bd8fff2822bdd27b32';
const baselineFields = {
  summary: 'The request result controls whether a retry is safe.',
  mentalModel: 'A retry is a new attempt that can duplicate work if the original result is unknown.',
  examples: ['Check the response before repeating the request.'],
  counterexamples: ['Do not retry a non-idempotent request blindly.'],
  misconceptions: ['A client timeout does not prove the server rolled back.'],
  tradeoffs: ['Backoff reduces pressure but increases completion time.'],
  verificationCues: ['Inspect request IDs and server results before retrying.'],
};
const baselineFieldsHash = 'cbbd8cf7808dda1eb96a08f4fde1c52006db30c78ff7e0b8934fab7804903151';

function source(overrides: Record<string, unknown> = {}) {
  return {
    ...reference,
    aiProcessing: {
      authority: 'NEXEDU_EDITORIAL',
      reviewerId: 'editor-1',
      reviewedAt: '2026-10-02T00:00:00.000Z',
      dataClass: 'PUBLIC_REVIEWED_RIGHTS_VERIFIED',
      excerpt,
      excerptHash,
      referenceId,
      externalProcessingAllowed: true,
      providers: ['gemini', 'groq'],
      rightsConfirmed: true,
      ownerId,
      grantedBy: ownerId,
      grantedAt: '2026-10-03T00:00:00.000Z',
    },
    ...overrides,
  };
}

function request(overrides: Record<string, unknown> = {}) {
  return [{ title: reference.title, uri: reference.uri, version: reference.version, locator: reference.locator, excerpt, ...overrides }];
}

function resolve(unitSources: unknown[], requestedBundle: unknown[], options: { developmentOnly?: boolean; ownerId?: string } = {}) {
  return resolveApprovedSources(unitSources, requestedBundle, {
    developmentOnly: options.developmentOnly ?? false,
    ownerId: options.ownerId ?? ownerId,
  });
}

function expectPolicyError(action: () => unknown, code: string) {
  try {
    action();
    throw new Error('Expected source policy to reject the request');
  } catch (error) {
    expect(error).toBeInstanceOf(SourcePolicyError);
    expect((error as SourcePolicyError).code).toBe(code);
  }
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('draft assistance source policy', () => {
  it('returns only the exact reviewed and owner-granted source snapshot', () => {
    const result = resolve([source()], request());

    expect(result.dataClass).toBe('PUBLIC_REVIEWED_RIGHTS_VERIFIED');
    expect(result.providers).toEqual(['gemini', 'groq']);
    expect(result.sources).toEqual([{
      sourceId: referenceId,
      title: reference.title,
      uri: reference.uri,
      version: reference.version,
      locator: reference.locator,
      excerpt,
      excerptHash,
    }]);
    expect(result).not.toHaveProperty('baselineFields');
  });

  it('rejects a client excerpt that differs from the reviewed snapshot', () => {
    expectPolicyError(() => resolve([source()], request({ excerpt: 'Poisoned client supplied text with an otherwise valid source ID.' })), 'SOURCE_EXCERPT_MISMATCH');
  });

  it('rejects client-supplied data classes or grant metadata', () => {
    expectPolicyError(() => resolve([source()], request({ dataClass: 'SYNTHETIC', aiProcessing: source().aiProcessing })), 'SOURCE_BUNDLE_INVALID');
  });

  it('rejects missing editorial review and a forged excerpt hash', () => {
    expectPolicyError(() => resolve([{ ...reference }], request()), 'SOURCE_GRANT_REQUIRED');
    expectPolicyError(() => resolve([source({ aiProcessing: { ...source().aiProcessing, excerptHash: '0'.repeat(64) } })], request()), 'SOURCE_GRANT_INVALID');
  });

  it('rejects a stale source identity when the pinned locator changes', () => {
    const staleReference = source({ locator: '§2.2' });
    expectPolicyError(() => resolve([staleReference], request()), 'SOURCE_NOT_PINNED');
  });

  it('requires source review, reusable rights, and attribution metadata', () => {
    expectPolicyError(() => resolve([source({ reviewedAt: '' })], request()), 'SOURCE_REVIEW_REQUIRED');
    expectPolicyError(() => resolve([source({ useBasis: 'REFERENCE_LINK_ONLY' })], request()), 'SOURCE_RIGHTS_REQUIRED');
    expectPolicyError(() => resolve([source({ useBasis: 'UNKNOWN' })], request()), 'SOURCE_RIGHTS_REQUIRED');
    expectPolicyError(() => resolve([source({ attribution: '  ' })], request()), 'SOURCE_RIGHTS_REQUIRED');
  });

  it('requires a separate grant bound to the pack owner', () => {
    expectPolicyError(() => resolve([source({ aiProcessing: { ...source().aiProcessing, grantedBy: null, grantedAt: null } })], request()), 'SOURCE_GRANT_REQUIRED');
    expectPolicyError(() => resolve([source({ aiProcessing: { ...source().aiProcessing, ownerId: 'another-owner' } })], request()), 'SOURCE_GRANT_OWNER_MISMATCH');
    expectPolicyError(() => resolve([source({ aiProcessing: { ...source().aiProcessing, grantedBy: 'another-owner' } })], request()), 'SOURCE_GRANT_OWNER_MISMATCH');
    expectPolicyError(() => resolve([source()], request(), { ownerId: 'another-owner' }), 'SOURCE_GRANT_OWNER_MISMATCH');
  });

  it('allows synthetic sources only in a development-only pack', () => {
    const synthetic = source({ aiProcessing: { ...source().aiProcessing, dataClass: 'SYNTHETIC' } });
    expectPolicyError(() => resolve([synthetic], request()), 'SOURCE_CLASS_FORBIDDEN');
    expect(resolve([synthetic], request(), { developmentOnly: true }).dataClass).toBe('SYNTHETIC');

    vi.stubEnv('NODE_ENV', 'production');
    expectPolicyError(() => resolve([synthetic], request(), { developmentOnly: true }), 'SOURCE_CLASS_FORBIDDEN');
  });

  it('rejects missing or mixed source data classes', () => {
    expectPolicyError(() => resolve([source({ aiProcessing: { ...source().aiProcessing, dataClass: undefined } })], request()), 'SOURCE_GRANT_INVALID');
    const publicSource = source();
    const syntheticSource = source({
      ...reference,
      title: 'Synthetic reference',
      uri: 'https://example.test/synthetic',
      version: 'v2',
      aiProcessing: { ...source().aiProcessing, dataClass: 'SYNTHETIC', referenceId: '930daaa7654ef33ffb76e5a09e2390dffb2ce821ff2744e8644e67e28f8bcb14' },
    });
    const secondRequest = { title: 'Synthetic reference', uri: 'https://example.test/synthetic', version: 'v2', locator: reference.locator, excerpt };
    expectPolicyError(() => resolve([publicSource, syntheticSource], [...request(), secondRequest], { developmentOnly: true }), 'SOURCE_CLASS_MIXED');
  });

  it('returns only baseline fields whose canonical schema and snapshot hash match', () => {
    const grant = { ...source().aiProcessing, baselineFields, baselineFieldsHash };
    const result = resolve([source({ aiProcessing: grant })], request());
    expect(result.baselineFields).toEqual(baselineFields);

    expectPolicyError(() => resolve([source({ aiProcessing: { ...grant, baselineFieldsHash: '0'.repeat(64) } })], request()), 'SOURCE_BASELINE_INVALID');
  });

  it('exposes only individually reviewed field snapshots after validating their field-bound hashes', () => {
    const reviewedValue = 'The request result controls whether a retry is safe.';
    const reviewedFields = [{
      field: 'summary',
      value: reviewedValue,
      valueHash: crypto.createHash('sha256').update(JSON.stringify(['summary', reviewedValue])).digest('hex'),
    }];
    const result = resolve([source({ aiProcessing: { ...source().aiProcessing, reviewedBaselineFields: reviewedFields } })], request());

    expect(result.reviewedBaselineFields).toEqual({ summary: reviewedValue });
    expect(result.reviewedBaselineFields).not.toHaveProperty('mentalModel');
    expectPolicyError(() => resolve([source({ aiProcessing: {
      ...source().aiProcessing,
      reviewedBaselineFields: [{ ...reviewedFields[0], valueHash: '0'.repeat(64) }],
    } })], request()), 'SOURCE_GRANT_INVALID');
  });

  it('enforces the per-source and aggregate excerpt caps before provider use', () => {
    const oversized = 'x'.repeat(8001);
    const oversizedGrant = source({ aiProcessing: { ...source().aiProcessing, excerpt: oversized, excerptHash: crypto.createHash('sha256').update(oversized).digest('hex') } });
    expectPolicyError(() => resolve([oversizedGrant], request({ excerpt: oversized })), 'SOURCE_BUNDLE_TOO_LARGE');

    const aggregateOversized = Array.from({ length: 8 }, () => ({ ...request()[0], excerpt: 'x'.repeat(3_100) }));
    expectPolicyError(() => resolve([source()], aggregateOversized), 'SOURCE_BUNDLE_TOO_LARGE');
  });
});
