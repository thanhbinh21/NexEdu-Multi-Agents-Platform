import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { GUARDS_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { SERVICE_PURPOSE_METADATA_KEY, SERVICE_SCOPES_METADATA_KEY, ServiceTokenGuard } from '@lms/nestjs-common';
import { AgentAccountController } from '../../src/internal/agent-account.controller';
import { InternalService } from '../../src/internal/internal.service';

const accountId = 'f876bf29-50fb-4ff3-b1dc-a1fb2a087a21';

describe('narrow Agent account eligibility read', () => {
  it('accepts bounded opaque Auth IDs and rejects unbounded account IDs', async () => {
    const service = { getAgentAccountEligibility: vi.fn(async (id: string) => ({ id })) };
    const controller = new AgentAccountController(service as never);

    await expect(controller.getEligibility('nexedu-canonical-student-free', 'trace-agent-account'))
      .resolves.toEqual({ id: 'nexedu-canonical-student-free' });
    await expect(controller.getEligibility('x'.repeat(121), 'trace-agent-account'))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns only current eligibility facts and canonicalizes the retained Student role alias', async () => {
    const account = { id: accountId, role: 'STUDENT', status: 'ACTIVE', emailVerifiedAt: new Date('2026-10-27T00:00:00.000Z') };
    const prisma = { user: { findUnique: vi.fn(async ({ select }: any) => Object.fromEntries(Object.keys(select).map((key) => [key, account[key as keyof typeof account]]))) } };

    const result = await new InternalService(prisma as never).getAgentAccountEligibility(accountId, 'trace-agent-account');

    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { id: accountId }, select: { id: true, role: true, status: true, emailVerifiedAt: true } });
    expect(result.data).toEqual({ id: accountId, role: 'LEARNER', status: 'ACTIVE', emailVerifiedAt: '2026-10-27T00:00:00.000Z' });
    expect(result.data).not.toHaveProperty('email');
  });

  it('registers the route behind its narrow service scope and purpose', () => {
    expect(Reflect.getMetadata(PATH_METADATA, AgentAccountController)).toBe('internal/agent-accounts');
    expect(Reflect.getMetadata(PATH_METADATA, AgentAccountController.prototype.getEligibility)).toBe(':id');
    expect(Reflect.getMetadata(SERVICE_SCOPES_METADATA_KEY, AgentAccountController)).toEqual(['auth:agent-eligibility:read']);
    expect(Reflect.getMetadata(SERVICE_PURPOSE_METADATA_KEY, AgentAccountController)).toBe('auth-agent-eligibility-read');
    expect(Reflect.getMetadata(GUARDS_METADATA, AgentAccountController)).toContain(ServiceTokenGuard);
  });
});
