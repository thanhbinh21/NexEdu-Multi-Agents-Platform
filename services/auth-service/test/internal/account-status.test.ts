import 'reflect-metadata';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BadRequestException, HttpException } from '@nestjs/common';
import { GUARDS_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { INTERNAL_SCOPES_METADATA_KEY, InternalGuard } from '@lms/nestjs-common';
import { InternalController } from '../../src/internal/internal.controller';
import { InternalService } from '../../src/internal/internal.service';

describe('internal account status projection', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('returns only canonical identity/status fields and checks Admin ENV authority', async () => {
    vi.stubEnv('NEXEDU_ADMIN_EMAIL_ALLOWLIST', 'admin@example.test');
    const prisma = { user: { findUnique: vi.fn().mockResolvedValue({
      id: 'admin-1', email: 'admin@example.test', role: 'ADMIN', status: 'ACTIVE', password: 'secret',
    }) } };

    const result = await new InternalService(prisma as never).getAccountStatus('admin-1', 'trace-account-status');

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'admin-1' }, select: { id: true, email: true, role: true, status: true },
    });
    expect(result.data).toEqual({ id: 'admin-1', role: 'ADMIN', status: 'ACTIVE' });
    expect(result.data).not.toHaveProperty('email');
    expect(result.data).not.toHaveProperty('password');
  });

  it('canonicalizes the legacy Student role without exposing profile fields', async () => {
    const prisma = { user: { findUnique: vi.fn().mockResolvedValue({
      id: 'student-1', email: 'learner@example.test', role: 'STUDENT', status: 'ACTIVE',
    }) } };

    const result = await new InternalService(prisma as never).getAccountStatus('student-1', 'trace-student-status');

    expect(result.data).toEqual({ id: 'student-1', role: 'LEARNER', status: 'ACTIVE' });
  });

  it('rejects Admin identities outside the trusted ENV allowlist', async () => {
    vi.stubEnv('NEXEDU_ADMIN_EMAIL_ALLOWLIST', 'allowed@example.test');
    const prisma = { user: { findUnique: vi.fn().mockResolvedValue({
      id: 'admin-1', email: 'blocked@example.test', role: 'ADMIN', status: 'ACTIVE',
    }) } };

    await expect(new InternalService(prisma as never).getAccountStatus('admin-1', 'trace-denied-admin'))
      .rejects.toSatisfy((error) => error instanceof HttpException && error.getStatus() === 403);
  });

  it('validates the ID and registers the route behind the exact internal scope', async () => {
    const service = { getAccountStatus: vi.fn().mockResolvedValue({ data: { id: 'admin-1', role: 'ADMIN', status: 'ACTIVE' } }) };
    const controller = new InternalController(service as never, {} as never);

    expect(Reflect.getMetadata(PATH_METADATA, InternalController.prototype.getAccountStatus)).toBe('accounts/:id/status');
    expect(Reflect.getMetadata(INTERNAL_SCOPES_METADATA_KEY, InternalController.prototype.getAccountStatus)).toEqual(['auth:account-status:read']);
    expect(Reflect.getMetadata(GUARDS_METADATA, InternalController)).toContain(InternalGuard);
    await expect(controller.getAccountStatus('admin-1', 'trace-route')).resolves.toEqual({
      data: { id: 'admin-1', role: 'ADMIN', status: 'ACTIVE' },
    });
    await expect(controller.getAccountStatus('x'.repeat(121), 'trace-route')).rejects.toBeInstanceOf(BadRequestException);
    expect(service.getAccountStatus).toHaveBeenCalledOnce();
  });
});
