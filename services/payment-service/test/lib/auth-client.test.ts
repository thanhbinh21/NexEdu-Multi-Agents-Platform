import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkCreatorMutationEligibility, fetchCurrentAuthUser } from '../../src/lib/auth-client.js';

function eligibilityResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: vi.fn().mockResolvedValue(body),
  } as unknown as Response;
}

function eligibilityBody(data: Record<string, unknown>) {
  return {
    success: true,
    code: 200,
    message: 'OK',
    data: {
      eligible: true,
      role: 'CREATOR',
      accountStatus: 'ACTIVE',
      credentialStatus: 'ACTIVE',
      credential: { id: 'credential-1', status: 'ACTIVE' },
      applicationStatus: 'approved',
      applicationId: 'application-1',
      ...data,
    },
    trace_id: 'trace-eligibility',
  };
}

describe('Payment creator mutation eligibility', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('preserves Auth permission denials when looking up the current account', async () => {
    fetchMock.mockResolvedValue(eligibilityResponse({ success: false, code: 403 }, 403));

    await expect(fetchCurrentAuthUser('admin-1', 'trace-admin-allowlist-denied'))
      .resolves.toEqual({ kind: 'FORBIDDEN' });
  });

  it('keeps Auth server errors unavailable when looking up the current account', async () => {
    fetchMock.mockResolvedValue(eligibilityResponse({}, 503));

    await expect(fetchCurrentAuthUser('admin-1', 'trace-auth-unavailable'))
      .resolves.toEqual({ kind: 'UNAVAILABLE' });
  });

  it('allows an Auth-confirmed eligible Creator identity', async () => {
    const role = 'CREATOR';
    fetchMock.mockResolvedValue(eligibilityResponse(eligibilityBody({ role })));

    await expect(checkCreatorMutationEligibility('creator-1', role, 'trace-eligible'))
      .resolves.toEqual({ allowed: true });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it.each([
    ['non-boolean envelope success', { ...eligibilityBody({}), success: 'true' }],
    ['envelope status mismatch', { ...eligibilityBody({}), code: 403 }],
    ['non-boolean eligibility', eligibilityBody({ eligible: 'true' })],
    ['missing current role', eligibilityBody({ role: undefined })],
    ['non-Creator current role with positive eligibility', eligibilityBody({ role: 'LEARNER' })],
    ['suspended account with positive eligibility', eligibilityBody({ accountStatus: 'SUSPENDED' })],
    ['revoked credential with positive eligibility', eligibilityBody({ credentialStatus: 'REVOKED', credential: null })],
    ['unknown current role', eligibilityBody({ role: 'OBSERVER' })],
    ['unknown account state', eligibilityBody({ accountStatus: 'DELETED' })],
    ['unknown credential state', eligibilityBody({ credentialStatus: 'UNKNOWN' })],
    ['credential record status mismatch', eligibilityBody({ credential: { status: 'REVOKED' } })],
    ['malformed credential record', eligibilityBody({ credential: 'ACTIVE' })],
  ])('fails closed when the eligibility response has %s', async (_case, body) => {
    fetchMock.mockResolvedValue(eligibilityResponse(body));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-malformed'))
      .resolves.toMatchObject({ allowed: false, statusCode: 503 });
  });

  it.each([401, 403, 429, 500])('treats Auth HTTP %s as a dependency failure', async (status) => {
    fetchMock.mockResolvedValue(eligibilityResponse({}, status));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-http-error'))
      .resolves.toMatchObject({ allowed: false, statusCode: 503 });
  });

  it('treats an Auth 404 as a missing actor', async () => {
    fetchMock.mockResolvedValue(eligibilityResponse({}, 404));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-missing'))
      .resolves.toMatchObject({ allowed: false, statusCode: 403 });
  });

  it('blocks a valid response that reports the Creator as ineligible', async () => {
    fetchMock.mockResolvedValue(eligibilityResponse(eligibilityBody({ eligible: false, credentialStatus: 'REVOKED', credential: null })));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-revoked'))
      .resolves.toMatchObject({ allowed: false, statusCode: 403 });
  });

  it('treats Auth boolean eligible false as authoritative even when detail fields are absent', async () => {
    fetchMock.mockResolvedValue(eligibilityResponse({ success: true, code: 200, data: { eligible: false } }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-ineligible'))
      .resolves.toMatchObject({ allowed: false, statusCode: 403 });
  });

  it('denies a currently demoted learner reported by Auth even when the old token still says Creator', async () => {
    fetchMock.mockResolvedValue(eligibilityResponse(eligibilityBody({
      eligible: false,
      role: 'LEARNER',
      credentialStatus: 'REVOKED',
      credential: null,
      applicationStatus: 'rejected',
    })));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-demoted'))
      .resolves.toMatchObject({ allowed: false, statusCode: 403 });
  });

  it('fails closed for an approved Creator without a current credential row', async () => {
    fetchMock.mockResolvedValue(eligibilityResponse(eligibilityBody({ credential: null })));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-missing-current-credential'))
      .resolves.toMatchObject({ allowed: false, statusCode: 503 });
  });

  it('fails closed when a positive eligibility response omits the credential field', async () => {
    const body = eligibilityBody({});
    delete (body.data as Record<string, unknown>).credential;
    fetchMock.mockResolvedValue(eligibilityResponse(body));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-optional-credential'))
      .resolves.toMatchObject({ allowed: false, statusCode: 503 });
  });

  it('does not treat non-Creator roles as eligible for payout mutations', async () => {
    await expect(checkCreatorMutationEligibility('admin-1', 'ADMIN', 'trace-admin'))
      .resolves.toMatchObject({ allowed: false, statusCode: 403 });
    await expect(checkCreatorMutationEligibility('creator-1', 'INSTRUCTOR', 'trace-retired-role'))
      .resolves.toMatchObject({ allowed: false, statusCode: 403 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fails closed as unavailable when Auth cannot be reached', async () => {
    fetchMock.mockRejectedValue(new Error('Auth unavailable'));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-unavailable'))
      .resolves.toMatchObject({ allowed: false, statusCode: 503 });
  });
});
