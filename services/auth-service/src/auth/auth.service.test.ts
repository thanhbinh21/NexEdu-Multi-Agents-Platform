import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';

const authMocks = vi.hoisted(() => ({
  compare: vi.fn(),
  generateTokenPair: vi.fn(),
  verifyToken: vi.fn(),
  setSession: vi.fn(),
  deleteSession: vi.fn(),
  writeAuditLog: vi.fn(),
}));

vi.mock('bcryptjs', () => ({ default: { compare: authMocks.compare, hash: vi.fn() } }));
vi.mock('../lib/jwt', () => ({
  generateTokenPair: authMocks.generateTokenPair,
  verifyToken: authMocks.verifyToken,
}));
vi.mock('../lib/redis', () => ({
  setSession: authMocks.setSession,
  deleteSession: authMocks.deleteSession,
}));
vi.mock('../lib/env', () => ({ getEnv: () => ({ JWT_SECRET: 'test-secret' }) }));
vi.mock('../lib/audit', () => ({ writeAuditLog: authMocks.writeAuditLog }));
vi.mock('@lms/db-prisma', () => ({ withRetry: (operation: () => unknown) => operation() }));

function createPrismaMock() {
  return {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    refreshToken: {
      findUnique: vi.fn(),
      create: vi.fn(),
      deleteMany: vi.fn(),
    },
    $transaction: vi.fn(),
  };
}

describe('AuthService containment policy', () => {
  let prisma: ReturnType<typeof createPrismaMock>;
  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = createPrismaMock();
    service = new AuthService(prisma as any);
    authMocks.compare.mockResolvedValue(true);
    authMocks.generateTokenPair.mockReturnValue({ accessToken: 'access', refreshToken: 'refresh' });
  });

  it.each(['SUSPENDED', 'BANNED'])('does not mint tokens for a %s account during login', async (status) => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1', email: 'learner@example.test', password: 'hash', name: 'Learner', username: 'learner', role: 'STUDENT', status,
    });

    await expect(service.login({ email: 'learner@example.test', password: 'password123' }, 'trace-login'))
      .rejects.toMatchObject({ status: 403 });

    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it.each(['SUSPENDED', 'BANNED'])('revokes and rejects a refresh token for a %s account', async (status) => {
    prisma.refreshToken.findUnique.mockResolvedValue({
      id: 'refresh-1', token: 'refresh', expiresAt: new Date(Date.now() + 60_000),
      user: { id: 'user-1', email: 'learner@example.test', role: 'STUDENT', status },
    });
    authMocks.verifyToken.mockReturnValue({ type: 'refresh', userId: 'user-1' });

    await expect(service.refresh({ refreshToken: 'refresh' }, 'trace-refresh'))
      .rejects.toMatchObject({ status: 403 });

    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
    expect(authMocks.generateTokenPair).not.toHaveBeenCalled();
  });

  it('keeps the legacy become-educator endpoint as a non-mutating forbidden response', async () => {
    await expect(service.becomeEducator({ headers: { 'x-user-id': 'user-1' } } as any, 'trace-role'))
      .rejects.toMatchObject({ status: 403 });

    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.refreshToken.create).not.toHaveBeenCalled();
  });
});
