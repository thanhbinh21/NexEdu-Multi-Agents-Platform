#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serviceNames = ['auth', 'course', 'learning', 'media', 'notification', 'payment'];

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  return Object.fromEntries(
    fs.readFileSync(filePath, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#') && line.includes('='))
      .map((line) => {
        const index = line.indexOf('=');
        return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^['"]|['"]$/g, '')];
      }),
  );
}

for (const service of serviceNames) {
  const env = parseEnvFile(path.join(root, 'services', `${service}-service`, '.env'));
  if (env.NODE_ENV !== 'development') {
    throw new Error(`Refusing development workflow: ${service}-service/.env must set NODE_ENV=development.`);
  }
}

console.log('[development-env] verified owner-service targets are development environments.');
