#!/usr/bin/env node
/**
 * Free selected monorepo dev ports (cross-platform).
 * Usage: node scripts/kill-dev-ports.mjs [--port=3000] [--port=3001]
 */
import { execSync } from 'node:child_process';
import process from 'node:process';

// Kong owns 8000/8001 through Docker Compose. Killing the Docker proxy here can
// stop the whole engine and makes the normal `pnpm dev` path lose Kafka/Kong.
const DEFAULT_PORTS = [3000, 3001, 3002, 3003, 3004, 3005, 3006, 3007, 3008, 3101];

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
  try {
    const out = execSync(`netstat -ano -p tcp`, { encoding: 'utf8' });
    const pids = [];
    for (const line of out.split(/\r?\n/)) {
      if (!line.includes('LISTENING')) continue;
      // e.g. TCP    0.0.0.0:3000    0.0.0.0:0    LISTENING    1234
      const m = line.match(new RegExp(`:${port}\\s+\\S+\\s+LISTENING\\s+(\\d+)`, 'i'));
      if (m) pids.push(Number(m[1]));
    }
    return unique(pids);
  } catch {
    return [];
  }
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
  } catch {
    // lsof missing or nothing listening
    try {
      const out = execSync(`fuser ${port}/tcp 2>/dev/null`, { encoding: 'utf8' });
      return unique(
        out
          .split(/\s+/)
          .map((s) => Number(s.trim()))
          .filter(Boolean),
      );
    } catch {
      return [];
    }
  }
}

function killPid(pid) {
  if (!pid || pid === process.pid) return;
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /PID ${pid} /F`, { stdio: 'ignore' });
    } else {
      process.kill(pid, 'SIGTERM');
    }
    console.log(`Stopped PID ${pid}`);
  } catch {
    // already gone
  }
}

function main() {
  const isWin = process.platform === 'win32';
  for (const port of getPorts()) {
    const pids = isWin ? pidsOnWindows(port) : pidsOnUnix(port);
    for (const pid of pids) {
      console.log(`Port ${port} held by PID ${pid}`);
      killPid(pid);
    }
  }
  console.log('Done.');
}

main();
