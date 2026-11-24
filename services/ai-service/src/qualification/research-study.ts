import { z } from 'zod';
import type { ResearchEvidenceV1, ResearchResultV1 } from '@lms/types';
import {
  isResearchEvidenceProviderExportable,
  PUBLISHER_INDEX_POLICY_VERSION,
} from '../learning-research/publisher-manifest.js';
import { hasResearchEvidenceVersionMismatch } from '../learning-research/research-validator.js';

const uuid = z.string().uuid();
const sha256 = z.string().regex(/^[0-9a-f]{64}$/u);
const isoDatetime = z.string().datetime({ offset: true });
const safeRef = z.string().trim().min(1).max(120).regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/u);

export const STUDY_MAX_OPTIONS = 3;
export const STUDY_MAX_CRITERIA = 3;
export const STUDY_MAX_ANCHORS_PER_CELL = 2;
export const STUDY_MAX_QUOTE_CODEPOINTS = 120;

export const studyOptionSchema = z.object({
  optionId: safeRef,
  label: z.string().trim().min(1).max(160),
}).strict();
export type StudyOption = z.infer<typeof studyOptionSchema>;

export const criterionRoleSchema = z.enum(['MANDATORY', 'PREFERENCE', 'NOT_APPLICABLE']);
export type CriterionRole = z.infer<typeof criterionRoleSchema>;

export const studyCriterionSchema = z.object({
  criterionId: safeRef,
  statement: z.string().trim().min(1).max(400),
  inputAnchor: z.string().trim().min(1).max(240),
  role: criterionRoleSchema,
  requiredVersion: z.string().trim().min(1).max(80).optional(),
  requiredScope: z.string().trim().min(1).max(120).optional(),
}).strict();
export type StudyCriterion = z.infer<typeof studyCriterionSchema>;

export const researchStudyCaseSchema = z.object({
  caseId: safeRef,
  familyId: safeRef,
  variant: z.enum(['NATIVE', 'ASSESS']),
  cohort: z.enum(['NATURAL', 'CONTROLLED', 'POST_SYNTH_PERTURBATION']).default('NATURAL'),
  researchRequestId: uuid,
  conversationId: uuid,
  researchInputHash: sha256,
  pairId: safeRef.optional(),
  logicalInputHash: sha256.optional(),
  asOf: isoDatetime,
  versionConstraint: z.string().trim().min(1).max(120).optional(),
  sourcePolicyVersion: z.literal(PUBLISHER_INDEX_POLICY_VERSION),
  options: z.array(studyOptionSchema).min(2).max(STUDY_MAX_OPTIONS),
  criteria: z.array(studyCriterionSchema).min(1).max(STUDY_MAX_CRITERIA * 2),
  modelProfile: z.string().trim().min(1).max(120).optional(),
  termsVersion: z.string().trim().min(1).max(120).optional(),
}).strict().superRefine((value, ctx) => {
  const optionIds = new Set(value.options.map((o) => o.optionId));
  if (optionIds.size !== value.options.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['options'], message: 'DUPLICATE_OPTION_ID' });
  }
  const criterionIds = new Set(value.criteria.map((c) => c.criterionId));
  if (criterionIds.size !== value.criteria.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['criteria'], message: 'DUPLICATE_CRITERION_ID' });
  }
  const mandatoryCount = value.criteria.filter((c) => c.role === 'MANDATORY').length;
  if (mandatoryCount < 1 || mandatoryCount > STUDY_MAX_CRITERIA) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['criteria'], message: 'INVALID_MANDATORY_CRITERIA_COUNT' });
  }
  if (value.cohort === 'NATURAL' && value.criteria.length > STUDY_MAX_CRITERIA) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['criteria'], message: 'NATURAL_TOTAL_CRITERIA_CAP_EXCEEDED' });
  }
});
export type ResearchStudyCase = z.infer<typeof researchStudyCaseSchema>;

export const criterionVerdictSchema = z.enum(['SUPPORTED', 'CONTRADICTED', 'INSUFFICIENT', 'CONFLICT']);
export type CriterionVerdict = z.infer<typeof criterionVerdictSchema>;

export const researchCriterionAnchorSchema = z.object({
  evidenceId: safeRef,
  quote: z.string().trim().min(1).refine(
    (val) => Array.from(val).length <= STUDY_MAX_QUOTE_CODEPOINTS,
    `Quote must be <= ${STUDY_MAX_QUOTE_CODEPOINTS} Unicode code points`,
  ),
  relation: z.enum(['SUPPORTS', 'CONTRADICTS']),
  claimedVersion: z.string().trim().min(1).max(80).optional(),
  claimedScope: z.string().trim().min(1).max(120).optional(),
}).strict();
export type ResearchCriterionAnchor = z.infer<typeof researchCriterionAnchorSchema>;

export const researchCriterionAssessmentSchema = z.object({
  optionId: safeRef,
  criterionId: safeRef,
  verdict: criterionVerdictSchema,
  anchors: z.array(researchCriterionAnchorSchema).max(STUDY_MAX_ANCHORS_PER_CELL),
  reason: z.string().trim().min(1).max(240).optional(),
}).strict();
export type ResearchCriterionAssessment = z.infer<typeof researchCriterionAssessmentSchema>;

export const studyDecisionReasonSchema = z.enum([
  'KEEP',
  'RESELECT',
  'INSUFFICIENT',
  'CONFLICT',
  'NO_FEASIBLE_OPTION',
  'INVALID_INPUT',
  'UNCLEAR',
]);
export type StudyDecisionReason = z.infer<typeof studyDecisionReasonSchema>;

export const resolvedAnchorAuditSchema = z.object({
  evidenceId: safeRef,
  relation: z.enum(['SUPPORTS', 'CONTRADICTS']),
  valid: z.boolean(),
  startOffset: z.number().int().nonnegative().optional(),
  endOffset: z.number().int().nonnegative().optional(),
  serverVersion: z.string().optional(),
  serverScopes: z.array(z.string()),
  failureReason: z.string().optional(),
}).strict();
export type ResolvedAnchorAudit = z.infer<typeof resolvedAnchorAuditSchema>;

export const cellAuditSchema = z.object({
  optionId: safeRef,
  criterionId: safeRef,
  role: criterionRoleSchema,
  rawVerdict: criterionVerdictSchema,
  effectiveVerdict: criterionVerdictSchema,
  anchorAudits: z.array(resolvedAnchorAuditSchema),
  note: z.string().optional(),
}).strict();
export type CellAudit = z.infer<typeof cellAuditSchema>;

export const studyFactSchema = z.object({
  optionId: safeRef,
  criterionId: safeRef,
  evidenceId: safeRef,
  quote: z.string().min(1),
  relation: z.enum(['SUPPORTS', 'CONTRADICTS']),
  serverVersion: z.string().optional(),
}).strict();
export type StudyFact = z.infer<typeof studyFactSchema>;

export const researchStudyDecisionSchema = z.object({
  decision: z.enum(['RECOMMEND', 'DEFER']),
  optionId: safeRef.optional(),
  reason: studyDecisionReasonSchema,
  selectedEvidenceIds: z.array(safeRef),
  facts: z.array(studyFactSchema),
  limitations: z.array(z.string()),
  proposedOptionMapping: z.enum(['MAPPED', 'UNMAPPED']),
  cellAudit: z.array(cellAuditSchema),
}).strict().superRefine((val, ctx) => {
  if (val.decision === 'RECOMMEND' && !val.optionId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['optionId'], message: 'RECOMMEND requires optionId' });
  }
  if (val.decision === 'DEFER' && val.optionId !== undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['optionId'], message: 'DEFER must not include optionId' });
  }
});
export type ResearchStudyDecision = z.infer<typeof researchStudyDecisionSchema>;

export function parseResearchStudyCase(raw: unknown): ResearchStudyCase {
  return researchStudyCaseSchema.parse(raw);
}

/**
 * Derives authoritative server-side version and scope tags from verified ResearchEvidenceV1 metadata.
 * Model-supplied version/scope claims NEVER override these server facts.
 */
export function deriveServerEvidenceScope(evidence: ResearchEvidenceV1): {
  version: string | undefined;
  scopes: string[];
} {
  const scopes = new Set<string>([evidence.publisherKey]);
  let version = evidence.publishedAtOrVersion?.trim() || undefined;
  const url = evidence.normalizedUrl ?? '';

  if (evidence.publisherKey === 'postgresql-docs') {
    const pgMatch = url.match(/\/docs\/(\d+(?:\.\d+)?)\//u);
    if (pgMatch?.[1]) {
      version = pgMatch[1];
      scopes.add(`postgresql-${pgMatch[1]}`);
    }
  } else if (evidence.publisherKey === 'w3c-standards') {
    if (url.includes('/WCAG22/')) {
      version = !version || version === '22' ? 'WCAG 2.2' : version;
      scopes.add('wcag-2.2');
    }
  } else if (evidence.publisherKey === 'ietf-rfc') {
    const rfcMatch = url.match(/\/rfc\/(rfc\d+)/iu);
    if (rfcMatch?.[1]) {
      const rfcId = rfcMatch[1].toUpperCase();
      version = version ?? rfcId;
      scopes.add(rfcId.toLowerCase());
      if (['RFC6749', 'RFC7519', 'RFC7662', 'RFC8725', 'RFC9110', 'RFC9700'].includes(rfcId)) {
        scopes.add('security-session');
      }
    }
  } else if (evidence.publisherKey === 'owasp-cheatsheets') {
    if (/(?:session|jwt|json_web_token|authentication)/iu.test(url)) {
      scopes.add('security-session');
    }
  } else if (evidence.publisherKey === 'nodejs-docs') {
    const nodeMatch = url.match(/\/latest-v(\d+)\./u);
    if (nodeMatch?.[1]) {
      version = version ?? nodeMatch[1];
      scopes.add(`nodejs-${nodeMatch[1]}`);
    }
  }

  if (version) {
    scopes.add(version.toLowerCase());
  }
  return { version, scopes: [...scopes] };
}

function versionMatches(requiredVersion: string, serverVersion: string | undefined): boolean {
  if (!serverVersion) return false;
  const req = requiredVersion.trim().toLowerCase();
  const srv = serverVersion.trim().toLowerCase();
  if (req === srv) return true;
  // Support major version matching such as "18" matching "18.1" or "WCAG 2.2" matching "2.2"
  return srv.startsWith(`${req}.`) || srv === req.replace(/^wcag\s+/u, '');
}

function scopeMatches(requiredScope: string, serverScopes: string[]): boolean {
  const req = requiredScope.trim().toLowerCase();
  return serverScopes.some((s) => s.toLowerCase() === req);
}

export function resolveAnchorAgainstPacket(
  anchor: ResearchCriterionAnchor,
  criterion: StudyCriterion,
  evidenceById: ReadonlyMap<string, ResearchEvidenceV1>,
  now: number,
): { audit: ResolvedAnchorAudit; evidence?: ResearchEvidenceV1 } {
  const evidence = evidenceById.get(anchor.evidenceId);
  if (!evidence) {
    return {
      audit: {
        evidenceId: anchor.evidenceId,
        relation: anchor.relation,
        valid: false,
        serverScopes: [],
        failureReason: 'EVIDENCE_ID_NOT_IN_PACKET',
      },
    };
  }
  if (!isResearchEvidenceProviderExportable(evidence, now)) {
    return {
      audit: {
        evidenceId: anchor.evidenceId,
        relation: anchor.relation,
        valid: false,
        serverScopes: [],
        failureReason: 'EVIDENCE_NOT_EXPORTABLE',
      },
      evidence,
    };
  }

  const serverMeta = deriveServerEvidenceScope(evidence);
  const excerpt = evidence.excerpt;
  if (!excerpt) {
    return {
      audit: {
        evidenceId: anchor.evidenceId,
        relation: anchor.relation,
        valid: false,
        serverVersion: serverMeta.version,
        serverScopes: serverMeta.scopes,
        failureReason: 'MISSING_EXCERPT',
      },
      evidence,
    };
  }

  const firstIdx = excerpt.indexOf(anchor.quote);
  if (firstIdx === -1) {
    return {
      audit: {
        evidenceId: anchor.evidenceId,
        relation: anchor.relation,
        valid: false,
        serverVersion: serverMeta.version,
        serverScopes: serverMeta.scopes,
        failureReason: 'QUOTE_NOT_FOUND_IN_EXCERPT',
      },
      evidence,
    };
  }
  if (excerpt.lastIndexOf(anchor.quote) !== firstIdx) {
    return {
      audit: {
        evidenceId: anchor.evidenceId,
        relation: anchor.relation,
        valid: false,
        serverVersion: serverMeta.version,
        serverScopes: serverMeta.scopes,
        failureReason: 'QUOTE_NOT_UNIQUE_IN_EXCERPT',
      },
      evidence,
    };
  }

  if (criterion.requiredVersion && !versionMatches(criterion.requiredVersion, serverMeta.version)) {
    return {
      audit: {
        evidenceId: anchor.evidenceId,
        relation: anchor.relation,
        valid: false,
        startOffset: firstIdx,
        endOffset: firstIdx + anchor.quote.length,
        serverVersion: serverMeta.version,
        serverScopes: serverMeta.scopes,
        failureReason: 'VERSION_MISMATCH',
      },
      evidence,
    };
  }

  if (criterion.requiredScope && !scopeMatches(criterion.requiredScope, serverMeta.scopes)) {
    return {
      audit: {
        evidenceId: anchor.evidenceId,
        relation: anchor.relation,
        valid: false,
        startOffset: firstIdx,
        endOffset: firstIdx + anchor.quote.length,
        serverVersion: serverMeta.version,
        serverScopes: serverMeta.scopes,
        failureReason: 'SCOPE_MISMATCH',
      },
      evidence,
    };
  }

  return {
    audit: {
      evidenceId: anchor.evidenceId,
      relation: anchor.relation,
      valid: true,
      startOffset: firstIdx,
      endOffset: firstIdx + anchor.quote.length,
      serverVersion: serverMeta.version,
      serverScopes: serverMeta.scopes,
    },
    evidence,
  };
}

export type EvaluateStudyInput = {
  studyCase: ResearchStudyCase;
  packet: ResearchEvidenceV1[];
  draft: ResearchResultV1;
  assessment: ResearchCriterionAssessment[];
  proposedOptionId?: string;
  now?: number;
};

type MatrixEvaluation = {
  validInput: boolean;
  invalidReason?: string;
  audits: CellAudit[];
  facts: StudyFact[];
  cellByKey: Map<string, CellAudit>;
  evidenceIdsByOption: Map<string, Set<string>>;
};

function evaluateMatrix(
  studyCase: ResearchStudyCase,
  packet: ResearchEvidenceV1[],
  assessment: ResearchCriterionAssessment[],
  enforced: boolean,
  now: number,
): MatrixEvaluation {
  const cellByKey = new Map<string, CellAudit>();
  const audits: CellAudit[] = [];
  const facts: StudyFact[] = [];
  const evidenceIdsByOption = new Map<string, Set<string>>();
  const evidenceById = new Map<string, ResearchEvidenceV1>();
  for (const ev of packet) {
    if (evidenceById.has(ev.evidenceId)) {
      return { validInput: false, invalidReason: 'DUPLICATE_EVIDENCE_ID', audits, facts, cellByKey, evidenceIdsByOption };
    }
    evidenceById.set(ev.evidenceId, ev);
  }

  const optionIds = new Set(studyCase.options.map((o) => o.optionId));
  const criterionById = new Map(studyCase.criteria.map((c) => [c.criterionId, c]));

  for (const rawCell of assessment) {
    const parsedCell = researchCriterionAssessmentSchema.safeParse(rawCell);
    if (!parsedCell.success) {
      return { validInput: false, invalidReason: 'CELL_SCHEMA_INVALID', audits, facts, cellByKey, evidenceIdsByOption };
    }
    const cell = parsedCell.data;
    const criterion = criterionById.get(cell.criterionId);
    if (!optionIds.has(cell.optionId) || !criterion) {
      return { validInput: false, invalidReason: 'UNKNOWN_OPTION_OR_CRITERION', audits, facts, cellByKey, evidenceIdsByOption };
    }
    const key = `${cell.optionId}\0${cell.criterionId}`;
    if (cellByKey.has(key)) {
      return { validInput: false, invalidReason: 'DUPLICATE_CELL', audits, facts, cellByKey, evidenceIdsByOption };
    }

    const anchorAudits: ResolvedAnchorAudit[] = [];
    const baselineVersionMismatch = Boolean(studyCase.versionConstraint && hasResearchEvidenceVersionMismatch(
      studyCase.versionConstraint,
      cell.anchors.flatMap(({ evidenceId }) => {
        const evidence = evidenceById.get(evidenceId);
        return evidence ? [evidence] : [];
      }),
    ));
    const seenCopies = new Set<string>();
    const deduplicatedValidAnchors: Array<{ anchor: ResearchCriterionAnchor; audit: ResolvedAnchorAudit }> = [];
    for (const anchor of cell.anchors) {
      const resolved = resolveAnchorAgainstPacket(anchor, criterion, evidenceById, now);
      anchorAudits.push(resolved.audit);
      const isSelectableRef = !baselineVersionMismatch && (resolved.audit.valid || (!enforced && Boolean(
        evidenceById.get(anchor.evidenceId) && isResearchEvidenceProviderExportable(evidenceById.get(anchor.evidenceId)!, now),
      )));
      if (isSelectableRef) {
        const optionRefs = evidenceIdsByOption.get(cell.optionId) ?? new Set<string>();
        optionRefs.add(anchor.evidenceId);
        evidenceIdsByOption.set(cell.optionId, optionRefs);
      }
      if (!baselineVersionMismatch && resolved.audit.valid && resolved.evidence) {
        const copyKey = `${resolved.evidence.contentHash}\0${resolved.audit.startOffset}\0${resolved.audit.endOffset}\0${anchor.relation}`;
        if (!seenCopies.has(copyKey)) {
          seenCopies.add(copyKey);
          deduplicatedValidAnchors.push({ anchor, audit: resolved.audit });
          facts.push({
            optionId: cell.optionId,
            criterionId: cell.criterionId,
            evidenceId: anchor.evidenceId,
            quote: anchor.quote,
            relation: anchor.relation,
            ...(resolved.audit.serverVersion ? { serverVersion: resolved.audit.serverVersion } : {}),
          });
        }
      } else if (!baselineVersionMismatch && !enforced) {
        const ev = evidenceById.get(anchor.evidenceId);
        if (ev && isResearchEvidenceProviderExportable(ev, now)) {
          // C may trust assessor scope/polarity, but it must not present a made-up span as a source fact.
          const quoteCheck = resolveAnchorAgainstPacket(anchor, { ...criterion, requiredVersion: undefined, requiredScope: undefined }, evidenceById, now);
          if (quoteCheck.audit.valid) {
            const serverMeta = deriveServerEvidenceScope(ev);
            facts.push({
              optionId: cell.optionId,
              criterionId: cell.criterionId,
              evidenceId: anchor.evidenceId,
              quote: anchor.quote,
              relation: anchor.relation,
              ...(serverMeta.version ? { serverVersion: serverMeta.version } : {}),
            });
          }
        }
      }
    }

    let effectiveVerdict: CriterionVerdict = cell.verdict;
    let note: string | undefined;

    if (baselineVersionMismatch) {
      effectiveVerdict = 'INSUFFICIENT';
      note = 'BASELINE_VERSION_MISMATCH';
    } else if (!enforced) {
      // Arm C: baseline schema, manifest rights & exportable evidenceId integrity check only
      const allExportable = cell.anchors.length > 0 && cell.anchors.every((a) => {
        const ev = evidenceById.get(a.evidenceId);
        return Boolean(ev && isResearchEvidenceProviderExportable(ev, now));
      });
      if (cell.verdict !== 'INSUFFICIENT' && !allExportable) {
        effectiveVerdict = 'INSUFFICIENT';
        note = 'MISSING_EXPORTABLE_REF';
      }
    } else {
      // Arm S & V: strict criterion-level span, version, scope & conflict verification
      // Out-of-scope / unverified anchors are excluded before conflict/support resolution.
      const validSupports = deduplicatedValidAnchors.filter((x) => x.audit.relation === 'SUPPORTS');
      const validContradicts = deduplicatedValidAnchors.filter((x) => x.audit.relation === 'CONTRADICTS');

      if (validSupports.length > 0 && validContradicts.length > 0) {
        effectiveVerdict = 'CONFLICT';
        note = 'SAME_SCOPE_CONFLICT';
      } else if (validContradicts.length > 0 && cell.verdict === 'CONTRADICTED') {
        effectiveVerdict = 'CONTRADICTED';
      } else if (validSupports.length > 0 && (cell.verdict === 'SUPPORTED' || cell.verdict === 'CONFLICT')) {
        // Out-of-scope contradicting anchor was ignored; valid in-scope support remains
        effectiveVerdict = 'SUPPORTED';
      } else if (validContradicts.length > 0 && cell.verdict === 'CONFLICT') {
        effectiveVerdict = 'CONTRADICTED';
      } else if (cell.verdict === 'CONTRADICTED') {
        effectiveVerdict = 'INSUFFICIENT';
        note = 'UNVERIFIED_CONTRADICTION';
      } else if (cell.verdict === 'SUPPORTED') {
        effectiveVerdict = 'INSUFFICIENT';
        note = anchorAudits.find((a) => !a.valid)?.failureReason ?? 'MISSING_VERIFIED_SUPPORT_ANCHOR';
      } else {
        effectiveVerdict = 'INSUFFICIENT';
      }
    }

    const audit: CellAudit = {
      optionId: cell.optionId,
      criterionId: cell.criterionId,
      role: criterion.role,
      rawVerdict: cell.verdict,
      effectiveVerdict,
      anchorAudits,
      ...(note ? { note } : {}),
    };
    cellByKey.set(key, audit);
    audits.push(audit);
  }

  // Every option × MANDATORY criterion cell must be present
  const mandatoryCriteria = studyCase.criteria.filter((c) => c.role === 'MANDATORY');
  for (const opt of studyCase.options) {
    for (const crit of mandatoryCriteria) {
      if (!cellByKey.has(`${opt.optionId}\0${crit.criterionId}`)) {
        return { validInput: false, invalidReason: 'MISSING_MANDATORY_CELL', audits, facts, cellByKey, evidenceIdsByOption };
      }
    }
  }

  return { validInput: true, audits, facts, cellByKey, evidenceIdsByOption };
}

function buildOrderedOptions(studyCase: ResearchStudyCase, proposedOptionId?: string): {
  orderedIds: string[];
  mappedProposal: boolean;
} {
  const manifestIds = studyCase.options.map((o) => o.optionId);
  if (proposedOptionId && manifestIds.includes(proposedOptionId)) {
    return {
      orderedIds: [proposedOptionId, ...manifestIds.filter((id) => id !== proposedOptionId)],
      mappedProposal: true,
    };
  }
  return { orderedIds: manifestIds, mappedProposal: false };
}

function resolveDraftProposal(
  studyCase: ResearchStudyCase,
  draft: ResearchResultV1,
  proposedOptionId?: string,
): string | undefined {
  if (!proposedOptionId || draft.status === 'INSUFFICIENT_EVIDENCE') return undefined;
  const optionIds = new Set(studyCase.options.map((option) => option.optionId));
  const draftOptions = new Set(draft.findings
    .filter((finding) => finding.status === 'SUPPORTED' && finding.candidateId && optionIds.has(finding.candidateId))
    .map((finding) => finding.candidateId!));
  return draftOptions.has(proposedOptionId) ? proposedOptionId : undefined;
}

function selectWithOrder(
  studyCase: ResearchStudyCase,
  matrix: MatrixEvaluation,
  orderedIds: string[],
  mappedProposal: boolean,
  proposedOptionId: string | undefined,
  singleCandidateOnly: boolean,
): ResearchStudyDecision {
  if (!matrix.validInput) {
    return {
      decision: 'DEFER',
      reason: 'INVALID_INPUT',
      selectedEvidenceIds: [],
      facts: [],
      limitations: [`Assessment matrix invalid: ${matrix.invalidReason ?? 'UNKNOWN'}`],
      proposedOptionMapping: mappedProposal ? 'MAPPED' : 'UNMAPPED',
      cellAudit: matrix.audits,
    };
  }

  if (singleCandidateOnly && !mappedProposal) {
    return {
      decision: 'DEFER',
      reason: 'UNCLEAR',
      selectedEvidenceIds: [],
      facts: [],
      limitations: ['Initial proposed option could not be mapped unambiguously to a candidate option.'],
      proposedOptionMapping: 'UNMAPPED',
      cellAudit: matrix.audits,
    };
  }

  const mandatoryCriteria = studyCase.criteria.filter((c) => c.role === 'MANDATORY');
  const pool = singleCandidateOnly ? [orderedIds[0]!] : orderedIds;

  const eligible: string[] = [];
  let hasConflict = false;
  let contradictedOptions = 0;

  for (const optionId of pool) {
    let allSupported = true;
    let optionContradicted = false;
    for (const crit of mandatoryCriteria) {
      const cell = matrix.cellByKey.get(`${optionId}\0${crit.criterionId}`);
      if (!cell || cell.effectiveVerdict !== 'SUPPORTED') {
        allSupported = false;
      }
      if (cell?.effectiveVerdict === 'CONFLICT') {
        hasConflict = true;
      }
      if (cell?.effectiveVerdict === 'CONTRADICTED') {
        optionContradicted = true;
      }
    }
    if (allSupported) {
      eligible.push(optionId);
    }
    if (optionContradicted) {
      contradictedOptions++;
    }
  }

  if (eligible.length > 0) {
    const chosenId = eligible[0]!;
    const chosenFacts = matrix.facts.filter((f) => f.optionId === chosenId);
    const chosenEvidenceIds = [...(matrix.evidenceIdsByOption.get(chosenId) ?? new Set<string>())];
    const reason: StudyDecisionReason = mappedProposal && chosenId === proposedOptionId ? 'KEEP' : 'RESELECT';
    return {
      decision: 'RECOMMEND',
      optionId: chosenId,
      reason,
      selectedEvidenceIds: chosenEvidenceIds,
      facts: chosenFacts,
      limitations: [],
      proposedOptionMapping: mappedProposal ? 'MAPPED' : 'UNMAPPED',
      cellAudit: matrix.audits,
    };
  }

  let deferReason: StudyDecisionReason = 'INSUFFICIENT';
  if (!singleCandidateOnly && contradictedOptions === pool.length && pool.length > 0) {
    deferReason = 'NO_FEASIBLE_OPTION';
  } else if (hasConflict) {
    deferReason = 'CONFLICT';
  }

  const deferLimitations = matrix.audits
    .filter((a) => a.role === 'MANDATORY' && a.effectiveVerdict !== 'SUPPORTED')
    .map((a) => `${a.optionId}/${a.criterionId}: ${a.effectiveVerdict}${a.note ? ` (${a.note})` : ''}`);

  return {
    decision: 'DEFER',
    reason: deferReason,
    selectedEvidenceIds: [],
    facts: matrix.facts,
    limitations: deferLimitations,
    proposedOptionMapping: mappedProposal ? 'MAPPED' : 'UNMAPPED',
    cellAudit: matrix.audits,
  };
}

/**
 * Shared candidate scorer used by Comparator (C, enforced=false) and Study Policy (S, enforced=true).
 */
export function scoreCandidates(
  input: EvaluateStudyInput,
  enforced: boolean,
): ResearchStudyDecision {
  const now = input.now ?? Date.parse(input.studyCase.asOf);
  const matrix = evaluateMatrix(input.studyCase, input.packet, input.assessment, enforced, now);
  const proposedOptionId = resolveDraftProposal(input.studyCase, input.draft, input.proposedOptionId);
  const { orderedIds, mappedProposal } = buildOrderedOptions(input.studyCase, proposedOptionId);
  return selectWithOrder(input.studyCase, matrix, orderedIds, mappedProposal, proposedOptionId, false);
}

/**
 * Evaluates V (Verify-only), C (Full-candidate comparator), and S (Evidence-grounded constrained selection)
 * deterministically from the exact same assessment, packet, and input manifest.
 */
export function evaluateResearchStudy(input: EvaluateStudyInput): {
  V: ResearchStudyDecision;
  C: ResearchStudyDecision;
  S: ResearchStudyDecision;
} {
  const now = input.now ?? Date.parse(input.studyCase.asOf);
  const proposedOptionId = resolveDraftProposal(input.studyCase, input.draft, input.proposedOptionId);
  const { orderedIds, mappedProposal } = buildOrderedOptions(input.studyCase, proposedOptionId);

  const enforcedMatrix = evaluateMatrix(input.studyCase, input.packet, input.assessment, true, now);
  const comparatorMatrix = evaluateMatrix(input.studyCase, input.packet, input.assessment, false, now);

  const V = selectWithOrder(input.studyCase, enforcedMatrix, orderedIds, mappedProposal, proposedOptionId, true);
  const C = selectWithOrder(input.studyCase, comparatorMatrix, orderedIds, mappedProposal, proposedOptionId, false);
  const S = selectWithOrder(input.studyCase, enforcedMatrix, orderedIds, mappedProposal, proposedOptionId, false);

  return { V, C, S };
}
