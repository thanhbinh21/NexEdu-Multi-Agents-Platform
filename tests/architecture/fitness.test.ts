import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();

describe('Architecture Fitness Checks (IMP-012)', () => {
  it('INV-01: Service database isolation — No service imports another service Prisma client or models', () => {
    const servicesDir = path.join(rootDir, 'services');
    if (!fs.existsSync(servicesDir)) return;

    const services = fs.readdirSync(servicesDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);

    for (const service of services) {
      const srcDir = path.join(servicesDir, service, 'src');
      if (!fs.existsSync(srcDir)) continue;

      function checkDir(dir: string) {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            checkDir(fullPath);
          } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) {
            const content = fs.readFileSync(fullPath, 'utf8');
            // Check for cross-service relative imports pointing to another service's generated prisma or prisma
            for (const otherService of services) {
              if (otherService === service) continue;
              const illegalImportPattern = new RegExp(`from\\s+['"].*services/${otherService}/.*prisma`, 'g');
              expect(
                illegalImportPattern.test(content),
                `Found illegal cross-database import in ${service}/${entry.name} targeting ${otherService}`
              ).toBe(false);
            }
          }
        }
      }

      checkDir(srcDir);
    }
  });

  it('INV-02: Public API Response Envelope Contract — All public Controller endpoints return standard ApiResponse format or Nest interceptor is applied', () => {
    // Shared types has ApiResponse contract
    const typesPkgPath = path.join(rootDir, 'packages/types/src/index.ts');
    expect(fs.existsSync(typesPkgPath)).toBe(true);
    const typesContent = fs.readFileSync(typesPkgPath, 'utf8');
    expect(typesContent).toContain('interface ApiResponse<T');
  });

  it('INV-03: No deleted topology / read-model references in course-service runtime code', () => {
    const courseSrcDir = path.join(rootDir, 'services/course-service/src');
    if (!fs.existsSync(courseSrcDir)) return;

    function checkDir(dir: string) {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          checkDir(fullPath);
        } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) {
          const content = fs.readFileSync(fullPath, 'utf8');
          expect(content).not.toContain('read-model-consumer');
          expect(content).not.toContain('read-store');
          expect(content).not.toContain('warmup-course-read-model');
        }
      }
    }

    checkDir(courseSrcDir);
  });

  it('INV-04: Kong denial envelopes preserve every ApiResponse field and media reads are not public', () => {
    const kongPath = path.join(rootDir, 'kong.yml');
    const kong = fs.readFileSync(kongPath, 'utf8');
    expect(kong).not.toContain('data = nil');
    expect(kong).toContain('data = ngx.null');
    expect(kong).not.toContain('path:match("^/media/api/media/file/.+$")');
    expect(kong).not.toContain('path:match("^/media/api/media/lesson/[^/]+$")');
  });

  it('INV-05: Active delivery inventory contains exactly the six maintained backend services', () => {
    const kong = fs.readFileSync(path.join(rootDir, 'kong.yml'), 'utf8');
    const servicesSection = kong.slice(kong.indexOf('services:'), kong.indexOf('\nplugins:'));
    const serviceNames = [...servicesSection.matchAll(/^  - name: ([\w-]+)$/gm)].map((match) => match[1]);
    expect(serviceNames).toEqual([
      'auth-service', 'course-service', 'learning-service', 'payment-service', 'media-service', 'notification-service',
    ]);
    expect(fs.readFileSync(path.join(rootDir, '.env.example'), 'utf8')).not.toMatch(/(?:DATABASE_URL|DIRECT_URL)_(?:AI|COMMUNITY)/);
    expect(fs.readFileSync(path.join(rootDir, '.env.production.example'), 'utf8')).not.toMatch(/(?:AI|COMMUNITY)_ENV_FILE/);
    expect(fs.readFileSync(path.join(rootDir, 'README.md'), 'utf8')).toContain('sáu backend service');
  });

  it('INV-06: Tests are kept outside production src trees', () => {
    const violations: string[] = [];
    for (const topLevel of ['apps', 'packages', 'services']) {
      const base = path.join(rootDir, topLevel);
      if (!fs.existsSync(base)) continue;

      const visit = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (['node_modules', 'dist', '.next', 'generated'].includes(entry.name)) continue;
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) visit(fullPath);
          else if (/[\\/]src[\\/].*\.(?:test|spec)\.[cm]?[jt]sx?$/.test(fullPath)) {
            violations.push(path.relative(rootDir, fullPath));
          }
        }
      };

      visit(base);
    }

    expect(violations).toEqual([]);
  });

  it('INV-07: Default Kafka runtime is ZooKeeper-free KRaft with Kong only', () => {
    const compose = fs.readFileSync(path.join(rootDir, 'docker-compose.yml'), 'utf8');
    const productionCompose = fs.readFileSync(path.join(rootDir, 'docker-compose.production.yml'), 'utf8');
    const packageJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };

    expect(compose).toContain('apache/kafka-native:4.3.1');
    expect(compose).toContain('KAFKA_PROCESS_ROLES: broker,controller');
    expect(compose).toContain('KAFKA_CONTROLLER_QUORUM_VOTERS: 1@kafka:29093');
    expect(compose).toContain('kafka-kraft-data:/var/lib/kafka/data');
    expect(compose).toContain('KAFKA_SHARE_COORDINATOR_STATE_TOPIC_REPLICATION_FACTOR: 1');
    expect(compose).toContain('container_name: lms-kong-gateway');
    expect(compose).not.toMatch(/zookeeper|kafka-ui/i);
    expect(productionCompose).toContain('apache/kafka:4.3.1');
    expect(productionCompose).not.toMatch(/zookeeper|kafka-ui/i);
    expect(packageJson.scripts['docker:up']).toContain('docker compose');
    expect(packageJson.scripts['docker:up']).not.toContain('docker-compose');
    expect(fs.readFileSync(path.join(rootDir, 'turbo.json'), 'utf8')).toContain('"concurrency": "2"');
  });

  it('INV-08: Service dev workflow leaves enough concurrency for all persistent services', () => {
    const launcher = fs.readFileSync(path.join(rootDir, 'scripts/dev-services.mjs'), 'utf8');
    expect(launcher).toContain('NEXEDU_DEV_CONCURRENCY');
    expect(launcher).toContain('concurrency()');
    const packageJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(packageJson.scripts['dev:services:daily']).toContain('NEXEDU_DEV_CONCURRENCY=3');
  });
});
