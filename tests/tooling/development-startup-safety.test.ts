import { spawn, type ChildProcess } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ownerCommandEnvironment, serviceOrchestrationEnvironment, webRuntimeEnvironment } from '../../scripts/lib/runtime-environment.mjs';

const { spawnSyncMock } = vi.hoisted(() => ({ spawnSyncMock: vi.fn() }));

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return { ...actual, spawnSync: spawnSyncMock };
});

afterEach(() => {
  vi.unstubAllEnvs();
  spawnSyncMock.mockReset();
  vi.restoreAllMocks();
});

// Launcher lifecycle unit boundary: no service, database, or preflight command is started.
async function loadLauncherLifecycle(profile?: 'SAFE_OFF' | 'expired') {
  const children: Array<EventEmitter & { killed: boolean; kill: ReturnType<typeof vi.fn> }> = [];
  const handlers = new Map<string, (...args: unknown[]) => void>();
  spawnSyncMock.mockReturnValue({ status: 0 });
  const spawnChild = vi.fn((_command: string, _args: string[], _options: { env: NodeJS.ProcessEnv }) => {
    const child = Object.assign(new EventEmitter(), { killed: false, kill: vi.fn() });
    children.push(child);
    return child;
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
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => {});
  const launcherPath = path.resolve(import.meta.dirname, '../../scripts/development/dev-services.mjs');
  const { AGENT_SUBSET_SERVICES, deriveAgentProfileEnvironment } = await import('../../scripts/lib/agent-dev-profile.mjs');
  const launcherProcess = profile ? Object.create(process, {
    argv: { value: ['node', launcherPath, '--agent-profile', 'fixture.json'] },
  }) : process;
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
  await new AsyncFunction('spawn', 'spawnSync', 'path', 'fileURLToPath', 'pathToFileURL',
    'ownerCommandEnvironment', 'serviceOrchestrationEnvironment', 'webRuntimeEnvironment', 'moduleUrl', 'process',
    'AGENT_SUBSET_SERVICES', 'deriveAgentProfileEnvironment', 'loadAgentDevProfileFromFile', source)(
    spawnChild, spawnSyncMock, path, fileURLToPath, pathToFileURL,
    ownerCommandEnvironment, serviceOrchestrationEnvironment, webRuntimeEnvironment, pathToFileURL(launcherPath).href, launcherProcess,
    AGENT_SUBSET_SERVICES, deriveAgentProfileEnvironment, loadAgentDevProfileFromFile,
  );
  return { children, handlers, diagnostics, spawnChild };
}

describe('development service failure isolation (launcher unit)', () => {
  it.each([{ code: 7, signal: null }, { code: 0, signal: null }, { code: null, signal: 'SIGTERM' }, { code: 4294967295, signal: null }])('keeps siblings alive after an unexpected exit ($code, $signal)', async ({ code, signal }) => {
    const { children, diagnostics, handlers } = await loadLauncherLifecycle();
    expect(children.length).toBeGreaterThan(1);
    children[0].emit('exit', code, signal);
    for (const sibling of children.slice(1)) expect(sibling.kill).not.toHaveBeenCalled();
    expect(diagnostics).toHaveBeenCalledWith('[dev:services] SERVICE_EXITED', expect.objectContaining({ service: '@lms/auth-service', code, signal }));
    const previousExitCode = process.exitCode;
    try {
      handlers.get('exit')!(0);
      expect(process.exitCode).toBe(1);
    } finally { process.exitCode = previousExitCode; }
    handlers.get('SIGTERM')!();
    expect(children[0].kill).not.toHaveBeenCalled();
    for (const sibling of children.slice(1)) expect(sibling.kill).toHaveBeenCalledOnce();
  });

  it('keeps siblings alive on spawn failure without logging raw exception details', async () => {
    const { children, diagnostics } = await loadLauncherLifecycle();
    children[0].emit('error', new Error('sensitive fixture diagnostic'));
    for (const sibling of children.slice(1)) expect(sibling.kill).not.toHaveBeenCalled();
    expect(diagnostics).toHaveBeenCalledWith('[dev:services] SERVICE_START_FAILED', expect.objectContaining({ service: '@lms/auth-service' }));
    expect(JSON.stringify(diagnostics.mock.calls)).not.toContain('sensitive fixture diagnostic');
  });

  it.each(['SIGINT', 'SIGTERM'])('still stops the owned group on explicit %s', async (signal) => {
    const { children, handlers, diagnostics } = await loadLauncherLifecycle();
    handlers.get(signal)!();
    for (const child of children) expect(child.kill).toHaveBeenCalledWith(signal);
    const failureCount = diagnostics.mock.calls.length;
    children[0].emit('exit', null, signal);
    expect(diagnostics.mock.calls).toHaveLength(failureCount);
  });
});

const servicePorts = [3001, 3002, 3003, 3004, 3005, 3006, 3007];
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
  it('includes the provider-off AI service in the owned service runtime on port 3007', () => {
    const source = fs.readFileSync(path.resolve(import.meta.dirname, '../../scripts/development/dev-services.mjs'), 'utf8');
    const prepare = fs.readFileSync(path.resolve(import.meta.dirname, '../../scripts/development/prepare-dev.mjs'), 'utf8');
    expect(servicePorts).toContain(3007);
    expect(source).toContain("'@lms/ai-service'");
    expect(source).toContain('ownerCommandEnvironment(owner, {');
    expect(prepare).toContain('3007');
  });

  it('can supervise the existing development stack without AI for outage verification', () => {
    const source = fs.readFileSync(path.resolve(import.meta.dirname, '../../scripts/development/dev-services.mjs'), 'utf8');
    expect(source).toContain("const withoutAi = cliArgs.has('--without-ai');");
    expect(source).toContain("const selectedServices = withoutAi ? services.filter(filter => filter !== '@lms/ai-service') : services;");
    expect(source).toContain('selectedServices.slice(0, concurrency())');
  });

  it('can start API, dispatcher, and two AI workers in the existing development stack', () => {
    const source = fs.readFileSync(path.resolve(import.meta.dirname, '../../scripts/development/dev-services.mjs'), 'utf8');
    expect(source).toContain("process.argv.filter((arg) => arg.startsWith('--ai-role='))");
    expect(source).toContain('...aiRoles.map(() => \'@lms/ai-service\')');
    expect(source).toContain('AI_PROCESS_ROLE: currentAiRole');
    expect(source).toContain('(withWeb ? 8 : 7) + aiRoles.length - 1');
    expect(source).not.toContain("childEnv.AI_PROVIDER_DISPATCH_ENABLED = 'true';");
    expect(source).toContain("if (owner === 'ai' && currentAiRole === 'dispatcher') {");
    const aiManifest = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../../services/ai-service/package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(aiManifest.scripts['ai:background:pause']).toContain('--pause');
  });

  it('prepares an existing development installation without automatically seeding or resetting data', () => {
    for (const name of ['setup', 'setup:db', 'dev:services', 'dev:services:bootstrap']) {
      expect(packageManifest.scripts[name]).toBeDefined();
      expect(packageManifest.scripts[name]).not.toMatch(/(?:^|\s|:)(?:seed|reset)(?:\s|:|$)/);
    }
  });

  it('starts and stops only the required development containers without orphan removal', () => {
    expect(packageManifest.scripts['docker:up']).toContain('docker compose -p nexedu up -d --wait catalog-postgres kafka kong');
    expect(packageManifest.scripts['docker:up']).not.toContain('--remove-orphans');
    expect(packageManifest.scripts['docker:down']).toContain('docker compose -p nexedu stop catalog-postgres kafka kong');
    expect(packageManifest.scripts['docker:down']).not.toContain('down --remove-orphans');
  });

  it('routes the Windows launchers through the same guarded development commands', () => {
    const root = path.resolve(import.meta.dirname, '../..');
    const start = fs.readFileSync(path.join(root, 'start-dev.bat'), 'utf8');
    const stop = fs.readFileSync(path.join(root, 'stop-dev.bat'), 'utf8');

    expect(start).toContain('call pnpm dev:services --with-web %*');
    expect(stop).toContain('call pnpm docker:down');
    expect(`${start}\n${stop}`).not.toMatch(/docker compose|--remove-orphans/i);
  });

  it('checks configured targets, starts owned infrastructure, then verifies connectivity', () => {
    const source = fs.readFileSync(path.resolve(import.meta.dirname, '../../scripts/development/dev-services.mjs'), 'utf8');
    const configured = source.indexOf("run(process.execPath, ['scripts/assert-development-env.mjs']);");
    const infrastructure = source.indexOf("run(pnpm, [withObservability ? 'docker:up:observability' : 'docker:up']);");
    const connected = source.indexOf("run(process.execPath, ['scripts/assert-development-env.mjs', '--connect']);");

    expect(configured).toBeGreaterThanOrEqual(0);
    expect(infrastructure).toBeGreaterThan(configured);
    expect(connected).toBeGreaterThan(infrastructure);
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

  it('routes pnpm dev:agent to dev-services with --agent-profile and isolates core Agent subset services', () => {
    expect(packageManifest.scripts['dev:agent']).toBe(
      'node scripts/development/dev-services.mjs --agent-profile .agent-dev-profile.local.json --with-web',
    );
    const devServicesSource = fs.readFileSync(path.resolve(import.meta.dirname, '../../scripts/development/dev-services.mjs'), 'utf8');
    expect(devServicesSource).toContain('--agent-profile');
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
      allowedActors: ['learner-1'],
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
      approvalRef: 'PO-agent1-always-on-development-2026-11-21', allowedActors: ['nexedu-canonical-student-free'],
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
    const unapproved = { ...operational, allowedActors: ['another-learner'] };
    expect(() => parseAgentDevProfile(JSON.stringify({ ...unapproved, approvalHash: computeAgentDevProfileHash(unapproved) })))
      .toThrow('INVALID_AGENT_DEV_OPERATIONAL_SCOPE');

    // Rejects email addresses in allowedActors (must be canonical user IDs)
    const emailUnsigned = { ...unsigned, allowedActors: ['student.free@nexedu.test'] };
    expect(() => parseAgentDevProfile(
      JSON.stringify({ ...emailUnsigned, approvalHash: computeAgentDevProfileHash(emailUnsigned) }),
      Date.parse('2026-11-20T10:00:00.000Z'),
    )).toThrow('INVALID_AGENT_DEV_PROFILE_ACTORS');

    // Forces NEXEDU_OPENROUTER_QUALIFIED='false' when OpenRouter fallback is not explicitly allowed
    const leakyBaseEnv = {
      ...baseEnv,
      NEXEDU_OPENROUTER_QUALIFIED: 'true',
      NEXEDU_INFERENCE_FALLBACK_ENABLED: 'true',
    };
    const isolatedEnv = deriveAgentProfileEnvironment(parsed, leakyBaseEnv);
    expect(isolatedEnv.NEXEDU_INFERENCE_FALLBACK_ENABLED).toBe('false');
    expect(isolatedEnv.NEXEDU_OPENROUTER_QUALIFIED).toBe('false');

    // dev-services.mjs falls back to SAFE_OFF cleanly instead of crashing on invalid/expired profile
    const devServicesSource = fs.readFileSync(path.resolve(import.meta.dirname, '../../scripts/development/dev-services.mjs'), 'utf8');
    expect(devServicesSource).toContain('loadAgentDevProfileSafely');
  });
});
