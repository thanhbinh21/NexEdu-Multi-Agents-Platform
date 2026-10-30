#!/usr/bin/env node

import { spawn } from 'node:child_process';
import { resolveDevelopmentTarget, targetEnvironment, verifyDevelopmentTarget } from './lib/development-targets.mjs';

const separator = process.argv.indexOf('--');
const options = separator < 0 ? process.argv.slice(2) : process.argv.slice(2, separator);
const command = separator < 0 ? [] : process.argv.slice(separator + 1);
const serviceIndex = options.indexOf('--service');
const service = serviceIndex < 0 ? undefined : options[serviceIndex + 1];
const migrationTarget = options.includes('--migration-target');
if (!service || command.length === 0 || (migrationTarget && service !== 'ai')) {
  process.stderr.write('Usage: node ../../scripts/with-development-database.mjs --service <owner> [--migration-target (AI only)] -- <command> [args...]\n');
  process.exit(2);
}

try {
  const target = resolveDevelopmentTarget(service, { useMigrationTarget: migrationTarget });
  await verifyDevelopmentTarget(target);
  const child = spawn(command[0], command.slice(1), {
    cwd: process.cwd(),
    env: targetEnvironment(target),
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  child.on('error', (error) => {
    process.stderr.write(`[database-command] unable to start ${command[0]}: ${error.message}\n`);
    process.exitCode = 1;
  });
  child.on('exit', (code, signal) => {
    process.exitCode = code ?? (signal ? 1 : 0);
  });
} catch (error) {
  process.stderr.write(`[database-command] ${error instanceof Error ? error.message : 'target validation failed'}\n`);
  process.exit(1);
}
