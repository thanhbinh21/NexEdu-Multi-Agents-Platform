import { createHmac } from 'node:crypto';

export function payoutProfileVersion(instructorId: string, profile: {
  updatedAt: Date; bankName: string; bankAccount: string; accountHolder: string;
}) {
  const key = process.env.INTERNAL_SERVICE_SECRET;
  if (!key) throw new Error('PAYOUT_PROFILE_VERSION_UNAVAILABLE');
  return createHmac('sha256', key).update(JSON.stringify([
    'PAYOUT_PROFILE', instructorId, profile.updatedAt, profile.bankName, profile.bankAccount, profile.accountHolder,
  ])).digest('hex');
}
