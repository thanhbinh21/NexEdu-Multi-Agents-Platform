import { getEncoding, type Tiktoken } from 'js-tiktoken';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  AGENT_COLLABORATION_BOUNDS,
  researchArtifactRefV1Schema,
  researchContextPacketV1Schema,
  researchKnowledgePacketV1Schema,
  researchResultV1Schema,
  type DelegationDecisionV1,
  type ResearchArtifactRefV1,
  type ResearchContextConstraintV1,
  type ResearchContextOmissionV1,
  type ResearchContextPacketV1,
  type ResearchEvidenceV1,
  type ResearchKnowledgePacketV1,
  type ResearchKnowledgeSourceV1,
  type ResearchResultV1,
  type ResearchSelectedContextRefV1,
  type ResearchSelectionV1,
  type ResearchTextExcerptV1,
  type TrustedDelegationOrigin,
} from '@lms/types';
import { AgentRuntimeError } from '../agent-core/agent-runtime.error.js';

let cachedEncoder: Tiktoken | null = null;
function countTokens(text: string): number {
  try {
    cachedEncoder ??= getEncoding('cl100k_base');
    return cachedEncoder.encode(text).length;
  } catch {
    return Math.ceil(Buffer.byteLength(text, 'utf8') / 3.5);
  }
}

export type ObservedResearchContextCandidate = {
  id: string;
  type: 'PUBLIC_ROADMAP' | 'SKILL_ROADMAP' | 'ITEM' | 'MY_ROADMAP' | 'USER_CLARIFICATION' | 'LESSON' | 'PRIVATE_NOTE';
  title: string;
  revisionOrFingerprint: number | string;
  fetchedAt: string;
  rightsRef: string;
  exportClass: 'PUBLIC_CATALOG' | 'OWNER_SCOPED_EXPORTABLE' | 'USER_INPUT' | 'LOCAL_ONLY' | 'RESTRICTED';
  sourceLocator: string;
  excerpt: string;
  actorAuthorized: boolean;
};

export type BuildResearchContextOptions = {
  observedCandidates: readonly ObservedResearchContextCandidate[];
  constraints?: readonly ResearchContextConstraintV1[];
  seedUrls?: readonly string[];
  exportBinding: {
    purpose: 'research-text';
    profileVersion: string;
    termsVersion: string;
    sourcePolicyVersion: string;
    allowedSourceKinds: Array<'EXTERNAL' | 'NEXEDU_PUBLIC'>;
  };
  historyOmitted?: boolean;
};

function safeSliceUtf16(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  let end = maxChars;
  // Avoid splitting a UTF-16 surrogate pair
  if (end > 0) {
    const code = text.charCodeAt(end - 1);
    if (code >= 0xd800 && code <= 0xdbff) end -= 1;
  }
  return text.slice(0, Math.max(0, end)).trimEnd();
}

/**
 * Server-compiled, bounded ResearchContextPacketV1 (§7.2).
 * Enforces observed-ref allowlist, actor ∩ export-rights ∩ purpose intersection,
 * explicit omissions, and ≤32 KiB UTF-8 / ≤6,000 token bounds.
 */
export function buildResearchContext(
  origin: TrustedDelegationOrigin,
  decision: DelegationDecisionV1,
  options: BuildResearchContextOptions,
): ResearchContextPacketV1 {
  const candidatesById = new Map(options.observedCandidates.map((c) => [c.id, c]));
  const omissions: ResearchContextOmissionV1[] = [];
  if (options.historyOmitted !== false) {
    omissions.push({
      category: 'HISTORY',
      reason: 'Không gửi toàn bộ lịch sử hội thoại hoặc dữ liệu ngoài phạm vi câu hỏi.',
    });
  }

  const selectedContext: ResearchSelectedContextRefV1[] = [];
  for (const refId of decision.contextRefIds) {
    const candidate = candidatesById.get(refId);
    if (!candidate) {
      // Forged or unobserved reference — fail closed per §7.2 / §13.2.
      throw new AgentRuntimeError('FORBIDDEN', 403);
    }
    if (!candidate.actorAuthorized) {
      omissions.push({
        category: 'EXPORT_DENIED',
        reason: 'Bỏ qua ngữ cảnh vì tài khoản không còn quyền truy cập.',
      });
      continue;
    }
    if (candidate.type === 'LESSON') {
      omissions.push({
        category: 'LESSON_ATTACHMENT',
        reason: 'Không xuất nội dung bài học hoặc tệp đính kèm riêng tư sang Research Advisor.',
      });
      continue;
    }
    if (
      candidate.type === 'PRIVATE_NOTE' ||
      candidate.exportClass === 'LOCAL_ONLY' ||
      candidate.exportClass === 'RESTRICTED'
    ) {
      omissions.push({
        category: 'PRIVATE_CONTEXT',
        reason: 'Đã loại bỏ dữ liệu nội bộ/riêng tư không đủ quyền xuất sang dịch vụ bên ngoài.',
      });
      continue;
    }
    selectedContext.push({
      id: candidate.id,
      type: candidate.type,
      title: safeSliceUtf16(candidate.title, 200),
      revisionOrFingerprint: candidate.revisionOrFingerprint,
      fetchedAt: candidate.fetchedAt,
      rightsRef: candidate.rightsRef,
      exportClass: candidate.exportClass,
      sourceLocator: safeSliceUtf16(candidate.sourceLocator, 240),
      excerpt: safeSliceUtf16(candidate.excerpt, 2_000),
    });
  }

  const constraints = [...(options.constraints ?? [])].slice(0, 12);
  const baseExportBinding = {
    purpose: 'research-text' as const,
    profileVersion: options.exportBinding.profileVersion,
    termsVersion: options.exportBinding.termsVersion,
    sourcePolicyVersion: options.exportBinding.sourcePolicyVersion,
    allowedSourceKinds: options.exportBinding.allowedSourceKinds,
  };

  // Preserve priority order: goal -> constraints -> selected refs -> omissions.
  // Progressively trim excerpts or drop lowest-priority refs if over 32 KiB / 6,000 tokens.
  const retainedContext = selectedContext.slice(0, AGENT_COLLABORATION_BOUNDS.maxContextRefs);
  let truncatedAny = false;

  const assemble = () => {
    const consentHash = serviceBodyHash({
      purpose: baseExportBinding.purpose,
      profileVersion: baseExportBinding.profileVersion,
      termsVersion: baseExportBinding.termsVersion,
      sourcePolicyVersion: baseExportBinding.sourcePolicyVersion,
      goal: decision.goal,
      selectedRefIds: retainedContext.map((r) => `${r.id}:${r.revisionOrFingerprint}`),
      originConversationId: origin.conversationId,
    });
    const payloadWithoutHash = {
      version: 1 as const,
      goal: decision.goal,
      deliverable: decision.deliverable,
      language: decision.language,
      focusQuestions: decision.focusQuestions,
      ...(options.seedUrls?.length ? { seedUrls: options.seedUrls } : {}),
      constraints,
      selectedContext: retainedContext,
      omissions: omissions.slice(0, 16),
      exportBinding: { ...baseExportBinding, consentHash },
    };
    const serialized = JSON.stringify(payloadWithoutHash);
    const estimatedTokens = countTokens(serialized);
    const packetHash = serviceBodyHash(payloadWithoutHash);
    const full = { ...payloadWithoutHash, packetHash, estimatedTokens };
    return {
      packet: full,
      bytes: Buffer.byteLength(JSON.stringify(full), 'utf8'),
      tokens: estimatedTokens,
    };
  };

  let built = assemble();
  while (
    (built.bytes > AGENT_COLLABORATION_BOUNDS.maxContextPacketBytes ||
      built.tokens > AGENT_COLLABORATION_BOUNDS.maxContextPacketTokens) &&
    retainedContext.length > 0
  ) {
    const longestIndex = retainedContext.reduce(
      (bestIdx, item, idx, arr) => (item.excerpt.length > arr[bestIdx]!.excerpt.length ? idx : bestIdx),
      0,
    );
    const target = retainedContext[longestIndex]!;
    if (target.excerpt.length > 240) {
      retainedContext[longestIndex] = {
        ...target,
        excerpt: safeSliceUtf16(target.excerpt, Math.floor(target.excerpt.length / 2)),
      };
      truncatedAny = true;
    } else {
      retainedContext.pop();
      truncatedAny = true;
    }
    if (truncatedAny && !omissions.some((o) => o.category === 'TRUNCATED_EXCERPT')) {
      omissions.push({
        category: 'TRUNCATED_EXCERPT',
        reason: 'Một phần trích đoạn ngữ cảnh đã được rút gọn để bảo đảm giới hạn dung lượng.',
      });
    }
    built = assemble();
  }

  return researchContextPacketV1Schema.parse(built.packet);
}

export type AuthorizedResearchArtifact = {
  ref: ResearchArtifactRefV1;
  result: ResearchResultV1;
  evidence: ResearchEvidenceV1[];
  qualityContentVersion: 1 | null;
};

/** Extracts known 1-based citation numbers [n] outside fenced/inline code blocks. */
export function extractValidCitationNumbers(text: string, maxSourceNumber: number): number[] {
  const withoutCode = text
    .replace(/```[\s\S]*?```/gu, '')
    .replace(/`[^`]*`/gu, '');
  const found = new Set<number>();
  const regex = /\[(\d{1,2})\](?!\()/gu;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(withoutCode)) !== null) {
    const num = Number(match[1]);
    if (Number.isSafeInteger(num) && num >= 1 && num <= maxSourceNumber) {
      found.add(num);
    }
  }
  return [...found].sort((a, b) => a - b);
}

/** Finds non-code exact UTF-16 paragraph/sentence spans without splitting surrogate pairs or [n] tokens. */
function selectTextReportExcerpts(
  reportText: string,
  maxSourceNumber: number,
  maxExcerpts: number,
  maxExcerptChars: number,
): { excerpts: ResearchTextExcerptV1[]; omittedContent: boolean } {
  const excerpts: ResearchTextExcerptV1[] = [];
  const seenTexts = new Set<string>();
  let omittedContent = false;

  // Walk paragraphs with exact UTF-16 offsets, skipping fenced code blocks and bare headings
  const len = reportText.length;
  let pos = 0;
  let inCodeFence = false;
  let blockStart = 0;
  const spans: Array<{ start: number; end: number }> = [];

  while (pos <= len) {
    const nl = reportText.indexOf('\n', pos);
    const lineEnd = nl === -1 ? len : nl;
    const line = reportText.slice(pos, lineEnd);
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      if (!inCodeFence && pos > blockStart) {
        spans.push({ start: blockStart, end: pos });
      }
      inCodeFence = !inCodeFence;
      blockStart = nl === -1 ? len : nl + 1;
    } else if (!inCodeFence && trimmed.length === 0) {
      if (pos > blockStart) {
        spans.push({ start: blockStart, end: pos });
      }
      blockStart = nl === -1 ? len : nl + 1;
    }

    if (nl === -1) {
      if (!inCodeFence && len > blockStart) {
        spans.push({ start: blockStart, end: len });
      }
      break;
    }
    pos = nl + 1;
  }

  for (const rawSpan of spans) {
    // Trim leading/trailing whitespace while preserving exact UTF-16 offsets into reportText
    let start = rawSpan.start;
    let end = rawSpan.end;
    while (start < end && /\s/u.test(reportText[start]!)) start += 1;
    while (end > start && /\s/u.test(reportText[end - 1]!)) end -= 1;
    if (start >= end) continue;

    const slice = reportText.slice(start, end);
    // Skip pure markdown headings or horizontal rules or code blocks
    if (/^#{1,6}\s/u.test(slice) || /^[-*_]{3,}$/u.test(slice) || slice.includes('```')) {
      continue;
    }
    if (seenTexts.has(slice)) continue;

    if (excerpts.length >= maxExcerpts) {
      omittedContent = true;
      break;
    }

    if (slice.length <= maxExcerptChars) {
      // Exact match guaranteed: reportText.slice(start, end) === slice
      seenTexts.add(slice);
      excerpts.push({
        excerptId: `excerpt-${excerpts.length + 1}`,
        startUtf16: start,
        endUtf16: end,
        text: slice,
        citationNumbers: extractValidCitationNumbers(slice, maxSourceNumber),
      });
    } else {
      // Try first complete sentence boundary within maxExcerptChars
      const candidateWindow = slice.slice(0, maxExcerptChars);
      let cut = -1;
      for (let i = candidateWindow.length - 1; i >= 80; i--) {
        const ch = candidateWindow[i]!;
        if ((ch === '.' || ch === '!' || ch === '?') && (i + 1 === candidateWindow.length || /\s/u.test(candidateWindow[i + 1]!))) {
          cut = i + 1;
          break;
        }
      }
      if (cut > 0) {
        // Ensure we did not split a citation token [12]
        const beforeCut = candidateWindow.slice(0, cut);
        const openBracket = beforeCut.lastIndexOf('[');
        const closeBracket = beforeCut.lastIndexOf(']');
        if (openBracket > closeBracket) {
          omittedContent = true;
          continue;
        }
        const subEnd = start + cut;
        const subText = reportText.slice(start, subEnd);
        if (!seenTexts.has(subText) && subText.trim().length > 0) {
          seenTexts.add(subText);
          excerpts.push({
            excerptId: `excerpt-${excerpts.length + 1}`,
            startUtf16: start,
            endUtf16: subEnd,
            text: subText,
            citationNumbers: extractValidCitationNumbers(subText, maxSourceNumber),
          });
          omittedContent = true;
        }
      } else {
        omittedContent = true;
      }
    }
  }

  return { excerpts, omittedContent };
}

function selectCompleteSummaryText(summary: string, reportText: string | undefined, maxChars: number): string {
  const cleaned = summary.trim();
  const hasCutCitation = /\[\d*$/u.test(cleaned);
  if (!hasCutCitation && cleaned.length <= maxChars) return cleaned;

  const source = hasCutCitation && reportText ? reportText.trim() : cleaned;
  if (source.length <= maxChars && !/\[\d*$/u.test(source)) return source;

  const window = safeSliceUtf16(source, maxChars);
  // Prefer paragraph or sentence boundary without cutting [n]
  const lastPara = window.lastIndexOf('\n\n');
  if (lastPara >= 120 && !/\[\d*$/u.test(window.slice(0, lastPara))) {
    return window.slice(0, lastPara).trimEnd();
  }
  for (let i = window.length - 1; i >= 100; i--) {
    const ch = window[i]!;
    if ((ch === '.' || ch === '!' || ch === '?') && (i + 1 === window.length || /\s/u.test(window[i + 1]!))) {
      const candidate = window.slice(0, i + 1).trimEnd();
      if (!/\[\d*$/u.test(candidate)) return candidate;
    }
  }
  return window.replace(/\s*\[\d*$/u, '').trimEnd() || cleaned.slice(0, Math.min(cleaned.length, maxChars));
}

/**
 * Deterministic representation-aware knowledge projection for UC1 completion (§7.3).
 * Never calls a model, never alters accepted reportText, never renumbers sources,
 * and never opens UC3 inference context.
 */
export function projectResearchKnowledge(
  authorized: AuthorizedResearchArtifact,
  selection: ResearchSelectionV1,
): ResearchKnowledgePacketV1 {
  if (selection.purpose !== 'UC1_COMPLETION') {
    throw new AgentRuntimeError('FORBIDDEN', 403);
  }
  const parsedRef = researchArtifactRefV1Schema.safeParse(authorized.ref);
  const parsedResult = researchResultV1Schema.safeParse(authorized.result);
  if (!parsedRef.success || !parsedResult.success) {
    throw new AgentRuntimeError('INTEGRITY_FAILURE', 500);
  }
  const ref = parsedRef.data;
  const result = parsedResult.data;

  // Verify resultHash matches actual stored result
  if (serviceBodyHash(result) !== ref.resultHash) {
    throw new AgentRuntimeError('INTEGRITY_FAILURE', 500);
  }

  // Hydrate evidence metadata by evidenceId (keep null hash when historical evidence missing)
  const evidenceById = new Map(authorized.evidence.map((ev) => [ev.evidenceId, ev]));
  const buildSourceEntry = (index0: number): ResearchKnowledgeSourceV1 => {
    const src = result.sources[index0]!;
    const ev = evidenceById.get(src.evidenceId);
    return {
      number: index0 + 1,
      source: src,
      contentHash: ev?.contentHash ?? null,
      rightsExpiry: ev?.rightsExpiry ?? null,
      stale: ev?.stale ?? false,
    };
  };

  const provenanceMode = result.reportMeta?.provenanceMode ?? null;
  const limitations = result.limitations.slice(0, 8);
  const asOf = result.asOf;

  // 1. TEXT_REPORT priority (current A2 text-first contract)
  if (ref.representation.kind === 'TEXT_REPORT') {
    if (!result.reportText || serviceBodyHash(result.reportText) !== ref.representation.reportTextHash) {
      throw new AgentRuntimeError('INTEGRITY_FAILURE', 500);
    }
    const maxSourceNum = result.sources.length;
    const summaryText = selectCompleteSummaryText(
      result.summary,
      result.reportText,
      AGENT_COLLABORATION_BOUNDS.maxSummaryChars,
    );
    const { excerpts: initialExcerpts, omittedContent: initialOmitted } = selectTextReportExcerpts(
      result.reportText,
      maxSourceNum,
      AGENT_COLLABORATION_BOUNDS.maxExcerpts,
      AGENT_COLLABORATION_BOUNDS.maxExcerptChars,
    );

    // Verify exact UTF-16 slice invariant for every selected excerpt
    for (const ex of initialExcerpts) {
      if (result.reportText.slice(ex.startUtf16, ex.endUtf16) !== ex.text) {
        throw new AgentRuntimeError('INTEGRITY_FAILURE', 500);
      }
    }

    const retainedExcerpts = [...initialExcerpts];
    let omittedContent = initialOmitted;

    const buildPacket = () => {
      const referencedNums = new Set<number>([
        ...extractValidCitationNumbers(summaryText, maxSourceNum),
        ...retainedExcerpts.flatMap((ex) => ex.citationNumbers),
      ]);
      // Keep original 1-based ascending citation numbers; never renumber
      const sources: ResearchKnowledgeSourceV1[] = [];
      for (let i = 0; i < result.sources.length; i++) {
        if (referencedNums.has(i + 1)) {
          sources.push(buildSourceEntry(i));
        }
      }
      return {
        version: 1 as const,
        purpose: 'UC1_COMPLETION' as const,
        artifact: ref,
        content: {
          kind: 'TEXT_REPORT' as const,
          summaryText,
          excerpts: retainedExcerpts,
          omittedContent,
        },
        sources,
        provenanceMode,
        limitations,
        asOf,
      };
    };

    let packet = buildPacket();
    while (
      (Buffer.byteLength(JSON.stringify(packet), 'utf8') > AGENT_COLLABORATION_BOUNDS.maxKnowledgePacketBytes ||
        countTokens(JSON.stringify(packet)) > AGENT_COLLABORATION_BOUNDS.maxKnowledgePacketTokens) &&
      retainedExcerpts.length > 0
    ) {
      retainedExcerpts.pop();
      omittedContent = true;
      packet = buildPacket();
    }

    return researchKnowledgePacketV1Schema.parse(packet);
  }

  // 2. Historical CANONICAL_DOCUMENT compatibility branch
  if (ref.representation.kind === 'CANONICAL_DOCUMENT') {
    if (!result.reportDocument || authorized.qualityContentVersion === 1) {
      throw new AgentRuntimeError('INTEGRITY_FAILURE', 500);
    }
    const allAssertions = result.reportDocument.assertions;
    const assertionMap = new Map(allAssertions.map((a) => [a.assertionId, a]));
    const selectedIds = new Set<string>();
    const omittedAssertionIds: string[] = [];

    // Transitive dependency group closure for each assertion up to 12 assertions
    const collectGroup = (id: string, acc: Set<string>) => {
      if (acc.has(id)) return;
      const item = assertionMap.get(id);
      if (!item) return;
      acc.add(id);
      if (item.kind === 'INFORMED_RECOMMENDATION') {
        for (const dep of item.basisAssertionIds) collectGroup(dep, acc);
        for (const dep of item.assumptionIds) collectGroup(dep, acc);
      }
    };

    for (const assertion of allAssertions) {
      if (selectedIds.has(assertion.assertionId)) continue;
      const group = new Set<string>();
      collectGroup(assertion.assertionId, group);
      const mergedSize = new Set([...selectedIds, ...group]).size;
      if (mergedSize <= AGENT_COLLABORATION_BOUNDS.maxCanonicalAssertionsInPacket) {
        for (const id of group) selectedIds.add(id);
      } else {
        omittedAssertionIds.push(assertion.assertionId);
      }
    }

    const assertions = allAssertions.filter((a) => selectedIds.has(a.assertionId));
    const referencedEvidenceIds = new Set(
      assertions.flatMap((a) => (a.kind === 'VERIFIED_FACT' ? a.evidenceAnchors.map((anc) => anc.evidenceId) : [])),
    );
    const sources: ResearchKnowledgeSourceV1[] = [];
    for (let i = 0; i < result.sources.length; i++) {
      if (referencedEvidenceIds.has(result.sources[i]!.evidenceId)) {
        sources.push(buildSourceEntry(i));
      }
    }

    return researchKnowledgePacketV1Schema.parse({
      version: 1,
      purpose: 'UC1_COMPLETION',
      artifact: ref,
      content: {
        kind: 'REPORT_DOCUMENT',
        assertions,
        omittedAssertionIds,
      },
      sources,
      provenanceMode,
      limitations,
      asOf,
    });
  }

  // 3. LEGACY_RESULT compatibility branch (findings / partial without reportText/reportDocument)
  const retainedFindings = [...result.findings];
  const omittedFindingIds: string[] = [];
  const buildLegacy = () => {
    const referencedEvidenceIds = new Set(retainedFindings.flatMap((f) => f.evidenceIds));
    const sources: ResearchKnowledgeSourceV1[] = [];
    for (let i = 0; i < result.sources.length; i++) {
      if (referencedEvidenceIds.size === 0 || referencedEvidenceIds.has(result.sources[i]!.evidenceId)) {
        sources.push(buildSourceEntry(i));
      }
    }
    return {
      version: 1 as const,
      purpose: 'UC1_COMPLETION' as const,
      artifact: ref,
      content: {
        kind: 'LEGACY' as const,
        findings: retainedFindings,
        omittedFindingIds,
      },
      sources,
      provenanceMode,
      limitations,
      asOf,
    };
  };

  let legacyPacket = buildLegacy();
  while (
    Buffer.byteLength(JSON.stringify(legacyPacket), 'utf8') > AGENT_COLLABORATION_BOUNDS.maxKnowledgePacketBytes &&
    retainedFindings.length > 0
  ) {
    const popped = retainedFindings.pop()!;
    omittedFindingIds.push(popped.findingId);
    legacyPacket = buildLegacy();
  }

  return researchKnowledgePacketV1Schema.parse(legacyPacket);
}

/** Deterministic representation dispatch per §7.3. */
export function buildResearchArtifactRef(params: {
  taskId: string;
  workflowEpoch: number;
  result: ResearchResultV1;
  resultHash: string;
  createdAt: Date;
  payloadExpiresAt: Date;
  qualityContentVersion: 1 | null;
}): ResearchArtifactRefV1 {
  const { taskId, workflowEpoch, result, resultHash, createdAt, payloadExpiresAt, qualityContentVersion } = params;

  if (result.reportText && result.reportText.trim().length > 0) {
    return researchArtifactRefV1Schema.parse({
      version: 1,
      taskId,
      workflowEpoch,
      resultHash,
      resultSchema: 'ResearchResultV1',
      createdAt: createdAt.toISOString(),
      payloadExpiresAt: payloadExpiresAt.toISOString(),
      representation: {
        kind: 'TEXT_REPORT',
        ...(qualityContentVersion === 1 ? { contentVersion: 1 as const } : {}),
        reportTextHash: serviceBodyHash(result.reportText),
      },
    });
  }

  if (qualityContentVersion === 1 && result.reportDocument) {
    // Marker 1 + canonical document without reportText contradicts text-first pipeline -> integrity failure
    throw new AgentRuntimeError('INTEGRITY_FAILURE', 500);
  }

  if (result.reportDocument) {
    return researchArtifactRefV1Schema.parse({
      version: 1,
      taskId,
      workflowEpoch,
      resultHash,
      resultSchema: 'ResearchResultV1',
      createdAt: createdAt.toISOString(),
      payloadExpiresAt: payloadExpiresAt.toISOString(),
      representation: { kind: 'CANONICAL_DOCUMENT' },
    });
  }

  return researchArtifactRefV1Schema.parse({
    version: 1,
    taskId,
    workflowEpoch,
    resultHash,
    resultSchema: 'ResearchResultV1',
    createdAt: createdAt.toISOString(),
    payloadExpiresAt: payloadExpiresAt.toISOString(),
    representation: { kind: 'LEGACY_RESULT' },
  });
}
