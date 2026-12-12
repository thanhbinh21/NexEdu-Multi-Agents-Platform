import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { EventEmitter, once } from 'node:events';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ownerCommandEnvironment, serviceOrchestrationEnvironment, webRuntimeEnvironment } from '../../scripts/lib/runtime-environment.mjs';
import { createAuthDevelopmentSupervisor } from '../../scripts/development/auth-supervisor.mjs';

const { spawnSyncMock } = vi.hoisted(() => ({ spawnSyncMock: vi.fn() }));

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return { ...actual, spawnSync: spawnSyncMock };
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  spawnSyncMock.mockReset();
  vi.restoreAllMocks();
});

function createAuthChild(pid: number) {
  return Object.assign(new EventEmitter(), {
    pid,
    killed: false,
    exitCode: null as number | null,
    signalCode: null as NodeJS.Signals | null,
    kill: vi.fn(),
  });
}

async function advanceAuthTimers(ms: number) {
  await vi.advanceTimersByTimeAsync(ms);
  for (let turn = 0; turn < 8; turn += 1) await Promise.resolve();
}

describe('Auth development recovery supervisor', () => {
  it('waits for Auth port release before a bounded restart after an outer exit', async () => {
    vi.useFakeTimers();
    const fixtures = [createAuthChild(101), createAuthChild(102)];
    let nextChild = 0;
    const operationOrder: string[] = [];
    const spawnAuth = vi.fn(() => {
      operationOrder.push('spawn');
      return fixtures[nextChild++]!;
    });
    const verifyAuthTarget = vi.fn().mockImplementation(() => { operationOrder.push('verify-target'); });
    const events: Array<{ event: string; metadata: Record<string, unknown> }> = [];
    let releasePort!: (released: boolean) => void;
    const waitForPortRelease = vi.fn()
      .mockImplementationOnce(() => {
        operationOrder.push('port-release-check');
        return new Promise<boolean>(resolve => { releasePort = resolve; });
      })
      .mockResolvedValue(true);
    const stopOwnedTree = vi.fn().mockImplementation(async (child) => {
      operationOrder.push('stop-owned-tree');
      child.exitCode = 0;
      child.emit('exit', 0, 'SIGINT');
    });
    const waitForProcessExit = vi.fn().mockImplementation(async () => { operationOrder.push('wait-process-exit'); });
    const supervisor = createAuthDevelopmentSupervisor({
      spawnAuth,
      probeLiveness: vi.fn().mockResolvedValue(true),
      verifyAuthTarget,
      stopOwnedTree,
      waitForProcessExit,
      waitForPortRelease,
      onEvent: (event, metadata) => events.push({ event, metadata }),
      policy: { startupGraceMs: 1_000, pollIntervalMs: 10, unhealthyGraceMs: 30, restartDelaysMs: [20], maxRestarts: 1, stableForMs: 60_000 },
    });

    await supervisor.start();
    fixtures[0]!.exitCode = 0;
    fixtures[0]!.emit('exit', 0, null);
    await advanceAuthTimers(0);
    expect(waitForPortRelease).toHaveBeenCalledOnce();
    expect(spawnAuth).toHaveBeenCalledOnce();

    releasePort(true);
    await advanceAuthTimers(20);
    expect(spawnAuth).toHaveBeenCalledTimes(2);
    expect(verifyAuthTarget).toHaveBeenCalledTimes(2);
    expect(operationOrder.slice(2, 5)).toEqual(['stop-owned-tree', 'wait-process-exit', 'port-release-check']);
    expect(operationOrder.slice(5, 7)).toEqual(['verify-target', 'spawn']);
    expect(events).toContainEqual({
      event: 'SERVICE_RECOVERY_SCHEDULED',
      metadata: expect.objectContaining({ service: '@lms/auth-service', role: 'api', attempt: 1, delayMs: 20 }),
    });
    expect(stopOwnedTree).toHaveBeenCalledOnce();
    await supervisor.stop('SIGINT');
  });

  it('does not recycle a live watcher for a brief compile outage, but recovers a sustained liveness loss', async () => {
    vi.useFakeTimers();
    const fixtures = [createAuthChild(201), createAuthChild(202)];
    let nextChild = 0;
    let live = true;
    const spawnAuth = vi.fn(() => fixtures[nextChild++]!);
    const events: string[] = [];
    const stopOwnedTree = vi.fn().mockImplementation(async (child) => {
      child.exitCode = 1;
      child.emit('exit', 1, null);
    });
    const supervisor = createAuthDevelopmentSupervisor({
      spawnAuth,
      probeLiveness: vi.fn(async () => live),
      verifyAuthTarget: vi.fn().mockResolvedValue(undefined),
      stopOwnedTree,
      waitForProcessExit: vi.fn().mockResolvedValue(undefined),
      waitForPortRelease: vi.fn().mockResolvedValue(true),
      onEvent: event => events.push(event),
      policy: { startupGraceMs: 100, pollIntervalMs: 5, unhealthyGraceMs: 40, restartDelaysMs: [5], maxRestarts: 1, stableForMs: 60_000 },
    });

    await supervisor.start();
    await advanceAuthTimers(5);
    expect(supervisor.getStatus()).toBe('live');
    live = false;
    await advanceAuthTimers(15);
    live = true;
    await advanceAuthTimers(15);
    expect(stopOwnedTree).not.toHaveBeenCalled();
    expect(spawnAuth).toHaveBeenCalledOnce();

    live = false;
    await advanceAuthTimers(45);
    if (spawnAuth.mock.calls.length < 2) await advanceAuthTimers(10);
    expect(spawnAuth.mock.calls.length, `${supervisor.getStatus()} events=${events.join(',')}`).toBe(2);
    expect(stopOwnedTree).toHaveBeenCalledOnce();
    await supervisor.stop('SIGINT');
  });

  it('cancels retry on explicit stop and caps permanent outer-command failures', async () => {
    vi.useFakeTimers();
    const pendingFixtures = [createAuthChild(301), createAuthChild(302)];
    let pendingIndex = 0;
    const pendingSpawn = vi.fn(() => pendingFixtures[pendingIndex++]!);
    const pendingEvents: string[] = [];
    const pendingSupervisor = createAuthDevelopmentSupervisor({
      spawnAuth: pendingSpawn,
      probeLiveness: vi.fn().mockResolvedValue(true),
      verifyAuthTarget: vi.fn().mockResolvedValue(undefined),
      stopOwnedTree: vi.fn(),
      waitForProcessExit: vi.fn().mockResolvedValue(undefined),
      waitForPortRelease: vi.fn().mockResolvedValue(true),
      onEvent: event => pendingEvents.push(event),
      policy: { startupGraceMs: 1_000, pollIntervalMs: 10, unhealthyGraceMs: 30, restartDelaysMs: [50], maxRestarts: 1, stableForMs: 60_000 },
    });
    await pendingSupervisor.start();
    pendingFixtures[0]!.exitCode = 1;
    pendingFixtures[0]!.emit('exit', 1, null);
    await advanceAuthTimers(0);
    expect(pendingEvents).toContain('SERVICE_RECOVERY_SCHEDULED');
    await pendingSupervisor.stop('SIGTERM');
    await vi.advanceTimersByTimeAsync(60);
    expect(pendingSpawn).toHaveBeenCalledOnce();
    expect(pendingEvents).not.toContain('SERVICE_RECOVERY_EXHAUSTED');

    const cappedFixtures = [createAuthChild(401), createAuthChild(402), createAuthChild(403), createAuthChild(404)];
    let cappedIndex = 0;
    const cappedSpawn = vi.fn(() => cappedFixtures[cappedIndex++]!);
    const cappedEvents: string[] = [];
    const cappedSupervisor = createAuthDevelopmentSupervisor({
      spawnAuth: cappedSpawn,
      probeLiveness: vi.fn().mockResolvedValue(true),
      verifyAuthTarget: vi.fn().mockResolvedValue(undefined),
      stopOwnedTree: vi.fn(),
      waitForProcessExit: vi.fn().mockResolvedValue(undefined),
      waitForPortRelease: vi.fn().mockResolvedValue(true),
      onEvent: event => cappedEvents.push(event),
      policy: { startupGraceMs: 1_000, pollIntervalMs: 10, unhealthyGraceMs: 30, restartDelaysMs: [5, 10], maxRestarts: 2, stableForMs: 60_000 },
    });
    await cappedSupervisor.start();
    for (let generation = 1; generation <= 3; generation += 1) {
      cappedFixtures[generation - 1]!.exitCode = 1;
      cappedFixtures[generation - 1]!.emit('exit', 1, null);
      await advanceAuthTimers(generation === 1 ? 5 : generation === 2 ? 10 : 0);
      if (generation < 3) expect(cappedSpawn).toHaveBeenCalledTimes(generation + 1);
    }
    expect(cappedEvents, `${cappedSupervisor.getStatus()} events=${cappedEvents.join(',')}`).toContain('SERVICE_RECOVERY_EXHAUSTED');
    expect(cappedSpawn).toHaveBeenCalledTimes(3);
    await cappedSupervisor.stop('SIGINT');
  });

  it('deduplicates spawn error and exit events and fails closed when port release is uncertain', async () => {
    vi.useFakeTimers();
    const fixtures = [createAuthChild(501), createAuthChild(502)];
    let nextChild = 0;
    const events: string[] = [];
    const supervisor = createAuthDevelopmentSupervisor({
      spawnAuth: vi.fn(() => fixtures[nextChild++]!),
      probeLiveness: vi.fn().mockResolvedValue(false),
      verifyAuthTarget: vi.fn().mockResolvedValue(undefined),
      stopOwnedTree: vi.fn().mockImplementation(async (child) => {
        child.exitCode = 1;
        child.emit('exit', 1, null);
      }),
      waitForProcessExit: vi.fn().mockResolvedValue(undefined),
      waitForPortRelease: vi.fn().mockResolvedValue(false),
      onEvent: event => events.push(event),
      policy: { startupGraceMs: 1_000, pollIntervalMs: 10, unhealthyGraceMs: 30, restartDelaysMs: [5], maxRestarts: 1, stableForMs: 60_000 },
    });

    await supervisor.start();
    fixtures[0]!.emit('error', Object.assign(new Error('private diagnostic'), { code: 'EIO' }));
    fixtures[0]!.emit('exit', 1, null);
    await advanceAuthTimers(0);

    expect(events.filter(event => event === 'SERVICE_RECOVERY_BLOCKED')).toHaveLength(1);
    expect(supervisor.getStatus()).toBe('blocked');
    expect(events).not.toContain('SERVICE_RECOVERY_SCHEDULED');
    await supervisor.stop('SIGTERM');
    expect(supervisor.getStatus()).toBe('stop-incomplete');
    expect(events).not.toContain('SERVICE_STOPPED');
  });
});

// Launcher lifecycle unit boundary: no service, database, or preflight command is started.
async function loadLauncherLifecycle(profile?: 'SAFE_OFF' | 'expired', extraArgs: string[] = [], configureSpawnSync?: () => void) {
  const children: Array<EventEmitter & { pid: number; killed: boolean; exitCode: number | null; signalCode: NodeJS.Signals | null; kill: ReturnType<typeof vi.fn> }> = [];
  const authChildren: typeof children = [];
  const authRuntimeRecords: Array<{ options: Record<string, unknown>; runtime: { stopOwnedTree: ReturnType<typeof vi.fn> } }> = [];
  const authSupervisors: Array<{ start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; getStatus: () => string }> = [];
  const handlers = new Map<string, (...args: unknown[]) => unknown>();
  spawnSyncMock.mockReturnValue({ status: 0 });
  configureSpawnSync?.();
  const spawnChild = vi.fn((_command: string, _args: string[], _options: { env: NodeJS.ProcessEnv }) => {
    const child = Object.assign(new EventEmitter(), {
      pid: 30_000 + children.length,
      killed: false,
      exitCode: null as number | null,
      signalCode: null as NodeJS.Signals | null,
      kill: vi.fn((signal?: NodeJS.Signals) => { child.killed = true; return true; }),
    });
    children.push(child);
    return child;
  });
  const createAuthProcessRuntime = vi.fn((options: Record<string, unknown>) => {
    const runtime = {
      spawnAuth: vi.fn(() => {
        const child = spawnChild(String(options.command), options.args as string[], { env: options.env as NodeJS.ProcessEnv });
        authChildren.push(child);
        return child;
      }),
      probeLiveness: vi.fn().mockResolvedValue(true),
      verifyAuthTarget: vi.fn().mockResolvedValue(undefined),
      stopOwnedTree: vi.fn().mockImplementation(async (child: typeof children[number], signal: NodeJS.Signals) => {
        child.kill(signal);
        child.exitCode = signal === 'SIGINT' ? 0 : 1;
        child.signalCode = signal;
        child.emit('exit', child.exitCode, signal);
      }),
      waitForProcessExit: vi.fn().mockResolvedValue(undefined),
      waitForPortRelease: vi.fn().mockResolvedValue(true),
      policy: { startupGraceMs: 60_000, pollIntervalMs: 60_000, unhealthyGraceMs: 15_000, stableForMs: 60_000, maxRestarts: 1, restartDelaysMs: [60_000] },
    };
    authRuntimeRecords.push({ options, runtime });
    return runtime;
  });
  const createAuthDevelopmentSupervisorForTest = vi.fn((options: Parameters<typeof createAuthDevelopmentSupervisor>[0]) => {
    const supervisor = createAuthDevelopmentSupervisor(options);
    const wrapped = {
      start: vi.fn(supervisor.start),
      stop: vi.fn(supervisor.stop),
      getStatus: supervisor.getStatus,
    };
    authSupervisors.push(wrapped);
    return wrapped;
  });
  const originalOn = process.on;
  const originalOnce = process.once;
  vi.spyOn(process, 'on').mockImplementation(function (event, listener) {
    if (event === 'exit') { handlers.set(event, listener); return process; }
    return originalOn.call(process, event, listener);
  });
  vi.spyOn(process, 'once').mockImplementation(function (event, listener) {
    if (event === 'SIGINT' || event === 'SIGTERM') { handlers.set(event, listener); return process; }
    return originalOnce.call(process, event, listener);
  });
  vi.spyOn(console, 'log').mockImplementation(() => {});
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const activity = vi.spyOn(console, 'log');
  const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => {});
  const launcherPath = path.resolve(import.meta.dirname, '../../scripts/development/dev-services.mjs');
  const { deriveAgentProfileEnvironment } = await import('../../scripts/lib/agent-dev-profile.mjs');
  const launcherProcess = Object.create(process, {
    argv: { value: ['node', launcherPath, ...(profile ? ['--agent-profile', 'fixture.json'] : []), ...extraArgs] },
  });
  const loadAgentDevProfileFromFile = () => {
    if (profile === 'expired') throw new Error('EXPIRED_AGENT_DEV_PROFILE');
    return { mode: 'SAFE_OFF' };
  };
  const source = fs.readFileSync(launcherPath, 'utf8')
    .replace(/^\uFEFF?#![^\r\n]*/, '')
    .replace(/^import .*;\r?\n/gm, '')
    .replaceAll('import.meta.url', 'moduleUrl');
  // Inject process-launch boundaries while executing the actual launcher lifecycle.
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  await new AsyncFunction('spawn', 'spawnSync', 'fs', 'path', 'fileURLToPath', 'pathToFileURL',
    'ownerCommandEnvironment', 'serviceOrchestrationEnvironment', 'webRuntimeEnvironment', 'moduleUrl', 'process',
    'deriveAgentProfileEnvironment', 'loadAgentDevProfileFromFile',
    'createAuthDevelopmentSupervisor', 'createAuthProcessRuntime', source)(
    spawnChild, spawnSyncMock, { existsSync: (filePath: string) => String(filePath).endsWith('telemetry.js') }, path, fileURLToPath, pathToFileURL,
    ownerCommandEnvironment, serviceOrchestrationEnvironment, webRuntimeEnvironment, pathToFileURL(launcherPath).href, launcherProcess,
    deriveAgentProfileEnvironment, loadAgentDevProfileFromFile,
    createAuthDevelopmentSupervisorForTest, createAuthProcessRuntime,
  );
  await vi.waitFor(() => expect(authChildren).toHaveLength(1));
  return { children, authChildren, authRuntimeRecords, authSupervisors, handlers, diagnostics, activity, warn, spawnChild };
}

describe('development service failure isolation (launcher unit)', () => {
  it('reuses the running Docker AI from this checkout without starting a host AI or checking its port', async () => {
    const checkout = path.resolve(import.meta.dirname, '../..');
    const { spawnChild, handlers, activity } = await loadLauncherLifecycle(undefined, [], () => {
      spawnSyncMock.mockImplementation((command: string) => command === 'docker'
        ? { status: 0, stdout: `${checkout}\n` }
        : { status: 0 });
    });
    try {
      expect(spawnChild.mock.calls.some(([, args]) => args.includes('@lms/ai-service'))).toBe(false);
      expect(spawnChild.mock.calls.some(([, args]) => args.includes('@lms/learning-service'))).toBe(true);
      const preparation = spawnSyncMock.mock.calls.find(([, args]) => args.includes('scripts/development/prepare-dev.mjs'));
      expect(preparation?.[1]).toContain('--without-ai');
      expect(activity).toHaveBeenCalledWith(expect.stringContaining('Docker AI'));
    } finally { await handlers.get('SIGTERM')?.(); }
  });

  it('keeps host AI available when Docker AI belongs to a different checkout', async () => {
    const { spawnChild, handlers } = await loadLauncherLifecycle(undefined, [], () => {
      spawnSyncMock.mockImplementation((command: string) => command === 'docker'
        ? { status: 0, stdout: `${path.resolve(import.meta.dirname, '../../../other-checkout')}\n` }
        : { status: 0 });
    });
    try {
      expect(spawnChild.mock.calls.some(([, args]) => args.includes('@lms/ai-service'))).toBe(true);
    } finally { await handlers.get('SIGTERM')?.(); }
  });

  it('passes --without-ai to port preparation when AI is explicitly excluded', async () => {
    const { spawnChild, handlers } = await loadLauncherLifecycle(undefined, ['--without-ai']);
    try {
      expect(spawnChild.mock.calls.some(([, args]) => args.includes('@lms/ai-service'))).toBe(false);
      const preparation = spawnSyncMock.mock.calls.find(([, args]) => args.includes('scripts/development/prepare-dev.mjs'));
      expect(preparation?.[1]).toContain('--without-ai');
    } finally { await handlers.get('SIGTERM')?.(); }
  });

  it.each([{ code: 7, signal: null }, { code: 0, signal: null }, { code: null, signal: 'SIGTERM' }, { code: 4294967295, signal: null }])('keeps siblings alive after an unexpected exit ($code, $signal)', async ({ code, signal }) => {
    const { children, authChildren, authRuntimeRecords, authSupervisors, diagnostics, activity, handlers } = await loadLauncherLifecycle();
    expect(children.length).toBeGreaterThan(1);
    const authChild = authChildren[0]!;
    authChild.exitCode = code;
    authChild.signalCode = signal as NodeJS.Signals | null;
    authChild.emit('exit', code, signal);
    await vi.waitFor(() => expect(activity).toHaveBeenCalledWith('[dev:services] SERVICE_RECOVERY_SCHEDULED', expect.objectContaining({ service: '@lms/auth-service', attempt: 1 })));
    const siblings = children.filter(child => child !== authChild);
    for (const sibling of siblings) expect(sibling.kill).not.toHaveBeenCalled();
    expect(diagnostics).toHaveBeenCalledWith('[dev:services] SERVICE_EXITED', expect.objectContaining({ service: '@lms/auth-service', code, signal }));
    const previousExitCode = process.exitCode;
    try {
      handlers.get('exit')!(0);
      expect(process.exitCode).toBe(0);
    } finally { process.exitCode = previousExitCode; }
    await handlers.get('SIGTERM')!();
    expect(authSupervisors[0]!.stop).toHaveBeenCalledWith('SIGTERM');
    expect(authRuntimeRecords[0]!.runtime.stopOwnedTree).toHaveBeenCalledWith(authChild, 'SIGTERM');
    for (const sibling of siblings) expect(sibling.kill).toHaveBeenCalledOnce();
  });

  it('keeps siblings alive on spawn failure without logging raw exception details', async () => {
    const { children, authChildren, authSupervisors, diagnostics, activity, handlers } = await loadLauncherLifecycle();
    const authChild = authChildren[0]!;
    authChild.emit('error', Object.assign(new Error('sensitive fixture diagnostic'), { code: 'EIO' }));
    await vi.waitFor(() => expect(activity).toHaveBeenCalledWith('[dev:services] SERVICE_RECOVERY_SCHEDULED', expect.objectContaining({ service: '@lms/auth-service', attempt: 1 })));
    for (const sibling of children.filter(child => child !== authChild)) expect(sibling.kill).not.toHaveBeenCalled();
    expect(diagnostics).toHaveBeenCalledWith('[dev:services] SERVICE_START_FAILED', expect.objectContaining({ service: '@lms/auth-service' }));
    expect(JSON.stringify(diagnostics.mock.calls)).not.toContain('sensitive fixture diagnostic');
    await handlers.get('SIGTERM')!();
    expect(authSupervisors[0]!.stop).toHaveBeenCalledWith('SIGTERM');
  });

  it.each(['SIGINT', 'SIGTERM'])('still stops the owned group on explicit %s', async (signal) => {
    const { children, authChildren, authSupervisors, handlers, diagnostics } = await loadLauncherLifecycle();
    await handlers.get(signal)!();
    expect(authSupervisors[0]!.stop).toHaveBeenCalledWith(signal);
    for (const child of children) expect(child.kill).toHaveBeenCalledWith(signal);
    const failureCount = diagnostics.mock.calls.length;
    authChildren[0]!.emit('exit', null, signal);
    expect(diagnostics.mock.calls).toHaveLength(failureCount);
  });
});

const servicePorts = [3001, 3002, 3003, 3004, 3006, 3007];
const m64FixtureEnvNames = [
  'M6_4_CREATOR_COURSE_ID',
  'M6_4_EXISTING_LEARNER_ID',
  'M6_4_OLD_COURSE_VERSION_ID',
  'M6_4_PRIVATE_MEDIA_ASSET_ID',
];
const packageManifest = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../../package.json'), 'utf8')) as {
  scripts: Record<string, string>;
};

async function startOwnedListener(port: number): Promise<ChildProcess> {
  const source = [
    "const http = require('node:http');",
    'const server = http.createServer((_request, response) => response.end("owned"));',
    'server.on("error", (error) => { console.log(`ERROR:${error.code}`); process.exit(2); });',
    'server.listen(Number(process.argv[1]), "127.0.0.1", () => console.log("READY"));',
    'setInterval(() => {}, 1000);',
  ].join('\n');
  const child = spawn(process.execPath, ['-e', source, String(port)], { stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout?.on('data', (chunk) => { output += chunk.toString(); });
  child.stderr?.on('data', (chunk) => { output += chunk.toString(); });
  const deadline = Date.now() + 4_000;
  while (!output.includes('READY') && !output.includes('ERROR:') && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  let startupError: string | undefined;
  if (output.includes('ERROR:')) startupError = output.trim();
  else if (!output.includes('READY')) startupError = `Timed out waiting for port ${port}`;
  if (startupError) {
    await stopOwnedListener(child);
    throw new Error(startupError);
  }
  return child;
}

async function stopOwnedListener(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.killed) return;
  child.kill();
  await once(child, 'exit');
}

describe('development startup process ownership', () => {
  it.each(['services', 'all'])('excludes the Docker AI port from %s preparation while still checking other services', (scope) => {
    const script = path.resolve(import.meta.dirname, '../../scripts/development/prepare-dev.mjs');
    const source = fs.readFileSync(script, 'utf8')
      .replace(/^#![^\r\n]*/, '')
      .replace(/^import .*;\r?\n/gm, '')
      .replaceAll('import.meta.url', 'moduleUrl');
    const checkPorts = vi.fn().mockReturnValue({ status: 0 });
    const fakeProcess = Object.create(process, { argv: { value: ['node', script, '--scope', scope, '--without-ai'] } });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    new Function('spawnSync', 'process', 'fs', 'path', 'fileURLToPath', 'moduleUrl', source)(
      checkPorts, fakeProcess, { existsSync: () => false }, path, fileURLToPath, pathToFileURL(script).href,
    );
    expect(checkPorts.mock.calls[0]?.[1]).not.toContain('--port=3007');
    expect(checkPorts.mock.calls[0]?.[1]).toContain('--port=3001');
  });

  it('includes the provider-off AI service in the owned service runtime on port 3007', () => {
    const source = fs.readFileSync(path.resolve(import.meta.dirname, '../../scripts/development/dev-services.mjs'), 'utf8');
    const prepare = fs.readFileSync(path.resolve(import.meta.dirname, '../../scripts/development/prepare-dev.mjs'), 'utf8');
    expect(servicePorts).toContain(3007);
    expect(source).toContain("'@lms/ai-service'");
    expect(source).toContain('ownerCommandEnvironment(owner, {');
    expect(prepare).toContain('3007');
  });

  it('supports unified full-system default and targeted --only debugging', () => {
    const source = fs.readFileSync(path.resolve(import.meta.dirname, '../../scripts/development/dev-services.mjs'), 'utf8');
    expect(source).toContain('readOnlyTarget()');
    expect(source).toContain("onlyTarget === 'services'");
    expect(source).toContain('selectedServices.slice(0, concurrency())');
  });

  it('can start API, dispatcher, and two AI workers in the existing development stack', () => {
    const source = fs.readFileSync(path.resolve(import.meta.dirname, '../../scripts/development/dev-services.mjs'), 'utf8');
    expect(source).toContain("argv.filter((arg) => arg.startsWith('--ai-role='))");
    expect(source).toContain('...aiRoles.map(() => \'@lms/ai-service\')');
    expect(source).toContain('AI_PROCESS_ROLE: currentAiRole');
    expect(source).toContain('Math.min(16, selectedServices.length)');
    expect(source).not.toContain("childEnv.AI_PROVIDER_DISPATCH_ENABLED = 'true';");
    expect(source).toContain("if (owner === 'ai' && currentAiRole === 'dispatcher') {");
    const aiManifest = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../../services/ai-service/package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(aiManifest.scripts['ai:background:pause']).toContain('--pause');
  });

  it('starts a complete local AI runtime by default and preserves explicit topology and profile choices', () => {
    const source = fs.readFileSync(path.resolve(import.meta.dirname, '../../scripts/development/dev-services.mjs'), 'utf8');
    const expression = source.match(/^const aiRoles = (.+);$/m)![1];
    const resolveRoles = new Function('agentProfile', 'serviceEnv', 'aiRoleArgs', `return ${expression}`);
    expect(resolveRoles(undefined, {}, [])).toEqual(['combined']);
    expect(resolveRoles(undefined, {}, ['--ai-role=api'])).toEqual(['api']);
    expect(resolveRoles(undefined, {}, ['--ai-role=api', '--ai-role=worker', '--ai-role=dispatcher'])).toEqual(['api', 'worker', 'dispatcher']);
    expect(resolveRoles({}, { AI_PROCESS_ROLE: 'api' }, [])).toEqual(['api']);
  });

  it('prepares an existing development installation without automatically seeding or resetting data', () => {
    for (const name of ['setup', 'db:setup', 'dev', 'dev:bootstrap']) {
      expect(packageManifest.scripts[name]).toBeDefined();
      expect(packageManifest.scripts[name]).not.toMatch(/(?:^|\s|:)(?:seed|reset)(?:\s|:|$)/);
    }
  });

  it('starts and stops development containers cleanly without orphan removal or volume destruction', () => {
    expect(packageManifest.scripts['docker:up']).toContain('docker compose -p nexedu up -d --wait');
    expect(packageManifest.scripts['docker:up']).not.toContain('--remove-orphans');
    expect(packageManifest.scripts['docker:down']).toContain('docker compose -p nexedu stop');
    expect(packageManifest.scripts['docker:down']).not.toContain('down --remove-orphans');
  });

  it('names the shared development PostgreSQL container nexedu-postgres on the preserved volume with both DB aliases', () => {
    const compose = fs.readFileSync(path.resolve(import.meta.dirname, '../../docker-compose.yml'), 'utf8');
    const postgresBlock = compose.split(/\r?\n[ \t]{2}kafka:/u)[0]?.split(/\r?\n[ \t]{2}catalog-postgres:/u)[1] ?? '';
    expect(postgresBlock).toContain('container_name: nexedu-postgres');
    expect(postgresBlock).toContain('aliases: [course-db, ai-db]');
    expect(compose).toContain('name: olms-microservices_postgres-course-data');
  });

  it('routes the Windows launchers through the same guarded development commands', () => {
    const root = path.resolve(import.meta.dirname, '../..');
    const start = fs.readFileSync(path.join(root, 'start-dev.bat'), 'utf8');
    const stop = fs.readFileSync(path.join(root, 'stop-dev.bat'), 'utf8');
    const stopScript = fs.readFileSync(path.join(root, 'scripts/development/stop-dev.mjs'), 'utf8');

    expect(start).toContain('call pnpm dev %*');
    expect(stop).toContain('call pnpm stop');
    expect(stopScript).not.toContain('--port=3005');
    expect(`${start}\n${stop}\n${stopScript}`).not.toMatch(/--remove-orphans|-v\b/i);
  });

  it('checks configured targets, starts owned infrastructure, then verifies connectivity', () => {
    const source = fs.readFileSync(path.resolve(import.meta.dirname, '../../scripts/development/dev-services.mjs'), 'utf8');
    const configured = source.indexOf("run(process.execPath, ['scripts/assert-development-env.mjs']);");
    const infrastructure = source.indexOf("run(pnpm, ['docker:up']);");
    const connected = source.indexOf("run(process.execPath, ['scripts/assert-development-env.mjs', '--connect']);");

    expect(configured).toBeGreaterThanOrEqual(0);
    expect(infrastructure).toBeGreaterThan(configured);
    expect(connected).toBeGreaterThan(infrastructure);
  });

  it('enables OpenTelemetry through dev:all while keeping web isolated from backend telemetry env', async () => {
    const { spawnChild, handlers } = await loadLauncherLifecycle(undefined, (packageManifest.scripts['dev:all'] ?? '').split(' ').slice(2));
    try {
      const webCall = spawnChild.mock.calls.find(([, args]) => args.includes('web-client'));
      const catalogCall = spawnChild.mock.calls.find(([, args]) => args.includes('@lms/catalog-service'));
      expect(webCall).toBeDefined();
      expect(webCall?.[2].env.OTEL_EXPORTER_OTLP_ENDPOINT).toBeUndefined();
      expect(webCall?.[2].env.NODE_OPTIONS).toBeUndefined();

      expect(catalogCall?.[2].env.OTEL_EXPORTER_OTLP_ENDPOINT).toBe('http://127.0.0.1:4318');
      expect(catalogCall?.[2].env.OTEL_SDK_DISABLED).toBe('false');
      expect(catalogCall?.[2].env.OTEL_SERVICE_NAME).toBe('catalog-service');
      expect(catalogCall?.[2].env.NODE_OPTIONS).toContain('telemetry.js');
    } finally {
      await handlers.get('SIGTERM')?.();
    }
  });

  it('keeps the local Course PostgreSQL out of Neon cold-start warmup', () => {
    const source = fs.readFileSync(path.resolve(import.meta.dirname, '../../scripts/development/warmup-neon-db.js'), 'utf8');
    expect(source).toContain('serviceName === "catalog-service" && env.DATABASE_TARGET_MODE === "local"');
  });

  it('fails closed when a service port belongs to an existing process and leaves it running', async () => {
    const port = servicePorts[0]!;
    const owner = await startOwnedListener(port);
    try {
      const result = spawn(process.execPath, ['scripts/development/prepare-dev.mjs', '--scope', 'services'], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let output = '';
      result.stdout?.on('data', (chunk) => { output += chunk.toString(); });
      result.stderr?.on('data', (chunk) => { output += chunk.toString(); });
      const [code] = await once(result, 'exit') as [number | null];
      const response = await fetch(`http://127.0.0.1:${port}`);

      expect(code).toBe(1);
      expect(output).toContain(`Port ${port}`);
      expect(output).toContain('Existing processes own requested ports; startup did not stop them.');
      expect(await response.text()).toBe('owned');
    } finally {
      await stopOwnedListener(owner);
    }
  }, 10_000);
});

describe('E2E global setup fixture safety', () => {
  it.each([
    'M6_4_CREATOR_COURSE_ID',
    'M6_4_EXISTING_LEARNER_ID',
    'M6_4_OLD_COURSE_VERSION_ID',
    'M6_4_PRIVATE_MEDIA_ASSET_ID',
  ])('refuses to seed when %s is configured without E2E_SKIP_SEED=true', async (fixtureEnv) => {
    vi.stubEnv('E2E_SKIP_SEED', 'false');
    for (const name of m64FixtureEnvNames) vi.stubEnv(name, '');
    vi.stubEnv(fixtureEnv, 'fixture-id');
    spawnSyncMock.mockReturnValue({ status: 0 });

    const { default: globalSetup } = await import('../e2e/global-setup');

    expect(() => globalSetup()).toThrow('M6-4 fixture IDs require E2E_SKIP_SEED=true');
    expect(spawnSyncMock).not.toHaveBeenCalled();
  });

  it('honors E2E_SKIP_SEED=true when an M6-4 fixture is configured', async () => {
    vi.stubEnv('E2E_SKIP_SEED', 'true');
    for (const name of m64FixtureEnvNames) vi.stubEnv(name, '');
    vi.stubEnv('M6_4_CREATOR_COURSE_ID', 'fixture-id');
    spawnSyncMock.mockReturnValue({ status: 0 });

    const { default: globalSetup } = await import('../e2e/global-setup');

    expect(() => globalSetup()).not.toThrow();
    expect(spawnSyncMock).toHaveBeenCalledOnce();
    expect(spawnSyncMock.mock.calls[0]?.[1]).toEqual(['scripts/assert-development-env.mjs', '--connect']);
  });
});

describe('Agent Development Always-Ready profile (--agent-profile)', () => {
  it.each(['SAFE_OFF', 'expired'] as const)('serves reads without starting Kafka dispatch or consumption for %s', async profile => {
    vi.stubEnv('NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON', 'inherited-owner-grant');
    const { spawnChild } = await loadLauncherLifecycle(profile);
    const ai = spawnChild.mock.calls.find(([, args]) => args.includes('@lms/ai-service'));
    expect(ai?.[2].env).toMatchObject({
      AI_PROCESS_ROLE: 'api',
      AI_PROVIDER_DISPATCH_ENABLED: 'false',
      NEXEDU_OPERATOR_ALLOW_APPLY: 'false',
    });
    expect(spawnChild.mock.calls.every(([, , { env }]) => env.NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON === undefined)).toBe(true);
  });

  it('supports operational agent profile overrides without dropping non-agent services from the unified stack', async () => {
    const { spawnChild, handlers } = await loadLauncherLifecycle('SAFE_OFF');
    try {
      expect(packageManifest.scripts.dev).toBe('node scripts/development/dev-services.mjs --without-monitoring');
      const spawnedTargets = spawnChild.mock.calls.map(([, args]) => args.join(' '));
      expect(spawnedTargets.some(target => target.includes('@lms/payment-service'))).toBe(true);
      expect(spawnedTargets.some(target => target.includes('@lms/platform-service'))).toBe(true);
      expect(spawnedTargets.some(target => target.includes('web-client'))).toBe(true);
    } finally {
      await handlers.get('SIGTERM')?.();
    }
  });

  it('writes task-target native grant bounds through the profile CLI', () => {
    const outputPath = path.join(tmpdir(), `nexedu-agent-profile-${randomUUID()}.json`);
    const cliPath = path.resolve(import.meta.dirname, '../../scripts/development/agent-dev-profile-cli.mjs');
    try {
      execFileSync(process.execPath, [cliPath, '--mode', 'CREATE_AUTHORIZED', '--actors', '11111111-1111-4111-8111-111111111111',
        '--hours', '1', '--native-operations', 'APPEND', '--native-task-ids', '22222222-2222-4222-8222-222222222222',
        '--native-target-plan-ids', '33333333-3333-4333-8333-333333333333', '--max-native-effects', '2', '--out', outputPath],
      { cwd: path.resolve(import.meta.dirname, '../..'), stdio: 'pipe' });
      expect(JSON.parse(fs.readFileSync(outputPath, 'utf8'))).toMatchObject({ nativeOperations: ['APPEND'],
        nativeTaskIds: ['22222222-2222-4222-8222-222222222222'],
        nativeTargetPlanIds: ['33333333-3333-4333-8333-333333333333'], maxNativeEffects: 2 });
    } finally {
      if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
    }
  });

  it('derives SAFE_OFF, INFERENCE_READY, and CREATE_AUTHORIZED child environments safely and isolates grants/secrets', async () => {
    const {
      AGENT_SUBSET_SERVICES,
      computeAgentDevProfileHash,
      deriveAgentProfileEnvironment,
      parseAgentDevProfile,
    } = await import('../../scripts/lib/agent-dev-profile.mjs');
    const { ownerCommandEnvironment, webRuntimeEnvironment } = await import('../../scripts/lib/runtime-environment.mjs');

    expect(AGENT_SUBSET_SERVICES).toEqual([
      '@lms/auth-service',
      '@lms/ai-service',
      '@lms/catalog-service',
      '@lms/learning-service',
    ]);

    const unsigned = {
      version: 1,
      id: '11111111-1111-4111-8111-111111111111',
      mode: 'INFERENCE_READY',
      startsAt: '2026-11-20T08:00:00.000Z',
      expiresAt: '2026-11-20T16:00:00.000Z',
      caps: {
        maxPhysicalCalls: 40,
        maxCountTokens: 20,
        maxGenerate: 20,
        maxInputTokens: 240_000,
        maxOutputTokens: 60_000,
        maxUsdMicros: 5_000,
      },
      openRouterFallbackAllowed: false,
    };
    const signed = { ...unsigned, approvalHash: computeAgentDevProfileHash(unsigned) };
    const parsed = parseAgentDevProfile(JSON.stringify(signed), Date.parse('2026-11-20T10:00:00.000Z'));
    expect(parsed.mode).toBe('INFERENCE_READY');

    // Rejects tampered or expired profile
    expect(() => parseAgentDevProfile(JSON.stringify({ ...signed, caps: { ...signed.caps, maxGenerate: 99 } }),
      Date.parse('2026-11-20T10:00:00.000Z'))).toThrow();
    expect(() => parseAgentDevProfile(JSON.stringify(signed), Date.parse('2026-11-20T17:00:00.000Z'))).toThrow();

    // INFERENCE_READY keeps Gemini Primary ON, ALLOW_APPLY=false, and OpenRouter HOLD isolated
    const baseEnv = {
      GEMINI_API_KEY_1: 'fake-gemini-key',
      NEXEDU_OPENROUTER_QUALIFIED: 'false',
      NEXT_PUBLIC_LEARNING_PREFIX: '/api',
    };
    const inferenceEnv = deriveAgentProfileEnvironment(parsed, baseEnv);
    expect(inferenceEnv.NODE_ENV).toBe('development');
    expect(inferenceEnv.AI_PROCESS_ROLE).toBe('combined');
    expect(inferenceEnv.AI_PROVIDER_DISPATCH_ENABLED).toBe('true');
    expect(inferenceEnv.NEXEDU_OPERATOR_ALLOW_APPLY).toBe('false');
    expect(inferenceEnv.NEXEDU_INFERENCE_FALLBACK_ENABLED).toBe('false');
    expect(inferenceEnv.NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON).toBeDefined();
    expect(inferenceEnv.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON).toBeUndefined();

    // CREATE_AUTHORIZED issues LEARNING_DEVELOPMENT_CREATE_GRANT_JSON scoped ONLY to learning
    const createUnsigned = { ...unsigned, mode: 'CREATE_AUTHORIZED', nativeCreate: { maxEffects: 2 } };
    const createProfile = parseAgentDevProfile(
      JSON.stringify({ ...createUnsigned, approvalHash: computeAgentDevProfileHash(createUnsigned) }),
      Date.parse('2026-11-20T10:00:00.000Z'),
    );
    const createEnv = deriveAgentProfileEnvironment(createProfile, baseEnv);
    expect(createEnv.NEXEDU_OPERATOR_ALLOW_APPLY).toBe('true');
    expect(createEnv.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON).toBeDefined();

    const nativeProfile = { ...createUnsigned, nativeOperations: ['APPEND', 'REMOVE_PLACEMENTS'],
      nativeTaskIds: ['11111111-1111-4111-8111-111111111111'],
      nativeTargetPlanIds: ['55555555-5555-4555-8555-555555555555'], maxNativeEffects: 2 };
    const verifiedNativeProfile = parseAgentDevProfile(
      JSON.stringify({ ...nativeProfile, approvalHash: computeAgentDevProfileHash(nativeProfile) }),
      Date.parse('2026-11-20T10:00:00.000Z'),
    );
    const nativeEnv = deriveAgentProfileEnvironment(verifiedNativeProfile, baseEnv);
    expect(JSON.parse(nativeEnv.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON!)).toMatchObject({
      nativeOperations: nativeProfile.nativeOperations,
      nativeTaskIds: nativeProfile.nativeTaskIds,
      nativeTargetPlanIds: nativeProfile.nativeTargetPlanIds,
      maxNativeEffects: 2,
    });
    expect(JSON.parse(nativeEnv.NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON!)).not.toHaveProperty('nativeOperations');
    expect(() => parseAgentDevProfile(JSON.stringify({ ...nativeProfile, approvalHash: computeAgentDevProfileHash(createUnsigned) }),
      Date.parse('2026-11-20T10:00:00.000Z'))).toThrow('TAMPERED_AGENT_DEV_PROFILE');
    const itemNativeProfile = { ...createUnsigned, nativeOperations: ['ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER'],
      nativeTaskIds: nativeProfile.nativeTaskIds, nativeTargetPlanIds: nativeProfile.nativeTargetPlanIds, maxNativeEffects: 4 };
    const parsedItemNativeProfile = parseAgentDevProfile(JSON.stringify({ ...itemNativeProfile,
      approvalHash: computeAgentDevProfileHash(itemNativeProfile) }), Date.parse('2026-11-20T10:00:00.000Z'));
    expect(parsedItemNativeProfile.nativeOperations).toEqual(itemNativeProfile.nativeOperations);
    const legacyNativeTasks = [{ taskId: '11111111-1111-4111-8111-111111111111', operations: ['ADD_SKILL'] }];
    const legacyNativeProfile = { ...createUnsigned, nativeTasks: legacyNativeTasks };
    expect(() => parseAgentDevProfile(JSON.stringify({ ...legacyNativeProfile,
      approvalHash: computeAgentDevProfileHash(legacyNativeProfile) }), Date.parse('2026-11-20T10:00:00.000Z')))
      .toThrow('INVALID_AGENT_DEV_PROFILE_NATIVE_GRANT');
    const mismatchedNativeProfile = { ...nativeProfile, nativeTargetPlanIds: [] };
    expect(() => parseAgentDevProfile(JSON.stringify({ ...mismatchedNativeProfile,
      approvalHash: computeAgentDevProfileHash(mismatchedNativeProfile) }), Date.parse('2026-11-20T10:00:00.000Z')))
      .toThrow('INVALID_AGENT_DEV_PROFILE_NATIVE_GRANT');

    const aiChild = ownerCommandEnvironment('ai', createEnv);
    const learningChild = ownerCommandEnvironment('learning', createEnv);
    const webChild = webRuntimeEnvironment(createEnv);
    expect(aiChild.NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON).toBeDefined();
    expect(aiChild.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON).toBeUndefined();
    expect(learningChild.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON).toBeDefined();
    expect(learningChild.NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON).toBeUndefined();
    expect(webChild.NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON).toBeUndefined();
    expect(webChild.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON).toBeUndefined();
    expect(webChild.GEMINI_API_KEY_1).toBeUndefined();

    const operational = { ...createUnsigned, id: 'e0518658-f919-4ee1-a961-2c8bc2771411',
      approvalRef: 'PO-agent1-always-on-development-2026-11-21',
      caps: undefined, nativeCreate: undefined, expiresAt: null, operational: {
      companion: { projectId: '1070931697961', model: 'gemini-3.5-flash-lite', profileVersion: 'companion-general-live-dev-v1@b2a7c3e2522ce9a85d0ff01cbae0a676', termsVersion: 'companion-free-general-20261024-v1' },
      operator: { projectId: '1070931697961', model: 'gemini-3.5-flash-lite', profileVersion: 'part2-gemini-free-v1@12aa9f0a8efdffdb939198d62a161c94', termsVersion: 'gemini-terms-v1' },
    } };
    const operationalProfile = parseAgentDevProfile(JSON.stringify({ ...operational,
      approvalHash: computeAgentDevProfileHash(operational) }), Date.parse('2027-11-20T10:00:00.000Z'));
    const operationalEnv = deriveAgentProfileEnvironment(operationalProfile, { ...baseEnv,
      NEXEDU_AGENT_BROWSER_LIVE_JSON: 'expired-evaluation', NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON: 'expired-owner-evaluation' });
    expect(operationalEnv.NEXEDU_AGENT_BROWSER_LIVE_JSON).toBeUndefined();
    expect(operationalEnv.NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON).toBeUndefined();
    expect(operationalEnv.NEXEDU_DEV_LOOPBACK_ONLY).toBe('true');
    expect(JSON.parse(operationalEnv.NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON!)).toMatchObject({ expiresAt: null, operational: operational.operational });
    expect(JSON.parse(operationalEnv.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON!)).toMatchObject({ expiresAt: null, operational: true });
    expect(JSON.parse(operationalEnv.NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON!)).not.toHaveProperty('allowedActors');
    expect(JSON.parse(operationalEnv.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON!)).not.toHaveProperty('allowedActors');
    expect(JSON.parse(operationalEnv.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON!)).not.toHaveProperty('operationalOwnerActions');

    const operationalOwnerActions = {
      version: 1,
      approvalRef: 'PO-unified-ai-core-development-owner-actions-2026-12-04',
      operations: ['APPEND', 'RENAME_TITLE', 'ITEM_ADD', 'ITEM_REMOVE', 'ITEM_UPDATE', 'ITEM_REORDER'],
    };
    const operationalWithOwnerActions = { ...operational, operationalOwnerActions };
    const operationalWithOwnerActionsHash = computeAgentDevProfileHash(operationalWithOwnerActions);
    expect(operationalWithOwnerActionsHash).not.toBe(computeAgentDevProfileHash(operational));
    const ownerActionsProfile = parseAgentDevProfile(JSON.stringify({ ...operationalWithOwnerActions,
      approvalHash: operationalWithOwnerActionsHash }), Date.parse('2027-11-20T10:00:00.000Z'));
    const ownerActionsEnv = deriveAgentProfileEnvironment(ownerActionsProfile, baseEnv);
    expect(JSON.parse(ownerActionsEnv.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON!).operationalOwnerActions).toEqual(operationalOwnerActions);
    expect(JSON.parse(ownerActionsEnv.NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON!)).not.toHaveProperty('operationalOwnerActions');
    const tamperedOwnerActions = { ...ownerActionsProfile, operationalOwnerActions: {
      ...operationalOwnerActions, operations: [...operationalOwnerActions.operations].reverse(),
    } };
    expect(() => parseAgentDevProfile(JSON.stringify(tamperedOwnerActions), Date.parse('2027-11-20T10:00:00.000Z')))
      .toThrow('TAMPERED_AGENT_DEV_PROFILE');
    const unapprovedOwnerActions = { ...operationalWithOwnerActions,
      operationalOwnerActions: { ...operationalOwnerActions, operations: [...operationalOwnerActions.operations, 'ARCHIVE'] } };
    expect(() => parseAgentDevProfile(JSON.stringify({ ...unapprovedOwnerActions,
      approvalHash: computeAgentDevProfileHash(unapprovedOwnerActions) }), Date.parse('2027-11-20T10:00:00.000Z')))
      .toThrow('INVALID_AGENT_DEV_OPERATIONAL_OWNER_ACTIONS');
    const finiteOwnerActions = { ...createUnsigned, operationalOwnerActions };
    expect(() => parseAgentDevProfile(JSON.stringify({ ...finiteOwnerActions,
      approvalHash: computeAgentDevProfileHash(finiteOwnerActions) }), Date.parse('2026-11-20T10:00:00.000Z')))
      .toThrow('INVALID_AGENT_DEV_OPERATIONAL_OWNER_ACTIONS');
    const scopedOperational = { ...operationalWithOwnerActions,
      nativeOperations: ['EDIT_COMPOSED_STRUCTURE'], nativeTaskIds: nativeProfile.nativeTaskIds,
      nativeTargetPlanIds: nativeProfile.nativeTargetPlanIds, maxNativeEffects: 1 };
    const scopedProfile = parseAgentDevProfile(JSON.stringify({ ...scopedOperational,
      approvalHash: computeAgentDevProfileHash(scopedOperational) }));
    const scopedEnv = deriveAgentProfileEnvironment(scopedProfile, baseEnv);
    expect(JSON.parse(scopedEnv.LEARNING_DEVELOPMENT_CREATE_GRANT_JSON!)).toMatchObject({
      operational: true, operationalOwnerActions, nativeOperations: ['EDIT_COMPOSED_STRUCTURE'],
      nativeTaskIds: nativeProfile.nativeTaskIds, nativeTargetPlanIds: nativeProfile.nativeTargetPlanIds,
      maxNativeEffects: 1 });
    expect(JSON.parse(scopedEnv.NEXEDU_AGENT_DEVELOPMENT_SESSION_JSON!)).not.toHaveProperty('nativeTaskIds');
    const unapproved = { ...operational, id: '22222222-2222-4222-8222-222222222222' };
    expect(() => parseAgentDevProfile(JSON.stringify({ ...unapproved, approvalHash: computeAgentDevProfileHash(unapproved) })))
      .toThrow('INVALID_AGENT_DEV_OPERATIONAL_SCOPE');

    // Finite evaluation profiles cannot inherit serving fallback.
    const leakyBaseEnv = {
      ...baseEnv,
      NEXEDU_INFERENCE_FALLBACK_ENABLED: 'true',
    };
    const isolatedEnv = deriveAgentProfileEnvironment(parsed, leakyBaseEnv);
    expect(isolatedEnv.NEXEDU_INFERENCE_FALLBACK_ENABLED).toBe('false');

    // dev-services.mjs falls back to SAFE_OFF cleanly instead of crashing on invalid/expired profile
    const devServicesSource = fs.readFileSync(path.resolve(import.meta.dirname, '../../scripts/development/dev-services.mjs'), 'utf8');
    expect(devServicesSource).toContain('loadAgentDevProfileSafely');
  });
});

describe('Development startup modes (dev / dev:all)', () => {
  it('defaults dev to no monitoring and exposes the full stack through dev:all', () => {
    expect(packageManifest.scripts.dev).toBe('node scripts/development/dev-services.mjs --without-monitoring');
    expect(packageManifest.scripts['dev:all']).toBe('node scripts/development/dev-services.mjs');
    expect(packageManifest.scripts['dev:ssrc']).toBeUndefined();
    expect(packageManifest.scripts.stop).toBe('node scripts/development/stop-dev.mjs');
  });

  it('starts only core Compose services and disables child OTEL exporter through dev while spawning full app stack', async () => {
    const prevOtel = process.env.OTEL_SDK_DISABLED;
    delete process.env.OTEL_SDK_DISABLED;
    const { spawnChild, handlers } = await loadLauncherLifecycle(undefined, packageManifest.scripts.dev.split(' ').slice(2));
    try {
      const dockerCall = spawnSyncMock.mock.calls.find(([, args]) => Array.isArray(args) && args[0] === 'docker:up');
      expect(dockerCall?.[1]).toEqual(['docker:up', 'catalog-postgres', 'kafka', 'kong']);

      const spawnedFilters = spawnChild.mock.calls.map(([, args]) => args.join(' '));
      for (const expectedFilter of ['@lms/auth-service', '@lms/ai-service', '@lms/catalog-service', '@lms/learning-service', '@lms/platform-service', '@lms/payment-service', 'web-client']) {
        expect(spawnedFilters.some(cmd => cmd.includes(expectedFilter))).toBe(true);
      }

      const catalogCall = spawnChild.mock.calls.find(([, args]) => args.includes('@lms/catalog-service'));
      expect(catalogCall?.[2].env.OTEL_SDK_DISABLED).toBe('true');
      expect(catalogCall?.[2].env.NODE_ENV).toBe('development');
      expect(catalogCall?.[2].env.NODE_OPTIONS).toBeUndefined();
      expect(process.env.OTEL_SDK_DISABLED).toBeUndefined();
    } finally {
      if (prevOtel !== undefined) process.env.OTEL_SDK_DISABLED = prevOtel;
      await handlers.get('SIGTERM')?.();
    }
  });

  it('skips only Prometheus and Grafana checks in health-check when --without-monitoring is passed', () => {
    const healthSource = fs.readFileSync(path.resolve(import.meta.dirname, '../../scripts/development/health-check.mjs'), 'utf8');
    expect(healthSource).toContain('--without-monitoring');
    expect(healthSource).toContain('http://127.0.0.1:9090/-/healthy');
    expect(healthSource).toContain('http://127.0.0.1:3031/api/health');
    expect(healthSource).toContain('http://127.0.0.1:3007/readyz');
  });
});
