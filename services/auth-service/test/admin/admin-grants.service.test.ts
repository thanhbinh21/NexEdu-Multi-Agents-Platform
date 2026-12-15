import { beforeEach, describe, expect, it, vi } from 'vitest';

const audit = vi.hoisted(() => ({ writeAuditLog: vi.fn() }));
vi.mock('../../src/lib/audit', () => audit);
vi.mock('../../src/auth/admin-email-allowlist', () => ({ isAdminEmailAllowed: () => true }));

import { AdminGrantsService, ADMIN_CAPABILITIES } from '../../src/admin/admin-grants.service';

describe('AdminGrantsService retired refund capability', () => {
  const prisma = {
    user: { findUnique: vi.fn() },
    adminCapabilityGrant: { create: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
  };
  const service = new AdminGrantsService(prisma as never);

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.user.findUnique.mockResolvedValue({
      id: 'admin-2',
      role: 'ADMIN',
      status: 'ACTIVE',
      email: 'admin@example.test',
      name: 'Admin Two',
    });
    prisma.adminCapabilityGrant.create.mockResolvedValue({
      id: 'grant-1',
      validFrom: new Date('2026-12-12T00:00:00.000Z'),
      expiresAt: null,
    });
  });

  it('rejects new finance.refund grants before reading or mutating grant records', async () => {
    await expect(service.createGrant({
      granteeId: 'admin-2',
      capability: 'finance.refund',
      scope: 'GLOBAL',
      approvalRef: 'PO-REFUND-REMOVAL',
      reason: 'Voluntary refund workflow removed',
    }, 'admin-1', 'trace-refund-capability-retired')).rejects.toMatchObject({ status: 400 });

    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.adminCapabilityGrant.create).not.toHaveBeenCalled();
    expect(audit.writeAuditLog).not.toHaveBeenCalled();
  });

  it('removes finance.refund from the grant allowlist and denies existing grants', async () => {
    expect(ADMIN_CAPABILITIES).not.toContain('finance.refund');

    await expect(service.checkCapability({
      userId: 'admin-2',
      capability: 'finance.refund',
    }, 'trace-refund-capability-check')).resolves.toMatchObject({
      success: true,
      data: { allowed: false, grantId: null },
    });

    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.adminCapabilityGrant.findMany).not.toHaveBeenCalled();
  });

  it('does not include pre-existing finance.refund grants in effective capabilities', async () => {
    prisma.adminCapabilityGrant.findMany.mockResolvedValue([
      { id: 'old-refund-grant', capability: 'finance.refund', scope: 'GLOBAL', expiresAt: null },
      { id: 'read-grant', capability: 'finance.read', scope: 'GLOBAL', expiresAt: null },
    ]);

    const result = await service.getMyEffectiveCapabilities('admin-2', 'trace-refund-capability-list');

    expect(result.data.capabilities).toEqual(['finance.read']);
    expect(result.data.grants.map((grant) => grant.id)).toEqual(['read-grant']);
  });

  it('does not activate a historical capability outside the current grant allowlist', async () => {
    prisma.adminCapabilityGrant.findFirst.mockResolvedValue({ id: 'legacy-grant' });

    await expect(service.checkCapability({
      userId: 'admin-2',
      capability: 'finance.legacy_refund',
    }, 'trace-legacy-capability-check')).resolves.toMatchObject({
      success: true,
      data: { allowed: false, grantId: null },
    });

    expect(prisma.adminCapabilityGrant.findFirst).not.toHaveBeenCalled();
  });
});
