import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();

describe('service database boundary', () => {
  it('prevents a service from importing another service Prisma client or model', () => {
    const servicesDir = path.join(rootDir, 'services');
    const services = fs.readdirSync(servicesDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);

    for (const service of services) {
      const srcDir = path.join(servicesDir, service, 'src');
      if (!fs.existsSync(srcDir)) continue;

      const visit = (directory: string) => {
        for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
          const fullPath = path.join(directory, entry.name);
          if (entry.isDirectory()) {
            visit(fullPath);
          } else if (entry.name.endsWith('.ts')) {
            const contents = fs.readFileSync(fullPath, 'utf8');
            for (const otherService of services) {
              if (otherService === service) continue;
              const foreignPrismaImport = new RegExp('from.*services/' + otherService + '/.*prisma');
              expect(contents).not.toMatch(foreignPrismaImport);
            }
          }
        }
      };

      visit(srcDir);
    }
  });
});
