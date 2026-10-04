import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkCreatorMutationEligibility, fetchCreatorEligibility } from '../../src/lib/auth-client.js';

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

  it.each(['CREATOR', 'INSTRUCTOR'])('allows %s applicants to retain draft preparation before approval', async (role) => {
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

    await expect(checkCreatorMutationEligibility('creator-1', role, 'trace-draft', { allowDraftPreparation: true }))
      .resolves.toEqual({ allowed: true, eligibility });
  });

  it('allows a currently eligible Creator using the authoritative eligibility response', async () => {
    fetchMock.mockResolvedValueOnce(authResponse({ success: true, code: 200, data: {
      eligible: true,
      role: 'CREATOR',
      accountStatus: 'ACTIVE',
      credentialStatus: 'ACTIVE',
      credential: { status: 'ACTIVE' },
      applicationStatus: 'approved',
      applicationId: 'application-1',
    } }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR'))
      .resolves.toMatchObject({ allowed: true });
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
    ['missing current role', { eligible: true, accountStatus: 'ACTIVE', credentialStatus: 'ACTIVE', credential: { status: 'ACTIVE' } }],
    ['missing account status', { eligible: true, role: 'CREATOR', credentialStatus: 'ACTIVE', credential: { status: 'ACTIVE' } }],
    ['unknown account status', { eligible: true, role: 'CREATOR', accountStatus: 'PAUSED', credentialStatus: 'ACTIVE', credential: { status: 'ACTIVE' } }],
    ['missing credential status', { eligible: true, role: 'CREATOR', accountStatus: 'ACTIVE', credential: { status: 'ACTIVE' } }],
    ['missing credential shape', { eligible: true, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'ACTIVE' }],
    ['contradictory credential status', { eligible: true, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'ACTIVE', credential: { status: 'REVOKED' } }],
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
      credential: { status: 'ACTIVE' },
      applicationStatus: 'approved',
      applicationId: 'application-1',
    } }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR'))
      .resolves.toMatchObject({ allowed: false, statusCode: 403 });
  });

  it.each([
    ['non-boolean success', { success: 'true', data: { eligible: true } }],
    ['non-boolean eligible', { success: true, code: 200, data: { eligible: 'true' } }],
    ['missing API code', { success: true, data: { eligible: true, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'ACTIVE', credential: { status: 'ACTIVE' } } }],
    ['mismatched API code', { success: true, code: 201, data: { eligible: true, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'ACTIVE', credential: { status: 'ACTIVE' } } }],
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
      credential: { status: 'REVOKED' },
      applicationStatus: 'pending',
      applicationId: 'application-1',
    } }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-revoked-draft', { allowDraftPreparation: true }))
      .resolves.toMatchObject({ allowed: false, statusCode: 403 });
  });
});
