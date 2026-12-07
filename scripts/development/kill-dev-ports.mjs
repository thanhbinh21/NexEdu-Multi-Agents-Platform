#!/usr/bin/env node
/**
 * Explicitly free selected monorepo dev ports (cross-platform).
 * Use --check for a read-only conflict check that never stops a process.
 * Usage: node scripts/development/kill-dev-ports.mjs [--port=3000] [--port=3001]
 *        node scripts/development/kill-dev-ports.mjs --check [--port=3000]
 */
import { execSync } from 'node:child_process';
import process from 'node:process';

// Kong owns 8000/8001 through Docker Compose. Killing the Docker proxy here can
// stop the whole engine and makes the normal `pnpm dev` path lose Kafka/Kong.
const DEFAULT_PORTS = [3000, 3001, 3002, 3003, 3004, 3006, 3007, 3101];

function getPorts() {
  const requested = process.argv
    .filter((arg) => arg.startsWith('--port='))
    .map((arg) => Number(arg.slice('--port='.length)));
  return unique(requested.length > 0 ? requested : DEFAULT_PORTS);
}

function unique(nums) {
  return [...new Set(nums.filter((n) => Number.isFinite(n) && n > 0))];
}

function pidsOnWindows(port) {
  const out = execSync('netstat -ano -p tcp', { encoding: 'utf8' });
  const pids = [];
  for (const line of out.split(/\r?\n/)) {
    if (!line.includes('LISTENING')) continue;
    // e.g. TCP    0.0.0.0:3000    0.0.0.0:0    LISTENING    1234
    const m = line.match(new RegExp(`:${port}\\s+\\S+\\s+LISTENING\\s+(\\d+)`, 'i'));
    if (m) pids.push(Number(m[1]));
  }
  return unique(pids);
}

function pidsOnUnix(port) {
  try {
    const out = execSync(`lsof -ti tcp:${port} -sTCP:LISTEN`, { encoding: 'utf8' });
    return unique(
      out
        .split(/\s+/)
        .map((s) => Number(s.trim()))
        .filter(Boolean),
    );
  } catch (lsofError) {
    if (lsofError?.status === 1) return [];
    if (lsofError?.status !== 127 && lsofError?.code !== 'ENOENT') throw lsofError;
    try {
      const out = execSync(`fuser ${port}/tcp 2>/dev/null`, { encoding: 'utf8' });
      return unique(
        out
          .split(/\s+/)
          .map((s) => Number(s.trim()))
          .filter(Boolean),
      );
    } catch (fuserError) {
      if (fuserError?.status === 1) return [];
      throw fuserError;
    }
  }
}

function isPidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function waitBrieflyForExit(pid, timeoutMs = 1500) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!isPidAlive(pid)) return true;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  }
  return !isPidAlive(pid);
}

function killPid(pid) {
  if (!pid || pid === process.pid) return;
  try {
    if (process.platform === 'win32') {
      try {
        execSync(`taskkill /PID ${pid} /T`, { stdio: 'ignore' });
      } catch {
        // Ignore if graceful signal unsupported for non-console process
      }
      if (!waitBrieflyForExit(pid, 1500)) {
        execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' });
      }
    } else {
      process.kill(pid, 'SIGTERM');
      if (!waitBrieflyForExit(pid, 1500)) {
        process.kill(pid, 'SIGKILL');
      }
    }
    console.log(`Stopped PID ${pid}`);
  } catch {
    // already gone
  }
}

function main() {
  const isWin = process.platform === 'win32';
  const checkOnly = process.argv.includes('--check');
  const conflicts = [];
  for (const port of getPorts()) {
    let pids;
    try {
      pids = isWin ? pidsOnWindows(port) : pidsOnUnix(port);
    } catch (error) {
      console.error(`[dev:ports] Could not inspect port ${port}: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
      return;
    }
    for (const pid of pids) {
      console.log(`Port ${port} held by PID ${pid}`);
      if (checkOnly) conflicts.push({ port, pid });
      else killPid(pid);
    }
  }
  if (checkOnly && conflicts.length > 0) {
    console.error('[dev:ports] Existing processes own requested ports; startup did not stop them. Stop only a process you own, then retry.');
    process.exitCode = 1;
    return;
  }
  if (checkOnly) {
    console.log('Selected ports are free.');
    return;
  }
  console.log('Done.');
}

main();
