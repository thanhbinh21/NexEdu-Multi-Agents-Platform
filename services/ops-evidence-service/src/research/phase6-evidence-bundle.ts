import { z } from 'zod';
import {
  checksumOrderedResearchArtifact,
  checksumResearchArtifact,
} from './research-contract-v2.js';
import type { ExperimentBatchResult } from './phase6-experiment-runner.js';
import { PHASE6_PROTOCOL_REVISION } from './phase6-protocol.js';

export const PHASE6_EVIDENCE_BUNDLE_REVISION = 'phase6-evidence-bundle-v1.0' as const;

export type Phase6EvidenceBundle = {
  schemaVersion: 1;
  bundleRevision: typeof PHASE6_EVIDENCE_BUNDLE_REVISION;
  protocolRevision: typeof PHASE6_PROTOCOL_REVISION;
  sealedAt: string;
  bundleChecksum: string;
  experimentSummary: {
    totalCases: number;
    repetitions: number;
    treatmentSummaries: ExperimentBatchResult['treatmentSummaries'];
    comparisons: ExperimentBatchResult['comparisons'];
    hypothesisVerdicts: ExperimentBatchResult['hypothesisVerdicts'];
  };
  reproducibility: {
    deterministicBaselineChecksum: string;
    treatmentOutputCount: number;
    auditLogChecksum: string;
  };
};

export function createPhase6EvidenceBundle(
  experimentResult: ExperimentBatchResult,
): Phase6EvidenceBundle {
  const auditLogChecksum = checksumOrderedResearchArtifact(
    experimentResult.runRecords.map((r) => ({
      caseId: r.caseId,
      treatment: r.treatment,
      scoreChecksum: r.score.scoreChecksum,
      traceChecksum: r.trace.traceChecksum,
    })),
  );

  const deterministicBaselineChecksum = checksumOrderedResearchArtifact(
    experimentResult.runRecords
      .filter((r) => r.treatment === 'D0')
      .map((r) => {
        const { durationMs, ...canonicalOutput } = r.output;
        return canonicalOutput;
      }),
  );

  const payloadWithoutChecksum = {
    schemaVersion: 1 as const,
    bundleRevision: PHASE6_EVIDENCE_BUNDLE_REVISION,
    protocolRevision: PHASE6_PROTOCOL_REVISION,
    sealedAt: new Date().toISOString(),
    experimentSummary: {
      totalCases: experimentResult.totalCases,
      repetitions: experimentResult.repetitions,
      treatmentSummaries: experimentResult.treatmentSummaries,
      comparisons: experimentResult.comparisons,
      hypothesisVerdicts: experimentResult.hypothesisVerdicts,
    },
    reproducibility: {
      deterministicBaselineChecksum,
      treatmentOutputCount: experimentResult.runRecords.length,
      auditLogChecksum,
    },
  };

  const bundleChecksum = checksumResearchArtifact(payloadWithoutChecksum);

  return {
    ...payloadWithoutChecksum,
    bundleChecksum,
  };
}

export function verifyEvidenceBundleChecksum(bundle: Phase6EvidenceBundle): boolean {
  const { bundleChecksum, ...rest } = bundle;
  const recomputed = checksumResearchArtifact(rest);
  return recomputed === bundleChecksum;
}
