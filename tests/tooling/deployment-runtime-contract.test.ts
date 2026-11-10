import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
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

  it('keeps AI deployment opt-in, internal-only, and provider-off by default', () => {
    const compose = fs.readFileSync(path.join(repositoryRoot, 'docker-compose.production.yml'), 'utf8').replace(/\r\n/g, '\n');
    const aiService = compose.match(/  ai-service:\n([\s\S]*?)(?=\n  [a-z][a-z0-9-]*:\n|\nnetworks:|$)/)?.[0] ?? '';
    const authService = compose.match(/  auth-service:\n([\s\S]*?)(?=\n  [a-z][a-z0-9-]*:\n|\nnetworks:|$)/)?.[0] ?? '';
    const courseService = compose.match(/  catalog-service:\n([\s\S]*?)(?=\n  [a-z][a-z0-9-]*:\n|\nnetworks:|$)/)?.[0] ?? '';
    const learningService = compose.match(/  learning-service:\n([\s\S]*?)(?=\n  [a-z][a-z0-9-]*:\n|\nnetworks:|$)/)?.[0] ?? '';
    const dockerignore = fs.readFileSync(path.join(repositoryRoot, '.dockerignore'), 'utf8');
    const manifest = JSON.parse(fs.readFileSync(path.join(repositoryRoot, 'services/ai-service/package.json'), 'utf8')) as { scripts?: Record<string, string> };
    const envValidator = fs.readFileSync(path.join(repositoryRoot, 'packages/env-validator/src/index.ts'), 'utf8');

    expect(aiService).toContain('profiles: [ai]');
    expect(aiService).toMatch(/env_file:\s*\n\s*- path: \$\{AI_ENV_FILE:-\.\/services\/ai-service\/\.env\.production\}\s*\n\s*required: false/);
    expect(aiService).not.toMatch(/AI_ENV_FILE:\?/);
    expect(envValidator).toContain('AI service requires valid DATABASE_URL_AI and DIRECT_URL_AI values');
    expect(aiService).toContain('AI_PROVIDER_DISPATCH_ENABLED: "false"');
    expect(aiService).toContain('networks: [ai-internal]');
    expect(aiService).toContain('AUTH_SERVICE_URL: http://auth-service:3001');
    expect(aiService).toContain('COURSE_SERVICE_URL: http://catalog-service:3002');
    expect(aiService).toContain('LEARNING_SERVICE_URL: http://learning-service:3006');
    expect(authService).toContain('networks: [default, ai-internal]');
    expect(courseService).toContain('networks: [default, ai-internal]');
    expect(learningService).toContain('networks: [default, ai-internal]');
    expect(courseService).toContain('AI_SERVICE_URL: http://ai-service:3007');
    expect(learningService).toContain('AI_SERVICE_URL: http://ai-service:3007');
    expect(aiService).not.toContain('ports:');
    expect(aiService).not.toContain('KAFKA_BROKER');
    expect(dockerignore).toMatch(/(^|\n)\.env\*/);
    expect(manifest.scripts?.['prisma:migrate:deploy']).toContain('prisma-migrate-retry.js');
  });

  it('parses production Compose without an AI env file while AI runtime validation still fails closed', () => {
    const env = { ...process.env };
    delete env.AI_ENV_FILE;
    for (const name of ['AUTH_ENV_FILE', 'COURSE_ENV_FILE', 'LEARNING_ENV_FILE', 'MEDIA_ENV_FILE', 'NOTIFICATION_ENV_FILE', 'PAYMENT_ENV_FILE']) {
      env[name] = './.env.example';
    }
    const result = spawnSync('docker', [
      'compose', '--profile', 'ai', '--env-file', '.env.production.example',
      '-f', 'docker-compose.yml', '-f', 'docker-compose.production.yml',
      'config', '--quiet',
    ], { cwd: repositoryRoot, env, encoding: 'utf8' });

    if (result.error && (result.error as NodeJS.ErrnoException).code === 'ENOENT') return;
    expect(result.error?.message).toBeUndefined();
    expect(result.status, result.stderr).toBe(0);
  });
});
