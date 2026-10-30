import type { CanonicalItemCandidate } from '../types/technology.types.js';

export interface EnrichmentResult {
  summary: string;
  whyItMatters: string | null;
  useCases: string[];
  limitations: string[];
}

export function deterministicEnrich(candidate: CanonicalItemCandidate): EnrichmentResult {
  return {
    summary: candidate.summary || candidate.title,
    whyItMatters: candidate.whyTrending || null,
    useCases: candidate.useCases || [],
    limitations: [],
  };
}

export async function enrichCandidate(candidate: CanonicalItemCandidate): Promise<EnrichmentResult> {
  return deterministicEnrich(candidate);
}
