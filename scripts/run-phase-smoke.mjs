import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const repositoryRoot = resolve(import.meta.dirname, '..');
const containerName = `nexedu-phase1-smoke-${process.pid}`;
const renderedConfig = join(tmpdir(), `${containerName}-kong.yml`);
let gatewayUrl = '';

function run(command, args, options = {}) {
  execFileSync(command, args, { cwd: repositoryRoot, stdio: 'inherit', ...options });
}

async function waitForGateway() {
  const deadline = Date.now() + 60_000;
  let lastError = 'Gateway did not become ready.';

  while (Date.now() < deadline) {
    const controller = new AbortController();
    const requestTimeout = setTimeout(() => controller.abort(), 2_000);
    try {
      const response = await fetch(`${gatewayUrl}/health`, { signal: controller.signal });
      if (response.ok) return;
      lastError = `Gateway returned HTTP ${response.status}.`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    } finally {
      clearTimeout(requestTimeout);
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 1_000));
  }

  throw new Error(`Timed out waiting for disposable Kong gateway: ${lastError}`);
}

function cleanup() {
  spawnSync('docker', ['rm', '-f', containerName], { cwd: repositoryRoot, stdio: 'ignore' });
  if (existsSync(renderedConfig)) rmSync(renderedConfig, { force: true });
}

function resolveGatewayUrl() {
  const portBinding = execFileSync('docker', ['port', containerName, '8000/tcp'], {
    cwd: repositoryRoot,
    encoding: 'utf8',
  }).trim().split(/\r?\n/)[0];
  const port = portBinding.match(/:(\d+)$/)?.[1];
  if (!port) throw new Error(`Unable to determine disposable Kong port from: ${portBinding}`);
  gatewayUrl = `http://127.0.0.1:${port}`;
}

try {
  const template = readFileSync(join(repositoryRoot, 'kong.yml'), 'utf8');
  const secret = 'phase1-disposable-smoke-secret-at-least-32';
  writeFileSync(renderedConfig, template.replaceAll('__KONG_JWT_SECRET__', secret), 'utf8');

  run('docker', [
    'run', '--detach', '--rm', '--name', containerName,
    '--publish', '127.0.0.1::8000',
    '--volume', `${renderedConfig}:/kong/declarative/kong.yml:ro`,
    '--env', 'KONG_DATABASE=off',
    '--env', 'KONG_DECLARATIVE_CONFIG=/kong/declarative/kong.yml',
    '--env', 'KONG_PROXY_LISTEN=0.0.0.0:8000',
    'kong/kong-gateway:3.5',
  ]);

  resolveGatewayUrl();
  await waitForGateway();
  run(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--config', 'vitest.smoke.config.ts'], {
    env: {
      ...process.env,
      GATEWAY_BASE_URL: gatewayUrl,
      RUN_SERVICE_SMOKE: 'false',
    },
  });
} catch (error) {
  spawnSync('docker', ['logs', containerName], { cwd: repositoryRoot, stdio: 'inherit' });
  throw error;
} finally {
  cleanup();
}
