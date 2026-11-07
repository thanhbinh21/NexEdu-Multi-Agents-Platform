import { getInstructorRevenueShareRatio } from './revenue-share.js';

const DEFAULT_POLICY_VERSION = 'platform-default.v1';

type CommercialPolicyClient = {
  commercialPolicy?: {
    findFirst: (args?: any) => Promise<any>;
    create: (args?: any) => Promise<any>;
  };
};

export type CommercialPolicySnapshot = {
  id: string | null;
  version: string;
  revenueSharePct: number;
  platformFeePct: number;
  currency: string;
  effectiveFrom: string;
  earningHoldHours: number;
  payoutMinimum: number;
  payoutMaximum: number;
};

function toNumber(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof (value as { toNumber?: unknown }).toNumber === 'function') {
    const parsed = (value as { toNumber: () => number }).toNumber();
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

export async function ensureActiveCommercialPolicy(
  client: CommercialPolicyClient,
  now = new Date(),
): Promise<CommercialPolicySnapshot> {
  const fallbackShare = getInstructorRevenueShareRatio();
  const fallbackFee = Number((1 - fallbackShare).toFixed(4));
  const delegate = client.commercialPolicy;
  if (!delegate) {
    return {
      id: null,
      version: DEFAULT_POLICY_VERSION,
      revenueSharePct: fallbackShare,
      platformFeePct: fallbackFee,
      currency: 'VND',
      effectiveFrom: now.toISOString(),
      earningHoldHours: 168,
      payoutMinimum: 50_000,
      payoutMaximum: 10_000_000,
    };
  }

  const current = await delegate.findFirst({
    where: {
      status: 'ACTIVE',
      effectiveFrom: { lte: now },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
    },
    orderBy: { effectiveFrom: 'desc' },
  });

  const policy = current || await delegate.create({
    data: {
      version: `${DEFAULT_POLICY_VERSION}-${now.toISOString().slice(0, 10)}`,
      status: 'ACTIVE',
      revenueSharePct: fallbackShare,
      platformFeePct: fallbackFee,
      currency: 'VND',
      effectiveFrom: now,
      earningHoldHours: 168,
      payoutMinimum: 50_000,
      payoutMaximum: 10_000_000,
      reason: 'Initial Payment-owned policy created from the safe development default',
      actorId: 'system',
    },
  });

  return {
    id: policy.id,
    version: policy.version,
    revenueSharePct: toNumber(policy.revenueSharePct, fallbackShare),
    platformFeePct: toNumber(policy.platformFeePct, fallbackFee),
    currency: policy.currency || 'VND',
    effectiveFrom: new Date(policy.effectiveFrom).toISOString(),
    earningHoldHours: toNumber(policy.earningHoldHours, 168),
    payoutMinimum: toNumber(policy.payoutMinimum, 50_000),
    payoutMaximum: toNumber(policy.payoutMaximum, 10_000_000),
  };
}

export function validateCommercialPolicyRatios(revenueSharePct: number, platformFeePct: number): boolean {
  return Number.isFinite(revenueSharePct)
    && Number.isFinite(platformFeePct)
    && revenueSharePct >= 0
    && revenueSharePct <= 1
    && platformFeePct >= 0
    && platformFeePct <= 1
    && Math.abs(revenueSharePct + platformFeePct - 1) < 0.0001;
}
