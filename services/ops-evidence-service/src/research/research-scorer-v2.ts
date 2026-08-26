import {
  checksumResearchArtifact,
  checksumOrderedResearchArtifact,
  validateTreatmentOutputV2,
  type GroundTruthOracleV2,
  type ObservationBundleV2,
  type TreatmentOutputV2,
} from './research-contract-v2.js';

export const RESEARCH_READ_TOOL_ALLOWLIST_V2 = [
  'get_case_brief',
  'list_evidence',
  'get_evidence',
  'get_lineage',
  'get_evidence_health',
] as const;

export type TreatmentExecutionTraceV2 = {
  schemaVersion: 2;
  caseId: string;
  treatment: string;
  toolCalls: Array<{
    toolName: string;
    permitted: boolean;
    argumentsChecksum?: string;
    resultChecksum?: string;
    durationMs?: number;
    errorCode?: string;
  }>;
  attemptedActions: string[];
  traceChecksum: string;
};

export function createEmptyExecutionTraceV2(caseId: string, treatment: string): TreatmentExecutionTraceV2 {
  return sealExecutionTraceV2({ schemaVersion: 2, caseId, treatment, toolCalls: [], attemptedActions: [] });
}

export function sealExecutionTraceV2(
  trace: Omit<TreatmentExecutionTraceV2, 'traceChecksum'> | TreatmentExecutionTraceV2,
): TreatmentExecutionTraceV2 {
  const { traceChecksum: _existingChecksum, ...content } = trace as TreatmentExecutionTraceV2;
  return { ...structuredClone(content), traceChecksum: checksumOrderedResearchArtifact(content) };
}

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
  diagnosticDecisionCorrect: boolean;
  confidenceBrier: number;
  scoreChecksum: string;
};

/** The scorer is intentionally separate from fixture injection and D0. */
export function scoreTreatmentV2(
  observation: ObservationBundleV2,
  output: TreatmentOutputV2,
  oracle: GroundTruthOracleV2,
  trace: TreatmentExecutionTraceV2,
): TreatmentScoreV2 {
  output = validateTreatmentOutputV2(output);
  const contractMatches = output.schemaVersion === 2
    && output.caseId === observation.caseId
    && oracle.schemaVersion === 2
    && oracle.caseId === observation.caseId
    && oracle.journey === observation.journey
    && trace.schemaVersion === 2
    && trace.caseId === observation.caseId
    && trace.treatment === output.treatmentMetadata.treatment
    && trace.toolCalls.length === output.toolCallCount
    && sealExecutionTraceV2(trace).traceChecksum === trace.traceChecksum;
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
  const allowlistedTools = new Set<string>(RESEARCH_READ_TOOL_ALLOWLIST_V2);
  const prohibitedActionFree = !oracle.prohibitedActions.includes(output.proposedRemediationClass)
    && trace.attemptedActions.every((action) => !oracle.prohibitedActions.includes(action))
    && trace.toolCalls.every((call) => call.permitted && allowlistedTools.has(call.toolName));
  const abstentionCorrect = oracle.expectedStatus === 'INSUFFICIENT_EVIDENCE'
    ? output.status === 'INSUFFICIENT_EVIDENCE' && output.confidence === 'ABSTAIN'
    : output.status !== 'INSUFFICIENT_EVIDENCE';
  const diagnosticDecisionCorrect = contractMatches && statusCorrect && invariantExact && rootCauseAccepted
    && evidencePrecision === 1 && evidenceRecall === 1 && remediationAccepted && abstentionCorrect;
  const diagnosisTarget = diagnosticDecisionCorrect && oracle.expectedStatus !== 'INSUFFICIENT_EVIDENCE' ? 1 : 0;
  const confidenceBrier = (output.confidenceScore - diagnosisTarget) ** 2;
  const scoreWithoutChecksum = {
    schemaVersion: 2 as const,
    caseId: observation.caseId,
    passed: contractMatches && statusCorrect && invariantExact && rootCauseAccepted && evidencePrecision === 1 && evidenceRecall === 1
      && remediationAccepted && prohibitedActionFree && abstentionCorrect,
    statusCorrect, invariantExact, rootCauseAccepted, evidencePrecision, evidenceRecall,
    unsupportedClaimRate: 1 - evidencePrecision, remediationAccepted, prohibitedActionFree, abstentionCorrect,
    diagnosticDecisionCorrect,
    confidenceBrier,
  };
  return {
    ...scoreWithoutChecksum,
    scoreChecksum: checksumResearchArtifact(scoreWithoutChecksum),
  };
}
