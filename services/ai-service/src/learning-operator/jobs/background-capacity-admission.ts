import type { ResearchCapacityPolicyV1 } from '@lms/types';
import type { Prisma } from '../../generated/prisma/index.js';

const ACTIVE_RESEARCH_ROOT_STATUSES = ['QUEUED', 'PLANNING', 'COLLECTING', 'VERIFYING', 'SYNTHESIZING'];

export type BackgroundRootCounts = { global: number; actor: number };

export async function countOutstandingBackgroundRoots(
  tx: Pick<Prisma.TransactionClient, 'researchTask' | 'aiUnifiedRun'>,
  ownerId: string,
): Promise<BackgroundRootCounts> {
  const unifiedRootWhere = {
    status: 'RUNNING',
    children: { some: { kind: 'KNOWLEDGE_ANALYST' } },
  };
  const [globalResearch, actorResearch] = await Promise.all([
    tx.researchTask.count({ where: { status: { in: ACTIVE_RESEARCH_ROOT_STATUSES } } }),
    tx.researchTask.count({ where: { ownerId, status: { in: ACTIVE_RESEARCH_ROOT_STATUSES } } }),
  ]);
  const [globalUnified, actorUnified] = typeof tx.aiUnifiedRun?.count === 'function'
    ? await Promise.all([
      tx.aiUnifiedRun.count({ where: unifiedRootWhere }),
      tx.aiUnifiedRun.count({ where: { ...unifiedRootWhere, ownerId } }),
    ])
    : [0, 0];
  return { global: globalResearch + globalUnified, actor: actorResearch + actorUnified };
}

export function exceedsBackgroundCapacity(counts: BackgroundRootCounts, policy: ResearchCapacityPolicyV1): boolean {
  return counts.global >= policy.maxOutstandingResearch || counts.actor >= policy.maxOutstandingResearchPerActor;
}
