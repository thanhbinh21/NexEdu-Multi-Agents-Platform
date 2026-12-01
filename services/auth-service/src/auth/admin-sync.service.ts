import { Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { logger } from '@lms/logger';
import { PrismaService } from '../prisma/prisma.service';
import { ADMIN_CAPABILITIES } from '../admin/admin-grants.service';
import { isAdminEmailAllowed } from './admin-email-allowlist';
import { writeAuditLog } from '../lib/audit';

const emailSchema = z.string().trim().toLowerCase().email();

export type ConfiguredAdminAccount = {
  slot: number;
  stableId: string;
  email: string;
  name: string;
  password: string;
};

const SLOT_STABLE_IDS = ['nexedu-canonical-admin', 'nexedu-knowledge-reviewer'] as const;

export function parseConfiguredAdminAccounts(env: NodeJS.ProcessEnv = process.env): ConfiguredAdminAccount[] {
  const allowlistRaw = env.NEXEDU_ADMIN_EMAIL_ALLOWLIST;
  if (typeof allowlistRaw !== 'string' || !allowlistRaw.trim()) {
    return [];
  }

  const allowlist = allowlistRaw.split(',').map((entry) => entry.trim().toLowerCase());
  if (allowlist.length !== 2 || new Set(allowlist).size !== 2
    || allowlist.some((entry) => !emailSchema.safeParse(entry).success || !entry.endsWith('@gmail.com'))) {
    throw new Error('NEXEDU_ADMIN_EMAIL_ALLOWLIST must contain exactly two distinct Gmail addresses.');
  }
  if (Object.entries(env).some(([key, value]) => value && /^NEXEDU_ADMIN_\d+_(EMAIL|NAME|PASSWORD)$/.test(key)
    && !/^NEXEDU_ADMIN_[12]_/.test(key))) {
    throw new Error('Only Admin configuration slots 1 and 2 are supported.');
  }

  const accounts = SLOT_STABLE_IDS.map((stableId, index): ConfiguredAdminAccount => {
    const slot = index + 1;
    const rawEmail = env[`NEXEDU_ADMIN_${slot}_EMAIL`];
    const rawName = env[`NEXEDU_ADMIN_${slot}_NAME`];
    const rawPassword = env[`NEXEDU_ADMIN_${slot}_PASSWORD`];
    const parsedEmail = emailSchema.safeParse(rawEmail ?? '');
    if (!parsedEmail.success) {
      throw new Error(`NEXEDU_ADMIN_${slot}_EMAIL must be a valid email address.`);
    }
    if (!isAdminEmailAllowed(parsedEmail.data, allowlistRaw)) {
      throw new Error(`NEXEDU_ADMIN_${slot}_EMAIL must be included in NEXEDU_ADMIN_EMAIL_ALLOWLIST.`);
    }
    const name = (rawName ?? '').trim();
    if (!name) {
      throw new Error(`NEXEDU_ADMIN_${slot}_NAME is required.`);
    }
    if (typeof rawPassword !== 'string' || rawPassword.length < 12 || rawPassword.startsWith('replace-')) {
      throw new Error(`NEXEDU_ADMIN_${slot}_PASSWORD must be at least 12 characters and not a placeholder.`);
    }

    return {
      slot,
      stableId,
      email: parsedEmail.data,
      name,
      password: rawPassword,
    };
  });

  const uniqueEmails = new Set(accounts.map((a) => a.email));
  if (uniqueEmails.size !== accounts.length) {
    throw new Error('Configured Admin account emails must be distinct.');
  }

  return accounts;
}

@Injectable()
export class AdminSyncService {
  constructor(private readonly prisma: PrismaService) {}

  async syncFromEnv(env: NodeJS.ProcessEnv = process.env): Promise<{ syncedCount: number; revokedCount: number }> {
    const allowlistRaw = env.NEXEDU_ADMIN_EMAIL_ALLOWLIST;
    if (typeof allowlistRaw !== 'string' || !allowlistRaw.trim()) {
      logger.warn('NEXEDU_ADMIN_EMAIL_ALLOWLIST is not configured; skipping Admin account sync.');
      return { syncedCount: 0, revokedCount: 0 };
    }

    const configured = parseConfiguredAdminAccounts(env);
    const now = new Date();
    const syncedIds: string[] = [];
    const createdIds: string[] = [];

    const result = await this.prisma.$transaction(async (tx) => {
      for (const account of configured) {
        const byEmail = await tx.user.findFirst({
          where: { email: { equals: account.email, mode: 'insensitive' } },
        });
        const byStableId = await tx.user.findUnique({
          where: { id: account.stableId },
        });

        const target = byEmail ?? byStableId;
        if ((byStableId && byStableId.email.trim().toLowerCase() !== account.email)
          || (byEmail && byStableId && byEmail.id !== byStableId.id)
          || (target && target.role !== 'ADMIN')) {
          throw new Error(`Admin email collision for configured slot ${account.slot}.`);
        }

        const passwordUnchanged = target ? await bcrypt.compare(account.password, target.password) : false;
        const passwordHash = passwordUnchanged ? target!.password : await bcrypt.hash(account.password, 10);

        const authChanged = Boolean(
          target && (
            !passwordUnchanged
            || target.email.toLowerCase() !== account.email
          ),
        );

        let savedId: string;
        if (target) {
          const updated = await tx.user.update({
            where: { id: target.id },
            data: {
              email: account.email,
              name: account.name,
              username: null,
              avatar: null,
              sourceType: 'CREDENTIALS',
              legacyAuthAllowed: true,
              password: passwordHash,
              passwordSetAt: passwordUnchanged ? (target.passwordSetAt ?? target.createdAt ?? now) : now,
              emailVerifiedAt: target.emailVerifiedAt ?? now,
              ...(authChanged ? { authVersion: { increment: 1 } } : {}),
            },
            select: { id: true },
          });
          savedId = updated.id;
          if (authChanged) {
            await tx.refreshToken.deleteMany({ where: { userId: savedId } });
            await tx.authSession.updateMany({
              where: { userId: savedId, revokedAt: null },
              data: { revokedAt: now },
            });
          }
        } else {
          const created = await tx.user.create({
            data: {
              id: account.stableId,
              email: account.email,
              name: account.name,
              username: null,
              role: 'ADMIN',
              status: 'ACTIVE',
              avatar: null,
              sourceType: 'CREDENTIALS',
              legacyAuthAllowed: true,
              password: passwordHash,
              passwordSetAt: now,
              emailVerifiedAt: now,
            },
            select: { id: true },
          });
          savedId = created.id;
          createdIds.push(savedId);
        }
        syncedIds.push(savedId);
      }

      // Bootstrap grants only with new identity creation. Restarts preserve all owner revocations.
      for (const adminId of createdIds) {
        await tx.adminCapabilityGrant.createMany({
          data: ADMIN_CAPABILITIES.map((capability) => ({
            granteeId: adminId,
            capability,
            scope: 'GLOBAL',
            grantedBy: 'system:env-admin-sync',
            approvalRef: 'SERVER-ENV-ADMIN-SYNC',
            reason: 'Initial Admin capability grant from server configuration',
          })),
        });
      }

      // Revoke and deactivate any ADMIN user no longer in NEXEDU_ADMIN_EMAIL_ALLOWLIST without destroying audit history.
      const allAdmins = await tx.user.findMany({
        where: { role: 'ADMIN' },
        select: { id: true, email: true, status: true },
      });
      const toRevoke = allAdmins.filter((row) => !isAdminEmailAllowed(row.email, allowlistRaw));
      for (const obsolete of toRevoke) {
        await tx.adminCapabilityGrant.updateMany({
          where: { granteeId: obsolete.id, revokedAt: null },
          data: { revokedAt: now, revokedBy: 'system:admin-allowlist-sync' },
        });
        await tx.authSession.updateMany({
          where: { userId: obsolete.id, revokedAt: null },
          data: { revokedAt: now },
        });
        await tx.refreshToken.deleteMany({ where: { userId: obsolete.id } });
        await tx.user.update({
          where: { id: obsolete.id },
          data: {
            role: 'LEARNER',
            status: 'SUSPENDED',
            authVersion: { increment: 1 },
          },
        });
        await writeAuditLog({
          actorId: 'system:admin-allowlist-sync',
          actorRole: 'SYSTEM',
          action: 'ADMIN_ALLOWLIST_REVOKED',
          resourceType: 'USER',
          resourceId: obsolete.id,
          payload: { previousRole: 'ADMIN', nextRole: 'LEARNER', nextStatus: 'SUSPENDED' },
          traceId: `admin-sync-${now.getTime()}`,
        }, tx);
      }

      return { syncedCount: syncedIds.length, revokedCount: toRevoke.length };
    }, { timeout: 30_000 });

    logger.info(
      { syncedCount: result.syncedCount, revokedCount: result.revokedCount },
      'Synchronized Admin accounts from server environment configuration',
    );
    return result;
  }
}
