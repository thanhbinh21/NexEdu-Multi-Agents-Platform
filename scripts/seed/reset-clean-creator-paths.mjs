#!/usr/bin/env node
import assert from 'node:assert/strict';
import { openSeedState } from './clean-creator-path-state.mjs';
import { creatorId, seedUuid } from './clean-creator-path-data.mjs';

// Lifecycle cleanup retains private Content, learner pins, receipts and accounting history.
async function main() {
  const args = process.argv.slice(2).filter(arg => arg !== '--');
  assert(args.every(arg => ['--dry-run', '--apply'].includes(arg)) && !(args.includes('--apply') && args.includes('--dry-run')), 'Use --dry-run or --apply.');
  const { data, runtime, catalog, findPath } = await openSeedState();
  try {
    const plan = [];
    for (const item of data.creatorPaths) {
      const row = await findPath(item);
      if (row && row.status !== 'ARCHIVED') plan.push({ item, row });
    }
    console.log(JSON.stringify({ mode: args.includes('--apply') ? 'ARCHIVE' : 'DRY_RUN', pathIds: plan.map(({ row }) => row.id), retained: ['private Content', 'accounts', 'versions', 'learner progress', 'receipts', 'orders', 'payments'] }));
    if (!args.includes('--apply')) return;
    for (const { item, row } of plan) {
      const creator = data.creators.find(creator => creator.key === item.creatorKey);
      const token = await runtime.login(creator.email, 'CREATOR', creatorId(creator.key));
      await runtime.api(token, `/course/api/creator/learning-paths/${row.id}/archive`, 'POST', {
        commandId: seedUuid(`${data.datasetId}:reset:${item.key}:${row.draftRevision}:${row.updatedAt.toISOString()}`), expectedRevision: row.draftRevision,
        reason: 'Lưu trữ bộ demo hư cấu theo đúng phạm vi JSON; giữ lịch sử học và giao dịch.',
      });
    }
    console.log(JSON.stringify({ archivedPaths: plan.length }));
  } finally { await catalog.$disconnect(); }
}
main().catch(error => { console.error(error instanceof assert.AssertionError ? error.message : 'Archive stopped; internal details omitted.'); process.exitCode = 1; });
