import fs from 'node:fs';
import path from 'node:path';

export interface LoadLocalEnvOptions {
  /** Candidate .env paths evaluated in order; stops at the first existing file. */
  envPaths?: string[];
  env?: NodeJS.ProcessEnv;
}

export function applyEnvFileContents(contents: string, env: NodeJS.ProcessEnv = process.env): void {
  for (const line of contents.split(/\r?\n/u)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const separator = trimmed.indexOf('=');
    if (separator <= 0) continue;

    const key = trimmed.slice(0, separator).trim();
    if (!key || env[key] !== undefined) continue;

    let value = trimmed.slice(separator + 1).trim();
    if (
      value.length >= 2
      && ((value.startsWith('"') && value.endsWith('"'))
        || (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }

    env[key] = value;
  }
}

export function loadLocalEnv(options: LoadLocalEnvOptions = {}): void {
  const env = options.env ?? process.env;
  const candidatePaths = options.envPaths ?? [path.resolve(process.cwd(), '.env')];
  const envPath = candidatePaths.find((candidate) => fs.existsSync(candidate));
  if (!envPath) return;

  applyEnvFileContents(fs.readFileSync(envPath, 'utf8'), env);
}
