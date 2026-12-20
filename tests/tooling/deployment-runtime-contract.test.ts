import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const repositoryRoot = path.resolve(import.meta.dirname, '../..');

describe('production deploy runtime contract', () => {
  it('provisions Grafana dashboards from the read-only Compose mount', () => {
    const compose = fs.readFileSync(path.join(repositoryRoot, 'docker-compose.yml'), 'utf8');
    const provider = fs.readFileSync(path.join(repositoryRoot, 'observability/grafana/provisioning/dashboards/dashboards.yaml'), 'utf8');
    const directory = provider.match(/path: (\S+)/)?.[1];
    expect(compose).toContain(`./observability/grafana/dashboards:${directory}:ro`);
  });

  it('gates the entire Grafana subpath before stripping credentials and forwarding to Grafana', () => {
    const compose = fs.readFileSync(path.join(repositoryRoot, 'docker-compose.production.yml'), 'utf8');
    const grafana = compose.split('  grafana:')[1].split('  catalog-postgres:')[0];
    expect(grafana).toContain('PathPrefix(`/grafana/`)');
    expect(grafana).toContain('nexedu-grafana-auth,nexedu-grafana-private,nexedu-grafana-strip');
    expect(grafana).toContain('forwardauth.authrequestheaders: Cookie');
    expect(grafana).toContain('forwardauth.authresponseheaders: X-Webauth-User');
    for (const header of ['Cookie', 'Authorization']) {
      expect(grafana).toContain(`customrequestheaders.${header}: ""`);
    }
    expect(grafana).toContain('GF_AUTH_ANONYMOUS_ENABLED: "false"');
    expect(grafana).toContain('GF_AUTH_PROXY_WHITELIST: ${GRAFANA_PROXY_IP:-127.0.0.1}');
    expect(grafana).toContain('GF_USERS_AUTO_ASSIGN_ORG_ROLE: Viewer');
  });

  it('checks Web liveness and Kong locally without rendering the homepage or running the Kong CLI', async () => {
    const compose = fs.readFileSync(path.join(repositoryRoot, 'docker-compose.production.yml'), 'utf8');
    expect(compose).toContain('http://127.0.0.1:3000/livez');
    expect(compose).toContain('/dev/tcp/127.0.0.1/8001');
    expect(compose).toContain('GET /status HTTP/1.0');
    const { GET } = await import('../../apps/web-client/src/app/livez/route');
    const response = GET();
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('OK');
  });

  it('initializes only the Catalog owner database and keeps provider keys out of dispatcher binding', () => {
    const compose = fs.readFileSync(path.join(repositoryRoot, 'docker-compose.production.yml'), 'utf8').replace(/\r\n/g, '\n');
    const postgres = compose.match(/  catalog-postgres:\n([\s\S]*?)(?=\n  [a-z][a-z0-9-]*:)/)?.[0] ?? '';
    expect(postgres).toContain('POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?');
    const dispatcher = compose.match(/  ai-dispatcher:\n([\s\S]*?)(?=\n  [a-z][a-z0-9-]*:)/)?.[0] ?? '';
    expect(dispatcher).toContain('AI_DISPATCHER_ENV_FILE');
    expect(dispatcher).not.toContain('path: ${AI_ENV_FILE:');
  });
  it('never defaults production services to Development credential files', () => {
    const compose = fs.readFileSync(path.join(repositoryRoot, 'docker-compose.production.yml'), 'utf8');
    for (const owner of ['auth', 'catalog', 'payment', 'platform', 'learning']) {
      expect(compose).toContain(`./services/${owner}-service/.env.production`);
      expect(compose).not.toMatch(new RegExp(`services/${owner}-service/\\.env\\}`));
    }
  });
  it('routes both supporting surfaces to the single disabled-by-default Platform candidate', () => {
    const compose = fs.readFileSync(path.join(repositoryRoot, 'docker-compose.production.yml'), 'utf8');
    const kong = fs.readFileSync(path.join(repositoryRoot, 'kong.yml'), 'utf8').replace(/\r\n/g, '\n');
    expect(compose).toMatch(/^  platform-service:/m);
    expect(compose).not.toMatch(/^  (?:media|notification)-service:/m);
    expect(compose).not.toContain('PLATFORM_RUNTIME_ENABLED');
    for (const prefix of ['/media', '/notification', '/media/api/upload/complete']) {
      expect(kong).toContain(`- ${prefix}\n        strip_path: false`);
    }
    expect(kong).not.toContain('host.docker.internal:3005');
  });
  it('uses the workspace Node engine for service build and runtime images', () => {
    const dockerfile = fs.readFileSync(path.join(repositoryRoot, 'Dockerfile.service'), 'utf8');

    expect(dockerfile.match(/^FROM node:24-alpine AS /gm)).toHaveLength(2);
    expect(dockerfile).not.toContain('node:20-alpine');
  });

  it('keeps production monitoring opt-in and binds the standalone transcription worker', () => {
    const production = fs.readFileSync(path.join(repositoryRoot, 'docker-compose.production.yml'), 'utf8').replace(/\r\n/g, '\n');
    const worker = production.match(/  course-transcription-worker:\n([\s\S]*?)(?=\n  [a-z][a-z0-9-]*:\n|\nvolumes:|$)/)?.[0] ?? '';
    const dockerfile = fs.readFileSync(path.join(repositoryRoot, 'Dockerfile.service'), 'utf8');
    const networks = production.match(/networks:\n([\s\S]*)$/)?.[1] ?? '';

    const base = fs.readFileSync(path.join(repositoryRoot, 'docker-compose.yml'), 'utf8').replace(/\r\n/g, '\n');
    for (const service of ['otel-collector', 'prometheus', 'jaeger', 'grafana']) {
      const section = base.match(new RegExp(`  ${service}:\n([\s\S]*?)(?=\n  [a-z][a-z0-9-]*:\n|\nvolumes:|$)`))?.[0] ?? '';
      expect(section).not.toContain('profiles:');
      expect(production).toMatch(new RegExp(`  ${service}:\\n    profiles: \\[monitoring\\]\\n    restart: unless-stopped`));
    }
    const collector = production.split('  otel-collector:\n')[1]?.split('\n  prometheus:')[0];
    expect(collector).toContain('networks: [default, ai-internal, observability, observability-host]');
    expect(production).toContain('env_file: ${OBSERVABILITY_ENV_FILE:-./observability/.env.production}');
    expect(production).toContain('OTEL_SDK_DISABLED: ${OTEL_SDK_DISABLED:-true}');
    const web = production.match(/  web-client:\n([\s\S]*?)(?=\nvolumes:|$)/)?.[0] ?? '';
    expect(web).toContain('MONITORING_MODE: ${MONITORING_MODE:-off}');
    expect(worker).toContain('args: { SERVICE_FILTER: "@lms/catalog-service" }');
    expect(worker).toContain('COURSE_ENV_FILE');
    expect(worker).toContain('command: ["node", "/app/dist/infrastructure/jobs/transcription.worker.js"]');
    expect(worker).toContain('NEXEDU_PROCESS_ROLE: transcription-worker');
    expect(worker).toContain('AI_SERVICE_URL: http://ai-service:3007');
    expect(worker).toContain('networks: [default, ai-internal, cache-internal]');
    expect(dockerfile).toContain('apk add --no-cache ffmpeg');
    for (const [name, fallback] of Object.entries({
      AUTH_IMAGE: 'auth-service', CATALOG_IMAGE: 'catalog-service', PAYMENT_IMAGE: 'payment-service',
      PLATFORM_IMAGE: 'platform-service', LEARNING_IMAGE: 'learning-service', AI_IMAGE: 'ai-service', WEB_IMAGE: 'web-client',
    })) {
      expect(production).toContain(`image: \u0024{${name}:-nexedu/${fallback}:local}`);
    }
    expect(networks).toContain('dokploy-network:');
    expect(production).toContain('traefik.http.routers.nexedu-web.rule: Host(`${WEB_HOST:-nexedu.click}`)');
    expect(production).toContain('traefik.http.routers.nexedu-api.rule: Host(`${API_HOST:-api.nexedu.click}`)');
    expect(production).toContain('ports: !reset []');
  });

  it('runs the service process directly so stop signals reach its shutdown hooks', () => {
    const dockerfile = fs.readFileSync(path.join(repositoryRoot, 'Dockerfile.service'), 'utf8');

    expect(dockerfile).toContain('exec node --import /app/packages/logger/dist/telemetry.js /app/dist/main.js');
    expect(dockerfile).toContain('exec node /app/apps/web-client/server.js');
  });

  it('preserves the deployed logger package for the backend telemetry preload', () => {
    const dockerfile = fs.readFileSync(path.join(repositoryRoot, 'Dockerfile.service'), 'utf8');

    expect(dockerfile).toContain('ln -s ../node_modules/@lms/logger /prod/packages/logger');
    expect(dockerfile).toContain("OTEL_SDK_DISABLED=true node --import /app/packages/logger/dist/telemetry.js -e ''");
  });

  it('rejects a conflicting Compose project name before any repo Compose script runs', () => {
    const conflict = spawnSync(process.execPath, ['scripts/development/assert-compose-project.mjs'], {
      cwd: repositoryRoot, env: { ...process.env, COMPOSE_PROJECT_NAME: 'unexpected-project' }, encoding: 'utf8',
    });
    expect(conflict.status).toBe(1);
    expect(conflict.stderr).toContain('COMPOSE_PROJECT_NAME must be nexedu');
    const target = spawnSync(process.execPath, ['scripts/development/assert-compose-project.mjs'], {
      cwd: repositoryRoot, env: { ...process.env, COMPOSE_PROJECT_NAME: 'nexedu' }, encoding: 'utf8',
    });
    expect(target.status).toBe(0);
  });

  it('routes production start through its explicit cutover-gated entrypoint', () => {
    const deployScript = fs.readFileSync(path.join(repositoryRoot, 'scripts/operations/deploy-lightsail.sh'), 'utf8');
    const productionDeploy = fs.readFileSync(path.join(repositoryRoot, 'scripts/operations/deploy-production.mjs'), 'utf8');
    const { scripts } = JSON.parse(fs.readFileSync(path.join(repositoryRoot, 'package.json'), 'utf8'));

    expect(deployScript).toContain('exec node scripts/operations/deploy-production.mjs');
    expect(scripts['prod:up']).toBe('bash scripts/operations/deploy-lightsail.sh');
    expect(productionDeploy).toContain('P3_CUTOVER_APPROVED');
    expect(productionDeploy).not.toContain('prisma:migrate:deploy:all');
  });

  it('waits for private PostgreSQL and mounts its CA for migrated services', () => {
    const production = fs.readFileSync(path.join(repositoryRoot, 'docker-compose.production.yml'), 'utf8').replace(/\r\n/g, '\n');
    const base = fs.readFileSync(path.join(repositoryRoot, 'docker-compose.yml'), 'utf8').replace(/\r\n/g, '\n');
    const section = (source: string, service: string) => source.match(new RegExp(`  ${service}:\\n([\\s\\S]*?)(?=\\n  [a-z][a-z0-9-]*:\\n|\\nvolumes:|$)`))?.[0] ?? '';
    const postgres = section(production, 'catalog-postgres');
    const kafka = section(production, 'kafka');
    const basePostgres = section(base, 'catalog-postgres');

    expect(basePostgres).toContain('default:\n        aliases: [course-db, ai-db]');
    expect(postgres).toContain('ai-internal: {}');
    expect(postgres).toContain('ports: !reset []');
    for (const owner of ['auth', 'learning', 'payment', 'platform']) {
      const service = section(production, `${owner}-service`);
      expect(service).toContain('catalog-postgres:\n        condition: service_healthy');
      expect(service).toContain('./services/auth-service/postgres-ca.crt:/run/certs/postgres-ca.crt:ro');
      if (owner === 'auth' || owner === 'learning') {
        expect(service).toContain('NODE_EXTRA_CA_CERTS: /run/certs/postgres-ca.crt');
      }
    }
    expect(section(production, 'auth-service')).toContain('redis-auth:\n        condition: service_healthy');
    expect(kafka).toContain('networks: [default, ai-internal]');
    expect(kafka).toContain('ports: !reset []');
    for (const role of ['ai-service', 'ai-dispatcher', 'ai-worker']) {
      const service = section(production, role);
      expect(service).toContain('networks: [ai-internal, cache-internal]');
      expect(service).toContain('catalog-postgres:\n        condition: service_healthy');
      expect(service).toContain('kafka:\n        condition: service_healthy');
    }
  });

  it('keeps AI internal-only and dispatcher provider-off while wiring Kong and owner networks', () => {
    const compose = fs.readFileSync(path.join(repositoryRoot, 'docker-compose.production.yml'), 'utf8').replace(/\r\n/g, '\n');
    const kongService = compose.match(/  kong:\n([\s\S]*?)(?=\n  [a-z][a-z0-9-]*:\n|\nnetworks:|$)/)?.[0] ?? '';
    const aiService = compose.match(/  ai-service:\n([\s\S]*?)(?=\n  [a-z][a-z0-9-]*:\n|\nnetworks:|$)/)?.[0] ?? '';
    expect(aiService).toContain('mem_limit: 512m');
    const aiWorker = compose.match(/  ai-worker:\n([\s\S]*?)(?=\n  [a-z][a-z0-9-]*:\n|\nnetworks:|$)/)?.[0] ?? '';
    expect(aiWorker).toContain('mem_limit: 512m');
    expect(aiWorker).toContain('NODE_OPTIONS: --max-old-space-size=320');
    const aiDispatcher = compose.match(/  ai-dispatcher:\n([\s\S]*?)(?=\n  [a-z][a-z0-9-]*:\n|\nnetworks:|$)/)?.[0] ?? '';
    const authService = compose.match(/  auth-service:\n([\s\S]*?)(?=\n  [a-z][a-z0-9-]*:\n|\nnetworks:|$)/)?.[0] ?? '';
    const courseService = compose.match(/  catalog-service:\n([\s\S]*?)(?=\n  [a-z][a-z0-9-]*:\n|\nnetworks:|$)/)?.[0] ?? '';
    const learningService = compose.match(/  learning-service:\n([\s\S]*?)(?=\n  [a-z][a-z0-9-]*:\n|\nnetworks:|$)/)?.[0] ?? '';
    const dockerignore = fs.readFileSync(path.join(repositoryRoot, '.dockerignore'), 'utf8');
    const manifest = JSON.parse(fs.readFileSync(path.join(repositoryRoot, 'services/ai-service/package.json'), 'utf8')) as { scripts?: Record<string, string> };
    const envValidator = fs.readFileSync(path.join(repositoryRoot, 'packages/env-validator/src/index.ts'), 'utf8');

    expect(aiService).not.toContain('profiles: [ai]');
    expect(aiService).toMatch(/env_file:\s*\n\s*- path: \$\{AI_ENV_FILE:-\.\/services\/ai-service\/\.env\.production\}\s*\n\s*required: false/);
    expect(aiService).not.toMatch(/AI_ENV_FILE:\?/);
    expect(envValidator).toContain('AI service requires valid DATABASE_URL_AI and DIRECT_URL_AI values');
    expect(aiDispatcher).toContain('AI_PROVIDER_DISPATCH_ENABLED: "false"');
    expect(aiService).toContain('networks: [ai-internal, cache-internal]');
    expect(kongService).toContain('networks: [default, ai-internal, dokploy-network]');
    expect(aiService).toContain('AUTH_SERVICE_URL: http://auth-service:3001');
    expect(aiService).toContain('COURSE_SERVICE_URL: http://catalog-service:3002');
    expect(aiService).toContain('LEARNING_SERVICE_URL: http://learning-service:3006');
    expect(authService).toContain('networks: [default, ai-internal, auth-internal]');
    expect(courseService).toContain('networks: [default, ai-internal, cache-internal]');
    expect(learningService).toContain('networks: [default, ai-internal]');
    expect(courseService).toContain('AI_SERVICE_URL: http://ai-service:3007');
    expect(learningService).toContain('AI_SERVICE_URL: http://ai-service:3007');
    expect(aiService).not.toContain('ports:');
    expect(dockerignore).toMatch(/(^|\n)\.env\*/);
    expect(dockerignore).toContain('**/node_modules/');
    expect(dockerignore).toContain('**/.next/');
    expect(dockerignore).toContain('.playwright-mcp');
    expect(dockerignore).toContain('.tmp');
    expect(manifest.scripts?.['prisma:migrate:deploy']).toContain('prisma-migrate-retry.js');
  });

  it('parses lightweight production Compose without AI or monitoring credential files', () => {
    const env = { ...process.env };
    delete env.AI_ENV_FILE;
    for (const name of ['AUTH_ENV_FILE', 'COURSE_ENV_FILE', 'LEARNING_ENV_FILE', 'PLATFORM_ENV_FILE', 'PAYMENT_ENV_FILE']) {
      env[name] = './.env.example';
    }
    const result = spawnSync('docker', [
      'compose', '--env-file', '.env.production.example',
      '-f', 'docker-compose.yml', '-f', 'docker-compose.production.yml',
      'config', '--quiet',
    ], { cwd: repositoryRoot, env, encoding: 'utf8' });

    if (result.error && (result.error as NodeJS.ErrnoException).code === 'ENOENT') return;
    expect(result.error?.message).toBeUndefined();
    expect(result.status, result.stderr).toBe(0);
  }, 60_000);

  it('parses full-monitoring production Compose with its dedicated credential file', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexedu-monitoring-'));
    const credentialFile = path.join(tempDir, 'monitoring.env');
    fs.writeFileSync(credentialFile, 'GF_SECURITY_ADMIN_USER=monitoring-check\nGF_SECURITY_ADMIN_PASSWORD=temporary-check-only\n');
    const result = spawnSync('docker', [
      'compose', '--profile', 'monitoring', '--env-file', '.env.production.example',
      '-f', 'docker-compose.yml', '-f', 'docker-compose.production.yml', 'config', '--quiet',
    ], {
      cwd: repositoryRoot,
      env: {
        ...process.env,
        OBSERVABILITY_ENV_FILE: credentialFile,
        AUTH_ENV_FILE: './.env.example', COURSE_ENV_FILE: './.env.example',
        PAYMENT_ENV_FILE: './.env.example', PLATFORM_ENV_FILE: './.env.example', LEARNING_ENV_FILE: './.env.example',
      },
      encoding: 'utf8',
    });
    fs.rmSync(tempDir, { recursive: true, force: true });

    if (result.error && (result.error as NodeJS.ErrnoException).code === 'ENOENT') return;
    expect(result.error?.message).toBeUndefined();
    expect(result.status, result.stderr).toBe(0);
  }, 60_000);

  it('keeps observability private, bounded, digest-pinned, and enabled by default in Compose', () => {
    const compose = fs.readFileSync(path.join(repositoryRoot, 'docker-compose.yml'), 'utf8').replace(/\r\n/g, '\n');
    const collector = fs.readFileSync(path.join(repositoryRoot, 'observability/otel-collector.yaml'), 'utf8').replace(/\r\n/g, '\n');
    expect(collector.split('context: datapoint')[1]?.split('exporters:')[0]).toMatch(/keep_keys.*"lane".*"layer"/);
    const prometheus = fs.readFileSync(path.join(repositoryRoot, 'observability/prometheus.yaml'), 'utf8').replace(/\r\n/g, '\n');
    const devServices = fs.readFileSync(path.join(repositoryRoot, 'scripts/development/dev-services.mjs'), 'utf8');
    const dockerfile = fs.readFileSync(path.join(repositoryRoot, 'Dockerfile.service'), 'utf8');
    const production = fs.readFileSync(path.join(repositoryRoot, 'docker-compose.production.yml'), 'utf8');
    const aiAppModule = fs.readFileSync(path.join(repositoryRoot, 'services/ai-service/src/app.module.ts'), 'utf8');
    const manifest = JSON.parse(fs.readFileSync(path.join(repositoryRoot, 'package.json'), 'utf8')) as { scripts?: Record<string, string> };

    expect(compose).not.toContain('profiles: [observability]');
    expect(compose).toContain('otel/opentelemetry-collector-contrib:0.165.0@sha256:e40d61f10c9a617cca1ffd1be4d7e2b3a4b0f0001798ff07e58cabe82e618cea');
    expect(compose).toContain('jaegertracing/jaeger:2.23.0@sha256:3823829974ccfc2485d2e48b165579091f32295022ae80ca49704e2f4834116e');
    expect(compose).toContain('grafana/grafana:13.2.5@sha256:9f7aa1e1e3246aade5792d35a738049f7f32f89cd51d1956cf426a4e86268a84');
    expect(compose).toContain('prom/prometheus:v3.13.2@sha256:508729e0e2d18e11fd742a5a5ca70e557b940a93948c3c95fd0123a6fd538b69');
    const prodEnvExample = fs.readFileSync(path.join(repositoryRoot, '.env.production.example'), 'utf8');
    expect(compose).not.toContain('redis-coordination:');
    expect(compose).not.toContain('redis-cache:');
    expect(production).not.toContain('redis-coordination:');
    const redis = production.split('\n  redis-cache:')[1]?.split(/\n  [a-z]/)[0];
    expect(redis).toContain('networks: [cache-internal]');
    expect(redis).not.toContain('ports:');
    expect(redis).toContain('redis-cache-data:/data');
    expect(redis).toContain('<<: *redis-defaults');
    expect(production).toContain('--maxmemory-policy noeviction');
    expect(production).toContain('--appendonly yes');
    expect(production).toMatch(/cache-internal:\s+internal: true/);
    expect(production.match(/CACHE_REDIS_URL: redis:\/\/redis-cache:6379/g)).toHaveLength(6);
    const auth = production.split('\n  redis-auth:')[1]?.split(/\n  [a-z]/)[0];
    expect(auth).toContain('networks: [auth-internal]');
    expect(auth).not.toContain('ports:');
    expect(auth).toContain('<<: *redis-defaults');
    expect(auth).toContain('redis-auth-data:/data');
    expect(production).toMatch(/auth-internal:\s+internal: true/);
    expect(production).toContain('REDIS_URL: redis://redis-auth:6379');
    expect(prodEnvExample).not.toMatch(/^(CACHE_)?REDIS_URL=/m);
    expect(compose).toContain('127.0.0.1:4318:4318');
    expect(compose).toContain('127.0.0.1:16686:16686');
    expect(compose).toContain('127.0.0.1:9090:9090');
    expect(compose).toContain('./observability/jaeger.yaml:/etc/jaeger/jaeger.yaml:ro');
    expect(compose).toContain('GF_AUTH_ANONYMOUS_ENABLED: "false"');
    expect(compose).toContain('GF_FEATURE_TOGGLES_jaegerEnableGrpcEndpoint: "true"');
    expect(aiAppModule).toContain('LoggingMiddleware');
    expect(aiAppModule).toMatch(/consumer\.apply\(LoggingMiddleware\)\.forRoutes\('\*'\)/);
    expect(compose).toContain('name: ${NEXEDU_KAFKA_DATA_VOLUME:-nexedu_kafka-kraft-data}');
    expect(compose).toContain('name: lms-network');
    expect(prometheus).toContain('time: 7d');
    expect(collector).toContain('jaeger:4317');
    expect(collector).toContain('0.0.0.0:9464');
    expect(collector).not.toMatch(/^\s+(?:debug|logging):/m);
    expect(collector).not.toMatch(/^\s+logs:/m);
    expect(devServices).toContain('OTEL_EXPORTER_OTLP_ENDPOINT');
    expect(manifest.scripts?.['docker:up']).toBeDefined();
    expect(dockerfile).toContain('node --import /app/packages/logger/dist/telemetry.js /app/dist/main.js');
    expect(production).toContain('stop_grace_period: 35s');
    expect(production).toContain('OTEL_SERVICE_NAME: catalog-enrollment-worker');
    expect(production).toContain('NEXEDU_PROCESS_ROLE: enrollment-worker');
    expect(production).toContain('command: ["node", "/app/dist/infrastructure/jobs/enrollment.worker.js"]');

    const config = spawnSync('docker', ['compose', '-p', 'nexedu', '-f', 'docker-compose.yml', 'config', '--quiet'], {
      cwd: repositoryRoot,
      env: { ...process.env, GRAFANA_ADMIN_USER: 'development-check', GRAFANA_ADMIN_PASSWORD: 'temporary-check-only' },
      encoding: 'utf8',
    });
    if (config.error && (config.error as NodeJS.ErrnoException).code === 'ENOENT') return;
    expect(config.error?.message).toBeUndefined();
    expect(config.status, config.stderr).toBe(0);
  });
});
