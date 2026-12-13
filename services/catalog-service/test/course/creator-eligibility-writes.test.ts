import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@lms/cache', () => ({ cacheInvalidate: vi.fn(), cacheInvalidatePattern: vi.fn() }));
vi.mock('../../src/infrastructure/clients/auth-client.js', () => ({
  checkCreatorMutationEligibility: vi.fn(async () => ({ allowed: true })),
  fetchCreatorEligibility: vi.fn(async () => null),
  fetchInternalInstructors: vi.fn(async () => []),
  fetchInternalUsersBatch: vi.fn(async () => ({})),
  resolveCreatorAvatar: vi.fn((account: any, legacyAvatar: any) => account?.avatar || (account && !account.avatarCustomized ? legacyAvatar ?? null : null)),
}));

const { CourseController } = await import('../../src/modules/course/course.controller.js');
const { InstructorController } = await import('../../src/modules/instructor/instructor.controller.js');
import { checkCreatorMutationEligibility } from '../../src/infrastructure/clients/auth-client.js';

function response() {
  const res: any = { statusCode: 0, body: null };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: unknown) => { res.body = body; return res; };
  return res;
}

describe('selected Creator writes require current eligibility', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each(['CREATOR', 'INSTRUCTOR'])('blocks %s profile writes on denial and outage without changing profile data', async (role) => {
    const prisma: any = {
      instructorProfile: {
        findUnique: vi.fn().mockResolvedValue({ instructorId: 'creator-1', slug: 'creator-one' }),
        upsert: vi.fn(),
      },
    };
    const controller = new InstructorController(prisma);
    const payload = { displayName: 'Creator One', slug: 'creator-one' };

    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({ allowed: false, statusCode: 403, message: 'Not eligible' });
    const denied = response();
    await controller.updateMyInstructorProfile({
      headers: { 'x-trace-id': 'trace-profile-denied' }, user: { userId: 'creator-1', userRole: role }, body: payload,
    } as any, denied);

    expect(denied.statusCode).toBe(403);
    expect(prisma.instructorProfile.upsert).not.toHaveBeenCalled();

    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({ allowed: false, statusCode: 503, message: 'Eligibility unavailable' });
    const unavailable = response();
    await controller.updateMyInstructorProfile({
      headers: { 'x-trace-id': 'trace-profile-unavailable' }, user: { userId: 'creator-1', userRole: role }, body: payload,
    } as any, unavailable);

    expect(unavailable.statusCode).toBe(503);
    expect(prisma.instructorProfile.upsert).not.toHaveBeenCalled();
  });

  it.each(['CREATOR', 'INSTRUCTOR'])('blocks %s course deletion on denial and outage without deleting the draft', async (role) => {
    const prisma: any = {
      course: {
        findUnique: vi.fn().mockResolvedValue({ id: 'course-1', instructorId: 'creator-1', status: 'DRAFT' }),
        delete: vi.fn(),
      },
    };
    const controller = new CourseController(prisma, {} as any);
    const request = () => ({
      headers: { 'x-trace-id': 'trace-delete' }, params: { id: 'course-1' },
      user: { userId: 'creator-1', userRole: role },
    });

    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({ allowed: false, statusCode: 403, message: 'Not eligible' });
    const denied = response();
    await controller.deleteCourse(request() as any, denied);
    expect(denied.statusCode).toBe(403);
    expect(prisma.course.delete).not.toHaveBeenCalled();

    vi.mocked(checkCreatorMutationEligibility).mockResolvedValueOnce({ allowed: false, statusCode: 503, message: 'Eligibility unavailable' });
    const unavailable = response();
    await controller.deleteCourse(request() as any, unavailable);
    expect(unavailable.statusCode).toBe(503);
    expect(prisma.course.delete).not.toHaveBeenCalled();
  });

  it('keeps the existing profile read available without an eligibility lookup', async () => {
    const profile = { instructorId: 'creator-1', slug: 'creator-one', displayName: 'Creator One' };
    const prisma: any = { instructorProfile: { findUnique: vi.fn().mockResolvedValue(profile) } };
    const controller = new InstructorController(prisma);
    const res = response();

    await controller.getMyInstructorProfile({
      headers: { 'x-trace-id': 'trace-profile-read' }, user: { userId: 'creator-1', userRole: 'CREATOR' },
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toEqual({ ...profile, effectiveAvatar: null });
    expect(checkCreatorMutationEligibility).not.toHaveBeenCalled();
  });

  it('saves a Creator profile when optional social links are left blank', async () => {
    const profile = { instructorId: 'creator-1', slug: 'creator-one', displayName: 'Creator One' };
    const prisma: any = {
      instructorProfile: {
        findUnique: vi.fn().mockResolvedValue(profile),
        upsert: vi.fn().mockResolvedValue(profile),
      },
    };
    const controller = new InstructorController(prisma);
    const res = response();

    await controller.updateMyInstructorProfile({
      headers: { 'x-trace-id': 'trace-profile-blank-links' },
      user: { userId: 'creator-1', userRole: 'CREATOR' },
      body: {
        displayName: 'Creator One', slug: 'creator-one',
        socialLinks: { website: '', facebook: '', youtube: '', twitter: '', linkedin: '' },
      },
    } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(prisma.instructorProfile.upsert).toHaveBeenCalledOnce();
    expect(prisma.instructorProfile.upsert.mock.calls[0][0].update.socialLinks).toEqual({});
  });

  it('rejects unsupported social-link protocols without throwing', async () => {
    const prisma: any = {
      instructorProfile: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
      },
    };
    const controller = new InstructorController(prisma);
    const res = response();

    await controller.updateMyInstructorProfile({
      headers: { 'x-trace-id': 'trace-profile-bad-link' },
      user: { userId: 'creator-1', userRole: 'CREATOR' },
      body: { displayName: 'Creator One', socialLinks: { website: 'ftp://example.test/profile' } },
    } as any, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
    expect(prisma.instructorProfile.upsert).not.toHaveBeenCalled();
  });
});
