import { createHash } from 'node:crypto';
import { Injectable, Optional } from '@nestjs/common';
import { serviceBodyHash } from '@lms/nestjs-common';
import { recordAiTaskTerminal } from '../observability/ai-runtime-metrics.service.js';
import {
  RESEARCH_BOUNDS,
  RESEARCH_GRAPH_BOUNDS,
  RESEARCH_GRAPH_V2_BOUNDS,
  RESEARCH_QUALITY_BOUNDS_V5,
  RESEARCH_QUALITY_BOUNDS_V6,
  RESEARCH_QUALITY_BOUNDS_V7,
  researchEvidenceV1Schema,
  researchExecutionJournalV1Schema,
  researchExecutionJournalV2Schema,
  researchPlanV1Schema,
  researchPlanV2Schema,
  researchQualityPlanV2Schema,
  researchLegacyPlanV2Schema,
  researchDecisionV1Schema,
  researchResultV1Schema,
  researchStepArtifactV2Schema,
  researchQualityStepResultV1Schema,
  researchReportReviewV1Schema,
  validateResearchReportDocument,
  hydrateResearchReportEvidence,
  type ResearchReportDocumentV1,
  type ResearchBriefV1,
  type ProjectConstraintsV1,
  type ResearchCandidateRef,
  type ResearchToolActionV1,
  type ResearchEvidenceV1,
  type ResearchExecutionJournalAny,
  type ResearchExecutionJournalV1,
  type ResearchExecutionJournalV2,
  type ResearchPinnedStepIntent,
  type ResearchPlanV1,
  type ResearchPlanV2,
  type ResearchQualityStateV1,
  type ResearchLiteAcceptedBriefV1,
  type ResearchGoalContextPacketV1,
  type ResearchResultV1,
  type ResearchStepArtifactV2,
  type ResearchStepIntentV2,
  type ResearchStepPhaseV2,
  type ResearchStepRecordV2,
} from '@lms/types';
import { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import {
  resolveResearchExecutionBounds,
  compactResearchQualityJournalForPersistence,
  getResearchFinalizationSuffixReserve,
  ResearchQualityJournalSizeError,
} from './research-execution-bounds.js';
import {
  assessResearchGoalCoverage,
  finalizeResearchTextReport,
  finalizeResearchStructuredReport,
  finalizeResearchLiteReport,
  finalizeCriterionEvidenceV2Report,
  buildCriterionEvidenceV2VerifierPacket,
  isResearchCriterionEvidenceV2ConfigValid,
  mapMarkdownProse,
  sanitizeResearchProseLinks,
  selectResearchContextForGoals,
  splitQualityTextSections,
  textWithoutMarkdownCode,
  isNarrowDirectQuoteEligible,
} from './research-quality.js';
import { hashCriterionEvidencePacket } from './criterion-evidence-verifier.js';
import { classifyResearchPublicationIntegrity } from './research-finalization-integrity.js';
import { AI_POLICY } from '../agent-core/policies/ai-policy.js';
import { classifyInferenceFallback } from '../infrastructure/llm/inference-fallback.js';
import {
  normalizeResearchSynthesisProviderOutput,
  getResearchPlanRepairFeedback,
  researchPlanValidationFailure,
  selectRelevantEvidenceForQuestions,
  selectBalancedEvidenceForQuestions,
} from '../infrastructure/llm/provider-registry.js';
import { AiCapabilityError, AiCapabilityService } from '../capabilities/ai-capability.service.js';
import { enqueueBackgroundJobV3 } from '../learning-operator/jobs/background-job-outbox.js';
import { APPROVED_PUBLISHERS, APPROVED_PUBLISHER_SCOPE_V2, getApprovedPublishersForFamilies, isResearchEvidenceProviderExportable,
  matchApprovedPublisherUrl, PUBLISHER_INDEX_POLICY_VERSION, PUBLISHER_INDEX_POLICY_VERSION_V2 } from './publisher-manifest.js';
import { collectCatalogResearchEvidence } from './research-catalog-reader.js';
import { discoverGitHubEvidence, githubRepositoryQueryHint } from './research-github.js';
import {
  collectResearchEvidence,
  inferVersionConstraint,
  partitionResearchSeeds,
  searchPublisherIndex,
  selectBalancedCandidatesForQuestions,
  tokenizeResearchTerms,
  tokenizeResearchTermsV2,
  type ResearchCandidateRef as ExternalSearchCandidate,
} from './research-source-reader.js';
import { ResearchGraphService, normalizeActionFingerprint, type ResearchGraphStateValue } from './research-graph.js';
import { resolveResearchStudyCase, type ResolvedResearchStudyBinding } from '../qualification/research-study-grant.js';
import { filterVibiResearchEvidence, filterVibiResearchArtifacts, loadVibiResearchTaskAuthorization } from '../qualification/vibi-research-authorization.js';
import { studyCaptureAllowsSnapshots, studyCaptureAllowsSources, writeResearchStudyTerminalRecord } from '../qualification/research-study-capture.js';
import {
  RESEARCH_ACTIVE_STATUSES,
  ResearchTaskService,
  deriveResearchCapabilityRequestId,
  deriveResearchCapabilityRequestIdV2,
  type ResearchLease,
} from './research-task.service.js';
import { validateResearchResult, validateResearchStepArtifactV2 } from './research-validator.js';

function joinQualityTextSections(prefix: string, sections: Map<string, string>, goalIds: readonly string[]): string {
  return [prefix.trim(), ...goalIds.flatMap(goalId => sections.has(goalId) ? [sections.get(goalId)!] : [])].filter(Boolean).join('\n\n');
}

function researchTextSummary(text: string): string {
  const summary = text.split(/\r?\n/u).map(line => line.trim()).filter(line => line && !line.startsWith('#'))
    .slice(0, 8).join(' ').replace(/\s+/gu, ' ').trim();
  return (summary || text.trim()).slice(0, 5_000);
}

export type ResearchRunDisposition =
  | 'COMPLETED'
  | 'FENCED'
  | 'EXPIRED'
  | 'UNCERTAIN'
  | {
      kind: 'WAIT_CAPACITY';
      retryAt: Date;
      dimension: string;
      stepId: string;
      usageJournal: ResearchExecutionJournalV2;
    };

class ResearchQualityJournalOverflowDisposition extends Error {
  constructor(readonly disposition: ResearchRunDisposition) {
    super('RESEARCH_QUALITY_JOURNAL_OVERFLOW_TERMINAL');
    this.name = 'ResearchQualityJournalOverflowDisposition';
  }
}

class ResearchLeaseLostError extends Error {}

export type ResearchRunnerDeps = {
  searchIndex?: typeof searchPublisherIndex;
  collectExternal?: typeof collectResearchEvidence;
  collectCatalog?: typeof collectCatalogResearchEvidence;
  discoverGitHub?: typeof discoverGitHubEvidence;
  graphService?: ResearchGraphService;
  allowResearchTextBackup?: boolean;
  resolveProviderPin?: (step: { stepId: string; phase: ResearchStepPhaseV2 }) => 'gemini' | 'groq' | 'deepseek' | 'vibi' | undefined;
};

type PinnedPhaseIntent = {
  requestId: string;
  resourceRevision: number;
  asOf: string;
  effectiveDeadlineAt: string;
  inputHash: string;
  sourcePolicyVersion: string;
};

function readJournalRecord(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...(raw as Record<string, unknown>) } : {};
}

function readPinnedPhaseIntent(journal: Record<string, unknown>, phaseKey: string): PinnedPhaseIntent | undefined {
  const intents = journal.phaseIntents;
  if (!intents || typeof intents !== 'object' || Array.isArray(intents)) return undefined;
  const entry = (intents as Record<string, unknown>)[phaseKey];
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return undefined;
  const row = entry as Record<string, unknown>;
  if (
    typeof row.requestId === 'string' &&
    typeof row.resourceRevision === 'number' &&
    typeof row.asOf === 'string' &&
    typeof row.effectiveDeadlineAt === 'string' &&
    typeof row.inputHash === 'string' &&
    typeof row.sourcePolicyVersion === 'string'
  ) {
    return row as unknown as PinnedPhaseIntent;
  }
  return undefined;
}

function withRejectedSeedLimitation(
  result: ResearchResultV1,
  seeds: readonly string[],
  language: 'vi' | 'en',
  publisherKeys?: readonly string[],
): ResearchResultV1 {
  const { rejectedSeedCount, rejectedSeedIndexes } = partitionResearchSeeds(seeds, publisherKeys);
  if (rejectedSeedCount <= 0) return result;
  const note = language === 'vi'
    ? `${rejectedSeedCount} URL tham khảo (số ${rejectedSeedIndexes.map((index) => index + 1).join(', ')}) nằm ngoài phạm vi nguồn được phép nên đã bị bỏ qua; các nguồn phù hợp khác vẫn được tìm kiếm.`
    : `${rejectedSeedCount} reference URL(s) (#${rejectedSeedIndexes.map((index) => index + 1).join(', ')}) were outside the permitted source scope and were skipped; other relevant sources were still considered.`;
  if (result.limitations.includes(note)) return result;
  return {
    ...result,
    limitations: [...result.limitations.slice(0, 7), note],
  };
}

export function inferPublisherFamiliesFromGoal(
  goal: string,
  seeds: readonly string[],
  researchMode?: string,
  constraints?: ProjectConstraintsV1,
): string[] {
  const constraintParts = constraints
    ? [
        constraints.appType,
        constraints.teamSize,
        constraints.skillLevel,
        constraints.timeline,
        constraints.budget,
        constraints.scaleOrCompliance,
        ...(constraints.customFields?.flatMap((f) => [f.label, f.value]) ?? []),
      ].filter((v): v is string => Boolean(v))
    : [];
  const combined = `${goal} ${seeds.join(' ')} ${constraintParts.join(' ')}`.toLowerCase();
  const families: string[] = [];
  if (/postgres|pg[\s._-]?\d+|logical replication|standby|wal_level|psql|json_table/iu.test(combined)) {
    families.push('postgresql-docs');
  } else if (/\bsql\b(?!ite)/iu.test(combined)) {
    families.push('postgresql-docs');
  }
  if (/w3c|wcag|aria|focus appearance|focus not obscured|accessibility|a11y|pwa|offline|web standard/iu.test(combined)) {
    families.push('w3c-standards');
  }
  if (/node\.?js|express|nestjs|event loop|typescript runtime/iu.test(combined)) {
    families.push('nodejs-docs');
  } else if (
    /\b(?:backend|api server)\b/iu.test(combined) &&
    !/python|fastapi|django|flask|go(?:lang)?|rust|java|spring|kotlin|swift|flutter|sqlite|worker|edge/iu.test(combined)
  ) {
    families.push('nodejs-docs');
  }
  if (/react|next\.?js|frontend|spa|ssr|hook|server component/iu.test(combined) && !/fastapi|flutter|swiftui/iu.test(combined)) {
    families.push('react-docs');
  }
  if (/owasp|security|auth|rbac|xss|csrf|ssrf|sqli|jwt|oauth|session|cookie|password|bảo mật|xác thực/iu.test(combined)) {
    families.push('owasp-cheatsheets');
  }
  if (/rfc\d*|oauth|http semantics|rest api|problem details|status code|stateless|jwt|edge|worker|cloudflare|sqlite/iu.test(combined)) {
    families.push('ietf-rfc');
  }
  for (const [pattern, publisher] of [[/sqlite/iu, 'sqlite-docs'], [/fastapi/iu, 'fastapi-docs'], [/python/iu, 'python-docs'], [/kubernetes|k8s/iu, 'kubernetes-docs'], [/docker|container/iu, 'docker-docs'], [/mdn|javascript|css|html|browser/iu, 'mdn-docs'], [/next\.?js/iu, 'nextjs-docs'], [/nestjs/iu, 'nestjs-docs']] as const) {
    if (pattern.test(combined)) families.unshift(publisher);
  }
  if (families.length > 0) return [...new Set(families)];
  if (researchMode === 'APP_BLUEPRINT' || researchMode === 'PROJECT_TO_SKILL') {
    return ['owasp-cheatsheets', 'ietf-rfc', 'postgresql-docs'];
  }
  return APPROVED_PUBLISHERS.map((p) => p.publisherKey);
}

/** Projects the consented supervisor brief into server-owned search objectives. */
const publisherLabelStopWords = new Set(['official', 'documentation', 'docs', 'technical', 'reports', 'report', 'guidelines', 'guideline',
  'cheat', 'sheet', 'sheets', 'series', 'standard', 'standards', 'the', 'and', 'markdown', 'apache']);
const genericPublisherKeyWords = new Set(['docs', 'documentation', 'official', 'site', 'standards', 'standard', 'rfc', 'cheatsheets', 'cheatsheet']);

function normalizedResearchTerms(text: string): string[] {
  return text.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/đ/gu, 'd')
    .replace(/[^\p{Letter}\p{Number}]+/gu, ' ').trim().split(/\s+/u).filter(Boolean);
}

function approvedPublisherIdentityTermSets(publisher: typeof APPROVED_PUBLISHERS[number]): string[][] {
  const keyTerms = publisher.publisherKey.split('-').filter(term => !genericPublisherKeyWords.has(term));
  const labelTerms = normalizedResearchTerms(publisher.label).filter(term => !publisherLabelStopWords.has(term));
  return [keyTerms, labelTerms].filter(terms => terms.length > 0);
}

function researchTextMatchesPublisher(text: string, publisher: typeof APPROVED_PUBLISHERS[number]): boolean {
  const tokens = new Set(normalizedResearchTerms(text));
  return approvedPublisherIdentityTermSets(publisher).some(terms => terms.every(term => tokens.has(term)));
}

function findPublisherMentionIndex(text: string, publisher: typeof APPROVED_PUBLISHERS[number]): number {
  const textTerms = normalizedResearchTerms(text);
  const indexes = approvedPublisherIdentityTermSets(publisher).flatMap((terms) => {
    if (!terms.length) return [];
    for (let index = 0; index <= textTerms.length - terms.length; index += 1) {
      if (terms.every((term, offset) => textTerms[index + offset] === term)) return [index];
    }
    return [];
  });
  return indexes.length ? Math.min(...indexes) : Number.MAX_SAFE_INTEGER;
}

function buildResearchLiteQueryText(targetName: string, question: string, goal: string): string {
  const cleanTarget = targetName.replace(/\s+/gu, ' ').trim();
  const cleanQuestion = question.replace(/\s+/gu, ' ').trim();
  const cleanGoal = goal.replace(/\s+/gu, ' ').trim();
  const base = cleanQuestion.toLowerCase().includes(cleanTarget.toLowerCase())
    ? cleanQuestion
    : `${cleanTarget} ${cleanQuestion}`;
  if (base.length <= 160) {
    if (base.length >= 120 || cleanGoal.length <= base.length) return base;
    const goalTail = cleanGoal.slice(-(160 - base.length - 1)).trim();
    const combined = `${base} ${goalTail}`.replace(/\s+/gu, ' ').trim();
    return combined.slice(0, 160);
  }
  const budget = Math.max(40, 159 - cleanTarget.length);
  const headLen = Math.floor(budget * 0.45);
  const tailLen = Math.max(20, budget - headLen - 1);
  const head = cleanQuestion.slice(0, headLen).replace(/\s+\S*$/u, '').trim();
  const tail = cleanQuestion.slice(-tailLen).replace(/^\S*\s+/u, '').trim();
  const prefix = head.toLowerCase().includes(cleanTarget.toLowerCase()) ? head : `${cleanTarget} ${head}`;
  return `${prefix} ${tail}`.replace(/\s+/gu, ' ').trim().slice(0, 160);
}

export function buildResearchLitePlan(
  accepted: ResearchLiteAcceptedBriefV1,
  allowedPublisherKeys: readonly string[],
): ResearchPlanV2 {
  const focusQuestions = accepted.focusQuestions.length
    ? accepted.focusQuestions
    : accepted.goal.length > 500
      ? [accepted.goal.slice(0, 500), accepted.goal.slice(-480).trim()].filter(Boolean)
      : [accepted.goal];
  const goalIds = focusQuestions.map((_, index) => `advisor-focus-${index + 1}`);
  const briefText = `${accepted.goal} ${focusQuestions.join(' ')}`;
  const textTokens = new Set(normalizedResearchTerms(briefText));
  const publisherGroups = new Map<string, { name: string; publisherKeys: string[] }>();
  for (const publisher of APPROVED_PUBLISHERS) {
    if (!allowedPublisherKeys.includes(publisher.publisherKey)) continue;
    if (!approvedPublisherIdentityTermSets(publisher).some(terms => terms.every(term => textTokens.has(term)))) continue;
    const groupId = publisher.replacesDiscoveryFor ?? publisher.publisherKey;
    const name = publisher.label.replace(/\s+(?:official\s+)?documentation.*$/iu, '').replace(/\s+\([^)]*\)/gu, '').trim();
    const group = publisherGroups.get(groupId) ?? { name, publisherKeys: [] };
    group.publisherKeys.push(publisher.publisherKey);
    publisherGroups.set(groupId, group);
  }
  const publishersForText = (text: string) => APPROVED_PUBLISHERS.filter(publisher => {
    if (!allowedPublisherKeys.includes(publisher.publisherKey)) return false;
    return researchTextMatchesPublisher(text, publisher);
  });
  const comparisonPattern = /\b(?:compare|comparison|contrast|versus|vs\.?)\b/iu;
  const comparisonTexts = [accepted.goal, ...focusQuestions].filter(text =>
    comparisonPattern.test(text) || /(?:so sanh|doi chieu)/u.test(normalizedResearchTerms(text).join(' ')));
  const comparisonIntent = comparisonTexts.length > 0;
  const groupForComparisonPart = (part: string) => {
    const groups = new Map<string, { name: string; publisherKeys: string[] }>();
    for (const publisher of publishersForText(part.trim())) {
      const groupId = publisher.replacesDiscoveryFor ?? publisher.publisherKey;
      const group = publisherGroups.get(groupId);
      if (group) groups.set(groupId, group);
    }
    return [...groups.values()];
  };
  let validComparisonGroups: { name: string; publisherKeys: string[] }[] = [];
  for (const text of comparisonTexts) {
    const parts = normalizedResearchTerms(text).join(' ').split(/\s+(?:vs\.?|versus|with|against|and|&|voi|va)\s+/u);
    for (let index = 0; index < parts.length - 1; index++) {
      const left = groupForComparisonPart(parts[index]!);
      const rightText = parts[index + 1]!.split(/\s+(?:for|in|on|when|while|cho|trong|khi|ve|building|build)\b|[,.?!;]/iu)[0]!.trim();
      const right = groupForComparisonPart(rightText);
      if (left.length === 1 && right.length === 1 && left[0] !== right[0]) {
        validComparisonGroups = [left[0]!, right[0]!];
        break;
      }
    }
    if (validComparisonGroups.length) break;
  }
  const directGroups = [...publisherGroups.values()].sort((left, right) => {
    const leftPublisher = APPROVED_PUBLISHERS.find((publisher) => left.publisherKeys.includes(publisher.publisherKey));
    const rightPublisher = APPROVED_PUBLISHERS.find((publisher) => right.publisherKeys.includes(publisher.publisherKey));
    return (leftPublisher ? findPublisherMentionIndex(briefText, leftPublisher) : Number.MAX_SAFE_INTEGER)
      - (rightPublisher ? findPublisherMentionIndex(briefText, rightPublisher) : Number.MAX_SAFE_INTEGER);
  });
  const selectedGroups = validComparisonGroups.length === 2 ? validComparisonGroups : directGroups.slice(0, 1);
  const targetGroups = selectedGroups.map((group, index) => ({
    targetId: `advisor-target-${index + 1}`, name: group.name, publishers: group.publisherKeys,
  }));
  const resolvedTargets = targetGroups.length ? targetGroups : [{ targetId: 'advisor-topic', name: accepted.goal.slice(0, 160), publishers: [] as string[] }];
  const fallbackFamilies = allowedPublisherKeys.slice(0, 8);
  const goals = focusQuestions.map((question, index) => ({
    goalId: goalIds[index]!, question: question.slice(0, 500), priority: 'CORE' as const,
    answerCriteria: [question.slice(0, 400)], evidenceNeeds: [question.slice(0, 400)], deliverableIds: ['advisor-report'],
  }));
  const queryPlan = focusQuestions.flatMap((question, index) => resolvedTargets.map(target => ({ question, index, target })))
    .slice(0, RESEARCH_QUALITY_BOUNDS_V6.maxQueries).map(({ question, index, target }) => {
    const query = buildResearchLiteQueryText(target.name, question, accepted.goal);
    const queryFamilies = target.publishers.length ? target.publishers : fallbackFamilies;
    return {
      queryId: `advisor-query-${index + 1}-${target.targetId}`, goalIds: [goalIds[index]!], targetId: target.targetId, query,
      publisherFamilies: queryFamilies.slice(0, 8),
      purpose: /compare|versus|\bvs\b|so sánh|đối chiếu/iu.test(question) ? 'tradeoff' as const : 'capability' as const,
    };
  });
  const publishers = [...new Set(queryPlan.flatMap((query) => query.publisherFamilies))].slice(0, 8);
  const requestedText = `${accepted.goal} ${focusQuestions.join(' ')}`;
  return researchQualityPlanV2Schema.parse({
    version: 2,
    researchMode: 'TECH_DECISION',
    outputProfile: {
      includeArchitectureBlueprint: /architecture|kiến trúc/iu.test(requestedText),
      includeComparisonMatrix: /compare|versus|\bvs\b|so sánh|đối chiếu/iu.test(requestedText),
      includeSkillLinks: false,
    },
    brief: {
      version: 1, objective: accepted.goal, audience: 'Learner making a technology decision', language: accepted.language,
      scope: [accepted.goal, ...accepted.constraints.map((constraint) => constraint.text)].join('\n'),
      targets: resolvedTargets.map(({ targetId, name }) => ({ targetId, name })),
      exclusions: [],
      assumptions: accepted.constraints.flatMap((constraint, index) => constraint.basis === 'ADVISOR_ASSUMPTION'
        ? [{ id: `advisor-assumption-${index + 1}`, text: constraint.text, basis: 'INFERRED' as const }] : []),
      deliverables: [{ deliverableId: 'advisor-report', title: 'Technology advisory report' }],
      goals, queryPlan,
    },
    subQuestions: goals.map((goal) => ({ questionId: goal.goalId, question: goal.question.slice(0, 400), desiredEvidenceKind: 'COMPARISON' })),
    queries: queryPlan.map((query) => query.query),
    publisherFamilies: publishers.length ? publishers : fallbackFamilies,
    initialActions: [], clarificationNeeded: false,
  });
}

export function isResearchLiteEvidenceForTarget(
  evidence: ResearchEvidenceV1,
  target: NonNullable<ResearchBriefV1['targets']>[number],
  allowedPublisherKeys: readonly string[],
): boolean {
  const targetTerms = new Set(normalizedResearchTerms(target.name));
  if (!targetTerms.size) return false;
  const directPublisherKeys = APPROVED_PUBLISHERS.filter(publisher => {
    if (!allowedPublisherKeys.includes(publisher.publisherKey)) return false;
    return approvedPublisherIdentityTermSets(publisher).some(terms => terms.every(term => targetTerms.has(term)));
  });
  if (directPublisherKeys.length) {
    return directPublisherKeys.some(publisher => publisher.publisherKey === evidence.publisherKey
      || publisher.replacesDiscoveryFor === evidence.publisherKey
      || evidence.publisherKey === publisher.replacesDiscoveryFor);
  }
  const targetLower = target.name.toLowerCase();
  const evidencePublisher = APPROVED_PUBLISHERS.find((publisher) =>
    allowedPublisherKeys.includes(publisher.publisherKey) && publisher.publisherKey === evidence.publisherKey);
  if (evidencePublisher?.topicHints?.some((hint) => {
    const lowerHint = hint.toLowerCase();
    return lowerHint.includes(' ') ? targetLower.includes(lowerHint) : targetTerms.has(lowerHint);
  })) {
    return true;
  }
  const sourceTerms = new Set(normalizedResearchTerms(`${evidence.title} ${evidence.excerpt ?? ''}`));
  const genericTerms = new Set(['about', 'after', 'against', 'among', 'and', 'approach', 'are', 'based', 'build', 'building',
    'compare', 'comparison', 'consider', 'deep', 'different', 'does', 'explain', 'for', 'from', 'how', 'implementation',
    'in', 'into', 'is', 'it', 'make', 'new', 'online', 'platform', 'research', 'should', 'system', 'technology', 'the',
    'their', 'these', 'this', 'through', 'to', 'use', 'using', 'versus', 'what', 'when', 'which', 'with', 'within',
    'xây', 'dựng', 'nền', 'tảng', 'học', 'trực', 'tuyến', 'so', 'sánh', 'nghiên', 'cứu', 'phân', 'tích', 'khuyến', 'nghị']);
  const meaningful = [...targetTerms].filter(term => term.length > 2 && !genericTerms.has(term));
  if (!meaningful.length) return false;
  const matches = meaningful.filter((term) => sourceTerms.has(term)).length;
  return matches >= Math.min(2, meaningful.length) && matches / meaningful.length >= 0.5;
}

export function shouldUseAdaptivePlan(
  accepted: ResearchLiteAcceptedBriefV1,
  fastPlan: ResearchPlanV2,
  input: { additionalContext?: string; versionConstraint?: string; constraints?: ProjectConstraintsV1 },
  allowedPublisherKeys: readonly string[],
): boolean {
  const targets = fastPlan.brief?.targets ?? [];
  const allTargetsDirectMatched = targets.length > 0 && targets.every((target) => {
    const targetTerms = new Set(normalizedResearchTerms(target.name));
    return APPROVED_PUBLISHERS.some((publisher) =>
      allowedPublisherKeys.includes(publisher.publisherKey)
      && approvedPublisherIdentityTermSets(publisher).some((terms) => terms.every((term) => targetTerms.has(term))),
    );
  });
  if (!allTargetsDirectMatched) return true;
  if (accepted.goal.length > 180 || accepted.focusQuestions.length > 1) return true;
  if (input.additionalContext || input.versionConstraint || input.constraints) return true;
  if (/(?:architecture|kiến trúc|blueprint|fallback|dự phòng|spill|nas\b|nfs\b|overflow|clipping|trade-?off|so sánh|compare|versus|\bvs\.?\b|chọn|nên dùng)/iu.test(accepted.goal)) {
    return true;
  }
  return false;
}

export function alignAdaptivePlanToAcceptedBrief(
  rawPlan: ResearchPlanV2,
  accepted: ResearchLiteAcceptedBriefV1,
): ResearchPlanV2 {
  const expectedQuestions = accepted.focusQuestions.length ? accepted.focusQuestions : [accepted.goal];
  const goals = expectedQuestions.map((question, index) => ({
    goalId: `advisor-focus-${index + 1}`,
    question: question.slice(0, 500),
    priority: 'CORE' as const,
    answerCriteria: [question.slice(0, 400)],
    evidenceNeeds: [question.slice(0, 400)],
    deliverableIds: ['advisor-report'],
  }));
  const rawBrief = rawPlan.brief;
  const targets = (rawBrief?.targets?.length
    ? rawBrief.targets
    : [{ targetId: 'advisor-target-1', name: accepted.goal.slice(0, 160) }]).slice(0, 2);
  const rawQueryPlan = rawBrief?.queryPlan ?? [];
  const maxQueries = RESEARCH_QUALITY_BOUNDS_V7.maxQueries;
  const queryPlan: ResearchBriefV1['queryPlan'] = [];
  const pushQuery = (goalIndex: number, targetIndex: number, queryIndex: number) => {
    const goal = goals[goalIndex]!;
    const target = targets[targetIndex]!;
    const forTarget = rawQueryPlan.filter((item) => item.targetId === target.targetId);
    const source = forTarget[queryIndex % Math.max(1, forTarget.length)] ?? rawQueryPlan[0];
    if (!source) return;
    queryPlan.push({
      queryId: `advisor-query-${queryPlan.length + 1}-${target.targetId}`,
      goalIds: [goal.goalId],
      targetId: target.targetId,
      query: source.query.slice(0, 160),
      publisherFamilies: source.publisherFamilies,
      purpose: source.purpose,
    });
  };
  if (goals.length * targets.length <= maxQueries) {
    for (let g = 0; g < goals.length; g += 1) {
      for (let t = 0; t < targets.length; t += 1) {
        pushQuery(g, t, g);
      }
    }
    if (queryPlan.length < maxQueries) {
      for (let t = 0; t < targets.length && queryPlan.length < maxQueries; t += 1) {
        const target = targets[t]!;
        const extraQueries = rawQueryPlan.filter((item) => item.targetId === target.targetId);
        for (let q = goals.length; q < extraQueries.length && queryPlan.length < maxQueries; q += 1) {
          pushQuery(0, t, q);
        }
      }
    }
  } else {
    for (let i = 0; i < maxQueries; i += 1) {
      pushQuery(i % goals.length, i % targets.length, Math.floor(i / targets.length));
    }
  }
  return researchQualityPlanV2Schema.parse({
    ...rawPlan,
    brief: {
      ...(rawBrief ?? {
        version: 1,
        objective: accepted.goal,
        audience: accepted.language === 'vi' ? 'Người học đưa ra quyết định kỹ thuật' : 'Learner making a technology decision',
        language: accepted.language,
        scope: accepted.goal,
        exclusions: [],
        assumptions: [],
        deliverables: [{ deliverableId: 'advisor-report', title: 'Technology advisory report' }],
      }),
      objective: accepted.goal,
      language: accepted.language,
      scope: [accepted.goal, ...accepted.constraints.map((c) => c.text)].join('\n'),
      targets,
      assumptions: [
        ...(rawBrief?.assumptions ?? []),
        ...accepted.constraints.flatMap((constraint, index) => constraint.basis === 'ADVISOR_ASSUMPTION'
          ? [{ id: `advisor-assumption-${index + 1}`, text: constraint.text, basis: 'INFERRED' as const }] : []),
      ].slice(0, 8),
      goals,
      queryPlan: queryPlan.length ? queryPlan : rawQueryPlan.slice(0, maxQueries),
    },
    subQuestions: goals.map((goal) => ({
      questionId: goal.goalId,
      question: goal.question.slice(0, 400),
      desiredEvidenceKind: 'COMPARISON' as const,
    })),
    queries: (queryPlan.length ? queryPlan : rawQueryPlan.slice(0, maxQueries)).map((item) => item.query),
  });
}

@Injectable()
export class ResearchRunnerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly capabilityService: AiCapabilityService,
    @Optional() private readonly researchTasks?: ResearchTaskService,
    @Optional() private readonly researchGraph?: ResearchGraphService,
  ) {}

  async runClaimed(
    lease: ResearchLease,
    signal: AbortSignal,
    deps: ResearchRunnerDeps = {},
  ): Promise<ResearchRunDisposition> {
    const searchIndexFn = deps.searchIndex ?? searchPublisherIndex;
    const collectExternalFn = deps.collectExternal ?? collectResearchEvidence;
    const collectCatalogFn = deps.collectCatalog ?? collectCatalogResearchEvidence;
    const effectiveMode = lease.input.researchMode ?? 'GENERAL_RESEARCH';
    const traceId = `research-${lease.taskId.slice(0, 8)}-${lease.workflowEpoch}`;

    const stillOwned = async (): Promise<boolean> => {
      if (signal.aborted) return false;
      const row = await this.prisma.researchTask.findUnique({
        where: { id: lease.taskId },
        select: { status: true, workflowEpoch: true, leaseToken: true, deadlineAt: true },
      });
      if (!row) return false;
      if (row.workflowEpoch !== lease.workflowEpoch || row.leaseToken !== lease.leaseToken) return false;
      if (row.status === 'CANCELLED' || row.status === 'EXPIRED' || row.status === 'FAILED') return false;
      return row.deadlineAt.getTime() > Date.now();
    };

    const isExpired = (): boolean => Date.now() >= lease.deadlineAt.getTime();

    if (!(await stillOwned())) {
      return isExpired() ? 'EXPIRED' : 'FENCED';
    }

    // 1. PLAN stage (45s cap)
    let plan: ResearchPlanV1 | null = null;
    const existingRow = await this.prisma.researchTask.findUnique({
      where: { id: lease.taskId },
      select: { plan: true, evidence: true, handoffStatus: true, writerGeneration: true, usageJournal: true, revision: true },
    });
    let journal = readJournalRecord(existingRow?.usageJournal);

    if (journal.version === 2 && journal.engine === 'LANGGRAPH_V2') {
      const parsedV2 = researchExecutionJournalV2Schema.safeParse(existingRow?.usageJournal);
      if (!parsedV2.success) {
        return 'UNCERTAIN';
      }
      try {
        return await this.runGraphV2(
          lease,
          signal,
          parsedV2.data,
          existingRow?.revision ?? lease.revision,
          deps,
          stillOwned,
          isExpired,
          traceId,
        );
      } catch (error) {
        if (error instanceof ResearchQualityJournalOverflowDisposition) return error.disposition;
        if (error instanceof ResearchLeaseLostError) return isExpired() ? 'EXPIRED' : 'FENCED';
        throw error;
      }
    }

    if (journal.engine !== undefined && journal.engine !== 'FIXED_V1' && journal.engine !== 'LANGGRAPH_V1') {
      return 'UNCERTAIN';
    }
    if (journal.engine === 'LANGGRAPH_V1') {
      const graphSvc = deps.graphService ?? this.researchGraph;
      if (!graphSvc) {
        throw new Error('RESEARCH_GRAPH_SERVICE_UNAVAILABLE');
      }
      return this.runLangGraphClaimed(lease, signal, existingRow?.usageJournal, deps, graphSvc, stillOwned, isExpired, traceId);
    }

    const parsedExistingPlan = researchPlanV1Schema.safeParse(existingRow?.plan);
    if (parsedExistingPlan.success) {
      plan = parsedExistingPlan.data;
    } else {
      const planInput = {
        goal: lease.input.goal,
        language: lease.input.language,
        ...(lease.input.researchMode ? { researchMode: lease.input.researchMode } : {}),
        ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
        ...(lease.input.asOf ? { asOf: lease.input.asOf } : {}),
        ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
        allowedPublishers: APPROVED_PUBLISHERS.map((p) => p.publisherKey),
      };

      const pinnedPlanIntent = await this.ensurePinnedIntent(
        lease,
        journal,
        'PLAN',
        'PRIMARY',
        planInput,
        RESEARCH_BOUNDS.planTimeoutMs,
      );
      journal = pinnedPlanIntent.journal;

      const planCall = await this.invokeResearchModel(
        lease,
        'PLAN',
        'research.plan.v1',
        planInput,
        1_200,
        pinnedPlanIntent.intent,
        traceId,
        signal,
      );

      if (planCall.kind === 'UNCERTAIN') {
        return 'UNCERTAIN';
      }
      if (planCall.kind === 'SETTLED' && researchPlanV1Schema.safeParse(planCall.payload.plan).success) {
        plan = researchPlanV1Schema.parse(planCall.payload.plan);
      } else {
        // Safe deterministic fallback plan when model planning is unavailable or malformed.
        const inferredFamilies = inferPublisherFamiliesFromGoal(
          lease.input.goal,
          lease.input.seeds,
          effectiveMode,
          lease.input.constraints,
        );
        plan = {
          version: 1,
          researchMode: effectiveMode,
          subQuestions: [
            {
              questionId: 'q1',
              question: lease.input.goal.slice(0, 350),
              desiredEvidenceKind: effectiveMode === 'PROJECT_TO_SKILL' ? 'CATALOG_PUBLIC' : 'MANUAL',
            },
          ],
          queries: [lease.input.goal.slice(0, 120)],
          publisherFamilies: inferredFamilies,
          clarificationNeeded: false,
        };
      }

      if (!(await stillOwned())) return isExpired() ? 'EXPIRED' : 'FENCED';
      await this.prisma.researchTask.updateMany({
        where: { id: lease.taskId, workflowEpoch: lease.workflowEpoch, leaseToken: lease.leaseToken },
        data: {
          plan: plan as unknown as Prisma.InputJsonValue,
          status: 'COLLECTING',
          phase: 'COLLECTING',
        },
      });
    }

    if (plan.clarificationNeeded && plan.clarificationPrompt) {
      const clarifyResult: ResearchResultV1 = {
        version: 1,
        status: 'PARTIAL',
        summary: plan.clarificationPrompt,
        findings: [],
        sources: [],
        conflicts: [],
        limitations: ['Cần làm rõ mục tiêu hoặc phiên bản trước khi thu thập nguồn.'],
        nextCheck: plan.clarificationPrompt,
        asOf: new Date().toISOString(),
      };
      return this.commitTerminal(lease, 'PARTIAL', 'CLARIFICATION_NEEDED', clarifyResult, [], traceId);
    }

    if (!(await stillOwned())) return isExpired() ? 'EXPIRED' : 'FENCED';

    // 2. SEARCH / READ stage (bounded by RESEARCH_BOUNDS: 8 index GET + 8 source GET, max 2 concurrent)
    let evidence: ResearchEvidenceV1[] = [];
    const existingEvidence = Array.isArray(existingRow?.evidence)
      ? existingRow.evidence
          .map((item) => researchEvidenceV1Schema.safeParse(item))
          .filter((res) => res.success)
          .map((res) => res.data)
      : [];

    if (existingEvidence.length > 0) {
      evidence = existingEvidence;
    } else {
      const collectSignal = AbortSignal.any([
        signal,
        AbortSignal.timeout(Math.max(5_000, lease.deadlineAt.getTime() - Date.now() - 15_000)),
      ]);
      const shouldCollectCatalog =
        effectiveMode === 'APP_BLUEPRINT' ||
        effectiveMode === 'PROJECT_TO_SKILL' ||
        plan.subQuestions.some((q) => q.desiredEvidenceKind === 'CATALOG_PUBLIC');

      const candidates = await searchIndexFn(
        plan,
        {
          policyVersion: PUBLISHER_INDEX_POLICY_VERSION,
          maxIndexGets: RESEARCH_BOUNDS.maxIndexGets,
          ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
          seeds: lease.input.seeds,
        },
        collectSignal,
      );

      const queryTokens = [
        ...new Set([
          ...plan.queries.flatMap(tokenizeResearchTerms),
          ...plan.subQuestions.flatMap((q) => tokenizeResearchTerms(q.question)),
          ...tokenizeResearchTerms(lease.input.goal),
          ...(lease.input.versionConstraint ? tokenizeResearchTerms(lease.input.versionConstraint) : []),
        ]),
      ];

      const [collected, catalogEvidence] = await Promise.all([
        collectExternalFn(
          candidates.slice(0, RESEARCH_BOUNDS.maxSourceGets * 3),
          {
            policyVersion: PUBLISHER_INDEX_POLICY_VERSION,
            maxWireBytes: 512 * 1024,
            maxDecodedBytes: 2 * 1024 * 1024,
            maxChars: 24_000,
            maxSourceGets: RESEARCH_BOUNDS.maxSourceGets,
            queryTokens,
            ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
          },
          collectSignal,
        ),
        shouldCollectCatalog
          ? collectCatalogFn(plan, lease.input.goal, collectSignal)
          : Promise.resolve([]),
      ]);

      const maxExternalSlots = catalogEvidence.length > 0
        ? Math.max(4, RESEARCH_BOUNDS.maxSources - Math.min(2, catalogEvidence.length))
        : RESEARCH_BOUNDS.maxSources;
      evidence = [
        ...collected.evidence.slice(0, maxExternalSlots),
        ...catalogEvidence,
      ].slice(0, RESEARCH_BOUNDS.maxSources);

      if (!(await stillOwned())) return isExpired() ? 'EXPIRED' : 'FENCED';
      await this.prisma.researchTask.updateMany({
        where: { id: lease.taskId, workflowEpoch: lease.workflowEpoch, leaseToken: lease.leaseToken },
        data: {
          evidence: evidence as unknown as Prisma.InputJsonValue,
          status: 'VERIFYING',
          phase: 'VERIFYING',
        },
      });
    }

    if (!(await stillOwned())) return isExpired() ? 'EXPIRED' : 'FENCED';

    // 3. VERIFY stage
    evidence = evidence.filter(item => isResearchEvidenceProviderExportable(item));

    if (evidence.length === 0) {
      const insufficient: ResearchResultV1 = {
        version: 1,
        status: 'INSUFFICIENT_EVIDENCE',
        summary:
          lease.input.language === 'vi'
            ? 'Chưa tìm thấy nguồn công khai được phê duyệt đủ bằng chứng cho yêu cầu này.'
            : 'No approved public sources yielded sufficient verified evidence for this research goal.',
        findings: [],
        sources: [],
        conflicts: [],
        limitations: [
          'Các nguồn công khai trong danh sách được phép không có kết quả khớp hoặc không thể truy cập trong giới hạn.',
        ],
        nextCheck: 'Thử thu hẹp mục tiêu hoặc cung cấp tối đa 5 URL công khai thuộc danh sách nguồn được phép.',
        asOf: new Date().toISOString(),
      };
      return this.commitTerminal(lease, 'PARTIAL', 'INSUFFICIENT_EVIDENCE', insufficient, evidence, traceId);
    }

    await this.prisma.researchTask.updateMany({
      where: { id: lease.taskId, workflowEpoch: lease.workflowEpoch, leaseToken: lease.leaseToken },
      data: { status: 'SYNTHESIZING', phase: 'SYNTHESIZING' },
    });

    if (!(await stillOwned())) return isExpired() ? 'EXPIRED' : 'FENCED';

    // 4. SYNTHESIZE stage (60s cap) — reuse pinned intent (asOf + resourceRevision) across reclaim
    const synthKey = `SYNTH:${lease.workflowEpoch}`;
    const existingSynthIntent = readPinnedPhaseIntent(journal, synthKey);
    const asOf = existingSynthIntent?.asOf ?? new Date().toISOString();
    const synthEvidence = evidence.length > 8
      ? selectRelevantEvidenceForQuestions(evidence, plan.subQuestions, 8)
      : evidence;
    const synthInput = {
      goal: lease.input.goal,
      language: lease.input.language,
      ...(lease.input.researchMode ? { researchMode: lease.input.researchMode } : {}),
      ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
      asOf,
      subQuestions: plan.subQuestions,
      evidencePacket: synthEvidence,
    };

    const pinnedSynthIntent = await this.ensurePinnedIntent(
      lease,
      journal,
      'SYNTH',
      'PRIMARY',
      synthInput,
      RESEARCH_BOUNDS.synthTimeoutMs,
      asOf,
    );
    journal = pinnedSynthIntent.journal;

    const synthCall = await this.invokeResearchModel(
      lease,
      'SYNTH',
      'research.synthesize.v1',
      synthInput,
      Math.min(4_500, RESEARCH_BOUNDS.maxOutputTokens),
      pinnedSynthIntent.intent,
      traceId,
      signal,
    );

    if (!(await stillOwned())) return isExpired() ? 'EXPIRED' : 'FENCED';

    if (synthCall.kind === 'UNCERTAIN') {
      return 'UNCERTAIN';
    }

    if (synthCall.kind === 'SETTLED' && synthCall.payload.result) {
      const validation = validateResearchResult(synthCall.payload.result, evidence, {
        allowedQuestionIds: plan.subQuestions.map((q) => q.questionId),
        ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
        researchMode: effectiveMode,
      });
      if (validation.valid && validation.normalizedResult) {
        const finalStatus = validation.normalizedResult.status === 'COMPLETE' ? 'COMPLETED' : 'PARTIAL';
        const reason =
          validation.normalizedResult.status === 'INSUFFICIENT_EVIDENCE'
            ? 'INSUFFICIENT_EVIDENCE'
            : undefined;
        return this.commitTerminal(
          lease,
          finalStatus,
          reason,
          validation.normalizedResult,
          evidence,
          traceId,
        );
      }
      console.warn(JSON.stringify({
        event: 'ai.research_runner.synth_validation_failed',
        taskRef: lease.taskId.slice(0, 8),
        workflowEpoch: lease.workflowEpoch,
        errorCount: validation.errors.length,
      }));
    }

    // Safe deterministic PARTIAL fallback preserving verified sources if synthesis failed/malformed.
    const partialFallback: ResearchResultV1 = {
      version: 1,
      status: 'PARTIAL',
      summary:
        lease.input.language === 'vi'
          ? `Đã thu thập ${evidence.length} nguồn công khai đã xác minh, nhưng bước tổng hợp tự động chưa hoàn tất. Bạn có thể mở trực tiếp các nguồn trích dẫn bên dưới.`
          : `Collected ${evidence.length} verified public sources, but automated synthesis did not complete. Review the cited sources directly below.`,
      findings: [],
      sources: evidence.map((ev) => ({
        evidenceId: ev.evidenceId,
        publisherKey: ev.publisherKey,
        title: ev.title,
        ...(ev.normalizedUrl ? { url: ev.normalizedUrl } : {}),
        ...(ev.entityId ? { entityId: ev.entityId } : {}),
        retrievedAt: ev.retrievedAt,
        ...(ev.publishedAtOrVersion ? { publishedAtOrVersion: ev.publishedAtOrVersion } : {}),
        rightsRef: ev.rightsRef,
      })),
      conflicts: [],
      limitations: [
        'Tổng hợp tự động gặp giới hạn hoặc không qua bước kiểm chứng schema; chỉ hiển thị danh sách nguồn đã kiểm tra.',
      ],
      asOf,
    };

    return this.commitTerminal(lease, 'PARTIAL', 'SYNTHESIS_FALLBACK', partialFallback, evidence, traceId);
  }

  private async ensurePinnedIntent(
    lease: ResearchLease,
    journal: Record<string, unknown>,
    phase: 'PLAN' | 'SYNTH',
    providerKind: 'PRIMARY' | 'BACKUP',
    input: Record<string, unknown>,
    stageTimeoutMs: number,
    explicitAsOf?: string,
  ): Promise<{ intent: PinnedPhaseIntent; journal: Record<string, unknown> }> {
    const phaseKey = `${phase}:${lease.workflowEpoch}`;
    const existing = readPinnedPhaseIntent(journal, phaseKey);
    if (existing) {
      return { intent: existing, journal };
    }
    const intent: PinnedPhaseIntent = {
      requestId: deriveResearchCapabilityRequestId(lease.taskId, phase, lease.workflowEpoch, providerKind),
      resourceRevision: lease.revision,
      asOf: explicitAsOf ?? new Date().toISOString(),
      effectiveDeadlineAt: new Date(
        Math.min(lease.deadlineAt.getTime(), Date.now() + stageTimeoutMs),
      ).toISOString(),
      inputHash: serviceBodyHash(input),
      sourcePolicyVersion: lease.sourcePolicyVersion,
    };
    const prevIntents =
      journal.phaseIntents && typeof journal.phaseIntents === 'object' && !Array.isArray(journal.phaseIntents)
        ? (journal.phaseIntents as Record<string, unknown>)
        : {};
    const nextJournal: Record<string, unknown> = {
      ...journal,
      phaseIntents: {
        ...prevIntents,
        [phaseKey]: intent,
      },
    };
    await this.prisma.researchTask.updateMany({
      where: {
        id: lease.taskId,
        workflowEpoch: lease.workflowEpoch,
        leaseToken: lease.leaseToken,
      },
      data: {
        usageJournal: nextJournal as unknown as Prisma.InputJsonValue,
      },
    });
    return { intent, journal: nextJournal };
  }

  private async invokeResearchModel(
    lease: ResearchLease,
    phase: 'PLAN' | 'SYNTH',
    inputSchema: 'research.plan.v1' | 'research.synthesize.v1',
    input: Record<string, unknown>,
    maxOutputTokens: number,
    intent: PinnedPhaseIntent,
    traceId: string,
    signal: AbortSignal,
  ): Promise<
    | { kind: 'SETTLED'; payload: Record<string, unknown> }
    | { kind: 'UNCERTAIN'; status: 'RUNNING' | 'UNKNOWN' }
    | { kind: 'FAILED' }
  > {
    const basePayload = {
      purpose: 'research-text' as const,
      resource: { kind: 'RESEARCH_TASK' as const, id: lease.taskId, revision: intent.resourceRevision },
      provenance: {
        source: 'SYSTEM' as const,
        actorId: lease.ownerId,
        taskId: lease.taskId,
        ...(lease.conversationId ? { conversationId: lease.conversationId } : {}),
        traceId,
      },
      inputHash: serviceBodyHash(input),
      inputSchema,
      dataPolicy: 'GENERAL' as const,
      consent: lease.input.consent,
      ...(lease.input.backupConsent ? { backupConsent: lease.input.backupConsent } : {}),
      input,
      options: { maxOutputTokens },
      deadlineAt: intent.effectiveDeadlineAt,
    };
    const fence = {
      taskId: lease.taskId,
      workflowEpoch: lease.workflowEpoch,
      leaseToken: lease.leaseToken,
    };

    try {
      const view = await this.capabilityService.submitCapability(
        'ai-service',
        { requestId: intent.requestId, ...basePayload },
        ['ai:research:use'],
        signal,
        fence,
      );
      if (view.status === 'SETTLED' && view.result) {
        return { kind: 'SETTLED', payload: view.result as Record<string, unknown> };
      }
      if (view.status === 'RUNNING' || view.status === 'UNKNOWN') {
        return { kind: 'UNCERTAIN', status: view.status };
      }
      return { kind: 'FAILED' };
    } catch (error) {
      console.warn(JSON.stringify({
        event: 'ai.research_runner.primary_call_failed',
        taskRef: lease.taskId.slice(0, 8),
        phase,
        workflowEpoch: lease.workflowEpoch,
        errorCode: error instanceof AiCapabilityError ? error.code : undefined,
      }));
      if (!(error instanceof AiCapabilityError)) {
        const projection = await this.capabilityService.getUsageProjection?.('ai-service', intent.requestId).catch(() => undefined);
        if (!projection || projection.dispatchCertainty !== 'NOT_SENT') {
          return { kind: 'UNCERTAIN', status: 'UNKNOWN' };
        }
      }
      return { kind: 'FAILED' };
    }
  }

  private enrichResearchResultMetadata(
    result: ResearchResultV1,
    lease: ResearchLease,
    journal?: Pick<ResearchExecutionJournalV1, 'evidenceRefs' | 'adaptationUsed'> | null,
  ): ResearchResultV1 {
    const customConstraints = lease.input?.constraints?.customFields;
    const sources = Array.isArray(result.sources) ? result.sources : [];
    const publishersQueried = [
      ...new Set([
        ...(journal?.evidenceRefs?.map((ev) => ev.publisherKey) ?? []),
        ...sources.map((src) => src.publisherKey),
      ]),
    ].slice(0, 12);
    const adaptiveFollowUpUsed = Boolean(journal?.adaptationUsed);
    const sourceCount = sources.length;
    const language = lease.input?.language ?? 'vi';
    const approach =
      language === 'vi'
        ? adaptiveFollowUpUsed
          ? `Nghiên cứu thích ứng qua ${publishersQueried.length} nhóm nguồn chính thức với ${sourceCount} bằng chứng đã xác minh và lượt tra cứu bổ sung.`
          : `Nghiên cứu từ ${publishersQueried.length} nhóm nguồn chính thức với ${sourceCount} bằng chứng đã xác minh.`
        : adaptiveFollowUpUsed
          ? `Adaptive research across ${publishersQueried.length} official publisher families with ${sourceCount} verified sources and follow-up lookup.`
          : `Structured research across ${publishersQueried.length} official publisher families with ${sourceCount} verified sources.`;

    return {
      ...result,
      reportMeta: {
        ...result.reportMeta,
        researchMode: result.reportMeta?.researchMode ?? lease.input?.researchMode ?? 'GENERAL_RESEARCH',
        provenanceMode: result.reportMeta?.finalizationVersion !== undefined
          ? result.reportMeta.provenanceMode
          : sourceCount === 0 ? 'MODEL_ONLY_ADVISORY' : result.status === 'COMPLETE' ? 'EVIDENCE_BACKED' : 'PARTIAL_EVIDENCE',
        generatedAt: result.asOf,
        ...(customConstraints && customConstraints.length > 0
          ? { customConstraintsApplied: customConstraints }
          : {}),
      },
      methodologySummary: {
        approach: approach.slice(0, 400),
        publishersQueried,
        sourceCount,
        adaptiveFollowUpUsed,
      },
    };
  }

  private async commitTerminal(
    lease: ResearchLease,
    status: 'COMPLETED' | 'PARTIAL',
    reason: string | undefined,
    result: ResearchResultV1,
    evidence: ResearchEvidenceV1[],
    traceId: string,
    journal?: Pick<ResearchExecutionJournalV1, 'evidenceRefs' | 'adaptationUsed'> | ResearchExecutionJournalV2 | null,
    studyBinding?: ResolvedResearchStudyBinding,
    inferenceWorkflowEpoch?: number,
  ): Promise<'COMPLETED' | 'FENCED' | 'EXPIRED'> {
    const withSeedLimitation = withRejectedSeedLimitation(
      result,
      lease.input?.seeds ?? [],
      lease.input?.language ?? 'vi',
      lease.sourcePolicyVersion === PUBLISHER_INDEX_POLICY_VERSION_V2 ? APPROVED_PUBLISHER_SCOPE_V2 : undefined,
    );
    const committedResult = this.enrichResearchResultMetadata(withSeedLimitation, lease, journal);
    const resultHash = serviceBodyHash(committedResult);
    if (classifyResearchPublicationIntegrity({
      taskStatus: status,
      taskReason: reason,
      result: committedResult,
      resultHash,
      journal,
    }) === 'INVALID') {
      const failureJournal = journal && 'version' in journal ? journal as ResearchExecutionJournalAny : undefined;
      const failed = await this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', evidence, failureJournal);
      if (studyBinding && failed === 'COMPLETED') {
        await this.recordStudyTerminal(lease, studyBinding, inferenceWorkflowEpoch, 'FAILED', 'RESEARCH_OUTPUT_INVALID');
      }
      return failed;
    }

    const outcome = await this.prisma.$transaction(async (tx) => {
      if (typeof tx.$queryRaw === 'function') {
        await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = ${'ai'} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM research_tasks WHERE id = ${lease.taskId} FOR UPDATE`;
      }
      const [authority, current] = await Promise.all([
        tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { state: true, generation: true } }),
        tx.researchTask.findUnique({
          where: { id: lease.taskId },
          select: {
            status: true,
            workflowEpoch: true,
            leaseToken: true,
            leaseUntil: true,
            revision: true,
            handoffStatus: true,
            conversationId: true,
            parentRequestId: true,
            writerGeneration: true,
            profileVersion: true,
            deadlineAt: true,
            deliveryUntil: true,
            workingExpiresAt: true,
          },
        }),
      ]);
      const now = new Date();
      if (
        !authority ||
        authority.state !== 'ACTIVE' ||
        authority.generation !== lease.writerGeneration ||
        !current ||
        current.workflowEpoch !== lease.workflowEpoch ||
        current.leaseToken !== lease.leaseToken ||
        current.writerGeneration !== lease.writerGeneration ||
        !current.leaseUntil ||
        current.leaseUntil.getTime() <= now.getTime() ||
        !RESEARCH_ACTIVE_STATUSES.includes(current.status as (typeof RESEARCH_ACTIVE_STATUSES)[number])
      ) {
        return { disposition: 'FENCED' as const, enqueuedJoin: false };
      }
      if (current.deadlineAt.getTime() <= now.getTime()) {
        return { disposition: 'EXPIRED' as const, enqueuedJoin: false };
      }

      const nextRevision = current.revision + 1;
      const effectiveDeliveryUntil =
        current.deliveryUntil ?? current.workingExpiresAt ?? new Date(now.getTime() + 24 * 60 * 60 * 1000);
      const updated = await tx.researchTask.updateMany({
        where: {
          id: lease.taskId,
          writerGeneration: lease.writerGeneration,
          workflowEpoch: lease.workflowEpoch,
          leaseToken: lease.leaseToken,
          leaseUntil: { gt: now },
          deadlineAt: { gt: now },
          revision: current.revision,
          status: { in: [...RESEARCH_ACTIVE_STATUSES] },
        },
        data: {
          status,
          phase: 'TERMINAL',
          ...(reason ? { reason } : {}),
          evidence: evidence as unknown as Prisma.InputJsonValue,
          result: committedResult as unknown as Prisma.InputJsonValue,
          resultHash,
          ...(current.deliveryUntil ? {} : { deliveryUntil: effectiveDeliveryUntil }),
          revision: nextRevision,
          leaseUntil: null,
          workerSlot: null,
          ...(journal && 'version' in journal && journal.version === 2
            ? { usageJournal: journal as unknown as Prisma.InputJsonValue }
            : {}),
        },
      });
      if (updated.count !== 1) return { disposition: 'FENCED' as const, enqueuedJoin: false };

      let enqueuedJoin = false;
      if (current.conversationId && current.parentRequestId && current.handoffStatus === 'PENDING') {
        await enqueueBackgroundJobV3(tx, {
          kind: 'JOIN_RESEARCH',
          targetId: lease.taskId,
          targetRevision: nextRevision,
          writerGeneration: current.writerGeneration,
          workflowEpoch: lease.workflowEpoch,
          profileVersion: current.profileVersion,
          expiresAt: new Date(Math.max(now.getTime() + 60_000, effectiveDeliveryUntil.getTime())).toISOString(),
          traceId,
          causationId: lease.requestId,
        });
        enqueuedJoin = true;
      }
      return { disposition: 'COMPLETED' as const, enqueuedJoin };
    });

    if (outcome.enqueuedJoin) {
      this.researchTasks?.notifyJobEnqueued();
    }
    if (studyBinding && outcome.disposition === 'COMPLETED') {
      await this.recordStudyTerminal(lease, studyBinding, inferenceWorkflowEpoch, status, reason, committedResult);
    }
    if (outcome.disposition === 'COMPLETED' && status === 'COMPLETED') {
      recordAiTaskTerminal('completed');
    }
    return outcome.disposition;
  }

  private async recordStudyTerminal(
    lease: ResearchLease,
    binding: ResolvedResearchStudyBinding,
    inferenceWorkflowEpoch: number | undefined,
    status: 'COMPLETED' | 'PARTIAL' | 'FAILED',
    reason?: string,
    result?: ResearchResultV1,
  ): Promise<void> {
    const safeReport = result ? researchResultV1Schema.safeParse(result) : undefined;
    await writeResearchStudyTerminalRecord({
      version: 1,
      caseId: binding.studyCase.caseId,
      runId: lease.taskId,
      requestId: lease.requestId,
      taskWorkflowEpoch: lease.workflowEpoch,
      inferenceWorkflowEpoch,
      grantHash: binding.grantHash,
      captureExpiresAt: binding.grant.definition.capture.expiresAt,
      terminalStatus: status,
      terminalReason: reason,
      ...(safeReport?.success ? {
        normalizedFinalHash: serviceBodyHash(result),
        ...(studyCaptureAllowsSources(binding.grant.definition.capture.sources, safeReport.data.sources)
          && safeReport.data.sources.every(source => !binding.grant.definition.capture.snapshots
            || binding.grant.definition.capture.snapshots.some(snapshot => snapshot.normalizedUrl === source.url))
          ? { normalizedFinal: result } : {}),
      } : {}),
      publicResultHasNoStudyFields: !result || safeReport?.success === true,
      recordedAt: new Date().toISOString(),
    }).catch(() => undefined);
  }

  private async commitTerminalFailed(
    lease: ResearchLease,
    reason: 'PROVIDER_TEMPORARILY_UNAVAILABLE' | 'PROVIDER_QUOTA_EXHAUSTED' | 'RESEARCH_OUTPUT_INVALID' | 'JOURNAL_SIZE',
    evidence: ResearchEvidenceV1[],
    journal?: ResearchExecutionJournalAny,
  ): Promise<'COMPLETED' | 'FENCED' | 'EXPIRED'> {
    return this.prisma.$transaction(async (tx) => {
      if (typeof tx.$queryRaw === 'function') {
        await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = ${'ai'} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM research_tasks WHERE id = ${lease.taskId} FOR UPDATE`;
      }
      const [authority, current] = await Promise.all([
        tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { state: true, generation: true } }),
        tx.researchTask.findUnique({
          where: { id: lease.taskId },
          select: {
            status: true,
            workflowEpoch: true,
            leaseToken: true,
            leaseUntil: true,
            revision: true,
            handoffStatus: true,
            writerGeneration: true,
            deadlineAt: true,
          },
        }),
      ]);
      const now = new Date();
      if (
        !authority ||
        authority.state !== 'ACTIVE' ||
        authority.generation !== lease.writerGeneration ||
        !current ||
        current.workflowEpoch !== lease.workflowEpoch ||
        current.leaseToken !== lease.leaseToken ||
        current.writerGeneration !== lease.writerGeneration ||
        !current.leaseUntil ||
        current.leaseUntil.getTime() <= now.getTime() ||
        !RESEARCH_ACTIVE_STATUSES.includes(current.status as (typeof RESEARCH_ACTIVE_STATUSES)[number])
      ) {
        return 'FENCED' as const;
      }
      if (current.deadlineAt.getTime() <= now.getTime()) {
        return 'EXPIRED' as const;
      }

      const nextRevision = current.revision + 1;
      const updated = await tx.researchTask.updateMany({
        where: {
          id: lease.taskId,
          writerGeneration: lease.writerGeneration,
          workflowEpoch: lease.workflowEpoch,
          leaseToken: lease.leaseToken,
          leaseUntil: { gt: now },
          deadlineAt: { gt: now },
          revision: current.revision,
          status: { in: [...RESEARCH_ACTIVE_STATUSES] },
        },
        data: {
          status: 'FAILED',
          phase: 'TERMINAL',
          reason,
          evidence: evidence as unknown as Prisma.InputJsonValue,
          result: Prisma.DbNull,
          resultHash: null,
          revision: nextRevision,
          workflowEpoch: { increment: 1 },
          leaseUntil: null,
          workerSlot: null,
          handoffStatus: current.handoffStatus === 'PENDING' ? 'REJECTED' : current.handoffStatus,
          ...(journal ? { usageJournal: journal as unknown as Prisma.InputJsonValue } : {}),
        },
      });
      if (updated.count !== 1) return 'FENCED' as const;
      return 'COMPLETED' as const;
    }).then((disposition) => {
      if (disposition === 'COMPLETED') recordAiTaskTerminal('failed');
      return disposition;
    });
  }

  private async runLangGraphClaimed(
    lease: ResearchLease,
    signal: AbortSignal,
    rawJournal: unknown,
    deps: ResearchRunnerDeps,
    graphSvc: ResearchGraphService,
    stillOwned: () => Promise<boolean>,
    isExpired: () => boolean,
    traceId: string,
  ): Promise<'COMPLETED' | 'FENCED' | 'EXPIRED' | 'UNCERTAIN'> {
    const searchIndexFn = deps.searchIndex ?? searchPublisherIndex;
    const collectExternalFn = deps.collectExternal ?? collectResearchEvidence;
    const collectCatalogFn = deps.collectCatalog ?? collectCatalogResearchEvidence;
    const effectiveMode = lease.input.researchMode ?? 'GENERAL_RESEARCH';
    const studyBinding = resolveResearchStudyCase(
      {
        ownerId: lease.ownerId,
        conversationId: lease.conversationId ?? null,
        requestId: lease.requestId,
        input: lease.input,
        sourcePolicyVersion: lease.sourcePolicyVersion,
      },
      { researchMode: effectiveMode },
    );
    const requestedAsOf = Date.parse(lease.input.asOf ?? '');
    const pinnedAsOf = studyBinding?.studyCase.asOf
      ?? (Number.isFinite(requestedAsOf) ? new Date(requestedAsOf).toISOString() : undefined);

    const parsedJournal = researchExecutionJournalV1Schema.safeParse(rawJournal);
    if (!parsedJournal.success || parsedJournal.data.taskWorkflowEpoch !== lease.workflowEpoch
      || parsedJournal.data.boundsVersion !== RESEARCH_GRAPH_BOUNDS.boundsVersion) {
      return 'UNCERTAIN';
    }
    let currentJournal = parsedJournal.data;
    const priorStudyGrant = currentJournal.researchStudyGrantHash;
    if (priorStudyGrant && priorStudyGrant !== studyBinding?.grantHash) return 'UNCERTAIN';
    if (studyBinding && !priorStudyGrant && (currentJournal.cursor !== 'PLAN'
      || currentJournal.plan || currentJournal.readDebits.length || Object.keys(currentJournal.stepIntents).length)) return 'UNCERTAIN';

    const usedIndexGets = currentJournal.readDebits.reduce((sum, d) => sum + d.indexGetsUsed, 0);
    const usedSourceGets = currentJournal.readDebits.reduce((sum, d) => sum + d.sourceGetsUsed, 0);
    const usedCatalogCalls = currentJournal.readDebits.reduce((sum, d) => sum + d.catalogCallsUsed, 0);
    const initialBudget = {
      remainingPhysicalCalls: currentJournal.budget?.remainingPhysicalCalls ?? RESEARCH_GRAPH_BOUNDS.maxPhysicalCalls,
      remainingModelTurns: currentJournal.budget?.remainingModelTurns ?? RESEARCH_GRAPH_BOUNDS.maxModelTurnsPerEpoch,
      remainingIndexGets: Math.min(
        currentJournal.budget?.remainingIndexGets ?? RESEARCH_GRAPH_BOUNDS.maxIndexGets,
        Math.max(0, RESEARCH_GRAPH_BOUNDS.maxIndexGets - usedIndexGets),
      ),
      remainingSourceGets: Math.min(
        currentJournal.budget?.remainingSourceGets ?? RESEARCH_GRAPH_BOUNDS.maxSourceGets,
        Math.max(0, RESEARCH_GRAPH_BOUNDS.maxSourceGets - usedSourceGets),
      ),
      remainingCatalogCalls: Math.min(
        currentJournal.budget?.remainingCatalogCalls ?? RESEARCH_GRAPH_BOUNDS.maxCatalogCalls,
        Math.max(0, RESEARCH_GRAPH_BOUNDS.maxCatalogCalls - usedCatalogCalls),
      ),
      remainingInputTokens: currentJournal.budget?.remainingInputTokens ?? RESEARCH_GRAPH_BOUNDS.maxInputTokens,
      remainingOutputTokens: currentJournal.budget?.remainingOutputTokens ?? RESEARCH_GRAPH_BOUNDS.maxOutputTokens,
    };

    const cursorToTaskPhase = (cursor: string): 'PLANNING' | 'COLLECTING' | 'VERIFYING' | 'SYNTHESIZING' => {
      if (cursor === 'PLAN') return 'PLANNING';
      if (cursor === 'OBSERVE' || cursor === 'DECIDE') return 'VERIFYING';
      if (cursor === 'SYNTHESIZE' || cursor === 'VALIDATE' || cursor === 'TERMINAL') return 'SYNTHESIZING';
      return 'COLLECTING';
    };

    const persistJournal = async (next: ResearchExecutionJournalV1): Promise<boolean> => {
      const mappedPhase = cursorToTaskPhase(next.cursor);
      const res = await this.prisma.researchTask.updateMany({
        where: {
          id: lease.taskId,
          workflowEpoch: lease.workflowEpoch,
          writerGeneration: lease.writerGeneration,
          leaseToken: lease.leaseToken,
          leaseUntil: { gt: new Date() },
          deadlineAt: { gt: new Date() },
          status: { in: [...RESEARCH_ACTIVE_STATUSES] },
        },
        data: {
          usageJournal: next as unknown as Prisma.InputJsonValue,
          ...(next.plan ? { plan: next.plan as unknown as Prisma.InputJsonValue } : {}),
          ...(next.evidenceRefs.length > 0 ? { evidence: next.evidenceRefs as unknown as Prisma.InputJsonValue } : {}),
          status: mappedPhase,
          phase: mappedPhase,
        },
      });
      if (res.count === 1) {
        currentJournal = next;
        return true;
      }
      return false;
    };

    const persistJournalOrThrow = async (next: ResearchExecutionJournalV1): Promise<void> => {
      const ok = await persistJournal(next);
      if (!ok) {
        throw new ResearchLeaseLostError();
      }
    };

    if (studyBinding && !priorStudyGrant && !(await persistJournal({
      ...currentJournal, researchStudyGrantHash: studyBinding.grantHash,
    }))) return isExpired() ? 'EXPIRED' : 'FENCED';

    const ensureStepIntent = async (
      phase: 'PLAN' | 'DECIDE' | 'SYNTH',
      stepOrdinal: number,
      providerKind: 'PRIMARY' | 'BACKUP',
      inferenceEpoch: number,
      input: Record<string, unknown>,
      stageTimeoutMs: number,
      explicitAsOf?: string,
      fallbackAttempt = 0,
    ): Promise<ResearchPinnedStepIntent> => {
      const intentKey = `${phase}:${lease.workflowEpoch}:${inferenceEpoch}:${stepOrdinal}:${providerKind}${fallbackAttempt > 0 ? `:fallback:${fallbackAttempt}` : ''}`;
      const existing = currentJournal.stepIntents[intentKey];
      if (existing) {
        return existing;
      }
      const intent: ResearchPinnedStepIntent = {
        requestId: deriveResearchCapabilityRequestIdV2(
          lease.taskId,
          phase,
          lease.workflowEpoch,
          inferenceEpoch,
          stepOrdinal,
          providerKind,
          fallbackAttempt,
        ),
        phase,
        providerKind,
        taskWorkflowEpoch: lease.workflowEpoch,
        inferenceWorkflowEpoch: inferenceEpoch,
        stepOrdinal,
        resourceRevision: lease.revision,
        asOf: explicitAsOf ?? pinnedAsOf ?? new Date().toISOString(),
        effectiveDeadlineAt: new Date(Math.min(lease.deadlineAt.getTime(), Date.now() + stageTimeoutMs)).toISOString(),
        inputHash: serviceBodyHash(input),
        sourcePolicyVersion: lease.sourcePolicyVersion,
      };
      await persistJournalOrThrow({
        ...currentJournal,
        stepIntents: {
          ...currentJournal.stepIntents,
          [intentKey]: intent,
        },
      });
      return intent;
    };

    const isDefinitiveProviderFailure = (failure?: {
      category?: string;
      providerStatus?: number;
    }): boolean => {
      if (!failure) return false;
      if (
        failure.category === 'TRANSIENT_SERVER_ERROR' &&
        failure.providerStatus !== undefined &&
        failure.providerStatus >= 500 &&
        failure.providerStatus < 600
      ) {
        return true;
      }
      return [
        'RATE_LIMIT_EXCEEDED',
        'DAILY_QUOTA_EXCEEDED',
        'PROVIDER_HOLD',
        'PROVIDER_UNAVAILABLE',
        'TRANSPORT_FAILURE',
      ].includes(failure.category ?? '');
    };

    const isQuotaReason = (reason?: string, category?: string, status?: number): boolean =>
      reason === 'QUOTA_EXCEEDED' ||
      reason === 'PROVIDER_QUOTA' ||
      category === 'RATE_LIMIT_EXCEEDED' ||
      category === 'DAILY_QUOTA_EXCEEDED' ||
      status === 429;

    const invokeGraphModel = async (
      phase: 'PLAN' | 'DECIDE' | 'SYNTH',
      stepOrdinal: number,
      inputSchema: 'research.plan.v2' | 'research.next-action.v1' | 'research.synthesize.v1',
      input: Record<string, unknown>,
      maxOutputTokens: number,
      stageTimeoutMs: number,
      explicitAsOf?: string,
    ): Promise<{
      ok: boolean;
      payload?: Record<string, unknown>;
      callsUsed: number;
      inputTokens: number;
      outputTokens: number;
      inferenceWorkflowEpoch?: number;
      uncertain?: boolean;
      reason?: string;
    }> => {
      const invokeWithProvider = async (
        providerKind: 'PRIMARY' | 'BACKUP',
        inferenceEpoch: number,
        overrideMaxOutputTokens?: number,
        fallbackAttempt = 0,
      ) => {
        const effectiveMaxOutputTokens =
          overrideMaxOutputTokens ??
          (providerKind === 'BACKUP'
            ? phase === 'PLAN'
              ? Math.min(1_000, maxOutputTokens)
              : phase === 'DECIDE'
                ? Math.min(300, maxOutputTokens)
                : Math.min(3_000, currentJournal.budget?.remainingOutputTokens ?? 3_000, maxOutputTokens)
            : maxOutputTokens);
        const intent = await ensureStepIntent(phase, stepOrdinal, providerKind, inferenceEpoch, input, stageTimeoutMs, explicitAsOf, fallbackAttempt);
        const rawReq = {
          requestId: intent.requestId,
          purpose: 'research-text' as const,
          resource: { kind: 'RESEARCH_TASK' as const, id: lease.taskId, revision: intent.resourceRevision },
          provenance: {
            source: 'SYSTEM' as const,
            actorId: lease.ownerId,
            taskId: lease.taskId,
            ...(lease.conversationId ? { conversationId: lease.conversationId } : {}),
            traceId,
          },
          inputHash: intent.inputHash,
          inputSchema,
          dataPolicy: 'GENERAL' as const,
          consent:
            providerKind === 'BACKUP' && lease.input.backupConsent
              ? {
                  termsVersion: lease.input.backupConsent.termsVersion,
                  profileVersion: lease.input.backupConsent.profileVersion,
                  accepted: true as const,
                }
              : lease.input.consent,
          ...(lease.input.backupConsent ? { backupConsent: lease.input.backupConsent } : {}),
          input,
          options: {
            maxOutputTokens: effectiveMaxOutputTokens,
          },
          deadlineAt: intent.effectiveDeadlineAt,
        };
        const fence = {
          taskId: lease.taskId,
          workflowEpoch: lease.workflowEpoch,
          leaseToken: lease.leaseToken,
          inferenceWorkflowEpoch: inferenceEpoch,
        };
        try {
          const view =
            providerKind === 'BACKUP'
              ? await this.capabilityService.submitBackupCapability('ai-service', rawReq, ['ai:research:use'], signal, fence)
              : await this.capabilityService.submitCapability('ai-service', rawReq, ['ai:research:use'], signal, fence);
          const usage = (view as { usage?: { inputTokens?: number; outputTokens?: number } }).usage;
          const resultObj = view.result as Record<string, unknown> | undefined;
          const providerCalls = typeof resultObj?.providerCalls === 'number' ? resultObj.providerCalls : providerKind === 'BACKUP' ? 1 : 2;
          if (view.status === 'SETTLED' && resultObj) {
            return {
              kind: 'SETTLED' as const,
              payload: resultObj,
              callsUsed: providerCalls,
              inputTokens: usage?.inputTokens ?? 0,
              outputTokens: usage?.outputTokens ?? 0,
              intent,
            };
          }
          if (view.status === 'RUNNING' || view.status === 'UNKNOWN') {
            return { kind: 'UNCERTAIN' as const, intent, reason: view.reason };
          }
          return { kind: 'FAILED' as const, intent, reason: view.reason ?? 'UNAVAILABLE' };
        } catch (error) {
          console.warn(JSON.stringify({
            event: 'ai.research_graph.model_call_failed',
            taskRef: lease.taskId.slice(0, 8),
            phase,
            stepOrdinal,
            workflowEpoch: lease.workflowEpoch,
            inferenceEpoch,
            providerKind,
          }));
          if (!(error instanceof AiCapabilityError)) {
            const projection = await this.capabilityService.getUsageProjection?.('ai-service', intent.requestId).catch(() => undefined);
            if (!projection || projection.dispatchCertainty !== 'NOT_SENT') {
              return { kind: 'UNCERTAIN' as const, intent, reason: 'UNAVAILABLE' };
            }
          }
          return { kind: 'FAILED' as const, intent, reason: error instanceof AiCapabilityError ? error.code : 'UNAVAILABLE' };
        }
      };

      const initialKind: 'PRIMARY' | 'BACKUP' = currentJournal.activeInferenceEpoch >= 2 ? 'BACKUP' : 'PRIMARY';
      const firstAttempt = await invokeWithProvider(initialKind, currentJournal.activeInferenceEpoch);
      if (firstAttempt.kind === 'SETTLED') {
        return {
          ok: true,
          payload: firstAttempt.payload,
          callsUsed: firstAttempt.callsUsed,
          inputTokens: firstAttempt.inputTokens,
          outputTokens: firstAttempt.outputTokens,
        };
      }

      const extractAttemptUsage = (proj?: {
        physicalPhases?: unknown[];
        dispatchCertainty?: string;
        inputTokens?: number;
        outputTokens?: number;
        providerFailure?: { providerStatus?: number };
      }) => {
        const callsUsed = proj?.physicalPhases?.length ?? (proj?.dispatchCertainty === 'NOT_SENT' ? 0 : 1);
        const dispatched = Boolean(proj && proj.dispatchCertainty !== 'NOT_SENT');
        const inputTokens = dispatched ? (proj?.inputTokens ?? 0) : 0;
        const definitiveHttpError = proj?.dispatchCertainty === 'SENT'
          && proj?.providerFailure?.providerStatus !== undefined
          && (proj.providerFailure.providerStatus === 429
            || (proj.providerFailure.providerStatus >= 500 && proj.providerFailure.providerStatus < 600));
        const outputTokens = dispatched
          ? (proj?.outputTokens ?? (
              definitiveHttpError
                ? 0
                : phase === 'PLAN'
                  ? RESEARCH_GRAPH_BOUNDS.planOutputTokens
                  : phase === 'DECIDE'
                    ? RESEARCH_GRAPH_BOUNDS.decideOutputTokens
                    : RESEARCH_GRAPH_BOUNDS.synthOutputTokens
            ))
          : 0;
        return { callsUsed, inputTokens, outputTokens };
      };

      const projection = await this.capabilityService.getUsageProjection?.('ai-service', firstAttempt.intent.requestId).catch(() => undefined);
      const {
        callsUsed: primaryCallsUsed,
        inputTokens: primaryInputTokens,
        outputTokens: primaryOutputTokens,
      } = extractAttemptUsage(projection);

      // Task-level Backup check: fail-closed HOLD by default unless authorized, consented, eligible, and single switch!
      // Study mode disables backup failover to preserve single-route comparability.
      const backupProfile = await this.capabilityService.getBackupConsentProfile?.('research-text', ['ai:research:use']).catch(() => undefined);
      const backupProvider = backupProfile?.provider === 'deepseek' ? 'deepseek'
        : backupProfile?.provider === 'groq' ? 'groq' : undefined;
      const backupPolicyAllowed = !studyBinding && deps.allowResearchTextBackup !== false;
      const consentAccepted = lease.input.backupConsent?.accepted === true
        && lease.input.backupConsent.profileVersion === backupProfile?.profileVersion
        && lease.input.backupConsent.termsVersion === backupProfile?.termsVersion;
      const switchNotConsumed = currentJournal.activeInferenceEpoch === 1 && Object.keys(currentJournal.backupClaims).length === 0;
      if (initialKind === 'PRIMARY' && backupProvider && backupPolicyAllowed && consentAccepted && switchNotConsumed) {
        const latestBudget = currentJournal.budget ?? initialBudget;
        const remainingCallsAfterPrimary = Math.max(0, latestBudget.remainingPhysicalCalls - primaryCallsUsed);
        const remainingInputAfterPrimary = Math.max(0, latestBudget.remainingInputTokens - primaryInputTokens);
        const remainingOutputAfterPrimary = Math.max(0, latestBudget.remainingOutputTokens - primaryOutputTokens);
        const suffix = phase === 'PLAN'
          ? {
              calls: 3,
              minOutput: 3_600,
              time: RESEARCH_GRAPH_BOUNDS.planTimeoutMs + RESEARCH_GRAPH_BOUNDS.decideTimeoutMs + RESEARCH_GRAPH_BOUNDS.synthTimeoutMs,
              backupMaxOutput: Math.min(1_000, maxOutputTokens),
            }
          : phase === 'DECIDE'
            ? {
                calls: 2,
                minOutput: 2_800,
                time: RESEARCH_GRAPH_BOUNDS.decideTimeoutMs + RESEARCH_GRAPH_BOUNDS.synthTimeoutMs,
                backupMaxOutput: Math.min(300, maxOutputTokens),
              }
            : {
                calls: 1,
                minOutput: 2_500,
                time: RESEARCH_GRAPH_BOUNDS.synthTimeoutMs,
                backupMaxOutput: Math.min(3_000, remainingOutputAfterPrimary),
              };
        const budgetReady =
          remainingCallsAfterPrimary >= suffix.calls &&
          remainingInputAfterPrimary > 0 &&
          remainingOutputAfterPrimary >= suffix.minOutput &&
          suffix.backupMaxOutput > 0 &&
          lease.deadlineAt.getTime() - Date.now() >= suffix.time + 5_000;
        const failure = projection?.providerFailure;
        const normalizedOrigin = failure
          ? (failure.errorOrigin === 'NETWORK' && failure.category === 'TRANSPORT_FAILURE'
              ? 'PROVIDER'
              : failure.errorOrigin ?? 'UNKNOWN')
          : undefined;
        const decision = classifyInferenceFallback({
          failure: failure
            ? {
                provider: failure.provider,
                origin: normalizedOrigin!,
                category: failure.category,
                httpStatus: failure.providerStatus,
                phase: failure.phase,
                dispatchCertainty: projection.dispatchCertainty,
              }
            : undefined,
          switchConsumed: !switchNotConsumed,
          restartSafe: projection?.dispatchCertainty === 'NOT_SENT',
          routeAuthorized: backupPolicyAllowed && consentAccepted,
          budgetReady,
          sourceHasResult: false,
        });
        if (decision === 'ELIGIBLE') {
          const backupEpoch = 2;
          const backupStepIntent = await ensureStepIntent(phase, stepOrdinal, 'BACKUP', backupEpoch, input, stageTimeoutMs, explicitAsOf);
          const failureCategory = projection?.providerFailure?.category;
          const reasonCode =
            failureCategory === 'RATE_LIMIT_EXCEEDED' || failureCategory === 'DAILY_QUOTA_EXCEEDED'
              ? ('PROVIDER_QUOTA' as const)
              : failureCategory === 'TRANSPORT_FAILURE'
                ? ('PROVIDER_TRANSPORT_UNCERTAIN' as const)
                : ('PROVIDER_UNAVAILABLE' as const);
          await persistJournalOrThrow({
            ...currentJournal,
            activeInferenceEpoch: backupEpoch,
            backupClaims: {
              ...currentJournal.backupClaims,
              '1->2': {
                version: 1,
                fromInferenceEpoch: 1,
                toInferenceEpoch: backupEpoch,
                sourceRequestId: firstAttempt.intent.requestId,
                backupRootRequestId: backupStepIntent.requestId,
                provider: backupProvider,
                reasonCode,
                state: 'CLAIMED',
                claimedAt: new Date().toISOString(),
              },
            },
          });
          const backupAttempt = await invokeWithProvider('BACKUP', backupEpoch, suffix.backupMaxOutput);
          const existingClaim = currentJournal.backupClaims['1->2'];
          if (existingClaim && (backupAttempt.kind === 'SETTLED' || backupAttempt.kind === 'FAILED')) {
            await persistJournalOrThrow({
              ...currentJournal,
              backupClaims: {
                ...currentJournal.backupClaims,
                '1->2': {
                  ...existingClaim,
                  state: backupAttempt.kind === 'SETTLED' ? 'SETTLED' : 'FAILED',
                },
              },
            });
          }
          if (backupAttempt.kind === 'SETTLED') {
            return {
              ok: true,
              payload: backupAttempt.payload,
              callsUsed: primaryCallsUsed + backupAttempt.callsUsed,
              inputTokens: primaryInputTokens + backupAttempt.inputTokens,
              outputTokens: primaryOutputTokens + backupAttempt.outputTokens,
              inferenceWorkflowEpoch: backupEpoch,
            };
          }
          if (backupAttempt.kind === 'UNCERTAIN') {
            const backupProj = await this.capabilityService.getUsageProjection?.('ai-service', backupAttempt.intent.requestId).catch(() => undefined);
            const failure = backupProj?.providerFailure;
            if ((failure?.provider === 'groq' || failure?.provider === 'deepseek' || failure?.provider === 'openrouter') && isDefinitiveProviderFailure(failure)) {
              return {
                ok: false,
                callsUsed: primaryCallsUsed + 1,
                inputTokens: primaryInputTokens,
                outputTokens: primaryOutputTokens,
                inferenceWorkflowEpoch: backupEpoch,
                uncertain: false,
                reason: isQuotaReason(
                  backupAttempt.reason,
                  failure.category,
                  failure.providerStatus,
                )
                  ? 'PROVIDER_QUOTA'
                  : 'PROVIDER_UNAVAILABLE',
              };
            }
            return { ok: false, callsUsed: primaryCallsUsed + 1, inputTokens: 0, outputTokens: 0, uncertain: true, reason: 'PROVIDER_OUTCOME_UNCERTAIN' };
          }
          return {
            ok: false,
            callsUsed: primaryCallsUsed + 1,
            inputTokens: primaryInputTokens,
            outputTokens: primaryOutputTokens,
            inferenceWorkflowEpoch: backupEpoch,
            uncertain: false,
            reason: isQuotaReason(backupAttempt.reason) ? 'PROVIDER_QUOTA' : 'PROVIDER_UNAVAILABLE',
          };
        }
      }

      if (firstAttempt.kind === 'UNCERTAIN') {
        if (projection?.dispatchCertainty !== 'UNKNOWN' && isDefinitiveProviderFailure(projection?.providerFailure)
          && projection?.providerFailure?.category !== 'TRANSPORT_FAILURE') {
          return {
            ok: false,
            callsUsed: primaryCallsUsed || 1,
            inputTokens: primaryInputTokens,
            outputTokens: primaryOutputTokens,
            uncertain: false,
            reason: isQuotaReason(
              firstAttempt.reason,
              projection?.providerFailure?.category,
              projection?.providerFailure?.providerStatus,
            )
              ? 'PROVIDER_QUOTA'
              : 'PROVIDER_UNAVAILABLE',
          };
        }
        return { ok: false, callsUsed: primaryCallsUsed || 1, inputTokens: 0, outputTokens: 0, uncertain: true, reason: 'PROVIDER_OUTCOME_UNCERTAIN' };
      }

      const normalizedFailedReason =
        firstAttempt.reason === 'QUOTA_EXCEEDED'
          ? 'PROVIDER_QUOTA'
          : firstAttempt.reason === 'UNAVAILABLE'
            ? 'PROVIDER_UNAVAILABLE'
            : (firstAttempt.reason ?? 'PROVIDER_UNAVAILABLE');
      return {
        ok: false,
        callsUsed: primaryCallsUsed || 1,
        inputTokens: primaryInputTokens,
        outputTokens: primaryOutputTokens,
        uncertain: false,
        reason: isQuotaReason(
          firstAttempt.reason,
          projection?.providerFailure?.category,
          projection?.providerFailure?.providerStatus,
        )
          ? 'PROVIDER_QUOTA'
          : normalizedFailedReason,
      };
    };

    const studySources = studyBinding?.grant.definition.capture.sources;
    const studySnapshots = studyBinding?.grant.definition.capture.snapshots;
    const allowedPublishers = (studySources ?? APPROVED_PUBLISHERS).map((publisher) => publisher.publisherKey);
    const snapshotUrlAllowed = (url?: string) => !studySnapshots
      || studySnapshots.some(snapshot => snapshot.normalizedUrl === url);
    const snapshotEvidence = (evidence: ResearchEvidenceV1[]) => studySnapshots
      ? evidence.filter(item => studyCaptureAllowsSnapshots(studySnapshots, [item])) : evidence;
    const runStartMs = Date.now();
    let graphOut: ResearchGraphStateValue;
    try {
      graphOut = await graphSvc.run(
        {
          taskId: lease.taskId,
          engineVersion: 'LANGGRAPH_V1',
          workflowEpoch: lease.workflowEpoch,
          inferenceWorkflowEpoch: currentJournal.activeInferenceEpoch,
          cursor: currentJournal.cursor,
          logicalStepOrdinal: currentJournal.logicalStepOrdinal,
          adaptationUsed: currentJournal.adaptationUsed,
          goal: lease.input.goal,
          language: lease.input.language,
          researchMode: effectiveMode,
          ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
          ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
          researchPlan: currentJournal.plan,
          pendingActions: currentJournal.pendingActions,
          actionHistory: currentJournal.actionHistory,
          candidateRefs: currentJournal.candidateRefs,
          evidenceRefs: currentJournal.evidenceRefs,
          observation: currentJournal.observation,
          lastDecision: currentJournal.lastDecision,
          budgetProjection: initialBudget,
          ...(currentJournal.lastStopReason ? { stopReason: currentJournal.lastStopReason } : {}),
          resultCandidate: currentJournal.resultCandidate,
        },
        {
          signal,
          physicalCallsPerTurn: (state) => (state.inferenceWorkflowEpoch >= 2 ? 1 : 2),
          deadlineAt: lease.deadlineAt.getTime(),
          checkFence: async () => {
            if (!(await stillOwned())) {
              return { ok: false, status: isExpired() ? 'EXPIRED' : 'FENCED', reason: isExpired() ? 'EXPIRED' : 'FENCED' };
            }
            return { ok: true };
          },
          onCheckpoint: async (snapshot: ResearchGraphStateValue) => {
            await persistJournalOrThrow({
              ...currentJournal,
              cursor: snapshot.cursor as ResearchExecutionJournalV1['cursor'],
              logicalStepOrdinal: snapshot.logicalStepOrdinal,
              activeInferenceEpoch: Math.max(currentJournal.activeInferenceEpoch, snapshot.inferenceWorkflowEpoch),
              adaptationUsed: snapshot.adaptationUsed,
              plan: snapshot.researchPlan,
              pendingActions: snapshot.pendingActions,
              actionHistory: snapshot.actionHistory,
              candidateRefs: snapshot.candidateRefs,
              evidenceRefs: snapshot.evidenceRefs,
              observation: snapshot.observation,
              lastDecision: snapshot.lastDecision,
              budget: snapshot.budgetProjection,
              ...(snapshot.stopReason ? { lastStopReason: snapshot.stopReason } : {}),
              resultCandidate: snapshot.resultCandidate,
            });
          },
        planStep: async (args) => {
          const stepOrd = args.stepOrdinal ?? 0;
          const res = await invokeGraphModel(
            'PLAN',
            stepOrd,
            'research.plan.v2',
            {
              goal: args.goal,
              language: args.language,
              researchMode: args.researchMode,
              ...(args.constraints ? { constraints: args.constraints } : {}),
              ...(lease.input.asOf ? { asOf: lease.input.asOf } : {}),
              ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
              allowedPublishers,
            },
            RESEARCH_GRAPH_BOUNDS.planOutputTokens,
            RESEARCH_GRAPH_BOUNDS.planTimeoutMs,
          );
          if (!res.ok) return res;
          const parsedPlan = researchPlanV2Schema.safeParse(res.payload?.plan);
          if (!parsedPlan.success) return { ok: false, callsUsed: res.callsUsed, inputTokens: res.inputTokens, outputTokens: res.outputTokens, ...(res.inferenceWorkflowEpoch !== undefined ? { inferenceWorkflowEpoch: res.inferenceWorkflowEpoch } : {}), reason: 'PLAN_SCHEMA_INVALID' };
          return { ok: true, plan: parsedPlan.data, callsUsed: res.callsUsed, inputTokens: res.inputTokens, outputTokens: res.outputTokens, ...(res.inferenceWorkflowEpoch !== undefined ? { inferenceWorkflowEpoch: res.inferenceWorkflowEpoch } : {}) };
        },
        executeToolAction: async (action, state, stepOrdinal) => {
          if (studySources && (action.kind === 'READ_CATALOG'
            || action.kind === 'SEARCH_INDEX' && action.publisherFamilies.some((family) => !allowedPublishers.includes(family)))) {
            return { status: 'DENIED', evidence: [], candidates: [], indexGetsUsed: 0, sourceGetsUsed: 0, catalogCallsUsed: 0, reason: 'STUDY_SOURCE_OUTSIDE_SCOPE' };
          }
          const collectSignal = AbortSignal.any([
            signal,
            AbortSignal.timeout(Math.max(4_000, Math.min(RESEARCH_GRAPH_BOUNDS.readTimeoutMs * 3, lease.deadlineAt.getTime() - Date.now() - 5_000))),
          ]);
          const ord = stepOrdinal ?? state.logicalStepOrdinal;
          const fp = normalizeActionFingerprint(action);
          const recordDebit = async (indexGetsUsed: number, sourceGetsUsed: number, catalogCallsUsed: number) => {
            await persistJournalOrThrow({
              ...currentJournal,
              readDebits: [
                ...currentJournal.readDebits,
                {
                  stepOrdinal: ord,
                  actionFingerprint: fp,
                  indexGetsUsed,
                  sourceGetsUsed,
                  catalogCallsUsed,
                  recordedAt: new Date().toISOString(),
                },
              ],
            });
          };

          if (action.kind === 'SEARCH_INDEX') {
            const indexBudget = state.adaptationUsed ? state.budgetProjection.remainingIndexGets
              : Math.min(state.budgetProjection.remainingIndexGets,
                Math.max(0, RESEARCH_GRAPH_BOUNDS.initialExternalIndexReserve
                  - currentJournal.readDebits.reduce((sum, debit) => sum + debit.indexGetsUsed, 0)));
            const publisherFamilies = studySources
              ? action.publisherFamilies.filter(publisher => allowedPublishers.includes(publisher)) : action.publisherFamilies;
            const planForSearch: ResearchPlanV1 = {
              version: 1,
              researchMode: state.researchMode,
              subQuestions: state.researchPlan?.subQuestions ?? [{ questionId: 'q1', question: state.goal.slice(0, 350), desiredEvidenceKind: 'MANUAL' }],
              queries: [action.query],
              publisherFamilies,
              clarificationNeeded: false,
            };
            const maxIdx = Math.min(publisherFamilies.length, indexBudget);
            if (maxIdx <= 0) {
              return { status: 'DENIED', evidence: [], candidates: [], indexGetsUsed: 0, sourceGetsUsed: 0, catalogCallsUsed: 0, reason: 'INDEX_BUDGET_EXHAUSTED' };
            }
            let candidates: ExternalSearchCandidate[] = [];
            let indexErrored = false;
            await recordDebit(maxIdx, 0, 0);
            try {
              candidates = await searchIndexFn(
                planForSearch,
                {
                  policyVersion: PUBLISHER_INDEX_POLICY_VERSION,
                  maxIndexGets: maxIdx,
                  ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
                  seeds: studySources ? lease.input.seeds.filter((url) => {
                    const publisher = matchApprovedPublisherUrl(url);
                    return publisher && allowedPublishers.includes(publisher.publisherKey) && snapshotUrlAllowed(publisher.normalizedUrl);
                  }) : lease.input.seeds,
                },
                collectSignal,
              );
              if (studySources) candidates = candidates.filter(candidate => studyCaptureAllowsSources(studySources, [candidate])
                && snapshotUrlAllowed(candidate.normalizedUrl));
            } catch {
              indexErrored = true;
            }
            const readCap = Math.min(1, state.budgetProjection.remainingSourceGets, candidates.length);
            const toRead = candidates.slice(0, readCap);
            let collected: { evidence: ResearchEvidenceV1[]; failedUrls: string[]; sourceGets: number } = { evidence: [], failedUrls: [], sourceGets: 0 };
            let readErrored = false;
            if (toRead.length > 0) {
              await recordDebit(0, readCap, 0);
              try {
                collected = await collectExternalFn(
                  toRead,
                  {
                    policyVersion: PUBLISHER_INDEX_POLICY_VERSION,
                    maxWireBytes: 512 * 1024,
                    maxDecodedBytes: 2 * 1024 * 1024,
                    maxChars: 24_000,
                    maxSourceGets: readCap,
                    ...(studySnapshots ? { hashCompleteSnapshot: true } : {}),
                    queryTokens: tokenizeResearchTerms(action.query),
                    ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
                  },
                  collectSignal,
                );
              } catch {
                collected = { evidence: [], failedUrls: toRead.map((c) => c.normalizedUrl), sourceGets: readCap };
                readErrored = true;
              }
            }
            const candRefs: ResearchCandidateRef[] = candidates.slice(0, 12).map((c) => ({
              candidateId: c.evidenceId,
              publisherKey: c.publisherKey,
              normalizedUrl: c.normalizedUrl,
              title: c.title,
              epoch: lease.workflowEpoch,
            }));
            if (indexErrored || readErrored) {
              return {
                status: 'UNAVAILABLE',
                evidence: snapshotEvidence(collected.evidence),
                candidates: candRefs,
                indexGetsUsed: maxIdx,
                sourceGetsUsed: readCap,
                catalogCallsUsed: 0,
                reason: indexErrored ? 'INDEX_UNAVAILABLE' : 'SOURCE_UNAVAILABLE',
              };
            }
            const evidence = snapshotEvidence(collected.evidence);
            return {
              status: evidence.length > 0 || candRefs.length > 0 ? 'FOUND' : 'NO_MATCH',
              evidence,
              candidates: candRefs,
              indexGetsUsed: maxIdx,
              sourceGetsUsed: readCap,
              catalogCallsUsed: 0,
            };
          }

          if (action.kind === 'READ_SOURCE') {
            const byId = new Map(state.candidateRefs.filter((c) => c.epoch === state.workflowEpoch
              && (!studySources || allowedPublishers.includes(c.publisherKey)) && snapshotUrlAllowed(c.normalizedUrl)).map((c) => [c.candidateId, c]));
            const targets: ExternalSearchCandidate[] = action.candidateIds
              .map((cid) => byId.get(cid))
              .filter((c): c is ResearchCandidateRef => Boolean(c))
              .map((c) => ({
                evidenceId: c.candidateId,
                sourceKind: 'EXTERNAL',
                publisherKey: c.publisherKey,
                normalizedUrl: c.normalizedUrl,
                title: c.title,
                rightsRef: APPROVED_PUBLISHERS.find((p) => p.publisherKey === c.publisherKey)?.rightsRef ?? 'PUBLIC_DOC',
                score: 100,
              }));
            const maxReads = Math.min(targets.length, state.budgetProjection.remainingSourceGets);
            if (maxReads <= 0) {
              return { status: 'DENIED', evidence: [], candidates: [], indexGetsUsed: 0, sourceGetsUsed: 0, catalogCallsUsed: 0, reason: 'SOURCE_BUDGET_EXHAUSTED' };
            }
            let collected: { evidence: ResearchEvidenceV1[]; failedUrls: string[]; sourceGets: number };
            let readErrored = false;
            await recordDebit(0, maxReads, 0);
            try {
              collected = await collectExternalFn(
                targets.slice(0, maxReads),
                {
                  policyVersion: PUBLISHER_INDEX_POLICY_VERSION,
                  maxWireBytes: 512 * 1024,
                  maxDecodedBytes: 2 * 1024 * 1024,
                  maxChars: 24_000,
                  maxSourceGets: maxReads,
                  ...(studySnapshots ? { hashCompleteSnapshot: true } : {}),
                  queryTokens: state.researchPlan ? state.researchPlan.queries.flatMap(tokenizeResearchTerms) : tokenizeResearchTerms(state.goal),
                  ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
                },
                collectSignal,
              );
            } catch {
              collected = { evidence: [], failedUrls: targets.slice(0, maxReads).map((c) => c.normalizedUrl), sourceGets: maxReads };
              readErrored = true;
            }
            if (readErrored) {
              return {
                status: 'UNAVAILABLE',
                evidence: [],
                candidates: [],
                indexGetsUsed: 0,
                sourceGetsUsed: maxReads,
                catalogCallsUsed: 0,
                reason: 'SOURCE_UNAVAILABLE',
              };
            }
            const evidence = snapshotEvidence(collected.evidence);
            return {
              status: evidence.length > 0 ? 'FOUND' : 'NO_MATCH',
              evidence,
              candidates: [],
              indexGetsUsed: 0,
              sourceGetsUsed: maxReads,
              catalogCallsUsed: 0,
            };
          }

          if (state.budgetProjection.remainingCatalogCalls <= 0) {
            return { status: 'DENIED', evidence: [], candidates: [], indexGetsUsed: 0, sourceGetsUsed: 0, catalogCallsUsed: 0, reason: 'CATALOG_BUDGET_EXHAUSTED' };
          }
          await recordDebit(0, 0, 1);
          try {
            const catalogItems = await collectCatalogFn(
              {
                researchMode: state.researchMode,
                queries: [action.query],
                subQuestions: state.researchPlan?.subQuestions ?? [{ questionId: 'q1', question: action.query, desiredEvidenceKind: 'CATALOG_PUBLIC' }],
              },
              state.goal,
              collectSignal,
            );
            return {
              status: catalogItems.length > 0 ? 'FOUND' : 'NO_MATCH',
              evidence: catalogItems,
              candidates: [],
              indexGetsUsed: 0,
              sourceGetsUsed: 0,
              catalogCallsUsed: 1,
            };
          } catch {
            return { status: 'UNAVAILABLE', evidence: [], candidates: [], indexGetsUsed: 0, sourceGetsUsed: 0, catalogCallsUsed: 1, reason: 'CATALOG_UNAVAILABLE' };
          }
        },
        decideStep: async (observation, state, stepOrdinal) => {
          const ord = stepOrdinal ?? state.logicalStepOrdinal;
          const baseInput = {
            goal: state.goal,
            language: state.language,
            researchMode: state.researchMode,
            observation,
            allowedPublishers: state.researchPlan?.publisherFamilies ?? allowedPublishers,
          };
          const candidateIds = new Set(observation.availableCandidateIds);
          const exportableEvidence = snapshotEvidence(state.evidenceRefs).filter(item => isResearchEvidenceProviderExportable(item)
            && (!studySources || studyCaptureAllowsSources(studySources, [item])));
          const candidates = state.candidateRefs.flatMap(ref => {
            if (ref.epoch !== state.workflowEpoch || !candidateIds.has(ref.candidateId)) return [];
            const source = matchApprovedPublisherUrl(ref.normalizedUrl);
            if (!source?.allowProviderExport || source.publisherKey !== ref.publisherKey
              || (studySources && !allowedPublishers.includes(ref.publisherKey)) || !snapshotUrlAllowed(ref.normalizedUrl)) return [];
            const path = new URL(source.normalizedUrl).pathname;
            const title = studySnapshots
              ? exportableEvidence.find(item => item.normalizedUrl === source.normalizedUrl)?.title ?? path.slice(0, 300)
              : ref.title;
            return [{ candidateId: ref.candidateId, publisherKey: ref.publisherKey, title, path }];
          }).slice(0, 12);
          const evidence = exportableEvidence.map(item => ({
            evidenceId: item.evidenceId,
            title: item.title,
            ...(item.publishedAtOrVersion ? { version: item.publishedAtOrVersion } : {}),
            ...(item.excerpt ? { excerpt: item.excerpt.slice(0, 400) } : {}),
            stale: item.stale,
          }));
          const legacyIntent = Object.values(currentJournal.stepIntents).some(intent =>
            intent.phase === 'DECIDE' && intent.taskWorkflowEpoch === lease.workflowEpoch
            && intent.stepOrdinal === ord && intent.inputHash === serviceBodyHash(baseInput));
          const res = await invokeGraphModel(
            'DECIDE',
            ord,
            'research.next-action.v1',
            legacyIntent ? baseInput : {
              ...baseInput,
              ...(state.constraints ? { constraints: state.constraints } : {}),
              ...(state.researchPlan ? { subQuestions: state.researchPlan.subQuestions } : {}),
              ...(state.versionConstraint ? { versionConstraint: state.versionConstraint } : {}),
              candidates,
              evidence,
            },
            RESEARCH_GRAPH_BOUNDS.decideOutputTokens,
            RESEARCH_GRAPH_BOUNDS.decideTimeoutMs,
          );
          if (!res.ok) return res;
          const parsedDec = researchDecisionV1Schema.safeParse(res.payload?.decision);
          if (!parsedDec.success) return { ok: false, callsUsed: res.callsUsed, inputTokens: res.inputTokens, outputTokens: res.outputTokens, ...(res.inferenceWorkflowEpoch !== undefined ? { inferenceWorkflowEpoch: res.inferenceWorkflowEpoch } : {}), reason: 'DECIDE_SCHEMA_INVALID' };
          return { ok: true, decision: parsedDec.data, callsUsed: res.callsUsed, inputTokens: res.inputTokens, outputTokens: res.outputTokens, ...(res.inferenceWorkflowEpoch !== undefined ? { inferenceWorkflowEpoch: res.inferenceWorkflowEpoch } : {}) };
        },
        synthStep: async ({ plan, evidence, observation, constraints, stepOrdinal }) => {
          const ord = stepOrdinal ?? 0;
          const providerKind = currentJournal.activeInferenceEpoch >= 2 ? 'BACKUP' : 'PRIMARY';
          const exactKey = `SYNTH:${lease.workflowEpoch}:${currentJournal.activeInferenceEpoch}:${ord}:${providerKind}`;
          const existingSynthIntent =
            currentJournal.stepIntents[exactKey] ??
            Object.values(currentJournal.stepIntents).find(
              (intent) => intent.phase === 'SYNTH' && intent.taskWorkflowEpoch === lease.workflowEpoch,
            );
          const asOf = pinnedAsOf ?? existingSynthIntent?.asOf ?? new Date().toISOString();
          const effectiveConstraints = constraints ?? lease.input.constraints;
          const criterionStudy = studyBinding?.studyCase.variant === 'ASSESS'
            ? {
              caseId: studyBinding.studyCase.caseId,
              inputHash: studyBinding.studyCase.researchInputHash,
              options: studyBinding.studyCase.options,
              criteria: studyBinding.studyCase.criteria,
            }
            : undefined;
          const res = await invokeGraphModel(
            'SYNTH',
            ord,
            'research.synthesize.v1',
            {
              goal: lease.input.goal,
              language: lease.input.language,
              researchMode: effectiveMode,
              ...(effectiveConstraints ? { constraints: effectiveConstraints } : {}),
              asOf,
              subQuestions: plan.subQuestions,
              evidencePacket: !studyBinding && evidence.length > 8
                ? selectRelevantEvidenceForQuestions(evidence, plan.subQuestions, 8)
                : evidence,
              ...(observation ? { observation } : {}),
              ...(criterionStudy ? { criterionStudy } : {}),
            },
            RESEARCH_GRAPH_BOUNDS.synthOutputTokens,
            RESEARCH_GRAPH_BOUNDS.synthTimeoutMs,
            asOf,
          );
          if (!res.ok) return res;
          return {
            ok: true,
            result: res.payload?.result as ResearchResultV1 | undefined,
            callsUsed: res.callsUsed,
            inputTokens: res.inputTokens,
            outputTokens: res.outputTokens,
            ...(res.inferenceWorkflowEpoch !== undefined ? { inferenceWorkflowEpoch: res.inferenceWorkflowEpoch } : {}),
          };
        },
      },
      );
    } catch (error) {
      if (error instanceof ResearchLeaseLostError) {
        return isExpired() ? 'EXPIRED' : 'FENCED';
      }
      throw error;
    }

    console.info(JSON.stringify({
      event: 'ai.research_graph.run_finished',
      taskRef: lease.taskId.slice(0, 8),
      workflowEpoch: lease.workflowEpoch,
      inferenceEpoch: currentJournal.activeInferenceEpoch,
      terminalStatus: graphOut.terminalStatus,
      stopReason: graphOut.stopReason ?? null,
      adaptationUsed: graphOut.adaptationUsed,
      steps: graphOut.nodeTrace.length,
      durationMs: Date.now() - runStartMs,
    }));

    if (graphOut.stopReason === 'PROVIDER_OUTCOME_UNCERTAIN') {
      return 'UNCERTAIN';
    }
    if (
      graphOut.stopReason === 'PROVIDER_UNAVAILABLE' ||
      graphOut.stopReason === 'PROVIDER_QUOTA' ||
      graphOut.stopReason === 'SYNTHESIS_FALLBACK'
    ) {
      if (graphOut.evidenceRefs.length > 0) {
        const partialReason = graphOut.stopReason === 'PROVIDER_QUOTA'
          ? 'PROVIDER_QUOTA_EXHAUSTED'
          : graphOut.stopReason === 'PROVIDER_UNAVAILABLE'
            ? 'PROVIDER_TEMPORARILY_UNAVAILABLE'
            : 'SYNTHESIS_FALLBACK';
        const busyLimitation = lease.input.language === 'vi'
          ? 'Trợ lý AI hiện đang bận trong bước tổng hợp; đã lưu các nguồn đã xác minh bên dưới để bạn tham khảo và thử lại sau.'
          : 'The AI assistant is currently busy during synthesis; verified sources have been saved below for you to review or retry later.';
        const partialSummary =
          partialReason === 'SYNTHESIS_FALLBACK'
            ? (lease.input.language === 'vi'
                ? `Đã thu thập ${graphOut.evidenceRefs.length} nguồn công khai đã xác minh, nhưng bước tổng hợp tự động chưa hoàn tất.`
                : `Collected ${graphOut.evidenceRefs.length} verified public sources, but automated synthesis did not complete.`)
            : (lease.input.language === 'vi'
                ? `Đã thu thập ${graphOut.evidenceRefs.length} nguồn công khai đã xác minh. Trợ lý AI hiện đang bận. Vui lòng thử lại sau.`
                : `Collected ${graphOut.evidenceRefs.length} verified public sources. The AI assistant is currently busy. Please try again later.`);
        const partialResult: ResearchResultV1 = partialReason === 'SYNTHESIS_FALLBACK' && graphOut.resultCandidate
          ? graphOut.resultCandidate
          : {
              version: 1,
              status: 'PARTIAL',
              summary: partialSummary,
              findings: [],
              sources: graphOut.evidenceRefs.slice(0, RESEARCH_GRAPH_BOUNDS.maxSources).map((ev) => ({
                evidenceId: ev.evidenceId,
                publisherKey: ev.publisherKey,
                title: ev.title,
                ...(ev.normalizedUrl ? { url: ev.normalizedUrl } : {}),
                ...(ev.entityId ? { entityId: ev.entityId } : {}),
                retrievedAt: ev.retrievedAt,
                ...(ev.publishedAtOrVersion ? { publishedAtOrVersion: ev.publishedAtOrVersion } : {}),
                rightsRef: ev.rightsRef,
              })),
              conflicts: [],
              limitations: [busyLimitation],
              asOf: new Date().toISOString(),
            };
        return this.commitTerminal(
          lease,
          'PARTIAL',
          partialReason,
          partialResult,
          graphOut.evidenceRefs,
          traceId,
          currentJournal,
          studyBinding,
          currentJournal.activeInferenceEpoch,
        );
      }
      const failedReason = graphOut.stopReason === 'PROVIDER_QUOTA' ? 'PROVIDER_QUOTA_EXHAUSTED' : 'PROVIDER_TEMPORARILY_UNAVAILABLE';
      return this.commitTerminalFailed(
        lease,
        failedReason,
        graphOut.evidenceRefs,
        { ...currentJournal, budget: graphOut.budgetProjection },
      ).then(async (status) => {
        if (studyBinding && status === 'COMPLETED') {
          await this.recordStudyTerminal(lease, studyBinding, currentJournal.activeInferenceEpoch, 'FAILED', failedReason);
        }
        return status;
      });
    }
    if (graphOut.terminalStatus === 'EXPIRED') {
      return 'EXPIRED';
    }
    if (graphOut.terminalStatus === 'FENCED') {
      return 'FENCED';
    }
    const finalResult = graphOut.resultCandidate;
    if (!finalResult) {
      return isExpired() ? 'EXPIRED' : 'FENCED';
    }
    const terminalStatus = finalResult.status === 'COMPLETE' ? ('COMPLETED' as const) : ('PARTIAL' as const);
    const reason =
      graphOut.stopReason ??
      (finalResult.status === 'INSUFFICIENT_EVIDENCE' ? 'INSUFFICIENT_EVIDENCE' : undefined);
    return this.commitTerminal(lease, terminalStatus, reason, finalResult, graphOut.evidenceRefs,
      traceId, currentJournal, studyBinding, currentJournal.activeInferenceEpoch);
  }

  private async runGraphV2(
    lease: ResearchLease,
    signal: AbortSignal,
    initialJournal: ResearchExecutionJournalV2,
    taskRevision: number,
    deps: ResearchRunnerDeps,
    stillOwned: () => Promise<boolean>,
    isExpired: () => boolean,
    traceId: string,
  ): Promise<ResearchRunDisposition> {
    const executionBounds = resolveResearchExecutionBounds(initialJournal);
    const searchIndexFn = deps.searchIndex ?? searchPublisherIndex;
    const collectExternalFn = deps.collectExternal ?? collectResearchEvidence;
    const collectCatalogFn = deps.collectCatalog ?? collectCatalogResearchEvidence;
    let effectiveMode = lease.input.researchMode ?? 'GENERAL_RESEARCH';
    const persisted = process.env.NEXEDU_VIBI_RESEARCH_GRANT_JSON
      ? await this.prisma.researchTask.findUnique({ where: { id: lease.taskId },
        select: { id: true, requestId: true, ownerId: true, input: true, sourcePolicyVersion: true, acceptedAt: true,
          deadlineAt: true, conversationId: true, parentRequestId: true, status: true } }) : null;
    const vibiAuthorization = persisted ? loadVibiResearchTaskAuthorization(persisted) : undefined;

    const deriveStepUuid = (
      stepId: string,
      attemptOrdinal: number,
      basisHash: string,
    ): string => {
      const hex = createHash('sha256')
        .update(`nexedu.research-v2.step.v1\0${lease.taskId}\0${lease.workflowEpoch}\0${stepId}\0${attemptOrdinal}\0${basisHash}`)
        .digest('hex');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
    };

    const cursorToStatus = (cursor: ResearchExecutionJournalV2['cursor']) => {
      if (cursor === 'PLAN') return 'PLANNING' as const;
      if (cursor === 'ACT') return 'COLLECTING' as const;
      if (cursor === 'OBSERVE' || cursor === 'DECIDE') return 'VERIFYING' as const;
      return 'SYNTHESIZING' as const;
    };

    let currentJournal: ResearchExecutionJournalV2 = researchExecutionJournalV2Schema.parse(initialJournal);
    if (currentJournal.qualityVersion === 1 && Object.values(currentJournal.steps).some(step => step.status === 'BLOCKED_UNKNOWN')) {
      return 'UNCERTAIN';
    }
    const finalizationStarted = Boolean(currentJournal.quality && currentJournal.steps['report-synth']);
    const demo = currentJournal.quality?.finalizationVersion === 2;
    const researchLite = currentJournal.quality?.finalizationVersion === 3;
    const criterionEvidenceV2 = currentJournal.quality?.methodVersion === 'criterion-evidence-v2';
    if ((demo || researchLite) !== (lease.sourcePolicyVersion === PUBLISHER_INDEX_POLICY_VERSION_V2)) {
      return this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', [], currentJournal);
    }
    if (criterionEvidenceV2 && (!researchLite || !currentJournal.quality?.criterionEvidenceV2
      || !isResearchCriterionEvidenceV2ConfigValid(currentJournal.quality.criterionEvidenceV2))) {
      return this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', currentJournal.evidenceRefs, currentJournal);
    }
    let lastPersistedJournal = currentJournal;
    if (currentJournal.waitState) {
      const recordedMs = Date.parse(currentJournal.waitState.recordedAt);
      const waitElapsed = Number.isFinite(recordedMs) ? Math.max(0, Date.now() - recordedMs) : 0;
      const { waitState: _cleared, ...restJournal } = currentJournal;
      currentJournal = {
        ...restJournal,
        metrics: {
          ...currentJournal.metrics,
          totalWaitMs: currentJournal.metrics.totalWaitMs + waitElapsed,
        },
      };
    }

    let lastSettledProvider: ResearchStepArtifactV2['provider'];
    for (const stepId of Object.keys(currentJournal.artifacts)) {
      const art = currentJournal.artifacts[stepId];
      if (art?.provider) lastSettledProvider = art.provider;
    }

    const persistJournal = async (next: ResearchExecutionJournalV2): Promise<boolean> => {
      if (next.qualityVersion === 1) {
        try {
          next = compactResearchQualityJournalForPersistence(next).journal;
        } catch (error) {
          if (!(error instanceof ResearchQualityJournalSizeError)) throw error;

          const containsBlockedUnknown = (journal: ResearchExecutionJournalV2) =>
            Object.values(journal.steps).some(step => step.status === 'BLOCKED_UNKNOWN');
          let uncertainObligation = containsBlockedUnknown(lastPersistedJournal) || containsBlockedUnknown(next);
          for (const step of Object.values(lastPersistedJournal.steps)) {
            if (uncertainObligation) break;
            if (step.status !== 'CLAIMED') continue;
            if (!step.currentIntent) {
              uncertainObligation = true;
              break;
            }
            const requestView = await this.capabilityService.getCapabilityRequest?.(
              'ai-service', 'research-text', step.currentIntent.requestId, ['ai:research:use'],
            ).catch(() => undefined);
            if (!requestView || !['NOT_SENT', 'FAILED', 'SETTLED'].includes(requestView.status)) {
              uncertainObligation = true;
              break;
            }
          }
          if (uncertainObligation) {
            throw new ResearchQualityJournalOverflowDisposition('UNCERTAIN');
          }

          currentJournal = lastPersistedJournal;
          const limitation = lease.input.language === 'vi'
            ? 'Báo cáo chỉ có thể đưa ra một phần kết luận dựa trên bằng chứng hiện có.'
            : 'The available evidence supports only a partial report, so no further conclusion is provided.';
          const partial = buildSafePartial(currentJournal.plan?.subQuestions ?? [], currentJournal.evidenceRefs, limitation);
          let disposition: ResearchRunDisposition;
          if (currentJournal.quality?.finalizationVersion === 1) {
            const v4Brief = currentJournal.quality.brief;
            if (v4Brief && v4Brief.goals.length > 0) {
              const v4Sources: ResearchResultV1['sources'] = currentJournal.evidenceRefs
                .slice(0, executionBounds.maxSources)
                .map((ev) => ({
                  evidenceId: ev.evidenceId,
                  publisherKey: ev.publisherKey,
                  title: ev.title,
                  ...(ev.normalizedUrl ? { url: ev.normalizedUrl } : {}),
                  ...(ev.entityId ? { entityId: ev.entityId } : {}),
                  ...(ev.attribution ? { attribution: ev.attribution } : {}),
                  ...(ev.licenseUrl ? { licenseUrl: ev.licenseUrl } : {}),
                  ...(ev.publishedAtOrVersion ? { publishedAtOrVersion: ev.publishedAtOrVersion } : {}),
                  retrievedAt: ev.retrievedAt,
                  rightsRef: ev.rightsRef,
                }));
              const v4Partial = researchResultV1Schema.parse({
                ...partial,
                status: 'PARTIAL',
                reportText: undefined,
                reportDocument: undefined,
                sources: v4Sources,
                asOf: currentJournal.asOf,
                reportMeta: {
                  researchMode: effectiveMode,
                  finalizationVersion: 1,
                  provenanceMode: 'MODEL_ONLY_ADVISORY',
                  generatedAt: currentJournal.asOf,
                },
              });
              const v4GoalCoverage = assessResearchGoalCoverage(
                v4Brief,
                Object.values(currentJournal.artifacts),
                currentJournal.evidenceRefs,
              ).map((coverage) => ({
                ...coverage,
                answerState: 'MISSING' as const,
                missingCriteria: v4Brief.goals
                  .find((goal) => goal.goalId === coverage.goalId)!
                  .answerCriteria.map((_, index) => `${coverage.goalId}:criterion-${index + 1}`),
              }));
              const terminalJournal: ResearchExecutionJournalV2 = {
                ...currentJournal,
                resultCandidate: v4Partial,
                quality: {
                  ...currentJournal.quality,
                  goalCoverage: v4GoalCoverage,
                },
              };
              disposition = await this.commitTerminal(
                lease,
                'PARTIAL',
                'SYNTHESIS_FALLBACK',
                v4Partial,
                currentJournal.evidenceRefs,
                traceId,
                terminalJournal,
              );
            } else {
              disposition = await this.commitTerminalFailed(
                lease,
                'JOURNAL_SIZE',
                currentJournal.evidenceRefs,
                currentJournal,
              );
            }
          } else {
            disposition = await this.commitTerminal(
              lease,
              'PARTIAL',
              'JOURNAL_SIZE',
              partial,
              currentJournal.evidenceRefs,
              traceId,
              currentJournal,
            );
          }
          throw new ResearchQualityJournalOverflowDisposition(disposition);
        }
      }
      const mappedPhase = cursorToStatus(next.cursor);
      const res = await this.prisma.researchTask.updateMany({
        where: {
          id: lease.taskId,
          workflowEpoch: lease.workflowEpoch,
          leaseToken: lease.leaseToken,
          writerGeneration: lease.writerGeneration,
          status: { in: [...RESEARCH_ACTIVE_STATUSES] },
        },
        data: {
          status: mappedPhase,
          phase: mappedPhase,
          ...(next.plan ? { plan: next.plan as unknown as Prisma.InputJsonValue } : {}),
          ...(next.evidenceRefs.length > 0 ? { evidence: next.evidenceRefs as unknown as Prisma.InputJsonValue } : {}),
          usageJournal: next as unknown as Prisma.InputJsonValue,
        },
      });
      if (res.count === 1) {
        currentJournal = next;
        lastPersistedJournal = next;
        return true;
      }
      return false;
    };

    const executeV2Step = async (params: {
      stepId: string;
      phase: ResearchStepPhaseV2;
      inputSchema: 'research.plan.v2' | 'research.next-action.v1' | 'research.analyze.v2' | 'research.synthesize.v1' | 'research.synthesize.v2' | 'research.review.v1';
      inputPayload: Record<string, unknown>;
      maxOutputTokens: number;
      dependencyIds?: string[];
      questionIds?: string[];
      providerPin?: 'gemini' | 'groq' | 'deepseek' | 'vibi';
    }): Promise<
      | { kind: 'SETTLED'; result: unknown; provider: NonNullable<ResearchStepArtifactV2['provider']>; model: string; replayed: boolean }
      | { kind: 'WAIT_CAPACITY'; retryAt: Date; dimension: string; stepId: string }
      | { kind: 'CAPACITY_EXHAUSTED'; dimension: string }
      | { kind: 'REQUEST_TOO_LARGE'; maxFitTokens: number }
      | { kind: 'UNCERTAIN' }
      | { kind: 'FENCED_OR_EXPIRED' }
      | { kind: 'FAILED'; reason: string }
    > => {
      if (!(await stillOwned())) {
        return { kind: 'FENCED_OR_EXPIRED' };
      }

      if (currentJournal.qualityVersion === 1) {
        params.inputPayload = {
          ...params.inputPayload,
          qualityVersion: 1,
          ...(currentJournal.quality?.contentVersion === 1 ? { contentVersion: 1 } : {}),
          ...(currentJournal.quality?.finalizationVersion ? { finalizationVersion: currentJournal.quality.finalizationVersion } : {}),
          ...(params.phase !== 'PLAN' && currentJournal.quality?.brief ? { brief: currentJournal.quality.brief } : {}),
        };
      }

      const basisHash = serviceBodyHash({
        stepId: params.stepId,
        phase: params.phase,
        inputSchema: params.inputSchema,
        inputPayload: params.inputPayload,
        maxOutputTokens: params.maxOutputTokens,
      });
      const existingStep = currentJournal.steps[params.stepId];
      if (existingStep?.status === 'BLOCKED_UNKNOWN') {
        return { kind: 'UNCERTAIN' };
      }
      if (currentJournal.quality?.executionStopReason) {
        return { kind: 'FAILED', reason: 'RESEARCH_EXECUTION_BOUND_REACHED' };
      }

      if (existingStep?.status === 'SETTLED' && existingStep.basisHash === basisHash) {
        const cached = currentJournal.quality?.settledResults.find(item => item.stepId === params.stepId);
        if (cached) return { kind: 'SETTLED', result: cached.result, provider: cached.provider, model: cached.model, replayed: true };
        if (params.phase === 'ANALYZE' && currentJournal.artifacts[params.stepId]) {
          return {
            kind: 'SETTLED',
            result: { artifact: currentJournal.artifacts[params.stepId] },
            provider: currentJournal.artifacts[params.stepId]!.provider ?? 'gemini',
            model: currentJournal.artifacts[params.stepId]!.model ?? '',
            replayed: true,
          };
        }
        if (params.phase === 'PLAN' && currentJournal.plan) {
          return { kind: 'SETTLED', result: currentJournal.plan, provider: 'gemini', model: '', replayed: true };
        }
        if (params.phase === 'SYNTH' && !currentJournal.qualityVersion && currentJournal.resultCandidate) {
          return { kind: 'SETTLED', result: currentJournal.resultCandidate, provider: 'gemini', model: '', replayed: true };
        }
      }

      const nowMs = Date.now();
      if (nowMs >= lease.deadlineAt.getTime() - 2_000) {
        return { kind: 'FENCED_OR_EXPIRED' };
      }

      const effectiveProviderPin =
        currentJournal.providerPin ?? params.providerPin ?? deps.resolveProviderPin?.({ stepId: params.stepId, phase: params.phase });

      const previousIntent = existingStep?.currentIntent;
      let canReuseIntent =
        previousIntent !== undefined &&
        existingStep.basisHash === basisHash &&
        existingStep.status !== 'WAIT_CAPACITY';
      if (canReuseIntent && [2, 3].includes(currentJournal.quality?.finalizationVersion ?? 0)
        && existingStep?.status === 'CLAIMED' && existingStep.attemptIds.length === 1
        && previousIntent!.resourceRevision !== taskRevision) {
        const prior = await this.prisma.aiProviderRequest.findUnique({
          where: { callerService_requestId: { callerService: 'ai-service', requestId: previousIntent!.requestId } },
          select: { status: true, routingSnapshot: true, attempts: { take: 1, select: { id: true } } },
        });
        const routing = prior?.routingSnapshot;
        const hasLinkedRequest = routing !== null && typeof routing === 'object' && 'fallbackChildRequestId' in routing;
        // The new lease fences the old worker. Keep every provider attempt on its original intent.
        if (!prior || (prior.status === 'ADMITTED' && prior.attempts.length === 0 && !hasLinkedRequest)) canReuseIntent = false;
      }

      const attemptOrdinal = canReuseIntent
        ? existingStep!.currentIntent!.attemptOrdinal
        : (existingStep?.currentIntent?.attemptOrdinal ?? existingStep?.attemptIds.length ?? 0) + 1;

      const intent: ResearchStepIntentV2 = canReuseIntent
        ? existingStep!.currentIntent!
        : {
            requestId: deriveStepUuid(params.stepId, attemptOrdinal, basisHash),
            stepId: params.stepId,
            phase: params.phase,
            logicalRevision: (existingStep?.logicalRevision ?? 0) + 1,
            attemptOrdinal,
            basisHash,
            taskWorkflowEpoch: lease.workflowEpoch,
            resourceRevision: taskRevision,
            asOf: new Date(nowMs).toISOString(),
            effectiveDeadlineAt: new Date(
              Math.min(
                lease.deadlineAt.getTime(),
                nowMs +
                  (params.inputSchema === 'research.review.v1' && currentJournal.quality
                    ? currentJournal.quality.bounds.reviewTimeoutMs
                    : params.phase === 'PLAN'
                    ? executionBounds.planTimeoutMs
                    : params.phase === 'DECIDE'
                      ? executionBounds.decideTimeoutMs
                      : params.phase === 'ANALYZE'
                        ? executionBounds.analyzeTimeoutMs
                        : executionBounds.synthTimeoutMs),
              ),
            ).toISOString(),
            inputHash: serviceBodyHash(params.inputPayload),
            sourcePolicyVersion: lease.sourcePolicyVersion,
            ...(effectiveProviderPin ? { providerPin: effectiveProviderPin } : {}),
            ...(currentJournal.qualityVersion === 1 ? { qualityVersion: 1 as const } : {}),
            ...(currentJournal.quality?.finalizationVersion
              ? { contentVersion: 1 as const, finalizationVersion: currentJournal.quality.finalizationVersion } : {}),
          };

      const nextAttemptIds = existingStep?.attemptIds.includes(intent.requestId)
        ? existingStep.attemptIds
        : [...(existingStep?.attemptIds ?? []), intent.requestId];

      const claimedStep: ResearchStepRecordV2 = {
        stepId: params.stepId,
        phase: params.phase,
        dependencyIds: params.dependencyIds ?? existingStep?.dependencyIds ?? [],
        status: 'CLAIMED',
        logicalRevision: intent.logicalRevision,
        basisHash,
        ...(params.questionIds ? { questionIds: params.questionIds } : {}),
        attemptIds: nextAttemptIds,
        currentIntent: intent,
      };

      const recordedOk = await persistJournal({
        ...currentJournal,
        ...(currentJournal.quality ? { quality: { ...currentJournal.quality,
          repairsUsed: params.stepId.includes('-repair') ? 1 : currentJournal.quality.repairsUsed,
          refinementsUsed: params.stepId.startsWith('report-refine-') ? Math.max(currentJournal.quality.refinementsUsed, Number(params.stepId.split('-').at(-1))) : currentJournal.quality.refinementsUsed,
        } } : {}),
        steps: { ...currentJournal.steps, [params.stepId]: claimedStep },
      });
      if (!recordedOk) {
        return { kind: 'FENCED_OR_EXPIRED' };
      }
      if (currentJournal.quality?.executionStopReason) {
        return { kind: 'FAILED', reason: 'RESEARCH_EXECUTION_BOUND_REACHED' };
      }

      const capReq = {
        requestId: intent.requestId,
        purpose: 'research-text' as const,
        resource: { kind: 'RESEARCH_TASK' as const, id: lease.taskId, revision: intent.resourceRevision },
        provenance: { source: 'SYSTEM' as const, actorId: lease.ownerId, taskId: lease.taskId },
        inputHash: intent.inputHash,
        inputSchema: params.inputSchema,
        dataPolicy: 'GENERAL' as const,
        consent: lease.input.consent,
        ...(lease.input.backupConsent ? { backupConsent: lease.input.backupConsent } : {}),
        input: params.inputPayload,
        options: { maxOutputTokens: params.maxOutputTokens },
        deadlineAt: intent.effectiveDeadlineAt,
      };

      const stepProviderPin = effectiveProviderPin && effectiveProviderPin !== 'gemini' ? effectiveProviderPin : undefined;
      const subRes = await this.capabilityService.submitResearchV2Step(
        'ai-service',
        capReq,
        ['ai:research:use'],
        signal,
        {
          taskId: lease.taskId,
          workflowEpoch: lease.workflowEpoch,
          leaseToken: lease.leaseToken,
          lane: 'RESEARCH',
          ...(lease.capacityRevision !== undefined ? { capacityRevision: lease.capacityRevision } : {}),
          ...(lease.workerSlot !== undefined ? { slot: lease.workerSlot } : {}),
          ...(lease.permitValidUntil !== undefined ? { permitValidUntil: lease.permitValidUntil } : {}),
        },
        {
          ...(stepProviderPin ? { providerPin: stepProviderPin } : {}),
          interactiveReserveTokens: 1_500,
        },
      );

      if (subRes.kind === 'SETTLED') {
        const usage = subRes.view.usage;
        const cached = subRes.tokenDetails?.cachedTokens ?? usage?.cachedTokens ?? 0;
        const reasoning = subRes.tokenDetails?.reasoningTokens ?? usage?.reasoningTokens ?? 0;
        const isSwitch = Boolean(lastSettledProvider && lastSettledProvider !== subRes.provider);
        lastSettledProvider = subRes.provider;
        const settledStep: ResearchStepRecordV2 = {
          ...claimedStep,
          status: 'SETTLED',
        };
        const updatedMetrics = canReuseIntent && existingStep?.status === 'SETTLED'
          ? currentJournal.metrics
          : {
              ...currentJournal.metrics,
              physicalCalls: currentJournal.metrics.physicalCalls + (subRes.provider === 'gemini' ? 2 : 1),
              countCalls: currentJournal.metrics.countCalls + (subRes.provider === 'gemini' ? 1 : 0),
              generateCalls: currentJournal.metrics.generateCalls + 1,
              grossInputTokens: currentJournal.metrics.grossInputTokens + (usage?.inputTokens ?? 0),
              grossOutputTokens: currentJournal.metrics.grossOutputTokens + (usage?.outputTokens ?? 0),
              cachedTokens: currentJournal.metrics.cachedTokens + cached,
              reasoningTokens: currentJournal.metrics.reasoningTokens + reasoning,
              providerSwitches: currentJournal.metrics.providerSwitches + (isSwitch ? 1 : 0),
            };
        const settledQualityResult = researchQualityStepResultV1Schema.safeParse(subRes.view.result);
        const responseFailure = settledQualityResult.success && 'failure' in settledQualityResult.data ? settledQualityResult.data.failure : undefined;
        const savedOk = await persistJournal({
          ...currentJournal,
          logicalStepOrdinal: currentJournal.logicalStepOrdinal + (canReuseIntent && existingStep?.status === 'SETTLED' ? 0 : 1),
          steps: { ...currentJournal.steps, [params.stepId]: settledStep },
          metrics: updatedMetrics,
          ...(currentJournal.quality && researchQualityStepResultV1Schema.safeParse(subRes.view.result).success ? {
            quality: { ...currentJournal.quality, settledResults: [...currentJournal.quality.settledResults.filter(item => item.stepId !== params.stepId),
              { stepId: params.stepId, result: researchQualityStepResultV1Schema.parse(subRes.view.result), provider: subRes.provider, model: subRes.model }].slice(-2),
              ...(responseFailure ? { lastFailure: { ...responseFailure, ...(usage ? { usage: { inputTokens: usage.inputTokens, outputTokens: usage.outputTokens } } : {}) } } : {}) },
          } : {}),
        });
        if (!savedOk) return { kind: 'FENCED_OR_EXPIRED' };
        return {
          kind: 'SETTLED',
          result: subRes.view.result,
          provider: subRes.provider,
          model: subRes.model,
          replayed: false,
        };
      }

      if (subRes.kind === 'WAIT_CAPACITY') {
        const now = Date.now();
        const retryAtMs = Math.max(subRes.retryAtMs, now + 1_000);
        if (
          retryAtMs >= lease.deadlineAt.getTime() - 10_000 ||
          currentJournal.metrics.waitCount >= 8
        ) {
          return { kind: 'CAPACITY_EXHAUSTED', dimension: subRes.dimension };
        }
        const retryAtIso = new Date(retryAtMs).toISOString();
        const { currentIntent: _prevIntent, ...stepWithoutIntent } = claimedStep;
        const waitingStep: ResearchStepRecordV2 = {
          ...stepWithoutIntent,
          ...(subRes.intentConsumed ? {} : { currentIntent: intent }),
          status: 'WAIT_CAPACITY',
          resumeAt: retryAtIso,
          waitDimension: subRes.dimension,
        };
        const waitJournal: ResearchExecutionJournalV2 = {
          ...currentJournal,
          steps: { ...currentJournal.steps, [params.stepId]: waitingStep },
          waitState: {
            stepId: params.stepId,
            resumeAt: retryAtIso,
            dimension: subRes.dimension,
            recordedAt: new Date(now).toISOString(),
          },
          metrics: {
            ...currentJournal.metrics,
            waitCount: currentJournal.metrics.waitCount + 1,
          },
        };
        const savedWait = await persistJournal(waitJournal);
        if (!savedWait) return { kind: 'FENCED_OR_EXPIRED' };
        return { kind: 'WAIT_CAPACITY', retryAt: new Date(retryAtMs), dimension: subRes.dimension, stepId: params.stepId };
      }

      if (subRes.kind === 'REQUEST_TOO_LARGE') {
        const { currentIntent: _dropped, ...resetStep } = claimedStep;
        await persistJournal({
          ...currentJournal,
          steps: { ...currentJournal.steps, [params.stepId]: { ...resetStep, status: 'PENDING', lastReason: subRes.reason } },
        });
        return { kind: 'REQUEST_TOO_LARGE', maxFitTokens: subRes.maxFitTokens };
      }

      if (subRes.kind === 'BLOCKED_UNKNOWN') {
        await persistJournal({
          ...currentJournal,
          lastStopReason: subRes.reason,
          steps: { ...currentJournal.steps, [params.stepId]: { ...claimedStep, status: 'BLOCKED_UNKNOWN', lastReason: subRes.reason } },
        });
        return { kind: 'UNCERTAIN' };
      }

      const { currentIntent: _failedIntent, ...failedBase } = claimedStep;
      if (currentJournal.quality?.contentVersion === 1) {
        const stage = params.phase === 'PLAN' ? 'PLAN' : params.phase === 'ANALYZE' ? 'ANALYZE'
          : params.inputSchema === 'research.review.v1' ? 'REVIEW' : params.stepId.startsWith('report-refine-') ? 'REFINE' : 'SYNTHESIS';
        await persistJournal({ ...currentJournal, quality: { ...currentJournal.quality,
          lastFailure: { version: 1, stage, code: 'PROVIDER_FAILURE' } },
        steps: { ...currentJournal.steps, [params.stepId]: { ...failedBase, status: 'FAILED', lastReason: subRes.reason } },
        lastStopReason: subRes.reason });
      } else await persistJournal({
        ...currentJournal,
        lastStopReason: subRes.reason,
        steps: { ...currentJournal.steps, [params.stepId]: { ...failedBase, status: 'FAILED', lastReason: subRes.reason } },
      });
      return { kind: 'FAILED', reason: subRes.reason };
    };

    const buildSafePartial = (
      subQuestions: ResearchPlanV2['subQuestions'],
      evidence: ResearchEvidenceV1[],
      limitationText: string,
      statusOverride: 'PARTIAL' | 'INSUFFICIENT_EVIDENCE' = 'PARTIAL',
    ): ResearchResultV1 => {
      const artifacts = Object.values(currentJournal.artifacts);
      const validIds = new Set(evidence.map((e) => e.evidenceId));
      const groundedFindings: ResearchResultV1['findings'] = [];
      for (const art of artifacts) {
        for (const c of art.claims) {
          const evIds = c.evidenceIds.filter((id) => validIds.has(id));
          if (c.status === 'SUPPORTED' && evIds.length === 0) continue;
          groundedFindings.push({
            findingId: `f-${groundedFindings.length + 1}`.slice(0, 64),
            questionId: c.questionId,
            claim: c.statement,
            status: evIds.length > 0 ? c.status : 'INSUFFICIENT',
            evidenceIds: evIds,
            scopeOrVersion: c.scopeOrVersion,
          });
        }
      }
      if (groundedFindings.length === 0) {
        for (const q of subQuestions.slice(0, 4)) {
          groundedFindings.push({
            findingId: `f-${groundedFindings.length + 1}`,
            questionId: q.questionId,
            claim: limitationText,
            status: 'INSUFFICIENT',
            evidenceIds: [],
            scopeOrVersion: lease.input.versionConstraint ?? 'N/A',
          });
        }
      }
      return researchResultV1Schema.parse({
        version: 1,
        status: statusOverride,
        summary:
          evidence.length === 0
            ? (lease.input.language === 'vi'
                ? 'Chưa thu thập được nguồn tài liệu công khai đạt chuẩn để kết luận đầy đủ.'
                : 'No qualifying verified public sources were collected to support a complete report.')
            : (lease.input.language === 'vi'
                ? `Đã tổng hợp ${evidence.length} nguồn xác minh nhưng báo cáo chỉ đạt trạng thái một phần: ${limitationText}`
                : `Collected ${evidence.length} verified sources, but synthesis completed only partially: ${limitationText}`),
        findings: groundedFindings.slice(0, RESEARCH_BOUNDS.maxFindings),
        sources: evidence.slice(0, executionBounds.maxSources).map((ev) => ({
          evidenceId: ev.evidenceId,
          publisherKey: ev.publisherKey,
          title: ev.title,
          ...(ev.normalizedUrl ? { url: ev.normalizedUrl } : {}),
          ...(ev.entityId ? { entityId: ev.entityId } : {}),
          retrievedAt: ev.retrievedAt,
          ...(ev.publishedAtOrVersion ? { publishedAtOrVersion: ev.publishedAtOrVersion } : {}),
          rightsRef: ev.rightsRef,
        })),
        conflicts: [],
        limitations: [limitationText.slice(0, 500)],
        asOf: new Date().toISOString(),
        reportMeta: {
          researchMode: effectiveMode,
          generatedAt: new Date().toISOString(),
          ...(currentJournal.qualityVersion === 1 ? { disposition: 'REPORT' } : {}),
        },
      });
    };

    const runDemo = async (brief: ResearchBriefV1, activePlan: ResearchPlanV2): Promise<ResearchRunDisposition> => {
      const bounds = researchLite
        ? (currentJournal.quality?.bounds.boundsVersion === RESEARCH_QUALITY_BOUNDS_V7.boundsVersion
            ? RESEARCH_QUALITY_BOUNDS_V7 : RESEARCH_QUALITY_BOUNDS_V6)
        : RESEARCH_QUALITY_BOUNDS_V5;
      const acceptedBrief = currentJournal.quality?.researchLiteBrief;
      if (researchLite && !acceptedBrief) return this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', currentJournal.evidenceRefs, currentJournal);
      const scope: readonly string[] = APPROVED_PUBLISHER_SCOPE_V2;
      const planStepResult = currentJournal.quality?.settledResults.find(item => item.stepId === 'plan-1')?.result;
      const adaptiveUnmatched = planStepResult && typeof planStepResult === 'object' && 'unmatchedTargetIds' in planStepResult
        && Array.isArray((planStepResult as { unmatchedTargetIds?: unknown }).unmatchedTargetIds)
        ? (planStepResult as { unmatchedTargetIds: unknown[] }).unmatchedTargetIds.filter((id): id is string => typeof id === 'string')
        : undefined;
      const unmatchedTargetSet = new Set<string>(adaptiveUnmatched ?? (brief.targets ?? [])
        .filter((target) => {
          const targetTerms = new Set(normalizedResearchTerms(target.name));
          const hasPublisher = APPROVED_PUBLISHERS.some((publisher) =>
            scope.includes(publisher.publisherKey)
            && (approvedPublisherIdentityTermSets(publisher).some((terms) => terms.every((term) => targetTerms.has(term)))
              || publisher.topicHints?.some((hint) => target.name.toLowerCase().includes(hint.toLowerCase()))));
          const hasSeedsOrCandidates = (lease.input.seeds?.length ?? 0) > 0
            || (currentJournal.quality?.adaptiveCandidateUrls?.length ?? 0) > 0;
          return !hasPublisher && !hasSeedsOrCandidates;
        })
        .map((target) => target.targetId));
      const versionConstraint = lease.input.versionConstraint;
      const targetVersions = new Map(brief.targets!.map(target => [target.targetId,
        inferVersionConstraint(brief.targets!.length === 1 ? versionConstraint : undefined, target.name,
          brief.queryPlan.filter(query => query.targetId === target.targetId).map(query => query.query))]));
      const artifacts = () => Object.values(currentJournal.artifacts);
      const sourceTargets = () => currentJournal.quality!.sourceTargets ?? {};
      const coverage = () => assessResearchGoalCoverage(brief, artifacts(), currentJournal.evidenceRefs);
      const missingGoals = () => brief.goals.filter(goal => {
        const criterionId = `${goal.goalId}:criterion-1`;
        const claimed = new Set(artifacts().flatMap(artifact => {
          const criterion = artifact.goalAssessments?.find(item => item.goalId === goal.goalId)?.criteria
            .find(item => item.criterionId === criterionId && item.state === 'ANSWERED');
          return artifact.claims.flatMap(claim => claim.status === 'SUPPORTED' && claim.targetId
            && claim.questionId === goal.goalId && criterion?.claimIds.includes(claim.claimId)
            ? [claim.targetId] : []);
        }));
        return coverage().some(item => item.goalId === goal.goalId && item.evidenceState === 'CONFLICTING')
          || brief.targets!.some(target => !claimed.has(target.targetId));
      }).map(goal => goal.goalId);

      const collect = async (gap: boolean, goalIds: readonly string[], targetFilterIds?: readonly string[]): Promise<boolean> => {
        if (!(await stillOwned())) return false;
        const afterAnalysis = currentJournal.steps['analyze-1']?.status === 'SETTLED';
        const queries = brief.queryPlan.filter(query => query.goalIds.some(id => goalIds.includes(id))
          && (!targetFilterIds || targetFilterIds.includes(query.targetId!)));
        const indexLimit = gap ? 2 : researchLite ? bounds.maxIndexGets : 4;
        const pageLimit = gap ? 4 : researchLite ? Math.min(bounds.maxSourceGets, bounds.maxSources) : 6;
        const debitIndex = currentJournal.readDebits.length;
        const recordedAt = new Date().toISOString();
        if (!(await persistJournal({ ...currentJournal, cursor: 'ACT',
          discoveryRound: gap ? 2 : 1,
          quality: { ...currentJournal.quality!, gapResearchUsed: gap },
          readDebits: [...currentJournal.readDebits, {
            stepOrdinal: currentJournal.logicalStepOrdinal, actionFingerprint: gap ? 'demo-gap' : 'demo-initial',
            indexGetsUsed: indexLimit, sourceGetsUsed: pageLimit, catalogCallsUsed: 0, recordedAt,
          }],
        }))) return false;
        const readSignal = AbortSignal.any([signal, AbortSignal.timeout(researchLite ? 60_000 : gap ? 12_000 : 23_000)]);
        const indexSignal = AbortSignal.any([readSignal, AbortSignal.timeout(researchLite ? 20_000 : gap ? 4_000 : 8_000)]);
        const searched = new Set(currentJournal.quality!.searchedQueryIds);
        const excluded = new Set([...(currentJournal.failedSourceUrls ?? []), ...currentJournal.evidenceRefs.flatMap(item =>
          item.normalizedUrl ? [item.normalizedUrl] : [])]);
        const mergedSeeds = [...new Set([
          ...(lease.input.seeds ?? []),
          ...(currentJournal.quality?.adaptiveCandidateUrls ?? []),
        ])];
        let indexGets = 0;
        const batches: Array<{ query: ResearchBriefV1['queryPlan'][number]; candidates: ExternalSearchCandidate[] }> = [];
        for (const query of queries) {
          if (indexSignal.aborted) break;
          const publisherFamilies = query.publisherFamilies.filter(key => scope.includes(key));
          if (!publisherFamilies.length) continue;
          const sourceKeys = new Set([...publisherFamilies, ...getApprovedPublishersForFamilies(publisherFamilies, scope)
            .flatMap(publisher => [publisher.publisherKey, publisher.replacesDiscoveryFor])]);
          const matchingSeeds = mergedSeeds.filter(url => {
            const approved = matchApprovedPublisherUrl(url, scope);
            return approved && sourceKeys.has(approved.publisherKey);
          });
          if (query.targetId && unmatchedTargetSet.has(query.targetId) && !matchingSeeds.length) {
            continue;
          }
          const previous = indexGets;
          const searchPlan: ResearchPlanV1 = { version: 1, researchMode: effectiveMode,
            subQuestions: activePlan.subQuestions.filter(question => query.goalIds.includes(question.questionId)),
            queries: [query.query], publisherFamilies, clarificationNeeded: false };
          const entries = await searchIndexFn(searchPlan, {
            policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2, publisherKeys: scope,
            maxIndexGets: Math.max(0, Math.min(1, indexLimit - indexGets)),
            onIndexGet: () => { indexGets++; }, excludeUrls: excluded,
            seeds: matchingSeeds,
            versionConstraint: targetVersions.get(query.targetId!),
          }, indexSignal).catch(() => {
            indexGets = Math.max(indexGets, Math.min(indexLimit, previous + 1));
            return [] as ExternalSearchCandidate[];
          });
          searched.add(query.queryId);
          batches.push({ query, candidates: entries.filter(candidate => candidate.score > 0 && !excluded.has(candidate.normalizedUrl)) });
        }

        // Round-robin by query before deduplication so a prolific publisher cannot occupy the other target's reads.
        const candidates = new Map<string, { candidate: ExternalSearchCandidate; targets: Set<string>; queries: Set<string> }>();
        const ranks = Math.max(0, ...batches.map(batch => batch.candidates.length));
        for (let rank = 0; rank < ranks; rank++) {
          for (const batch of batches) {
            const candidate = batch.candidates[rank];
            if (!candidate) continue;
            const selected = candidates.get(candidate.normalizedUrl) ?? { candidate, targets: new Set<string>(), queries: new Set<string>() };
            selected.targets.add(batch.query.targetId!);
            selected.queries.add(batch.query.query);
            candidates.set(candidate.normalizedUrl, selected);
          }
        }
        const evidence = [...currentJournal.evidenceRefs];
        const bindings = { ...sourceTargets() };
        const newIds: string[] = [];
        let pageGets = 0;
        for (const { candidate, targets, queries: matchedQueries } of candidates.values()) {
          if (readSignal.aborted || pageGets >= pageLimit || evidence.length >= bounds.maxSources) break;
          pageGets++;
          const sourceVersion = targets.size === 1 ? targetVersions.get([...targets][0]!) : versionConstraint;
          const read = await collectExternalFn([candidate], {
            policyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2, publisherKeys: scope,
            maxSourceGets: 1, maxWireBytes: 512 * 1024, maxDecodedBytes: 2 * 1024 * 1024,
            maxChars: 24_000, maxExcerptChars: bounds.boundsVersion === RESEARCH_QUALITY_BOUNDS_V7.boundsVersion ? 2_400 : 1_600,
            versionConstraint: sourceVersion,
            queryTokens: [...new Set((researchLite
              ? tokenizeResearchTermsV2([acceptedBrief!.goal, ...acceptedBrief!.focusQuestions, ...matchedQueries].join(' '))
              : [...matchedQueries].flatMap(tokenizeResearchTerms)))],
          }, readSignal).catch(() => ({ evidence: [], failedUrls: [], sourceGets: 1 }));
          const item = researchEvidenceV1Schema.safeParse(read.evidence[0]);
          const relevantTargets = item.success && researchLite
            ? [...targets].filter(targetId => {
                const target = brief.targets?.find(value => value.targetId === targetId);
                return target && isResearchLiteEvidenceForTarget(item.data, target, scope);
              })
            : [...targets];
          if (!item.success || !item.data.excerpt || item.data.stale || !relevantTargets.length
            || !isResearchEvidenceProviderExportable(item.data, Date.now(), scope)
            || evidence.some(existing => existing.evidenceId === item.data.evidenceId || existing.contentHash === item.data.contentHash)) {
            excluded.add(candidate.normalizedUrl);
            continue;
          }
          evidence.push(item.data);
          bindings[item.data.evidenceId] = relevantTargets;
          newIds.push(item.data.evidenceId);
        }
        return persistJournal({ ...currentJournal, cursor: 'OBSERVE', evidenceRefs: evidence,
          failedSourceUrls: [...excluded].slice(-64),
          quality: { ...currentJournal.quality!, sourceTargets: bindings, searchedQueryIds: [...searched],
            ...(gap && afterAnalysis ? { gapEvidenceIds: newIds } : {}) },
          readDebits: currentJournal.readDebits.map((debit, index) => index === debitIndex
            ? { ...debit, indexGetsUsed: indexGets, sourceGetsUsed: pageGets } : debit),
        });
      };

      const analyze = async (stepId: string, refs: ResearchEvidenceV1[], goalIds: string[]): Promise<ResearchRunDisposition | undefined> => {
        const previous = currentJournal.steps[stepId];
        if (currentJournal.artifacts[stepId] || previous?.status === 'FAILED' || !refs.length || !goalIds.length) return;
        const subQuestions = activePlan.subQuestions.filter(question => goalIds.includes(question.questionId));
        const base = {
          goal: lease.input.goal, language: lease.input.language, researchMode: effectiveMode, asOf: currentJournal.asOf,
          ...(versionConstraint ? { versionConstraint } : {}), subQuestions, questionIds: goalIds, evidenceRefs: refs,
          sourceTargets: Object.fromEntries(refs.map(item => [item.evidenceId, sourceTargets()[item.evidenceId]])),
        };
        const basisHash = serviceBodyHash(base);
        const result = await executeV2Step({ stepId, phase: 'ANALYZE', inputSchema: 'research.analyze.v2',
          inputPayload: { ...base, stepId, basisHash }, dependencyIds: ['plan-1'], questionIds: goalIds,
          maxOutputTokens: bounds.analyzeOutputTokens });
        if (result.kind === 'WAIT_CAPACITY') return { ...result, usageJournal: currentJournal };
        if (result.kind === 'UNCERTAIN') return 'UNCERTAIN';
        if (result.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
        if (result.kind !== 'SETTLED') return;
        const raw = (result.result as { artifact?: object } | undefined)?.artifact ?? result.result;
        const parsed = researchStepArtifactV2Schema.safeParse({ ...(raw as object), stepId, basisHash, phase: 'ANALYZE',
          provider: result.provider, model: result.model });
        const evidenceIds = new Set(refs.map(item => item.evidenceId));
        const questionIds = new Set(goalIds);
        const validClaims = parsed.success ? parsed.data.claims.filter(claim => claim.targetId
          && claim.evidenceIds.every(id => sourceTargets()[id]?.includes(claim.targetId!))
          && claim.locators.length > 0
          && validateResearchStepArtifactV2({ ...parsed.data, claims: [claim] }, evidenceIds, questionIds, refs,
            targetVersions.get(claim.targetId)).valid) : [];
        const artifact: ResearchStepArtifactV2 = parsed.success ? {
          ...parsed.data, claims: validClaims, searchedQueryIds: currentJournal.quality!.searchedQueryIds,
        } : { stepId, phase: 'ANALYZE', basisHash, questionIds: goalIds, claims: [], coverage: {}, limitations: [],
          validatedAt: currentJournal.asOf, provider: result.provider, model: result.model };
        return (await persistJournal({ ...currentJournal, artifacts: { ...currentJournal.artifacts, [stepId]: artifact } }))
          ? undefined : isExpired() ? 'EXPIRED' : 'FENCED';
      };

      const allGoals = brief.goals.map(goal => goal.goalId);
      if (researchLite) {
        if (!currentJournal.steps['report-synth'] && !currentJournal.resultCandidate
          && currentJournal.discoveryRound === 0 && !(await collect(false, allGoals))) return 'FENCED';
        if (!criterionEvidenceV2 && bounds.boundsVersion === RESEARCH_QUALITY_BOUNDS_V7.boundsVersion
          && !currentJournal.steps['report-synth'] && !currentJournal.resultCandidate
          && currentJournal.discoveryRound === 1) {
          const coveredTargets = new Set(Object.values(sourceTargets()).flat());
          const uncoveredTargetIds = (brief.targets ?? [])
            .filter(target => !coveredTargets.has(target.targetId) && !unmatchedTargetSet.has(target.targetId))
            .map(target => target.targetId);
          if (uncoveredTargetIds.length > 0 && lease.deadlineAt.getTime() - Date.now() > bounds.synthTimeoutMs + 45_000) {
            if (!(await collect(true, allGoals, uncoveredTargetIds))) return 'FENCED';
          }
        }
        let selectedExcerpts = currentJournal.evidenceRefs;
        let criterionPacketHash: string | undefined;
        if (criterionEvidenceV2) {
          const config = currentJournal.quality!.criterionEvidenceV2!;
          const packet = buildCriterionEvidenceV2VerifierPacket({ config, evidence: selectedExcerpts,
            allowedPublisherKeys: scope, asOf: currentJournal.asOf });
          if (!packet) return this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', currentJournal.evidenceRefs, currentJournal);
          const eligibleEvidenceIds = new Set(packet.evidence.map(item => item.id));
          selectedExcerpts = selectedExcerpts.filter(item => eligibleEvidenceIds.has(item.evidenceId));
          criterionPacketHash = hashCriterionEvidencePacket(packet);
          const persistedHash = currentJournal.quality!.criterionEvidenceV2PacketHash;
          if (persistedHash && persistedHash !== criterionPacketHash) {
            return this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', currentJournal.evidenceRefs, currentJournal);
          }
          if (!persistedHash && currentJournal.steps['report-synth']) {
            return this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', currentJournal.evidenceRefs, currentJournal);
          }
        }
        if (!currentJournal.steps['report-synth'] && !currentJournal.resultCandidate) {
          if (criterionEvidenceV2 || selectedExcerpts.length > 0) {
            if (!(await persistJournal({ ...currentJournal, cursor: 'SYNTHESIZE', quality: { ...currentJournal.quality!,
              selectedAnchorIds: selectedExcerpts.map(item => item.evidenceId),
              ...(criterionPacketHash ? { criterionEvidenceV2PacketHash: criterionPacketHash } : {}) } }))) return 'FENCED';
          }
          if (selectedExcerpts.length > 0) {
            const result = await executeV2Step({
              stepId: 'report-synth', phase: 'SYNTH', inputSchema: 'research.synthesize.v2',
              inputPayload: { goal: acceptedBrief!.goal, language: acceptedBrief!.language, researchMode: effectiveMode,
                asOf: currentJournal.asOf, subQuestions: activePlan.subQuestions, artifacts: [], selectedExcerpts,
                researchLiteBrief: acceptedBrief!,
                sourceTargets: Object.fromEntries(selectedExcerpts.map(item => [item.evidenceId, sourceTargets()[item.evidenceId]])),
                ...(currentJournal.quality?.unapprovedCandidateDomains?.length
                  ? { unapprovedCandidateDomains: currentJournal.quality.unapprovedCandidateDomains } : {}),
                ...(criterionPacketHash ? { criterionEvidenceV2PacketHash: criterionPacketHash } : {}) },
              maxOutputTokens: bounds.synthOutputTokens, dependencyIds: [], questionIds: allGoals,
            });
            if (result.kind === 'WAIT_CAPACITY') return { ...result, usageJournal: currentJournal };
            if (result.kind === 'UNCERTAIN') return 'UNCERTAIN';
            if (result.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
            if (result.kind !== 'SETTLED') return this.commitTerminalFailed(lease,
              result.kind === 'CAPACITY_EXHAUSTED' ? 'PROVIDER_QUOTA_EXHAUSTED' : 'PROVIDER_TEMPORARILY_UNAVAILABLE',
              currentJournal.evidenceRefs, currentJournal);
          }
        }
        const settled = currentJournal.quality!.settledResults.find(item => item.stepId === 'report-synth')?.result;
        const response = criterionEvidenceV2
          ? settled && 'criterionEvidenceV2' in settled ? settled.criterionEvidenceV2 : undefined
          : settled && 'researchLite' in settled ? settled.researchLite : undefined;
        const finalBrief = { ...acceptedBrief!, ...(brief.targets?.length ? { targets: brief.targets } : {}) };
        const finalized = criterionEvidenceV2
          ? finalizeCriterionEvidenceV2Report({ brief: finalBrief, evidence: currentJournal.evidenceRefs, response,
            allowedPublisherKeys: scope, asOf: currentJournal.asOf, researchMode: effectiveMode, expectedPacketHash: criterionPacketHash })
          : finalizeResearchLiteReport({ brief: finalBrief, evidence: currentJournal.evidenceRefs, response,
            allowedPublisherKeys: scope, asOf: currentJournal.asOf, researchMode: effectiveMode, sourceTargets: sourceTargets(),
            ...(currentJournal.quality?.unapprovedCandidateDomains?.length
              ? { unapprovedCandidateDomains: currentJournal.quality.unapprovedCandidateDomains } : {}) });
        if (!finalized.valid || currentJournal.resultCandidate
          && serviceBodyHash(currentJournal.resultCandidate) !== serviceBodyHash(finalized.result)) {
          return this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', currentJournal.evidenceRefs, currentJournal);
        }
        if (!(await persistJournal({ ...currentJournal, cursor: 'SYNTHESIZE', resultCandidate: finalized.result,
          quality: { ...currentJournal.quality!, goalCoverage: [],
            ...(criterionEvidenceV2 && 'verification' in finalized ? { criterionEvidenceV2Verification: finalized.verification } : {}),
            drafts: [{ stepId: 'report-synth', hash: serviceBodyHash(finalized.result.reportText ?? finalized.result.summary), score: 0,
              reportText: finalized.result.reportText ?? finalized.result.summary }] } }))) return 'FENCED';
        return this.commitTerminal(lease, finalized.result.status === 'COMPLETE' ? 'COMPLETED' : 'PARTIAL',
          finalized.result.status === 'INSUFFICIENT_EVIDENCE' ? 'INSUFFICIENT_EVIDENCE' : 'SYNTHESIS_VALIDATION_PARTIAL',
          finalized.result, currentJournal.evidenceRefs, traceId, currentJournal);
      }
      const hasReserveForGap = () => lease.deadlineAt.getTime() - Date.now() > 12_000
        + bounds.analyzeTimeoutMs + bounds.synthTimeoutMs + 30_000
        && currentJournal.metrics.generateCalls + 2 <= bounds.maxGenerateCalls;
      if (!currentJournal.steps['report-synth'] && !currentJournal.resultCandidate) {
        if (currentJournal.discoveryRound === 0 && !(await collect(false, allGoals))) return 'FENCED';
        if (currentJournal.discoveryRound === 1 && !currentJournal.evidenceRefs.length && hasReserveForGap()
          && !(await collect(true, allGoals))) return 'FENCED';
        const first = currentJournal.evidenceRefs.filter(item => !currentJournal.quality?.gapEvidenceIds?.includes(item.evidenceId));
        const firstDisposition = await analyze('analyze-1', first, allGoals);
        if (firstDisposition) return firstDisposition;
        const gaps = missingGoals();
        if (gaps.length && currentJournal.discoveryRound === 1 && hasReserveForGap()
          && !(await collect(true, gaps))) return 'FENCED';
        const gapEvidence = currentJournal.evidenceRefs.filter(item => currentJournal.quality?.gapEvidenceIds?.includes(item.evidenceId));
        if (currentJournal.artifacts['analyze-1'] && gapEvidence.length && gaps.length
          && currentJournal.discoveryRound === 2 && !currentJournal.artifacts['analyze-gap-1'] && hasReserveForGap()) {
          const gapDisposition = await analyze('analyze-gap-1', gapEvidence, gaps);
          if (gapDisposition) return gapDisposition;
        }
      }

      const evidence = currentJournal.evidenceRefs;
      const goalContext = selectResearchContextForGoals({ brief, evidence, artifacts: artifacts(), coverage: coverage(), maxInputTokens: 8_000 });
      const selected = new Map(goalContext.goalPackets.flatMap(goal => goal.anchors.map(anchor => [anchor.evidenceId, anchor.excerpt] as const)));
      const selectedExcerpts = evidence.filter(item => selected.has(item.evidenceId)).map(item => ({ ...item, excerpt: selected.get(item.evidenceId)! }));
      if (!currentJournal.resultCandidate && currentJournal.steps['report-synth']?.status !== 'SETTLED'
        && currentJournal.steps['report-synth']?.status !== 'FAILED' && artifacts().some(artifact => artifact.claims.length)) {
        if (!(await persistJournal({ ...currentJournal, cursor: 'SYNTHESIZE', quality: { ...currentJournal.quality!,
          selectedAnchorIds: [...selected.keys()], omissions: goalContext.omissions } }))) return 'FENCED';
        const result = await executeV2Step({ stepId: 'report-synth', phase: 'SYNTH', inputSchema: 'research.synthesize.v2',
          inputPayload: { goal: lease.input.goal, language: lease.input.language, researchMode: effectiveMode,
            ...(lease.input.additionalContext ? { additionalContext: lease.input.additionalContext } : {}),
            ...(versionConstraint ? { versionConstraint } : {}), asOf: currentJournal.asOf,
            subQuestions: activePlan.subQuestions, artifacts: [], goalContext, selectedExcerpts,
            sourceTargets: Object.fromEntries(selectedExcerpts.map(item => [item.evidenceId, sourceTargets()[item.evidenceId]])) },
          maxOutputTokens: bounds.synthOutputTokens, dependencyIds: Object.keys(currentJournal.artifacts), questionIds: allGoals });
        if (result.kind === 'WAIT_CAPACITY') return { ...result, usageJournal: currentJournal };
        if (result.kind === 'UNCERTAIN') return 'UNCERTAIN';
        if (result.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
      }
      const settled = currentJournal.quality!.settledResults.find(item => item.stepId === 'report-synth')?.result;
      const finalized = finalizeResearchStructuredReport({ brief, evidence, artifacts: artifacts(), goalContext, sourceTargets: sourceTargets(),
        allowedPublisherKeys: scope, reportSections: settled && 'reportSections' in settled ? settled.reportSections : undefined,
        researchMode: effectiveMode, versionConstraint, outputProfile: activePlan.outputProfile, asOf: currentJournal.asOf });
      if (!finalized.valid || currentJournal.resultCandidate
        && serviceBodyHash(currentJournal.resultCandidate) !== serviceBodyHash(finalized.result)) {
        return this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', evidence, currentJournal);
      }
      const reportText = finalized.result.reportText;
      if (!(await persistJournal({ ...currentJournal, cursor: 'SYNTHESIZE', resultCandidate: finalized.result,
        quality: { ...currentJournal.quality!, goalCoverage: finalized.goalCoverage,
          drafts: reportText ? [{ stepId: 'report-synth', hash: serviceBodyHash(reportText), score: 0, reportText }] : [] } }))) return 'FENCED';
      return this.commitTerminal(lease, finalized.result.status === 'COMPLETE' ? 'COMPLETED' : 'PARTIAL',
        finalized.result.status === 'COMPLETE' ? undefined : finalized.result.status === 'INSUFFICIENT_EVIDENCE'
          ? 'INSUFFICIENT_EVIDENCE' : 'SYNTHESIS_VALIDATION_PARTIAL', finalized.result, evidence, traceId, currentJournal);
    };

    // --- 1. PLAN ---
    let plan: ResearchPlanV2 | null = currentJournal.plan;
    if (!plan && researchLite) {
      const acceptedBrief = currentJournal.quality?.researchLiteBrief;
      if (!acceptedBrief) return this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', currentJournal.evidenceRefs, currentJournal);
      const fastPlan = buildResearchLitePlan(acceptedBrief, APPROVED_PUBLISHER_SCOPE_V2);
      const isV7 = currentJournal.quality?.bounds.boundsVersion === RESEARCH_QUALITY_BOUNDS_V7.boundsVersion;
      let adaptiveCandidateUrls: string[] | undefined;
      let unapprovedCandidateDomains: string[] | undefined;
      if (!criterionEvidenceV2 && isV7 && shouldUseAdaptivePlan(acceptedBrief, fastPlan, lease.input, APPROVED_PUBLISHER_SCOPE_V2)) {
        const planInput = {
          goal: acceptedBrief.goal,
          ...(lease.input.additionalContext ? { additionalContext: lease.input.additionalContext } : {}),
          language: acceptedBrief.language,
          researchMode: effectiveMode,
          ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
          ...(lease.input.asOf ? { asOf: lease.input.asOf } : {}),
          ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
          allowedPublishers: APPROVED_PUBLISHER_SCOPE_V2,
        };
        const planStep = await executeV2Step({
          stepId: 'plan-1',
          phase: 'PLAN',
          inputSchema: 'research.plan.v2',
          inputPayload: planInput,
          maxOutputTokens: currentJournal.quality?.bounds.planOutputTokens ?? RESEARCH_QUALITY_BOUNDS_V7.planOutputTokens,
        });
        if (planStep.kind === 'WAIT_CAPACITY') {
          return { kind: 'WAIT_CAPACITY', retryAt: planStep.retryAt, dimension: planStep.dimension, stepId: planStep.stepId, usageJournal: currentJournal };
        }
        if (planStep.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
        if (planStep.kind === 'UNCERTAIN') return 'UNCERTAIN';
        if (planStep.kind === 'SETTLED' && planStep.result && typeof planStep.result === 'object' && !Array.isArray(planStep.result)) {
          const resultObj = planStep.result as { plan?: unknown; candidateUrls?: unknown };
          const parsedRawPlan = researchQualityPlanV2Schema.safeParse(resultObj.plan);
          if (parsedRawPlan.success) {
            try {
              plan = alignAdaptivePlanToAcceptedBrief(parsedRawPlan.data, acceptedBrief);
              const urls = Array.isArray(resultObj.candidateUrls)
                ? resultObj.candidateUrls.filter((item): item is string => typeof item === 'string') : [];
              const approvedUrls: string[] = [];
              const unapprovedHosts: string[] = [];
              for (const url of urls) {
                if (matchApprovedPublisherUrl(url, APPROVED_PUBLISHER_SCOPE_V2)) {
                  approvedUrls.push(url);
                } else {
                  try {
                    const parsedUrl = new URL(url);
                    if (parsedUrl.protocol === 'https:' && parsedUrl.hostname) {
                      unapprovedHosts.push(parsedUrl.hostname.toLowerCase());
                    }
                  } catch {
                    // ignore malformed candidate URL
                  }
                }
              }
              adaptiveCandidateUrls = [...new Set(approvedUrls)].slice(0, 6);
              unapprovedCandidateDomains = [...new Set(unapprovedHosts)].slice(0, 8);
            } catch {
              plan = null;
            }
          }
        }
      }
      if (!plan) {
        plan = fastPlan;
      }
      if (!(await persistJournal({ ...currentJournal, cursor: 'ACT', plan,
        quality: {
          ...currentJournal.quality!,
          brief: plan.brief,
          ...(adaptiveCandidateUrls?.length ? { adaptiveCandidateUrls } : {}),
          ...(unapprovedCandidateDomains?.length ? { unapprovedCandidateDomains } : {}),
        } }))) return isExpired() ? 'EXPIRED' : 'FENCED';
    }
    if (!plan) {
      const planInput = {
        goal: lease.input.goal,
        ...(lease.input.additionalContext ? { additionalContext: lease.input.additionalContext } : {}),
        language: lease.input.language,
        researchMode: effectiveMode,
        ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
        ...(lease.input.asOf ? { asOf: lease.input.asOf } : {}),
        ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
        allowedPublishers: demo ? APPROVED_PUBLISHER_SCOPE_V2
          : vibiAuthorization?.allowedPublisherKeys ?? APPROVED_PUBLISHERS.map((p) => p.publisherKey),
      };
      const planStep = await executeV2Step({
        stepId: 'plan-1',
        phase: 'PLAN',
        inputSchema: 'research.plan.v2',
        inputPayload: planInput,
        maxOutputTokens: currentJournal.quality?.bounds.planOutputTokens ?? executionBounds.planOutputTokens,
      });
      if (planStep.kind === 'WAIT_CAPACITY') {
        return { kind: 'WAIT_CAPACITY', retryAt: planStep.retryAt, dimension: planStep.dimension, stepId: planStep.stepId, usageJournal: currentJournal };
      }
      if (planStep.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
      if (planStep.kind === 'UNCERTAIN') return 'UNCERTAIN';
      if (planStep.kind === 'CAPACITY_EXHAUSTED' || planStep.kind === 'FAILED' || planStep.kind === 'REQUEST_TOO_LARGE') {
        return this.commitTerminalFailed(
          lease,
          planStep.kind === 'CAPACITY_EXHAUSTED' ? 'PROVIDER_QUOTA_EXHAUSTED' : 'PROVIDER_TEMPORARILY_UNAVAILABLE',
          [],
          currentJournal,
        );
      }
      const rawPlan =
        planStep.result && typeof planStep.result === 'object' && !Array.isArray(planStep.result) && 'plan' in planStep.result
          ? (planStep.result as { plan: unknown }).plan
          : planStep.result;
      const planSchema = currentJournal.qualityVersion === 1 ? researchQualityPlanV2Schema.refine(
        candidate => !candidate.brief || candidate.brief.language === lease.input.language,
        { path: ['brief', 'language'], message: 'Brief language must match the accepted request' },
      ) : researchLegacyPlanV2Schema;
      let planDiagnosticResult: unknown = planStep.result;
      let parsedPlan = planSchema.safeParse(rawPlan);
      if (!parsedPlan.success && currentJournal.qualityVersion === 1 && !demo) {
        const repaired = await executeV2Step({
          stepId: 'plan-repair', phase: 'PLAN', inputSchema: 'research.plan.v2',
          inputPayload: { ...planInput, repairFeedback: getResearchPlanRepairFeedback(rawPlan)
            ?? getResearchPlanRepairFeedback(researchPlanValidationFailure('INVALID_SCHEMA', parsedPlan.error.issues)) },
          maxOutputTokens: currentJournal.quality!.bounds.planOutputTokens,
          dependencyIds: ['plan-1'],
        });
        if (repaired.kind === 'WAIT_CAPACITY') return { kind: 'WAIT_CAPACITY', retryAt: repaired.retryAt,
          dimension: repaired.dimension, stepId: repaired.stepId, usageJournal: currentJournal };
        if (repaired.kind === 'UNCERTAIN') return 'UNCERTAIN';
        if (repaired.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
        if (repaired.kind !== 'SETTLED') return this.commitTerminalFailed(lease,
          repaired.kind === 'CAPACITY_EXHAUSTED' ? 'PROVIDER_QUOTA_EXHAUSTED' : 'PROVIDER_TEMPORARILY_UNAVAILABLE', [], currentJournal);
        const repairedRaw = repaired.result && typeof repaired.result === 'object' && 'plan' in repaired.result
          ? repaired.result.plan : repaired.result;
        planDiagnosticResult = repaired.result;
        parsedPlan = planSchema.safeParse(repairedRaw);
      }
      if (!parsedPlan.success) {
        if (currentJournal.quality?.contentVersion === 1) {
          const diagnostic = researchQualityStepResultV1Schema.safeParse(planDiagnosticResult);
          if (!(diagnostic.success && 'failure' in diagnostic.data)) {
            const code = parsedPlan.error.issues.some(issue => issue.code === 'custom') ? 'VALIDATION_FAILURE' : 'SCHEMA_MISMATCH';
            await persistJournal({ ...currentJournal, quality: { ...currentJournal.quality,
              lastFailure: { version: 1, stage: 'PLAN', code } } });
          }
          return this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', [], currentJournal);
        }
        return this.commitTerminalFailed(lease, 'PROVIDER_TEMPORARILY_UNAVAILABLE', [], currentJournal);
      }
      plan = parsedPlan.data;
      const savedPlan = await persistJournal({
        ...currentJournal,
        cursor: 'ACT',
        plan,
        ...(currentJournal.quality && plan.brief ? { quality: { ...currentJournal.quality, brief: plan.brief } } : {}),
      });
      if (!savedPlan) return isExpired() ? 'EXPIRED' : 'FENCED';
    }

    if (plan.clarificationNeeded && plan.clarificationPrompt) {
      const clarifyResult = buildSafePartial(plan.subQuestions, [], plan.clarificationPrompt, 'PARTIAL');
      return this.commitTerminal(lease, 'PARTIAL', 'CLARIFICATION_REQUIRED', clarifyResult, [], traceId, currentJournal);
    }

    effectiveMode = plan.researchMode;
    if (demo || researchLite) {
      const brief = plan.brief;
      const maxGoals = researchLite ? RESEARCH_QUALITY_BOUNDS_V7.maxGoals : RESEARCH_QUALITY_BOUNDS_V5.maxGoals;
      const maxQueries = researchLite ? RESEARCH_QUALITY_BOUNDS_V7.maxQueries : RESEARCH_QUALITY_BOUNDS_V5.maxQueries;
      const eachTargetCovered = brief?.targets?.every(target =>
        brief.queryPlan.some(query => query.targetId === target.targetId)) ?? false;
      const fullCartesianRequired = (brief?.goals.length ?? 0) * (brief?.targets?.length ?? 0) <= maxQueries;
      const cartesianCovered = !fullCartesianRequired || (brief?.goals.every(goal => brief.targets!.every(target =>
        brief.queryPlan.some(query => query.targetId === target.targetId && query.goalIds.includes(goal.goalId)))) ?? false);
      if (!brief?.targets?.length || brief.targets.length > 2 || brief.goals.length > maxGoals
        || brief.goals.some(goal => goal.answerCriteria.length !== 1)
        || brief.queryPlan.length > maxQueries || brief.queryPlan.some(query => !query.targetId || query.goalIds.length !== 1)
        || !eachTargetCovered || !cartesianCovered) {
        return this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', [], currentJournal);
      }
      return runDemo(brief, plan);
    }
    const outputProfile = plan.outputProfile;
    const routeEval = await this.capabilityService.evaluateCapabilityRoutes?.('research-text').catch(() => undefined);
    const synthPin = deps.resolveProviderPin?.({ stepId: 'synth-fast', phase: 'SYNTH' });
    const analyzePin = deps.resolveProviderPin?.({ stepId: 'analyze-1', phase: 'ANALYZE' });
    const isHighCapacity =
      synthPin !== 'groq' &&
      analyzePin !== 'groq' &&
      Boolean(
        routeEval?.routes.some(
          (r) =>
            r.capacityState === 'AVAILABLE' &&
            (['deepseek', 'vibi'].includes(r.provider) ||
              (r.provider === 'openai-compatible' && !r.profile.freeTier)),
        ),
      );
    const excerptChars = isHighCapacity ? 3_500 : 2_000;
    const analyzeMaxOutput = isHighCapacity
      ? executionBounds.analyzeOutputTokens
      : executionBounds.groqAnalyzeOutputTokens;
    const synthMaxOutput = isHighCapacity
      ? executionBounds.synthOutputTokens
      : executionBounds.groqSynthOutputTokens;

    // --- 2. RETRIEVE & VERIFY (Deterministic, zero LLM calls, durable checkpoint) ---
    let evidence: ResearchEvidenceV1[] = vibiAuthorization
      ? filterVibiResearchEvidence(currentJournal.evidenceRefs, vibiAuthorization.allowedPublisherKeys)
      : [...currentJournal.evidenceRefs];
    const allowedPublishers = new Set(vibiAuthorization?.allowedPublisherKeys ?? APPROVED_PUBLISHERS.map((p) => p.publisherKey));
    const fallbackFamilies = inferPublisherFamiliesFromGoal(
      lease.input.goal,
      lease.input.seeds ?? [],
      effectiveMode,
      lease.input.constraints,
    );
    const publisherFamilies = plan.publisherFamilies.filter((p) => allowedPublishers.has(p));
    const inferredBriefFamilies = currentJournal.quality?.brief ? inferPublisherFamiliesFromGoal(
      lease.input.goal, [...(lease.input.seeds ?? []), ...plan.queries,
        ...currentJournal.quality.brief.goals.flatMap(goal => goal.evidenceNeeds)], effectiveMode, lease.input.constraints,
    ) : [];
    const briefFamilies = inferredBriefFamilies.length === APPROVED_PUBLISHERS.length
      && APPROVED_PUBLISHERS.every(publisher => inferredBriefFamilies.includes(publisher.publisherKey)) ? [] : inferredBriefFamilies;
    const resolvedFamilies = currentJournal.quality?.brief
      ? [...new Set([...briefFamilies, ...(publisherFamilies.length ? publisherFamilies : fallbackFamilies)])]
        .filter(publisher => allowedPublishers.has(publisher)).slice(0, 8)
      : publisherFamilies.length ? publisherFamilies : fallbackFamilies.filter(publisher => allowedPublishers.has(publisher));

    const effectiveVersionConstraint = inferVersionConstraint(
      lease.input.versionConstraint,
      lease.input.goal,
      plan.queries,
    );

    const runBoundedRetrieval = async (
      searchPlan: ResearchPlanV1,
      extraCandidates: ExternalSearchCandidate[],
      excludeUrls: ReadonlySet<string>,
      targetQuestions: ResearchPlanV2['subQuestions'],
      includeCatalog: boolean,
    ): Promise<{
      newEvidence: ResearchEvidenceV1[];
      candidates: ExternalSearchCandidate[];
      indexGets: number;
      sourceGets: number;
      catalogFound: boolean;
    }> => {
      if (currentJournal.quality?.executionStopReason) return { newEvidence: [], candidates: [], indexGets: 0, sourceGets: 0, catalogFound: false };
      excludeUrls = new Set([...excludeUrls, ...(currentJournal.failedSourceUrls ?? [])]);
      const used = currentJournal.readDebits.reduce((sum, debit) => ({
        index: sum.index + debit.indexGetsUsed, source: sum.source + debit.sourceGetsUsed,
        catalog: sum.catalog + debit.catalogCallsUsed,
      }), { index: 0, source: 0, catalog: 0 });
      const githubReader = deps.discoverGitHub ?? (!deps.searchIndex && !deps.collectExternal && currentJournal.providerPin && !vibiAuthorization ? discoverGitHubEvidence : undefined);
      const githubHint = (lease.input.seeds ?? []).map(githubRepositoryQueryHint).find(Boolean);
      const githubReserve = githubReader && githubHint ? 2 : 0;
      const indexAllowance = Math.max(0, Math.min(currentJournal.qualityVersion === 1 ? 4 : executionBounds.maxIndexGets, executionBounds.maxIndexGets - used.index));
      const sourceAllowance = Math.max(0, Math.min(excludeUrls.size === 0 ? 8 : 6,
        executionBounds.maxSourceGets - used.source, executionBounds.maxSources - evidence.length));
      const collectCatalog = includeCatalog && used.catalog < executionBounds.maxCatalogCalls;
      const debitIndex = currentJournal.readDebits.length;
      // Reserve before I/O so a crash cannot grant the same read budget again.
      if (!(await persistJournal({ ...currentJournal, readDebits: [...currentJournal.readDebits, {
        stepOrdinal: currentJournal.logicalStepOrdinal, actionFingerprint: `v2-read-${debitIndex}`,
        indexGetsUsed: indexAllowance, sourceGetsUsed: sourceAllowance, catalogCallsUsed: collectCatalog ? 1 : 0,
        recordedAt: new Date().toISOString(),
      }] }))) throw new Error('RESEARCH_READ_FENCED');
      if (currentJournal.quality?.executionStopReason) return { newEvidence: [], candidates: [], indexGets: 0, sourceGets: 0, catalogFound: false };
      let indexGets = 0;
      const retrievalBudgetMs = Math.max(4_000,
        Math.min(RESEARCH_GRAPH_BOUNDS.readTimeoutMs * 3, lease.deadlineAt.getTime() - Date.now() - 5_000));
      const collectSignal = AbortSignal.any([signal, AbortSignal.timeout(retrievalBudgetMs)]);
      // Discovery must leave time to open and verify the actual sources.
      const discoverySignal = AbortSignal.any([collectSignal, AbortSignal.timeout(Math.floor(retrievalBudgetMs / 3))]);
      if (currentJournal.quality?.brief) {
        const executedQueries = currentJournal.quality.brief.queryPlan.filter(query => searchPlan.queries.includes(query.query)).map(query => query.queryId);
        if (!(await persistJournal({ ...currentJournal, quality: { ...currentJournal.quality,
          searchedQueryIds: [...new Set([...currentJournal.quality.searchedQueryIds, ...executedQueries])] } }))) throw new Error('RESEARCH_READ_FENCED');
      }
      if (currentJournal.quality?.executionStopReason) return { newEvidence: [], candidates: [], indexGets: 0, sourceGets: 0, catalogFound: false };
      const searchCandidates = await searchIndexFn(
        searchPlan,
        {
          policyVersion: PUBLISHER_INDEX_POLICY_VERSION,
          maxIndexGets: Math.max(0, indexAllowance - githubReserve),
          onIndexGet: () => { indexGets += 1; },
          ...(effectiveVersionConstraint ? { versionConstraint: effectiveVersionConstraint } : {}),
          seeds: excludeUrls.size === 0 ? (lease.input.seeds ?? []) : [],
          excludeUrls,
        },
        discoverySignal,
      ).catch(() => { indexGets = indexAllowance; return [] as ExternalSearchCandidate[]; });

      const mergedCandidatesMap = new Map<string, ExternalSearchCandidate>();
      for (const candidate of [...searchCandidates, ...extraCandidates]) {
        if (vibiAuthorization && !allowedPublishers.has(candidate.publisherKey)) continue;
        if (excludeUrls.has(candidate.normalizedUrl)) continue;
        const prev = mergedCandidatesMap.get(candidate.normalizedUrl);
        if (!prev || candidate.score > prev.score) {
          mergedCandidatesMap.set(candidate.normalizedUrl, candidate);
        }
      }
      const allCandidates = [...mergedCandidatesMap.values()];
      const balancedCandidates = selectBalancedCandidatesForQuestions(
        allCandidates,
        targetQuestions,
        executionBounds.maxSourceGets * 2,
        excludeUrls,
      );

      const queryTokens = [
        ...new Set([
          ...searchPlan.queries.flatMap(tokenizeResearchTerms),
          ...targetQuestions.flatMap((q) => tokenizeResearchTerms(q.question)),
          ...tokenizeResearchTerms(lease.input.goal),
          ...(effectiveVersionConstraint ? tokenizeResearchTerms(effectiveVersionConstraint) : []),
        ]),
      ];

      const [extResult, catEvidence] = await Promise.all([
        collectExternalFn(
          balancedCandidates,
          {
            policyVersion: PUBLISHER_INDEX_POLICY_VERSION,
            maxWireBytes: 512 * 1024,
            maxDecodedBytes: 2 * 1024 * 1024,
            maxChars: 24_000,
            maxExcerptChars: excerptChars,
            maxSourceGets: Math.max(0, sourceAllowance - githubReserve),
            queryTokens,
            excludeUrls,
            ...(effectiveVersionConstraint ? { versionConstraint: effectiveVersionConstraint } : {}),
          },
          collectSignal,
        ).catch(() => ({ evidence: [] as ResearchEvidenceV1[], failedUrls: [], sourceGets: sourceAllowance })),
        collectCatalog
          ? collectCatalogFn(searchPlan, lease.input.goal, collectSignal).catch(() => [] as ResearchEvidenceV1[])
          : Promise.resolve([] as ResearchEvidenceV1[]),
      ]);

      let githubSourceGets = 0;
      const githubEvidence = githubReader && (githubHint || extResult.evidence.length === 0 && catEvidence.length === 0)
        ? await githubReader(githubHint ?? searchPlan.queries[0] ?? lease.input.goal, {
          queryTokens,
          maxIndexGets: Math.max(0, indexAllowance - indexGets), maxSourceGets: Math.max(0, sourceAllowance - extResult.sourceGets),
          onIndexGet: () => { indexGets++; }, onSourceGet: () => { githubSourceGets++; },
        }, collectSignal) : [];
      const debit = currentJournal.readDebits[debitIndex]!;
      if (!(await persistJournal({ ...currentJournal,
        failedSourceUrls: [...new Set([...(currentJournal.failedSourceUrls ?? []), ...extResult.failedUrls])].slice(-64),
        readDebits: currentJournal.readDebits.map((entry, index) =>
        index === debitIndex ? { ...debit, indexGetsUsed: Math.min(indexAllowance, indexGets),
          sourceGetsUsed: Math.min(sourceAllowance, extResult.sourceGets + githubSourceGets) } : entry) }))) throw new Error('RESEARCH_READ_FENCED');
      const seenEv = new Set(evidence.map((e) => e.evidenceId));
      const seenHashes = new Set(evidence.map((e) => e.contentHash));
      const newEvidence: ResearchEvidenceV1[] = [];
      for (const item of [...extResult.evidence, ...catEvidence, ...githubEvidence]) {
        if (evidence.length + newEvidence.length >= executionBounds.maxSources) break;
        if (seenEv.has(item.evidenceId) || seenHashes.has(item.contentHash)) continue;
        if (item.normalizedUrl && excludeUrls.has(item.normalizedUrl)) continue;
        if (!isResearchEvidenceProviderExportable(item) || (vibiAuthorization && !allowedPublishers.has(item.publisherKey))) continue;
        const parsedEv = researchEvidenceV1Schema.safeParse(item);
        if (!parsedEv.success) continue;
        seenEv.add(parsedEv.data.evidenceId);
        seenHashes.add(parsedEv.data.contentHash);
        newEvidence.push(parsedEv.data);
      }

      return {
        newEvidence,
        candidates: allCandidates,
        indexGets,
        sourceGets: extResult.sourceGets + githubSourceGets,
        catalogFound: catEvidence.length > 0,
      };
    };

    if (!finalizationStarted && evidence.length === 0 && !currentJournal.observation) {
      if (!(await stillOwned())) return isExpired() ? 'EXPIRED' : 'FENCED';
      await persistJournal({ ...currentJournal, cursor: 'ACT' });

      const planForSearch: ResearchPlanV1 = {
        version: 1,
        researchMode: effectiveMode,
        subQuestions: plan.subQuestions,
        queries: plan.queries,
        publisherFamilies: resolvedFamilies,
        clarificationNeeded: false,
      };
      const shouldCollectCatalog = !vibiAuthorization && (
        outputProfile?.includeSkillLinks || (!currentJournal.qualityVersion && outputProfile?.includeArchitectureBlueprint) ||
        effectiveMode === 'APP_BLUEPRINT' ||
        effectiveMode === 'PROJECT_TO_SKILL' ||
        plan.subQuestions.some((q) => q.desiredEvidenceKind === 'CATALOG_PUBLIC'));

      const initialRetrieval = await runBoundedRetrieval(
        planForSearch,
        [],
        new Set(),
        plan.subQuestions,
        shouldCollectCatalog,
      );
      evidence = initialRetrieval.newEvidence;

      const candidateRefs: ResearchCandidateRef[] = initialRetrieval.candidates.slice(0, 32).map((c) => ({
        candidateId: c.evidenceId,
        publisherKey: c.publisherKey,
        normalizedUrl: c.normalizedUrl,
        title: c.title,
        epoch: 1,
      }));
      const supportedQIds: string[] = [];
      const missingQIds = plan.subQuestions.map((q) => q.questionId);

      const savedObs = await persistJournal({
        ...currentJournal,
        cursor: 'OBSERVE',
        candidateRefs,
        evidenceRefs: evidence,
        observation: {
          evidenceIds: evidence.map((e) => e.evidenceId),
          supportedQuestionIds: supportedQIds,
          missingQuestionIds: missingQIds,
          conflicts: [],
          catalogStatus: !shouldCollectCatalog ? 'NOT_REQUESTED' : initialRetrieval.catalogFound ? 'FOUND' : 'MISS',
          availableCandidateIds: candidateRefs.slice(0, 12).map((c) => c.candidateId),
          remainingCalls: Math.max(0, executionBounds.maxGenerateCalls - currentJournal.metrics.generateCalls),
          remainingIndexGets: Math.max(0, executionBounds.maxIndexGets - initialRetrieval.indexGets),
          remainingSourceGets: Math.max(0, executionBounds.maxSourceGets - initialRetrieval.sourceGets),
        },

      });
      if (!savedObs) return isExpired() ? 'EXPIRED' : 'FENCED';
    }

    while (!finalizationStarted && !currentJournal.quality?.executionStopReason && currentJournal.providerPin && evidence.length === 0
      && currentJournal.discoveryRound < executionBounds.maxDiscoveryRounds - 1
      && currentJournal.readDebits.reduce((sum, debit) => sum + debit.sourceGetsUsed, 0) < executionBounds.maxSourceGets) {
      const failed = new Set(currentJournal.failedSourceUrls ?? []);
      const fresh = currentJournal.candidateRefs.filter((candidate) => !failed.has(candidate.normalizedUrl));
      if (fresh.length === 0 || Date.now() + 25_000 >= lease.deadlineAt.getTime()) break;
      const retrieval = await runBoundedRetrieval({ ...plan, version: 1, publisherFamilies: resolvedFamilies },
        fresh.map((candidate, index) => ({ evidenceId: candidate.candidateId, sourceKind: 'EXTERNAL',
          publisherKey: candidate.publisherKey, normalizedUrl: candidate.normalizedUrl, title: candidate.title,
          rightsRef: APPROVED_PUBLISHERS.find((publisher) => publisher.publisherKey === candidate.publisherKey)?.rightsRef ?? 'PUBLIC_APPROVED', score: 90 - index })),
        failed, plan.subQuestions, false);
      evidence = retrieval.newEvidence;
      if (!(await persistJournal({ ...currentJournal, discoveryRound: currentJournal.discoveryRound + 1, evidenceRefs: evidence }))) {
        return isExpired() ? 'EXPIRED' : 'FENCED';
      }
    }

    const finalizeQualityTextReport = async (): Promise<ResearchRunDisposition> => {
      const brief = currentJournal.quality?.brief;
      if (!brief) return this.commitTerminalFailed(lease, 'PROVIDER_TEMPORARILY_UNAVAILABLE', evidence, currentJournal);
      const goalIds = brief.goals.map(goal => goal.goalId);
      const allowedGoalIds = new Set(goalIds);
      const allowedEvidenceIds = new Set(evidence.map(item => item.evidenceId));
      if (currentJournal.quality?.finalizationVersion === 1) {
        const v4CoverageWithoutReport = () => assessResearchGoalCoverage(brief, Object.values(currentJournal.artifacts), evidence)
          .map(coverage => ({ ...coverage, answerState: 'MISSING' as const,
            missingCriteria: brief.goals.find(goal => goal.goalId === coverage.goalId)!.answerCriteria
              .map((_, index) => `${coverage.goalId}:criterion-${index + 1}`) }));
        const makeV4NoReport = (status: 'PARTIAL' | 'INSUFFICIENT_EVIDENCE', reason: string): ResearchResultV1 => {
          const base = buildSafePartial(plan.subQuestions, evidence, reason, status);
          const findings: ResearchResultV1['findings'] = status === 'PARTIAL' ? base.findings.map(finding => ({ ...finding,
            claim: sanitizeResearchProseLinks(finding.claim, new Set()),
          })) : base.findings.map(finding => ({ ...finding, evidenceIds: [], status: 'INSUFFICIENT' as const,
            provenance: 'MODEL_KNOWLEDGE_UNVERIFIED' as const }));
          const sourceIds = new Set(findings.flatMap(finding => finding.evidenceIds));
          const sources: ResearchResultV1['sources'] = evidence.filter(source => sourceIds.has(source.evidenceId)).map(source => ({
            evidenceId: source.evidenceId, publisherKey: source.publisherKey, title: source.title,
            ...(source.normalizedUrl ? { url: source.normalizedUrl } : {}), ...(source.entityId ? { entityId: source.entityId } : {}),
            ...(source.attribution ? { attribution: source.attribution } : {}), ...(source.licenseUrl ? { licenseUrl: source.licenseUrl } : {}),
            ...(source.publishedAtOrVersion ? { publishedAtOrVersion: source.publishedAtOrVersion } : {}),
            retrievedAt: source.retrievedAt, rightsRef: source.rightsRef,
          }));
          return researchResultV1Schema.parse({ ...base, status,
            summary: status === 'INSUFFICIENT_EVIDENCE'
              ? 'A report could not be finalized within the available research budget.'
              : 'The settled synthesis was invalid; validated research findings are retained for further review.',
            reportText: undefined,
            findings,
            sources,
            limitations: [...new Set([...base.limitations, reason])].slice(0, 8),
            asOf: currentJournal.asOf,
            reportMeta: { ...base.reportMeta, finalizationVersion: 1, researchMode: effectiveMode,
              provenanceMode: 'MODEL_ONLY_ADVISORY', generatedAt: currentJournal.asOf },
          });
        };
        const commitV4Result = async (result: ResearchResultV1, status: 'COMPLETED' | 'PARTIAL', reason?: string) => {
          const coverage = result.reportText
            ? currentJournal.quality!.goalCoverage
            : v4CoverageWithoutReport();
          if (!(await persistJournal({ ...currentJournal, resultCandidate: result,
            quality: { ...currentJournal.quality!, goalCoverage: coverage } }))) return 'FENCED' as const;
          return this.commitTerminal(lease, status, reason, result, evidence, traceId, currentJournal);
        };
        const modelInput = async () => {
          const artifacts = Object.values(currentJournal.artifacts);
          const coverage = assessResearchGoalCoverage(brief, artifacts, evidence);
          const goalContext = selectResearchContextForGoals({ brief, coverage, artifacts, evidence, maxInputTokens: 32_000 });
          const persisted = await persistJournal({ ...currentJournal, quality: { ...currentJournal.quality!,
            ...(!currentJournal.resultCandidate ? { goalCoverage: coverage } : {}),
            selectedAnchorIds: [...new Set(goalContext.goalPackets.flatMap(goal => goal.anchors.map(anchor => anchor.evidenceId)))],
            omissions: goalContext.omissions,
          } });
          if (!persisted) return null;
          const selected = new Map(goalContext.goalPackets.flatMap(goal => goal.anchors).map(anchor => [anchor.evidenceId, anchor.excerpt]));
          return {
            payload: { goal: lease.input.goal, language: lease.input.language, researchMode: effectiveMode,
              ...(lease.input.additionalContext ? { additionalContext: lease.input.additionalContext } : {}),
              ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
              ...(plan.outputProfile ? { outputProfile: plan.outputProfile } : {}),
              ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
              asOf: currentJournal.asOf, subQuestions: plan.subQuestions, artifacts: [], goalContext,
              selectedExcerpts: evidence.filter(item => selected.has(item.evidenceId)).map(item => ({ ...item, excerpt: selected.get(item.evidenceId)! })),
            }, goalContext,
          };
        };
        const boundPayload = (payload: Record<string, unknown>, repairFeedback?: string[]) => ({
          ...payload, ...(repairFeedback ? { repairFeedback } : {}), qualityVersion: 1, contentVersion: 1,
          finalizationVersion: 1, brief,
        });
        const matchesStepBinding = (stepId: string, payload: Record<string, unknown>, repairFeedback?: string[]) => {
          const step = currentJournal.steps[stepId];
          const intent = step?.currentIntent;
          if (!step || step.status !== 'SETTLED' || !intent || intent.qualityVersion !== 1
            || intent.contentVersion !== 1 || intent.finalizationVersion !== 1) return false;
          const inputPayload = boundPayload(payload, repairFeedback);
          return intent.inputHash === serviceBodyHash(inputPayload)
            && step.basisHash === serviceBodyHash({ stepId, phase: 'SYNTH', inputSchema: 'research.synthesize.v2',
              inputPayload, maxOutputTokens: executionBounds.synthOutputTokens });
        };
        const settledResult = (stepId: string) => currentJournal.quality!.settledResults.find(item => item.stepId === stepId)?.result;
        const settledText = (stepId: string): string | undefined => {
          const saved = currentJournal.quality!.drafts.find(item => item.stepId === stepId);
          if (saved?.reportText && serviceBodyHash(saved.reportText) === saved.hash) return saved.reportText;
          const result = researchQualityStepResultV1Schema.safeParse(settledResult(stepId));
          if (!result.success || !('reportText' in result.data)) return undefined;
          return result.data.reportText.trim();
        };
        const persistSettledText = async (stepId: string, payload: Record<string, unknown>, repairFeedback?: string[]): Promise<string | undefined> => {
          if (!matchesStepBinding(stepId, payload, repairFeedback)) return undefined;
          const text = settledText(stepId);
          if (!text || text.length > 48_000) return undefined;
          const entry = { stepId, hash: serviceBodyHash(text), score: 0, reportText: text };
          const drafts = [...currentJournal.quality!.drafts.filter(item => item.stepId !== stepId), entry].slice(-2);
          if (!(await persistJournal({ ...currentJournal, quality: { ...currentJournal.quality!, drafts } }))) return undefined;
          return text;
        };
        const finalizerResult = (text: string, hash: string, goalContext: ResearchGoalContextPacketV1) => finalizeResearchTextReport({
          brief, reportText: text, draftHash: hash, goalContext, evidence, artifacts: Object.values(currentJournal.artifacts),
          asOf: currentJournal.asOf, researchMode: effectiveMode, outputProfile: plan.outputProfile,
          versionConstraint: effectiveVersionConstraint, executionStopReason: currentJournal.quality?.executionStopReason,
        });
        const v4TerminalReason = (result: ResearchResultV1): string | undefined =>
          result.status === 'COMPLETE'
            ? undefined
            : result.status === 'INSUFFICIENT_EVIDENCE' || result.reportMeta?.provenanceMode === 'MODEL_ONLY_ADVISORY'
              ? 'INSUFFICIENT_EVIDENCE'
              : 'SYNTHESIS_VALIDATION_PARTIAL';
        const persistAndCommit = async (finalized: Extract<ReturnType<typeof finalizeResearchTextReport>, { valid: true }>) => {
          if (!(await persistJournal({ ...currentJournal, resultCandidate: finalized.result,
            quality: { ...currentJournal.quality!, goalCoverage: finalized.goalCoverage } }))) return 'FENCED' as const;
          return this.commitTerminal(lease, finalized.result.status === 'COMPLETE' ? 'COMPLETED' : 'PARTIAL',
            v4TerminalReason(finalized.result),
            finalized.result, evidence, traceId, currentJournal);
        };
        const commitNoReport = async (status: 'PARTIAL' | 'INSUFFICIENT_EVIDENCE', reason: string) => {
          const result = makeV4NoReport(status, reason);
          return commitV4Result(result, 'PARTIAL', status === 'INSUFFICIENT_EVIDENCE' ? 'INSUFFICIENT_EVIDENCE' : 'SYNTHESIS_FALLBACK');
        };

        const prepared = await modelInput();
        if (!prepared) return 'FENCED';
        const reportSynthStep = currentJournal.steps['report-synth'];
        const repairStep = currentJournal.steps['report-repair'];
        const repairAuthorization = currentJournal.quality!.repairAuthorization;
        const repairFeedback = repairAuthorization
          ? [`Technical validation rejected report-synth output ${repairAuthorization.sourceResultHash} (${repairAuthorization.code}); correct only section or citation validity.`]
          : undefined;
        const latestStepId = repairStep?.status === 'SETTLED' ? 'report-repair' : 'report-synth';
        const latestText = latestStepId === 'report-repair'
          ? repairFeedback ? await persistSettledText(latestStepId, prepared.payload, repairFeedback) : undefined
          : await persistSettledText(latestStepId, prepared.payload);
        if (currentJournal.resultCandidate) {
          if (!currentJournal.resultCandidate.reportText) {
            const noReport = currentJournal.resultCandidate;
            const coverage = v4CoverageWithoutReport();
            const validNoReport = noReport.reportMeta?.finalizationVersion === 1
              && noReport.reportMeta.provenanceMode === 'MODEL_ONLY_ADVISORY'
              && (noReport.status === 'INSUFFICIENT_EVIDENCE' || noReport.status === 'PARTIAL' && repairStep?.status === 'SETTLED')
              && coverage.length === currentJournal.quality!.goalCoverage.length;
            if (!validNoReport) return this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', evidence, currentJournal);
            if (!(await persistJournal({ ...currentJournal, quality: { ...currentJournal.quality!, goalCoverage: coverage } }))) return 'FENCED';
            return this.commitTerminal(lease, 'PARTIAL', noReport.status === 'INSUFFICIENT_EVIDENCE' ? 'INSUFFICIENT_EVIDENCE' : 'SYNTHESIS_FALLBACK',
              noReport, evidence, traceId, currentJournal);
          }
          if (!latestText || latestStepId === 'report-repair' && (!repairAuthorization
            || !settledResult('report-synth') || serviceBodyHash(settledResult('report-synth')) !== repairAuthorization.sourceResultHash
            || !matchesStepBinding('report-synth', prepared.payload))) return this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', evidence, currentJournal);
          const savedDraft = currentJournal.quality!.drafts.find(item => item.stepId === latestStepId);
          const recomputed = finalizerResult(latestText, savedDraft?.hash ?? serviceBodyHash(latestText), prepared.goalContext);
          if (!recomputed.valid || serviceBodyHash(recomputed.result) !== serviceBodyHash(currentJournal.resultCandidate)) {
            return this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', evidence, currentJournal);
          }
          if (!(await persistJournal({ ...currentJournal, resultCandidate: recomputed.result,
            quality: { ...currentJournal.quality!, goalCoverage: recomputed.goalCoverage } }))) return 'FENCED';
          return this.commitTerminal(lease, recomputed.result.status === 'COMPLETE' ? 'COMPLETED' : 'PARTIAL',
            v4TerminalReason(recomputed.result),
            recomputed.result, evidence, traceId, currentJournal);
        }

        let synthesisResult: unknown = settledResult('report-synth');
        let synthText = latestStepId === 'report-synth' ? latestText : undefined;
        if (repairStep?.status === 'SETTLED') {
          if (!repairAuthorization || !settledResult('report-synth')
            || serviceBodyHash(settledResult('report-synth')) !== repairAuthorization.sourceResultHash
            || !matchesStepBinding('report-synth', prepared.payload) || !synthText && !latestText) {
            return this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', evidence, currentJournal);
          }
          const repairText = latestText;
          if (!repairText) return this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', evidence, currentJournal);
          const repaired = finalizerResult(repairText, serviceBodyHash(repairText), prepared.goalContext);
          if (repaired.valid) return persistAndCommit(repaired);
          synthesisResult = settledResult('report-repair');
          synthText = repairText;
        }
        if (!repairStep || repairStep.status !== 'SETTLED') {
          if (reportSynthStep?.status === 'SETTLED' && !synthText) {
            return this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', evidence, currentJournal);
          }
        }
        if (!synthText && repairStep?.status !== 'SETTLED') {
          if (reportSynthStep?.status === 'FAILED' || reportSynthStep?.status === 'BLOCKED_UNKNOWN') {
            return reportSynthStep.status === 'BLOCKED_UNKNOWN' ? 'UNCERTAIN'
              : this.commitTerminalFailed(lease, 'PROVIDER_TEMPORARILY_UNAVAILABLE', evidence, currentJournal);
          }
          const synthesis = await executeV2Step({ stepId: 'report-synth', phase: 'SYNTH', inputSchema: 'research.synthesize.v2',
            inputPayload: prepared.payload, maxOutputTokens: executionBounds.synthOutputTokens,
            dependencyIds: Object.keys(currentJournal.artifacts), questionIds: plan.subQuestions.map(question => question.questionId) });
          if (synthesis.kind === 'WAIT_CAPACITY') return { ...synthesis, usageJournal: currentJournal };
          if (synthesis.kind === 'UNCERTAIN') return 'UNCERTAIN';
          if (synthesis.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
          if (synthesis.kind !== 'SETTLED') {
            if (evidence.length === 0 && (synthesis.kind === 'CAPACITY_EXHAUSTED' || synthesis.kind === 'REQUEST_TOO_LARGE'
              || currentJournal.quality?.executionStopReason)) {
              return commitNoReport('INSUFFICIENT_EVIDENCE', 'No safe synthesis slot remained after bounded research.');
            }
            return this.commitTerminalFailed(lease, 'PROVIDER_TEMPORARILY_UNAVAILABLE', evidence, currentJournal);
          }
          synthesisResult = settledResult('report-synth') ?? synthesis.result;
          synthText = await persistSettledText('report-synth', prepared.payload);
        } else if (repairStep?.status !== 'SETTLED') {
          synthesisResult = settledResult('report-synth') ?? (synthText ? { reportText: synthText } : undefined);
        }

        let activeStepId = 'report-synth';
        let activeText = synthText;
        let activeFinalization = activeText ? finalizerResult(activeText, serviceBodyHash(activeText), prepared.goalContext)
          : { valid: false as const, code: 'RESEARCH_OUTPUT_INVALID' as const };
        if (activeFinalization.valid) return persistAndCommit(activeFinalization);

        const settledFailure = researchQualityStepResultV1Schema.safeParse(synthesisResult);
        const failureCode = settledFailure.success && 'failure' in settledFailure.data ? settledFailure.data.failure.code : undefined;
        const repairableCode = failureCode === 'EMPTY_CONTENT' || failureCode === 'INVALID_JSON'
          || failureCode === 'SCHEMA_MISMATCH' || failureCode === 'VALIDATION_FAILURE'
          ? failureCode : activeText ? 'VALIDATION_FAILURE' as const : undefined;
        let rejection = currentJournal.quality!.repairAuthorization;
        const hasPendingRepair = ['WAIT_CAPACITY', 'PENDING', 'CLAIMED'].includes(currentJournal.steps['report-repair']?.status ?? '');
        if (repairableCode && !rejection && currentJournal.quality!.repairsUsed < 1
          && currentJournal.steps['report-repair']?.status !== 'SETTLED') {
          rejection = { version: 1 as const, rejectedStepId: 'report-synth' as const,
            sourceResultHash: serviceBodyHash(synthesisResult ?? { reportText: activeText }), code: repairableCode };
          const savedRejection = await persistJournal({ ...currentJournal, quality: { ...currentJournal.quality!,
            lastFailure: { version: 1, stage: 'SYNTHESIS', code: repairableCode === 'EMPTY_CONTENT' ? 'EMPTY_CONTENT' : 'VALIDATION_FAILURE' },
            repairAuthorization: rejection,
          } });
          if (!savedRejection) return 'FENCED';
        }
        if (repairableCode && rejection && (hasPendingRepair || currentJournal.quality!.repairsUsed < 1)) {
          const repairFeedback = [`Technical validation rejected report-synth output ${rejection.sourceResultHash} (${rejection.code}); correct only section or citation validity.`];
          const repair = await executeV2Step({ stepId: 'report-repair', phase: 'SYNTH', inputSchema: 'research.synthesize.v2',
            inputPayload: { ...prepared.payload, repairFeedback }, maxOutputTokens: executionBounds.synthOutputTokens,
            dependencyIds: ['report-synth'] });
          if (repair.kind === 'WAIT_CAPACITY') return { ...repair, usageJournal: currentJournal };
          if (repair.kind === 'UNCERTAIN') return 'UNCERTAIN';
          if (repair.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
          if (repair.kind === 'SETTLED') {
            activeStepId = 'report-repair';
            activeText = await persistSettledText(activeStepId, prepared.payload, repairFeedback);
            const repaired = activeText ? finalizerResult(activeText, serviceBodyHash(activeText), prepared.goalContext) : undefined;
            if (repaired?.valid) return persistAndCommit(repaired);
          }
        }

        const hasValidatedMaterial = Object.values(currentJournal.artifacts).some(artifact => {
          const check = validateResearchStepArtifactV2(artifact, allowedEvidenceIds, new Set(goalIds), evidence, effectiveVersionConstraint);
          return check.valid && artifact.claims.some(claim => claim.status === 'SUPPORTED'
            && claim.evidenceIds.some(id => evidence.some(source => source.evidenceId === id && !source.stale
              && Boolean(source.excerpt) && isResearchEvidenceProviderExportable(source))));
        });
        if (hasValidatedMaterial) {
          return commitNoReport('PARTIAL', 'The settled synthesis failed deterministic section or citation validation.');
        }
        if (evidence.length === 0 && ['CAPACITY_EXHAUSTED', 'REQUEST_TOO_LARGE'].includes(String(currentJournal.lastStopReason))) {
          return commitNoReport('INSUFFICIENT_EVIDENCE', 'No safe synthesis slot remained after bounded research.');
        }
        return this.commitTerminalFailed(lease, 'RESEARCH_OUTPUT_INVALID', evidence, currentJournal);
      }
      const citationPattern = /\[(ev-[a-zA-Z0-9._:-]+)\]/gu;
      const validDrafts = () => currentJournal.quality!.drafts.filter((item): item is typeof item & { reportText: string } => {
        if (!item.reportText) return false;
        const parsed = splitQualityTextSections(item.reportText, allowedGoalIds);
        return Boolean(parsed && goalIds.every(goalId => parsed.sections.has(goalId))
          && [...textWithoutMarkdownCode(item.reportText).matchAll(citationPattern)].every(match => allowedEvidenceIds.has(match[1]!)));
      });
      const bestDraft = () => [...validDrafts()].reverse().sort((left, right) => right.score - left.score)[0];
      const setFailure = async (stage: 'SYNTHESIS' | 'REVIEW' | 'REFINE', code: 'EMPTY_CONTENT' | 'TRUNCATED' | 'INVALID_JSON'
        | 'SCHEMA_MISMATCH' | 'VALIDATION_FAILURE' | 'QUALITY_FAILURE') => persistJournal({ ...currentJournal,
        quality: { ...currentJournal.quality!, lastFailure: { version: 1, stage, code } } });
      const modelInput = async (draftText?: string) => {
        const artifacts = Object.values(currentJournal.artifacts);
        const coverage = assessResearchGoalCoverage(brief, artifacts, evidence);
        const packet = selectResearchContextForGoals({ brief, coverage, artifacts, evidence, maxInputTokens: 32_000 });
        if (!currentJournal.quality!.executionStopReason && !(await persistJournal({ ...currentJournal, quality: { ...currentJournal.quality!,
          goalCoverage: coverage, selectedAnchorIds: [...new Set(packet.goalPackets.flatMap(goal => goal.anchors.map(anchor => anchor.evidenceId)))], omissions: packet.omissions } }))) {
          throw new ResearchLeaseLostError();
        }
        const selected = new Map(packet.goalPackets.flatMap(goal => goal.anchors).map(anchor => [anchor.evidenceId, anchor.excerpt]));
        return { goal: lease.input.goal, language: lease.input.language, researchMode: effectiveMode,
          ...(lease.input.additionalContext ? { additionalContext: lease.input.additionalContext } : {}),
          ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
          ...(plan.outputProfile ? { outputProfile: plan.outputProfile } : {}), asOf: currentJournal.asOf,
          subQuestions: plan.subQuestions, artifacts: [], goalContext: packet,
          selectedExcerpts: evidence.filter(item => selected.has(item.evidenceId)).map(item => ({ ...item, excerpt: selected.get(item.evidenceId)! })),
          ...(draftText ? { draftText } : {}), ...(currentJournal.quality?.review ? { review: currentJournal.quality.review.result } : {}),
        };
      };
      const persistTextDraft = async (stepId: string, raw: unknown, targetGoalIds?: readonly string[]): Promise<boolean> => {
        const settled = researchQualityStepResultV1Schema.safeParse(raw);
        if (settled.success && 'failure' in settled.data) return false;
        const candidate = raw && typeof raw === 'object' && 'reportText' in raw ? (raw as { reportText?: unknown }).reportText : raw;
        if (typeof candidate !== 'string' || !candidate.trim() || candidate.length > 48_000) {
          await setFailure(stepId.startsWith('report-refine-') ? 'REFINE' : 'SYNTHESIS', 'VALIDATION_FAILURE');
          return false;
        }
        const incoming = splitQualityTextSections(candidate.trim(), allowedGoalIds);
        let reportText: string;
        if (targetGoalIds) {
          const prior = bestDraft();
          const priorSections = prior?.reportText ? splitQualityTextSections(prior.reportText, allowedGoalIds) : undefined;
          if (!priorSections || !incoming || targetGoalIds.some(id => !incoming.sections.has(id))) {
            await setFailure('REFINE', 'VALIDATION_FAILURE');
            return false;
          }
          const merged = new Map(priorSections.sections);
          for (const goalId of targetGoalIds) merged.set(goalId, incoming.sections.get(goalId)!);
          reportText = joinQualityTextSections(priorSections.prefix, merged, goalIds);
        } else {
          if (!incoming || !goalIds.every(goalId => incoming.sections.has(goalId))) {
            await setFailure(stepId === 'report-repair' ? 'SYNTHESIS' : 'SYNTHESIS', 'VALIDATION_FAILURE');
            return false;
          }
          reportText = joinQualityTextSections(incoming.prefix, incoming.sections, goalIds);
        }
        const citationIds = [...textWithoutMarkdownCode(reportText).matchAll(citationPattern)].map(match => match[1]!);
        if (citationIds.some(id => !allowedEvidenceIds.has(id))) {
          await setFailure(stepId.startsWith('report-refine-') ? 'REFINE' : 'SYNTHESIS', 'VALIDATION_FAILURE');
          return false;
        }
        const previous = bestDraft();
        const entry = { stepId, hash: serviceBodyHash(reportText), score: goalIds.filter(id => splitQualityTextSections(reportText, allowedGoalIds)?.sections.has(id)).length * 100
          + new Set(citationIds).size, reportText };
        const drafts = previous && previous.hash !== entry.hash ? [previous, entry] : [entry];
        const quality = targetGoalIds ? currentJournal.quality! : (({ review: _previousReview, ...rest }) => rest)(currentJournal.quality!);
        return persistJournal({ ...currentJournal, quality: { ...quality, drafts, goalCoverage: assessResearchGoalCoverage(brief, Object.values(currentJournal.artifacts), evidence) } });
      };
      const fallback = (reason: string, keepText?: string, safeGoalIds?: ReadonlySet<string>) => {
        const partial = buildSafePartial(plan.subQuestions, evidence, reason);
        if (!keepText) return partial;
        const parsed = splitQualityTextSections(keepText, allowedGoalIds);
        if (!parsed) return partial;
        const safeSections = new Map([...parsed.sections].filter(([goalId]) => !safeGoalIds || safeGoalIds.has(goalId)));
        if (!safeSections.size) return partial;
        const title = parsed.prefix.split(/\r?\n/u).find(line => /^#\s+\S/u.test(line)) ?? '';
        const reportText = joinQualityTextSections(safeSections.size === parsed.sections.size ? parsed.prefix : title, safeSections, goalIds);
        return researchResultV1Schema.parse({ ...partial, status: 'PARTIAL', summary: researchTextSummary(reportText), reportText,
          sources: evidence.slice(0, executionBounds.maxSources).map(ev => ({ evidenceId: ev.evidenceId, publisherKey: ev.publisherKey, title: ev.title,
            ...(ev.normalizedUrl ? { url: ev.normalizedUrl } : {}), ...(ev.entityId ? { entityId: ev.entityId } : {}),
            ...(ev.publishedAtOrVersion ? { publishedAtOrVersion: ev.publishedAtOrVersion } : {}), retrievedAt: ev.retrievedAt, rightsRef: ev.rightsRef })),
        });
      };
      const sources = evidence.slice(0, executionBounds.maxSources).map(ev => ({ evidenceId: ev.evidenceId, publisherKey: ev.publisherKey, title: ev.title,
        ...(ev.normalizedUrl ? { url: ev.normalizedUrl } : {}), ...(ev.entityId ? { entityId: ev.entityId } : {}),
        ...(ev.attribution ? { attribution: ev.attribution } : {}), ...(ev.licenseUrl ? { licenseUrl: ev.licenseUrl } : {}),
        ...(ev.publishedAtOrVersion ? { publishedAtOrVersion: ev.publishedAtOrVersion } : {}), retrievedAt: ev.retrievedAt, rightsRef: ev.rightsRef }));
      const numberReportCitations = (result: ResearchResultV1): ResearchResultV1 => {
        if (!result.reportText) return result;
        const reportText = mapMarkdownProse(result.reportText, prose => prose.replace(citationPattern, (_match, evidenceId: string) => {
          const index = sources.findIndex(source => source.evidenceId === evidenceId);
          return index < 0 ? '' : `[${index + 1}]`;
        }));
        return { ...result, reportText, summary: researchTextSummary(reportText) };
      };
      let draft = bestDraft();
      if (!draft) {
        const synthesis = await executeV2Step({ stepId: 'report-synth', phase: 'SYNTH', inputSchema: 'research.synthesize.v2',
          inputPayload: await modelInput(), maxOutputTokens: executionBounds.synthOutputTokens,
          dependencyIds: Object.keys(currentJournal.artifacts), questionIds: plan.subQuestions.map(question => question.questionId) });
        if (synthesis.kind === 'WAIT_CAPACITY') return { ...synthesis, usageJournal: currentJournal };
        if (synthesis.kind === 'UNCERTAIN') return 'UNCERTAIN';
        if (synthesis.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
        if (synthesis.kind === 'SETTLED') await persistTextDraft('report-synth', synthesis.result);
        draft = bestDraft();
        const pendingRepair = currentJournal.steps['report-repair'];
        if (!draft && synthesis.kind === 'SETTLED' && (currentJournal.quality!.repairsUsed < 1
          || pendingRepair && ['WAIT_CAPACITY', 'PENDING', 'CLAIMED', 'BLOCKED_UNKNOWN'].includes(pendingRepair.status))) {
          const repair = await executeV2Step({ stepId: 'report-repair', phase: 'SYNTH', inputSchema: 'research.synthesize.v2',
            inputPayload: { ...await modelInput(), repairFeedback: [`Correct the report format and citation markers. Last safe failure class: ${currentJournal.quality?.lastFailure?.code ?? 'VALIDATION_FAILURE'}. Return a full report with one [goalId] section per brief goal.`] },
            maxOutputTokens: executionBounds.synthOutputTokens, dependencyIds: ['report-synth'] });
          if (repair.kind === 'WAIT_CAPACITY') return { ...repair, usageJournal: currentJournal };
          if (repair.kind === 'UNCERTAIN') return 'UNCERTAIN';
          if (repair.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
          if (repair.kind === 'SETTLED') await persistTextDraft('report-repair', repair.result);
          draft = bestDraft();
        }
      }
      if (!draft) {
        const partial = fallback(lease.input.language === 'vi'
          ? 'Chưa tạo được báo cáo hoàn chỉnh. Các phát hiện có nguồn vẫn được giữ lại.'
          : 'The report could not be completed. Findings with sources are retained.');
        return this.commitTerminal(lease, 'PARTIAL', 'SYNTHESIS_VALIDATION_PARTIAL', partial, evidence, traceId, currentJournal);
      }

      const validateReview = (raw: unknown) => {
        const parsed = researchReportReviewV1Schema.safeParse(raw);
        if (!parsed.success) return undefined;
        const canonicalCriterionId = (goalId: string, criterionId: string) => allowedGoalIds.has(goalId)
          && /^criterion-[1-9][0-9]*$/u.test(criterionId) ? `${goalId}:${criterionId}` : criterionId;
        parsed.data.criteria = parsed.data.criteria.map(item => ({ ...item, criterionId: canonicalCriterionId(item.goalId, item.criterionId) }));
        parsed.data.issues = parsed.data.issues.map(item => item.goalId && item.criterionId
          ? { ...item, criterionId: canonicalCriterionId(item.goalId, item.criterionId) } : item);
        parsed.data.researchGaps = parsed.data.researchGaps.map(item => ({ ...item,
          criterionIds: item.criterionIds.map(id => canonicalCriterionId(item.goalId, id)) }));
        const expected = new Set(brief.goals.flatMap(goal => goal.answerCriteria.map((_, index) => `${goal.goalId}:criterion-${index + 1}`)));
        const pairs = parsed.data.criteria.map(item => `${item.goalId}\0${item.criterionId}`);
        const sectionIds = new Set(goalIds.map(goalId => `section-${goalId}`));
        const pairIds = new Set(parsed.data.criteria.map(item => `${item.goalId}:criterion-${Number(item.criterionId.split(':criterion-').at(-1))}`));
        if (new Set(pairs).size !== pairs.length || pairs.length !== expected.size || [...expected].some(id => !pairIds.has(id))
          || parsed.data.criteria.some(item => !expected.has(item.criterionId) || !item.criterionId.startsWith(`${item.goalId}:criterion-`)
            || !brief.goals.some(goal => goal.goalId === item.goalId)
            || item.assertionIds.some(id => id !== `section-${item.goalId}`))
          || [...parsed.data.safeAssertionIds, ...parsed.data.unsupportedAssertionIds].some(id => !sectionIds.has(id))
          || parsed.data.safeAssertionIds.some(id => parsed.data.unsupportedAssertionIds.includes(id))
          || parsed.data.action === 'ACCEPT' && goalIds.some(id => !parsed.data.safeAssertionIds.includes(`section-${id}`))) return undefined;
        return parsed.data;
      };
      const reviewStep = async (stepId: string, sourceDraft: typeof draft) => {
        const response = await executeV2Step({ stepId, phase: 'SYNTH', inputSchema: 'research.review.v1',
          inputPayload: await modelInput(sourceDraft.reportText), maxOutputTokens: currentJournal.quality!.bounds.reviewOutputTokens,
          dependencyIds: [sourceDraft.stepId], questionIds: goalIds });
        if (response.kind === 'WAIT_CAPACITY') return { kind: 'WAIT_CAPACITY' as const, value: response };
        if (response.kind === 'UNCERTAIN') return { kind: 'UNCERTAIN' as const };
        if (response.kind === 'FENCED_OR_EXPIRED') return { kind: 'FENCED_OR_EXPIRED' as const };
        const raw = response.kind === 'SETTLED' && response.result && typeof response.result === 'object' && 'review' in response.result
          ? response.result.review : undefined;
        const result = validateReview(raw);
        if (!result) {
          const settled = response.kind === 'SETTLED' ? researchQualityStepResultV1Schema.safeParse(response.result) : undefined;
          if (response.kind === 'SETTLED' && !(settled?.success && 'failure' in settled.data)) {
            await setFailure('REVIEW', 'VALIDATION_FAILURE');
          }
          return { kind: response.kind === 'SETTLED' ? 'INVALID' as const : 'FAILED' as const };
        }
        if (!(await persistJournal({ ...currentJournal, quality: { ...currentJournal.quality!, review: { stepId,
          reportHash: sourceDraft.hash, result } } }))) return { kind: 'FENCED_OR_EXPIRED' as const };
        return { kind: 'REVIEWED' as const, result };
      };

      const storedReview = currentJournal.quality?.review;
      let review = storedReview?.reportHash === draft.hash ? storedReview.result : undefined;
      let preservedSafeGoalIds = new Set<string>();
      let unreviewedGoalIds = new Set<string>();
      if (review) {
        preservedSafeGoalIds = new Set(review.safeAssertionIds.filter(id => id.startsWith('section-')
          && !review!.unsupportedAssertionIds.includes(id)).map(id => id.slice('section-'.length)));
      } else if (storedReview && draft.stepId.startsWith('report-refine-')
        && currentJournal.quality!.drafts.some(item => item.hash === storedReview.reportHash)) {
        preservedSafeGoalIds = new Set(storedReview.result.safeAssertionIds.filter(id => id.startsWith('section-')
          && !storedReview.result.unsupportedAssertionIds.includes(id)).map(id => id.slice('section-'.length)));
        unreviewedGoalIds = new Set((currentJournal.steps[draft.stepId]?.questionIds ?? []).filter(id => allowedGoalIds.has(id)));
      }
      let reviewFailure = false;
      if (!review) {
        const reviewStepId = currentJournal.quality!.refinementsUsed ? `report-review-${currentJournal.quality!.refinementsUsed}` : 'report-review';
        const reviewed = await reviewStep(reviewStepId, draft);
        if (reviewed.kind === 'WAIT_CAPACITY') return { ...reviewed.value, usageJournal: currentJournal };
        if (reviewed.kind === 'UNCERTAIN') return 'UNCERTAIN';
        if (reviewed.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
        if (reviewed.kind !== 'REVIEWED') {
          const safeGoalIds = new Set([...preservedSafeGoalIds].filter(id => !unreviewedGoalIds.has(id)));
          const partial = numberReportCitations(fallback(
            lease.input.language === 'vi' ? 'Báo cáo đang chờ kiểm tra nội dung và nguồn.' : 'The report is awaiting content and citation review.',
            draft.reportText, safeGoalIds,
          ));
          return this.commitTerminal(lease, 'PARTIAL', 'SYNTHESIS_VALIDATION_PARTIAL', partial, evidence, traceId, currentJournal);
        }
        review = reviewed.result;
        preservedSafeGoalIds = new Set(review.safeAssertionIds.filter(id => id.startsWith('section-')
          && !review!.unsupportedAssertionIds.includes(id)).map(id => id.slice('section-'.length)));
        unreviewedGoalIds.clear();
      }

      if (review.action === 'RESEARCH_GAP' && !currentJournal.quality!.gapResearchUsed
        && currentJournal.discoveryRound < executionBounds.maxDiscoveryRounds - 1 && evidence.length < executionBounds.maxSources) {
        const gapGoals = new Set(review.researchGaps.map(gap => gap.goalId));
        const questions = plan.subQuestions.filter(question => gapGoals.has(question.questionId));
        const queries = review.researchGaps.flatMap(gap => gap.queries).slice(0, 6);
        if (questions.length && queries.length) {
          if (!(await persistJournal({ ...currentJournal, discoveryRound: currentJournal.discoveryRound + 1,
            quality: { ...currentJournal.quality!, gapResearchUsed: true } }))) return 'FENCED';
          const excluded = new Set(evidence.flatMap(item => item.normalizedUrl ? [item.normalizedUrl] : []));
          const retrieval = await runBoundedRetrieval({ version: 1, researchMode: effectiveMode, subQuestions: questions.slice(0, 4),
            queries, publisherFamilies: resolvedFamilies.slice(0, 6), clarificationNeeded: false }, [], excluded, questions, false);
          evidence = [...evidence, ...retrieval.newEvidence].slice(0, executionBounds.maxSources);
          if (!(await persistJournal({ ...currentJournal, evidenceRefs: evidence }))) return 'FENCED';
        }
      }

      while (!currentJournal.quality!.executionStopReason && review.action !== 'ACCEPT'
        && currentJournal.quality!.refinementsUsed < currentJournal.quality!.bounds.maxRefinements) {
        const targetGoalIds = [...new Set([
          ...review.criteria.filter(item => item.verdict !== 'ANSWERED').map(item => item.goalId),
          ...review.issues.flatMap(issue => issue.goalId ? [issue.goalId] : []),
          ...review.unsupportedAssertionIds.map(id => id.startsWith('section-') ? id.slice('section-'.length) : ''),
        ])].filter(id => allowedGoalIds.has(id));
        if (!targetGoalIds.length) break;
        const ordinal = currentJournal.quality!.refinementsUsed + 1;
        const refinement = await executeV2Step({ stepId: `report-refine-${ordinal}`, phase: 'SYNTH', inputSchema: 'research.synthesize.v2',
          inputPayload: { ...await modelInput(draft.reportText), repairFeedback: [
            `Replace only these goal sections: ${targetGoalIds.join(', ')}. Preserve every other section exactly.`,
            ...review.issues.filter(issue => !issue.goalId || targetGoalIds.includes(issue.goalId)).map(issue => `${issue.goalId ?? ''} ${issue.criterionId ?? ''}: ${issue.repairAction}`),
          ].slice(0, 6) }, maxOutputTokens: executionBounds.synthOutputTokens,
          dependencyIds: [draft.stepId, currentJournal.quality!.review!.stepId], questionIds: targetGoalIds });
        if (refinement.kind === 'WAIT_CAPACITY') return { ...refinement, usageJournal: currentJournal };
        if (refinement.kind === 'UNCERTAIN') return 'UNCERTAIN';
        if (refinement.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
        const refinementStepId = `report-refine-${ordinal}`;
        if (refinement.kind !== 'SETTLED' || !(await persistTextDraft(refinementStepId, refinement.result, targetGoalIds))) break;
        draft = validDrafts().find(item => item.stepId === refinementStepId) ?? draft;
        unreviewedGoalIds = new Set(targetGoalIds);
        const reviewed = await reviewStep(`report-review-${ordinal}`, draft);
        if (reviewed.kind === 'WAIT_CAPACITY') return { ...reviewed.value, usageJournal: currentJournal };
        if (reviewed.kind === 'UNCERTAIN') return 'UNCERTAIN';
        if (reviewed.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
        if (reviewed.kind !== 'REVIEWED') {
          reviewFailure = true;
          break;
        }
        review = reviewed.result;
        preservedSafeGoalIds = new Set(review.safeAssertionIds.filter(id => id.startsWith('section-')
          && !review!.unsupportedAssertionIds.includes(id)).map(id => id.slice('section-'.length)));
        unreviewedGoalIds.clear();
      }

      const finalSections = splitQualityTextSections(draft.reportText, allowedGoalIds);
      const safeGoalIds = new Set([...(review?.safeAssertionIds ?? [...preservedSafeGoalIds].map(id => `section-${id}`))]
        .filter(id => id.startsWith('section-') && !review?.unsupportedAssertionIds.includes(id))
        .map(id => id.slice('section-'.length)).filter(id => !unreviewedGoalIds.has(id)));
      const accepted = review?.action === 'ACCEPT' && goalIds.every(id => safeGoalIds.has(id));
      if (!accepted && !reviewFailure) await setFailure(review ? 'REVIEW' : 'SYNTHESIS', review ? 'QUALITY_FAILURE' : 'VALIDATION_FAILURE');
      const rawReport = accepted ? draft.reportText : fallback(lease.input.language === 'vi'
        ? 'Một số nội dung cần được kiểm chứng hoặc hoàn thiện thêm.' : 'Some sections still need verification or refinement.', draft.reportText, safeGoalIds).reportText;
      if (!rawReport || !finalSections) {
        const partial = buildSafePartial(plan.subQuestions, evidence, 'The report needs further review.');
        return this.commitTerminal(lease, 'PARTIAL', 'SYNTHESIS_VALIDATION_PARTIAL', partial, evidence, traceId, currentJournal);
      }
      const numberedText = mapMarkdownProse(rawReport, prose => prose.replace(citationPattern, (_match, evidenceId: string) => {
        const index = sources.findIndex(source => source.evidenceId === evidenceId);
        return index < 0 ? '' : `[${index + 1}]`;
      }));
      const answerCriteriaAnswered = review?.action === 'ACCEPT' && review.criteria.every(item => item.verdict === 'ANSWERED');
      const complete = accepted && evidence.length > 0 && answerCriteriaAnswered && !currentJournal.quality!.executionStopReason;
      const reportResult = researchResultV1Schema.parse({ version: 1, status: complete ? 'COMPLETE' : 'PARTIAL',
        summary: researchTextSummary(numberedText), reportText: numberedText, findings: [], sources,
        conflicts: [], limitations: complete ? [] : [lease.input.language === 'vi'
          ? 'Một số kết luận hoặc đề xuất cần được đối chiếu thêm.' : 'Some conclusions or recommendations need further verification.'],
        asOf: currentJournal.asOf, reportMeta: { researchMode: effectiveMode, generatedAt: currentJournal.asOf,
          provenanceMode: evidence.length === 0 ? 'MODEL_ONLY_ADVISORY' : complete ? 'EVIDENCE_BACKED' : 'PARTIAL_EVIDENCE',
          ...(plan.outputProfile ? { outputProfile: plan.outputProfile } : {}) } });
      return this.commitTerminal(lease, complete ? 'COMPLETED' : 'PARTIAL', complete ? undefined
        : evidence.length ? 'SYNTHESIS_VALIDATION_PARTIAL' : 'INSUFFICIENT_EVIDENCE', reportResult, evidence, traceId, currentJournal);
    };

    const finalizeQualityReport = async (): Promise<ResearchRunDisposition> => {
      if (currentJournal.quality?.contentVersion === 1) {
        try {
          return await finalizeQualityTextReport();
        } catch (error) {
          if (error instanceof ResearchLeaseLostError) return isExpired() ? 'EXPIRED' : 'FENCED';
          throw error;
        }
      }
      const brief = currentJournal.quality?.brief;
      if (!brief) return this.commitTerminalFailed(lease, 'PROVIDER_TEMPORARILY_UNAVAILABLE', evidence, currentJournal);
      type CanonicalQualityDraft = ResearchQualityStateV1['drafts'][number] & { document: ResearchReportDocumentV1 };
      const safeDrafts = (): CanonicalQualityDraft[] => currentJournal.quality!.drafts.filter((item): item is CanonicalQualityDraft =>
        Boolean(item.document && validateResearchReportDocument(item.document, evidence, brief).document));
      const bestDraft = () => [...safeDrafts()].reverse().sort((left, right) => right.score - left.score)[0];
      const modelInput = async (draft?: ResearchReportDocumentV1) => {
        const artifacts = Object.values(currentJournal.artifacts);
        const coverage = assessResearchGoalCoverage(brief, artifacts, evidence, draft);
        const packet = selectResearchContextForGoals({ brief, coverage, artifacts, evidence, maxInputTokens: 32_000 });
          if (!currentJournal.quality!.executionStopReason && !(await persistJournal({ ...currentJournal, quality: { ...currentJournal.quality!,
            goalCoverage: coverage, selectedAnchorIds: [...new Set(packet.goalPackets.flatMap(goal => goal.anchors.map(anchor => anchor.evidenceId)))], omissions: packet.omissions } }))) {
            throw new ResearchLeaseLostError();
          }
        const selected = new Map(packet.goalPackets.flatMap(goal => goal.anchors).map(anchor => [anchor.evidenceId, anchor.excerpt]));
        return { goal: lease.input.goal, language: lease.input.language, researchMode: effectiveMode,
          ...(lease.input.additionalContext ? { additionalContext: lease.input.additionalContext } : {}),
          ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
          ...(plan.outputProfile ? { outputProfile: plan.outputProfile } : {}),
          asOf: currentJournal.asOf, subQuestions: plan.subQuestions, artifacts: [], goalContext: packet,
          selectedExcerpts: evidence.filter(item => selected.has(item.evidenceId)).map(item => ({ ...item, excerpt: selected.get(item.evidenceId)! })),
          ...(draft ? { draft } : {}), ...(currentJournal.quality?.review ? { review: currentJournal.quality.review.result } : {}),
        };
      };
      const preserveDraft = async (stepId: string, raw: unknown): Promise<boolean> => {
        const value = raw && typeof raw === 'object' && 'document' in raw ? raw.document : raw;
        const checked = validateResearchReportDocument(value, evidence, brief);
        if (!checked.document) return false;
        const document = { ...checked.document, disposition: isNarrowDirectQuoteEligible({ brief, document: checked.document,
          artifacts: Object.values(currentJournal.artifacts), evidence }) ? 'QUICK_SUMMARY' as const : 'REPORT' as const };
        const coverage = assessResearchGoalCoverage(brief, Object.values(currentJournal.artifacts), evidence, document);
        const score = coverage.reduce((total, goal) => total + (goal.answerState === 'ANSWERED' ? 100 : goal.answerState === 'PARTIAL' ? 10 : 0), 0)
          - checked.qualityIssues.length + 64;
        const entry = { stepId, hash: serviceBodyHash(document), score: Math.max(0, score), document };
        const previous = bestDraft();
        const drafts = previous && previous.hash !== entry.hash ? [previous, entry] : [entry];
        return persistJournal({ ...currentJournal, quality: { ...currentJournal.quality!, drafts, goalCoverage: coverage } });
      };
      let draft = bestDraft();
      if (!draft) {
        const synthesis = await executeV2Step({ stepId: 'report-synth', phase: 'SYNTH', inputSchema: 'research.synthesize.v2',
            inputPayload: await modelInput(), maxOutputTokens: executionBounds.synthOutputTokens,
          dependencyIds: Object.keys(currentJournal.artifacts), questionIds: plan.subQuestions.map(question => question.questionId) });
        if (synthesis.kind === 'WAIT_CAPACITY') return { ...synthesis, usageJournal: currentJournal };
        if (synthesis.kind === 'UNCERTAIN') return 'UNCERTAIN';
        if (synthesis.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
        if (synthesis.kind === 'SETTLED') await preserveDraft('report-synth', synthesis.result);
        draft = bestDraft();
        const pendingRepair = currentJournal.steps['report-repair'];
        if (!draft && synthesis.kind === 'SETTLED' && (currentJournal.quality!.repairsUsed < 1
          || pendingRepair && ['WAIT_CAPACITY', 'PENDING', 'CLAIMED', 'BLOCKED_UNKNOWN'].includes(pendingRepair.status))) {
          const repair = await executeV2Step({ stepId: 'report-repair', phase: 'SYNTH', inputSchema: 'research.synthesize.v2',
            inputPayload: { ...await modelInput(), repairFeedback: ['Return a complete canonical document with valid assertion references, source anchors, goal coverage and the requested language.'] },
            maxOutputTokens: executionBounds.synthOutputTokens, dependencyIds: ['report-synth'] });
          if (repair.kind === 'WAIT_CAPACITY') return { ...repair, usageJournal: currentJournal };
          if (repair.kind === 'UNCERTAIN') return 'UNCERTAIN';
          if (repair.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
          if (repair.kind === 'SETTLED') await preserveDraft('report-repair', repair.result);
          draft = bestDraft();
        }
      }
      if (!draft) {
        const partial = buildSafePartial(plan.subQuestions, evidence, lease.input.language === 'vi'
          ? 'Nghiên cứu chưa tạo được báo cáo đầy đủ. Phần tài liệu đã đối chiếu được giữ lại để bạn tiếp tục nghiên cứu.'
          : 'The research report is unfinished. Verified research material is retained for further investigation.');
        return this.commitTerminal(lease, 'PARTIAL', 'SYNTHESIS_VALIDATION_PARTIAL', partial, evidence, traceId, currentJournal);
      }
      if (!currentJournal.quality!.review) {
        if (isNarrowDirectQuoteEligible({ brief, document: draft.document, artifacts: Object.values(currentJournal.artifacts), evidence })) {
          const result = researchReportReviewV1Schema.parse({ version: 1, action: 'ACCEPT',
            criteria: [{ goalId: brief.goals[0]!.goalId, criterionId: `${brief.goals[0]!.goalId}:criterion-1`, verdict: 'ANSWERED', assertionIds: draft.document.assertions.map(item => item.assertionId) }],
            safeAssertionIds: draft.document.assertions.map(item => item.assertionId), unsupportedAssertionIds: [], issues: [], researchGaps: [] });
          if (!(await persistJournal({ ...currentJournal, quality: { ...currentJournal.quality!, review: {
            stepId: 'direct-quote-check', reportHash: draft.hash, validationKind: 'DIRECT_QUOTE', result } } }))) return 'FENCED';
        }
      }
      if (!currentJournal.quality!.review) {
        const reviewStepId = currentJournal.quality!.refinementsUsed ? `report-review-${currentJournal.quality!.refinementsUsed}` : 'report-review';
        const reviewStep = await executeV2Step({ stepId: reviewStepId, phase: 'SYNTH', inputSchema: 'research.review.v1',
          inputPayload: await modelInput(draft.document), maxOutputTokens: currentJournal.quality!.bounds.reviewOutputTokens, dependencyIds: [draft.stepId] });
        if (reviewStep.kind === 'WAIT_CAPACITY') return { ...reviewStep, usageJournal: currentJournal };
        if (reviewStep.kind === 'UNCERTAIN') return 'UNCERTAIN';
        if (reviewStep.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
        const raw = reviewStep.kind === 'SETTLED' && reviewStep.result && typeof reviewStep.result === 'object' && 'review' in reviewStep.result
          ? reviewStep.result.review : undefined;
        const review = researchReportReviewV1Schema.safeParse(raw);
        const criteria = new Set(brief.goals.flatMap(goal => goal.answerCriteria.map((_, index) => `${goal.goalId}:criterion-${index + 1}`)));
        const assertionIds = new Set(draft.document.assertions.map(assertion => assertion.assertionId));
        const reviewPairs = review.success ? review.data.criteria.map(item => `${item.goalId}\0${item.criterionId}`) : [];
        if (review.success && new Set(reviewPairs).size === reviewPairs.length && review.data.criteria.every(item => criteria.has(item.criterionId)
          && brief.goals.some(goal => goal.goalId === item.goalId && goal.answerCriteria.some((_, index) => item.criterionId === `${goal.goalId}:criterion-${index + 1}`))
          && item.assertionIds.every(id => assertionIds.has(id))) && review.data.unsupportedAssertionIds.every(id => assertionIds.has(id))
          && review.data.safeAssertionIds.every(id => assertionIds.has(id) && !review.data.unsupportedAssertionIds.includes(id))
          && (review.data.action !== 'ACCEPT' || review.data.criteria.length === criteria.size)) {
          if (!(await persistJournal({ ...currentJournal, quality: { ...currentJournal.quality!, review: {
            stepId: reviewStepId, reportHash: draft.hash, result: review.data } } }))) return 'FENCED';
        }
      }
      const review = currentJournal.quality!.review?.result;
      if (!review) {
        const partial = buildSafePartial(plan.subQuestions, evidence, lease.input.language === 'vi'
          ? 'Báo cáo chưa hoàn tất bước đối chiếu. Phần tài liệu đã kiểm chứng được giữ lại để tiếp tục nghiên cứu.'
          : 'The report review is unfinished. Verified research material is retained for further research.');
        return this.commitTerminal(lease, 'PARTIAL', 'SYNTHESIS_VALIDATION_PARTIAL', partial, evidence, traceId, currentJournal);
      }
      if (review.action === 'RESEARCH_GAP' && !currentJournal.quality!.gapResearchUsed
        && currentJournal.discoveryRound < executionBounds.maxDiscoveryRounds - 1 && evidence.length < executionBounds.maxSources) {
        const gapGoals = new Set(review.researchGaps.map(gap => gap.goalId));
        const questions = plan.subQuestions.filter(question => gapGoals.has(question.questionId));
        const queries = review.researchGaps.flatMap(gap => gap.queries).slice(0, 6);
        if (questions.length && queries.length) {
          if (!(await persistJournal({ ...currentJournal, discoveryRound: currentJournal.discoveryRound + 1,
            quality: { ...currentJournal.quality!, gapResearchUsed: true } }))) return 'FENCED';
          const excluded = new Set(evidence.flatMap(item => item.normalizedUrl ? [item.normalizedUrl] : []));
          const retrieval = await runBoundedRetrieval({ version: 1, researchMode: effectiveMode, subQuestions: questions.slice(0, 4),
            queries, publisherFamilies: resolvedFamilies.slice(0, 6), clarificationNeeded: false }, [], excluded, questions, false);
          evidence = [...evidence, ...retrieval.newEvidence];
          if (!(await persistJournal({ ...currentJournal, evidenceRefs: evidence }))) return 'FENCED';
        }
      }
      const pendingRefinement = () => Object.values(currentJournal.steps).find(step => step.stepId.startsWith('report-refine-')
        && ['WAIT_CAPACITY', 'CLAIMED', 'PENDING', 'BLOCKED_UNKNOWN'].includes(step.status));
      while (!currentJournal.quality!.executionStopReason && review && review.action !== 'ACCEPT' && (currentJournal.quality!.refinementsUsed < 2 || pendingRefinement())) {
        const ordinal = pendingRefinement() ? Number(pendingRefinement()!.stepId.split('-').at(-1)) : currentJournal.quality!.refinementsUsed + 1;
        const refined = await executeV2Step({ stepId: `report-refine-${ordinal}`, phase: 'SYNTH', inputSchema: 'research.synthesize.v2',
          inputPayload: await modelInput(draft.document), maxOutputTokens: executionBounds.synthOutputTokens,
          dependencyIds: [draft.stepId, currentJournal.quality!.review!.stepId] });
        if (refined.kind === 'WAIT_CAPACITY') return { ...refined, usageJournal: currentJournal };
        if (refined.kind === 'UNCERTAIN') return 'UNCERTAIN';
        if (refined.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
        if (refined.kind !== 'SETTLED') break;
        await preserveDraft(`report-refine-${ordinal}`, refined.result);
        draft = bestDraft() ?? draft;
        if (currentJournal.quality!.review!.reportHash !== draft.hash) {
          const { review: _previousReview, ...quality } = currentJournal.quality!;
          if (!(await persistJournal({ ...currentJournal, quality }))) return 'FENCED';
          return finalizeQualityReport();
        }
        break;
      }
      if (review.issues.some(issue => issue.severity === 'CRITICAL' || issue.code === 'DISCLOSURE'
        || issue.severity === 'MAJOR' && ['GROUNDING', 'LANGUAGE', 'CONTRADICTION'].includes(issue.code))) {
        const partial = buildSafePartial(plan.subQuestions, evidence, lease.input.language === 'vi'
          ? 'Báo cáo cần được rà soát thêm. Phần tài liệu đã đối chiếu được giữ lại để bạn tiếp tục nghiên cứu.'
          : 'The report needs further review. Verified research material is retained.');
        return this.commitTerminal(lease, 'PARTIAL', 'SYNTHESIS_VALIDATION_PARTIAL', partial, evidence, traceId, currentJournal);
      }
      if (review.unsupportedAssertionIds.length) {
        const unsupported = new Set(review.unsupportedAssertionIds);
        const unflagged = safeDrafts().filter(item => item.document.assertions.every(assertion => !unsupported.has(assertion.assertionId)))
          .sort((left, right) => right.score - left.score)[0];
        if (!unflagged) {
          const partial = buildSafePartial(plan.subQuestions, evidence, lease.input.language === 'vi'
            ? 'Báo cáo cần được đối chiếu thêm trước khi sử dụng. Phần tài liệu đã kiểm chứng được giữ lại.'
            : 'The report needs further verification before use. Verified research material is retained.');
          return this.commitTerminal(lease, 'PARTIAL', 'SYNTHESIS_VALIDATION_PARTIAL', partial, evidence, traceId, currentJournal);
        }
        draft = unflagged;
      }
      if (currentJournal.quality!.review?.reportHash !== draft.hash) {
        const partial = buildSafePartial(plan.subQuestions, evidence, lease.input.language === 'vi'
          ? 'Báo cáo chưa được đối chiếu đầy đủ. Phần tài liệu đã kiểm chứng được giữ lại.'
          : 'The report has not been fully reviewed. Verified material is retained.');
        return this.commitTerminal(lease, 'PARTIAL', 'SYNTHESIS_VALIDATION_PARTIAL', partial, evidence, traceId, currentJournal);
      }
      if (draft.document.assertions.some(assertion => !review.safeAssertionIds.includes(assertion.assertionId))) {
        const partial = buildSafePartial(plan.subQuestions, evidence, lease.input.language === 'vi'
          ? 'Báo cáo cần được đối chiếu thêm trước khi sử dụng. Phần tài liệu đã kiểm chứng được giữ lại.'
          : 'The report requires further verification. Verified research material is retained.');
        return this.commitTerminal(lease, 'PARTIAL', 'SYNTHESIS_VALIDATION_PARTIAL', partial, evidence, traceId, currentJournal);
      }
      const coverage = assessResearchGoalCoverage(brief, Object.values(currentJournal.artifacts), evidence, draft.document);
      const sources = hydrateResearchReportEvidence(draft.document, evidence).sources;
      const complete = !currentJournal.quality!.executionStopReason && sources.length > 0 && review?.action === 'ACCEPT' && currentJournal.quality!.review?.reportHash === draft.hash
        && coverage.every(goal => goal.answerState === 'ANSWERED' && goal.evidenceState === 'SUFFICIENT');
      const result = researchResultV1Schema.parse({ version: 1, status: sources.length === 0 ? 'INSUFFICIENT_EVIDENCE' : complete ? 'COMPLETE' : 'PARTIAL',
        summary: draft.document.summary, reportDocument: draft.document,
        findings: draft.document.assertions.filter(assertion => assertion.kind !== 'ASSUMPTION').slice(0, 12).map(assertion => ({
          findingId: assertion.assertionId, questionId: assertion.goalIds[0], claim: assertion.text.slice(0, 1_500),
          status: assertion.kind === 'VERIFIED_FACT' ? 'SUPPORTED' : 'INSUFFICIENT',
          provenance: assertion.kind === 'VERIFIED_FACT' ? 'VERIFIED_SOURCE' : 'MODEL_KNOWLEDGE_UNVERIFIED',
          evidenceIds: assertion.kind === 'VERIFIED_FACT' ? assertion.evidenceAnchors.map(anchor => anchor.evidenceId).slice(0, 6) : [],
          scopeOrVersion: assertion.kind === 'VERIFIED_FACT' ? assertion.scopeOrVersion.slice(0, 200) : 'Informed recommendation',
        })),
        sources: sources.map(source => ({ evidenceId: source.evidenceId, publisherKey: source.publisherKey, title: source.title,
          ...(source.normalizedUrl ? { url: source.normalizedUrl } : {}), ...(source.entityId ? { entityId: source.entityId } : {}),
          ...(source.attribution ? { attribution: source.attribution } : {}), ...(source.licenseUrl ? { licenseUrl: source.licenseUrl } : {}),
          ...(source.publishedAtOrVersion ? { publishedAtOrVersion: source.publishedAtOrVersion } : {}), retrievedAt: source.retrievedAt, rightsRef: source.rightsRef })),
        conflicts: [], limitations: draft.document.materialLimitations.map(item => item.text).slice(0, 6), asOf: currentJournal.asOf,
        reportMeta: { researchMode: effectiveMode, generatedAt: currentJournal.asOf,
          provenanceMode: sources.length === 0 ? 'MODEL_ONLY_ADVISORY' : complete ? 'EVIDENCE_BACKED' : 'PARTIAL_EVIDENCE' },
      });
      return this.commitTerminal(lease, complete ? 'COMPLETED' : 'PARTIAL', complete ? undefined : 'INSUFFICIENT_EVIDENCE', result, evidence, traceId, currentJournal);
    };

    if (finalizationStarted) return finalizeQualityReport();
    if (evidence.length === 0 && currentJournal.quality?.finalizationVersion !== 1) {
      if (currentJournal.qualityVersion === 1) return finalizeQualityReport();
      if (currentJournal.providerPin && !plan.insufficientReason) {
        const advice = await executeV2Step({ stepId: 'synth-advisory', phase: 'SYNTH', inputSchema: 'research.synthesize.v2',
          inputPayload: { goal: lease.input.goal, language: lease.input.language, researchMode: effectiveMode,
            ...(lease.input.additionalContext ? { additionalContext: lease.input.additionalContext } : {}),
            ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
            ...(outputProfile ? { outputProfile } : {}), asOf: currentJournal.asOf, subQuestions: plan.subQuestions,
            artifacts: [], selectedExcerpts: [],
          }, maxOutputTokens: executionBounds.synthOutputTokens });
        if (advice.kind === 'WAIT_CAPACITY') return { kind: 'WAIT_CAPACITY', retryAt: advice.retryAt, dimension: advice.dimension, stepId: advice.stepId, usageJournal: currentJournal };
        if (advice.kind === 'UNCERTAIN') return 'UNCERTAIN';
        if (advice.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
        if (advice.kind === 'SETTLED') {
          const raw = advice.result && typeof advice.result === 'object' && 'result' in advice.result ? advice.result.result : advice.result;
          const normalized = normalizeResearchSynthesisProviderOutput(raw, []);
          const parsedAdvice = researchResultV1Schema.safeParse(normalized);
          const checkedAdvice = parsedAdvice.success ? validateResearchResult({ ...parsedAdvice.data, status: 'INSUFFICIENT_EVIDENCE' }, [], {
            allowedQuestionIds: plan.subQuestions.map((question) => question.questionId), strictV2: true,
            researchMode: effectiveMode, outputProfile, versionConstraint: effectiveVersionConstraint,
          }) : undefined;
          if (checkedAdvice?.valid && checkedAdvice.normalizedResult && parsedAdvice.success && parsedAdvice.data.sources.length === 0 && parsedAdvice.data.findings.every((finding) => finding.evidenceIds.length === 0 && finding.status !== 'SUPPORTED' && finding.status !== 'CONFLICTING')) {
            return this.commitTerminal(lease, 'PARTIAL', 'INSUFFICIENT_EVIDENCE', { ...checkedAdvice.normalizedResult, status: 'INSUFFICIENT_EVIDENCE',
              reportMeta: { researchMode: effectiveMode, generatedAt: currentJournal.asOf, provenanceMode: 'MODEL_ONLY_ADVISORY', ...(outputProfile ? { outputProfile } : {}) },
            }, [], traceId, currentJournal);
          }
        }
      }
      const insufficientMsg = lease.input.language === 'vi'
        ? 'Không tìm thấy nguồn tài liệu công khai được phê duyệt phù hợp để kiểm chứng các câu hỏi nghiên cứu.'
        : 'No matching approved public sources were found to verify the research questions.';
      const insufficientResult = buildSafePartial(plan.subQuestions, [], insufficientMsg, 'INSUFFICIENT_EVIDENCE');
      return this.commitTerminal(lease, 'PARTIAL', 'INSUFFICIENT_EVIDENCE', insufficientResult, [], traceId, currentJournal);
    }

    // --- 3. ITERATIVE ANALYZE + GAP DISCOVERY + SYNTH V2 ---
    await persistJournal({ ...currentJournal, cursor: 'SYNTHESIZE' });
    const shouldTryFastPath = false;

    let rawCandidateResult: unknown;

    if (shouldTryFastPath) {
      const synthFast = await executeV2Step({
        stepId: 'synth-fast',
        phase: 'SYNTH',
        inputSchema: 'research.synthesize.v1',
        inputPayload: {
          goal: lease.input.goal,
        ...(lease.input.additionalContext ? { additionalContext: lease.input.additionalContext } : {}),
          language: lease.input.language,
          researchMode: effectiveMode,
          ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
          asOf: currentJournal.asOf,
          subQuestions: plan.subQuestions,
          evidencePacket: evidence.slice(0, 3),
          ...(currentJournal.observation ? { observation: currentJournal.observation } : {}),
        },
        maxOutputTokens: synthMaxOutput,
        dependencyIds: ['plan-1'],
        questionIds: plan.subQuestions.map((q) => q.questionId),
      });
      if (synthFast.kind === 'WAIT_CAPACITY') {
        return { kind: 'WAIT_CAPACITY', retryAt: synthFast.retryAt, dimension: synthFast.dimension, stepId: synthFast.stepId, usageJournal: currentJournal };
      }
      if (synthFast.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
      if (synthFast.kind === 'UNCERTAIN') return 'UNCERTAIN';
      if (synthFast.kind === 'SETTLED') {
        rawCandidateResult = synthFast.result;
      } else if (synthFast.kind === 'REQUEST_TOO_LARGE') {
        await persistJournal({ ...currentJournal, adaptationUsed: true });
      } else {
        const partial = buildSafePartial(
          plan.subQuestions,
          evidence,
          lease.input.language === 'vi'
            ? 'Không đủ ngân sách hoặc khả năng đáp ứng của AI để hoàn tất tổng hợp.'
            : 'Insufficient AI capacity or budget to complete synthesis.',
        );
        return this.commitTerminal(
          lease,
          'PARTIAL',
          synthFast.kind === 'CAPACITY_EXHAUSTED' ? 'PROVIDER_QUOTA_EXHAUSTED' : 'SYNTHESIS_FALLBACK',
          partial,
          evidence,
          traceId,
          currentJournal,
        );
      }
    }

    // Split path: chunked ANALYZE V2 + gap-driven discovery loop + SYNTH V2
    if (!rawCandidateResult) {
      const requiredQIds = plan.subQuestions.map((q) => q.questionId);
      const allowedQSet = new Set(requiredQIds);

      const computeMissingQuestionIds = (
        artifactsMap: Record<string, ResearchStepArtifactV2>,
        evList: readonly ResearchEvidenceV1[],
      ): string[] => {
        if (currentJournal.quality?.brief) return assessResearchGoalCoverage(currentJournal.quality.brief, Object.values(artifactsMap), evList)
          .filter(goal => goal.evidenceState !== 'SUFFICIENT').map(goal => goal.goalId);
        const validEvIds = new Set(evList.map((e) => e.evidenceId));
        const covered = new Set<string>();
        for (const art of Object.values(artifactsMap)) {
          for (const claim of art.claims) {
            if (
              (claim.status === 'SUPPORTED' || claim.status === 'CONFLICTING') &&
              claim.evidenceIds.some((id) => validEvIds.has(id))
            ) {
              covered.add(claim.questionId);
            }
          }
        }
        return requiredQIds.filter((qId) => !covered.has(qId));
      };

      const analyzeChunks = async (
        targetEvidence: ResearchEvidenceV1[],
        targetSubQuestions: ResearchPlanV2['subQuestions'],
        stepPrefix: string,
      ): Promise<
        | { ok: true; stepIds: string[] }
        | { ok: false; disposition: ResearchRunDisposition }
      > => {
        if (currentJournal.qualityVersion === 1 && targetSubQuestions.length > 4) {
          const stepIds: string[] = [];
          for (let start = 0; start < targetSubQuestions.length; start += 4) {
            const batch = await analyzeChunks(targetEvidence, targetSubQuestions.slice(start, start + 4), `${stepPrefix}-goals-${start / 4 + 1}`);
            if (!batch.ok) return batch;
            stepIds.push(...batch.stepIds);
          }
          return { ok: true, stepIds };
        }
        const chunkSize = currentJournal.adaptationUsed ? 1 : (isHighCapacity ? 4 : 2);
        const suffix = currentJournal.quality ? getResearchFinalizationSuffixReserve({ repairsUsed: currentJournal.quality.repairsUsed,
          refinementsUsed: currentJournal.quality.refinementsUsed, reviewCompleted: Boolean(currentJournal.quality.review),
          postRefinementReviewsUsed: Object.values(currentJournal.steps).filter(step => /^report-review-[12]$/u.test(step.stepId) && step.status !== 'PENDING').length }, currentJournal.quality.bounds) : undefined;
        if (suffix && lease.deadlineAt.getTime() - Date.now() < suffix.callTimeMs + suffix.checkpointMarginMs + executionBounds.analyzeTimeoutMs) {
          return { ok: true, stepIds: [] };
        }
        const remainingGenBudget = Math.max(0, executionBounds.maxGenerateCalls - currentJournal.metrics.generateCalls - (suffix?.generateCalls ?? 2));
        const maxAnalyzeChunks = Math.max(0, Math.min(remainingGenBudget, isHighCapacity ? 4 : executionBounds.maxGenerateCalls - 2));
        if (maxAnalyzeChunks === 0) return { ok: true, stepIds: [] };
        const selectEvidence = currentJournal.quality?.contentVersion === 1 ? selectBalancedEvidenceForQuestions : selectRelevantEvidenceForQuestions;
        const rankedEvidence =
          targetEvidence.length > maxAnalyzeChunks * chunkSize
            ? selectEvidence(targetEvidence, targetSubQuestions, maxAnalyzeChunks * chunkSize, excerptChars)
            : targetEvidence;
        const chunks: ResearchEvidenceV1[][] = [];
        for (let i = 0; i < rankedEvidence.length && chunks.length < maxAnalyzeChunks; i += chunkSize) {
          chunks.push(rankedEvidence.slice(i, i + chunkSize));
        }
        const allowedEvSet = new Set(evidence.map((e) => e.evidenceId));
        const stepIds: string[] = [];

        for (let i = 0; i < chunks.length; i += 1) {
          let chunk = chunks[i]!;
          const stepId = `${stepPrefix}-${i + 1}`;
          stepIds.push(stepId);
          if (currentJournal.artifacts[stepId]) continue;
          if (currentJournal.quality && (currentJournal.steps[stepId]?.status === 'FAILED'
            || currentJournal.steps[stepId]?.lastReason === 'ARTIFACT_INVALID')) continue;

          const buildAnalyzePayload = (refs: ResearchEvidenceV1[]) => {
            const basePayload = {
              goal: lease.input.goal,
        ...(lease.input.additionalContext ? { additionalContext: lease.input.additionalContext } : {}),
              language: lease.input.language,
              researchMode: effectiveMode,
              ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
              asOf: currentJournal.asOf,
              ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
              questionIds: targetSubQuestions.map((q) => q.questionId),
              subQuestions: targetSubQuestions,
              evidenceRefs: refs,
            };
            return {
              basisHash: serviceBodyHash(basePayload),
              basePayload,
            };
          };

          let { basisHash: chunkBasisHash, basePayload: analyzeBasisPayload } = buildAnalyzePayload(chunk);
          let analyzeStep = await executeV2Step({
            stepId,
            phase: 'ANALYZE',
            inputSchema: 'research.analyze.v2',
            inputPayload: {
              stepId,
              basisHash: chunkBasisHash,
              ...analyzeBasisPayload,
            },
            maxOutputTokens: analyzeMaxOutput,
            dependencyIds: ['plan-1'],
            questionIds: targetSubQuestions.map((q) => q.questionId),
          });
          if (analyzeStep.kind === 'REQUEST_TOO_LARGE' && (chunk.length > 1 || analyzeMaxOutput > executionBounds.groqAnalyzeOutputTokens)) {
            await persistJournal({ ...currentJournal, adaptationUsed: true });
            if (chunk.length > 1) {
              chunk = selectEvidence(chunk, targetSubQuestions, 1, 1_450).slice(0, 1);
            }
            const narrowed = buildAnalyzePayload(chunk);
            chunkBasisHash = narrowed.basisHash;
            analyzeBasisPayload = narrowed.basePayload;
            analyzeStep = await executeV2Step({
              stepId,
              phase: 'ANALYZE',
              inputSchema: 'research.analyze.v2',
              inputPayload: {
                stepId,
                basisHash: chunkBasisHash,
                ...analyzeBasisPayload,
              },
              maxOutputTokens: Math.min(analyzeMaxOutput, executionBounds.groqAnalyzeOutputTokens),
              dependencyIds: ['plan-1'],
              questionIds: targetSubQuestions.map((q) => q.questionId),
            });
          }
          if (analyzeStep.kind === 'WAIT_CAPACITY') {
            return { ok: false, disposition: { kind: 'WAIT_CAPACITY', retryAt: analyzeStep.retryAt, dimension: analyzeStep.dimension, stepId: analyzeStep.stepId, usageJournal: currentJournal } };
          }
          if (analyzeStep.kind === 'FENCED_OR_EXPIRED') return { ok: false, disposition: isExpired() ? 'EXPIRED' : 'FENCED' };
          if (analyzeStep.kind === 'UNCERTAIN') return { ok: false, disposition: 'UNCERTAIN' };
          if (currentJournal.quality && analyzeStep.kind === 'FAILED') continue;
          if (analyzeStep.kind !== 'SETTLED') {
            const partial = buildSafePartial(
              plan.subQuestions,
              evidence,
              lease.input.language === 'vi'
                ? 'Việc phân tích tài liệu tạm gián đoạn. Phần đã đối chiếu được giữ lại để bạn tiếp tục nghiên cứu.'
                : 'Document analysis was interrupted. Verified material is retained for further research.',
            );
            return {
              ok: false,
              disposition: await this.commitTerminal(
                lease,
                'PARTIAL',
                analyzeStep.kind === 'CAPACITY_EXHAUSTED' ? 'PROVIDER_QUOTA_EXHAUSTED' : 'SYNTHESIS_FALLBACK',
                partial,
                evidence,
                traceId,
                currentJournal,
              ),
            };
          }

          const rawArt = (analyzeStep.result as { artifact?: unknown })?.artifact ?? analyzeStep.result;
          const parsedArt = researchStepArtifactV2Schema.safeParse(
            rawArt && typeof rawArt === 'object' && !Array.isArray(rawArt)
              ? {
                  ...(rawArt as Record<string, unknown>),
                  stepId,
                  phase: 'ANALYZE',
                  basisHash: chunkBasisHash,
                  provider: analyzeStep.provider,
                  model: analyzeStep.model,
                }
              : rawArt,
          );
          if (!parsedArt.success) {
            if (currentJournal.quality) {
              const diagnostic = researchQualityStepResultV1Schema.safeParse(analyzeStep.result);
              const quality = currentJournal.quality.contentVersion === 1 && !(diagnostic.success && 'failure' in diagnostic.data)
                ? { ...currentJournal.quality, lastFailure: { version: 1 as const, stage: 'ANALYZE' as const, code: 'SCHEMA_MISMATCH' as const } }
                : currentJournal.quality;
              if (!(await persistJournal({ ...currentJournal, steps: { ...currentJournal.steps,
                [stepId]: { ...currentJournal.steps[stepId]!, lastReason: 'ARTIFACT_INVALID' } }, quality }))) {
                return { ok: false, disposition: isExpired() ? 'EXPIRED' : 'FENCED' };
              }
              continue;
            }
            const partial = buildSafePartial(plan.subQuestions, evidence, lease.input.language === 'vi'
              ? 'Một phần phân tích chưa hoàn tất. Phần tài liệu đã đối chiếu được giữ lại.'
              : 'Some analysis remains unfinished. Verified research material is retained.');
            return { ok: false, disposition: await this.commitTerminal(lease, 'PARTIAL', 'SYNTHESIS_FALLBACK', partial, evidence, traceId, currentJournal) };
          }
          const artCheck = validateResearchStepArtifactV2(parsedArt.data, allowedEvSet, allowedQSet, evidence, effectiveVersionConstraint);
          if (!artCheck.valid) {
            if (currentJournal.quality?.contentVersion === 1 && !(await persistJournal({ ...currentJournal,
              quality: { ...currentJournal.quality, lastFailure: { version: 1, stage: 'ANALYZE', code: 'VALIDATION_FAILURE' } } }))) {
              return { ok: false, disposition: isExpired() ? 'EXPIRED' : 'FENCED' };
            }
            const filteredClaims = parsedArt.data.claims.filter(
              (c) => allowedQSet.has(c.questionId) && c.evidenceIds.every((id) => allowedEvSet.has(id)) && validateResearchStepArtifactV2({ ...parsedArt.data, claims: [c] }, allowedEvSet, allowedQSet, evidence, effectiveVersionConstraint).valid,
            );
            parsedArt.data.claims = filteredClaims;
          }
          if (currentJournal.quality?.brief) parsedArt.data.searchedQueryIds = currentJournal.quality.brief.queryPlan
            .filter(query => currentJournal.quality!.searchedQueryIds.includes(query.queryId)
              && query.goalIds.some(id => targetSubQuestions.some(question => question.questionId === id)))
            .map(query => query.queryId);
          const nextArtifacts = { ...currentJournal.artifacts, [stepId]: parsedArt.data };
          const savedArt = await persistJournal({
            ...currentJournal,
            artifacts: nextArtifacts,
            ...(currentJournal.quality?.brief ? { quality: { ...currentJournal.quality,
              goalCoverage: assessResearchGoalCoverage(currentJournal.quality.brief, Object.values(nextArtifacts), evidence) } } : {}),
          });
          if (!savedArt) return { ok: false, disposition: isExpired() ? 'EXPIRED' : 'FENCED' };
        }
        return { ok: true, stepIds };
      };

      const initialAnalyze = await analyzeChunks(evidence, plan.subQuestions, 'analyze');
      if (!initialAnalyze.ok) return initialAnalyze.disposition;

      // Gap-driven iterative discovery loop: when a required subQuestion still lacks verified support,
      // actively seek additional official documentation before concluding PARTIAL.
      for (
        let round = currentJournal.discoveryRound;
        round < executionBounds.maxDiscoveryRounds - 1;
        round += 1
      ) {
        if (currentJournal.quality?.executionStopReason) break;
        const missingQIds = computeMissingQuestionIds(currentJournal.artifacts, evidence);
        if (missingQIds.length === 0) break;
        const remainingGen = executionBounds.maxGenerateCalls - currentJournal.metrics.generateCalls;
        const finalization = currentJournal.quality ? getResearchFinalizationSuffixReserve({ repairsUsed: currentJournal.quality.repairsUsed,
          refinementsUsed: currentJournal.quality.refinementsUsed, reviewCompleted: Boolean(currentJournal.quality.review),
          postRefinementReviewsUsed: Object.values(currentJournal.steps).filter(step => /^report-review-[12]$/u.test(step.stepId) && step.status !== 'PENDING').length }, currentJournal.quality.bounds) : undefined;
        if (
          remainingGen < (finalization ? finalization.generateCalls + 1 : 3) ||
          evidence.length >= executionBounds.maxSources ||
          Date.now() + (finalization ? finalization.callTimeMs + finalization.checkpointMarginMs + executionBounds.analyzeTimeoutMs : 25_000) >= lease.deadlineAt.getTime()
        ) {
          break;
        }

        const fetchedUrls = new Set(
          [...evidence.map((e) => e.normalizedUrl).filter((u): u is string => Boolean(u)), ...(currentJournal.failedSourceUrls ?? [])],
        );
        const unreadCandidates = currentJournal.candidateRefs.filter(
          (c) => !fetchedUrls.has(c.normalizedUrl) && (!vibiAuthorization || allowedPublishers.has(c.publisherKey)),
        );
        const missingQuestions = plan.subQuestions.filter((q) => missingQIds.includes(q.questionId));
        let action: ResearchToolActionV1;
        const candidateAction: ResearchToolActionV1 = { kind: 'READ_SOURCE',
          candidateIds: unreadCandidates.slice(0, 4).map((candidate) => candidate.candidateId), questionIds: missingQIds };
        if (currentJournal.providerPin && unreadCandidates.length > 0
          && !currentJournal.triedActionFingerprints.includes(normalizeActionFingerprint(candidateAction))) {
          action = candidateAction;
        } else {
        const decideStepId = `decide-r${round + 1}`;
        const decideRes = await executeV2Step({
          stepId: decideStepId,
          phase: 'DECIDE',
          inputSchema: 'research.next-action.v1',
          inputPayload: {
            goal: lease.input.goal,
        ...(lease.input.additionalContext ? { additionalContext: lease.input.additionalContext } : {}),
            language: lease.input.language,
            researchMode: effectiveMode,
            ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
            subQuestions: missingQuestions,
            ...(effectiveVersionConstraint ? { versionConstraint: effectiveVersionConstraint } : {}),
            candidates: unreadCandidates.slice(0, 12).map((c) => ({
              candidateId: c.candidateId,
              publisherKey: c.publisherKey,
              title: c.title,
              path: (() => {
                try { return new URL(c.normalizedUrl).pathname; } catch { return c.normalizedUrl; }
              })(),
            })),
            evidence: evidence.slice(0, 8).map((ev) => ({
              evidenceId: ev.evidenceId,
              title: ev.title,
              ...(ev.publishedAtOrVersion ? { version: ev.publishedAtOrVersion } : {}),
              ...(ev.excerpt ? { excerpt: ev.excerpt.slice(0, 350) } : {}),
              stale: ev.stale,
            })),
            observation: {
              evidenceIds: evidence.map((e) => e.evidenceId),
              supportedQuestionIds: requiredQIds.filter((qId) => !missingQIds.includes(qId)),
              missingQuestionIds: missingQIds,
              conflicts: [],
              catalogStatus: currentJournal.observation?.catalogStatus ?? 'NOT_REQUESTED',
              availableCandidateIds: unreadCandidates.slice(0, 12).map((c) => c.candidateId),
              remainingCalls: remainingGen,
              remainingIndexGets: Math.max(0, executionBounds.maxIndexGets - currentJournal.readDebits.reduce((s, d) => s + d.indexGetsUsed, 0)),
              remainingSourceGets: Math.max(0, executionBounds.maxSourceGets - currentJournal.readDebits.reduce((s, d) => s + d.sourceGetsUsed, 0)),
            },
            allowedPublishers: [...allowedPublishers],
          },
          maxOutputTokens: executionBounds.decideOutputTokens,
          dependencyIds: Object.keys(currentJournal.artifacts),
          questionIds: missingQIds,
        });

        if (decideRes.kind === 'WAIT_CAPACITY') {
          return { kind: 'WAIT_CAPACITY', retryAt: decideRes.retryAt, dimension: decideRes.dimension, stepId: decideRes.stepId, usageJournal: currentJournal };
        }
        if (decideRes.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
        if (decideRes.kind === 'UNCERTAIN') return 'UNCERTAIN';
        if (decideRes.kind !== 'SETTLED') break;

        const rawDecision =
          decideRes.result && typeof decideRes.result === 'object' && !Array.isArray(decideRes.result) && 'decision' in decideRes.result
            ? (decideRes.result as { decision: unknown }).decision
            : decideRes.result;
        const parsedDec = researchDecisionV1Schema.safeParse(rawDecision);
        if (!parsedDec.success || parsedDec.data.kind !== 'READ_ACTION') break;

        action = parsedDec.data.action;
        }
        const fingerprint = normalizeActionFingerprint(action);
        if (currentJournal.triedActionFingerprints.includes(fingerprint)) {
          continue;
        }

        let roundPlan: ResearchPlanV1;
        let targetedExtras: ExternalSearchCandidate[] = [];
        let runCatalog = false;

        if (action.kind === 'SEARCH_INDEX') {
          const validFamilies = action.publisherFamilies.filter((f) => allowedPublishers.has(f));
          roundPlan = {
            version: 1,
            researchMode: effectiveMode,
            subQuestions: missingQuestions,
            queries: [action.query, ...plan.queries.slice(0, 2)],
            publisherFamilies: validFamilies.length > 0 ? validFamilies : resolvedFamilies,
            clarificationNeeded: false,
          };
          targetedExtras = unreadCandidates.map((c, idx) => ({
            evidenceId: c.candidateId,
            sourceKind: 'EXTERNAL' as const,
            publisherKey: c.publisherKey,
            normalizedUrl: c.normalizedUrl,
            title: c.title,
            rightsRef: APPROVED_PUBLISHERS.find((p) => p.publisherKey === c.publisherKey)?.rightsRef ?? 'PUBLIC_APPROVED',
            score: Math.max(10, 60 - idx),
          }));
        } else if (action.kind === 'READ_SOURCE') {
          const selectedSet = new Set(action.candidateIds);
          const picked = unreadCandidates.filter((c) => selectedSet.has(c.candidateId));
          targetedExtras = (picked.length > 0 ? picked : unreadCandidates.slice(0, 4)).map((c, idx) => ({
            evidenceId: c.candidateId,
            sourceKind: 'EXTERNAL' as const,
            publisherKey: c.publisherKey,
            normalizedUrl: c.normalizedUrl,
            title: c.title,
            rightsRef: APPROVED_PUBLISHERS.find((p) => p.publisherKey === c.publisherKey)?.rightsRef ?? 'PUBLIC_APPROVED',
            score: 90 - idx,
          }));
          roundPlan = {
            version: 1,
            researchMode: effectiveMode,
            subQuestions: missingQuestions,
            queries: plan.queries,
            publisherFamilies: resolvedFamilies,
            clarificationNeeded: false,
          };
        } else {
          runCatalog = !vibiAuthorization;
          roundPlan = {
            version: 1,
            researchMode: effectiveMode,
            subQuestions: missingQuestions,
            queries: [action.query],
            publisherFamilies: resolvedFamilies,
            clarificationNeeded: false,
          };
        }

        const followRetrieval = await runBoundedRetrieval(
          roundPlan,
          targetedExtras,
          fetchedUrls,
          missingQuestions,
          runCatalog,
        );
        if (followRetrieval.newEvidence.length === 0) {
          await persistJournal({
            ...currentJournal,
            discoveryRound: round + 1,
            triedActionFingerprints: [...currentJournal.triedActionFingerprints, fingerprint].slice(-24),
          });
          continue;
        }

        evidence = [...evidence, ...followRetrieval.newEvidence].slice(0, executionBounds.maxSources);
        const existingUrlSet = new Set(currentJournal.candidateRefs.map((c) => c.normalizedUrl));
        const newCandRefs: ResearchCandidateRef[] = followRetrieval.candidates
          .filter((c) => !existingUrlSet.has(c.normalizedUrl))
          .slice(0, 16)
          .map((c) => ({
            candidateId: c.evidenceId,
            publisherKey: c.publisherKey,
            normalizedUrl: c.normalizedUrl,
            title: c.title,
            epoch: 1,
          }));
        const savedRound = await persistJournal({
          ...currentJournal,
          discoveryRound: round + 1,
          triedActionFingerprints: [...currentJournal.triedActionFingerprints, fingerprint].slice(-24),
          candidateRefs: [...currentJournal.candidateRefs, ...newCandRefs].slice(0, 64),
          evidenceRefs: evidence,

        });
        if (!savedRound) return isExpired() ? 'EXPIRED' : 'FENCED';

        const followAnalyze = await analyzeChunks(
          followRetrieval.newEvidence,
          missingQuestions,
          `analyze-r${round + 1}`,
        );
        if (!followAnalyze.ok) return followAnalyze.disposition;
      }

      if (currentJournal.observation) {
        const missingQuestionIds = computeMissingQuestionIds(currentJournal.artifacts, evidence);
        if (!(await persistJournal({ ...currentJournal, observation: { ...currentJournal.observation,
          supportedQuestionIds: requiredQIds.filter((id) => !missingQuestionIds.includes(id)), missingQuestionIds,
        } }))) return isExpired() ? 'EXPIRED' : 'FENCED';
      }
      const settledArtifactKeys = Object.keys(currentJournal.artifacts);
      const chunkArtifacts = settledArtifactKeys
        .map((id) => currentJournal.artifacts[id])
        .filter((a): a is ResearchStepArtifactV2 => Boolean(a));
      const allowedEvSet = new Set(evidence.map((e) => e.evidenceId));
      const settledArtifacts = vibiAuthorization ? filterVibiResearchArtifacts(chunkArtifacts, allowedEvSet) : chunkArtifacts;
      const synthSelectedExcerpts = selectRelevantEvidenceForQuestions(evidence, plan.subQuestions, isHighCapacity ? 8 : 2, isHighCapacity ? 3_200 : 550);
      if (currentJournal.qualityVersion === 1) return finalizeQualityReport();

      let synthV2 = await executeV2Step({
        stepId: 'synth-v2',
        phase: 'SYNTH',
        inputSchema: 'research.synthesize.v2',
        inputPayload: {
          ...(plan.outputProfile ? { outputProfile: plan.outputProfile } : {}),
          goal: lease.input.goal,
        ...(lease.input.additionalContext ? { additionalContext: lease.input.additionalContext } : {}),
          language: lease.input.language,
          researchMode: effectiveMode,
          ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
          asOf: currentJournal.asOf,
          ...(effectiveVersionConstraint ? { versionConstraint: effectiveVersionConstraint } : {}),
          subQuestions: plan.subQuestions,
          artifacts: settledArtifacts,
          selectedExcerpts: synthSelectedExcerpts,
          ...(currentJournal.observation ? { observation: currentJournal.observation } : {}),
        },
        maxOutputTokens: synthMaxOutput,
        dependencyIds: settledArtifactKeys,
        questionIds: plan.subQuestions.map((q) => q.questionId),
      });

      if (synthV2.kind === 'REQUEST_TOO_LARGE' || (synthV2.kind === 'FAILED' && synthV2.reason === 'PROVIDER_RESPONSE_INVALID')) {
        const retryMaxOutput = synthV2.kind === 'REQUEST_TOO_LARGE'
          ? Math.min(synthMaxOutput, executionBounds.groqSynthOutputTokens)
          : synthMaxOutput;
        await persistJournal({ ...currentJournal, adaptationUsed: true });
        synthV2 = await executeV2Step({
          stepId: 'synth-v2-compact',
          phase: 'SYNTH',
          inputSchema: 'research.synthesize.v2',
          inputPayload: {
          ...(plan.outputProfile ? { outputProfile: plan.outputProfile } : {}),
            goal: lease.input.goal,
        ...(lease.input.additionalContext ? { additionalContext: lease.input.additionalContext } : {}),
            language: lease.input.language,
            researchMode: effectiveMode,
            ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
            asOf: currentJournal.asOf,
            ...(effectiveVersionConstraint ? { versionConstraint: effectiveVersionConstraint } : {}),
            subQuestions: plan.subQuestions,
            artifacts: settledArtifacts,
            selectedExcerpts: selectRelevantEvidenceForQuestions(evidence, plan.subQuestions, 2, 400),
          },
          maxOutputTokens: retryMaxOutput,
          dependencyIds: settledArtifactKeys,
          questionIds: plan.subQuestions.map((q) => q.questionId),
        });
      }

      if (synthV2.kind === 'WAIT_CAPACITY') {
        return { kind: 'WAIT_CAPACITY', retryAt: synthV2.retryAt, dimension: synthV2.dimension, stepId: synthV2.stepId, usageJournal: currentJournal };
      }
      if (synthV2.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
      if (synthV2.kind === 'UNCERTAIN') return 'UNCERTAIN';
      if (synthV2.kind !== 'SETTLED') {
        const partial = buildSafePartial(
          plan.subQuestions,
          evidence,
          lease.input.language === 'vi'
            ? 'Không đủ năng lực tổng hợp để hoàn tất báo cáo; các phát hiện đã phân tích được lưu bên dưới.'
            : 'Insufficient synthesis capacity to finish the final report; analyzed findings have been preserved below.',
        );
        return this.commitTerminal(
          lease,
          'PARTIAL',
          synthV2.kind === 'CAPACITY_EXHAUSTED' ? 'PROVIDER_QUOTA_EXHAUSTED' : 'SYNTHESIS_FALLBACK',
          partial,
          evidence,
          traceId,
          currentJournal,
        );
      }
      rawCandidateResult = synthV2.result;
    }

    // --- 4. STRICT V2 VALIDATION & BOUNDED REPAIR ---
    const requiredQIds = plan.subQuestions.map((q) => q.questionId);
    const validateScope = {
      allowedQuestionIds: requiredQIds,
      requiredQuestionIds: requiredQIds,
      versionConstraint: lease.input.versionConstraint,
      researchMode: effectiveMode,
      ...(outputProfile ? { outputProfile } : {}),
      strictV2: true,
    };

    const unwrapAndHydrateSynth = (raw: unknown): unknown => {
      const unwrapped =
        raw && typeof raw === 'object' && !Array.isArray(raw) && 'result' in raw
          ? (raw as { result: unknown }).result
          : raw;
      return normalizeResearchSynthesisProviderOutput(unwrapped, evidence);
    };

    const parsedCandidate = researchResultV1Schema.safeParse(unwrapAndHydrateSynth(rawCandidateResult));
    let validation = parsedCandidate.success
      ? validateResearchResult(parsedCandidate.data, evidence, validateScope)
      : { valid: false as const, errors: ['Synthesized output failed schema parsing'] };

    if (!validation.valid && !currentJournal.steps['synth-repair'] && Date.now() + 15_000 < lease.deadlineAt.getTime()) {
      const settledArtifacts = Object.values(currentJournal.artifacts);
      const repairStep = settledArtifacts.length > 0
        ? await executeV2Step({
            stepId: 'synth-repair',
            phase: 'SYNTH',
            inputSchema: 'research.synthesize.v2',
            inputPayload: {
          ...(plan.outputProfile ? { outputProfile: plan.outputProfile } : {}),
              goal: lease.input.goal,
        ...(lease.input.additionalContext ? { additionalContext: lease.input.additionalContext } : {}),
              language: lease.input.language,
              researchMode: effectiveMode,
              ...(lease.input.constraints ? { constraints: lease.input.constraints } : {}),
              asOf: currentJournal.asOf,
              ...(lease.input.versionConstraint ? { versionConstraint: lease.input.versionConstraint } : {}),
              subQuestions: plan.subQuestions,
              artifacts: settledArtifacts,
              selectedExcerpts: selectRelevantEvidenceForQuestions(evidence, plan.subQuestions, 8, 3_200),
              effort: 'HIGH',
              repairFeedback: validation.errors.slice(0, 6).map((error) => error.slice(0, 1_000)),
            },
            maxOutputTokens: synthMaxOutput,
            dependencyIds: Object.keys(currentJournal.artifacts),
            questionIds: requiredQIds,
          })
        : await executeV2Step({
            stepId: 'synth-repair',
            phase: 'SYNTH',
            inputSchema: 'research.synthesize.v1',
            inputPayload: {
              goal: lease.input.goal,
        ...(lease.input.additionalContext ? { additionalContext: lease.input.additionalContext } : {}),
              language: lease.input.language,
              researchMode: effectiveMode,
              constraints: {
                ...(lease.input.constraints ?? {}),
                customFields: [
                  ...(lease.input.constraints?.customFields ?? []),
                  {
                    key: 'validationRepairErrors',
                    value: validation.errors.slice(0, 2).join('; ').slice(0, 240),
                    requirementLevel: 'REQUIRED' as const,
                  },
                ].slice(0, 8),
              },
              asOf: currentJournal.asOf,
              subQuestions: plan.subQuestions,
              evidencePacket: evidence.slice(0, 3),
              ...(currentJournal.observation ? { observation: currentJournal.observation } : {}),
            },
            maxOutputTokens: synthMaxOutput,
            dependencyIds: ['plan-1'],
            questionIds: requiredQIds,
          });
      if (repairStep.kind === 'WAIT_CAPACITY') {
        return { kind: 'WAIT_CAPACITY', retryAt: repairStep.retryAt, dimension: repairStep.dimension, stepId: repairStep.stepId, usageJournal: currentJournal };
      }
      if (repairStep.kind === 'FENCED_OR_EXPIRED') return isExpired() ? 'EXPIRED' : 'FENCED';
      if (repairStep.kind === 'UNCERTAIN') return 'UNCERTAIN';
      if (repairStep.kind === 'SETTLED') {
        const parsedRepair = researchResultV1Schema.safeParse(unwrapAndHydrateSynth(repairStep.result));
        if (parsedRepair.success) {
          validation = validateResearchResult(parsedRepair.data, evidence, validateScope);
        }
      }
    }

    if (validation.valid && validation.normalizedResult) {
      const finalResult: ResearchResultV1 = {
        ...validation.normalizedResult,
        reportMeta: {
          ...validation.normalizedResult.reportMeta,
          ...(plan.outputProfile ? { outputProfile: plan.outputProfile } : {}),
          researchMode: effectiveMode,
          generatedAt: validation.normalizedResult.reportMeta?.generatedAt ?? new Date().toISOString(),
        },
      };
      const terminalStatus = finalResult.status === 'COMPLETE' ? ('COMPLETED' as const) : ('PARTIAL' as const);
      const terminalReason = finalResult.status === 'INSUFFICIENT_EVIDENCE' ? 'INSUFFICIENT_EVIDENCE' : undefined;
      return this.commitTerminal(lease, terminalStatus, terminalReason, finalResult, evidence, traceId, {
        ...currentJournal,
        cursor: 'TERMINAL',
        resultCandidate: finalResult,
      });
    }

    console.warn(JSON.stringify({ event: 'ai.research_runner.synth_validation_failed',
      taskRef: lease.taskId.slice(0, 8), workflowEpoch: lease.workflowEpoch, errorCount: validation.errors.length }));
    const fallbackPartial = buildSafePartial(
      plan.subQuestions,
      evidence,
      lease.input.language === 'vi'
        ? 'Một số nội dung chưa có đủ căn cứ để kết luận. Báo cáo giữ lại phần đã xác minh; bạn có thể bổ sung tài liệu hoặc thu hẹp câu hỏi để nghiên cứu tiếp.'
        : 'Some requested conclusions are not sufficiently supported. This report retains verified material; add relevant references or narrow the question for further research.',
    );
    return this.commitTerminal(lease, 'PARTIAL', 'SYNTHESIS_VALIDATION_PARTIAL', fallbackPartial, evidence, traceId, {
      ...currentJournal,
      cursor: 'TERMINAL',
      resultCandidate: fallbackPartial,
    });
  }
}
