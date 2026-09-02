#!/usr/bin/env node
/**
 * Prep local dev: free only the ports owned by the requested runtime scope and
 * remove the Next.js dev lock when the web scope is selected.
 * Usage: node scripts/prepare-dev.mjs [--scope web|services|ops-evidence|all]
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const killScript = path.join(root, 'scripts', 'kill-dev-ports.mjs');
const nextLock = path.join(root, 'apps', 'web-client', '.next', 'dev', 'lock');

const PORT_SCOPES = {
  web: [3000],
  services: [3001, 3002, 3003, 3004, 3005, 3006],
  'ops-evidence': [3008],
  all: [3000, 3001, 3002, 3003, 3004, 3005, 3006, 3007, 3008, 3101],
};

function getScope() {
  const value = process.argv.find((arg) => arg.startsWith('--scope='))?.slice('--scope='.length)
    || (process.argv.includes('--scope') ? process.argv[process.argv.indexOf('--scope') + 1] : undefined)
    || 'all';
  if (!Object.hasOwn(PORT_SCOPES, value)) {
    console.error(`Unknown dev scope "${value}". Use one of: ${Object.keys(PORT_SCOPES).join(', ')}`);
    process.exit(2);
  }
  return value;
}

const scope = getScope();
const ports = PORT_SCOPES[scope];

const kill = spawnSync(process.execPath, [killScript, ...ports.map((port) => `--port=${port}`)], { stdio: 'inherit' });
if (kill.status !== 0 && kill.status !== null) {
  process.exit(kill.status);
}

try {
  if (scope === 'web' || scope === 'all') {
    if (fs.existsSync(nextLock)) {
      fs.unlinkSync(nextLock);
      console.log(`Removed Next.js lock: ${nextLock}`);
    }
  }
} catch (err) {
  console.warn(`Could not remove Next lock: ${err instanceof Error ? err.message : err}`);
}
