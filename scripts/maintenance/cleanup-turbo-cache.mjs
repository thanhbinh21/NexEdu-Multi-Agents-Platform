#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const cacheDirectories = [
  path.join(root, '.cache', 'turbo'),
  path.join(root, '.turbo', 'cache'),
];

for (const directory of cacheDirectories) {
  if (!fs.existsSync(directory)) {
    console.log(`[turbo:cache:clean] absent: ${path.relative(root, directory)}`);
    continue;
  }
  fs.rmSync(directory, { recursive: true, force: true });
  console.log(`[turbo:cache:clean] removed: ${path.relative(root, directory)}`);
}

console.log('[turbo:cache:clean] local Turbo task caches cleared; the next build will repopulate the bounded cache.');
