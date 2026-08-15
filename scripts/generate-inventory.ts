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
  workspaces: Array<{ name: string; path: string; type: string; hasTests: boolean }>;
  prismaModels: Record<string, string[]>;
  controllersAndRoutes: Record<string, ControllerRouteEntry[]>;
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
  const workspaces: Array<{ name: string; path: string; type: string; hasTests: boolean }> = [];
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
    schemaVersion: '1.0.0',
    workspaces: scanWorkspaces(baseDir),
    prismaModels: scanPrismaModels(baseDir),
    controllersAndRoutes: scanControllers(baseDir),
  };
}

if (process.argv[1] && process.argv[1].endsWith('generate-inventory.ts')) {
  console.log(JSON.stringify(generateInventory(), null, 2));
}
