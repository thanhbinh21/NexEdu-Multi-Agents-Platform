import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InstructorRequestService } from '../../src/instructor-request/instructor-request.service';

const mocks = vi.hoisted(() => ({
  axiosPost: vi.fn(),
  writeAuditLog: vi.fn(),
}));

vi.mock('axios', () => ({ default: { post: mocks.axiosPost } }));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('../../src/lib/audit', () => ({ writeAuditLog: mocks.writeAuditLog }));

function prismaMock() {
  return {
    user: { findUnique: vi.fn(), findMany: vi.fn() },
    instructorRequest: { findUnique: vi.fn(), update: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
  };
}

describe('Creator application lifecycle', () => {
  beforeEach(() => vi.clearAllMocks());

  it('approves publishing eligibility without mutating account type', async () => {
    const prisma = prismaMock();
    const request = { id: 'application-1', userId: 'creator-1', status: 'pending', fullName: 'Creator' };
    prisma.instructorRequest.findUnique.mockResolvedValue(request);
    prisma.instructorRequest.update.mockResolvedValue({ ...request, status: 'approved' });
    const service = new InstructorRequestService(prisma as any);

    const result = await service.approve('application-1', {}, 'admin-1', 'trace-1');

    expect(result.success).toBe(true);
    expect(prisma.instructorRequest.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'application-1' },
      data: expect.objectContaining({ status: 'approved' }),
    }));
    expect((prisma as any).user.update).toBeUndefined();
  });
});
