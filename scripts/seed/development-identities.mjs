#!/usr/bin/env node
import { PrismaClient } from '../../services/auth-service/src/generated/prisma/index.js';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities, synchronizeDevelopmentUser } from '../lib/development-identities.cjs';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';

const DEFAULT_ADMIN_CAPABILITIES = [
  'people.read',
  'people.manage',
  'people.export_pii',
  'people.credential.reset',
  'creator.review',
  'catalog.edit',
  'catalog.review',
  'catalog.publish',
  'catalog.moderate',
  'learning.read',
  'learning.evidence',
  'finance.read',
  'finance.reconcile',
  'finance.refund',
  'finance.payout.review',
  'finance.payout.settle',
  'finance.payout.reveal_bank',
  'ai.read',
  'ai.config',
  'ai.recovery',
  'support.read',
  'support.manage',
  'notify.send',
  'ops.read',
  'ops.recovery',
  'config.edit',
  'config.approve',
  'audit.read',
];

loadDevelopmentIdentityEnv();
const identities = resolveDevelopmentIdentities();
const [{ connectionString }] = await resolveAndVerifyDevelopmentTargets(['auth']);
const db = new PrismaClient({ datasources: { db: { url: connectionString } } });
try {
  await db.$transaction(async (tx) => {
    for (const { password, ...identity } of identities) await synchronizeDevelopmentUser(tx, identity, password);
    const admins = identities.filter((item) => item.role === 'ADMIN');
    const allowedAdminEmails = new Set(admins.map((a) => a.email.toLowerCase()));
    const now = new Date();
    const obsoleteAdmins = await tx.user.findMany({
      where: { role: 'ADMIN' },
      select: { id: true, email: true },
    });
    for (const obsolete of obsoleteAdmins) {
      if (allowedAdminEmails.has(obsolete.email.toLowerCase())) continue;
      await tx.adminCapabilityGrant.updateMany({
        where: { granteeId: obsolete.id, revokedAt: null },
        data: { revokedAt: now, revokedBy: 'system:dev-seed-accounts' },
      });
      await tx.authSession.updateMany({
        where: { userId: obsolete.id, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.refreshToken.deleteMany({ where: { userId: obsolete.id } });
      await tx.user.update({
        where: { id: obsolete.id },
        data: { role: 'LEARNER', status: 'SUSPENDED', authVersion: { increment: 1 } },
      });
    }
    for (const admin of admins) {
      const peer = admins.find((other) => other.id !== admin.id)?.id ?? 'bo-bootstrap';
      const existing = await tx.adminCapabilityGrant.findMany({
        where: { granteeId: admin.id, revokedAt: null },
        select: { capability: true },
      });
      const activeSet = new Set(existing.map((row) => row.capability));
      const missing = DEFAULT_ADMIN_CAPABILITIES.filter((cap) => !activeSet.has(cap));
      if (missing.length > 0) {
        await tx.adminCapabilityGrant.createMany({
          data: missing.map((capability) => ({
            granteeId: admin.id,
            capability,
            scope: 'GLOBAL',
            grantedBy: peer,
            approvalRef: 'PO-DEV-BOOTSTRAP-2026-11-27',
            reason: 'Initial full capability grant for standardized primary Admin',
          })),
        });
      }
    }
  }, { timeout: 30_000 });
  console.log('Synchronized reusable Learner/Creator/Admin/Reviewer development identities and Admin capability grants on the verified Auth target.');
} catch {
  console.error('Development identity synchronization failed; check identity collisions and development database availability.');
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
