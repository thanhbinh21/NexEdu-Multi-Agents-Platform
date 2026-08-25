import { createHash } from 'node:crypto';
import { checksumResearchArtifact, type ObservationBundleV2, type ResearchJourney } from './research-contract-v2.js';
import type { Phase5PrivateCase } from './phase5-case-pool.js';

export type ResearchSplit = 'DEVELOPMENT' | 'PILOT' | 'EVALUATION';

export type FrozenPublicSplitCase = {
  caseId: string;
  journey: ResearchJourney;
  split: ResearchSplit;
  observationChecksum: string;
  observation: ObservationBundleV2;
};

export type FrozenResearchSplitV2 = {
  schemaVersion: 2;
  sourceRevision: string;
  splitRevision: string;
  cases: FrozenPublicSplitCase[];
  bundleChecksum: string;
};

function splitForCase(caseId: string): ResearchSplit {
  const bucket = createHash('sha256').update(`phase5-split-v2:${caseId}`).digest().readUInt32BE(0) % 10;
  if (bucket < 6) return 'DEVELOPMENT';
  if (bucket < 8) return 'PILOT';
  return 'EVALUATION';
}

export function freezePhase5ResearchSplit(
  pool: Phase5PrivateCase[],
  sourceRevision: string,
  splitRevision: string,
): FrozenResearchSplitV2 {
  const cases = pool.map((item): FrozenPublicSplitCase => ({
    caseId: item.frozen.caseId,
    journey: item.observation.journey,
    split: splitForCase(item.frozen.caseId),
    observationChecksum: item.frozen.observationChecksum,
    observation: structuredClone(item.frozen.publicObservation),
  }));
  const bundle = { schemaVersion: 2 as const, sourceRevision, splitRevision, cases };
  return { ...bundle, bundleChecksum: checksumResearchArtifact(bundle) };
}
