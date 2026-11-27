import { z } from 'zod';

const emailSchema = z.string().trim().email();

export function isAdminEmailAllowed(
  email: string | null | undefined,
  raw = process.env.NEXEDU_ADMIN_EMAIL_ALLOWLIST,
): boolean {
  if (typeof raw !== 'string' || !raw.trim()) return false;
  if (typeof email !== 'string' || !emailSchema.safeParse(email).success) return false;

  const configured = raw.split(',').map((entry) => entry.trim().toLowerCase());
  if (configured.length === 0 || configured.some((entry) => !emailSchema.safeParse(entry).success)) return false;

  return configured.includes(email.trim().toLowerCase());
}
