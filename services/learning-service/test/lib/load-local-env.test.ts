import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadLocalEnv } from '../../src/lib/load-env.js';
import { validateAiEnvironment } from '../../src/ai/ai-policy.js';

const testKey = `NEXEDU_LOAD_LOCAL_ENV_${process.pid}`;
let originalCwd: string;
let originalValue: string | undefined;
const temporaryDirectories: string[] = [];

beforeEach(() => {
  originalCwd = process.cwd();
  originalValue = process.env[testKey];
});

afterEach(() => {
  process.chdir(originalCwd);
  const tempDirs = [...temporaryDirectories];
  for (const directory of tempDirs) fs.rmSync(directory, { recursive: true, force: true });
  const leakedDirectoryCount = tempDirs.filter((directory) => fs.existsSync(directory)).length;
  temporaryDirectories.length = 0;
  if (originalValue === undefined) delete process.env[testKey];
  else process.env[testKey] = originalValue;
  expect(leakedDirectoryCount).toBe(0);
});

describe('loadLocalEnv', () => {
  it('rejects retired configuration without including credential values in errors', () => {
    let message = '';
    try { validateAiEnvironment({ NEXEDU_OPERATOR_API_KEY: 'never-print-this-fixture-key' }); }
    catch (error) { message = (error as Error).message; }
    expect(message).toContain('NEXEDU_OPERATOR_API_KEY');
    expect(message).not.toContain('never-print-this-fixture-key');
  });

  it('validates safe-off examples and rejects invalid boolean overrides', () => {
    expect(() => validateAiEnvironment({ NEXEDU_OPERATOR_ENABLED: 'false',
      NEXEDU_COMPANION_ENABLED: 'false' })).not.toThrow();
    expect(() => validateAiEnvironment({ NEXEDU_OPERATOR_ALLOW_APPLY: 'yes' })).toThrow('NEXEDU_OPERATOR_ALLOW_APPLY');
    expect(() => validateAiEnvironment({ NEXEDU_COMPANION_APPROVED_POLICY: 'unapproved' })).toThrow('NEXEDU_COMPANION_APPROVED_POLICY');
    expect(() => validateAiEnvironment({ NEXEDU_COMPANION_PROVIDER: 'groq' })).toThrow('NEXEDU_COMPANION_PROVIDER');
    expect(() => validateAiEnvironment({ NEXEDU_COMPANION_GEMINI_MODEL: 'unqualified' })).toThrow('NEXEDU_COMPANION_GEMINI_MODEL');
  });

  it('loads service-local .env values without overriding shell values', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexedu-env-'));
    temporaryDirectories.push(tempDir);
    fs.writeFileSync(path.join(tempDir, '.env'), `${testKey}=from-file\n`);
    process.env[testKey] = 'from-shell';
    process.chdir(tempDir);

    loadLocalEnv();

    expect(process.env[testKey]).toBe('from-shell');
  });

  it('loads a missing shell value from the service-local .env', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexedu-env-'));
    temporaryDirectories.push(tempDir);
    fs.writeFileSync(path.join(tempDir, '.env'), `${testKey}="from-file"\n`);
    delete process.env[testKey];
    process.chdir(tempDir);

    loadLocalEnv();

    expect(process.env[testKey]).toBe('from-file');
  });
});
