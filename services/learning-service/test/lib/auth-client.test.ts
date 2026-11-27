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
import { sendCreatorLearningReminder } from '../../src/infrastructure/clients/notification-client.js';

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

describe('Learning Notification client for Creator reminders', () => {
  beforeEach(() => vi.clearAllMocks());

  const command = {
    commandId: '7f9df98d-b065-48c5-9ddd-fc50625243f4',
    creatorId: 'creator-1',
    learnerId: 'learner-1',
    courseId: 'course-1',
    title: 'Tiếp tục học nhé',
    body: 'Bạn có thể quay lại khi thuận tiện.',
  };

  it('sends the exact command with a stable idempotency header and validates SENT', async () => {
    authHttpMock.fetchWithTimeout.mockResolvedValueOnce(authResponse(200, {
      success: true, code: 200, message: 'accepted', data: { outcome: 'SENT', notificationId: 'notification-1' },
    }));

    await expect(sendCreatorLearningReminder(command, 'trace-reminder')).resolves.toEqual({ outcome: 'SENT' });
    const [url, init] = authHttpMock.fetchWithTimeout.mock.calls[0];
    expect(url).toContain('/internal/notification/creator-learning-reminders');
    expect(init).toMatchObject({
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': command.commandId },
      body: JSON.stringify(command),
    });
  });

  it('preserves explicit opted-out and cooldown outcomes without claiming a send', async () => {
    authHttpMock.fetchWithTimeout
      .mockResolvedValueOnce(authResponse(200, { success: true, code: 200, data: { outcome: 'OPTED_OUT' } }))
      .mockResolvedValueOnce(authResponse(200, { success: true, code: 200, data: { outcome: 'COOLDOWN' } }));

    await expect(sendCreatorLearningReminder(command)).resolves.toEqual({ outcome: 'OPTED_OUT' });
    await expect(sendCreatorLearningReminder(command)).resolves.toEqual({ outcome: 'COOLDOWN' });
  });

  it('keeps upstream errors private and reports an uncertain send as unavailable', async () => {
    authHttpMock.fetchWithTimeout.mockResolvedValueOnce(authResponse(503, {
      success: false, code: 503, message: 'provider host and stack trace', data: null,
    }));
    await expect(sendCreatorLearningReminder(command)).rejects.toThrow('Chưa thể xử lý lời nhắc lúc này. Vui lòng thử lại.');
    expect(authHttpMock.fetchWithTimeout).toHaveBeenCalledTimes(1);
  });

  it('maps payload conflicts and unavailable participants to safe responses', async () => {
    authHttpMock.fetchWithTimeout
      .mockResolvedValueOnce(authResponse(409, { success: false, code: 409, message: 'raw conflict', data: null }))
      .mockResolvedValueOnce(authResponse(403, {
        success: false, code: 403, message: 'raw participant status', data: { reason: 'REMINDER_PARTICIPANT_FORBIDDEN' },
      }));

    await expect(sendCreatorLearningReminder(command)).rejects.toThrow('Yêu cầu lời nhắc này đã được dùng với nội dung khác. Vui lòng tạo yêu cầu mới.');
    await expect(sendCreatorLearningReminder(command)).rejects.toThrow('Không thể gửi lời nhắc cho học viên này.');
  });
});
