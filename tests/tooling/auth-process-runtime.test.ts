import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createAuthProcessRuntime } from '../../scripts/development/auth-process-runtime.mjs';

const repositoryRoot = path.resolve(import.meta.dirname, '../..');

function isAlive(pid: number | undefined) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== 'ESRCH';
  }
}

async function stopFixture(child: ReturnType<typeof spawn>) {
  if (child.exitCode !== null || child.signalCode !== null || !child.pid) return;
  child.kill('SIGTERM');
  await Promise.race([once(child, 'exit'), new Promise((resolve) => setTimeout(resolve, 2_000))]);
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGKILL');
    await Promise.race([once(child, 'exit'), new Promise((resolve) => setTimeout(resolve, 2_000))]);
  }
}

async function getEphemeralPort() {
  const server = net.createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = (server.address() as import('node:net').AddressInfo).port;
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

describe('Auth process runtime adapter', () => {
  it('probes the process-only /livez endpoint on an ephemeral test port', async () => {
    const requests: string[] = [];
    const server = http.createServer((request, response) => {
      requests.push(request.url ?? '');
      response.writeHead(request.url === '/livez' ? 200 : 503, { 'content-type': 'application/json' });
      response.end('{"success":true}');
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const port = (server.address() as import('node:net').AddressInfo).port;
    const runtime = createAuthProcessRuntime({
      root: repositoryRoot,
      command: process.execPath,
      args: [],
      port,
      env: { ...process.env, NODE_ENV: 'development' },
    });

    try {
      await expect(runtime.probeLiveness()).resolves.toBe(true);
      expect(requests).toEqual(['/livez']);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
    await expect(runtime.probeLiveness()).resolves.toBe(false);
  });

  it('cleans a three-level startup tree and leaves unrelated processes alone', async () => {
    const fixtureDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nexedu-auth-runtime-'));
    const leafPidPath = path.join(fixtureDir, 'owned-leaf.pid');
    const exitSignalPath = path.join(fixtureDir, 'exit-app');
    const leafScriptPath = path.join(fixtureDir, 'leaf.cjs');
    const middleScriptPath = path.join(fixtureDir, 'middle.cjs');
    const parentScriptPath = path.join(fixtureDir, 'parent.cjs');
    const wrapperScriptPath = path.join(fixtureDir, 'wrapper.cjs');
    const port = await getEphemeralPort();
    await fs.writeFile(leafScriptPath, [
      "const fs = require('node:fs');",
      `const signalPath = ${JSON.stringify(exitSignalPath)};`,
      'const timer = setInterval(() => { if (fs.existsSync(signalPath)) { clearInterval(timer); process.exit(0); } }, 5);',
    ].join('\n'));
    await fs.writeFile(middleScriptPath, [
      "const { spawn } = require('node:child_process');",
      "const fs = require('node:fs');",
      'setTimeout(() => {',
      `  const leaf = spawn(process.execPath, [${JSON.stringify(leafScriptPath)}], { stdio: 'inherit' });`,
      '  leaf.unref();',
      '  leaf.once("exit", () => process.exit(0));',
      `  fs.writeFileSync(${JSON.stringify(leafPidPath)}, String(leaf.pid));`,
      // Windows takes two PowerShell/CIM snapshots before it can identify the wrapper.
      `}, ${process.platform === 'win32' ? 6500 : 2200});`,
      'setInterval(() => {}, 1000);',
    ].join('\n'));
    await fs.writeFile(parentScriptPath, [
      "const { spawn } = require('node:child_process');",
      `const child = spawn(process.execPath, [${JSON.stringify(middleScriptPath)}], { stdio: 'inherit' });`,
      'child.unref();',
      'child.once("exit", () => process.exit(0));',
      'setInterval(() => {}, 1000);',
    ].join('\n'));
    await fs.writeFile(wrapperScriptPath, [
      "const { spawn } = require('node:child_process');",
      `const child = spawn(process.execPath, [${JSON.stringify(parentScriptPath)}], { stdio: 'inherit' });`,
      'child.unref();',
      'child.once("exit", () => process.exit(0));',
      'setInterval(() => {}, 1000);',
    ].join('\n'));
    const runtime = createAuthProcessRuntime({
      root: repositoryRoot,
      command: process.execPath,
      args: [wrapperScriptPath],
      cwd: repositoryRoot,
      env: { ...process.env, NODE_ENV: 'development' },
      port,
    });
    const ownedRoot = runtime.spawnAuth();
    const unrelated = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000);'], { stdio: 'ignore' });
    let ownedLeafPid: number | undefined;

    try {
      const markerDeadline = Date.now() + (process.platform === 'win32' ? 12_000 : 5_000);
      while (!ownedLeafPid && Date.now() < markerDeadline) {
        try { ownedLeafPid = Number(await fs.readFile(leafPidPath, 'utf8')); }
        catch { await new Promise((resolve) => setTimeout(resolve, 50)); }
      }
      expect(ownedLeafPid).toBeGreaterThan(0);
      await fs.writeFile(exitSignalPath, 'exit');
      // The app and each wrapper ancestor now exit concurrently with tree cleanup.
      await runtime.stopOwnedTree(ownedRoot, 'SIGTERM');
      await runtime.waitForProcessExit(ownedRoot);
      expect(isAlive(ownedLeafPid)).toBe(false);
      expect(unrelated.exitCode).toBeNull();
      expect(unrelated.signalCode).toBeNull();
      expect(isAlive(unrelated.pid)).toBe(true);
    } finally {
      await stopFixture(unrelated);
      if (ownedLeafPid && isAlive(ownedLeafPid)) {
        try { await runtime.stopOwnedTree(ownedRoot, 'SIGKILL'); }
        catch { /* preserve the failed ownership assertion instead of signaling an unchecked PID */ }
        if (isAlive(ownedLeafPid)) {
          throw new Error(`Owned process cleanup is incomplete; PID ${ownedLeafPid}; marker ${leafPidPath}`);
        }
      }
      if (ownedRoot.exitCode === null && ownedRoot.signalCode === null) {
        try { await runtime.stopOwnedTree(ownedRoot, 'SIGKILL'); }
        catch { throw new Error(`Owned wrapper cleanup is incomplete; PID ${ownedRoot.pid}; marker ${leafPidPath}`); }
      }
      await fs.unlink(leafPidPath).catch(() => {});
      await fs.unlink(exitSignalPath).catch(() => {});
      await fs.unlink(leafScriptPath).catch(() => {});
      await fs.unlink(middleScriptPath).catch(() => {});
      await fs.unlink(parentScriptPath).catch(() => {});
      await fs.unlink(wrapperScriptPath).catch(() => {});
      await fs.rmdir(fixtureDir).catch(() => {});
    }
  }, 30_000);

});
