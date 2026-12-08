#!/usr/bin/env node
/**
 * Prep local dev: fail if a selected runtime port is already in use.
 * This check leaves existing processes and the Next.js lock untouched.
 * Usage: node scripts/development/prepare-dev.mjs [--scope web|services|all]
 */
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const killScript = path.join(root, 'scripts', 'development', 'kill-dev-ports.mjs');
const nextLock = path.join(root, 'apps', 'web-client', '.next', 'dev', 'lock');

const PORT_SCOPES = {
  web: [3000],
  services: [3001, 3002, 3003, 3004, 3006, 3007],
  all: [3000, 3001, 3002, 3003, 3004, 3006, 3007, 3101],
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
const ports = PORT_SCOPES[scope].filter((port) => port !== 3007 || !process.argv.includes('--without-ai'));

if ((scope === 'web' || scope === 'all') && fs.existsSync(nextLock)) {
  console.error(`Next.js development lock exists at ${nextLock}; startup leaves it untouched. Confirm no Web process is active before removing a stale lock manually.`);
  process.exit(1);
}

const check = spawnSync(process.execPath, [killScript, '--check', ...ports.map((port) => `--port=${port}`)], { stdio: 'inherit' });
if (check.error) {
  console.error(`Could not check development ports: ${check.error.message}`);
  process.exit(1);
}
if (check.status !== 0) process.exit(check.status ?? 1);

if (scope === 'web' || scope === 'all') {
  for (const name of ['cache', 'server', 'static', 'types']) {
    const directory = path.join(root, 'apps', 'web-client', '.next', 'dev', name);
    if (!fs.existsSync(directory)) continue;
    fs.rmSync(directory, { recursive: true, force: true });
    console.log(`[prepare-dev] cleared previous Next.js dev output: ${path.relative(root, directory)}`);
  }
  console.log('[prepare-dev] Next.js dev cache checked; trace and logs retained.');
}
