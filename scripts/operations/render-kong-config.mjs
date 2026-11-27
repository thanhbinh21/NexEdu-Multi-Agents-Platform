#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PLACEHOLDER = '__KONG_JWT_SECRET__';
const mode = process.argv[2];
const checkOnly = process.argv.includes('--check');
if (mode !== 'local' && mode !== 'production') {
  throw new Error('Usage: node scripts/operations/render-kong-config.mjs <local|production>');
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const templatePath = path.join(root, 'kong.yml');
const outputPath = path.join(root, mode === 'production' ? 'kong.production.yml' : 'kong.local.yml');
const envPath = path.join(root, mode === 'production' ? '.env.production' : '.env');

function readEnvValue(key) {
  if (!fs.existsSync(envPath)) return undefined;

  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator < 1 || trimmed.slice(0, separator).trim() !== key) continue;

    let value = trimmed.slice(separator + 1).trim();
    if (
      value.length >= 2
      && ((value.startsWith('"') && value.endsWith('"'))
        || (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    return value;
  }
  return undefined;
}

function getRequiredValue(key, minimumLength = 1) {
  const value = process.env[key] || readEnvValue(key);
  if (!value || value.length < minimumLength || /[\r\n]/.test(value)) {
    throw new Error(`${key} must be set to a single-line value of at least ${minimumLength} characters`);
  }
  return value;
}

const jwtSecret = getRequiredValue('KONG_JWT_SECRET', 32);
let rendered = fs.readFileSync(templatePath, 'utf8');
if (!rendered.includes(PLACEHOLDER)) {
  throw new Error(`Kong template is missing ${PLACEHOLDER}`);
}
rendered = rendered.replaceAll(PLACEHOLDER, JSON.stringify(jwtSecret));

if (mode === 'production') {
  const appOrigin = getRequiredValue('APP_ORIGIN');
  const upstreams = new Map([
    ['http://host.docker.internal:3001', 'http://auth-service:3001'],
    ['http://host.docker.internal:3002', 'http://catalog-service:3002'],
    ['http://host.docker.internal:3003', 'http://payment-service:3003'],
    ['http://host.docker.internal:3004', 'http://media-service:3004'],
    ['http://host.docker.internal:3005', 'http://notification-service:3005'],
    ['http://host.docker.internal:3006', 'http://learning-service:3006'],
    ['http://host.docker.internal:3007', 'http://ai-service:3007'],
  ]);
  for (const [source, target] of upstreams) {
    rendered = rendered.replaceAll(source, target);
  }
  rendered = rendered.replaceAll('"http://localhost:3000"', JSON.stringify(appOrigin));
  if (rendered.includes('host.docker.internal') || !rendered.includes(JSON.stringify(appOrigin))) {
    throw new Error('Production Kong replacements are incomplete');
  }
}

if (rendered.includes(PLACEHOLDER)) {
  throw new Error('Kong secret placeholder remained after rendering');
}

if (checkOnly) {
  if (!fs.existsSync(outputPath)) {
    throw new Error(`Generated ${path.basename(outputPath)} is missing; run the renderer to create it.`);
  }
  const existing = fs.readFileSync(outputPath, 'utf8').replace(/\r\n/g, '\n');
  if (existing !== rendered.replace(/\r\n/g, '\n')) {
    throw new Error(`Generated ${path.basename(outputPath)} is out of date; run the renderer to refresh it.`);
  }
  console.log(`Validated ${mode} Kong rendering without writing a file.`);
} else {
  fs.writeFileSync(outputPath, rendered, { encoding: 'utf8', mode: 0o600 });
  console.log(`Rendered ignored ${path.basename(outputPath)} configuration.`);
}
