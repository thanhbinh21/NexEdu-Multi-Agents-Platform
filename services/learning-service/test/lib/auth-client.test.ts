import { beforeEach, describe, expect, it, vi } from 'vitest';

const authHttpMock = vi.hoisted(() => ({ fetchWithTimeout: vi.fn() }));

vi.mock('../../src/infrastructure/clients/http.js', () => authHttpMock);
vi.mock('@lms/nestjs-common', () => ({
  canonicalRole: (role: string | undefined) => {
    const normalized = String(role || '').trim().toLowerCase();
    if (normalized === 'creator') return 'creator';
    if (normalized === 'student') return 'learner';
    return normalized;
  },
  internalHeaders: () => ({}),
}));

import { checkCreatorMutationEligibility } from '../../src/infrastructure/clients/auth-client.js';

function authResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: vi.fn().mockResolvedValue(body),
  };
}

const eligibleResponse = {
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
  },
  trace_id: 'trace-eligibility',
};

describe('Learning Creator mutation eligibility client', () => {
  beforeEach(() => vi.clearAllMocks());

  it('allows only a successful Auth response with boolean eligible true', async () => {
    authHttpMock.fetchWithTimeout.mockResolvedValueOnce(authResponse(200, eligibleResponse));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-eligibility')).resolves.toEqual({ allowed: true });
  });

  it('rejects the retired Instructor role without consulting Auth', async () => {
    await expect(checkCreatorMutationEligibility('creator-1', 'INSTRUCTOR', 'trace-retired-role'))
      .resolves.toMatchObject({ allowed: false, statusCode: 403 });
    expect(authHttpMock.fetchWithTimeout).not.toHaveBeenCalled();
  });

  it('fails closed when Auth reports ACTIVE without a credential row', async () => {
    authHttpMock.fetchWithTimeout.mockResolvedValueOnce(authResponse(200, {
      ...eligibleResponse,
      data: { ...eligibleResponse.data, credential: null },
    }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-missing-current-credential')).resolves.toMatchObject({
      allowed: false,
      statusCode: 503,
    });
  });

  it('returns 503 when a positive eligibility response omits the credential field', async () => {
    const data = { ...eligibleResponse.data };
    delete (data as Partial<typeof data>).credential;
    authHttpMock.fetchWithTimeout.mockResolvedValueOnce(authResponse(200, {
      ...eligibleResponse,
      data,
    }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-missing-credential')).resolves.toMatchObject({
      allowed: false,
      statusCode: 503,
    });
  });

  it('returns 403 when Auth reports boolean eligible false', async () => {
    authHttpMock.fetchWithTimeout.mockResolvedValueOnce(authResponse(200, {
      ...eligibleResponse,
      data: {
        ...eligibleResponse.data,
        eligible: false,
        role: 'LEARNER',
        credentialStatus: 'REVOKED',
        credential: null,
        applicationStatus: 'rejected',
      },
    }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-eligibility')).resolves.toMatchObject({
      allowed: false,
      statusCode: 403,
    });
  });

  it('does not check Auth or block an ordinary learner mutation', async () => {
    await expect(checkCreatorMutationEligibility('learner-1', 'STUDENT', 'trace-learner'))
      .resolves.toEqual({ allowed: true });
    expect(authHttpMock.fetchWithTimeout).not.toHaveBeenCalled();
  });

  it.each([
    ['missing current role', { role: undefined }],
    ['demoted role despite positive eligibility', { role: 'LEARNER' }],
    ['suspended account despite positive eligibility', { accountStatus: 'SUSPENDED' }],
    ['revoked credential despite positive eligibility', { credentialStatus: 'REVOKED', credential: null }],
    ['mismatched nested credential status', { credential: { status: 'REVOKED' } }],
    ['missing account status', { accountStatus: undefined }],
    ['missing credential status', { credentialStatus: undefined }],
  ])('returns 503 when Auth reports %s with eligible true', async (_scenario, overrides) => {
    authHttpMock.fetchWithTimeout.mockResolvedValueOnce(authResponse(200, {
      ...eligibleResponse,
      data: { ...eligibleResponse.data, ...overrides },
    }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-inconsistent-positive')).resolves.toMatchObject({
      allowed: false,
      statusCode: 503,
    });
  });

  it('returns 503 when Auth ApiResponse code does not match its HTTP status', async () => {
    authHttpMock.fetchWithTimeout.mockResolvedValueOnce(authResponse(200, {
      ...eligibleResponse,
      code: 403,
    }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-code-mismatch')).resolves.toMatchObject({
      allowed: false,
      statusCode: 503,
    });
  });

  it('returns 503 when Auth eligibility is a truthy non-boolean value', async () => {
    authHttpMock.fetchWithTimeout.mockResolvedValueOnce(authResponse(200, {
      ...eligibleResponse,
      data: { ...eligibleResponse.data, eligible: 'false' },
    }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-eligibility')).resolves.toMatchObject({
      allowed: false,
      statusCode: 503,
    });
  });

  it('returns 503 when Auth success marker is malformed', async () => {
    authHttpMock.fetchWithTimeout.mockResolvedValueOnce(authResponse(200, {
      ...eligibleResponse,
      success: 'true',
    }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-eligibility')).resolves.toMatchObject({
      allowed: false,
      statusCode: 503,
    });
  });

  it('returns 503 when Auth is unavailable', async () => {
    authHttpMock.fetchWithTimeout.mockResolvedValueOnce(authResponse(503, {
      success: false, code: 503, message: 'unavailable', data: null, trace_id: 'trace-eligibility',
    }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-eligibility')).resolves.toMatchObject({
      allowed: false,
      statusCode: 503,
    });
  });

  it.each([401, 403, 429])('treats Auth eligibility HTTP %i as a dependency failure', async (status) => {
    authHttpMock.fetchWithTimeout.mockResolvedValueOnce(authResponse(status, {
      success: false, code: status, message: 'dependency response', data: null, trace_id: 'trace-eligibility',
    }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-eligibility')).resolves.toMatchObject({
      allowed: false,
      statusCode: 503,
    });
  });

  it('denies a missing Auth identity with 403', async () => {
    authHttpMock.fetchWithTimeout.mockResolvedValueOnce(authResponse(404, {
      success: false, code: 404, message: 'User not found', data: null, trace_id: 'trace-eligibility',
    }));

    await expect(checkCreatorMutationEligibility('creator-1', 'CREATOR', 'trace-eligibility')).resolves.toMatchObject({
      allowed: false,
      statusCode: 403,
    });
  });
});
