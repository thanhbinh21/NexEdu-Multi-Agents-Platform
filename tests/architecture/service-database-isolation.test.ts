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
      const foreignPrismaImports = services.filter(other => other !== service)
        .map(other => new RegExp('from.*services/' + other + '/.*prisma'));
      const srcDir = path.join(servicesDir, service, 'src');
      if (!fs.existsSync(srcDir)) continue;

      const visit = (directory: string) => {
        for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
          const fullPath = path.join(directory, entry.name);
          if (entry.isDirectory()) {
            // Generated Prisma code belongs to its owner and is not authored imports.
            if (entry.name !== 'generated') visit(fullPath);
          } else if (entry.name.endsWith('.ts')) {
            const contents = fs.readFileSync(fullPath, 'utf8');
            for (const foreignPrismaImport of foreignPrismaImports) {
              expect(contents).not.toMatch(foreignPrismaImport);
            }
          }
        }
      };

      visit(srcDir);
    }
  });
});
