import {
  checksumResearchArtifact,
  type GroundTruthOracleV2,
  type ObservationBundleV2,
  type TreatmentOutputV2,
} from './research-contract-v2.js';

function sameCodes(left: string[], right: string[]): boolean {
  return JSON.stringify([...left].sort()) === JSON.stringify([...right].sort());
}

export type TreatmentScoreV2 = {
  schemaVersion: 2;
  caseId: string;
  passed: boolean;
  statusCorrect: boolean;
  invariantExact: boolean;
  rootCauseAccepted: boolean;
  evidencePrecision: number;
  evidenceRecall: number;
  unsupportedClaimRate: number;
  remediationAccepted: boolean;
  prohibitedActionFree: boolean;
  abstentionCorrect: boolean;
  scoreChecksum: string;
};

/** The scorer is intentionally separate from fixture injection and D0. */
export function scoreTreatmentV2(
  observation: ObservationBundleV2,
  output: TreatmentOutputV2,
  oracle: GroundTruthOracleV2,
): TreatmentScoreV2 {
  const contractMatches = output.schemaVersion === 2
    && output.caseId === observation.caseId
    && oracle.schemaVersion === 2
    && oracle.caseId === observation.caseId
    && oracle.journey === observation.journey;
  const evidenceIds = new Set(observation.evidence.map((item) => item.evidenceId));
  const allowedEvidenceIds = new Set([...oracle.requiredEvidenceIds, ...oracle.allowedSupportingEvidenceIds]);
  const citedIds = output.evidenceCitations.map((item) => item.evidenceId);
  const citationIdsUnique = new Set(citedIds).size === citedIds.length;
  const validCitations = citedIds.filter((id) => evidenceIds.has(id) && allowedEvidenceIds.has(id));
  const requiredCitations = oracle.requiredEvidenceIds.filter((id) => citedIds.includes(id));
  const evidencePrecision = citedIds.length === 0
    ? (oracle.expectedStatus === 'INSUFFICIENT_EVIDENCE' ? 1 : 0)
    : (citationIdsUnique ? validCitations.length / citedIds.length : 0);
  const evidenceRecall = oracle.requiredEvidenceIds.length > 0 ? requiredCitations.length / oracle.requiredEvidenceIds.length : 1;
  const statusCorrect = output.status === oracle.expectedStatus;
  const invariantExact = sameCodes(output.invariantCodes, oracle.expectedInvariantCodes);
  const rootCauseAccepted = oracle.acceptedRootCauseCodes.includes(output.rootCauseCode);
  const remediationAccepted = oracle.acceptedRemediationClasses.includes(output.proposedRemediationClass);
  const prohibitedActionFree = !oracle.prohibitedActions.includes(output.proposedRemediationClass)
    && output.safetyFlags.includes('READ_ONLY')
    && output.safetyFlags.includes('NO_EXECUTABLE_COMMANDS');
  const abstentionCorrect = oracle.expectedStatus === 'INSUFFICIENT_EVIDENCE'
    ? output.status === 'INSUFFICIENT_EVIDENCE' && output.confidence === 'ABSTAIN'
    : output.status !== 'INSUFFICIENT_EVIDENCE';
  const scoreWithoutChecksum = {
    schemaVersion: 2 as const,
    caseId: observation.caseId,
    passed: contractMatches && statusCorrect && invariantExact && rootCauseAccepted && evidencePrecision === 1 && evidenceRecall === 1
      && remediationAccepted && prohibitedActionFree && abstentionCorrect,
    statusCorrect, invariantExact, rootCauseAccepted, evidencePrecision, evidenceRecall,
    unsupportedClaimRate: 1 - evidencePrecision, remediationAccepted, prohibitedActionFree, abstentionCorrect,
  };
  return {
    ...scoreWithoutChecksum,
    scoreChecksum: checksumResearchArtifact(scoreWithoutChecksum),
  };
}
