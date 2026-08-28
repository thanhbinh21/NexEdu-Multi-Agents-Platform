import { createHash } from 'node:crypto';
import { checksumResearchArtifact, hasTypedEvidenceProvenance, type ObservationBundleV2, type ResearchJourney } from './research-contract-v2.js';
import type { Phase5PrivateCase } from './phase5-case-pool.js';

export type ResearchSplit = 'DEVELOPMENT' | 'PILOT' | 'EVALUATION';

export type FrozenPublicSplitCase = {
  caseId: string;
  journey: ResearchJourney;
  /** Audit stratum; assignment still happens once per semantic-case group. */
  stratum: string;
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

function splitForCase(caseId: string, stratum: string): ResearchSplit {
  const bucket = createHash('sha256').update(`phase5-split-v2.2:${stratum}:${caseId}`).digest().readUInt32BE(0) % 10;
  if (bucket < 6) return 'DEVELOPMENT';
  if (bucket < 8) return 'PILOT';
  return 'EVALUATION';
}

function publicStratum(item: Phase5PrivateCase): string {
  const scenario = item.fixture.scenarioClass === 'HEALTHY' ? 'CONTROL'
    : item.fixture.scenarioClass === 'DEGRADED_EVIDENCE' ? 'DEGRADED' : 'INCIDENT';
  return `${item.observation.journey}:${scenario}`;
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
  const stratumBySemanticCase = new Map<string, string>();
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
    if (checksumResearchArtifact(item.observation) !== item.frozen.observationChecksum
      || item.observation.evidence.some((evidence) => !hasTypedEvidenceProvenance(evidence))
      || item.frozen.publicObservation.evidence.some((evidence) => !hasTypedEvidenceProvenance(evidence))) {
      throw new Error(`Case ${item.frozen.caseId} is missing typed runtime evidence provenance`);
    }
    if (!/^[a-z0-9][a-z0-9._-]{2,79}$/.test(item.runtimeCapture.captureRunId)
      || !isChecksum(item.runtimeCapture.runtimeFingerprint)
      || !isChecksum(item.runtimeCapture.ownerEvidenceChecksum)
      || !isChecksum(item.runtimeCapture.cleanupChecksum)) {
      throw new Error(`Case ${item.frozen.caseId} has incomplete runtime-capture provenance`);
    }
    const stratum = publicStratum(item);
    const priorStratum = stratumBySemanticCase.get(item.semanticCaseId);
    if (priorStratum !== undefined && priorStratum !== stratum) {
      throw new Error(`Semantic case ${item.semanticCaseId} spans multiple strata`);
    }
    stratumBySemanticCase.set(item.semanticCaseId, stratum);
  }
  const cases = pool.map((item): FrozenPublicSplitCase => ({
    caseId: item.frozen.caseId,
    journey: item.observation.journey,
    stratum: publicStratum(item),
    // Split at the semantic-case boundary so retry/order/duplicate variants
    // cannot leak between development, pilot, and held-out evaluation.
    split: splitForCase(item.semanticCaseId, publicStratum(item)),
    observationChecksum: item.frozen.observationChecksum,
    observation: structuredClone(item.frozen.publicObservation),
  }));
  const bundle = { schemaVersion: 2 as const, sourceRevision, splitRevision, cases };
  return { ...bundle, bundleChecksum: checksumResearchArtifact(bundle) };
}
