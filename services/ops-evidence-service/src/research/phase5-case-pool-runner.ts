import { createPhase5PublicCasePool } from './phase5-case-pool.js';

if (process.argv[1]?.endsWith('phase5-case-pool-runner.ts')) {
  process.stdout.write(`${JSON.stringify(createPhase5PublicCasePool(), null, 2)}\n`);
}
