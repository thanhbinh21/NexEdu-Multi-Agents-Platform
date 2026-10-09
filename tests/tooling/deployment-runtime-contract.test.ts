import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const repositoryRoot = path.resolve(import.meta.dirname, '../..');

describe('production deploy runtime contract', () => {
  it('uses the workspace Node engine for service build and runtime images', () => {
    const dockerfile = fs.readFileSync(path.join(repositoryRoot, 'Dockerfile.service'), 'utf8');

    expect(dockerfile.match(/^FROM node:24-alpine AS /gm)).toHaveLength(2);
    expect(dockerfile).not.toContain('node:20-alpine');
  });

  it('blocks deployment until an authorized production migration entrypoint exists', () => {
    const deployScript = fs.readFileSync(path.join(repositoryRoot, 'scripts/deploy-lightsail.sh'), 'utf8');

    expect(deployScript).toContain('production migration entrypoint is not configured');
    expect(deployScript).not.toContain('pnpm prisma:migrate:deploy:all');
    expect(deployScript).toContain('exit 1');
  });
});
