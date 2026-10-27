import type { Prisma } from '../generated/prisma';
import type { AuditLogInput } from '../lib/audit';
import { writeAuditLog } from '../lib/audit';

export async function lockUserSessions(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$executeRawUnsafe(
    'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
    `auth-session:user:${userId}`,
  );
}

export async function updatePasswordAndRevokeSessions(
  tx: Prisma.TransactionClient,
  input: {
    userId: string;
    hashedPassword: string;
    audit: Omit<AuditLogInput, 'resourceType' | 'resourceId'> | ((user: { id: string; role: string; status: string }) => Omit<AuditLogInput, 'resourceType' | 'resourceId'>);
    validateUser?: (user: { id: string; role: string; status: string }) => void;
    markEmailVerified?: boolean;
    lockAlreadyHeld?: boolean;
  },
): Promise<{ id: string; role: string; status: string } | null> {
  if (!input.lockAlreadyHeld) await lockUserSessions(tx, input.userId);
  const user = await tx.user.findUnique({
    where: { id: input.userId },
    select: { id: true, role: true, status: true },
  });
  if (!user) return null;
  input.validateUser?.(user);

  const now = new Date();
  await tx.user.update({
    where: { id: input.userId },
    data: {
      password: input.hashedPassword,
      passwordSetAt: now,
      authVersion: { increment: 1 },
      ...(input.markEmailVerified ? { emailVerifiedAt: now } : {}),
    },
  });
  await tx.refreshToken.deleteMany({ where: { userId: input.userId } });
  await tx.passwordResetToken.updateMany({
    where: { userId: input.userId, usedAt: null }, data: { usedAt: now },
  });
  await tx.authChallenge.updateMany({
    where: { userId: input.userId, consumedAt: null }, data: { consumedAt: now },
  });
  await tx.googleOAuthState.updateMany({
    where: { userId: input.userId, consumedAt: null }, data: { consumedAt: now },
  });
  await tx.googleOAuthHandoff.updateMany({
    where: { userId: input.userId, consumedAt: null }, data: { consumedAt: now },
  });
  const audit = typeof input.audit === 'function' ? input.audit(user) : input.audit;
  await writeAuditLog({
    ...audit,
    resourceType: 'USER',
    resourceId: input.userId,
  }, tx);

  return user;
}
