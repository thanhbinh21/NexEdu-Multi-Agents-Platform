import fs from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';

// Compare bytes without ever reporting credential values or matching excerpts.
const roots = ['apps', 'services', 'packages', 'scripts', 'tests', 'docs', 'tasks', '.playwright-mcp', 'test-results'];
const excluded = new Set(['node_modules', 'dist', '.next', '.turbo', '.git', 'generated']);
const envFiles = ['.env', 'apps/web-client/.env.local', ...['auth', 'course', 'learning', 'payment', 'media', 'notification'].map(owner => `services/${owner === 'course' ? 'catalog' : owner}-service/.env`)];
const secrets = [...new Set(envFiles.filter(file => fs.existsSync(file)).flatMap(file => Object.entries(parseEnv(fs.readFileSync(file, 'utf8')))
  .filter(([key, value]) => /SECRET|PASSWORD|API_KEY|PRIVATE_KEY/.test(key) && value.length >= 8)
  .map(([, value]) => value)))];
let scannedFiles = 0;
const matches = [];
function scan(directory) {
  if (!fs.existsSync(directory)) return;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) { if (!excluded.has(entry.name)) scan(filename); }
    else if (entry.isFile() && !entry.name.startsWith('.env')) {
      const bytes = fs.readFileSync(filename);
      scannedFiles++;
      if (secrets.some(secret => bytes.includes(Buffer.from(secret)))) matches.push(filename);
    }
  }
}
roots.forEach(scan);
console.log(JSON.stringify({ scannedFiles, secretMatches: matches.length, files: matches }));
if (matches.length) process.exitCode = 1;
