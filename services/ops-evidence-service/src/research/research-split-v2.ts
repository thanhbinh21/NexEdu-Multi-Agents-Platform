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

function isChecksum(value: string): boolean {
  return /^[a-f0-9]{64}$/.test(value);
}

export function freezePhase5ResearchSplit(
  pool: Phase5PrivateCase[],
  sourceRevision: string,
  splitRevision: string,
): FrozenResearchSplitV2 {
  if (!/^[a-f0-9]{40}$/.test(sourceRevision)) {
    throw new Error('sourceRevision must be a clean Git commit SHA');
  }
  for (const item of pool) {
    if (item.artifactPurpose !== 'RUNTIME_CAPTURE' || item.runtimeCapture === null) {
      throw new Error(`Case ${item.frozen.caseId} is not runtime-captured evidence`);
    }
    if (item.runtimeCapture.sourceRevision !== sourceRevision) {
      throw new Error(`Case ${item.frozen.caseId} source revision does not match the split revision`);
    }
    if (item.runtimeCapture.observationChecksum !== item.frozen.observationChecksum) {
      throw new Error(`Case ${item.frozen.caseId} runtime observation checksum does not match the frozen observation`);
    }
    if (!/^[a-z0-9][a-z0-9._-]{2,79}$/.test(item.runtimeCapture.captureRunId)
      || !isChecksum(item.runtimeCapture.runtimeFingerprint)
      || !isChecksum(item.runtimeCapture.ownerEvidenceChecksum)
      || !isChecksum(item.runtimeCapture.cleanupChecksum)) {
      throw new Error(`Case ${item.frozen.caseId} has incomplete runtime-capture provenance`);
    }
  }
  const cases = pool.map((item): FrozenPublicSplitCase => ({
    caseId: item.frozen.caseId,
    journey: item.observation.journey,
    // Split at the semantic-case boundary so retry/order/duplicate variants
    // cannot leak between development, pilot, and held-out evaluation.
    split: splitForCase(item.semanticCaseId),
    observationChecksum: item.frozen.observationChecksum,
    observation: structuredClone(item.frozen.publicObservation),
  }));
  const bundle = { schemaVersion: 2 as const, sourceRevision, splitRevision, cases };
  return { ...bundle, bundleChecksum: checksumResearchArtifact(bundle) };
}
