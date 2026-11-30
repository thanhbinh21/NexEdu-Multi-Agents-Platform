import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  COMPANION_BOUNDS,
  companionRelatedLearningCardSchema,
  researchHandoffV1Schema,
  researchResultV1Schema,
  projectResearchReportEvidenceIds,
  startResearchInputV1Schema,
  type AiBackgroundJobV3,
  type CompanionRelatedLearningCard,
  type ResearchHandoffV1,
  type ResearchResultV1,
} from '@lms/types';
import type { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';

export type ResearchJoinDisposition = 'JOINED' | 'REJECTED' | 'RETRY_REQUIRED' | 'HOLD_GENERATION';

function hasCanonicalEvidenceCoverage(result: ResearchResultV1): boolean {
  const sourceIds = new Set(result.sources.map((source) => source.evidenceId));
  const referencedIds = new Set([
    ...(result.reportDocument ? projectResearchReportEvidenceIds(result.reportDocument) : []),
    ...result.findings.flatMap((finding) => finding.evidenceIds),
    ...(result.comparisonMatrix?.flatMap((opt) => opt.evidenceIds) ?? []),
    ...(result.blueprint?.stackRecommendations.flatMap((item) => item.evidenceIds) ?? []),
    ...(result.blueprint?.databaseAndDataModel?.evidenceIds ?? []),
    ...(result.blueprint?.skillLinks.flatMap((link) => link.evidenceId ? [link.evidenceId] : []) ?? []),
  ]);
  return [...referencedIds].every((evidenceId) => sourceIds.has(evidenceId));
}

function isTransientDbConflict(error: unknown): boolean {
  const code = (error as { code?: unknown })?.code;
  return code === '40001' || code === '40P01' || code === 'P2034';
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

export function formatReplySummary(result: ResearchResultV1, language: 'vi' | 'en'): string {
  if (result.reportDocument) {
    const document = result.reportDocument;
    const prefix = result.sources.length === 0 ? language === 'vi'
      ? 'Đề xuất dựa trên kiến thức mô hình, chưa kiểm chứng bằng nguồn ngoài.\n'
      : 'Recommendations based on model knowledge, not externally verified.\n' : '';
    const budget = 4_000 - prefix.length - Math.min(document.summary.length, 700) - 100;
    const perSection = Math.max(80, Math.floor(budget / Math.max(1, document.sections.length)));
    const sections = document.sections.map(section => {
      const ids = new Set(section.blocks.flatMap(block => block.kind === 'PARAGRAPH' ? block.assertionIds
        : block.kind === 'LIST' ? block.items.flatMap(item => item.assertionIds)
          : block.rows.flatMap(row => row.flatMap(cell => cell.assertionIds))));
      const assertions = document.assertions.filter(assertion => ids.has(assertion.assertionId));
      const text = assertions.map(assertion => assertion.kind === 'INFORMED_RECOMMENDATION'
        ? `${assertion.text} ${assertion.rationale}` : assertion.text).join(' ');
      return `${section.title}: ${text}`.slice(0, perSection);
    });
    return `${prefix}${document.summary.slice(0, 700)}\n\n${sections.join('\n')}`.slice(0, 4_000);
  }
  const lines: string[] = [...(result.reportMeta?.provenanceMode === 'MODEL_ONLY_ADVISORY' ? [language === 'vi'
    ? 'Tư vấn dựa trên kiến thức mô hình — chưa đối chiếu tài liệu nguồn ngoài.'
    : 'Model knowledge advisory — not verified against external sources.'] : []), result.summary];
  if (result.blueprint) {
    const bp = result.blueprint;
    lines.push('');
    lines.push(language === 'vi' ? `**Kiến trúc đề xuất:** ${bp.architectureOverview.patternName}` : `**Recommended Architecture:** ${bp.architectureOverview.patternName}`);
    lines.push(bp.architectureOverview.patternRationale);
    if (bp.stackRecommendations.length > 0) {
      lines.push('');
      lines.push(language === 'vi' ? '**Tech Stack khuyến nghị:**' : '**Recommended Tech Stack:**');
      for (const item of bp.stackRecommendations.slice(0, 6)) {
        const layerLabel = LAYER_LABELS[item.layer]?.[language] ?? item.layer;
        const ver = item.recommendedVersionOrTier ? ` (${item.recommendedVersionOrTier})` : '';
        const alt = item.alternativeChoice ? ` · ${language === 'vi' ? 'thay thế' : 'alt'}: ${item.alternativeChoice}` : '';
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
      const versionNote = src.publishedAtOrVersion && !['SUPPORTED', 'PREVIEW'].includes(src.publishedAtOrVersion)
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
    const catalogLabel =
      src.publishedAtOrVersion === 'PREVIEW'
        ? 'xem trước trên NexEdu'
        : 'có sẵn trên NexEdu';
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
   * Atomically joins a completed G5 ResearchTask into its parent Agent 1 conversation.
   * Locks both task and conversation before mutating state so JOINED never exists without a valid turn.
   */
  async joinResearch(job: AiBackgroundJobV3): Promise<ResearchJoinDisposition> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM research_tasks WHERE id = ${job.targetId} FOR UPDATE`;
        const [authority, task] = await Promise.all([
          tx.aiRuntimeAuthority.findUnique({ where: { id: 'ai' }, select: { state: true, generation: true } }),
          tx.researchTask.findUnique({ where: { id: job.targetId } }),
        ]);
        if (!task) return 'REJECTED';
        if (!authority || authority.generation !== job.writerGeneration || task.writerGeneration !== job.writerGeneration) {
          return 'HOLD_GENERATION';
        }
        if (authority.state !== 'ACTIVE') {
          return 'RETRY_REQUIRED';
        }

        if (task.handoffStatus === 'JOINED') {
          const priorHandoff = researchHandoffV1Schema.safeParse(task.handoff);
          const actualResultHash = serviceBodyHash(task.result);
          if (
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

        const rejectPending = async (): Promise<'REJECTED'> => {
          await tx.researchTask.updateMany({
            where: { id: task.id, handoffStatus: 'PENDING', workflowEpoch: task.workflowEpoch },
            data: { handoffStatus: 'REJECTED', handoffRevision: { increment: 1 } },
          });
          return 'REJECTED';
        };

        if (
          task.handoffStatus !== 'PENDING' ||
          task.workflowEpoch !== job.workflowEpoch ||
          task.revision !== job.targetRevision ||
          task.writerGeneration !== job.writerGeneration ||
          task.profileVersion !== job.profileVersion ||
          !task.conversationId ||
          !task.parentRequestId ||
          (task.status !== 'COMPLETED' && task.status !== 'PARTIAL') ||
          Date.parse(job.expiresAt) <= Date.now()
        ) {
          return rejectPending();
        }

        const parsedResult = researchResultV1Schema.safeParse(task.result);
        const parsedInput = startResearchInputV1Schema.safeParse(task.input);
        const resultHash = serviceBodyHash(task.result);
        if (!parsedResult.success || !parsedInput.success || task.resultHash !== resultHash
          || !hasCanonicalEvidenceCoverage(parsedResult.data)) {
          return rejectPending();
        }

        await tx.$queryRaw`SELECT id FROM learning_companion_conversations WHERE id = ${task.conversationId} FOR UPDATE`;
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
          conversation.payloadExpiresAt.getTime() <= Date.now()
        ) {
          return rejectPending();
        }

        const result = parsedResult.data;
        const disposition: ResearchHandoffV1['disposition'] =
          result.status === 'COMPLETE'
            ? 'ANSWER'
            : result.findings.length === 0 && result.nextCheck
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
          usedFindingIds: result.findings.map((f) => f.findingId),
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
          const existingHandoff = researchHandoffV1Schema.safeParse(existingResult.researchHandoff);
          const sameBinding =
            existingTurn.conversationId === conversation.id &&
            existingInput.researchTaskId === task.id &&
            existingHandoff.success &&
            existingHandoff.data.childTaskId === task.id &&
            existingHandoff.data.resultHash === resultHash &&
            existingHandoff.data.workflowEpoch === task.workflowEpoch;
          if (!sameBinding) {
            return rejectPending();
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
            },
          });
          return markedJoined.count === 1 ? 'JOINED' : 'REJECTED';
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
          },
        });
        if (updatedTask.count !== 1) return 'REJECTED';

        await tx.learningCompanionConversation.update({
          where: { id: conversation.id },
          data: {
            nextSequence: { increment: 1 },
            revision: { increment: 1 },
          },
        });
        const relatedLearning = buildCatalogRelatedLearning(result);
        await tx.learningCompanionTurn.create({
          data: {
            id: randomUUID(),
            conversationId: conversation.id,
            ownerId: task.ownerId,
            requestId: turnRequestId,
            requestHash: serviceBodyHash({ researchTaskId: task.id, workflowEpoch: task.workflowEpoch }),
            sequence: conversation.nextSequence,
            conversationRevision: conversation.revision + 1,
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
            payloadExpiresAt: conversation.payloadExpiresAt,
            metadataExpiresAt: conversation.metadataExpiresAt,
          },
        });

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
