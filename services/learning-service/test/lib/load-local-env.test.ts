import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadLocalEnv } from '../../src/lib/load-env.js';

const testKey = `NEXEDU_LOAD_LOCAL_ENV_${process.pid}`;
const originalCwd = process.cwd();
const originalValue = process.env[testKey];

afterEach(() => {
  process.chdir(originalCwd);
  if (originalValue === undefined) delete process.env[testKey];
  else process.env[testKey] = originalValue;
});

describe('loadLocalEnv', () => {
  it('loads service-local .env values without overriding shell values', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexedu-env-'));
    fs.writeFileSync(path.join(tempDir, '.env'), `${testKey}=from-file\n`);
    process.env[testKey] = 'from-shell';
    process.chdir(tempDir);

    loadLocalEnv();

    expect(process.env[testKey]).toBe('from-shell');
  });

  it('loads a missing shell value from the service-local .env', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexedu-env-'));
    fs.writeFileSync(path.join(tempDir, '.env'), `${testKey}="from-file"\n`);
    delete process.env[testKey];
    process.chdir(tempDir);

    loadLocalEnv();

    expect(process.env[testKey]).toBe('from-file');
  });
});
