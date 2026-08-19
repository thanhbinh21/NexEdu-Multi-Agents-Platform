import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const serviceDir = path.resolve(scriptDir, '..');
const apply = process.argv.includes('--apply');

function loadEnvFile(): void {
  const envPath = path.join(serviceDir, '.env');
  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, 'utf-8').split(/\r?\n/)) {
    const match = line.trim().match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match || line.trim().startsWith('#')) continue;
    const key = match[1];
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[key] ??= value;
  }
}

async function main(): Promise<void> {
  loadEnvFile();
  const { PrismaClient } = await import('../src/generated/prisma/index.js');
  const prisma = new PrismaClient();

  try {
    const unpinned = await prisma.order.findMany({
      where: { courseVersionId: null },
      select: { id: true, courseId: true, status: true, createdAt: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const pending = unpinned.filter((order) => order.status === 'PENDING');
    const historical = unpinned.filter((order) => order.status !== 'PENDING');
    const checksum = createHash('sha256')
      .update(unpinned.map((order) => `${order.id}:${order.courseId}:${order.status}`).join('\n'))
      .digest('hex');

    if (apply && pending.length > 0) {
      const result = await prisma.order.updateMany({
        where: { id: { in: pending.map((order) => order.id) }, status: 'PENDING', courseVersionId: null },
        data: {
          status: 'EXPIRED',
          failureReason: 'PHASE2_UNPINNED_LEGACY_ORDER_REQUIRES_NEW_CHECKOUT',
          expiresAt: new Date(),
        },
      });
      if (result.count !== pending.length) {
        throw new Error(`Expected to expire ${pending.length} legacy pending orders, updated ${result.count}`);
      }
    }

    const statusCounts = unpinned.reduce<Record<string, number>>((counts, order) => {
      counts[order.status] = (counts[order.status] || 0) + 1;
      return counts;
    }, {});

    console.log(JSON.stringify({
      mode: apply ? 'APPLY' : 'DRY_RUN',
      unpinnedOrders: unpinned.length,
      legacyPendingToExpire: pending.length,
      historicalQuarantined: historical.length,
      statusCounts,
      checksum,
      policy: 'Never infer a historical checkout version from the current active version.',
    }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[backfill-phase2-orders] failed', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
