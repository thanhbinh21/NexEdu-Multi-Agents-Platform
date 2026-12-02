import { randomUUID } from 'node:crypto';
import { RemoteOwnerClient } from '../integrations/learning/remote-owner.client.js';
import { validateResearchContext, researchContextAdditionalText } from '../integrations/learning/research-context-validation.js';
import { Injectable } from '@nestjs/common';
import { serviceBodyHash } from '@lms/nestjs-common';
import {
  AGENT_COLLABORATION_BOUNDS,
  RESEARCH_BOUNDS,
  RESEARCH_GRAPH_V2_BOUNDS,
  RESEARCH_QUALITY_BOUNDS_V4,
  RESEARCH_QUALITY_BOUNDS_V5,
  RESEARCH_QUALITY_BOUNDS_V6,
  acceptResearchDelegationV1Schema,
  declineResearchDelegationV1Schema,
  delegationDecisionV1Schema,
  researchCapacityPolicyV1Schema,
  acceptResearchDelegationResultV1Schema,
  researchContextPacketV1Schema,
  researchDelegationListV1Schema,
  researchDelegationViewV1Schema,
  researchLiteAcceptedBriefV1Schema,
  startResearchInputV1Schema,
  trustedDelegationOriginSchema,
  type AcceptResearchDelegationV1,
  type AcceptResearchDelegationResultV1,
  type DeclineResearchDelegationV1,
  type DelegationDecisionV1,
  type ResearchCapacityPolicyV1,
  type ResearchContextPacketV1,
  type ResearchDelegationConsentPreviewV1,
  type ResearchDelegationListV1,
  type ResearchDelegationViewV1,
  type TrustedDelegationOrigin,
} from '@lms/types';
import type { Prisma } from '../generated/prisma/index.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { AgentRuntimeError } from '../agent-core/agent-runtime.error.js';
import {
  AI_POLICY,
  isMultiAgentV1Enabled,
  isResearchV2Enabled,
  loadAiPolicy,
} from '../agent-core/policies/ai-policy.js';
import { PUBLISHER_INDEX_POLICY_VERSION, PUBLISHER_INDEX_POLICY_VERSION_V2 } from './publisher-manifest.js';
import { resolveCurrentResearchExecutionSessionId } from './research-execution-session.js';
import {
  RESEARCH_ACTIVE_STATUSES,
  ResearchTaskService,
  isResearchQualityEnabled,
  researchAdmissionLock,
  toResearchTaskSummary,
  toResearchView,
} from './research-task.service.js';

export type DelegationActor = { userId: string; userRole?: string; traceId: string };

export const DEFAULT_RESEARCH_CAPACITY_POLICY: ResearchCapacityPolicyV1 = {
  revision: 1,
  researchSlots: 2,
  interactiveReservedSlots: 2,
  maxOutstandingResearch: 20,
  maxOutstandingResearchPerActor: 8,
  researchExecutionsPerActor: 1,
  leaseMs: 30_000,
};

async function operatorAdmissionLockTx(tx: Prisma.TransactionClient): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('learning-operator:admission:v1'))`;
}

export function computeDelegationProposalHash(params: {
  ownerId: string;
  conversationId: string;
  originTurnId: string;
  decision: DelegationDecisionV1;
  packet: ResearchContextPacketV1;
}): string {
  return serviceBodyHash({
    ownerId: params.ownerId,
    conversationId: params.conversationId,
    originTurnId: params.originTurnId,
    capability: params.decision.capability,
    capabilityVersion: params.decision.capabilityVersion,
    goal: params.packet.goal,
    deliverable: params.packet.deliverable,
    language: params.packet.language,
    focusQuestions: params.packet.focusQuestions,
    packetHash: params.packet.packetHash,
    purpose: params.packet.exportBinding.purpose,
    profileVersion: params.packet.exportBinding.profileVersion,
    termsVersion: params.packet.exportBinding.termsVersion,
    sourcePolicyVersion: params.packet.exportBinding.sourcePolicyVersion,
  });
}

function toDelegationView(
  row: {
    id: string;
    conversationId: string;
    originTurnId: string;
    capability: string;
    capabilityVersion: number;
    proposalRevision: number;
    revision: number;
    state: string;
    brief: unknown;
    contextPacket: unknown;
    packetHash: string;
    proposalHash: string;
    createdAt: Date;
    expiresAt: Date;
    payloadExpiresAt: Date;
    researchTask?: {
      id: string;
      conversationId: string | null;
      delegationId?: string | null;
      status: string;
      revision: number;
      workflowEpoch: number;
      handoffStatus: string;
      input: unknown;
      result: unknown;
      usageJournal: unknown;
      leaseUntil?: Date | null;
      workingExpiresAt: Date;
      acceptedAt: Date;
      updatedAt: Date;
    } | null;
  },
  now = new Date(),
  disclosure?: string,
): ResearchDelegationViewV1 {
  const payloadExpired = row.payloadExpiresAt.getTime() <= now.getTime();
  const parsedPacket = !payloadExpired ? researchContextPacketV1Schema.safeParse(row.contextPacket) : { success: false as const };
  const effectiveState = row.state === 'PROPOSED' && row.expiresAt.getTime() <= now.getTime()
    ? 'EXPIRED'
    : row.state;

  const briefObj = typeof row.brief === 'object' && row.brief !== null && !Array.isArray(row.brief)
    ? (row.brief as Record<string, unknown>)
    : undefined;
  const previewDisclosure = typeof briefObj?.disclosure === 'string' && briefObj.disclosure.trim().length > 0
    ? briefObj.disclosure.trim()
    : disclosure ?? AI_POLICY.research.disclosure;

  const taskSummary = row.researchTask
    ? toResearchTaskSummary(
        {
          ...row.researchTask,
          delegationId: row.id,
          delegation: { originTurnId: row.originTurnId },
        },
        now,
      )
    : null;

  return researchDelegationViewV1Schema.parse({
    id: row.id,
    conversationId: row.conversationId,
    originTurnId: row.originTurnId,
    capability: 'research.advisor',
    capabilityVersion: 1,
    proposalRevision: row.proposalRevision,
    revision: row.revision,
    state: effectiveState,
    proposalHash: row.proposalHash,
    packetHash: row.packetHash,
    brief: parsedPacket.success
      ? {
          goal: parsedPacket.data.goal,
          deliverable: parsedPacket.data.deliverable,
          language: parsedPacket.data.language,
          focusQuestions: parsedPacket.data.focusQuestions,
          constraints: parsedPacket.data.constraints,
          selectedContext: parsedPacket.data.selectedContext,
          omissions: parsedPacket.data.omissions,
        }
      : null,
    consentPreview: parsedPacket.success
      ? {
          purpose: 'research-text',
          profileVersion: parsedPacket.data.exportBinding.profileVersion,
          termsVersion: parsedPacket.data.exportBinding.termsVersion,
          disclosure: previewDisclosure,
          payloadRetentionDays: RESEARCH_BOUNDS.payloadRetentionDays,
          metadataRetentionDays: RESEARCH_BOUNDS.metadataRetentionDays,
        }
      : null,
    researchTaskId: row.researchTask?.id ?? null,
    taskSummary,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    payloadExpiresAt: row.payloadExpiresAt.toISOString(),
    payloadExpired,
  });
}

@Injectable()
export class ResearchDelegationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly researchTasks: ResearchTaskService,
    private readonly contextOwner: RemoteOwnerClient = new RemoteOwnerClient(),
  ) {}

  /**
   * T0 atomic local-only proposal persistence inside the caller's parent finish transaction.
   * Performs zero remote HTTP or provider calls and never opens a nested transaction.
   */
  async propose(
    tx: Prisma.TransactionClient,
    originInput: TrustedDelegationOrigin,
    decisionInput: DelegationDecisionV1,
    packetInput: ResearchContextPacketV1,
    consentPreview?: Partial<ResearchDelegationConsentPreviewV1>,
    now = new Date(),
  ): Promise<ResearchDelegationViewV1> {
    const origin = trustedDelegationOriginSchema.parse(originInput);
    const decision = delegationDecisionV1Schema.parse(decisionInput);
    const packet = researchContextPacketV1Schema.parse(packetInput);

    // Verify packetHash integrity before persisting
    const { packetHash: declaredPacketHash, estimatedTokens: _tokens, ...packetCore } = packet;
    if (serviceBodyHash(packetCore) !== declaredPacketHash) {
      throw new AgentRuntimeError('INTEGRITY_FAILURE', 500);
    }

    const conversation = await tx.learningCompanionConversation.findFirst({
      where: { id: origin.conversationId, ownerId: origin.ownerId, status: 'ACTIVE' },
      select: { id: true, payloadExpiresAt: true, metadataExpiresAt: true },
    });
    if (!conversation || conversation.payloadExpiresAt.getTime() <= now.getTime()) {
      throw new AgentRuntimeError('NOT_FOUND', 404);
    }

    const proposalHash = computeDelegationProposalHash({
      ownerId: origin.ownerId,
      conversationId: origin.conversationId,
      originTurnId: origin.originTurnId,
      decision,
      packet,
    });

    const existing = await tx.researchDelegation.findUnique({
      where: {
        originTurnId_decisionOrdinal: {
          originTurnId: origin.originTurnId,
          decisionOrdinal: origin.decisionOrdinal,
        },
      },
      include: { researchTask: true },
    });
    if (existing) {
      if (
        existing.ownerId !== origin.ownerId ||
        existing.conversationId !== origin.conversationId ||
        existing.proposalHash !== proposalHash
      ) {
        throw new AgentRuntimeError('CONFLICT', 409);
      }
      return toDelegationView(existing, now, consentPreview?.disclosure);
    }

    let researchRequestId = randomUUID();
    while (researchRequestId === origin.originRequestId) researchRequestId = randomUUID();
    let completionRequestId = randomUUID();
    while (completionRequestId === origin.originRequestId || completionRequestId === researchRequestId) {
      completionRequestId = randomUUID();
    }

    const expiresAt = new Date(now.getTime() + AGENT_COLLABORATION_BOUNDS.proposalConsentWindowMs);
    const defaultPayloadExpiry = new Date(now.getTime() + RESEARCH_BOUNDS.payloadRetentionDays * 86_400_000);
    const defaultMetadataExpiry = new Date(now.getTime() + RESEARCH_BOUNDS.metadataRetentionDays * 86_400_000);
    const payloadExpiresAt = new Date(Math.min(defaultPayloadExpiry.getTime(), conversation.payloadExpiresAt.getTime()));
    const metadataExpiresAt = new Date(Math.min(defaultMetadataExpiry.getTime(), conversation.metadataExpiresAt.getTime()));

    const created = await tx.researchDelegation.create({
      data: {
        ownerId: origin.ownerId,
        conversationId: origin.conversationId,
        originTurnId: origin.originTurnId,
        originRequestId: origin.originRequestId,
        decisionOrdinal: origin.decisionOrdinal,
        capability: decision.capability,
        capabilityVersion: decision.capabilityVersion,
        proposalRevision: 1,
        revision: 1,
        state: 'PROPOSED',
        brief: {
          goal: packet.goal,
          deliverable: packet.deliverable,
          language: packet.language,
          focusQuestions: packet.focusQuestions,
          disclosure: consentPreview?.disclosure ?? AI_POLICY.research.disclosure,
        } as Prisma.InputJsonValue,
        contextPacket: packet as unknown as Prisma.InputJsonValue,
        packetHash: packet.packetHash,
        proposalHash,
        completionRequestId,
        researchRequestId,
        expiresAt,
        payloadExpiresAt,
        metadataExpiresAt,
      },
      include: { researchTask: true },
    });

    return toDelegationView(created, now, consentPreview?.disclosure);
  }

  /**
   * T1 explicit scoped consent & atomic child ResearchTask + RUN_RESEARCH outbox admission.
   * Follows strict lock order: authority -> operator advisory -> research owner advisory ->
   * conversation -> origin turn -> delegation.
   */
  async accept(
    actor: DelegationActor,
    conversationId: string,
    delegationId: string,
    rawInput: unknown,
    traceId: string,
    now = new Date(),
  ): Promise<AcceptResearchDelegationResultV1> {
    const parsedInput = acceptResearchDelegationV1Schema.safeParse(rawInput);
    if (!parsedInput.success) {
      throw new AgentRuntimeError('INVALID_INPUT', 400);
    }
    const input: AcceptResearchDelegationV1 = parsedInput.data;
    const consentRequestHash = serviceBodyHash(input);
    const contextSnapshot = await this.prisma.researchDelegation.findUnique({ where: { id: delegationId } });
    if (contextSnapshot?.ownerId === actor.userId && contextSnapshot.conversationId === conversationId
      && contextSnapshot.state === 'PROPOSED') {
      const packet = researchContextPacketV1Schema.parse(contextSnapshot.contextPacket);
      await validateResearchContext(packet, this.contextOwner, actor.userId, traceId);
    }

    // Pre-tx capability/profile resolution (never perform provider HTTP inside DB transaction)
    const capabilities = await this.researchTasks.getCapabilities(actor.userId);
    const useV2 = isResearchV2Enabled(actor.userId);
    const runtimePolicy = loadAiPolicy(process.env, true);
    const primaryProfile = (runtimePolicy.capabilityCandidates['research-text'] ?? [])
      .find((profile) => profile.enabled && ['deepseek', 'vibi'].includes(profile.provider));

    const outcome = await this.prisma.$transaction(async (tx) => {
      // Universal lock rank (§8.2): (1) authority -> (2) operator advisory -> (3) research owner advisory
      await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
      await operatorAdmissionLockTx(tx);
      await researchAdmissionLock(tx, actor.userId);

      const authority = await tx.aiRuntimeAuthority.findUnique({
        where: { id: 'ai' },
        select: { generation: true, state: true, capacityPolicy: true },
      });
      if (authority && authority.state !== 'ACTIVE') {
        throw new AgentRuntimeError('UNAVAILABLE', 503);
      }

      // Lock conversation (rank 6) & check ownership
      await tx.$queryRaw`SELECT id FROM learning_companion_conversations WHERE id = ${conversationId} FOR UPDATE`;
      const conversation = await tx.learningCompanionConversation.findUnique({
        where: { id: conversationId },
        select: { id: true, ownerId: true, status: true, payloadExpiresAt: true, metadataExpiresAt: true },
      });
      if (!conversation || conversation.ownerId !== actor.userId || conversation.status !== 'ACTIVE') {
        throw new AgentRuntimeError('NOT_FOUND', 404);
      }

      // Lock delegation (rank 8) & verify ownership + conversation binding (uniform 404 cross-actor)
      await tx.$queryRaw`SELECT id FROM research_delegations WHERE id = ${delegationId} FOR UPDATE`;
      const delegation = await tx.researchDelegation.findUnique({
        where: { id: delegationId },
        include: { researchTask: true },
      });
      if (!delegation || delegation.ownerId !== actor.userId || delegation.conversationId !== conversationId) {
        throw new AgentRuntimeError('NOT_FOUND', 404);
      }

      // Check actor-scoped consentRequestId idempotency
      if (delegation.consentRequestId === input.requestId) {
        if (delegation.consentRequestHash !== consentRequestHash) {
          throw new AgentRuntimeError('REQUEST_MISMATCH', 409);
        }
        if (delegation.state === 'ACCEPTED' && delegation.researchTask) {
          return {
            kind: 'ACCEPTED' as const,
            created: false,
            view: acceptResearchDelegationResultV1Schema.parse({
              delegation: toDelegationView(delegation, now, capabilities.primary.disclosure),
              task: toResearchView(delegation.researchTask, now),
            }),
          };
        }
      } else {
        const duplicateKey = await tx.researchDelegation.findUnique({
          where: { ownerId_consentRequestId: { ownerId: actor.userId, consentRequestId: input.requestId } },
          select: { id: true },
        });
        if (duplicateKey) {
          throw new AgentRuntimeError('REQUEST_MISMATCH', 409);
        }
      }

      if (!isMultiAgentV1Enabled()) {
        throw new AgentRuntimeError('UNAVAILABLE', 503);
      }

      if (delegation.state === 'ACCEPTED') {
        throw new AgentRuntimeError('CONFLICT', 409);
      }
      if (delegation.state === 'DECLINED' || delegation.state === 'REVOKED') {
        throw new AgentRuntimeError('STALE_PROPOSAL', 409);
      }
      if (delegation.state === 'EXPIRED' || delegation.expiresAt.getTime() <= now.getTime()) {
        if (delegation.state === 'PROPOSED') {
          await tx.researchDelegation.update({
            where: { id: delegation.id },
            data: { state: 'EXPIRED', revision: { increment: 1 } },
          });
        }
        return { kind: 'EXPIRED' as const };
      }

      if (delegation.payloadExpiresAt.getTime() <= now.getTime() || conversation.payloadExpiresAt.getTime() <= now.getTime()) {
        throw new AgentRuntimeError('EXPIRED', 410);
      }

      // Verify origin turn still exists and belongs to the same owner/conversation
      const originTurn = await tx.learningCompanionTurn.findFirst({
        where: { id: delegation.originTurnId, ownerId: actor.userId, conversationId },
        select: { id: true },
      });
      if (!originTurn) {
        throw new AgentRuntimeError('NOT_FOUND', 404);
      }

      // Exact revision + hash + consent binding checks
      if (input.expectedRevision !== delegation.revision || input.proposalHash !== delegation.proposalHash) {
        throw new AgentRuntimeError('STALE_PROPOSAL', 409);
      }
      if (input.consent.packetHash !== delegation.packetHash) {
        throw new AgentRuntimeError('CONSENT_STALE', 409);
      }

      const parsedPacket = researchContextPacketV1Schema.safeParse(delegation.contextPacket);
      if (!parsedPacket.success) {
        throw new AgentRuntimeError('CONSENT_STALE', 409);
      }
      const packet = parsedPacket.data;
      const { packetHash: checkedHash, estimatedTokens: _tokens, ...packetPayload } = packet;
      if (serviceBodyHash(packetPayload) !== checkedHash || checkedHash !== delegation.packetHash
        || checkedHash !== input.consent.packetHash
        || (packet.exportBinding.sourcePolicyVersion !== PUBLISHER_INDEX_POLICY_VERSION
          && (!isResearchQualityEnabled() || packet.exportBinding.sourcePolicyVersion !== PUBLISHER_INDEX_POLICY_VERSION_V2))) {
        throw new AgentRuntimeError('CONSENT_STALE', 409);
      }
      if (packet.selectedContext.length && contextSnapshot?.packetHash !== delegation.packetHash) {
        throw new AgentRuntimeError('CONSENT_STALE', 409);
      }

      if (
        input.consent.profileVersion !== packet.exportBinding.profileVersion ||
        input.consent.termsVersion !== packet.exportBinding.termsVersion ||
        input.consent.profileVersion !== capabilities.primary.profileVersion ||
        input.consent.termsVersion !== capabilities.primary.termsVersion
      ) {
        throw new AgentRuntimeError('CONSENT_STALE', 409);
      }

      // Verify capacity policy outstanding bounds (no daily quotas; bounded resource envelope)
      if (!capabilities.primary.available || !useV2 || !isResearchQualityEnabled()) {
        throw new AgentRuntimeError('UNAVAILABLE', 503);
      }
      const parsedPolicy = researchCapacityPolicyV1Schema.safeParse(authority?.capacityPolicy);
      const capacityPolicy = parsedPolicy.success ? parsedPolicy.data : DEFAULT_RESEARCH_CAPACITY_POLICY;

      const [globalOutstanding, actorOutstanding] = await Promise.all([
        tx.researchTask.count({ where: { status: { in: [...RESEARCH_ACTIVE_STATUSES] } } }),
        tx.researchTask.count({ where: { ownerId: actor.userId, status: { in: [...RESEARCH_ACTIVE_STATUSES] } } }),
      ]);
      if (
        globalOutstanding >= capacityPolicy.maxOutstandingResearch ||
        actorOutstanding >= capacityPolicy.maxOutstandingResearchPerActor
      ) {
        throw new AgentRuntimeError('CAPACITY_WAIT', 429);
      }

      const writerGeneration = authority?.generation ?? 1;
      const executionSessionId = resolveCurrentResearchExecutionSessionId(writerGeneration);
      const hardDeadlineMs = useV2
        ? (packet.exportBinding.sourcePolicyVersion === PUBLISHER_INDEX_POLICY_VERSION_V2 ? RESEARCH_QUALITY_BOUNDS_V6
          : isResearchQualityEnabled() ? RESEARCH_QUALITY_BOUNDS_V4 : RESEARCH_GRAPH_V2_BOUNDS).hardDeadlineMs
        : RESEARCH_BOUNDS.hardDeadlineMs;
      const deadlineAt = new Date(now.getTime() + hardDeadlineMs);
      const workingExpiresAt = new Date(
        Math.min(
          now.getTime() + RESEARCH_BOUNDS.payloadRetentionDays * 86_400_000,
          delegation.payloadExpiresAt.getTime(),
        ),
      );
      const metadataExpiresAt = new Date(
        Math.min(
          now.getTime() + RESEARCH_BOUNDS.metadataRetentionDays * 86_400_000,
          delegation.metadataExpiresAt.getTime(),
        ),
      );
      const deliveryUntil = new Date(Math.min(workingExpiresAt.getTime(), conversation.payloadExpiresAt.getTime()));

      // Build immutable StartResearchInputV1 from server-validated context packet
      const additionalContext = researchContextAdditionalText(packet);

      const researchInput = startResearchInputV1Schema.parse({
        requestId: delegation.researchRequestId,
        goal: packet.goal,
        ...(additionalContext ? { additionalContext } : {}),
        seeds: packet.seedUrls ?? [],
        language: packet.language,
        consent: {
          accepted: true,
          profileVersion: input.consent.profileVersion,
          termsVersion: input.consent.termsVersion,
        },
      });
      const requestHash = serviceBodyHash({
        delegationId: delegation.id,
        packetHash: delegation.packetHash,
        proposalHash: delegation.proposalHash,
        researchRequestId: delegation.researchRequestId,
        completionRequestId: delegation.completionRequestId,
      });

      const task = await this.researchTasks.admitResearch(tx, {
        ownerId: actor.userId,
        requestId: delegation.researchRequestId,
        requestHash,
        conversationId,
        parentRequestId: delegation.completionRequestId,
        delegationId: delegation.id,
        input: researchInput,
        packetHash: delegation.packetHash,
        ...(packet.exportBinding.sourcePolicyVersion === PUBLISHER_INDEX_POLICY_VERSION_V2
          ? { researchLiteBrief: researchLiteAcceptedBriefV1Schema.parse({
              version: 1,
              packetHash: checkedHash,
              goal: packet.goal,
              language: packet.language,
              focusQuestions: packet.focusQuestions,
              constraints: packet.constraints,
            }) }
          : {}),
        writerGeneration,
        deadlineAt,
        deliveryUntil,
        workingExpiresAt,
        metadataExpiresAt,
        policyVersion: AI_POLICY.research.policyVersion,
        profileVersion: input.consent.profileVersion,
        termsVersion: input.consent.termsVersion,
        sourcePolicyVersion: packet.exportBinding.sourcePolicyVersion || PUBLISHER_INDEX_POLICY_VERSION,
        useV2,
        researchProviderPin: primaryProfile?.provider as 'deepseek' | 'vibi' | undefined,
        executionSessionId,
        now,
        traceId,
        causationId: delegation.originRequestId,
      });

      const updatedDelegation = await tx.researchDelegation.update({
        where: { id: delegation.id },
        data: {
          state: 'ACCEPTED',
          revision: { increment: 1 },
          consentRequestId: input.requestId,
          consentRequestHash,
          consent: {
            decision: 'ACCEPTED',
            actorId: actor.userId,
            purpose: input.consent.purpose,
            profileVersion: input.consent.profileVersion,
            termsVersion: input.consent.termsVersion,
            packetHash: input.consent.packetHash,
            proposalHash: input.proposalHash,
            acceptedAt: now.toISOString(),
            expiresAt: delegation.expiresAt.toISOString(),
          } as Prisma.InputJsonValue,
        },
      });

      return {
        kind: 'ACCEPTED' as const,
        created: true,
        view: acceptResearchDelegationResultV1Schema.parse({
          delegation: toDelegationView({ ...updatedDelegation, researchTask: task }, now, capabilities.primary.disclosure),
          task: toResearchView(task, now),
        }),
      };
    });

    if (outcome.kind === 'EXPIRED') {
      throw new AgentRuntimeError('EXPIRED', 410);
    }
    if (outcome.created) {
      this.researchTasks.notifyJobEnqueued();
    }
    return outcome.view;
  }

  async decline(
    actor: DelegationActor,
    conversationId: string,
    delegationId: string,
    rawInput: unknown,
    now = new Date(),
  ): Promise<ResearchDelegationViewV1> {
    const parsedInput = declineResearchDelegationV1Schema.safeParse(rawInput);
    if (!parsedInput.success) {
      throw new AgentRuntimeError('INVALID_INPUT', 400);
    }
    const input: DeclineResearchDelegationV1 = parsedInput.data;

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM ai_runtime_authorities WHERE id = 'ai' FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM research_delegations WHERE id = ${delegationId} FOR UPDATE`;
      const delegation = await tx.researchDelegation.findUnique({
        where: { id: delegationId },
        include: { researchTask: true },
      });
      if (!delegation || delegation.ownerId !== actor.userId || delegation.conversationId !== conversationId) {
        throw new AgentRuntimeError('NOT_FOUND', 404);
      }
      if (delegation.state === 'ACCEPTED') {
        // Cannot cancel an already accepted task implicitly via decline
        throw new AgentRuntimeError('CONFLICT', 409);
      }
      if (delegation.state === 'DECLINED' && delegation.proposalHash === input.proposalHash) {
        return toDelegationView(delegation, now);
      }
      if (input.expectedRevision !== delegation.revision || input.proposalHash !== delegation.proposalHash) {
        throw new AgentRuntimeError('STALE_PROPOSAL', 409);
      }
      if (delegation.state === 'EXPIRED' || delegation.expiresAt.getTime() <= now.getTime()) {
        throw new AgentRuntimeError('EXPIRED', 410);
      }
      if (delegation.state !== 'PROPOSED') {
        throw new AgentRuntimeError('STALE_PROPOSAL', 409);
      }

      const updated = await tx.researchDelegation.update({
        where: { id: delegation.id },
        data: { state: 'DECLINED', revision: { increment: 1 } },
        include: { researchTask: true },
      });
      return toDelegationView(updated, now);
    });
  }

  async list(
    actor: DelegationActor,
    conversationId: string,
    cursor?: string,
    now = new Date(),
  ): Promise<ResearchDelegationListV1> {
    const conversation = await this.prisma.learningCompanionConversation.findFirst({
      where: { id: conversationId, ownerId: actor.userId },
      select: { id: true },
    });
    if (!conversation) {
      throw new AgentRuntimeError('NOT_FOUND', 404);
    }

    let cursorFilter: Prisma.ResearchDelegationWhereInput = {};
    if (cursor) {
      const [ts, id] = cursor.split('|');
      const parsedDate = ts ? new Date(ts) : null;
      if (parsedDate && !Number.isNaN(parsedDate.getTime()) && id) {
        cursorFilter = {
          OR: [
            { createdAt: { lt: parsedDate } },
            { createdAt: parsedDate, id: { lt: id } },
          ],
        };
      }
    }

    const rows = await this.prisma.researchDelegation.findMany({
      where: {
        ownerId: actor.userId,
        conversationId,
        ...cursorFilter,
      },
      include: { researchTask: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: AGENT_COLLABORATION_BOUNDS.maxDelegationListPageSize + 1,
    });

    const hasMore = rows.length > AGENT_COLLABORATION_BOUNDS.maxDelegationListPageSize;
    const pageRows = rows.slice(0, AGENT_COLLABORATION_BOUNDS.maxDelegationListPageSize);
    const last = pageRows[pageRows.length - 1];
    const nextCursor = hasMore && last ? `${last.createdAt.toISOString()}|${last.id}` : null;

    return researchDelegationListV1Schema.parse({
      items: pageRows.map((row) => toDelegationView(row, now)),
      nextCursor,
    });
  }
}
