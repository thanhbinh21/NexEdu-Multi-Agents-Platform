import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const rootDir = process.cwd();
const backendOwners = ['auth', 'catalog', 'learning', 'payment', 'platform', 'ai'];

describe('backend tooling contracts', () => {
  it('contains exactly six deployable owner packages', () => {
    const services = path.join(rootDir, 'services');
    const manifests = readdirSync(services).filter((directory) => existsSync(path.join(services, directory, 'package.json')));
    expect(manifests.sort()).toEqual(backendOwners.map((owner) => `${owner}-service`).sort());
  });
  it('uses SePay and provider-neutral Order columns in the candidate schema', () => {
    const schema = readFileSync(path.join(rootDir, 'services/payment-service/prisma/schema.prisma'), 'utf8');
    expect(schema.match(/enum PaymentMethod\s*\{([^}]+)/)?.[1].trim()).toBe('SEPAY');
    expect(schema).toMatch(/paymentCode\s+String\s+@unique\s+@map\("payment_code"\)/);
    expect(schema).not.toContain('vnp_txn_ref');
    expect(schema).not.toContain('vnpay_audits');
  });
  it('serves current roadmap routes without retired Web entrypoints', () => {
    const app = path.join(rootDir, 'apps/web-client/src/app');
    expect(existsSync(path.join(app, '(public)/roadmaps'))).toBe(true);
    expect(existsSync(path.join(app, '(public)/creator-paths'))).toBe(true);
    for (const route of [
      '(public)/learning-packs', '(public)/knowledge', '(public)/technology',
      '(admin)/admin/(content)/archive', '(admin)/admin/(content)/learning-path-catalog',
      '(learning)/learn/unit', '(learning)/dashboard/(study)/knowledge-paths',
      'api/my-roadmaps/legacy-sources',
    ]) {
      expect(existsSync(path.join(app, route)), route).toBe(false);
    }
  });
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
