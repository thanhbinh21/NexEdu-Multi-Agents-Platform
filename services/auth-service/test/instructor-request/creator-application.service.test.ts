import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InstructorRequestService } from '../../src/instructor-request/instructor-request.service';
import { CreatorAccessService } from '../../src/auth/creator-access.service';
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
    user: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
    instructorRequest: {
      findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(),
      findMany: vi.fn().mockResolvedValue([]), count: vi.fn().mockResolvedValue(0),
    },
    creatorCredential: { findUnique: vi.fn() },
    notificationOutbox: { upsert: vi.fn().mockResolvedValue({}) },
    $queryRaw: vi.fn().mockResolvedValue([]),
  };
  prisma.$transaction = vi.fn(async (work: (client: typeof prisma) => unknown) => work(prisma));
  return prisma;
}

function instructorRequestService(prisma: any) {
  return new InstructorRequestService(prisma, new CreatorAccessService(prisma));
}

describe('Creator application lifecycle', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('filters the profile list and counts all applications in the requested date range', async () => {
    const prisma = prismaMock();
    prisma.instructorRequest.count
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(1);
    prisma.$queryRaw.mockResolvedValue([{ bucketKey: '2026-11-16', status: 'approved', count: 2 }]);
    const service = instructorRequestService(prisma as any);
    const range = {
      from: '2026-11-16T17:00:00.000Z',
      to: '2026-11-17T17:00:00.000Z',
      interval: 'day',
    };

    const stats = await service.getStats(range, 'trace-profile-analytics');
    const list = await service.list(range, 'trace-profile-list');
    const dateWhere = { createdAt: { gte: new Date(range.from), lt: new Date(range.to) } };

    expect(stats.data).toEqual({
      total: 3,
      pending: 1,
      approved: 1,
      rejected: 1,
      series: [{ bucketKey: '2026-11-16', status: 'approved', count: 2 }],
    });
    expect(prisma.instructorRequest.count).toHaveBeenCalledWith({ where: dateWhere });
    expect(prisma.instructorRequest.count).toHaveBeenCalledWith({ where: { ...dateWhere, status: 'pending' } });
    expect(prisma.instructorRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: dateWhere }));
    expect(list.data).toMatchObject({ total: 0, page: 1 });
  });

  it('rejects partial or invalid profile date ranges before querying', async () => {
    const prisma = prismaMock();
    const service = instructorRequestService(prisma as any);

    await expect(service.list({ from: 'not-a-date' }, 'trace-invalid-profile-range'))
      .rejects.toMatchObject({ status: 400 });

    expect(prisma.instructorRequest.findMany).not.toHaveBeenCalled();
    expect(prisma.instructorRequest.count).not.toHaveBeenCalled();
  });

  it('accepts a knowledge contributor application without a Course proposal', async () => {
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 'creator-1', email: 'creator@example.test', role: 'CREATOR' });
    prisma.user.findMany.mockResolvedValue([]);
    prisma.instructorRequest.findFirst.mockResolvedValue(null);
    prisma.instructorRequest.create.mockImplementation(async ({ data }: any) => ({ id: 'application-1', ...data }));
    const service = instructorRequestService(prisma as any);

    const result = await service.create({
      fullName: 'Public Contributor',
      phone: '0901234567',
      expertise: 'Web accessibility',
      experienceYears: 3,
      bio: 'I write practical accessibility guides.',
      professionalEvidence: [{ kind: 'ARTICLE', url: 'https://portfolio.example.test/accessibility', description: 'Accessibility guide' }],
    }, 'creator-1', 'trace-1');

    expect(result.success).toBe(true);
    expect(prisma.instructorRequest.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        courseTitle: null,
        courseCategory: null,
        courseDescription: null,
        professionalEvidence: [{ kind: 'ARTICLE', url: 'https://portfolio.example.test/accessibility', description: 'Accessibility guide' }],
        status: 'pending',
      }),
    }));
  });

  it('stores validated professional evidence as private external references without dispatching Media imports', async () => {
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 'creator-1', email: 'creator@example.test', role: 'CREATOR' });
    prisma.instructorRequest.findFirst.mockResolvedValue(null);
    prisma.instructorRequest.create.mockImplementation(async ({ data }: any) => ({ id: 'application-1', ...data }));
    const service = instructorRequestService(prisma as any);

    const result = await service.create({
      fullName: 'Public Contributor', phone: '0901234567', expertise: 'Web accessibility', experienceYears: 3,
      bio: 'I write practical accessibility guides.', cvFile: 'https://portfolio.example.test/cv.pdf',
      professionalEvidence: [{ kind: 'TEACHING_SAMPLE', url: 'https://portfolio.example.test/sample', description: 'Bài dạy về accessibility' }],
    }, 'creator-1', 'trace-reference');

    expect(result.data.cvFile).toBe('EXTERNAL_REFERENCE:https://portfolio.example.test/cv.pdf');
    expect(result.message).toContain('được gửi thành công');
    expect(prisma.instructorRequest.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        cvFile: 'EXTERNAL_REFERENCE:https://portfolio.example.test/cv.pdf',
        professionalEvidence: [{ kind: 'TEACHING_SAMPLE', url: 'https://portfolio.example.test/sample', description: 'Bài dạy về accessibility' }],
      }),
    }));
    expect(mocks.axiosPost).not.toHaveBeenCalled();
  });

  it('persists private Media IDs only after Media confirms ownership, type, status and access class', async () => {
    vi.stubEnv('PLATFORM_SERVICE_URL', 'http://media.test');
    vi.stubEnv('INTERNAL_SERVICE_SECRET', 'internal-test-secret');
    const supportingDocumentMediaIds = [
      '11111111-1111-4111-8111-111111111111',
      '22222222-2222-4222-8222-222222222222',
    ];
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200, message: 'Media readiness fetched', trace_id: 'trace-media-check',
      data: supportingDocumentMediaIds.map((id) => ({
        id, type: 'DOCUMENT', status: 'UPLOADED', uploaderId: 'creator-1', courseId: null, lessonId: null,
        accessClass: 'CREATOR_APPLICATION_EVIDENCE',
      })),
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 'creator-1', email: 'creator@example.test', role: 'CREATOR' });
    prisma.instructorRequest.findFirst.mockResolvedValue(null);
    prisma.instructorRequest.create.mockImplementation(async ({ data }: any) => ({ id: 'application-1', ...data }));
    const service = instructorRequestService(prisma as any);

    const result = await service.create({
      fullName: 'Public Contributor', phone: '0901234567', expertise: 'Web accessibility', experienceYears: 3,
      bio: 'I write practical accessibility guides.', supportingDocumentMediaIds,
      professionalEvidence: [{ kind: 'ARTICLE', url: 'https://portfolio.example.test/accessibility', description: 'Accessibility guide' }],
    }, 'creator-1', 'trace-creator-media-evidence');

    expect(result.data).toMatchObject({ supportingDocumentMediaIds });
    expect(Object.fromEntries(new Headers(fetchMock.mock.calls[0][1].headers))).toMatchObject({
      'x-internal-call': 'auth-service', 'x-internal-secret': 'internal-test-secret', 'x-trace-id': 'trace-creator-media-evidence',
    });
    expect(fetchMock).toHaveBeenCalledWith('http://media.test/internal/media/media-assets/readiness', expect.objectContaining({
      method: 'POST',
      headers: expect.any(Headers),
      body: JSON.stringify({ mediaAssetIds: supportingDocumentMediaIds }),
    }));
    expect(prisma.instructorRequest.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ supportingDocumentMediaIds }),
    }));
  });

  it.each([
    ['foreign owner', { uploaderId: 'creator-2' }],
    ['unconfirmed upload', { status: 'PENDING' }],
    ['wrong Media access class', { accessClass: 'PRIVATE_DRAFT' }],
  ])('rejects Creator evidence with %s before persisting the application', async (_label, changed) => {
    vi.stubEnv('PLATFORM_SERVICE_URL', 'http://media.test');
    vi.stubEnv('INTERNAL_SERVICE_SECRET', 'internal-test-secret');
    const cvMediaId = '11111111-1111-4111-8111-111111111111';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true, code: 200, message: 'Media readiness fetched', trace_id: '',
      data: [{ id: cvMediaId, type: 'DOCUMENT', status: 'UPLOADED', uploaderId: 'creator-1', courseId: null, lessonId: null, accessClass: 'CREATOR_APPLICATION_EVIDENCE', ...changed }],
    }), { status: 200 })));
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 'creator-1', email: 'creator@example.test', role: 'CREATOR' });
    prisma.instructorRequest.findFirst.mockResolvedValue(null);
    const service = instructorRequestService(prisma as any);

    await expect(service.create({
      fullName: 'Public Contributor', phone: '0901234567', expertise: 'Web accessibility', experienceYears: 3,
      bio: 'I write practical accessibility guides.', cvMediaId,
      professionalEvidence: [{ kind: 'ARTICLE', url: 'https://portfolio.example.test/accessibility', description: 'Accessibility guide' }],
    }, 'creator-1', 'trace-invalid-creator-media')).rejects.toMatchObject({ status: 400 });
    expect(prisma.instructorRequest.create).not.toHaveBeenCalled();
  });

  it('keeps an application unsent when Media cannot validate the selected file', async () => {
    vi.stubEnv('PLATFORM_SERVICE_URL', 'http://media.test');
    vi.stubEnv('INTERNAL_SERVICE_SECRET', 'internal-test-secret');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Media unavailable')));
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 'creator-1', email: 'creator@example.test', role: 'CREATOR' });
    prisma.instructorRequest.findFirst.mockResolvedValue(null);
    const service = instructorRequestService(prisma as any);

    await expect(service.create({
      fullName: 'Public Contributor', phone: '0901234567', expertise: 'Web accessibility', experienceYears: 3,
      bio: 'I write practical accessibility guides.', cvMediaId: '11111111-1111-4111-8111-111111111111',
      professionalEvidence: [{ kind: 'ARTICLE', url: 'https://portfolio.example.test/accessibility', description: 'Accessibility guide' }],
    }, 'creator-1', 'trace-media-unavailable')).rejects.toMatchObject({ status: 503 });
    expect(prisma.instructorRequest.create).not.toHaveBeenCalled();
  });

  it.each([
    ['non-HTTPS reference', 'http://portfolio.example.test/cv.pdf'],
    ['credential-bearing reference', 'https://user:pass@portfolio.example.test/cv.pdf'],
    ['signed reference', 'https://portfolio.example.test/cv.pdf?token=secret'],
  ])('rejects a %s without persisting an application', async (_label, cvFile) => {
    const prisma = prismaMock();
    const service = instructorRequestService(prisma as any);

    await expect(service.create({
      fullName: 'Public Contributor', phone: '0901234567', expertise: 'Web accessibility', experienceYears: 3,
      bio: 'I write practical accessibility guides.', cvFile,
      professionalEvidence: [{ kind: 'ARTICLE', url: 'https://portfolio.example.test/accessibility', description: 'Accessibility guide' }],
    }, 'creator-1', 'trace-invalid-reference')).rejects.toMatchObject({ status: 400 });
    expect(prisma.instructorRequest.create).not.toHaveBeenCalled();
    expect(mocks.axiosPost).not.toHaveBeenCalled();
  });

  it('requires at least one teaching sample, project, or article on a new application', async () => {
    const prisma = prismaMock();
    const service = instructorRequestService(prisma as any);

    await expect(service.create({
      fullName: 'Public Contributor', phone: '0901234567', expertise: 'Web accessibility', experienceYears: 3,
      bio: 'I write practical accessibility guides.',
      professionalEvidence: [{ kind: 'PROFESSIONAL_PROFILE', url: 'https://portfolio.example.test/about', description: 'Professional profile' }],
    }, 'creator-1', 'trace-missing-proof-of-work')).rejects.toMatchObject({ status: 400 });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.instructorRequest.create).not.toHaveBeenCalled();
  });

  it.each([
    ['non-HTTPS link', 'http://portfolio.example.test/sample'],
    ['credential-bearing link', 'https://user:pass@portfolio.example.test/sample'],
    ['signed link', 'https://portfolio.example.test/sample?token=private'],
  ])('rejects a %s as professional evidence', async (_label, url) => {
    const prisma = prismaMock();
    const service = instructorRequestService(prisma as any);

    await expect(service.create({
      fullName: 'Public Contributor', phone: '0901234567', expertise: 'Web accessibility', experienceYears: 3,
      bio: 'I write practical accessibility guides.',
      professionalEvidence: [{ kind: 'ARTICLE', url, description: 'Accessibility guide' }],
    }, 'creator-1', 'trace-invalid-professional-evidence')).rejects.toMatchObject({ status: 400 });
    expect(prisma.instructorRequest.create).not.toHaveBeenCalled();
  });

  it('lets a Learner submit a Creator application using a distinct invitation email', async () => {
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 'learner-1', email: 'learner@example.test', role: 'STUDENT' });
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.instructorRequest.findFirst.mockResolvedValue(null);
    prisma.instructorRequest.create.mockImplementation(async ({ data }: any) => ({ id: 'application-1', ...data }));
    const service = instructorRequestService(prisma as any);

    const result = await service.create({
      fullName: 'Existing Learner',
      phone: '0901234567',
      email: 'creator@example.test',
      expertise: 'Web accessibility',
      experienceYears: 3,
      bio: 'I write practical accessibility guides.',
      professionalEvidence: [{ kind: 'ARTICLE', url: 'https://portfolio.example.test/accessibility', description: 'Accessibility guide' }],
    }, 'learner-1', 'trace-learner-creator');
    expect(result.data.email).toBe('creator@example.test');
    expect(prisma.instructorRequest.create).toHaveBeenCalledOnce();
  });

  it('explains inactive Learner applications as an account-status restriction', async () => {
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 'learner-1', email: 'learner@example.test', role: 'LEARNER', status: 'SUSPENDED' });
    const service = instructorRequestService(prisma as any);

    await expect(service.create({
      fullName: 'Existing Learner',
      phone: '0901234567',
      expertise: 'Web accessibility',
      experienceYears: 3,
      bio: 'I write practical accessibility guides.',
      professionalEvidence: [{ kind: 'ARTICLE', url: 'https://portfolio.example.test/accessibility', description: 'Accessibility guide' }],
    }, 'learner-1', 'trace-inactive-creator')).rejects.toMatchObject({
      response: expect.objectContaining({ message: expect.stringContaining('chưa hoạt động') }),
    });
    expect(prisma.instructorRequest.create).not.toHaveBeenCalled();
  });

  it('returns the latest application and current credential eligibility for its Creator account', async () => {
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 'creator-2', role: 'CREATOR', status: 'ACTIVE' });
    prisma.instructorRequest.findFirst.mockImplementation(async ({ where }: any) => where.status === 'approved'
      ? { id: 'original-application' }
      : { id: 'evidence-update', userId: 'creator-2', requestType: 'EVIDENCE_UPDATE', status: 'pending' });
    prisma.creatorCredential.findUnique.mockResolvedValue({
      id: 'credential-2', status: 'ACTIVE', version: 3, policyVersion: 'v1', reason: null, effectiveAt: new Date(), appealStatus: null,
    });
    const service = instructorRequestService(prisma as any);

    const result = await service.getMyRequest('creator-2', 'trace-own-application');

    expect(result.data.request).toMatchObject({ id: 'evidence-update', userId: 'creator-2', requestType: 'EVIDENCE_UPDATE', status: 'pending' });
    expect(result.data.eligibility).toMatchObject({
      eligible: true,
      role: 'CREATOR',
      accountStatus: 'ACTIVE',
      credentialStatus: 'ACTIVE',
      credential: { id: 'credential-2', status: 'ACTIVE' },
      applicationStatus: 'pending',
      applicationType: 'EVIDENCE_UPDATE',
    });
  });

  it('returns only the Learner account’s own historical application status', async () => {
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 'learner-2', role: 'LEARNER', status: 'ACTIVE' });
    prisma.instructorRequest.findFirst.mockImplementation(async ({ where }: any) => where.status === 'approved'
      ? null
      : { id: 'learner-application', userId: 'learner-2', requestType: 'APPLICATION', status: 'pending' });
    const service = instructorRequestService(prisma as any);

    const result = await service.getMyRequest('learner-2', 'trace-learner-status');

    expect(result.data.request).toMatchObject({ id: 'learner-application', userId: 'learner-2', status: 'pending' });
    expect(prisma.instructorRequest.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'learner-2' } }));
  });

  it('includes the applicant role for Admin review without exposing an account mutation', async () => {
    const prisma = prismaMock();
    prisma.instructorRequest.findUnique.mockResolvedValue({ id: 'legacy-application', userId: 'learner-2', status: 'pending' });
    prisma.user.findUnique.mockResolvedValue({ role: 'LEARNER' });
    const service = instructorRequestService(prisma as any);

    const result = await service.getById('legacy-application', 'trace-admin-detail');

    expect(result.data).toMatchObject({ id: 'legacy-application', applicantRole: 'LEARNER' });
    expect(prisma.user.update).toBeUndefined();
  });

  it('rejects a partial Course proposal while keeping a fully Course-free application valid', async () => {
    const prisma = prismaMock();
    const service = instructorRequestService(prisma as any);

    await expect(service.create({
      fullName: 'Public Contributor',
      phone: '0901234567',
      expertise: 'Web accessibility',
      experienceYears: 3,
      bio: 'I write practical accessibility guides.',
      professionalEvidence: [{ kind: 'ARTICLE', url: 'https://portfolio.example.test/accessibility', description: 'Accessibility guide' }],
      courseTitle: 'Optional course idea',
    }, 'creator-1', 'trace-1')).rejects.toMatchObject({ status: 400 });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('does not approve a historical Learner application or change its role', async () => {
    const prisma = prismaMock();
    const request = { id: 'application-1', userId: 'learner-1', status: 'pending', requestType: 'APPLICATION', fullName: 'Learner' };
    const tx = {
      user: {
        findUnique: vi.fn().mockResolvedValue({ id: 'learner-1', role: 'LEARNER', status: 'ACTIVE' }),
        update: vi.fn(),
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
    const service = instructorRequestService(prisma as any);

    await expect(service.approve('application-1', {}, 'admin-1', 'trace-1')).rejects.toMatchObject({ status: 409 });
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(tx.instructorRequest.updateMany).not.toHaveBeenCalled();
    expect(tx.creatorCredential.upsert).not.toHaveBeenCalled();
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it('approves a Creator application by granting a credential without changing the account role', async () => {
    const prisma = prismaMock();
    const request = { id: 'application-creator', userId: 'creator-1', status: 'pending', requestType: 'APPLICATION', fullName: 'Creator' };
    const tx = {
      user: {
        findUnique: vi.fn().mockResolvedValue({ id: 'creator-1', role: 'CREATOR', status: 'ACTIVE' }),
        update: vi.fn(),
      },
      instructorRequest: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUnique: vi.fn().mockResolvedValue({ ...request, status: 'approved' }),
      },
      creatorCredential: { upsert: vi.fn().mockResolvedValue({ id: 'credential-1', userId: 'creator-1', status: 'ACTIVE' }) },
      notificationOutbox: { upsert: vi.fn() },
    };
    (prisma as any).$transaction = vi.fn(async (work: (client: typeof tx) => unknown) => work(tx));
    prisma.instructorRequest.findUnique.mockResolvedValue(request);
    const service = instructorRequestService(prisma as any);

    const result = await service.approve('application-creator', {}, 'admin-1', 'trace-creator');

    expect(result.success).toBe(true);
    expect(result.data.userId).toBe('creator-1');
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(tx.creatorCredential.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'creator-1' } }));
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
    const service = instructorRequestService(prisma as any);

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
    const service = instructorRequestService(prisma as any);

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
    const service = instructorRequestService(prisma as any);

    await expect(service.approve('application-1', {}, 'admin-1', 'trace-1')).rejects.toMatchObject({ status: 409 });
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(mocks.writeAuditLog).not.toHaveBeenCalled();
  });

  it('does not overwrite an application when a second Admin review wins the race', async () => {
    const prisma = prismaMock();
    prisma.instructorRequest.findUnique.mockResolvedValue({ id: 'application-1', userId: 'creator-1', status: 'pending', requestType: 'APPLICATION', fullName: 'Creator' });
    prisma.user.findUnique.mockResolvedValue({ id: 'creator-1', role: 'CREATOR', status: 'ACTIVE' });
    prisma.instructorRequest.updateMany.mockResolvedValue({ count: 0 });
    const service = instructorRequestService(prisma as any);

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
    const service = instructorRequestService(prisma as any);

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
    prisma.creatorCredential.findUnique.mockResolvedValue({ id: 'credential-1', status: 'ACTIVE', version: 2, policyVersion: 'v1' });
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

  it('does not infer an active Creator credential from an approved application when the credential row is missing', async () => {
    const prisma = prismaMock();
    prisma.user.findUnique.mockResolvedValue({ id: 'creator-1', role: 'CREATOR', status: 'ACTIVE' });
    prisma.instructorRequest.findFirst
      .mockResolvedValueOnce({ id: 'application-1', status: 'approved', requestType: 'APPLICATION' })
      .mockResolvedValueOnce({ id: 'application-1' });
    (prisma as any).creatorCredential = { findUnique: vi.fn().mockResolvedValue(null) };
    const service = new InternalService(prisma as any);

    const result = await service.getCreatorEligibility('creator-1', 'trace-missing-credential');

    expect(result.data).toMatchObject({ eligible: false, credentialStatus: 'REVOKED', credential: null });
  });
});
