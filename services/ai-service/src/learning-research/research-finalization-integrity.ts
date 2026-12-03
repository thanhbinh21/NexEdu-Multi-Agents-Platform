import { serviceBodyHash } from '@lms/nestjs-common';
import {
  RESEARCH_QUALITY_BOUNDS_V4,
  RESEARCH_QUALITY_BOUNDS_V5,
  RESEARCH_QUALITY_BOUNDS_V6,
  RESEARCH_QUALITY_BOUNDS_V7,
  researchExecutionJournalV2Schema,
  researchResultV1Schema,
} from '@lms/types';
import { assessResearchGoalCoverage, finalizeResearchStructuredReport, selectResearchContextForGoals,
  buildCriterionEvidenceV2VerifierPacket, finalizeCriterionEvidenceV2Report, finalizeResearchLiteReport,
  splitQualityTextSections } from './research-quality.js';
import { APPROVED_PUBLISHER_SCOPE_V2 } from './publisher-manifest.js';

export type ResearchPublicationIntegrity = 'LEGACY' | 'VALID' | 'NO_PUBLICATION' | 'INVALID';

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as JsonRecord
    : undefined;
}

function hasOwn(value: JsonRecord | undefined, key: string): boolean {
  return Boolean(value && Object.prototype.hasOwnProperty.call(value, key));
}

function hasFinalizationMarker(value: unknown): boolean {
  const journal = asRecord(value);
  const quality = asRecord(journal?.quality);
  const bounds = asRecord(quality?.bounds);
  return journal?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V4.boundsVersion
    || bounds?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V4.boundsVersion
    || journal?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V5.boundsVersion
    || bounds?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V5.boundsVersion
    || journal?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V6.boundsVersion
    || bounds?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V6.boundsVersion
    || journal?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V7.boundsVersion
    || bounds?.boundsVersion === RESEARCH_QUALITY_BOUNDS_V7.boundsVersion
    || hasOwn(quality, 'finalizationVersion');
}

function matchesPersistedEvidence(
  result: ReturnType<typeof researchResultV1Schema.parse>,
  evidenceRefs: ReturnType<typeof researchExecutionJournalV2Schema.parse>['evidenceRefs'],
): boolean {
  const evidenceById = new Map(evidenceRefs.map((evidence) => [evidence.evidenceId, evidence]));
  const evidenceOrder = new Map(evidenceRefs.map((evidence, index) => [evidence.evidenceId, index]));
  const seen = new Set<string>();
  let previousEvidenceIndex = -1;

  for (const source of result.sources) {
    const evidence = evidenceById.get(source.evidenceId);
    const index = evidenceOrder.get(source.evidenceId);
    if (!evidence || index === undefined || seen.has(source.evidenceId) || index < previousEvidenceIndex) return false;
    if (source.publisherKey !== evidence.publisherKey
      || source.title !== evidence.title
      || source.url !== evidence.normalizedUrl
      || source.attribution !== evidence.attribution
      || source.licenseUrl !== evidence.licenseUrl
      || source.entityId !== evidence.entityId
      || source.retrievedAt !== evidence.retrievedAt
      || source.publishedAtOrVersion !== evidence.publishedAtOrVersion
      || source.rightsRef !== evidence.rightsRef) return false;
    seen.add(source.evidenceId);
    previousEvidenceIndex = index;
  }
  return true;
}

function matchesFinalizedCandidate(
  result: ReturnType<typeof researchResultV1Schema.parse>,
  resultCandidate: ReturnType<typeof researchExecutionJournalV2Schema.parse>['resultCandidate'],
): boolean {
  const candidate = researchResultV1Schema.safeParse(resultCandidate);
  const finalizationVersion = result.reportMeta?.finalizationVersion;
  if (!candidate.success || !finalizationVersion || candidate.data.reportMeta?.finalizationVersion !== finalizationVersion) return false;
  const checkpoint = candidate.data;
  const committedCore = {
    version: result.version,
    status: result.status,
    summary: result.summary,
    ...(result.reportText ? { reportText: result.reportText } : {}),
    ...(result.reportDocument ? { reportDocument: result.reportDocument } : {}),
    ...(result.blueprint ? { blueprint: result.blueprint } : {}),
    ...(result.comparisonMatrix ? { comparisonMatrix: result.comparisonMatrix } : {}),
    findings: result.findings,
    sources: result.sources,
    conflicts: result.conflicts,
    limitations: result.limitations.slice(0, checkpoint.limitations.length),
    ...(result.nextCheck ? { nextCheck: result.nextCheck } : {}),
    asOf: result.asOf,
  };
  const checkpointCore = {
    version: checkpoint.version,
    status: checkpoint.status,
    summary: checkpoint.summary,
    ...(checkpoint.reportText ? { reportText: checkpoint.reportText } : {}),
    ...(checkpoint.reportDocument ? { reportDocument: checkpoint.reportDocument } : {}),
    ...(checkpoint.blueprint ? { blueprint: checkpoint.blueprint } : {}),
    ...(checkpoint.comparisonMatrix ? { comparisonMatrix: checkpoint.comparisonMatrix } : {}),
    findings: checkpoint.findings,
    sources: checkpoint.sources,
    conflicts: checkpoint.conflicts,
    limitations: checkpoint.limitations,
    ...(checkpoint.nextCheck ? { nextCheck: checkpoint.nextCheck } : {}),
    asOf: checkpoint.asOf,
  };
  if (serviceBodyHash(committedCore) !== serviceBodyHash(checkpointCore)) return false;
  const checkpointMeta = checkpoint.reportMeta;
  const committedMeta = result.reportMeta;
  if (!checkpointMeta || !committedMeta) return false;
  return Object.entries(checkpointMeta).every(([key, value]) =>
    serviceBodyHash({ value }) === serviceBodyHash({ value: committedMeta[key as keyof typeof committedMeta] }));
}

function expectedProvenance(
  result: ReturnType<typeof researchResultV1Schema.parse>,
  journal: ReturnType<typeof researchExecutionJournalV2Schema.parse>,
): 'EVIDENCE_BACKED' | 'PARTIAL_EVIDENCE' | 'MODEL_ONLY_ADVISORY' | undefined {
  const quality = journal.quality;
  const brief = quality?.brief;
  if (!quality || !brief || brief.goals.length === 0 || quality.goalCoverage.length !== brief.goals.length) return undefined;

  const goalIds = new Set(brief.goals.map((goal) => goal.goalId));
  const sections = result.reportText ? splitQualityTextSections(result.reportText, goalIds) : undefined;
  if (result.reportText && !sections) return undefined;

  const coverageByGoal = new Map(quality.goalCoverage.map((coverage) => [coverage.goalId, coverage]));
  if (coverageByGoal.size !== brief.goals.length) return undefined;
  const evidenceIds = new Set(journal.evidenceRefs.map((evidence) => evidence.evidenceId));
  let totalCriteria = 0;
  let missingCriteria = 0;

  for (const goal of brief.goals) {
    const coverage = coverageByGoal.get(goal.goalId);
    if (!coverage || coverage.evidenceIds.some((id) => !evidenceIds.has(id))) return undefined;
    const criterionIds = new Set(goal.answerCriteria.map((_, index) => `${goal.goalId}:criterion-${index + 1}`));
    const missing = new Set(coverage.missingCriteria);
    if (missing.size !== coverage.missingCriteria.length || [...missing].some((id) => !criterionIds.has(id))) return undefined;
    const hasSection = sections?.sections.has(goal.goalId) ?? false;
    const expectedAnswerState = !hasSection
      ? 'MISSING'
      : missing.size === 0
        ? 'ANSWERED'
        : 'PARTIAL';
    if (!hasSection && missing.size !== criterionIds.size) return undefined;
    if (coverage.answerState !== expectedAnswerState) return undefined;
    if (coverage.answerState === 'ANSWERED' && coverage.evidenceIds.length === 0) return undefined;
    totalCriteria += criterionIds.size;
    missingCriteria += missing.size;
  }

  if (totalCriteria === 0) return undefined;
  if (missingCriteria === totalCriteria) return 'MODEL_ONLY_ADVISORY';

  const materialOmission = Boolean(quality.omissions?.some(omission => omission.reason === 'TOKEN_BUDGET' || Boolean(omission.criterionId)));
  const analysisLimitation = Object.values(journal.artifacts).some(artifact => artifact.limitations.length > 0);
  const unresolvedConflictOrStop = result.conflicts.length > 0
    || quality.executionStopReason !== undefined
    || journal.lastStopReason !== undefined
    || materialOmission
    || analysisLimitation
    || quality.goalCoverage.some((coverage) => coverage.evidenceState === 'CONFLICTING' || coverage.stopReason !== undefined);
  return missingCriteria > 0 || unresolvedConflictOrStop ? 'PARTIAL_EVIDENCE' : 'EVIDENCE_BACKED';
}

function matchesStructuredFinalization(
  result: ReturnType<typeof researchResultV1Schema.parse>,
  journal: ReturnType<typeof researchExecutionJournalV2Schema.parse>,
): boolean {
  if (result.reportMeta?.finalizationVersion === 3) {
    const quality = journal.quality;
    const acceptedBrief = quality?.researchLiteBrief;
    const plan = journal.plan;
    const criterionEvidenceV2 = quality?.methodVersion === 'criterion-evidence-v2';
    if (!quality || !acceptedBrief || !plan?.brief || !quality.sourceTargets
      || (quality.methodVersion === 'criterion-evidence-v2') !== (result.reportMeta.methodVersion === 'criterion-evidence-v2')
      || (criterionEvidenceV2 ? (() => {
        const packet = buildCriterionEvidenceV2VerifierPacket({ config: quality.criterionEvidenceV2!, evidence: journal.evidenceRefs,
          allowedPublisherKeys: APPROVED_PUBLISHER_SCOPE_V2, asOf: journal.asOf });
        const expectedIds = packet?.evidence.map(item => item.id) ?? [];
        return !packet || quality.selectedAnchorIds.length !== expectedIds.length
          || quality.selectedAnchorIds.some((id, index) => id !== expectedIds[index]);
      })() : quality.selectedAnchorIds.length !== journal.evidenceRefs.length
        || quality.selectedAnchorIds.some((id, index) => id !== journal.evidenceRefs[index]?.evidenceId))) return false;
    const synthResults = quality.settledResults.filter(item => item.stepId === 'report-synth');
    if (synthResults.length > 1) return false;
    const synth = synthResults[0]?.result;
    const response = criterionEvidenceV2
      ? synth && 'criterionEvidenceV2' in synth ? synth.criterionEvidenceV2 : undefined
      : synth && 'researchLite' in synth ? synth.researchLite : undefined;
    const noEvidenceNoSynthesis = quality.selectedAnchorIds.length === 0 && synthResults.length === 0
      && !journal.steps['report-synth'] && (criterionEvidenceV2 || Object.keys(quality.sourceTargets).length === 0);
    if (response === undefined && !noEvidenceNoSynthesis) return false;
    const finalBrief = { ...acceptedBrief, ...(plan.brief.targets ? { targets: plan.brief.targets } : {}) };
    const finalized = criterionEvidenceV2
      ? finalizeCriterionEvidenceV2Report({ brief: finalBrief, evidence: journal.evidenceRefs, response,
        allowedPublisherKeys: APPROVED_PUBLISHER_SCOPE_V2, asOf: journal.asOf,
        researchMode: result.reportMeta.researchMode, expectedPacketHash: quality.criterionEvidenceV2PacketHash })
      : finalizeResearchLiteReport({ brief: finalBrief, evidence: journal.evidenceRefs, response,
        allowedPublisherKeys: APPROVED_PUBLISHER_SCOPE_V2, asOf: journal.asOf,
        researchMode: result.reportMeta.researchMode, sourceTargets: quality.sourceTargets,
        ...(quality.unapprovedCandidateDomains ? { unapprovedCandidateDomains: quality.unapprovedCandidateDomains } : {}) });
    if (!finalized.valid || serviceBodyHash(finalized.result) !== serviceBodyHash(journal.resultCandidate)) return false;
    if (criterionEvidenceV2 && (!('verification' in finalized)
      || serviceBodyHash(finalized.verification) !== serviceBodyHash(quality.criterionEvidenceV2Verification))) return false;
    const draft = quality.drafts.find(item => item.stepId === 'report-synth');
    const reportText = finalized.result.reportText ?? finalized.result.summary;
    return Boolean(draft && draft.reportText === reportText && draft.hash === serviceBodyHash(reportText));
  }
  if (result.reportMeta?.finalizationVersion !== 2) return true;
  const quality = journal.quality;
  const brief = quality?.brief;
  if (!quality || !brief || !quality.sourceTargets) return false;
  const artifacts = Object.values(journal.artifacts);
  const context = selectResearchContextForGoals({ brief, artifacts, evidence: journal.evidenceRefs,
    coverage: assessResearchGoalCoverage(brief, artifacts, journal.evidenceRefs), maxInputTokens: 8_000 });
  const synth = quality.settledResults.find(item => item.stepId === 'report-synth')?.result;
  const reportSections = synth && 'reportSections' in synth && Array.isArray(synth.reportSections) ? synth.reportSections : undefined;
  const finalized = finalizeResearchStructuredReport({ brief, reportSections, goalContext: context,
    evidence: journal.evidenceRefs, artifacts, sourceTargets: quality.sourceTargets,
    allowedPublisherKeys: APPROVED_PUBLISHER_SCOPE_V2,
    asOf: journal.asOf, researchMode: result.reportMeta.researchMode,
    ...(journal.plan?.outputProfile ? { outputProfile: journal.plan.outputProfile } : {}),
    executionStopReason: quality.executionStopReason,
  });
  if (!finalized.valid || serviceBodyHash(finalized.result) !== serviceBodyHash(journal.resultCandidate)) return false;
  const draft = quality.drafts.find(item => item.stepId === 'report-synth');
  return result.reportText
    ? Boolean(draft?.reportText === result.reportText && draft.hash === serviceBodyHash(result.reportText))
    : !draft;
}

function isValidPrebriefClarification(
  taskStatus: unknown,
  taskReason: unknown,
  result: ReturnType<typeof researchResultV1Schema.parse>,
  resultHash: unknown,
  journal: ReturnType<typeof researchExecutionJournalV2Schema.parse>,
): boolean {
  const plan = journal.plan;
  const quality = journal.quality;
  if (taskStatus !== 'PARTIAL' || taskReason !== 'CLARIFICATION_REQUIRED'
    || !plan?.clarificationNeeded || !plan.clarificationPrompt
    || quality?.brief || quality?.goalCoverage.length !== 0 || quality.drafts.length !== 0
    || journal.evidenceRefs.length !== 0 || Object.keys(journal.artifacts).length !== 0
    || journal.resultCandidate !== null
    || result.status !== 'PARTIAL' || result.reportText || result.reportDocument
    || result.sources.length !== 0 || result.conflicts.length !== 0
    || result.nextCheck !== undefined && result.nextCheck !== plan.clarificationPrompt
    || result.blueprint || result.comparisonMatrix || result.methodologySummary
    || result.reportMeta?.finalizationVersion !== undefined
    || result.reportMeta?.researchMode !== plan.researchMode
    || result.reportMeta?.provenanceMode !== 'MODEL_ONLY_ADVISORY'
    || result.limitations[0] !== plan.clarificationPrompt || result.limitations.length > 2
    || ![...plan.subQuestions].slice(0, 4).length
    || result.findings.length !== Math.min(4, plan.subQuestions.length)
    || ![
      'No qualifying verified public sources were collected to support a complete report.',
      'Chưa thu thập được nguồn tài liệu công khai đạt chuẩn để kết luận đầy đủ.',
    ].includes(result.summary)
    || typeof resultHash !== 'string' || resultHash !== serviceBodyHash(result)) return false;

  return result.findings.every((finding, index) => finding.questionId === plan.subQuestions[index]?.questionId
    && finding.claim === plan.clarificationPrompt
    && finding.status === 'INSUFFICIENT'
    && finding.evidenceIds.length === 0);
}

/**
 * Keeps historical marker-free rows compatible while failing closed on any
 * partially or fully marked publication that is not internally consistent.
 */
export function classifyResearchPublicationIntegrity(input: {
  taskStatus: unknown;
  taskReason?: unknown;
  result: unknown;
  resultHash: unknown;
  journal: unknown;
}): ResearchPublicationIntegrity {
  const rawResult = asRecord(input.result);
  const rawReportMeta = asRecord(rawResult?.reportMeta);
  const hasResultMarker = hasOwn(rawReportMeta, 'finalizationVersion');
  const hasJournalMarker = hasFinalizationMarker(input.journal);
  if (!hasResultMarker && !hasJournalMarker) return 'LEGACY';

  const parsedResult = researchResultV1Schema.safeParse(input.result);
  const parsedJournal = researchExecutionJournalV2Schema.safeParse(input.journal);
  if (!parsedResult.success || !parsedJournal.success || !hasJournalMarker) return 'INVALID';

  const result = parsedResult.data;
  const journal = parsedJournal.data;
  if (!hasResultMarker) {
    return isValidPrebriefClarification(input.taskStatus, input.taskReason, result, input.resultHash, journal)
      ? 'NO_PUBLICATION'
      : 'INVALID';
  }
  const quality = journal.quality;
  const validBoundsVersions: readonly string[] = quality?.finalizationVersion === 3
    ? [RESEARCH_QUALITY_BOUNDS_V6.boundsVersion, RESEARCH_QUALITY_BOUNDS_V7.boundsVersion]
    : quality?.finalizationVersion === 2 ? [RESEARCH_QUALITY_BOUNDS_V5.boundsVersion] : [RESEARCH_QUALITY_BOUNDS_V4.boundsVersion];
  if (!quality || !validBoundsVersions.includes(journal.boundsVersion)
    || quality.bounds.boundsVersion !== journal.boundsVersion || quality.finalizationVersion === undefined
    || quality.contentVersion !== 1
    || result.reportMeta?.finalizationVersion !== quality.finalizationVersion
    || typeof input.resultHash !== 'string'
    || input.resultHash !== serviceBodyHash(result)
    || !matchesPersistedEvidence(result, journal.evidenceRefs)
    || !matchesStructuredFinalization(result, journal)
    || !matchesFinalizedCandidate(result, journal.resultCandidate)) return 'INVALID';

  if ((input.taskStatus === 'COMPLETED' && result.status !== 'COMPLETE')
    || (input.taskStatus === 'PARTIAL' && result.status === 'COMPLETE')
    || !['COMPLETED', 'PARTIAL'].includes(String(input.taskStatus))) return 'INVALID';

  if (quality.finalizationVersion === 1) {
    const provenance = expectedProvenance(result, journal);
    if (!provenance || result.reportMeta?.provenanceMode !== provenance) return 'INVALID';
    if (result.status === 'COMPLETE' && provenance !== 'EVIDENCE_BACKED'
      || result.status === 'INSUFFICIENT_EVIDENCE' && provenance !== 'MODEL_ONLY_ADVISORY'
      || result.status === 'PARTIAL' && provenance === 'EVIDENCE_BACKED') return 'INVALID';
  }

  if (!result.reportText) {
    const quality = journal.quality!;
    const allGoalsMissing = quality.brief!.goals.every((goal) => {
      const coverage = quality.goalCoverage.find((item) => item.goalId === goal.goalId)!;
      return coverage.answerState === 'MISSING';
    });
    const deterministicInsufficient = input.taskReason === 'INSUFFICIENT_EVIDENCE'
      && result.status === 'INSUFFICIENT_EVIDENCE' && allGoalsMissing;
    const independentMaterialFallback = input.taskReason === 'SYNTHESIS_FALLBACK'
      && result.status === 'PARTIAL'
      && !result.reportDocument;
    const v2SafeFallback = quality.finalizationVersion === 2 && result.status !== 'COMPLETE'
      && !result.reportDocument && result.sources.length === 0;
    if (result.reportDocument || (!deterministicInsufficient && !independentMaterialFallback && !v2SafeFallback)) return 'INVALID';
    return 'NO_PUBLICATION';
  }
  return 'VALID';
}
