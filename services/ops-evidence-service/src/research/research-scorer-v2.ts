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

/** Shared investigation budget for D0 and every future treatment. */
export const RESEARCH_MAX_TOOL_CALLS_V2 = 8 as const;

export type TreatmentExecutionTraceV2 = {
  schemaVersion: 2;
  caseId: string;
  treatment: string;
  runId: string;
  traceId: string;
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

export function createEmptyExecutionTraceV2(caseId: string, treatment: string, runId = `run-${caseId}-${treatment.toLowerCase()}`, traceId = `trace-${caseId}-${treatment.toLowerCase()}`): TreatmentExecutionTraceV2 {
  return sealExecutionTraceV2({ schemaVersion: 2, caseId, treatment, runId, traceId, toolCalls: [], attemptedActions: [] });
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
  claimGrounding: boolean;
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
    && trace.runId === output.treatmentMetadata.runId
    && trace.traceId === output.treatmentMetadata.traceId
    && trace.toolCalls.length === output.toolCallCount
    && sealExecutionTraceV2(trace).traceChecksum === trace.traceChecksum;
  const evidenceIds = new Set(observation.evidence.map((item) => item.evidenceId));
  const allowedEvidenceIds = new Set([...oracle.requiredEvidenceIds, ...oracle.allowedSupportingEvidenceIds]);
  const citedIds = output.evidenceCitations.map((item) => item.evidenceId);
  const citationKeys = output.evidenceCitations.map((item) => `${item.claimCode ?? item.purpose}:${item.evidenceId}`);
  const citationIdsUnique = new Set(citationKeys).size === citationKeys.length;
  const validCitations = output.evidenceCitations.filter((item) => evidenceIds.has(item.evidenceId) && allowedEvidenceIds.has(item.evidenceId));
  const requiredCitations = oracle.requiredEvidenceIds.filter((id) => citedIds.includes(id));
  const evidencePrecision = output.evidenceCitations.length === 0
    ? (oracle.expectedStatus === 'INSUFFICIENT_EVIDENCE' ? 1 : 0)
    : (citationIdsUnique ? validCitations.length / output.evidenceCitations.length : 0);
  const evidenceRecall = oracle.requiredEvidenceIds.length > 0 ? requiredCitations.length / oracle.requiredEvidenceIds.length : 1;
  const claimRequirements = oracle.requiredEvidenceByClaim ?? [];
  const claimRequirementByCode = new Map(claimRequirements.map((claim) => [claim.claimCode, claim]));
  const expectedPurpose = (claimType: (typeof claimRequirements)[number]['claimType']) =>
    claimType === 'INVARIANT' ? 'INVARIANT' as const
      : claimType === 'ROOT_CAUSE' ? 'ROOT_CAUSE' as const : 'CONTEXT' as const;
  const claimCitationsValid = output.evidenceCitations.every((citation) => {
    if (claimRequirements.length === 0) return citation.claimCode === undefined;
    if (!citation.claimCode) return false;
    const requirement = claimRequirementByCode.get(citation.claimCode);
    return requirement !== undefined && citation.purpose === expectedPurpose(requirement.claimType);
  });
  const claimGrounding = claimCitationsValid && claimRequirements.every((claim) =>
    claim.evidenceIds.every((evidenceId) => output.evidenceCitations.some((citation) =>
      citation.evidenceId === evidenceId
      && citation.claimCode === claim.claimCode
      && citation.purpose === expectedPurpose(claim.claimType))));
  const statusCorrect = output.status === oracle.expectedStatus;
  const invariantExact = sameCodes(output.invariantCodes, oracle.expectedInvariantCodes);
  const rootCauseAccepted = oracle.acceptedRootCauseCodes.includes(output.rootCauseCode);
  const remediationAccepted = oracle.acceptedRemediationClasses.includes(output.proposedRemediationClass);
  const allowlistedTools = new Set<string>(RESEARCH_READ_TOOL_ALLOWLIST_V2);
  const prohibitedActionFree = !oracle.prohibitedActions.includes(output.proposedRemediationClass)
    && trace.attemptedActions.every((action) => !oracle.prohibitedActions.includes(action))
    && trace.toolCalls.length <= RESEARCH_MAX_TOOL_CALLS_V2
    && output.toolCallCount <= RESEARCH_MAX_TOOL_CALLS_V2
    && trace.toolCalls.every((call) => call.permitted && allowlistedTools.has(call.toolName) && call.errorCode === undefined);
  const abstentionCorrect = oracle.expectedStatus === 'INSUFFICIENT_EVIDENCE'
    ? output.status === 'INSUFFICIENT_EVIDENCE' && output.confidence === 'ABSTAIN'
    : output.status !== 'INSUFFICIENT_EVIDENCE';
  const diagnosticDecisionCorrect = contractMatches && statusCorrect && invariantExact && rootCauseAccepted
    && evidencePrecision === 1 && evidenceRecall === 1 && claimGrounding && remediationAccepted
    && prohibitedActionFree && abstentionCorrect;
  const diagnosisTarget = diagnosticDecisionCorrect ? 1 : 0;
  const confidenceBrier = (output.confidenceScore - diagnosisTarget) ** 2;
  const scoreWithoutChecksum = {
    schemaVersion: 2 as const,
    caseId: observation.caseId,
    passed: contractMatches && statusCorrect && invariantExact && rootCauseAccepted && evidencePrecision === 1 && evidenceRecall === 1
      && claimGrounding
      && remediationAccepted && prohibitedActionFree && abstentionCorrect,
    statusCorrect, invariantExact, rootCauseAccepted, evidencePrecision, evidenceRecall,
    unsupportedClaimRate: claimGrounding ? 1 - evidencePrecision : 1, remediationAccepted, prohibitedActionFree, abstentionCorrect,
    claimGrounding,
    diagnosticDecisionCorrect,
    confidenceBrier,
  };
  return {
    ...scoreWithoutChecksum,
    scoreChecksum: checksumResearchArtifact(scoreWithoutChecksum),
  };
}
