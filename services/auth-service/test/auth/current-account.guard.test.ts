import { HttpException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CurrentAccountGuard } from '../../src/auth/current-account.guard';

function createContext(headers: Record<string, string>) {
  const request: Record<string, any> = { headers };
  const response = { locals: {} as Record<string, unknown> };
  const context = {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as any;
  return { context, request, response };
}

describe('CurrentAccountGuard', () => {
  const prisma = { user: { findUnique: vi.fn() } };
  const guard = new CurrentAccountGuard(prisma as any);

  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.unstubAllEnvs());

  it('rejects an active account whose role changed after an Admin token was issued', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'admin-1', role: 'LEARNER', status: 'ACTIVE' });
    const { context } = createContext({
      'x-user-id': 'admin-1',
      'x-user-role': 'ADMIN',
      'x-trace-id': 'trace-demoted-admin',
    });

    await expect(guard.canActivate(context)).rejects.toSatisfy(
      (error) => error instanceof HttpException && error.getStatus() === 403,
    );
  });

  it('rejects a suspended account even when its current and claimed roles still match', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'admin-1', role: 'ADMIN', status: 'SUSPENDED' });
    const { context } = createContext({ 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN' });

    await expect(guard.canActivate(context)).rejects.toSatisfy(
      (error) => error instanceof HttpException && error.getStatus() === 403,
    );
  });

  it('rejects a stale Admin JWT when the database email is outside the configured allowlist', async () => {
    vi.stubEnv('NEXEDU_ADMIN_EMAIL_ALLOWLIST', 'allowed@example.test');
    prisma.user.findUnique.mockResolvedValue({
      id: 'admin-1', email: 'blocked@example.test', role: 'ADMIN', status: 'ACTIVE',
    });
    const { context } = createContext({
      'x-user-id': 'admin-1',
      'x-user-role': 'ADMIN',
      'x-user-email': 'allowed@example.test',
    });

    await expect(guard.canActivate(context)).rejects.toSatisfy(
      (error) => error instanceof HttpException && error.getStatus() === 403,
    );
  });

  it('returns a sanitized service-unavailable response when the account store cannot be checked', async () => {
    prisma.user.findUnique.mockRejectedValue(new Error('private database failure'));
    const { context } = createContext({ 'x-user-id': 'admin-1', 'x-user-role': 'ADMIN' });

    await expect(guard.canActivate(context)).rejects.toSatisfy(
      (error) => error instanceof HttpException && error.getStatus() === 503
        && !(error.getResponse() as Record<string, unknown>).message?.toString().includes('private database failure'),
    );
  });

  it('accepts canonical legacy role aliases and replaces request identity with the current account values', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'learner-1', role: 'LEARNER', status: 'ACTIVE' });
    const { context, request, response } = createContext({
      'x-user-id': 'learner-1',
      'x-user-role': 'STUDENT',
      'x-user-email': 'learner@example.test',
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.userRole).toBe('LEARNER');
    expect(request.user.userRole).toBe('LEARNER');
    expect(response.locals.userRole).toBe('LEARNER');
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'learner-1' },
      select: { id: true, email: true, role: true, status: true },
    });
  });
});
