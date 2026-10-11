import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InstructorRequestService } from '../../src/instructor-request/instructor-request.service';
import { InternalService } from '../../src/internal/internal.service';

const mocks = vi.hoisted(() => ({
  axiosPost: vi.fn(),
  writeAuditLog: vi.fn(),
}));

vi.mock('axios', () => ({ default: { post: mocks.axiosPost } }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('../../src/lib/audit', () => ({ writeAuditLog: mocks.writeAuditLog }));

function prismaMock() {
  const prisma: any = {
    user: { findUnique: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
    instructorRequest: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
    notificationOutbox: { upsert: vi.fn().mockResolvedValue({}) },
  };
  prisma.$transaction = vi.fn(async (work: (client: typeof prisma) => unknown) => work(prisma));
  return prisma;
}

describe('Creator application lifecycle', () => {
  beforeEach(() => vi.clearAllMocks());

  it('accepts a knowledge contributor application without a Course proposal', async () => {
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 'creator-1', email: 'creator@example.test', role: 'CREATOR' });
    prisma.user.findMany.mockResolvedValue([]);
    prisma.instructorRequest.findFirst.mockResolvedValue(null);
    prisma.instructorRequest.create.mockImplementation(async ({ data }: any) => ({ id: 'application-1', ...data }));
    const service = new InstructorRequestService(prisma as any);

    const result = await service.create({
      fullName: 'Public Contributor',
      phone: '0901234567',
      expertise: 'Web accessibility',
      experienceYears: 3,
      bio: 'I write practical accessibility guides.',
    }, 'creator-1', 'trace-1');

    expect(result.success).toBe(true);
    expect(prisma.instructorRequest.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        courseTitle: null,
        courseCategory: null,
        courseDescription: null,
        status: 'pending',
      }),
    }));
  });

  it('stores validated professional evidence as private external references without dispatching Media imports', async () => {
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 'creator-1', email: 'creator@example.test', role: 'CREATOR' });
    prisma.instructorRequest.findFirst.mockResolvedValue(null);
    prisma.instructorRequest.create.mockImplementation(async ({ data }: any) => ({ id: 'application-1', ...data }));
    const service = new InstructorRequestService(prisma as any);

    const result = await service.create({
      fullName: 'Public Contributor', phone: '0901234567', expertise: 'Web accessibility', experienceYears: 3,
      bio: 'I write practical accessibility guides.', cvFile: 'https://portfolio.example.test/cv.pdf',
    }, 'creator-1', 'trace-reference');

    expect(result.data.cvFile).toBe('EXTERNAL_REFERENCE:https://portfolio.example.test/cv.pdf');
    expect(result.message).toContain('tham chiếu bên ngoài');
    expect(result.message).toContain('không phải tệp đã tải lên hoặc lưu trữ');
    expect(prisma.instructorRequest.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ cvFile: 'EXTERNAL_REFERENCE:https://portfolio.example.test/cv.pdf' }),
    }));
    expect(mocks.axiosPost).not.toHaveBeenCalled();
  });

  it.each([
    ['non-HTTPS reference', 'http://portfolio.example.test/cv.pdf'],
    ['credential-bearing reference', 'https://user:pass@portfolio.example.test/cv.pdf'],
    ['signed reference', 'https://portfolio.example.test/cv.pdf?token=secret'],
  ])('rejects a %s without persisting an application', async (_label, cvFile) => {
    const prisma = prismaMock();
    const service = new InstructorRequestService(prisma as any);

    await expect(service.create({
      fullName: 'Public Contributor', phone: '0901234567', expertise: 'Web accessibility', experienceYears: 3,
      bio: 'I write practical accessibility guides.', cvFile,
    }, 'creator-1', 'trace-invalid-reference')).rejects.toMatchObject({ status: 400 });
    expect(prisma.instructorRequest.create).not.toHaveBeenCalled();
    expect(mocks.axiosPost).not.toHaveBeenCalled();
  });

  it('does not direct an existing Learner to create a second account', async () => {
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 'learner-1', email: 'learner@example.test', role: 'STUDENT' });
    const service = new InstructorRequestService(prisma as any);

    prisma.instructorRequest.create.mockImplementation(async ({ data }: any) => ({ id: 'learner-application', ...data }));
    const result = await service.create({
      fullName: 'Existing Learner',
      phone: '0901234567',
      expertise: 'Web accessibility',
      experienceYears: 3,
      bio: 'I write practical accessibility guides.',
    }, 'learner-1', 'trace-learner-creator');
    expect(result.data.userId).toBe('learner-1');
    expect(result.data.status).toBe('pending');
    expect(mocks.writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({
      actorId: 'learner-1',
      actorRole: 'STUDENT',
      action: 'CREATOR_APPLICATION_SUBMITTED',
    }), prisma);
  });

  it('explains inactive Learner applications as an account-status restriction', async () => {
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 'learner-1', email: 'learner@example.test', role: 'LEARNER', status: 'SUSPENDED' });
    const service = new InstructorRequestService(prisma as any);

    await expect(service.create({
      fullName: 'Existing Learner',
      phone: '0901234567',
      expertise: 'Web accessibility',
      experienceYears: 3,
      bio: 'I write practical accessibility guides.',
    }, 'learner-1', 'trace-inactive-creator')).rejects.toMatchObject({
      response: expect.objectContaining({ message: expect.stringContaining('chưa hoạt động') }),
    });
    expect(prisma.instructorRequest.create).not.toHaveBeenCalled();
  });

  it('resolves application status only from the authenticated caller identity', async () => {
    const prisma = prismaMock();
    prisma.instructorRequest.findFirst.mockResolvedValue({ id: 'own-application', userId: 'learner-2', status: 'rejected' });
    const service = new InstructorRequestService(prisma as any);

    const result = await service.getMyRequest('learner-2', 'trace-own-application');

    expect(prisma.instructorRequest.findFirst).toHaveBeenCalledWith({
      where: { userId: 'learner-2' },
      orderBy: { createdAt: 'desc' },
    });
    expect(result.data.request).toMatchObject({ id: 'own-application', userId: 'learner-2', status: 'rejected' });
  });

  it('rejects a partial Course proposal while keeping a fully Course-free application valid', async () => {
    const prisma = prismaMock();
    const service = new InstructorRequestService(prisma as any);

    await expect(service.create({
      fullName: 'Public Contributor',
      phone: '0901234567',
      expertise: 'Web accessibility',
      experienceYears: 3,
      bio: 'I write practical accessibility guides.',
      courseTitle: 'Optional course idea',
    }, 'creator-1', 'trace-1')).rejects.toMatchObject({ status: 400 });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('approves a Learner application by granting Creator capability to that same user', async () => {
    const prisma = prismaMock();
    const request = { id: 'application-1', userId: 'learner-1', status: 'pending', requestType: 'APPLICATION', fullName: 'Learner' };
    const tx = {
      user: {
        findUnique: vi.fn().mockResolvedValue({ id: 'learner-1', role: 'LEARNER', status: 'ACTIVE' }),
        update: vi.fn().mockResolvedValue({ id: 'learner-1', role: 'CREATOR' }),
      },
      instructorRequest: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUnique: vi.fn().mockResolvedValue({ ...request, status: 'approved' }),
      },
      creatorCredential: { upsert: vi.fn().mockResolvedValue({ id: 'credential-1', userId: 'learner-1', status: 'ACTIVE' }) },
      notificationOutbox: { upsert: vi.fn() },
    };
    (prisma as any).$transaction = vi.fn(async (work: (client: typeof tx) => unknown) => work(tx));
    prisma.instructorRequest.findUnique.mockResolvedValue(request);
    const service = new InstructorRequestService(prisma as any);

    const result = await service.approve('application-1', {}, 'admin-1', 'trace-1');

    expect(result.success).toBe(true);
    expect(result.data.userId).toBe('learner-1');
    expect(tx.instructorRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'application-1', status: 'pending' },
      data: expect.objectContaining({ status: 'approved' }),
    }));
    expect(tx.user.update).toHaveBeenCalledWith({ where: { id: 'learner-1' }, data: { role: 'CREATOR' } });
    expect(tx.creatorCredential.upsert).toHaveBeenCalledWith({
      where: { userId: 'learner-1' },
      create: {
        userId: 'learner-1',
        status: 'ACTIVE',
        reason: 'Approved Creator application',
        reviewedBy: 'admin-1',
      },
      update: {},
    });
    expect(tx.notificationOutbox.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { eventId: 'creator-application-approved:application-1' },
      create: expect.objectContaining({ recipientUserId: 'learner-1', recipientRole: 'CREATOR' }),
    }));
    expect(mocks.writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'CREATOR_APPLICATION_APPROVED' }), tx);
  });

  it('does not reactivate a revoked Creator credential when approving another application', async () => {
    const prisma = prismaMock();
    const request = { id: 'application-2', userId: 'creator-1', status: 'pending', requestType: 'APPLICATION', fullName: 'Creator' };
    const tx = {
      user: {
        findUnique: vi.fn().mockResolvedValue({ id: 'creator-1', role: 'CREATOR', status: 'ACTIVE' }),
        update: vi.fn(),
      },
      instructorRequest: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUnique: vi.fn().mockResolvedValue({ ...request, status: 'approved' }),
      },
      creatorCredential: { upsert: vi.fn().mockResolvedValue({ id: 'credential-1', userId: 'creator-1', status: 'REVOKED' }) },
      notificationOutbox: { upsert: vi.fn() },
    };
    (prisma as any).$transaction = vi.fn(async (work: (client: typeof tx) => unknown) => work(tx));
    prisma.instructorRequest.findUnique.mockResolvedValue(request);
    const service = new InstructorRequestService(prisma as any);

    const result = await service.approve('application-2', {}, 'admin-1', 'trace-revoked-credential');

    expect(result.success).toBe(true);
    expect(tx.creatorCredential.upsert).toHaveBeenCalledWith({
      where: { userId: 'creator-1' },
      create: {
        userId: 'creator-1',
        status: 'ACTIVE',
        reason: 'Approved Creator application',
        reviewedBy: 'admin-1',
      },
      update: {},
    });
  });

  it('does not grant or replace Creator credentials when approving professional evidence updates', async () => {
    const prisma = prismaMock();
    const request = { id: 'evidence-update-1', userId: 'creator-1', status: 'pending', requestType: 'EVIDENCE_UPDATE', fullName: 'Creator' };
    const tx = {
      user: {
        findUnique: vi.fn().mockResolvedValue({ id: 'creator-1', role: 'CREATOR', status: 'ACTIVE' }),
        update: vi.fn(),
      },
      instructorRequest: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUnique: vi.fn().mockResolvedValue({ ...request, status: 'approved' }),
      },
      creatorCredential: { upsert: vi.fn() },
      notificationOutbox: { upsert: vi.fn() },
    };
    (prisma as any).$transaction = vi.fn(async (work: (client: typeof tx) => unknown) => work(tx));
    prisma.instructorRequest.findUnique.mockResolvedValue(request);
    const service = new InstructorRequestService(prisma as any);

    const result = await service.approve('evidence-update-1', {}, 'admin-1', 'trace-evidence-update');

    expect(result.data.requestType).toBe('EVIDENCE_UPDATE');
    expect(tx.creatorCredential.upsert).not.toHaveBeenCalled();
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('keeps an inactive applicant from being approved or promoted', async () => {
    const prisma = prismaMock();
    const request = { id: 'application-1', userId: 'learner-1', status: 'pending', requestType: 'APPLICATION', fullName: 'Learner' };
    const tx = {
      user: { findUnique: vi.fn().mockResolvedValue({ id: 'learner-1', role: 'LEARNER', status: 'SUSPENDED' }), update: vi.fn() },
      instructorRequest: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUnique: vi.fn().mockResolvedValue({ ...request, status: 'approved' }),
      },
    };
    (prisma as any).$transaction = vi.fn(async (work: (client: typeof tx) => unknown) => work(tx));
    prisma.instructorRequest.findUnique.mockResolvedValue(request);
    const service = new InstructorRequestService(prisma as any);

    await expect(service.approve('application-1', {}, 'admin-1', 'trace-1')).rejects.toMatchObject({ status: 409 });
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it('does not overwrite an application when a second Admin review wins the race', async () => {
    const prisma = prismaMock();
    prisma.instructorRequest.findUnique.mockResolvedValue({ id: 'application-1', userId: 'creator-1', status: 'pending', requestType: 'APPLICATION', fullName: 'Creator' });
    prisma.instructorRequest.updateMany.mockResolvedValue({ count: 0 });
    const service = new InstructorRequestService(prisma as any);

    await expect(service.approve('application-1', {}, 'admin-2', 'trace-1')).rejects.toMatchObject({
      status: 409,
      response: expect.objectContaining({ message: 'Hồ sơ đã được Admin khác xử lý' }),
    });
    expect(prisma.instructorRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'application-1', status: 'pending' } }));
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it('submits professional evidence updates as a separate review without replacing the approved application', async () => {
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 'creator-1', email: 'creator@example.test', role: 'CREATOR' });
    prisma.user.findMany.mockResolvedValue([]);
    prisma.instructorRequest.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'application-1', status: 'approved', requestType: 'APPLICATION' });
    prisma.instructorRequest.create.mockImplementation(async ({ data }: any) => ({ id: 'evidence-update-1', ...data }));
    const service = new InstructorRequestService(prisma as any);

    const result = await service.create({
      submissionType: 'EVIDENCE_UPDATE',
      fullName: 'Public Contributor',
      phone: '0901234567',
      expertise: 'Web accessibility',
      experienceYears: 4,
      bio: 'I now review production accessibility for public sites.',
      website: 'https://example.test/accessibility',
    }, 'creator-1', 'trace-1');

    expect(result.success).toBe(true);
    expect(prisma.instructorRequest.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ requestType: 'EVIDENCE_UPDATE', status: 'pending' }),
    }));
    expect(mocks.writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({
      action: 'CREATOR_PROFESSIONAL_EVIDENCE_UPDATE_SUBMITTED',
    }), prisma);
  });

  it('keeps an approved Creator eligible while a professional evidence update is pending', async () => {
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 'creator-1', role: 'CREATOR', status: 'ACTIVE' });
    prisma.instructorRequest.findFirst.mockImplementation(async ({ where }: any) => {
      if (where.status === 'approved') return { id: 'application-1' };
      return { id: 'evidence-update-1', status: 'pending', requestType: 'EVIDENCE_UPDATE' };
    });
    const service = new InternalService(prisma as any);

    const result = await service.getCreatorEligibility('creator-1', 'trace-1');

    expect(result.data).toMatchObject({ eligible: true, applicationStatus: 'pending', applicationType: 'EVIDENCE_UPDATE' });
  });

  it('blocks a revoked Creator credential without changing the active account or learner identity', async () => {
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 'creator-1', role: 'CREATOR', status: 'ACTIVE' });
    prisma.instructorRequest.findFirst
      .mockResolvedValueOnce({ id: 'application-1', status: 'approved', requestType: 'APPLICATION' })
      .mockResolvedValueOnce({ id: 'application-1' });
    (prisma as any).creatorCredential = {
      findUnique: vi.fn().mockResolvedValue({ id: 'credential-1', status: 'REVOKED', version: 2, policyVersion: 'test' }),
    };
    const service = new InternalService(prisma as any);

    const result = await service.getCreatorEligibility('creator-1', 'trace-credential-revoked');

    expect(result.data).toMatchObject({ eligible: false, role: 'CREATOR', accountStatus: 'ACTIVE', credentialStatus: 'REVOKED' });
    expect(prisma.user.update).toBeUndefined();
  });
});
