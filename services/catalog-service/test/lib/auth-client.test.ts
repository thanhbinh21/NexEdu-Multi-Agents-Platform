import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkCreatorMutationEligibility, checkCurrentAccountAccess, fetchCreatorEligibility, fetchPublicCreators } from '../../src/infrastructure/clients/auth-client.js';

function authResponse(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

describe('Creator eligibility response contract', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['non-boolean success', { success: 'true', data: { eligible: true } }],
    ['missing eligible', { success: true, data: { role: 'CREATOR' } }],
    ['non-boolean eligible', { success: true, data: { eligible: 'true' } }],
  ])('returns unavailable for %s from the read helper', async (_label, body) => {
    fetchMock.mockResolvedValueOnce(authResponse(body));

    await expect(fetchCreatorEligibility('creator-1')).resolves.toBeNull();
  });

  it('preserves a valid negative eligibility result for callers that need to explain it', async () => {
    const eligibility = { eligible: false, role: 'CREATOR', applicationStatus: 'pending', applicationId: 'application-1' };
    fetchMock.mockResolvedValueOnce(authResponse({ success: true, code: 200, data: eligibility }));

    await expect(fetchCreatorEligibility('creator-1')).resolves.toEqual(eligibility);
  });

  it('denies a Creator applicant from preparing drafts before approval', async () => {
    const role = 'CREATOR';
    const eligibility = {
      eligible: false,
      role,
      accountStatus: 'ACTIVE',
      credentialStatus: 'REVOKED',
      credential: null,
      applicationStatus: 'pending',
      applicationId: 'application-1',
    };
    fetchMock.mockResolvedValueOnce(authResponse({ success: true, code: 200, data: eligibility }));

    await expect(checkCreatorMutationEligibility('creator-1', role, 'trace-draft'))
      .resolves.toMatchObject({ allowed: false, statusCode: 403 });
  });

  it('rejects the retired Instructor role without consulting Auth', async () => {
    await expect(checkCreatorMutationEligibility('creator-1', 'INSTRUCTOR', 'trace-retired-role'))
      .resolves.toMatchObject({ allowed: false, statusCode: 403 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('allows a currently eligible Creator using the authoritative eligibility response', async () => {
    fetchMock.mockResolvedValueOnce(authResponse({ success: true, code: 200, data: {
      eligible: true,
      role: 'CREATOR',
      accountStatus: 'ACTIVE',
      credentialStatus: 'ACTIVE',
      credential: { id: 'credential-1', status: 'ACTIVE' },
      applicationStatus: 'approved',
      applicationId: 'application-1',
    } }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR'))
      .resolves.toMatchObject({ allowed: true });
  });

  it('fails closed when eligibility claims ACTIVE without a persisted credential row', async () => {
    fetchMock.mockResolvedValueOnce(authResponse({ success: true, code: 200, data: {
      eligible: true,
      role: 'CREATOR',
      accountStatus: 'ACTIVE',
      credentialStatus: 'ACTIVE',
      credential: null,
      applicationStatus: 'approved',
      applicationId: 'application-1',
    } }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR'))
      .resolves.toMatchObject({ allowed: false });
  });

  it('denies an old Creator token when Auth now reports a different account role', async () => {
    fetchMock.mockResolvedValueOnce(authResponse({ success: true, code: 200, data: {
      eligible: false,
      role: 'STUDENT',
      accountStatus: 'ACTIVE',
      credentialStatus: 'REVOKED',
      credential: null,
      applicationStatus: 'not_submitted',
      applicationId: null,
    } }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR'))
      .resolves.toMatchObject({ allowed: false, statusCode: 403 });
  });

  it.each([
    ['missing current role', { eligible: true, accountStatus: 'ACTIVE', credentialStatus: 'ACTIVE', credential: { id: 'credential-1', status: 'ACTIVE' } }],
    ['missing account status', { eligible: true, role: 'CREATOR', credentialStatus: 'ACTIVE', credential: { id: 'credential-1', status: 'ACTIVE' } }],
    ['unknown account status', { eligible: true, role: 'CREATOR', accountStatus: 'PAUSED', credentialStatus: 'ACTIVE', credential: { id: 'credential-1', status: 'ACTIVE' } }],
    ['missing credential status', { eligible: true, role: 'CREATOR', accountStatus: 'ACTIVE', credential: { id: 'credential-1', status: 'ACTIVE' } }],
    ['missing credential shape', { eligible: true, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'ACTIVE' }],
    ['contradictory credential status', { eligible: true, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'ACTIVE', credential: { id: 'credential-1', status: 'REVOKED' } }],
    ['credential without persisted ID', { eligible: true, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'ACTIVE', credential: { id: ' ', status: 'ACTIVE' } }],
  ])('fails closed with 503 for %s', async (_label, data) => {
    fetchMock.mockResolvedValueOnce(authResponse({ success: true, code: 200, data }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR'))
      .resolves.toMatchObject({ allowed: false, statusCode: 503 });
  });

  it('denies a positive-looking response when Auth reports an inactive account', async () => {
    fetchMock.mockResolvedValueOnce(authResponse({ success: true, code: 200, data: {
      eligible: true,
      role: 'CREATOR',
      accountStatus: 'SUSPENDED',
      credentialStatus: 'ACTIVE',
      credential: { id: 'credential-1', status: 'ACTIVE' },
      applicationStatus: 'approved',
      applicationId: 'application-1',
    } }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR'))
      .resolves.toMatchObject({ allowed: false, statusCode: 403 });
  });

  it.each([
    ['non-boolean success', { success: 'true', data: { eligible: true } }],
    ['non-boolean eligible', { success: true, code: 200, data: { eligible: 'true' } }],
    ['missing API code', { success: true, data: { eligible: true, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'ACTIVE', credential: { id: 'credential-1', status: 'ACTIVE' } } }],
    ['mismatched API code', { success: true, code: 201, data: { eligible: true, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'ACTIVE', credential: { id: 'credential-1', status: 'ACTIVE' } } }],
  ])('fails closed with 503 for %s in a protected mutation decision', async (_label, body) => {
    fetchMock.mockResolvedValueOnce(authResponse(body));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-malformed'))
      .resolves.toMatchObject({ allowed: false, statusCode: 503 });
  });

  it('returns 403 for an explicit negative publish eligibility result', async () => {
    fetchMock.mockResolvedValueOnce(authResponse({ success: true, code: 200, data: {
      eligible: false,
      role: 'CREATOR',
      accountStatus: 'ACTIVE',
      credentialStatus: 'REVOKED',
      credential: null,
      applicationStatus: 'pending',
      applicationId: 'application-1',
    } }));

    await expect(checkCreatorMutationEligibility('creator-1', 'INSTRUCTOR', 'trace-pending'))
      .resolves.toMatchObject({ allowed: false, statusCode: 403 });
  });

  it.each([[404, 403], [401, 503], [403, 503], [429, 503], [500, 503]])(
    'maps Auth eligibility HTTP %i to mutation status %i', async (authStatus, expectedStatus) => {
      fetchMock.mockResolvedValueOnce(authResponse({}, authStatus));

      await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-http-status'))
        .resolves.toMatchObject({ allowed: false, statusCode: expectedStatus });
    },
  );

  it('blocks draft preparation when an explicit credential is inactive', async () => {
    fetchMock.mockResolvedValueOnce(authResponse({ success: true, code: 200, data: {
      eligible: false,
      role: 'CREATOR',
      accountStatus: 'ACTIVE',
      credentialStatus: 'REVOKED',
      credential: { id: 'credential-1', status: 'REVOKED' },
      applicationStatus: 'pending',
      applicationId: 'application-1',
    } }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-revoked-draft'))
      .resolves.toMatchObject({ allowed: false, statusCode: 403 });
  });
});

describe('public Creator projection response contract', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('preserves an available empty projection as distinct from an unavailable Auth response', async () => {
    fetchMock.mockResolvedValueOnce(authResponse({ success: true, code: 200, data: {
      creators: [], candidateCount: 0, truncated: false,
    } }));

    await expect(fetchPublicCreators('trace-empty')).resolves.toEqual({
      available: true, creatorIds: [], candidateCount: 0, truncated: false,
    });
  });

  it('accepts a complete capped projection and validates its exact count metadata', async () => {
    fetchMock.mockResolvedValueOnce(authResponse({ success: true, code: 200, data: {
      creators: [{ id: 'creator-1' }], candidateCount: 1, truncated: false,
    } }));

    await expect(fetchPublicCreators('trace-creators')).resolves.toEqual({
      available: true, creatorIds: ['creator-1'], candidateCount: 1, truncated: false,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://localhost:3001/internal/public-creators');
    expect(new Headers(fetchMock.mock.calls[0]?.[1].headers).get('x-trace-id')).toBe('trace-creators');
  });

  it('fails closed rather than treating a truncated public Creator projection as complete', async () => {
    fetchMock.mockResolvedValueOnce(authResponse({ success: true, code: 200, data: {
      creators: Array.from({ length: 500 }, (_, index) => ({ id: `creator-${index}` })),
      candidateCount: 501,
      truncated: true,
    } }));

    await expect(fetchPublicCreators('trace-truncated')).resolves.toEqual({
      available: false, reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE',
    });
  });

  it.each([
    ['malformed Creator row', { creators: [{ id: '' }], candidateCount: 1, truncated: false }],
    ['inconsistent count', { creators: [{ id: 'creator-1' }], candidateCount: 2, truncated: false }],
    ['inconsistent truncation', { creators: [], candidateCount: 501, truncated: false }],
    ['duplicate IDs', { creators: [{ id: 'creator-1' }, { id: 'creator-1' }], candidateCount: 2, truncated: false }],
  ])('fails closed for %s', async (_label, data) => {
    fetchMock.mockResolvedValueOnce(authResponse({ success: true, code: 200, data }));

    await expect(fetchPublicCreators('trace-malformed')).resolves.toMatchObject({ available: false });
  });

  it('fails closed when the Auth projection includes fields outside its public ID contract', async () => {
    fetchMock.mockResolvedValueOnce(authResponse({ success: true, code: 200, data: {
      creators: [{ id: 'creator-1', email: 'private@example.test' }], candidateCount: 1, truncated: false,
    } }));

    await expect(fetchPublicCreators()).resolves.toEqual({
      available: false, reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE',
    });
  });

  it('keeps Auth outage distinct from a valid empty result', async () => {
    fetchMock.mockResolvedValueOnce(authResponse({}, 503));

    await expect(fetchPublicCreators('trace-outage')).resolves.toEqual({
      available: false, reason: 'AUTH_ELIGIBILITY_PROJECTION_UNAVAILABLE',
    });
  });
});

describe('conditional Course playback account authorization', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('allows only the active current identity matching the gateway role', async () => {
    fetchMock.mockResolvedValueOnce(authResponse({ success: true, code: 200, data: {
      id: 'learner-1', role: 'LEARNER', status: 'ACTIVE',
    } }));

    await expect(checkCurrentAccountAccess('learner-1', 'STUDENT', 'trace-playback-active'))
      .resolves.toEqual({ allowed: true });
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:3001/internal/users/learner-1');
    const headers = new Headers(fetchMock.mock.calls[0][1].headers);
    expect(headers.get('x-internal-call')).toBe('course-service');
    expect(headers.get('x-trace-id')).toBe('trace-playback-active');
  });

  it.each([
    ['suspended account', { id: 'learner-1', role: 'LEARNER', status: 'SUSPENDED' }, 'STUDENT', 403],
    ['stale Admin role', { id: 'learner-1', role: 'LEARNER', status: 'ACTIVE' }, 'ADMIN', 403],
    ['wrong account ID', { id: 'another-learner', role: 'LEARNER', status: 'ACTIVE' }, 'STUDENT', 503],
  ])('denies playback for %s', async (_scenario, data, gatewayRole, expectedStatus) => {
    fetchMock.mockResolvedValueOnce(authResponse({ success: true, code: 200, data }));

    await expect(checkCurrentAccountAccess('learner-1', gatewayRole, 'trace-playback-restricted'))
      .resolves.toMatchObject({ allowed: false, statusCode: expectedStatus });
  });

  it('returns retryable authorization failure for an Auth outage', async () => {
    fetchMock.mockResolvedValueOnce(authResponse({}, 503));

    await expect(checkCurrentAccountAccess('learner-1', 'STUDENT', 'trace-playback-auth-outage'))
      .resolves.toMatchObject({ allowed: false, statusCode: 503 });
  });

  it('preserves an explicit Auth access denial as 403 instead of reporting an outage', async () => {
    fetchMock.mockResolvedValueOnce(authResponse({}, 403));

    await expect(checkCurrentAccountAccess('admin-1', 'ADMIN', 'trace-admin-denied'))
      .resolves.toMatchObject({ allowed: false, statusCode: 403 });
  });
});
