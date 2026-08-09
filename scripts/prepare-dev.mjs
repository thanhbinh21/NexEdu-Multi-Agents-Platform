#!/usr/bin/env node
/**
 * Prep local dev: free common ports + remove Next.js dev lock if present.
 * Usage: node scripts/prepare-dev.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const killScript = path.join(root, 'scripts', 'kill-dev-ports.mjs');
const nextLock = path.join(root, 'apps', 'web-client', '.next', 'dev', 'lock');

const kill = spawnSync(process.execPath, [killScript], { stdio: 'inherit' });
if (kill.status !== 0 && kill.status !== null) {
  process.exit(kill.status);
}

try {
  if (fs.existsSync(nextLock)) {
    fs.unlinkSync(nextLock);
    console.log(`Removed Next.js lock: ${nextLock}`);
  }
} catch (err) {
  console.warn(`Could not remove Next lock: ${err instanceof Error ? err.message : err}`);
}
