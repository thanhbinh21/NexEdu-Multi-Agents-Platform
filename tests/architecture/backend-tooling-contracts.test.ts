import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const rootDir = process.cwd();
const backendOwners = ['auth', 'catalog', 'learning', 'payment', 'media', 'notification', 'ai'];

describe('backend tooling contracts', () => {
  it('keeps Learning assessment inside compiler coverage', () => {
    const config = JSON.parse(readFileSync(path.join(rootDir, 'services/learning-service/tsconfig.json'), 'utf8')) as {
      include: string[];
      exclude: string[];
    };

    expect(config.include).toContain('src/**/*');
    expect(config.exclude).not.toContain('src/assessment/**/*');
  });

  it('runs generated-client, schema, owner typecheck, lint, and architecture gates in CI', () => {
    const workflow = readFileSync(path.join(rootDir, '.github/workflows/backend-architecture.yml'), 'utf8');

    expect(workflow).toContain('pnpm prisma:generate:all');
    expect(workflow).toContain('pnpm exec eslint --config eslint.backend.config.mjs');
    expect(workflow).toContain('pnpm exec vitest run tests/architecture');

    for (const owner of backendOwners) {
      expect(workflow).toContain(`services/${owner}-service/tsconfig.json --noEmit`);
      expect(workflow).toContain(`--filter @lms/${owner}-service exec prisma validate`);
    }
  });
});
