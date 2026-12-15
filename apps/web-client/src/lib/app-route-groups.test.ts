import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const app = path.resolve(import.meta.dirname, '../app');

function routeFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) return routeFiles(filename);
    return /^(page\.tsx|route\.ts)$/.test(entry.name) ? [filename] : [];
  });
}

describe('App Router organization', () => {
  it('keeps routes in functional groups with stable API and Server Action entry points', () => {
    const directories = fs.readdirSync(app, { withFileTypes: true })
      .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
    expect(directories).toEqual([
      '(account)', '(admin)', '(auth)', '(creator)', '(learning)', '(public)', 'actions', 'api', 'livez',
    ]);
    expect(fs.existsSync(path.join(app, 'layout.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(app, '(public)/page.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(app, '(auth)/auth/google/callback/route.ts'))).toBe(true);
  });

  it('does not create conflicting page or handler URLs across groups', () => {
    const urls = routeFiles(app).map((filename) => path.relative(app, path.dirname(filename))
      .split(path.sep).filter((segment) => !/^\(.*\)$/.test(segment))
      .map((segment) => segment.replace(/\[\w+\]/g, '[param]')).join('/'));
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('keeps Creator application routes outside the Studio guard', () => {
    expect(fs.existsSync(path.join(app, '(creator)/layout.tsx'))).toBe(false);
    expect(fs.existsSync(path.join(app, '(creator)/creator/layout.tsx'))).toBe(false);
    expect(fs.existsSync(path.join(app, '(creator)/loading.tsx'))).toBe(false);
    const workspace = path.join(app, '(creator)/creator/(workspace)');
    expect(fs.existsSync(path.join(workspace, 'layout.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(workspace, 'loading.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(workspace, 'studio/loading.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(workspace, 'studio/error.tsx'))).toBe(true);
    for (const route of ['page.tsx', 'apply/page.tsx']) {
      expect(fs.existsSync(path.join(app, '(creator)/creator', route))).toBe(true);
    }
    expect(fs.existsSync(path.join(app, '(creator)/contribute/status/page.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(app, '(creator)/contribute/layout.tsx'))).toBe(false);
  });
});
