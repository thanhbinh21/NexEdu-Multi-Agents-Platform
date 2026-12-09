import { createHash } from 'node:crypto';
import { getEncoding } from 'js-tiktoken';
import { z } from 'zod';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  RESEARCH_QUALITY_BOUNDS_V1,
  researchBriefV1Schema,
  researchEvidenceV1Schema,
  researchGoalContextPacketV1Schema,
  researchLiteAcceptedBriefV1Schema,
  researchResultV1Schema,
  researchStepArtifactV2Schema,
  validateResearchReportDocument,
  type ResearchAnalyzeClaimV2,
  type ResearchBriefV1,
  type ResearchEvidenceV1,
  type ResearchGoalContextPacketV1,
  type ResearchGoalCoverageV1,
  type ResearchLiteAcceptedBriefV1,
  type ResearchCriterionEvidenceV2Config,
  type ResearchCriterionEvidenceV2Request,
  type ResearchCriterionEvidenceV2Verification,
  type ResearchModeV1,
  type ResearchOutputProfile,
  type ResearchReportDocumentV1,
  type ResearchResultV1,
  type ResearchStepArtifactV2,
  type StartResearchInputV1,
} from '@lms/types';
import {
  APPROVED_PUBLISHER_SCOPE_V1,
  APPROVED_PUBLISHER_SCOPE_V2,
  PUBLISHER_INDEX_POLICY_VERSION_V2,
  isResearchEvidenceProviderExportable,
} from './publisher-manifest.js';
import { tokenizeResearchTerms } from './research-source-reader.js';
import { validateResearchStepArtifactV2 } from './research-validator.js';
import { CriterionAssessmentInputError, verifyCriterionAssessment, type CriterionEvidenceVerifierOutput,
  hashCriterionEvidencePacket, type CriterionEvidenceVerifierInput } from './criterion-evidence-verifier.js';

const tokenizer = getEncoding('o200k_base');
const MAX_CONTEXT_EXCERPT_CHARS = 4_000;
const MAX_CONTEXT_ASSERTIONS_PER_GOAL = 8;
const qualityCitationPattern = /\[(ev-[a-zA-Z0-9._:-]+)\]/gu;

type QualityTextSections = { prefix: string; sections: Map<string, string> };
type MarkdownTextSegment = { text: string; code: boolean };
type MarkdownFenceLine = {
  content: string;
  quoteContent: string;
  quoteDepth: number;
  indent: number;
  quoteIndent: number;
  listMarker: boolean;
};

function indentColumns(value: string): number {
  let columns = 0;
  for (const char of value) columns = char === '\t' ? columns + 4 - columns % 4 : columns + 1;
  return columns;
}

function inspectMarkdownFenceLine(line: string, containerIndent = 0): MarkdownFenceLine {
  let content = line;
  let quoteDepth = 0;
  while (true) {
    const leading = content.match(/^[ \t]*/u)?.[0] ?? '';
    const markerStart = leading.length;
    const maxIndent = quoteDepth === 0 ? containerIndent + 3 : 3;
    if (indentColumns(leading) > maxIndent || content[markerStart] !== '>') break;
    const afterMarker = content[markerStart + 1];
    content = content.slice(markerStart + 1 + (afterMarker === ' ' || afterMarker === '\t' ? 1 : 0));
    quoteDepth += 1;
  }
  const quoteContent = content;
  const quoteIndent = indentColumns(content.match(/^[ \t]*/u)?.[0] ?? '');
  const listPrefix = content.match(/^[ \t]*(?:[-+*]|[0-9]{1,9}[.)])[ \t]+/u)?.[0];
  if (listPrefix) return { content: content.slice(listPrefix.length), quoteContent, quoteDepth,
    indent: indentColumns(listPrefix), quoteIndent, listMarker: true };
  const leading = content.match(/^[ \t]*/u)?.[0] ?? '';
  return { content: content.slice(leading.length), quoteContent, quoteDepth, indent: indentColumns(leading), quoteIndent, listMarker: false };
}

function isEscapedMarkdownDelimiter(text: string, index: number): boolean {
  let backslashes = 0;
  for (let cursor = index - 1; cursor >= 0 && text[cursor] === '\\'; cursor -= 1) backslashes += 1;
  return backslashes % 2 === 1;
}

function splitMarkdownCode(text: string): MarkdownTextSegment[] {
  const segments: MarkdownTextSegment[] = [];
  const appendProse = (prose: string) => {
    const appendInlineBlock = (block: string) => {
      let blockStart = 0;
      let searchStart = 0;
      while (searchStart < block.length) {
        const start = block.indexOf('`', searchStart);
        if (start < 0) break;
        let openEnd = start + 1;
        while (block[openEnd] === '`') openEnd += 1;
        if (isEscapedMarkdownDelimiter(block, start)) {
          searchStart = openEnd;
          continue;
        }
        const delimiterLength = openEnd - start;
        let closeStart = openEnd;
        let closeEnd = -1;
        while (closeStart < block.length) {
          const candidate = block.indexOf('`', closeStart);
          if (candidate < 0) break;
          let candidateEnd = candidate + 1;
          while (block[candidateEnd] === '`') candidateEnd += 1;
          if (candidateEnd - candidate === delimiterLength && !isEscapedMarkdownDelimiter(block, candidate)) {
            closeEnd = candidateEnd;
            break;
          }
          closeStart = candidateEnd;
        }
        if (closeEnd < 0) {
          searchStart = openEnd;
          continue;
        }
        if (start > blockStart) segments.push({ text: block.slice(blockStart, start), code: false });
        segments.push({ text: block.slice(start, closeEnd), code: true });
        blockStart = closeEnd;
        searchStart = closeEnd;
      }
      if (blockStart < block.length || !segments.length) segments.push({ text: block.slice(blockStart), code: false });
    };
    let blockStart = 0;
    let lineStart = 0;
    let previousQuoteDepth: number | undefined;
    let previousWasBlank = false;
    let listContext: { quoteDepth: number; contentIndent: number } | undefined;
    for (const line of prose.split(/(?<=\n)/u)) {
      const content = line.replace(/\r?\n$/u, '');
      const rawIndent = indentColumns(content.match(/^[ \t]*/u)?.[0] ?? '');
      const parsedLine = inspectMarkdownFenceLine(content,
        listContext && rawIndent >= listContext.contentIndent ? listContext.contentIndent : 0);
      const blankLine = !parsedLine.content.trim();
      const atxHeading = /^#{1,6}(?:[ \t]+.*)?[ \t]*$/u.test(parsedLine.content);
      const setextHeading = /^(?:=+|-+)[ \t]*$/u.test(parsedLine.content);
      const thematicBreak = /^(?:\*[ \t]*){3,}$|^(?:_[ \t]*){3,}$|^(?:-[ \t]*){3,}$/u.test(parsedLine.content);
      const startsBlock = atxHeading || setextHeading || thematicBreak || parsedLine.listMarker;
      const leavesList = Boolean(listContext && parsedLine.quoteDepth === listContext.quoteDepth
        && content.trim() && !parsedLine.listMarker && parsedLine.indent < listContext.contentIndent);
      const lazyListContinuation = leavesList && !previousWasBlank && !startsBlock;
      const lazyQuoteContinuation = previousQuoteDepth !== undefined && parsedLine.quoteDepth < previousQuoteDepth
        && !previousWasBlank && !startsBlock;
      const containerBoundary = previousQuoteDepth !== undefined && previousQuoteDepth !== parsedLine.quoteDepth && !lazyQuoteContinuation;
      const leavesListBlock = leavesList && !lazyListContinuation;
      const boundary = blankLine || startsBlock || leavesListBlock || containerBoundary;
      if (boundary) {
        appendInlineBlock(prose.slice(blockStart, lineStart));
        if (atxHeading || setextHeading || thematicBreak || blankLine) {
          appendInlineBlock(line);
          blockStart = lineStart + line.length;
        } else {
          blockStart = lineStart;
        }
      }
      if (parsedLine.listMarker) listContext = { quoteDepth: parsedLine.quoteDepth, contentIndent: parsedLine.indent };
      else if (leavesListBlock) listContext = undefined;
      previousQuoteDepth = lazyQuoteContinuation ? previousQuoteDepth : parsedLine.quoteDepth;
      previousWasBlank = blankLine;
      lineStart += line.length;
    }
    appendInlineBlock(prose.slice(blockStart));
  };
  let proseStart = 0;
  let fence: { start: number; char: '`' | '~'; length: number; quoteDepth: number; indent: number } | undefined;
  let indentedCodeStart: number | undefined;
  let listContext: { quoteDepth: number; contentIndent: number } | undefined;

  for (let lineStart = 0; lineStart < text.length;) {
    const newline = text.indexOf('\n', lineStart);
    const lineEnd = newline < 0 ? text.length : newline + 1;
    const line = text.slice(lineStart, newline < 0 ? text.length : newline).replace(/\r$/u, '');
    const rawIndent = indentColumns(line.match(/^[ \t]*/u)?.[0] ?? '');
    const parsedLine = inspectMarkdownFenceLine(line,
      listContext && rawIndent >= listContext.contentIndent ? listContext.contentIndent : 0);
    if (fence && (parsedLine.quoteDepth < fence.quoteDepth
      || (fence.indent > 0 && parsedLine.quoteDepth === fence.quoteDepth
        && line.trim() && parsedLine.quoteIndent < fence.indent))) {
      segments.push({ text: text.slice(fence.start, lineStart), code: true });
      fence = undefined;
      proseStart = lineStart;
    }
    if (!fence && indentedCodeStart !== undefined) {
      const codeIndent = listContext && parsedLine.quoteDepth === listContext.quoteDepth
        ? listContext.contentIndent + 4 : 4;
      if (!line.trim() || parsedLine.quoteIndent >= codeIndent) {
        lineStart = lineEnd;
        continue;
      }
      segments.push({ text: text.slice(indentedCodeStart, lineStart), code: true });
      indentedCodeStart = undefined;
      proseStart = lineStart;
    }
    if (!fence) {
      const codeIndent = listContext && parsedLine.quoteDepth === listContext.quoteDepth
        ? listContext.contentIndent + 4 : 4;
      if (line.trim() && parsedLine.quoteIndent >= codeIndent) {
        appendProse(text.slice(proseStart, lineStart));
        indentedCodeStart = lineStart;
        lineStart = lineEnd;
        continue;
      }
      if (parsedLine.listMarker) listContext = { quoteDepth: parsedLine.quoteDepth, contentIndent: parsedLine.indent };
      else if (listContext && (parsedLine.quoteDepth < listContext.quoteDepth
        || (parsedLine.quoteDepth === listContext.quoteDepth && line.trim() && parsedLine.indent < listContext.contentIndent))) {
        listContext = undefined;
      }
      const marker = parsedLine.content.match(/^(`{3,}|~{3,})/u)?.[1];
      if (marker) {
        appendProse(text.slice(proseStart, lineStart));
        const fenceIndent = parsedLine.listMarker ? parsedLine.indent
          : listContext && parsedLine.quoteDepth === listContext.quoteDepth && parsedLine.indent >= listContext.contentIndent
            ? listContext.contentIndent : 0;
        fence = {
          start: lineStart,
          char: marker[0] as '`' | '~',
          length: marker.length,
          quoteDepth: parsedLine.quoteDepth,
          indent: fenceIndent,
        };
      }
    } else {
      const closingMarker = parsedLine.quoteContent.match(/^[ \t]*(`+|~+)[ \t]*$/u)?.[1];
      if (parsedLine.quoteDepth === fence.quoteDepth && parsedLine.quoteIndent >= fence.indent
        && parsedLine.quoteIndent <= fence.indent + 3 && closingMarker?.[0] === fence.char && closingMarker.length >= fence.length) {
        segments.push({ text: text.slice(fence.start, lineEnd), code: true });
        fence = undefined;
        proseStart = lineEnd;
      }
    }
    lineStart = lineEnd;
  }

  if (fence) segments.push({ text: text.slice(fence.start), code: true });
  else if (indentedCodeStart !== undefined) segments.push({ text: text.slice(indentedCodeStart), code: true });
  else appendProse(text.slice(proseStart));
  return segments.length ? segments : [{ text, code: false }];
}

export function mapMarkdownProse(text: string, map: (prose: string) => string): string {
  return splitMarkdownCode(text).map(segment => segment.code ? segment.text : map(segment.text)).join('');
}

function maskMarkdownCode(text: string): string {
  return splitMarkdownCode(text).map(segment => segment.code ? segment.text.replace(/[^\r\n]/gu, ' ') : segment.text).join('');
}

export function textWithoutMarkdownCode(text: string): string {
  return splitMarkdownCode(text).filter(segment => !segment.code).map(segment => segment.text).join('');
}

export function splitQualityTextSections(text: string, allowedGoalIds: ReadonlySet<string>): QualityTextSections | undefined {
  const masked = maskMarkdownCode(text);
  const headings = [...masked.matchAll(/^##[ \t]+(?:\[([^\]\r\n]+)\]|([a-zA-Z0-9._:-]+))[ \t]+([^\r\n]+)$/gmu)]
    .filter(heading => heading[1] !== undefined || allowedGoalIds.has(heading[2]!) || /^goal-[0-9]+$/u.test(heading[2]!));
  if (!headings.length) return undefined;
  const sections = new Map<string, string>();
  for (let index = 0; index < headings.length; index += 1) {
    const heading = headings[index]!;
    const goalId = heading[1] ?? heading[2]!;
    const start = heading.index!;
    const end = headings[index + 1]?.index ?? text.length;
    const section = text.slice(start, end).trim();
    if (!allowedGoalIds.has(goalId) || sections.has(goalId) || !section.slice(heading[0].length).trim()) return undefined;
    sections.set(goalId, `## [${goalId}] ${heading[3]}${section.slice(heading[0].length)}`);
  }
  return { prefix: text.slice(0, headings[0]!.index).trim(), sections };
}

export function joinQualityTextSections(prefix: string, sections: Map<string, string>, goalIds: readonly string[]): string {
  return [prefix.trim(), ...goalIds.flatMap(goalId => sections.has(goalId) ? [sections.get(goalId)!] : [])].filter(Boolean).join('\n\n');
}

export function researchTextSummary(text: string): string {
  const summary = text.split(/\r?\n/u).map(line => line.trim()).filter(line => line && !line.startsWith('#'))
    .slice(0, 8).join(' ').replace(/\s+/gu, ' ').trim();
  return (summary || text.trim()).slice(0, 5_000);
}

export function projectStructuredResearchReportForLearner(
  result: ResearchResultV1,
  brief?: ResearchBriefV1,
  coverage?: readonly ResearchGoalCoverageV1[],
): ResearchResultV1 {
  if (result.reportMeta?.finalizationVersion === 3) return result;
  if (result.reportMeta?.finalizationVersion !== 2 || !result.reportText || !brief || !coverage) return result;
  const vi = brief.language === 'vi';
  const reportText = result.reportText.split(/\n\n## (?:Conflicts|Limitations)\n\n/u, 1)[0]!
    .replace(/^## \[[a-zA-Z0-9][a-zA-Z0-9._:-]*\] /gmu, '## ');
  const limitations = brief.goals.flatMap(goal => {
    const missing = coverage.find(item => item.goalId === goal.goalId)?.missingCriteria ?? [];
    return goal.answerCriteria.flatMap((criterion, index) => missing.includes(criterionId(goal.goalId, index))
      ? [vi ? `Chưa xác minh đủ căn cứ cho tiêu chí “${safeCaveat(criterion)}”.`
        : `The report could not substantiate “${safeCaveat(criterion)}”.`]
      : []);
  });
  const conflicts = result.conflicts.length ? [vi ? 'Các nguồn chưa thống nhất về một số điểm.'
    : 'The sources disagree on some points.'] : [];
  if (result.status === 'PARTIAL' && limitations.length === 0 && conflicts.length === 0) {
    limitations.push(vi ? 'Báo cáo trình bày phần có đủ căn cứ từ các tài liệu đã đọc.'
      : 'The report covers the findings supported by the sources reviewed.');
  }
  return { ...result, reportText, summary: researchTextSummary(reportText), limitations, conflicts };
}

export type FinalizeResearchTextReportInput = {
  brief: ResearchBriefV1;
  reportText: string;
  draftHash: string;
  goalContext: ResearchGoalContextPacketV1;
  evidence: readonly ResearchEvidenceV1[];
  artifacts: readonly ResearchStepArtifactV2[];
  asOf: string;
  researchMode: ResearchModeV1;
  outputProfile?: ResearchOutputProfile;
  versionConstraint?: string;
  executionStopReason?: string;
  finalizationVersion?: 1 | 2;
  allowedPublisherKeys?: readonly string[];
};

export type FinalizeResearchTextReportResult =
  | { valid: true; result: ResearchResultV1; goalCoverage: ResearchGoalCoverageV1[] }
  | { valid: false; code: 'RESEARCH_OUTPUT_INVALID' };

function inertResearchLink(target: string): string {
  return target.replace(/^(https?):\/\//iu, '$1:/');
}

export function sanitizeResearchProseLinks(text: string, allowedTargets: ReadonlySet<string>): string {
  return mapMarkdownProse(text, prose => prose.replace(/!?\[([^\]]+)\]\(((?:https?:\/\/|\/)[^\s)]+)\)/giu,
    (link, label: string, target: string) => allowedTargets.has(target) ? link : `${label} (${inertResearchLink(target)})`));
}

function exactContextEvidence(anchor: ResearchGoalContextPacketV1['goalPackets'][number]['anchors'][number], evidence: ResearchEvidenceV1): boolean {
  return anchor.evidenceId === evidence.evidenceId && anchor.sourceKind === evidence.sourceKind
    && anchor.publisherKey === evidence.publisherKey && anchor.title === evidence.title && anchor.locator === evidence.locator
    && anchor.publishedAtOrVersion === evidence.publishedAtOrVersion && anchor.excerpt === evidence.excerpt?.slice(0, MAX_CONTEXT_EXCERPT_CHARS);
}

function safeCaveat(text: string): string {
  const flattened = text.replace(/[\r\n]+/gu, ' ').replace(qualityCitationPattern, 'source reference $1');
  return sanitizeResearchProseLinks(flattened, new Set()).replace(/\s+/gu, ' ').trim();
}

function uniqueLimited(values: readonly string[], max: number, chars: number): string[] {
  return [...new Set(values.map(value => value.trim()).filter(Boolean))].slice(0, max).map(value => value.slice(0, chars));
}

/** Deterministically turns a settled text draft into a source-bound V4 result. */
export function finalizeResearchTextReport(args: FinalizeResearchTextReportInput): FinalizeResearchTextReportResult {
  const invalid = (): FinalizeResearchTextReportResult => ({ valid: false, code: 'RESEARCH_OUTPUT_INVALID' });
  const brief = researchBriefV1Schema.safeParse(args.brief);
  const context = researchGoalContextPacketV1Schema.safeParse(args.goalContext);
  const evidence = args.evidence.map(item => researchEvidenceV1Schema.safeParse(item));
  const artifacts = args.artifacts.map(item => researchStepArtifactV2Schema.safeParse(item));
  const rawText = args.reportText.trim();
  if (!brief.success || !context.success || evidence.some(item => !item.success) || artifacts.some(item => !item.success)
    || !rawText || rawText.length > 48_000 || serviceBodyHash(rawText) !== args.draftHash
    || context.data.brief && serviceBodyHash(context.data.brief) !== serviceBodyHash(brief.data)) return invalid();

  const checkedEvidence = evidence.map(item => item.success ? item.data : undefined).filter((item): item is ResearchEvidenceV1 => Boolean(item));
  const checkedArtifacts = artifacts.map(item => item.success ? item.data : undefined).filter((item): item is ResearchStepArtifactV2 => Boolean(item));
  const goalIds = new Set(brief.data.goals.map(goal => goal.goalId));
  const publisherScope = args.allowedPublisherKeys ?? APPROVED_PUBLISHER_SCOPE_V1;
  const evidenceById = new Map(checkedEvidence.map(item => [item.evidenceId, item]));
  if (evidenceById.size !== checkedEvidence.length) return invalid();

  const packetByGoal = new Map(context.data.goalPackets.map(packet => [packet.goalId, packet]));
  if (packetByGoal.size !== brief.data.goals.length || packetByGoal.size !== context.data.goalPackets.length) return invalid();
  const packetEvidenceByGoal = new Map<string, Set<string>>();
  for (const goal of brief.data.goals) {
    const packet = packetByGoal.get(goal.goalId);
    if (!packet || packet.question !== goal.question || packet.priority !== goal.priority
      || packet.criteria.length !== goal.answerCriteria.length || packet.criteria.some((item, index) =>
        item.criterionId !== criterionId(goal.goalId, index) || item.criterion !== goal.answerCriteria[index])) return invalid();
    const anchorIds = new Set<string>();
    for (const anchor of packet.anchors) {
      const source = evidenceById.get(anchor.evidenceId);
      if (!source || anchorIds.has(anchor.evidenceId) || !canExportEvidence(source, publisherScope) || !exactContextEvidence(anchor, source)) return invalid();
      anchorIds.add(anchor.evidenceId);
    }
    packetEvidenceByGoal.set(goal.goalId, anchorIds);
  }

  const allowedEvidenceIds = new Set(checkedEvidence.map(item => item.evidenceId));
  const validArtifacts: ResearchStepArtifactV2[] = [];
  for (const artifact of checkedArtifacts) {
    if (!validateResearchStepArtifactV2(artifact, allowedEvidenceIds, goalIds, checkedEvidence, args.versionConstraint).valid) return invalid();
    validArtifacts.push(artifact);
  }

  const sections = splitQualityTextSections(rawText, goalIds);
  if (!sections || [...sections.sections.values()].some(section => {
    const body = textWithoutMarkdownCode(section.replace(/^##\s+(?:\[[^\]]+\]|[a-zA-Z0-9._:-]+)\s+[^\r\n]+/u, '')).replace(qualityCitationPattern, '').trim();
    return !/[\p{L}\p{N}]{2}/u.test(body);
  })) return invalid();

  const citationsByGoal = new Map<string, Set<string>>();
  const allCitations = new Set<string>();
  const packetUnion = new Set([...packetEvidenceByGoal.values()].flatMap(ids => [...ids]));
  const prefixCitations = [...textWithoutMarkdownCode(sections.prefix).matchAll(qualityCitationPattern)].map(match => match[1]!);
  for (const id of prefixCitations) {
    if (!packetUnion.has(id)) return invalid();
    allCitations.add(id);
  }
  for (const [goalId, section] of sections.sections) {
    const cited = new Set([...textWithoutMarkdownCode(section).matchAll(qualityCitationPattern)].map(match => match[1]!));
    const goalPacketIds = packetEvidenceByGoal.get(goalId)!;
    if ([...cited].some(id => !goalPacketIds.has(id))) return invalid();
    citationsByGoal.set(goalId, cited);
    cited.forEach(id => allCitations.add(id));
  }

  const citedEvidence = checkedEvidence.filter(item => allCitations.has(item.evidenceId));
  const sources = citedEvidence.map(item => ({ evidenceId: item.evidenceId, publisherKey: item.publisherKey, title: item.title,
    ...(item.normalizedUrl ? { url: item.normalizedUrl } : {}), ...(item.entityId ? { entityId: item.entityId } : {}),
    ...(item.attribution ? { attribution: item.attribution } : {}), ...(item.licenseUrl ? { licenseUrl: item.licenseUrl } : {}),
    ...(item.publishedAtOrVersion ? { publishedAtOrVersion: item.publishedAtOrVersion } : {}), retrievedAt: item.retrievedAt, rightsRef: item.rightsRef }));
  const sourceNumberById = new Map(sources.map((source, index) => [source.evidenceId, index + 1]));
  const allowedLinks = new Set(citedEvidence.flatMap(item => [item.normalizedUrl, item.licenseUrl].filter((value): value is string => Boolean(value))));
  let reportText = mapMarkdownProse(sanitizeResearchProseLinks(rawText, allowedLinks), prose => prose.replace(qualityCitationPattern, (_marker, id: string) => {
    const number = sourceNumberById.get(id);
    return number ? `[${number}]` : `[${id}]`;
  }));

  const baseCoverage = assessResearchGoalCoverage(brief.data, validArtifacts, checkedEvidence);
  const goalCoverage = baseCoverage.map(coverage => {
    const goal = brief.data.goals.find(item => item.goalId === coverage.goalId)!;
    const packet = packetByGoal.get(goal.goalId)!;
    const citations = citationsByGoal.get(goal.goalId) ?? new Set<string>();
    const answeredCriteria = new Set<string>();
    const qualifiedEvidenceIds = new Set<string>();
    if (packetEvidenceByGoal.get(goal.goalId) && citations.size) {
      for (const [index] of goal.answerCriteria.entries()) {
        const id = criterionId(goal.goalId, index);
        const packetCriterion = packet.criteria.find(item => item.criterionId === id);
        if (packetCriterion?.evidenceState !== 'SUPPORTED') continue;
        for (const artifact of validArtifacts.filter(item => item.questionIds.includes(goal.goalId))) {
          const assessment = artifact.goalAssessments?.find(item => item.goalId === goal.goalId);
          const criterion = assessment?.criteria.find(item => item.criterionId === id && item.state === 'ANSWERED');
          if (!criterion) continue;
          const linkedClaim = artifact.claims.some(claim => claim.questionId === goal.goalId && claim.status === 'SUPPORTED'
            && criterion.claimIds.includes(claim.claimId) && criterion.evidenceIds.some(evidenceId => citations.has(evidenceId)
              && packetEvidenceByGoal.get(goal.goalId)!.has(evidenceId) && claim.evidenceIds.includes(evidenceId)
              && Boolean(evidenceById.get(evidenceId) && canExportEvidence(evidenceById.get(evidenceId)!, publisherScope))));
          if (linkedClaim) {
            answeredCriteria.add(id);
            for (const evidenceId of criterion.evidenceIds) {
              if (citations.has(evidenceId) && packetEvidenceByGoal.get(goal.goalId)!.has(evidenceId)
                && criterion.claimIds.some(claimId => artifact.claims.some(claim => claim.claimId === claimId
                  && claim.questionId === goal.goalId && claim.status === 'SUPPORTED' && claim.evidenceIds.includes(evidenceId)))) {
                qualifiedEvidenceIds.add(evidenceId);
              }
            }
          }
        }
      }
    }
    const missingCriteria = goal.answerCriteria.flatMap((_, index) => {
      const id = criterionId(goal.goalId, index);
      return answeredCriteria.has(id) ? [] : [id];
    });
    const hasSection = sections.sections.has(goal.goalId);
    return { ...coverage, evidenceIds: [...qualifiedEvidenceIds].slice(0, 24), answerState: !hasSection ? 'MISSING' as const
      : missingCriteria.length ? 'PARTIAL' as const : 'ANSWERED' as const, missingCriteria };
  });

  const findings: ResearchResultV1['findings'] = [];
  const seenFindings = new Set<string>();
  for (const artifact of validArtifacts) {
    for (const claim of artifact.claims) {
      const cited = citationsByGoal.get(claim.questionId);
      if (!cited || !goalIds.has(claim.questionId) || !['SUPPORTED', 'CONFLICTING'].includes(claim.status)) continue;
      const evidenceIds = claim.evidenceIds.filter(id => cited.has(id) && packetEvidenceByGoal.get(claim.questionId)?.has(id)
      && Boolean(evidenceById.get(id) && canExportEvidence(evidenceById.get(id)!, publisherScope)));
      if (!evidenceIds.length || seenFindings.has(claim.claimId)) continue;
      seenFindings.add(claim.claimId);
      findings.push({ findingId: claim.claimId, questionId: claim.questionId, claim: safeCaveat(claim.statement), status: claim.status,
        provenance: 'VERIFIED_SOURCE', evidenceIds: evidenceIds.slice(0, 6), scopeOrVersion: claim.scopeOrVersion });
      if (findings.length >= 12) break;
    }
    if (findings.length >= 12) break;
  }

  const conflicts = uniqueLimited([
    ...context.data.goalPackets.flatMap(packet => packet.contradictions.map(item => item.summary)),
    ...validArtifacts.flatMap(artifact => artifact.goalAssessments?.flatMap(item => item.contradictions.map(conflict => conflict.summary)) ?? []),
    ...validArtifacts.flatMap(artifact => artifact.claims.filter(claim => claim.status === 'CONFLICTING').map(claim => claim.statement)),
  ].map(safeCaveat), 6, 500);
  const totalCriteria = brief.data.goals.reduce((total, goal) => total + goal.answerCriteria.length, 0);
  const qualifiedCriteria = totalCriteria - goalCoverage.reduce((total, goal) => total + goal.missingCriteria.length, 0);
  const materialOmission = context.data.omissions.some(item => item.reason === 'TOKEN_BUDGET' || Boolean(item.criterionId));
  const analysisLimitation = validArtifacts.some(artifact => artifact.limitations.length > 0);
  const complete = qualifiedCriteria === totalCriteria && goalCoverage.every(goal => goal.answerState === 'ANSWERED')
    && conflicts.length === 0 && !materialOmission && !analysisLimitation && !args.executionStopReason;
  const limitations = uniqueLimited([
    ...(args.executionStopReason ? [brief.data.language === 'vi'
      ? 'Nghiên cứu đã dừng khi chạm giới hạn thực thi.' : 'Research stopped after reaching an execution limit.'] : []),
    ...(qualifiedCriteria === 0 ? [brief.data.language === 'vi'
      ? 'Đây là tư vấn từ mô hình, chưa có tiêu chí nào được hỗ trợ bằng bằng chứng đã phân tích và trích dẫn.'
      : 'This is a model-only advisory; no criterion has linked analyzed evidence cited in its goal section.'] : []),
    ...conflicts.map(item => brief.data.language === 'vi' ? `Mâu thuẫn nguồn chưa được giải quyết: ${item}` : `Unresolved source conflict: ${item}`),
    ...goalCoverage.flatMap(coverage => {
      const goal = brief.data.goals.find(item => item.goalId === coverage.goalId)!;
      return coverage.missingCriteria.map(id => {
        const criterion = id;
        return brief.data.language === 'vi'
          ? `Chưa có bằng chứng cùng mục tiêu được trích dẫn để đáp ứng tiêu chí ${criterion}.`
          : `No same-goal evidence was cited to support criterion ${criterion}.`;
      });
    }),
    ...context.data.omissions.map(omission => {
      const goal = brief.data.goals.find(item => item.goalId === omission.goalId);
      const criterion = omission.criterionId ? goal?.answerCriteria[Number(omission.criterionId.slice(omission.criterionId.lastIndexOf('-') + 1)) - 1] : undefined;
      const subject = criterion ? ` for “${criterion}”` : goal ? ` for “${goal.question}”` : '';
      if (brief.data.language === 'vi') return omission.reason === 'TOKEN_BUDGET'
        ? `Một phần bằng chứng${subject} không được đưa vào ngữ cảnh tổng hợp do giới hạn dung lượng.`
        : omission.reason === 'INVALID_REFERENCE' ? `Một tham chiếu${subject} không hợp lệ đã bị loại khỏi ngữ cảnh tổng hợp.`
          : `Chưa tìm thấy bằng chứng phù hợp${subject}.`;
      return omission.reason === 'TOKEN_BUDGET' ? `Some evidence${subject} was omitted from synthesis context because of its size limit.`
        : omission.reason === 'INVALID_REFERENCE' ? `An invalid reference${subject} was excluded from synthesis context.`
          : `No relevant evidence was available${subject}.`;
    }),
    ...validArtifacts.flatMap(artifact => artifact.limitations.map(safeCaveat)),
  ].map(safeCaveat), 8, 500);
  const caveatSections = [
    ...(conflicts.length ? [`## Conflicts\n\n${conflicts.map(item => `- ${item}`).join('\n')}`] : []),
    ...(limitations.length ? [`## Limitations\n\n${limitations.map(item => `- ${item}`).join('\n')}`] : []),
  ];
  const appendix = caveatSections.join('\n\n');
  if (appendix && reportText.length + appendix.length + 2 <= 48_000) reportText = `${reportText}\n\n${appendix}`;
  reportText = sanitizeResearchProseLinks(reportText, allowedLinks);

  const provenanceMode: NonNullable<ResearchResultV1['reportMeta']>['provenanceMode'] = qualifiedCriteria === 0
    ? 'MODEL_ONLY_ADVISORY' : complete ? 'EVIDENCE_BACKED' : 'PARTIAL_EVIDENCE';
  const result = researchResultV1Schema.safeParse({
    version: 1,
    status: complete ? 'COMPLETE' : 'PARTIAL',
    summary: researchTextSummary(reportText),
    reportText,
    findings,
    sources,
    conflicts,
    limitations,
    asOf: args.asOf,
    reportMeta: { disposition: 'REPORT', ...(args.outputProfile ? { outputProfile: args.outputProfile } : {}),
      provenanceMode, researchMode: args.researchMode, generatedAt: args.asOf, finalizationVersion: args.finalizationVersion ?? 1 },
  });
  if (!result.success) return invalid();
  return { valid: true, result: result.data, goalCoverage };
}

function criterionId(goalId: string, index: number): string {
  return `${goalId}:criterion-${index + 1}`;
}

function canExportEvidence(evidence: ResearchEvidenceV1, publisherKeys?: readonly string[]): boolean {
  return !evidence.stale && Boolean(evidence.excerpt) && isResearchEvidenceProviderExportable(evidence, undefined, publisherKeys);
}

export const researchStructuredSynthesisV2Schema = z.object({
  goalId: z.string().trim().min(1).max(120),
  claimIds: z.array(z.string().trim().min(1).max(120)).max(16),
  analyses: z.array(z.object({
    criterionId: z.string().trim().min(1).max(160),
    claimIds: z.array(z.string().trim().min(1).max(120)).min(1).max(8),
    text: z.string().trim().min(1).max(1_500),
  }).strict()).max(2),
  recommendation: z.object({
    claimIds: z.array(z.string().trim().min(1).max(120)).min(1).max(8),
    when: z.string().trim().min(1).max(400),
    choice: z.string().trim().min(1).max(400),
    tradeoff: z.string().trim().min(1).max(400),
    nextStep: z.string().trim().min(1).max(400),
  }).strict().optional(),
}).strict();

export type ResearchStructuredSynthesisV2 = z.infer<typeof researchStructuredSynthesisV2Schema>;

export type FinalizeResearchStructuredReportInput = Omit<FinalizeResearchTextReportInput,
  'reportText' | 'draftHash' | 'finalizationVersion'> & {
    reportSections?: unknown;
    sourceTargets: Readonly<Record<string, readonly string[]>>;
  };

export type FinalizeResearchStructuredReportResult =
  | { valid: true; result: ResearchResultV1; goalCoverage: ResearchGoalCoverageV1[]; reportSections: ResearchStructuredSynthesisV2[] }
  | { valid: false; code: 'RESEARCH_OUTPUT_INVALID'; reportSections: ResearchStructuredSynthesisV2[] };

/** Builds V2 prose only from same-goal claims whose evidence and target bindings are already validated. */
export function finalizeResearchStructuredReport(args: FinalizeResearchStructuredReportInput): FinalizeResearchStructuredReportResult {
  const empty: ResearchStructuredSynthesisV2[] = [];
  const invalid = (): FinalizeResearchStructuredReportResult => ({ valid: false, code: 'RESEARCH_OUTPUT_INVALID', reportSections: empty });
  const brief = researchBriefV1Schema.safeParse(args.brief);
  const context = researchGoalContextPacketV1Schema.safeParse(args.goalContext);
  const checkedEvidence = args.evidence.map(item => researchEvidenceV1Schema.safeParse(item));
  const checkedArtifacts = args.artifacts.map(item => researchStepArtifactV2Schema.safeParse(item));
  if (!brief.success || !context.success || checkedEvidence.some(item => !item.success) || checkedArtifacts.some(item => !item.success)
    || context.data.brief && serviceBodyHash(context.data.brief) !== serviceBodyHash(brief.data)) return invalid();

  const evidence = checkedEvidence.map(item => item.success ? item.data : undefined).filter((item): item is ResearchEvidenceV1 => Boolean(item));
  const artifacts = checkedArtifacts.map(item => item.success ? item.data : undefined).filter((item): item is ResearchStepArtifactV2 => Boolean(item));
  const evidenceById = new Map(evidence.map(item => [item.evidenceId, item]));
  const goalIds = new Set(brief.data.goals.map(goal => goal.goalId));
  const publisherScope = args.allowedPublisherKeys ?? APPROVED_PUBLISHER_SCOPE_V2;
  const targetIds = new Set(brief.data.targets?.map(target => target.targetId) ?? []);
  if (evidenceById.size !== evidence.length || targetIds.size === 0 || !brief.data.targets
    || brief.data.queryPlan.some(query => query.targetId === undefined)
    || new Set(brief.data.queryPlan.map(query => query.targetId)).size !== targetIds.size) return invalid();

  const targetIdsByGoal = new Map(brief.data.goals.map(goal => [goal.goalId,
    [...new Set(brief.data.queryPlan.filter(query => query.goalIds.includes(goal.goalId)).map(query => query.targetId!))]]));
  if ([...targetIdsByGoal.values()].some(ids => ids.length < 1 || ids.length > 2)) return invalid();
  const packetByGoal = new Map(context.data.goalPackets.map(packet => [packet.goalId, packet]));
  if (packetByGoal.size !== brief.data.goals.length || packetByGoal.size !== context.data.goalPackets.length) return invalid();
  const packetEvidenceByGoal = new Map(context.data.goalPackets.map(packet => [packet.goalId, new Set(packet.anchors.map(anchor => anchor.evidenceId))]));
  const allowedEvidenceIds = new Set(evidence.map(item => item.evidenceId));
  if (artifacts.some(artifact => !validateResearchStepArtifactV2(artifact, allowedEvidenceIds, goalIds, evidence, args.versionConstraint).valid)) return invalid();
  for (const targetList of Object.values(args.sourceTargets)) {
    if (targetList.some(targetId => !targetIds.has(targetId)) || new Set(targetList).size !== targetList.length) return invalid();
  }

  const claimsByGoal = new Map<string, ResearchAnalyzeClaimV2[]>();
  const linkedClaimsByCriterion = new Map<string, Set<string>>();
  for (const artifact of artifacts) {
    for (const claim of artifact.claims) {
      const allowedTargets = targetIdsByGoal.get(claim.questionId) ?? [];
      const sourceTargetList = claim.evidenceIds.map(id => args.sourceTargets[id] ?? []);
      const targetBound = Boolean(claim.targetId && allowedTargets.includes(claim.targetId)
        && claim.evidenceIds.length > 0 && sourceTargetList.every(ids => ids.includes(claim.targetId!)));
      if (claim.status !== 'SUPPORTED' || !targetBound) continue;
      const anchors = packetEvidenceByGoal.get(claim.questionId);
      if (!anchors || claim.evidenceIds.some(id => !anchors.has(id) || !evidenceById.has(id))) continue;
      claimsByGoal.set(claim.questionId, [...(claimsByGoal.get(claim.questionId) ?? []), claim]);
    }
    for (const assessment of artifact.goalAssessments ?? []) {
      for (const criterion of assessment.criteria) {
        if (criterion.state !== 'ANSWERED') continue;
        const key = `${assessment.goalId}\0${criterion.criterionId}`;
        linkedClaimsByCriterion.set(key, new Set([...(linkedClaimsByCriterion.get(key) ?? []), ...criterion.claimIds]));
      }
    }
  }
  const claimByGoalAndId = new Map([...claimsByGoal].flatMap(([goalId, claims]) => claims.map(claim => [`${goalId}\0${claim.claimId}`, claim] as const)));
  const resolveClaims = (goalId: string, ids: readonly string[]) => [...new Set(ids)].map(id => claimByGoalAndId.get(`${goalId}\0${id}`))
    .filter((claim): claim is ResearchAnalyzeClaimV2 => Boolean(claim));
  const parsedSections = Array.isArray(args.reportSections) ? args.reportSections.slice(0, 2) : [];
  const usedGoalIds = new Set<string>();
  const reportSections: ResearchStructuredSynthesisV2[] = [];
  const textSections = new Map<string, string[]>();
  let comparisonOmitted = false;
  for (const raw of parsedSections) {
    const section = researchStructuredSynthesisV2Schema.safeParse(raw);
    if (!section.success || !goalIds.has(section.data.goalId) || usedGoalIds.has(section.data.goalId)) continue;
    usedGoalIds.add(section.data.goalId);
    const goal = brief.data.goals.find(item => item.goalId === section.data.goalId)!;
    const targetList = targetIdsByGoal.get(goal.goalId)!;
    const sectionClaims = resolveClaims(goal.goalId, section.data.claimIds);
    const analyses = section.data.analyses.flatMap(analysis => {
      const criterionIndex = goal.answerCriteria.findIndex((_, index) => criterionId(goal.goalId, index) === analysis.criterionId);
      if (criterionIndex < 0) return [];
      const linked = linkedClaimsByCriterion.get(`${goal.goalId}\0${analysis.criterionId}`) ?? new Set();
      const claims = resolveClaims(goal.goalId, analysis.claimIds).filter(claim => linked.has(claim.claimId)
        && sectionClaims.some(sectionClaim => sectionClaim.claimId === claim.claimId));
      if (!claims.length || targetList.some(targetId => !claims.some(claim => claim.targetId === targetId))) {
        comparisonOmitted ||= targetList.length > 1;
        return [];
      }
      const evidenceIds = [...new Set(claims.flatMap(claim => claim.evidenceIds))]
        .filter(id => packetEvidenceByGoal.get(goal.goalId)!.has(id) && canExportEvidence(evidenceById.get(id)!, publisherScope));
      if (!evidenceIds.length) return [];
      return [{ criterionId: analysis.criterionId, claimIds: claims.map(claim => claim.claimId),
        text: safeCaveat(analysis.text).slice(0, 1_500), evidenceIds }];
    });
    const recClaims = section.data.recommendation
      ? resolveClaims(goal.goalId, section.data.recommendation.claimIds).filter(claim => sectionClaims.some(item => item.claimId === claim.claimId)) : [];
    const recommendation = section.data.recommendation && recClaims.length
      && targetList.every(targetId => recClaims.some(claim => claim.targetId === targetId))
      ? { ...section.data.recommendation, claimIds: recClaims.map(claim => claim.claimId),
        when: safeCaveat(section.data.recommendation.when).slice(0, 400),
        choice: safeCaveat(section.data.recommendation.choice).slice(0, 400),
        tradeoff: safeCaveat(section.data.recommendation.tradeoff).slice(0, 400),
        nextStep: safeCaveat(section.data.recommendation.nextStep).slice(0, 400),
        evidenceIds: [...new Set(recClaims.flatMap(claim => claim.evidenceIds))]
          .filter(id => packetEvidenceByGoal.get(goal.goalId)!.has(id) && canExportEvidence(evidenceById.get(id)!, publisherScope)) }
      : undefined;
    if (section.data.recommendation && !recommendation && targetList.length > 1) comparisonOmitted = true;
    const includedClaimIds = new Set([...analyses.flatMap(item => item.claimIds), ...(recommendation?.claimIds ?? [])]);
    if (!analyses.length && !recommendation) continue;
    const normalized = researchStructuredSynthesisV2Schema.parse({ goalId: goal.goalId,
      claimIds: [...includedClaimIds], analyses: analyses.map(({ evidenceIds: _evidenceIds, ...item }) => item),
      ...(recommendation ? { recommendation: (({ evidenceIds: _evidenceIds, ...item }) => item)(recommendation) } : {}) });
    reportSections.push(normalized);
    const paragraphs = analyses.map(analysis => {
      const criterion = goal.answerCriteria[goal.answerCriteria.findIndex((_, index) => criterionId(goal.goalId, index) === analysis.criterionId)]!;
      const refs = [...new Set(analysis.evidenceIds)].map(id => `[${id}]`).join(' ');
      return `### ${safeCaveat(criterion)}\n\n${analysis.text}${refs ? ` ${refs}` : ''}`;
    });
    if (recommendation) {
      const refs = [...new Set(recommendation.evidenceIds)].map(id => `[${id}]`).join(' ');
      const isVietnamese = brief.data.language === 'vi';
      paragraphs.push(`### ${isVietnamese ? 'Khuyến nghị' : 'Recommendation'}\n\n`
        + `${isVietnamese ? 'Khi' : 'When'}: ${recommendation.when}\n\n`
        + `${isVietnamese ? 'Lựa chọn' : 'Choice'}: ${recommendation.choice}\n\n`
        + `${isVietnamese ? 'Đánh đổi' : 'Tradeoff'}: ${recommendation.tradeoff}\n\n`
        + `${isVietnamese ? 'Bước tiếp theo' : 'Next step'}: ${recommendation.nextStep}${refs ? ` ${refs}` : ''}`);
    }
    textSections.set(goal.goalId, paragraphs);
  }

  const fallback = reportSections.length === 0;
  if (fallback) {
    for (const goal of brief.data.goals) {
      const claims = claimsByGoal.get(goal.goalId) ?? [];
      if (!claims.length) continue;
      const lines = claims.slice(0, 8).map(claim => `${safeCaveat(claim.statement)} ${claim.evidenceIds.map(id => `[${id}]`).join(' ')}`);
      textSections.set(goal.goalId, [`### ${brief.data.language === 'vi' ? 'Dữ kiện đã kiểm chứng' : 'Verified findings'}\n\n${lines.join('\n\n')}`]);
    }
  }
  const rendered = brief.data.goals.flatMap(goal => {
    const paragraphs = textSections.get(goal.goalId);
    return paragraphs?.length ? [`## [${goal.goalId}] ${safeCaveat(goal.question)}\n\n${paragraphs.join('\n\n')}`] : [];
  }).join('\n\n');
  if (!rendered) {
    const missing = brief.data.language === 'vi' ? 'Chưa có phân tích đủ căn cứ để tạo báo cáo.' : 'There is not enough validated analysis to create a report.';
    const result = researchResultV1Schema.safeParse({ version: 1, status: 'INSUFFICIENT_EVIDENCE', summary: missing,
      findings: [], sources: [], conflicts: [], limitations: [missing], asOf: args.asOf,
      reportMeta: { disposition: 'REPORT', ...(args.outputProfile ? { outputProfile: args.outputProfile } : {}),
        provenanceMode: 'MODEL_ONLY_ADVISORY', researchMode: args.researchMode, generatedAt: args.asOf, finalizationVersion: 2 } });
    return result.success ? { valid: true, result: result.data, goalCoverage: assessResearchGoalCoverage(brief.data, artifacts, evidence), reportSections }
      : invalid();
  }

  const finalized = finalizeResearchTextReport({ ...args, allowedPublisherKeys: publisherScope,
    reportText: rendered, draftHash: serviceBodyHash(rendered), finalizationVersion: 2 });
  if (!finalized.valid) return invalid();
  if (!fallback && !comparisonOmitted) return { ...finalized, reportSections };
  const fallbackLimitation = fallback ? [brief.data.language === 'vi'
    ? 'Bản tổng hợp tự động chưa được xác thực; chỉ giữ lại các nhận định có bằng chứng đã kiểm tra.'
    : 'The synthesis could not be validated; only findings with checked evidence were retained.'] : [];
  const comparisonLimitation = comparisonOmitted ? [brief.data.language === 'vi'
    ? 'Chưa đủ bằng chứng đã xác thực từ mọi mục tiêu để đưa ra so sánh.'
    : 'Validated evidence from every target was not available for a comparison.'] : [];
  const result = researchResultV1Schema.safeParse({ ...finalized.result, status: 'PARTIAL',
    limitations: uniqueLimited([...fallbackLimitation, ...comparisonLimitation, ...finalized.result.limitations], 8, 500),
    reportMeta: { ...finalized.result.reportMeta, provenanceMode: 'PARTIAL_EVIDENCE', finalizationVersion: 2 } });
  return result.success ? { valid: true, result: result.data, goalCoverage: finalized.goalCoverage, reportSections }
    : invalid();
}

export const researchLiteResponseItemFactSchema = z.object({
  claim: z.string().trim().min(1).max(1_000),
  quote: z.string().trim().min(1).max(500),
  evidence: z.number().int().positive(),
}).strict();

export const researchLiteResponseItemAdviceSchema = z.object({
  choice: z.string().trim().min(1).max(600),
  tradeoff: z.string().trim().min(1).max(600),
  when: z.string().trim().min(1).max(600),
  nextStep: z.string().trim().min(1).max(600),
  evidence: z.array(z.number().int().positive()).min(1).max(6),
}).strict();

const researchLiteResponseEnvelopeSchema = z.object({
  facts: z.array(z.unknown()).max(14),
  advice: z.array(z.unknown()).max(4),
}).strict();

export type ResearchLiteFactV1 = z.infer<typeof researchLiteResponseItemFactSchema>;
export type ResearchLiteAdviceV1 = z.infer<typeof researchLiteResponseItemAdviceSchema>;

export type FinalizeResearchLiteReportInput = {
  brief: ResearchLiteAcceptedBriefV1;
  evidence: readonly ResearchEvidenceV1[];
  response: unknown;
  allowedPublisherKeys: readonly string[];
  asOf: string;
  researchMode: ResearchModeV1;
  sourceTargets?: Readonly<Record<string, readonly string[]>>;
  unapprovedCandidateDomains?: readonly string[];
};

export type FinalizeResearchLiteReportResult =
  | { valid: true; result: ResearchResultV1; facts: ResearchLiteFactV1[]; advice: ResearchLiteAdviceV1[] }
  | { valid: false; code: 'RESEARCH_OUTPUT_INVALID' };

const criterionEvidenceV2ResponseSchema = z.object({
  packetId: z.string().regex(/^[a-f0-9]{64}$/u),
  draftTopOptionId: z.string().trim().min(1).max(120).optional(),
  cells: z.array(z.object({
    optionId: z.string().trim().min(1).max(120),
    criterionId: z.string().trim().min(1).max(120),
    rawVerdict: z.enum(['SUPPORTED', 'CONTRADICTED', 'INSUFFICIENT', 'CONFLICT']),
    anchors: z.array(z.object({
      evidenceId: z.string().trim().min(1).max(120),
      quote: z.string().trim().min(1).max(1_000).refine(value => Array.from(value).length <= 120),
      relation: z.enum(['SUPPORTS', 'CONTRADICTS']),
      locator: z.object({ start: z.number().int().nonnegative(), end: z.number().int().positive() }).strict().optional(),
    }).strict()).max(2),
  }).strict()).max(9),
}).strict();

export type FinalizeCriterionEvidenceV2ReportInput = Omit<FinalizeResearchLiteReportInput, 'response'> & {
  response: unknown;
  expectedPacketHash?: string;
};
export type FinalizeCriterionEvidenceV2ReportResult =
  | { valid: true; result: ResearchResultV1; verification: ResearchCriterionEvidenceV2Verification }
  | { valid: false; code: 'RESEARCH_OUTPUT_INVALID' };

export function excerptWithinUtf16Limit(value: string, limit = 1_600): string {
  let result = '';
  for (const point of value) {
    if (result.length + point.length > limit) break;
    result += point;
  }
  return result;
}

export function isResearchCriterionEvidenceV2ConfigValid(config: ResearchCriterionEvidenceV2Config): boolean {
  const { inputHash: _inputHash, ...input } = config;
  return serviceBodyHash(input) === config.inputHash;
}

export function buildCriterionEvidenceV2VerifierPacket(args: {
  config: ResearchCriterionEvidenceV2Config;
  evidence: readonly ResearchEvidenceV1[];
  allowedPublisherKeys: readonly string[];
  asOf: string;
}): Omit<CriterionEvidenceVerifierInput, 'assessment' | 'packetHash'> | undefined {
  const { config, evidence, allowedPublisherKeys, asOf } = args;
  if (!isResearchCriterionEvidenceV2ConfigValid(config) || !Number.isFinite(Date.parse(asOf))
    || (config.sourcePolicyVersion !== undefined && config.sourcePolicyVersion !== PUBLISHER_INDEX_POLICY_VERSION_V2)
    || !allowedPublisherKeys.length || evidence.length > RESEARCH_QUALITY_BOUNDS_V1.maxSources) return undefined;
  const metadataByUrl = new Map(config.evidenceMetadata.map(item => [item.url, item]));
  const packetEvidence: CriterionEvidenceVerifierInput['evidence'] = [];
  for (const item of evidence) {
    const metadata = item.normalizedUrl ? metadataByUrl.get(item.normalizedUrl) : undefined;
    if (item.stale || !item.excerpt || !metadata
      || !isResearchEvidenceProviderExportable(item, Date.parse(asOf), allowedPublisherKeys)) continue;
    const excerpt = excerptWithinUtf16Limit(item.excerpt);
    packetEvidence.push({ id: item.evidenceId, url: item.normalizedUrl!, excerpt,
      excerptHash: createHash('sha256').update(excerpt, 'utf8').digest('hex'), rightsRef: item.rightsRef,
      ...(metadata.productId ? { productId: metadata.productId } : {}), ...(metadata.release ? { release: metadata.release } : {}),
      ...(metadata.platform ? { platform: metadata.platform } : {}), ...(metadata.topic ? { topic: metadata.topic } : {}),
      ...(metadata.metadataSpan ? { metadataSpan: metadata.metadataSpan } : {}),
      metadataBasis: metadata.metadataBasis, rightsRecord: item });
  }
  if (new Set(packetEvidence.map(item => item.id)).size !== packetEvidence.length) return undefined;
  return { asOf, options: config.options, criteria: config.criteria, evidence: packetEvidence };
}

/** Finalizes only an explicitly opted-in, hash-bound criterion-evidence-v2 assessment. */
export function finalizeCriterionEvidenceV2Report(args: FinalizeCriterionEvidenceV2ReportInput): FinalizeCriterionEvidenceV2ReportResult {
  const invalid = (): FinalizeCriterionEvidenceV2ReportResult => ({ valid: false, code: 'RESEARCH_OUTPUT_INVALID' });
  const brief = researchLiteAcceptedBriefV1Schema.safeParse(args.brief);
  const config = brief.success ? brief.data.criterionEvidenceV2 : undefined;
  const evidenceResults = args.evidence.map(item => researchEvidenceV1Schema.safeParse(item));
  if (!brief.success || !config || evidenceResults.some(item => !item.success)
    || !z.string().datetime().safeParse(args.asOf).success) return invalid();

  const evidence = evidenceResults.map(item => item.success ? item.data : undefined).filter((item): item is ResearchEvidenceV1 => Boolean(item));
  const packet = buildCriterionEvidenceV2VerifierPacket({ config, evidence, allowedPublisherKeys: args.allowedPublisherKeys, asOf: args.asOf });
  const packetHash = packet && hashCriterionEvidencePacket(packet);
  if (!packet || !packetHash || args.expectedPacketHash !== undefined && args.expectedPacketHash !== packetHash) return invalid();
  const responseInput = args.response === undefined && packet.evidence.length === 0
    ? { packetId: packetHash, cells: packet.options.flatMap(option => packet.criteria.map(criterion => ({
      optionId: option.id, criterionId: criterion.id, rawVerdict: 'INSUFFICIENT' as const, anchors: [],
    }))) }
    : args.response;
  const response = criterionEvidenceV2ResponseSchema.safeParse(responseInput);
  if (!response.success || response.data.packetId !== packetHash) return invalid();

  let verification: CriterionEvidenceVerifierOutput;
  try {
    verification = verifyCriterionAssessment({ ...packet, packetHash: response.data.packetId,
      assessment: { draftTopOptionId: response.data.draftTopOptionId, cells: response.data.cells } });
  } catch (error) {
    if (error instanceof CriterionAssessmentInputError) return invalid();
    throw error;
  }

  const citedIds = [...new Set(verification.cells.flatMap(cell => cell.anchorAudits
    .filter(anchor => anchor.valid).map(anchor => anchor.evidenceId)))];
  const citedSources = evidence.filter(item => citedIds.includes(item.evidenceId));
  const sourceNumberById = new Map(citedSources.map((source, index) => [source.evidenceId, index + 1]));
  const cite = (id: string) => sourceNumberById.has(id) ? `[${sourceNumberById.get(id)}]` : '';
  const decision = verification.decision;
  const recommended = decision.type === 'RECOMMEND' ? config.options.find(option => option.id === decision.optionId) : undefined;
  const isVi = brief.data.language === 'vi';
  const disclaimer = isVi
    ? '> **Lưu ý kiểm tra cấu trúc (SSRC — chưa xác minh ngữ nghĩa):** Kết quả này chỉ xác minh liên kết trích dẫn, phạm vi metadata và điều kiện cấu trúc; chưa xác minh ngữ nghĩa (semantic entailment).'
    : '> **Structural verification notice (SSRC — not semantically verified):** These checks verify quote spans, metadata scope, and export rights only; they do not verify semantic entailment.';
  const decisionLine = isVi
    ? (recommended
        ? `## Kết luận kiểm tra cấu trúc\n\nKiểm tra cấu trúc đề xuất **${recommended.id}** (${recommended.productId})${verification.decision.reason === 'RESELECT' && response.data.draftTopOptionId ? ' sau khi chọn lại từ phương án nháp ban đầu' : ''}.`
        : verification.decision.type === 'DEFER' && verification.decision.reason === 'NO_FEASIBLE_OPTION'
          ? '## Quyết định hoãn (DEFER)\n\nKhông có lựa chọn nào trong gói bằng chứng hiện tại đáp ứng toàn bộ tiêu chí bắt buộc.'
          : `## Quyết định hoãn (DEFER)\n\nChưa thể chốt lựa chọn qua các bước kiểm tra cấu trúc (${verification.decision.type === 'DEFER' ? verification.decision.reason.toLowerCase().replaceAll('_', ' ') : 'unclear'}).`)
    : (recommended
        ? `## Recommendation\n\nThe structural evidence checks recommend **${recommended.id}** (${recommended.productId})${verification.decision.reason === 'RESELECT' && response.data.draftTopOptionId ? ' after reselecting from the draft choice' : ''}.`
        : verification.decision.type === 'DEFER' && verification.decision.reason === 'NO_FEASIBLE_OPTION'
          ? '## Decision\n\nNo option in this packet passed every mandatory criterion (no feasible option).'
          : `## Decision\n\nNo option passed every mandatory criterion (${verification.decision.type === 'DEFER' ? verification.decision.reason.toLowerCase().replaceAll('_', ' ') : 'unclear'}).`);
  const verdictLabelsVi: Record<string, string> = {
    SUPPORTED: 'đạt kiểm tra cấu trúc',
    CONTRADICTED: 'bị phủ định theo cấu trúc',
    INSUFFICIENT: 'chưa đủ bằng chứng khớp phạm vi',
    CONFLICT: 'có mâu thuẫn cấu trúc',
  };
  const cellLines = verification.cells.map(cell => {
    const criterion = config.criteria.find(item => item.id === cell.criterionId)!;
    const anchors = cell.anchorAudits.filter(anchor => anchor.valid).map(anchor => cite(anchor.evidenceId)).filter(Boolean);
    const verdictLabel = isVi ? (verdictLabelsVi[cell.effectiveVerdict] ?? cell.effectiveVerdict.toLowerCase()) : cell.effectiveVerdict.toLowerCase();
    return `- **${cell.optionId} — ${criterion.text}:** ${verdictLabel}${anchors.length ? ` ${[...new Set(anchors)].join(' ')}` : ''}`;
  });
  const limitations = packet.evidence.length
    ? [isVi
        ? 'Kiểm tra cấu trúc SSRC chỉ xác minh liên kết trích dẫn và điều kiện metadata; chưa xác minh ngữ nghĩa (semantic entailment).'
        : 'Structural applicability checks do not determine whether a quoted passage semantically entails the criterion.']
    : [isVi
        ? 'Không có trích đoạn nào khớp metadata đã khóa và quyền xuất nguồn; bộ kiểm tra tự động hoãn kết luận (0 lượt gọi mô hình).'
        : 'No retrieved excerpt matched the frozen metadata and export policy; the verifier deferred without synthesis.'];
  const reportText = isVi
    ? `${disclaimer}\n\n${decisionLine}\n\n## Chi tiết kiểm tra theo tiêu chí\n\n${cellLines.join('\n')}\n\n## Giới hạn\n\n${limitations[0]}`
    : `${disclaimer}\n\n${decisionLine}\n\n## Criterion checks\n\n${cellLines.join('\n')}\n\n## Limitation\n\n${limitations[0]}`;
  const summary = isVi
    ? (verification.decision.type === 'RECOMMEND'
        ? `Kiểm tra cấu trúc SSRC (chưa xác minh ngữ nghĩa) đề xuất ${verification.decision.optionId}.`
        : `Kiểm tra cấu trúc SSRC (chưa xác minh ngữ nghĩa) hoãn kết luận: ${verification.decision.reason.toLowerCase().replaceAll('_', ' ')}.`)
    : (verification.decision.type === 'RECOMMEND'
        ? `Structural evidence checks recommend ${verification.decision.optionId}.`
        : `Structural evidence checks defer: ${verification.decision.reason.toLowerCase().replaceAll('_', ' ')}.`);
  const fullVerification: ResearchCriterionEvidenceV2Verification = {
    ...verification,
    asOf: args.asOf,
    rightsVerifiedAt: args.asOf,
    ...(config.sourcePolicyVersion ? { sourcePolicyVersion: config.sourcePolicyVersion } : {}),
  };
  const result = researchResultV1Schema.safeParse({ version: 1, status: 'PARTIAL', summary, reportText, findings: [],
    sources: citedSources.map(source => ({ evidenceId: source.evidenceId, publisherKey: source.publisherKey, title: source.title,
      ...(source.normalizedUrl ? { url: source.normalizedUrl } : {}), ...(source.entityId ? { entityId: source.entityId } : {}),
      retrievedAt: source.retrievedAt, ...(source.publishedAtOrVersion ? { publishedAtOrVersion: source.publishedAtOrVersion } : {}),
      rightsRef: source.rightsRef, ...(source.attribution ? { attribution: source.attribution } : {}), ...(source.licenseUrl ? { licenseUrl: source.licenseUrl } : {}) })),
    conflicts: [], limitations, asOf: args.asOf,
    reportMeta: { disposition: 'REPORT', ...(citedSources.length ? { provenanceMode: 'PARTIAL_EVIDENCE' as const } : {}),
      researchMode: args.researchMode, generatedAt: args.asOf, finalizationVersion: 3, methodVersion: 'criterion-evidence-v2',
      criterionEvidenceV2Verification: { packetHash: fullVerification.packetHash, assessmentHash: fullVerification.assessmentHash,
        asOf: args.asOf, rightsVerifiedAt: args.asOf,
        ...(config.sourcePolicyVersion ? { sourcePolicyVersion: config.sourcePolicyVersion } : {}),
        decision: fullVerification.decision } },
  });
  return result.success ? { valid: true, result: result.data, verification: fullVerification } : invalid();
}

function hasLiteQuoteOverlap(claim: string, quote: string): boolean {
  const quoteTerms = new Set((quote.toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []));
  return (claim.toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).some(term => quoteTerms.has(term));
}

function renderLiteCitation(evidenceIds: readonly string[]): string {
  return [...new Set(evidenceIds)].filter(Boolean).map(number => `[${number}]`).join(' ');
}

function hasModelAuthoredCitationOrLink(value: string): boolean {
  return /\[(?:[0-9]+|ev-[a-zA-Z0-9._:-]+)\]/iu.test(value) || /(?:https?:\/\/|www\.)/iu.test(value);
}

// shortcut: screens explicit numeric outcome claims, not general factual entailment; upgrade if advice gains a trusted semantic validator.
function hasUnsupportedNumericEmpiricalClaim(value: string): boolean {
  const normalized = value.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[đĐ]/gu, 'd').toLocaleLowerCase('en');
  const number = String.raw`\d[\d,.]*(?:\s?(?:k|m|b|thousand|million|billion|trieu|nghin|ngan))?`;
  const metricUnit = String.raw`(?:ms|milliseconds?|seconds?|minutes?|hours?|giay|phut|gio|(?:req(?:uests?)?|calls?|yeu\s+cau)\s*(?:\/|per|moi)\s*(?:s|second|giay)|rps|tps|qps|mb|gb|tb|mb\/s|gb\/s)`;
  const capacityUnit = String.raw`(?:concurrent\s+)?(?:users?|clients?|connections?|requests?|workers?|jobs?|nguoi\s+dung|ket\s+noi|yeu\s+cau|tac\s+vu)`;
  const numericSuperiority = new RegExp(String.raw`\b${number}\s?%\s*(?:faster|slower|better|worse|higher|lower|cheaper|more|less|improvement|reduction|increase|decrease|nhanh\s+hon|cham\s+hon|tot\s+hon|te\s+hon|cao\s+hon|thap\s+hon|re\s+hon)\b|\b(?:faster|slower|better|worse|higher|lower|cheaper|more|less)\s+(?:by|at least|up to)\s+${number}\s?%|\b${number}\s?x\s*(?:faster|slower|better|worse|higher|lower)\b|\b(?:nhanh|cham|tot|te|cao|thap|re)\s+hon\s+${number}\s?%`, 'iu');
  const numericMetric = new RegExp(String.raw`\b(?:p\d{2}|latency|response\s+time|throughput|capacity|memory|bandwidth|do\s+tre|thoi\s+gian\s+phan\s+hoi|thong\s+luong|nang\s+luc|bo\s+nho|bang\s+thong)\b[^.!?\n]{0,40}\b(?:is|was|averages?|reaches?|achieves?|records?|reports?|remains?|measured|la|dat|trung\s+binh|ghi\s+nhan|duy\s+tri)\b[^.!?\n]{0,20}\b${number}\s*${metricUnit}\b|\b${number}\s*${metricUnit}\s+(?:faster|slower|better|worse|higher|lower)\b`, 'iu');
  const assertedCapacity = new RegExp(String.raw`\b(?:handles?|supports?|sustains?|serves?|processes?|scales?\s+to|reaches?|achieves?|xu\s+ly|ho\s+tro|phuc\s+vu|duy\s+tri)\b[^.!?\n]{0,40}\b${number}\s*${capacityUnit}\b`, 'iu');
  const statedPrice = /(?:[$€£]\s?\d[\d,.]*(?:\s?(?:k|m|b|trieu))?(?:\s*\/\s*(?:month|year|user|request|hour|thang|nam|nguoi|yeu\s+cau))?|\b\d[\d,.]*\s*(?:usd|eur|gbp|vnd|dong)\b)/iu;
  return numericSuperiority.test(normalized) || numericMetric.test(normalized) || assertedCapacity.test(normalized) || statedPrice.test(normalized);
}

function escapeLiteQuote(value: string): string {
  return sanitizeResearchProseLinks(value, new Set()).replace(/[\r\n]+/gu, ' ').trim().replace(/([\[\]])/gu, '\\$1');
}

function splitLongGoalIntoFocusQuestions(goal: string): string[] {
  if (goal.length <= 500) return [];
  const rawUnits = goal.split(/(?<=[.!?;\n])\s+/u).map(part => part.trim()).filter(Boolean);
  const units: string[] = [];
  for (const unit of rawUnits) {
    if (unit.length <= 480) {
      units.push(unit);
      continue;
    }
    let remaining = unit;
    while (remaining.length > 480) {
      const cut = remaining.lastIndexOf(' ', 480);
      const splitAt = cut > 120 ? cut : 480;
      units.push(remaining.slice(0, splitAt).trim());
      remaining = remaining.slice(splitAt).trim();
    }
    if (remaining) units.push(remaining);
  }
  const chunks: string[] = [];
  let current = '';
  for (const unit of units) {
    if (!current) {
      current = unit;
    } else if (current.length + 1 + unit.length <= 480) {
      current = `${current} ${unit}`;
    } else {
      chunks.push(current);
      current = unit;
    }
  }
  if (current) chunks.push(current);
  if (chunks.length <= 6) return chunks;
  return [chunks[0]!, chunks[1]!, ...chunks.slice(-4)];
}

export const SSRC_DEMO_POSITIVE_GOAL =
  '[SSRC Demo] Kiểm tra cấu trúc hỗ trợ JSON_TABLE giữa PostgreSQL 17 và PostgreSQL 16 theo tài liệu chính thức.';
export const SSRC_DEMO_DEFER_GOAL =
  '[SSRC Demo] Kiểm tra cấu trúc tiêu chí bắt buộc chưa có bằng chứng khớp phạm vi (DEFER).';

/** Resolves Development-only SSRC demo criteria for canonical preset inputs. */
export function resolveDevelopmentSsrcDemoBinding(
  input: StartResearchInputV1,
  env: NodeJS.ProcessEnv = process.env,
): ResearchCriterionEvidenceV2Request | undefined {
  if (env.NODE_ENV !== 'development') return undefined;
  const goal = input.goal.trim();
  const seeds = input.seeds;
  if (
    goal === SSRC_DEMO_POSITIVE_GOAL
    && seeds.length === 2
    && seeds[0] === 'https://www.postgresql.org/docs/17/functions-json.html'
    && seeds[1] === 'https://www.postgresql.org/docs/16/functions-json.html'
  ) {
    return {
      options: [
        { id: 'pg17', productId: 'postgresql', release: '17' },
        { id: 'pg16', productId: 'postgresql', release: '16' },
      ],
      criteria: [
        {
          id: 'json-table',
          text: 'Hỗ trợ hàm SQL/JSON JSON_TABLE trong phiên bản 17',
          applicability: { release: '17' },
        },
      ],
      evidenceMetadata: [
        {
          url: 'https://www.postgresql.org/docs/17/functions-json.html',
          productId: 'postgresql',
          release: '17',
          metadataBasis: 'PINNED_URL',
        },
        {
          url: 'https://www.postgresql.org/docs/16/functions-json.html',
          productId: 'postgresql',
          release: '16',
          metadataBasis: 'PINNED_URL',
        },
      ],
    };
  }
  if (
    goal === SSRC_DEMO_DEFER_GOAL
    && seeds.length === 1
    && seeds[0] === 'https://www.postgresql.org/docs/17/functions-json.html'
  ) {
    return {
      options: [
        { id: 'pg17', productId: 'postgresql', release: '17' },
        { id: 'pg16', productId: 'postgresql', release: '16' },
      ],
      criteria: [
        {
          id: 'gpu-cluster-support',
          text: 'Hỗ trợ chuẩn giao tiếp GPU Cluster trên phiên bản 18',
          applicability: { release: '18', platform: 'gpu-cluster' },
        },
      ],
      evidenceMetadata: [
        {
          url: 'https://www.postgresql.org/docs/18/functions-json.html',
          productId: 'postgresql',
          release: '18',
          platform: 'gpu-cluster',
          metadataBasis: 'PINNED_URL',
        },
      ],
    };
  }
  return undefined;
}

/** Projects a consented standalone StartResearchInputV1 into an immutable V6/V7 Lite brief. */
export function buildStandaloneResearchLiteBrief(
  input: StartResearchInputV1,
  internalCriterionEvidenceV2?: ResearchCriterionEvidenceV2Request,
): ResearchLiteAcceptedBriefV1 {
  const constraintEntries: Array<{ text: string; basis: 'USER_PROVIDED' }> = [];
  const pushConstraint = (raw: string | undefined) => {
    const normalized = raw?.trim().slice(0, 400);
    if (normalized && constraintEntries.length < 12) {
      constraintEntries.push({ text: normalized, basis: 'USER_PROVIDED' });
    }
  };
  pushConstraint(input.additionalContext);
  if (input.versionConstraint?.trim()) {
    const label = input.language === 'vi' ? 'Phiên bản' : 'Version';
    pushConstraint(`${label}: ${input.versionConstraint.trim()}`);
  }
  if (input.constraints) {
    const c = input.constraints;
    pushConstraint(c.appType ? `App type: ${c.appType}` : undefined);
    pushConstraint(c.teamSize ? `Team size: ${c.teamSize}` : undefined);
    pushConstraint(c.skillLevel ? `Skill level: ${c.skillLevel}` : undefined);
    pushConstraint(c.timeline ? `Timeline: ${c.timeline}` : undefined);
    pushConstraint(c.budget ? `Budget: ${c.budget}` : undefined);
    pushConstraint(c.scaleOrCompliance ? `Scale/compliance: ${c.scaleOrCompliance}` : undefined);
    for (const field of c.customFields ?? []) {
      pushConstraint(`${field.label}: ${field.value}`);
    }
  }
  const trimmedGoal = input.goal.trim();
  return researchLiteAcceptedBriefV1Schema.parse({
    version: 1,
    packetHash: serviceBodyHash(input),
    goal: trimmedGoal,
    language: input.language,
    focusQuestions: splitLongGoalIntoFocusQuestions(trimmedGoal),
    constraints: constraintEntries,
    ...(internalCriterionEvidenceV2 ? { criterionEvidenceV2: {
      methodVersion: 'criterion-evidence-v2',
      sourcePolicyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2,
      ...internalCriterionEvidenceV2,
      inputHash: serviceBodyHash({
        methodVersion: 'criterion-evidence-v2',
        sourcePolicyVersion: PUBLISHER_INDEX_POLICY_VERSION_V2,
        ...internalCriterionEvidenceV2,
      }),
    } } : {}),
  });
}

/** Validates compact V6 model advice against ordered evidence and builds a fully server-cited ResearchResultV1. */
export function finalizeResearchLiteReport(args: FinalizeResearchLiteReportInput): FinalizeResearchLiteReportResult {
  const invalid = (): FinalizeResearchLiteReportResult => ({ valid: false, code: 'RESEARCH_OUTPUT_INVALID' });
  const brief = researchLiteAcceptedBriefV1Schema.safeParse(args.brief);
  const evidenceResults = args.evidence.map(item => researchEvidenceV1Schema.safeParse(item));
  const responseInput = args.response === undefined && args.evidence.length === 0 ? { facts: [], advice: [] } : args.response;
  const response = researchLiteResponseEnvelopeSchema.safeParse(responseInput);
  if (!brief.success || !response.success || evidenceResults.some(item => !item.success) || !args.allowedPublisherKeys.length
    || args.evidence.length > RESEARCH_QUALITY_BOUNDS_V1.maxSources || !z.string().datetime().safeParse(args.asOf).success) return invalid();

  const evidence = evidenceResults.map(item => item.success ? item.data : undefined).filter((item): item is ResearchEvidenceV1 => Boolean(item));
  const evidenceById = new Map(evidence.map(item => [item.evidenceId, item]));
  if (evidenceById.size !== evidence.length) return invalid();
  const exportableEvidence = evidence.map((item, index) => ({ item, index: index + 1 }))
    .filter(({ item }) => canExportEvidence(item, args.allowedPublisherKeys));
  const exportableByIndex = new Map(exportableEvidence.map(({ item, index }) => [index, item]));
  const targetIds = new Set(brief.data.targets?.map(target => target.targetId) ?? []);
  for (const [evidenceId, ids] of Object.entries(args.sourceTargets ?? {})) {
    if (!evidenceById.has(evidenceId) || ids.some(id => !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,119}$/u.test(id)
      || (targetIds.size > 0 && !targetIds.has(id)))
      || new Set(ids).size !== ids.length) return invalid();
  }

  const facts: ResearchLiteFactV1[] = [];
  for (const candidate of response.data.facts) {
    const parsed = researchLiteResponseItemFactSchema.safeParse(candidate);
    if (!parsed.success) continue;
    const source = exportableByIndex.get(parsed.data.evidence);
    if (!source || hasModelAuthoredCitationOrLink(parsed.data.claim) || !source.excerpt?.includes(parsed.data.quote)
      || !hasLiteQuoteOverlap(parsed.data.claim, parsed.data.quote)) continue;
    if (facts.some(item => item.claim === parsed.data.claim && item.evidence === parsed.data.evidence)) continue;
    facts.push(parsed.data);
  }

  const advice: ResearchLiteAdviceV1[] = [];
  const comparisonRequested = targetIds.size > 1;
  const requiredTargets = targetIds;
  let comparisonEvidenceMissing = false;
  for (const candidate of response.data.advice) {
    const parsed = researchLiteResponseItemAdviceSchema.safeParse(candidate);
    if (!parsed.success) continue;
    if ([parsed.data.choice, parsed.data.tradeoff, parsed.data.when, parsed.data.nextStep]
      .some(value => hasModelAuthoredCitationOrLink(value) || hasUnsupportedNumericEmpiricalClaim(value))) continue;
    const indexes = [...new Set(parsed.data.evidence)];
    const cited = indexes.map(index => exportableByIndex.get(index));
    if (cited.some((source): source is undefined => !source)) continue;
    const citedTargets = new Set(indexes.flatMap(index => args.sourceTargets?.[exportableByIndex.get(index)!.evidenceId] ?? []));
    if (comparisonRequested && (requiredTargets.size < 2 || [...requiredTargets].some(targetId => !citedTargets.has(targetId)))) {
      comparisonEvidenceMissing = true;
      continue;
    }
    advice.push({ ...parsed.data, evidence: indexes });
  }

  const citedIds = new Set([
    ...facts.map(fact => exportableByIndex.get(fact.evidence)!.evidenceId),
    ...advice.flatMap(item => item.evidence.map(index => exportableByIndex.get(index)!.evidenceId)),
  ]);
  const citedSources = evidence.filter(item => citedIds.has(item.evidenceId));
  const sourceNumberById = new Map(citedSources.map((source, index) => [source.evidenceId, index + 1]));
  const citations = (ids: readonly string[]) => renderLiteCitation(ids.map(id => String(sourceNumberById.get(id) ?? '')));
  const factLines = facts.map(fact => {
    const source = exportableByIndex.get(fact.evidence)!;
    return `- ${safeCaveat(fact.claim)} — “${escapeLiteQuote(fact.quote)}” ${citations([source.evidenceId])}`;
  });
  const vi = brief.data.language === 'vi';
  const adviceLines = advice.map(item => {
    const cited = item.evidence.map(index => exportableByIndex.get(index)!.evidenceId);
    return `### ${safeCaveat(item.choice)}\n\n${vi ? 'Đánh đổi' : 'Trade-off'}: ${safeCaveat(item.tradeoff)}\n\n`
      + `${vi ? 'Khi' : 'When'}: ${safeCaveat(item.when)}\n\n${vi ? 'Bước tiếp theo' : 'Next step'}: ${safeCaveat(item.nextStep)}\n\n`
      + `${vi ? 'Tài liệu làm cơ sở tư vấn' : 'Sources informing advice'}: ${citations(cited)}`;
  });
  const reportText = [
    ...(adviceLines.length ? [`## ${vi ? 'Tư vấn của mô hình (nhận định suy luận)' : 'Advisor inference'}\n\n${vi ? 'Phần này là phân tích và đánh đổi do mô hình đưa ra, không phải phát biểu được trích nguyên văn từ nguồn.'
      : 'This section is model analysis and trade-off guidance, not a verbatim statement from a source.'}\n\n${adviceLines.join('\n\n')}`] : []),
    ...(factLines.length ? [`## ${vi ? 'Dữ kiện được trích dẫn' : 'Quoted facts'}\n\n${factLines.join('\n\n')}`] : []),
  ].join('\n\n');
  const findings: ResearchResultV1['findings'] = facts.map((fact, index) => {
    const source = exportableByIndex.get(fact.evidence)!;
    return { findingId: `lite-fact-${index + 1}`, questionId: 'advisor-goal', claim: safeCaveat(fact.claim), status: 'SUPPORTED',
      provenance: 'VERIFIED_SOURCE', evidenceIds: [source.evidenceId], scopeOrVersion: 'Current source excerpt' };
  });
  const insufficient = !reportText;
  const fallback = vi ? 'Chưa có phát hiện được xác thực để trình bày.'
    : 'No validated findings or evidence-linked advice were available.';
  const canonicalReport = reportText || fallback;
  const unapprovedHosts = [...new Set((args.unapprovedCandidateDomains ?? []).map(host => host.trim()).filter(Boolean))];
  const unapprovedLimitation = unapprovedHosts.length
    ? [vi
        ? `Một số tên miền tài liệu gợi ý (${unapprovedHosts.join(', ')}) nằm ngoài phạm vi nhà xuất bản được phê duyệt của NexEdu nên hệ thống không truy cập trực tiếp.`
        : `Suggested external hosts (${unapprovedHosts.join(', ')}) are outside NexEdu's approved publisher scope and were not fetched.`]
    : [];
  const limitations = insufficient
    ? [fallback, ...unapprovedLimitation]
    : [
        ...(comparisonEvidenceMissing && advice.length === 0
          ? [vi ? 'Chưa đủ bằng chứng từ các phương án để đưa ra khuyến nghị so sánh.'
              : 'Comparative advice was withheld because evidence from each option was not available.']
          : []),
        ...unapprovedLimitation,
      ];
  const result = researchResultV1Schema.safeParse({ version: 1, status: insufficient ? 'INSUFFICIENT_EVIDENCE' : 'PARTIAL',
    summary: researchTextSummary(canonicalReport), reportText: canonicalReport, findings,
    sources: citedSources.map(source => ({ evidenceId: source.evidenceId, publisherKey: source.publisherKey,
      title: source.title, ...(source.normalizedUrl ? { url: source.normalizedUrl } : {}), ...(source.entityId ? { entityId: source.entityId } : {}),
      retrievedAt: source.retrievedAt, ...(source.publishedAtOrVersion ? { publishedAtOrVersion: source.publishedAtOrVersion } : {}),
      rightsRef: source.rightsRef, ...(source.attribution ? { attribution: source.attribution } : {}), ...(source.licenseUrl ? { licenseUrl: source.licenseUrl } : {}) })),
    conflicts: [], limitations, asOf: args.asOf,
    reportMeta: { disposition: 'REPORT', ...(!insufficient ? { provenanceMode: citedIds.size ? 'PARTIAL_EVIDENCE' : 'MODEL_ONLY_ADVISORY' } : {}),
      researchMode: args.researchMode, generatedAt: args.asOf, finalizationVersion: 3 },
  });
  return result.success ? { valid: true, result: result.data, facts, advice } : invalid();
}

function goalArtifacts(goalId: string, artifacts: readonly ResearchStepArtifactV2[]): ResearchStepArtifactV2[] {
  return artifacts.filter((artifact) => artifact.questionIds.includes(goalId))
    .sort((left, right) => left.stepId < right.stepId ? -1 : left.stepId > right.stepId ? 1 : 0);
}

function canonicalJson(value: unknown): string {
  const canonicalize = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(canonicalize);
    if (item && typeof item === 'object') {
      return Object.fromEntries(Object.entries(item).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
        .map(([key, nested]) => [key, canonicalize(nested)]));
    }
    return item;
  };
  return JSON.stringify(canonicalize(value)) ?? 'null';
}

function answerStateFromReport(
  goal: ResearchBriefV1['goals'][number],
  report: ResearchReportDocumentV1 | undefined,
): ResearchGoalCoverageV1['answerState'] {
  if (!report) return 'MISSING';
  const goalCoverage = report.goalCoverage?.find((item) => item.goalId === goal.goalId);
  if (!goalCoverage) return 'MISSING';
  const assertionsById = new Map(report.assertions.map((assertion) => [assertion.assertionId, assertion]));
  let answeredCount = 0;
  for (const [index] of goal.answerCriteria.entries()) {
    const criterion = goalCoverage.criteria.find((item) => item.criterionId === criterionId(goal.goalId, index));
    const supported = criterion?.state === 'ANSWERED' && criterion.assertionIds.some((assertionId) =>
      assertionsById.get(assertionId)?.goalIds.includes(goal.goalId),
    );
    if (supported) answeredCount++;
  }
  if (answeredCount === goal.answerCriteria.length) return 'ANSWERED';
  return answeredCount > 0 ? 'PARTIAL' : 'MISSING';
}

function getValidGoalClaims(
  goalId: string,
  artifacts: readonly ResearchStepArtifactV2[],
  evidenceById: ReadonlyMap<string, ResearchEvidenceV1>,
): ResearchAnalyzeClaimV2[] {
  const seen = new Set<string>();
  return goalArtifacts(goalId, artifacts).flatMap((artifact) => artifact.claims)
    .filter((claim) => {
      if (claim.questionId !== goalId || seen.has(claim.claimId) || claim.evidenceIds.length === 0
        || (claim.status !== 'SUPPORTED' && claim.status !== 'CONFLICTING')) return false;
      if (!claim.evidenceIds.every((id) => {
        const source = evidenceById.get(id);
        return source && canExportEvidence(source);
      })) return false;
      seen.add(claim.claimId);
      return true;
    });
}

function getConflictEvidenceIds(
  goalId: string,
  artifacts: readonly ResearchStepArtifactV2[],
  validClaims: readonly ResearchAnalyzeClaimV2[],
  evidenceById: ReadonlyMap<string, ResearchEvidenceV1>,
): Set<string> {
  const ids = new Set(validClaims.filter((claim) => claim.status === 'CONFLICTING' && claim.evidenceIds.length > 1)
    .flatMap((claim) => claim.evidenceIds));
  for (const artifact of goalArtifacts(goalId, artifacts)) {
    for (const assessment of artifact.goalAssessments ?? []) {
      if (assessment.goalId !== goalId) continue;
      for (const contradiction of assessment.contradictions) {
        if (contradiction.evidenceIds.length > 1 && contradiction.evidenceIds.every((id) => {
          const source = evidenceById.get(id);
          return source && canExportEvidence(source);
        })) contradiction.evidenceIds.forEach((id) => ids.add(id));
      }
    }
  }
  return ids;
}

export function assessResearchGoalCoverage(
  brief: ResearchBriefV1,
  artifacts: readonly ResearchStepArtifactV2[],
  evidence: readonly ResearchEvidenceV1[],
  report?: ResearchReportDocumentV1,
): ResearchGoalCoverageV1[] {
  const evidenceById = new Map(evidence.map((source) => [source.evidenceId, source]));
  return brief.goals.map((goal) => {
    const relevantArtifacts = goalArtifacts(goal.goalId, artifacts);
    const claims = getValidGoalClaims(goal.goalId, artifacts, evidenceById);
    const claimById = new Map(claims.map((claim) => [claim.claimId, claim]));
    const conflictingEvidenceIds = getConflictEvidenceIds(goal.goalId, relevantArtifacts, claims, evidenceById);
    const validEvidenceIds = new Set(claims.flatMap((claim) => claim.evidenceIds));
    const assessments = relevantArtifacts.flatMap((artifact) => artifact.goalAssessments ?? [])
      .filter((assessment) => assessment.goalId === goal.goalId);
    const missingCriteria = goal.answerCriteria.flatMap((_, index) => {
      const id = criterionId(goal.goalId, index);
      const answered = assessments.some((assessment) => assessment.criteria.some((item) => {
        if (item.criterionId !== id || item.state !== 'ANSWERED') return false;
        const linkedClaims = item.claimIds.map((claimId) => claimById.get(claimId))
          .filter((claim): claim is ResearchAnalyzeClaimV2 => Boolean(claim && claim.status === 'SUPPORTED'));
        return item.evidenceIds.some((evidenceId) => validEvidenceIds.has(evidenceId)
          && linkedClaims.some((claim) => claim.evidenceIds.includes(evidenceId)));
      }));
      return answered ? [] : [id];
    });
    const goalQueryIds = new Set(brief.queryPlan.filter(query => query.goalIds.includes(goal.goalId)).map(query => query.queryId));
    const searchedQueryIds = [...new Set(relevantArtifacts.flatMap((artifact) => artifact.searchedQueryIds ?? []))].filter(id => goalQueryIds.has(id))
      .slice(0, RESEARCH_QUALITY_BOUNDS_V1.maxQueries);
    const evidenceState: ResearchGoalCoverageV1['evidenceState'] = conflictingEvidenceIds.size > 0
      ? 'CONFLICTING'
      : missingCriteria.length === 0
        ? 'SUFFICIENT'
        : searchedQueryIds.length > 0 || validEvidenceIds.size > 0
          ? 'PARTIAL'
          : 'UNRESEARCHED';

    return {
      goalId: goal.goalId,
      evidenceState,
      answerState: answerStateFromReport(goal, report),
      missingCriteria,
      evidenceIds: [...validEvidenceIds].slice(0, RESEARCH_QUALITY_BOUNDS_V1.maxSources),
      searchedQueryIds,
    };
  });
}

export function isNarrowDirectQuoteEligible(args: {
  brief: ResearchBriefV1;
  document: unknown;
  artifacts: readonly ResearchStepArtifactV2[];
  evidence: readonly ResearchEvidenceV1[];
}): boolean {
  if (args.brief.goals.length !== 1 || args.brief.deliverables.length !== 1 || args.brief.assumptions.length !== 0
    || args.evidence.length !== 1) return false;
  const [goal] = args.brief.goals;
  if (!goal || goal.answerCriteria.length !== 1 || goal.deliverableIds.length !== 1
    || goal.deliverableIds[0] !== args.brief.deliverables[0]?.deliverableId) return false;
  const structuralTitle = args.brief.language === 'vi' ? 'Câu trả lời nghiên cứu' : 'Research answer';
  const structuralSectionTitle = args.brief.language === 'vi' ? 'Trả lời' : 'Answer';

  const validation = validateResearchReportDocument(args.document, args.evidence, args.brief);
  const document = validation.document;
  if (!document || validation.hardErrors.length || validation.qualityIssues.length
    || document.disposition !== 'QUICK_SUMMARY' || document.assumptions.length || document.materialLimitations.length
    || document.title !== structuralTitle || document.assertions.length !== 1) return false;

  const [assertion] = document.assertions;
  if (!assertion || assertion.kind !== 'VERIFIED_FACT' || assertion.goalIds.length !== 1 || assertion.goalIds[0] !== goal.goalId
    || assertion.evidenceAnchors.length !== 1 || document.summary !== assertion.text
    || document.summaryAssertionIds.length !== 1 || document.summaryAssertionIds[0] !== assertion.assertionId) return false;

  const visibleTexts: Array<{ text: string; assertionIds: string[] }> = [];
  for (const section of document.sections) {
    if (section.title !== structuralSectionTitle || section.goalIds.length !== 1 || section.goalIds[0] !== goal.goalId) return false;
    for (const block of section.blocks) {
      if (block.kind === 'PARAGRAPH') visibleTexts.push(block);
      else if (block.kind === 'LIST') visibleTexts.push(...block.items);
      else visibleTexts.push(...block.headers, ...block.rows.flat());
    }
  }
  if (visibleTexts.length === 0 || visibleTexts.some(item => item.text !== assertion.text
    || item.assertionIds.length !== 1 || item.assertionIds[0] !== assertion.assertionId)) return false;

  const [coverage] = assessResearchGoalCoverage(args.brief, args.artifacts, args.evidence, document);
  if (coverage?.answerState !== 'ANSWERED' || coverage.evidenceState !== 'SUFFICIENT' || coverage.missingCriteria.length !== 0) return false;
  const relevantArtifacts = goalArtifacts(goal.goalId, args.artifacts);
  if (relevantArtifacts.some(artifact => artifact.claims.some(claim => claim.questionId === goal.goalId && claim.status === 'CONFLICTING')
    || artifact.goalAssessments?.some(assessment => assessment.goalId === goal.goalId && assessment.contradictions.length > 0))) return false;

  const anchor = assertion.evidenceAnchors[0]!;
  const source = args.evidence.find(item => item.evidenceId === anchor.evidenceId);
  return Boolean(source && !source.stale && source.excerpt === anchor.quote && anchor.quote === assertion.text
    && isResearchEvidenceProviderExportable(source));
}

type ContextAnchor = ResearchGoalContextPacketV1['goalPackets'][number]['anchors'][number];
type ContextAssertion = ResearchGoalContextPacketV1['goalPackets'][number]['analyzedAssertions'][number];
type ContextContradiction = ResearchGoalContextPacketV1['goalPackets'][number]['contradictions'][number];
type ContextUnit = {
  priority: 0 | 1 | 2;
  publisherKey: string;
  score: number;
  anchors: ContextAnchor[];
  assertions: ContextAssertion[];
  contradictions: ContextContradiction[];
};

function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}

function overlapScore(tokens: ReadonlySet<string>, evidence: ResearchEvidenceV1): number {
  const text = `${evidence.title} ${evidence.locator} ${evidence.publishedAtOrVersion ?? ''} ${evidence.excerpt ?? ''}`;
  return tokenizeResearchTerms(text).reduce((score, token) => score + Number(tokens.has(token)), 0);
}

function hasDistinctiveOverlap(
  tokens: ReadonlySet<string>,
  evidence: ResearchEvidenceV1,
  allEvidence: readonly ResearchEvidenceV1[],
): boolean {
  const sourceTokens = tokenizeResearchTerms(`${evidence.title} ${evidence.locator} ${evidence.publishedAtOrVersion ?? ''} ${evidence.excerpt ?? ''}`);
  const matchingTokens = sourceTokens.filter((token) => tokens.has(token));
  if (matchingTokens.length === 0 || allEvidence.length <= 1) return matchingTokens.length > 0;
  return matchingTokens.some((token) => allEvidence.every((source) => source.evidenceId === evidence.evidenceId
    || !tokenizeResearchTerms(`${source.title} ${source.locator} ${source.publishedAtOrVersion ?? ''} ${source.excerpt ?? ''}`).includes(token)));
}

function interleavePublishers(units: ContextUnit[]): ContextUnit[] {
  const priorities = [...new Set(units.map((unit) => unit.priority))].sort();
  const output: ContextUnit[] = [];
  for (const priority of priorities) {
    const buckets = new Map<string, ContextUnit[]>();
    for (const unit of units.filter((item) => item.priority === priority).sort((a, b) => b.score - a.score)) {
      const bucket = buckets.get(unit.publisherKey) ?? [];
      bucket.push(unit);
      buckets.set(unit.publisherKey, bucket);
    }
    while ([...buckets.values()].some((bucket) => bucket.length > 0)) {
      for (const bucket of buckets.values()) {
        const unit = bucket.shift();
        if (unit) output.push(unit);
      }
    }
  }
  return output;
}

function makeGoalUnits(
  goal: ResearchBriefV1['goals'][number],
  artifacts: readonly ResearchStepArtifactV2[],
  evidence: readonly ResearchEvidenceV1[],
  evidenceById: ReadonlyMap<string, ResearchEvidenceV1>,
  missingCriteria: ReadonlySet<string>,
): { units: ContextUnit[]; invalidClaimIds: string[]; conflictingEvidenceIds: Set<string> } {
  const relevantArtifacts = goalArtifacts(goal.goalId, artifacts);
  const queryTokens = new Set(tokenizeResearchTerms(`${goal.question} ${goal.answerCriteria.join(' ')}`));
  const claims = relevantArtifacts.flatMap((artifact) => artifact.claims).filter((claim) => claim.questionId === goal.goalId);
  const validClaims = getValidGoalClaims(goal.goalId, artifacts, evidenceById);
  const validClaimIds = new Set(validClaims.map((claim) => claim.claimId));
  const invalidClaimIds = unique(claims.filter((claim) => (claim.status === 'SUPPORTED' || claim.status === 'CONFLICTING')
    && !validClaimIds.has(claim.claimId)).map((claim) => claim.claimId));
  const conflictGroups = new Map<string, { evidenceIds: string[]; summary: string }>();
  const addConflict = (ids: readonly string[], summary: string) => {
    const validIds = unique(ids.filter((id) => {
      const source = evidenceById.get(id);
      return source && canExportEvidence(source);
    })).sort();
    if (validIds.length < 2) return;
    const key = validIds.join('|');
    const current = conflictGroups.get(key);
    conflictGroups.set(key, {
      evidenceIds: validIds,
      summary: current ? `${current.summary} ${summary}`.trim() : summary,
    });
  };
  for (const claim of validClaims) {
    if (claim.status === 'CONFLICTING' && claim.evidenceIds.length > 1) {
      addConflict(claim.evidenceIds, claim.contradictions.join(' '));
    }
  }
  for (const artifact of relevantArtifacts) {
    for (const assessment of artifact.goalAssessments ?? []) {
      if (assessment.goalId !== goal.goalId) continue;
      for (const contradiction of assessment.contradictions) addConflict(contradiction.evidenceIds, contradiction.summary);
    }
  }

  const units: ContextUnit[] = [];
  const conflictedEvidenceIds = new Set<string>();
  const conflictedClaimIds = new Set<string>();
  for (const group of conflictGroups.values()) {
    group.evidenceIds.forEach((id) => conflictedEvidenceIds.add(id));
    const groupClaims = validClaims.filter((claim) => claim.status === 'CONFLICTING'
      && claim.evidenceIds.every((id) => group.evidenceIds.includes(id)));
    groupClaims.forEach((claim) => conflictedClaimIds.add(claim.claimId));
    const anchors = group.evidenceIds.map((id) => evidenceById.get(id)!).map(toContextAnchor);
    units.push({
      priority: 0,
      publisherKey: anchors.map((anchor) => anchor.publisherKey).sort()[0]!,
      score: anchors.reduce((sum, anchor) => sum + overlapScore(queryTokens, evidenceById.get(anchor.evidenceId)!), 0),
      anchors,
      assertions: groupClaims,
      contradictions: [{ evidenceIds: group.evidenceIds, summary: group.summary || 'Conflicting source anchors require reconciliation.' }],
    });
  }

  const assessmentRefs = new Set<string>();
  const supportedClaimsById = new Map(validClaims.filter((claim) => claim.status === 'SUPPORTED').map((claim) => [claim.claimId, claim]));
  for (const artifact of relevantArtifacts) {
    for (const assessment of artifact.goalAssessments ?? []) {
      if (assessment.goalId !== goal.goalId) continue;
      assessment.anchors.forEach((anchor) => assessmentRefs.add(anchor.evidenceId));
      assessment.criteria.forEach((criterion) => criterion.evidenceIds.forEach((id) => assessmentRefs.add(id)));
    }
  }
  const unitsClaimedEvidence = new Set(conflictedEvidenceIds);
  for (const assessment of relevantArtifacts.flatMap((artifact) => artifact.goalAssessments ?? [])) {
    if (assessment.goalId !== goal.goalId) continue;
    for (const criterion of assessment.criteria) {
      if (!missingCriteria.has(criterion.criterionId)) {
        for (const id of criterion.evidenceIds) unitsClaimedEvidence.add(id);
      }
    }
  }
  for (const claim of validClaims) {
    if (claim.status !== 'SUPPORTED' || conflictedClaimIds.has(claim.claimId)) continue;
    if (claim.evidenceIds.some((id) => conflictedEvidenceIds.has(id))) continue;
    const anchors = unique(claim.evidenceIds).map((id) => evidenceById.get(id)!).map(toContextAnchor);
    units.push({
      priority: 1,
      publisherKey: anchors[0]?.publisherKey ?? '',
      score: anchors.reduce((sum, anchor) => sum + overlapScore(queryTokens, evidenceById.get(anchor.evidenceId)!), 0),
      anchors,
      assertions: [claim],
      contradictions: [],
    });
    claim.evidenceIds.forEach((id) => unitsClaimedEvidence.add(id));
  }

  const candidates = evidence.filter((source) => canExportEvidence(source)
    && (assessmentRefs.has(source.evidenceId) || hasDistinctiveOverlap(queryTokens, source, evidence)));
  for (const source of candidates) {
    if (unitsClaimedEvidence.has(source.evidenceId)) continue;
    const anchor = toContextAnchor(source);
    units.push({
      priority: 2,
      publisherKey: source.publisherKey,
      score: overlapScore(queryTokens, source),
      anchors: [anchor],
      assertions: [],
      contradictions: [],
    });
  }

  return { units: interleavePublishers(units), invalidClaimIds, conflictingEvidenceIds: conflictedEvidenceIds };
}

function toContextAnchor(evidence: ResearchEvidenceV1): ContextAnchor {
  return {
    evidenceId: evidence.evidenceId,
    sourceKind: evidence.sourceKind,
    publisherKey: evidence.publisherKey,
    title: evidence.title,
    locator: evidence.locator,
    ...(evidence.publishedAtOrVersion ? { publishedAtOrVersion: evidence.publishedAtOrVersion } : {}),
    // The reader already selects relevant text; retain its exact bytes for provenance checks.
    excerpt: evidence.excerpt!.slice(0, MAX_CONTEXT_EXCERPT_CHARS),
  };
}

function contextTokens(packet: Pick<ResearchGoalContextPacketV1, 'brief' | 'goalPackets' | 'omissions'>): number {
  return tokenizer.encode(canonicalJson(packet)).length;
}

export function selectResearchContextForGoals(args: {
  brief: ResearchBriefV1;
  coverage: readonly ResearchGoalCoverageV1[];
  artifacts: readonly ResearchStepArtifactV2[];
  evidence: readonly ResearchEvidenceV1[];
  maxInputTokens: number;
}): ResearchGoalContextPacketV1 {
  if (!Number.isSafeInteger(args.maxInputTokens) || args.maxInputTokens < 1) {
    throw new RangeError('maxInputTokens must be a positive integer');
  }
  const maxInputTokens = Math.min(args.maxInputTokens, RESEARCH_QUALITY_BOUNDS_V1.maxPackedInputTokens);
  const evidenceById = new Map(args.evidence.map((source) => [source.evidenceId, source]));
  const coverageByGoal = new Map(args.coverage.map((item) => [item.goalId, item]));
  const unitsByGoal = new Map<string, ContextUnit[]>();
  const omissionsByGoal = new Map<string, { evidenceIds: Set<string>; claimIds: Set<string> }>();
  const invalidClaimsByGoal = new Map<string, string[]>();
  const invalidEvidenceByGoal = new Map<string, string[]>();
  const goalPackets: ResearchGoalContextPacketV1['goalPackets'] = args.brief.goals.map((goal) => {
    const coverage = coverageByGoal.get(goal.goalId);
    const missingCriteria = new Set(coverage?.missingCriteria ?? goal.answerCriteria.map((_, index) => criterionId(goal.goalId, index)));
    const built = makeGoalUnits(goal, args.artifacts, args.evidence, evidenceById, missingCriteria);
    unitsByGoal.set(goal.goalId, built.units);
    invalidClaimsByGoal.set(goal.goalId, built.invalidClaimIds);
    omissionsByGoal.set(goal.goalId, { evidenceIds: new Set(), claimIds: new Set() });
    const referencedEvidenceIds = goalArtifacts(goal.goalId, args.artifacts).flatMap((artifact) => [
      ...artifact.claims.filter((claim) => claim.questionId === goal.goalId).flatMap((claim) => claim.evidenceIds),
      ...(artifact.goalAssessments ?? []).filter((assessment) => assessment.goalId === goal.goalId).flatMap((assessment) => [
        ...assessment.criteria.flatMap((criterion) => criterion.evidenceIds),
        ...assessment.anchors.map((anchor) => anchor.evidenceId),
        ...assessment.contradictions.flatMap((item) => item.evidenceIds),
      ]),
    ]);
    invalidEvidenceByGoal.set(goal.goalId, unique(referencedEvidenceIds.filter((id) => {
      const source = evidenceById.get(id);
      return !source || !canExportEvidence(source);
    })).slice(0, RESEARCH_QUALITY_BOUNDS_V1.maxSources));
    const assessments = goalArtifacts(goal.goalId, args.artifacts).flatMap((artifact) => artifact.goalAssessments ?? [])
      .filter((assessment) => assessment.goalId === goal.goalId);
    const recommendationSeeds = new Map<string, ResearchGoalContextPacketV1['goalPackets'][number]['recommendationSeeds'][number]>();
    for (const seed of goalArtifacts(goal.goalId, args.artifacts).flatMap((artifact) => artifact.recommendationSeeds ?? [])) {
      if (seed.goalId === goal.goalId && !recommendationSeeds.has(seed.statement) && recommendationSeeds.size < 12) {
        recommendationSeeds.set(seed.statement, seed);
      }
    }
    return {
      goalId: goal.goalId,
      question: goal.question,
      priority: goal.priority,
      criteria: goal.answerCriteria.map((criterion, index) => {
        const id = criterionId(goal.goalId, index);
        const criterionEvidenceIds = assessments.flatMap((assessment) => assessment.criteria)
          .filter((assessment) => assessment.criterionId === id).flatMap((assessment) => assessment.evidenceIds);
        const conflicted = criterionEvidenceIds.some((evidenceId) => built.conflictingEvidenceIds.has(evidenceId));
        return {
          criterionId: id,
          criterion,
          evidenceState: conflicted ? 'CONFLICTING' : missingCriteria.has(id) ? 'MISSING' : 'SUPPORTED',
        };
      }),
      anchors: [],
      analyzedAssertions: [],
      recommendationSeeds: [...recommendationSeeds.values()],
      contradictions: [],
    };
  });

  const packetOmissions = () => {
    const output: ResearchGoalContextPacketV1['omissions'] = [];
    for (const goal of args.brief.goals) {
      const invalidClaimIds = invalidClaimsByGoal.get(goal.goalId) ?? [];
      const invalidEvidenceIds = invalidEvidenceByGoal.get(goal.goalId) ?? [];
      if (invalidClaimIds.length || invalidEvidenceIds.length) output.push({
        goalId: goal.goalId,
        evidenceIds: invalidEvidenceIds,
        claimIds: invalidClaimIds.slice(0, 16),
        reason: 'INVALID_REFERENCE',
      });
      const dropped = omissionsByGoal.get(goal.goalId)!;
      if (dropped.evidenceIds.size || dropped.claimIds.size) output.push({
        goalId: goal.goalId,
        evidenceIds: [...dropped.evidenceIds].slice(0, RESEARCH_QUALITY_BOUNDS_V1.maxSources),
        claimIds: [...dropped.claimIds].slice(0, 16),
        reason: 'TOKEN_BUDGET',
      });
      const goalPacket = goalPackets.find((item) => item.goalId === goal.goalId)!;
      if (goalPacket.anchors.length === 0 && !invalidClaimIds.length && !invalidEvidenceIds.length
        && !dropped.evidenceIds.size && !dropped.claimIds.size) {
        output.push({ goalId: goal.goalId, evidenceIds: [], claimIds: [], reason: 'NO_RELEVANT_EVIDENCE' });
      }
    }
    return output;
  };

  for (const goal of args.brief.goals) {
    const units = unitsByGoal.get(goal.goalId) ?? [];
    const candidateIds = { evidenceIds: new Set<string>(), claimIds: new Set<string>() };
    for (const unit of units) {
      unit.anchors.forEach((anchor) => candidateIds.evidenceIds.add(anchor.evidenceId));
      unit.assertions.forEach((claim) => candidateIds.claimIds.add(claim.claimId));
    }
    omissionsByGoal.get(goal.goalId)!.evidenceIds = new Set(candidateIds.evidenceIds);
    omissionsByGoal.get(goal.goalId)!.claimIds = new Set(candidateIds.claimIds);
  }

  let omissions = packetOmissions();
  let estimatedInputTokens = contextTokens({ brief: args.brief, goalPackets, omissions });
  if (estimatedInputTokens > maxInputTokens) {
    throw new RangeError('maxInputTokens is too small for the required brief, goal criteria, and explicit omissions');
  }

  const selectedEvidenceIds = new Set<string>();
  const goalOrder = [...args.brief.goals].sort((a, b) => Number(b.priority === 'CORE') - Number(a.priority === 'CORE'));
  const maxRounds = Math.max(0, ...[...unitsByGoal.values()].map((units) => units.length));
  for (let round = 0; round < maxRounds; round++) {
    for (const goal of goalOrder) {
      const unit = unitsByGoal.get(goal.goalId)?.[round];
      if (!unit) continue;
      const goalPacket = goalPackets.find((item) => item.goalId === goal.goalId)!;
      const newAnchors = unit.anchors.filter((anchor) => !goalPacket.anchors.some((item) => item.evidenceId === anchor.evidenceId));
      const newAssertions = unit.assertions.filter((claim) => !goalPacket.analyzedAssertions.some((item) => item.claimId === claim.claimId));
      const totalAnchors = goalPackets.reduce((count, item) => count + item.anchors.length, 0);
      if (selectedEvidenceIds.size + newAnchors.filter((anchor) => !selectedEvidenceIds.has(anchor.evidenceId)).length > RESEARCH_QUALITY_BOUNDS_V1.maxSources
        || totalAnchors + newAnchors.length > RESEARCH_QUALITY_BOUNDS_V1.maxSources
        || goalPacket.analyzedAssertions.length + newAssertions.length > MAX_CONTEXT_ASSERTIONS_PER_GOAL) continue;

      goalPacket.anchors.push(...newAnchors);
      goalPacket.analyzedAssertions.push(...newAssertions);
      for (const contradiction of unit.contradictions) {
        if (!goalPacket.contradictions.some((item) => item.evidenceIds.join('|') === contradiction.evidenceIds.join('|'))) {
          goalPacket.contradictions.push(contradiction);
        }
      }
      const dropped = omissionsByGoal.get(goal.goalId)!;
      unit.anchors.forEach((anchor) => dropped.evidenceIds.delete(anchor.evidenceId));
      unit.assertions.forEach((claim) => dropped.claimIds.delete(claim.claimId));
      omissions = packetOmissions();
      const nextTokens = contextTokens({ brief: args.brief, goalPackets, omissions });
      if (nextTokens > maxInputTokens) {
        goalPacket.anchors.splice(goalPacket.anchors.length - newAnchors.length, newAnchors.length);
        goalPacket.analyzedAssertions.splice(goalPacket.analyzedAssertions.length - newAssertions.length, newAssertions.length);
        for (const contradiction of unit.contradictions) {
          goalPacket.contradictions = goalPacket.contradictions.filter((item) => item.evidenceIds.join('|') !== contradiction.evidenceIds.join('|'));
        }
        unit.anchors.forEach((anchor) => dropped.evidenceIds.add(anchor.evidenceId));
        unit.assertions.forEach((claim) => dropped.claimIds.add(claim.claimId));
        omissions = packetOmissions();
        continue;
      }
      for (const anchor of newAnchors) selectedEvidenceIds.add(anchor.evidenceId);
      estimatedInputTokens = nextTokens;
    }
  }

  omissions = packetOmissions();
  const canonicalPacket = JSON.parse(canonicalJson({ brief: args.brief, goalPackets, omissions })) as
    Pick<ResearchGoalContextPacketV1, 'brief' | 'goalPackets' | 'omissions'>;
  estimatedInputTokens = contextTokens(canonicalPacket);
  return JSON.parse(canonicalJson({ ...canonicalPacket, estimatedInputTokens })) as ResearchGoalContextPacketV1;
}
