#!/usr/bin/env node

import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';

function run(command, args) {
  console.log(`[dev:services] ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', env: process.env, shell: process.platform === 'win32' && command.endsWith('.cmd') });
  if (result.error) {
    console.error(`[dev:services] ${result.error.message}`);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run(process.execPath, ['scripts/assert-development-env.mjs']);

// Reuse the repository's existing infrastructure, database and migration flow.
run(pnpm, ['docker:up']);
run(pnpm, ['warmup:db']);
run(pnpm, ['prisma:migrate:deploy:core']);
run(pnpm, ['prisma:generate:core']);
run(pnpm, ['build:shared']);
run(process.execPath, ['scripts/prepare-dev.mjs', '--scope', 'services']);

const filters = [
  '@lms/auth-service',
  '@lms/course-service',
  '@lms/learning-service',
  '@lms/media-service',
  '@lms/notification-service',
  '@lms/payment-service',
].flatMap((filter) => ['--filter', filter]);

const child = spawn(pnpm, ['exec', 'turbo', 'run', 'dev', '--concurrency=7', ...filters], {
  cwd: root,
  stdio: 'inherit',
  env: process.env,
  shell: process.platform === 'win32',
});

const stop = (signal) => {
  if (!child.killed) child.kill(signal);
};
process.on('SIGINT', () => stop('SIGINT'));
process.on('SIGTERM', () => stop('SIGTERM'));
child.on('exit', (code, signal) => {
  process.exit(code ?? (signal ? 1 : 0));
});
