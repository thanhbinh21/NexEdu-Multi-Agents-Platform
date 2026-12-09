import { serviceBodyHash } from '@lms/nestjs-common';
import { childResultV1Schema, validateChildResult, type AiContextPacketV1 } from '@lms/types';
import type { AiChildTask, AiUnifiedRun, Prisma } from '../generated/prisma/index.js';
import { analystPassages } from '../learning-research/knowledge-analyst.js';

/** Caller locks the parent and child and obtains this packet from the fresh owner-read check. */
export async function joinChildResult(tx: Prisma.TransactionClient, child: AiChildTask, run: AiUnifiedRun,
  currentPacket: AiContextPacketV1 | null, generation: number, now = new Date(),
  options?: {
    keepParentRunning?: boolean;
    onArtifactCreated?: (artifact: { id: string; title: string; summary: string; body: string }) => void;
  }) {
  if (child.joinedAt) return 'ALREADY_JOINED';
  if (child.parentRunId !== run.id || child.ownerId !== run.ownerId || child.conversationId !== run.conversationId) return 'STALE';
  const result = childResultV1Schema.safeParse(child.result);
  const passages = currentPacket ? analystPassages(currentPacket) : [];
  const decision = validateChildResult(child.binding, child.result, {
    taskId: child.id, childStatus: child.status, childCancelled: Boolean(child.cancelRequestId),
    ownerId: run.ownerId, parentRunId: run.id, conversationId: run.conversationId, parentEpoch: run.workflowEpoch,
    revision: child.revision, workflowEpoch: child.workflowEpoch, writerGeneration: generation, goalHash: run.goalHash,
    contextHash: run.contextHash, purpose: child.purpose, profileVersion: run.profileVersion, now: now.toISOString(),
    parentActive: run.status === 'RUNNING' && child.writerGeneration === generation && run.writerGeneration === generation
      && run.payloadExpiresAt > now && child.deliveryUntil > now && !run.tombstonedAt && !child.tombstonedAt,
    rightsValid: currentPacket?.packetHash === child.contextHash && currentPacket.ownerId === child.ownerId,
    sourceRefIds: passages.map(p => p.sourceRef.refId),
  });
  if (decision !== 'ACCEPT' || !result.success || !result.data.artifact || !child.resultRevision || !child.resultHash
    || serviceBodyHash(result.data) !== child.resultHash) return 'STALE';
  const payload = {
    ...result.data.artifact,
    limitations: result.data.limitations,
    ...(result.data.criterionVerification ? { criterionVerification: result.data.criterionVerification } : {}),
    ...(result.data.recommendation ? { recommendation: result.data.recommendation } : {}),
    ...(result.data.optionLabels ? { optionLabels: result.data.optionLabels } : {}),
  };
  const sourceRefs = result.data.sourceRefIds.map(id => passages.find(p => p.sourceRef.refId === id)!.sourceRef);
  const created = await tx.aiUnifiedArtifact.create({ data: {
    ownerId: run.ownerId, conversationId: run.conversationId, parentRunId: run.id, childTaskId: child.id,
    kind: 'KNOWLEDGE_ANALYSIS', goalHash: run.goalHash, contextHash: run.contextHash, payload, sourceRefs,
    resultRevision: child.resultRevision, resultHash: child.resultHash, payloadExpiresAt: child.payloadExpiresAt,
    metadataExpiresAt: child.metadataExpiresAt,
  } });
  options?.onArtifactCreated?.({
    id: created.id,
    title: result.data.artifact.title,
    summary: result.data.artifact.summary,
    body: result.data.artifact.body,
  });
  await tx.aiChildTask.update({ where: { id: child.id }, data: { joinedAt: now } });
  if (!options?.keepParentRunning) {
    await tx.aiUnifiedRun.update({ where: { id: run.id }, data: { status: 'COMPLETED' } });
  }
  return 'JOINED';
}
