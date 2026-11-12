#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { webRuntimeEnvironment } from '../lib/runtime-environment.mjs';
const separator = process.argv.indexOf('--');
const command = separator < 0 ? [] : process.argv.slice(separator + 1);
if (!command.length) {
  process.stderr.write('Usage: node scripts/development/with-web-environment.mjs -- <command> [args...]\n');
  process.exit(2);
}
const child = spawn(command[0], command.slice(1), {
  cwd: process.cwd(), env: webRuntimeEnvironment(), stdio: 'inherit', shell: process.platform === 'win32',
});
child.on('error', () => { process.stderr.write('Unable to start Web command.\n'); process.exitCode = 1; });
child.on('exit', (code, signal) => { process.exitCode = code ?? (signal ? 1 : 0); });
process.on('SIGINT', () => child.kill('SIGINT'));
process.on('SIGTERM', () => child.kill('SIGTERM'));
