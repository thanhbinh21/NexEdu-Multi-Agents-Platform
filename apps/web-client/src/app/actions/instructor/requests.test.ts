import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const callApiMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/server/api-client', () => ({ callApi: callApiMock }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

import { createInstructorRequestAction, getMyPendingInstructorRequestAction, listInstructorRequestsAdminAction } from './requests';

describe('Creator application status action', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.resetAllMocks());

  it('returns a current Auth credential snapshot with the application', async () => {
    const eligibility = {
      eligible: true,
      role: 'CREATOR',
      accountStatus: 'ACTIVE',
      credentialStatus: 'ACTIVE',
      credential: { id: 'credential-1', status: 'ACTIVE', version: 1, policyVersion: 'v1' },
      applicationStatus: 'pending',
      applicationId: 'evidence-update-1',
      applicationType: 'EVIDENCE_UPDATE',
    };
    callApiMock.mockResolvedValueOnce({ success: true, message: 'OK', data: { request: null, eligibility } });

    await expect(getMyPendingInstructorRequestAction('creator-1')).resolves.toMatchObject({
      success: true,
      request: null,
      eligibility,
    });
    expect(callApiMock).toHaveBeenCalledWith('/auth/creator/application/me', { method: 'GET' }, true, undefined, 'creator-1');
  });

  it('keeps a failed status lookup distinct from an empty application', async () => {
    callApiMock.mockResolvedValueOnce({ success: false, code: 503, message: 'unavailable', data: null });

    await expect(getMyPendingInstructorRequestAction('creator-1')).resolves.toMatchObject({
      success: false,
      request: null,
      eligibility: null,
      message: 'Dịch vụ tạm thời chưa xử lý được yêu cầu. Hãy thử lại sau.',
    });
  });

  it('rejects a positive eligibility snapshot without an active credential record', async () => {
    callApiMock.mockResolvedValueOnce({ success: true, message: 'OK', data: { request: null, eligibility: {
      eligible: true,
      role: 'CREATOR',
      accountStatus: 'ACTIVE',
      credentialStatus: 'ACTIVE',
      credential: null,
      applicationStatus: 'approved',
      applicationId: 'application-1',
      applicationType: 'APPLICATION',
    } } });

    await expect(getMyPendingInstructorRequestAction('creator-1')).resolves.toMatchObject({
      success: false,
      request: null,
      eligibility: null,
    });
  });
});

describe('Admin Creator application list action', () => {
  beforeEach(() => vi.clearAllMocks());

  it('requests owner-filtered pending rows and preserves the owner total', async () => {
    callApiMock.mockResolvedValueOnce({ success: true, message: 'OK', data: { requests: [{ id: 'pending-1', status: 'pending' }], total: 37, page: 1, totalPages: 3 } });

    await expect(listInstructorRequestsAdminAction({
      page: 1,
      limit: 15,
      status: 'pending',
    })).resolves.toMatchObject({ success: true, total: 37, requests: [{ id: 'pending-1' }] });
    expect(callApiMock).toHaveBeenCalledWith(
      '/auth/admin/creator/applications?page=1&limit=15&status=pending',
      { method: 'GET' },
      true,
    );
  });
});

describe('Creator application submission action', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.resetAllMocks());

  it('sends uploaded supporting-document Media IDs instead of file URLs', async () => {
    callApiMock.mockResolvedValueOnce({ success: true, code: 201, message: 'submitted', data: null });
    const input = {
      fullName: 'New Creator', phone: '0901234567', expertise: 'Frontend', experienceYears: 2,
      bio: 'I build accessible learning resources.',
      supportingDocumentMediaIds: [
        '11111111-1111-4111-8111-111111111111',
        '22222222-2222-4222-8222-222222222222',
      ],
    };

    await expect(createInstructorRequestAction(input, 'creator-1')).resolves.toMatchObject({ success: true });
    expect(callApiMock).toHaveBeenCalledWith('/auth/creator/application', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify(input),
    }), true, undefined, 'creator-1');
  });
});
