#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ports = [3000, 3001, 3002, 3003, 3004, 3006, 3007];

const killResult = spawnSync(
  process.execPath,
  [path.join(root, 'scripts/development/kill-dev-ports.mjs'), ...ports.map((port) => `--port=${port}`)],
  { cwd: root, stdio: 'inherit' },
);
if (killResult.status !== 0) process.exit(killResult.status ?? 1);

const assertResult = spawnSync(
  process.execPath,
  [path.join(root, 'scripts/development/assert-compose-project.mjs')],
  { cwd: root, stdio: 'inherit' },
);
if (assertResult.status !== 0) process.exit(assertResult.status ?? 1);

const composeResult = spawnSync(
  'docker',
  ['compose', '-p', 'nexedu', 'stop'],
  { cwd: root, stdio: 'inherit' },
);
process.exit(composeResult.status ?? 0);
