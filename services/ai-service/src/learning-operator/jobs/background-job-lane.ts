import type { Prisma } from '../../generated/prisma/index.js';

export async function readBackgroundTransportLane(tx: Prisma.TransactionClient): Promise<'DATABASE' | 'KAFKA' | null> {
  const [authority] = await tx.$queryRaw<Array<{ lane: string }>>`
    SELECT background_transport_lane AS lane FROM ai_runtime_authorities WHERE id = 'ai' FOR SHARE
  `;
  const lane = authority?.lane;
  return lane === 'DATABASE' || lane === 'KAFKA' ? lane : null;
}

export function allowsBackgroundClaim(lane: string | null, hasBackgroundJob: boolean): boolean {
  return lane === (hasBackgroundJob ? 'KAFKA' : 'DATABASE');
}
