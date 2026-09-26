import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertDevelopmentTargetUrl,
  resolveDevelopmentTarget,
  targetEnvironment,
  verifyDevelopmentTarget,
} from '../../scripts/lib/development-targets.mjs';

const authUrl = (host = 'ep-odd-dew-a1dd5hjf.c-2.us-east-1.aws.neon.tech', query = 'sslmode=require&schema=public', database = 'neondb') =>
  `postgresql://user:password@${host}/${database}?${query}`;

describe('development database target gate', () => {
  it('accepts only the configured owner endpoint and its pooler', () => {
    expect(assertDevelopmentTargetUrl('auth', authUrl())).toMatchObject({
      projectId: 'square-violet-23854542',
      branchId: 'br-flat-night-a1du0npf',
      endpointType: 'direct',
      database: 'neondb',
      schema: 'public',
    });
    expect(assertDevelopmentTargetUrl('auth', authUrl('ep-odd-dew-a1dd5hjf-pooler.c-2.us-east-1.aws.neon.tech'))).toMatchObject({
      endpointType: 'pooler',
    });
  });

  it.each([
    ['another endpoint', authUrl('ep-other-endpoint.c-2.us-east-1.aws.neon.tech')],
    ['another database', authUrl(undefined, 'sslmode=require&schema=public', 'postgres')],
    ['another schema', authUrl(undefined, 'sslmode=require&schema=private')],
  ])('rejects %s without disclosing URL credentials', (_reason, url) => {
    expect(() => assertDevelopmentTargetUrl('auth', url)).toThrow();
    try {
      assertDevelopmentTargetUrl('auth', url);
    } catch (error) {
      expect((error as Error).message).not.toContain('password');
    }
  });

  it('validates service URL overrides before selecting them', () => {
    expect(() => resolveDevelopmentTarget('auth', {
      env: { NODE_ENV: 'development', DATABASE_URL_AUTH: authUrl('ep-wrong.c-2.us-east-1.aws.neon.tech') },
    })).toThrow(/expected Neon project square-violet-23854542/);
    expect(() => resolveDevelopmentTarget('auth', {
      env: { NODE_ENV: 'development', DATABASE_URL: authUrl('ep-wrong.c-2.us-east-1.aws.neon.tech') },
    })).toThrow(/expected Neon project square-violet-23854542/);
  });

  it('routes database-facing service commands through the target gate', () => {
    const servicesRoot = path.resolve(process.cwd(), 'services');
    const serviceDirectories = fs.readdirSync(servicesRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory());

    for (const directory of serviceDirectories) {
      const packagePath = path.join(servicesRoot, directory.name, 'package.json');
      if (!fs.existsSync(packagePath)) continue;
      const { scripts = {} } = JSON.parse(fs.readFileSync(packagePath, 'utf8')) as { scripts?: Record<string, string> };

      for (const [name, command] of Object.entries(scripts)) {
        if (name === 'prisma:migrate:deploy') {
          expect(command, `${directory.name} ${name}`).toContain('prisma-migrate-retry.js');
        } else if (/^prisma:(push|migrate|migrate:status|studio)$/.test(name) || /backfill/.test(name) || name === 'verify:content-readiness') {
          expect(command, `${directory.name} ${name}`).toContain('with-development-database.mjs');
        }
      }
    }
  });

  it('passes the verified URL to child commands so guard and writer share one target', () => {
    const target = assertDevelopmentTargetUrl('auth', authUrl());
    const env = targetEnvironment(target, { TOKEN: 'keep' });
    expect(env).toMatchObject({
      NODE_ENV: 'development',
      DATABASE_URL: target.connectionString,
      DIRECT_URL: target.connectionString,
      DATABASE_URL_AUTH: target.connectionString,
      TOKEN: 'keep',
    });
  });

  it('checks database identity inside a read-only transaction', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ database: 'neondb', schema: 'public' }] })
      .mockResolvedValueOnce({ rows: [] });
    const end = vi.fn();
    class ClientMock {
      connect = vi.fn();
      query = query;
      end = end;
      constructor(_options: unknown) {}
    }
    await verifyDevelopmentTarget(assertDevelopmentTargetUrl('auth', authUrl()), { ClientClass: ClientMock as any });
    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      'BEGIN READ ONLY',
      'SELECT current_database() AS database, current_schema() AS schema',
      'ROLLBACK',
    ]);
    expect(end).toHaveBeenCalledOnce();
  });
});
