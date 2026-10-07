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
  const isAiEnabled = process.env.TECH_RADAR_AI_ENRICHMENT_ENABLED === 'true';
  const apiKey = process.env.TECH_RADAR_AI_API_KEY;

  if (!isAiEnabled || !apiKey) return deterministicEnrich(candidate);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4_000);
    clearTimeout(timer);
    return deterministicEnrich(candidate);
  } catch {
    return deterministicEnrich(candidate);
  }
}
