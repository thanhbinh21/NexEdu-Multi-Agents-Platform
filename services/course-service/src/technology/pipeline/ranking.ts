import type { TechnologyItemType, TrustLevel } from '../types/technology.types.js';

export interface RankingFactors {
  itemType: TechnologyItemType;
  publishedAt: Date;
  trustLevel?: string | TrustLevel;
  starsDelta24h?: number;
  starsDelta7d?: number;
  stars?: number;
  tags?: string[];
}

export const WEIGHTS = {
  FRESHNESS_MAX: 40,
  TRUST_PRIMARY: 30,
  TRUST_SECONDARY: 15,
  TRUST_COMMUNITY: 5,
  VELOCITY_MAX: 30,
  RELEASE_BOOST: 20,
};

export function computeFreshnessScore(publishedAt: Date, now: Date): number {
  const ageHours = Math.max(0, (now.getTime() - publishedAt.getTime()) / 3_600_000);
  if (ageHours <= 24) {
    // 0h -> 40, 24h -> 20
    return WEIGHTS.FRESHNESS_MAX - (ageHours / 24) * 20;
  }
  if (ageHours <= 168) {
    // 24h -> 20, 7 days (168h) -> 5
    return 20 - ((ageHours - 24) / 144) * 15;
  }
  // Exponential decay past 7 days
  return Math.max(0, 5 * Math.exp(-(ageHours - 168) / 336));
}

export function computeTrustScore(trustLevel?: string): number {
  switch (trustLevel?.toUpperCase()) {
    case 'PRIMARY':
      return WEIGHTS.TRUST_PRIMARY;
    case 'COMMUNITY':
      return WEIGHTS.TRUST_COMMUNITY;
    case 'SECONDARY':
    default:
      return WEIGHTS.TRUST_SECONDARY;
  }
}

export function computeVelocityScore(factors: RankingFactors, now: Date): number {
  if (factors.itemType === 'REPOSITORY' || factors.itemType === 'TOOL') {
    const delta24h = factors.starsDelta24h ?? 0;
    const delta7d = factors.starsDelta7d ?? 0;
    const effectiveVelocity = Math.max(delta24h * 5, delta7d);
    if (effectiveVelocity <= 0) return 0;
    // Logarithmic scaling: 100 -> ~17, 1000 -> 25, 10000+ -> 30
    return Math.min(WEIGHTS.VELOCITY_MAX, Math.round(Math.log10(effectiveVelocity + 1) * 7.5));
  }

  if (factors.itemType === 'MODEL_RELEASE' || factors.itemType === 'LIBRARY_RELEASE') {
    const ageHours = Math.max(0, (now.getTime() - factors.publishedAt.getTime()) / 3_600_000);
    if (ageHours <= 72) {
      return WEIGHTS.RELEASE_BOOST;
    }
    return Math.max(0, WEIGHTS.RELEASE_BOOST - ((ageHours - 72) / 96) * WEIGHTS.RELEASE_BOOST);
  }

  return 0;
}

export function calculateRankScore(factors: RankingFactors, now: Date): number {
  const freshness = computeFreshnessScore(factors.publishedAt, now);
  const trust = computeTrustScore(factors.trustLevel);
  const velocity = computeVelocityScore(factors, now);

  const rawScore = freshness + trust + velocity;
  return Math.round(rawScore * 100) / 100;
}
