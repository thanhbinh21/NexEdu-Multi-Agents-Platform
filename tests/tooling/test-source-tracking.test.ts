import { spawnSync } from 'node:child_process';
import { devNull } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const repositoryRoot = path.resolve(import.meta.dirname, '../..');

describe('test source tracking', () => {
  it('keeps test source and fixtures trackable while ignoring generated output and private inputs', () => {
    const sources = [
      'tests/architecture/new-contract.test.ts',
      'tests/integration/new-runtime.test.ts',
      'tests/e2e/new-journey.spec.ts',
      'tests/e2e/playwright.config.ts',
      'tests/seed/new-seed.test.ts',
      'tests/tooling/new-tool.test.ts',
      'tests/fixtures/media/example.mp4',
      'tests/k6/new-smoke.js',
      'services/example-service/test/example.test.ts',
      'services/learning-service/test/common/active-account.guard.test.ts',
      'services/learning-service/test/common/agent-account-transport.test.ts',
      'services/learning-service/test/career-intelligence/career-model-policy.test.ts',
      'services/learning-service/test/career-intelligence/career-roadmap-generation.test.ts',
      'apps/web-client/src/lib/example.test.ts',
    ];
    const ignored = [
      'tests/artifacts/screenshot.png',
      'tests/CV_LOCAL.pdf',
      'tests/e2e/test-results/trace.zip',
      'apps/web-client/.next/server/app/page.js',
      'packages/types/dist/example.test.js',
      'services/example-service/src/generated/prisma/index.js',
    ];
    const result = spawnSync('git', [
      '-c', `safe.directory=${repositoryRoot.replaceAll('\\', '/')}`,
      '-c', `core.excludesFile=${devNull}`,
      'check-ignore', '--no-index', '--stdin', '-z',
    ], {
      cwd: repositoryRoot,
      encoding: 'utf8',
      input: [...sources, ...ignored].join('\0') + '\0',
    });

    expect(result.error).toBeUndefined();
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout.split('\0').filter(Boolean)).toEqual(ignored);
  });
});
