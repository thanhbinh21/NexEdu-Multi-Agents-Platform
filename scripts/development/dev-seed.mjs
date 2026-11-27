#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveDevelopmentTargets, verifyDevelopmentTargets } from '../lib/development-targets.mjs';
import { loadDevelopmentIdentityEnv } from '../lib/development-identities.cjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
const resetRuntime = process.argv.includes('--reset-runtime');

loadDevelopmentIdentityEnv();
await verifyDevelopmentTargets(resolveDevelopmentTargets());

function run(script) {
  const args = ['exec', 'tsx', '--tsconfig', 'services/catalog-service/tsconfig.json', script];
  if (resetRuntime) args.push('--reset-runtime');
  const result = spawnSync(pnpm, args, {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'development' },
    shell: process.platform === 'win32',
  });
  if (result.error) console.error(`[dev:seed] ${result.error.message}`);
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

console.log(`[dev:seed] canonical 10-course catalog and development scenarios`);
run('scripts/seed/canonical-development.ts');
console.log(`[dev:seed] goal packs and learning definitions`);
run('scripts/seed/canonical.ts');
console.log(`[dev:seed] public Community fixtures`);
run('scripts/seed/community.ts');
console.log(`[dev:seed] development data ready`);
