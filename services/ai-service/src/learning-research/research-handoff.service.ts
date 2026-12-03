import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { serviceBodyHash } from '@lms/nestjs-common';
import { z } from 'zod';
import {
  COMPANION_BOUNDS,
  companionRelatedLearningCardSchema,
  companionTurnPresentationV1Schema,
  researchEvidenceV1Schema,
  researchHandoffV1Schema,
  researchResultV1Schema,
  projectResearchReportEvidenceIds,
  startResearchInputV1Schema,
  type AiBackgroundJobV3,
  type CompanionRelatedLearningCard,
  type ResearchEvidenceV1,
  type ResearchHandoffV1,
  type ResearchResultV1,
} from '@lms/types';
import type { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { buildResearchArtifactRef, projectResearchKnowledge } from './research-context.js';
import { classifyResearchPublicationIntegrity } from './research-finalization-integrity.js';

export type ResearchJoinDisposition = 'JOINED' | 'REJECTED' | 'RETRY_REQUIRED' | 'HOLD_GENERATION';

function hasCanonicalEvidenceCoverage(result: ResearchResultV1): boolean {
  const sourceIds = new Set(result.sources.map((source) => source.evidenceId));
  const referencedIds = new Set([
    ...(result.reportDocument ? projectResearchReportEvidenceIds(result.reportDocument) : []),
    ...result.findings.flatMap((finding) => finding.evidenceIds),
    ...(result.comparisonMatrix?.flatMap((opt) => opt.evidenceIds) ?? []),
    ...(result.blueprint?.stackRecommendations.flatMap((item) => item.evidenceIds) ?? []),
    ...(result.blueprint?.databaseAndDataModel?.evidenceIds ?? []),
    ...(result.blueprint?.skillLinks.flatMap((link) => (link.evidenceId ? [link.evidenceId] : [])) ?? []),
  ]);
  return [...referencedIds].every((evidenceId) => sourceIds.has(evidenceId));
}

function isTransientDbConflict(error: unknown): boolean {
  const code = (error as { code?: unknown })?.code;
  return code === '40001' || code === '40P01' || code === 'P2034';
}

function extractQualityContentVersion(usageJournal: unknown): 1 | null {
  if (!usageJournal || typeof usageJournal !== 'object' || Array.isArray(usageJournal)) return null;
  const journal = usageJournal as Record<string, unknown>;
  const quality = journal.quality;
  if (quality && typeof quality === 'object' && !Array.isArray(quality)) {
    return (quality as Record<string, unknown>).contentVersion === 1 ? 1 : null;
  }
  return null;
}

const LAYER_LABELS: Record<string, { vi: string; en: string }> = {
  FRONTEND: { vi: 'Giao diện (Frontend)', en: 'Frontend' },
  BACKEND: { vi: 'Máy chủ & API (Backend)', en: 'Backend' },
  DATABASE: { vi: 'Cơ sở dữ liệu', en: 'Database' },
  AUTH_SECURITY: { vi: 'Xác thực & Bảo mật', en: 'Auth & Security' },
  API_REALTIME: { vi: 'API & Thời gian thực', en: 'API & Realtime' },
  AI_INTEGRATION: { vi: 'Tích hợp AI', en: 'AI Integration' },
  DEVOPS_HOSTING: { vi: 'Triển khai & Hạ tầng', en: 'DevOps & Hosting' },
  TESTING_MONITORING: { vi: 'Kiểm thử & Giám sát', en: 'Testing & Monitoring' },
};

const SKILL_PRIORITY_LABELS: Record<string, { vi: string; en: string }> = {
  CORE: { vi: 'Cốt lõi', en: 'Core' },
  RECOMMENDED: { vi: 'Nên học', en: 'Recommended' },
  OPTIONAL: { vi: 'Tùy chọn', en: 'Optional' },
};

const CATALOG_STATUS_LABELS: Record<string, { vi: string; en: string }> = {
  SUPPORTED: { vi: 'Có sẵn trên NexEdu', en: 'Available on NexEdu' },
  PREVIEW: { vi: 'Xem trước trên NexEdu', en: 'NexEdu Preview' },
  EXTERNAL_ONLY: { vi: 'Tài liệu tham khảo ngoài', en: 'External reference' },
};

const FINDING_STATUS_LABELS: Record<string, { vi: string; en: string }> = {
  SUPPORTED: { vi: 'Đã xác minh', en: 'Verified' },
  CONFLICTING: { vi: 'Có điểm khác biệt', en: 'Conflicting' },
  INSUFFICIENT: { vi: 'Chưa đủ dữ liệu', en: 'Insufficient data' },
};

/**
 * Deterministic bounded summary formatter (§7.3).
 * Representation priority: TEXT_REPORT (reportText present) -> CANONICAL_DOCUMENT -> LEGACY_RESULT.
 * Preserves whole spans, original 1-based citation numbers, and ≤4,000 chars receipt bound.
 */
export function formatReplySummary(result: ResearchResultV1, language: 'vi' | 'en'): string {
  // 1. Text-first branch (current A2 contentVersion=1 / reportText pipeline)
  if (result.reportText && result.reportText.trim().length > 0) {
    const lines: string[] = [];
    if (result.reportMeta?.methodVersion === 'criterion-evidence-v2') {
      lines.push(
        language === 'vi'
          ? '**Lưu ý kiểm tra cấu trúc (SSRC — chưa xác minh ngữ nghĩa):** Kết quả này chỉ xác minh liên kết trích dẫn và điều kiện metadata, chưa xác minh ngữ nghĩa.'
          : '**Structural verification notice (SSRC — not semantically verified):** Checks quote spans and metadata scope only, not semantic entailment.',
      );
    }
    if (result.reportMeta?.provenanceMode === 'MODEL_ONLY_ADVISORY') {
      lines.push(
        language === 'vi'
          ? 'Tư vấn dựa trên kiến thức mô hình — chưa đối chiếu tài liệu nguồn ngoài.'
          : 'Model knowledge advisory — not verified against external sources.',
      );
    }
    lines.push(result.summary.trim());
    if (result.limitations.length > 0) {
      lines.push('');
      lines.push(language === 'vi' ? '**Giới hạn:**' : '**Limitations:**');
      for (const limit of result.limitations.slice(0, 4)) {
        lines.push(`- ${limit}`);
      }
    }
    const tailLines: string[] = [];
    if (result.sources.length > 0) {
      tailLines.push(language === 'vi' ? '**Nguồn tham khảo:**' : '**Sources:**');
      for (let i = 0; i < Math.min(result.sources.length, 8); i++) {
        const src = result.sources[i]!;
        const num = i + 1;
        tailLines.push(src.url ? `- [${num}] [${src.title}](${src.url})` : `- [${num}] ${src.title}`);
      }
    }
    const body = lines.join('\n').trimEnd();
    const tail = tailLines.join('\n').trim();
    if (!tail) return body.slice(0, 4_000);
    const maxBodyLen = Math.max(0, 4_000 - tail.length - 2);
    if (body.length <= maxBodyLen) {
      return body ? `${body}\n\n${tail}` : tail.slice(0, 4_000);
    }
    const trimmed = body.slice(0, Math.max(0, maxBodyLen - 3)).replace(/\s*\[\d*$/u, '').trimEnd();
    return trimmed ? `${trimmed}...\n\n${tail}` : tail.slice(0, 4_000);
  }

  // 2. Historical CANONICAL_DOCUMENT compatibility branch
  if (result.reportDocument) {
    const document = result.reportDocument;
    const prefix = result.sources.length === 0
      ? language === 'vi'
        ? 'Đề xuất dựa trên kiến thức mô hình, chưa kiểm chứng bằng nguồn ngoài.\n'
        : 'Recommendations based on model knowledge, not externally verified.\n'
      : '';
    const budget = 4_000 - prefix.length - Math.min(document.summary.length, 700) - 100;
    const perSection = Math.max(80, Math.floor(budget / Math.max(1, document.sections.length)));
    const sections = document.sections.map((section) => {
      const ids = new Set(
        section.blocks.flatMap((block) =>
          block.kind === 'PARAGRAPH'
            ? block.assertionIds
            : block.kind === 'LIST'
              ? block.items.flatMap((item) => item.assertionIds)
              : block.rows.flatMap((row) => row.flatMap((cell) => cell.assertionIds)),
        ),
      );
      const assertions = document.assertions.filter((assertion) => ids.has(assertion.assertionId));
      const text = assertions
        .map((assertion) =>
          assertion.kind === 'INFORMED_RECOMMENDATION' ? `${assertion.text} ${assertion.rationale}` : assertion.text,
        )
        .join(' ');
      return `${section.title}: ${text}`.slice(0, perSection);
    });
    return `${prefix}${document.summary.slice(0, 700)}\n\n${sections.join('\n')}`.slice(0, 4_000);
  }

  // 3. Historical LEGACY_RESULT branch
  const lines: string[] = [
    ...(result.reportMeta?.provenanceMode === 'MODEL_ONLY_ADVISORY'
      ? [
          language === 'vi'
            ? 'Tư vấn dựa trên kiến thức mô hình — chưa đối chiếu tài liệu nguồn ngoài.'
            : 'Model knowledge advisory — not verified against external sources.',
        ]
      : []),
    result.summary,
  ];
  if (result.blueprint) {
    const bp = result.blueprint;
    lines.push('');
    lines.push(
      language === 'vi'
        ? `**Kiến trúc đề xuất:** ${bp.architectureOverview.patternName}`
        : `**Recommended Architecture:** ${bp.architectureOverview.patternName}`,
    );
    lines.push(bp.architectureOverview.patternRationale);
    if (bp.stackRecommendations.length > 0) {
      lines.push('');
      lines.push(language === 'vi' ? '**Tech Stack khuyến nghị:**' : '**Recommended Tech Stack:**');
      for (const item of bp.stackRecommendations.slice(0, 6)) {
        const layerLabel = LAYER_LABELS[item.layer]?.[language] ?? item.layer;
        const ver = item.recommendedVersionOrTier ? ` (${item.recommendedVersionOrTier})` : '';
        const alt = item.alternativeChoice
          ? ` · ${language === 'vi' ? 'thay thế' : 'alt'}: ${item.alternativeChoice}`
          : '';
        lines.push(`- **${layerLabel}:** ${item.recommendedChoice}${ver}${alt} — ${item.fitRationale}`);
      }
    }
    if (bp.mvpRoadmap?.milestones.length) {
      lines.push('');
      lines.push(language === 'vi' ? '**Lộ trình MVP:**' : '**MVP Roadmap:**');
      for (const m of bp.mvpRoadmap.milestones.slice(0, 4)) {
        lines.push(`- ${m}`);
      }
    }
    if (bp.skillLinks.length > 0) {
      lines.push('');
      lines.push(language === 'vi' ? '**Kỹ năng cần chuẩn bị:**' : '**Recommended Skills:**');
      for (const sk of bp.skillLinks.slice(0, 5)) {
        const priorityLabel = SKILL_PRIORITY_LABELS[sk.priority]?.[language] ?? sk.priority;
        const catalogLabel = CATALOG_STATUS_LABELS[sk.catalogStatus]?.[language] ?? sk.catalogStatus;
        const ref = sk.roadmapOrItemTitle ? ` → NexEdu: ${sk.roadmapOrItemTitle} (${catalogLabel})` : ` (${catalogLabel})`;
        lines.push(`- [${priorityLabel}] ${sk.skillName}${ref}: ${sk.whyNeeded}`);
      }
    }
  }
  if (result.findings.length > 0) {
    lines.push('');
    lines.push(language === 'vi' ? '**Phát hiện chính:**' : '**Key Findings:**');
    for (const finding of result.findings.slice(0, 6)) {
      const statusLabel = FINDING_STATUS_LABELS[finding.status]?.[language] ?? finding.status;
      lines.push(`- (${statusLabel}) ${finding.claim} _(${finding.scopeOrVersion})_`);
    }
  }
  if (result.conflicts.length > 0) {
    lines.push('');
    lines.push(language === 'vi' ? '**Điểm mâu thuẫn / cần lưu ý:**' : '**Conflicts / Notes:**');
    for (const conflict of result.conflicts.slice(0, 4)) {
      lines.push(`- ${conflict}`);
    }
  }
  if (result.limitations.length > 0) {
    lines.push('');
    lines.push(language === 'vi' ? '**Giới hạn:**' : '**Limitations:**');
    for (const limit of result.limitations.slice(0, 4)) {
      lines.push(`- ${limit}`);
    }
  }
  const tailLines: string[] = [];
  if (result.sources.length > 0) {
    tailLines.push(language === 'vi' ? '**Nguồn đã kiểm chứng:**' : '**Verified Sources:**');
    for (const src of result.sources.slice(0, 8)) {
      const versionNote =
        src.publishedAtOrVersion && !['SUPPORTED', 'PREVIEW'].includes(src.publishedAtOrVersion)
          ? ` (${src.publishedAtOrVersion})`
          : '';
      tailLines.push(src.url ? `- [${src.title}](${src.url})${versionNote}` : `- ${src.title}${versionNote}`);
    }
  }
  if (result.nextCheck) {
    if (tailLines.length > 0) tailLines.push('');
    tailLines.push(language === 'vi' ? `**Đề xuất tiếp theo:** ${result.nextCheck}` : `**Next step:** ${result.nextCheck}`);
  }
  const body = lines.join('\n').trimEnd();
  const tail = tailLines.join('\n').trim();
  if (!tail) {
    return body.length <= 4_000 ? body : `${body.slice(0, 3_997).trimEnd()}...`;
  }
  const maxBodyLen = Math.max(0, 4_000 - tail.length - 2);
  if (body.length <= maxBodyLen) {
    return body ? `${body}\n\n${tail}` : tail.slice(0, 4_000);
  }
  if (maxBodyLen <= 3) {
    return tail.slice(0, 4_000);
  }
  const clippedBody = `${body.slice(0, maxBodyLen - 3).trimEnd()}...`;
  return `${clippedBody}\n\n${tail}`;
}

function buildCatalogRelatedLearning(result: ResearchResultV1): CompanionRelatedLearningCard[] {
  const cards: CompanionRelatedLearningCard[] = [];
  const seenIds = new Set<string>();
  const skillByEvidenceId = new Map(
    (result.blueprint?.skillLinks ?? [])
      .filter((s) => Boolean(s.evidenceId))
      .map((s) => [s.evidenceId!, s]),
  );

  for (const src of result.sources) {
    if (src.publisherKey !== 'nexedu-public-catalog' || !src.entityId || !src.url?.startsWith('/roadmaps/')) continue;
    if (seenIds.has(src.entityId) || cards.length >= COMPANION_BOUNDS.relatedCards) continue;
    const slug = src.url.slice('/roadmaps/'.length);
    const linkedSkill = skillByEvidenceId.get(src.evidenceId);
    const catalogLabel = src.publishedAtOrVersion === 'PREVIEW' ? 'xem trước trên NexEdu' : 'có sẵn trên NexEdu';
    const candidate = companionRelatedLearningCardSchema.safeParse({
      kind: 'ROADMAP',
      roadmapId: src.entityId,
      slug,
      title: src.title,
      href: `/roadmaps/${slug}`,
      reason: linkedSkill?.whyNeeded ?? `Lộ trình công khai (${catalogLabel}) phù hợp mục tiêu dự án.`,
    });
    if (candidate.success) {
      seenIds.add(src.entityId);
      cards.push(candidate.data);
    }
  }
  return cards;
}

@Injectable()
export class ResearchHandoffService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Atomically joins a completed ResearchTask into its parent conversation (T5).
   * - Enforces universal lock order: authority -> conversation -> researchTask.
   * - Supports text-first (reportText) priority + canonical/legacy compatibility branches.
   * - Decouples local delivery from the 30-minute model-dispatch window and boot session (MA-D12).
   * - Supports local-only current-generation delivery rebind without altering original task generation/accounting.
   * - Delegated UC1 tasks persist typed RESEARCH_RESULT presentation (no UC3 inference leak) and
   *   clamp completion payloadExpiresAt to min(deliveryUntil, conversation.payloadExpiresAt, evidence rightsExpiry).
   */
  async joinResearch(job: AiBackgroundJobV3, now = new Date()): Promise<ResearchJoinDisposition> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
        const taskBinding = await tx.researchTask.findUnique({
          where: { id: job.targetId },
          select: { conversationId: true },
        });
        if (!taskBinding) return 'REJECTED';
        if (taskBinding.conversationId) {
          await tx.$queryRaw`SELECT id FROM learning_companion_conversations WHERE id = ${taskBinding.conversationId} FOR UPDATE`;
        }
        await tx.$queryRaw`SELECT id FROM research_tasks WHERE id = ${job.targetId} FOR UPDATE`;
        const [authority, task] = await Promise.all([
          tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { state: true, generation: true } }),
          tx.researchTask.findUnique({ where: { id: job.targetId } }),
        ]);
        if (!task) return 'REJECTED';
        if (task.conversationId !== taskBinding.conversationId) return 'RETRY_REQUIRED';

        const isTerminalSuccess = task.status === 'COMPLETED' || task.status === 'PARTIAL';
        const publicationIntegrity = classifyResearchPublicationIntegrity({
          taskStatus: task.status,
          taskReason: task.reason,
          result: task.result,
          resultHash: task.resultHash,
          journal: task.usageJournal,
        });
        // Local-only delivery generation rebind (§10.3):
        // Job must match current authority.generation. For terminal delegated tasks (or rebind jobs),
        // task.writerGeneration may be from an earlier execution generation and stays immutable.
        if (!authority || authority.generation !== job.writerGeneration) {
          return 'HOLD_GENERATION';
        }
        if (!isTerminalSuccess && task.writerGeneration !== job.writerGeneration) {
          return 'HOLD_GENERATION';
        }
        if (authority.state !== 'ACTIVE') {
          return 'RETRY_REQUIRED';
        }

        if (task.handoffStatus === 'JOINED') {
          const priorHandoff = researchHandoffV1Schema.safeParse(task.handoff);
          const actualResultHash = serviceBodyHash(task.result);
          if (
            publicationIntegrity !== 'INVALID' &&
            priorHandoff.success &&
            priorHandoff.data.childTaskId === task.id &&
            priorHandoff.data.workflowEpoch === job.workflowEpoch &&
            priorHandoff.data.resultHash === task.resultHash &&
            task.resultHash === actualResultHash
          ) {
            return 'JOINED';
          }
          return 'REJECTED';
        }
        if (task.handoffStatus === 'REJECTED') {
          return 'REJECTED';
        }

        // Early/out-of-order JOIN while task is still actively running before T4 commits
        // must NOT permanently reject pending handoff (§10.5 F03).
        const isActiveInFlight = ['QUEUED', 'PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING'].includes(task.status);
        if (isActiveInFlight && task.handoffStatus === 'PENDING') {
          return 'RETRY_REQUIRED';
        }

        // Stale / out-of-order JOIN jobs (older targetRevision / workflowEpoch / profileVersion)
        // are discarded WITHOUT mutating task.handoffStatus so the current valid T4 JOIN succeeds.
        if (
          task.workflowEpoch !== job.workflowEpoch ||
          task.revision !== job.targetRevision ||
          task.profileVersion !== job.profileVersion
        ) {
          return 'REJECTED';
        }

        const rejectPending = async (deliveryReason: string): Promise<'REJECTED'> => {
          await tx.researchTask.updateMany({
            where: { id: task.id, handoffStatus: 'PENDING', workflowEpoch: task.workflowEpoch },
            data: {
              handoffStatus: 'REJECTED',
              handoffRevision: { increment: 1 },
              deliveryReason,
            },
          });
          return 'REJECTED';
        };

        if (publicationIntegrity === 'INVALID') {
          return rejectPending('INTEGRITY_FAILURE');
        }

        const effectiveDeliveryUntil = task.deliveryUntil ?? task.workingExpiresAt;
        if (
          task.handoffStatus !== 'PENDING' ||
          !task.conversationId ||
          !task.parentRequestId ||
          !isTerminalSuccess
        ) {
          return rejectPending('INTEGRITY_FAILURE');
        }
        if (
          Date.parse(job.expiresAt) <= now.getTime() ||
          (effectiveDeliveryUntil && effectiveDeliveryUntil.getTime() <= now.getTime())
        ) {
          return rejectPending('RETENTION_ELAPSED');
        }

        const parsedResult = researchResultV1Schema.safeParse(task.result);
        const parsedInput = startResearchInputV1Schema.safeParse(task.input);
        const resultHash = serviceBodyHash(task.result);
        if (!parsedResult.success || !parsedInput.success || task.resultHash !== resultHash) {
          return rejectPending('INTEGRITY_FAILURE');
        }

        const result = parsedResult.data;
        const qualityContentVersion = extractQualityContentVersion(task.usageJournal);
        let artifactRef;
        try {
          artifactRef = buildResearchArtifactRef({
            taskId: task.id,
            workflowEpoch: task.workflowEpoch,
            result,
            resultHash,
            createdAt: task.updatedAt ?? now,
            payloadExpiresAt: task.workingExpiresAt ?? new Date(now.getTime() + 7 * 86_400_000),
            qualityContentVersion,
          });
        } catch {
          return rejectPending('INTEGRITY_FAILURE');
        }

        // Representation-aware validation (§7.3):
        // TEXT_REPORT validates stored reportText + numbered sources; canonical coverage helper only for historical variants.
        if (artifactRef.representation.kind !== 'TEXT_REPORT' && !hasCanonicalEvidenceCoverage(result)) {
          return rejectPending('INTEGRITY_FAILURE');
        }

        const conversation = await tx.learningCompanionConversation.findUnique({
          where: { id: task.conversationId },
          select: {
            id: true,
            ownerId: true,
            revision: true,
            nextSequence: true,
            status: true,
            payloadExpiresAt: true,
            metadataExpiresAt: true,
          },
        });
        if (
          !conversation ||
          conversation.ownerId !== task.ownerId ||
          conversation.status !== 'ACTIVE' ||
          conversation.payloadExpiresAt.getTime() <= now.getTime()
        ) {
          return rejectPending('RECIPIENT_UNAVAILABLE');
        }

        // Load delegation binding if this is a Multi-Agent V1 delegated task
        const delegationId = (task as { delegationId?: string | null }).delegationId ?? null;
        let delegation: {
          id: string;
          ownerId: string;
          conversationId: string;
          originTurnId: string;
          completionRequestId: string;
        } | null = null;
        if (delegationId) {
          delegation = await tx.researchDelegation.findUnique({
            where: { id: delegationId },
            select: {
              id: true,
              ownerId: true,
              conversationId: true,
              originTurnId: true,
              completionRequestId: true,
            },
          });
          if (
            !delegation ||
            delegation.ownerId !== task.ownerId ||
            delegation.conversationId !== conversation.id ||
            delegation.completionRequestId !== task.parentRequestId
          ) {
            return rejectPending('INTEGRITY_FAILURE');
          }
        }

        const disposition: ResearchHandoffV1['disposition'] =
          result.status === 'COMPLETE'
            ? 'ANSWER'
            : result.findings.length === 0 && !result.reportText && result.nextCheck
              ? 'CLARIFY'
              : 'PARTIAL';

        const replySummary = formatReplySummary(result, parsedInput.data.language);
        const handoff: ResearchHandoffV1 = researchHandoffV1Schema.parse({
          version: 1,
          parentRequestId: task.parentRequestId,
          childTaskId: task.id,
          sourceRevision: task.revision,
          workflowEpoch: task.workflowEpoch,
          inputHash: task.requestHash,
          resultHash,
          acceptedEvidenceIds: result.sources.map((s) => s.evidenceId),
          usedFindingIds: artifactRef.representation.kind === 'TEXT_REPORT' ? [] : result.findings.map((f) => f.findingId),
          disposition,
          replySummary,
        });

        const turnRequestId = task.parentRequestId;
        const existingTurn = await tx.learningCompanionTurn.findUnique({
          where: { ownerId_requestId: { ownerId: task.ownerId, requestId: turnRequestId } },
          select: { id: true, conversationId: true, input: true, result: true },
        });
        if (existingTurn) {
          const existingInput =
            existingTurn.input && typeof existingTurn.input === 'object' && !Array.isArray(existingTurn.input)
              ? (existingTurn.input as Record<string, unknown>)
              : {};
          const existingResult =
            existingTurn.result && typeof existingTurn.result === 'object' && !Array.isArray(existingTurn.result)
              ? (existingTurn.result as Record<string, unknown>)
              : {};
          const existingPresentation = companionTurnPresentationV1Schema.safeParse(existingResult.presentation);
          const existingHandoff = researchHandoffV1Schema.safeParse(existingResult.researchHandoff);
          const sameDelegatedBinding =
            delegation !== null &&
            existingTurn.conversationId === conversation.id &&
            existingInput.kind === 'RESEARCH_RESULT' &&
            existingInput.researchTaskId === task.id &&
            existingPresentation.success &&
            existingPresentation.data.kind === 'RESEARCH_RESULT' &&
            existingPresentation.data.artifact.taskId === task.id &&
            existingPresentation.data.artifact.resultHash === resultHash &&
            existingPresentation.data.artifact.workflowEpoch === task.workflowEpoch;
          const sameLegacyBinding =
            delegation === null &&
            existingTurn.conversationId === conversation.id &&
            existingInput.researchTaskId === task.id &&
            existingHandoff.success &&
            existingHandoff.data.childTaskId === task.id &&
            existingHandoff.data.resultHash === resultHash &&
            existingHandoff.data.workflowEpoch === task.workflowEpoch;
          if (!sameDelegatedBinding && !sameLegacyBinding) {
            return rejectPending('INTEGRITY_FAILURE');
          }
          const markedJoined = await tx.researchTask.updateMany({
            where: {
              id: task.id,
              handoffStatus: 'PENDING',
              workflowEpoch: task.workflowEpoch,
              handoffRevision: task.handoffRevision,
            },
            data: {
              handoffStatus: 'JOINED',
              handoffRevision: { increment: 1 },
              handoff: handoff as unknown as Prisma.InputJsonValue,
              deliveryReason: null,
            },
          });
          return markedJoined.count === 1 ? 'JOINED' : 'REJECTED';
        }

        // Build UC1 knowledge packet before committing task JOINED + turn creation
        let presentationPayload: ReturnType<typeof companionTurnPresentationV1Schema.parse> | undefined;
        let clampedPayloadExpiryMs = Math.min(
          effectiveDeliveryUntil ? effectiveDeliveryUntil.getTime() : conversation.payloadExpiresAt.getTime(),
          conversation.payloadExpiresAt.getTime(),
        );
        const clampedMetadataExpiryMs = Math.min(
          task.metadataExpiresAt ? task.metadataExpiresAt.getTime() : conversation.metadataExpiresAt.getTime(),
          conversation.metadataExpiresAt.getTime(),
        );

        if (delegation) {
          const parsedEvidenceArr = z.array(researchEvidenceV1Schema).safeParse(task.evidence ?? []);
          const evidence: ResearchEvidenceV1[] = parsedEvidenceArr.success ? parsedEvidenceArr.data : [];
          let knowledgePacket;
          try {
            knowledgePacket = projectResearchKnowledge(
              {
                ref: artifactRef,
                result,
                evidence,
                qualityContentVersion,
              },
              { purpose: 'UC1_COMPLETION' },
            );
          } catch {
            return rejectPending('INTEGRITY_FAILURE');
          }
          // T5 retention rule (§8.2): min(deliveryUntil, conversation.payloadExpiresAt, selected evidence rightsExpiry)
          for (const src of knowledgePacket.sources) {
            if (src.rightsExpiry) {
              const expiryMs = Date.parse(src.rightsExpiry);
              if (Number.isFinite(expiryMs)) {
                clampedPayloadExpiryMs = Math.min(clampedPayloadExpiryMs, expiryMs);
              }
            }
          }
          if (clampedPayloadExpiryMs <= now.getTime()) {
            return rejectPending('RETENTION_ELAPSED');
          }
          presentationPayload = companionTurnPresentationV1Schema.parse({
            kind: 'RESEARCH_RESULT',
            originTurnId: delegation.originTurnId,
            delegationId: delegation.id,
            artifact: artifactRef,
            knowledgePacket,
            status: task.status === 'PARTIAL' ? 'PARTIAL' : 'COMPLETED',
          });
        }

        const updatedTask = await tx.researchTask.updateMany({
          where: {
            id: task.id,
            handoffStatus: 'PENDING',
            workflowEpoch: task.workflowEpoch,
            handoffRevision: task.handoffRevision,
          },
          data: {
            handoffStatus: 'JOINED',
            handoffRevision: { increment: 1 },
            handoff: handoff as unknown as Prisma.InputJsonValue,
            deliveryReason: null,
          },
        });
        if (updatedTask.count !== 1) return 'REJECTED';

        const assignedSequence = conversation.nextSequence;
        const nextConversationRevision = conversation.revision + 1;

        await tx.learningCompanionConversation.update({
          where: { id: conversation.id },
          data: {
            nextSequence: { increment: 1 },
            revision: { increment: 1 },
          },
        });

        const relatedLearning = buildCatalogRelatedLearning(result);
        if (delegation && presentationPayload) {
          // Delegated UC1 completion turn (§8.1):
          // - Private input omits user bubble; turnView omits public inputText
          // - Minimal valid answer without external claims; source-backed content exclusively in typed presentation
          // - Intentionally omits legacy result.researchHandoff to enforce UC1/UC3 boundary
          const minimalText = task.status === 'PARTIAL'
            ? 'Đã có kết quả nghiên cứu một phần.'
            : 'Báo cáo nghiên cứu đã sẵn sàng.';
          await tx.learningCompanionTurn.create({
            data: {
              id: randomUUID(),
              conversationId: conversation.id,
              ownerId: task.ownerId,
              requestId: turnRequestId,
              requestHash: serviceBodyHash({ researchTaskId: task.id, workflowEpoch: task.workflowEpoch, delegationId: delegation.id }),
              sequence: assignedSequence,
              conversationRevision: nextConversationRevision,
              status: 'COMPLETED',
              revision: 1,
              input: {
                kind: 'RESEARCH_RESULT',
                originTurnId: delegation.originTurnId,
                delegationId: delegation.id,
                researchTaskId: task.id,
                resultStatus: task.status === 'PARTIAL' ? 'PARTIAL' : 'COMPLETED',
              } as unknown as Prisma.InputJsonValue,
              result: {
                answer: {
                  blocks: [{ text: minimalText, evidence: 'GENERAL', citationRefs: [] }],
                  groundingStatus: 'GENERAL',
                },
                knowledgeBundle: {
                  query: 'RESEARCH_RESULT',
                  passages: [],
                  relatedResources: [],
                  ...(relatedLearning.length > 0 ? { relatedLearning } : {}),
                  retrievalReason: 'NO_MATCH',
                },
                presentation: presentationPayload,
              } as unknown as Prisma.InputJsonValue,
              payloadExpiresAt: new Date(clampedPayloadExpiryMs),
              metadataExpiresAt: new Date(clampedMetadataExpiryMs),
            },
          });
        } else {
          // Legacy non-delegated G5 compatibility path
          await tx.learningCompanionTurn.create({
            data: {
              id: randomUUID(),
              conversationId: conversation.id,
              ownerId: task.ownerId,
              requestId: turnRequestId,
              requestHash: serviceBodyHash({ researchTaskId: task.id, workflowEpoch: task.workflowEpoch }),
              sequence: assignedSequence,
              conversationRevision: nextConversationRevision,
              status: 'COMPLETED',
              revision: 1,
              input: {
                question: `[Nghiên cứu sâu] ${parsedInput.data.goal}`,
                researchTaskId: task.id,
              } as unknown as Prisma.InputJsonValue,
              result: {
                answer: {
                  blocks: [{ text: replySummary, evidence: 'GENERAL', citationRefs: [] }],
                  groundingStatus: 'GENERAL',
                },
                knowledgeBundle: {
                  query: parsedInput.data.goal,
                  passages: [],
                  relatedResources: [],
                  ...(relatedLearning.length > 0 ? { relatedLearning } : {}),
                  retrievalReason: 'NO_MATCH',
                },
                researchHandoff: handoff,
              } as unknown as Prisma.InputJsonValue,
              payloadExpiresAt: new Date(clampedPayloadExpiryMs),
              metadataExpiresAt: new Date(clampedMetadataExpiryMs),
            },
          });
        }

        return 'JOINED';
      });
    } catch (error) {
      if (isTransientDbConflict(error)) {
        return 'RETRY_REQUIRED';
      }
      throw error;
    }
  }
}
