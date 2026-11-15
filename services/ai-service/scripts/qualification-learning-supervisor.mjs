import { spawn } from 'node:child_process';
import { createWriteStream, readFileSync } from 'node:fs';
import { createServer, Socket } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.env.NEXEDU_AI_QUALIFICATION_PARENT_PIPE !== '3') throw new Error('QUALIFICATION_PARENT_CHANNEL_REQUIRED');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const learningEntry = path.join(root, 'services/learning-service/scripts/agent-mvp-preflight-api.mjs');
let learning;
let settled = false;
let stopping;
let stopRequested = false;
let learningDrainConfirmed = false;
let learningOutputBuffer = '';
let lastHeartbeat = Date.now();
let lastParentHeartbeat;
let lastParentHeartbeatAt = Date.now();
const parentPipe = new Socket({ fd: 3, readable: true, writable: false });
const statusPipe = createWriteStream('fd:4', { fd: 4, autoClose: false });
let statusWrites = Promise.resolve();
let statusWriteFailed = false;
const parentPid = Number(process.env.NEXEDU_AI_QUALIFICATION_PARENT_PID);
const heartbeatPath = process.env.NEXEDU_AI_QUALIFICATION_PARENT_HEARTBEAT_FILE;

statusPipe.on('error', () => { statusWriteFailed = true; });

function notify(event, details = {}) {
  const line = `${JSON.stringify({ event, ...details })}\n`;
  statusWrites = statusWrites.then(() => new Promise(resolve => {
    let complete = false;
    const finish = error => {
      if (complete) return;
      complete = true;
      if (error) statusWriteFailed = true;
      resolve();
    };
    try { statusPipe.write(line, finish); }
    catch { finish(true); }
  }));
}

async function assertPortAvailable() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(3006, '127.0.0.1', () => server.close(error => error ? reject(error) : resolve(undefined)));
  }).catch(() => { throw new Error('LEARNING_QUALIFICATION_PORT_BUSY'); });
}

function waitForExit(child) {
  if (child.closed) return Promise.resolve();
  return new Promise(resolve => child.once('close', resolve));
}

async function stopLearning() {
  if (stopping) return stopping;
  stopping = (async () => {
    const child = learning;
    if (!child) return;
    if (child.closed || child.exitCode !== null || child.signalCode !== null) { await waitForExit(child); return; }
    try { child.stdin?.write('STOP\n'); } catch { /* Force termination remains bounded below. */ }
    const exited = await Promise.race([waitForExit(child), new Promise(resolve => setTimeout(resolve, 35_000))]);
    if (exited === undefined && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await waitForExit(child);
  })();
  return stopping;
}

function onParentStop() {
  if (stopRequested) return;
  stopRequested = true;
  clearInterval(heartbeatMonitor);
  parentPipe.pause();
  parentPipe.destroy();
  void stopLearning().catch(() => { process.exitCode = 1; }).finally(async () => {
    await statusWrites;
    if (!learning?.closed || learning.exitCode !== 0 || learning.signalCode !== null || !learningDrainConfirmed || statusWriteFailed) {
      process.exitCode = 1;
    }
    process.exit(process.exitCode ?? 1);
  });
}

parentPipe.setEncoding('utf8');
parentPipe.on('data', chunk => {
  if (chunk.includes('QUALIFICATION_STOP')) onParentStop();
  else if (chunk.includes('QUALIFICATION_HEARTBEAT')) lastHeartbeat = Date.now();
});
parentPipe.once('end', onParentStop);
parentPipe.once('error', onParentStop);
process.once('SIGINT', onParentStop);
process.once('SIGTERM', onParentStop);
const heartbeatMonitor = setInterval(() => {
  let parentAlive = true;
  if (heartbeatPath) {
    try {
      const heartbeat = readFileSync(heartbeatPath, 'utf8').trim();
      if (!heartbeat) parentAlive = false;
      else {
        if (heartbeat !== lastParentHeartbeat) {
          lastParentHeartbeat = heartbeat;
          lastParentHeartbeatAt = Date.now();
        }
        parentAlive = Date.now() - lastParentHeartbeatAt <= 2_000;
      }
    }
    catch { parentAlive = false; }
  } else {
    try { if (Number.isSafeInteger(parentPid) && parentPid > 0) process.kill(parentPid, 0); }
    catch (error) { parentAlive = error?.code !== 'ESRCH'; }
  }
  if (!parentAlive || Date.now() - lastHeartbeat > 2_000) onParentStop();
}, 250);
heartbeatMonitor.unref();

try {
  await assertPortAvailable();
  learning = spawn(process.execPath, [learningEntry], {
    cwd: path.join(root, 'services/learning-service'),
    env: process.env,
    stdio: ['pipe', 'pipe', 'ignore'],
    windowsHide: true,
  });
  learning.closed = false;
  learning.once('close', () => { learning.closed = true; });
  learning.stdout.setEncoding('utf8');
  learning.stdout.on('data', chunk => {
    learningOutputBuffer += chunk;
    if (Buffer.byteLength(learningOutputBuffer, 'utf8') > 16_384) {
      process.exitCode = 1;
      if (!settled) { settled = true; notify('FAILED'); }
      return;
    }
    const lines = learningOutputBuffer.split(/\r?\n/u);
    learningOutputBuffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!settled && line.includes('MVP_PREFLIGHT_LEARNING_READY')) {
        settled = true;
        notify('READY');
      }
      if (!line.includes('MVP_PREFLIGHT_LEARNING_STOPPED')) continue;
      try {
        const stopped = JSON.parse(line);
        learningDrainConfirmed = stopped.event === 'MVP_PREFLIGHT_LEARNING_STOPPED' && stopped.drained === true;
        notify('STOPPED', { drained: learningDrainConfirmed,
          ...(typeof stopped.reason === 'string' ? { reason: stopped.reason } : {}) });
      } catch { learningDrainConfirmed = false; }
    }
  });
  learning.once('error', () => {
    if (!settled) { settled = true; notify('FAILED'); }
  });
  learning.once('close', (code, signal) => {
    if (!settled) { settled = true; notify('FAILED'); }
    const childExitCode = code ?? 1;
    process.exitCode = childExitCode === 0 && learningDrainConfirmed ? 0 : 1;
    notify('EXITED', { exitCode: process.exitCode, drained: learningDrainConfirmed,
      ...(signal ? { signal } : {}) });
  });
} catch {
  notify('FAILED');
  process.exitCode = 1;
}
