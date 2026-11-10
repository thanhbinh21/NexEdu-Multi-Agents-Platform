import { Prisma } from '../../../generated/prisma/index.js';

type PackLockClient = Pick<Prisma.TransactionClient, '$queryRaw'>;

/** Every Pack writer locks the parent before touching versions or Units. */
export async function lockGoalPackByKey(tx: PackLockClient, key: string): Promise<void> {
  // A row lock cannot serialize first creation when the parent does not exist.
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`goal-pack-key:${key}`}, 0))::text`;
  await tx.$queryRaw`
    SELECT id FROM goal_learning_packs WHERE "key" = ${key} FOR UPDATE
  `;
}

export async function lockGoalPackByVersionId(tx: PackLockClient, versionId: string): Promise<void> {
  await tx.$queryRaw`
    SELECT pack.id
    FROM goal_learning_packs AS pack
    JOIN goal_learning_pack_versions AS version ON version.pack_id = pack.id
    WHERE version.id = ${versionId}
    FOR UPDATE OF pack
  `;
}

/** Publication/review locks contribution and exact relation targets in one stable parent order. */
export async function lockGoalPacksByVersionIds(tx: PackLockClient, versionIds: string[]): Promise<void> {
  const ids = [...new Set(versionIds)];
  if (ids.length === 0) return;
  await tx.$queryRaw`
    SELECT pack.id FROM goal_learning_packs AS pack
    WHERE pack.id IN (
      SELECT version.pack_id FROM goal_learning_pack_versions AS version
      WHERE version.id IN (${Prisma.join(ids)})
    )
    ORDER BY pack.id
    FOR UPDATE OF pack
  `;
}
