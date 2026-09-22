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
  const connectionString = env.DIRECT_URL || env.DATABASE_URL;
  if (!connectionString) throw new Error(`Refusing development workflow: ${service}-service has no database URL.`);
  let parsed;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error(`Refusing development workflow: ${service}-service database URL is invalid.`);
  }
  const target = `${parsed.hostname}/${parsed.pathname}`.toLowerCase();
  if (/prod|production|shared|staging|main/.test(target)) {
    throw new Error(`Refusing development workflow: ${service}-service target looks shared or non-development.`);
  }
}

console.log('[development-env] verified owner-service targets are development environments.');
