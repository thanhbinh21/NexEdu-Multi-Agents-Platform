#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const withoutMonitoring = process.argv.slice(2).includes('--without-monitoring');

spawnSync(process.execPath, [path.join(root, 'scripts/development/assert-compose-project.mjs')], { cwd: root, stdio: 'inherit' });
spawnSync('docker', ['compose', '-p', 'nexedu', 'ps'], { cwd: root, stdio: 'inherit' });

const endpoints = [
  ['web-client', 'http://127.0.0.1:3000/'],
  ['kong', 'http://127.0.0.1:8000/auth/readyz'],
  ['auth-service', 'http://127.0.0.1:3001/readyz'],
  ['catalog-service', 'http://127.0.0.1:3002/readyz'],
  ['payment-service', 'http://127.0.0.1:3003/readyz'],
  ['platform-service', 'http://127.0.0.1:3004/readyz'],
  ['learning-service', 'http://127.0.0.1:3006/readyz'],
  ['ai-service', 'http://127.0.0.1:3007/readyz'],
  ...(withoutMonitoring
    ? []
    : [
        ['prometheus', 'http://127.0.0.1:9090/-/healthy'],
        ['grafana', 'http://127.0.0.1:3031/api/health'],
      ]),
];

let failures = 0;
console.log('\n[health] Runtime HTTP readiness:');
for (const [name, url] of endpoints) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(2_500) });
    const ok = response.ok;
    if (!ok) failures += 1;
    console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(18)} ${response.status} ${url}`);
  } catch {
    failures += 1;
    console.log(`  DOWN ${name.padEnd(18)} --- ${url}`);
  }
}

process.exitCode = failures > 0 ? 1 : 0;
