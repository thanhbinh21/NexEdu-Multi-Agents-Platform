import type { Prisma } from '../generated/prisma';
import type { AuditLogInput } from '../lib/audit';
import { writeAuditLog } from '../lib/audit';
import { enqueueAuthSecurityNotificationIntent } from '../notification-outbox/notification-outbox';

export async function lockUserSessions(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$executeRawUnsafe(
    'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
    `auth-session:user:${userId}`,
  );
}

export async function hasActiveAuthSession(tx: Prisma.TransactionClient, userId: string, sessionId: string | null | undefined, now = new Date()): Promise<boolean> {
  if (!sessionId) return true;
  return Boolean(await tx.authSession.findFirst({
    where: { id: sessionId, userId, revokedAt: null, expiresAt: { gt: now } },
    select: { id: true },
  }));
}

export async function revokeAuthSessions(tx: Prisma.TransactionClient, userId: string, revokedAt = new Date()): Promise<void> {
  await tx.authSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt } });
  await tx.refreshToken.deleteMany({ where: { userId, sessionId: null } });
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
    select: { id: true, email: true, role: true, status: true },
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
  await revokeAuthSessions(tx, input.userId, now);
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
  const auditLog = await writeAuditLog({
    ...audit,
    resourceType: 'USER',
    resourceId: input.userId,
    payload: { ...(audit.payload as Record<string, unknown>), authSecurityEventVersion: 1 },
  }, tx);
  const method = (audit.payload as { method?: unknown } | undefined)?.method;
  await enqueueAuthSecurityNotificationIntent(tx, {
    eventId: auditLog.id,
    recipientUserId: user.id,
    recipientEmailSnapshot: user.email,
    eventType: audit.action === 'USER_PASSWORD_CHANGED'
      ? 'PASSWORD_CHANGED'
      : method === 'PASSWORD_SETUP' ? 'PASSWORD_SET' : 'PASSWORD_RESET',
    sourceResourceId: user.id,
    traceId: audit.traceId,
  });

  return user;
}
