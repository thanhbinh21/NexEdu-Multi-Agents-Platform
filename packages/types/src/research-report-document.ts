import { z } from 'zod';
import type { ResearchBriefV1, ResearchEvidenceV1 } from './learning-research.js';

const MAX_ASSERTIONS = 80;
const MAX_GOALS = 8;
const MAX_SOURCES = 24;
const MAX_SERIALIZED_CHARS = 64_000;
const ref = z.string().trim().regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,99}$/u);
const plainText = (maxChars = 4_000) => z.string().trim().min(1).max(maxChars).superRefine((value, ctx) => {
  if (/<\/?[a-z][^>]*>/iu.test(value) || /\[[^\]]+\]\([^)]*\)/u.test(value) || /(?:https?:\/\/|www\.)\S+/iu.test(value)) {
    ctx.addIssue({ code: 'custom', message: 'Report text must not contain HTML, links, or URLs' });
  }
});
const refs = z.array(ref).max(MAX_ASSERTIONS);
const goalRefs = z.array(ref).min(1).max(MAX_GOALS);

const assertionBase = {
  assertionId: ref,
  text: plainText(),
  goalIds: goalRefs,
};

const verifiedFactSchema = z.object({
  ...assertionBase,
  kind: z.literal('VERIFIED_FACT'),
  evidenceAnchors: z.array(z.object({
    evidenceId: ref,
    locator: z.string().trim().min(1).max(500),
    quote: plainText(1_000),
  }).strict()).min(1).max(24),
  scopeOrVersion: z.string().trim().min(1).max(300),
}).strict();

const informedRecommendationSchema = z.object({
  ...assertionBase,
  kind: z.literal('INFORMED_RECOMMENDATION'),
  rationale: plainText(),
  basisType: z.enum(['EVIDENCE', 'MODEL_KNOWLEDGE']),
  basisAssertionIds: refs,
  assumptionIds: z.array(ref).max(12),
  tradeoffs: z.array(plainText()).min(1).max(12),
}).strict();

const assumptionSchema = z.object({
  ...assertionBase,
  kind: z.literal('ASSUMPTION'),
  assumptionId: ref,
  basis: z.enum(['USER', 'INFERRED']),
}).strict();

export const researchReportAssertionV1Schema = z.discriminatedUnion('kind', [
  verifiedFactSchema,
  informedRecommendationSchema,
  assumptionSchema,
]);
export type ResearchReportAssertionV1 = z.infer<typeof researchReportAssertionV1Schema>;

const textRefSchema = z.object({ text: plainText(), assertionIds: refs.min(1) }).strict();
const reportBlockSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('PARAGRAPH'), text: plainText(), assertionIds: refs.min(1) }).strict(),
  z.object({ kind: z.literal('LIST'), items: z.array(textRefSchema).min(1).max(24) }).strict(),
  z.object({
    kind: z.literal('TABLE'),
    headers: z.array(z.object({ text: plainText(), assertionIds: refs.default([]) }).strict()).min(1).max(8),
    rows: z.array(z.array(textRefSchema).min(1).max(8)).min(1).max(24),
  }).strict(),
]);
export type ResearchReportBlockV1 = z.infer<typeof reportBlockSchema>;

const goalCoverageSchema = z.object({
  goalId: ref,
  criteria: z.array(z.object({
    criterionId: ref,
    state: z.enum(['ANSWERED', 'MISSING']),
    assertionIds: refs,
  }).strict()).max(8),
}).strict();

const reportDocumentShape = z.object({
  version: z.literal(1),
  language: z.enum(['vi', 'en']),
  title: plainText(300),
  summary: plainText(5_000),
  summaryAssertionIds: refs.min(1),
  disposition: z.enum(['REPORT', 'QUICK_SUMMARY']),
  sections: z.array(z.object({
    sectionId: ref,
    title: plainText(300),
    goalIds: goalRefs,
    blocks: z.array(reportBlockSchema).min(1),
  }).strict()).min(1).max(12),
  goalCoverage: z.array(goalCoverageSchema).max(MAX_GOALS).optional(),
  assertions: z.array(researchReportAssertionV1Schema).min(1).max(MAX_ASSERTIONS),
  assumptions: z.array(ref).max(12),
  materialLimitations: z.array(z.object({
    text: plainText(),
    goalIds: goalRefs,
    assertionIds: refs.min(1),
  }).strict()).max(12),
}).strict();

function addIssue(ctx: z.RefinementCtx, path: (string | number)[], message: string): void {
  ctx.addIssue({ code: 'custom', path, message });
}

export const researchReportDocumentV1Schema = reportDocumentShape.superRefine((document, ctx) => {
  if (JSON.stringify(document).length > MAX_SERIALIZED_CHARS) {
    addIssue(ctx, [], 'Serialized report document exceeds 64k characters');
  }

  const assertionIds = document.assertions.map(assertion => assertion.assertionId);
  const assertionIdSet = new Set(assertionIds);
  if (assertionIdSet.size !== assertionIds.length) addIssue(ctx, ['assertions'], 'Assertion IDs must be unique');

  const goalIds = new Set<string>();
  const checkGoals = (ids: string[], path: (string | number)[]) => {
    if (new Set(ids).size !== ids.length) addIssue(ctx, path, 'Goal IDs must be unique');
    for (const [index, id] of ids.entries()) {
      if (goalIds.size >= MAX_GOALS && !goalIds.has(id)) addIssue(ctx, [...path, index], 'Document exceeds eight goals');
      goalIds.add(id);
    }
  };
  for (const [index, section] of document.sections.entries()) checkGoals(section.goalIds, ['sections', index, 'goalIds']);
  for (const [index, assertion] of document.assertions.entries()) checkGoals(assertion.goalIds, ['assertions', index, 'goalIds']);
  for (const [index, coverage] of (document.goalCoverage ?? []).entries()) checkGoals([coverage.goalId], ['goalCoverage', index, 'goalId']);
  for (const limitation of document.materialLimitations) checkGoals(limitation.goalIds, ['materialLimitations']);

  const assertionById = new Map(document.assertions.map(assertion => [assertion.assertionId, assertion]));
  const checkAssertionRefs = (ids: string[], path: (string | number)[], contextGoals?: string[]) => {
    for (const [index, id] of ids.entries()) {
      if (!assertionIdSet.has(id)) addIssue(ctx, [...path, index], `Unknown assertion ID: ${id}`);
      else if (contextGoals && !assertionById.get(id)!.goalIds.some(goalId => contextGoals.includes(goalId))) {
        addIssue(ctx, [...path, index], 'Assertion does not answer a goal in this context');
      }
    }
  };
  checkAssertionRefs(document.summaryAssertionIds, ['summaryAssertionIds']);

  for (const [sectionIndex, section] of document.sections.entries()) {
    if (new Set(section.goalIds).size !== section.goalIds.length) addIssue(ctx, ['sections', sectionIndex, 'goalIds'], 'Goal IDs must be unique');
    for (const [blockIndex, block] of section.blocks.entries()) {
      if (block.kind === 'PARAGRAPH') checkAssertionRefs(block.assertionIds, ['sections', sectionIndex, 'blocks', blockIndex, 'assertionIds'], section.goalIds);
      if (block.kind === 'LIST') {
        block.items.forEach((item, itemIndex) => checkAssertionRefs(item.assertionIds, ['sections', sectionIndex, 'blocks', blockIndex, 'items', itemIndex, 'assertionIds'], section.goalIds));
      }
      if (block.kind === 'TABLE') {
        block.headers.forEach((header, headerIndex) => checkAssertionRefs(header.assertionIds, ['sections', sectionIndex, 'blocks', blockIndex, 'headers', headerIndex, 'assertionIds'], section.goalIds));
        block.rows.forEach((row, rowIndex) => {
          if (row.length !== block.headers.length) addIssue(ctx, ['sections', sectionIndex, 'blocks', blockIndex, 'rows', rowIndex], 'Table rows must match the header count');
          row.forEach((cell, cellIndex) => checkAssertionRefs(cell.assertionIds, ['sections', sectionIndex, 'blocks', blockIndex, 'rows', rowIndex, cellIndex, 'assertionIds'], section.goalIds));
        });
      }
    }
  }
  document.materialLimitations.forEach((limitation, index) => checkAssertionRefs(limitation.assertionIds, ['materialLimitations', index, 'assertionIds'], limitation.goalIds));

  const assumptionAssertions = document.assertions.filter((assertion): assertion is z.infer<typeof assumptionSchema> => assertion.kind === 'ASSUMPTION');
  const assumptionIds = assumptionAssertions.map(assertion => assertion.assumptionId);
  const assumptionIdSet = new Set(assumptionIds);
  if (assumptionIdSet.size !== assumptionIds.length) addIssue(ctx, ['assertions'], 'Assumption IDs must be unique');
  if (new Set(document.assumptions).size !== document.assumptions.length
    || document.assumptions.length !== assumptionIdSet.size
    || document.assumptions.some(id => !assumptionIdSet.has(id))) {
    addIssue(ctx, ['assumptions'], 'Assumption index must match ASSUMPTION assertions');
  }

  const recommendationEdges = new Map<string, string[]>();
  for (const [index, assertion] of document.assertions.entries()) {
    if (assertion.kind !== 'INFORMED_RECOMMENDATION') continue;
    if (assertion.basisType === 'EVIDENCE' && !assertion.basisAssertionIds.some(id => assertionById.get(id)?.kind === 'VERIFIED_FACT')) {
      addIssue(ctx, ['assertions', index, 'basisAssertionIds'], 'Evidence-based recommendations need a VERIFIED_FACT basis');
    }
    assertion.basisAssertionIds.forEach((id, basisIndex) => {
      if (!assertionIdSet.has(id)) addIssue(ctx, ['assertions', index, 'basisAssertionIds', basisIndex], `Unknown assertion ID: ${id}`);
    });
    assertion.assumptionIds.forEach((id, assumptionIndex) => {
      if (!assumptionIdSet.has(id)) addIssue(ctx, ['assertions', index, 'assumptionIds', assumptionIndex], `Unknown assumption ID: ${id}`);
    });
    recommendationEdges.set(assertion.assertionId, assertion.basisAssertionIds);
  }
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const hasCycle = (id: string): boolean => {
    if (visiting.has(id)) return true;
    if (visited.has(id)) return false;
    visiting.add(id);
    for (const dependencyId of recommendationEdges.get(id) ?? []) {
      if (hasCycle(dependencyId)) return true;
    }
    visiting.delete(id);
    visited.add(id);
    return false;
  };
  if ([...recommendationEdges.keys()].some(hasCycle)) addIssue(ctx, ['assertions'], 'Assertion basis references must not contain cycles');

  for (const [coverageIndex, coverage] of (document.goalCoverage ?? []).entries()) {
    if (!goalIds.has(coverage.goalId)) addIssue(ctx, ['goalCoverage', coverageIndex, 'goalId'], `Unknown goal ID: ${coverage.goalId}`);
    const criteriaIds = coverage.criteria.map(criterion => criterion.criterionId);
    if (new Set(criteriaIds).size !== criteriaIds.length) addIssue(ctx, ['goalCoverage', coverageIndex, 'criteria'], 'Criterion IDs must be unique');
    coverage.criteria.forEach((criterion, criterionIndex) => {
      if (criterion.state === 'ANSWERED' && criterion.assertionIds.length === 0) {
        addIssue(ctx, ['goalCoverage', coverageIndex, 'criteria', criterionIndex, 'assertionIds'], 'Answered criteria need assertion references');
      }
      if (criterion.state === 'MISSING' && criterion.assertionIds.length > 0) {
        addIssue(ctx, ['goalCoverage', coverageIndex, 'criteria', criterionIndex, 'assertionIds'], 'Missing criteria cannot have answer references');
      }
      checkAssertionRefs(criterion.assertionIds, ['goalCoverage', coverageIndex, 'criteria', criterionIndex, 'assertionIds'], [coverage.goalId]);
    });
  }
});

export type ResearchReportDocumentV1 = z.infer<typeof researchReportDocumentV1Schema>;

export type ResearchReportHardError = { code: string; path: string; message: string };
export type ResearchReportQualityIssue = {
  goalId?: string;
  criterionId?: string;
  code: string;
  severity: 'GAP';
  repairAction: string;
};
export type ResearchReportDocumentValidation = {
  document?: ResearchReportDocumentV1;
  hardErrors: ResearchReportHardError[];
  qualityIssues: ResearchReportQualityIssue[];
};

function collectCoreCriterionGaps(document: ResearchReportDocumentV1, brief: ResearchBriefV1): ResearchReportQualityIssue[] {
  const coverageByGoal = new Map((document.goalCoverage ?? []).map(coverage => [coverage.goalId, coverage]));
  return brief.goals.flatMap(goal => {
    if (goal.priority !== 'CORE') return [];
    const criteria = coverageByGoal.get(goal.goalId)?.criteria ?? [];
    return goal.answerCriteria.flatMap((_, index) => {
      const criterionId = `${goal.goalId}:criterion-${index + 1}`;
      const criterion = criteria.find(item => item.criterionId === criterionId);
      if (criterion?.state === 'ANSWERED') return [];
      return [{
        goalId: goal.goalId,
        criterionId,
        code: 'CORE_CRITERION_MISSING',
        severity: 'GAP' as const,
        repairAction: 'ADD_ANSWER_OR_MARK_MISSING',
      }];
    });
  });
}

export function validateResearchReportDocument(
  input: unknown,
  evidence: readonly ResearchEvidenceV1[],
  brief: ResearchBriefV1,
): ResearchReportDocumentValidation {
  const parsed = researchReportDocumentV1Schema.safeParse(input);
  const hardErrors: ResearchReportHardError[] = parsed.success
    ? []
    : parsed.error.issues.map(issue => ({
      code: issue.message.includes('cycle') ? 'ASSERTION_BASIS_CYCLE'
        : issue.message.includes('Report text must not') ? 'NON_PLAIN_TEXT'
          : issue.message.includes('Unknown assertion ID') ? 'UNKNOWN_ASSERTION_ID'
            : issue.message.includes('Unknown assumption ID') ? 'UNKNOWN_ASSUMPTION_ID'
              : issue.message.includes('Unknown goal ID') ? 'UNKNOWN_GOAL_ID'
                : 'INVALID_REPORT_DOCUMENT',
      path: issue.path.join('.'),
      message: issue.message,
    }));
  if (!parsed.success) return { hardErrors, qualityIssues: [] };

  const document = parsed.data;
  if (document.language !== brief.language) hardErrors.push({ code: 'REPORT_LANGUAGE_MISMATCH', path: 'language', message: 'Report language must match the accepted research brief' });
  const anchoredEvidenceIds = projectResearchReportEvidenceIds(document);
  const evidenceById = new Map(evidence.map(source => [source.evidenceId, source]));
  if (anchoredEvidenceIds.length > MAX_SOURCES) {
    hardErrors.push({ code: 'TOO_MANY_REPORT_SOURCES', path: 'assertions', message: 'A report may cite at most 24 distinct sources' });
  }

  document.assertions.forEach((assertion, assertionIndex) => {
    if (assertion.kind !== 'VERIFIED_FACT') return;
    assertion.evidenceAnchors.forEach((anchor, anchorIndex) => {
      const path = `assertions.${assertionIndex}.evidenceAnchors.${anchorIndex}`;
      const source = evidenceById.get(anchor.evidenceId);
      if (!source) {
        hardErrors.push({ code: 'UNKNOWN_EVIDENCE_ID', path: `${path}.evidenceId`, message: 'Evidence ID does not exist in the stored evidence set' });
        return;
      }
      if (!source.excerpt) hardErrors.push({ code: 'AUTHORIZED_EXCERPT_MISSING', path: `${path}.quote`, message: 'The stored evidence has no authorized excerpt to anchor this quote' });
      else if (!source.excerpt.includes(anchor.quote)) hardErrors.push({ code: 'QUOTE_NOT_IN_AUTHORIZED_EXCERPT', path: `${path}.quote`, message: 'Quote must appear verbatim in the stored authorized excerpt' });
      if (source.locator !== anchor.locator) hardErrors.push({ code: 'EVIDENCE_LOCATOR_MISMATCH', path: `${path}.locator`, message: 'Locator must match the stored evidence locator' });
      if (source.publishedAtOrVersion && !assertion.scopeOrVersion.includes(source.publishedAtOrVersion)) {
        hardErrors.push({ code: 'SOURCE_VERSION_MISMATCH', path: `assertions.${assertionIndex}.scopeOrVersion`, message: 'Claim scope/version must identify the version recorded by its evidence' });
      }
    });
  });

  const briefGoalIds = new Set(brief.goals.map(goal => goal.goalId));
  for (const [index, id] of document.sections.flatMap(section => section.goalIds).entries()) {
    if (!briefGoalIds.has(id)) hardErrors.push({ code: 'UNKNOWN_GOAL_ID', path: `sections.goalIds.${index}`, message: `Goal ID is not in the brief: ${id}` });
  }
  document.assertions.forEach((assertion, index) => {
    assertion.goalIds.forEach((id, goalIndex) => {
      if (!briefGoalIds.has(id)) hardErrors.push({ code: 'UNKNOWN_GOAL_ID', path: `assertions.${index}.goalIds.${goalIndex}`, message: `Goal ID is not in the brief: ${id}` });
    });
  });
  document.materialLimitations.forEach((limitation, index) => {
    limitation.goalIds.forEach((id, goalIndex) => {
      if (!briefGoalIds.has(id)) hardErrors.push({ code: 'UNKNOWN_GOAL_ID', path: `materialLimitations.${index}.goalIds.${goalIndex}`, message: `Goal ID is not in the brief: ${id}` });
    });
  });
  for (const [coverageIndex, coverage] of (document.goalCoverage ?? []).entries()) {
    const goal = brief.goals.find(item => item.goalId === coverage.goalId);
    if (!goal) {
      hardErrors.push({ code: 'UNKNOWN_GOAL_ID', path: `goalCoverage.${coverageIndex}.goalId`, message: `Goal ID is not in the brief: ${coverage.goalId}` });
      continue;
    }
    const validCriterionIds = new Set(goal.answerCriteria.map((_, index) => `${goal.goalId}:criterion-${index + 1}`));
    coverage.criteria.forEach((criterion, criterionIndex) => {
      if (!validCriterionIds.has(criterion.criterionId)) hardErrors.push({
        code: 'UNKNOWN_CRITERION_ID',
        path: `goalCoverage.${coverageIndex}.criteria.${criterionIndex}.criterionId`,
        message: `Criterion ID is not in the brief: ${criterion.criterionId}`,
      });
    });
  }

  const briefAssumptions = new Map(brief.assumptions.map(assumption => [assumption.id, assumption]));
  document.assertions.forEach((assertion, index) => {
    if (assertion.kind !== 'ASSUMPTION') return;
    const briefAssumption = briefAssumptions.get(assertion.assumptionId);
    if ((assertion.basis === 'USER' && !briefAssumption)
      || briefAssumption && (briefAssumption.basis !== assertion.basis || briefAssumption.text !== assertion.text)) {
      hardErrors.push({ code: 'BRIEF_ASSUMPTION_MISMATCH', path: `assertions.${index}`, message: 'A brief assumption must retain its stated basis and text' });
    }
  });

  return { ...(hardErrors.length ? {} : { document }), hardErrors, qualityIssues: collectCoreCriterionGaps(document, brief) };
}

export function projectResearchReportEvidenceIds(document: ResearchReportDocumentV1): string[] {
  const assertions = new Map(document.assertions.map(assertion => [assertion.assertionId, assertion]));
  const roots = [...document.summaryAssertionIds, ...document.materialLimitations.flatMap(item => item.assertionIds),
    ...document.assertions.filter(assertion => assertion.kind === 'INFORMED_RECOMMENDATION').map(assertion => assertion.assertionId),
    ...document.sections.flatMap(section => section.blocks.flatMap(block => block.kind === 'PARAGRAPH' ? block.assertionIds
      : block.kind === 'LIST' ? block.items.flatMap(item => item.assertionIds)
        : [...block.headers, ...block.rows.flat()].flatMap(cell => cell.assertionIds)))];
  const visited = new Set<string>();
  const evidenceIds = new Set<string>();
  const visit = (id: string) => {
    if (visited.has(id)) return;
    visited.add(id);
    const assertion = assertions.get(id);
    if (assertion?.kind === 'VERIFIED_FACT') assertion.evidenceAnchors.forEach(anchor => evidenceIds.add(anchor.evidenceId));
    if (assertion?.kind === 'INFORMED_RECOMMENDATION') assertion.basisAssertionIds.forEach(visit);
  };
  roots.forEach(visit);
  return [...evidenceIds];
}

export function hydrateResearchReportEvidence(
  document: ResearchReportDocumentV1,
  evidence: readonly ResearchEvidenceV1[],
): { sources: ResearchEvidenceV1[]; missingEvidenceIds: string[] } {
  const evidenceById = new Map(evidence.map(source => [source.evidenceId, source]));
  const evidenceIds = projectResearchReportEvidenceIds(document);
  return {
    sources: evidenceIds.flatMap(id => evidenceById.has(id) ? [evidenceById.get(id)!] : []),
    missingEvidenceIds: evidenceIds.filter(id => !evidenceById.has(id)),
  };
}
