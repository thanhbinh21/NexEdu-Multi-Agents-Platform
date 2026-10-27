import { withRetry } from '@lms/db-prisma';
import { randomBytes } from 'node:crypto';
import type { PrismaService } from '../prisma/prisma.service';

export async function generateUniqueUsername(
  client: Pick<PrismaService, 'user'>,
  email: string,
): Promise<string> {
  const prefix = email.split('@')[0]
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 20) || 'user';
  const existing = await withRetry(() => client.user.findUnique({ where: { username: prefix }, select: { id: true } }));
  if (!existing) return prefix;
  return `${prefix}_${randomBytes(3).toString('hex')}`;
}
