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

  await tx.user.update({ where: { id: input.userId }, data: { password: input.hashedPassword } });
  await tx.refreshToken.deleteMany({ where: { userId: input.userId } });
  const audit = typeof input.audit === 'function' ? input.audit(user) : input.audit;
  await writeAuditLog({
    ...audit,
    resourceType: 'USER',
    resourceId: input.userId,
  }, tx);

  return user;
}
