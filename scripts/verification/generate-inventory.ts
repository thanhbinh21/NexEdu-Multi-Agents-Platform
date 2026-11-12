import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();

export interface ControllerRouteEntry {
  controller: string;
  path: string;
  routes: string[];
}

export interface Inventory {
  schemaVersion: string;
  workspaces: Array<{ name: string; path: string; type: string; hasTests: boolean; scripts: string[] }>;
  prismaModels: Record<string, string[]>;
  prismaMigrations: Record<string, string[]>;
  controllersAndRoutes: Record<string, ControllerRouteEntry[]>;
  kafkaTopics: string[];
  envExampleKeys: Record<string, string[]>;
}

export function extractControllerRoutes(content: string, filename: string): ControllerRouteEntry[] {
  const methodMatches = content.match(/@(Get|Post|Put|Delete|Patch|Options|Head)\((?:['"`](.*?)['"`])?\)/g) || [];
  const cleanRoutes = methodMatches.map(m => m.trim());

  // Match @Controller('path') or @Controller(['path1', 'path2']) or @Controller()
  const arrayMatch = content.match(/@Controller\(\s*\[([\s\S]*?)\]\s*\)/);
  if (arrayMatch) {
    const rawPaths = arrayMatch[1].match(/['"`](.*?)['"`]/g) || [];
    const prefixes = rawPaths.map(p => p.replace(/['"`]/g, '').trim());
    if (prefixes.length > 0) {
      return prefixes.map(prefix => ({
        controller: filename,
        path: prefix,
        routes: cleanRoutes,
      }));
    }
  }

  const singleMatch = content.match(/@Controller\((?:['"`](.*?)['"`])?\)/);
  const prefix = singleMatch ? (singleMatch[1] || '') : '';

  return [
    {
      controller: filename,
      path: prefix,
      routes: cleanRoutes,
    },
  ];
}

export function scanWorkspaces(baseDir = rootDir) {
  const workspaces: Array<{ name: string; path: string; type: string; hasTests: boolean; scripts: string[] }> = [];
  const categories = ['apps', 'services', 'packages'];
  for (const cat of categories) {
    const catDir = path.join(baseDir, cat);
    if (!fs.existsSync(catDir)) continue;
    const entries = fs.readdirSync(catDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const pkgJsonPath = path.join(catDir, entry.name, 'package.json');
        if (fs.existsSync(pkgJsonPath)) {
          try {
            const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
            workspaces.push({
              name: pkg.name || entry.name,
              path: `${cat}/${entry.name}`,
              type: cat,
              hasTests: !!pkg.scripts?.test,
              scripts: Object.keys(pkg.scripts || {}).sort(),
            });
          } catch {
            // ignore malformed pkg json
          }
        }
      }
    }
  }
  return workspaces.sort((a, b) => a.name.localeCompare(b.name));
}

export function scanPrismaModels(baseDir = rootDir) {
  const modelsMap: Record<string, string[]> = {};
  const servicesDir = path.join(baseDir, 'services');
  if (!fs.existsSync(servicesDir)) return modelsMap;
  const services = fs.readdirSync(servicesDir, { withFileTypes: true });
  for (const s of services) {
    if (!s.isDirectory()) continue;
    const schemaPath = path.join(servicesDir, s.name, 'prisma', 'schema.prisma');
    if (fs.existsSync(schemaPath)) {
      const content = fs.readFileSync(schemaPath, 'utf8');
      const matches = content.match(/^model\s+([A-Za-z0-9_]+)\s+\{/gm) || [];
      modelsMap[s.name] = matches.map(m => m.replace(/^model\s+/, '').replace(/\s+\{$/, '')).sort();
    }
  }
  return modelsMap;
}

export function scanPrismaMigrations(baseDir = rootDir) {
  const migrationsMap: Record<string, string[]> = {};
  const servicesDir = path.join(baseDir, 'services');
  if (!fs.existsSync(servicesDir)) return migrationsMap;
  const services = fs.readdirSync(servicesDir, { withFileTypes: true });
  for (const s of services) {
    if (!s.isDirectory()) continue;
    const migrationsDir = path.join(servicesDir, s.name, 'prisma', 'migrations');
    if (fs.existsSync(migrationsDir)) {
      const entries = fs.readdirSync(migrationsDir, { withFileTypes: true });
      migrationsMap[s.name] = entries
        .filter(e => e.isDirectory() && fs.existsSync(path.join(migrationsDir, e.name, 'migration.sql')))
        .map(e => e.name)
        .sort();
    } else {
      migrationsMap[s.name] = [];
    }
  }
  return migrationsMap;
}

export function scanKafkaTopics(baseDir = rootDir): string[] {
  const kafkaClientPath = path.join(baseDir, 'packages/kafka-client/src/index.ts');
  if (!fs.existsSync(kafkaClientPath)) return [];
  const content = fs.readFileSync(kafkaClientPath, 'utf8');
  const match = content.match(/export const TOPICS = \{([\s\S]*?)\} as const;/);
  if (!match) return [];
  const topicsBlock = match[1];
  const topicValues = topicsBlock.match(/:\s*['"`](.*?)['"`]/g) || [];
  return topicValues.map(v => v.replace(/^:\s*['"`]/, '').replace(/['"`]$/, '')).sort();
}

export function scanEnvExampleKeys(baseDir = rootDir): Record<string, string[]> {
  const envMap: Record<string, string[]> = {};
  const rootEnvPath = path.join(baseDir, '.env.example');
  if (fs.existsSync(rootEnvPath)) {
    const lines = fs.readFileSync(rootEnvPath, 'utf8').split('\n');
    envMap['root'] = lines
      .map(l => l.trim())
      .filter(l => l && !l.startsWith('#') && l.includes('='))
      .map(l => l.split('=')[0].trim())
      .sort();
  }

  const servicesDir = path.join(baseDir, 'services');
  if (fs.existsSync(servicesDir)) {
    const services = fs.readdirSync(servicesDir, { withFileTypes: true });
    for (const s of services) {
      if (!s.isDirectory()) continue;
      const sEnvPath = path.join(servicesDir, s.name, '.env.example');
      if (fs.existsSync(sEnvPath)) {
        const lines = fs.readFileSync(sEnvPath, 'utf8').split('\n');
        envMap[s.name] = lines
          .map(l => l.trim())
          .filter(l => l && !l.startsWith('#') && l.includes('='))
          .map(l => l.split('=')[0].trim())
          .sort();
      }
    }
  }
  return envMap;
}

export function scanControllers(baseDir = rootDir) {
  const controllersMap: Record<string, ControllerRouteEntry[]> = {};
  const servicesDir = path.join(baseDir, 'services');
  if (!fs.existsSync(servicesDir)) return controllersMap;
  const services = fs.readdirSync(servicesDir, { withFileTypes: true });
  for (const s of services) {
    if (!s.isDirectory()) continue;
    controllersMap[s.name] = [];
    const srcDir = path.join(servicesDir, s.name, 'src');
    if (!fs.existsSync(srcDir)) continue;

    function walk(dir: string) {
      const files = fs.readdirSync(dir, { withFileTypes: true });
      for (const f of files) {
        const fullPath = path.join(dir, f.name);
        if (f.isDirectory()) {
          walk(fullPath);
        } else if (f.name.endsWith('.controller.ts')) {
          const content = fs.readFileSync(fullPath, 'utf8');
          const entries = extractControllerRoutes(content, f.name);
          controllersMap[s.name].push(...entries);
        }
      }
    }
    walk(srcDir);
    controllersMap[s.name].sort((a, b) => a.controller.localeCompare(b.controller) || a.path.localeCompare(b.path));
  }
  return controllersMap;
}

export function generateInventory(baseDir = rootDir): Inventory {
  return {
    schemaVersion: '1.1.0',
    workspaces: scanWorkspaces(baseDir),
    prismaModels: scanPrismaModels(baseDir),
    prismaMigrations: scanPrismaMigrations(baseDir),
    controllersAndRoutes: scanControllers(baseDir),
    kafkaTopics: scanKafkaTopics(baseDir),
    envExampleKeys: scanEnvExampleKeys(baseDir),
  };
}

if (process.argv[1] && process.argv[1].endsWith('generate-inventory.ts')) {
  console.log(JSON.stringify(generateInventory(), null, 2));
}
