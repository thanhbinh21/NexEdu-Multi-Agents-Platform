import '../lib/load-env.js';
import { PrismaClient } from '../generated/prisma/index.js';
import { validateGoalPackReadiness } from '../modules/legacy-compat/goal-pack/goal-pack.controller.js';

const prisma = new PrismaClient();

/**
 * Canonical development pack keys for the Phase 20 readiness check. This is
 * intentionally a verifier, not a seed: it never creates, rewrites or
 * deletes content and it does not fabricate Learning Service producer rows.
 */
const REQUIRED_PACK_KEYS = [
  'GOAL_BACKEND_RETRY_REASONING',
  'GOAL_AUTH_SESSION_BOUNDARIES',
  'GOAL_SQL_QUERY_REASONING',
  'GOAL_FRONTEND_ASYNC_RECOVERY',
] as const;

async function main(): Promise<void> {
  const packs = await prisma.goalLearningPack.findMany({
    where: { key: { in: [...REQUIRED_PACK_KEYS] } },
    include: {
      versions: {
        where: { status: 'PUBLISHED' },
        orderBy: { version: 'desc' },
        take: 1,
        include: { units: { orderBy: { order: 'asc' } } },
      },
    },
  });
  const byKey = new Map(packs.map((pack) => [pack.key, pack]));
  const results = REQUIRED_PACK_KEYS.map((key) => {
    const pack = byKey.get(key);
    const version = pack?.versions[0];
    if (!pack || !version) return { key, status: 'MISSING_PUBLISHED_VERSION' as const };
    const error = validateGoalPackReadiness({
      targetClaims: version.targetClaims,
      requirements: version.requirements,
      units: version.units,
    });
    return {
      key,
      status: error ? 'NOT_READY' as const : 'READY' as const,
      versionId: version.id,
      version: version.version,
      unitCount: version.units.length,
      reason: error ?? undefined,
    };
  });
  const ready = results.every((result) => result.status === 'READY');
  console.log(JSON.stringify({
    status: ready ? 'READY' : 'NOT_READY',
    checkedAt: new Date().toISOString(),
    packs: results,
    boundary: 'Course-local structure/source check only; producer definitions and UI runtime remain separate gates.',
  }));
  if (!ready) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
